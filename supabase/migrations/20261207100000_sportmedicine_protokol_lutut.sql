-- Sport medicine: protokol lutut 4 fase (ACL, meniskus repair, meniscectomy, PCL, ACL + meniskus, PCL + meniskus).
-- (1) 28 latihan baru ke katalog global plan_exercises (kode SX01-SX28) lengkap dengan cara melakukan untuk pasien (how_to).
-- (2) Fase, restriksi, kriteria, dan latihan per fase untuk 4 template yang sudah ada diganti; template meniscectomy dan
--     PCL + repair meniskus ditambahkan. Semua tetap 'draft': usulan klinik, bukan protokol operator.
-- Aman diulang (on conflict / where not exists). Gagal bila ada id latihan template yang tidak ada di katalog.

insert into public.plan_exercises(id,name,grp,how_to,dose,progression,caution) values
('SX01','Heel prop / prone hang (passive knee extension)','Mobilitas','Telentang atau duduk selonjor. Ganjal tumit dengan gulungan handuk atau bantal supaya betis menggantung dan lutut lurus tanpa tertahan. Rilekskan paha dan biarkan lutut meluruh lurus oleh gravitasi. Alternatif: tengkurap dengan kaki melewati tepi kasur.','5 menit, 3-4x/hari','Tambah durasi; beban ringan di paha hanya bila terapis mengizinkan','Tanpa nyeri tajam. Jangan menekan lutut dengan tangan.'),
('SX02','Prone passive flexion (gravity-assisted)','Mobilitas','Tengkurap di kasur. Dengan tali atau handuk di pergelangan kaki (atau dibantu orang lain), tekuk lutut pelan-pelan sampai derajat yang ditentukan terapis. Otot belakang paha rileks, bukan menarik sendiri. Tahan, lalu turunkan pelan.','10 x tahan 10 detik, 3x/hari','Derajat fleksi dinaikkan oleh terapis','Tidak dengan kontraksi otot belakang paha. Jangan melewati batas derajat dari terapis. Pada protokol PCL lakukan sesuai instruksi.'),
('SX03','Self patellar mobilization','Mobilitas','Duduk selonjor, lutut lurus dan paha rileks. Dengan ujung jari geser tempurung lutut ke atas-bawah lalu kanan-kiri, pelan dan tanpa menekan keras.','2 menit, 3x/hari','Tambah durasi','Hanya bila luka sudah menutup. Hentikan bila nyeri tajam.'),
('SX04','Side-lying hip adduction','Penguatan','Berbaring miring dengan tungkai yang dilatih di bawah. Tekuk tungkai atas dan taruh di depan, bertumpu pada bantal atau kursi. Angkat tungkai bawah lurus ke atas sekitar 20-30 derajat, tahan 1-2 detik, turunkan pelan.','3 x 12','Tambah ankle weight ringan','Lutut tetap lurus. Hentikan bila nyeri lutut.'),
('SX05','Side-lying 90/90 hip abduction hold','Penguatan','Berbaring miring, pinggul dan lutut ditekuk 90 derajat, kedua kaki rapat. Angkat lutut atas ke samping sambil kaki tetap menempel, kencangkan bokong, tahan. Panggul tidak berputar ke belakang.','3 x tahan 15-30 detik','Tambah miniband di atas lutut','Punggung bawah tidak melengkung. Hentikan bila nyeri lutut.'),
('SX06','Long sitting straight leg raise over cone','Penguatan','Duduk selonjor bersandar pada kedua tangan. Dengan lutut lurus, angkat satu tungkai dari lantai dan lewati cone atau rintangan ke kanan lalu ke kiri, turunkan pelan.','3 x 8-10 lintasan','Rintangan lebih tinggi dan jarak lebih jauh','Lutut tetap lurus, badan tidak membungkuk.'),
('SX07','Hamstring set (isometric)','Penguatan','Duduk atau telentang dengan lutut sedikit ditekuk. Tekan tumit ke bantal atau lantai tanpa menggeser kaki, kencangkan otot belakang paha dengan usaha ringan, tahan.','10 x tahan 5 detik','Usaha dinaikkan bertahap atas arahan terapis','Mulai usaha ringan (30-50%). Hentikan bila nyeri belakang paha. Jangan dilakukan pada protokol PCL sebelum diizinkan terapis.'),
('SX08','Seated isometric knee extension (ball or miniband)','Penguatan','Duduk di kursi. Luruskan lutut ke sudut yang ditentukan (90, 75, atau 60 derajat). Letakkan gymball di depan tulang kering atau kaitkan miniband, lalu tekan melawan tahanan tanpa menggerakkan lutut, tahan.','5 x tahan 10-15 detik','Usaha lebih besar dan durasi lebih lama','Usaha ringan di minggu awal. Nyeri lutut depan berarti kurangi tekanan.'),
('SX09','Seated hip flexion with ankle weight','Penguatan','Duduk di kursi, lutut ditekuk 90 derajat, sandbag di pergelangan kaki. Angkat paha sedikit dari kursi, tahan 1-2 detik, turunkan pelan.','3 x 10-15','Naikkan beban 0,5 kg bertahap','Punggung tegak. Mulai beban ringan (0,5 kg) dan ikuti arahan terapis.'),
('SX10','Seated hip flexion hold with ball under thigh','Penguatan','Duduk di kursi, lutut ditekuk 90 derajat. Letakkan bola kecil di kursi, tepat di bawah paha dekat lutut. Angkat paha sedikit sampai ada celah sekitar 3 cm di atas bola (bola tetap di kursi, tidak ikut terangkat), tahan, lalu turunkan pelan. Jangan mengangkat panggul atau membungkuk.','3 x tahan 15-30 detik','Tambah durasi','Punggung tegak, napas tetap normal.'),
('SX11','Seated calf raise with weight on thigh','Penguatan','Duduk dengan lutut 90 derajat dan telapak kaki rata di lantai. Letakkan beban berbantalan (barbell atau dumbbell) di paha dekat lutut sambil dipegang tangan. Angkat tumit setinggi mungkin, tahan 1-2 detik, turunkan pelan.','3 x 12-15','Naikkan beban bertahap','Beban di paha, bukan di tempurung lutut. Tunda sampai terapis mengizinkan menumpu beban.'),
('SX12','Standing hip 4-way with miniband','Penguatan','Berdiri berpegangan pada meja atau kursi. Pasang miniband di atas lutut (awal) atau di pergelangan kaki (lebih berat). Dengan lutut lurus, gerakkan satu tungkai ke depan, ke samping, ke belakang, lalu menyilang ke dalam, masing-masing pelan 2-3 detik. Badan tidak ikut bergoyang.','3 x 10-12 per arah per sisi','Pindah band dari paha ke pergelangan kaki','Lutut tumpu searah jari kaki. Lakukan bergantian dengan tungkai operasi sebagai tumpu dan sebagai tungkai bergerak.'),
('SX13','Weight shift (double leg stance)','Keseimbangan','Berdiri berpegangan, kaki selebar bahu. Geser berat badan ke kaki yang dioperasi, tahan, lalu ke kaki sehat. Lanjutkan ke arah depan-belakang. Pelan dan terkontrol.','2 x 30 detik','Kurangi pegangan; tambah arah gerak','Siapkan pegangan.'),
('SX14','Squat hold with miniband hip abduction','Penguatan','Pasang miniband di atas lutut. Turun ke posisi squat dangkal sesuai arahan dan tahan. Dari posisi itu, geser satu tungkai ke samping melawan band, kembali, lalu ulangi bergantian.','3 x 10 per sisi','Squat lebih dalam atau band lebih berat; tambah lateral band walk','Lutut tumpu tidak masuk ke dalam. Kedalaman squat sesuai fase.'),
('SX15','Squat (feet shoulder-width, toes forward)','Penguatan','Berdiri, kaki selebar bahu, jari kaki menghadap lurus ke depan. Dorong pinggul ke belakang dan turun sampai kedalaman yang ditentukan, lutut searah jari kaki, lalu naik.','3 x 10-15','Tambah beban (goblet) atau kedalaman','Berat merata di kedua kaki. Lutut tidak masuk ke dalam.'),
('SX16','Squat (toes turned out 15-30 degrees)','Penguatan','Berdiri, kaki selebar bahu, ujung jari kaki diputar keluar sekitar 15-30 derajat. Turun dengan lutut mengikuti arah jari kaki, lalu naik.','3 x 10-15','Tambah beban atau kedalaman','Lutut searah jari kaki; berat merata di kedua kaki.'),
('SX17','Sumo squat (wide stance)','Penguatan','Berdiri dengan kaki lebih lebar dari bahu, jari kaki diputar keluar sekitar 30-45 derajat. Turun tegak lurus ke bawah dengan lutut mengikuti arah jari kaki, lalu naik.','3 x 10-15','Pegang beban di depan dada (goblet)','Lutut tidak masuk ke dalam; punggung tegak.'),
('SX18','Eccentric step-down','Penguatan','Berdiri di anak tangga atau box rendah dengan kaki yang dilatih. Turunkan kaki satunya pelan (3 detik) sampai tumit menyentuh lantai, lalu naik kembali. Lutut sejajar jari kaki.','3 x 8-10 per sisi','Box lebih tinggi atau tambah beban','Siapkan pegangan. Panggul tidak jatuh ke satu sisi dan lutut tidak masuk ke dalam.'),
('SX19','Seated knee extension with ankle weight (90-45 degrees)','Penguatan','Duduk di kursi atau mesin dengan beban di pergelangan kaki. Luruskan lutut dari 90 derajat sampai sekitar 45 derajat (jangan sampai lurus penuh bila diminta terapis), tahan 1 detik, turun pelan.','3 x 10-12','Beban dinaikkan bertahap','Rentang aman 90-45 derajat. Nyeri lutut depan berarti kurangi beban.'),
('SX20','Squat on BOSU','Keseimbangan','Berdiri di sisi kubah BOSU dengan kedua kaki, berpegangan bila perlu. Turun squat ringan, pelan dan terkontrol, lalu naik.','3 x 10','Kurangi pegangan; tambah kedalaman','Hanya setelah single-leg stance di foam pad stabil. Siapkan pegangan.'),
('SX21','Curtsy lunge','Penguatan','Berdiri tegak. Langkahkan satu kaki menyilang ke belakang diagonal, turunkan lutut belakang ke arah lantai dengan lutut depan searah jari kaki, lalu dorong kembali berdiri. Ganti sisi.','3 x 8 per sisi','Tambah beban di dada atau kedalaman','Lutut depan tidak masuk ke dalam.'),
('SX22','Walking lunge','Penguatan','Berdiri tegak. Langkah panjang ke depan dan turunkan lutut belakang mendekati lantai, dorong dan lanjutkan dengan langkah berikutnya. Berjalan lurus 5-10 langkah.','3 x 10 langkah','Pegang dumbbell','Lutut depan searah jari kaki; badan tegak.'),
('SX23','Lunge with trunk rotation','Penguatan','Posisi lunge ke depan, pegang bola atau dumbbell ringan di depan dada. Putar badan atas ke arah kaki depan, kembali ke tengah, lalu berdiri. Ganti sisi.','3 x 8 per sisi','Beban lebih berat','Hanya putar badan atas, lutut dan panggul tetap searah.'),
('SX24','Drop landing (landing mechanics)','Return to sport','Berdiri di box rendah. Turun ke lantai dengan dua kaki dan mendarat lembut: lutut ditekuk, panggul mundur, lutut searah jari kaki. Tahan 2 detik di posisi mendarat.','3 x 6','Box lebih tinggi, lalu satu kaki','Lutut tidak masuk ke dalam. Lakukan di depan cermin atau direkam.'),
('SX25','Cutting 45/90 degrees and pivot','Return to sport','Lari atau shuffle ke arah cone, injak dengan kaki di luar, lalu belok 45 atau 90 derajat dengan badan condong ke arah belok. Mulai pelan, jalur sudah ditentukan, lalu naikkan kecepatan. Pivot hanya setelah cutting stabil.','3 x 8','Kecepatan lebih tinggi, lalu reaktif','Hanya setelah fase lari dan lompat lulus. Lutut sejajar jari kaki saat menapak.'),
('SX26','Jumping lunge (split jump)','Return to sport','Posisi lunge. Lompat ke atas dan tukar posisi kaki di udara, lalu mendarat lembut dalam posisi lunge kebalikannya.','3 x 6','Lebih cepat, lebih tinggi','Hanya bila mekanika landing baik. Lutut tidak masuk ke dalam.'),
('SX27','Reactive agility drill','Return to sport','Berdiri di tengah beberapa cone. Terapis menunjuk atau menyebut arah, Anda bergerak cepat ke cone itu (shuffle, lari kecil, atau cutting), kembali ke tengah, lalu ulangi.','3 x 30 detik','Sinyal lebih cepat; tambah tugas ganda (tangkap bola)','Hanya setelah cutting terencana lulus.'),
('SX28','Hip thrust','Penguatan','Duduk di lantai dengan punggung atas bersandar di bangku, lutut ditekuk. Dorong pinggul ke atas sampai badan lurus dari bahu ke lutut, kencangkan bokong, tahan 1-2 detik, turun pelan.','3 x 8-12','Tambah beban di pinggul; satu kaki','Dagu ditarik sedikit; punggung bawah tidak melengkung.')
on conflict (id) do update set name=excluded.name, grp=excluded.grp, how_to=excluded.how_to, dose=excluded.dose,
  progression=excluded.progression, caution=excluded.caution
