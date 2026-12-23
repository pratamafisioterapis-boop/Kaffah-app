-- Jadwal tahan (slot hold) atas nama pasien: admin/owner menahan satu slot untuk pasien tertentu
-- (pasien lama dari data pasien, atau pasien baru cukup nama dan nomor WA) supaya tidak diambil orang lain.
-- Aturan (disetujui owner, 23 Des 2026):
--   - hold 'timed' lepas otomatis 24 jam sejak dibuat, atau saat jam jadwalnya lewat;
--   - hold 'until_reply' (p_until_reply = true) berlaku sampai jam jadwalnya, atau sampai dilepas (pasien menolak);
--   - yang bisa membuat/melepas hold: admin dan owner;
--   - hold TIDAK memicu pesan WA apa pun (tidak ada appointment, tidak ada trigger);
--   - saat pasien setuju di chat, AI mengonversinya jadi appointment baru atau reschedule, lalu konfirmasi seperti biasa.
-- Hold memblokir slot di tampilan (status 'terisi') dan di check_slot_availability, sehingga AI tidak menawarkannya.
--
-- Catatan: get_available_slots_with_status_by_date dan check_slot_availability di bawah disalin dari definisi
-- yang sedang berjalan di produksi (termasuk clinic_tz / therapist_tz), lalu hanya ditambah satu cek hold.

CREATE TABLE IF NOT EXISTS public.slot_holds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL,
  therapist_id uuid NOT NULL REFERENCES public.physiotherapists(id),
  hold_start timestamptz NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  patient_id uuid NULL REFERENCES public.patients(id) ON DELETE SET NULL,
  patient_name text NOT NULL,
  patient_phone text NULL,
  extra_phones text[] NOT NULL DEFAULT '{}',
  note text NULL,
  hold_mode text NOT NULL DEFAULT 'timed' CHECK (hold_mode IN ('timed', 'until_reply')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'converted', 'released')),
  expires_at timestamptz NOT NULL,
  created_by_name text NULL,
  converted_appointment_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS slot_holds_active_idx ON public.slot_holds (therapist_id, hold_start) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS slot_holds_phone_idx ON public.slot_holds (clinic_id, patient_phone) WHERE status = 'active';

ALTER TABLE public.slot_holds ENABLE ROW LEVEL SECURITY;

-- Baca: admin/owner. Tulis hanya lewat fungsi di bawah (SECURITY DEFINER).
DROP POLICY IF EXISTS slot_holds_staff_read ON public.slot_holds;
CREATE POLICY slot_holds_staff_read ON public.slot_holds
  FOR SELECT TO authenticated
  USING (get_my_role() IN ('admin', 'owner'));

REVOKE ALL ON public.slot_holds FROM PUBLIC, anon;
GRANT SELECT ON public.slot_holds TO authenticated, service_role;

-- Hold yang masih berlaku dan bentrok dengan rentang [p_start, p_end). Membandingkan timestamptz (absolut),
-- jadi tidak perlu zona waktu.
CREATE OR REPLACE FUNCTION public.slot_hold_overlaps(p_therapist_id uuid, p_start timestamptz, p_end timestamptz)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
  SELECT EXISTS (
    SELECT 1 FROM public.slot_holds h
    WHERE h.therapist_id = p_therapist_id
      AND h.status = 'active'
      AND h.expires_at > now()
      AND h.hold_start < p_end
      AND (h.hold_start + (h.duration_minutes || ' minutes')::interval) > p_start
  );
$fn$;

