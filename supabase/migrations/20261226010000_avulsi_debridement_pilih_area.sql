-- Avulsion fracture dan Post op debridement: terapis memilih tempatnya di SOAP (src/lib/bagianDiagnosa.js);
-- latihan dan saran mengikuti kunci '<diagnosa> <tempat>'.
-- Avulsi: otot yang menarik lepas tulang tidak diregangkan atau dikuatkan sebelum dokter mengizinkan (fase 1).
-- Debridement: fase 1 luka masih terbuka (gerakkan sendi lain), fase 2 dokter mengizinkan gerak, fase 3 luka menutup.
create temp table tempat_cedera on commit drop as
select * from (values
  ('avulsion fracture', 'tuberkulum-humerus', 'tonjolan tulang bahu', 'EW15 EW08 SH07', 'SH01 SH17 SH02', 'SH06 SH08 SH11',
   'Tunda mengangkat dan memutar lengan ke luar secara aktif sampai dokter mengizinkan.',
   'Pakai penyangga lengan sesuai anjuran, dan hindari mengangkat lengan sendiri sebelum diizinkan.', 'menggerakkan siku, pergelangan tangan, dan jari', ''),
  ('avulsion fracture', 'epikondilus-medial', 'tonjolan tulang siku bagian dalam', 'SH07 SH01 EW20', 'EW15 EW17 EW08', 'EW04 EW07 EW05',
   'Hindari menggenggam kuat, melempar, dan bertumpu pada tangan. Baal di jari manis dan kelingking: periksa saraf ulnaris dan rujuk.',
   'Hindari melempar, menggenggam kuat, dan bertumpu pada tangan sebelum diizinkan.', 'menggerakkan bahu dan jari',
   'Segera ke dokter apabila jari manis dan kelingking baal atau lemah.'),
  ('avulsion fracture', 'olekranon', 'ujung tulang siku', 'SH07 EW20 EW08', 'EW15 EW17 EW07', 'SH16 EW16 EW05',
   'Tunda meluruskan siku melawan beban dan menekuk siku penuh sampai dokter mengizinkan. Siku tidak bisa diluruskan sendiri: rujuk kembali ke dokter.',
   'Hindari mendorong, menumpu pada siku, atau bangkit dari kursi dengan bantuan tangan sebelum diizinkan.', 'menggerakkan jari dan pergelangan tangan', ''),
  ('avulsion fracture', 'jari-tangan', 'tulang jari tangan', 'EW15 EW17 SH17', 'EW08 EW20 EW13', 'EW14 EW07 EW05',
   'Ujung jari jatuh menekuk (mallet finger): bidai lurus tidak boleh dilepas tanpa menyangga ujung jari. Ujung jari tidak bisa ditekuk (jersey finger): rujuk segera.',
   'Pakai bidai jari terus-menerus sesuai anjuran, dan jaga ujung jari tetap tersangga saat bidai dibersihkan.', 'menggerakkan siku, pergelangan tangan, dan jari yang tidak cedera',
   'Segera ke dokter apabila ujung jari tidak bisa ditekuk atau diluruskan.'),
  ('avulsion fracture', 'panggul-depan', 'tulang panggul depan', 'AK02 LB07 SX05', 'HP01 HP24 LB08', 'HP03 KN05 HP13',
   'Tunda peregangan paha depan, angkat kaki lurus, lari cepat, dan menendang sampai dokter mengizinkan.',
   'Gunakan alat bantu jalan sesuai anjuran, serta hindari menendang, lari cepat, dan meregangkan paha depan sebelum diizinkan.', 'menggerakkan pergelangan kaki dan mengencangkan perut', ''),
  ('avulsion fracture', 'iskium', 'tulang duduk', 'AK02 KN01 LB07', 'HP24 KN04 HP03', 'LB08 KN08 HP13',
   'Tunda peregangan dan penguatan paha belakang sampai dokter mengizinkan. Nyeri menjalar atau baal di tungkai: periksa saraf skiatik.',
   'Hindari duduk lama di alas keras, membungkuk dengan lutut lurus, dan lari cepat sebelum diizinkan.', 'menggerakkan pergelangan kaki dan mengencangkan paha depan', ''),
  ('avulsion fracture', 'trokanter-minor', 'tonjolan dalam tulang paha', 'AK02 KN01 LB07', 'HP24 KN04 GN09', 'HP03 HP13 NR06',
   'Tunda mengangkat paha melawan beban dan peregangan panggul depan sampai dokter mengizinkan. Pada orang dewasa tanpa cedera berarti: rujuk untuk memastikan bukan tumor tulang.',
   'Gunakan alat bantu jalan sesuai anjuran, serta hindari menendang dan mengangkat paha tinggi sebelum diizinkan.', 'menggerakkan pergelangan kaki dan mengencangkan paha depan', ''),
  ('avulsion fracture', 'trokanter-mayor', 'tonjolan luar tulang paha', 'AK02 KN01 LB07', 'HP01 KN04 GN09', 'HP24 HP03 HP13',
   'Tunda membuka tungkai ke samping melawan beban dan menyilangkan kaki sampai dokter mengizinkan. Beban pada kaki hanya sesuai izin dokter.',
   'Gunakan alat bantu jalan sesuai anjuran, serta hindari menyilangkan kaki dan tidur menindih sisi yang cedera.', 'menggerakkan pergelangan kaki dan mengencangkan paha depan', ''),
  ('avulsion fracture', 'patella', 'tempurung lutut', 'AK02 HP24 SX05', 'KN01 KN03 SX13', 'KN04 KN05 KN06',
   'Batas tekuk lutut dan beban mengikuti dokter; tunda meluruskan lutut dengan beban. Lutut tidak bisa diluruskan sendiri: rujuk segera.',
   'Pakai penyangga lutut sesuai anjuran, serta hindari jongkok, berlutut, dan melompat sebelum diizinkan.', 'menggerakkan pergelangan kaki dan mengencangkan bokong',
   'Segera ke dokter apabila lutut tidak bisa diluruskan sendiri.'),
  ('avulsion fracture', 'eminensia-tibia', 'tulang di dalam lutut', 'AK02 KN01 HP24', 'KN03 HP17 SX13', 'KN05 HP03 AK10',
   'Perlakukan seperti cedera ACL: hindari memutar lutut dan meluruskan lutut melawan beban. Lutut terkunci atau tidak bisa lurus: rujuk.',
   'Pakai penyangga lutut sesuai anjuran, serta hindari memutar badan saat kaki menapak, melompat, dan ganti arah mendadak.', 'mengencangkan paha depan dan menggerakkan pergelangan kaki',
   'Segera ke dokter apabila lutut terkunci atau terasa goyah.'),
  ('avulsion fracture', 'tuberositas-tibia', 'tonjolan tulang kering', 'AK02 HP24 SX05', 'KN01 KN03 SX13', 'KN04 KN05 HP13',
   'Tunda meluruskan lutut dengan beban, melompat, dan peregangan paha depan. Tungkai bawah sangat kencang dengan nyeri hebat: rujuk segera (curiga sindrom kompartemen).',
   'Pakai penyangga lutut sesuai anjuran, serta hindari melompat, menendang, jongkok, dan berlutut sebelum diizinkan.', 'menggerakkan pergelangan kaki dan mengencangkan bokong',
   'Segera ke IGD apabila tungkai bawah terasa sangat kencang dengan nyeri hebat, atau jari kaki baal dan pucat.'),
  ('avulsion fracture', 'maleolus', 'mata kaki', 'KN01 HP17 AK13', 'AK02 AK08 SX13', 'AK09 AK06 AK10 AK11',
   'Tunda gerakan memutar telapak kaki ke dalam sampai dokter mengizinkan. Beban pada kaki hanya sesuai izin dokter.',
   'Pakai penyangga pergelangan kaki sesuai anjuran, dan posisikan kaki lebih tinggi dari jantung saat bengkak.', 'mengencangkan paha dan menggerakkan jari kaki', ''),
  ('avulsion fracture', 'kalkaneus', 'tulang tumit', 'KN01 HP17 AK13', 'AK02 AK08 SX13', 'SX11 AK06 AK10',
   'Tunda peregangan betis dan berjinjit sampai dokter mengizinkan. Kulit di belakang tumit pucat, menghitam, atau sangat tegang: rujuk segera.',
   'Hindari berjinjit, meregangkan betis, dan menapak penuh sebelum diizinkan.', 'mengencangkan paha dan menggerakkan jari kaki',
   'Segera ke IGD apabila kulit di belakang tumit pucat atau menghitam.'),
  ('avulsion fracture', 'metatarsal', 'tulang telapak kaki', 'KN01 HP17 AK13', 'AK02 AK08 GN09', 'AK09 AK06 AK10 AK12',
   'Beban pada kaki hanya sesuai izin dokter. Nyeri menetap setelah 6-8 minggu: rujuk untuk memastikan tulang menyatu.',
   'Gunakan sepatu bersol keras atau penyangga sesuai anjuran, dan hindari berjinjit atau melompat sebelum diizinkan.', 'mengencangkan paha dan menggerakkan jari kaki', ''),
  ('post op debridement', 'bahu', 'bahu', 'EW15 EW07 SH07', 'SH01 SH17 SH02', 'SH06 SH08 SH11',
   'Hindari gerakan yang menarik tepi luka.', 'Hindari mengangkat lengan tinggi dan membawa beban sebelum diizinkan.', 'menggerakkan siku dan menggenggam bola lembut', ''),
  ('post op debridement', 'lengan-atas', 'lengan atas', 'EW08 EW17 SH07', 'EW15 SH01 SH17', 'SH16 EW16 SH11',
   'Hindari gerakan yang menarik tepi luka.', 'Hindari mengangkat beban dengan lengan yang dioperasi sebelum diizinkan.', 'menggerakkan jari dan pergelangan tangan', ''),
  ('post op debridement', 'siku', 'siku', 'EW20 EW08 SH07', 'EW15 EW17 EW07', 'SH16 EW16 EW05',
   'Tekuk siku hanya sampai tepi luka tidak tertarik.', 'Hindari menumpu pada siku dan mengangkat beban sebelum diizinkan.', 'menggerakkan jari dan bahu', ''),
  ('post op debridement', 'lengan-bawah', 'lengan bawah', 'EW20 EW15 SH17', 'EW17 EW08 EW07', 'EW04 EW06 EW05',
   'Lengan bawah sangat kencang dengan nyeri hebat: rujuk segera.', 'Posisikan tangan lebih tinggi dari dada saat bengkak, dan hindari mengangkat beban sebelum diizinkan.', 'menggerakkan jari, siku, dan bahu', ''),
  ('post op debridement', 'tangan', 'tangan', 'EW15 EW17 SH17', 'EW20 EW08 EW13', 'EW07 EW14 EW05',
   'Gerakkan jari sejak dokter mengizinkan karena tangan cepat kaku. Jari bengkak merata, tertekuk, dan nyeri saat diluruskan: rujuk segera (curiga infeksi selubung tendon).',
   'Posisikan tangan lebih tinggi dari dada saat bengkak, dan jaga balutan tidak basah saat mencuci tangan.', 'menggerakkan pergelangan tangan, siku, dan bahu', ''),
  ('post op debridement', 'punggung-bawah', 'punggung bawah', 'AK02 RS01 LB07', 'GN01 KN04 LB08', 'LB09 LB10 GN09',
   'Hindari membungkuk dan memutar badan sampai luka menutup. Kelemahan tungkai baru atau gangguan BAK/BAB: rujuk segera.',
   'Hindari membungkuk, memutar badan, dan mengangkat beban sebelum diizinkan.', 'menggerakkan pergelangan kaki dan mengencangkan perut',
   'Segera ke IGD apabila tungkai mendadak lemah atau muncul gangguan buang air kecil dan besar.'),
  ('post op debridement', 'tulang-ekor', 'tulang ekor', 'AK02 KN01 RS01', 'LB07 HP24 GN01', 'LB08 HP03 GN09',
   'Jangan menekan area luka saat latihan; latihan dilakukan miring, tengkurap, atau berdiri. Ubah posisi minimal tiap 2 jam.',
   'Jangan duduk atau berbaring menindih luka. Ubah posisi minimal setiap 2 jam dan jaga kulit tetap kering.', 'menggerakkan pergelangan kaki dan mengencangkan paha', ''),
  ('post op debridement', 'bokong', 'bokong', 'AK02 KN01 LB07', 'HP24 KN04 GN01', 'LB08 HP03 GN09',
   'Jangan menekan area luka saat latihan. Ubah posisi minimal tiap 2 jam.',
   'Jangan duduk atau berbaring menindih luka. Ubah posisi minimal setiap 2 jam dan jaga kulit tetap kering.', 'menggerakkan pergelangan kaki dan mengencangkan paha', ''),
  ('post op debridement', 'panggul', 'panggul', 'AK02 KN01 LB07', 'HP01 HP24 GN09', 'HP03 LB08 HP13',
   'Beban pada kaki dan batas gerak panggul mengikuti dokter.', 'Gunakan alat bantu jalan sesuai anjuran, dan hindari tidur menindih sisi yang dioperasi.', 'menggerakkan pergelangan kaki dan mengencangkan paha', ''),
  ('post op debridement', 'paha', 'paha', 'AK02 KN01 HP24', 'HP01 KN03 GN09', 'HP17 KN05 HP13',
   'Jaga lutut tidak kaku; tekuk hanya sampai tepi luka tidak tertarik.', 'Gunakan alat bantu jalan sesuai anjuran, dan hindari jongkok sebelum luka menutup.', 'menggerakkan pergelangan kaki dan mengencangkan paha', ''),
  ('post op debridement', 'lutut', 'lutut', 'AK02 KN01 HP24', 'KN03 HP17 SX13', 'KN04 KN05 HP13',
   'Tekuk lutut mengikuti izin dokter dan kondisi luka. Lutut kembali panas, bengkak, dan sangat nyeri: rujuk segera (curiga infeksi sendi).',
   'Hindari berlutut dan jongkok sebelum diizinkan, serta posisikan kaki lebih tinggi dari jantung saat bengkak.', 'mengencangkan paha dan menggerakkan pergelangan kaki',
   'Segera ke dokter apabila lutut kembali panas, bengkak, dan sangat nyeri.'),
  ('post op debridement', 'tungkai-bawah', 'tungkai bawah', 'KN01 HP17 AK13', 'AK02 AK08 GN09', 'AK06 AK10 HP13',
   'Beban pada kaki hanya sesuai izin dokter. Tungkai sangat kencang dengan nyeri hebat: rujuk segera.',
   'Posisikan kaki lebih tinggi dari jantung saat bengkak, dan hindari berdiri lama sebelum luka menutup.', 'mengencangkan paha dan menggerakkan jari kaki', ''),
  ('post op debridement', 'pergelangan-kaki', 'pergelangan kaki', 'KN01 HP17 AK13', 'AK02 AK08 SX13', 'AK09 AK06 AK10',
   'Beban pada kaki hanya sesuai izin dokter.', 'Posisikan kaki lebih tinggi dari jantung saat bengkak, dan gunakan alas kaki yang tidak menekan luka.', 'mengencangkan paha dan menggerakkan jari kaki', ''),
  ('post op debridement', 'tumit', 'tumit', 'KN01 HP17 HP03', 'AK02 AK13 AK08', 'SX13 AK10 NR06',
   'Tumit tidak ditekan dan tidak ditapakkan sampai dokter mengizinkan. Kaki baal: periksa kulit sebelum dan sesudah latihan.',
   'Jangan menapak dengan tumit, dan ganjal betis dengan bantal agar tumit tidak menekan kasur.', 'mengencangkan paha dan mengangkat kaki lurus',
   'Periksa kedua kaki setiap hari, terutama bila memiliki diabetes atau kaki terasa baal.'),
  ('post op debridement', 'kaki-depan', 'telapak/jari kaki', 'KN01 HP17 HP03', 'AK02 AK08 GN09', 'SX13 AK10 NR06',
   'Telapak dan jari kaki tidak dibebani sampai dokter mengizinkan; tunda berjinjit. Kaki baal: periksa kulit sebelum dan sesudah latihan.',
   'Jangan berjalan tanpa alas kaki, dan gunakan alas kaki khusus sesuai anjuran agar luka tidak tertekan.', 'mengencangkan paha dan mengangkat kaki lurus',
   'Periksa kedua kaki setiap hari, terutama bila memiliki diabetes atau kaki terasa baal.')
) as t(kunci, id, nama, p1, p2, p3, caution, saran, latihan, bahaya);

