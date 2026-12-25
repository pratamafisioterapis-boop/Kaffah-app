-- Strain dan Contusion tidak menyebut lokasinya. Terapis memilih areanya di SOAP (src/lib/bagianDiagnosa.js);
-- latihan dan saran mengikuti kunci '<diagnosa> <area>'. Contusion juga punya area sendi dan tulang kering.
-- Latihan mengikuti diagnosa sejenis yang sudah ada (mis. betis = Strain Gastroc, lutut = Knee pain).
create temp table area_cedera on commit drop as
select * from (values
  ('strain contusion', 'leher-pundak', 'leher/pundak', 'd14', 'r13', 'CX05 CX04 CX09', 'CX10 SH11 CX02', 'CX13 SH11',
   'Hentikan bila pusing, pandangan ganda, atau gejala lengan bertambah.',
   'Atur layar dan ponsel sejajar mata, dan hindari membawa tas berat pada satu bahu.', 'meregangkan otot pundak dengan ringan serta merapatkan tulang belikat', ''),
  ('strain contusion', 'bahu', 'bahu', 'd08', 'r07', 'SH01 SH07 SH06', 'SH11 SH08 SH12', 'SH13 SH14 SH10',
   'Hindari peregangan agresif dan beban berat di fase awal.',
   'Hindari mengangkat beban di atas kepala dan tidur menindih bahu yang cedera.', 'mengayun lengan (pendulum) serta mengatur posisi tulang belikat', ''),
  ('strain contusion', 'lengan-atas', 'lengan atas', 'd08', 'r07', 'SH01 SH07 SH06', 'SH16 SH11 SH08', 'SH16 SH10 SH13',
   'Hindari beban berat dan tarikan mendadak.',
   'Dekatkan beban ke badan dan pakai kedua tangan saat mengangkat benda.', 'mengayun lengan (pendulum) serta mengatur posisi tulang belikat', ''),
  ('strain contusion', 'lengan-bawah', 'lengan bawah', 'd08', 'r07', 'EW17 EW08 EW04', 'EW05 EW06 EW07', 'EW07 EW16 EW05',
   'Hindari beban tumpu pergelangan dan putaran kuat di fase awal.',
   'Hindari menggenggam atau memutar kuat, misalnya memeras kain atau membuka tutup botol.', 'menggerakkan pergelangan tangan dan jari', ''),
  ('strain contusion', 'dada', 'dada', 'd08', 'r17', 'SH01 SH07 SH06', 'SH11 SH08 SH12', 'SH13 SH14 SH10',
   'Hindari peregangan agresif dan beban berat di fase awal. Nyeri dada disertai sesak atau keringat dingin: rujuk segera.',
   'Hindari mendorong atau mengangkat beban berat selama masih nyeri.', 'mengayun lengan (pendulum) serta mengatur posisi tulang belikat',
   'Segera ke IGD apabila nyeri dada disertai sesak napas, keringat dingin, atau menjalar ke lengan dan rahang.'),
  ('strain contusion', 'punggung-atas', 'punggung atas', 'd08', 'r17', 'CX09 CX14 SH07', 'SH11 CX13', 'SH11 SH14 CX13',
   'Hindari beban berat awal; hentikan bila nyeri dada atau sesak.',
   'Duduk dengan punggung bersandar, dan hindari mengangkat beban dengan punggung membulat.', 'merapatkan tulang belikat serta meregangkan dada di kusen pintu',
   'Segera ke IGD apabila muncul sesak napas atau nyeri dada.'),
  ('strain contusion', 'punggung-bawah', 'punggung bawah', 'd21', 'r21', 'LB01 LB02 LB03 LB07 GN01', 'LB05 LB08 LB09 LB15 LB16', 'LB10 LB11 LB12 LB14 GN04',
   'Tetap aktif; hentikan bila nyeri menjalar bertambah atau muncul gangguan BAK/BAB.',
   'Saat mengangkat beban, tekuk lutut dan dekatkan beban ke badan.', 'menarik lutut ke dada bergantian serta memutar pinggang sambil berbaring',
   'Segera ke dokter apabila muncul kelemahan tungkai atau gangguan buang air kecil dan besar.'),
  ('strain contusion', 'bokong', 'bokong', 'd08', 'r07', 'LB07 LB02 LB08', 'HP02 HP23 LB15', 'HP03 HP12 HP14',
   'Hentikan bila kesemutan atau nyeri menjalar ke tungkai bertambah.',
   'Hindari duduk lama; berdiri dan berjalan sebentar setiap 30–45 menit.', 'mengencangkan perut serta menarik lutut ke dada', ''),
  ('strain', 'paha-depan', 'paha depan', 'd08', 'r07', 'KN01 KN03 HP08', 'KN04 KN05 KN06', 'KN07 KN18 GN11',
   'Hindari peregangan agresif di fase awal.',
   'Hindari jongkok dalam, melompat, atau menendang selama masih nyeri.', 'mengencangkan paha depan serta menekuk dan meluruskan lutut', ''),
  ('contusion', 'paha-depan', 'paha depan', 'd08', 'r16', 'KN01 KN03', 'KN04 KN05 KN06', 'KN07 KN18 GN11',
   'Tekuk lutut hanya sampai batas nyaman; jangan meregangkan paksa atau memijat memar. Benjolan keras yang menetap: rujuk.',
   'Hindari jongkok dalam, melompat, atau menendang selama masih nyeri.', 'mengencangkan paha depan serta menekuk dan meluruskan lutut',
   'Informasikan kepada terapis atau dokter apabila muncul benjolan keras di paha atau lutut makin sulit ditekuk.'),
  ('strain contusion', 'paha-belakang', 'paha belakang', 'd08', 'r07', 'HP01 LB08 LB16', 'KN08 LB14 LB16', 'HP18 GN11',
   'Peregangan ringan di awal; hindari lari cepat sampai kekuatan pulih.',
   'Hindari lari cepat, menendang, atau peregangan paksa selama masih nyeri.', 'menggeser tumit untuk menekuk lutut serta mengangkat pinggul', ''),
  ('strain contusion', 'paha-dalam', 'paha dalam', 'd08', 'r07', 'HP09 HP06 LB07', 'HP09 HP03 HP14', 'HP19 HP12 GN11',
   'Hindari gerak abduksi cepat dan menendang di fase awal.',
   'Hindari langkah menyamping yang lebar, menendang, atau ganti arah mendadak selama masih nyeri.', 'menjepit bola di antara lutut dengan ringan', ''),
  ('strain contusion', 'betis', 'betis', 'd08', 'r07', 'AK02 AK08 AK03', 'AK06 AK07 AK10', 'AK07 AK16 GN11',
   'Naikkan beban bertahap. Betis bengkak, merah, dan hangat: tunda latihan dan pijat, rujuk untuk memastikan bukan bekuan darah.',
   'Naikkan jarak berjalan atau lari secara bertahap, dan gunakan alas kaki yang menopang.', 'menggerakkan pergelangan kaki',
   'Segera ke dokter apabila betis bengkak, merah, dan hangat, atau muncul sesak napas mendadak.'),
  ('strain contusion', 'telapak-kaki', 'telapak kaki', 'd08', 'r07', 'AK02 AK08 AK13', 'AK04 AK05 FO01', 'AK15 AK06 AK10',
   'Hindari berjalan tanpa alas kaki di permukaan keras selama masih nyeri.',
   'Gunakan alas kaki yang empuk dan menopang, serta hindari berdiri terlalu lama.', 'menggerakkan pergelangan kaki serta merenggangkan jari kaki', ''),
  ('contusion', 'siku', 'siku', 'd08', 'r16', 'EW15 EW17 GN16', 'EW15 EW06 EW07', 'EW16 SH16 EW05',
   'Jangan memaksa atau menghentak siku; hentikan bila bengkak dan hangat bertambah.',
   'Hindari menumpu pada siku dan mengangkat beban selama masih nyeri.', 'menekuk dan meluruskan siku serta menggerakkan pergelangan tangan', ''),
  ('contusion', 'pergelangan-tangan', 'pergelangan tangan', 'd08', 'r16', 'EW17 EW08 EW04', 'EW05 EW06 EW07', 'EW07 EW16 EW05',
   'Hindari beban tumpu pergelangan dan putaran kuat di fase awal. Nyeri tekan di pangkal ibu jari setelah jatuh: rujuk untuk memastikan tidak ada patah.',
   'Hindari bertumpu pada telapak tangan dan menggenggam kuat selama masih nyeri.', 'menggerakkan pergelangan tangan dan jari', ''),
  ('contusion', 'lutut', 'lutut', 'd08', 'r16', 'KN01 KN03 HP17', 'KN05 KN04 KN08 HP03', 'KN06 KN10 KN17',
   'Jangan memaksa lutut menekuk. Tidak bisa menumpu, lutut terkunci, atau bengkak besar dalam beberapa jam: rujuk.',
   'Hindari berlutut, jongkok dalam, dan naik turun tangga berulang selama masih nyeri.', 'mengencangkan paha depan serta menekuk dan meluruskan lutut',
   'Segera ke dokter apabila tidak bisa menumpu, lutut terkunci, atau bengkak cepat membesar.'),
  ('contusion', 'tulang-kering', 'tulang kering', 'd08', 'r16', 'AK02 AK08 AK03', 'AK09 AK06 AK10 AK05', 'AK11 AK12 AK17 GN11',
   'Tungkai bawah sangat kencang, nyeri hebat, atau kaki baal: rujuk segera (curiga sindrom kompartemen).',
   'Hindari lari dan lompat selama masih nyeri, dan pakai pelindung tulang kering saat kembali berolahraga.', 'menggerakkan pergelangan kaki',
   'Segera ke IGD apabila tungkai bawah terasa sangat kencang dan nyeri hebat, atau kaki baal.'),
  ('contusion', 'pergelangan-kaki', 'pergelangan kaki', 'd08', 'r16', 'AK02 AK08', 'AK03 AK09 AK06 AK10', 'AK11 AK17 AK12',
   'Naikkan beban bertahap. Tidak bisa melangkah empat langkah: rujuk untuk memastikan tidak ada patah.',
   'Posisikan kaki lebih tinggi dari jantung saat bengkak, dan gunakan alas kaki yang menopang.', 'menggerakkan pergelangan kaki',
   'Segera ke dokter apabila tidak bisa menumpu pada kaki yang cedera.')
) as t(untuk, id, nama, do_list, red_list, p1, p2, p3, caution, saran, latihan, bahaya);

