-- Paket latihan bisa ditandai untuk prosedur + fase pasca operasi (NULL = paket umum).
-- procedure_code mengikuti postop_protocol_templates.procedure_code; phase_key mengikuti key fase di template itu.
alter table public.exercise_program_templates add column if not exists procedure_code text;
alter table public.exercise_program_templates add column if not exists phase_key text;
create index if not exists exercise_program_templates_phase_idx
  on public.exercise_program_templates(clinic_id, procedure_code, phase_key) where procedure_code is not null;
