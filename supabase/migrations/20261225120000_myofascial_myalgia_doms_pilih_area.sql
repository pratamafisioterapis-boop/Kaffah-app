-- Myofascial pain syndrome, Myalgia, dan DOMS tidak menyebut lokasinya. Terapis memilih area otot di SOAP
-- (src/lib/bagianDiagnosa.js); latihan dan saran mengikuti area itu lewat kunci '<diagnosa> <area>'.
create temp table area_otot on commit drop as
select * from (values
  ('leher-pundak', 'leher/pundak', 'd14', 'a15', 'r13', 'CX03 CX04 CX05 CX06', 'CX01 CX09 CX02', 'CX13 SH11 GN05',
   'Hentikan bila pusing, pandangan ganda, atau gejala lengan bertambah.',
   E'- Atur layar dan ponsel sejajar mata, serta istirahat setiap 30 menit.\n- Hindari membawa tas berat pada satu bahu.',
   'meregangkan otot pundak serta memutar bahu', ''),
  ('bahu', 'bahu', 'd13', 'a14', 'r12', 'SH01 SH04 SH07', 'SH06 SH02 SH08', 'SH09 SH10 SH11',
   'Latihan dalam batas nyeri ringan; hindari sentakan.',
   E'- Gerakkan bahu ringan setiap hari dalam batas nyaman.\n- Hindari mengangkat beban berat di atas kepala dan tidur menindih bahu yang nyeri.',
   'mengayun lengan (pendulum) serta meregangkan bahu belakang', ''),
  ('lengan-atas', 'lengan atas', 'd04', 'a05', 'r04', 'EW15 SI01', 'SH16 EW07', 'BC01 BE01 EW16',
   'Tambah beban bertahap; hentikan bila nyeri tajam.',
   E'- Dekatkan beban ke badan dan pakai kedua tangan saat mengangkat benda.\n- Istirahatkan lengan secara bergantian dari gerakan yang memicu nyeri.',
   'menekuk dan meluruskan siku serta meregangkan lengan atas belakang', ''),
  ('lengan-bawah', 'lengan bawah', 'd19', 'a22', 'r19', 'EW01 EW02 EW17', 'EW04 EW07 EW08', 'EW05 EW06 EW03',
   'Hindari menggenggam kuat berulang di fase awal.',
   E'- Istirahat sejenak setiap 30 menit saat mengetik atau memegang ponsel.\n- Hindari menggenggam atau memutar kuat secara berulang.',
   'meregangkan otot lengan bawah serta menggerakkan pergelangan tangan', ''),
  ('dada', 'dada', 'd17', 'a20', 'r17', 'CX14 CX16 SH07', 'CX09 CX12', 'SH12 SH13 SH11',
   'Hentikan bila nyeri dada disertai sesak atau keringat dingin, lalu segera rujuk.',
   E'- Duduk tegak dengan punggung bersandar, dan hindari membungkuk lama.\n- Hindari mendorong atau mengangkat beban berat selama masih nyeri.',
   'meregangkan dada di kusen pintu serta latihan napas mengembangkan dada',
   E'\n- Segera ke IGD apabila nyeri dada disertai sesak napas, keringat dingin, atau menjalar ke lengan dan rahang.'),
  ('punggung-atas', 'punggung atas', 'd17', 'a20', 'r17', 'CX11 CX16 AE01', 'CX10 CX09 CX12', 'CX13 SH11 SH14',
   'Gerak pelan; hentikan bila nyeri dada atau sesak.',
   E'- Duduk dengan punggung bersandar, dan lakukan peregangan ringan setiap 30–60 menit.\n- Hindari mengangkat beban berat dengan punggung membulat.',
   'memutar punggung atas sambil berbaring miring serta meregangkan punggung atas', ''),
  ('punggung-bawah', 'punggung bawah', 'd21', 'a24', 'r21', 'LB02 LB03 LB06', 'LB05 LB01 LB08', 'LB09 LB10 LB14',
   'Tetap aktif; hentikan bila nyeri menjalar bertambah atau muncul gangguan BAK/BAB.',
   E'- Ubah posisi dan lakukan peregangan ringan setiap 30–60 menit saat duduk atau berdiri lama.\n- Saat mengangkat beban, tekuk lutut dan dekatkan beban ke badan.',
   'menarik lutut ke dada bergantian serta memutar pinggang sambil berbaring',
   E'\n- Segera ke dokter apabila muncul kelemahan tungkai atau gangguan buang air kecil dan besar.'),
  ('bokong', 'bokong', 'd18', 'a21', 'r18', 'LB15 LB02 DU01', 'HP02 LB08 HP23', 'HP03 HP12 HP14',
   'Hentikan bila kesemutan atau nyeri menjalar ke tungkai bertambah.',
   E'- Hindari duduk terlalu lama; berdiri dan berjalan sebentar setiap 30–45 menit.\n- Hindari duduk bersila, menyilangkan kaki, atau menaruh dompet di saku belakang.',
   'meregangkan bokong dengan posisi angka 4 serta menarik lutut ke dada', ''),
  ('paha-depan', 'paha depan', 'd04', 'a05', 'r04', 'HP08 LB17 GN02', 'KN01 HP17 KN04', 'KN05 HP14 HP13',
   'Hindari jongkok dalam dan lompatan selama masih nyeri.',
   E'- Hindari jongkok dalam, melompat, atau turun tangga berulang selama masih nyeri.\n- Naikkan jarak dan kecepatan olahraga secara bertahap.',
   'meregangkan paha depan sambil berdiri', ''),
  ('paha-belakang', 'paha belakang', 'd04', 'a05', 'r04', 'LB16 EE01 GN02', 'LB08 KN08 SX07', 'HP18 AN01',
   'Hindari peregangan paksa dan lari cepat selama masih nyeri.',
   E'- Hindari lari cepat, tendangan, atau peregangan paksa selama masih nyeri.\n- Hindari duduk terlalu lama; luruskan kaki setiap 30–45 menit.',
   'meregangkan paha belakang sambil berbaring atau duduk', ''),
  ('paha-dalam', 'paha dalam', 'd04', 'a05', 'r04', 'HP06 KE01 GN02', 'HP09 SX04', 'CG01 HP14',
   'Hindari gerakan menyamping yang cepat selama masih nyeri.',
   E'- Hindari langkah menyamping yang lebar, tendangan, atau ganti arah mendadak selama masih nyeri.\n- Naikkan olahraga secara bertahap.',
   'meregangkan paha dalam dengan posisi kupu-kupu', ''),
  ('betis', 'betis', 'd09', 'a09', 'r08', 'AK03 AK02 GN02', 'AK20 AK06', 'DL01 AK12 AK10',
   'Betis bengkak, merah, dan hangat: tunda latihan dan pijat, rujuk untuk memastikan bukan bekuan darah.',
   E'- Gunakan alas kaki yang menopang dan sesuai ukuran.\n- Naikkan jarak berjalan atau lari secara bertahap.',
   'meregangkan betis di dinding serta menggerakkan pergelangan kaki',
   E'\n- Segera ke dokter apabila betis bengkak, merah, dan hangat, atau muncul sesak napas mendadak.'),
  ('telapak-kaki', 'telapak kaki', 'd09', 'a09', 'r08', 'AK04 FO01 AK14', 'AK05 AK13', 'AK15 AK06',
   'Hindari berjalan tanpa alas kaki di permukaan keras selama masih nyeri.',
   E'- Gunakan alas kaki yang empuk dan menopang, serta hindari berjalan tanpa alas kaki di lantai keras.\n- Hindari berdiri terlalu lama; istirahatkan kaki secara berkala.',
   'meregangkan telapak kaki serta menggulirkan bola di bawah telapak kaki', '')
) as t(id, nama, do_list, avoid_list, red_list, p1, p2, p3, caution, saran, latihan, bahaya);

