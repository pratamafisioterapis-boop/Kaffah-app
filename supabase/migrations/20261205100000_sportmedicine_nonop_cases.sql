-- Sport medicine tahap 3: kasus non-operasi, fase/tonggak yang bisa diatur terapis, lingkar betis.
-- Kasus non-operasi memakai tabel postop_episodes yang sama: kolom surgery_date dipakai sebagai
-- "tanggal acuan" (tanggal cedera), sehingga semua perhitungan minggu/kepatuhan tetap jalan.
-- Tidak memakai DROP.

alter table public.postop_episodes
  add column if not exists episode_type text not null default 'postop'
    check (episode_type in ('postop','conservative')),
  add column if not exists custom_phases jsonb; -- bila terisi, menggantikan fase dari template untuk episode ini

-- Lingkar otot: paha sudah ada (thigh_girth); tambah betis.
insert into public.postop_measure_defs
 (code,name,category,regions,unit,higher_is_better,bilateral,threshold_note) values
 ('calf_girth','Lingkar betis (otot)','swelling','{knee,ankle_foot}','cm',true,true,
  'Ukur pada titik yang sama tiap kunjungan (mis. lingkar terbesar betis); bandingkan dengan sisi sehat')
on conflict (code) do nothing;

-- Template umum kasus non-operasi (draft; kerangka fase, bukan protokol bersitasi).
insert into public.postop_protocol_templates (clinic_id, region, procedure_code, name, note, phases, source_refs)
select null, v.region, v.code, v.name,
  'Kerangka umum 3 fase untuk cedera non-operasi, belum bersitasi. Atur fase dan kriteria sesuai kasus lewat "Atur fase & tonggak".',
  p.phases, '[]'::jsonb
from (values
  ('ankle_foot','ankle_sprain','Cedera ligamen pergelangan kaki (konservatif)'),
  ('hip','hamstring_strain','Strain hamstring / otot paha'),
  ('knee','knee_conservative','Cedera lutut non-operasi (ligamen/meniskus)'),
  ('shoulder','shoulder_conservative','Cedera bahu non-operasi'),
  ('other','tendinopathy','Tendinopati / overuse')
) as v(region, code, name)
cross join (select $j$[
 {"key":"acute","label":"Fase 1: Akut dan proteksi","weeks":[0,2],
  "goals":["Kendalikan nyeri dan bengkak","Pertahankan gerak yang aman"],
  "restrictions":["Hindari aktivitas yang memicu nyeri"],
  "criteria":[{"t":"Nyeri terkendali","m":"nprs"},{"t":"Bengkak terkendali","m":"swelling_girth"}]},
 {"key":"strengthen","label":"Fase 2: Pemulihan gerak dan penguatan","weeks":[2,6],
  "goals":["ROM penuh tanpa nyeri","Penguatan bertahap"],
  "restrictions":[],
  "criteria":[{"t":"ROM mendekati sisi sehat","m":"rom_flex"},{"t":"Kekuatan mendekati sisi sehat","m":"hhd_generic"}]},
 {"key":"return","label":"Fase 3: Kembali ke olahraga","weeks":[6,12],
  "goals":["Latihan spesifik olahraga","Kembali berlatih penuh"],
  "restrictions":[],
  "criteria":[{"t":"Tes fungsi sesuai olahraga tanpa nyeri"},{"t":"Kekuatan sisi cedera mendekati sisi sehat","m":"hhd_generic"}]}
]$j$::jsonb as phases) p
on conflict (procedure_code) where clinic_id is null do nothing;

-- Portal Clinara: pakai custom_phases bila ada untuk label fase.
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
    if e.custom_phases is not null and jsonb_typeof(e.custom_phases) = 'array' then
      select ph->>'label' into v_phase
        from jsonb_array_elements(e.custom_phases) ph
       where ph->>'key' = e.phase_key limit 1;
    else
      select ph->>'label' into v_phase
        from public.postop_protocol_templates t,
             jsonb_array_elements(case when jsonb_typeof(t.phases) = 'array' then t.phases else '[]'::jsonb end) ph
       where t.is_active
         and (t.id = e.template_id or (t.procedure_code = e.procedure_code and (t.clinic_id is null or t.clinic_id = e.clinic_id)))
         and ph->>'key' = e.phase_key
       order by (t.id = e.template_id) desc nulls last, (t.clinic_id is not null) desc
       limit 1;
    end if;
  end if;

  return jsonb_build_object(
    'procedure_name', e.procedure_name,
    'laterality', e.laterality,
    'surgery_date', e.surgery_date,
    'episode_type', e.episode_type,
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
