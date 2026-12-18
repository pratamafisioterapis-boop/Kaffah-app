-- Contoh percakapan per klinik untuk AI:
--   diinginkan : pesan pasien + balasan klinik yang diinginkan (ditiru)
--   dihindari  : pesan pasien + balasan AI yang tidak diinginkan (jangan ditiru)
--   koreksi    : pesan pasien + balasan AI yang SALAH (sudah terkirim) + balasan yang benar
-- Koreksi tidak menarik pesan yang sudah terkirim; hanya mengajari AI untuk pesan berikutnya.

CREATE TABLE IF NOT EXISTS public.wa_ai_examples (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('diinginkan', 'dihindari', 'koreksi')),
  patient_message text NOT NULL,
  ai_reply        text,            -- balasan AI yang tidak diinginkan (dihindari, koreksi)
  ideal_reply     text,            -- balasan yang diinginkan (diinginkan, koreksi)
  note            text,
  source_log_id   uuid REFERENCES public.wa_ai_logs(id) ON DELETE SET NULL,
  active          boolean NOT NULL DEFAULT true,
  created_by      uuid DEFAULT auth.uid(),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wa_ai_examples_fields CHECK (
    (kind = 'diinginkan' AND ideal_reply IS NOT NULL)
    OR (kind = 'dihindari' AND ai_reply IS NOT NULL)
    OR (kind = 'koreksi' AND ai_reply IS NOT NULL AND ideal_reply IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS wa_ai_examples_clinic_active
  ON public.wa_ai_examples (clinic_id, active, created_at DESC);

ALTER TABLE public.wa_ai_examples ENABLE ROW LEVEL SECURITY;

-- Owner/admin klinik yang sama boleh membaca dan mengelola contoh (sama seperti pengaturan AI).
CREATE POLICY wa_ai_examples_staff ON public.wa_ai_examples FOR ALL TO authenticated
  USING (
    (SELECT get_my_role()) = 'super_admin'
    OR ((SELECT get_my_role()) IN ('owner', 'admin') AND clinic_id = (SELECT get_my_clinic_id()))
  )
  WITH CHECK (
    (SELECT get_my_role()) = 'super_admin'
    OR ((SELECT get_my_role()) IN ('owner', 'admin') AND clinic_id = (SELECT get_my_clinic_id()))
  );
