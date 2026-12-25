-- Kunci sementara untuk Edge Function exercise-media-kecil. Hanya sidik SHA-256 yang disimpan; hapus barisnya untuk mencabut.
-- Membuat kunci: insert into media_kecil_kunci values (encode(sha256('<acak minimal 32 karakter>'), 'hex'), now() + interval '6 hours');
create table if not exists public.media_kecil_kunci (
  sidik text primary key,
  berlaku_sampai timestamptz not null
);
alter table public.media_kecil_kunci enable row level security;
revoke all on public.media_kecil_kunci from public, anon, authenticated;
grant select on public.media_kecil_kunci to service_role;
