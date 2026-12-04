-- Reference data. Safe to run repeatedly.
insert into public.plans (id, name, price_monthly_cents, currency, monthly_credits, max_stores, features, sort_order) values
  ('starter',  'Starter',  1900, 'EUR', 120,  1, '{"analytics":false,"shareable_links":false,"advanced":false,"multi_store":false}', 1),
  ('pro',      'Pro',      4900, 'EUR', 300,  1, '{"analytics":true,"shareable_links":true,"advanced":false,"multi_store":false}', 2),
  ('business', 'Business', 9900, 'EUR', 650, 5, '{"analytics":true,"shareable_links":true,"advanced":true,"multi_store":true}', 3)
on conflict (id) do update set name = excluded.name, price_monthly_cents = excluded.price_monthly_cents,
  monthly_credits = excluded.monthly_credits, max_stores = excluded.max_stores, features = excluded.features;

insert into public.categories (store_id, name, kind, sort_order)
select null, v.name, v.kind::public.product_category, v.ord from (values
  ('T-shirts','t_shirts',1),('Hoodies','hoodies',2),('Pullovers','pullovers',3),('Shirts','shirts',4),('Jackets','jackets',5),
  ('Pants','pants',6),('Jeans','jeans',7),('Shorts','shorts',8),('Dresses','dresses',9),('Skirts','skirts',10),
  ('Hats','hats',11),('Shoes','shoes',12),('Accessories','accessories',13)) as v(name, kind, ord)
where not exists (select 1 from public.categories c where c.store_id is null and c.kind = v.kind::public.product_category);

insert into public.provider_configs (provider, model, is_enabled, priority, supported_categories, notes) values
  ('fashn', 'tryon-v1.6', true, 10, '{t_shirts,hoodies,pullovers,shirts,jackets,pants,jeans,shorts,dresses,skirts}',
   'Stable. Tops, bottoms, one-pieces. 1 FASHN credit per image; failed runs are not billed.'),
  ('fashn', 'tryon-max', false, 20, '{t_shirts,hoodies,pullovers,shirts,jackets,pants,jeans,shorts,dresses,skirts,hats,shoes,accessories}',
   'Preview model. Adds shoes, hats and accessories. 1 to 5 FASHN credits per image depending on quality.')
on conflict (provider, model) do nothing;
