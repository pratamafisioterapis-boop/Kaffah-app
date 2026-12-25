-- Portal pasien: kemajuan aktivitas (plan_data.aktivitas) ikut di tiap sesi.
create or replace function public.portal_get_progress(p_session text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'extensions'
as $function$
declare s record; v_cur int;
begin
  select * into s from public.portal_resolve_session(p_session);
  select max(episode_no) into v_cur from public.portal_patient_episodes(s.patient_id);
  return jsonb_build_object(
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('no', n, 'date', d, 'vas', vas, 'update', upd, 'vas_after', sesudah, 'after', temuan, 'aktivitas', aktivitas) order by n)
      from (select row_number() over (order by e.session_date, e.created_at) as n,
                   e.session_date as d,
                   public.portal_extract_nprs(mr.objective) as vas,
                   public.portal_extract_update(mr.objective) as upd,
                   st.nyeri as sesudah, st.temuan, mr.plan_data -> 'aktivitas' as aktivitas
            from public.portal_patient_episodes(s.patient_id) e
            join public.medical_records mr on mr.id = e.record_id
            left join public.soap_setelah_terapi st on st.medical_record_id = mr.id
            where e.episode_no = v_cur) x), '[]'::jsonb),
    -- letak keluhan dari catatan terbaru episode ini yang menyebutkannya
    'area', (select public.portal_extract_area(mr.subjective)
             from public.portal_patient_episodes(s.patient_id) e
             join public.medical_records mr on mr.id = e.record_id
             where e.episode_no = v_cur and public.portal_extract_area(mr.subjective) is not null
             order by e.session_date desc, e.created_at desc limit 1),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object(
          'no', h.episode_no, 'label', h.label, 'started_on', h.started_on, 'ended_on', h.ended_on,
          'sessions', h.sessions, 'onset_date', h.onset_date, 'onset_exact', h.onset_exact,
          'vas_first', h.vas_first, 'vas_last', h.vas_last, 'is_current', h.is_current)
        order by h.episode_no desc)
      from public.portal_diagnosis_episodes(s.patient_id) h), '[]'::jsonb));
end
$function$;