where public.plan_exercises.clinic_id is null;

-- ---- Rekonstruksi ACL (berbasis kriteria)
update public.postop_protocol_templates t set
 phases = $j$[
 {
  "key": "f1_protect",
  "label": "Fase 1: Proteksi dan aktivasi",
  "weeks": [
   0,
   2
  ],
  "goals": [
   "Kendalikan bengkak dan nyeri",
   "Ekstensi penuh (0°) dan fleksi ≥90°",
   "Aktivasi quadriceps (SLR tanpa lag)",
   "Jaga kekuatan hip, glute, dan ankle"
  ],
  "restrictions": [
   "Ikuti instruksi operator (jenis graft, repair atau meniscectomy, lesi root/radial, brace, tindakan tambahan); instruksi operator menimpa template ini",
   "Weight bearing sesuai toleransi dengan 2 kruk, lepas kruk bila gait normal",
   "Bila disertai repair meniskus pakai template kombinasi",
   "Graft hamstring: tanpa hamstring curl aktif sampai ±6 minggu; hamstring set hanya submaksimal dan tanpa nyeri",
   "Graft BPTB: awasi nyeri lutut depan pada latihan quadriceps",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Ekstensi penuh setara sisi sehat",
    "m": "rom_ext",
    "ref": true
   },
   {
    "t": "Bengkak terkendali (efusi tidak ada atau trace)",
    "m": "swelling_girth",
    "ref": true
   },
   {
    "t": "Nyeri terkontrol",
    "m": "nprs"
   },
   {
    "t": "SLR tanpa extension lag"
   }
  ],
  "exercises": [
   {
    "id": "AK02",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   },
   {
    "id": "KN01",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "HP17",
    "dose": "3×10"
   },
   {
    "id": "HP01",
    "dose": "3×10"
   },
   {
    "id": "SX01",
    "dose": "5 mnt"
   },
   {
    "id": "SX03",
    "dose": "2 mnt"
   },
   {
    "id": "HP03",
    "dose": "3×12"
   },
   {
    "id": "HP09",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX04",
    "dose": "3×12"
   },
   {
    "id": "PP01",
    "dose": "3×12"
   },
   {
    "id": "HP02",
    "dose": "2×12"
   },
   {
    "id": "SX05",
    "dose": "3×15 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×8"
   },
   {
    "id": "SX07",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX08",
    "dose": "5×10 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×10"
   },
   {
    "id": "SX10",
    "dose": "3×15 dtk"
   },
   {
    "id": "SX11",
    "dose": "3×12"
   }
  ]
 },
 {
  "key": "f2_gait_rom",
  "label": "Fase 2: Normalisasi gait dan kekuatan awal",
  "weeks": [
   2,
   6
  ],
  "goals": [
   "Jalan normal tanpa kruk",
   "ROM penuh (fleksi ≥120–135°)",
   "Kontrol quadriceps tanpa extension lag",
   "Penguatan hip dan glute, keseimbangan dasar"
  ],
  "restrictions": [
   "Closed chain (mini squat, wall sit, leg press) maksimal 0–60°",
   "Graft hamstring: tanpa hamstring curl aktif sampai ±6 minggu; hamstring set hanya submaksimal dan tanpa nyeri",
   "Graft BPTB: awasi nyeri lutut depan pada latihan quadriceps",
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Fleksi ≥120–135° dan ekstensi penuh",
    "m": "rom_flex",
    "ref": true
   },
   {
    "t": "Tanpa efusi berarti",
    "m": "swelling_girth"
   },
   {
    "t": "Jalan normal tanpa kruk dan tanpa limp"
   },
   {
    "t": "SLR tanpa lag"
   }
  ],
  "exercises": [
   {
    "id": "GN02",
    "dose": "10 mnt"
   },
   {
    "id": "HP14",
    "dose": "3×12"
   },
   {
    "id": "KN05",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "KN04",
    "dose": "3×15"
   },
   {
    "id": "LE01",
    "dose": "3×15"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "LB10",
    "dose": "3×8"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "SX12",
    "dose": "3×12"
   },
   {
    "id": "SX13",
    "dose": "2×30 dtk"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "VS04",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX14",
    "dose": "2×8"
   },
   {
    "id": "KN01",
    "dose": "3×12"
   },
   {
    "id": "CB01",
    "dose": "3×15"
   },
   {
    "id": "SX05",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×10"
   },
   {
    "id": "SX08",
    "dose": "5×15 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×15"
   },
   {
    "id": "SX10",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX11",
    "dose": "3×15"
   },
   {
    "id": "HP03",
    "dose": "3×15"
   },
   {
    "id": "SX04",
    "dose": "3×15"
   },
   {
    "id": "PP01",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   }
  ]
 },
 {
  "key": "f3_strength",
  "label": "Fase 3: Penguatan dan kontrol dinamis",
  "weeks": [
   6,
   12
  ],
  "goals": [
   "Kekuatan quadriceps dan hamstring",
   "Kontrol dinamis lutut tanpa valgus",
   "Keseimbangan satu kaki",
   "Persiapan lari"
  ],
  "restrictions": [
   "Hamstring curl mulai ±6 minggu pada graft hamstring, ringan dahulu",
   "Open-chain knee extension hanya rentang 90–45° dengan beban progresif",
   "Balance di BOSU hanya bila single-leg stance di foam pad stabil",
   "Belum lari sebelum kriteria Fase 4 terpenuhi",
   "Graft BPTB: awasi nyeri lutut depan pada latihan quadriceps",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps LSI >70–80% (syarat mulai lari)",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Single-leg squat terkontrol tanpa valgus"
   },
   {
    "t": "Jalan cepat dan naik turun tangga tanpa nyeri"
   },
   {
    "t": "Tanpa efusi dan ROM penuh",
    "m": "swelling_girth"
   }
  ],
  "exercises": [
   {
    "id": "SX15",
    "dose": "3×12"
   },
   {
    "id": "SX16",
    "dose": "3×12"
   },
   {
    "id": "SX17",
    "dose": "3×12"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "HP13",
    "dose": "3×10"
   },
   {
    "id": "SX18",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×10"
   },
   {
    "id": "KN08",
    "dose": "3×10"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "AN01",
    "dose": "3×10"
   },
   {
    "id": "SX19",
    "dose": "3×10"
   },
   {
    "id": "DL01",
    "dose": "3×12"
   },
   {
    "id": "DF01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "KN09",
    "dose": "3×8"
   },
   {
    "id": "LU01",
    "dose": "3×8"
   },
   {
    "id": "CK01",
    "dose": "3×8"
   },
   {
    "id": "CG01",
    "dose": "3×8"
   },
   {
    "id": "SX14",
    "dose": "3×10"
   },
   {
    "id": "HP12",
    "dose": "3×10"
   },
   {
    "id": "LB11",
    "dose": "3×20 dtk"
   },
   {
    "id": "LB12",
    "dose": "3×30 dtk"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX20",
    "dose": "3×10"
   },
   {
    "id": "AK17",
    "dose": "3×5"
   },
   {
    "id": "GN02",
    "dose": "15 mnt"
   }
  ]
 },
 {
  "key": "f4_run_return",
  "label": "Fase 4: Lari sampai kembali ke olahraga (4A lari dan plyometrics, 4B cutting dan RTS)",
  "weeks": [
   12,
   52
  ],
  "goals": [
   "4A (±3–6 bulan): lari bertahap, penguatan berat, plyometrics, agility, landing mechanics",
   "4B (±6–9+ bulan): cutting, pivot, hop test, latihan spesifik olahraga, kembali ke olahraga bertahap"
  ],
  "restrictions": [
   "Mulai lari ±12 minggu hanya bila quadriceps LSI >70–80%, tanpa efusi, ROM penuh, single-leg squat terkontrol",
   "Cutting, pivot, dan kontak ditunda sampai 4B",
   "Total rehabilitasi 9–12 bulan (van Melick 2016)",
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps dan hamstring LSI ≥90% (baterai Kyritsis 2016 adalah usulan, belum divalidasi terhadap cedera ulang)",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Hop test (single, triple, crossover, 6 m timed) LSI ≥90%",
    "m": "hop_single",
    "ref": true
   },
   {
    "t": "Kualitas gerak baik tanpa valgus dinamis (LESS <5 pada satu usulan)",
    "m": "less",
    "ref": true
   },
   {
    "t": "Kesiapan psikologis: ACL-RSI >56 (Kyritsis; SCB 12 bulan 64,2 pada satu studi 76 pasien), IKDC dan TSK normal",
    "m": "acl_rsi",
    "ref": true
   },
   {
    "t": "Tanpa nyeri atau bengkak, ROM penuh, lutut stabil (kriteria minimal Aspetar); ≥9 bulan sejak operasi"
   }
  ],
  "exercises": [
   {
    "id": "GN11",
    "dose": "10 mnt"
   },
   {
    "id": "SX28",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×6"
   },
   {
    "id": "DA01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "DG01",
    "dose": "3×8"
   },
   {
    "id": "SX21",
    "dose": "3×8"
   },
   {
    "id": "SX22",
    "dose": "3×10"
   },
   {
    "id": "SX23",
    "dose": "3×8"
   },
   {
    "id": "KN18",
    "dose": "3×8"
   },
   {
    "id": "AK16",
    "dose": "3×6"
   },
   {
    "id": "DH01",
    "dose": "3×6"
   },
   {
    "id": "SX24",
    "dose": "3×6"
   },
   {
    "id": "KN19",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX25",
    "dose": "3×8"
   },
   {
    "id": "SX26",
    "dose": "3×6"
   },
   {
    "id": "SX27",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   }
  ]
 }
]$j$::jsonb,
 note = case when t.note like 'Disusun ulang menjadi 4 fase%' then t.note
   else 'Disusun ulang menjadi 4 fase (protokol klinik, Desember 2026). Waktu per fase hanya perkiraan; fase aktual ditetapkan berdasarkan kriteria, bukan waktu. Latihan baru kode SX01–SX28. Tetap draft: ikuti instruksi operator. Bukti kriteria progres ACL banyak berbasis konsensus ahli (Aspetar 2023).' || coalesce(' Catatan template sebelumnya: ' || t.note, '') end,
 source_refs = coalesce(t.source_refs,'[]'::jsonb) || (select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements($j$[
 {
  "t": "Aspetar clinical practice guideline on rehabilitation after ACLR, BJSM 2023",
  "u": "https://pubmed.ncbi.nlm.nih.gov/36731908/"
 },
 {
  "t": "van Melick 2016, pedoman KNGF rehabilitasi ACL, BJSM",
  "u": "https://bjsm.bmj.com/content/50/24/1506.short"
 },
 {
  "t": "Grindem 2016, aturan keputusan RTS (Delaware-Oslo), BJSM",
  "u": "https://pmc.ncbi.nlm.nih.gov/articles/PMC4912389"
 }
]$j$::jsonb) x
    where not exists (select 1 from jsonb_array_elements(coalesce(t.source_refs,'[]'::jsonb)) y where y->>'u' = x->>'u')),
 updated_at = now()
