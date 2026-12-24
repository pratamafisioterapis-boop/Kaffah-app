-- Gambar anatomi portal pasien untuk diagnosis otot tanpa lokasi (myofascial pain syndrome, DOMS, myalgia).
-- Yang dikirim hanya nama bagian tubuh dari catatan keluhan ("leher kanan, punggung atas"), bukan isi catatannya.
-- Istilah hasilnya dibaca bagianKeluhan() di src/components/portal/sendi3d/bagian.js.
create or replace function public.portal_extract_area(p_text text)
returns text
language sql immutable
set search_path to 'public'
as $fn$
  with cocok as (
    select n, m[1] as kata, m[2] as sisi
    from regexp_matches(regexp_replace(lower(p_text), '\s+', ' ', 'g'),
      '\m(telapak kaki|pergelangan kaki|ankle|tulang kering|tungkai bawah|tungkai|kaki|betis|gastroc\w*|soleus|calf|paha|quadri\w*|hamstring|lutut|knee|bokong|pantat|glut\w*|piriformis|punggung bawah|pinggang|lumb\w*|erector\w*|low(?:er)? back|punggung atas|punggung|upper back|belikat|s[ck]apula|rhomboid|thora[ck]\w*|bahu|shoulder|deltoid|siku|lengan bawah|(?:upper )?trape[sz]\w*|leher|tengkuk|pundak|cervic\w*|servi[ck]\w*|neck)'
      || '(?: (?:bagian|sebelah|sisi|atas|bawah))*'
      || '(?: (kanan|kiri|dextra|sinistra)\M(?! ?(?:dan|&|/|,|maupun)? ?(?:kanan|kiri|dextra|sinistra)))?', 'g') with ordinality as t(m, n)
  ), area as (
    select n, case
        when kata = 'telapak kaki' then 'telapak kaki'
        when kata in ('pergelangan kaki', 'ankle') then 'pergelangan kaki'
        when kata = 'tulang kering' then 'tulang kering'
        when kata ~ '^(tungkai|kaki)' then 'tungkai'
        when kata ~ '^(betis|gastroc|soleus|calf)' then 'betis'
        when kata ~ '^(paha|quadri|hamstring)' then 'paha'
        when kata ~ '^(lutut|knee)' then 'lutut'
        when kata ~ '^(bokong|pantat|glut|piri)' then 'bokong'
        when kata ~ '^(punggung bawah|pinggang|lumb|erector|low)' then 'pinggang'
        when kata ~ '^(punggung|upper back|belikat|s[ck]apula|rhomboid|thora)' then 'punggung atas'
        when kata ~ '^(bahu|shoulder|deltoid)' then 'bahu'
        when kata ~ '^(siku|lengan)' then 'siku'
        else 'leher' end as nama,
      case when sisi in ('kanan', 'dextra') then ' kanan' when sisi is not null then ' kiri' else '' end as sisi
    from cocok
  )
  select string_agg(nama || sisi, ', ' order by n)
  from (select distinct on (nama) nama, sisi, n from area order by nama, n) u
$fn$;
revoke all on function public.portal_extract_area(text) from public, anon, authenticated;

create or replace function public.portal_get_progress(p_session text)
returns jsonb
language plpgsql stable security definer
set search_path to 'public', 'extensions'
as $fn$
declare s record; v_cur int;
begin
  select * into s from public.portal_resolve_session(p_session);
  select max(episode_no) into v_cur from public.portal_patient_episodes(s.patient_id);
  return jsonb_build_object(
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('no', n, 'date', d, 'vas', vas, 'update', upd) order by n)
      from (select row_number() over (order by e.session_date, e.created_at) as n,
                   e.session_date as d,
                   public.portal_extract_nprs(mr.objective) as vas,
                   public.portal_extract_update(mr.objective) as upd
            from public.portal_patient_episodes(s.patient_id) e
            join public.medical_records mr on mr.id = e.record_id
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
$fn$;
