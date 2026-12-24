-- Terapis boleh mengisi TTV untuk sesinya sendiri (tombol "Isi TTV" di pulau sesi dan rincian beranda).
-- Tetap sekali isi lalu terkunci: UPDATE/DELETE langsung tidak dibuka, perubahan lewat persetujuan owner.
ALTER POLICY recap_vital_signs_insert ON public.recap_vital_signs
  WITH CHECK (
    clinic_id = (SELECT public.get_my_clinic_id())
    AND (
      (SELECT public.get_my_role()) IN ('owner', 'super_admin', 'admin', 'clinic_admin')
      OR (
        (SELECT public.get_my_role()) = 'therapist'
        AND recorded_by = (SELECT auth.uid())
        AND EXISTS (
          SELECT 1
          FROM public.daily_recaps d
          JOIN public.physiotherapists p ON p.id = d.therapist_id
          WHERE d.id = recap_vital_signs.recap_id
            AND d.clinic_id = recap_vital_signs.clinic_id
            AND p.user_id = (SELECT auth.uid())
            AND (recap_vital_signs.patient_id IS NULL
              OR recap_vital_signs.patient_id IN (d.patient_id, d.actual_patient_id))
        )
      )
    )
  );