where t.clinic_id is null and t.procedure_code = 'acl_recon';

-- ---- Repair meniskus
update public.postop_protocol_templates t set
 phases = $j$[
 {
  "key": "f1_protect",
  "label": "Fase 1: Proteksi repair",
  "weeks": [
   0,
   6
  ],
  "goals": [
   "Lindungi jahitan",
   "Kendalikan bengkak dan nyeri",
   "Ekstensi penuh, fleksi bertahap sampai 90°",
   "Aktivasi quadriceps dan jaga kekuatan hip, glute, ankle"
  ],
  "restrictions": [
   "Ikuti instruksi operator (jenis graft, repair atau meniscectomy, lesi root/radial, brace, tindakan tambahan); instruksi operator menimpa template ini",
   "NWB atau toe-touch 4–6 minggu (root repair 6 minggu), brace sesuai operator",
   "ROM dibatasi 0–90°; tanpa fleksi lebih dalam",
   "Tanpa beban dengan lutut fleksi, tanpa twisting, tanpa jongkok",
   "Hamstring set submaksimal saja",
   "Seated calf raise berbeban ditunda sampai weight bearing diizinkan",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Ekstensi penuh",
    "m": "rom_ext"
   },
   {
    "t": "Bengkak terkendali",
    "m": "swelling_girth"
   },
   {
    "t": "Nyeri terkontrol",
    "m": "nprs"
   },
   {
    "t": "SLR tanpa extension lag"
   }
  ],
  "exercises": [
   {
    "id": "AK02",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   },
   {
    "id": "KN01",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "HP17",
    "dose": "3×10"
   },
   {
    "id": "HP01",
    "dose": "3×10"
   },
   {
    "id": "SX01",
    "dose": "5 mnt"
   },
   {
    "id": "SX03",
    "dose": "2 mnt"
   },
   {
    "id": "HP03",
    "dose": "3×12"
   },
   {
    "id": "HP09",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX04",
    "dose": "3×12"
   },
   {
    "id": "PP01",
    "dose": "3×12"
   },
   {
    "id": "HP02",
    "dose": "2×12"
   },
   {
    "id": "SX05",
    "dose": "3×15 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×8"
   },
   {
    "id": "SX07",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX08",
    "dose": "5×10 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×10"
   },
   {
    "id": "SX10",
    "dose": "3×15 dtk"
   }
  ]
 },
 {
  "key": "f2_weightbear",
  "label": "Fase 2: Menumpu beban dan ROM penuh",
  "weeks": [
   6,
   12
  ],
  "goals": [
   "Weight bearing penuh bertahap",
   "ROM penuh bertahap",
   "Gait normal",
   "Kekuatan awal dan keseimbangan dasar"
  ],
  "restrictions": [
   "Closed chain (mini squat, wall sit, leg press) maksimal 0–60° (sampai 90° bila operator mengizinkan)",
   "Fleksi >90° dengan beban dihindari sampai ±12 minggu",
   "Tanpa twisting atau pivot dengan kaki terfiksasi",
   "Tanpa lunge dalam atau jongkok penuh",
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Jalan normal tanpa alat bantu"
   },
   {
    "t": "ROM penuh",
    "m": "rom_flex"
   },
   {
    "t": "Tanpa efusi berarti",
    "m": "swelling_girth"
   },
   {
    "t": "SLR tanpa lag"
   }
  ],
  "exercises": [
   {
    "id": "GN02",
    "dose": "10 mnt"
   },
   {
    "id": "HP14",
    "dose": "3×12"
   },
   {
    "id": "KN05",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "KN04",
    "dose": "3×15"
   },
   {
    "id": "LE01",
    "dose": "3×15"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "LB10",
    "dose": "3×8"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "SX12",
    "dose": "3×12"
   },
   {
    "id": "SX13",
    "dose": "2×30 dtk"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "VS04",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX14",
    "dose": "2×8"
   },
   {
    "id": "KN01",
    "dose": "3×12"
   },
   {
    "id": "CB01",
    "dose": "3×15"
   },
   {
    "id": "SX05",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×10"
   },
   {
    "id": "SX08",
    "dose": "5×15 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×15"
   },
   {
    "id": "SX10",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX11",
    "dose": "3×15"
   },
   {
    "id": "HP03",
    "dose": "3×15"
   },
   {
    "id": "SX04",
    "dose": "3×15"
   },
   {
    "id": "PP01",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   }
  ]
 },
 {
  "key": "f3_strength",
  "label": "Fase 3: Penguatan dan kontrol",
  "weeks": [
   12,
   17
  ],
  "goals": [
   "Kekuatan quadriceps dan hamstring",
   "Kontrol dinamis lutut",
   "Persiapan lari"
  ],
  "restrictions": [
   "Squat dan leg press sampai 90°, tidak lebih dalam",
   "Lunge dan split squat dengan range terbatas",
   "Tanpa twisting, pivot, atau jongkok dalam",
   "Hamstring curl ringan, naik bertahap",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps LSI >70–80%",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Single-leg squat terkontrol tanpa valgus"
   },
   {
    "t": "Tanpa efusi dan ROM penuh",
    "m": "swelling_girth"
   }
  ],
  "exercises": [
   {
    "id": "SX15",
    "dose": "3×12"
   },
   {
    "id": "SX16",
    "dose": "3×12"
   },
   {
    "id": "SX17",
    "dose": "3×12"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "HP13",
    "dose": "3×10"
   },
   {
    "id": "SX18",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×10"
   },
   {
    "id": "KN08",
    "dose": "3×10"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "AN01",
    "dose": "3×10"
   },
   {
    "id": "SX19",
    "dose": "3×10"
   },
   {
    "id": "DL01",
    "dose": "3×12"
   },
   {
    "id": "DF01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "KN09",
    "dose": "3×8"
   },
   {
    "id": "LU01",
    "dose": "3×8"
   },
   {
    "id": "CK01",
    "dose": "3×8"
   },
   {
    "id": "CG01",
    "dose": "3×8"
   },
   {
    "id": "SX14",
    "dose": "3×10"
   },
   {
    "id": "HP12",
    "dose": "3×10"
   },
   {
    "id": "LB11",
    "dose": "3×20 dtk"
   },
   {
    "id": "LB12",
    "dose": "3×30 dtk"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX20",
    "dose": "3×10"
   },
   {
    "id": "AK17",
    "dose": "3×5"
   },
   {
    "id": "GN02",
    "dose": "15 mnt"
   }
  ]
 },
 {
  "key": "f4_run_return",
  "label": "Fase 4: Lari sampai kembali ke olahraga",
  "weeks": [
   17,
   26
  ],
  "goals": [
   "4A (±4–5,5 bulan): lari bertahap, plyometrics, agility",
   "4B (±5,5–6+ bulan): cutting, hop test, latihan spesifik olahraga"
  ],
  "restrictions": [
   "Lari tidak dimulai sebelum ±4–5 bulan dan hanya bila kriteria terpenuhi",
   "Cutting dan pivot ditunda sampai 4B",
   "Root repair atau repair kompleks bisa 6–9 bulan; tidak ada protokol tunggal (Spang 2018)",
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps dan hamstring LSI ≥90%",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Hop test LSI ≥90%",
    "m": "hop_single",
    "ref": true
   },
   {
    "t": "Kualitas gerak baik tanpa valgus dinamis",
    "m": "less"
   },
   {
    "t": "Tanpa nyeri, bengkak, locking, atau giving way"
   }
  ],
  "exercises": [
   {
    "id": "GN11",
    "dose": "10 mnt"
   },
   {
    "id": "SX28",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×6"
   },
   {
    "id": "DA01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "DG01",
    "dose": "3×8"
   },
   {
    "id": "SX21",
    "dose": "3×8"
   },
   {
    "id": "SX22",
    "dose": "3×10"
   },
   {
    "id": "SX23",
    "dose": "3×8"
   },
   {
    "id": "KN18",
    "dose": "3×8"
   },
   {
    "id": "AK16",
    "dose": "3×6"
   },
   {
    "id": "DH01",
    "dose": "3×6"
   },
   {
    "id": "SX24",
    "dose": "3×6"
   },
   {
    "id": "KN19",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX25",
    "dose": "3×8"
   },
   {
    "id": "SX26",
    "dose": "3×6"
   },
   {
    "id": "SX27",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   }
  ]
 }
]$j$::jsonb,
 note = case when t.note like 'Disusun ulang menjadi 4 fase%' then t.note
   else 'Disusun ulang menjadi 4 fase (protokol klinik, Desember 2026). Waktu per fase hanya perkiraan; fase aktual ditetapkan berdasarkan kriteria, bukan waktu. Latihan baru kode SX01–SX28. Tetap draft: ikuti instruksi operator. Tidak ada protokol repair meniskus tunggal; pembatasan bergantung jenis robekan, teknik, dan operator.' || coalesce(' Catatan template sebelumnya: ' || t.note, '') end,
 source_refs = coalesce(t.source_refs,'[]'::jsonb) || (select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements($j$[
 {
  "t": "Spang 2018, rehabilitasi setelah repair meniskus (systematic review)",
  "u": "https://pubmed.ncbi.nlm.nih.gov/29682310/"
 },
 {
  "t": "Calanna 2022, protokol isolated meniscal repair",
  "u": "https://pmc.ncbi.nlm.nih.gov/articles/PMC9385921/"
 }
]$j$::jsonb) x
    where not exists (select 1 from jsonb_array_elements(coalesce(t.source_refs,'[]'::jsonb)) y where y->>'u' = x->>'u')),
 updated_at = now()
