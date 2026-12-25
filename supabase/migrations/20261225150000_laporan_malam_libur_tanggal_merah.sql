-- Laporan malam Telegram: libur tanggal merah ditulis "libur tanggal merah", bukan "izin".
-- Baris libur nasional disimpan sebagai leave_type 'other', jadi dibedakan lewat reason.
-- 'other' lain (tukar jadwal, organisasi, event) tetap "izin". Aman dijalankan ulang.
create or replace function tgreport.leave_kind(p_type text, p_reason text)
returns text language sql immutable as $f$
  select case when p_type = 'other' and p_reason ~* '(libur nasional|tanggal merah)'
              then 'holiday' else p_type end
$f$;

create or replace function tgreport.leave_label(p_type text)
returns text language sql immutable as $f$
  select case p_type
           when 'weekly_off' then 'libur'
           when 'holiday' then 'libur tanggal merah'
           when 'sick' then 'sakit'
           when 'annual' then 'cuti'
           else 'izin' end
$f$;

do $do$
declare s text; o text;
begin
  o := pg_get_functiondef('tgreport.ther_rows(date)'::regprocedure);
  if position('leave_kind' in o) = 0 then
    s := replace(o, '(select o.leave_type from', '(select tgreport.leave_kind(o.leave_type, o.reason) from');
    if s = o then raise exception 'ther_rows tidak cocok'; end if;
    execute s;
  end if;
  o := pg_get_functiondef('tgreport.build_nightly_report(date)'::regprocedure);
  if position('leave_kind' in o) = 0 then
    s := replace(o, 'leave_label(t.leave_type)', 'leave_label(tgreport.leave_kind(t.leave_type, t.reason))');
    if s = o then raise exception 'build_nightly_report tidak cocok'; end if;
    execute s;
  end if;
end $do$;
