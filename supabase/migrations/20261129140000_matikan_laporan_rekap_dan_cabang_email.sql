-- 1) Matikan cron laporan harian "rekap belum lengkap" (send-missing-recap-2130, 21.30 WITA).
--    Sudah lama tidak terkirim: memanggil send-whatsapp tanpa token dan tanpa followup_id, dengan nomor tujuan tertulis di kode.
--    Fungsi send_missing_recap_report sengaja dibiarkan (tidak dijadwalkan lagi).
do $do$
declare j record;
begin
  for j in select jobid from cron.job where jobname = 'send-missing-recap-2130' loop
    perform cron.unschedule(j.jobid);
  end loop;
end
$do$;

-- 2) Hapus cabang email di process_booking_whatsapp_auto. Cabang itu tidak pernah terkirim (send-email menolak panggilan tanpa
--    token) dan mengirim isi pesan yang ditujukan ke PASIEN (ulang tahun, pengingat, paket habis) ke email terapis.
--    Terapis sudah menerima push notifikasi untuk booking baru/batal/jadwal ulang lewat trigger trg_notify_booking_*.
--    Jalur kirim WhatsApp (template Watzap + teks biasa) dan pembaruan status antrean tidak diubah. Idempoten.
do $do$
declare d text; nd text;
begin
  select pg_get_functiondef(p.oid) into d
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'process_booking_whatsapp_auto';
  if d is null then raise exception 'fungsi tidak ditemukan'; end if;
  if d !~ 'functions/v1/send-email' then
    raise notice 'cabang email sudah tidak ada; dilewati';
    return;
  end if;
  nd := regexp_replace(d,
    'SELECT ph\.email\s+INTO v_email\s+FROM appointments a\s+JOIN physiotherapists ph\s+ON a\.therapist_id = ph\.id\s+WHERE a\.id = rec\.source_id;\s+IF v_email IS NOT NULL THEN.*?END IF;',
    '-- (cabang email ke terapis dihapus: push notifikasi terapis sudah lewat trigger trg_notify_booking_*)');
  if nd = d or nd ~ 'functions/v1/send-email' then
    raise exception 'pola cabang email tidak cocok; dibatalkan, tidak ada perubahan';
  end if;
  execute nd;
end
$do$;
