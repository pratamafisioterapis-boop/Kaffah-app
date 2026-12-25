-- Home care: setelah owner menyetujui, AI menanyakan hari dan jam yang diinginkan pasien (stage schedule_requested).
-- Jawaban pasien dicatat di sini lalu diteruskan ke grup Telegram home care untuk memilih terapis dan jam.
alter table public.wa_homecare_requests
  add column if not exists patient_pref_text text,
  add column if not exists patient_pref_day date,
  add column if not exists patient_pref_time text;

alter table public.wa_homecare_requests drop constraint if exists wa_homecare_requests_stage_check;
alter table public.wa_homecare_requests add constraint wa_homecare_requests_stage_check
  check (stage in ('collecting', 'waiting_approval', 'schedule_requested', 'approved', 'rejected', 'therapist_asked',
                   'schedule_asked', 'confirmed', 'booked', 'cancelled'));
