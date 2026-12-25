-- set_prepay_paid_date: tolak perubahan tanggal bayar bila nomor kwitansi KFF sudah dibuat
-- (invoice pernah dibuka) atau invoice sudah punya invoice_url. Nomor sementara RCPT/... boleh diubah.
-- Alasan: nomor KFF memakai tanggal bayar saat invoice pertama kali dibuka, jadi mengubah tanggal
-- setelah itu membuat nomor dan tanggal tidak sesuai.

CREATE OR REPLACE FUNCTION public.set_prepay_paid_date(p_recap_id uuid, p_paid_date date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  r record;
  v_role text := get_my_role();
  v_today date;
  v_cur date;
  v_new timestamptz;
BEGIN
  IF v_role IS NULL OR v_role NOT IN ('owner', 'super_admin', 'admin', 'clinic_admin') THEN
    RAISE EXCEPTION 'Tidak berhak mengubah tanggal bayar.' USING ERRCODE = '42501';
  END IF;

  SELECT d.id, d.clinic_id, d.prepaid_at, d.invoice_created_at, d.receipt_number, d.invoice_url INTO r
  FROM daily_recaps d WHERE d.id = p_recap_id FOR UPDATE;
  IF NOT FOUND OR (v_role <> 'super_admin' AND r.clinic_id IS DISTINCT FROM get_my_clinic_id()) THEN
    RAISE EXCEPTION 'Recap tidak ditemukan.';
  END IF;
  IF r.prepaid_at IS NULL OR r.invoice_created_at IS NULL THEN
    RAISE EXCEPTION 'Recap ini bukan pembayaran di muka yang sudah terbit invoice.';
  END IF;
  IF (r.receipt_number IS NOT NULL AND r.receipt_number NOT LIKE 'RCPT/%') OR r.invoice_url IS NOT NULL THEN
    RAISE EXCEPTION 'Invoice sudah pernah dibuka, tanggal bayar tidak bisa diubah lagi.';
  END IF;

  v_today := (now() AT TIME ZONE public.recap_tz(p_recap_id))::date;
  IF p_paid_date IS NULL OR p_paid_date > v_today THEN
    RAISE EXCEPTION 'Tanggal bayar tidak boleh di masa depan.';
  END IF;
  IF p_paid_date < v_today - 7 THEN
    RAISE EXCEPTION 'Tanggal bayar paling lama 7 hari sebelum hari ini.';
  END IF;

  v_cur := (r.invoice_created_at AT TIME ZONE public.recap_tz(p_recap_id))::date;
  IF v_cur = p_paid_date THEN
    RETURN jsonb_build_object('recap_id', r.id, 'paid_date', p_paid_date, 'changed', false);
  END IF;

  -- Hari ini: waktu sekarang; hari lampau: jam 12:00 WITA agar tidak bergeser tanggal.
  v_new := CASE WHEN p_paid_date = v_today THEN now()
                ELSE ((p_paid_date::text || ' 12:00:00')::timestamp AT TIME ZONE public.recap_tz(p_recap_id)) END;

  PERFORM set_config('app.soap_first_rpc', 'on', true);
  UPDATE daily_recaps SET invoice_created_at = v_new, updated_at = now() WHERE id = r.id;
  PERFORM set_config('app.soap_first_rpc', 'off', true);

  RETURN jsonb_build_object('recap_id', r.id, 'paid_date', p_paid_date, 'changed', true);
END;
$fn$;

REVOKE ALL ON FUNCTION public.set_prepay_paid_date(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_prepay_paid_date(uuid, date) TO authenticated;
