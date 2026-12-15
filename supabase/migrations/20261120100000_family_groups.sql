-- Grup Keluarga pasien.
--
-- Latar belakang: satu nomor WhatsApp sering dipakai mewakili satu keluarga
-- (A chat untuk mendaftarkan A, B, C). Nomor pengirim ≠ identitas pasien.
-- Staf klinik mengatur grup keluarga SEKALI di frontend; agent WA lalu
-- membaca grup ini untuk memetakan "nomor pengirim → anggota keluarga" dan
-- menafsirkan panggilan ("Mama", "istri saya") dari sudut pandang pembicara.
--
-- Aturan: sesama anggota satu grup selalu boleh mendaftarkan satu sama lain
-- (tidak ada pengaturan izin per anggota).
--
-- Tabel:
--   family_groups     grup keluarga
--   family_members    pasien yang menjadi anggota grup
--   family_relations  hubungan antar anggota (kebalikan diturunkan di aplikasi)
--   family_aliases    panggilan; speaker_member_id NULL = berlaku untuk semua
--                     pembicara, terisi = hanya bila anggota itu yang bicara

-- ───────────────────────── Normalisasi nomor ─────────────────────────
-- Sama dengan logika wa_find_patient: digit saja, 0xx / 8xx → 62xx.
CREATE OR REPLACE FUNCTION public.normalize_wa_phone(p_phone text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN d = '' THEN NULL
    WHEN d LIKE '0%' THEN '62' || substr(d, 2)
    WHEN d LIKE '8%' THEN '62' || d
    ELSE d
  END
  FROM (SELECT regexp_replace(coalesce(p_phone, ''), '\D', '', 'g') AS d) s
$$;

-- ───────────────────────── Tabel ─────────────────────────
CREATE TABLE IF NOT EXISTS public.family_groups (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id  uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (length(btrim(name)) > 0),
  notes      text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, clinic_id)
);
CREATE INDEX IF NOT EXISTS idx_family_groups_clinic
  ON public.family_groups (clinic_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.family_members (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id  uuid NOT NULL,
  group_id   uuid NOT NULL,
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (group_id, clinic_id)
    REFERENCES public.family_groups (id, clinic_id) ON DELETE CASCADE,
  UNIQUE (group_id, patient_id),
  UNIQUE (group_id, id)
);
CREATE INDEX IF NOT EXISTS idx_family_members_patient
  ON public.family_members (patient_id);
CREATE INDEX IF NOT EXISTS idx_family_members_clinic_group
  ON public.family_members (clinic_id, group_id);

-- Hubungan disimpan satu arah: "from_member adalah <relation> dari to_member".
--   pasangan  : saling (suami/istri), arah tidak penting
--   orang_tua : from adalah orang tua dari to  (kebalikannya: anak)
--   saudara   : saling (kakak/adik), arah tidak penting
--   kerabat   : hubungan lain (kakek, paman, dll.)
CREATE TABLE IF NOT EXISTS public.family_relations (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id      uuid NOT NULL,
  group_id       uuid NOT NULL,
  from_member_id uuid NOT NULL,
  to_member_id   uuid NOT NULL,
  relation       text NOT NULL CHECK (relation IN ('pasangan', 'orang_tua', 'saudara', 'kerabat')),
  created_at     timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (group_id, clinic_id)
    REFERENCES public.family_groups (id, clinic_id) ON DELETE CASCADE,
  FOREIGN KEY (group_id, from_member_id)
    REFERENCES public.family_members (group_id, id) ON DELETE CASCADE,
  FOREIGN KEY (group_id, to_member_id)
    REFERENCES public.family_members (group_id, id) ON DELETE CASCADE,
  CHECK (from_member_id <> to_member_id),
  UNIQUE (group_id, from_member_id, to_member_id, relation)
);
CREATE INDEX IF NOT EXISTS idx_family_relations_group
  ON public.family_relations (group_id);

CREATE TABLE IF NOT EXISTS public.family_aliases (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id         uuid NOT NULL,
  group_id          uuid NOT NULL,
  speaker_member_id uuid,                        -- NULL = berlaku untuk semua
  target_member_id  uuid NOT NULL,
  alias             text NOT NULL CHECK (length(btrim(alias)) > 0),
  alias_norm        text GENERATED ALWAYS AS (lower(btrim(alias))) STORED,
  created_at        timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (group_id, clinic_id)
    REFERENCES public.family_groups (id, clinic_id) ON DELETE CASCADE,
  FOREIGN KEY (group_id, target_member_id)
    REFERENCES public.family_members (group_id, id) ON DELETE CASCADE,
  FOREIGN KEY (group_id, speaker_member_id)
    REFERENCES public.family_members (group_id, id) ON DELETE CASCADE
);
-- Satu kata per (pembicara, target) tidak boleh dobel. COALESCE agar NULL
-- (berlaku untuk semua) juga ikut unik.
CREATE UNIQUE INDEX IF NOT EXISTS uq_family_aliases_scope
  ON public.family_aliases (
    group_id,
    coalesce(speaker_member_id, '00000000-0000-0000-0000-000000000000'::uuid),
    target_member_id,
    alias_norm
  );
CREATE INDEX IF NOT EXISTS idx_family_aliases_lookup
  ON public.family_aliases (group_id, alias_norm);

-- Pasien anggota harus berasal dari klinik yang sama dengan grupnya.
CREATE OR REPLACE FUNCTION public.family_members_check_clinic()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.patients p
    WHERE p.id = NEW.patient_id AND p.clinic_id = NEW.clinic_id
  ) THEN
    RAISE EXCEPTION 'Pasien bukan dari klinik yang sama dengan grup keluarga';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_family_members_check_clinic ON public.family_members;
