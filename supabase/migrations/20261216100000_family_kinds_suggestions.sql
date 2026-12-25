-- Menu "Keluarga Pasien" (Clinic Management, owner dan admin).
--
-- 1. Jenis grup: keluarga, teman, kolega (family_groups.kind). Grup lama = keluarga.
-- 2. Hubungan lebih lengkap. Arah tetap "from adalah <relation> dari to":
--      orang_tua    from orang tua dari to      (kebalikan: anak)
--      kakek_nenek  from kakek/nenek dari to    (kebalikan: cucu)
--      paman_bibi   from paman/bibi dari to     (kebalikan: keponakan)
--      mertua       from mertua dari to         (kebalikan: menantu)
--      pasangan, saudara, sepupu, ipar, kerabat, teman, kolega: saling.
-- 3. Saran otomatis (family_suggestions) dari data yang sudah ada: direferensi
--    oleh, nomor WA yang sama, dan pemilik nomor HP. Saran yang diabaikan staf
--    disimpan di family_suggestion_dismissals supaya tidak muncul lagi.
-- 4. Aturan otomatis per klinik (family_auto_rules). Semua MATI sampai owner
--    atau admin menyalakannya di menu. Bila menyala, trigger di patients
--    memasukkan pasien baru (termasuk yang dibuat agent WA lewat webhook) ke
--    grup yang cocok.
-- 5. Agent WA (family_lookup_by_sender) hanya membaca grup berjenis keluarga,
--    supaya teman atau kolega dari referensi tidak saling melihat data pasien
--    lewat nomor WA. Grup lama semuanya keluarga, jadi perilaku agent tidak
--    berubah untuk data yang sudah ada.

-- ───────────────────────── 1. Jenis grup ─────────────────────────
ALTER TABLE public.family_groups
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'keluarga';

ALTER TABLE public.family_groups DROP CONSTRAINT IF EXISTS family_groups_kind_check;
ALTER TABLE public.family_groups
  ADD CONSTRAINT family_groups_kind_check CHECK (kind IN ('keluarga', 'teman', 'kolega'));

-- ───────────────────────── 2. Hubungan ─────────────────────────
ALTER TABLE public.family_relations DROP CONSTRAINT IF EXISTS family_relations_relation_check;
ALTER TABLE public.family_relations
  ADD CONSTRAINT family_relations_relation_check CHECK (relation IN (
    'pasangan', 'orang_tua', 'saudara', 'kerabat',
    'kakek_nenek', 'paman_bibi', 'mertua',
    'sepupu', 'ipar', 'teman', 'kolega'
  ));

-- Hubungan pilihan staf ("A adalah <rel> dari B") → baris tersimpan.
-- swap = true berarti disimpan dari B ke A.
CREATE OR REPLACE FUNCTION public.family_relation_store(p_rel text, OUT stored text, OUT swap boolean)
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    CASE p_rel
      WHEN 'anak' THEN 'orang_tua'
      WHEN 'cucu' THEN 'kakek_nenek'
      WHEN 'keponakan' THEN 'paman_bibi'
      WHEN 'menantu' THEN 'mertua'
      ELSE p_rel
    END,
    p_rel IN ('anak', 'cucu', 'keponakan', 'menantu')
$$;

-- Label log riwayat (dipakai trigger family_log_change). Sama dengan versi
-- 20261215120000, ditambah hubungan baru.
CREATE OR REPLACE FUNCTION public.family_log_label(p_table text, p_row jsonb)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_a text;
  v_b text;
  v_c text;
