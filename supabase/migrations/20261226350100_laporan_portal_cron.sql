-- Tiap menit: tulis kartu harian dan ulangi yang gagal. Tidak memanggil apa pun bila tidak ada yang menunggu.
select cron.schedule('portal-laporan-tick', '* * * * *', $$
  select public.portal_kabar_bangunkan() where exists (
    select 1 from public.portal_kabar k join public.telegram_group_routes r on r.route = 'portal_aktivitas'
    where k.versi > k.tampil_versi and k.percobaan < 8 and k.coba_lagi_at <= now() and k.diubah_at >= r.updated_at);
$$);
