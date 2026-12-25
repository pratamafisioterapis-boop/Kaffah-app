-- Antrean publikasi Instagram (Feed, Reels, Story) untuk klinik.
--
-- * Konten hanya boleh diterbitkan setelah disetujui admin klinik (status = 'approved').
--   Status 'draft' belum boleh terbit; fungsi ig-publish hanya mengambil baris 'approved'
--   yang sudah waktunya (scheduled_at <= now()).
-- * Tabel hanya dapat diakses service role (RLS aktif tanpa policy), sama seperti ig_accounts.
--   Layar persetujuan admin nanti memakai fungsi yang memeriksa peran pengguna.
-- * Tidak ada penjadwalan bawaan di Instagram API; scheduled_at diisi dan dijalankan sistem kita.

create table if not exists public.ig_publish_queue (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  media_type text not null check (media_type in ('FEED', 'REELS', 'STORIES')),
  media_url text not null check (media_url like 'https://%'),
  caption text not null default '' check (char_length(caption) <= 2200),
  status text not null default 'draft'
    check (status in ('draft', 'approved', 'publishing', 'published', 'failed', 'rejected')),
  scheduled_at timestamptz,
  created_by text,
  approved_by text,
  approved_at timestamptz,
  creation_id text,
  ig_media_id text,
  attempts int not null default 0,
  last_error text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ig_publish_queue_due_idx
  on public.ig_publish_queue (status, scheduled_at)
  where status = 'approved';

alter table public.ig_publish_queue enable row level security;
revoke all on public.ig_publish_queue from anon, authenticated;

comment on table public.ig_publish_queue is
  'Antrean publikasi Instagram. Hanya status approved yang diterbitkan, dan hanya setelah disetujui admin klinik.';
