-- Audit keamanan: batasi laju RPC publik pencarian pasien (20 panggilan / 10 menit / IP).
-- Idempoten: RPC yang sudah memanggil rpc_rate_limit() dilewati.
create table if not exists public.rpc_rate_limits (
  key text not null,
  bucket timestamptz not null,
  n int not null default 0,
  primary key (key, bucket)
);
alter table public.rpc_rate_limits enable row level security;
revoke all on public.rpc_rate_limits from public, anon, authenticated;

create or replace function public.rpc_rate_limit(p_name text, p_max int, p_window_seconds int)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_headers json;
  v_ip text;
  v_key text;
  v_bucket timestamptz;
  v_n int;
begin
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::json;
  exception when others then
    v_headers := null;
  end;
  v_ip := coalesce(nullif(trim(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1)), ''),
                   nullif(v_headers->>'cf-connecting-ip', ''), 'unknown');
  v_key := p_name || '|' || v_ip;
  v_bucket := date_bin((p_window_seconds || ' seconds')::interval, now(), timestamptz 'epoch');

  select n into v_n from rpc_rate_limits where key = v_key and bucket = v_bucket;
  if coalesce(v_n, 0) >= p_max then
    raise exception 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' using errcode = 'P0001';
  end if;

  insert into rpc_rate_limits (key, bucket, n) values (v_key, v_bucket, 1)
  on conflict (key, bucket) do update set n = rpc_rate_limits.n + 1;

  if random() < 0.02 then
    delete from rpc_rate_limits where bucket < now() - interval '1 day';
  end if;
end;
$$;
revoke execute on function public.rpc_rate_limit(text, int, int) from public, anon, authenticated;

do $do$
declare
  r record;
  d text;
  nd text;
begin
  for r in
    select p.oid, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('search_patient_for_booking','match_patient_for_new_registration','get_patient_therapist_history_public')
      and p.prosrc !~ 'rpc_rate_limit'
  loop
    d := pg_get_functiondef(r.oid);
    nd := regexp_replace(d, '\mBEGIN\M',
      format('BEGIN PERFORM public.rpc_rate_limit(%L, 20, 600);', r.proname));
    if nd = d then raise exception 'tidak ada perubahan untuk %', r.proname; end if;
    execute nd;
  end loop;
end
$do$;
