-- Notifikasi Telegram waiting list (Kaffah) ke grup Waiting List (rute "waiting_list" di send-telegram).
-- Peringatan "Slot kosong cocok untuk waiting list" dikirim oleh edge function wa-ai-reply (ke rute yang sama).
-- Trigger ini menambah satu hal: SETIAP pasien yang masuk waiting list (diisi AI WhatsApp atau admin manual,
-- artinya tidak mendapat jadwal yang cocok) langsung muncul di grup, begitu pula bila permintaannya diubah.
--   waiting_list_baru  : baris baru
--   waiting_list_ubah  : permintaan yang masih menunggu diperbarui (tanggal/jam/terapis/catatan)
-- Kegagalan Telegram tidak boleh menggagalkan penyimpanan waiting list.
BEGIN;

CREATE OR REPLACE FUNCTION public.notify_waiting_list_telegram()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'tgreport' AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Makassar')::date;
  v_when text; v_jam text; v_gen text; v_ther text; v_src text; v_title text;
BEGIN
  IF NEW.clinic_id <> 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid THEN RETURN NEW; END IF;
  IF NEW.status IS DISTINCT FROM 'waiting' THEN RETURN NEW; END IF;
  BEGIN
    v_title := CASE WHEN TG_OP = 'INSERT' THEN '📝 Pasien masuk waiting list' ELSE '✏️ Permintaan waiting list diperbarui' END;

    v_when := CASE
      WHEN NEW.preferred_date IS NULL THEN 'tanggal bebas'
      WHEN NEW.preferred_date = v_today THEN 'hari ini'
      WHEN NEW.preferred_date = v_today + 1 THEN 'besok'
      ELSE tgreport.dayname(NEW.preferred_date) || ' ' || extract(day from NEW.preferred_date)::int || ' ' || left(tgreport.monthname(NEW.preferred_date), 3)
    END;

    v_jam := CASE
      WHEN NEW.time_from IS NOT NULL AND NEW.time_to IS NOT NULL THEN 'jam ' || to_char(NEW.time_from, 'HH24:MI') || '-' || to_char(NEW.time_to, 'HH24:MI')
      WHEN NEW.time_from IS NOT NULL THEN 'di atas jam ' || to_char(NEW.time_from, 'HH24:MI')
      WHEN NEW.time_to IS NOT NULL THEN 'sebelum jam ' || to_char(NEW.time_to, 'HH24:MI')
      WHEN NEW.time_label IS NOT NULL AND NEW.time_label <> 'bebas' THEN NEW.time_label
      ELSE 'jam bebas' END;

    v_gen := CASE NEW.therapist_gender WHEN 'female' THEN 'terapis wanita' WHEN 'male' THEN 'terapis pria' ELSE 'terapis bebas' END;
    IF NEW.preferred_therapist_id IS NOT NULL THEN
      SELECT name INTO v_ther FROM public.physiotherapists WHERE id = NEW.preferred_therapist_id;
      IF v_ther IS NOT NULL THEN v_gen := 'terapis ' || split_part(replace(v_ther, ',', ' '), ' ', 1); END IF;
    END IF;

    v_src := CASE
      WHEN NEW.source = 'ai_whatsapp' THEN 'AI WhatsApp'
      WHEN NEW.source = 'ai_whatsapp_review' THEN 'AI WhatsApp (mode review)'
      WHEN NEW.source = 'manual' THEN 'Admin (manual)'
      ELSE COALESCE(NEW.source, '-') END;

    PERFORM public.tg_gudang_send(CASE WHEN TG_OP = 'INSERT' THEN 'waiting_list_baru' ELSE 'waiting_list_ubah' END,
      v_title || E'\n' ||
      '👤 ' || NEW.patient_name || ' (' || NEW.phone || ')' || E'\n' ||
      'Maunya: ' || v_when || ', ' || v_jam || ', ' || v_gen ||
      CASE WHEN NULLIF(btrim(NEW.notes), '') IS NOT NULL THEN E'\n' || 'Catatan: ' || left(btrim(NEW.notes), 200) ELSE '' END || E'\n' ||
      'Sumber: ' || v_src);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_waiting_list_telegram() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_waiting_list_telegram_ins ON public.waiting_list;
CREATE TRIGGER trg_waiting_list_telegram_ins AFTER INSERT ON public.waiting_list
FOR EACH ROW EXECUTE FUNCTION public.notify_waiting_list_telegram();

DROP TRIGGER IF EXISTS trg_waiting_list_telegram_upd ON public.waiting_list;
CREATE TRIGGER trg_waiting_list_telegram_upd AFTER UPDATE OF preferred_date, time_from, time_to, time_label, therapist_gender, preferred_therapist_id, notes ON public.waiting_list
FOR EACH ROW
WHEN (OLD.preferred_date IS DISTINCT FROM NEW.preferred_date OR OLD.time_from IS DISTINCT FROM NEW.time_from
   OR OLD.time_to IS DISTINCT FROM NEW.time_to OR OLD.time_label IS DISTINCT FROM NEW.time_label
   OR OLD.therapist_gender IS DISTINCT FROM NEW.therapist_gender
   OR OLD.preferred_therapist_id IS DISTINCT FROM NEW.preferred_therapist_id
   OR OLD.notes IS DISTINCT FROM NEW.notes)
EXECUTE FUNCTION public.notify_waiting_list_telegram();

COMMIT;
