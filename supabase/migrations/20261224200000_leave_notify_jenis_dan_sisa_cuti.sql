-- Notifikasi pengajuan cuti/izin terapis menyebut jenis sebenarnya (leave_type), aturan jadwal pengganti
-- beserta jadwalnya, dan sisa cuti untuk cuti tahunan.
--
-- URUTAN: deploy send-telegram (PENGAJUAN_PUSH_RE yang mengenali judul "Pengajuan Cuti Terapis") SEBELUM
-- menjalankan file ini. Bila terbalik, pengajuan baru jatuh ke chat owner tanpa tombol Setujui/Tolak.
--
-- Kalimat "<nama> mengajukan <jenis> [seharian|pukul ..] pada DD-MM-YYYY. Menunggu persetujuan Anda." dibaca
-- tg_find_pending_request; ubah keduanya bersamaan. Rincian selalu ditaruh SETELAH kalimat itu.

-- Sebutan jenis di dalam kalimat.
CREATE OR REPLACE FUNCTION public.leave_type_phrase(p_type text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $fn$
  SELECT CASE p_type
    WHEN 'annual' THEN 'cuti tahunan'
    WHEN 'sick' THEN 'izin sakit'
    WHEN 'personal' THEN 'izin pribadi'
    WHEN 'training' THEN 'izin training'
    WHEN 'organization' THEN 'izin kegiatan organisasi'
    WHEN 'event' THEN 'izin event'
    WHEN 'other' THEN 'izin lainnya'
    ELSE 'izin' END;
$fn$;

-- Sebutan jenis untuk judul: "Cuti", "Izin Sakit", ...
CREATE OR REPLACE FUNCTION public.leave_type_title(p_type text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $fn$
  SELECT CASE WHEN p_type = 'annual' THEN 'Cuti' ELSE initcap(leave_type_phrase(p_type)) END;
$fn$;

-- Baris jadwal pengganti. Daftar jenis yang tidak wajib harus sama dengan constraint
-- leave_request_needs_replacement dan isReplacementOptionalType (src/lib/leaveRequestUtils.js).
CREATE OR REPLACE FUNCTION public.leave_replacement_text(p_type text, p_shifts jsonb)
RETURNS text LANGUAGE sql STABLE SET search_path TO 'public'
AS $fn$
  WITH s AS (
    SELECT string_agg('• ' || to_char((e->>'date')::date, 'DD-MM-YYYY') || ' pukul '
             || left(e->>'start_time', 5) || '–' || left(e->>'end_time', 5),
             E'\n' ORDER BY e->>'date', e->>'start_time') AS list
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_shifts) = 'array' THEN p_shifts ELSE '[]'::jsonb END) e
  ), r AS (
    SELECT p_type IN ('annual', 'organization', 'event') AS optional
  )
  SELECT 'Jadwal pengganti: ' || CASE WHEN r.optional THEN 'tidak wajib' ELSE 'wajib' END
    || ' untuk ' || leave_type_phrase(p_type)
    || CASE
         WHEN s.list IS NOT NULL THEN CASE WHEN r.optional THEN ', tetapi diisi:' ELSE ', diisi:' END || E'\n' || s.list
         WHEN r.optional THEN ', dan tidak diisi.'
         ELSE ', tetapi belum diisi.' END
  FROM s, r;
$fn$;

-- Sisa cuti tahunan pada periode MOU yang mencakup p_date, dari cuti yang sudah tercatat di therapist_time_off
-- (pengajuan yang masih menunggu belum termasuk). Cuti dengan jam dihitung setengah hari, sama dengan
-- getTherapistAnnualLeaveBalance di src/lib/api.js.
CREATE OR REPLACE FUNCTION public.leave_annual_balance_text(p_therapist uuid, p_date date)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $fn$
DECLARE
  v_start date;
  v_end date;
  v_raw text;
  v_quota numeric;
  v_used numeric;
