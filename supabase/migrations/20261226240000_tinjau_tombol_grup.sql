-- Tombol Portal dan PDF yang membuka halaman langsung di atas grup baru bisa dipakai setelah Mini App bot diatur di BotFather.
-- true = tombol kartunya sudah yang langsung; yang belum disunting sekali oleh portal-tinjau begitu pengaturannya terbaca.
alter table public.portal_tinjauan add column if not exists tombol_langsung boolean not null default false;