insert into public.diagnosis_education (diagnosis_key, display_name, service, icd10, what, cause, recovery, do_list, avoid_list, red_list, advice)
select e.diagnosis_key || ' ' || a.id, e.display_name || ' ' || a.nama, e.service, e.icd10,
  case when e.diagnosis_key = 'strain' then 'Cedera regangan atau robekan serat pada otot ' || a.nama || '.'
    else 'Memar pada ' || a.nama || ' akibat benturan.' end,
  e.cause, e.recovery, a.do_list, e.avoid_list,
  -- Memar otot: waspada sindrom kompartemen (r16), kecuali area yang punya tanda bahayanya sendiri.
  case when e.diagnosis_key = 'contusion' and a.red_list = 'r07' then e.red_list else a.red_list end,
  E'- Kurangi sementara aktivitas yang memicu nyeri pada area cedera, lalu mulai bergerak kembali secara bertahap sesuai arahan terapis.\n- ' || a.saran
    || E'\n- Hindari pijatan yang terlalu keras pada area yang baru cedera.'
    || E'\n- Lakukan latihan di rumah secara rutin sesuai arahan terapis, misalnya ' || a.latihan || ', kemudian dilanjutkan dengan latihan penguatan setelah keluhan membaik.'
    || E'\n- Kompres dingin pada area yang nyeri atau bengkak selama 10–15 menit pada beberapa hari pertama, terutama setelah beraktivitas.'
    || E'\n- Kembali ke olahraga atau aktivitas berat secara bertahap setelah nyeri berkurang dan kekuatan membaik.'
    || case when a.bahaya = '' then '' else E'\n- ' || a.bahaya end
    || E'\n- Informasikan kepada terapis apabila keluhan terasa bertambah atau muncul keluhan baru, agar program dapat disesuaikan.'
from public.diagnosis_education e join area_cedera a on e.diagnosis_key = any (string_to_array(a.untuk, ' '))
where e.diagnosis_key in ('strain', 'contusion')
on conflict (diagnosis_key) do nothing;

insert into public.diagnosis_exercise_plans (diagnosis_key, display_name, service, icd10, phase1, phase2, phase3, caution)
select p.diagnosis_key || ' ' || a.id, p.display_name || ' ' || a.nama, p.service, p.icd10,
  string_to_array(a.p1, ' '), string_to_array(a.p2, ' '), string_to_array(a.p3, ' '), a.caution
from public.diagnosis_exercise_plans p join area_cedera a on p.diagnosis_key = any (string_to_array(a.untuk, ' '))
where p.diagnosis_key in ('strain', 'contusion')
on conflict (diagnosis_key) do nothing;
