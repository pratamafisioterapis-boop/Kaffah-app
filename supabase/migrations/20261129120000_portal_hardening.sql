-- Audit keamanan portal pasien. Idempoten.

-- 1) Token tidak boleh terbaca lewat select biasa. Staf memakai RPC portal_get_link_token (SECURITY DEFINER,
--    sudah memeriksa role & klinik). Hak select diberikan per kolom, tanpa token_hash/token_plain.
revoke select on public.patient_portal_links from authenticated;
grant select (id, clinic_id, patient_id, status, failed_attempts, locked_at, expires_at,
              last_opened_at, sent_via, sent_at, created_by, created_at)
  on public.patient_portal_links to authenticated;

-- 2) Masa berlaku: sesi 90 hari, tautan baru 180 hari (bila p_valid_days tidak diberikan).
do $do$
declare r record; d text; nd text;
begin
  select p.oid into r from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'portal_verify'
     and pg_get_functiondef(p.oid) !~ 'interval ''90 days''';
  if found then
    d := pg_get_functiondef(r.oid);
    nd := regexp_replace(d, 'portal_hash\(v_session\),\s*null\)', 'portal_hash(v_session), now() + interval ''90 days'')');
    if nd = d then raise exception 'portal_verify: pola tidak ditemukan'; end if;
    execute nd;
  end if;

  select p.oid into r from pg_proc p
   where p.pronamespace = 'public'::regnamespace and p.proname = 'portal_create_link'
     and pg_get_functiondef(p.oid) !~ 'coalesce\(p_valid_days, 180\)';
  if found then
    d := pg_get_functiondef(r.oid);
    nd := regexp_replace(d,
      'case\s+when\s+p_valid_days\s+is\s+null\s+then\s+null\s+else\s+now\(\)\s*\+\s*make_interval\(days\s*=>\s*greatest\(1,\s*p_valid_days\)\)\s+end',
      'now() + make_interval(days => greatest(1, coalesce(p_valid_days, 180)))');
    if nd = d then raise exception 'portal_create_link: pola tidak ditemukan'; end if;
    execute nd;
  end if;
end
$do$;

-- Sesi & tautan aktif yang sudah ada (tanpa batas) diberi masa berlaku.
update public.patient_portal_sessions
   set expires_at = now() + interval '90 days'
 where expires_at is null and revoked_at is null;
update public.patient_portal_links
   set expires_at = now() + interval '180 days'
 where expires_at is null and status = 'active';

-- 3) Pesan pasien masuk lewat RPC portal_send_message; staf lewat policy portal_messages_staff_send.
drop policy if exists "portal_messages_patient_same_clinic" on public.patient_portal_messages;
