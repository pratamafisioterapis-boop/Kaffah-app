-- Fracture dan Post op fracture: terapis memilih tulangnya di SOAP (src/lib/bagianDiagnosa.js);
-- latihan dan saran mengikuti kunci '<diagnosa> <tulang>'.
-- Fase 1: masih dilindungi (sendi di sekitarnya dulu). Fase 2: setelah dokter mengizinkan gerak. Fase 3: tulang menyatu, beban diizinkan.
-- Kunci yang sudah ada (mis. 'fracture patella', 'post op fracture femur') ikut diperbarui.
create temp table tulang_patah on commit drop as
select * from (values
  ('klavikula', 'tulang selangka', 'EW15 EW07 SH07', 'SH01 SH17 CX09', 'SH02 SH06 SH11',
   'Lengan tidak diangkat melewati bahu dan tanpa beban sampai dokter mengizinkan.',
   'Pakai penyangga lengan sesuai anjuran, dan hindari mengangkat lengan melewati bahu sebelum diizinkan.', 'menggerakkan siku dan menggenggam bola lembut', ''),
  ('skapula', 'tulang belikat', 'EW15 EW07 SH01', 'SH07 SH17 SH02', 'SH06 SH11 SH13',
   'Lengan tanpa beban sampai dokter mengizinkan; naikkan gerak bahu bertahap.',
   'Pakai penyangga lengan sesuai anjuran, dan hindari mendorong atau menarik benda berat sebelum diizinkan.', 'menggerakkan siku dan mengayun lengan (pendulum)', ''),
  ('humerus', 'tulang lengan atas', 'EW08 EW15 SH07', 'SH01 SH17 SH06', 'SH02 SH08 SH11',
   'Gerak siku dan bahu mengikuti izin dokter. Pergelangan tangan tidak bisa diangkat: periksa saraf radialis dan rujuk.',
   'Hindari mengangkat beban dan bertumpu pada lengan yang patah sebelum diizinkan.', 'menggerakkan jari dan pergelangan tangan',
   'Segera ke dokter apabila pergelangan tangan atau jari tidak bisa diangkat.'),
  ('radius', 'tulang pengumpil', 'EW20 EW08 SH17', 'EW15 EW17 EW07', 'EW04 EW06 EW05',
   'Hindari memutar lengan bawah dan beban sampai dokter mengizinkan.',
   'Hindari memutar lengan bawah dengan kuat, misalnya membuka tutup botol, sebelum diizinkan.', 'menggerakkan jari dan bahu',
   'Segera ke dokter apabila lengan bawah terasa sangat kencang dan nyeri hebat, atau jari baal dan pucat.'),
  ('ulna', 'tulang hasta', 'EW20 EW08 SH17', 'EW15 EW17 EW07', 'EW04 EW06 EW05',
   'Hindari memutar lengan bawah dan beban sampai dokter mengizinkan.',
   'Hindari memutar lengan bawah dengan kuat, misalnya membuka tutup botol, sebelum diizinkan.', 'menggerakkan jari dan bahu',
   'Segera ke dokter apabila lengan bawah terasa sangat kencang dan nyeri hebat, atau jari baal dan pucat.'),
  ('radius-distal', 'pergelangan tangan', 'EW20 EW08 SH17', 'EW17 EW15 EW07', 'EW04 EW06 EW05',
   'Jari dan bahu digerakkan sejak awal. Bengkak, nyeri terbakar, atau kulit berubah warna yang menetap: rujuk (curiga CRPS).',
   'Hindari bertumpu pada telapak tangan dan mengangkat beban sebelum diizinkan. Posisikan tangan lebih tinggi dari dada saat bengkak.', 'menekuk dan meluruskan jari serta mengangkat bahu',
   'Informasikan kepada dokter apabila tangan tetap bengkak, panas, atau nyeri terbakar.'),
  ('karpal', 'tulang pergelangan tangan', 'EW20 EW15 SH17', 'EW17 EW08 EW13', 'EW04 EW07 EW05',
   'Tulang skafoid lambat menyatu: pergelangan digerakkan hanya setelah dokter memastikan penyatuannya.',
   'Hindari bertumpu pada telapak tangan dan menggenggam kuat sebelum diizinkan.', 'menggerakkan jari, siku, dan bahu', ''),
  ('jari-tangan', 'tulang tangan', 'EW15 SH17', 'EW08 EW20 EW17', 'EW14 EW07 EW05',
   'Jari menyilang atau berputar saat menggenggam: rujuk kembali ke dokter.',
   'Hindari menggenggam kuat dan mengangkat beban sebelum diizinkan. Posisikan tangan lebih tinggi dari dada saat bengkak.', 'menggerakkan siku dan bahu, lalu jari setelah dokter mengizinkan',
   'Informasikan kepada dokter apabila jari tampak menyilang saat menggenggam.'),
  ('iga', 'tulang rusuk', 'RS01 RS05 GN01', 'CX16 CX09 CX03', 'CX11 SH11 GN05',
   'Napas dalam sejak awal agar paru mengembang. Sesak, demam, atau batuk darah: rujuk segera.',
   'Tahan sisi yang nyeri dengan bantal saat batuk atau bersin, dan hindari memutar badan atau mengangkat beban berat.', 'napas dalam beberapa kali sehari',
   'Segera ke IGD apabila sesak napas, demam, atau batuk berdarah.'),
  ('vertebra-torakal', 'tulang punggung', 'LB07 CX16 GN01', 'CX09 LB08 LB09', 'OS01 SH11 PO01',
   'Ikuti izin dan batasan dokter; hindari membungkuk dan memutar badan dengan beban.',
   'Gunakan korset sesuai anjuran, serta hindari membungkuk, memutar badan, dan mengangkat beban.', 'mengencangkan perut dan berjalan singkat bertahap', ''),
  ('vertebra-lumbal', 'tulang pinggang', 'LB07 AK02 GN01', 'LB08 LB09 OS01', 'OS01 LB10 LB11',
   'Ikuti izin dan batasan dokter; hindari membungkuk dan memutar badan dengan beban.',
   'Gunakan korset sesuai anjuran, serta hindari membungkuk, memutar badan, dan mengangkat beban.', 'mengencangkan perut dan berjalan singkat bertahap', ''),
  ('pelvis', 'tulang panggul', 'AK02 KN01 SX05', 'HP01 HP24 LB08 GN09', 'HP03 HP13 NR06',
   'Beban pada kaki hanya sesuai izin dokter.',
   'Gunakan alat bantu jalan, dan tumpukan beban pada kaki hanya sebanyak yang diizinkan dokter.', 'menggerakkan pergelangan kaki dan mengencangkan paha', ''),
  ('kolum-femur', 'leher tulang paha', 'AK02 KN01 HP01', 'HP24 KN04 LB08 GN09', 'HP03 HP13 NR06 AK10',
   'Beban pada kaki hanya sesuai izin dokter. Angkat kaki lurus ditunda karena membebani panggul. Nyeri selangkangan bertambah: rujuk.',
   'Gunakan alat bantu jalan sesuai anjuran. Rapikan lantai dan pasang penerangan agar tidak jatuh.', 'menggerakkan pergelangan kaki dan mengencangkan paha',
   'Segera ke dokter apabila nyeri selangkangan mendadak bertambah atau kaki tampak lebih pendek.'),
  ('femur', 'tulang paha', 'AK02 KN01 HP01', 'HP17 HP02 KN04 GN09', 'HP03 KN05 HP13 NR06',
   'Beban pada kaki hanya sesuai izin dokter; jaga lutut tidak kaku sejak awal.',
   'Gunakan alat bantu jalan, dan tumpukan beban pada kaki hanya sebanyak yang diizinkan dokter.', 'menggerakkan pergelangan kaki dan mengencangkan paha', ''),
  ('patella', 'tempurung lutut', 'KN01 HP17 AK02', 'KN03 KN08 SX13', 'KN04 KN05 KN06 KN07',
   'Batas tekuk lutut dan beban mengikuti dokter; tunda latihan meluruskan lutut dengan beban.',
   'Hindari jongkok, berlutut, dan naik turun tangga berulang sebelum diizinkan.', 'mengencangkan paha dengan lutut lurus', ''),
  ('tibia-fibula', 'tulang tungkai bawah', 'KN01 HP17 AK02', 'KN03 KN04 AK08 SX13', 'AK06 KN05 HP13 AK10',
   'Beban pada kaki hanya sesuai izin dokter. Betis sangat kencang dengan nyeri hebat: rujuk segera (curiga sindrom kompartemen).',
   'Gunakan alat bantu jalan sesuai anjuran, dan posisikan kaki lebih tinggi dari jantung saat bengkak.', 'mengencangkan paha dan mengangkat kaki lurus',
   'Segera ke IGD apabila betis terasa sangat kencang dengan nyeri hebat, atau jari kaki baal dan pucat.'),
  ('pergelangan-kaki', 'pergelangan kaki', 'KN01 HP17 AK13', 'AK02 AK08 AK09 SX13', 'AK20 AK06 AK10 NR06',
   'Pergelangan kaki digerakkan dan dibebani hanya setelah dokter mengizinkan.',
   'Gunakan alat bantu jalan sesuai anjuran, dan posisikan kaki lebih tinggi dari jantung saat bengkak.', 'mengencangkan paha dan menggerakkan jari kaki', ''),
  ('kalkaneus', 'tulang tumit', 'KN01 HP17 AK13', 'AK02 AK08 AK03', 'SX11 AK06 AK12 AK10',
   'Tumit umumnya lebih lama belum boleh dibebani; tunggu izin dokter.',
   'Hindari menapak dengan tumit sebelum diizinkan. Setelah boleh berjalan, gunakan alas kaki yang empuk.', 'mengencangkan paha dan menggerakkan jari kaki', ''),
  ('metatarsal', 'tulang telapak kaki', 'KN01 HP17 AK02', 'AK13 AK08 AK09 GN09', 'AK06 AK10 AK12 AK11',
   'Beban pada kaki hanya sesuai izin dokter; patah di pangkal kelingking lebih lambat menyatu.',
   'Gunakan sepatu bersol keras atau penyangga sesuai anjuran, dan hindari berjinjit atau melompat sebelum diizinkan.', 'mengencangkan paha dan menggerakkan pergelangan kaki', '')
) as t(id, nama, p1, p2, p3, caution, saran, latihan, bahaya);

