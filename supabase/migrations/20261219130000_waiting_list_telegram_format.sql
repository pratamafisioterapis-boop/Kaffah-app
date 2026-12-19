-- Format ulang notifikasi Telegram waiting list (grup "Waiting List", rute "waiting_list").
-- Hanya fungsi yang diganti; trigger trg_waiting_list_telegram_ins / _upd tidak berubah.
-- Format baru: baris tetap agar mudah dibaca sekilas, dan link wa.me langsung ke nomor pasien.
--   📝 Waiting list baru / ✏️ Waiting list diperbarui
--   Pasien: <nama> [(N orang)]
--   Hari: <hari, tanggal> [(hari ini)|(besok)] | Bebas
--   Jam: 09:00-12:00 | mulai 09:00 | sampai 12:00 | Pagi/Siang/Sore/Malam | Bebas
--   Terapis: <nama terapis yang diminta> | Wanita | Pria | Bebas
--   WA: https://wa.me/62...
--   Catatan: <satu baris, dipotong 100 karakter>   (hanya bila ada catatan)
-- Kutipan pesan pasien/AI panjang tidak ditampilkan. Kegagalan Telegram tidak menggagalkan penyimpanan.
BEGIN;

CREATE OR REPLACE FUNCTION public.notify_waiting_list_telegram()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'tgreport' AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Makassar')::date;
  v_title text; v_hari text; v_jam text; v_ther text; v_wa text; v_digits text; v_note text;
  v_orang text;
BEGIN
  IF NEW.clinic_id <> 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid THEN RETURN NEW; END IF;
  IF NEW.status IS DISTINCT FROM 'waiting' THEN RETURN NEW; END IF;
  BEGIN
    v_title := CASE WHEN TG_OP = 'INSERT' THEN '📝 Waiting list baru' ELSE '✏️ Waiting list diperbarui' END;

    v_hari := CASE
      WHEN NEW.preferred_date IS NULL THEN 'Bebas'
      ELSE tgreport.dayname(NEW.preferred_date) || ', ' || extract(day from NEW.preferred_date)::int || ' ' || left(tgreport.monthname(NEW.preferred_date), 3)
        || CASE WHEN NEW.preferred_date = v_today THEN ' (hari ini)'
                WHEN NEW.preferred_date = v_today + 1 THEN ' (besok)' ELSE '' END
    END;

    v_jam := CASE
      WHEN NEW.time_from IS NOT NULL AND NEW.time_to IS NOT NULL THEN to_char(NEW.time_from, 'HH24:MI') || '-' || to_char(NEW.time_to, 'HH24:MI')
      WHEN NEW.time_from IS NOT NULL THEN 'mulai ' || to_char(NEW.time_from, 'HH24:MI')
      WHEN NEW.time_to IS NOT NULL THEN 'sampai ' || to_char(NEW.time_to, 'HH24:MI')
      WHEN NEW.time_label IS NOT NULL AND NEW.time_label <> 'bebas' THEN initcap(NEW.time_label)
      ELSE 'Bebas' END;

    v_ther := CASE NEW.therapist_gender WHEN 'female' THEN 'Wanita' WHEN 'male' THEN 'Pria' ELSE 'Bebas' END;
    IF NEW.preferred_therapist_id IS NOT NULL THEN
      SELECT split_part(replace(name, ',', ' '), ' ', 1) INTO v_ther
        FROM public.physiotherapists WHERE id = NEW.preferred_therapist_id;
      IF v_ther IS NULL THEN v_ther := 'Bebas'; END IF;
    END IF;

    v_digits := regexp_replace(coalesce(NEW.phone, ''), '\D', '', 'g');
    IF v_digits LIKE '0%' THEN v_digits := '62' || substr(v_digits, 2);
    ELSIF v_digits LIKE '8%' THEN v_digits := '62' || v_digits;
    END IF;
    v_wa := CASE WHEN v_digits = '' THEN '-' ELSE 'https://wa.me/' || v_digits END;

    v_orang := CASE WHEN coalesce(NEW.party_size, 1) > 1 THEN ' (' || NEW.party_size || ' orang)' ELSE '' END;

    -- Catatan: satu baris saja, spasi/baris baru dirapikan, dipotong 100 karakter.
    v_note := NULLIF(btrim(regexp_replace(coalesce(NEW.notes, ''), '\s+', ' ', 'g')), '');
    IF v_note IS NOT NULL AND length(v_note) > 100 THEN v_note := left(v_note, 100) || '…'; END IF;

    PERFORM public.tg_gudang_send(CASE WHEN TG_OP = 'INSERT' THEN 'waiting_list_baru' ELSE 'waiting_list_ubah' END,
      v_title || E'\n' ||
      'Pasien: ' || NEW.patient_name || v_orang || E'\n' ||
      'Hari: ' || v_hari || E'\n' ||
      'Jam: ' || v_jam || E'\n' ||
      'Terapis: ' || v_ther || E'\n' ||
      'WA: ' || v_wa ||
      CASE WHEN v_note IS NOT NULL THEN E'\n' || 'Catatan: ' || v_note ELSE '' END);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_waiting_list_telegram() FROM PUBLIC, anon, authenticated;

COMMIT;