where t.clinic_id is null and t.procedure_code = 'meniscus_repair';

-- ---- Meniscectomy parsial
insert into public.postop_protocol_templates (clinic_id, region, procedure_code, name, note, phases, source_refs, review_status)
select null,'knee','meniscectomy','Meniscectomy parsial','Disusun ulang menjadi 4 fase (protokol klinik, Desember 2026). Waktu per fase hanya perkiraan; fase aktual ditetapkan berdasarkan kriteria, bukan waktu. Latihan baru kode SX01–SX28. Tetap draft: ikuti instruksi operator. Jalur cepat; return to sport berbasis kriteria (protokol institusi 9–12 minggu dengan quadriceps index >95%).',
$j$[
 {
  "key": "f1_activate",
  "label": "Fase 1: Aktivasi",
  "weeks": [
   0,
   2
  ],
  "goals": [
   "Kendalikan bengkak",
   "ROM penuh",
   "Aktivasi quadriceps"
  ],
  "restrictions": [
   "Ikuti instruksi operator (jenis graft, repair atau meniscectomy, lesi root/radial, brace, tindakan tambahan); instruksi operator menimpa template ini",
   "WBAT; tidak ada pembatasan ROM atau weight bearing khusus",
   "Hindari jongkok dalam dan twisting sampai bengkak reda",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "ROM penuh",
    "m": "rom_flex"
   },
   {
    "t": "Bengkak terkendali",
    "m": "swelling_girth"
   },
   {
    "t": "SLR tanpa lag"
   }
  ],
  "exercises": [
   {
    "id": "AK02",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   },
   {
    "id": "KN01",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "HP17",
    "dose": "3×10"
   },
   {
    "id": "HP01",
    "dose": "3×10"
   },
   {
    "id": "SX01",
    "dose": "5 mnt"
   },
   {
    "id": "SX03",
    "dose": "2 mnt"
   },
   {
    "id": "HP03",
    "dose": "3×12"
   },
   {
    "id": "HP09",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX04",
    "dose": "3×12"
   },
   {
    "id": "PP01",
    "dose": "3×12"
   },
   {
    "id": "HP02",
    "dose": "2×12"
   },
   {
    "id": "SX05",
    "dose": "3×15 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×8"
   },
   {
    "id": "SX07",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX08",
    "dose": "5×10 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×10"
   },
   {
    "id": "SX10",
    "dose": "3×15 dtk"
   },
   {
    "id": "SX11",
    "dose": "3×12"
   },
   {
    "id": "GN02",
    "dose": "10 mnt"
   }
  ]
 },
 {
  "key": "f2_strength_start",
  "label": "Fase 2: Penguatan awal",
  "weeks": [
   2,
   4
  ],
  "goals": [
   "Gait normal, tanpa efusi",
   "Kekuatan dan keseimbangan dasar"
  ],
  "restrictions": [
   "Naikkan beban bertahap, awasi bengkak",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Jalan normal tanpa limp"
   },
   {
    "t": "Tanpa efusi",
    "m": "swelling_girth"
   }
  ],
  "exercises": [
   {
    "id": "GN02",
    "dose": "10 mnt"
   },
   {
    "id": "HP14",
    "dose": "3×12"
   },
   {
    "id": "KN05",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "KN04",
    "dose": "3×15"
   },
   {
    "id": "LE01",
    "dose": "3×15"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "LB10",
    "dose": "3×8"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "SX12",
    "dose": "3×12"
   },
   {
    "id": "SX13",
    "dose": "2×30 dtk"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "VS04",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX14",
    "dose": "2×8"
   },
   {
    "id": "KN01",
    "dose": "3×12"
   },
   {
    "id": "CB01",
    "dose": "3×15"
   },
   {
    "id": "SX05",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×10"
   },
   {
    "id": "SX08",
    "dose": "5×15 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×15"
   },
   {
    "id": "SX10",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX11",
    "dose": "3×15"
   },
   {
    "id": "HP03",
    "dose": "3×15"
   },
   {
    "id": "SX04",
    "dose": "3×15"
   },
   {
    "id": "PP01",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   }
  ]
 },
 {
  "key": "f3_strength",
  "label": "Fase 3: Penguatan dan kontrol",
  "weeks": [
   4,
   6
  ],
  "goals": [
   "Kekuatan quadriceps dan hamstring",
   "Kontrol dinamis",
   "Lari ringan bila tanpa bengkak"
  ],
  "restrictions": [
   "Lari ringan hanya bila tanpa bengkak dan nyeri",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps index mendekati sisi sehat",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Single-leg squat terkontrol"
   }
  ],
  "exercises": [
   {
    "id": "SX15",
    "dose": "3×12"
   },
   {
    "id": "SX16",
    "dose": "3×12"
   },
   {
    "id": "SX17",
    "dose": "3×12"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "HP13",
    "dose": "3×10"
   },
   {
    "id": "SX18",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×10"
   },
   {
    "id": "KN08",
    "dose": "3×10"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "AN01",
    "dose": "3×10"
   },
   {
    "id": "SX19",
    "dose": "3×10"
   },
   {
    "id": "DL01",
    "dose": "3×12"
   },
   {
    "id": "DF01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "KN09",
    "dose": "3×8"
   },
   {
    "id": "LU01",
    "dose": "3×8"
   },
   {
    "id": "CK01",
    "dose": "3×8"
   },
   {
    "id": "CG01",
    "dose": "3×8"
   },
   {
    "id": "SX14",
    "dose": "3×10"
   },
   {
    "id": "HP12",
    "dose": "3×10"
   },
   {
    "id": "LB11",
    "dose": "3×20 dtk"
   },
   {
    "id": "LB12",
    "dose": "3×30 dtk"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX20",
    "dose": "3×10"
   },
   {
    "id": "AK17",
    "dose": "3×5"
   },
   {
    "id": "GN02",
    "dose": "15 mnt"
   }
  ]
 },
 {
  "key": "f4_run_return",
  "label": "Fase 4: Lari sampai kembali ke olahraga",
  "weeks": [
   6,
   12
  ],
  "goals": [
   "4A (±6–8 minggu): lari, plyometrics dasar, agility",
   "4B (±8–12 minggu): cutting, hop test, latihan spesifik olahraga"
  ],
  "restrictions": [
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps index ≥90–95%",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Tanpa nyeri, bengkak, atau giving way"
   },
   {
    "t": "Gerak fungsional baik"
   }
  ],
  "exercises": [
   {
    "id": "GN11",
    "dose": "10 mnt"
   },
   {
    "id": "SX28",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×6"
   },
   {
    "id": "DA01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "DG01",
    "dose": "3×8"
   },
   {
    "id": "SX21",
    "dose": "3×8"
   },
   {
    "id": "SX22",
    "dose": "3×10"
   },
   {
    "id": "SX23",
    "dose": "3×8"
   },
   {
    "id": "KN18",
    "dose": "3×8"
   },
   {
    "id": "AK16",
    "dose": "3×6"
   },
   {
    "id": "DH01",
    "dose": "3×6"
   },
   {
    "id": "SX24",
    "dose": "3×6"
   },
   {
    "id": "KN19",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX25",
    "dose": "3×8"
   },
   {
    "id": "SX26",
    "dose": "3×6"
   },
   {
    "id": "SX27",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   }
  ]
 }
]$j$::jsonb,
$j$[
 {
  "t": "Mass General Brigham: protokol meniscectomy",
  "u": "https://www.massgeneralbrigham.org/content/dam/unified-xwalk/pdf/patient-education/english/rehabilitation-protocol-for-meniscectomy.pdf"
 }
]$j$::jsonb,'draft'
where not exists (select 1 from public.postop_protocol_templates where clinic_id is null and procedure_code='meniscectomy');

