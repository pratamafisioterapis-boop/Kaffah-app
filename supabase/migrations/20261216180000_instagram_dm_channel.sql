-- DM Instagram masuk ke inbox yang sama dengan WhatsApp dan bisa dijawab asisten AI.
--
-- * Percakapan Instagram memakai wa_id = 'ig:' || IGSID (ID pengirim Instagram), jadi tidak
--   pernah bertabrakan dengan nomor WhatsApp dan tidak cocok dengan data nomor HP pasien.
-- * Pesan Instagram memakai channel = 'instagram'.
-- * Saklar AI jalur Instagram (ai_instagram_enabled) MATI secara bawaan: AI baru menjawab DM
--   setelah owner menyalakannya di dasbor.
-- * ig_accounts menyimpan akun Instagram klinik dan token (diperbarui otomatis oleh fungsi).
--   Hanya terbaca service role (RLS aktif tanpa policy).

alter table public.wa_inbox_messages drop constraint if exists wa_inbox_messages_channel_check;
alter table public.wa_inbox_messages
  add constraint wa_inbox_messages_channel_check
  check (channel = any (array['waba'::text, 'bablast'::text, 'instagram'::text]));

alter table public.wa_ai_settings
  add column if not exists ai_instagram_enabled boolean not null default false;

create table if not exists public.ig_accounts (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  ig_user_id text unique,
  username text,
  access_token text,
  token_refreshed_at timestamptz,
  wa_contact text,
  updated_at timestamptz not null default now()
);

alter table public.ig_accounts enable row level security;
revoke all on public.ig_accounts from anon, authenticated;

comment on table public.ig_accounts is
  'Akun Instagram klinik untuk DM (Instagram API with Instagram Login). Token hanya untuk service role.';
comment on column public.ig_accounts.wa_contact is
  'Nomor WhatsApp klinik yang disebut AI saat pasien Instagram perlu booking/ubah jadwal (format 08...).';
