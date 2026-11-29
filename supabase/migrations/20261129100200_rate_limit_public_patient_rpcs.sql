-- Audit keamanan: batasi laju RPC publik pencarian pasien (20 panggilan / 10 menit / IP).
-- Tabel rpc_rate_limits + fungsi rpc_rate_limit(); tiga RPC dipatch memanggil rpc_rate_limit() di awal.
-- (Sudah diterapkan ke produksi via MCP; definisi lengkap ada di database.)
create table if not exists public.rpc_rate_limits (
  key text not null, bucket timestamptz not null, n int not null default 0,
  primary key (key, bucket)
);
alter table public.rpc_rate_limits enable row level security;
revoke all on public.rpc_rate_limits from public, anon, authenticated;