insert into public.diagnosis_education (diagnosis_key, display_name, service, icd10, what, cause, recovery, do_list, avoid_list, red_list, advice)
select e.diagnosis_key || ' ' || t.id, e.display_name || ' ' || t.nama, e.service, e.icd10,
  case when e.diagnosis_key = 'fracture' then 'Patah ' || t.nama || '.' else 'Pemulihan setelah operasi patah ' || t.nama || '.' end,
  case when e.diagnosis_key = 'fracture' then e.cause else 'Jatuh, benturan, kecelakaan, atau tulang rapuh.' end,
  e.recovery, e.do_list, e.avoid_list, case when t.id like 'vertebra%' then 'r21' else e.red_list end,
  E'- Ikuti anjuran dokter mengenai penyangga, batas gerak, dan beban pada area yang patah.\n- ' || t.saran
    || case when e.diagnosis_key = 'fracture' then '' else E'\n- Jaga luka operasi tetap bersih dan kering.' end
    || E'\n- Lakukan latihan di rumah secara rutin sesuai arahan terapis, misalnya ' || t.latihan || '.'
    || case when t.bahaya = '' then '' else E'\n- ' || t.bahaya end
    || case when e.diagnosis_key = 'fracture' then E'\n- Segera ke dokter apabila nyeri makin hebat, muncul baal baru, atau betis bengkak dan nyeri.'
       else E'\n- Segera ke dokter apabila terdapat demam, luka yang kemerahan atau mengeluarkan cairan, maupun bengkak dan nyeri pada betis.' end
from public.diagnosis_education e cross join tulang_patah t
where e.diagnosis_key in ('fracture', 'post op fracture')
on conflict (diagnosis_key) do update set what = excluded.what, red_list = excluded.red_list, advice = excluded.advice;

insert into public.diagnosis_exercise_plans (diagnosis_key, display_name, service, icd10, phase1, phase2, phase3, caution)
select p.diagnosis_key || ' ' || t.id, p.display_name || ' ' || t.nama, p.service, p.icd10,
  string_to_array(t.p1, ' '), string_to_array(t.p2, ' '), string_to_array(t.p3, ' '),
  t.caution || ' Fase 2 setelah dokter mengizinkan gerak, Fase 3 setelah tulang menyatu.'
from public.diagnosis_exercise_plans p cross join tulang_patah t
where p.diagnosis_key in ('fracture', 'post op fracture')
on conflict (diagnosis_key) do update set phase1 = excluded.phase1, phase2 = excluded.phase2, phase3 = excluded.phase3, caution = excluded.caution;
