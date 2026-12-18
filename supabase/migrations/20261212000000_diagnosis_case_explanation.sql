-- Penjelasan kasus per diagnosa (untuk laporan pasien): gambaran kasus, mekanisme,
-- penyebab, faktor risiko, serta rujukan jurnal yang bisa diverifikasi (PMID).
-- Kunci = diagnosis_education.diagnosis_key (huruf kecil), sama dengan yang dipakai getEducationForDiagnoses.
-- Isi disusun dari abstrak PubMed; status 'draft' sampai ditinjau terapis (reviewed_by / reviewed_at).

create table if not exists public.diagnosis_case_explanation (
  diagnosis_key   text primary key references public.diagnosis_education(diagnosis_key) on update cascade on delete cascade,
  overview        text not null,               -- penjelasan kasus singkat (bahasa awam)
  mechanism       text,                        -- mekanisme / patofisiologi
  causes          text[] not null default '{}',-- penyebab
  risk_factors    text[] not null default '{}',-- faktor risiko
  references_json jsonb  not null default '[]',-- [{pmid, title, journal, year}]
  status          text   not null default 'draft' check (status in ('draft','reviewed')),
  reviewed_by     text,
  reviewed_at     timestamptz,
  updated_at      timestamptz not null default now()
);

alter table public.diagnosis_case_explanation enable row level security;

-- Baca untuk user terautentikasi (sama seperti diagnosis_education); tulis hanya lewat service role / migrasi.
create policy "dce_read_authenticated" on public.diagnosis_case_explanation
  for select to authenticated using (true);
