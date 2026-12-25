-- Riwayat perubahan panggilan pasien (nickname).
-- sync_logs hanya mencatat bahwa baris berubah, tanpa isi. Saat panggilan yang diisi admin tertimpa
-- (form edit menyusun ulang dari kata pertama nama), tidak ada jejak nilai lama maupun pengubahnya.
-- Tabel ini menyimpan nilai lama, nilai baru, pengubah, dan waktunya, sehingga bisa dipulihkan.

create table if not exists public.patient_nickname_history (
  id bigint generated always as identity primary key,
  patient_id uuid not null references public.patients(id) on delete cascade,
  clinic_id uuid,
  old_nickname text,
  new_nickname text,
  changed_by uuid,
  changed_at timestamptz not null default now()
);

comment on table public.patient_nickname_history is
  'Jejak perubahan patients.nickname. changed_by = auth.uid(); NULL = sistem (cron, migrasi, service role).';

create index if not exists patient_nickname_history_patient_idx
  on public.patient_nickname_history (patient_id, changed_at desc);

alter table public.patient_nickname_history enable row level security;

revoke all on public.patient_nickname_history from public, anon, authenticated;
grant select on public.patient_nickname_history to authenticated;

drop policy if exists clinic_read_nickname_history on public.patient_nickname_history;
create policy clinic_read_nickname_history on public.patient_nickname_history
  for select to authenticated
  using ((select public.get_my_role()) = 'super_admin' or clinic_id = (select public.get_my_clinic_id()));

create or replace function public.log_patient_nickname_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into patient_nickname_history (patient_id, clinic_id, old_nickname, new_nickname, changed_by)
  values (new.id, new.clinic_id, old.nickname, new.nickname, auth.uid());
  return null;
end;
$$;

revoke all on function public.log_patient_nickname_change() from public, anon, authenticated;

-- Tanpa "of nickname": awalan juga bisa diubah trigger usia saat hanya tanggal lahir yang disimpan.
drop trigger if exists trg_log_patient_nickname_change on public.patients;
create trigger trg_log_patient_nickname_change
  after update on public.patients
  for each row
  when (old.nickname is distinct from new.nickname)
  execute function public.log_patient_nickname_change();
