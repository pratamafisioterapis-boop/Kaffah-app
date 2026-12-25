-- Notifikasi Telegram gudang (Kaffah), masing-masing ke grup sendiri lewat send-telegram:
--   gudang_ambil          -> admin mengambil barang gudang (inventory_stock_outs)
--   gudang_stok           -> owner menambah stok / barang baru (inventory_stock_ins)
--   gudang_stok_menipis   -> peringatan stok menipis/habis (inventory_items.current_stock turun)
-- Aturan peringatan SAMA dengan frontend (InventoryItemList / InventoryStockOverview):
--   Habis   : current_stock <= 0
--   Menipis : minimum_stock > 0 DAN current_stock <= minimum_stock (dan belum habis)
-- Peringatan hanya dikirim saat status MEMBURUK (aman->menipis, aman/menipis->habis), bukan tiap pengambilan.
-- Kegagalan Telegram tidak boleh menggagalkan transaksi gudang.
BEGIN;

CREATE OR REPLACE FUNCTION public.tg_gudang_send(p_event text, p_text text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_secret text;
BEGIN
  SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets WHERE name = 'telegram_internal_secret' LIMIT 1;
  IF v_secret IS NULL THEN RETURN; END IF;
  PERFORM net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-telegram',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', v_secret),
    body := jsonb_build_object('event', p_event, 'clinic_id', 'bfdc3fd8-a052-4753-a5b7-229930b3237a', 'text', p_text),
    timeout_milliseconds := 10000
  );
END $$;
REVOKE ALL ON FUNCTION public.tg_gudang_send(text, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.tg_gudang_fmt(n numeric)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT trim(trailing '.' FROM trim(trailing '0' FROM to_char(round(n, 2), 'FM999G999G990D00')))
$$;
REVOKE ALL ON FUNCTION public.tg_gudang_fmt(numeric) FROM PUBLIC, anon, authenticated;

-- Admin mengambil barang
CREATE OR REPLACE FUNCTION public.notify_gudang_ambil_telegram()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_item record; v_who text;
BEGIN
  IF NEW.clinic_id <> 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid THEN RETURN NEW; END IF;
  BEGIN
    SELECT item_name, unit, current_stock INTO v_item FROM inventory_items WHERE id = NEW.item_id;
    SELECT COALESCE(NULLIF(btrim(full_name), ''), '-') INTO v_who FROM users WHERE id = NEW.taken_by;
    PERFORM tg_gudang_send('gudang_ambil',
      '📦 Ambil barang gudang' || E'\n' ||
      'Barang : ' || COALESCE(v_item.item_name, '-') || E'\n' ||
      'Jumlah : ' || tg_gudang_fmt(NEW.quantity) || ' ' || COALESCE(NEW.unit, '') || E'\n' ||
      'Oleh   : ' || COALESCE(v_who, '-') || E'\n' ||
      'Waktu  : ' || to_char(NEW.taken_date, 'DD-MM-YYYY') || ' ' || to_char(now() AT TIME ZONE 'Asia/Makassar', 'HH24.MI') || ' WITA' || E'\n' ||
      'Sisa   : ' || tg_gudang_fmt(COALESCE(v_item.current_stock, 0)) || ' ' || COALESCE(NEW.unit, '') ||
      CASE WHEN NULLIF(btrim(NEW.notes), '') IS NOT NULL THEN E'\n' || 'Catatan: ' || btrim(NEW.notes) ELSE '' END);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_gudang_ambil_telegram() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_gudang_ambil_telegram ON public.inventory_stock_outs;
CREATE TRIGGER trg_gudang_ambil_telegram AFTER INSERT ON public.inventory_stock_outs
FOR EACH ROW EXECUTE FUNCTION public.notify_gudang_ambil_telegram();

-- Owner menambah stok
CREATE OR REPLACE FUNCTION public.notify_gudang_stok_telegram()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_item record;
BEGIN
  IF NEW.clinic_id <> 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid THEN RETURN NEW; END IF;
  BEGIN
    SELECT item_name, unit, current_stock INTO v_item FROM inventory_items WHERE id = NEW.item_id;
    PERFORM tg_gudang_send('gudang_stok',
      '📥 Stok gudang bertambah' || E'\n' ||
      'Barang : ' || COALESCE(v_item.item_name, '-') || E'\n' ||
      'Masuk  : ' || tg_gudang_fmt(NEW.quantity) || ' ' || COALESCE(v_item.unit, '') || E'\n' ||
      'Stok sekarang : ' || tg_gudang_fmt(COALESCE(v_item.current_stock, 0)) || ' ' || COALESCE(v_item.unit, '') || E'\n' ||
      'Waktu  : ' || to_char(NEW.purchase_date, 'DD-MM-YYYY') || ' ' || to_char(now() AT TIME ZONE 'Asia/Makassar', 'HH24.MI') || ' WITA' ||
      CASE WHEN NULLIF(btrim(NEW.notes), '') IS NOT NULL THEN E'\n' || 'Catatan: ' || btrim(NEW.notes) ELSE '' END);
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_gudang_stok_telegram() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_gudang_stok_telegram ON public.inventory_stock_ins;
CREATE TRIGGER trg_gudang_stok_telegram AFTER INSERT ON public.inventory_stock_ins
FOR EACH ROW EXECUTE FUNCTION public.notify_gudang_stok_telegram();

-- Peringatan stok menipis / habis (status memburuk)
CREATE OR REPLACE FUNCTION public.tg_gudang_level(p_stock numeric, p_min numeric)
RETURNS int LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN COALESCE(p_stock, 0) <= 0 THEN 2
              WHEN COALESCE(p_min, 0) > 0 AND p_stock <= p_min THEN 1
              ELSE 0 END
$$;
REVOKE ALL ON FUNCTION public.tg_gudang_level(numeric, numeric) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notify_gudang_low_stock_telegram()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE v_old int; v_new int;
BEGIN
  IF NEW.clinic_id <> 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid THEN RETURN NEW; END IF;
  BEGIN
    v_old := tg_gudang_level(OLD.current_stock, OLD.minimum_stock);
    v_new := tg_gudang_level(NEW.current_stock, NEW.minimum_stock);
    IF v_new > v_old THEN
      PERFORM tg_gudang_send('gudang_stok_menipis',
        CASE v_new WHEN 2 THEN '🚨 Stok gudang HABIS' ELSE '⚠️ Stok gudang menipis' END || E'\n' ||
        'Barang : ' || NEW.item_name || E'\n' ||
        'Sisa   : ' || tg_gudang_fmt(NEW.current_stock) || ' ' || COALESCE(NEW.unit, '') ||
        CASE WHEN v_new = 1 THEN E'\n' || 'Batas minimum : ' || tg_gudang_fmt(NEW.minimum_stock) || ' ' || COALESCE(NEW.unit, '') ELSE '' END ||
        E'\n' || 'Mohon segera restock.');
    END IF;
  EXCEPTION WHEN OTHERS THEN NULL;
  END;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_gudang_low_stock_telegram() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_gudang_low_stock_telegram ON public.inventory_items;
CREATE TRIGGER trg_gudang_low_stock_telegram AFTER UPDATE OF current_stock, minimum_stock ON public.inventory_items
FOR EACH ROW EXECUTE FUNCTION public.notify_gudang_low_stock_telegram();

COMMIT;
