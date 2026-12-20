-- Tipe waktu home care (dalam atau luar jam kerja) dipilih owner lewat tombol Telegram setelah jam dipilih.
-- Dipakai nanti saat booking home care dibuat (langkah tarif mengikuti tipe waktu, lihat api.js).

alter table public.wa_homecare_requests
  add column if not exists homecare_time_type text
    check (homecare_time_type in ('dalam', 'luar'));

comment on column public.wa_homecare_requests.homecare_time_type is
  'dalam = dalam jam kerja, luar = luar jam kerja. Dipilih owner di Telegram.';
