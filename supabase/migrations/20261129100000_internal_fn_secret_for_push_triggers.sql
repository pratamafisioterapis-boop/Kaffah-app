-- Audit keamanan: trigger/cron DB memanggil edge function send-push-notification &
-- send-therapist-notifications dengan header x-internal-secret (nilai di tabel internal_secrets,
-- hanya terbaca service role). Fungsi edge menolak panggilan tanpa secret atau sesi login valid.
-- (Sudah diterapkan ke produksi via MCP.)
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
returns jsonb language sql stable security definer set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'Content-Type', 'application/json',
    'x-internal-secret', (select value from public.internal_secrets where name = 'edge_internal')
  )
$$;
revoke execute on function public.internal_fn_headers() from public, anon, authenticated;

-- Fungsi trigger yang memanggil edge function dipatch (header literal -> internal_fn_headers()),
-- dan yang masih SECURITY INVOKER dijadikan SECURITY DEFINER agar bisa membaca secret.
-- Lihat definisi terkini di database; patch dilakukan lewat DO block saat migrasi ini diterapkan.
