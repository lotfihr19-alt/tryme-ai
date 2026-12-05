-- Reference data. Safe to run repeatedly.
insert into public.plans (id, name, price_monthly_cents, price_yearly_cents, currency, monthly_credits, max_integrations, features, sort_order) values
  ('starter',  'Starter',  1900, 19000, 'EUR', 120, 1, '{"analytics":false,"live_ar":false,"api":false,"remove_branding":false}', 1),
  ('pro',      'Pro',      4900, 49000, 'EUR', 300, 3, '{"analytics":true,"live_ar":true,"api":true,"remove_branding":false}', 2),
  ('business', 'Business', 9900, 99000, 'EUR', 650, 10, '{"analytics":true,"live_ar":true,"api":true,"remove_branding":true}', 3)
on conflict (id) do update set name = excluded.name, price_monthly_cents = excluded.price_monthly_cents,
  price_yearly_cents = excluded.price_yearly_cents, monthly_credits = excluded.monthly_credits,
  max_integrations = excluded.max_integrations, features = excluded.features;

insert into public.ai_providers (provider, model, mode, is_enabled, priority, supported_categories, notes) values
  ('fashn', 'tryon-v1.6', 'photo', true, 10, '{t_shirts,hoodies,pullovers,shirts,jackets,pants,jeans,shorts,dresses,skirts}',
   'Stable. Tops, bottoms, one-pieces. 1 FASHN credit per image; failed runs are not billed.'),
  ('fashn', 'tryon-max', 'photo', false, 20, '{t_shirts,hoodies,pullovers,shirts,jackets,pants,jeans,shorts,dresses,skirts,hats,shoes,accessories}',
   'Preview model. Adds shoes, hats and accessories. 1 to 5 FASHN credits per image depending on quality.'),
  ('tryon', 'camera-overlay-v1', 'live_ar', true, 10, '{t_shirts,hoodies,pullovers,shirts,jackets,dresses}',
   'In-browser camera preview with the product image as an adjustable overlay. Runs on the device, no AI credits.')
on conflict (provider, model) do nothing;
