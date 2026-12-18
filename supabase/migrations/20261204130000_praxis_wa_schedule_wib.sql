-- Praxis: jam di pengaturan jadwal WA (wa_schedule_config) kini berarti WIB.
-- Sebelumnya semua klinik dibandingkan dengan jam WITA (Asia/Makassar), sehingga Praxis
-- harus mengisi jam +1 dari jam WIB yang diinginkan. Kaffah tetap WITA (tidak berubah).
--
-- 1. clinic_now_hhmm(clinic_id): jam sekarang "HH24:MI" di zona klinik (Praxis = Asia/Jakarta,
--    lainnya = Asia/Makassar seperti sebelumnya).
-- 2. Empat fungsi cron memakai jam per klinik, bukan satu jam WITA global.
-- 3. Nilai jam Praxis yang sudah tersimpan digeser -1 jam supaya waktu kirim nyata TIDAK berubah
--    (mis. 08:00 WITA tersimpan -> 07:00 WIB, tetap berangkat di momen yang sama).

CREATE OR REPLACE FUNCTION public.clinic_now_hhmm(p_clinic uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  SELECT TO_CHAR(
    NOW() AT TIME ZONE CASE
      WHEN p_clinic = 'b25e8c29-6977-4e1b-b500-7629ec3aeb8a'::uuid THEN 'Asia/Jakarta'
      ELSE 'Asia/Makassar'
    END, 'HH24:MI')
$function$;

CREATE OR REPLACE FUNCTION public.generate_follow_up_daily()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO follow_up_queue (
        clinic_id, patient_id, phone_number, follow_up_type,
        source_id, source_table, message_content, status,
        scheduled_date, scheduled_time
    )
    SELECT
        COALESCE(ph.clinic_id, p.clinic_id),
        dr.patient_id, p.phone, 'follow_up', dr.id, 'daily_recaps',
        render_follow_up_message(wt.template_text, dr.id, 'daily_recaps'),
        'pending', CURRENT_DATE,
        COALESCE((wsc.timing_value->>'send_time')::time, '07:00'::time)
    FROM (
        SELECT DISTINCT ON (patient_id) id, patient_id, therapist_id, created_at::date AS recap_date
        FROM daily_recaps ORDER BY patient_id, created_at DESC
    ) dr
    JOIN patients p ON p.id = dr.patient_id
    LEFT JOIN physiotherapists ph ON ph.id = dr.therapist_id
    LEFT JOIN wa_schedule_config wsc
        ON wsc.clinic_id = COALESCE(ph.clinic_id, p.clinic_id)
        AND wsc.category = 'follow_up'
    LEFT JOIN LATERAL (
        SELECT template_text FROM wa_templates
        WHERE category = 'follow_up' AND is_enabled = true
        AND clinic_id = COALESCE(ph.clinic_id, p.clinic_id)
        ORDER BY updated_at DESC NULLS LAST LIMIT 1
    ) wt ON true
    WHERE
        wsc.is_enabled = true
        AND COALESCE(wsc.timing_value->>'time', '07:05') = public.clinic_now_hhmm(COALESCE(ph.clinic_id, p.clinic_id))
        AND p.status = 'aktif'
        AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = dr.patient_id AND a.appointment_date::date > dr.recap_date AND a.status NOT IN ('cancelled'))
        AND NOT EXISTS (SELECT 1 FROM package_tracking pt WHERE pt.patient_id = dr.patient_id AND pt.status = 'aktif' AND (pt.end_date IS NULL OR pt.end_date >= CURRENT_DATE))
        AND dr.recap_date + COALESCE((wsc.timing_value->>'days')::int, 3) = CURRENT_DATE
        AND NOT EXISTS (SELECT 1 FROM follow_up_queue fq WHERE fq.patient_id = dr.patient_id AND fq.follow_up_type = 'follow_up' AND fq.scheduled_date = CURRENT_DATE)
    ON CONFLICT (patient_id, follow_up_type, scheduled_date, source_id) DO NOTHING;
END;
$function$;

