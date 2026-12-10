-- Audit keamanan: storage. Idempoten.
drop policy if exists "Public View Remuneration Proofs" on storage.objects;
drop policy if exists "Authenticated Delete" on storage.objects;
drop policy if exists "Images Authenticated Delete" on storage.objects;
drop policy if exists "invoices_authenticated_delete" on storage.objects;
drop policy if exists "Authenticated Update" on storage.objects;
drop policy if exists "media_assets_update_owner_or_staff" on storage.objects;
create policy "media_assets_update_owner_or_staff" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'media-assets'
    and (owner_id = (select auth.uid())::text
         or (select get_my_role()) in ('owner','admin','clinic_admin','super_admin'))
  )
  with check (bucket_id = 'media-assets');