BEGIN
  IF p_table = 'family_groups' THEN
    RETURN p_row->>'name';
  ELSIF p_table = 'family_members' THEN
    SELECT full_name INTO v_a FROM patients WHERE id = (p_row->>'patient_id')::uuid;
    RETURN coalesce(v_a, 'pasien');
  ELSIF p_table = 'family_relations' THEN
    SELECT p.full_name INTO v_a FROM family_members m JOIN patients p ON p.id = m.patient_id
      WHERE m.id = (p_row->>'from_member_id')::uuid;
    SELECT p.full_name INTO v_b FROM family_members m JOIN patients p ON p.id = m.patient_id
      WHERE m.id = (p_row->>'to_member_id')::uuid;
    RETURN coalesce(v_a, '?') || ' adalah ' ||
      CASE p_row->>'relation'
        WHEN 'pasangan'    THEN 'pasangan dari'
        WHEN 'orang_tua'   THEN 'orang tua dari'
        WHEN 'saudara'     THEN 'saudara kandung dari'
        WHEN 'kerabat'     THEN 'kerabat dari'
        WHEN 'kakek_nenek' THEN 'kakek atau nenek dari'
        WHEN 'paman_bibi'  THEN 'paman atau bibi dari'
        WHEN 'mertua'      THEN 'mertua dari'
        WHEN 'sepupu'      THEN 'sepupu dari'
        WHEN 'ipar'        THEN 'ipar dari'
        WHEN 'teman'       THEN 'teman dari'
        WHEN 'kolega'      THEN 'kolega dari'
        ELSE coalesce(p_row->>'relation', '') || ' dari'
      END || ' ' || coalesce(v_b, '?');
  ELSIF p_table = 'family_aliases' THEN
    SELECT p.full_name INTO v_a FROM family_members m JOIN patients p ON p.id = m.patient_id
      WHERE m.id = (p_row->>'target_member_id')::uuid;
    IF p_row->>'speaker_member_id' IS NOT NULL THEN
      SELECT p.full_name INTO v_c FROM family_members m JOIN patients p ON p.id = m.patient_id
        WHERE m.id = (p_row->>'speaker_member_id')::uuid;
    END IF;
    RETURN '“' || coalesce(p_row->>'alias', '') || '” = ' || coalesce(v_a, '?') ||
      CASE WHEN v_c IS NOT NULL THEN ' (oleh ' || v_c || ')' ELSE '' END;
  END IF;
  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION public.family_log_label(text, jsonb) FROM PUBLIC, anon, authenticated;

-- ───────────────────────── Tabel baru ─────────────────────────
CREATE TABLE IF NOT EXISTS public.family_auto_rules (
  clinic_id          uuid PRIMARY KEY REFERENCES public.clinics(id) ON DELETE CASCADE,
  referral_as_friend boolean NOT NULL DEFAULT false, -- pasien yang direferensi → grup teman perujuknya
  same_phone         boolean NOT NULL DEFAULT false, -- pasien baru dengan nomor WA yang sama → grup keluarga pemilik nomor
  phone_owner        boolean NOT NULL DEFAULT false, -- isi hubungan dari data pemilik nomor HP
  updated_at         timestamptz NOT NULL DEFAULT now(),
  updated_by         uuid DEFAULT auth.uid()
);

