-- Terapis pemilik sesi (daily_recaps.therapist_id) boleh mengubah SOAP sesinya,
-- walau SOAP itu dibuat akun lain (mis. terapis pengganti / diinput atas namanya).
-- Sebelumnya hanya pembuat SOAP yang bisa update, sehingga simpan ulang gagal
-- (0 baris terubah) dan UI salah menampilkan "Sesi Anda telah berakhir".
DROP POLICY IF EXISTS "Session therapist can update SOAP of own recap" ON public.medical_records;
CREATE POLICY "Session therapist can update SOAP of own recap"
  ON public.medical_records
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.daily_recaps d
      JOIN public.physiotherapists p ON p.id = d.therapist_id
      WHERE d.id = medical_records.daily_recap_id
        AND p.user_id = (SELECT auth.uid())
        AND d.clinic_id = (SELECT public.get_my_clinic_id())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.daily_recaps d
      JOIN public.physiotherapists p ON p.id = d.therapist_id
      WHERE d.id = medical_records.daily_recap_id
        AND p.user_id = (SELECT auth.uid())
        AND d.clinic_id = (SELECT public.get_my_clinic_id())
    )
  );
