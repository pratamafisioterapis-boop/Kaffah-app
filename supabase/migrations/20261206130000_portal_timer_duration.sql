-- Timer latihan portal: (1) lama latihan yang benar-benar dijalani pasien dicatat di patient_exercise_logs,
-- (2) pengaturan timer per latihan dari terapis (plan_data.exTimer[kode]) ikut dikirim ke portal.

alter table public.patient_exercise_logs add column if not exists duration_seconds integer
  check (duration_seconds is null or (duration_seconds >= 0 and duration_seconds <= 14400));

drop function if exists public.portal_log_exercise(text, text, boolean);
create or replace function public.portal_log_exercise(p_session text, p_exercise_id text, p_done boolean, p_duration integer default null)
returns void language plpgsql security definer set search_path to 'public', 'extensions' as $$
declare s record; v_dur integer := case when p_duration is null then null else least(greatest(p_duration, 0), 7200) end;
begin
  select * into s from public.portal_resolve_session(p_session);
  if not exists (select 1 from public.portal_program_items(s.patient_id) where exercise_id = p_exercise_id) then
    raise exception 'Latihan tidak ditemukan' using errcode = 'P0002';
  end if;
  insert into public.patient_exercise_logs (clinic_id, patient_id, exercise_id, is_done, duration_seconds)
    values (s.clinic_id, s.patient_id, p_exercise_id, coalesce(p_done, true), v_dur)
    on conflict (patient_id, exercise_id, done_on) do update
      set is_done = excluded.is_done,
          duration_seconds = case when excluded.duration_seconds is null then patient_exercise_logs.duration_seconds
                                  else least(coalesce(patient_exercise_logs.duration_seconds, 0) + excluded.duration_seconds, 14400) end;
end
$$;
revoke all on function public.portal_log_exercise(text, text, boolean, integer) from public;
grant execute on function public.portal_log_exercise(text, text, boolean, integer) to anon, authenticated;

create or replace function public.portal_get_program(p_session text)
returns jsonb language plpgsql stable security definer set search_path to 'public', 'extensions' as $$
declare s record; v_timer jsonb;
begin
  select * into s from public.portal_resolve_session(p_session);
  -- pengaturan timer dari rekam medis terbaru yang berisi latihan (sama dengan portal_program_items)
  select mr.plan_data->'exTimer' into v_timer from public.medical_records mr
    where mr.patient_id = s.patient_id and jsonb_typeof(mr.plan_data->'exercises') = 'object'
      and mr.plan_data->'exercises' <> '{}'::jsonb
    order by mr.created_at desc limit 1;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'exercise_id', e.id, 'title', e.name, 'group', e.grp, 'how_to', e.how_to,
      'dose', coalesce(p.soap_dose, e.dose), 'progression', e.progression, 'caution', e.caution,
      'timer', case when jsonb_typeof(v_timer) = 'object' and jsonb_typeof(v_timer->e.id) = 'object' then v_timer->e.id else null end,
      'has_video', exists (select 1 from public.exercise_video_assets v where v.exercise_id = e.id)
                   or exists (select 1 from public.clinic_exercise_videos cv where cv.exercise_id = e.id and cv.clinic_id = s.clinic_id),
      'has_illustration', exists (select 1 from public.exercise_illustrations i where i.exercise_id = e.id),
      'done_today', exists (select 1 from public.patient_exercise_logs l
                            where l.patient_id = s.patient_id and l.exercise_id = e.id and l.done_on = current_date and l.is_done))
      order by e.id)
    from public.portal_program_items(s.patient_id) p
    join public.plan_exercises e on e.id = p.exercise_id), '[]'::jsonb);
end
$$;
