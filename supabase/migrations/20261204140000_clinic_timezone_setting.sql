-- Zona waktu klinik dapat diatur owner (Pengaturan > Jam Buka Klinik), tidak lagi tertanam di kode.
-- Default: Praxis = WIB (Asia/Jakarta); Kaffah, Grand Physiocare dan klinik lain = WITA (Asia/Makassar).
-- Pilihan: WIB Asia/Jakarta, WITA Asia/Makassar, WIT Asia/Jayapura.
-- Jam yang tersimpan di pengaturan (mis. wa_schedule_config) berarti jam dinding di zona klinik;
-- mengganti zona tidak menggeser angka jam, artinya jam itu kini dibaca di zona yang baru.

ALTER TABLE public.clinics
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Asia/Makassar';

ALTER TABLE public.clinics DROP CONSTRAINT IF EXISTS clinics_timezone_check;
ALTER TABLE public.clinics
  ADD CONSTRAINT clinics_timezone_check
  CHECK (timezone IN ('Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'));

UPDATE public.clinics SET timezone = 'Asia/Jakarta'
WHERE id = 'b25e8c29-6977-4e1b-b500-7629ec3aeb8a'::uuid;

-- Zona waktu klinik; klinik tidak dikenal / NULL -> Asia/Makassar (perilaku lama).
CREATE OR REPLACE FUNCTION public.clinic_tz(p_clinic uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  SELECT COALESCE((SELECT c.timezone FROM public.clinics c WHERE c.id = p_clinic), 'Asia/Makassar')
$function$;

CREATE OR REPLACE FUNCTION public.clinic_local(p_ts timestamp with time zone, p_clinic uuid)
 RETURNS timestamp without time zone
 LANGUAGE sql
 STABLE
AS $function$
  SELECT p_ts AT TIME ZONE public.clinic_tz(p_clinic)
$function$;

CREATE OR REPLACE FUNCTION public.clinic_now_hhmm(p_clinic uuid)
 RETURNS text
 LANGUAGE sql
 STABLE
AS $function$
  SELECT TO_CHAR(public.clinic_local(NOW(), p_clinic), 'HH24:MI')
$function$;

CREATE OR REPLACE FUNCTION public.clinic_today(p_clinic uuid)
 RETURNS date
 LANGUAGE sql
 STABLE
AS $function$
  SELECT public.clinic_local(NOW(), p_clinic)::date
$function$;
