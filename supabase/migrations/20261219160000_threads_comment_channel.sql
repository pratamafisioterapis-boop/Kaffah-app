-- Balasan (komentar) Threads sebagai jalur inbox ke-4 ('threads') dengan saklar AI sendiri.
-- Bawaan MATI: AI tidak membalas komentar Threads sampai owner menyalakannya (AiChannelToggles → Threads).

alter table public.wa_inbox_messages drop constraint if exists wa_inbox_messages_channel_check;
alter table public.wa_inbox_messages
  add constraint wa_inbox_messages_channel_check
  check (channel = any (array['waba'::text, 'bablast'::text, 'instagram'::text, 'threads'::text]));

alter table public.wa_ai_settings
  add column if not exists ai_threads_enabled boolean not null default false;

comment on column public.wa_ai_settings.ai_threads_enabled is
  'Saklar AI untuk balasan (komentar) Threads. false = AI diam di jalur Threads.';
