-- Pengingat paket lama (follow_up_queue, package_expiry) menyala lagi KHUSUS Praxis.
-- 20261220180000_disable_legacy_package_expiry mematikannya untuk semua klinik, padahal
-- penggantinya (_shared/package_reminder_scan.ts) hanya menyala untuk Kaffah.
-- Isi sama dengan supabase/rollbacks/generate_smart_package_expiry_original.sql, ditambah syarat klinik.
-- Klinik lain tetap mati seperti sebelumnya.

CREATE OR REPLACE FUNCTION public.generate_smart_package_expiry(p_clinic uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO follow_up_queue (clinic_id, patient_id, phone_number, follow_up_type, source_id, source_table, message_content, status, scheduled_date, scheduled_time)
    SELECT p.clinic_id, pt.patient_id, p.phone, 'package_expiry', pt.id, 'package_tracking',
        REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
            COALESCE(wt.template_text, 'Halo [sapaan], paket Anda masih memiliki [sessions_remaining] sesi yang belum digunakan.'),
            '[sessions_remaining]', COALESCE(pt.sessions_remaining,0)::text),
            '[days_left]', (COALESCE(pt.extended_until, pt.end_date) - CURRENT_DATE)::text),
            '[nickname]', COALESCE(p.nickname, p.full_name, 'Kak')),
            '[nama]', COALESCE(p.full_name,'')),
            '[nama_pasien]', COALESCE(p.full_name,'')),
        'pending', CURRENT_DATE, '10:00'::time
    FROM package_tracking pt
    JOIN patients p ON p.id = pt.patient_id
    LEFT JOIN LATERAL (
        SELECT template_text FROM wa_templates
        WHERE category = 'package_expiry' AND is_enabled = true AND clinic_id = p.clinic_id
        ORDER BY updated_at DESC NULLS LAST LIMIT 1
    ) wt ON true
    WHERE pt.status IN ('aktif', 'diperpanjang') AND p.status = 'aktif'
      AND p.clinic_id = 'b25e8c29-6977-4e1b-b500-7629ec3aeb8a'::uuid -- hanya Praxis
      AND (p_clinic IS NULL OR p.clinic_id = p_clinic)
      AND NOT EXISTS (SELECT 1 FROM follow_up_queue q WHERE q.source_id = pt.id AND q.follow_up_type = 'package_expiry' AND q.scheduled_date = CURRENT_DATE)
    ON CONFLICT (patient_id, follow_up_type, scheduled_date, source_id) DO NOTHING;
END;
$function$;

CREATE OR REPLACE FUNCTION public.generate_smart_package_expiry(p_patient_id uuid, p_scheduled_date date)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
    INSERT INTO follow_up_queue (clinic_id, patient_id, phone_number, follow_up_type, source_id, source_table, message_content, status, scheduled_date, scheduled_time)
    SELECT p.clinic_id, pt.patient_id, p.phone, 'package_expiry', pt.id, 'package_tracking',
        REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
            COALESCE(wt.template_text, 'Halo [sapaan], paket Anda masih memiliki [sessions_remaining] sesi yang belum digunakan.'),
            '[sessions_remaining]', COALESCE(pt.sessions_remaining,0)::text),
            '[days_left]', (COALESCE(pt.extended_until, pt.end_date) - CURRENT_DATE)::text),
            '[nickname]', COALESCE(p.nickname, p.full_name, 'Kak')),
            '[nama]', COALESCE(p.full_name,'')),
            '[nama_pasien]', COALESCE(p.full_name,'')),
        'pending', p_scheduled_date, '10:00'::time
    FROM package_tracking pt
    JOIN patients p ON p.id = pt.patient_id
    LEFT JOIN LATERAL (
        SELECT template_text FROM wa_templates
        WHERE category = 'package_expiry' AND is_enabled = true AND clinic_id = p.clinic_id
        ORDER BY updated_at DESC NULLS LAST LIMIT 1
    ) wt ON true
    WHERE pt.patient_id = p_patient_id AND pt.status IN ('aktif', 'diperpanjang') AND p.status = 'aktif'
      AND p.clinic_id = 'b25e8c29-6977-4e1b-b500-7629ec3aeb8a'::uuid -- hanya Praxis
      AND NOT EXISTS (SELECT 1 FROM follow_up_queue q WHERE q.source_id = pt.id AND q.follow_up_type = 'package_expiry' AND q.scheduled_date = p_scheduled_date)
    ON CONFLICT (patient_id, follow_up_type, scheduled_date, source_id) DO NOTHING;
END;
$function$;

-- Antrean hari ini, supaya admin Praxis tidak menunggu besok pagi. Kirimnya tetap manual lewat wa.me.
SELECT public.generate_smart_package_expiry('b25e8c29-6977-4e1b-b500-7629ec3aeb8a'::uuid);
