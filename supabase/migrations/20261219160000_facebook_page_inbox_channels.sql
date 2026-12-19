-- Facebook Page di inbox: DM Messenger dan komentar postingan Page.
--
-- * Pesan Messenger memakai channel = 'messenger', komentar memakai channel = 'facebook_comment'.
-- * Percakapan memakai wa_id = 'fb:' || PSID (ID per-Page pengguna), tidak pernah cocok dengan nomor WA
--   maupun 'ig:' Instagram.
-- * Tidak ada balasan AI otomatis untuk kanal ini di tahap pertama (lihat docs/FACEBOOK_PAGE.md).

alter table public.wa_inbox_messages drop constraint if exists wa_inbox_messages_channel_check;
alter table public.wa_inbox_messages
  add constraint wa_inbox_messages_channel_check
  check (channel = any (array['waba'::text, 'bablast'::text, 'instagram'::text, 'messenger'::text, 'facebook_comment'::text]));

comment on column public.wa_inbox_messages.channel is
  'waba | bablast | instagram (DM IG) | messenger (DM Facebook Page) | facebook_comment (komentar Page, tanpa balasan otomatis)';
