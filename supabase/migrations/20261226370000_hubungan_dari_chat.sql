-- Hubungan keluarga yang disebut pasien di chat WhatsApp dicatat walau tanpa booking dan walau nomornya sama
-- (lihat supabase/functions/_shared/wa_hubungan.ts). Mengganti family_link_from_chat (20261217120000), parameternya sama.
--
-- Yang berubah:
--   - Data isian staf menang: bila keduanya sudah punya hubungan yang diisi staf, tidak diubah ('tetap_data_staf').
--     Hubungan yang dulu dicatat sistem (tanpa akun staf) tetap bisa diperbaiki seperti sebelumnya.
--   - Bila staf pernah menghapus hubungan, anggota, atau grup kedua pasien ini, atau menolak sarannya, chat tidak
--     mencatatnya lagi ('pernah_dihapus_staf').
--   - Hubungan yang dikenal ditambah: cucu, mertua, ipar, sepupu, tante, om, keponakan.
--   - Grup teman hanya dilepas bila berasal dari data rujukan ("direferensi oleh").
--   - Dua pesan yang diproses bersamaan tidak membuat dua grup.
-- p_relation = hubungan PASIEN LAIN terhadap PENGIRIM ("nenek saya" = nenek).

CREATE OR REPLACE FUNCTION public.family_link_from_chat(
  p_clinic_id uuid,
  p_sender_patient_id uuid,
  p_other_patient_id uuid,
  p_relation text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rel text := lower(btrim(coalesce(p_relation, '')));
  v_stored text;
  v_other_is_from boolean := true;
  v_g_sender uuid;
  v_g_other uuid;
  v_group uuid;
  v_m_sender uuid;
  v_m_other uuid;
  v_name text;
  v_status text := 'ditambah';
  v_from uuid;
  v_to uuid;
  v_tg uuid;
  v_moved boolean := false;
  v_rujukan boolean;
BEGIN
  IF p_sender_patient_id IS NULL OR p_other_patient_id IS NULL OR p_sender_patient_id = p_other_patient_id THEN
    RETURN 'tidak_valid';
  END IF;
  -- Hubungan tersimpan dibaca "from adalah <relation> dari to".
  CASE v_rel
    WHEN 'kakak', 'adik' THEN v_stored := 'saudara';
    WHEN 'ibu', 'bapak' THEN v_stored := 'orang_tua';
    WHEN 'anak' THEN v_stored := 'orang_tua'; v_other_is_from := false;
    WHEN 'suami', 'istri' THEN v_stored := 'pasangan';
    WHEN 'nenek', 'kakek' THEN v_stored := 'kakek_nenek';
    WHEN 'cucu' THEN v_stored := 'kakek_nenek'; v_other_is_from := false;
    WHEN 'mertua' THEN v_stored := 'mertua';
    WHEN 'ipar' THEN v_stored := 'ipar';
    WHEN 'sepupu' THEN v_stored := 'sepupu';
    WHEN 'tante', 'om' THEN v_stored := 'paman_bibi';
    WHEN 'keponakan' THEN v_stored := 'paman_bibi'; v_other_is_from := false;
    ELSE RETURN 'hubungan_tidak_dikenal';
  END CASE;

  IF (SELECT count(*) FROM patients WHERE clinic_id = p_clinic_id AND id IN (p_sender_patient_id, p_other_patient_id)) <> 2 THEN
    RETURN 'pasien_tidak_ditemukan';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('family_link_from_chat'), hashtext(p_clinic_id::text));

  SELECT EXISTS (
    SELECT 1 FROM patients p
    WHERE (p.id = p_sender_patient_id AND p.referred_by_patient_id = p_other_patient_id)
       OR (p.id = p_other_patient_id AND p.referred_by_patient_id = p_sender_patient_id)
  ) INTO v_rujukan;

  -- Isian staf menang. "teman" dari data rujukan bukan isian staf walau tersimpan atas nama staf yang menyimpan pasien.
  IF EXISTS (
    SELECT 1
    FROM family_relations r
    JOIN family_members a ON a.id = r.from_member_id
    JOIN family_members b ON b.id = r.to_member_id
    WHERE r.clinic_id = p_clinic_id AND r.created_by IS NOT NULL
      AND ((a.patient_id = p_sender_patient_id AND b.patient_id = p_other_patient_id)
        OR (a.patient_id = p_other_patient_id AND b.patient_id = p_sender_patient_id))
      AND NOT (r.relation = 'teman' AND v_rujukan)
  ) THEN
    RETURN 'tetap_data_staf';
  END IF;

  IF EXISTS (
    SELECT 1 FROM family_suggestion_dismissals d
    WHERE d.clinic_id = p_clinic_id AND d.source IN ('same_phone', 'phone_owner')
      AND ((d.patient_id = p_sender_patient_id AND d.other_patient_id = p_other_patient_id)
        OR (d.patient_id = p_other_patient_id AND d.other_patient_id = p_sender_patient_id))
  ) OR EXISTS (
    SELECT 1
    FROM audit_logs d
    JOIN audit_logs s ON s.clinic_id = p_clinic_id AND s.resource_type = 'family_members' AND s.action = 'INSERT'
      AND s.changes->>'group_id' = d.changes->>'group_id' AND s.changes->'row'->>'patient_id' = p_sender_patient_id::text
    JOIN audit_logs o ON o.clinic_id = p_clinic_id AND o.resource_type = 'family_members' AND o.action = 'INSERT'
      AND o.changes->>'group_id' = d.changes->>'group_id' AND o.changes->'row'->>'patient_id' = p_other_patient_id::text
    WHERE d.clinic_id = p_clinic_id AND d.action = 'DELETE' AND d.user_id IS NOT NULL
      AND (d.resource_type = 'family_groups'
        OR (d.resource_type = 'family_members'
          AND d.changes->'row'->>'patient_id' IN (p_sender_patient_id::text, p_other_patient_id::text))
        OR (d.resource_type = 'family_relations'
          AND d.changes->'row'->>'from_member_id' IN (s.resource_id::text, o.resource_id::text)
          AND d.changes->'row'->>'to_member_id' IN (s.resource_id::text, o.resource_id::text)))
  ) THEN
    RETURN 'pernah_dihapus_staf';
  END IF;

  -- Grup yang sudah memuat keduanya didahulukan.
  SELECT m.group_id INTO v_group
    FROM family_members m
    JOIN family_members n ON n.group_id = m.group_id AND n.patient_id = p_other_patient_id
    JOIN family_groups g ON g.id = m.group_id
    WHERE m.patient_id = p_sender_patient_id AND g.clinic_id = p_clinic_id AND g.kind = 'keluarga'
    ORDER BY g.created_at LIMIT 1;

  IF v_group IS NULL THEN
    SELECT m.group_id INTO v_g_sender FROM family_members m JOIN family_groups g ON g.id = m.group_id
      WHERE m.patient_id = p_sender_patient_id AND g.clinic_id = p_clinic_id AND g.kind = 'keluarga'
      ORDER BY g.created_at LIMIT 1;
    SELECT m.group_id INTO v_g_other FROM family_members m JOIN family_groups g ON g.id = m.group_id
      WHERE m.patient_id = p_other_patient_id AND g.clinic_id = p_clinic_id AND g.kind = 'keluarga'
      ORDER BY g.created_at LIMIT 1;
    IF v_g_sender IS NOT NULL AND v_g_other IS NOT NULL THEN
      RETURN 'beda_grup';
    END IF;
    v_group := coalesce(v_g_sender, v_g_other);
  END IF;

  IF v_group IS NULL THEN
    SELECT btrim(full_name) INTO v_name FROM patients WHERE id = p_sender_patient_id;
    INSERT INTO family_groups (clinic_id, name, kind, notes)
      VALUES (p_clinic_id, 'Keluarga ' || coalesce(nullif(v_name, ''), 'pasien'), 'keluarga',
              'Dibuat agent WA dari chat pasien (hubungan disebut pengirim).')
      RETURNING id INTO v_group;
    v_status := 'grup_baru';
  END IF;

  INSERT INTO family_members (clinic_id, group_id, patient_id) VALUES (p_clinic_id, v_group, p_sender_patient_id)
    ON CONFLICT (group_id, patient_id) DO NOTHING;
  INSERT INTO family_members (clinic_id, group_id, patient_id) VALUES (p_clinic_id, v_group, p_other_patient_id)
    ON CONFLICT (group_id, patient_id) DO NOTHING;
  SELECT id INTO v_m_sender FROM family_members WHERE group_id = v_group AND patient_id = p_sender_patient_id;
  SELECT id INTO v_m_other FROM family_members WHERE group_id = v_group AND patient_id = p_other_patient_id;

  v_from := CASE WHEN v_other_is_from THEN v_m_other ELSE v_m_sender END;
  v_to := CASE WHEN v_other_is_from THEN v_m_sender ELSE v_m_other END;
  IF EXISTS (
    SELECT 1 FROM family_relations
    WHERE group_id = v_group AND relation = v_stored
      AND ((from_member_id = v_from AND to_member_id = v_to)
           OR (v_stored IN ('saudara', 'pasangan', 'ipar', 'sepupu') AND from_member_id = v_to AND to_member_id = v_from))
  ) THEN
    v_status := 'sudah_ada';
  ELSE
    -- Yang tersisa di sini hanya hubungan yang dulu dicatat sistem (isian staf sudah keluar di atas).
    DELETE FROM family_relations
      WHERE group_id = v_group
        AND ((from_member_id = v_m_sender AND to_member_id = v_m_other) OR (from_member_id = v_m_other AND to_member_id = v_m_sender));
    IF FOUND AND v_status <> 'grup_baru' THEN
      v_status := 'diperbaiki';
    END IF;
    INSERT INTO family_relations (clinic_id, group_id, from_member_id, to_member_id, relation)
      VALUES (p_clinic_id, v_group, v_from, v_to, v_stored)
      ON CONFLICT DO NOTHING;
  END IF;

  -- Grup teman/kolega yang juga memuat pengirim (mis. "Teman Endang Wahyuni" dari data rujukan): pasien lain
  -- dikeluarkan karena hubungannya kini tercatat sebagai keluarga. Anggota lain tidak disentuh. Grup yang tinggal satu
  -- anggota dihapus. Tanpa hubungan rujukan, grup itu buatan staf dan dibiarkan.
  IF v_rujukan THEN
    FOR v_tg IN
      SELECT g.id FROM family_groups g
      WHERE g.clinic_id = p_clinic_id AND g.kind = 'teman'
        AND EXISTS (SELECT 1 FROM family_members m WHERE m.group_id = g.id AND m.patient_id = p_sender_patient_id)
        AND EXISTS (SELECT 1 FROM family_members m WHERE m.group_id = g.id AND m.patient_id = p_other_patient_id)
    LOOP
      DELETE FROM family_members WHERE group_id = v_tg AND patient_id = p_other_patient_id;
      IF (SELECT count(*) FROM family_members WHERE group_id = v_tg) < 2 THEN
        DELETE FROM family_groups WHERE id = v_tg;
      END IF;
      v_moved := true;
    END LOOP;
  END IF;

  INSERT INTO family_aliases (clinic_id, group_id, speaker_member_id, target_member_id, alias)
    VALUES (p_clinic_id, v_group, v_m_sender, v_m_other, v_rel)
    ON CONFLICT DO NOTHING;

  RETURN v_status || CASE WHEN v_moved THEN '+keluar_grup_teman' ELSE '' END;
END;
$$;

REVOKE ALL ON FUNCTION public.family_link_from_chat(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.family_link_from_chat(uuid, uuid, uuid, text) TO service_role;
