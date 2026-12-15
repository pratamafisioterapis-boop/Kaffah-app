-- Catat siapa yang mengisi data Grup Keluarga, supaya lognya kelihatan.
--
-- 1. Setiap baris family_* menyimpan created_by (akun yang membuat);
--    family_groups juga updated_by. Nilainya diambil dari auth.uid() di
--    database, jadi tidak bisa dilewati atau dipalsukan dari frontend.
-- 2. Setiap tambah / ubah / hapus ditulis ke audit_logs (tabel log yang sudah
--    dipakai appointments & daily_recaps). changes berisi:
--      group_id    grup keluarga yang bersangkutan (untuk riwayat per grup)
--      actor_name  nama akun saat itu (snapshot, tetap terbaca walau nama berubah)
--      label       teks siap tampil, mis. "Budi adalah orang tua dari Rafi"
--      row | old/new  isi baris
--    Feed lonceng memfilter resource_type appointments/daily_recaps, jadi baris
--    ini tidak ikut muncul di lonceng.

-- ───────────────────────── Kolom ─────────────────────────
ALTER TABLE public.family_groups
  ADD COLUMN IF NOT EXISTS created_by uuid DEFAULT auth.uid(),
  ADD COLUMN IF NOT EXISTS updated_by uuid;
ALTER TABLE public.family_members
  ADD COLUMN IF NOT EXISTS created_by uuid DEFAULT auth.uid();
ALTER TABLE public.family_relations
  ADD COLUMN IF NOT EXISTS created_by uuid DEFAULT auth.uid();
ALTER TABLE public.family_aliases
  ADD COLUMN IF NOT EXISTS created_by uuid DEFAULT auth.uid();

-- ───────────────────────── Teks log ─────────────────────────
-- Label siap tampil untuk satu baris family_*. Dipakai trigger log dan
-- backfill di bawah. Tidak dibuka untuk klien (lihat REVOKE).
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
        WHEN 'pasangan'  THEN 'pasangan dari'
        WHEN 'orang_tua' THEN 'orang tua dari'
        WHEN 'saudara'   THEN 'saudara dari'
        WHEN 'kerabat'   THEN 'kerabat dari'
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

-- ───────────────────────── Data lama (15 Des 2026 pagi) ─────────────────────────
-- Data keluarga pertama diisi 15 Des 2026 01:34–02:12 UTC (09:34–10:12 WITA),
-- sebelum pencatatan ini ada. Log permintaan Supabase (edge logs) menunjukkan
-- SEMUA penulisan ke tabel family_* di jendela itu dilakukan satu akun admin.
-- Isi created_by dan satu baris log "dibuat" per baris, ditandai backfill.
-- Dijalankan sebelum trigger dibuat supaya trigger tidak menimpanya. Di
-- database lain (akun tidak ada) bagian ini dilewati.
DO $$
DECLARE
  v_actor uuid := 'e8432e86-2296-4cae-b65f-157b9152f31a';
  v_name  text;
  v_from  timestamptz := '2026-12-15 01:34:00+00';
  v_to    timestamptz := '2026-12-15 02:12:30+00';
BEGIN
  SELECT full_name INTO v_name FROM public.users WHERE id = v_actor;
  IF v_name IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.family_groups    SET created_by = v_actor WHERE created_by IS NULL AND created_at BETWEEN v_from AND v_to;
  UPDATE public.family_members   SET created_by = v_actor WHERE created_by IS NULL AND created_at BETWEEN v_from AND v_to;
  UPDATE public.family_relations SET created_by = v_actor WHERE created_by IS NULL AND created_at BETWEEN v_from AND v_to;
  UPDATE public.family_aliases   SET created_by = v_actor WHERE created_by IS NULL AND created_at BETWEEN v_from AND v_to;

  INSERT INTO public.audit_logs (user_id, clinic_id, action, resource_type, resource_id, changes, created_at)
  SELECT v_actor, s.clinic_id, 'INSERT', s.tbl, s.id,
         jsonb_build_object(
           'group_id', s.group_id,
           'actor_name', v_name,
           'label', public.family_log_label(s.tbl, s.r),
           'row', s.r,
           'backfill', true
         ),
         s.created_at
  FROM (
    SELECT 'family_groups'::text AS tbl, g.id, g.clinic_id, g.id AS group_id, g.created_at, to_jsonb(g) AS r
      FROM public.family_groups g WHERE g.created_by = v_actor AND g.created_at BETWEEN v_from AND v_to
    UNION ALL
    SELECT 'family_members', m.id, m.clinic_id, m.group_id, m.created_at, to_jsonb(m)
      FROM public.family_members m WHERE m.created_by = v_actor AND m.created_at BETWEEN v_from AND v_to
    UNION ALL
    SELECT 'family_relations', x.id, x.clinic_id, x.group_id, x.created_at, to_jsonb(x)
      FROM public.family_relations x WHERE x.created_by = v_actor AND x.created_at BETWEEN v_from AND v_to
    UNION ALL
    SELECT 'family_aliases', a.id, a.clinic_id, a.group_id, a.created_at, to_jsonb(a)
      FROM public.family_aliases a WHERE a.created_by = v_actor AND a.created_at BETWEEN v_from AND v_to
  ) s
  WHERE NOT EXISTS (
    SELECT 1 FROM public.audit_logs l
    WHERE l.resource_type = s.tbl AND l.resource_id = s.id AND l.action = 'INSERT'
  );