insert into public.diagnosis_education (diagnosis_key, display_name, service, icd10, what, cause, recovery, do_list, avoid_list, red_list, advice)
select e.diagnosis_key || ' ' || a.id, e.display_name || ' ' || a.nama, e.service, e.icd10,
  case e.diagnosis_key when 'doms' then 'Nyeri otot ' || a.nama || ' yang muncul 1-3 hari setelah latihan berat atau gerakan baru.'
    else 'Nyeri dan titik tegang pada otot ' || a.nama || '.' end,
  e.cause, e.recovery, a.do_list, a.avoid_list, a.red_list,
  case e.diagnosis_key
    when 'doms' then E'- Tetap bergerak ringan, dan tunda latihan berat pada area yang nyeri sampai nyerinya mereda.\n'
    else E'- Tetap beraktivitas ringan, dan hindari mendiamkan area yang nyeri terlalu lama.\n' end
    || a.saran || E'\n- Lakukan latihan di rumah secara rutin sesuai arahan terapis, misalnya ' || a.latihan || '.'
    || E'\n- Kompres hangat selama 10–15 menit pada otot yang tegang, dan kompres dingin apabila nyeri meningkat setelah aktivitas.'
    || a.bahaya
    || case when e.diagnosis_key = 'doms' then E'\n- Segera ke dokter apabila urin berwarna gelap seperti teh atau badan terasa sangat lemah setelah latihan berat.' else '' end
    || E'\n- Informasikan kepada terapis apabila keluhan terasa bertambah atau muncul keluhan baru, agar program dapat disesuaikan.'
from public.diagnosis_education e cross join area_otot a
where e.diagnosis_key in ('myofascial pain syndrome', 'myalgia', 'doms')
on conflict (diagnosis_key) do nothing;

-- DOMS: fase awal ditambah jalan ringan (GN01), penguatan mengikuti setelah nyeri mereda.
insert into public.diagnosis_exercise_plans (diagnosis_key, display_name, service, icd10, phase1, phase2, phase3, caution)
select p.diagnosis_key || ' ' || a.id, p.display_name || ' ' || a.nama, p.service, p.icd10,
  string_to_array(a.p1 || case when p.diagnosis_key = 'doms' then ' GN01' else '' end, ' '), string_to_array(a.p2, ' '), string_to_array(a.p3, ' '),
  a.caution || case when p.diagnosis_key = 'doms' then ' Waspadai urin gelap dan lemah berat setelah latihan sangat berat.' else '' end
from public.diagnosis_exercise_plans p cross join area_otot a
where p.diagnosis_key in ('myofascial pain syndrome', 'myalgia', 'doms')
on conflict (diagnosis_key) do nothing;
