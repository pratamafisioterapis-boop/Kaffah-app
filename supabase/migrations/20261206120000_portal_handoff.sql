-- Serah-terima sesi portal ke aplikasi terpasang (PWA). Di iPhone, aplikasi di layar utama tidak berbagi
-- penyimpanan dengan Safari, jadi pasien yang sudah memasukkan tanggal lahir di Safari harus mengulang di
-- aplikasi. Kode serah-terima sekali pakai (berlaku 3 hari, terikat satu tautan) dimasukkan ke start_url
-- manifest; saat aplikasi pertama dibuka, kode ditukar menjadi sesi baru tanpa tanggal lahir.
-- Setelah itu sesi tersimpan di aplikasi seperti biasa (tidak kedaluwarsa kecuali dinonaktifkan klinik).

create table if not exists public.patient_portal_handoffs (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.patient_portal_links(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.patient_portal_handoffs enable row level security;
revoke all on public.patient_portal_handoffs from public, anon, authenticated;

create or replace function public.portal_issue_handoff(p_session text)
returns text language plpgsql security definer set search_path = public, extensions as $fn$
declare s record; v_code text;
begin
  select * into s from public.portal_resolve_session(p_session);
  delete from public.patient_portal_handoffs where link_id = s.link_id and (used_at is not null or expires_at <= now());
  -- paling banyak 5 kode aktif per tautan: buang yang tertua
  delete from public.patient_portal_handoffs where id in (
    select id from public.patient_portal_handoffs where link_id = s.link_id order by created_at desc offset 4);
  v_code := public.portal_new_token();
  insert into public.patient_portal_handoffs (link_id, code_hash, expires_at)
    values (s.link_id, public.portal_hash(v_code), now() + interval '3 days');
  return v_code;
end
$fn$;

create or replace function public.portal_redeem_handoff(p_token text, p_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $fn$
declare v_link public.patient_portal_links%rowtype; v_h public.patient_portal_handoffs%rowtype; v_session text; v_name text;
begin
  select * into v_link from public.patient_portal_links where token_hash = public.portal_hash(p_token);
  if not found or v_link.status <> 'active' or not public.portal_clinic_enabled(v_link.clinic_id)
     or (v_link.expires_at is not null and v_link.expires_at <= now()) then
    return jsonb_build_object('ok', false);
  end if;
  select * into v_h from public.patient_portal_handoffs
    where code_hash = public.portal_hash(p_code) and link_id = v_link.id and used_at is null and expires_at > now()
    for update;
  if not found then return jsonb_build_object('ok', false); end if;
  update public.patient_portal_handoffs set used_at = now() where id = v_h.id;
  v_session := public.portal_new_token();
  insert into public.patient_portal_sessions (link_id, session_hash, expires_at)
    values (v_link.id, public.portal_hash(v_session), null);
  update public.patient_portal_sessions set revoked_at = now()
    where link_id = v_link.id and revoked_at is null
      and id not in (select id from public.patient_portal_sessions
                     where link_id = v_link.id and revoked_at is null order by created_at desc limit 10);
  select coalesce(nullif(nickname, ''), split_part(full_name, ' ', 1)) into v_name from public.patients where id = v_link.patient_id;
  return jsonb_build_object('ok', true, 'session', v_session, 'first_name', v_name);
end
$fn$;

revoke all on function public.portal_issue_handoff(text), public.portal_redeem_handoff(text, text) from public;
grant execute on function public.portal_issue_handoff(text), public.portal_redeem_handoff(text, text) to anon, authenticated;
