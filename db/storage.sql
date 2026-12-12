-- Countit business logos (Should 18, see spec/ARCHITECTURE.md "Storage").
-- Private bucket "logos", one file per business: <business_id>/logo.jpg
-- Read: users of the business (through signed URLs). Write: the business owner only.
-- Run after policies.sql. Safe to run again.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', false, 1048576, array['image/jpeg'])
on conflict (id) do update
  set public = false, file_size_limit = 1048576, allowed_mime_types = array['image/jpeg'];

drop policy if exists logos_select on storage.objects;
create policy logos_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = public.my_business_id()::text
  );

drop policy if exists logos_insert_owner on storage.objects;
create policy logos_insert_owner on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and public.is_owner()
    and name = public.my_business_id()::text || '/logo.jpg'
  );

-- Upsert (replacing the logo) needs update too
drop policy if exists logos_update_owner on storage.objects;
create policy logos_update_owner on storage.objects
  for update to authenticated
  using (
    bucket_id = 'logos'
    and public.is_owner()
    and name = public.my_business_id()::text || '/logo.jpg'
  )
  with check (
    bucket_id = 'logos'
    and public.is_owner()
    and name = public.my_business_id()::text || '/logo.jpg'
  );
