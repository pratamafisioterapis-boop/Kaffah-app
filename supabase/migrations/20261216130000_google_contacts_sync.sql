-- Sinkron otomatis kontak pasien ke Google Kontak klinik (khusus klinik Kaffah).
--
-- Alur: pasien disimpan / nomor HP, nama, panggilan, pemilik nomor, atau status berubah
--   -> trigger memasukkan nomor itu ke google_contact_sync_queue
--   -> trigger memanggil fungsi google-contacts-sync (pg_net), cron tiap 10 menit mengulang yang tertunda
--   -> fungsi menghitung ulang nama kontak untuk SEMUA pasien aktif di nomor itu (format "Px. ...")
--      lalu membuat / memperbarui kontak di akun Google yang dihubungkan owner.
--
-- Hanya klinik yang punya baris aktif di google_contacts_settings yang ikut (saat ini hanya Kaffah;
-- tombol hubungkan hanya muncul dan hanya diterima untuk klinik Kaffah).
-- Trigger tidak boleh pernah menggagalkan penyimpanan pasien: semua galat ditelan.

-- 1) Akun Google yang dihubungkan. Token hanya dibaca service role (tidak ada policy untuk klien).
CREATE TABLE IF NOT EXISTS public.google_contacts_settings (
  clinic_id uuid PRIMARY KEY,
  refresh_token text NOT NULL,
  connected_email text,
  enabled boolean NOT NULL DEFAULT true,
  connected_by uuid,
  connected_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.google_contacts_settings ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.google_contacts_settings IS
  'Akun Google Kontak per klinik untuk sinkron kontak pasien. Hanya service role (berisi refresh token).';

CREATE TABLE IF NOT EXISTS public.google_contacts_oauth_states (
  state text PRIMARY KEY,
  clinic_id uuid NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.google_contacts_oauth_states ENABLE ROW LEVEL SECURITY;

-- 2) Nomor -> kontak Google yang sudah dibuat/ditemukan.
CREATE TABLE IF NOT EXISTS public.google_contact_links (
  clinic_id uuid NOT NULL,
  phone text NOT NULL,              -- angka internasional, mis. 6281234567890
  resource_name text,               -- people/c123...
  contact_name text,
  last_result text,                 -- created / updated / unchanged / skipped_*
  synced_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (clinic_id, phone)
);
ALTER TABLE public.google_contact_links ENABLE ROW LEVEL SECURITY;

-- 3) Antrean nomor yang perlu disinkron.
CREATE TABLE IF NOT EXISTS public.google_contact_sync_queue (
  id bigserial PRIMARY KEY,
  clinic_id uuid NOT NULL,
  phone_key text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  claimed_at timestamptz,
  attempts int NOT NULL DEFAULT 0,
  last_error text,
  done_at timestamptz
);
ALTER TABLE public.google_contact_sync_queue ENABLE ROW LEVEL SECURITY;
-- Satu baris menunggu per nomor: edit beruntun pada nomor yang sama cukup diproses sekali.
CREATE UNIQUE INDEX IF NOT EXISTS google_contact_sync_queue_pending_uq
  ON public.google_contact_sync_queue (clinic_id, phone_key)
  WHERE done_at IS NULL AND claimed_at IS NULL;
CREATE INDEX IF NOT EXISTS google_contact_sync_queue_open_idx
  ON public.google_contact_sync_queue (created_at)
  WHERE done_at IS NULL;

-- Penanda kapan fungsi sinkron terakhir dipanggil trigger. Edit massal (ratusan pasien sekaligus)
-- cukup memanggil fungsi sekali; fungsi memproses antrean sampai habis, sisanya diambil cron.
CREATE TABLE IF NOT EXISTS public.google_contact_sync_kick (
  clinic_id uuid PRIMARY KEY,
  last_kick timestamptz NOT NULL DEFAULT '-infinity'
);
ALTER TABLE public.google_contact_sync_kick ENABLE ROW LEVEL SECURITY;

