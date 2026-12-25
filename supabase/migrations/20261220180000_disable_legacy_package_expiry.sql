-- Mematikan generator antrean pengingat paket lama (follow_up_queue, tipe package_expiry).
-- Pengingat paket kini lewat penjadwal baru (_shared/package_reminder_scan.ts, template paket_sisa_sesi).
-- Versi asli: supabase/rollbacks/generate_smart_package_expiry_original.sql

CREATE OR REPLACE FUNCTION public.generate_smart_package_expiry(p_clinic uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- Dimatikan: digantikan pengingat paket pintar.
  RETURN;
END;
$function$;

CREATE OR REPLACE FUNCTION public.generate_smart_package_expiry(p_patient_id uuid, p_scheduled_date date)
 RETURNS void
 LANGUAGE plpgsql
AS $function$
BEGIN
  -- Dimatikan: digantikan pengingat paket pintar.
  RETURN;
END;
$function$;
