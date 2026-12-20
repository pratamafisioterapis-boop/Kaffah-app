-- Permintaan home care dari WhatsApp (alur baru, tahap 1-2): AI mengumpulkan nama pemesan, hubungan,
-- nama pasien, keluhan, dan alamat, lalu mencatatnya di sini. Tahap persetujuan (tombol Telegram),
-- pilihan terapis/jam, dan booking menyusul. Saklar bawaan MATI: wa_ai_settings.homecare_intake_enabled.
-- Tabel hanya diakses service role (RLS aktif tanpa policy).

alter table public.wa_ai_settings
  add column if not exists homecare_intake_enabled boolean not null default false;
comment on column public.wa_ai_settings.homecare_intake_enabled is
  'Bila true, chat home care dikumpulkan AI (nama, hubungan, keluhan, alamat) dan dicatat di wa_homecare_requests, bukan langsung diserahkan ke admin.';

create table if not exists public.wa_homecare_requests (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  conversation_id uuid,                -- percakapan pasien (wa_inbox_conversations)
  patient_wa_id text,
  requester_name text,                 -- nama pemesan (yang sedang chat)
  relation text,                       -- hubungan pemesan dengan pasien (diri sendiri, istri, anak, ...)
  patient_name text,
  complaint text,                      -- keluhan
  address text,                        -- alamat lengkap
  stage text not null default 'collecting'
    check (stage in ('collecting', 'waiting_approval', 'approved', 'rejected', 'therapist_asked', 'schedule_asked', 'confirmed', 'booked', 'cancelled')),
  telegram_message_id bigint,          -- pesan ringkasan di grup home care
  therapist_id uuid,
  therapist_name text,
  chosen_day text,
  chosen_time text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists wa_homecare_requests_conv_idx
  on public.wa_homecare_requests (conversation_id, created_at desc);
create index if not exists wa_homecare_requests_stage_idx
  on public.wa_homecare_requests (clinic_id, stage, created_at desc);

alter table public.wa_homecare_requests enable row level security;
