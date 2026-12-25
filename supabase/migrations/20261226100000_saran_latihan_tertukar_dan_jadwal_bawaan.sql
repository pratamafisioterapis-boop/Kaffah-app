-- 1) Saran latihan per diagnosa: isi beberapa kode latihan pernah diganti (Okt 2026) tanpa menyesuaikan rencana diagnosanya.
--    CX01 chin tuck -> shoulder roll, SH08 ER dengan band -> isometrik ER, KN06 step-down -> step-up + jinjit,
--    HP11 abduksi hip -> fleksi hip, SH09 endorotasi siku 90 derajat -> adduksi lengan lurus, CX08 isometrik leher 4 arah -> hanya arah depan.
--    Rencana diarahkan ke latihan yang dimaksud semula. (AK01 sudah: 20261225140000.) Aman diulang.
create or replace function pg_temp.betulkan(p text[]) returns text[] language sql immutable as $f$
  with ganti as (
    select u.o, g.k, case u.id
      when 'CX01' then 'RO01' when 'SH08' then 'BA01' when 'KN06' then 'SX18' when 'HP11' then 'CW01' when 'SH09' then 'RT01'
      when 'CX08' then (array['CX08', 'IM01', 'IT01'])[g.k] else u.id end as id
    from unnest(p) with ordinality u(id, o)
    cross join lateral generate_series(1, case when u.id = 'CX08' then 3 else 1 end) g(k)
  ), unik as (select id, min(o * 10 + k) as urut from ganti group by id)
  select coalesce(array_agg(id order by urut), '{}') from unik
$f$;

update public.diagnosis_exercise_plans set
  phase1 = pg_temp.betulkan(phase1), phase2 = pg_temp.betulkan(phase2),
  phase3 = pg_temp.betulkan(phase3), phase4 = case when phase4 is null then null else pg_temp.betulkan(phase4) end
where (phase1 || phase2 || phase3 || coalesce(phase4, '{}')) && array['CX01', 'SH08', 'KN06', 'HP11', 'SH09', 'CX08'];

-- Otot target mengikuti isi latihan yang sekarang, supaya filter otot tidak menawarkan latihan yang salah.
update public.plan_exercises e set muscles_primary = v.otot
from (values
  ('CX01', array['Upper trapezius']), ('HP11', array['Hip flexor']), ('BW01', array['Hip flexor', 'Quadriceps']),
  ('RO01', array['Deep neck flexor']), ('BA01', array['Rotator cuff']), ('RT01', array['Rotator cuff']), ('SH08', array['Pectoralis']), ('SH09', array['Pectoralis']), ('CW01', array['Gluteus medius']), ('CY01', array['Gluteus medius'])
) v(id, otot) where e.id = v.id;
update public.plan_exercises set muscles_secondary = '{}' where id = 'BW01';

-- 2) Jadwal bawaan per latihan. Dosis sengaja hanya untuk sekali latihan (20261207130000), tetapi frekuensinya ikut hilang.
--    Bentuk sama dengan plan_data.exFreq (src/lib/exerciseFreq.js). NULL = setiap hari, 1x.
--    Hanya diisikan ke resep saat terapis memilih latihan; resep yang sudah ada tidak berubah.
--    Rentang memakai angka yang sama dengan 20261207140000 (2-3 -> 3, 3-5 -> 3, 1-2 -> 2, 3-4 -> 3).
alter table public.plan_exercises add column if not exists default_freq jsonb;
comment on column public.plan_exercises.default_freq is 'Jadwal bawaan {week:1..7, day:1..6}; NULL = setiap hari 1x. Disalin ke plan_data.exFreq saat latihan dipilih.';

update public.plan_exercises e set default_freq = jsonb_build_object('week', v.w, 'day', v.d)
from (values
  (7, 2, 'AK07 CX02 CX10 CX15 EW03 EW10 EW11 GN14 LB01 LB02 LB03 LB18 LY01 NR01 NR06 NR10 PD06 PF07 PO01 RH01 FO01 SH08 IE01 IL01 IM01 IS01 IT01 CX08'),
  (7, 3, 'AK02 AK04 AS02 BN01 CX01 CX03 CX09 CX16 EW09 EW15 EW17 FC01 FC02 GN10 GN16 GR07 HP01 KN01 LB04 LB07 LY02 NR20 NR25 PD01 PD02 PD05 PF01 PF04 PF12 RS01 RS02 RS03 RS04 RS11 SH01 SH07 SH17 VS01 VS02 VS03 VS07 RO01 CN01 II01 PL01'),
  (7, 4, 'EW08'), (7, 6, 'FC03'),
  (3, 1, 'AK15 GN01 GN02 GN03 GN05 GN08 GN11 GR01 GR05 HM03 NR18 OS01 RH02 RS09 RS10 VS08 KN17 KN08 SH09'),
  (4, 1, 'NR15'), (5, 1, 'GN04 PO05'), (5, 2, 'RS08')
) v(w, d, kode) where e.clinic_id is null and e.id = any(string_to_array(v.kode, ' '));

