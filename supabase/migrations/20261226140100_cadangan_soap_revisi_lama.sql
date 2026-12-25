-- Enam SOAP yang direvisi terapis sebelum 26 Des 2026: teks Plan sudah baru, plan_data masih lama, jadi portal
-- dan PDF pasien menampilkan tindakan dan latihan lama. Cadangan baris utuh sebelum disamakan.
-- Penyamaannya dijalankan sekali di database (tercatat di soap_revisions, revised_by kosong).
create table if not exists public.bak_20261226_soap_revisi (
  medical_record_id uuid primary key,
  clinic_id uuid not null,
  baris_penuh jsonb not null,
  dicadangkan_at timestamptz not null default now()
);
alter table public.bak_20261226_soap_revisi enable row level security;
revoke all on public.bak_20261226_soap_revisi from anon, authenticated;
grant select on public.bak_20261226_soap_revisi to authenticated;
drop policy if exists bak_soap_revisi_owner on public.bak_20261226_soap_revisi;
create policy bak_soap_revisi_owner on public.bak_20261226_soap_revisi for select to authenticated
  using (clinic_id = (select get_my_clinic_id()) and (select get_my_role()) = 'owner');
