-- Sambungan Google khusus halaman Jasa fisioterapi (spreadsheet utama), per akun
-- Konversi Dokter. Terpisah dari Google Drive/Kontak klinik.
-- RLS aktif tanpa policy: hanya edge function (service role) yang bisa membaca token.
create table if not exists public.jasa_google (
  user_id uuid primary key references auth.users(id) on delete cascade,
  refresh_token text not null,
  email text,
  connected_at timestamptz not null default now()
);
create table if not exists public.jasa_google_state (
  state text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kembali text not null,
  created_at timestamptz not null default now()
);
alter table public.jasa_google enable row level security;
alter table public.jasa_google_state enable row level security;
revoke all on public.jasa_google, public.jasa_google_state from anon, authenticated;
