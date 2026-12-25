-- Agent WA mencatat hubungan keluarga yang disebut pengirim chat.
--
-- Kasus: Bu Endang chat "saya berdua sama kakak saya". Kakaknya (Lisa Rini) sudah pasien lama dengan nomor sendiri
-- dan hanya tercatat sebagai rujukan Bu Endang (grup "teman" dari saran direferensi oleh). Setelah agent mengenali
-- kakaknya lewat data rujukan dan membooking jadwalnya, hubungan yang disebut pengirim disimpan ke grup KELUARGA
-- (family_groups kind = keluarga), supaya chat berikutnya langsung terbaca lewat family_lookup_by_sender.
--
-- Aturan:
--   - Membuat grup keluarga baru bila keduanya belum punya, atau menambah anggota ke grup keluarga
--     yang sudah memuat salah satunya. Nama dan nama panggilan tidak diubah.
--   - Bila pasien lain masih tercatat di grup teman/kolega bersama pengirim (dari data rujukan), ia dikeluarkan dari
--     grup itu (anggota lain tetap). Grup yang tinggal satu anggota dihapus.
--   - Bila keduanya ada di grup keluarga yang BERBEDA, tidak ada perubahan (staf yang menggabungkan).
--   - Bila hubungan yang sama sudah tercatat, tidak ada perubahan. Bila tercatat hubungan lain (mis. kerabat padahal
--     pengirim bilang kakak), hubungan itu diganti dengan yang disebut pengirim (status 'diperbaiki').
--   - Panggilan dari pengirim (mis. "kakak") disimpan di family_aliases (pembicara = pengirim).
-- p_relation = hubungan PASIEN LAIN terhadap PENGIRIM: kakak, adik, ibu, bapak, anak, suami, istri, nenek, kakek.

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
  v_other_is_from boolean;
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
BEGIN
  IF p_sender_patient_id IS NULL OR p_other_patient_id IS NULL OR p_sender_patient_id = p_other_patient_id THEN
    RETURN 'tidak_valid';
  END IF;
  -- Hubungan tersimpan dibaca "from adalah <relation> dari to".
  CASE v_rel
    WHEN 'kakak', 'adik' THEN v_stored := 'saudara'; v_other_is_from := true;
    WHEN 'ibu', 'bapak' THEN v_stored := 'orang_tua'; v_other_is_from := true;
    WHEN 'anak' THEN v_stored := 'orang_tua'; v_other_is_from := false;
    WHEN 'suami', 'istri' THEN v_stored := 'pasangan'; v_other_is_from := true;
    WHEN 'nenek', 'kakek' THEN v_stored := 'kakek_nenek'; v_other_is_from := true;
    ELSE RETURN 'hubungan_tidak_dikenal';
  END CASE;

  IF (SELECT count(*) FROM patients WHERE clinic_id = p_clinic_id AND id IN (p_sender_patient_id, p_other_patient_id)) <> 2 THEN
    RETURN 'pasien_tidak_ditemukan';
  END IF;

  SELECT m.group_id INTO v_g_sender FROM family_members m JOIN family_groups g ON g.id = m.group_id
    WHERE m.patient_id = p_sender_patient_id AND g.clinic_id = p_clinic_id AND g.kind = 'keluarga'
    ORDER BY g.created_at LIMIT 1;
  SELECT m.group_id INTO v_g_other FROM family_members m JOIN family_groups g ON g.id = m.group_id
    WHERE m.patient_id = p_other_patient_id AND g.clinic_id = p_clinic_id AND g.kind = 'keluarga'
    ORDER BY g.created_at LIMIT 1;

  IF v_g_sender IS NOT NULL AND v_g_other IS NOT NULL AND v_g_sender <> v_g_other THEN
    RETURN 'beda_grup';
  END IF;
  v_group := coalesce(v_g_sender, v_g_other);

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

  -- Hubungan yang sudah ada di antara keduanya: biarkan bila sudah sama (arah ikut diperhitungkan
  -- untuk orang_tua/kakek_nenek; saudara/pasangan simetris). Bila berbeda (mis. tercatat kerabat,
  -- padahal pengirim bilang "kakak saya"), ganti dengan hubungan yang disebut pengirim.
  v_from := CASE WHEN v_other_is_from THEN v_m_other ELSE v_m_sender END;
  v_to := CASE WHEN v_other_is_from THEN v_m_sender ELSE v_m_other END;
  IF EXISTS (
    SELECT 1 FROM family_relations
    WHERE group_id = v_group AND relation = v_stored
      AND ((from_member_id = v_from AND to_member_id = v_to)
           OR (v_stored IN ('saudara', 'pasangan') AND from_member_id = v_to AND to_member_id = v_from))
  ) THEN
    v_status := 'sudah_ada';
  ELSE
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

  -- Status lama yang keliru di grup teman/kolega (mis. "Teman Endang Wahyuni" dari data rujukan): pasien lain
  -- dikeluarkan dari grup teman/kolega yang juga memuat pengirim, karena hubungannya kini tercatat sebagai keluarga.
  -- Anggota lain grup itu tidak disentuh. Grup yang tinggal satu anggota dihapus.
  FOR v_tg IN
    SELECT g.id FROM family_groups g
    WHERE g.clinic_id = p_clinic_id AND g.kind <> 'keluarga'
      AND EXISTS (SELECT 1 FROM family_members m WHERE m.group_id = g.id AND m.patient_id = p_sender_patient_id)
      AND EXISTS (SELECT 1 FROM family_members m WHERE m.group_id = g.id AND m.patient_id = p_other_patient_id)
  LOOP
    DELETE FROM family_members WHERE group_id = v_tg AND patient_id = p_other_patient_id;
    IF (SELECT count(*) FROM family_members WHERE group_id = v_tg) < 2 THEN
      DELETE FROM family_groups WHERE id = v_tg;
    END IF;
    v_moved := true;
  END LOOP;

  INSERT INTO family_aliases (clinic_id, group_id, speaker_member_id, target_member_id, alias)
    VALUES (p_clinic_id, v_group, v_m_sender, v_m_other, v_rel)
    ON CONFLICT DO NOTHING;

  RETURN v_status || CASE WHEN v_moved THEN '+keluar_grup_teman' ELSE '' END;
END;
$$;

REVOKE ALL ON FUNCTION public.family_link_from_chat(uuid, uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.family_link_from_chat(uuid, uuid, uuid, text) TO service_role;
