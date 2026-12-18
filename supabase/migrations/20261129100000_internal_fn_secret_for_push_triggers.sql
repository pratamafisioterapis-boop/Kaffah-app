-- Audit keamanan: trigger/cron DB memanggil edge function send-push-notification &
-- send-therapist-notifications dengan header x-internal-secret (nilai di tabel internal_secrets,
-- hanya terbaca service role). Fungsi edge menolak panggilan tanpa secret atau sesi login valid.
-- Idempoten: aman dijalankan ulang di database yang sudah dipatch.
create table if not exists public.internal_secrets (
  name text primary key,
  value text not null,
  created_at timestamptz not null default now()
);
alter table public.internal_secrets enable row level security;
revoke all on public.internal_secrets from public, anon, authenticated;

insert into public.internal_secrets (name, value)
values ('edge_internal', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (name) do nothing;

create or replace function public.internal_fn_headers()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'Content-Type', 'application/json',
    'x-internal-secret', (select value from public.internal_secrets where name = 'edge_internal')
  )
$$;
revoke execute on function public.internal_fn_headers() from public, anon, authenticated;

-- Patch semua fungsi trigger yang memanggil edge function tsb: header literal -> internal_fn_headers().
-- Fungsi SECURITY INVOKER dijadikan SECURITY DEFINER agar bisa membaca secret (tidak memakai auth.uid()).
do $do$
declare
  r record;
  d text;
  nd text;
begin
  for r in
    select p.oid, p.proname, p.prosecdef
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname <> 'internal_fn_headers'
      and p.prosrc ~ 'functions/v1/(send-push-notification|send-therapist-notifications)'
      and p.prosrc !~ 'internal_fn_headers'
  loop
    d := pg_get_functiondef(r.oid);
    nd := replace(d, '''{"Content-Type": "application/json"}''::jsonb', 'public.internal_fn_headers()');
    nd := regexp_replace(nd, 'headers := jsonb_build_object\(\s*''Content-Type'',\s*''application/json''\s*\)', 'headers := public.internal_fn_headers()', 'g');
    if nd = d then
      raise exception 'tidak ada perubahan untuk %', r.proname;
    end if;
    execute nd;
    if not r.prosecdef then
      execute format('alter function public.%I(%s) security definer set search_path = public, pg_temp',
                     r.proname, pg_get_function_identity_arguments(r.oid));
    end if;
  end loop;
end
$do$;

-- Cron malam notifikasi terapis.
do $do$
declare j record;
begin
  for j in select jobid, command from cron.job
           where jobname = 'therapist-nightly-notifications'
             and command !~ 'internal_fn_headers'
  loop
    perform cron.alter_job(
      j.jobid,
      command := replace(j.command, '''{"Content-Type": "application/json"}''::jsonb', 'public.internal_fn_headers()')
    );
  end loop;
end
$do$;
