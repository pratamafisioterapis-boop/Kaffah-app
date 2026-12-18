-- Tiket CS Praxis #3: samakan jadwal pesan Praxis dengan Kaffah (jam/aturan).
-- Pengiriman TETAP manual lewat wa.me di Follow Up Management: Praxis tidak punya
-- baris wa_settings (api_key kosong), sehingga fungsi pengiriman otomatis melewati Praxis.
-- Baris yang sudah ada (mis. booking_appointment) tidak diubah.
INSERT INTO public.wa_schedule_config (category, timing_type, timing_value, is_enabled, clinic_id)
SELECT k.category, k.timing_type, k.timing_value, k.is_enabled,
       'b25e8c29-6977-4e1b-b500-7629ec3aeb8a'::uuid
FROM public.wa_schedule_config k
WHERE k.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
ON CONFLICT (category, clinic_id) DO NOTHING;
