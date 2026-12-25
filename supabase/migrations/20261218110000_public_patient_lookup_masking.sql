-- Pencarian pasien untuk booking publik (tanpa login) hanya mengembalikan data yang
-- perlu untuk konfirmasi: nomor HP dimasking, tanggal lahir diganti usia, nomor RM
-- dihapus. Logika pencarian asli tetap di fungsi *_raw yang tidak bisa dipanggil
-- klien (anon / authenticated); wrapper publik hanya membungkusnya.

BEGIN;

-- Masking nomor: 0812****789 (4 digit awal, 3 digit akhir).
CREATE OR REPLACE FUNCTION public.mask_phone_public(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN length(d) < 7 THEN NULL
    ELSE left(d, 4) || repeat('*', length(d) - 7) || right(d, 3)
  END
  FROM (SELECT regexp_replace(coalesce(p, ''), '\D', '', 'g') AS d) s
$$;

-- Pindahkan fungsi asli ke *_raw dan cabut aksesnya dari klien.
ALTER FUNCTION public.search_patient_for_booking(text, date, uuid)
  RENAME TO search_patient_for_booking_raw;
ALTER FUNCTION public.match_patient_for_new_registration(text, text, date, uuid)
  RENAME TO match_patient_for_new_registration_raw;

REVOKE ALL ON FUNCTION public.search_patient_for_booking_raw(text, date, uuid)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.match_patient_for_new_registration_raw(text, text, date, uuid)
  FROM PUBLIC, anon, authenticated;

-- Wrapper publik dengan kolom yang sudah dimasking.
CREATE FUNCTION public.search_patient_for_booking(
  p_last_name text, p_birth_date date, p_clinic_id uuid
)
RETURNS TABLE(id uuid, full_name text, nickname text, age integer, phone text, gender text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.full_name, r.nickname,
         date_part('year', age(current_date, r.birth_date))::int,
         public.mask_phone_public(r.phone),
         r.gender
  FROM public.search_patient_for_booking_raw(p_last_name, p_birth_date, p_clinic_id) r
$$;

CREATE FUNCTION public.match_patient_for_new_registration(
  p_full_name text, p_phone text, p_birth_date date, p_clinic_id uuid
)
RETURNS TABLE(id uuid, full_name text, nickname text, age integer, phone text, gender text)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.id, r.full_name, r.nickname,
         date_part('year', age(current_date, r.birth_date))::int,
         public.mask_phone_public(r.phone),
         r.gender
  FROM public.match_patient_for_new_registration_raw(p_full_name, p_phone, p_birth_date, p_clinic_id) r
$$;

REVOKE ALL ON FUNCTION public.search_patient_for_booking(text, date, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.match_patient_for_new_registration(text, text, date, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_patient_for_booking(text, date, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_patient_for_new_registration(text, text, date, uuid) TO anon, authenticated;

COMMIT;
