-- Lama pengisian SOAP baru (klinik Kaffah), untuk menilai apakah alur SOAP makin cepat.
-- Satu baris per SOAP, tidak menyimpan data pasien. Tabel lain tidak diubah.
create table if not exists public.soap_fill_times (
  medical_record_id uuid primary key references public.medical_records(id) on delete cascade,
  clinic_id uuid not null,
  visit_kind text not null check (visit_kind in ('pasien_baru', 'lanjutan', 'tambah', 'kambuh', 'baru')),
  opened_at timestamptz not null,
  saved_at timestamptz not null default now(),
  active_seconds integer not null check (active_seconds between 0 and 86400)
);
create index if not exists soap_fill_times_clinic_saved_idx on public.soap_fill_times (clinic_id, saved_at desc);

alter table public.soap_fill_times enable row level security;
revoke all on public.soap_fill_times from anon, authenticated;
grant select, insert on public.soap_fill_times to authenticated;

drop policy if exists soap_fill_times_insert on public.soap_fill_times;
create policy soap_fill_times_insert on public.soap_fill_times for insert to authenticated with check (
  clinic_id = (select get_my_clinic_id())
  and exists (select 1 from public.medical_records m where m.id = medical_record_id
    and (m.created_by = (select auth.uid()) or m.filled_by_admin_id = (select auth.uid())))
);
drop policy if exists soap_fill_times_read on public.soap_fill_times;
create policy soap_fill_times_read on public.soap_fill_times for select to authenticated using (
  (select get_my_role()) = 'super_admin'
  or ((select get_my_role()) = 'owner' and clinic_id = (select get_my_clinic_id()))
);
