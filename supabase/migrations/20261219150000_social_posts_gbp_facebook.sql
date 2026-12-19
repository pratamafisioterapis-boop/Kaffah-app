-- Tambah kanal posting: Google Business Profile (localPosts) dan Facebook Page.
--
-- Keduanya memakai alur persetujuan yang sama dengan Instagram/Threads (lihat
-- 20261219120000_social_post_approval.sql dan supabase/functions/social-post-approval):
--   draf dikirim ke Telegram owner -> owner menekan Setujui -> diposting saat scheduled_at.
-- Tanpa persetujuan owner tidak ada yang diposting. Baris dry_run berhenti sebelum API posting.
--
-- Tidak ada perubahan skema lain: kolom caption dipakai sebagai teks posting, media sebagai foto.

alter table public.social_posts drop constraint if exists social_posts_platform_check;
alter table public.social_posts
  add constraint social_posts_platform_check
  check (platform in ('instagram', 'threads', 'gbp', 'facebook'));

comment on column public.social_posts.platform is
  'instagram | threads | gbp (Google Business Profile localPosts) | facebook (Facebook Page)';
