-- Konfigurasi handover AI ke admin per klinik.
-- handover_mode:
--   'silent' : AI diam (tidak membalas pasien), admin langsung mengambil alih (perilaku lama).
--   'phrase' : AI mengirim frasa handover ke pasien, lalu chat ditandai untuk admin.
-- handover_triggers: pemicu preset yang diaktifkan/dimatikan, mis. {"komplain": false}. Kunci yang tidak ada = aktif.
-- handover_custom : pemicu tambahan bebas dari klinik (teks biasa, satu per baris).
alter table public.wa_ai_settings
  add column if not exists handover_mode text not null default 'silent',
  add column if not exists handover_phrase text,
  add column if not exists handover_triggers jsonb not null default '{}'::jsonb,
  add column if not exists handover_custom text;

alter table public.wa_ai_settings
  drop constraint if exists wa_ai_settings_handover_mode_check;
alter table public.wa_ai_settings
  add constraint wa_ai_settings_handover_mode_check check (handover_mode in ('silent', 'phrase'));
