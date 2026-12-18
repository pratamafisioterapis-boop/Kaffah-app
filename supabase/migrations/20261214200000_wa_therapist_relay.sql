-- Relay pesan pasien -> terapis (template Meta) dan jawaban terapis -> pasien. HANYA klinik Kaffah, jalur Watzap.
-- Template: titipan_pasien_ke_terapis, keluhan_pasien_pasca_terapi (diajukan di Watzap).
-- Saklar bawaan MATI: wa_ai_settings.therapist_relay_enabled. Tabel hanya diakses service role (RLS aktif tanpa policy).

alter table public.wa_ai_settings
  add column if not exists therapist_relay_enabled boolean not null default false;
comment on column public.wa_ai_settings.therapist_relay_enabled is
  'Bila true, AI boleh mengirim titipan/keluhan pasien ke terapis lewat template Watzap dan meneruskan jawabannya ke pasien.';

create table if not exists public.wa_therapist_relays (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null,
  kind text not null check (kind in ('titipan', 'keluhan_pasca')),
  conversation_id uuid,                -- percakapan pasien (wa_inbox_conversations)
  patient_wa_id text,
  patient_id uuid,
  patient_name text,
  therapist_id uuid,
  therapist_name text,
  therapist_phone text,                -- format 62xxxxxxxxxx
  summary text,                        -- isi yang dikirim ke terapis (sudah dirapikan)
  template_name text,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed', 'replied', 'forwarded', 'escalated', 'closed')),
  error text,
  sent_at timestamptz,
  therapist_reply text,                -- jawaban mentah terapis
  replied_at timestamptz,
  forwarded_text text,                 -- hasil olahan yang dikirim ke pasien
  forwarded_at timestamptz,
  admin_notified_at timestamptz,       -- admin sudah diberi tahu (ringkasan awal / terapis belum membalas)
  reminder_sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists wa_therapist_relays_open_idx
  on public.wa_therapist_relays (clinic_id, therapist_phone, status, created_at desc);
create index if not exists wa_therapist_relays_conv_idx
  on public.wa_therapist_relays (conversation_id, created_at desc);

alter table public.wa_therapist_relays enable row level security;
comment on table public.wa_therapist_relays is
  'Pelacak titipan/keluhan pasien yang dikirim ke terapis via template Watzap, jawaban terapis, dan hasil teruskan ke pasien. Hanya service role.';
