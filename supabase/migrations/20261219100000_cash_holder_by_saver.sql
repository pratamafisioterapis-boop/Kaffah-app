-- Pemegang uang tunai = akun yang menyimpan pembayaran (metode bayar + jenis paket)
-- di daily recap, bukan lagi otomatis ke pemegang kas utama.
--
--  * Admin yang menyimpan pembayaran -> admin itu yang tercatat sebagai kasir
--    (cashier_id), sama seperti sebelumnya.
--  * Owner yang menyimpan pembayaran -> TIDAK lagi otomatis ke pemegang kas utama.
--    Owner memilih sendiri admin penerima di form recap; aplikasi lalu memanggil
--    set_recap_cashier().
--  * Setoran: semua admin aktif bisa menyetor ke keuangan dan menitip ke admin lain
--    (dulu hanya pemegang kas utama). Tiap admin tetap hanya bisa menyetor cash yang
--    tercatat atas namanya sendiri (cek saldo tidak berubah), dengan foto bukti.
--
-- Catatan lama tidak diubah: migrasi ini hanya mengganti fungsi.

CREATE OR REPLACE FUNCTION public.set_cashier_on_payment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF NEW.cashier_id IS NOT NULL OR v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF NOT (
       (COALESCE(NEW.amount, 0) > 0
        AND NULLIF(btrim(COALESCE(NEW.payment_method, '')), '') IS NOT NULL)
    OR (COALESCE(NEW.goods_amount, 0) > 0
        AND NULLIF(btrim(COALESCE(NEW.goods_payment_method, '')), '') IS NOT NULL)
  ) THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.cash_ledger_config c WHERE c.clinic_id = NEW.clinic_id) THEN
    RETURN NEW;
  END IF;

  -- Hanya admin aktif klinik ini yang otomatis jadi kasir. Owner memilih manual.
  IF EXISTS (SELECT 1 FROM public.users u
             WHERE u.id = v_uid AND u.role = 'admin' AND u.clinic_id = NEW.clinic_id
               AND COALESCE(u.is_active, true)) THEN
    NEW.cashier_id := v_uid;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.set_cashier_on_payment() FROM PUBLIC, anon, authenticated;

-- Owner memilih admin penerima uang untuk recap yang ia simpan sendiri.
CREATE OR REPLACE FUNCTION public.set_recap_cashier(p_recap_id uuid, p_admin_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clinic uuid := get_my_clinic_id();
  v_recap_clinic uuid;
BEGIN
  IF get_my_role() NOT IN ('owner', 'super_admin') THEN
    RAISE EXCEPTION 'Hanya owner yang dapat memilih admin penerima' USING ERRCODE = '42501';
  END IF;

  SELECT r.clinic_id INTO v_recap_clinic FROM public.daily_recaps r WHERE r.id = p_recap_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recap tidak ditemukan';
  END IF;
  IF get_my_role() = 'owner' AND v_recap_clinic IS DISTINCT FROM v_clinic THEN
    RAISE EXCEPTION 'Recap bukan milik klinik ini' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cash_ledger_config c WHERE c.clinic_id = v_recap_clinic) THEN
    RAISE EXCEPTION 'Pencatatan cash tidak aktif untuk klinik ini';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = p_admin_id AND u.clinic_id = v_recap_clinic AND u.role = 'admin'
      AND COALESCE(u.is_active, true)
  ) THEN
    RAISE EXCEPTION 'Penerima harus akun admin yang aktif';
  END IF;

  UPDATE public.daily_recaps
     SET cashier_id = p_admin_id
   WHERE id = p_recap_id
     AND cashier_id IS DISTINCT FROM p_admin_id;
