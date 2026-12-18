-- Fase pemulihan untuk kartu "Minggu ke-N" di portal pasien: nomor fase, jumlah fase, dan nama fase.
-- Fase memakai phase_key kasus bila diisi; bila tidak, ditentukan dari minggu sejak operasi menurut jadwal template.
create or replace function public.portal_get_phase(p_session text)
returns jsonb
language plpgsql security definer stable
set search_path = public, extensions
as $fn$
declare
  s record; e record; v_phases jsonb; v_w int; v_no int; v_label text; v_total int;
begin
  select * into s from public.portal_resolve_session(p_session);
  select * into e from public.postop_episodes
   where patient_id = s.patient_id and clinic_id = s.clinic_id and status = 'active'
   order by surgery_date desc limit 1;
  if not found then return null; end if;

  if e.custom_phases is not null and jsonb_typeof(e.custom_phases) = 'array' then
    v_phases := e.custom_phases;
  else
    select t.phases into v_phases
      from public.postop_protocol_templates t
     where t.is_active and jsonb_typeof(t.phases) = 'array'
       and (t.id = e.template_id or (t.procedure_code = e.procedure_code and (t.clinic_id is null or t.clinic_id = e.clinic_id)))
     order by (t.id = e.template_id) desc nulls last, (t.clinic_id is not null) desc
     limit 1;
  end if;
  if v_phases is null or jsonb_typeof(v_phases) <> 'array' or jsonb_array_length(v_phases) = 0 then return null; end if;
  v_total := jsonb_array_length(v_phases);
  v_w := greatest(0, floor((current_date - e.surgery_date) / 7.0))::int;

  if e.phase_key is not null then
    select x.ord::int, x.ph->>'label' into v_no, v_label
      from jsonb_array_elements(v_phases) with ordinality as x(ph, ord)
     where x.ph->>'key' = e.phase_key limit 1;
  end if;
  if v_no is null then
    select x.ord::int, x.ph->>'label' into v_no, v_label
      from jsonb_array_elements(v_phases) with ordinality as x(ph, ord)
     where jsonb_typeof(x.ph->'weeks') = 'array'
       and v_w >= (x.ph->'weeks'->>0)::numeric and v_w < (x.ph->'weeks'->>1)::numeric
     order by x.ord limit 1;
  end if;
  if v_no is null then
    select x.ord::int, x.ph->>'label' into v_no, v_label
      from jsonb_array_elements(v_phases) with ordinality as x(ph, ord)
     where jsonb_typeof(x.ph->'weeks') = 'array' and v_w >= (x.ph->'weeks'->>1)::numeric
     order by x.ord desc limit 1;
  end if;
  if v_no is null then return null; end if;
  return jsonb_build_object('no', v_no, 'total', v_total,
    'label', nullif(btrim(regexp_replace(coalesce(v_label, ''), '^Fase\s*\d+\s*[:.\-–]\s*', '', 'i')), ''));
end
$fn$;
revoke all on function public.portal_get_phase(text) from public;
grant execute on function public.portal_get_phase(text) to anon, authenticated;
