-- Izinkan owner klinik Kaffah dan super_admin mereview/mengedit penjelasan kasus
-- (tandai 'reviewed', perbaiki teks). Baca tetap untuk semua pengguna terautentikasi.
create policy "dce_review_update" on public.diagnosis_case_explanation for update to authenticated
  using (
    public.get_my_role() = 'super_admin'
    or (public.get_my_role() = 'owner' and public.get_my_clinic_id() = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid)
  )
  with check (
    public.get_my_role() = 'super_admin'
    or (public.get_my_role() = 'owner' and public.get_my_clinic_id() = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid)
  );
