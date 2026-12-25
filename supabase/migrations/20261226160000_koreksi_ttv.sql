-- TTV satu catatan bersama admin dan terapis. Salah ketik dibetulkan langsung di catatan yang sama pada hari kunjungan;
-- sesudah hari itu tetap lewat persetujuan owner ('vitals_edit'). Nilai lama tersimpan di kolom koreksi.
alter table public.recap_vital_signs add column if not exists koreksi jsonb;

create or replace function public.koreksi_ttv(p_recap_id uuid, p_vitals jsonb)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_role text := get_my_role();
  v_user uuid := auth.uid();
  v_nama text;
  d daily_recaps;
  r recap_vital_signs;
  n recap_vital_signs;
  v_baris text;
begin
  select * into d from daily_recaps where id = p_recap_id and clinic_id = get_my_clinic_id();
  if not found then
    raise exception 'Data tidak ditemukan.';
  end if;
  if not (coalesce(v_role in ('owner', 'super_admin', 'admin', 'clinic_admin'), false)
    or (v_role = 'therapist' and exists (select 1 from physiotherapists p where p.id = d.therapist_id and p.user_id = v_user))) then
    raise exception 'Anda tidak berhak membetulkan TTV sesi ini.';
  end if;
  if d.recap_date is distinct from public.clinic_today(d.clinic_id) then
    raise exception 'TTV hanya bisa dibetulkan langsung di hari kunjungan. Sesudahnya lewat owner.';
  end if;
  select * into r from recap_vital_signs where recap_id = p_recap_id and clinic_id = d.clinic_id for update;
  if not found then
    raise exception 'TTV belum pernah diisi.';
  end if;
  if jsonb_typeof(p_vitals) is distinct from 'object' then
    raise exception 'Data tanda vital tidak terbaca.';
  end if;
  select full_name into v_nama from users where id = v_user;
  update recap_vital_signs
  set systolic = nullif(p_vitals ->> 'systolic', '')::integer,
      diastolic = nullif(p_vitals ->> 'diastolic', '')::integer,
      pulse = nullif(p_vitals ->> 'pulse', '')::integer,
      spo2 = nullif(p_vitals ->> 'spo2', '')::numeric,
      respiration = nullif(p_vitals ->> 'respiration', '')::integer,
      temperature = nullif(p_vitals ->> 'temperature', '')::numeric,
      weight = nullif(p_vitals ->> 'weight', '')::numeric,
      height = nullif(p_vitals ->> 'height', '')::numeric,
      notes = nullif(btrim(coalesce(p_vitals ->> 'notes', '')), ''),
      koreksi = coalesce(r.koreksi, '[]'::jsonb) || jsonb_build_object('pada', now(), 'oleh', v_user, 'nama', v_nama,
        'lama', jsonb_strip_nulls(jsonb_build_object('systolic', r.systolic, 'diastolic', r.diastolic, 'pulse', r.pulse, 'spo2', r.spo2,
          'respiration', r.respiration, 'temperature', r.temperature, 'weight', r.weight, 'height', r.height, 'notes', r.notes))),
      updated_at = now()
  where id = r.id
  returning * into n;

  -- Baris "Vital Sign" di SOAP yang sudah tersimpan ikut dibetulkan. Bentuknya sama dengan formatVitalsLine (recapVitals.js).
  v_baris := concat_ws(' | ',
    case when n.systolic is not null and n.diastolic is not null then 'TD ' || n.systolic || '/' || n.diastolic || ' mmHg' end,
    'Nadi ' || n.pulse || ' x/mnt', 'RR ' || n.respiration || ' x/mnt', 'SpO2 ' || trim_scale(n.spo2) || '%',
    'Suhu ' || trim_scale(n.temperature) || ' °C', 'BB ' || trim_scale(n.weight) || ' kg', 'TB ' || trim_scale(n.height) || ' cm');
  perform set_config('app.soap_first_rpc', 'on', true);
  update medical_records
  set objective = regexp_replace(objective, '(^|\n)\*\*Vital Sign:\*\*[^\n]*', '\1**Vital Sign:** ' || v_baris)
  where daily_recap_id = p_recap_id and objective ~ '(^|\n)\*\*Vital Sign:\*\*';
  perform set_config('app.soap_first_rpc', 'off', true);
end
$function$;
revoke all on function public.koreksi_ttv(uuid, jsonb) from public, anon;
grant execute on function public.koreksi_ttv(uuid, jsonb) to authenticated, service_role;