-- ---- Rekonstruksi PCL
update public.postop_protocol_templates t set
 phases = $j$[
 {
  "key": "f1_protect",
  "label": "Fase 1: Proteksi graft",
  "weeks": [
   0,
   6
  ],
  "goals": [
   "Lindungi graft PCL",
   "Kendalikan bengkak dan nyeri",
   "Ekstensi penuh, fleksi bertahap sampai 90° (prone passive flexion)",
   "Aktivasi quadriceps"
  ],
  "restrictions": [
   "Ikuti instruksi operator (jenis graft, repair atau meniscectomy, lesi root/radial, brace, tindakan tambahan); instruksi operator menimpa template ini",
   "Brace terkunci ekstensi untuk jalan",
   "NWB atau PWB 2–4 minggu, lalu bertahap sesuai operator",
   "ROM fleksi 0–90° lewat prone passive flexion, tanpa fleksi aktif",
   "Lindungi graft dari gaya posterior tibia: tanpa hamstring aktif atau resisten, tanpa posterior sag (tibia ditopang pada latihan telentang dan miring)",
   "Tanpa fleksi dalam berbeban",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Ekstensi penuh",
    "m": "rom_ext"
   },
   {
    "t": "Fleksi bertahap sesuai batas operator",
    "m": "rom_flex"
   },
   {
    "t": "Bengkak terkendali",
    "m": "swelling_girth"
   },
   {
    "t": "SLR tanpa lag dengan brace terkunci"
   }
  ],
  "exercises": [
   {
    "id": "AK02",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   },
   {
    "id": "KN01",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "HP17",
    "dose": "3×10"
   },
   {
    "id": "SX02",
    "dose": "10×tahan 10 dtk"
   },
   {
    "id": "SX01",
    "dose": "5 mnt"
   },
   {
    "id": "SX03",
    "dose": "2 mnt"
   },
   {
    "id": "HP03",
    "dose": "3×12"
   },
   {
    "id": "HP09",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX04",
    "dose": "3×12"
   },
   {
    "id": "HP02",
    "dose": "2×12"
   },
   {
    "id": "SX05",
    "dose": "3×15 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×8"
   },
   {
    "id": "SX08",
    "dose": "5×10 dtk"
   },
   {
    "id": "SX10",
    "dose": "3×15 dtk"
   }
  ]
 },
 {
  "key": "f2_weightbear",
  "label": "Fase 2: Menumpu beban dan ROM penuh",
  "weeks": [
   6,
   12
  ],
  "goals": [
   "Weight bearing penuh, lepas brace bertahap",
   "ROM penuh",
   "Gait normal"
  ],
  "restrictions": [
   "Closed chain maksimal 0–60°",
   "Belum ada hamstring aktif atau resisten",
   "Lindungi graft dari gaya posterior tibia: tanpa hamstring aktif atau resisten, tanpa posterior sag (tibia ditopang pada latihan telentang dan miring)",
   "Hindari fleksi dalam berbeban",
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Jalan normal tanpa alat bantu"
   },
   {
    "t": "ROM penuh",
    "m": "rom_flex"
   },
   {
    "t": "Tanpa efusi berarti",
    "m": "swelling_girth"
   },
   {
    "t": "SLR tanpa lag"
   }
  ],
  "exercises": [
   {
    "id": "GN02",
    "dose": "10 mnt"
   },
   {
    "id": "HP14",
    "dose": "3×12"
   },
   {
    "id": "KN05",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "KN04",
    "dose": "3×15"
   },
   {
    "id": "LE01",
    "dose": "3×15"
   },
   {
    "id": "LB10",
    "dose": "3×8"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "SX12",
    "dose": "3×12"
   },
   {
    "id": "SX13",
    "dose": "2×30 dtk"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "VS04",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX14",
    "dose": "2×8"
   },
   {
    "id": "KN01",
    "dose": "3×12"
   },
   {
    "id": "CB01",
    "dose": "3×15"
   },
   {
    "id": "SX05",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×10"
   },
   {
    "id": "SX08",
    "dose": "5×15 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×15"
   },
   {
    "id": "SX10",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX11",
    "dose": "3×15"
   },
   {
    "id": "HP03",
    "dose": "3×15"
   },
   {
    "id": "SX04",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   }
  ]
 },
 {
  "key": "f3_strength",
  "label": "Fase 3: Penguatan dan kontrol",
  "weeks": [
   12,
   26
  ],
  "goals": [
   "Kekuatan quadriceps penuh",
   "Hamstring mulai ringan dan terkontrol",
   "Kontrol dinamis lutut"
  ],
  "restrictions": [
   "Squat dan leg press sampai 90°, lunge range terbatas",
   "Hamstring mulai ringan dan terkontrol, naik bertahap tanpa nyeri dan tanpa posterior sag",
   "Tanpa twisting berlebihan atau jongkok dalam",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps LSI >70–80%",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Tanpa posterior sag bermakna (dinilai operator atau terapis)"
   },
   {
    "t": "Single-leg squat terkontrol"
   }
  ],
  "exercises": [
   {
    "id": "SX15",
    "dose": "3×12"
   },
   {
    "id": "SX16",
    "dose": "3×12"
   },
   {
    "id": "SX17",
    "dose": "3×12"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "HP13",
    "dose": "3×10"
   },
   {
    "id": "SX18",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×10"
   },
   {
    "id": "KN08",
    "dose": "3×10"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "AN01",
    "dose": "3×10"
   },
   {
    "id": "SX19",
    "dose": "3×10"
   },
   {
    "id": "DL01",
    "dose": "3×12"
   },
   {
    "id": "DF01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "KN09",
    "dose": "3×8"
   },
   {
    "id": "LU01",
    "dose": "3×8"
   },
   {
    "id": "CK01",
    "dose": "3×8"
   },
   {
    "id": "CG01",
    "dose": "3×8"
   },
   {
    "id": "SX14",
    "dose": "3×10"
   },
   {
    "id": "HP12",
    "dose": "3×10"
   },
   {
    "id": "LB11",
    "dose": "3×20 dtk"
   },
   {
    "id": "LB12",
    "dose": "3×30 dtk"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX20",
    "dose": "3×10"
   },
   {
    "id": "AK17",
    "dose": "3×5"
   },
   {
    "id": "GN02",
    "dose": "15 mnt"
   }
  ]
 },
 {
  "key": "f4_run_return",
  "label": "Fase 4: Lari sampai kembali ke olahraga",
  "weeks": [
   26,
   52
  ],
  "goals": [
   "4A (±6–9 bulan): lari bertahap, penguatan berat, plyometrics",
   "4B (±9–12+ bulan): cutting, hop test, latihan spesifik olahraga"
  ],
  "restrictions": [
   "Lari dimulai ±6 bulan hanya bila kriteria terpenuhi (kadang 4–6 bulan)",
   "Cutting dan kontak ditunda sampai 4B",
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps dan hamstring LSI ≥90%",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Hop test LSI ≥90%",
    "m": "hop_single",
    "ref": true
   },
   {
    "t": "Tanpa posterior sag bermakna"
   },
   {
    "t": "Tanpa nyeri, bengkak, atau giving way; 9–12 bulan sejak operasi"
   }
  ],
  "exercises": [
   {
    "id": "GN11",
    "dose": "10 mnt"
   },
   {
    "id": "SX28",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×6"
   },
   {
    "id": "DA01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "DG01",
    "dose": "3×8"
   },
   {
    "id": "SX21",
    "dose": "3×8"
   },
   {
    "id": "SX22",
    "dose": "3×10"
   },
   {
    "id": "SX23",
    "dose": "3×8"
   },
   {
    "id": "KN18",
    "dose": "3×8"
   },
   {
    "id": "AK16",
    "dose": "3×6"
   },
   {
    "id": "DH01",
    "dose": "3×6"
   },
   {
    "id": "SX24",
    "dose": "3×6"
   },
   {
    "id": "KN19",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX25",
    "dose": "3×8"
   },
   {
    "id": "SX26",
    "dose": "3×6"
   },
   {
    "id": "SX27",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   }
  ]
 }
]$j$::jsonb,
 note = case when t.note like 'Disusun ulang menjadi 4 fase%' then t.note
   else 'Disusun ulang menjadi 4 fase (protokol klinik, Desember 2026). Waktu per fase hanya perkiraan; fase aktual ditetapkan berdasarkan kriteria, bukan waktu. Latihan baru kode SX01–SX28. Tetap draft: ikuti instruksi operator. Bukti protokol PCL terbatas dan sering diadaptasi dari ACL.' || coalesce(' Catatan template sebelumnya: ' || t.note, '') end,
 source_refs = coalesce(t.source_refs,'[]'::jsonb) || (select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements($j$[
 {
  "t": "Simhal 2021, review protokol pasca rekonstruksi PCL",
  "u": "https://pesquisa.bvsalud.org/ses/resource/pt/mdl-33972484"
 },
 {
  "t": "Cury 2012, rehabilitasi pasca rekonstruksi PCL, Rev Bras Ortop",
  "u": "https://scielo.br/pdf/rbort/v47n4/en_03.pdf"
 }
]$j$::jsonb) x
    where not exists (select 1 from jsonb_array_elements(coalesce(t.source_refs,'[]'::jsonb)) y where y->>'u' = x->>'u')),
 updated_at = now()
