-- Promo pelajar/anak otomatis (usia <= student_max_age) TIDAK boleh digabung dengan diskon/reward lain
-- dalam satu sesi: birthday reward, referral welcome reward, kode reward referral, maupun diskon
-- dari daftar owner. Sebelumnya harga promo (mis. Rp150.000) masih bisa dikurangi reward ultah
-- Rp100.000 sehingga invoice jadi Rp50.000.
-- Penjaga di server (UI juga menyembunyikan diskon saat promo pelajar aktif). Hanya berlaku saat
-- invoice pertama terbit; invoice yang sudah terbit tidak disentuh. Diskon owner terjadwal
-- (appointments.owner_discount_*) adalah keputusan owner dan tetap diperbolehkan.

CREATE OR REPLACE FUNCTION public.trg_ac_student_promo_no_stacking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_calc jsonb;
BEGIN
  IF NEW.invoice_created_at IS NULL OR NEW.special_type IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.invoice_created_at IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF NEW.referral_reward_id IS NULL
     AND NEW.birthday_reward_year IS NULL
     AND NOT COALESCE(NEW.welcome_reward_used, false)
     AND NULLIF(btrim(COALESCE(NEW.discount_label, '')), '') IS NULL THEN
    RETURN NEW;
  END IF;

  v_calc := soap_first_compute(
    NEW,
    CASE WHEN TG_OP = 'UPDATE' THEN COALESCE(OLD.amount_original, OLD.amount, 0) ELSE 0 END,
    NEW.package_type
  );
  IF COALESCE((v_calc ->> 'student_promo')::boolean, false) THEN
    RAISE EXCEPTION 'Pasien sudah mendapat promo pelajar otomatis (usia % tahun). Promo pelajar tidak dapat digabung dengan diskon/reward lain (ultah, welcome, referral). Lepas diskonnya.', v_calc ->> 'student_age';
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS ac_student_promo_no_stacking ON public.daily_recaps;
CREATE TRIGGER ac_student_promo_no_stacking
  BEFORE INSERT OR UPDATE ON public.daily_recaps
  FOR EACH ROW EXECUTE FUNCTION public.trg_ac_student_promo_no_stacking();
