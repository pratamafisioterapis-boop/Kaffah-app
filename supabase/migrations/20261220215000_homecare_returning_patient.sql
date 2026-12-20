-- Pasien lama yang meminta home care: tautan ke data pasien, terapis sebelumnya, dan info jadwal home care terakhir
-- (ditampilkan di Telegram saat owner memilih terapis dan jam).
alter table public.wa_homecare_requests
  add column if not exists patient_id uuid references public.patients(id) on delete set null,
  add column if not exists prev_therapist_id uuid references public.physiotherapists(id) on delete set null,
  add column if not exists prev_info text;