insert into public.diagnosis_education (diagnosis_key, display_name, service, icd10, what, cause, recovery, do_list, avoid_list, red_list, advice)
select e.diagnosis_key || ' ' || t.id, e.display_name || ' ' || t.nama, e.service, e.icd10,
  case when t.kunci = 'avulsion fracture' then 'Sebagian ' || t.nama || ' terlepas karena tarikan kuat otot, tendon, atau ligamen.'
    else 'Pemulihan setelah operasi pembersihan jaringan atau luka di ' || t.nama || '.' end,
  e.cause, e.recovery, e.do_list, e.avoid_list, case when t.id = 'punggung-bawah' then 'r21' else e.red_list end,
  case when t.kunci = 'avulsion fracture' then '- Ikuti anjuran dokter mengenai penyangga, batas gerak, dan beban pada area yang cedera.'
    else '- Jaga luka tetap bersih dan kering, serta ganti balutan sesuai jadwal dari dokter.' end
    || E'\n- ' || t.saran
    || case when t.kunci = 'avulsion fracture' then '' else E'\n- Cukupi makan berprotein dan hindari merokok agar luka lebih cepat menutup. Bila memiliki diabetes, jaga gula darah sesuai anjuran dokter.' end
    || E'\n- Lakukan latihan di rumah secara rutin sesuai arahan terapis, misalnya ' || t.latihan || '.'
    || case when t.bahaya = '' then '' else E'\n- ' || t.bahaya end
    || case when t.kunci = 'avulsion fracture' then E'\n- Segera ke dokter apabila nyeri makin hebat, muncul baal baru, atau betis bengkak dan nyeri.'
      else E'\n- Segera ke dokter apabila demam, luka makin merah, bernanah, berbau, atau menghitam, maupun betis bengkak dan nyeri.' end
from public.diagnosis_education e join tempat_cedera t on t.kunci = e.diagnosis_key
on conflict (diagnosis_key) do nothing;

insert into public.diagnosis_exercise_plans (diagnosis_key, display_name, service, icd10, phase1, phase2, phase3, caution)
select p.diagnosis_key || ' ' || t.id, p.display_name || ' ' || t.nama, p.service, p.icd10,
  string_to_array(t.p1, ' '), string_to_array(t.p2, ' '), string_to_array(t.p3, ' '),
  t.caution || case when t.kunci = 'avulsion fracture' then ' Fase 2 setelah dokter mengizinkan gerak, Fase 3 setelah tulang menyatu.'
    else ' Fase 2 setelah dokter mengizinkan gerak, Fase 3 setelah luka menutup.' end
from public.diagnosis_exercise_plans p join tempat_cedera t on t.kunci = p.diagnosis_key
on conflict (diagnosis_key) do nothing;
