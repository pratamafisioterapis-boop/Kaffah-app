-- Laporan malam Telegram dipisah jadi dua laporan, masing-masing ke grup sendiri:
--   laporan_keuangan    -> rute "laporan_keuangan"    (isi: perlu perhatian, omzet, pengeluaran, BEP, cash)
--   laporan_operasional -> rute "laporan_operasional" (isi: utilisasi, terapis, SOAP, besok, stok menipis)
-- Isi laporan tidak berubah (build_nightly_report tetap menghasilkan [keuangan, operasional]);
-- hanya judulnya diganti dan pengirimannya dipisah. Bila pembuatan laporan gagal, pesan galat
-- tetap ke chat utama (event laporan_malam) supaya terlihat.
CREATE OR REPLACE FUNCTION tgreport.send_nightly_report(p_date date DEFAULT NULL::date)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'tgreport'
AS $function$
declare
  v_secret text;
  v_msgs text[];
  v_id bigint;
  v_hdrs jsonb;
begin
  select decrypted_secret into v_secret
  from vault.decrypted_secrets where name = 'telegram_internal_secret' limit 1;
  if v_secret is null then
    raise exception 'Secret telegram_internal_secret belum ada di Vault';
  end if;

  begin
    v_msgs := tgreport.build_nightly_report(p_date);
  exception when others then
    v_msgs := array['⚠️ Laporan Malam gagal dibuat: ' || left(sqlerrm, 300)];
  end;

  v_hdrs := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', v_secret);

  if array_length(v_msgs, 1) = 2 then
    select net.http_post(
      url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-telegram',
      headers := v_hdrs,
      body := jsonb_build_object('event', 'laporan_keuangan', 'clinic_id', tgreport.clinic_id(),
        'text', replace(v_msgs[1], '🌙 Laporan Malam 1/2 · Keuangan', '🌙 Laporan Keuangan')),
      timeout_milliseconds := 30000
    ) into v_id;
    select net.http_post(
      url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-telegram',
      headers := v_hdrs,
      body := jsonb_build_object('event', 'laporan_operasional', 'clinic_id', tgreport.clinic_id(),
        'text', replace(v_msgs[2], '🌙 Laporan Malam 2/2 · Operasional', '🌙 Laporan Operasional')),
      timeout_milliseconds := 30000
    ) into v_id;
  else
    select net.http_post(
      url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-telegram',
      headers := v_hdrs,
      body := jsonb_build_object('event', 'laporan_malam', 'clinic_id', tgreport.clinic_id(), 'texts', to_jsonb(v_msgs)),
      timeout_milliseconds := 30000
    ) into v_id;
  end if;
  return v_id;
end
$function$;
