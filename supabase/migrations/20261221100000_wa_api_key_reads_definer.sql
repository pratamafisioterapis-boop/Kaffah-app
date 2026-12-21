-- Notifikasi WA reschedule dari aplikasi gagal dengan
--   "permission denied for table wa_settings"
--
-- Penyebab: sejak 16 Des (20261216170000_waauto_only_booking_templates.sql),
-- process_booking_whatsapp_auto() dan send_follow_up_whatsapp() membaca
-- wa_settings.api_key. Kedua fungsi berjalan sebagai SECURITY INVOKER, jadi saat
-- reschedule dilakukan dari aplikasi (role authenticated) pembacaan kolom api_key
-- ditolak. Kolom api_key memang tidak boleh dibaca authenticated/anon, jadi
-- izinnya TIDAK diubah. Yang diubah hanya konteks eksekusi fungsinya.
--
-- Perbaikan: jadikan kedua fungsi SECURITY DEFINER dengan search_path tetap.
-- Isi fungsi tidak diubah. Fungsi lain yang juga membaca api_key tetap seperti
-- sebelumnya dan belum disentuh di migrasi ini.
--
-- Tidak ada pesan yang dikirim ulang oleh migrasi ini.

ALTER FUNCTION public.process_booking_whatsapp_auto() SECURITY DEFINER SET search_path = public;
ALTER FUNCTION public.send_follow_up_whatsapp(uuid) SECURITY DEFINER SET search_path = public;