CREATE OR REPLACE FUNCTION public.generate_therapy_reminder_today()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO follow_up_queue (
        clinic_id, patient_id, phone_number, follow_up_type, source_id, source_table,
        message_content, status, scheduled_date, scheduled_time, guest_name, guest_phone
    )
    SELECT
        COALESCE(ph.clinic_id, (SELECT id FROM clinics LIMIT 1)),
        a.patient_id,
        COALESCE(p.phone, a.guest_phone),
        CASE WHEN a.is_homecare THEN 'therapy_reminder_homecare' ELSE 'therapy_reminder' END,
        a.id,
        'appointments',
        render_follow_up_message(wt.template_text, a.id, 'appointments'),
        'pending',
        CURRENT_DATE,
        COALESCE((wsc.timing_value->>'send_time')::time, '07:00'::time),
        a.guest_name,
        a.guest_phone
    FROM appointments a
    LEFT JOIN patients p ON p.id = a.patient_id
    LEFT JOIN physiotherapists ph ON ph.id = a.therapist_id
    LEFT JOIN wa_schedule_config wsc
        ON wsc.clinic_id = COALESCE(ph.clinic_id, (SELECT id FROM clinics LIMIT 1))
        AND wsc.category = CASE WHEN a.is_homecare THEN 'therapy_reminder_homecare' ELSE 'therapy_reminder' END
    LEFT JOIN LATERAL (
        SELECT template_text
        FROM wa_templates
        WHERE category = CASE WHEN a.is_homecare THEN 'therapy_reminder_homecare' ELSE 'therapy_reminder' END
          AND is_enabled = true
          AND clinic_id = COALESCE(ph.clinic_id, (SELECT id FROM clinics LIMIT 1))
        ORDER BY updated_at DESC NULLS LAST
        LIMIT 1
    ) wt ON true
    WHERE
        a.status IN ('confirmed', 'rescheduled')
        AND a.appointment_date::date = CURRENT_DATE
        AND COALESCE(p.phone, a.guest_phone) IS NOT NULL
        AND (a.patient_id IS NULL OR p.status = 'aktif')
        AND COALESCE(wsc.is_enabled, true) = true
        AND COALESCE(wsc.timing_value->>'time', '07:00')
            = public.clinic_now_hhmm(COALESCE(ph.clinic_id, (SELECT id FROM clinics LIMIT 1)))
        AND NOT EXISTS (
            SELECT 1
            FROM follow_up_queue fq
            WHERE fq.source_id = a.id
            AND fq.scheduled_date = CURRENT_DATE
            AND fq.follow_up_type = CASE WHEN a.is_homecare THEN 'therapy_reminder_homecare' ELSE 'therapy_reminder' END
        )
    ON CONFLICT (patient_id, follow_up_type, scheduled_date, source_id) DO NOTHING;
END;
$function$;

CREATE OR REPLACE FUNCTION public.send_follow_up_queue()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
    rec RECORD;
BEGIN

    FOR rec IN
        SELECT fq.id
        FROM follow_up_queue fq
        LEFT JOIN wa_schedule_config wsc
            ON wsc.clinic_id = fq.clinic_id
            AND wsc.category = 'follow_up'
        WHERE fq.status = 'pending'
        AND fq.follow_up_type = 'follow_up'
        AND fq.scheduled_date = CURRENT_DATE
        AND COALESCE(wsc.timing_value->>'send_time', '07:00') = public.clinic_now_hhmm(fq.clinic_id)
    LOOP

        PERFORM send_follow_up_whatsapp(rec.id);

    END LOOP;

END;
$function$;

CREATE OR REPLACE FUNCTION public.send_therapy_reminder()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
    rec RECORD;
BEGIN

    FOR rec IN
        SELECT fq.id
        FROM follow_up_queue fq
        JOIN wa_settings ws ON ws.clinic_id = fq.clinic_id
        LEFT JOIN wa_schedule_config wsc
            ON wsc.clinic_id = fq.clinic_id
            AND wsc.category = fq.follow_up_type
        WHERE fq.status = 'pending'
        AND fq.follow_up_type IN ('therapy_reminder', 'therapy_reminder_homecare')
        AND ws.enabled = true
        AND COALESCE(wsc.timing_value->>'send_time', '07:00') = public.clinic_now_hhmm(fq.clinic_id)
    LOOP

        PERFORM send_follow_up_whatsapp(rec.id);

    END LOOP;

END;
$function$;

-- Geser jam Praxis yang tersimpan (WITA) -> WIB (-1 jam). Hanya baris Praxis, hanya kunci time/send_time.
UPDATE public.wa_schedule_config
SET timing_value = timing_value
    || CASE WHEN timing_value ? 'time'
            THEN jsonb_build_object('time', to_char((timing_value->>'time')::time - interval '1 hour', 'HH24:MI'))
            ELSE '{}'::jsonb END
    || CASE WHEN timing_value ? 'send_time'
            THEN jsonb_build_object('send_time', to_char((timing_value->>'send_time')::time - interval '1 hour', 'HH24:MI'))
            ELSE '{}'::jsonb END
WHERE clinic_id = 'b25e8c29-6977-4e1b-b500-7629ec3aeb8a'::uuid
  AND (timing_value ? 'time' OR timing_value ? 'send_time');