-- Kunci nomor kasar (angka, 0/8 di depan jadi 62). Validasi sebenarnya di fungsi edge.
CREATE OR REPLACE FUNCTION public.google_contact_phone_key(raw text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN d = '' THEN NULL
    WHEN coalesce(raw, '') ~ '^\s*\+' AND d !~ '^62' THEN d
    WHEN x ~ '^62' THEN '62' || regexp_replace(substr(x, 3), '^0+', '')
    WHEN x ~ '^8' THEN '62' || x
    ELSE NULLIF(x, '')
  END
  FROM (
    SELECT regexp_replace(coalesce(raw, ''), '\D', '', 'g') AS d,
           regexp_replace(regexp_replace(coalesce(raw, ''), '\D', '', 'g'), '^0+', '') AS x
  ) s;
$$;

-- Pasien klinik yang memakai nomor itu (dipakai fungsi edge).
CREATE OR REPLACE FUNCTION public.google_contact_patients(p_clinic_id uuid, p_phone_key text)
RETURNS TABLE (
  id uuid, medical_record_number text, full_name text, nickname text, phone text,
  phone_owner_name text, phone_owner_relation text, phone_owner_title text, status text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.medical_record_number::text, p.full_name, p.nickname, p.phone::text,
         p.phone_owner_name, p.phone_owner_relation, p.phone_owner_title, p.status::text
  FROM public.patients p
  WHERE p.clinic_id = p_clinic_id
    AND public.google_contact_phone_key(p.phone) = p_phone_key;
$$;
REVOKE ALL ON FUNCTION public.google_contact_patients(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.google_contact_patients(uuid, text) TO service_role;

-- Ambil pekerjaan antrean (aman bila fungsi dipanggil bersamaan).
CREATE OR REPLACE FUNCTION public.claim_google_contact_jobs(p_limit int DEFAULT 40)
RETURNS SETOF public.google_contact_sync_queue
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.google_contact_sync_queue q
  SET claimed_at = now(), attempts = q.attempts + 1
  WHERE q.id IN (
    SELECT id FROM public.google_contact_sync_queue
    WHERE done_at IS NULL
      AND attempts < 5
      AND (claimed_at IS NULL OR claimed_at < now() - interval '5 minutes')
    ORDER BY created_at
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  RETURNING q.*;
$$;
REVOKE ALL ON FUNCTION public.claim_google_contact_jobs(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_google_contact_jobs(int) TO service_role;

-- 4) Trigger di patients.
CREATE OR REPLACE FUNCTION public.enqueue_google_contact_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_key text;
  v_old_key text;
BEGIN
  BEGIN
    IF NOT EXISTS (
      SELECT 1 FROM public.google_contacts_settings s
      WHERE s.clinic_id = NEW.clinic_id AND s.enabled
    ) THEN
      RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE'
       AND NEW.phone IS NOT DISTINCT FROM OLD.phone
       AND NEW.full_name IS NOT DISTINCT FROM OLD.full_name
       AND NEW.nickname IS NOT DISTINCT FROM OLD.nickname
       AND NEW.phone_owner_name IS NOT DISTINCT FROM OLD.phone_owner_name
       AND NEW.phone_owner_relation IS NOT DISTINCT FROM OLD.phone_owner_relation
       AND NEW.phone_owner_title IS NOT DISTINCT FROM OLD.phone_owner_title
       AND NEW.status IS NOT DISTINCT FROM OLD.status THEN
      RETURN NEW;
    END IF;

    v_new_key := public.google_contact_phone_key(NEW.phone);
    IF v_new_key IS NOT NULL THEN
      INSERT INTO public.google_contact_sync_queue (clinic_id, phone_key, reason)
      VALUES (NEW.clinic_id, v_new_key, CASE WHEN TG_OP = 'INSERT' THEN 'pasien baru' ELSE 'data pasien berubah' END)
      ON CONFLICT DO NOTHING;
    END IF;

    -- Nomor lama juga dihitung ulang (pasien keluar dari daftar keluarga nomor itu).
    IF TG_OP = 'UPDATE' THEN
      v_old_key := public.google_contact_phone_key(OLD.phone);
      IF v_old_key IS NOT NULL AND v_old_key IS DISTINCT FROM v_new_key THEN
        INSERT INTO public.google_contact_sync_queue (clinic_id, phone_key, reason)
        VALUES (OLD.clinic_id, v_old_key, 'nomor lama')
        ON CONFLICT DO NOTHING;
      END IF;
    END IF;

    IF v_new_key IS NULL AND v_old_key IS NULL THEN
      RETURN NEW;
    END IF;

    INSERT INTO public.google_contact_sync_kick (clinic_id) VALUES (NEW.clinic_id)
    ON CONFLICT (clinic_id) DO NOTHING;
    UPDATE public.google_contact_sync_kick
    SET last_kick = now()
    WHERE clinic_id = NEW.clinic_id AND last_kick < now() - interval '30 seconds';
    -- pg_net mengirim setelah transaksi commit, jadi antrean di atas sudah terlihat oleh fungsi.
    IF FOUND THEN
      PERFORM net.http_post(
        url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/google-contacts-sync',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-cron-token', (SELECT token FROM public.wa_ai_cron_secret LIMIT 1)
        ),
        body := '{}'::jsonb
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enqueue_google_contact_sync() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_google_contact_sync ON public.patients;
CREATE TRIGGER trg_google_contact_sync
AFTER INSERT OR UPDATE OF phone, full_name, nickname, phone_owner_name, phone_owner_relation, phone_owner_title, status
ON public.patients
FOR EACH ROW EXECUTE FUNCTION public.enqueue_google_contact_sync();

-- 5) Ulangi antrean yang tertunda tiap 10 menit (hanya memanggil fungsi bila ada antrean).
SELECT cron.schedule('google-contacts-sync', '*/10 * * * *', $cron$
  SELECT net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/google-contacts-sync',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-token', (SELECT token FROM public.wa_ai_cron_secret LIMIT 1)),
    body := '{}'::jsonb
  )
  WHERE EXISTS (
    SELECT 1 FROM public.google_contact_sync_queue
    WHERE done_at IS NULL AND attempts < 5
  );
$cron$);
