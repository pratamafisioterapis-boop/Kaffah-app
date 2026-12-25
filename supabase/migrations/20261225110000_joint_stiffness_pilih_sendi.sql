-- Diagnosa "Joint stiffness" tidak menyebut sendinya. Terapis memilih sendi dan sisi di SOAP (src/lib/sendiKaku.js);
-- latihan dan saran mengikuti sendi itu lewat kunci 'joint stiffness <sendi>'.
alter table public.medical_records add column if not exists diagnosis_region jsonb;
comment on column public.medical_records.diagnosis_region is 'Bagian tubuh untuk diagnosa umum: { "joint stiffness": [{ sendi, sisi: kanan|kiri|keduanya|null }] }';

create temp table sendi_kaku on commit drop as
select * from (values
  ('leher', 'leher', 'M54.2', 'd14', 'a15', 'r13', 'CX03 CX01 CX09', 'CX02 CX08 CX04 CX05', 'CX13 CX10 SH11',
   'Hentikan bila pusing, pandangan ganda, atau gejala lengan bertambah.',
   E'- Gerakkan leher perlahan ke semua arah beberapa kali sehari dalam batas nyaman.\n- Atur layar dan ponsel sejajar mata, serta istirahat setiap 30 menit.\n- Hindari memutar atau menarik leher dengan paksa.',
   'menggerakkan leher ke semua arah serta memutar bahu'),
  ('bahu', 'bahu', 'M25.6', 'd24', 'a14', 'r12', 'SH01 SH17 SH02 SH06', 'SH03 SH04 SH07', 'SH08 SH09 SH05 SH11',
   'Peregangan dalam batas nyeri yang ditoleransi.',
   E'- Gerakkan bahu perlahan setiap hari dalam batas nyaman agar geraknya tidak makin terbatas.\n- Hindari menarik lengan dengan keras atau memaksakan gerakan tiba-tiba.\n- Hindari tidur menindih bahu yang kaku.',
   'mengayun lengan (pendulum) serta merambatkan jari di dinding'),
  ('siku', 'siku', 'M25.6', 'd25', 'a26', 'r24', 'EW15 EW17 GN16', 'EW15 EW06 EW07', 'EW16 SH16 EW05',
   'Jangan memaksa atau menghentak siku; hentikan bila bengkak dan hangat bertambah.',
   E'- Tekuk dan luruskan siku perlahan beberapa kali sehari dalam batas nyaman.\n- Gunakan lengan untuk aktivitas ringan, dan pakai kedua tangan saat mengangkat benda.\n- Hindari menarik atau mendorong siku dengan paksa.',
   'menekuk dan meluruskan siku serta memutar lengan bawah'),
  ('pergelangan-tangan', 'pergelangan tangan', 'M25.6', 'd19', 'a22', 'r19', 'EW17 EW08 EW04', 'EW01 EW02 EW05 EW06', 'EW07 EW05 WR01',
   'Hindari beban tumpu pergelangan dan putaran kuat di fase awal.',
   E'- Gerakkan pergelangan tangan ke semua arah beberapa kali sehari dalam batas nyaman.\n- Istirahat sejenak setiap 30 menit saat mengetik atau memegang ponsel.\n- Hindari menumpu badan dengan telapak tangan selama masih nyeri.',
   'menggerakkan pergelangan tangan ke semua arah'),
  ('jari-tangan', 'jari tangan', 'M25.6', 'd19', 'a22', 'r19', 'EW08 EW20 EW13', 'EW14 EW07 EW17', 'EW07 EW14 EW05',
   'Hindari menggenggam kuat berulang.',
   E'- Buka dan kepalkan tangan perlahan beberapa kali sehari dalam batas nyaman.\n- Gunakan jari untuk aktivitas ringan sehari-hari, misalnya mengancing baju.\n- Hindari menggenggam kuat berulang selama jari masih kaku.',
   'menekuk dan meluruskan jari satu per satu'),
  ('punggung-atas', 'punggung atas', 'M99.0', 'd17', 'a20', 'r17', 'CX16 CX12 CX11', 'CX10 CX09 CX14', 'CX13 SH11',
   'Gerak pelan; hentikan bila nyeri dada atau sesak.',
   E'- Duduk dengan punggung bersandar, dan lakukan peregangan ringan setiap 30–60 menit.\n- Latihan napas dalam membantu mengendurkan otot di sekitar tulang rusuk.\n- Hindari mengangkat beban berat dengan punggung membulat.',
   'latihan napas mengembangkan dada serta meregangkan punggung atas di dinding'),
  ('pinggang', 'pinggang', 'M53.8', 'd21', 'a24', 'r21', 'LB01 LB02 LB03 GN01', 'LB05 LB06 LB08 LB16', 'LB09 LB10 LB14 GN04',
   'Tetap aktif; hentikan bila nyeri menjalar bertambah atau muncul gangguan BAK/BAB.',
   E'- Tetap aktif dan lanjutkan aktivitas ringan sehari-hari sesuai kemampuan.\n- Ubah posisi dan lakukan peregangan ringan setiap 30–60 menit saat duduk atau berdiri lama.\n- Saat mengangkat beban, tekuk lutut dan dekatkan beban ke badan.',
   'menarik lutut ke dada bergantian serta memutar pinggang sambil berbaring'),
  ('panggul', 'panggul', 'M25.6', 'd18', 'a21', 'r23', 'HP01 LB02 GN02', 'LB17 HP06 HP23 HP02', 'LB08 HP13 HP14 GN09',
   'Hindari memaksa putaran panggul di ujung gerak; sesuaikan bila pernah operasi panggul.',
   E'- Tetap aktif dengan jalan ringan dalam batas nyaman.\n- Hindari duduk rendah atau bersila terlalu lama; berdiri dan bergerak setiap 30–45 menit.\n- Hindari memaksakan jongkok dalam selama panggul masih kaku.',
   'menggeser tumit sambil berbaring serta menarik lutut ke dada'),
  ('lutut', 'lutut', 'M25.6', 'd12', 'a13', 'r11', 'KN03 KN01 GN02', 'HP08 LB16 KN04 KN20', 'KN07 KN06 GN09 GN10',
   'Jangan memaksa lutut menekuk; hentikan bila bengkak dan hangat bertambah.',
   E'- Tekuk dan luruskan lutut perlahan beberapa kali sehari dalam batas nyaman.\n- Hindari duduk dengan lutut tertekuk terlalu lama; luruskan setiap 30–45 menit.\n- Hindari jongkok dalam atau berlutut lama selama lutut masih kaku.',
   'menggeser tumit untuk menekuk lutut serta mengencangkan otot paha'),
  ('pergelangan-kaki', 'pergelangan kaki', 'M25.6', 'd09', 'a09', 'r08', 'AK02 AK03 AK20', 'AK20 AK06 AK09', 'AK10 AK11 AK12',
   'Pastikan tumit tetap menempel saat peregangan.',
   E'- Gerakkan pergelangan kaki ke semua arah beberapa kali sehari dalam batas nyaman.\n- Gunakan alas kaki yang menopang dan sesuai ukuran.\n- Naikkan jarak berjalan atau olahraga secara bertahap.',
   'menggerakkan pergelangan kaki ke semua arah serta meregangkan betis'),
  ('jari-kaki', 'jari kaki', 'M25.6', 'd09', 'a09', 'r08', 'AK14 AK13 AK05', 'AK04 AK05 AK06', 'AK12 AK10',
   'Gunakan sepatu dengan ruang jari yang cukup.',
   E'- Gerakkan dan regangkan jari kaki perlahan beberapa kali sehari dalam batas nyaman.\n- Gunakan sepatu dengan ruang jari yang cukup, dan hindari hak tinggi.\n- Naikkan jarak berjalan atau olahraga secara bertahap.',
   'meregangkan ibu jari kaki serta merenggangkan jari-jari kaki')
) as t(id, nama, icd10, do_list, avoid_list, red_list, p1, p2, p3, caution, saran, latihan);

