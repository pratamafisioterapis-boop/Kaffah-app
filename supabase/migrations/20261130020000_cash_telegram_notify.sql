-- Notifikasi Telegram "Cash dipegang admin" (Kaffah) ke grup sendiri (rute "cash" di send-telegram).
-- Hanya notifikasi, tanpa perintah/tombol.
--   cash_setoran    : setoran cash baru (admin -> admin / keuangan) dan perubahan statusnya
--                     (dikonfirmasi / ditolak / dibatalkan)         [cash_handovers]
--   cash_kas_kecil  : pengeluaran yang dibayar dari kas kecil        [admin_expenses.paid_from_petty]
-- Memakai tg_gudang_send (pengirim umum ke send-telegram). Kegagalan Telegram tidak menggagalkan transaksi.
BEGIN;

CREATE OR REPLACE FUNCTION public.tg_rp(n numeric)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT 'Rp ' || replace(to_char(round(COALESCE(n, 0)), 'FM999G999G999G990'), ',', '.')
$$;
REVOKE ALL ON FUNCTION public.tg_rp(numeric) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_cash_handover_telegram()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_from text; v_to text; v_title text; v_who text;
BEGIN
  IF NEW.clinic_id <> 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid THEN RETURN NEW; END IF;
  BEGIN
    IF TG_OP = 'UPDATE' THEN
      IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
      v_title := CASE NEW.status
        WHEN 'confirmed' THEN '✅ Setoran cash DIKONFIRMASI'
        WHEN 'rejected'  THEN '❌ Setoran cash DITOLAK'
        WHEN 'cancelled' THEN '🚫 Setoran cash DIBATALKAN'
        ELSE NULL END;
      IF v_title IS NULL THEN RETURN NEW; END IF;
    ELSE
      v_title := CASE WHEN NEW.status = 'confirmed' THEN '💵 Setoran cash tercatat' ELSE '💵 Setoran cash baru (menunggu konfirmasi)' END;
    END IF;

    SELECT COALESCE(NULLIF(btrim(full_name), ''), '-') INTO v_from FROM users WHERE id = NEW.from_user_id;
    IF NEW.to_type = 'finance' THEN
      v_to := 'Keuangan';
    ELSE
      SELECT COALESCE(NULLIF(btrim(full_name), ''), '-') INTO v_to FROM users WHERE id = NEW.to_user_id;
    END IF;

    PERFORM tg_gudang_send('cash_setoran',
      v_title || E'\n' ||
      'Dari   : ' || COALESCE(v_from, '-') || E'\n' ||
      'Ke     : ' || COALESCE(v_to, '-') || E'\n' ||
      'Nominal: ' || tg_rp(NEW.amount) ||
      CASE WHEN COALESCE(NEW.petty_replenish, 0) > 0 THEN E'\n' || 'Isi ulang kas kecil: ' || tg_rp(NEW.petty_replenish) ELSE '' END || E'\n' ||
      'Tanggal: ' || to_char(NEW.handover_date, 'DD-MM-YYYY') || ' ' || to_char(now() AT TIME ZONE 'Asia/Makassar', 'HH24.MI') || ' WITA' ||
      CASE WHEN NULLIF(btrim(NEW.note), '') IS NOT NULL THEN E'\n' || 'Catatan: ' || btrim(NEW.note) ELSE '' END ||
      CASE WHEN NEW.status = 'rejected' AND NULLIF(btrim(NEW.reject_reason), '') IS NOT NULL THEN E'\n' || 'Alasan : ' || btrim(NEW.reject_reason) ELSE '' END);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_cash_handover_telegram() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_cash_handover_telegram_ins ON public.cash_handovers;
CREATE TRIGGER trg_cash_handover_telegram_ins AFTER INSERT ON public.cash_handovers
FOR EACH ROW EXECUTE FUNCTION public.notify_cash_handover_telegram();
DROP TRIGGER IF EXISTS trg_cash_handover_telegram_upd ON public.cash_handovers;
CREATE TRIGGER trg_cash_handover_telegram_upd AFTER UPDATE OF status ON public.cash_handovers
FOR EACH ROW EXECUTE FUNCTION public.notify_cash_handover_telegram();

CREATE OR REPLACE FUNCTION public.notify_cash_petty_telegram()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_who text;
BEGIN
  IF NEW.clinic_id <> 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid OR NOT COALESCE(NEW.paid_from_petty, false) THEN
    RETURN NEW;
  END IF;
  BEGIN
    SELECT COALESCE(NULLIF(btrim(full_name), ''), '-') INTO v_who FROM users WHERE id = NEW.created_by;
    PERFORM tg_gudang_send('cash_kas_kecil',
      '🧾 Pengeluaran dari kas kecil' || E'\n' ||
      'Nominal : ' || tg_rp(NEW.amount) || E'\n' ||
      'Oleh    : ' || COALESCE(v_who, '-') || E'\n' ||
      'Keperluan: ' || COALESCE(NULLIF(btrim(NEW.description), ''), COALESCE(NEW.sub_category, NEW.category, '-')) || E'\n' ||
      'Tanggal : ' || to_char(NEW.transaction_date, 'DD-MM-YYYY') || ' ' || to_char(now() AT TIME ZONE 'Asia/Makassar', 'HH24.MI') || ' WITA');
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_cash_petty_telegram() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_cash_petty_telegram ON public.admin_expenses;
CREATE TRIGGER trg_cash_petty_telegram AFTER INSERT ON public.admin_expenses
FOR EACH ROW EXECUTE FUNCTION public.notify_cash_petty_telegram();

COMMIT;