CREATE TABLE IF NOT EXISTS public.family_suggestion_dismissals (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id        uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  source           text NOT NULL CHECK (source IN ('referral', 'same_phone', 'phone_owner')),
  patient_id       uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  other_patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  created_at       timestamptz NOT NULL DEFAULT now(),
  created_by       uuid DEFAULT auth.uid(),
  UNIQUE (clinic_id, source, patient_id, other_patient_id)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['family_auto_rules', 'family_suggestion_dismissals']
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

-- ───────────────────────── Menghubungkan dua pasien ─────────────────────────
-- "A adalah p_rel dari B". Grup: p_group_id bila diisi; bila tidak, grup
-- berjenis p_kind yang sudah berisi B (lalu A); bila tidak ada, grup baru
-- bernama p_new_group_name. Keduanya dipastikan anggota. Hubungan hanya ditulis
-- bila belum ada hubungan apa pun antara keduanya di grup itu.
-- SECURITY INVOKER: dari aplikasi, RLS staf berlaku.
CREATE OR REPLACE FUNCTION public.family_link_patients(
  p_clinic_id uuid,
  p_a uuid,
  p_rel text,
  p_b uuid,
  p_group_id uuid DEFAULT NULL,
  p_new_group_name text DEFAULT NULL,
  p_kind text DEFAULT 'keluarga'
)
RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_group uuid := p_group_id;
  v_ma uuid;
  v_mb uuid;
  v_store record;
  v_name text;
BEGIN
  IF p_a IS NULL OR p_b IS NULL OR p_a = p_b THEN
    RAISE EXCEPTION 'Pilih dua pasien yang berbeda';
  END IF;

  IF v_group IS NULL THEN
    SELECT g.id INTO v_group
    FROM family_groups g JOIN family_members m ON m.group_id = g.id
    WHERE g.clinic_id = p_clinic_id AND g.kind = coalesce(p_kind, 'keluarga')
      AND m.patient_id IN (p_a, p_b)
    ORDER BY (m.patient_id = p_b) DESC, g.created_at
    LIMIT 1;
  END IF;

  IF v_group IS NULL THEN
    SELECT full_name INTO v_name FROM patients WHERE id = p_b AND clinic_id = p_clinic_id;
    INSERT INTO family_groups (clinic_id, name, kind)
    VALUES (
      p_clinic_id,
      coalesce(nullif(btrim(p_new_group_name), ''),
        CASE coalesce(p_kind, 'keluarga') WHEN 'teman' THEN 'Teman ' WHEN 'kolega' THEN 'Kolega ' ELSE 'Keluarga ' END
        || coalesce(v_name, 'pasien')),
      coalesce(p_kind, 'keluarga')
    )
    RETURNING id INTO v_group;
  END IF;

  INSERT INTO family_members (clinic_id, group_id, patient_id)
  VALUES (p_clinic_id, v_group, p_b) ON CONFLICT (group_id, patient_id) DO NOTHING;
  INSERT INTO family_members (clinic_id, group_id, patient_id)
  VALUES (p_clinic_id, v_group, p_a) ON CONFLICT (group_id, patient_id) DO NOTHING;

  IF p_rel IS NOT NULL THEN
    SELECT id INTO v_ma FROM family_members WHERE group_id = v_group AND patient_id = p_a;
    SELECT id INTO v_mb FROM family_members WHERE group_id = v_group AND patient_id = p_b;
    IF NOT EXISTS (
      SELECT 1 FROM family_relations r
      WHERE r.group_id = v_group
        AND ((r.from_member_id = v_ma AND r.to_member_id = v_mb) OR (r.from_member_id = v_mb AND r.to_member_id = v_ma))
    ) THEN
      SELECT * INTO v_store FROM family_relation_store(p_rel);
      INSERT INTO family_relations (clinic_id, group_id, from_member_id, to_member_id, relation)
      VALUES (
        p_clinic_id, v_group,
        CASE WHEN v_store.swap THEN v_mb ELSE v_ma END,
        CASE WHEN v_store.swap THEN v_ma ELSE v_mb END,
        v_store.stored
      );
    END IF;
  END IF;

  RETURN v_group;
END $$;

-- Ganti hubungan antara dua anggota satu grup (menu Ubah silsilah).
-- p_rel NULL = hapus hubungannya saja.
CREATE OR REPLACE FUNCTION public.family_set_relation(p_group_id uuid, p_a_member uuid, p_rel text, p_b_member uuid)
RETURNS void
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_clinic uuid;
  v_store record;
BEGIN
  SELECT clinic_id INTO v_clinic FROM family_groups WHERE id = p_group_id;
  IF v_clinic IS NULL THEN
    RAISE EXCEPTION 'Grup tidak ditemukan';
  END IF;

  DELETE FROM family_relations r
  WHERE r.group_id = p_group_id
    AND ((r.from_member_id = p_a_member AND r.to_member_id = p_b_member)
      OR (r.from_member_id = p_b_member AND r.to_member_id = p_a_member));

  IF p_rel IS NOT NULL THEN
    SELECT * INTO v_store FROM family_relation_store(p_rel);
    INSERT INTO family_relations (clinic_id, group_id, from_member_id, to_member_id, relation)
    VALUES (
      v_clinic, p_group_id,
      CASE WHEN v_store.swap THEN p_b_member ELSE p_a_member END,
      CASE WHEN v_store.swap THEN p_a_member ELSE p_b_member END,
      v_store.stored
    );
  END IF;
END $$;

-- Pemilik nomor HP ("pemilik nomor adalah X dari pasien") → hubungan pilihan staf.
CREATE OR REPLACE FUNCTION public.family_relation_from_phone_owner(p_owner_relation text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE p_owner_relation
    WHEN 'anak' THEN 'anak'
    WHEN 'orang_tua' THEN 'orang_tua'
    WHEN 'suami' THEN 'pasangan'
    WHEN 'istri' THEN 'pasangan'
    WHEN 'cucu' THEN 'cucu'
    WHEN 'menantu' THEN 'menantu'
    WHEN 'mertua' THEN 'mertua'
    WHEN 'saudara' THEN 'saudara'
    ELSE NULL
  END
$$;

-- ───────────────────────── 3. Saran otomatis ─────────────────────────
-- Satu baris = "patient adalah relation dari other". group_id NULL berarti
-- grup baru dibuat saat saran diterima (nama di group_name).
CREATE OR REPLACE FUNCTION public.family_suggestions(p_clinic_id uuid)
RETURNS TABLE (
  source           text,
  patient_id       uuid,
  patient_name     text,
  other_patient_id uuid,
  other_name       text,
  relation         text,
  kind             text,
  group_id         uuid,
  group_name       text
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH pts AS (
    SELECT p.id, p.full_name, p.created_at,
           public.normalize_wa_phone(p.phone) AS wa,
           p.phone_owner_relation AS por,
           p.referred_by_patient_id AS ref
    FROM patients p
    WHERE p.clinic_id = p_clinic_id AND p.status = 'aktif'
  ),
  mem AS (
    SELECT m.patient_id, m.group_id, g.kind, g.name, g.created_at
    FROM family_members m JOIN family_groups g ON g.id = m.group_id
    WHERE m.clinic_id = p_clinic_id
  ),
  raw AS (
    -- Direferensi oleh: masuk grup teman perujuk.
    SELECT 'referral'::text AS source, p.id AS patient_id, p.full_name AS patient_name,
           r.id AS other_patient_id, r.full_name AS other_name,
           'teman'::text AS relation, 'teman'::text AS kind
    FROM pts p JOIN pts r ON r.id = p.ref
    UNION ALL
    -- Nomor WA sama. Bila satu pihak pemilik nomor dan pihak lain mencatat
    -- hubungannya, hubungan diisi dari situ.
    SELECT
      CASE
        WHEN b.por = 'sendiri' AND public.family_relation_from_phone_owner(a.por) IS NOT NULL THEN 'phone_owner'
        WHEN a.por = 'sendiri' AND public.family_relation_from_phone_owner(b.por) IS NOT NULL THEN 'phone_owner'
        ELSE 'same_phone'
      END,
      CASE WHEN a.por = 'sendiri' AND public.family_relation_from_phone_owner(b.por) IS NOT NULL THEN a.id ELSE b.id END,
      CASE WHEN a.por = 'sendiri' AND public.family_relation_from_phone_owner(b.por) IS NOT NULL THEN a.full_name ELSE b.full_name END,
      CASE WHEN a.por = 'sendiri' AND public.family_relation_from_phone_owner(b.por) IS NOT NULL THEN b.id ELSE a.id END,
      CASE WHEN a.por = 'sendiri' AND public.family_relation_from_phone_owner(b.por) IS NOT NULL THEN b.full_name ELSE a.full_name END,
      CASE
        WHEN b.por = 'sendiri' AND public.family_relation_from_phone_owner(a.por) IS NOT NULL THEN public.family_relation_from_phone_owner(a.por)
        WHEN a.por = 'sendiri' AND public.family_relation_from_phone_owner(b.por) IS NOT NULL THEN public.family_relation_from_phone_owner(b.por)
        ELSE 'kerabat'
      END,
      'keluarga'
    FROM pts a JOIN pts b ON a.wa = b.wa AND a.id < b.id
    WHERE length(coalesce(a.wa, '')) >= 10
  )
  SELECT x.source, x.patient_id, x.patient_name, x.other_patient_id, x.other_name, x.relation, x.kind,
         gg.group_id,
         coalesce(gg.name,
           CASE x.kind WHEN 'teman' THEN 'Teman ' WHEN 'kolega' THEN 'Kolega ' ELSE 'Keluarga ' END || x.other_name)
  FROM raw x
  LEFT JOIN LATERAL (
    SELECT m.group_id, m.name
    FROM mem m
    WHERE m.kind = x.kind AND m.patient_id IN (x.other_patient_id, x.patient_id)
    ORDER BY (m.patient_id = x.other_patient_id) DESC, m.created_at
    LIMIT 1
  ) gg ON true
  WHERE NOT EXISTS (
      SELECT 1 FROM mem a JOIN mem b ON a.group_id = b.group_id
      WHERE a.patient_id = x.patient_id AND b.patient_id = x.other_patient_id
    )
    AND NOT EXISTS (
      SELECT 1 FROM family_suggestion_dismissals d
      WHERE d.clinic_id = p_clinic_id AND d.source = x.source
        AND ((d.patient_id = x.patient_id AND d.other_patient_id = x.other_patient_id)
          OR (d.patient_id = x.other_patient_id AND d.other_patient_id = x.patient_id))
    )
  ORDER BY x.source, x.other_name, x.patient_name
$$;

-- Ringkasan kunjungan per anggota untuk dasbor dan pohon keluarga.
-- kunjungan = hari unik di daily_recaps; pembayaran = jumlah amount rekap.
CREATE OR REPLACE FUNCTION public.family_member_stats(p_clinic_id uuid)
RETURNS TABLE (
  patient_id    uuid,
  visits        integer,
  spend         numeric,
  first_visit   date,
  last_visit    date,
  therapist     text,
  pkg_name      text,
  pkg_remaining integer,
  pkg_total     integer
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH mem AS (
    SELECT DISTINCT patient_id FROM family_members WHERE clinic_id = p_clinic_id
  ),
  rec AS (
    SELECT coalesce(d.actual_patient_id, d.patient_id) AS pid, d.recap_date, d.amount, d.therapist_id
    FROM daily_recaps d
    WHERE d.clinic_id = p_clinic_id
      AND coalesce(d.actual_patient_id, d.patient_id) IN (SELECT patient_id FROM mem)
  ),
  agg AS (
    SELECT pid, count(DISTINCT recap_date)::int AS visits, coalesce(sum(amount), 0) AS spend,
           min(recap_date) AS first_visit, max(recap_date) AS last_visit
    FROM rec GROUP BY pid
  ),
  th AS (
    SELECT DISTINCT ON (r.pid) r.pid, ph.name
    FROM rec r JOIN physiotherapists ph ON ph.id = r.therapist_id
    GROUP BY r.pid, ph.name
    ORDER BY r.pid, count(*) DESC
  ),
  pk AS (
    SELECT DISTINCT ON (t.patient_id) t.patient_id, t.package_name, t.sessions_remaining, t.total_sessions
    FROM package_tracking t
    WHERE t.clinic_id = p_clinic_id AND t.status = 'aktif'
      AND t.patient_id IN (SELECT patient_id FROM mem)
    ORDER BY t.patient_id, t.created_at DESC
  )
  SELECT m.patient_id, coalesce(a.visits, 0), coalesce(a.spend, 0), a.first_visit, a.last_visit,
         th.name, pk.package_name, pk.sessions_remaining, pk.total_sessions
  FROM mem m
  LEFT JOIN agg a ON a.pid = m.patient_id
  LEFT JOIN th ON th.pid = m.patient_id
  LEFT JOIN pk ON pk.patient_id = m.patient_id
$$;

-- Sesi anggota keluarga per bulan (12 bulan terakhir), untuk grafik dasbor.
-- Satu sesi = satu pasien anggota datang di satu hari.
CREATE OR REPLACE FUNCTION public.family_monthly_visits(p_clinic_id uuid)
RETURNS TABLE (month date, visits integer, patients integer)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH v AS (
    SELECT DISTINCT coalesce(d.actual_patient_id, d.patient_id) AS pid, d.recap_date
    FROM daily_recaps d
    WHERE d.clinic_id = p_clinic_id
      AND d.recap_date >= (date_trunc('month', now() AT TIME ZONE 'Asia/Makassar') - interval '11 months')::date
      AND coalesce(d.actual_patient_id, d.patient_id) IN (
        SELECT patient_id FROM family_members WHERE clinic_id = p_clinic_id)
  )
  SELECT date_trunc('month', recap_date)::date, count(*)::int, count(DISTINCT pid)::int
  FROM v GROUP BY 1 ORDER BY 1
$$;

REVOKE ALL ON FUNCTION public.family_suggestions(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.family_member_stats(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.family_link_patients(uuid, uuid, text, uuid, uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.family_set_relation(uuid, uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.family_suggestions(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.family_member_stats(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.family_monthly_visits(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.family_monthly_visits(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.family_link_patients(uuid, uuid, text, uuid, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.family_set_relation(uuid, uuid, text, uuid) TO authenticated;

-- ───────────────────────── 4. Aturan otomatis ─────────────────────────
-- Berjalan saat pasien dibuat atau datanya berubah, dari mana pun asalnya
-- (form admin, agent WA lewat webhook). Tidak pernah menggagalkan simpan pasien.
CREATE OR REPLACE FUNCTION public.family_auto_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rules family_auto_rules%ROWTYPE;
  v_ref record;
  v_other record;
  v_wa text;
  v_rel text;
BEGIN
  SELECT * INTO v_rules FROM family_auto_rules WHERE clinic_id = NEW.clinic_id;
  IF NOT FOUND OR NEW.status IS DISTINCT FROM 'aktif' THEN
    RETURN NEW;
  END IF;

  BEGIN
    -- Direferensi oleh → grup teman perujuk.
    IF v_rules.referral_as_friend AND NEW.referred_by_patient_id IS NOT NULL
       AND (TG_OP = 'INSERT' OR NEW.referred_by_patient_id IS DISTINCT FROM OLD.referred_by_patient_id) THEN
      SELECT id, full_name INTO v_ref FROM patients
      WHERE id = NEW.referred_by_patient_id AND clinic_id = NEW.clinic_id AND id <> NEW.id;
      IF FOUND AND NOT EXISTS (
        SELECT 1 FROM family_suggestion_dismissals d
        WHERE d.clinic_id = NEW.clinic_id AND d.source = 'referral'
          AND ((d.patient_id = NEW.id AND d.other_patient_id = v_ref.id)
            OR (d.patient_id = v_ref.id AND d.other_patient_id = NEW.id))
      ) THEN
        PERFORM family_link_patients(NEW.clinic_id, NEW.id, 'teman', v_ref.id, NULL, NULL, 'teman');
      END IF;
    END IF;

    -- Nomor WA sama → grup keluarga pemilik nomor.
    v_wa := normalize_wa_phone(NEW.phone);
    IF v_rules.same_phone AND length(coalesce(v_wa, '')) >= 10
       AND (TG_OP = 'INSERT' OR NEW.phone IS DISTINCT FROM OLD.phone
            OR NEW.phone_owner_relation IS DISTINCT FROM OLD.phone_owner_relation) THEN
      SELECT p.id, p.phone_owner_relation AS por INTO v_other
      FROM patients p
      WHERE p.clinic_id = NEW.clinic_id AND p.id <> NEW.id AND p.status = 'aktif'
        AND normalize_wa_phone(p.phone) = v_wa
      ORDER BY
        EXISTS (SELECT 1 FROM family_members m JOIN family_groups g ON g.id = m.group_id
                WHERE m.patient_id = p.id AND g.kind = 'keluarga') DESC,
        coalesce(p.phone_owner_relation = 'sendiri', false) DESC,
        p.created_at
      LIMIT 1;
      IF FOUND AND NOT EXISTS (
        SELECT 1 FROM family_suggestion_dismissals d
        WHERE d.clinic_id = NEW.clinic_id AND d.source IN ('same_phone', 'phone_owner')
          AND ((d.patient_id = NEW.id AND d.other_patient_id = v_other.id)
            OR (d.patient_id = v_other.id AND d.other_patient_id = NEW.id))
      ) THEN
        v_rel := NULL;
        IF v_rules.phone_owner THEN
          IF v_other.por = 'sendiri' THEN
            -- Pemilik nomor (pasien lain) adalah X dari pasien baru.
            v_rel := family_relation_from_phone_owner(NEW.phone_owner_relation);
            IF v_rel IS NOT NULL THEN
              PERFORM family_link_patients(NEW.clinic_id, v_other.id, v_rel, NEW.id, NULL, NULL, 'keluarga');
            END IF;
          ELSIF NEW.phone_owner_relation = 'sendiri' THEN
            v_rel := family_relation_from_phone_owner(v_other.por);
            IF v_rel IS NOT NULL THEN
              PERFORM family_link_patients(NEW.clinic_id, NEW.id, v_rel, v_other.id, NULL, NULL, 'keluarga');
            END IF;
          END IF;
        END IF;
        IF v_rel IS NULL THEN
          PERFORM family_link_patients(NEW.clinic_id, NEW.id, NULL, v_other.id, NULL, NULL, 'keluarga');
        END IF;
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'family_auto_link gagal untuk pasien %: %', NEW.id, SQLERRM;
  END;

  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.family_auto_link() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_family_auto_link ON public.patients;
CREATE TRIGGER trg_family_auto_link
  AFTER INSERT OR UPDATE OF referred_by_patient_id, phone, phone_owner_relation, status ON public.patients
  FOR EACH ROW EXECUTE FUNCTION public.family_auto_link();

-- ───────────────────────── 5. Agent WA: hanya grup keluarga ─────────────────────────
-- Sama dengan versi 20261215160000 (pasien nonaktif tidak ikut), ditambah:
-- hanya grup kind = 'keluarga', dan hubungan baru dibaca dari sudut pandang pengirim.
CREATE OR REPLACE FUNCTION public.family_lookup_by_sender(p_clinic_id uuid, p_wa_id text)
RETURNS TABLE(group_id uuid, group_name text, sender_member_id uuid, member_id uuid, patient_id uuid, full_name text, phone text, is_sender boolean, relation_to_sender text, aliases text[])
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  WITH senders AS (
    SELECT fm.id AS member_id, fm.group_id
    FROM public.family_members fm
    JOIN public.patients p ON p.id = fm.patient_id
    JOIN public.family_groups g0 ON g0.id = fm.group_id
    WHERE fm.clinic_id = p_clinic_id
      AND g0.kind = 'keluarga'
      AND p.status = 'aktif'
      AND public.normalize_wa_phone(p.phone) = p_wa_id
  )
  SELECT
    g.id, g.name, s.member_id, m.id, m.patient_id, p.full_name, p.phone,
    (m.id = s.member_id),
    (
      SELECT CASE
        WHEN r.relation = 'orang_tua'   AND r.from_member_id = m.id THEN 'orang_tua'
        WHEN r.relation = 'orang_tua'   THEN 'anak'
        WHEN r.relation = 'kakek_nenek' AND r.from_member_id = m.id THEN 'kakek_nenek'
        WHEN r.relation = 'kakek_nenek' THEN 'cucu'
        WHEN r.relation = 'paman_bibi'  AND r.from_member_id = m.id THEN 'paman_bibi'
        WHEN r.relation = 'paman_bibi'  THEN 'keponakan'
        WHEN r.relation = 'mertua'      AND r.from_member_id = m.id THEN 'mertua'
        WHEN r.relation = 'mertua'      THEN 'menantu'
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
  WHERE p.status = 'aktif'
$function$;