BEGIN
  SELECT m.period_start, m.period_end, btrim(m.compensation->>'annual_leave_days')
    INTO v_start, v_end, v_raw
  FROM therapist_mou_documents m
  WHERE m.physiotherapist_id = p_therapist AND p_date BETWEEN m.period_start AND m.period_end
  ORDER BY m.period_start DESC, m.created_at DESC
  LIMIT 1;

  IF v_start IS NULL THEN
    RETURN 'Sisa cuti: belum tercatat (tidak ada MOU untuk tanggal ini).';
  END IF;
  IF v_raw IS NULL OR v_raw !~ '^\d+(\.\d+)?$' THEN
    RETURN 'Sisa cuti: belum tercatat (jatah cuti belum diisi di MOU).';
  END IF;
  v_quota := v_raw::numeric;

  SELECT COALESCE(sum(CASE
      WHEN t.start_time IS NOT NULL AND t.end_time IS NOT NULL THEN 0.5
      ELSE LEAST(t.end_date, v_end) - GREATEST(t.start_date, v_start) + 1 END), 0)
    INTO v_used
  FROM therapist_time_off t
  WHERE t.therapist_id = p_therapist AND t.leave_type = 'annual'
    AND t.start_date <= v_end AND t.end_date >= v_start;

  RETURN 'Sisa cuti sebelum pengajuan ini: ' || replace(trim_scale(GREATEST(v_quota - v_used, 0))::text, '.', ',') || ' hari'
    || E'\n(jatah ' || replace(trim_scale(v_quota)::text, '.', ',') || ' hari, terpakai '
    || replace(trim_scale(v_used)::text, '.', ',') || ' hari, periode '
    || to_char(v_start, 'DD-MM-YYYY') || ' s.d. ' || to_char(v_end, 'DD-MM-YYYY') || ')';
END;
$fn$;

CREATE OR REPLACE FUNCTION public.notify_leave_request()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_target RECORD;
  v_date text;
  v_who text;
  v_scope text;
  v_phrase text := leave_type_phrase(NEW.leave_type);
  v_title text := leave_type_title(NEW.leave_type);
  v_detail text := '';
