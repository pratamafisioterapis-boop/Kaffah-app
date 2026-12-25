-- Link WA pendek untuk balasan DM Instagram: kaffahphysio.id/wa/<kode> membuka wa.me klinik
-- dengan pesan pembuka lengkap. Teks (nama + akun IG pasien) disimpan di sini, bukan di URL.
-- Hanya service role (edge function) yang menulis; publik hanya bisa menukar satu kode lewat RPC.
create table if not exists public.wa_short_links (
  code text primary key check (code ~ '^[A-Za-z0-9]{6,16}$'),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  -- Ikut terhapus bersama percakapan IG (retensi 12 bulan, purge_old_instagram_conversations).
  conversation_id uuid references public.wa_inbox_conversations(id) on delete cascade,
  target_url text not null check (target_url like 'https://wa.me/%'),
  created_at timestamptz not null default now()
);

create index if not exists wa_short_links_conv_idx on public.wa_short_links (conversation_id);

alter table public.wa_short_links enable row level security;
revoke all on public.wa_short_links from anon, authenticated;

create or replace function public.resolve_wa_short_link(p_code text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select target_url from public.wa_short_links
  where code = p_code and target_url like 'https://wa.me/%'
  limit 1
$$;

revoke all on function public.resolve_wa_short_link(text) from public;
grant execute on function public.resolve_wa_short_link(text) to anon, authenticated, service_role;
