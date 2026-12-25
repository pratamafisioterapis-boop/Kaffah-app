-- Cadangan SOAP Kaffah sebelum salinan sesi lalu (tanda vital, nyeri, paragraf dobel) dirapikan.
-- Sudah terpasang di database 25 Des 2026. Isi sebelum/sesudah juga tercatat di soap_revisions.
create table if not exists public.bak_20261225_soap_rapi (
  medical_record_id uuid primary key,
  clinic_id uuid not null,
  aturan text[] not null,
  subjective_lama text, objective_lama text,
  subjective_baru text, objective_baru text,
  baris_penuh jsonb not null,
  dicadangkan_at timestamptz not null default now()
);
alter table public.bak_20261225_soap_rapi enable row level security;
revoke all on public.bak_20261225_soap_rapi from anon, authenticated;
grant select on public.bak_20261225_soap_rapi to authenticated;
drop policy if exists bak_soap_rapi_owner on public.bak_20261225_soap_rapi;
create policy bak_soap_rapi_owner on public.bak_20261225_soap_rapi for select to authenticated
  using (clinic_id = (select get_my_clinic_id()) and (select get_my_role()) = 'owner');
