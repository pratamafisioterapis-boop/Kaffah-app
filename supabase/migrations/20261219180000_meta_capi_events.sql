-- Meta Conversions API: catatan pengiriman per event_id (pencegah dobel dan audit).
--
-- Tidak menyimpan nomor telepon, hash, nama, atau email. Hanya nama event, event_id, dan status.
-- Ditulis dan dibaca service role (fungsi meta-capi-event). Tidak ada akses klien.
-- Trigger otomatis dari tabel booking belum dibuat: menunggu konfirmasi skema appointments (lihat docs/META_CAPI.md).

create table if not exists public.meta_capi_events (
  event_id text primary key,
  event_name text not null check (event_name in ('Lead', 'Schedule')),
  status text not null check (status in ('sent', 'failed')),
  http_status integer,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.meta_capi_events enable row level security;
revoke all on public.meta_capi_events from anon, authenticated;

comment on table public.meta_capi_events is
  'Catatan pengiriman Meta CAPI per event_id. Tanpa data pribadi. Hanya service role.';