-- Tampilan slot: salinan definisi produksi + satu cabang 'terisi' untuk hold yang menutup slot.
CREATE OR REPLACE FUNCTION public.get_available_slots_with_status_by_date(p_date date, p_clinic_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(therapist_id uuid, slot_start time without time zone, slot_end time without time zone, duration_minutes integer, status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    ts.therapist_id,
    ts.slot_start_time AS slot_start,
    ts.slot_end_time AS slot_end,
    ts.duration_minutes,

    CASE
      WHEN public.time_off_blocks_slot(ts.therapist_id, p_date, ts.slot_start_time, ts.slot_end_time)
        AND NOT (
          EXISTS (
            SELECT 1 FROM therapist_extra_shifts es
            WHERE es.therapist_id = ts.therapist_id AND es.shift_date = p_date
              AND es.start_time <= ts.slot_start_time AND es.end_time >= ts.slot_end_time
          )
          AND NOT public.time_off_blocks_extra_slot(ts.therapist_id, p_date, ts.slot_start_time, ts.slot_end_time)
        )
      THEN 'cuti'

      WHEN public.slot_hold_overlaps(
             ts.therapist_id,
             (p_date + ts.slot_start_time) AT TIME ZONE public.clinic_tz(p_clinic_id),
             (p_date + ts.slot_end_time) AT TIME ZONE public.clinic_tz(p_clinic_id))
      THEN 'terisi'

      WHEN (
        SELECT COUNT(*)
        FROM appointments a
        WHERE a.therapist_id = ts.therapist_id
          AND a.status IN ('confirmed', 'pending', 'scheduled', 'rescheduled')
          AND (a.appointment_date AT TIME ZONE public.clinic_tz(p_clinic_id))::date = p_date
          AND (
            (a.appointment_date AT TIME ZONE public.clinic_tz(p_clinic_id))::time = ts.slot_start_time
            OR
            (
              (a.appointment_date AT TIME ZONE public.clinic_tz(p_clinic_id))::time < ts.slot_end_time
              AND (
                (a.appointment_date AT TIME ZONE public.clinic_tz(p_clinic_id))::time
                + (a.duration_minutes || ' minutes')::interval
              ) > ts.slot_start_time
              AND (a.appointment_date AT TIME ZONE public.clinic_tz(p_clinic_id))::time <> ts.slot_start_time
              AND NOT EXISTS (
                SELECT 1
                FROM therapist_slots ts2
                WHERE ts2.therapist_id = ts.therapist_id
                  AND ts2.slot_date = p_date
                  AND ts2.is_available = true
                  AND ts2.slot_start_time = (a.appointment_date AT TIME ZONE public.clinic_tz(p_clinic_id))::time
              )
            )
          )
      ) >= COALESCE(ts.capacity, 1) THEN 'terisi'

      WHEN is_therapist_soap_locked(ts.therapist_id) THEN 'terkunci'

      ELSE 'aktif'
    END AS status

  FROM therapist_slots ts
  JOIN physiotherapists p ON p.id = ts.therapist_id

  WHERE ts.slot_date = p_date
    AND ts.is_available = true
    AND p.is_active = true
    AND (p_clinic_id IS NULL OR p.clinic_id = p_clinic_id)

  ORDER BY ts.therapist_id, ts.slot_start_time;
END;
$function$;

-- Pengecekan booking: salinan definisi produksi (therapist_tz) + cek hold aktif di awal.
CREATE OR REPLACE FUNCTION public.check_slot_availability(p_therapist_id uuid, p_start_time timestamp with time zone, p_duration_minutes integer, p_exclude_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_conflict_count INTEGER;
  v_end_time TIMESTAMP WITH TIME ZONE;
  v_capacity INTEGER;
  v_date DATE;
  v_time TIME;
  v_local_date DATE;
  v_local_time TIME;
  v_slot_end TIME;
  v_slot_capacity INTEGER;
BEGIN
  v_end_time := p_start_time + (p_duration_minutes || ' minutes')::interval;
  v_date := p_start_time::date;
  v_time := p_start_time::time;

  -- Jadwal tahan (hold) aktif yang bentrok: slot tidak bisa dibooking (konversi hold melepasnya lebih dulu).
  IF public.slot_hold_overlaps(p_therapist_id, p_start_time, v_end_time) THEN
    RETURN false;
  END IF;

  SELECT capacity INTO v_capacity
  FROM therapist_schedule_overrides
  WHERE therapist_id = p_therapist_id
    AND override_date = v_date
    AND end_time IS NOT NULL
    AND start_time <= v_time
    AND end_time > v_time
  LIMIT 1;

  IF v_capacity IS NULL THEN
    SELECT capacity INTO v_capacity
    FROM therapist_schedules
    WHERE therapist_id = p_therapist_id
      AND day_of_week = EXTRACT(DOW FROM v_date)
      AND is_active = true
      AND start_time <= v_time
      AND end_time > v_time
    LIMIT 1;
  END IF;

  IF v_capacity IS NULL THEN
    SELECT capacity INTO v_capacity
    FROM therapist_extra_shifts
    WHERE therapist_id = p_therapist_id
      AND shift_date = v_date
      AND start_time <= v_time
      AND end_time > v_time
    LIMIT 1;
  END IF;

  IF v_capacity IS NULL THEN
    v_capacity := 1;
  END IF;

  v_local_date := (p_start_time AT TIME ZONE public.therapist_tz(p_therapist_id))::date;
  v_local_time := (p_start_time AT TIME ZONE public.therapist_tz(p_therapist_id))::time;

  SELECT ts.slot_end_time, COALESCE(ts.capacity, 1)
    INTO v_slot_end, v_slot_capacity
  FROM therapist_slots ts
  WHERE ts.therapist_id = p_therapist_id
    AND ts.slot_date = v_local_date
    AND ts.is_available = true
    AND ts.slot_start_time = v_local_time
  LIMIT 1;

  IF v_slot_end IS NOT NULL THEN
    SELECT COUNT(*) INTO v_conflict_count
    FROM appointments a
    WHERE a.therapist_id = p_therapist_id
      AND a.status IN ('scheduled', 'confirmed', 'pending', 'rescheduled')
      AND (p_exclude_id IS NULL OR a.id <> p_exclude_id)
      AND (a.appointment_date AT TIME ZONE public.therapist_tz(p_therapist_id))::date = v_local_date
      AND (
        (a.appointment_date AT TIME ZONE public.therapist_tz(p_therapist_id))::time = v_local_time
        OR (
          (a.appointment_date AT TIME ZONE public.therapist_tz(p_therapist_id))::time < v_slot_end
          AND ((a.appointment_date AT TIME ZONE public.therapist_tz(p_therapist_id))::time
               + (a.duration_minutes || ' minutes')::interval) > v_local_time
          AND (a.appointment_date AT TIME ZONE public.therapist_tz(p_therapist_id))::time <> v_local_time
          AND NOT EXISTS (
            SELECT 1 FROM therapist_slots ts2
            WHERE ts2.therapist_id = p_therapist_id
              AND ts2.slot_date = v_local_date
              AND ts2.is_available = true
              AND ts2.slot_start_time = (a.appointment_date AT TIME ZONE public.therapist_tz(p_therapist_id))::time
          )
        )
      );
    RETURN v_conflict_count < v_slot_capacity;
  END IF;

  SELECT COUNT(*) INTO v_conflict_count
  FROM appointments a
  WHERE a.therapist_id = p_therapist_id
    AND a.status IN ('scheduled', 'confirmed', 'pending', 'rescheduled')
    AND (p_exclude_id IS NULL OR a.id <> p_exclude_id)
    AND a.appointment_date < v_end_time
    AND (a.appointment_date + (a.duration_minutes || ' minutes')::interval) > p_start_time;

  RETURN v_conflict_count < v_capacity;
END;
$function$;

-- Buat hold (admin/owner, atau service role dari AI). Slot harus masih kosong.
CREATE OR REPLACE FUNCTION public.slot_hold_create(
  p_clinic_id uuid,
  p_therapist_id uuid,
  p_start timestamptz,
  p_duration_minutes integer,
  p_patient_id uuid,
  p_patient_name text,
  p_patient_phone text,
  p_note text DEFAULT NULL,
  p_created_by_name text DEFAULT NULL,
  p_until_reply boolean DEFAULT false,
  p_extra_phones text[] DEFAULT '{}'
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_id uuid;
BEGIN
  IF NOT (auth.role() = 'service_role' OR get_my_role() IN ('admin', 'owner')) THEN
    RAISE EXCEPTION 'hanya admin atau owner yang bisa membuat jadwal tahan';
  END IF;
  IF p_start <= now() THEN
    RAISE EXCEPTION 'jadwal tahan harus untuk waktu yang akan datang';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM physiotherapists p WHERE p.id = p_therapist_id AND p.clinic_id = p_clinic_id) THEN
    RAISE EXCEPTION 'terapis tidak ada di klinik ini';
  END IF;
  IF NULLIF(BTRIM(COALESCE(p_patient_name, '')), '') IS NULL THEN
    RAISE EXCEPTION 'nama pasien wajib diisi';
  END IF;
  IF NOT public.check_slot_availability(p_therapist_id, p_start, p_duration_minutes) THEN
    RAISE EXCEPTION 'slot sudah terisi';
  END IF;

  INSERT INTO public.slot_holds (
    clinic_id, therapist_id, hold_start, duration_minutes, patient_id, patient_name, patient_phone,
    extra_phones, note, status, expires_at, created_by_name, hold_mode
  ) VALUES (
    p_clinic_id, p_therapist_id, p_start, p_duration_minutes, p_patient_id, BTRIM(p_patient_name),
    NULLIF(BTRIM(COALESCE(p_patient_phone, '')), ''), COALESCE(p_extra_phones, '{}'),
    NULLIF(BTRIM(COALESCE(p_note, '')), ''), 'active',
    -- timed: 24 jam atau jam jadwal, mana yang lebih dulu. until_reply: sampai jam jadwal (atau dilepas manual).
    CASE WHEN p_until_reply THEN p_start ELSE LEAST(now() + interval '24 hours', p_start) END,
    p_created_by_name, CASE WHEN p_until_reply THEN 'until_reply' ELSE 'timed' END
  )
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$fn$;

-- Lepas hold (admin/owner, atau service role).
CREATE OR REPLACE FUNCTION public.slot_hold_release(p_hold_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
BEGIN
  IF NOT (auth.role() = 'service_role' OR get_my_role() IN ('admin', 'owner')) THEN
    RAISE EXCEPTION 'hanya admin atau owner yang bisa melepas jadwal tahan';
  END IF;
  UPDATE public.slot_holds SET status = 'released', updated_at = now()
  WHERE id = p_hold_id AND status = 'active';
  RETURN FOUND;
END;
$fn$;

-- Konversi hold saat pasien setuju: hold ditandai 'converted' lebih dulu (jadi tidak bentrok dengan dirinya sendiri),
-- lalu booking baru (p_appointment_id NULL) atau reschedule jadwal lama. Satu transaksi: bila booking gagal,
-- perubahan hold ikut di-rollback dan hold tetap aktif.
CREATE OR REPLACE FUNCTION public.slot_hold_convert(
  p_hold_id uuid,
  p_appointment_id uuid DEFAULT NULL,
  p_action_by_name text DEFAULT NULL,
  p_action_by_role text DEFAULT 'ai'
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  h public.slot_holds%ROWTYPE;
  v_id uuid;
BEGIN
  IF auth.role() <> 'service_role' AND get_my_role() NOT IN ('admin', 'owner') THEN
    RAISE EXCEPTION 'tidak berwenang mengonversi jadwal tahan';
  END IF;
  SELECT * INTO h FROM public.slot_holds WHERE id = p_hold_id FOR UPDATE;
  IF NOT FOUND OR h.status <> 'active' OR h.expires_at <= now() THEN
    RAISE EXCEPTION 'jadwal tahan tidak aktif lagi';
  END IF;

  UPDATE public.slot_holds SET status = 'converted', updated_at = now() WHERE id = h.id;

  IF p_appointment_id IS NULL THEN
    v_id := public.create_appointment_safe(
      p_therapist_id => h.therapist_id,
      p_appointment_date => h.hold_start,
      p_duration_minutes => h.duration_minutes,
      p_patient_id => h.patient_id,
      p_status => 'confirmed',
      p_clinic_id => h.clinic_id,
      p_guest_name => CASE WHEN h.patient_id IS NULL THEN h.patient_name ELSE NULL END,
      p_guest_phone => h.patient_phone,
      p_action_by_name => p_action_by_name,
      p_action_by_role => p_action_by_role
    );
  ELSE
    v_id := public.reschedule_appointment_safe(
      p_appointment_id, h.clinic_id, h.therapist_id, h.hold_start, h.duration_minutes,
      p_action_by_name, p_action_by_role
    );
  END IF;

  UPDATE public.slot_holds SET converted_appointment_id = v_id WHERE id = h.id;
  RETURN v_id;
END;
$fn$;

REVOKE ALL ON FUNCTION public.slot_hold_create(uuid, uuid, timestamptz, integer, uuid, text, text, text, text, boolean, text[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.slot_hold_create(uuid, uuid, timestamptz, integer, uuid, text, text, text, text, boolean, text[]) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.slot_hold_release(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.slot_hold_release(uuid) TO authenticated, service_role;
REVOKE ALL ON FUNCTION public.slot_hold_convert(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.slot_hold_convert(uuid, uuid, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.slot_hold_overlaps(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.slot_hold_overlaps(uuid, timestamptz, timestamptz) TO authenticated, service_role;
