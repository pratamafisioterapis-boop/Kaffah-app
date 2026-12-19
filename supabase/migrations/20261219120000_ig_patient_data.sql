-- Booking langsung di DM Instagram: nomor HP + nama lengkap yang diberikan pasien di DM (lewat agent AI),
-- disimpan di percakapan supaya pesan berikutnya tidak perlu bertanya ulang. Ikut terhapus bersama percakapan
-- (retensi 12 bulan percakapan IG).
alter table public.wa_inbox_conversations
  add column if not exists ig_patient_phone text,
  add column if not exists ig_patient_name text;

-- Saklar booking di DM Instagram (mati = alur lama: booking diarahkan ke WhatsApp).
alter table public.wa_ai_settings
  add column if not exists ig_booking_enabled boolean not null default false;
