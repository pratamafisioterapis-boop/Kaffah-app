-- Batal izin lewat Telegram: daftar izin "via Telegram" yang belum lewat + hapus satu izin.
create or replace function public.tg_izin_list()
returns jsonb language plpgsql stable security definer set search_path to 'public','tgreport' as $$
declare
  v_t uuid := tgreport.izin_therapist();
  v_today date := (now() at time zone 'Asia/Makassar')::date;
begin
  if v_t is null then return null; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id,
      'label', tgreport.dayname(o.start_date) || ' ' || extract(day from o.start_date)::int || ' ' || left(tgreport.monthname(o.start_date), 3)
               || ' ' || case when o.start_time is null then 'seharian'
                              else to_char(o.start_time,'HH24.MI') || '-' || to_char(o.end_time,'HH24.MI') end)
      order by o.start_date, o.start_time nulls first)
    from public.therapist_time_off o
    where o.therapist_id = v_t and o.leave_type = 'personal'
      and o.reason = 'Izin Pribadi - via Telegram' and o.end_date >= v_today
  ), '[]'::jsonb);
end $$;

create or replace function public.tg_izin_cancel(p_id uuid)
returns text language plpgsql security definer set search_path to 'public','tgreport' as $$
declare
  v_t uuid := tgreport.izin_therapist();
  o record;
begin
  if v_t is null then return '⚠️ Gagal: profil terapis owner tidak ditemukan.'; end if;
  delete from public.therapist_time_off
  where id = p_id and therapist_id = v_t and reason = 'Izin Pribadi - via Telegram'
  returning * into o;
  if not found then return 'ℹ️ Izin itu sudah tidak ada (mungkin sudah dibatalkan).'; end if;
  return '↩️ Izin dibatalkan' || E'\n' ||
    tgreport.dayname(o.start_date) || ', ' || extract(day from o.start_date)::int || ' ' ||
    tgreport.monthname(o.start_date) || ' ' || extract(year from o.start_date)::int || E'\n' ||
    case when o.start_time is null then 'Seharian' else 'Jam: ' || to_char(o.start_time,'HH24.MI') || '-' || to_char(o.end_time,'HH24.MI') end ||
    E'\nJadwal kembali tersedia.';
end $$;
revoke all on function public.tg_izin_list(), public.tg_izin_cancel(uuid) from public, anon, authenticated;
grant execute on function public.tg_izin_list(), public.tg_izin_cancel(uuid) to service_role;
