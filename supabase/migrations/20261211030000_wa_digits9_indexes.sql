-- Percepat daftar inbox & lead: pencocokan nomor (wa_digits9) memakai index ekspresi.
-- Sebelumnya wa_inbox_threads ~4,9 dtk (timeout di HP); sesudah ~0,6 dtk.
CREATE INDEX IF NOT EXISTS patients_clinic_digits9_idx ON public.patients (clinic_id, (public.wa_digits9(phone)));
CREATE INDEX IF NOT EXISTS appointments_clinic_guest_digits9_idx ON public.appointments (clinic_id, (public.wa_digits9(guest_phone)));
CREATE INDEX IF NOT EXISTS daily_recaps_clinic_guest_digits9_idx ON public.daily_recaps (clinic_id, (public.wa_digits9(guest_phone)));
CREATE INDEX IF NOT EXISTS waiting_list_digits9_idx ON public.waiting_list ((public.wa_digits9(phone)));
CREATE INDEX IF NOT EXISTS wa_inbox_conversations_digits9_idx ON public.wa_inbox_conversations (clinic_id, (public.wa_digits9(wa_id)));
CREATE INDEX IF NOT EXISTS follow_up_queue_digits9_idx ON public.follow_up_queue (clinic_id, (public.wa_digits9(coalesce(nullif(phone_number, ''), guest_phone))));
CREATE INDEX IF NOT EXISTS invoice_wa_sends_digits9_idx ON public.invoice_wa_sends (clinic_id, (public.wa_digits9(phone)));
CREATE INDEX IF NOT EXISTS clinical_doc_deliveries_digits9_idx ON public.clinical_doc_deliveries (clinic_id, (public.wa_digits9(phone)));
