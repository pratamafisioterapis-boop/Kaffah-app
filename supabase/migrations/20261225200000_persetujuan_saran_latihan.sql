-- Persetujuan saran latihan per diagnosa (tab Saran di beranda terapis).
-- Isi `rencana` adalah salinan yang disetujui pemilik, jadi perubahan daftar latihan bawaan tidak ikut tampil sebelum disetujui lagi.
-- Tabel lain tidak diubah.
create table if not exists public.saran_latihan_disetujui (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  diagnosis_key text not null,
  rencana jsonb not null check (jsonb_typeof(rencana) = 'object'),
  approved_by_name text,
  approved_at timestamptz not null default now(),
  primary key (clinic_id, diagnosis_key)
);

alter table public.saran_latihan_disetujui enable row level security;
revoke all on public.saran_latihan_disetujui from anon, authenticated;
grant select, insert, update, delete on public.saran_latihan_disetujui to authenticated;

drop policy if exists saran_latihan_disetujui_read on public.saran_latihan_disetujui;
create policy saran_latihan_disetujui_read on public.saran_latihan_disetujui for select to authenticated using (
  clinic_id = (select get_my_clinic_id()) or (select get_my_role()) = 'super_admin'
);
drop policy if exists saran_latihan_disetujui_write on public.saran_latihan_disetujui;
create policy saran_latihan_disetujui_write on public.saran_latihan_disetujui for all to authenticated
using ((select get_my_role()) = 'super_admin' or ((select get_my_role()) = 'owner' and clinic_id = (select get_my_clinic_id())))
with check ((select get_my_role()) = 'super_admin' or ((select get_my_role()) = 'owner' and clinic_id = (select get_my_clinic_id())));
