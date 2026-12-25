-- Sinkron ulasan Google Business Profile (GBP) ke Kaffah.
-- Token OAuth (scope business.manage) disimpan per klinik. Semua tabel RLS aktif tanpa policy:
-- hanya service role (edge function gbp-oauth dan gbp-reviews-sync) yang boleh membaca/menulis.

CREATE TABLE IF NOT EXISTS public.google_business_settings (
  clinic_id uuid PRIMARY KEY,
  refresh_token text,
  connected_email text,
  connected_by uuid,
  connected_at timestamptz,
  -- Lokasi yang dipantau. Akun (accounts/{id}) diisi otomatis saat sinkron pertama.
  location_name text NOT NULL DEFAULT 'locations/17908154809732714676',
  account_name text,
  enabled boolean NOT NULL DEFAULT true,
  last_synced_at timestamptz,
  last_sync_status text,
  last_sync_error text,
  last_total_reviews int,
  last_average_rating numeric(2,1),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.google_business_settings ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.google_business_oauth_states (
  state uuid PRIMARY KEY,
  clinic_id uuid NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.google_business_oauth_states ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.google_business_reviews (
  review_id text PRIMARY KEY,
  clinic_id uuid NOT NULL,
  review_name text NOT NULL,                 -- accounts/{a}/locations/{l}/reviews/{id}, dipakai untuk API balasan
  reviewer_name text,
  is_anonymous boolean NOT NULL DEFAULT false,
  star_rating smallint CHECK (star_rating BETWEEN 1 AND 5),
  comment text,
  create_time timestamptz,
  update_time timestamptz,
  google_reply text,                         -- balasan yang sudah ada di Google (dari sinkron terakhir)
  google_reply_time timestamptz,
  -- Draf balasan AI. Status: none (belum dibuat), pending (menunggu persetujuan owner),
  -- approved (sedang diposting), posted (sudah tayang), skipped (dilewati), failed (draf gagal dibuat).
  draft_reply text,
  draft_status text NOT NULL DEFAULT 'none'
    CHECK (draft_status IN ('none', 'pending', 'approved', 'posted', 'skipped', 'failed')),
  draft_model text,
  draft_error text,
  telegram_message_id bigint,
  short_key text UNIQUE,                     -- kunci pendek untuk callback_data Telegram (maks 64 byte)
  approved_at timestamptz,
  posted_at timestamptz,
  post_error text,
  post_attempts int NOT NULL DEFAULT 0,
  synced_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.google_business_reviews ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS google_business_reviews_clinic_time_idx
  ON public.google_business_reviews (clinic_id, create_time DESC);
CREATE INDEX IF NOT EXISTS google_business_reviews_draft_idx
  ON public.google_business_reviews (clinic_id, draft_status);

COMMENT ON TABLE public.google_business_reviews IS 'Ulasan Google Business Profile (Kaffah) beserta draf balasan AI dan status persetujuan Telegram.';
COMMENT ON COLUMN public.google_business_reviews.draft_status IS 'none | pending | approved | posted | skipped | failed. Balasan hanya dikirim ke Google setelah owner menekan Setujui di Telegram.';