CREATE TRIGGER trg_family_members_check_clinic
  BEFORE INSERT OR UPDATE OF patient_id, clinic_id ON public.family_members
  FOR EACH ROW EXECUTE FUNCTION public.family_members_check_clinic();

-- ───────────────────────── RLS ─────────────────────────
-- Dikelola staf (owner/admin) klinik sendiri; super_admin lintas klinik.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['family_groups', 'family_members', 'family_relations', 'family_aliases']
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS family_staff_access ON public.%I', t);
    EXECUTE format($p$
      CREATE POLICY family_staff_access ON public.%I
        FOR ALL
        USING (
          get_my_role() = 'super_admin'
          OR (get_my_role() IN ('owner', 'admin') AND clinic_id = get_my_clinic_id())
        )
        WITH CHECK (
          get_my_role() = 'super_admin'
          OR (get_my_role() IN ('owner', 'admin') AND clinic_id = get_my_clinic_id())
        )
    $p$, t);
  END LOOP;
END $$;

-- ───────────────────────── Pencarian untuk agent WA ─────────────────────────
-- Nomor pengirim → semua anggota dari grup di mana nomor itu terdaftar
-- (nomor pasien yang berstatus anggota). Mengembalikan pengirim, anggota,
-- hubungan terhadap pengirim, dan panggilan yang berlaku untuk pengirim itu
-- (khusus-pembicara + umum). Hanya dipanggil Edge Function (service role).
CREATE OR REPLACE FUNCTION public.family_lookup_by_sender(p_clinic_id uuid, p_wa_id text)
RETURNS TABLE (
  group_id        uuid,
  group_name      text,
  sender_member_id uuid,
  member_id       uuid,
  patient_id      uuid,
  full_name       text,
  phone           text,
  is_sender       boolean,
  relation_to_sender text,
  aliases         text[]
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH senders AS (
    SELECT fm.id AS member_id, fm.group_id
    FROM public.family_members fm
    JOIN public.patients p ON p.id = fm.patient_id
    WHERE fm.clinic_id = p_clinic_id
      AND public.normalize_wa_phone(p.phone) = p_wa_id
  )
  SELECT
    g.id, g.name, s.member_id, m.id, m.patient_id, p.full_name, p.phone,
    (m.id = s.member_id),
    (
      SELECT CASE
        WHEN r.relation = 'orang_tua' AND r.from_member_id = m.id THEN 'orang_tua'
        WHEN r.relation = 'orang_tua' THEN 'anak'
        ELSE r.relation
      END
      FROM public.family_relations r
      WHERE r.group_id = g.id
        AND ((r.from_member_id = m.id AND r.to_member_id = s.member_id)
          OR (r.to_member_id = m.id AND r.from_member_id = s.member_id))
      LIMIT 1
    ),
    coalesce((
      SELECT array_agg(DISTINCT a.alias_norm)
      FROM public.family_aliases a
      WHERE a.group_id = g.id
        AND a.target_member_id = m.id
        AND (a.speaker_member_id IS NULL OR a.speaker_member_id = s.member_id)
    ), '{}')
  FROM senders s
  JOIN public.family_groups g ON g.id = s.group_id
  JOIN public.family_members m ON m.group_id = g.id
  JOIN public.patients p ON p.id = m.patient_id
$$;
REVOKE ALL ON FUNCTION public.family_lookup_by_sender(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.family_lookup_by_sender(uuid, text) TO service_role;