END $$;

-- ───────────────────────── Stempel pengisi ─────────────────────────
CREATE OR REPLACE FUNCTION public.family_groups_stamp_actor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := coalesce(auth.uid(), NEW.created_by);
    NEW.updated_by := NULL;
  ELSE
    NEW.created_by := OLD.created_by;
    NEW.updated_by := coalesce(auth.uid(), NEW.updated_by);
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.family_child_stamp_actor()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := coalesce(auth.uid(), NEW.created_by);
  ELSE
    NEW.created_by := OLD.created_by;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_family_groups_stamp_actor ON public.family_groups;
CREATE TRIGGER trg_family_groups_stamp_actor
  BEFORE INSERT OR UPDATE ON public.family_groups
  FOR EACH ROW EXECUTE FUNCTION public.family_groups_stamp_actor();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['family_members', 'family_relations', 'family_aliases']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_stamp_actor ON public.%I', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%s_stamp_actor BEFORE INSERT OR UPDATE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.family_child_stamp_actor()', t, t);
  END LOOP;
END $$;

-- ───────────────────────── Log ke audit_logs ─────────────────────────
CREATE OR REPLACE FUNCTION public.family_log_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor   uuid := auth.uid();
  v_row     jsonb;
  v_old     jsonb;
  v_group   uuid;
  v_changes jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_row := to_jsonb(OLD);
  ELSE
    v_row := to_jsonb(NEW);
  END IF;
  IF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
  END IF;

  IF TG_TABLE_NAME = 'family_groups' THEN
    v_group := (v_row->>'id')::uuid;
    -- Hanya perubahan nama / catatan yang berarti bagi staf.
    IF TG_OP = 'UPDATE'
       AND (v_row->>'name')  IS NOT DISTINCT FROM (v_old->>'name')
       AND (v_row->>'notes') IS NOT DISTINCT FROM (v_old->>'notes') THEN
      RETURN NULL;
    END IF;
  ELSE
    v_group := (v_row->>'group_id')::uuid;
    IF TG_OP = 'DELETE' THEN
      -- Ikut terhapus karena grupnya dihapus: cukup log "grup dihapus".
      IF NOT EXISTS (SELECT 1 FROM family_groups WHERE id = v_group) THEN
        RETURN NULL;
      END IF;
      -- Hubungan / panggilan ikut terhapus karena anggotanya dikeluarkan:
      -- cukup log "anggota dikeluarkan".
      IF TG_TABLE_NAME = 'family_relations' AND (
           NOT EXISTS (SELECT 1 FROM family_members WHERE id = (v_row->>'from_member_id')::uuid)
        OR NOT EXISTS (SELECT 1 FROM family_members WHERE id = (v_row->>'to_member_id')::uuid)
      ) THEN
        RETURN NULL;
      END IF;
      IF TG_TABLE_NAME = 'family_aliases' AND (
           NOT EXISTS (SELECT 1 FROM family_members WHERE id = (v_row->>'target_member_id')::uuid)
        OR (v_row->>'speaker_member_id' IS NOT NULL AND NOT EXISTS (
              SELECT 1 FROM family_members WHERE id = (v_row->>'speaker_member_id')::uuid))
      ) THEN
        RETURN NULL;
      END IF;
    END IF;
  END IF;

  v_changes := jsonb_build_object(
    'group_id', v_group,
    'actor_name', (SELECT full_name FROM users WHERE id = v_actor),
    'label', family_log_label(TG_TABLE_NAME, v_row)
  ) || CASE
    WHEN TG_OP = 'UPDATE' THEN jsonb_build_object('old', v_old, 'new', v_row)
    ELSE jsonb_build_object('row', v_row)
  END;

  INSERT INTO audit_logs (user_id, clinic_id, action, resource_type, resource_id, changes)
  VALUES (v_actor, (v_row->>'clinic_id')::uuid, TG_OP, TG_TABLE_NAME, (v_row->>'id')::uuid, v_changes);

  RETURN NULL;
END $$;

REVOKE ALL ON FUNCTION public.family_log_change() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['family_groups', 'family_members', 'family_relations', 'family_aliases']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_log ON public.%I', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%s_log AFTER INSERT OR UPDATE OR DELETE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.family_log_change()', t, t);
  END LOOP;
END $$;

-- Riwayat per grup di layar Kelola Keluarga.
CREATE INDEX IF NOT EXISTS idx_audit_logs_family_group
  ON public.audit_logs ((changes->>'group_id'), created_at DESC)
  WHERE resource_type IN ('family_groups', 'family_members', 'family_relations', 'family_aliases');
