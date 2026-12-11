-- Countit demo data (fake data only). Run after schema.sql and policies.sql.
-- Safe to re-run: fixed ids + ON CONFLICT DO NOTHING. Nothing is deleted.
--
-- Two demo businesses. Login link: index.html?b=<slug>
--   eliyahu (סופר מרקט אליהו): owner eliyahu; employees yossi, dani, sara
--   carmel  (מאפיית הכרמל):    owner rina;    employees avi, noa, omer
-- Demo password for every demo user: Countit-Demo-2026
-- Internal auth email: <username>@<slug>.countit.local

begin;

-- ===== סופר מרקט אליהו (eliyahu) =====
insert into public.businesses (id, slug, name, show_prices_to_employees, created_at) values ('362ab284-ee31-5e53-859f-9a63c5fb9f52', 'eliyahu', 'סופר מרקט אליהו', false, now() - interval '30 days') on conflict do nothing;

-- Auth users (pre-confirmed) + email identities
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', 'a97af05c-e53e-538d-b0e8-00da033e9735', 'authenticated', 'authenticated', 'eliyahu@eliyahu.countit.local',
  extensions.crypt('Countit-Demo-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now() - interval '30 days', now(),
  '', '', '', '', '', '', '', '')
on conflict do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('6dbd073b-b2f3-59a5-8fae-6e0d8ff7b98f', 'a97af05c-e53e-538d-b0e8-00da033e9735', 'a97af05c-e53e-538d-b0e8-00da033e9735',
  jsonb_build_object('sub', 'a97af05c-e53e-538d-b0e8-00da033e9735', 'email', 'eliyahu@eliyahu.countit.local', 'email_verified', true),
  'email', now(), now() - interval '30 days', now())
on conflict do nothing;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', '9987d784-9fe2-589a-bad0-e16b546dcf85', 'authenticated', 'authenticated', 'yossi@eliyahu.countit.local',
  extensions.crypt('Countit-Demo-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now() - interval '30 days', now(),
  '', '', '', '', '', '', '', '')
on conflict do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('1710a8bd-5e4b-55b4-9e97-a2ecac2b96be', '9987d784-9fe2-589a-bad0-e16b546dcf85', '9987d784-9fe2-589a-bad0-e16b546dcf85',
  jsonb_build_object('sub', '9987d784-9fe2-589a-bad0-e16b546dcf85', 'email', 'yossi@eliyahu.countit.local', 'email_verified', true),
  'email', now(), now() - interval '30 days', now())
on conflict do nothing;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', 'a45ea214-49d1-5504-be09-de2c382105aa', 'authenticated', 'authenticated', 'dani@eliyahu.countit.local',
  extensions.crypt('Countit-Demo-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now() - interval '30 days', now(),
  '', '', '', '', '', '', '', '')
on conflict do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('ab7b2785-382a-5c74-a7da-a380d43921a4', 'a45ea214-49d1-5504-be09-de2c382105aa', 'a45ea214-49d1-5504-be09-de2c382105aa',
  jsonb_build_object('sub', 'a45ea214-49d1-5504-be09-de2c382105aa', 'email', 'dani@eliyahu.countit.local', 'email_verified', true),
  'email', now(), now() - interval '30 days', now())
on conflict do nothing;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 'authenticated', 'authenticated', 'sara@eliyahu.countit.local',
  extensions.crypt('Countit-Demo-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now() - interval '30 days', now(),
  '', '', '', '', '', '', '', '')
on conflict do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('9444a160-a315-52c4-8d41-154ceafaf265', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283',
  jsonb_build_object('sub', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 'email', 'sara@eliyahu.countit.local', 'email_verified', true),
  'email', now(), now() - interval '30 days', now())
on conflict do nothing;

