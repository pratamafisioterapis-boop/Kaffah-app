-- Notifikasi Telegram untuk error sistem (grup didaftarkan dengan /grup_errorsistem).
-- Dikirim saat: error baru, error yang sudah "selesai" muncul lagi, dan ketika jumlah
-- kemunculannya mencapai 10 / 100 / 1000 (supaya error yang terus berulang tetap terlihat
-- tanpa membanjiri grup).
create or replace function public.notify_app_error_telegram()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $fn$
declare
  v_secret text;
  v_label text;
  v_text text;
  v_kind text;
begin
  begin
    if tg_op = 'INSERT' then
      v_kind := '🆕 Error baru';
    elsif old.resolved and not new.resolved then
      v_kind := '🔁 Error muncul lagi (sebelumnya selesai)';
    elsif new.occurrences in (10, 100, 1000) and new.occurrences <> old.occurrences then
      v_kind := '📈 Error berulang ' || new.occurrences || '×';
    else
      return new;
    end if;

    select decrypted_secret into v_secret
    from vault.decrypted_secrets where name = 'telegram_internal_secret' limit 1;
    if v_secret is null then
      return new;
    end if;

    select name into v_label from public.clinics where id = new.last_clinic_id;

    v_text := '⚠️ ' || v_kind || E'\n\n' ||
              left(new.message, 300) || E'\n\n' ||
              'Halaman : ' || coalesce(new.path, '-') || E'\n' ||
              'Klinik  : ' || coalesce(v_label, 'tanpa login') || E'\n' ||
              'Peran   : ' || coalesce(new.last_role, '-') || E'\n' ||
              'Jenis   : ' || new.source || E'\n' ||
              'Muncul  : ' || new.occurrences || E'×\n\n' ||
              'Detail: Super Admin → Error Sistem';

    perform net.http_post(
      url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-telegram',
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', v_secret),
      body := jsonb_build_object('event', 'error_sistem', 'text', v_text),
      timeout_milliseconds := 10000
    );
  exception when others then
    null; -- notifikasi tidak boleh menggagalkan pencatatan error
  end;
  return new;
end
$fn$;
revoke all on function public.notify_app_error_telegram() from public, anon, authenticated;

drop trigger if exists trg_app_error_telegram on public.app_error_logs;
create trigger trg_app_error_telegram
  after insert or update on public.app_error_logs
  for each row execute function public.notify_app_error_telegram();
