-- "Panduan di rumah" di portal diringkas dengan aturan yang sama dengan PDF pasien (src/lib/laporanTerapi/saran.js),
-- jadi portal perlu template saran dan tanda waspada diagnosanya. Isinya teks umum per diagnosa, tanpa data pasien.
-- Kunci diagnosanya sama dengan labelPencarian (src/lib/bagianDiagnosa.js): "doms" dengan bagian betis menjadi "doms betis".
create or replace function public.portal_edukasi_acuan(p_patient uuid)
returns jsonb
language sql
stable security definer
set search_path to 'public'
as $function$
  with soap as (
    select mr.diagnosis_region r, d.diagnosis
    from medical_records mr left join daily_recaps d on d.id = mr.daily_recap_id
    where mr.patient_id = p_patient and nullif(btrim(mr.education), '') is not null
    order by mr.created_at desc limit 1
  ), label as (
    select soap.r, lower(btrim(coalesce(o.label, x.e))) as k
    from soap, jsonb_array_elements_text(case when jsonb_typeof(soap.diagnosis) = 'array' then soap.diagnosis else '[]'::jsonb end) x(e)
    left join operational_options o on o.id::text = x.e
  ), kunci as (
    select distinct coalesce(b.k, label.k) as k
    from label left join lateral (
      select e.diagnosis_key as k
      from jsonb_array_elements(case when jsonb_typeof(label.r -> label.k) = 'array' then label.r -> label.k else '[]'::jsonb end) y
      join diagnosis_education e on e.diagnosis_key = label.k || ' ' || coalesce(y ->> 'bagian', y ->> 'sendi')
    ) b on true
  )
  select coalesce(jsonb_agg(jsonb_build_object('advice', e.advice, 'red', coalesce(to_jsonb(l.items), '[]'::jsonb))), '[]'::jsonb)
  from kunci join diagnosis_education e on e.diagnosis_key = kunci.k
  left join education_lists l on l.id = e.red_list
$function$;
revoke all on function public.portal_edukasi_acuan(uuid) from public, anon, authenticated;

-- Hanya menambah satu isian 'edukasi_acuan' ke portal_get_home; isi lainnya dibiarkan persis seperti yang sedang berjalan.
do $do$
declare
  v_def text := pg_get_functiondef('public.portal_get_home(text)'::regprocedure);
  v_lama text := '''latest_education'', left(v_edu, 4000),';
begin
  if v_def like '%edukasi_acuan%' then return; end if;
  if position(v_lama in v_def) = 0 then raise exception 'portal_get_home berubah, sesuaikan migrasi ini'; end if;
  execute replace(v_def, v_lama, v_lama || ' ''edukasi_acuan'', public.portal_edukasi_acuan(s.patient_id),');
end
$do$;
