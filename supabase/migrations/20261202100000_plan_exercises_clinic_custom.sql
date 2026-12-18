-- Exercise buatan klinik sendiri (bila tidak ada di katalog). Disimpan di plan_exercises dengan clinic_id,
-- sehingga pencarian, program pasien Clinara, centang latihan (FK patient_exercise_logs), dan PDF SOAP
-- langsung bekerja. clinic_id NULL = katalog global (perilaku lama tidak berubah).
alter table public.plan_exercises add column if not exists clinic_id uuid references public.clinics(id) on delete cascade;
create index if not exists plan_exercises_clinic_idx on public.plan_exercises(clinic_id) where clinic_id is not null;

-- Baca: katalog global + milik klinik sendiri (super_admin melihat semua). Sebelumnya: using (true).
drop policy if exists "plan_exercises_read" on public.plan_exercises;
create policy "plan_exercises_read" on public.plan_exercises for select to authenticated
  using (clinic_id is null
         or clinic_id = (select public.get_my_clinic_id())
         or (select public.get_my_role()) = 'super_admin');

-- Tambah/ubah hanya untuk klinik sendiri oleh owner, admin, atau terapis. Hapus tidak diizinkan (dirujuk log pasien).
create policy "plan_exercises_clinic_insert" on public.plan_exercises for insert to authenticated
  with check (clinic_id is not null
              and clinic_id = (select public.get_my_clinic_id())
              and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist'));
create policy "plan_exercises_clinic_update" on public.plan_exercises for update to authenticated
  using (clinic_id is not null
         and clinic_id = (select public.get_my_clinic_id())
         and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist'))
  with check (clinic_id is not null
              and clinic_id = (select public.get_my_clinic_id())
              and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist'));
