-- Percakapan DM Instagram disimpan paling lama 12 bulan setelah pesan terakhir.
-- Sesuai kebijakan privasi bagian Retensi Data. Pesan ikut terhapus lewat ON DELETE CASCADE.
create or replace function public.purge_old_instagram_conversations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  with old as (
    select c.id
    from wa_inbox_conversations c
    where c.wa_id like 'ig:%'
      and not exists (
        select 1 from wa_inbox_messages m
        where m.conversation_id = c.id
          and m.created_at >= now() - interval '12 months'
      )
      and c.created_at < now() - interval '12 months'
  )
  delete from wa_inbox_conversations c using old where c.id = old.id;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke all on function public.purge_old_instagram_conversations() from public, anon, authenticated;

-- Setiap hari 03.00 WITA (19.00 UTC).
select cron.unschedule('purge-old-instagram-conversations')
where exists (select 1 from cron.job where jobname = 'purge-old-instagram-conversations');
select cron.schedule('purge-old-instagram-conversations', '0 19 * * *',
  $$select public.purge_old_instagram_conversations()$$);
