-- Dosis exercise memakai satu angka, bukan rentang ("2-3 set x 8-12 repetisi" menjadi "3 set x 10 repetisi").
-- Pilihan angka per rentang ada di tabel pemetaan di bawah (rentang + satuan). Alternatif dengan "atau" dipilih satu.
-- Frekuensi mingguan yang masih tersisa ("x 2/3 kali seminggu") dibuang. Aman diulang (tanpa rentang = tidak berubah).
create or replace function pg_temp.single_dose(d text) returns text language plpgsql as $f$
declare
  r text := d; m text[]; v text; n int := 0;
begin
  -- Bentuk khusus dulu.
  r := regexp_replace(r, '\s*x\s*\d+/\d+\s*kali\s*seminggu\s*$', '', 'i');
  r := regexp_replace(r, '^2-3 set x tahan 15-30 detik atau 8-10 repetisi per sisi$', '3 set x tahan 20 detik per sisi');
  r := regexp_replace(r, '^3 x 30 detik atau 8-10 repetisi per sisi$', '3 x 30 detik per sisi');
  r := regexp_replace(r, '^Tiap 30-45 menit saat bekerja$', 'Tiap 30 menit saat bekerja');
  r := regexp_replace(r, 'x 2/3 set', 'x 3 set');
  -- Rentang umum: satu per satu, per satuan yang mengikuti.
  while r ~ '\d+-\d+' and n < 6 loop
    n := n + 1;
    m := regexp_match(r, '(\d+-\d+)(\s*(menit|detik|set|kali|repetisi|siklus))?');
    v := case
      when m[3] = 'menit' then case m[1]
        when '20-30' then '25' when '10-20' then '15' when '15-30' then '20' when '10-30' then '20'
        when '10-15' then '10' when '15-20' then '15' when '5-15' then '10' when '5-10' then '5'
        when '3-5' then '5' when '1-2' then '2' when '1-3' then '2' end
      when m[3] = 'detik' then case m[1]
        when '2-3' then '3' when '5-10' then '10' when '10-15' then '10' when '15-30' then '20'
        when '20-30' then '30' when '20-40' then '30' when '30-45' then '30' when '30-60' then '45'
        when '8-10' then '10' when '10-30' then '20' end
      else case m[1]
        when '2-3' then '3' when '3-4' then '3' when '3-5' then '3' when '1-3' then '2' when '1-2' then '2'
        when '8-12' then '10' when '8-10' then '10' when '10-12' then '10' when '10-15' then '12'
        when '12-15' then '12' when '6-8' then '8' when '5-10' then '10' end
    end;
    if v is null then v := split_part(m[1], '-', 1); end if;  -- cadangan: batas bawah
    r := regexp_replace(r, '\d+-\d+', v);
  end loop;
  return r;
end $f$;

update public.plan_exercises
set dose = pg_temp.single_dose(dose)
where dose ~ '\d+-\d+|\d+/\d+\s*kali\s*seminggu|\d+/\d+\s*set'
  and pg_temp.single_dose(dose) is distinct from dose;
