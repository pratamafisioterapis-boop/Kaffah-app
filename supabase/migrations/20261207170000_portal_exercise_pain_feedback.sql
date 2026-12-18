-- Umpan balik opsional saat pasien menandai latihan selesai di portal Clinara: nyeri (NRS 0-10) + catatan.
alter table public.patient_exercise_logs add column if not exists pain_nrs smallint
  check (pain_nrs is null or (pain_nrs >= 0 and pain_nrs <= 10));
alter table public.patient_exercise_logs add column if not exists pain_note text
  check (pain_note is null or char_length(pain_note) <= 500);

drop function if exists public.portal_log_exercise(text, text, boolean, integer);
create or replace function public.portal_log_exercise(
  p_session text, p_exercise_id text, p_done boolean, p_duration integer default null,
  p_pain integer default null, p_note text default null)
returns void language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare s record;
  v_dur integer := case when p_duration is null then null else least(greatest(p_duration, 0), 7200) end;
  v_pain smallint := case when p_pain is null then null else least(greatest(p_pain, 0), 10)::smallint end;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
begin
  select * into s from public.portal_resolve_session(p_session);
  if not exists (select 1 from public.portal_program_items(s.patient_id) where exercise_id = p_exercise_id) then
    raise exception 'Latihan tidak ditemukan' using errcode = 'P0002';
  end if;
  insert into public.patient_exercise_logs (clinic_id, patient_id, exercise_id, is_done, duration_seconds, pain_nrs, pain_note)
    values (s.clinic_id, s.patient_id, p_exercise_id, coalesce(p_done, true), v_dur, v_pain, v_note)
    on conflict (patient_id, exercise_id, done_on) do update
      set is_done = excluded.is_done,
          duration_seconds = case when excluded.duration_seconds is null then patient_exercise_logs.duration_seconds
                                  else least(coalesce(patient_exercise_logs.duration_seconds, 0) + excluded.duration_seconds, 14400) end,
          pain_nrs = coalesce(excluded.pain_nrs, patient_exercise_logs.pain_nrs),
          pain_note = coalesce(excluded.pain_note, patient_exercise_logs.pain_note);
end
$$;
revoke all on function public.portal_log_exercise(text, text, boolean, integer, integer, text) from public;
grant execute on function public.portal_log_exercise(text, text, boolean, integer, integer, text) to anon, authenticated;
