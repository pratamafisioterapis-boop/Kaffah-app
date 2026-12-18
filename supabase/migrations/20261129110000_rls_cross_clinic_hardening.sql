-- Audit keamanan: tutup kebocoran RLS lintas klinik. Idempoten.
-- Hasil uji impersonasi: data pasien/rekap/appointment/rekam medis sudah terisolasi; yang bocor
-- adalah users, operational_options, soap_lock_settings, clinic_images (baca), audit_logs &
-- medical_records (sisip), serta tabel tanpa clinic_id yang terbuka bagi semua user login.

-- 1) users: admin/owner hanya melihat akun kliniknya sendiri (super_admin tetap semua).
drop policy if exists "users_select" on public.users;
create policy "users_select" on public.users for select to public
using (
  (select get_my_role()) = 'super_admin'
  or (select auth.uid()) = id
  or ((select get_my_role()) in ('admin','owner','clinic_admin')
      and clinic_id = (select get_my_clinic_id()))
);

-- 2) operational_options, soap_lock_settings, clinic_images: baca terbuka hanya untuk anon
--    (halaman booking/invoice publik); user login dibatasi ke kliniknya lewat policy per-klinik.
drop policy if exists "Allow authenticated to select operational_options" on public.operational_options;
drop policy if exists "Allow public read operational_options" on public.operational_options;
drop policy if exists "operational_options_anon_read" on public.operational_options;
create policy "operational_options_anon_read" on public.operational_options for select to anon using (true);

drop policy if exists "Public read soap lock settings" on public.soap_lock_settings;
drop policy if exists "soap_lock_settings_anon_read" on public.soap_lock_settings;
drop policy if exists "soap_lock_settings_own_clinic_read" on public.soap_lock_settings;
create policy "soap_lock_settings_anon_read" on public.soap_lock_settings for select to anon using (true);
create policy "soap_lock_settings_own_clinic_read" on public.soap_lock_settings for select to authenticated
using ((select get_my_role()) = 'super_admin' or clinic_id = (select get_my_clinic_id()));

drop policy if exists "Public read access for clinic images" on public.clinic_images;
drop policy if exists "clinic_images_anon_read" on public.clinic_images;
drop policy if exists "clinic_images_own_clinic_read" on public.clinic_images;
create policy "clinic_images_anon_read" on public.clinic_images for select to anon using (true);
create policy "clinic_images_own_clinic_read" on public.clinic_images for select to authenticated
using ((select get_my_role()) = 'super_admin' or clinic_id = (select get_my_clinic_id()));

-- 3) audit_logs & medical_records: sisip/ubah tidak boleh menunjuk klinik lain.
drop policy if exists "Enable insert for authenticated users" on public.audit_logs;
create policy "Enable insert for authenticated users" on public.audit_logs for insert to public
with check (
  (select auth.role()) = 'authenticated'
  and (clinic_id is null
       or clinic_id = (select get_my_clinic_id())
       or (select get_my_role()) = 'super_admin')
);

drop policy if exists "Therapist can insert own SOAP" on public.medical_records;
create policy "Therapist can insert own SOAP" on public.medical_records for insert to public
with check (
  created_by = (select auth.uid())
  and (clinic_id is null
       or clinic_id = (select get_my_clinic_id())
       or (select get_my_role()) = 'super_admin')
);

drop policy if exists "Therapist can update own SOAP" on public.medical_records;
create policy "Therapist can update own SOAP" on public.medical_records for update to public
using (created_by = (select auth.uid()))
with check (
  created_by = (select auth.uid())
  and (clinic_id is null
       or clinic_id = (select get_my_clinic_id())
       or (select get_my_role()) = 'super_admin')
);

-- 4) Tabel lama tanpa clinic_id (kosong & tidak dipakai kode): cabut akses user login.
--    RLS tetap aktif tanpa policy = hanya service_role.
drop policy if exists "Enable all access for authenticated users" on public.packages;
drop policy if exists "Authenticated users can manage package shares" on public.package_shares;
drop policy if exists "authenticated_only_package_shares" on public.package_shares;
drop policy if exists "Authenticated users can manage usage history" on public.package_usage_history;
drop policy if exists "authenticated_only_package_usage_history" on public.package_usage_history;

-- image_types: semua user login boleh membaca, hanya super_admin yang mengubah.
drop policy if exists "authenticated_only_image_types" on public.image_types;
drop policy if exists "image_types_read" on public.image_types;
drop policy if exists "image_types_super_admin_write" on public.image_types;
create policy "image_types_read" on public.image_types for select to authenticated using (true);
create policy "image_types_super_admin_write" on public.image_types for all to authenticated
using ((select get_my_role()) = 'super_admin') with check ((select get_my_role()) = 'super_admin');

-- 5) admin_accounting_report: batasi per klinik.
drop policy if exists "Admins manage own reports" on public.admin_accounting_report;
drop policy if exists "Owners view all admin reports" on public.admin_accounting_report;
create policy "Admins manage own reports" on public.admin_accounting_report for all to public
using (
  (select get_my_role()) = 'super_admin'
  or (clinic_id = (select get_my_clinic_id())
      and (created_by = (select auth.uid()) or (select get_my_role()) in ('admin','clinic_admin')))
)
with check (
  (select get_my_role()) = 'super_admin'
  or (clinic_id = (select get_my_clinic_id())
      and (created_by = (select auth.uid()) or (select get_my_role()) in ('admin','clinic_admin')))
);
create policy "Owners view all admin reports" on public.admin_accounting_report for select to public
using (
  (select get_my_role()) = 'super_admin'
  or ((select get_my_role()) = 'owner' and clinic_id = (select get_my_clinic_id()))
);
