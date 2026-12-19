-- Pelacakan link Google Review Kaffah (per pasien).
--   google_review_links  : satu link pendek per pasien (kode 10 hex), menunjuk ke halaman Tulis Ulasan Google.
--   google_review_clicks : setiap kali link dibuka (pasien, waktu) dicatat oleh edge function google-review-go.
--   google_reviews       : ulasan Google Business yang diisi dari luar aplikasi (Windsor.ai, dibaca Claude tiap hari).
-- Tabel-tabel ini hanya ditulis service role; owner/admin klinik boleh membaca data kliniknya sendiri.

BEGIN;

CREATE TABLE IF NOT EXISTS public.google_review_links (
  code              text PRIMARY KEY,
  clinic_id         uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  feedback_link_id  uuid REFERENCES public.patient_feedback_links(id) ON DELETE SET NULL,
  patient_id        uuid REFERENCES public.patients(id) ON DELETE SET NULL,
  patient_name      text,
  target_url        text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_google_review_links_clinic_created
  ON public.google_review_links (clinic_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.google_review_clicks (
  id          bigserial PRIMARY KEY,
  code        text NOT NULL REFERENCES public.google_review_links(code) ON DELETE CASCADE,
  clicked_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_google_review_clicks_code ON public.google_review_clicks (code);
CREATE INDEX IF NOT EXISTS idx_google_review_clicks_clicked_at ON public.google_review_clicks (clicked_at);

CREATE TABLE IF NOT EXISTS public.google_reviews (
  review_id    text PRIMARY KEY,               -- ID ulasan Google (review_id dari Windsor), unik
  clinic_id    uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  author_name  text,
  star_rating  smallint CHECK (star_rating BETWEEN 1 AND 5),
  comment      text,
  review_time  timestamptz NOT NULL,           -- waktu ulasan ditulis (review_create_time)
  synced_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_google_reviews_clinic_time
  ON public.google_reviews (clinic_id, review_time DESC);

ALTER TABLE public.google_review_links  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_review_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.google_reviews       ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Owner read own clinic google review links" ON public.google_review_links;
CREATE POLICY "Owner read own clinic google review links"
  ON public.google_review_links FOR SELECT
  USING (
    get_my_role() = 'super_admin'
    OR (get_my_role() = ANY (ARRAY['owner', 'admin']) AND clinic_id = get_my_clinic_id())
  );

DROP POLICY IF EXISTS "Owner read own clinic google review clicks" ON public.google_review_clicks;
CREATE POLICY "Owner read own clinic google review clicks"
  ON public.google_review_clicks FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.google_review_links l
      WHERE l.code = google_review_clicks.code
        AND (
          get_my_role() = 'super_admin'
          OR (get_my_role() = ANY (ARRAY['owner', 'admin']) AND l.clinic_id = get_my_clinic_id())
        )
    )
  );

DROP POLICY IF EXISTS "Owner read own clinic google reviews" ON public.google_reviews;
CREATE POLICY "Owner read own clinic google reviews"
  ON public.google_reviews FOR SELECT
  USING (
    get_my_role() = 'super_admin'
    OR (get_my_role() = ANY (ARRAY['owner', 'admin']) AND clinic_id = get_my_clinic_id())
  );

COMMIT;
