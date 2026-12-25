-- Analisis gerak (postur, jalan, lari treadmill) untuk klinik sport medicine.
-- Pose dibaca di perangkat terapis; yang disimpan hanya ukuran hasil, grafik ringkas, dan satu gambar kecil.
-- Video tidak pernah diunggah.

create table if not exists public.movement_analyses (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  kind text not null check (kind in ('posture', 'walk', 'run')),
  view text not null check (view in ('front', 'back', 'side')),
  metrics jsonb not null default '[]'::jsonb,
  series jsonb,
  notes jsonb not null default '[]'::jsonb,
  quality jsonb,
  thumb text,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists movement_analyses_patient_idx on public.movement_analyses (patient_id, created_at desc);
alter table public.movement_analyses enable row level security;

create policy movement_analyses_select on public.movement_analyses for select to authenticated
  using ((select get_my_role()) = 'super_admin'
      or (clinic_id = (select get_my_clinic_id())
          and (select get_my_role()) in ('owner','admin','clinic_admin','therapist','physiotherapist')));
create policy movement_analyses_write on public.movement_analyses for all to authenticated
  using (clinic_id = (select get_my_clinic_id())
         and (select get_my_role()) in ('owner','admin','clinic_admin','therapist','physiotherapist'))
  with check (clinic_id = (select get_my_clinic_id())
         and (select get_my_role()) in ('owner','admin','clinic_admin','therapist','physiotherapist'));
