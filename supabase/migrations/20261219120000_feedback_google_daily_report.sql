-- Laporan harian Google Review Kaffah ke grup Telegram "Feedback Pasien" (rute "feedback").
-- Pencocokan ulasan ke klik link BERSIFAT KEMUNGKINAN: nama penulis mirip nama pasien dan klik
-- terjadi sebelum ulasan ditulis (maks. 14 hari). Google tidak memberi tahu siapa penulis ulasan,
-- jadi laporan tidak pernah menyatakan "pasti".
-- Migrasi ini hanya membuat fungsi. Tidak ada yang terkirim sampai send_google_review_daily_report()
-- dipanggil (belum dijadwalkan).

BEGIN;

-- Nama dibandingkan setelah dibersihkan: huruf kecil, hanya a-z dan 0-9.
CREATE OR REPLACE FUNCTION public.google_review_norm_name(p text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(lower(coalesce(p, '')), '[^a-z0-9]', '', 'g')
$$;

-- Skor kemiripan 0..1:
--   1.0  nama sama persis (setelah dibersihkan)
--   0.7  salah satu nama memuat yang lain (keduanya minimal 4 karakter)
--   0.5  kata pertama sama dan minimal 3 karakter
--   0    selain itu
CREATE OR REPLACE FUNCTION public.google_review_name_score(a text, b text)
RETURNS numeric
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  na text := public.google_review_norm_name(a);
  nb text := public.google_review_norm_name(b);
  fa text := split_part(lower(btrim(coalesce(a, ''))), ' ', 1);
  fb text := split_part(lower(btrim(coalesce(b, ''))), ' ', 1);
BEGIN
  IF na = '' OR nb = '' THEN RETURN 0; END IF;
  IF na = nb THEN RETURN 1; END IF;
  IF length(na) >= 4 AND length(nb) >= 4 AND (na LIKE '%' || nb || '%' OR nb LIKE '%' || na || '%') THEN
    RETURN 0.7;
  END IF;
  IF length(fa) >= 3 AND fa = fb THEN RETURN 0.5; END IF;
  RETURN 0;
END
$$;

-- Kandidat pasangan ulasan -> klik untuk ulasan yang ditulis pada tanggal p_day (WIB).
-- Satu ulasan hanya mendapat satu kandidat terbaik (skor tertinggi, lalu klik paling dekat).
CREATE OR REPLACE FUNCTION public.google_review_candidates(p_clinic uuid, p_day date)
RETURNS TABLE (
  review_id     text,
  author_name   text,
  star_rating   smallint,
  review_time   timestamptz,
  code          text,
  patient_name  text,
  clicked_at    timestamptz,
  score         numeric
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH reviews AS (
    SELECT r.* FROM public.google_reviews r
    WHERE r.clinic_id = p_clinic
      AND (r.review_time AT TIME ZONE 'Asia/Jakarta')::date = p_day
  ),
  pairs AS (
    SELECT
      r.review_id, r.author_name, r.star_rating, r.review_time,
      l.code,
      COALESCE(NULLIF(l.patient_name, ''), p.full_name, p.nickname) AS patient_name,
      c.clicked_at,
      public.google_review_name_score(
        r.author_name,
        COALESCE(NULLIF(l.patient_name, ''), p.full_name, p.nickname)
      ) AS score
    FROM reviews r
    JOIN public.google_review_clicks c
      ON c.clicked_at BETWEEN r.review_time - interval '14 days' AND r.review_time + interval '1 hour'
    JOIN public.google_review_links l
      ON l.code = c.code AND l.clinic_id = p_clinic
    LEFT JOIN public.patients p
      ON p.id = l.patient_id
  )
  SELECT DISTINCT ON (review_id)
    review_id, author_name, star_rating, review_time, code, patient_name, clicked_at, score
  FROM pairs
  WHERE score >= 0.5
  ORDER BY review_id, score DESC, clicked_at DESC
$$;

-- Teks laporan harian (belum dikirim). Dipakai untuk pratinjau dan oleh fungsi kirim.
CREATE OR REPLACE FUNCTION public.google_review_daily_report_text(p_clinic uuid, p_day date)
RETURNS text
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_clicks       bigint;
  v_click_people bigint;
  v_new          bigint;
  v_avg          numeric;
  v_matched      bigint;
  v_lines        text;
  v_text         text;
BEGIN
  SELECT count(*), count(DISTINCT c.code)
    INTO v_clicks, v_click_people
  FROM public.google_review_clicks c
  JOIN public.google_review_links l ON l.code = c.code
  WHERE l.clinic_id = p_clinic
    AND (c.clicked_at AT TIME ZONE 'Asia/Jakarta')::date = p_day;

  SELECT count(*), round(avg(star_rating), 1)
    INTO v_new, v_avg
  FROM public.google_reviews r
  WHERE r.clinic_id = p_clinic
    AND (r.review_time AT TIME ZONE 'Asia/Jakarta')::date = p_day;

  SELECT count(*) INTO v_matched FROM public.google_review_candidates(p_clinic, p_day);

  SELECT string_agg(
           '• ' || COALESCE(NULLIF(author_name, ''), '(tanpa nama)') || ' ' || star_rating || '★'
           || ' — kemungkinan dari ' || COALESCE(NULLIF(patient_name, ''), '(pasien tanpa nama)')
           || ' (klik ' || to_char(clicked_at AT TIME ZONE 'Asia/Jakarta', 'DD/MM HH24:MI') || ' WIB'
           || CASE WHEN score = 1 THEN ', nama sama' ELSE ', nama mirip' END || ')',
           E'\n' ORDER BY review_time
         )
    INTO v_lines
  FROM public.google_review_candidates(p_clinic, p_day);

  v_text := '📣 Google Review Kaffah · ' || to_char(p_day, 'DD/MM/YYYY') || E'\n\n'
    || '🔗 Link diklik: ' || v_clicks || ' klik dari ' || v_click_people || ' pasien' || E'\n'
    || '⭐ Ulasan baru: ' || v_new
    || CASE WHEN v_new > 0 THEN ' (rata-rata ' || v_avg || ' bintang)' ELSE '' END || E'\n'
    || '🔍 Kemungkinan cocok dengan pasien yang klik: ' || v_matched || ' dari ' || v_new || E'\n';

  IF v_matched > 0 THEN
    v_text := v_text || E'\n' || v_lines || E'\n';
  END IF;

  v_text := v_text || E'\n' || 'Catatan: pencocokan berdasarkan kemiripan nama dan waktu, bukan bukti pasti. '
    || 'Google tidak menampilkan identitas penulis ulasan.';

  RETURN v_text;
END
$$;

-- Kirim laporan ke grup Feedback Pasien lewat send-telegram (event feedback_google_harian -> rute feedback).
CREATE OR REPLACE FUNCTION public.send_google_review_daily_report(p_day date DEFAULT NULL)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_clinic uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid;  -- Kaffah
  v_day    date := COALESCE(p_day, (now() AT TIME ZONE 'Asia/Jakarta')::date);
  v_secret text;
  v_id     bigint;
BEGIN
  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets WHERE name = 'telegram_internal_secret' LIMIT 1;
  IF v_secret IS NULL THEN
    RAISE EXCEPTION 'Secret telegram_internal_secret belum ada di Vault';
  END IF;

  SELECT net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-telegram',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', v_secret),
    body := jsonb_build_object(
      'event', 'feedback_google_harian',
      'clinic_id', v_clinic,
      'text', public.google_review_daily_report_text(v_clinic, v_day)
    ),
    timeout_milliseconds := 15000
  ) INTO v_id;

  RETURN v_id;
END
$$;

REVOKE ALL ON FUNCTION public.send_google_review_daily_report(date) FROM PUBLIC, anon, authenticated;

COMMIT;
