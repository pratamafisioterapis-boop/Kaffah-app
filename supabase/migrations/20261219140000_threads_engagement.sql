-- Threads engagement semi-otomatis: cari utas keluhan lewat keyword search, buat draf balasan,
-- dan tayangkan HANYA setelah owner menekan Setujui di Telegram. Maks 10 komentar per hari (WITA).
-- Lihat docs/THREADS_ENGAGEMENT.md. Tabel hanya untuk service role.

-- Kata kunci pencarian, diatur owner lewat /kata_tambah dan /kata_hapus.
create table if not exists public.threads_engagement_keywords (
  keyword text primary key,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.threads_engagement_keywords enable row level security;
revoke all on public.threads_engagement_keywords from anon, authenticated;

insert into public.threads_engagement_keywords (keyword) values
  ('nyeri pinggang'), ('sakit pinggang'), ('saraf kejepit'), ('frozen shoulder'),
  ('cedera lutut'), ('nyeri leher'), ('nyeri bahu'), ('sakit punggung'), ('keseleo')
on conflict (keyword) do nothing;

-- Satu baris per utas yang pernah ditemukan. threads_post_id unik: utas yang sama tidak diproses dua kali.
create table if not exists public.threads_engagement_items (
  id uuid primary key default gen_random_uuid(),
  threads_post_id text not null unique,
  keyword text not null,
  author_username text,
  post_text text not null default '',
  permalink text,
  post_timestamp timestamptz,
  verdict text check (verdict in ('accepted', 'rejected')),  -- null = belum dinilai
  verdict_reason text,
  status text not null default 'none'
    check (status in ('none', 'pending', 'sent', 'approved', 'posted', 'skipped', 'expired', 'failed')),
  draft_text text,
  draft_model text,
  draft_error text,
  draft_attempts int not null default 0,
  short_key text unique,
  tg_message_id bigint,
  notified_at timestamptz,
  approved_at timestamptz,
  posted_at timestamptz,
  reply_id text,
  post_attempts int not null default 0,
  post_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists threads_engagement_items_verdict_idx on public.threads_engagement_items (verdict, status);
create index if not exists threads_engagement_items_notified_idx on public.threads_engagement_items (notified_at);
create index if not exists threads_engagement_items_posted_idx on public.threads_engagement_items (posted_at);
alter table public.threads_engagement_items enable row level security;
revoke all on public.threads_engagement_items from anon, authenticated;

-- Catatan pemakaian keyword search, untuk menghitung kuota 24 jam (2.200 per pengguna).
create table if not exists public.threads_engagement_api_log (
  id bigserial primary key,
  kind text not null,
  keyword text,
  created_at timestamptz not null default now()
);
create index if not exists threads_engagement_api_log_idx on public.threads_engagement_api_log (kind, created_at);
alter table public.threads_engagement_api_log enable row level security;
revoke all on public.threads_engagement_api_log from anon, authenticated;

-- Penggerak harian pukul 08.00 WITA (00.00 UTC): cari, nilai, buat draf, dan kirim ke Telegram.
select cron.unschedule('threads-engagement-daily')
where exists (select 1 from cron.job where jobname = 'threads-engagement-daily');
select cron.schedule('threads-engagement-daily', '0 0 * * *', $cron$
  select net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/threads-engagement',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_internal_secret' limit 1)),
    body := '{"action":"run"}'::jsonb,
    timeout_milliseconds := 150000
  );
$cron$);

comment on table public.threads_engagement_items is
  'Utas Threads yang ditemukan lewat pencarian kata kunci. Balasan hanya tayang setelah owner menekan Setujui di Telegram.';
