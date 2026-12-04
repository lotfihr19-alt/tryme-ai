-- RLS and ledger tests. Run with: bash supabase/tests/run-local.sh
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned
begin;
create or replace function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(uid::text, ''), true);
  perform set_config('request.jwt.claim.role', case when uid is null then 'anon' else 'authenticated' end, true);
end $$;
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin
  if not ok then raise exception 'FAIL: %', label; end if;
  raise notice 'ok - %', label;
end $$;

-- users: two merchants, one customer, one admin
insert into auth.users (id, email, raw_user_meta_data) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'a@shop.test', '{"role":"merchant","full_name":"Amina","store_name":"Amina Atelier"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'b@shop.test', '{"role":"merchant","full_name":"Bilal","store_name":"Bilal Denim"}'),
  ('cccccccc-0000-0000-0000-000000000003', 'c@mail.test', '{"role":"customer","full_name":"Chloe"}'),
  ('dddddddd-0000-0000-0000-000000000004', 'd@mail.test', '{"role":"super_admin","full_name":"Sneaky"}');

select pg_temp.check((select role from profiles where id = 'dddddddd-0000-0000-0000-000000000004') = 'customer', 'sign-up cannot self-assign super_admin');
select pg_temp.check((select count(*) from stores) = 2, 'merchant sign-up creates a store');
select pg_temp.check((select balance from credit_wallets w join stores s on s.id = w.store_id where s.owner_id = 'aaaaaaaa-0000-0000-0000-000000000001') = 20, 'trial credits granted');

select set_config('test.store_a', (select id::text from stores where slug like 'amina%'), false);
select set_config('test.store_b', (select id::text from stores where slug like 'bilal%'), false);

-- product for store A, created as A
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
insert into products (store_id, category, name, price, status)
select id, 't_shirts', 'Linen tee', 29, 'active' from stores where owner_id = auth.uid();
insert into products (store_id, category, name, price, status)
select id, 'dresses', 'Draft dress', 89, 'draft' from stores where owner_id = auth.uid();
select pg_temp.check((select count(*) from products) = 2, 'merchant A sees own products');

-- merchant B cannot see A's draft or write to A's store
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) from products) = 1, 'merchant B sees only A''s active product');
select pg_temp.check((select count(*) from stores) = 1, 'merchant B sees only own store');
select pg_temp.check((select count(*) from credit_wallets) = 1, 'merchant B sees only own wallet');
do $$ begin
  insert into products (store_id, category, name) values (current_setting('test.store_a')::uuid, 't_shirts', 'Hijack');
  raise exception 'FAIL: B inserted into A';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok - merchant B cannot insert into store A (%)', sqlerrm;
end $$;
update products set name = 'pwned' where name = 'Linen tee';
select pg_temp.check((select count(*) from products where name = 'pwned') = 0, 'merchant B cannot update A''s product');

-- anonymous visitors: only active products, no stores, no wallets
reset role; set local role anon;
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from products) = 1, 'anon sees active products only');
do $$ begin perform 1 from stores; raise exception 'FAIL: anon read stores'; exception when insufficient_privilege then raise notice 'ok - anon cannot read stores'; end $$;
select pg_temp.check((select public_product(share_token) ->> 'name' from products limit 1) = 'Linen tee', 'share link lookup works for anon');

-- role escalation is blocked
reset role; set local role authenticated;
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
do $$ begin
  update profiles set role = 'super_admin' where id = auth.uid();
  raise exception 'FAIL: role escalation';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok - customer cannot make themselves admin';
end $$;
do $$ begin perform reserve_credits(gen_random_uuid(), gen_random_uuid(), 1); raise exception 'FAIL: ledger callable';
exception when insufficient_privilege then raise notice 'ok - ledger functions are server-only'; end $$;

-- credit ledger (server side)
reset role;
select pg_temp.as_user(null);
insert into tryon_jobs (id, store_id, provider, status)
select 'eeeeeeee-0000-0000-0000-000000000001', id, 'fashn', 'processing' from stores where slug like 'amina%';
insert into tryon_jobs (id, store_id, provider, status)
select 'eeeeeeee-0000-0000-0000-000000000002', id, 'fashn', 'processing' from stores where slug like 'amina%';
select reserve_credits(store_id, id, 1) from tryon_jobs where id = 'eeeeeeee-0000-0000-0000-000000000001';
select reserve_credits(store_id, id, 1) from tryon_jobs where id = 'eeeeeeee-0000-0000-0000-000000000002';
select settle_credits('eeeeeeee-0000-0000-0000-000000000001', 'consume');
update tryon_jobs set status = 'succeeded' where id = 'eeeeeeee-0000-0000-0000-000000000001';
select settle_credits('eeeeeeee-0000-0000-0000-000000000002', 'release');
select settle_credits('eeeeeeee-0000-0000-0000-000000000002', 'consume'); -- second settle is a no-op
select pg_temp.check((select balance = 19 and reserved = 0 and lifetime_consumed = 1 from credit_wallets w join stores s on s.id = w.store_id where s.slug like 'amina%'),
  'success charges 1, failure charges 0, double settle ignored');

-- overview for the dashboard
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.check((select (store_overview(id) ->> 'successful_generations')::int = 1 from stores), 'store_overview counts');
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$ begin perform store_overview(current_setting('test.store_a')::uuid); raise exception 'FAIL: B read A overview';
exception when insufficient_privilege then raise notice 'ok - B cannot read A''s overview'; end $$;

-- storage: B cannot upload into A's product folder
do $$ begin
  insert into storage.objects (bucket_id, name) values ('product-images', current_setting('test.store_a') || '/p/x.jpg');
  raise exception 'FAIL: storage cross-store write';
exception when others then
  if sqlerrm like 'FAIL%' then raise; end if;
  raise notice 'ok - storage blocks cross-store upload';
end $$;
-- customer photo folder isolation
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
insert into storage.objects (bucket_id, name) values ('customer-photos', 'cccccccc-0000-0000-0000-000000000003/me.jpg');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.check((select count(*) from storage.objects where bucket_id = 'customer-photos') = 0, 'merchants cannot see customer photos');

-- admin
reset role;
update profiles set role = 'super_admin' where id = 'dddddddd-0000-0000-0000-000000000004';
set local role authenticated;
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) from stores) = 2, 'super admin reads all stores');
select admin_adjust_credits(current_setting('test.store_b')::uuid, 50, 'Launch bonus');
select pg_temp.check((select count(*) from admin_logs where action = 'credits.adjust') = 1, 'admin adjustments are audited');
rollback;
\echo ALL RLS TESTS PASSED
