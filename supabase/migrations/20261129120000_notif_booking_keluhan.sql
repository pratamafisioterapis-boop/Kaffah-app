-- Notifikasi booking baru (push ke owner/admin/terapis) menambah baris "Keluhan":
--   Terapis   : Alma
--   Jenis     : Klinik
--   Keluhan   : Bahu kanan sakit saat narik napas
--
-- Sumber: appointments.notes (Catatan appointment; diisi AI WhatsApp dan form booking admin dengan keluhan
-- pasien), cadangan appointments.guest_complaint. Baris tidak muncul bila catatan kosong atau "-".
-- Catatan banyak baris (mis. baris "Promo: ...") diringkas jadi satu baris, maksimal 200 karakter.
--
-- notify_booking_created dipatch lewat replace pada definisi yang sedang aktif; migrasi gagal bila pola
-- tidak ditemukan tepat satu kali, sehingga fungsi tidak rusak diam-diam. Aman dijalankan ulang.

CREATE OR REPLACE FUNCTION public.booking_keluhan_line(p public.appointments)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v text;
BEGIN
  v := nullif(btrim(regexp_replace(coalesce(p.notes, ''), '\s+', ' ', 'g')), '');
  IF v IS NULL OR v = '-' THEN
    v := nullif(btrim(regexp_replace(coalesce(p.guest_complaint, ''), '\s+', ' ', 'g')), '');
  END IF;
  IF v IS NULL OR v = '-' THEN
    RETURN '';
  END IF;
  RETURN E'\nKeluhan   : ' || left(v, 200);
EXCEPTION WHEN OTHERS THEN
  RETURN ''; -- catatan tidak boleh menggagalkan pembuatan booking
END;
$fn$;

REVOKE ALL ON FUNCTION public.booking_keluhan_line(public.appointments) FROM public, anon, authenticated;

DO $do$
DECLARE
  v_fn constant regprocedure := 'public.notify_booking_created()'::regprocedure;
  v_old constant text := 'public.booking_jenis_suffix(NEW)';
  v_new constant text := 'public.booking_jenis_suffix(NEW) || public.booking_keluhan_line(NEW)';
  v_def text;
BEGIN
  v_def := pg_get_functiondef(v_fn);
  IF v_def LIKE '%booking_keluhan_line%' THEN
    RETURN; -- sudah dipatch
  END IF;
  IF (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) THEN
    RAISE EXCEPTION 'Pola % tidak ditemukan tepat satu kali di %', v_old, v_fn;
  END IF;
  EXECUTE replace(v_def, v_old, v_new);
END
$do$;