where t.clinic_id is null and t.procedure_code = 'pcl_recon';

-- ---- Rekonstruksi ACL + repair meniskus
update public.postop_protocol_templates t set
 phases = $j$[
 {
  "key": "f1_protect",
  "label": "Fase 1: Proteksi graft dan jahitan",
  "weeks": [
   0,
   6
  ],
  "goals": [
   "Lindungi graft ACL dan jahitan meniskus",
   "Ekstensi penuh tetap prioritas",
   "Fleksi bertahap sampai 90°",
   "Aktivasi quadriceps"
  ],
  "restrictions": [
   "Ikuti instruksi operator (jenis graft, repair atau meniscectomy, lesi root/radial, brace, tindakan tambahan); instruksi operator menimpa template ini",
   "NWB atau toe-touch 4–6 minggu (root repair 6 minggu)",
   "ROM dibatasi 0–90°; tanpa beban dengan lutut fleksi, tanpa twisting",
   "Graft hamstring: tanpa hamstring curl aktif sampai ±6 minggu; hamstring set hanya submaksimal dan tanpa nyeri",
   "Seated calf raise berbeban ditunda sampai weight bearing diizinkan",
   "Restriksi awal mengikuti repair meniskus; progresi lari dan lompat mengikuti ACL; pakai yang paling restriktif",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Ekstensi penuh",
    "m": "rom_ext"
   },
   {
    "t": "Bengkak terkendali",
    "m": "swelling_girth"
   },
   {
    "t": "Nyeri terkontrol",
    "m": "nprs"
   },
   {
    "t": "SLR tanpa lag"
   }
  ],
  "exercises": [
   {
    "id": "AK02",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   },
   {
    "id": "KN01",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "HP17",
    "dose": "3×10"
   },
   {
    "id": "HP01",
    "dose": "3×10"
   },
   {
    "id": "SX01",
    "dose": "5 mnt"
   },
   {
    "id": "SX03",
    "dose": "2 mnt"
   },
   {
    "id": "HP03",
    "dose": "3×12"
   },
   {
    "id": "HP09",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX04",
    "dose": "3×12"
   },
   {
    "id": "PP01",
    "dose": "3×12"
   },
   {
    "id": "HP02",
    "dose": "2×12"
   },
   {
    "id": "SX05",
    "dose": "3×15 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×8"
   },
   {
    "id": "SX07",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX08",
    "dose": "5×10 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×10"
   },
   {
    "id": "SX10",
    "dose": "3×15 dtk"
   }
  ]
 },
 {
  "key": "f2_weightbear",
  "label": "Fase 2: Menumpu beban dan ROM penuh",
  "weeks": [
   6,
   12
  ],
  "goals": [
   "Weight bearing penuh bertahap",
   "ROM penuh",
   "Gait normal"
  ],
  "restrictions": [
   "Closed chain maksimal 0–60°",
   "Fleksi >90° dengan beban dihindari sampai ±12 minggu",
   "Tanpa twisting atau pivot",
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Jalan normal tanpa alat bantu"
   },
   {
    "t": "ROM penuh",
    "m": "rom_flex"
   },
   {
    "t": "Tanpa efusi berarti",
    "m": "swelling_girth"
   }
  ],
  "exercises": [
   {
    "id": "GN02",
    "dose": "10 mnt"
   },
   {
    "id": "HP14",
    "dose": "3×12"
   },
   {
    "id": "KN05",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "KN04",
    "dose": "3×15"
   },
   {
    "id": "LE01",
    "dose": "3×15"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "LB10",
    "dose": "3×8"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "SX12",
    "dose": "3×12"
   },
   {
    "id": "SX13",
    "dose": "2×30 dtk"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "VS04",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX14",
    "dose": "2×8"
   },
   {
    "id": "KN01",
    "dose": "3×12"
   },
   {
    "id": "CB01",
    "dose": "3×15"
   },
   {
    "id": "SX05",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×10"
   },
   {
    "id": "SX08",
    "dose": "5×15 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×15"
   },
   {
    "id": "SX10",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX11",
    "dose": "3×15"
   },
   {
    "id": "HP03",
    "dose": "3×15"
   },
   {
    "id": "SX04",
    "dose": "3×15"
   },
   {
    "id": "PP01",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   }
  ]
 },
 {
  "key": "f3_strength",
  "label": "Fase 3: Penguatan dan kontrol",
  "weeks": [
   12,
   22
  ],
  "goals": [
   "Kekuatan quadriceps dan hamstring",
   "Kontrol dinamis"
  ],
  "restrictions": [
   "Squat dan leg press sampai 90°",
   "Lunge dan split squat dengan range terbatas",
   "Hamstring curl ringan, naik bertahap",
   "Tanpa twisting, pivot, atau jongkok dalam",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps LSI >70–80%",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Single-leg squat terkontrol tanpa valgus"
   },
   {
    "t": "Tanpa efusi dan ROM penuh",
    "m": "swelling_girth"
   }
  ],
  "exercises": [
   {
    "id": "SX15",
    "dose": "3×12"
   },
   {
    "id": "SX16",
    "dose": "3×12"
   },
   {
    "id": "SX17",
    "dose": "3×12"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "HP13",
    "dose": "3×10"
   },
   {
    "id": "SX18",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×10"
   },
   {
    "id": "KN08",
    "dose": "3×10"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "AN01",
    "dose": "3×10"
   },
   {
    "id": "SX19",
    "dose": "3×10"
   },
   {
    "id": "DL01",
    "dose": "3×12"
   },
   {
    "id": "DF01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "KN09",
    "dose": "3×8"
   },
   {
    "id": "LU01",
    "dose": "3×8"
   },
   {
    "id": "CK01",
    "dose": "3×8"
   },
   {
    "id": "CG01",
    "dose": "3×8"
   },
   {
    "id": "SX14",
    "dose": "3×10"
   },
   {
    "id": "HP12",
    "dose": "3×10"
   },
   {
    "id": "LB11",
    "dose": "3×20 dtk"
   },
   {
    "id": "LB12",
    "dose": "3×30 dtk"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX20",
    "dose": "3×10"
   },
   {
    "id": "AK17",
    "dose": "3×5"
   },
   {
    "id": "GN02",
    "dose": "15 mnt"
   }
  ]
 },
 {
  "key": "f4_run_return",
  "label": "Fase 4: Lari sampai kembali ke olahraga",
  "weeks": [
   22,
   52
  ],
  "goals": [
   "4A (±5–8 bulan): lari bertahap, penguatan berat, plyometrics, agility",
   "4B (±8–12 bulan): cutting, hop test, latihan spesifik olahraga"
  ],
  "restrictions": [
   "Lari tidak dimulai sebelum ±5–6 bulan dan hanya bila kriteria terpenuhi",
   "Cutting dan pivot ditunda sampai 4B",
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps dan hamstring LSI ≥90%",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Hop test LSI ≥90%",
    "m": "hop_single",
    "ref": true
   },
   {
    "t": "Kualitas gerak baik, ACL-RSI baik",
    "m": "acl_rsi",
    "ref": true
   },
   {
    "t": "Tanpa nyeri, bengkak, locking, atau giving way; 9–12 bulan sejak operasi"
   }
  ],
  "exercises": [
   {
    "id": "GN11",
    "dose": "10 mnt"
   },
   {
    "id": "SX28",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×6"
   },
   {
    "id": "DA01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "DG01",
    "dose": "3×8"
   },
   {
    "id": "SX21",
    "dose": "3×8"
   },
   {
    "id": "SX22",
    "dose": "3×10"
   },
   {
    "id": "SX23",
    "dose": "3×8"
   },
   {
    "id": "KN18",
    "dose": "3×8"
   },
   {
    "id": "AK16",
    "dose": "3×6"
   },
   {
    "id": "DH01",
    "dose": "3×6"
   },
   {
    "id": "SX24",
    "dose": "3×6"
   },
   {
    "id": "KN19",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX25",
    "dose": "3×8"
   },
   {
    "id": "SX26",
    "dose": "3×6"
   },
   {
    "id": "SX27",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   }
  ]
 }
]$j$::jsonb,
 note = case when t.note like 'Disusun ulang menjadi 4 fase%' then t.note
   else 'Disusun ulang menjadi 4 fase (protokol klinik, Desember 2026). Waktu per fase hanya perkiraan; fase aktual ditetapkan berdasarkan kriteria, bukan waktu. Latihan baru kode SX01–SX28. Tetap draft: ikuti instruksi operator. Restriksi awal mengikuti repair meniskus, progresi lari dan lompat mengikuti ACL; tidak ada studi head-to-head, bukti kombinasi terbatas.' || coalesce(' Catatan template sebelumnya: ' || t.note, '') end,
 source_refs = coalesce(t.source_refs,'[]'::jsonb) || (select coalesce(jsonb_agg(x),'[]'::jsonb) from jsonb_array_elements($j$[
 {
  "t": "Review rehabilitasi repair root meniskus lateral + ACLR, 2025",
  "u": "https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12616272/"
 },
 {
  "t": "Apakah ACLR melindungi meniskus dan repairnya? (systematic review)",
  "u": "https://pubmed.ncbi.nlm.nih.gov/32782901/"
 },
 {
  "t": "Aspetar clinical practice guideline on rehabilitation after ACLR, BJSM 2023",
  "u": "https://pubmed.ncbi.nlm.nih.gov/36731908/"
 }
]$j$::jsonb) x
    where not exists (select 1 from jsonb_array_elements(coalesce(t.source_refs,'[]'::jsonb)) y where y->>'u' = x->>'u')),
 updated_at = now()