insert into public.profiles (id, business_id, username, display_name, role, created_at) values
  ('a97af05c-e53e-538d-b0e8-00da033e9735', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'eliyahu', 'אליהו', 'owner', now() - interval '30 days'),
  ('9987d784-9fe2-589a-bad0-e16b546dcf85', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'yossi', 'יוסי כהן', 'employee', now() - interval '30 days'),
  ('a45ea214-49d1-5504-be09-de2c382105aa', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'dani', 'דני לוי', 'employee', now() - interval '30 days'),
  ('5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'sara', 'שרה מזרחי', 'employee', now() - interval '30 days')
on conflict do nothing;

-- Counts: previous (14 days ago) and current (started yesterday)
insert into public.counts (id, business_id, started_at, started_by, source) values
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '362ab284-ee31-5e53-859f-9a63c5fb9f52', now() - interval '14 days', 'a97af05c-e53e-538d-b0e8-00da033e9735', 'manual'),
  ('65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '362ab284-ee31-5e53-859f-9a63c5fb9f52', now() - interval '1 day', 'a97af05c-e53e-538d-b0e8-00da033e9735', 'manual')
on conflict do nothing;
update public.businesses set current_count_id = '65327663-dcf8-5c1f-b1cd-0cada8db4fbe' where id = '362ab284-ee31-5e53-859f-9a63c5fb9f52';

-- Products
insert into public.products (id, business_id, name, unit, category, subcategory, size_description, notes, barcode, is_blocked, created_by, created_at, updated_at) values
  ('0e0384c1-c883-53b6-8c2d-87e7a2101496', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'חלב תנובה 3% 1 ליטר', 'בקבוק', 'מוצרי חלב', 'מקרר 1', '1 ליטר', null, '7290000000011', false, 'a97af05c-e53e-538d-b0e8-00da033e9735', now() - interval '20 days', now() - interval '20 days'),
  ('11d29d09-5593-593a-a704-7a31cc0fcab4', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'חלב סויה 1 ליטר', 'בקבוק', 'מוצרי חלב', 'מקרר 1', '1 ליטר', null, null, false, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '20 days', now() - interval '20 days'),
  ('ed62dabc-4459-59a7-b382-6a584c22120c', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'חלב עמיד 1% 1 ליטר', 'קרטון', 'מוצרי חלב', 'מדף 3', '1 ליטר', 'קרטון של 12', null, false, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '20 days', now() - interval '20 days'),
  ('c9dee220-8567-5e10-afd7-3c1bb090861b', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'קמח לבן 1 ק"ג', 'שקית', 'יבשים', 'מדף 5', '1 ק"ג', null, '7290000000028', false, 'a97af05c-e53e-538d-b0e8-00da033e9735', now() - interval '20 days', now() - interval '20 days'),
  ('ed6699f4-aa03-504a-bfc2-4fca7f92afdc', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'שמן זית 750 מ"ל', 'בקבוק', 'שמנים', 'מדף 6', '750 מ"ל', 'ספירה ידנית בלבד', null, true, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '20 days', now() - interval '20 days'),
  ('af3a0b24-de35-5b54-a6bd-2df0dacb21f0', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'אורז פרסי 1 ק"ג', 'אריזה', 'יבשים', 'מדף 5', '1 ק"ג', null, null, false, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '20 days', now() - interval '20 days'),
  ('aa84b181-2bf3-52e7-8e8b-508cffdc185a', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'סוכר לבן 1 ק"ג', 'שקית', 'יבשים', 'מדף 5', '1 ק"ג', null, null, false, 'a97af05c-e53e-538d-b0e8-00da033e9735', now() - interval '20 days', now() - interval '20 days'),
  ('375dcc9b-d47d-5b90-ad45-d47dbd293288', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'פסטה פנה 500 גרם', 'אריזה', 'יבשים', 'מדף 4', '500 גרם', null, null, false, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '20 days', now() - interval '20 days'),
  ('8c8c6cf7-439e-5795-9fdb-3795ebd43e1d', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'טונה בשמן 160 גרם', 'יחידות', 'שימורים', 'מדף 7', '160 גרם', null, null, false, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '20 days', now() - interval '20 days'),
  ('8010edbc-32d8-5055-8fec-3d21b543b265', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'דטרגנט כביסה 3 ליטר', 'בקבוק', 'ניקיון', 'מחסן', '3 ליטר', null, null, false, 'a97af05c-e53e-538d-b0e8-00da033e9735', now() - interval '20 days', now() - interval '20 days'),
  ('1b1db760-a11c-5b52-8b61-2ec6df324d9d', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'נייר טואלט 32 גלילים', 'אריזה', 'ניקיון', 'מחסן', '32 גלילים', null, null, false, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '20 days', now() - interval '20 days'),
  ('c7e22ad6-9efb-5aec-8fd8-51a91a36c020', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'קפה טורקי 200 גרם', 'אריזה', 'שתייה חמה', 'מדף 2', '200 גרם', null, null, false, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '20 days', now() - interval '20 days')
on conflict do nothing;

insert into public.product_prices (product_id, business_id, purchase_price, sale_price) values
  ('0e0384c1-c883-53b6-8c2d-87e7a2101496', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 4.9, 6.9),
  ('11d29d09-5593-593a-a704-7a31cc0fcab4', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 8.5, 12.9),
  ('c9dee220-8567-5e10-afd7-3c1bb090861b', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 3.2, 5.5),
  ('ed6699f4-aa03-504a-bfc2-4fca7f92afdc', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 22.0, 34.9),
  ('af3a0b24-de35-5b54-a6bd-2df0dacb21f0', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 6.0, 9.9),
  ('375dcc9b-d47d-5b90-ad45-d47dbd293288', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 3.5, 6.9),
  ('8010edbc-32d8-5055-8fec-3d21b543b265', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 19.0, 29.9),
  ('c7e22ad6-9efb-5aec-8fd8-51a91a36c020', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 9.0, 14.9)
on conflict do nothing;

-- Quantities per count (no row in the current count = not counted yet)
insert into public.count_items (count_id, product_id, business_id, quantity, version, last_counted_by, updated_at) values
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '0e0384c1-c883-53b6-8c2d-87e7a2101496', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 40, 1, '9987d784-9fe2-589a-bad0-e16b546dcf85', now() - interval '13 days'),
  ('65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '0e0384c1-c883-53b6-8c2d-87e7a2101496', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 42, 2, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '17 hours'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '11d29d09-5593-593a-a704-7a31cc0fcab4', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 12, 1, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '13 days'),
  ('65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '11d29d09-5593-593a-a704-7a31cc0fcab4', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 10, 1, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '19 hours'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'ed62dabc-4459-59a7-b382-6a584c22120c', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 6, 1, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '13 days'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'c9dee220-8567-5e10-afd7-3c1bb090861b', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 20, 1, '9987d784-9fe2-589a-bad0-e16b546dcf85', now() - interval '13 days'),
  ('65327663-dcf8-5c1f-b1cd-0cada8db4fbe', 'c9dee220-8567-5e10-afd7-3c1bb090861b', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 18, 1, '9987d784-9fe2-589a-bad0-e16b546dcf85', now() - interval '17 hours'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'ed6699f4-aa03-504a-bfc2-4fca7f92afdc', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 30, 1, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '13 days'),
  ('65327663-dcf8-5c1f-b1cd-0cada8db4fbe', 'ed6699f4-aa03-504a-bfc2-4fca7f92afdc', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 30, 1, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '20 hours'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'af3a0b24-de35-5b54-a6bd-2df0dacb21f0', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 25, 1, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '13 days'),
  ('65327663-dcf8-5c1f-b1cd-0cada8db4fbe', 'af3a0b24-de35-5b54-a6bd-2df0dacb21f0', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 25, 1, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '19 hours'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'aa84b181-2bf3-52e7-8e8b-508cffdc185a', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 18, 1, '9987d784-9fe2-589a-bad0-e16b546dcf85', now() - interval '13 days'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '375dcc9b-d47d-5b90-ad45-d47dbd293288', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 40, 1, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '13 days'),
  ('65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '375dcc9b-d47d-5b90-ad45-d47dbd293288', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 15, 2, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '14 hours'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '8c8c6cf7-439e-5795-9fdb-3795ebd43e1d', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 60, 1, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '13 days'),
  ('65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '8c8c6cf7-439e-5795-9fdb-3795ebd43e1d', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 48, 1, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '20 hours'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '8010edbc-32d8-5055-8fec-3d21b543b265', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 30, 1, '9987d784-9fe2-589a-bad0-e16b546dcf85', now() - interval '13 days'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '1b1db760-a11c-5b52-8b61-2ec6df324d9d', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 14, 1, 'a45ea214-49d1-5504-be09-de2c382105aa', now() - interval '13 days'),
  ('65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '1b1db760-a11c-5b52-8b61-2ec6df324d9d', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 12, 1, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '18 hours'),
  ('c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'c7e22ad6-9efb-5aec-8fd8-51a91a36c020', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 22, 1, '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', now() - interval '13 days')
on conflict do nothing;

-- History (quantity_after of the last entry = count_items.quantity)
insert into public.count_entries (id, business_id, count_id, product_id, user_id, quantity_added, quantity_before, quantity_after, created_at) values
  ('bc125154-51c6-588d-a33c-57e583afc11c', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '0e0384c1-c883-53b6-8c2d-87e7a2101496', '9987d784-9fe2-589a-bad0-e16b546dcf85', 40, 0, 40, now() - interval '13 days'),
  ('0b4d5496-19da-5347-9eb7-1dcbde358cdf', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '0e0384c1-c883-53b6-8c2d-87e7a2101496', '9987d784-9fe2-589a-bad0-e16b546dcf85', 30, 0, 30, now() - interval '20 hours'),
  ('bf5753e6-ee2a-5bbc-ba69-73deba7a15a8', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '0e0384c1-c883-53b6-8c2d-87e7a2101496', 'a45ea214-49d1-5504-be09-de2c382105aa', 12, 30, 42, now() - interval '17 hours'),
  ('217ed46b-400e-5410-b513-976fc760f556', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '11d29d09-5593-593a-a704-7a31cc0fcab4', 'a45ea214-49d1-5504-be09-de2c382105aa', 12, 0, 12, now() - interval '13 days'),
  ('5a72890d-40a7-5620-a52c-c1ef1bbea1e3', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '11d29d09-5593-593a-a704-7a31cc0fcab4', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 10, 0, 10, now() - interval '19 hours'),
  ('ec0c8387-cf41-5f02-852b-f8584866a37b', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'ed62dabc-4459-59a7-b382-6a584c22120c', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 6, 0, 6, now() - interval '13 days'),
  ('e305b59b-adeb-5adf-8e97-6b5c5ab2aead', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'c9dee220-8567-5e10-afd7-3c1bb090861b', '9987d784-9fe2-589a-bad0-e16b546dcf85', 20, 0, 20, now() - interval '13 days'),
  ('37c0efe0-a4b3-5c7c-8207-8fbd9ee3002f', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', 'c9dee220-8567-5e10-afd7-3c1bb090861b', '9987d784-9fe2-589a-bad0-e16b546dcf85', 18, 0, 18, now() - interval '17 hours'),
  ('f43b42ca-c161-5b1d-a6fe-778dbf571e41', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'ed6699f4-aa03-504a-bfc2-4fca7f92afdc', 'a45ea214-49d1-5504-be09-de2c382105aa', 30, 0, 30, now() - interval '13 days'),
  ('2bdae73b-a9af-55f1-ae95-dfa38f75b1b1', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', 'ed6699f4-aa03-504a-bfc2-4fca7f92afdc', 'a45ea214-49d1-5504-be09-de2c382105aa', 30, 0, 30, now() - interval '20 hours'),
  ('dc37d1e7-faf4-521d-943c-18a4e6582066', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'af3a0b24-de35-5b54-a6bd-2df0dacb21f0', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 25, 0, 25, now() - interval '13 days'),
  ('2d613789-be58-53cf-876a-7557b8eb1152', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', 'af3a0b24-de35-5b54-a6bd-2df0dacb21f0', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 25, 0, 25, now() - interval '19 hours'),
  ('561ae78c-3cef-560a-b579-5ae7d1783751', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'aa84b181-2bf3-52e7-8e8b-508cffdc185a', '9987d784-9fe2-589a-bad0-e16b546dcf85', 18, 0, 18, now() - interval '13 days'),
  ('8a460e6e-87de-5846-9157-aa8802275b7b', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '375dcc9b-d47d-5b90-ad45-d47dbd293288', 'a45ea214-49d1-5504-be09-de2c382105aa', 40, 0, 40, now() - interval '13 days'),
  ('0edee59e-5a06-5f86-9992-4da28f4f11fc', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '375dcc9b-d47d-5b90-ad45-d47dbd293288', '9987d784-9fe2-589a-bad0-e16b546dcf85', 8, 0, 8, now() - interval '17 hours'),
  ('4a8ff420-7f3b-50a3-bd05-fa728a40b8b4', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '375dcc9b-d47d-5b90-ad45-d47dbd293288', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 7, 8, 15, now() - interval '14 hours'),
  ('1f03857c-8d20-590c-8335-b7af2b675b57', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '8c8c6cf7-439e-5795-9fdb-3795ebd43e1d', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 60, 0, 60, now() - interval '13 days'),
  ('d7663aa0-ee98-5ea6-94eb-1953f4a061b2', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '8c8c6cf7-439e-5795-9fdb-3795ebd43e1d', 'a45ea214-49d1-5504-be09-de2c382105aa', 48, 0, 48, now() - interval '20 hours'),
  ('915c5cf4-7925-5dff-822a-39b93de22b25', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '8010edbc-32d8-5055-8fec-3d21b543b265', '9987d784-9fe2-589a-bad0-e16b546dcf85', 30, 0, 30, now() - interval '13 days'),
  ('10cd49d8-7844-5402-8d10-24397351698c', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', '1b1db760-a11c-5b52-8b61-2ec6df324d9d', 'a45ea214-49d1-5504-be09-de2c382105aa', 14, 0, 14, now() - interval '13 days'),
  ('14218230-36a7-5be0-873a-48e5d5752eea', '362ab284-ee31-5e53-859f-9a63c5fb9f52', '65327663-dcf8-5c1f-b1cd-0cada8db4fbe', '1b1db760-a11c-5b52-8b61-2ec6df324d9d', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 12, 0, 12, now() - interval '18 hours'),
  ('a7a9895c-c969-5075-9de1-02a24079e085', '362ab284-ee31-5e53-859f-9a63c5fb9f52', 'c7b11f06-747a-548e-a04a-bd7f4ca5ec91', 'c7e22ad6-9efb-5aec-8fd8-51a91a36c020', '5bf28b0a-4af1-5e1c-9602-a0d3e7c8a283', 22, 0, 22, now() - interval '13 days')
on conflict do nothing;

-- ===== מאפיית הכרמל (carmel) =====
insert into public.businesses (id, slug, name, show_prices_to_employees, created_at) values ('d3500a2f-5216-5d9d-8d20-91d76fcabca5', 'carmel', 'מאפיית הכרמל', true, now() - interval '30 days') on conflict do nothing;

-- Auth users (pre-confirmed) + email identities
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', '7a557bca-83d9-5053-80ac-a3a88c7bf02f', 'authenticated', 'authenticated', 'rina@carmel.countit.local',
  extensions.crypt('Countit-Demo-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now() - interval '30 days', now(),
  '', '', '', '', '', '', '', '')
on conflict do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('0acceab4-0687-5ee8-a160-e227521d8bf8', '7a557bca-83d9-5053-80ac-a3a88c7bf02f', '7a557bca-83d9-5053-80ac-a3a88c7bf02f',
  jsonb_build_object('sub', '7a557bca-83d9-5053-80ac-a3a88c7bf02f', 'email', 'rina@carmel.countit.local', 'email_verified', true),
  'email', now(), now() - interval '30 days', now())
on conflict do nothing;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 'authenticated', 'authenticated', 'avi@carmel.countit.local',
  extensions.crypt('Countit-Demo-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now() - interval '30 days', now(),
  '', '', '', '', '', '', '', '')
on conflict do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('e4ae2586-8ae2-5390-b8c4-c51f9bc7a5f1', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c',
  jsonb_build_object('sub', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 'email', 'avi@carmel.countit.local', 'email_verified', true),
  'email', now(), now() - interval '30 days', now())
on conflict do nothing;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', 'authenticated', 'authenticated', 'noa@carmel.countit.local',
  extensions.crypt('Countit-Demo-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now() - interval '30 days', now(),
  '', '', '', '', '', '', '', '')
on conflict do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('cf5c3ead-495f-5024-9c6f-cc40b02339fd', 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0',
  jsonb_build_object('sub', 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', 'email', 'noa@carmel.countit.local', 'email_verified', true),
  'email', now(), now() - interval '30 days', now())
on conflict do nothing;
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  email_change_token_current, phone_change, phone_change_token, reauthentication_token)
values ('00000000-0000-0000-0000-000000000000', 'a00f6646-572e-5edb-8e38-cf8adc665d9a', 'authenticated', 'authenticated', 'omer@carmel.countit.local',
  extensions.crypt('Countit-Demo-2026', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now() - interval '30 days', now(),
  '', '', '', '', '', '', '', '')
on conflict do nothing;
insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values ('f9bef7e8-16bb-585f-a64c-8e65810687e2', 'a00f6646-572e-5edb-8e38-cf8adc665d9a', 'a00f6646-572e-5edb-8e38-cf8adc665d9a',
  jsonb_build_object('sub', 'a00f6646-572e-5edb-8e38-cf8adc665d9a', 'email', 'omer@carmel.countit.local', 'email_verified', true),
  'email', now(), now() - interval '30 days', now())
on conflict do nothing;

insert into public.profiles (id, business_id, username, display_name, role, created_at) values
  ('7a557bca-83d9-5053-80ac-a3a88c7bf02f', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'rina', 'רינה', 'owner', now() - interval '30 days'),
  ('f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'avi', 'אבי', 'employee', now() - interval '30 days'),
  ('e24e8ab9-37b4-5265-a91e-ff331cdec5d0', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'noa', 'נועה', 'employee', now() - interval '30 days'),
  ('a00f6646-572e-5edb-8e38-cf8adc665d9a', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'omer', 'עומר', 'employee', now() - interval '30 days')
on conflict do nothing;

-- Counts: previous (14 days ago) and current (started yesterday)
insert into public.counts (id, business_id, started_at, started_by, source) values
  ('980963ab-93dc-59da-af32-58bfccc8db27', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', now() - interval '14 days', '7a557bca-83d9-5053-80ac-a3a88c7bf02f', 'manual'),
  ('f4e336b5-5f6f-5e41-b028-44ad351d7122', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', now() - interval '1 day', '7a557bca-83d9-5053-80ac-a3a88c7bf02f', 'manual')
on conflict do nothing;
update public.businesses set current_count_id = 'f4e336b5-5f6f-5e41-b028-44ad351d7122' where id = 'd3500a2f-5216-5d9d-8d20-91d76fcabca5';

-- Products
insert into public.products (id, business_id, name, unit, category, subcategory, size_description, notes, barcode, is_blocked, created_by, created_at, updated_at) values
  ('b48a1f9e-cee9-5417-b6c7-5f640c15cc59', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'קמח מלא 25 ק"ג', 'שק', 'חומרי גלם', 'מחסן', '25 ק"ג', null, null, false, '7a557bca-83d9-5053-80ac-a3a88c7bf02f', now() - interval '20 days', now() - interval '20 days'),
  ('93d35968-9fed-50c2-a6f3-a4b100cb1a87', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'קמח לבן 25 ק"ג', 'שק', 'חומרי גלם', 'מחסן', '25 ק"ג', null, null, false, 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', now() - interval '20 days', now() - interval '20 days'),
  ('a48ec6aa-4d1d-53fe-b3c7-02e1fb50d3f8', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'שמרים טריים', 'ק"ג', 'חומרי גלם', 'מקרר', 'חבילת 500 גרם', null, null, false, 'a00f6646-572e-5edb-8e38-cf8adc665d9a', now() - interval '20 days', now() - interval '20 days'),
  ('05dde355-7c62-5292-8aea-04b62d597879', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'ביצים L', 'קרטון', 'חומרי גלם', 'מקרר', '30 ביצים', null, null, false, '7a557bca-83d9-5053-80ac-a3a88c7bf02f', now() - interval '20 days', now() - interval '20 days'),
  ('0adbe060-011a-5196-8a2d-40382abd2b67', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'חמאה 200 גרם', 'יחידות', 'מוצרי חלב', 'מקרר', '200 גרם', null, null, false, 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', now() - interval '20 days', now() - interval '20 days'),
  ('3418bbac-7b5f-503c-9e34-985aa42ee104', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'חלב 3% 1 ליטר', 'בקבוק', 'מוצרי חלב', 'מקרר', '1 ליטר', null, null, false, 'a00f6646-572e-5edb-8e38-cf8adc665d9a', now() - interval '20 days', now() - interval '20 days'),
  ('6b85f2c0-ed5d-508b-a1c5-5fc5cbf1caf7', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'שוקולד מריר 1 ק"ג', 'אריזה', 'חומרי גלם', 'מדף 1', '1 ק"ג', null, null, false, '7a557bca-83d9-5053-80ac-a3a88c7bf02f', now() - interval '20 days', now() - interval '20 days'),
  ('d2dabcc0-8f63-59e6-a7c5-806efb714740', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'שומשום 1 ק"ג', 'אריזה', 'חומרי גלם', 'מדף 1', '1 ק"ג', null, null, true, 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', now() - interval '20 days', now() - interval '20 days'),
  ('082c7ef5-3f38-5b58-b57c-20b0744c187f', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'מלח 1 ק"ג', 'שקית', 'חומרי גלם', 'מדף 2', '1 ק"ג', null, null, false, 'a00f6646-572e-5edb-8e38-cf8adc665d9a', now() - interval '20 days', now() - interval '20 days'),
  ('7a6cf4ff-ac99-5a09-a78b-96241eadf228', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'שמן קנולה 3 ליטר', 'בקבוק', 'שמנים', 'מדף 2', '3 ליטר', null, null, false, '7a557bca-83d9-5053-80ac-a3a88c7bf02f', now() - interval '20 days', now() - interval '20 days')
on conflict do nothing;

insert into public.product_prices (product_id, business_id, purchase_price, sale_price) values
  ('b48a1f9e-cee9-5417-b6c7-5f640c15cc59', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 95.0, null),
  ('93d35968-9fed-50c2-a6f3-a4b100cb1a87', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 80.0, null),
  ('05dde355-7c62-5292-8aea-04b62d597879', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 36.0, null),
  ('0adbe060-011a-5196-8a2d-40382abd2b67', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 7.5, null),
  ('3418bbac-7b5f-503c-9e34-985aa42ee104', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 4.9, null),
  ('7a6cf4ff-ac99-5a09-a78b-96241eadf228', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 24.0, null)
on conflict do nothing;

-- Quantities per count (no row in the current count = not counted yet)
insert into public.count_items (count_id, product_id, business_id, quantity, version, last_counted_by, updated_at) values
  ('980963ab-93dc-59da-af32-58bfccc8db27', 'b48a1f9e-cee9-5417-b6c7-5f640c15cc59', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 8, 1, 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', now() - interval '13 days'),
  ('f4e336b5-5f6f-5e41-b028-44ad351d7122', 'b48a1f9e-cee9-5417-b6c7-5f640c15cc59', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 6, 1, 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', now() - interval '20 hours'),
  ('980963ab-93dc-59da-af32-58bfccc8db27', '93d35968-9fed-50c2-a6f3-a4b100cb1a87', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 12, 1, 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', now() - interval '13 days'),
  ('f4e336b5-5f6f-5e41-b028-44ad351d7122', '93d35968-9fed-50c2-a6f3-a4b100cb1a87', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 10, 1, 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', now() - interval '19 hours'),
  ('980963ab-93dc-59da-af32-58bfccc8db27', 'a48ec6aa-4d1d-53fe-b3c7-02e1fb50d3f8', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 5, 1, 'a00f6646-572e-5edb-8e38-cf8adc665d9a', now() - interval '13 days'),
  ('980963ab-93dc-59da-af32-58bfccc8db27', '05dde355-7c62-5292-8aea-04b62d597879', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 15, 1, 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', now() - interval '13 days'),
  ('f4e336b5-5f6f-5e41-b028-44ad351d7122', '05dde355-7c62-5292-8aea-04b62d597879', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 12, 2, 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', now() - interval '14 hours'),
  ('980963ab-93dc-59da-af32-58bfccc8db27', '0adbe060-011a-5196-8a2d-40382abd2b67', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 40, 1, 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', now() - interval '13 days'),
  ('f4e336b5-5f6f-5e41-b028-44ad351d7122', '0adbe060-011a-5196-8a2d-40382abd2b67', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 35, 1, 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', now() - interval '20 hours'),
  ('980963ab-93dc-59da-af32-58bfccc8db27', '3418bbac-7b5f-503c-9e34-985aa42ee104', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 20, 1, 'a00f6646-572e-5edb-8e38-cf8adc665d9a', now() - interval '13 days'),
  ('980963ab-93dc-59da-af32-58bfccc8db27', '6b85f2c0-ed5d-508b-a1c5-5fc5cbf1caf7', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 10, 1, 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', now() - interval '13 days'),
  ('f4e336b5-5f6f-5e41-b028-44ad351d7122', '6b85f2c0-ed5d-508b-a1c5-5fc5cbf1caf7', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 4, 1, 'a00f6646-572e-5edb-8e38-cf8adc665d9a', now() - interval '18 hours'),
  ('980963ab-93dc-59da-af32-58bfccc8db27', 'd2dabcc0-8f63-59e6-a7c5-806efb714740', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 6, 1, 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', now() - interval '13 days'),
  ('980963ab-93dc-59da-af32-58bfccc8db27', '082c7ef5-3f38-5b58-b57c-20b0744c187f', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 9, 1, 'a00f6646-572e-5edb-8e38-cf8adc665d9a', now() - interval '13 days'),
  ('f4e336b5-5f6f-5e41-b028-44ad351d7122', '082c7ef5-3f38-5b58-b57c-20b0744c187f', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 9, 1, 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', now() - interval '20 hours'),
  ('980963ab-93dc-59da-af32-58bfccc8db27', '7a6cf4ff-ac99-5a09-a78b-96241eadf228', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 7, 1, 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', now() - interval '13 days')
on conflict do nothing;

-- History (quantity_after of the last entry = count_items.quantity)
insert into public.count_entries (id, business_id, count_id, product_id, user_id, quantity_added, quantity_before, quantity_after, created_at) values
  ('a7e7d503-110f-57a5-8458-34f72a8b886e', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', 'b48a1f9e-cee9-5417-b6c7-5f640c15cc59', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 8, 0, 8, now() - interval '13 days'),
  ('db8d0b18-3fcc-50e3-8eb7-f7f365f4a398', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'f4e336b5-5f6f-5e41-b028-44ad351d7122', 'b48a1f9e-cee9-5417-b6c7-5f640c15cc59', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 6, 0, 6, now() - interval '20 hours'),
  ('2edc1bca-e301-5e96-bb0c-27fd8c7ba5f4', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', '93d35968-9fed-50c2-a6f3-a4b100cb1a87', 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', 12, 0, 12, now() - interval '13 days'),
  ('507ecd53-32d8-5b43-9eb9-18b8bb0492aa', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'f4e336b5-5f6f-5e41-b028-44ad351d7122', '93d35968-9fed-50c2-a6f3-a4b100cb1a87', 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', 10, 0, 10, now() - interval '19 hours'),
  ('ac08b48e-5719-5d4b-aabf-b1973ec56472', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', 'a48ec6aa-4d1d-53fe-b3c7-02e1fb50d3f8', 'a00f6646-572e-5edb-8e38-cf8adc665d9a', 5, 0, 5, now() - interval '13 days'),
  ('956a5de6-0ce3-5591-90b6-7e525079caa7', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', '05dde355-7c62-5292-8aea-04b62d597879', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 15, 0, 15, now() - interval '13 days'),
  ('2c95710b-747b-53cb-bbf0-e00a8fd18fe7', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'f4e336b5-5f6f-5e41-b028-44ad351d7122', '05dde355-7c62-5292-8aea-04b62d597879', 'a00f6646-572e-5edb-8e38-cf8adc665d9a', 9, 0, 9, now() - interval '17 hours'),
  ('f5dcba52-aa5b-5339-a307-854b752c9d74', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'f4e336b5-5f6f-5e41-b028-44ad351d7122', '05dde355-7c62-5292-8aea-04b62d597879', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 3, 9, 12, now() - interval '14 hours'),
  ('c1769306-3620-53ff-9e55-dda333651635', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', '0adbe060-011a-5196-8a2d-40382abd2b67', 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', 40, 0, 40, now() - interval '13 days'),
  ('59b33226-5037-5d4e-bc58-e8ff512a8bfd', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'f4e336b5-5f6f-5e41-b028-44ad351d7122', '0adbe060-011a-5196-8a2d-40382abd2b67', 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', 35, 0, 35, now() - interval '20 hours'),
  ('a5e14730-c9e2-5edb-b178-118d7d0708bf', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', '3418bbac-7b5f-503c-9e34-985aa42ee104', 'a00f6646-572e-5edb-8e38-cf8adc665d9a', 20, 0, 20, now() - interval '13 days'),
  ('e8da31bc-b235-586f-be02-b114f9436402', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', '6b85f2c0-ed5d-508b-a1c5-5fc5cbf1caf7', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 10, 0, 10, now() - interval '13 days'),
  ('93164d04-64aa-5ebd-9fb4-e018348dfa1c', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'f4e336b5-5f6f-5e41-b028-44ad351d7122', '6b85f2c0-ed5d-508b-a1c5-5fc5cbf1caf7', 'a00f6646-572e-5edb-8e38-cf8adc665d9a', 4, 0, 4, now() - interval '18 hours'),
  ('4f8e78c9-615c-5431-813d-b28151888213', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', 'd2dabcc0-8f63-59e6-a7c5-806efb714740', 'e24e8ab9-37b4-5265-a91e-ff331cdec5d0', 6, 0, 6, now() - interval '13 days'),
  ('c1789dbb-1423-50c9-a41d-b18e7e37f356', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', '082c7ef5-3f38-5b58-b57c-20b0744c187f', 'a00f6646-572e-5edb-8e38-cf8adc665d9a', 9, 0, 9, now() - interval '13 days'),
  ('4e436bae-c99c-573d-9f99-e6ed83aa6c85', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', 'f4e336b5-5f6f-5e41-b028-44ad351d7122', '082c7ef5-3f38-5b58-b57c-20b0744c187f', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 9, 0, 9, now() - interval '20 hours'),
  ('5a215ff1-51fe-5094-968d-05a16c60c54f', 'd3500a2f-5216-5d9d-8d20-91d76fcabca5', '980963ab-93dc-59da-af32-58bfccc8db27', '7a6cf4ff-ac99-5a09-a78b-96241eadf228', 'f219abc7-92c9-51a9-8ed7-89d2ebd55b4c', 7, 0, 7, now() - interval '13 days')
on conflict do nothing;

commit;
