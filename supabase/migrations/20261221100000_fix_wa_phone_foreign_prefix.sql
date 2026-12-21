-- Nomor WA berawalan 0 lokal tetapi berkode negara lain (mis. Brunei 0673 741 0064)
-- sebelumnya selalu diubah jadi 62 + sisanya: 626737410064, nomor tak valid.
-- Akibatnya template booking "terkirim" menurut Watzap (request diterima) tetapi
-- tidak pernah sampai ke pasien, dan status antrean tetap 'completed'.
--
-- Aturan baru:
--   * '00...'   -> kode negara internasional, buang '00'
--   * '0673...' -> Brunei dengan 0 lokal, buang '0'
--   * '0...'    -> Indonesia (62 + sisanya), seperti sebelumnya
--   * '8...'    -> Indonesia tanpa 0, seperti sebelumnya
--   * lainnya   -> dibiarkan
--
-- process_booking_whatsapp_auto() kini memakai normalize_wa_phone() untuk nomor
-- tujuan (sebelumnya potongan inline). Nomor juga dibersihkan dari tanda hubung
-- dan spasi.

CREATE OR REPLACE FUNCTION public.normalize_wa_phone(p_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN d = '' THEN NULL
    WHEN d LIKE '00%' THEN substr(d, 3)
    WHEN d LIKE '0673%' THEN substr(d, 2)
    WHEN d LIKE '0%' THEN '62' || substr(d, 2)
    WHEN d LIKE '8%' THEN '62' || d
    ELSE d
  END
  FROM (SELECT regexp_replace(coalesce(p_phone, ''), '\D', '', 'g') AS d) s
$$;

-- Ganti satu baris pemilihan nomor tujuan di process_booking_whatsapp_auto.
-- Potongan harus ditemukan tepat sekali; bila tidak, migrasi gagal tanpa perubahan.
DO $mig$
DECLARE
  v_def text;
  v_old text := 'formatted_phone := rec.phone_number;';
  v_new text := 'formatted_phone := COALESCE(public.normalize_wa_phone(rec.phone_number), rec.phone_number);';
  v_cnt int;
BEGIN
  v_def := pg_get_functiondef('public.process_booking_whatsapp_auto()'::regprocedure);
  v_cnt := (length(v_def) - length(replace(v_def, v_old, ''))) / length(v_old);
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'fix wa phone: potongan target ditemukan % kali (harus 1)', v_cnt;
  END IF;
  EXECUTE replace(v_def, v_old, v_new);
END
$mig$;