-- Pustaka tambahan (dari teks SOAP sebelum Des 2026) dibuat dengan dosis seragam: penguatan "2-3 hari/minggu", mobilitas "2-3 kali/hari".
update public.plan_exercises set default_freq = '{"week":3,"day":1}'
where clinic_id is null and default_freq is null and dose = '3 set x 10 repetisi' and grp in ('Penguatan', 'Penguatan fungsional', 'Plyometric')
  and id not in ('FE01', 'OV01', 'HT01', 'DO01'); -- gerak dengan tongkat, ayunan, clearance: bukan beban, tetap harian
update public.plan_exercises set default_freq = '{"week":7,"day":3}'
where clinic_id is null and default_freq is null and dose = '10 repetisi x 3 set' and grp in ('Mobilitas', 'Mobilitas arah');

update public.plan_exercises set dose = '3 x 10' where id = 'AK15' and dose = '3 x 10, tiap 2 hari';

-- 3) Nama disamakan dengan gerakan di video dan gambarnya (dicek satu per satu, Des 2026). Kode, video, dan gambar tidak berubah.
update public.plan_exercises e set name = v.nama
from (values
  ('SH08', 'Isometric shoulder adduction with towel'),
  ('SH09', 'Shoulder adduction with band (straight arm)'),
  ('RA01', 'Active shoulder adduction-abduction (straight arm)'),
  ('PA01', 'Wrist radial deviation with band'),
  ('PR01', 'Wrist ulnar deviation with band'),
  ('WI01', 'Reverse wrist curl with dumbbell'),
  ('KT01', 'Supine trunk rotation (knees side to side)'),
  ('PS01', 'Shoulder abduction with towel behind back'),
  ('DM01', 'Supine active ankle ROM'),
  ('AK01', 'Long sitting straight leg raise'),
  ('BD01', 'Glute bridge walkout')
) v(id, nama) where e.id = v.id;

update public.plan_exercises e set how_to = v.cara
from (values
  ('PA01', 'Duduk, lengan bawah bertumpu di meja, telapak menghadap ke bawah, tangan menggenggam band yang ditarik dari sisi kelingking. Gerakkan tangan ke arah ibu jari melawan band, kembali pelan. Lengan bawah tetap diam.'),
  ('PR01', 'Duduk, lengan bawah bertumpu di meja, telapak menghadap ke bawah, tangan menggenggam band. Tangan lain menahan ujung band dari sisi ibu jari. Gerakkan tangan ke arah kelingking melawan band, kembali pelan. Lengan bawah tetap diam.'),
  ('IE01', 'Duduk tegak, wajah ke depan. Letakkan telapak tangan di pelipis. Coba menoleh ke arah tangan itu dan tahan dengan tangan, sehingga kepala tidak bergerak. Tahan 5-10 detik, lepaskan. Ulangi di sisi lain.')
) v(id, cara) where e.id = v.id;
update public.plan_exercises set caution = 'Siku tetap lurus; gerakan tanpa nyeri tajam.' where id = 'RA01';

-- Peregangan yang mengenai kedua sisi sekaligus tidak memakai "per sisi".
update public.plan_exercises set dose = '2 x 30 detik'
where dose = '2 x 30 detik per sisi' and id in ('SP01', 'AE01', 'AF01', 'BM01', 'BU01', 'KE01', 'SG01', 'SK01', 'SO01', 'SR01');
update public.plan_exercises set dose = '10 kali per sisi' where id = 'KT01' and dose = '2 x 30 detik per sisi';
update public.plan_exercises set dose = '3 set x tahan 20 detik' where id = 'PG01' and dose = '3 set x tahan 20 detik per sisi';
update public.plan_exercises set dose = '5 repetisi x tahan 10 detik' where id = 'LI01' and dose = '5 repetisi x tahan 10 detik per arah';
update public.plan_exercises set dose = '10 repetisi x tahan 10 detik per sisi' where id = 'SH08' and dose = '10 repetisi x tahan 10 detik per arah';
