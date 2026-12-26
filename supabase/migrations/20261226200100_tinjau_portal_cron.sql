-- Tiap 2 menit: kirim SOAP yang siap dicek ke grup review. Tidak memanggil apa pun sebelum grupnya disambungkan (/grup_reviewportal).
select cron.schedule('tinjau-portal-tick', '*/2 * * * *', $$
  select net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/portal-tinjau',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_internal_secret' limit 1)),
    body := '{"action":"tick"}'::jsonb,
    timeout_milliseconds := 60000
  ) where exists (select 1 from public.telegram_group_routes where route = 'tinjau_portal');
$$);
