-- Mode hitung set di portal pasien: jumlah set yang benar-benar dikerjakan dan targetnya (null = dosis tidak menyebut jumlah set).
alter table public.patient_exercise_logs
  add column if not exists sets_done smallint check (sets_done between 0 and 99),
  add column if not exists sets_target smallint check (sets_target between 1 and 99);

-- Parameter baru punya nilai bawaan, jadi aplikasi versi lama tetap bisa memanggilnya. Fungsi lama dihapus agar tidak ada dua versi.
drop function if exists public.portal_log_exercise(text, text, boolean, integer, integer, text);
create or replace function public.portal_log_exercise(
  p_session text, p_exercise_id text, p_done boolean, p_duration integer default null,
  p_pain integer default null, p_note text default null, p_sets integer default null, p_sets_target integer default null)
 returns void language plpgsql security definer set search_path to 'public', 'extensions'
as $function$
declare s record;
  v_dur integer := case when p_duration is null then null else least(greatest(p_duration, 0), 7200) end;
  v_pain smallint := case when p_pain is null then null else least(greatest(p_pain, 0), 10)::smallint end;
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
  v_sets smallint := case when p_sets is null then null else least(greatest(p_sets, 0), 99)::smallint end;
  v_target smallint := case when p_sets is null or p_sets_target is null then null else least(greatest(p_sets_target, 1), 99)::smallint end;
begin
  select * into s from public.portal_resolve_session(p_session);
  if not exists (select 1 from public.portal_program_items(s.patient_id) where exercise_id = p_exercise_id) then
    raise exception 'Latihan tidak ditemukan' using errcode = 'P0002';
  end if;
  insert into public.patient_exercise_logs (clinic_id, patient_id, exercise_id, is_done, duration_seconds, pain_nrs, pain_note, sets_done, sets_target)
    values (s.clinic_id, s.patient_id, p_exercise_id, coalesce(p_done, true), v_dur, v_pain, v_note, v_sets, v_target)
    on conflict (patient_id, exercise_id, done_on) do update
      set is_done = excluded.is_done,
          duration_seconds = case when excluded.duration_seconds is null then patient_exercise_logs.duration_seconds
                                  else least(coalesce(patient_exercise_logs.duration_seconds, 0) + excluded.duration_seconds, 14400) end,
          pain_nrs = coalesce(excluded.pain_nrs, patient_exercise_logs.pain_nrs),
          pain_note = coalesce(excluded.pain_note, patient_exercise_logs.pain_note),
          -- dibatalkan = set dikosongkan; diulang di hari yang sama = ambil yang terbanyak
          sets_done = case when not excluded.is_done then null
                           else greatest(excluded.sets_done, patient_exercise_logs.sets_done) end,
          sets_target = case when not excluded.is_done then null
                             else coalesce(excluded.sets_target, patient_exercise_logs.sets_target) end;
end
$function$;
revoke all on function public.portal_log_exercise(text, text, boolean, integer, integer, text, integer, integer) from public;
grant execute on function public.portal_log_exercise(text, text, boolean, integer, integer, text, integer, integer) to anon, authenticated;
