-- Booking dari portal pasien memakai zona waktu klinik (clinics.timezone), bukan zona sesi database (Asia/Makassar).
-- Sebelumnya klinik WIB menyimpan jadwal satu jam lebih awal: pasien memilih 10.00, yang tercatat 09.00 WIB.
create or replace function public.portal_get_booking_slots(p_session text, p_days integer default 14)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare s record; v_out jsonb := '[]'::jsonb; v_day date; v_tz text; v_n int := least(greatest(coalesce(p_days, 14), 1), 21);
begin
  select * into s from public.portal_resolve_session(p_session);
  v_tz := public.clinic_tz(s.clinic_id);
  for i in 0 .. v_n - 1 loop
    v_day := (now() at time zone v_tz)::date + i;
    v_out := v_out || coalesce((
      select jsonb_agg(jsonb_build_object(
          'date', v_day, 'therapist_id', x.therapist_id,
          'start', to_char(x.slot_start, 'HH24:MI'), 'end', to_char(x.slot_end, 'HH24:MI'),
          'minutes', x.duration_minutes) order by x.slot_start)
      from public.get_available_slots_with_status_by_date(v_day, s.clinic_id) x
      join public.physiotherapists t on t.id = x.therapist_id
      where x.status = 'aktif' and t.is_active and t.show_on_booking and t.clinic_id = s.clinic_id
        and (v_day + x.slot_start) at time zone v_tz > now() + interval '30 minutes'), '[]'::jsonb);
  end loop;
  return v_out;
end
$function$;

create or replace function public.portal_book_appointment(p_session text, p_therapist_id uuid, p_date date, p_time time without time zone, p_note text default null::text)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  s record; v_pat record; v_slot record; v_ts timestamptz; v_id uuid; v_name text; v_upcoming int; v_tz text;
begin
  select * into s from public.portal_resolve_session(p_session);
  v_tz := public.clinic_tz(s.clinic_id);
  if p_therapist_id is null or p_date is null or p_time is null then
    raise exception 'Pilih terapis, tanggal, dan jam' using errcode = '22023';
  end if;
  if length(coalesce(p_note, '')) > 500 then
    raise exception 'Catatan terlalu panjang' using errcode = '22023';
  end if;

  select t.name into v_name from public.physiotherapists t
    where t.id = p_therapist_id and t.clinic_id = s.clinic_id and t.is_active and t.show_on_booking;
  if v_name is null then
    raise exception 'Terapis tidak tersedia untuk booking' using errcode = 'P0002';
  end if;

  select count(*) into v_upcoming from public.appointments a
    where a.patient_id = s.patient_id and a.appointment_date > now() and a.status in ('confirmed', 'pending');
  if v_upcoming >= 3 then
    raise exception 'Anda sudah punya 3 jadwal mendatang. Hubungi klinik untuk menambah atau mengubah.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.appointments a
             where a.patient_id = s.patient_id and a.status in ('confirmed', 'pending')
               and (a.appointment_date at time zone v_tz)::date = p_date) then
    raise exception 'Anda sudah punya jadwal di tanggal itu. Pilih tanggal lain.' using errcode = 'P0001';
  end if;

  select x.slot_start, x.duration_minutes into v_slot
    from public.get_available_slots_with_status_by_date(p_date, s.clinic_id) x
    where x.therapist_id = p_therapist_id and x.slot_start = p_time and x.status = 'aktif';
  if not found then
    raise exception 'Slot ini sudah terisi. Pilih jam lain.' using errcode = 'P0001';
  end if;

  v_ts := (p_date + p_time) at time zone v_tz;
  if v_ts < now() + interval '30 minutes' then
    raise exception 'Slot ini terlalu dekat. Pilih jam lain.' using errcode = 'P0001';
  end if;

  select full_name, phone into v_pat from public.patients where id = s.patient_id;

  v_id := public.create_appointment_safe(
    p_therapist_id, v_ts, coalesce(v_slot.duration_minutes, 60), s.patient_id, 'confirmed', s.clinic_id,
    '[Portal Pasien]' || coalesce(' ' || nullif(btrim(p_note), ''), ''),
    null, v_pat.full_name, v_pat.phone, false, false, null, null, null, false,
    nullif(btrim(p_note), ''), null, null);

  update public.appointments set booking_source = 'portal' where id = v_id;

  return jsonb_build_object('appointment_id', v_id, 'appointment_date', v_ts, 'therapist', v_name);
end
$function$;

-- Zona klinik dikirim ke portal supaya jam dan tanggal tampil menurut klinik, bukan menurut HP pasien.
create or replace function public.portal_get_branding(p_token text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public', 'extensions'
as $function$
declare v_link public.patient_portal_links%rowtype; v_c record; v_status text;
begin
  select * into v_link from public.patient_portal_links where token_hash = public.portal_hash(p_token);
  if not found or v_link.status = 'revoked' then
    return jsonb_build_object('status', 'invalid');
  end if;
  select name, logo_url, coalesce(portal_brand_color, landing_primary_color) as color, patient_portal_enabled as enabled
    into v_c from public.clinics where id = v_link.clinic_id;
  v_status := case when not v_c.enabled then 'disabled'
                   when v_link.status in ('locked','disabled') then v_link.status
                   when v_link.expires_at is not null and v_link.expires_at <= now() then 'expired'
                   else 'active' end;
  return jsonb_build_object('status', v_status, 'clinic_name', v_c.name,
    'logo_url', v_c.logo_url, 'brand_color', v_c.color, 'timezone', public.clinic_tz(v_link.clinic_id));
end
$function$;
