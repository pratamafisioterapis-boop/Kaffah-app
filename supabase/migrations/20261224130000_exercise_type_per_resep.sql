-- Tipe latihan dipilih terapis per resep (plan_data.exType[kode] = 'isotonic' | 'isometric').
-- Portal dan latihan di klinik memakai pilihan itu untuk menentukan timer; kosong = tipe dari perpustakaan latihan.
-- Isi fungsi lain sama dengan yang sudah aktif (20261209120000 dan 20261209140000).

create or replace function public.portal_get_program(p_session text)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'extensions'
as $function$
declare s record; v_timer jsonb; v_type jsonb;
begin
  select * into s from public.portal_resolve_session(p_session);
  select mr.plan_data->'exTimer', mr.plan_data->'exType' into v_timer, v_type from public.medical_records mr
    where mr.patient_id = s.patient_id and jsonb_typeof(mr.plan_data->'exercises') = 'object'
      and mr.plan_data->'exercises' <> '{}'::jsonb
    order by mr.created_at desc limit 1;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'exercise_id', e.id, 'title', e.name, 'group', e.grp, 'how_to', e.how_to,
      'dose', coalesce(p.soap_dose, e.dose), 'progression', e.progression, 'caution', e.caution,
      'exercise_type', case when v_type->>e.id in ('isotonic', 'isometric') then v_type->>e.id else e.exercise_type end,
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
$function$;

create or replace function public.therapist_get_exercise_program(p_patient_id uuid)
 returns jsonb language plpgsql stable security definer set search_path to 'public'
as $function$
declare v_clinic uuid; v_timer jsonb; v_type jsonb;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  select mr.plan_data->'exTimer', mr.plan_data->'exType' into v_timer, v_type from public.medical_records mr
    where mr.patient_id = p_patient_id and jsonb_typeof(mr.plan_data->'exercises') = 'object'
      and mr.plan_data->'exercises' <> '{}'::jsonb
    order by mr.created_at desc limit 1;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'exercise_id', e.id, 'title', e.name, 'group', e.grp, 'how_to', e.how_to,
      'dose', coalesce(p.soap_dose, e.dose), 'progression', e.progression, 'caution', e.caution,
      'exercise_type', case when v_type->>e.id in ('isotonic', 'isometric') then v_type->>e.id else e.exercise_type end,
      'timer', case when jsonb_typeof(v_timer) = 'object' and jsonb_typeof(v_timer->e.id) = 'object' then v_timer->e.id else null end,
      'has_video', exists (select 1 from public.exercise_video_assets v where v.exercise_id = e.id)
                   or exists (select 1 from public.clinic_exercise_videos cv where cv.exercise_id = e.id and cv.clinic_id = v_clinic),
      'has_illustration', exists (select 1 from public.exercise_illustrations i where i.exercise_id = e.id),
      'done_today', exists (select 1 from public.clinic_exercise_sessions l
                            where l.patient_id = p_patient_id and l.exercise_id = e.id and l.done_on = current_date))
      order by e.id)
    from public.portal_program_items(p_patient_id) p
    join public.plan_exercises e on e.id = p.exercise_id), '[]'::jsonb);
end
$function$;