END;
$$;
REVOKE ALL ON FUNCTION public.set_recap_cashier(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_recap_cashier(uuid, uuid) TO authenticated;

-- Setoran: semua admin aktif boleh setor ke keuangan & titip ke admin aktif lain.
CREATE OR REPLACE FUNCTION public.create_cash_handover(
  p_to_type text,
  p_to_user uuid,
  p_amount numeric,
  p_date date DEFAULT CURRENT_DATE,
  p_note text DEFAULT NULL::text,
  p_proof text DEFAULT NULL::text,
  p_petty_replenish numeric DEFAULT 0
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_clinic  uuid := get_my_clinic_id();
  v_balance numeric;
  v_repl    numeric := COALESCE(p_petty_replenish, 0);
  v_needed  numeric;
  v_id      uuid;
BEGIN
  IF get_my_role() <> 'admin' THEN
    RAISE EXCEPTION 'Hanya admin yang dapat membuat setoran' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = v_uid AND COALESCE(u.is_active, true)) THEN
    RAISE EXCEPTION 'Akun tidak aktif' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.cash_ledger_config c WHERE c.clinic_id = v_clinic) THEN
    RAISE EXCEPTION 'Fitur setoran cash tidak aktif untuk klinik ini';
  END IF;
  IF p_amount IS NULL OR p_amount < 0 OR v_repl < 0 OR p_amount + v_repl <= 0 THEN
    RAISE EXCEPTION 'Nominal harus lebih dari 0';
  END IF;
  IF p_to_type NOT IN ('admin', 'finance') THEN
    RAISE EXCEPTION 'Tujuan setoran tidak valid';
  END IF;
  IF p_proof IS NULL OR btrim(p_proof) = '' THEN
    RAISE EXCEPTION 'Foto bukti wajib untuk setiap setoran';
  END IF;
  IF split_part(p_proof, '/', 1) <> v_clinic::text THEN
    RAISE EXCEPTION 'Path bukti tidak valid';
  END IF;

  IF p_to_type = 'admin' THEN
    IF v_repl > 0 THEN
      RAISE EXCEPTION 'Isi ulang kas kecil hanya pada setoran ke keuangan';
    END IF;
    IF p_amount <= 0 THEN
      RAISE EXCEPTION 'Nominal harus lebih dari 0';
    END IF;
    IF p_to_user IS NULL OR p_to_user = v_uid THEN
      RAISE EXCEPTION 'Pilih admin penerima (bukan diri sendiri)';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = p_to_user AND u.clinic_id = v_clinic AND u.role = 'admin' AND COALESCE(u.is_active, true)
    ) THEN
      RAISE EXCEPTION 'Penerima bukan admin aktif klinik ini';
    END IF;
  ELSE
    p_to_user := NULL;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('cash_handover:' || v_uid::text));
  PERFORM pg_advisory_xact_lock(hashtext('petty_cash:' || v_clinic::text));

  IF v_repl > 0 THEN
    SELECT s.needed INTO v_needed FROM public._petty_summary(v_clinic) s;
    IF COALESCE(v_needed, 0) < v_repl THEN
      RAISE EXCEPTION 'Isi ulang kas kecil melebihi yang dibutuhkan (Rp %)', COALESCE(v_needed, 0);
    END IF;
  END IF;

  SELECT g.balance INTO v_balance FROM public.get_cash_holdings() g WHERE g.user_id = v_uid;
  IF COALESCE(v_balance, 0) < p_amount + v_repl THEN
    RAISE EXCEPTION 'Total (setoran + isi ulang kas kecil) melebihi cash pendapatan yang Anda pegang (Rp %)', COALESCE(v_balance, 0);
  END IF;

  INSERT INTO public.cash_handovers
    (clinic_id, from_user_id, to_type, to_user_id, amount, petty_replenish, handover_date, note, proof_path, status, confirmed_at)
  VALUES
    (v_clinic, v_uid, p_to_type, p_to_user, p_amount, v_repl, COALESCE(p_date, CURRENT_DATE),
     NULLIF(btrim(COALESCE(p_note, '')), ''), NULLIF(btrim(COALESCE(p_proof, '')), ''),
     CASE WHEN p_to_type = 'finance' THEN 'confirmed' ELSE 'pending' END,
     CASE WHEN p_to_type = 'finance' THEN now() END)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_cash_handover(text, uuid, numeric, date, text, text, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_cash_handover(text, uuid, numeric, date, text, text, numeric) TO authenticated;
