-- Admin klinik boleh membaca log pengingat paket (untuk daftar "sudah diingatkan hari ini" di Follow Up Management).
-- Tulis tetap hanya lewat service role (edge function).
DROP POLICY IF EXISTS clinic_read_package_reminder_log ON public.package_reminder_log;
CREATE POLICY clinic_read_package_reminder_log ON public.package_reminder_log
  FOR SELECT TO authenticated
  USING (
    (SELECT get_my_role()) = 'super_admin'
    OR clinic_id = (SELECT get_my_clinic_id())
  );
