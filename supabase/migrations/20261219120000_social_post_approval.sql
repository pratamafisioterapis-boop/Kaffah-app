-- Jadwal posting IG dan Threads dengan persetujuan owner lewat Telegram.
--
-- Alur (lihat supabase/functions/social-post-approval):
--   pending  -> pagi hari H (07.00 WITA) draf dikirim ke chat Telegram owner -> sent
--   sent     -> owner menekan "Setujui" -> approved (tayang di scheduled_at, jam ramai)
--   approved -> penerbit (cron 5 menit) memposting -> processing/published/failed
--   sent/pending yang belum disetujui saat jam tayang tiba -> expired (tidak pernah diposting)
-- Tanpa persetujuan owner tidak ada yang diposting. Tabel hanya untuk service role.

create table if not exists public.social_posts (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  platform text not null check (platform in ('instagram', 'threads')),
  code text,                                   -- label singkat, mis. "IG 1" / "T12"
  title text not null default '',
  post_date date not null,                     -- tanggal tayang (WITA)
  scheduled_at timestamptz not null,           -- jam tayang (jam ramai)
  caption text not null default '',            -- IG: caption; Threads: post utama
  parts jsonb not null default '[]'::jsonb,    -- Threads: balasan lanjutan (array teks)
  poll jsonb,                                  -- Threads: pilihan polling (array teks, 2-4)
  notes text,                                  -- catatan visual untuk owner (tidak diposting)
  needs_media boolean not null default false,  -- IG wajib gambar/video sebelum bisa disetujui
  media jsonb not null default '[]'::jsonb,    -- [{url, type: image|video}]
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'approved', 'processing', 'published', 'skipped', 'expired', 'failed')),
  dry_run boolean not null default false,      -- uji: alur lengkap tanpa memanggil API posting
  tg_message_id bigint,
  progress jsonb not null default '{}'::jsonb, -- status langkah penerbitan (container, id balasan terbit)
  external_id text,
  permalink text,
  approved_at timestamptz,
  published_at timestamptz,
  last_error text,
  attempts int not null default 0,
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists social_posts_due_idx on public.social_posts (status, scheduled_at);
create index if not exists social_posts_date_idx on public.social_posts (post_date);
create unique index if not exists social_posts_tg_msg_idx on public.social_posts (tg_message_id) where tg_message_id is not null;

alter table public.social_posts enable row level security;
revoke all on public.social_posts from anon, authenticated;

-- Token Threads API (graph.threads.net) milik klinik; diperbarui otomatis sebelum 60 hari.
create table if not exists public.threads_accounts (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  threads_user_id text,
  username text,
  access_token text,
  token_refreshed_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.threads_accounts enable row level security;
revoke all on public.threads_accounts from anon, authenticated;

-- Tambah media secara atomik (beberapa foto album Telegram datang bersamaan).
create or replace function public.social_post_add_media(p_id uuid, p_item jsonb)
returns int
language sql security definer set search_path = public as $$
  update public.social_posts
     set media = case when jsonb_array_length(media) >= 10 then media else media || jsonb_build_array(p_item) end,
         updated_at = now()
   where id = p_id and status in ('pending', 'sent')
  returning jsonb_array_length(media);
$$;
revoke all on function public.social_post_add_media(uuid, jsonb) from public, anon, authenticated;

-- Penggerak terjadwal: kirim draf pagi, terbitkan yang disetujui, tandai yang kedaluwarsa.
select cron.unschedule('social-post-approval-tick')
where exists (select 1 from cron.job where jobname = 'social-post-approval-tick');
select cron.schedule('social-post-approval-tick', '*/5 * * * *', $cron$
  select net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/social-post-approval',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_internal_secret' limit 1)),
    body := '{"action":"tick"}'::jsonb,
    timeout_milliseconds := 120000
  );
$cron$);

comment on table public.social_posts is
  'Draf posting IG/Threads. Hanya diposting setelah owner menekan Setujui di Telegram.';