insert into public.diagnosis_education (diagnosis_key, display_name, service, icd10, what, cause, recovery, do_list, avoid_list, red_list, advice)
select 'joint stiffness ' || id, 'Kaku sendi ' || nama, 'Musculoskeletal Treatment', icd10,
  'Gerak ' || nama || ' terbatas dan terasa kaku.',
  case when id in ('leher', 'punggung-atas', 'pinggang')
    then 'Kurang bergerak, posisi yang sama terlalu lama, ketegangan otot, atau pengapuran sendi.'
    else 'Setelah cedera, operasi, atau lama tidak digerakkan, atau karena pengapuran sendi.' end,
  'Membaik bertahap dengan latihan gerak dan peregangan yang teratur.',
  do_list, avoid_list, red_list,
  saran || E'\n- Lakukan latihan di rumah secara rutin sesuai arahan terapis, misalnya ' || latihan || '.'
    || E'\n- Kompres hangat selama 10–15 menit sebelum latihan apabila terasa kaku, dan kompres dingin apabila nyeri meningkat setelah aktivitas.'
    || case when id = 'pinggang'
      then E'\n- Informasikan kepada terapis apabila keluhan terasa bertambah, atau muncul kesemutan, kelemahan pada tungkai, maupun gangguan buang air kecil dan besar.'
      else E'\n- Informasikan kepada terapis apabila keluhan terasa bertambah atau muncul keluhan baru, agar program dapat disesuaikan.' end
from sendi_kaku
on conflict (diagnosis_key) do nothing;

insert into public.diagnosis_exercise_plans (diagnosis_key, display_name, service, icd10, phase1, phase2, phase3, caution)
select 'joint stiffness ' || id, 'Kaku sendi ' || nama, 'Musculoskeletal Treatment', icd10,
  string_to_array(p1, ' '), string_to_array(p2, ' '), string_to_array(p3, ' '), caution
from sendi_kaku
on conflict (diagnosis_key) do nothing;

notify pgrst, 'reload schema';
