-- Portal Clinara: ringkasan pemulihan pasca operasi untuk pasien (episode aktif terbaru).
-- Hanya data yang aman dan bermakna bagi pasien: prosedur, minggu sejak operasi, nama fase yang
-- ditetapkan terapis, batasan dari operator, dan deret pengukuran. Tanpa kriteria/ambang template
-- (masih draft) dan tanpa LSI. Pola sama dengan portal_get_goals: sesi dicek lewat portal_resolve_session.
-- Tidak memakai DROP.
create or replace function public.portal_get_postop(p_session text)
returns jsonb
language plpgsql security definer stable
set search_path = public, extensions
as $fn$
declare
  s record;
  e record;
  v_phase text;
begin
  select * into s from public.portal_resolve_session(p_session);

  select * into e from public.postop_episodes
   where patient_id = s.patient_id and clinic_id = s.clinic_id and status = 'active'
   order by surgery_date desc limit 1;
  if not found then return null; end if;

  if e.phase_key is not null then
    select ph->>'label' into v_phase
      from public.postop_protocol_templates t,
           jsonb_array_elements(case when jsonb_typeof(t.phases) = 'array' then t.phases else '[]'::jsonb end) ph
     where t.is_active
       and (t.id = e.template_id or (t.procedure_code = e.procedure_code and (t.clinic_id is null or t.clinic_id = e.clinic_id)))
       and ph->>'key' = e.phase_key
     order by (t.id = e.template_id) desc nulls last, (t.clinic_id is not null) desc
     limit 1;
  end if;

  return jsonb_build_object(
    'procedure_name', e.procedure_name,
    'laterality', e.laterality,
    'surgery_date', e.surgery_date,
    'phase_label', v_phase,
    'restrictions', nullif(left(btrim(coalesce(e.surgeon_restrictions, '')), 1000), ''),
    'measures', coalesce((
      select jsonb_agg(jsonb_build_object(
          'code', m.code, 'name', m.name, 'unit', m.unit,
          'higher_is_better', m.higher_is_better, 'bilateral', m.bilateral,
          'scale_max', m.scale_max,
          'points', m.points)
        order by m.last_on desc, m.name)
      from (
        select d.code, d.name, d.unit, d.higher_is_better, d.bilateral, d.scale_max,
               max(x.measured_at) as last_on,
               (select jsonb_agg(jsonb_build_object('d', p.measured_at, 'op', p.op, 'contra', p.contra) order by p.measured_at)
                  from (
                    select pm.measured_at,
                           max(pm.value) filter (where pm.side in ('operated', 'na')) as op,
                           max(pm.value) filter (where pm.side = 'contralateral') as contra
                      from public.postop_measurements pm
                     where pm.episode_id = e.id and pm.measure_code = d.code and pm.value is not null
                     group by pm.measured_at
                     order by pm.measured_at desc limit 30) p) as points
          from public.postop_measure_defs d
          join public.postop_measurements x on x.measure_code = d.code and x.episode_id = e.id and x.value is not null
         group by d.code, d.name, d.unit, d.higher_is_better, d.bilateral, d.scale_max
         order by max(x.measured_at) desc
         limit 8) m), '[]'::jsonb)
  );
end
$fn$;

grant execute on function public.portal_get_postop(text) to anon;
