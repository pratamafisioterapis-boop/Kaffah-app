-- Pemantauan error sistem untuk super admin.
-- Error dari browser (render, JS, promise, panggilan API) dicatat lewat RPC log_app_error,
-- dikelompokkan per sidik jari (fingerprint) supaya error yang sama tidak membanjiri tabel.
create table if not exists public.app_error_logs (
  id bigint generated always as identity primary key,
  fingerprint text not null unique,
  source text not null default 'js',
  message text not null,
  stack text,
  path text,
  user_agent text,
  app_version text,
  last_user_id uuid,
  last_clinic_id uuid,
  last_role text,
  occurrences int not null default 1,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  resolved boolean not null default false,
  resolved_at timestamptz,
  note text
);
create index if not exists app_error_logs_last_seen_idx on public.app_error_logs (resolved, last_seen_at desc);

alter table public.app_error_logs enable row level security;
revoke all on public.app_error_logs from public, anon, authenticated;
grant select, update, delete on public.app_error_logs to authenticated;

drop policy if exists app_error_logs_super_admin_all on public.app_error_logs;
create policy app_error_logs_super_admin_all on public.app_error_logs
  for all to authenticated
  using ((select get_my_role()) = 'super_admin')
  with check ((select get_my_role()) = 'super_admin');

create or replace function public.log_app_error(
  p_fingerprint text,
  p_source text,
  p_message text,
  p_stack text default null,
  p_path text default null,
  p_user_agent text default null,
  p_app_version text default null
) returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_role text;
  v_clinic uuid;
begin
  perform rpc_rate_limit('log_app_error', 30, 600);
  if coalesce(p_fingerprint, '') = '' or coalesce(p_message, '') = '' then
    return;
  end if;
  if v_uid is not null then
    begin
      v_role := get_my_role();
      v_clinic := get_my_clinic_id();
    exception when others then
      v_role := null; v_clinic := null;
    end;
  end if;

  insert into app_error_logs (fingerprint, source, message, stack, path, user_agent, app_version,
                              last_user_id, last_clinic_id, last_role)
  values (left(p_fingerprint, 64), left(coalesce(p_source, 'js'), 20), left(p_message, 1000),
          left(p_stack, 4000), left(p_path, 300), left(p_user_agent, 300), left(p_app_version, 40),
          v_uid, v_clinic, v_role)
  on conflict (fingerprint) do update set
    occurrences = app_error_logs.occurrences + 1,
    last_seen_at = now(),
    path = excluded.path,
    user_agent = excluded.user_agent,
    app_version = excluded.app_version,
    last_user_id = excluded.last_user_id,
    last_clinic_id = excluded.last_clinic_id,
    last_role = excluded.last_role,
    -- error yang sudah ditandai selesai lalu muncul lagi dibuka kembali
    resolved = false,
    resolved_at = null;
end;
$$;
grant execute on function public.log_app_error(text, text, text, text, text, text, text) to anon, authenticated;
