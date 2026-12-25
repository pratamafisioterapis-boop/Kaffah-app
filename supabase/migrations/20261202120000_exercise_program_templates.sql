-- Paket program latihan milik klinik: set latihan + dosis yang bisa dipakai ulang di Plan SOAP.
-- items: [{ "id": "<plan_exercises.id>", "dose": "3 x 10" }]
create table if not exists public.exercise_program_templates (
  id          uuid primary key default gen_random_uuid(),
  clinic_id   uuid not null references public.clinics(id) on delete cascade,
  name        text not null check (length(btrim(name)) > 0),
  items       jsonb not null default '[]'::jsonb,
  created_by  uuid references auth.users(id) default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists exercise_program_templates_clinic_idx on public.exercise_program_templates(clinic_id, name);

alter table public.exercise_program_templates enable row level security;
create policy "exercise_program_templates_rw" on public.exercise_program_templates
  for all to authenticated
  using ((select public.get_my_role()) = 'super_admin'
         or (clinic_id = (select public.get_my_clinic_id())
             and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist')))
  with check ((select public.get_my_role()) = 'super_admin'
         or (clinic_id = (select public.get_my_clinic_id())
             and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist')));