where t.clinic_id is null and t.procedure_code = 'acl_meniscus_repair';

-- ---- Rekonstruksi PCL + repair meniskus
insert into public.postop_protocol_templates (clinic_id, region, procedure_code, name, note, phases, source_refs, review_status)
select null,'knee','pcl_meniscus_repair','Rekonstruksi PCL + repair meniskus','Disusun ulang menjadi 4 fase (protokol klinik, Desember 2026). Waktu per fase hanya perkiraan; fase aktual ditetapkan berdasarkan kriteria, bukan waktu. Latihan baru kode SX01–SX28. Tetap draft: ikuti instruksi operator. Tidak ada acuan khusus kombinasi ini; protokol adalah gabungan pembatasan PCL dan repair meniskus.',
$j$[
 {
  "key": "f1_protect",
  "label": "Fase 1: Proteksi ganda (graft PCL dan jahitan)",
  "weeks": [
   0,
   6
  ],
  "goals": [
   "Lindungi graft PCL dan jahitan meniskus",
   "Ekstensi penuh, fleksi bertahap sampai 90° (prone passive flexion)",
   "Aktivasi quadriceps"
  ],
  "restrictions": [
   "Ikuti instruksi operator (jenis graft, repair atau meniscectomy, lesi root/radial, brace, tindakan tambahan); instruksi operator menimpa template ini",
   "Brace terkunci ekstensi",
   "NWB atau toe-touch 4–6 minggu",
   "ROM fleksi 0–90° lewat prone passive flexion, tanpa fleksi aktif",
   "Lindungi graft dari gaya posterior tibia: tanpa hamstring aktif atau resisten, tanpa posterior sag (tibia ditopang pada latihan telentang dan miring)",
   "Tanpa fleksi dalam berbeban dan tanpa twisting",
   "Gabungan pembatasan PCL dan repair meniskus; tidak ada acuan khusus kombinasi ini, pakai yang paling restriktif",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Ekstensi penuh",
    "m": "rom_ext"
   },
   {
    "t": "Fleksi bertahap sesuai batas operator",
    "m": "rom_flex"
   },
   {
    "t": "Bengkak terkendali",
    "m": "swelling_girth"
   },
   {
    "t": "SLR tanpa lag dengan brace terkunci"
   }
  ],
  "exercises": [
   {
    "id": "AK02",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   },
   {
    "id": "KN01",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "HP17",
    "dose": "3×10"
   },
   {
    "id": "SX02",
    "dose": "10×tahan 10 dtk"
   },
   {
    "id": "SX01",
    "dose": "5 mnt"
   },
   {
    "id": "SX03",
    "dose": "2 mnt"
   },
   {
    "id": "HP03",
    "dose": "3×12"
   },
   {
    "id": "HP09",
    "dose": "10×tahan 5 dtk"
   },
   {
    "id": "SX04",
    "dose": "3×12"
   },
   {
    "id": "HP02",
    "dose": "2×12"
   },
   {
    "id": "SX05",
    "dose": "3×15 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×8"
   },
   {
    "id": "SX08",
    "dose": "5×10 dtk"
   },
   {
    "id": "SX10",
    "dose": "3×15 dtk"
   }
  ]
 },
 {
  "key": "f2_weightbear",
  "label": "Fase 2: Menumpu beban dan ROM penuh",
  "weeks": [
   6,
   12
  ],
  "goals": [
   "Weight bearing bertahap, lepas brace sesuai operator",
   "ROM penuh",
   "Gait normal"
  ],
  "restrictions": [
   "Closed chain maksimal 0–60°",
   "Fleksi dalam berbeban dihindari sampai ±12 minggu",
   "Belum ada hamstring aktif atau resisten",
   "Tanpa twisting atau pivot",
   "Lindungi graft dari gaya posterior tibia: tanpa hamstring aktif atau resisten, tanpa posterior sag (tibia ditopang pada latihan telentang dan miring)",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Jalan normal tanpa alat bantu"
   },
   {
    "t": "ROM penuh",
    "m": "rom_flex"
   },
   {
    "t": "Tanpa efusi berarti",
    "m": "swelling_girth"
   }
  ],
  "exercises": [
   {
    "id": "GN02",
    "dose": "10 mnt"
   },
   {
    "id": "HP14",
    "dose": "3×12"
   },
   {
    "id": "KN05",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "KN04",
    "dose": "3×15"
   },
   {
    "id": "LE01",
    "dose": "3×15"
   },
   {
    "id": "LB10",
    "dose": "3×8"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "SX12",
    "dose": "3×12"
   },
   {
    "id": "SX13",
    "dose": "2×30 dtk"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "VS04",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX14",
    "dose": "2×8"
   },
   {
    "id": "KN01",
    "dose": "3×12"
   },
   {
    "id": "CB01",
    "dose": "3×15"
   },
   {
    "id": "SX05",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX06",
    "dose": "3×10"
   },
   {
    "id": "SX08",
    "dose": "5×15 dtk"
   },
   {
    "id": "SX09",
    "dose": "3×15"
   },
   {
    "id": "SX10",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX11",
    "dose": "3×15"
   },
   {
    "id": "HP03",
    "dose": "3×15"
   },
   {
    "id": "SX04",
    "dose": "3×15"
   },
   {
    "id": "BW01",
    "dose": "3×15"
   }
  ]
 },
 {
  "key": "f3_strength",
  "label": "Fase 3: Penguatan dan kontrol",
  "weeks": [
   12,
   26
  ],
  "goals": [
   "Kekuatan quadriceps penuh",
   "Hamstring mulai ringan dan terkontrol",
   "Kontrol dinamis"
  ],
  "restrictions": [
   "Squat dan leg press sampai 90°, lunge range terbatas",
   "Hamstring mulai ringan dan terkontrol tanpa posterior sag",
   "Tanpa twisting, pivot, atau jongkok dalam",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps LSI >70–80%",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Tanpa posterior sag bermakna"
   },
   {
    "t": "Single-leg squat terkontrol"
   }
  ],
  "exercises": [
   {
    "id": "SX15",
    "dose": "3×12"
   },
   {
    "id": "SX16",
    "dose": "3×12"
   },
   {
    "id": "SX17",
    "dose": "3×12"
   },
   {
    "id": "KN07",
    "dose": "3×10"
   },
   {
    "id": "HP13",
    "dose": "3×10"
   },
   {
    "id": "SX18",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×10"
   },
   {
    "id": "KN08",
    "dose": "3×10"
   },
   {
    "id": "GL01",
    "dose": "3×12"
   },
   {
    "id": "AN01",
    "dose": "3×10"
   },
   {
    "id": "SX19",
    "dose": "3×10"
   },
   {
    "id": "DL01",
    "dose": "3×12"
   },
   {
    "id": "DF01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "KN09",
    "dose": "3×8"
   },
   {
    "id": "LU01",
    "dose": "3×8"
   },
   {
    "id": "CK01",
    "dose": "3×8"
   },
   {
    "id": "CG01",
    "dose": "3×8"
   },
   {
    "id": "SX14",
    "dose": "3×10"
   },
   {
    "id": "HP12",
    "dose": "3×10"
   },
   {
    "id": "LB11",
    "dose": "3×20 dtk"
   },
   {
    "id": "LB12",
    "dose": "3×30 dtk"
   },
   {
    "id": "LB09",
    "dose": "3×8"
   },
   {
    "id": "AK10",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX20",
    "dose": "3×10"
   },
   {
    "id": "AK17",
    "dose": "3×5"
   },
   {
    "id": "GN02",
    "dose": "15 mnt"
   }
  ]
 },
 {
  "key": "f4_run_return",
  "label": "Fase 4: Lari sampai kembali ke olahraga",
  "weeks": [
   26,
   52
  ],
  "goals": [
   "4A (±6–9 bulan): lari, penguatan berat, plyometrics",
   "4B (±9–12+ bulan): cutting, hop test, latihan spesifik olahraga"
  ],
  "restrictions": [
   "Lari tidak dimulai sebelum ±6 bulan dan hanya bila kriteria terpenuhi",
   "Cutting dan kontak ditunda sampai 4B",
   "Jangan putuskan naik fase atau kembali ke olahraga hanya berdasarkan waktu",
   "Hentikan atau turunkan beban bila nyeri, bengkak, locking, atau giving way bertambah"
  ],
  "criteria": [
   {
    "t": "Quadriceps dan hamstring LSI ≥90%",
    "m": "quad_strength",
    "ref": true
   },
   {
    "t": "Hop test LSI ≥90%",
    "m": "hop_single",
    "ref": true
   },
   {
    "t": "Tanpa posterior sag bermakna"
   },
   {
    "t": "Tanpa nyeri, bengkak, locking, atau giving way; 9–12+ bulan sejak operasi"
   }
  ],
  "exercises": [
   {
    "id": "GN11",
    "dose": "10 mnt"
   },
   {
    "id": "SX28",
    "dose": "3×8"
   },
   {
    "id": "HP18",
    "dose": "3×6"
   },
   {
    "id": "DA01",
    "dose": "3×8"
   },
   {
    "id": "KN10",
    "dose": "3×8"
   },
   {
    "id": "DG01",
    "dose": "3×8"
   },
   {
    "id": "SX21",
    "dose": "3×8"
   },
   {
    "id": "SX22",
    "dose": "3×10"
   },
   {
    "id": "SX23",
    "dose": "3×8"
   },
   {
    "id": "KN18",
    "dose": "3×8"
   },
   {
    "id": "AK16",
    "dose": "3×6"
   },
   {
    "id": "DH01",
    "dose": "3×6"
   },
   {
    "id": "SX24",
    "dose": "3×6"
   },
   {
    "id": "KN19",
    "dose": "3×30 dtk"
   },
   {
    "id": "SX25",
    "dose": "3×8"
   },
   {
    "id": "SX26",
    "dose": "3×6"
   },
   {
    "id": "SX27",
    "dose": "3×30 dtk"
   },
   {
    "id": "KN17",
    "dose": "3×30 dtk"
   }
  ]
 }
]$j$::jsonb,
$j$[
 {
  "t": "Simhal 2021, review protokol pasca rekonstruksi PCL",
  "u": "https://pesquisa.bvsalud.org/ses/resource/pt/mdl-33972484"
 },
 {
  "t": "Spang 2018, rehabilitasi setelah repair meniskus (systematic review)",
  "u": "https://pubmed.ncbi.nlm.nih.gov/29682310/"
 }
]$j$::jsonb,'draft'
where not exists (select 1 from public.postop_protocol_templates where clinic_id is null and procedure_code='pcl_meniscus_repair');

-- Pemeriksaan: semua id latihan di template harus ada di katalog (gagal = migrasi dibatalkan).
do $chk$ declare missing text; begin
  select string_agg(distinct e->>'id', ', ') into missing
  from public.postop_protocol_templates t, jsonb_array_elements(t.phases) p, jsonb_array_elements(coalesce(p->'exercises','[]'::jsonb)) e
  where t.clinic_id is null and t.procedure_code in ('acl_recon','meniscus_repair','meniscectomy','pcl_recon','acl_meniscus_repair','pcl_meniscus_repair')
    and not exists (select 1 from public.plan_exercises x where x.id = e->>'id');
  if missing is not null then raise exception 'Latihan tidak ada di katalog: %', missing; end if;
end $chk$;
