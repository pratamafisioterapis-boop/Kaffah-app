-- Dosis exercise hanya dosis sekali pakai (set x repetisi, durasi). Frekuensi per hari/minggu
-- ("2-3 hari/minggu", "3x/hari", "setiap hari", dst.) dihapus dari plan_exercises.dose.
-- Dosis yang isinya hanya frekuensi menjadi kosong (NULL). Aman diulang.
create or replace function pg_temp.strip_freq(d text) returns text language plpgsql as $f$
declare r text := d; prev text; i int := 0;
begin
  r := regexp_replace(r, '^\s*\d+(-\d+)?\s*x\s*/\s*(minggu|hari)\s*,\s*', '', 'i');
  loop
    prev := r; i := i + 1;
    r := regexp_replace(r, ',\s*[^,]*(/\s*(hari|minggu)|hari/minggu|kali sehari|setiap hari)[^,]*$', '', 'i');
    exit when r = prev or i > 4;
  end loop;
  r := regexp_replace(r, ';\s*latihan\s+\d+\s*x\s*/\s*hari\s*$', '', 'i');
  r := regexp_replace(r, '\s*x\s*\d+(-\d+)?\s*hari\s*/\s*minggu\s*$', '', 'i');
  r := regexp_replace(r, '\s*x\s*\d+\s*sesi\s*/\s*hari\s*$', '', 'i');
  r := regexp_replace(r, '\s*x\s*\d+(/\d+)?\s*kali\s*sehari\s*$', '', 'i');
  r := regexp_replace(r, '\s*(x\s*)?\d+(-\d+)?\s*kali\s*/\s*hari\s*$', '', 'i');
  r := regexp_replace(r, '\s*(x\s*)?\d+(-\d+)?\s*x?\s*/\s*(hari|minggu)\s*$', '', 'i');
  r := regexp_replace(r, '\s*/\s*(hari|minggu)\s*$', '', 'i');
  r := regexp_replace(r, '^\s*(setiap hari|beberapa kali/hari)\s*$', '', 'i');
  r := regexp_replace(r, '[,;]\s*$', '');
  return nullif(btrim(r), '');
end $f$;

update public.plan_exercises
set dose = pg_temp.strip_freq(dose)
where dose is not null and pg_temp.strip_freq(dose) is distinct from dose;

-- Satu-satunya dosis mingguan: ambil satu sesi (30 menit x 5 hari/minggu).
update public.plan_exercises set dose = '30 menit' where id = 'GN04' and dose = '150 menit/minggu (mis. 30 menit x 5)';