BEGIN
  v_date := to_char(NEW.leave_date, 'DD-MM-YYYY');
  v_who := COALESCE(NULLIF(NEW.therapist_name, ''), 'Terapis');
  v_scope := CASE WHEN NEW.is_partial
    THEN ' pukul ' || to_char(NEW.start_time, 'HH24:MI') || '–' || to_char(NEW.end_time, 'HH24:MI')
    WHEN NEW.leave_type = 'annual' THEN '' -- cuti sudah pasti seharian
    ELSE ' seharian' END;

  IF TG_OP = 'INSERT' THEN
    -- Rincian tidak boleh menggagalkan pengajuan maupun notifikasinya.
    BEGIN
      v_detail := E'\n\n' || leave_replacement_text(NEW.leave_type, NEW.replacement_shifts);
    EXCEPTION WHEN OTHERS THEN
      v_detail := E'\n\nJadwal pengganti: gagal dibaca, cek di aplikasi.';
    END;
    IF NEW.leave_type = 'annual' THEN
      BEGIN
        v_detail := v_detail || E'\n\n' || leave_annual_balance_text(NEW.therapist_id, NEW.leave_date);
      EXCEPTION WHEN OTHERS THEN
        v_detail := v_detail || E'\n\nSisa cuti: gagal dihitung, cek di aplikasi.';
      END;
    END IF;

    FOR v_target IN
      SELECT u.id, 'owner'::text AS kind FROM public.users u
        WHERE u.role = 'owner' AND u.clinic_id = NEW.clinic_id
      UNION
      SELECT p.user_id, 'head' FROM public.physiotherapists p
        WHERE p.is_head_therapist AND p.is_active IS NOT FALSE
          AND p.clinic_id = NEW.clinic_id AND p.user_id IS NOT NULL
          AND p.user_id <> NEW.requested_by
    LOOP
      BEGIN
        PERFORM net.http_post(
          url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-push-notification',
          headers := public.internal_fn_headers(),
          body := jsonb_build_object(
            'user_id', v_target.id,
            'title', '🗓️ Pengajuan ' || v_title || ' Terapis',
            -- Rincian hanya untuk owner (push owner disalin ke Telegram); terapis kepala cukup kalimatnya.
            'body', v_who || ' mengajukan ' || v_phrase || v_scope || ' pada ' || v_date
              || '. Menunggu persetujuan Anda.'
              || CASE WHEN v_target.kind = 'owner' THEN v_detail ELSE '' END,
            'url', CASE WHEN v_target.kind = 'owner'
              THEN '/owner/physiotherapist-management?tab=timeoff'
              ELSE '/therapist/leave' END
          )
        );
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END LOOP;
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('approved', 'rejected') THEN
    BEGIN
      PERFORM net.http_post(
        url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-push-notification',
        headers := public.internal_fn_headers(),
        body := jsonb_build_object(
          'user_id', NEW.requested_by,
          'title', CASE
            WHEN NEW.revoked_at IS NOT NULL THEN '↩️ ' || v_title || ' Dibatalkan'
            WHEN NEW.status = 'approved' THEN '✅ ' || v_title || ' Disetujui'
            ELSE '❌ ' || v_title || ' Ditolak' END,
          'body', CASE
            WHEN NEW.revoked_at IS NOT NULL THEN
              'Persetujuan ' || v_phrase || v_scope || ' pada ' || v_date
                || ' dibatalkan. Jadwal Anda kembali seperti semula.'
                || CASE WHEN NEW.revoke_note IS NOT NULL THEN ' Catatan: ' || NEW.revoke_note ELSE '' END
            ELSE
              upper(left(v_phrase, 1)) || substr(v_phrase, 2) || v_scope || ' pada ' || v_date
                || CASE WHEN NEW.status = 'approved' THEN ' disetujui.' ELSE ' ditolak.' END
                || CASE WHEN NEW.review_note IS NOT NULL THEN ' Catatan: ' || NEW.review_note ELSE '' END
            END,
          'url', '/therapist/leave'
        )
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN NEW;
END;
$fn$;

-- Sama dengan versi sebelumnya kecuali bagian cuti/izin.
CREATE OR REPLACE FUNCTION public.tg_find_pending_request(p_text text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_clinic constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a';
  v_body text;
  m text[];
  v_ids uuid[];
BEGIN
  -- Teks: "🔔 <judul>\n<isi>"; yang dicocokkan adalah isinya.
  v_body := btrim(substring(replace(COALESCE(p_text, ''), E'\r', '') from E'\n(.*)$'));
  IF v_body IS NULL OR v_body = '' THEN RETURN NULL; END IF;

  -- Cuti / izin terapis. Pesan lama selalu menulis "mengajukan izin" untuk semua jenis (m[2] = 'izin'),
  -- jadi jenisnya hanya dicocokkan bila disebut. Rincian setelah kalimat ini diabaikan.
  m := regexp_match(v_body, '^(.+) mengajukan (cuti tahunan|izin sakit|izin pribadi|izin training|izin kegiatan organisasi|izin event|izin lainnya|izin)( seharian| pukul [0-9:–]+)? pada (\d{2}-\d{2}-\d{4})\. Menunggu persetujuan Anda\.');
  IF m IS NOT NULL THEN
    SELECT array_agg(id) INTO v_ids FROM therapist_leave_requests
    WHERE clinic_id = v_clinic AND status = 'pending'
      AND COALESCE(NULLIF(therapist_name, ''), 'Terapis') = m[1]
      AND leave_date = to_date(m[4], 'DD-MM-YYYY')
      AND (COALESCE(m[3], '') LIKE ' pukul%') = COALESCE(is_partial, false)
      AND (m[2] = 'izin' OR m[2] = leave_type_phrase(leave_type));
    IF array_length(v_ids, 1) = 1 THEN
      RETURN jsonb_build_object('kind', 'lv', 'id', v_ids[1]);
    END IF;
    RETURN NULL;
  END IF;

  -- Tukar shift
  m := regexp_match(v_body, '^(.+) mengajukan tukar shift ke (.+) pada (\d{2}-\d{2}-\d{4})\. Menunggu persetujuan Anda\.');
  IF m IS NOT NULL THEN
    SELECT array_agg(id) INTO v_ids FROM therapist_shift_swap_requests
    WHERE clinic_id = v_clinic AND status = 'pending'
      AND COALESCE(NULLIF(therapist_name, ''), 'Terapis') = m[1]
      AND swap_date = to_date(m[3], 'DD-MM-YYYY');
    IF array_length(v_ids, 1) = 1 THEN
      RETURN jsonb_build_object('kind', 'sw', 'id', v_ids[1]);
    END IF;
    RETURN NULL;
  END IF;

  -- Tukar jadwal Minggu (sudah disetujui rekan, menunggu owner)
  m := regexp_match(v_body, '^(.+) tukar jadwal Minggu (\d{2}-\d{2}-\d{4}) dengan (.+) \(sudah disetujui .+\)\. Menunggu persetujuan Anda\.');
  IF m IS NOT NULL THEN
    SELECT array_agg(id) INTO v_ids FROM therapist_sunday_swap_requests
    WHERE clinic_id = v_clinic AND status = 'pending_owner'
      AND COALESCE(NULLIF(therapist_name, ''), 'Terapis') = m[1]
      AND swap_date = to_date(m[2], 'DD-MM-YYYY');
    IF array_length(v_ids, 1) = 1 THEN
      RETURN jsonb_build_object('kind', 'su', 'id', v_ids[1]);
    END IF;
    RETURN NULL;
  END IF;

  -- Template SOAP
  m := regexp_match(v_body, '^(.+) mengajukan perubahan template (Objective|Subjective) untuk (.+)\. Menunggu persetujuan Anda\.');
  IF m IS NOT NULL THEN
    SELECT array_agg(r.id) INTO v_ids FROM soap_template_change_requests r
    LEFT JOIN operational_options o ON o.id = r.diagnosis_id
    WHERE r.clinic_id = v_clinic AND r.status = 'pending'
      AND COALESCE(NULLIF(r.requested_by_name, ''), 'Terapis') = m[1]
      AND r.field = lower(m[2]) || '_template'
      AND COALESCE(o.label, 'diagnosa') = m[3];
    IF array_length(v_ids, 1) = 1 THEN
      RETURN jsonb_build_object('kind', 'tp', 'id', v_ids[1]);
    END IF;
    RETURN NULL;
  END IF;

  RETURN NULL;
END;
$fn$;

-- Balasan setelah tombol ditekan menyebut jenis sebenarnya.
CREATE OR REPLACE FUNCTION public.tg_decide_request(p_kind text, p_id uuid, p_approve boolean)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_clinic constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a';
  v_owner uuid;
  v_status text;
  v_desc text;
  v_err text;
  v_note constant text := CASE WHEN p_approve THEN 'Disetujui lewat Telegram' ELSE 'Ditolak lewat Telegram' END;
BEGIN
  IF p_kind = 'lv' THEN
    SELECT status, leave_type_title(leave_type) || ' ' || COALESCE(NULLIF(therapist_name, ''), 'Terapis') || ' ' || to_char(leave_date, 'DD-MM-YYYY')
      INTO v_status, v_desc FROM therapist_leave_requests WHERE id = p_id AND clinic_id = v_clinic;
  ELSIF p_kind = 'sw' THEN
    SELECT status, 'Tukar shift ' || COALESCE(NULLIF(therapist_name, ''), 'Terapis') || ' ' || to_char(swap_date, 'DD-MM-YYYY')
      INTO v_status, v_desc FROM therapist_shift_swap_requests WHERE id = p_id AND clinic_id = v_clinic;
  ELSIF p_kind = 'su' THEN
    SELECT status, 'Tukar jadwal Minggu ' || COALESCE(NULLIF(therapist_name, ''), 'Terapis') || ' ' || to_char(swap_date, 'DD-MM-YYYY')
      INTO v_status, v_desc FROM therapist_sunday_swap_requests WHERE id = p_id AND clinic_id = v_clinic;
  ELSIF p_kind = 'tp' THEN
    SELECT status, 'Template SOAP ' || COALESCE(NULLIF(requested_by_name, ''), 'Terapis')
      INTO v_status, v_desc FROM soap_template_change_requests WHERE id = p_id AND clinic_id = v_clinic;
  ELSE
    RETURN '⚠️ Gagal: jenis pengajuan tidak dikenali.';
  END IF;

  IF v_status IS NULL THEN RETURN '⚠️ Gagal: pengajuan tidak ditemukan.'; END IF;
  IF v_status = 'approved' THEN RETURN 'ℹ️ Pengajuan ini sudah disetujui sebelumnya.' || E'\n' || v_desc; END IF;
  IF v_status = 'rejected' THEN RETURN 'ℹ️ Pengajuan ini sudah ditolak sebelumnya.' || E'\n' || v_desc; END IF;
  IF v_status NOT IN ('pending', 'pending_owner') THEN
    RETURN 'ℹ️ Pengajuan ini sudah diproses (status: ' || v_status || ').' || E'\n' || v_desc;
  END IF;

  SELECT u.id INTO v_owner FROM users u
  WHERE u.clinic_id = v_clinic AND u.role = 'owner' AND COALESCE(u.is_active, true)
  ORDER BY u.created_at LIMIT 1;
  IF v_owner IS NULL THEN RETURN '⚠️ Gagal: akun owner tidak ditemukan.'; END IF;

  -- Identitas owner hanya berlaku di transaksi ini (is_local = true).
  PERFORM set_config('request.jwt.claim.sub', v_owner::text, true);
  PERFORM set_config('request.jwt.claims',
    jsonb_build_object('sub', v_owner, 'role', 'authenticated')::text, true);

  BEGIN
    IF p_kind = 'lv' THEN PERFORM review_therapist_leave_request(p_id, p_approve, v_note);
    ELSIF p_kind = 'sw' THEN PERFORM review_therapist_shift_swap_request(p_id, p_approve, v_note);
    ELSIF p_kind = 'su' THEN PERFORM review_sunday_swap_request(p_id, p_approve, v_note);
    ELSE PERFORM review_soap_template_request(p_id, p_approve, v_note);
    END IF;
  EXCEPTION WHEN others THEN
    GET STACKED DIAGNOSTICS v_err = MESSAGE_TEXT;
    RETURN '⚠️ Gagal ' || CASE WHEN p_approve THEN 'menyetujui' ELSE 'menolak' END || ': ' || v_err;
  END;

  RETURN CASE WHEN p_approve THEN '✅ Berhasil disetujui' ELSE '❌ Berhasil ditolak' END || E'\n' || v_desc;
END;
$fn$;

REVOKE ALL ON FUNCTION public.leave_annual_balance_text(uuid, date) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leave_replacement_text(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leave_type_phrase(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.leave_type_title(text) FROM PUBLIC, anon, authenticated;
