// Target terapi khas per diagnosa: tampil paling atas di saran target SOAP, sebelum target dari temuan pemeriksaan.
// Setiap diagnosa di operational_options wajib punya kelompok di sini (scripts/test-target-diagnosa.mjs).
// Teksnya dibaca juga oleh pasien di aplikasi pasien: bahasa sehari-hari, terukur, tanpa janji sembuh.
// Isi klinisnya diperiksa pemilik klinik; jangan mengubah target tanpa persetujuannya.

/** Tempat target nyeri: diisi angka nyeri hari ini oleh suggestGoals, dibuang bila nyerinya 0. */
export const NYERI = '#nyeri';
// Target yang sudah tercapai menurut Objective tidak ditawarkan: [teks, tercapai(keadaan)].
const bila = (teks, tercapai) => ({ teks, tercapai });

const DAFTAR = [];
/** k(id, nama kelompok, acuan pedoman, diagnosa dipisah '|', target berurutan). Tiga pertama langsung terlihat di form. */
const k = (id, nama, acuan, diagnosa, target) => DAFTAR.push({ id, nama, acuan, target, diagnosa: diagnosa.split('|').map((d) => d.trim().toLowerCase()).filter(Boolean) });

// ───────────────────────── Saraf ─────────────────────────
k('stroke', 'Stroke dan kelemahan separuh badan', 'AHA/ASA 2016', "stroke with hemiparesis | hemiplegia unspecified | tetraparase post stroke | craniotomy", [
  bila('Duduk tegak tanpa sandaran 10 menit tanpa bantuan', (x) => x.dudukBaik || x.transferMandiri),
  bila('Pindah dari tempat tidur ke kursi secara mandiri', (x) => x.transferMandiri),
  bila('Berdiri seimbang tanpa pegangan 1 menit', (x) => x.berdiriBaik),
  'Berjalan aman di dalam rumah, dengan atau tanpa alat bantu',
  bila('Tangan yang lemah mampu menjangkau dan menggenggam benda sehari-hari', (x) => x.lenganBaik),
  'Makan, mandi, dan berpakaian dengan bantuan sesedikit mungkin',
]);
k('cedera-saraf-tulang-belakang', 'Kelumpuhan kedua tungkai atau empat anggota gerak', 'Pedoman SCI Australia-Selandia Baru, praktik umum', 'paraplegia | quadriplegia | functional quadriplegia', [
  bila('Duduk seimbang di tepi tempat tidur atau kursi roda', (x) => x.dudukBaik),
  bila('Pindah dari tempat tidur ke kursi roda dengan bantuan sesedikit mungkin', (x) => x.transferMandiri),
  'Kulit tetap utuh, tanpa luka tekan',
  'Sendi tetap lentur, tanpa kaku menetap (kontraktur)',
  'Otot yang masih aktif bertambah kuat untuk duduk dan berpindah',
]);
k('paraparesis', 'Kelemahan kedua tungkai', 'Pedoman SCI Australia-Selandia Baru, praktik umum', 'paraparesis leg | cauda equinal syndrome', [
  bila('Pindah dari tempat tidur ke kursi secara mandiri', (x) => x.transferMandiri),
  bila('Berdiri seimbang 1 menit, dengan atau tanpa pegangan', (x) => x.berdiriBaik),
  'Berjalan aman di dalam rumah, dengan atau tanpa alat bantu',
  'Otot kedua tungkai bertambah kuat',
  'Kulit tetap utuh, tanpa luka tekan',
]);
k('parkinson', 'Parkinson', 'APTA 2022', "parkinson's disease", [
  'Berjalan dengan langkah lebih panjang, tidak menyeret kaki',
  'Bangkit dari kursi tanpa bantuan',
  'Memulai langkah dan berbalik arah tanpa tersendat',
  'Tidak jatuh selama program terapi',
  'Berdiri dan berjalan dengan postur lebih tegak',
]);
k('sklerosis-multipel', 'Multiple sclerosis', 'NICE NG220', 'multiple sclerosis', [
  'Berjalan lebih jauh dengan aman, istirahat lebih jarang',
  'Keseimbangan lebih baik, tidak jatuh selama program terapi',
  'Mampu mengatur tenaga sehingga aktivitas harian selesai tanpa kelelahan berat',
  'Otot tungkai tidak bertambah kaku dan sendi tetap lentur',
]);
k('ataksia', 'Ataksia', 'praktik umum', 'ataxia', [
  bila('Duduk dan berdiri stabil tanpa bergoyang', (x) => x.berdiriBaik),
  'Berjalan lebih stabil dan lurus, dengan atau tanpa alat bantu',
  'Gerakan tangan lebih terarah saat mengambil benda dan makan',
  'Tidak jatuh selama program terapi',
]);
k('spastik', 'Kekakuan otot (spastisitas)', 'AHA/ASA 2016', 'spasticity', [
  'Kekakuan otot berkurang sehingga anggota gerak lebih mudah digerakkan',
  'Sendi tetap lentur, tanpa kaku menetap (kontraktur)',
  'Berpakaian, membersihkan diri, dan berpindah menjadi lebih mudah',
]);
k('hipotonia', 'Tonus otot lemah pada anak (hipotonia)', 'praktik umum', 'hypotonia', [
  'Kontrol kepala dan badan lebih baik, sesuai tahap perkembangannya',
  'Mencapai tahap gerak berikutnya, misalnya berguling, duduk, atau merangkak',
  'Orang tua mampu melakukan stimulasi dan latihan di rumah dengan benar',
]);
k('jalan-jinjit', 'Jalan jinjit (toe walking)', 'praktik umum', 'toe walking', [
  'Berjalan dengan tumit menapak lebih dulu',
  'Pergelangan kaki dapat ditekuk ke atas minimal 10° dengan lutut lurus',
  'Berdiri dengan telapak kaki menapak penuh dan seimbang',
  'Orang tua mampu mendampingi peregangan dan latihan di rumah',
]);
k('wicara', 'Terlambat bicara', 'praktik umum', 'speech delay', [
  'Mendapat pemeriksaan dan terapi wicara dari terapis wicara',
  'Orang tua mampu melakukan stimulasi bicara dan bermain di rumah setiap hari',
]);
k('wajah', "Kelemahan otot wajah (Bell's palsy)", "Pedoman Bell's palsy CMAJ 2014", "bell's palsy | facial asymmetry", [
  'Mata pada sisi yang lemah dapat menutup rapat',
  'Senyum lebih simetris antara sisi kanan dan kiri',
  'Makan dan minum tidak tumpah dari sudut mulut',
  'Alis dapat diangkat dan pipi dapat dikembungkan',
  'Mata tetap terlindung, tidak kering atau iritasi',
]);
k('kedutan-wajah', 'Kedutan wajah (hemifacial spasm)', 'praktik umum', 'hemifacial spasm', [
  'Kedutan wajah lebih jarang dan lebih ringan',
  'Otot wajah lebih rileks saat istirahat',
  'Membaca dan berbicara tidak terganggu kedutan',
]);
k('saraf-wajah-nyeri', 'Nyeri saraf wajah (trigeminal neuralgia)', 'praktik umum', 'trigeminal neuralgia', [
  'Serangan nyeri wajah lebih jarang dan lebih ringan',
  'Makan, berbicara, dan menyikat gigi tanpa memicu nyeri',
  'Otot rahang dan leher lebih rileks',
]);
k('vertigo', 'Pusing berputar dan gangguan keseimbangan telinga dalam', 'APTA vestibular 2022, AAO-HNS BPPV 2017', "vertigo | vestibular dysfunction, unspecified | vestibular neuritis | labyrinthitis | dizziness and giddiness | meniere's disease", [
  'Berbaring, bangun, dan menoleh tanpa pusing berputar',
  'Berjalan sambil menoleh tanpa limbung',
  'Pandangan tetap jelas saat kepala bergerak',
  'Beraktivitas kembali tanpa takut jatuh',
]);
k('neuropati', 'Saraf tepi kaki dan tangan (neuropati)', 'praktik umum', 'diabetic neuropathy | peripheral neuropathy', [
  'Kesemutan atau baal berkurang sehingga tidak mengganggu tidur dan aktivitas',
  'Berjalan stabil tanpa mudah tersandung',
  'Kaki tetap bebas luka dan diperiksa setiap hari',
  'Berdiri satu kaki minimal 10 detik',
]);
k('kelemahan-pasca-icu', 'Kelemahan setelah sakit berat', 'praktik umum', 'critical illness polyneuropathy', [
  bila('Duduk dan berpindah ke kursi secara mandiri', (x) => x.transferMandiri),
  'Berdiri dan berjalan di dalam rumah dengan aman',
  'Otot lengan dan tungkai bertambah kuat',
  'Beraktivitas ringan 30 menit tanpa kelelahan berat',
]);
k('kaki-lunglai', 'Kaki lunglai (foot drop)', 'praktik umum', 'foot drop (peroneal nerve palsy)', [
  'Kaki terangkat saat melangkah, tidak menyeret',
  'Pergelangan kaki mampu diangkat melawan beratnya sendiri',
  'Berjalan tanpa tersandung, dengan atau tanpa penyangga',
  'Pergelangan kaki tetap lentur',
]);
k('saraf-lengan', 'Cedera saraf lengan dan bahu', 'praktik umum', 'brachial plexus injury | axillary nerve lesion | suprascapular nerve entrapment', [
  'Lengan mampu diangkat melawan beratnya sendiri',
  'Bahu, siku, dan jari tetap lentur, tidak kaku',
  'Lengan dapat dipakai untuk makan, berpakaian, dan membersihkan diri',
  NYERI,
]);
k('saraf-belikat', 'Kelemahan otot penahan belikat', 'praktik umum', 'long thoracic nerve palsy | scapular winging', [
  'Belikat tidak menonjol saat mendorong atau mengangkat lengan',
  'Mengangkat lengan di atas kepala tanpa cepat lelah',
  NYERI,
  'Mendorong pintu dan membawa barang dengan bahu stabil',
]);
k('saraf-radialis', 'Cedera saraf radialis', 'praktik umum', 'radial nerve lesion', [
  'Pergelangan tangan dan jari mampu diluruskan melawan beratnya sendiri',
  'Menggenggam dan melepaskan benda dengan lancar',
  'Pergelangan tangan dan jari tetap lentur, tidak kaku',
]);
k('saraf-ulnaris', 'Saraf ulnaris di siku atau pergelangan tangan', 'praktik umum', 'ulnar nerve lesion | cubital tunnel syndrome', [
  'Kesemutan jari manis dan kelingking berkurang, termasuk saat siku menekuk lama',
  'Menjepit kunci dan membuka tutup botol dengan kuat',
  'Tidur tanpa terbangun karena tangan kesemutan',
  NYERI,
]);
k('carpal-tunnel', 'Carpal tunnel syndrome', 'JOSPT 2019', 'carpal tunnel syndrome', [
  'Tidur tanpa terbangun karena tangan kesemutan',
  'Menggenggam dan memegang benda tanpa terjatuh',
  'Mengetik atau bekerja dengan tangan 1 jam tanpa kesemutan',
  NYERI,
]);
k('leher-menjalar', 'Nyeri leher yang menjalar ke lengan', 'JOSPT leher 2017', 'cervical radiculopathy | cervical disc displacement | cervicobrachial syndrome', [
  NYERI,
  'Nyeri menjalar atau kesemutan di lengan berkurang dan tidak sampai ke tangan',
  'Menoleh dan mendongak tanpa memicu keluhan di lengan',
  'Bekerja di depan layar 1 jam tanpa keluhan',
  'Kekuatan lengan dan genggaman mendekati sisi sehat',
]);
k('stenosis-leher', 'Penyempitan saluran saraf leher', 'praktik umum', 'spinal stenosis cervical region', [
  'Tangan lebih terampil, misalnya mengancing baju dan menulis',
  'Berjalan stabil tanpa mudah tersandung',
  'Kesemutan di lengan dan tangan berkurang',
  NYERI,
]);
k('pinggang-menjalar', 'Nyeri pinggang yang menjalar ke tungkai', 'JOSPT pinggang 2021', 'ischialgia | hernia nucleus pulposus | lumbal disc bulging', [
  NYERI,
  'Nyeri menjalar atau kesemutan di tungkai berkurang dan tidak sampai ke kaki',
  'Duduk 1 jam tanpa nyeri menjalar',
  'Membungkuk dan mengangkat barang dengan cara yang aman tanpa nyeri',
  'Berjalan 30 menit tanpa nyeri menjalar',
]);
k('akar-saraf', 'Saraf terjepit di tulang belakang (lokasi tidak disebut)', 'JOSPT pinggang 2021, leher 2017', 'nerve root compression', [
  NYERI,
  'Nyeri menjalar atau kesemutan berkurang dan makin mendekati tulang belakang',
  'Duduk 1 jam tanpa memicu nyeri menjalar',
  'Kekuatan otot di area yang lemah mendekati sisi sehat',
]);
k('stenosis-pinggang', 'Penyempitan saluran saraf pinggang', 'JOSPT pinggang 2021', 'spinal stenosis lumbar region', [
  'Berjalan lebih jauh sebelum tungkai nyeri, berat, atau kesemutan',
  'Berdiri 30 menit tanpa keluhan di tungkai',
  NYERI,
  'Kekuatan dan keseimbangan tungkai lebih baik sehingga tidak mudah jatuh',
]);
k('thoracic-outlet', 'Saraf atau pembuluh terjepit di pangkal leher', 'praktik umum', 'thoracic outlet syndrome | scalenus syndrome', [
  'Mengangkat lengan di atas kepala 3 menit tanpa kesemutan',
  NYERI,
  'Tidur tanpa terbangun karena lengan kesemutan',
  'Membawa tas atau barang tanpa keluhan di lengan',
]);
k('saraf-selangkangan', 'Nyeri saraf selangkangan dan paha dalam', 'praktik umum', 'genitofemoral neuralgia | obturator nerve entrapment', [
  NYERI,
  'Berjalan dan naik tangga tanpa nyeri selangkangan atau paha dalam',
  'Duduk dan memakai celana tanpa memicu nyeri',
]);
k('saraf-pudendal', 'Nyeri saraf pudendal', 'praktik umum', 'pudendal neuralgia', [
  NYERI,
  'Duduk 30 menit tanpa memicu nyeri di dasar panggul',
  'Otot dasar panggul dapat dirilekskan dengan benar',
]);
k('saraf-rusuk', 'Nyeri saraf sela rusuk', 'praktik umum', 'intercostal neuralgia', [
  NYERI,
  'Menarik napas dalam dan batuk tanpa nyeri',
  'Memutar badan dan tidur miring tanpa nyeri',
]);

// ───────────────────────── Paru dan stamina ─────────────────────────
k('paru-dahak', 'Infeksi paru dan dahak (pneumonia, bronkitis, bronkiektasis)', 'BTS/ACPRC', 'pneumonia | broncho pneumonia | bronchitis | bronchiectasis', [
  'Dahak lebih mudah keluar dan jumlahnya berkurang',
  'Napas lebih lega, tidak cepat, dan tidak memakai otot bantu napas',
  'Tidur, makan, dan minum tidak terganggu batuk atau sesak',
  'Beraktivitas sesuai usianya tanpa berhenti karena sesak',
]);
k('paru-kronis', 'Paru kronis dan sesak menetap', 'ATS 2023, BTS/ACPRC', 'chronic obstructive pulmonary disease | pulmonary fibrosis', [
  'Sesak berkurang saat berjalan, mandi, dan berpakaian',
  'Berjalan 6 menit lebih jauh, minimal bertambah 30 meter',
  'Mampu memakai teknik napas dan posisi yang benar saat sesak',
  'Otot tungkai lebih kuat untuk naik tangga dan bangkit dari kursi',
]);
k('bronkospasme', 'Saluran napas menyempit (bronkospasme)', 'BTS/ACPRC', 'bronchospasm', [
  'Napas lebih lega dan bunyi mengi berkurang',
  'Tidur tidak terganggu sesak atau batuk',
  'Mampu memakai teknik napas dan posisi yang benar saat sesak',
]);
k('gagal-napas', 'Pemulihan gagal napas', 'BTS/ACPRC', 'respiratory failure', [
  'Saturasi oksigen tetap dalam batas yang ditentukan dokter saat beraktivitas',
  'Batuk lebih kuat dan dahak lebih mudah keluar',
  bila('Duduk dan berpindah ke kursi tanpa sesak berat', (x) => x.transferMandiri),
  'Berjalan di dalam rumah tanpa berhenti karena sesak',
]);
k('pasca-covid', 'Keluhan setelah COVID-19', 'praktik umum', 'post-covid condition', [
  'Sesak berkurang saat beraktivitas',
  'Mampu mengatur tenaga sehingga keluhan tidak kambuh setelah beraktivitas',
  'Berjalan lebih jauh secara bertahap tanpa kelelahan berlebihan',
]);
k('kelelahan-kronis', 'Kelelahan kronis', 'NICE NG206', 'chronic fatigue syndrome', [
  'Mampu mengatur tenaga sehingga keluhan tidak kambuh setelah beraktivitas',
  'Aktivitas harian utama selesai tanpa kelelahan berat keesokan harinya',
  'Tidur lebih nyenyak dan bangun lebih segar',
]);
k('pots', 'Jantung berdebar saat berdiri (POTS)', 'praktik umum', 'postural orthostatic tachycardia syndrome (pots)', [
  'Berdiri 10 menit tanpa pusing berat atau hampir pingsan',
  'Latihan bertambah lama secara bertahap, dimulai dari posisi duduk atau berbaring',
  'Mandi, memasak, dan bekerja ringan tanpa harus berbaring',
]);

// ───────────────────────── Lansia dan kebugaran umum ─────────────────────────
k('jatuh', 'Risiko jatuh dan gangguan jalan', 'Pedoman jatuh dunia 2022', 'penurunan keseimbangan | risiko jatuh | repeated falls | history of fall | encounter for balance training | encounter for gait training | gait abnormality', [
  'Berjalan stabil dan aman, dengan atau tanpa alat bantu',
  'Bangkit dari kursi tanpa bantuan tangan',
  'Tidak jatuh selama program terapi',
  'Berdiri satu kaki minimal 10 detik',
]);
k('lemah-umum', 'Kelemahan umum dan menurunnya kemampuan bergerak', 'ICFSR 2018 dan 2019', 'frailty | sarcopenia | kelemahan umum | malaise dan fatigue | reduced mobility | senility | muscle weakness', [
  'Bangkit dari kursi 5 kali tanpa bantuan tangan',
  'Berjalan lebih jauh dan lebih cepat tanpa cepat lelah',
  'Otot tungkai dan lengan bertambah kuat',
  'Mandi, berpakaian, dan ke toilet secara mandiri',
]);
k('aktivitas-harian', 'Latihan aktivitas sehari-hari', 'praktik umum', 'rehabilitation for activities of daily living', [
  'Mandi, berpakaian, dan ke toilet dengan bantuan sesedikit mungkin',
  bila('Pindah dari tempat tidur ke kursi secara mandiri', (x) => x.transferMandiri),
  'Makan dan menyiapkan minum secara mandiri',
]);

// ───────────────────────── Kesehatan perempuan dan dasar panggul ─────────────────────────
k('inkontinensia', 'Sulit menahan BAK', 'NICE NG123', 'urinary incontinence | stress incontinence', [
  'Kebocoran urin berkurang minimal separuh dalam 3 bulan',
  'Batuk, bersin, tertawa, dan mengangkat barang tanpa bocor',
  'Mampu mengencangkan otot dasar panggul dengan benar, 8 kali kontraksi 3 kali sehari',
  'Terbangun untuk BAK malam hari lebih jarang',
]);
k('turun-peranakan', 'Organ panggul turun', 'NICE NG123', 'pelvic organ prolapse', [
  'Rasa mengganjal atau berat di panggul berkurang',
  'Mampu mengencangkan otot dasar panggul dengan benar sebelum batuk dan mengangkat',
  'Berdiri dan berjalan lama tanpa rasa turun',
]);
k('diastasis', 'Perut dan pinggang setelah melahirkan', 'praktik umum', 'diastasis recti | postpartum muscle strain', [
  'Otot perut dapat dikencangkan tanpa perut menonjol di garis tengah',
  'Menggendong bayi dan bangun dari tempat tidur tanpa nyeri atau perut tertarik',
  'Otot perut dan dasar panggul lebih kuat menopang badan',
  NYERI,
]);
k('panggul-depan', 'Nyeri gelang panggul', 'APTA pelvic girdle 2017', 'pelvic girdle pain | pubic symphysis dysfunction', [
  NYERI,
  'Berbalik di tempat tidur dan bangun tanpa nyeri panggul',
  'Berdiri satu kaki saat memakai celana tanpa nyeri',
  'Berjalan dan naik tangga tanpa nyeri panggul',
]);
k('kanker-payudara', 'Pemulihan kanker payudara', 'APTA limfedema payudara 2020', 'malignant neoplasm of breast', [
  'Lengan sisi operasi dapat diangkat penuh untuk berpakaian dan menyisir rambut',
  'Bengkak lengan terkendali, ukurannya tidak bertambah',
  'Mampu merawat kulit dan mengenali tanda bengkak atau infeksi lebih awal',
  NYERI,
  'Beraktivitas harian tanpa kelelahan berat',
]);

// ───────────────────────── Leher, kepala, rahang ─────────────────────────
k('leher', 'Nyeri leher', 'JOSPT leher 2017', 'cervicalgia | cervical spondylosis | degenerative disc disease cervical | levator scapulae syndrome | upper cervical dysfunction | first rib dysfunction | strain sternocleidomastoideus | trapezius strain | suboccipital strain | whiplash injury', [
  NYERI,
  'Menoleh ke kanan dan kiri penuh tanpa nyeri, misalnya saat berkendara',
  'Bekerja di depan layar 1 jam tanpa nyeri leher',
  'Tidur tanpa terbangun karena nyeri leher',
]);
k('tortikolis', 'Leher miring (tortikolis)', 'praktik umum', 'torticollis', [
  'Kepala dapat tegak di garis tengah',
  'Menoleh dan memiringkan kepala sama jauh ke kanan dan kiri',
  NYERI,
]);
k('sakit-kepala', 'Sakit kepala dari otot atau leher', 'praktik umum', 'tension-type headache | cervicogenic headache', [
  'Hari dengan sakit kepala berkurang minimal separuh dalam sebulan',
  NYERI,
  'Bekerja di depan layar 1 jam tanpa memicu sakit kepala',
  'Otot leher dan pundak lebih rileks',
]);
k('rahang', 'Gangguan sendi rahang', 'praktik umum', 'temporomandibular joint disorder', [
  NYERI,
  'Membuka mulut selebar 3 jari tanpa nyeri atau tersangkut',
  'Mengunyah makanan padat tanpa nyeri rahang',
  'Menguap dan berbicara lama tanpa nyeri rahang',
]);

// ───────────────────────── Bahu dan belikat ─────────────────────────
k('bahu', 'Nyeri bahu dan tendon bahu', 'JOSPT rotator cuff 2025', 'rotator cuff syndrome | shoulder impingement | tendinitis supraspinatus | subacromial bursitis | calcific tendinitis of shoulder | bicipital tendinitis | bicipital instability | shoulder pain | infraspinatus strain | strain teres major | strain teres minor | strain deltoid | slap tear shoulder | acromioclavicular sprain | clavicle malunion', [
  NYERI,
  'Mengambil barang di rak atas tanpa nyeri bahu',
  'Tidur miring ke sisi bahu yang sakit tanpa nyeri',
  'Memakai baju dan menyisir rambut tanpa nyeri',
]);
k('bahu-beku', 'Bahu beku (frozen shoulder)', 'JOSPT bahu beku 2013', 'frozen shoulder', [
  NYERI,
  'Lengan dapat diangkat dan diputar keluar makin mendekati sisi sehat',
  'Menjangkau punggung belakang, misalnya merapikan baju',
  'Tidur tanpa terbangun karena nyeri bahu',
]);
k('bahu-lepas', 'Bahu mudah lepas atau goyah', 'praktik umum', 'anterior shoulder dislocation | posterior shoulder dislocation | posterior shoulder instability | shoulder instability | shoulder subluxation', [
  'Bahu tidak lepas atau terasa goyah saat beraktivitas',
  'Otot penstabil bahu dan belikat mendekati kekuatan sisi sehat',
  'Mengangkat lengan ke atas dengan yakin, tanpa rasa akan lepas',
  NYERI,
]);
k('belikat', 'Gerak belikat tidak seimbang', 'praktik umum', 'scapular dyskinesis | snapping scapula syndrome | shoulder girdle weakness | strain serratus anterior', [
  NYERI,
  'Kedua belikat bergerak seimbang saat lengan diangkat',
  'Mengangkat lengan di atas kepala berulang tanpa cepat lelah atau nyeri',
  'Mendorong dan menarik barang tanpa nyeri',
]);
k('dada', 'Otot dada tertarik atau memar', 'praktik umum', 'pectoralis strain | contusion pectoralis', [
  NYERI,
  'Mendorong pintu dan menumpu dengan tangan tanpa nyeri dada',
  'Membuka lengan ke samping penuh tanpa nyeri',
  'Kembali berolahraga secara bertahap tanpa nyeri',
]);

// ───────────────────────── Punggung, pinggang, panggul ─────────────────────────
k('punggung-atas', 'Nyeri punggung atas', 'praktik umum', 'mechanical thoracic pain | costovertebral joint dysfunction | thoracic hypomobility | thoracic spondylosis | rhomboid strain | strain latissimus dorsi | spasme upper back | myofacial pain syndrome thoracal + strain intercostal', [
  NYERI,
  'Duduk bekerja 1 jam tanpa nyeri punggung atas',
  'Memutar badan ke kanan dan kiri tanpa nyeri',
  'Menarik napas dalam tanpa nyeri',
]);
k('pinggang', 'Nyeri pinggang', 'JOSPT pinggang 2021', 'low back pain | vertebrogenic low back pain | lumbar spondylosis | degenerative disc disease lumbar | spondyloarthrosis | facet joint syndrome | lumbosacral strain | stiffness lumbal | thoracolumbar junction syndrome', [
  NYERI,
  'Duduk 1 jam tanpa nyeri pinggang',
  'Membungkuk dan mengangkat barang dengan cara yang aman tanpa nyeri',
  'Bangun dari tempat tidur dan kursi tanpa nyeri',
  'Berjalan 30 menit tanpa nyeri',
]);
k('pinggang-geser', 'Tulang pinggang bergeser atau retak (spondilolistesis, spondilolisis)', 'praktik umum', 'spondylolisthesis | spondylolysis', [
  NYERI,
  'Berdiri dan berjalan 30 menit tanpa nyeri pinggang',
  'Otot perut dan punggung lebih kuat menopang pinggang',
  'Mengangkat barang dengan cara yang aman tanpa nyeri',
]);
k('si-joint', 'Nyeri sendi panggul belakang (SI joint)', 'praktik umum', 'si joint dysfunction | sacroiliac joint sprain', [
  NYERI,
  'Berbalik di tempat tidur dan bangkit dari kursi tanpa nyeri',
  'Berdiri satu kaki saat memakai celana tanpa nyeri',
  'Berjalan dan naik tangga tanpa nyeri',
]);
k('tulang-ekor', 'Nyeri tulang ekor', 'praktik umum', 'tailbone pain', [
  NYERI,
  'Duduk 1 jam tanpa nyeri tulang ekor',
  'Bangkit dari duduk tanpa nyeri',
]);
k('bokong', 'Nyeri bokong dan saraf bokong', 'praktik umum', 'piriformis syndrome | deep gluteal syndrome | ischiofemoral impingement | sciatic neuropathy | cluneal nerve entrapment', [
  NYERI,
  'Duduk 1 jam tanpa nyeri bokong atau menjalar',
  'Berjalan dan naik tangga tanpa nyeri bokong',
  'Duduk bersila atau menyilangkan kaki tanpa nyeri',
]);
k('panggul-oa', 'Radang dan pengapuran sendi panggul', 'JOSPT panggul 2025', 'osteoarthritis of hip | hip pain | coxytis', [
  NYERI,
  'Berjalan 30 menit tanpa nyeri panggul',
  'Memakai kaus kaki dan sepatu sendiri tanpa nyeri',
  'Naik turun tangga dan bangkit dari kursi rendah tanpa nyeri',
]);
k('panggul-samping', 'Nyeri sisi luar panggul', 'praktik umum', 'greater trochanteric pain syndrome | gluteal tendinopathy', [
  NYERI,
  'Tidur miring ke sisi yang sakit tanpa nyeri',
  'Berdiri satu kaki 30 detik tanpa nyeri panggul',
  'Naik tangga dan berjalan 30 menit tanpa nyeri',
]);
k('panggul-jepit', 'Panggul terjepit, robekan labrum, dan otot depan panggul', 'JOSPT panggul 2023', 'hip impingement syndrome | labral tear of hip | iliopsoas tendinitis | snapping hip syndrome', [
  NYERI,
  'Duduk lama dan jongkok tanpa nyeri selangkangan',
  'Naik tangga dan masuk mobil tanpa nyeri panggul',
  'Kembali berolahraga secara bertahap tanpa nyeri',
]);

// ───────────────────────── Siku, tangan ─────────────────────────
k('siku', 'Nyeri siku dan lengan bawah', 'JOSPT siku 2022', "tennis elbow | golfer's elbow | radial tunnel syndrome | strain brachioradialis | contusion brachioradialis | repetitive strain injury", [
  NYERI,
  'Mengangkat gelas penuh atau teko tanpa nyeri siku',
  'Memutar gagang pintu dan memeras kain tanpa nyeri',
  'Kekuatan genggam mendekati sisi sehat',
]);
k('lengan-atas', 'Otot dan tendon lengan atas', 'praktik umum', 'biceps strain | tendinitis triceps', [
  NYERI,
  'Mengangkat barang belanja tanpa nyeri lengan',
  'Mendorong dan bangkit bertumpu tangan tanpa nyeri',
]);
k('siku-kaku', 'Siku kaku atau setelah dislokasi', 'praktik umum', 'elbow dislocation | dislokasi elbow | stiffness elbow | post op elbow', [
  'Siku dapat menekuk cukup untuk menyuap dan lurus untuk menjangkau (sekitar 30° sampai 130°)',
  NYERI,
  'Makan, berpakaian, dan membersihkan diri dengan tangan sisi sakit',
  'Siku tetap stabil, tidak terasa goyah saat menumpu',
]);
k('pergelangan-tangan', 'Nyeri pergelangan tangan', 'praktik umum', 'wrist pain | wrist sprain | wrist strain | dorsal wrist impingement | tfcc injury', [
  NYERI,
  'Bertumpu dengan telapak tangan saat bangkit dari kursi tanpa nyeri',
  'Memutar kunci dan membuka tutup botol tanpa nyeri',
  'Kekuatan genggam mendekati sisi sehat',
]);
k('ibu-jari', 'Nyeri tendon ibu jari', 'praktik umum', 'de quervain disease | thumb tendonitis | strain flexor pollicis longus | sprain thumb', [
  NYERI,
  'Mengangkat barang atau menggendong anak tanpa nyeri ibu jari',
  'Menjepit, menulis, dan memakai ponsel tanpa nyeri ibu jari',
  'Kekuatan jepit dan genggam mendekati sisi sehat',
]);
k('jari-pelatuk', 'Jari tersangkut (trigger finger)', 'praktik umum', 'trigger finger', [
  'Jari menekuk dan lurus lancar tanpa tersangkut',
  NYERI,
  'Jari tidak lagi kaku saat bangun tidur',
  'Menggenggam benda penuh tanpa nyeri',
]);
k('jari', 'Cedera jari tangan', 'praktik umum', 'sprain finger | finger dislocation | strain digiti minimi | strain tendon digitorum', [
  NYERI,
  'Jari menekuk penuh sampai menyentuh telapak dan lurus penuh',
  'Menggenggam dan menjepit benda tanpa nyeri',
  'Bengkak jari berkurang sampai cincin atau sarung tangan muat',
]);
k('dupuytren', "Jari menekuk menetap (Dupuytren)", 'praktik umum', "dupuytren's contracture", [
  'Jari tidak bertambah menekuk dan tetap selentur mungkin',
  'Telapak tangan dapat diletakkan serata mungkin di meja',
  'Menggenggam, mencuci muka, dan memakai sarung tangan dengan mudah',
]);

// ───────────────────────── Paha dan lutut ─────────────────────────
k('paha-belakang', 'Otot paha belakang', 'JOSPT hamstring 2022', 'hamstring strain | contusion hamstring | hamstring tendinopathy', [
  NYERI,
  'Berjalan cepat lalu berlari bertahap tanpa nyeri paha belakang',
  'Kekuatan dan kelenturan paha belakang mendekati sisi sehat',
  'Duduk lama dan membungkuk tanpa nyeri',
]);
k('paha-depan', 'Otot paha depan', 'praktik umum', 'quadriceps strain', [
  NYERI,
  'Jongkok dan naik turun tangga tanpa nyeri paha',
  'Kekuatan dan kelenturan paha depan mendekati sisi sehat',
  'Berlari dan menendang bertahap tanpa nyeri',
]);
k('selangkangan', 'Otot paha dalam dan selangkangan', 'praktik umum', 'groin strain | adductor strain | contusion adductor | osteitis pubis', [
  NYERI,
  'Berjalan cepat dan naik tangga tanpa nyeri selangkangan',
  'Merapatkan paha dengan kuat tanpa nyeri',
  'Berlari dan berganti arah bertahap tanpa nyeri',
]);
k('lutut-oa', 'Pengapuran sendi lutut', 'OARSI 2019, EULAR 2018', 'knee osteoarthritis', [
  NYERI,
  'Naik turun satu lantai tangga tanpa nyeri lutut',
  'Bangkit dari kursi 5 kali tanpa bantuan tangan',
  'Berjalan 30 menit tanpa nyeri lutut',
  'Kaku lutut pagi hari berkurang',
]);
k('lutut-depan', 'Nyeri lutut depan', 'JOSPT patellofemoral 2019', "patellofemoral pain syndrome | chondromalacia patella | knee pain | sprain ligament genu dextra pfps | medial plica syndrome | bipartite patella | patella alta/baja | baker's cyst", [
  NYERI,
  'Naik turun tangga tanpa nyeri lutut',
  'Jongkok tanpa nyeri lutut',
  'Duduk lama lalu berdiri tanpa nyeri lutut depan',
]);
k('lutut-tendon', 'Tendon di bawah tempurung lutut dan pertumbuhan', 'praktik umum', "jumper's knee | patellar tendinitis | quadriceps tendinopaty | osgood-schlatter disease | sinding-larsen-johansson syndrome", [
  NYERI,
  'Jongkok satu kaki dan naik turun tangga tanpa nyeri lutut',
  'Berlari dan melompat bertahap tanpa nyeri keesokan harinya',
  'Kekuatan paha depan mendekati sisi sehat',
]);
k('lutut-meniskus', 'Bantalan dan tulang rawan lutut', 'JOSPT meniskus 2018', 'meniscus lesion | cartilago tear', [
  NYERI,
  'Lutut menekuk dan lurus penuh tanpa terkunci',
  'Jongkok dan naik turun tangga tanpa nyeri lutut',
  'Berjalan di jalan tidak rata tanpa lutut terasa goyah',
]);
k('lutut-ligamen', 'Ligamen lutut dan lutut goyah', 'JOSPT ligamen lutut 2017', 'acl injury | pcl injury | mcl/lcl sprain | anterior lateral ligament | knee instability | patellar instability', [
  'Lutut tidak goyah saat berjalan, turun tangga, dan berputar',
  NYERI,
  'Lutut lurus penuh dan menekuk mendekati sisi sehat',
  'Kekuatan paha minimal 90% sisi sehat sebelum kembali berolahraga',
]);
k('lutut-samping', 'Nyeri sisi luar, dalam, dan belakang lutut', 'praktik umum', 'iliotibial band syndrome | pes anserinus bursitis | strain popliteal', [
  NYERI,
  'Naik turun tangga tanpa nyeri lutut',
  'Berjalan 30 menit lalu berlari bertahap tanpa nyeri',
  'Otot panggul dan paha lebih kuat menopang lutut',
]);

// ───────────────────────── Betis, pergelangan kaki, kaki ─────────────────────────
k('achilles', 'Tendon Achilles', 'JOSPT Achilles 2024', 'achilles tendinitis | strain achilles', [
  NYERI,
  'Langkah pertama di pagi hari tanpa nyeri dan kaku',
  'Jinjit satu kaki 20 kali tanpa nyeri',
  'Berlari dan melompat bertahap tanpa nyeri keesokan harinya',
]);
k('achilles-putus', 'Tendon Achilles putus', 'praktik umum', 'achilles tendon rupture', [
  'Tendon tetap terlindung sesuai fase yang ditentukan dokter',
  'Berjalan normal tanpa sepatu penyangga sesuai izin dokter',
  'Jinjit dua kaki, lalu satu kaki, tanpa nyeri',
  NYERI,
]);
k('betis', 'Otot betis', 'praktik umum', 'strain gastroc | calf muscle tightness', [
  NYERI,
  'Berjalan cepat dan naik tangga tanpa nyeri betis',
  'Jinjit satu kaki 20 kali tanpa nyeri',
  'Berlari bertahap tanpa nyeri betis',
]);
k('tulang-kering', 'Nyeri tulang kering', 'praktik umum', 'shin splint | shin splin', [
  NYERI,
  'Berjalan cepat 30 menit tanpa nyeri tulang kering',
  'Berlari bertahap tanpa nyeri saat maupun sesudahnya',
  'Otot betis dan kaki lebih kuat meredam benturan',
]);
k('ankle', 'Pergelangan kaki terkilir atau goyah', 'JOSPT ankle 2021', 'ankle sprain | ankle instability, chronic | ankle dislocation | sprain of foot | sinus tarsi syndrome | ligament sprain (general)', [
  NYERI,
  'Berjalan di jalan tidak rata tanpa nyeri atau terkilir lagi',
  'Berdiri satu kaki 30 detik dengan stabil',
  'Bengkak berkurang dan pergelangan kaki dapat ditekuk mendekati sisi sehat',
  'Berlari dan melompat bertahap tanpa rasa goyah',
]);
k('tendon-kaki', 'Tendon di pergelangan kaki', 'praktik umum', 'tendinitis, foot and ankle | peroneal tendinitis | tendinitis fibula longus | anterior tibialis tendinitis | posterior tibial tendon dysfunction', [
  NYERI,
  'Berjalan 30 menit tanpa nyeri pergelangan kaki',
  'Jinjit satu kaki tanpa nyeri',
  'Berjalan di jalan tidak rata dengan stabil',
]);
k('tumit', 'Nyeri tumit dan telapak kaki', 'JOSPT tumit 2023', 'plantar fasciitis | calcaneus spur | calcaneal bursitis | calcaneal apophysitis (sever\'s disease) | pain in foot', [
  NYERI,
  'Langkah pertama di pagi hari tanpa nyeri tumit',
  'Berdiri dan berjalan 30 menit tanpa nyeri kaki',
  'Betis dan telapak kaki lebih lentur',
]);
k('kaki-depan', 'Nyeri kaki depan dan jari kaki', 'praktik umum', "metatarsalgia | morton's neuroma | sesamoiditis | turf toe | plantar plate injury | sprain toe | cuboid syndrome", [
  NYERI,
  'Berjalan 30 menit dengan sepatu yang sesuai tanpa nyeri',
  'Menumpu dan mendorong dengan ujung kaki tanpa nyeri',
  'Kembali berolahraga secara bertahap tanpa nyeri',
]);
k('bentuk-kaki', 'Bentuk kaki dan jari kaki', 'praktik umum', 'hallux valgus | bunion | flat foot | pes cavus', [
  NYERI,
  'Berdiri dan berjalan 30 menit tanpa kaki pegal atau nyeri',
  'Otot telapak kaki lebih kuat menopang lengkung kaki',
  'Memakai sepatu yang sesuai tanpa lecet atau nyeri',
]);

// ───────────────────────── Postur ─────────────────────────
k('skoliosis', 'Skoliosis', 'SOSORT 2016', 'scoliosis | functional scoliosis', [
  'Bahu, pinggang, dan panggul lebih sejajar',
  'Mampu mengoreksi postur sendiri dan menahannya saat duduk dan berdiri',
  'Otot punggung dan perut lebih kuat menopang tulang belakang',
  'Duduk belajar atau bekerja 1 jam tanpa pegal',
  'Lengkung tulang belakang tidak bertambah pada pemeriksaan berikutnya',
  NYERI,
]);
k('bungkuk', 'Punggung membungkuk dan kepala maju', 'praktik umum', "kyphosis | functional kyphosis | postural kyphosis | scheuermann's disease | upper cross syndrome", [
  'Punggung dan kepala lebih tegak saat duduk dan berdiri',
  'Mampu mengoreksi postur sendiri tanpa diingatkan',
  'Duduk bekerja atau belajar 1 jam tanpa pegal leher dan punggung',
  'Otot punggung atas lebih kuat dan otot dada lebih lentur',
  NYERI,
]);
k('postur-panggul', 'Postur pinggang dan panggul', 'praktik umum', 'lordosis | functional lordosis | anterior pelvic tilt | posterior pelvic tilt | lateral pelvic tilt | lower cross syndrome | functional leg length discrepancy', [
  'Panggul dan pinggang lebih netral saat berdiri dan berjalan',
  'Otot perut dan bokong lebih kuat, otot depan panggul lebih lentur',
  'Berdiri dan berjalan 30 menit tanpa pegal pinggang',
  NYERI,
]);
k('postur-umum', 'Postur dan otot tidak seimbang', 'praktik umum', 'postural abnormality | postural strain | muscle imbalance', [
  'Postur lebih tegak dan simetris saat duduk dan berdiri',
  'Mampu mengoreksi postur sendiri tanpa diingatkan',
  'Duduk bekerja 1 jam tanpa pegal',
  NYERI,
]);
k('bentuk-lutut', 'Bentuk lutut (X atau O)', 'praktik umum', 'genu valgum | genu varum', [
  'Lutut tetap lurus terkendali saat jongkok dan naik tangga',
  'Otot panggul dan paha lebih kuat menopang lutut',
  'Berjalan 30 menit tanpa lutut pegal atau nyeri',
  NYERI,
]);
k('dada-cekung', 'Dada cekung', 'praktik umum', 'pectus excavatum', [
  'Dada mengembang lebih baik saat menarik napas dalam',
  'Postur lebih tegak, bahu tidak maju',
  'Berolahraga lebih lama tanpa cepat sesak',
]);
k('kelainan-bawaan', 'Kelainan bentuk otot dan tulang bawaan', 'praktik umum', 'congenital musculoskeletal deformities', [
  'Sendi tetap selentur mungkin, tanpa kaku menetap',
  'Mampu bergerak dan bermain sesuai usianya',
  'Keluarga mampu melakukan latihan di rumah dengan benar',
]);

// ───────────────────────── Otot umum, nyeri menyeluruh, rematik ─────────────────────────
k('otot', 'Nyeri dan kaku otot', 'praktik umum', 'myofascial pain syndrome | myalgia | spasme | muscle tightness | strain | contusion | contracture of muscle | hamstring tightness | quadriceps muscle tightness', [
  NYERI,
  'Otot lebih lentur dan tidak lagi terasa kencang saat digerakkan',
  'Bekerja dan beraktivitas harian tanpa otot kembali nyeri',
]);
k('pegal-olahraga', 'Pegal setelah olahraga (DOMS, recovery)', 'praktik umum', 'doms | recovery', [
  NYERI,
  'Otot tidak lagi kaku saat bergerak dan naik turun tangga',
  'Kembali berlatih dengan beban bertahap tanpa pegal berlebihan',
]);
k('sendi-kaku', 'Sendi kaku', 'praktik umum', 'joint stiffness | stiffness ankle', [
  'Sendi yang kaku bergerak makin mendekati sisi sehat',
  NYERI,
  'Aktivitas harian yang memakai sendi itu dapat dilakukan tanpa bantuan',
]);
k('sendi-lentur', 'Sendi terlalu lentur', 'praktik umum', 'hypermobility spectrum disorder | ehlers-danlos syndrome | ligamentous laxity', [
  'Sendi tidak mudah terkilir atau lepas saat beraktivitas',
  'Otot di sekitar sendi lebih kuat menahan gerakan berlebih',
  NYERI,
  'Berdiri dan berjalan 30 menit tanpa cepat lelah',
]);
k('oa-lain', 'Pengapuran beberapa sendi', 'EULAR 2018', 'polyosteoarthritis | post-traumatic osteoarthritis', [
  NYERI,
  'Kaku sendi pagi hari berkurang',
  'Berjalan, naik tangga, dan memegang benda tanpa nyeri berlebih',
  'Otot di sekitar sendi lebih kuat',
]);
k('rematik', 'Rematik dan autoimun', 'EULAR 2018', 'rheumatoid arthritis | psoriatic arthritis | reactive arthritis | juvenile arthritis | autoimun', [
  NYERI,
  'Kaku sendi pagi hari lebih singkat',
  'Membuka tutup botol, berpakaian, dan berjalan tanpa bantuan',
  'Sendi tetap lentur dan otot tetap kuat di luar masa kambuh',
]);
k('spondilitis', 'Ankylosing spondylitis', 'ASAS-EULAR 2022', 'ankylosing spondylitis', [
  'Tulang belakang tetap lentur: membungkuk, menoleh, dan berputar tidak berkurang',
  'Kaku pagi hari lebih singkat',
  NYERI,
  'Postur tetap tegak dan dada mengembang baik saat menarik napas',
]);
k('asam-urat', 'Asam urat', 'praktik umum', 'gout arthritis', [
  NYERI,
  'Bengkak sendi berkurang dan sendi dapat bergerak penuh kembali',
  'Berjalan dan memakai sepatu tanpa nyeri',
]);
k('nyeri-kronis', 'Nyeri menyeluruh dan nyeri kronis', 'EULAR fibromialgia 2016', 'fibromyalgia | chronic pain syndrome', [
  'Aktivitas harian bertambah bertahap tanpa nyeri melonjak keesokan harinya',
  'Tidur lebih nyenyak dan bangun lebih segar',
  'Rutin latihan aerobik ringan 2-3 kali seminggu',
  NYERI,
]);
k('crps', 'Nyeri hebat setelah cedera (CRPS)', 'Pedoman CRPS edisi 5, 2022', 'complex regional pain syndrome i | crps ii', [
  'Anggota gerak yang sakit dipakai lagi untuk aktivitas ringan setiap hari',
  'Kulit dapat disentuh kain atau air tanpa nyeri berlebihan',
  NYERI,
  'Bengkak berkurang dan sendi tidak kaku',
]);
k('perut', 'Nyeri dinding perut', 'praktik umum', 'abdominal pain', [
  NYERI,
  'Bangun dari tempat tidur dan membungkuk tanpa nyeri perut',
  'Otot perut lebih kuat dan napas lebih rileks',
]);

// ───────────────────────── Patah tulang, amputasi, luka bakar ─────────────────────────
k('patah-tulang', 'Patah tulang', 'praktik umum (panggul: JOSPT 2021, pergelangan tangan: JOSPT 2024)', 'fracture | fracture radius collest | fracture wrist | fraktur ulna | malunion of fracture | nonunion of fracture', [
  'Sendi di atas dan di bawah patahan tetap lentur, sesuai izin dokter',
  NYERI,
  'Kembali dipakai beraktivitas bertahap sesuai batas beban dari dokter',
  'Otot di sekitar patahan mendekati kekuatan sisi sehat',
]);
k('patah-tungkai', 'Patah tulang tungkai dan panggul', 'JOSPT patah panggul 2021', 'fracture of neck of femur | fracture patella | fracture metatarsal | sacral stress fracture | avulsion fracture', [
  bila('Pindah dan berdiri dengan aman sesuai batas beban dari dokter', (x) => x.transferMandiri),
  NYERI,
  'Berjalan makin jauh, dengan alat bantu makin sedikit',
  'Otot tungkai mendekati kekuatan sisi sehat',
]);
k('patah-tulang-belakang', 'Patah tulang belakang dan osteoporosis', 'Too Fit To Fracture', 'lumbar fracture | osteoporosis dengan fraktur', [
  NYERI,
  'Bangun, duduk, dan mengangkat dengan cara aman tanpa membungkuk dan memutar badan',
  'Punggung lebih tegak dan otot punggung lebih kuat',
  'Tidak jatuh selama program terapi',
]);
k('patah-penyakit', 'Tulang rapuh karena penyakit atau tumor', 'praktik umum', 'pathological fracture | tumor tulang', [
  bila('Pindah dan berjalan dengan aman sesuai batas beban dari dokter', (x) => x.transferMandiri),
  NYERI,
  'Tidak jatuh selama program terapi',
  'Aktivitas perawatan diri dilakukan semandiri mungkin',
]);
k('amputasi-kaki', 'Amputasi tungkai dan latihan kaki palsu', 'VA/DoD 2024', 'acquired absence of leg below knee | acquired absence of both legs | post amputation | encounter for training in use of prosthetic device', [
  'Sendi di atas amputasi tetap dapat lurus penuh',
  'Kulit puntung tetap utuh dan siap memakai kaki palsu',
  bila('Pindah dan berdiri secara mandiri dengan aman', (x) => x.transferMandiri),
  'Berjalan aman dengan kaki palsu atau alat bantu',
  NYERI,
]);
k('amputasi-lengan', 'Amputasi lengan', 'praktik umum', 'acquired absence of arm below elbow', [
  'Siku dan bahu tetap bergerak penuh',
  'Kulit puntung tetap utuh dan siap memakai tangan palsu',
  'Makan, berpakaian, dan membersihkan diri secara mandiri',
  NYERI,
]);
k('luka-bakar', 'Luka bakar dan bekasnya', 'ISBI', 'burn of lower limb | burn of upper limb | burn of trunk | late effect of burn', [
  'Sendi di dekat luka bergerak penuh, tanpa tertarik jaringan parut',
  'Bekas luka lebih lentur dan rata',
  'Aktivitas harian dilakukan dengan anggota gerak yang terkena',
  NYERI,
]);

// ───────────────────────── Konsultasi ─────────────────────────
k('konsultasi', 'Konsultasi', 'praktik umum', 'konsultasi', [
  'Memahami kondisi dan rencana terapi yang disarankan',
  'Mampu melakukan latihan awal di rumah dengan benar',
]);

// ───────────────────────── Pasca operasi: menurut minggu sejak operasi ─────────────────────────
// fase: [sampai sebelum minggu ke-, target]. Batas minggunya sama dengan protokol di postop_protocol_templates.
// Tanpa tanggal operasi dipakai `umum`. Batas gerak dan beban selalu milik dokter bedah.
const LINDUNG = 'Luka dan hasil operasi tetap terlindung sesuai batas dari dokter bedah';
const PASCA = [];
const p = (id, nama, acuan, diagnosa, fase, umum) => PASCA.push({ id, nama, acuan, fase, umum, diagnosa: diagnosa.split('|').map((d) => d.trim().toLowerCase()) });

p('op-acl', 'Pasca operasi ACL', 'Aspetar 2023, angkanya praktik umum', 'post op acl reconstruction', [
  [2, ['Lutut lurus penuh (0°) dan menekuk minimal 90°', NYERI, 'Mengangkat tungkai lurus tanpa lutut menekuk', 'Bengkak lutut berkurang']],
  [6, ['Berjalan normal tanpa kruk', 'Lutut menekuk minimal 120° dan lurus penuh', NYERI, 'Mengencangkan paha depan dengan kuat tanpa bengkak bertambah']],
  [12, ['Berdiri satu kaki 30 detik dengan lutut stabil', 'Jongkok dan naik turun tangga dengan lutut terkendali', 'Kekuatan paha minimal 70% sisi sehat']],
  [Infinity, ['Kekuatan paha minimal 90% sisi sehat sebelum kembali berolahraga', 'Berlari bertahap tanpa nyeri dan bengkak', 'Melompat dan mendarat dengan lutut stabil', 'Kembali berolahraga setelah lulus tes dan minimal 9 bulan dari operasi']],
], ['Lutut lurus penuh dan menekuk mendekati sisi sehat', 'Berjalan normal tanpa alat bantu', 'Kekuatan paha minimal 90% sisi sehat sebelum kembali berolahraga', NYERI]);
p('op-meniskus', 'Pasca jahit meniskus (dengan atau tanpa ACL)', 'JOSPT meniskus 2018, praktik umum', 'post op acl and meniscus | post op meniscus repair', [
  [6, [LINDUNG, 'Lutut lurus penuh dan menekuk bertahap sampai 90°', NYERI, 'Mengangkat tungkai lurus tanpa lutut menekuk']],
  [12, ['Berjalan normal dengan beban penuh sesuai izin dokter bedah', 'Lutut menekuk bertahap mendekati sisi sehat', 'Bengkak lutut tidak bertambah setelah latihan', NYERI]],
  [22, ['Kekuatan paha minimal 70% sisi sehat', 'Jongkok dan naik turun tangga dengan lutut terkendali', 'Berdiri satu kaki 30 detik dengan lutut stabil']],
  [Infinity, ['Kekuatan paha minimal 90% sisi sehat sebelum kembali berolahraga', 'Berlari bertahap tanpa nyeri dan bengkak', 'Melompat dan mendarat dengan lutut stabil']],
], [LINDUNG, 'Lutut lurus penuh dan menekuk bertahap sesuai fasenya', 'Berjalan normal tanpa alat bantu', NYERI]);
p('op-artroskopi', 'Pasca artroskopi', 'praktik umum', 'post arthroscopy', [
  [2, ['Bengkak sendi berkurang', 'Sendi bergerak bertahap sesuai izin dokter bedah', NYERI]],
  [6, ['Sendi bergerak mendekati sisi sehat', 'Beraktivitas harian tanpa alat bantu', NYERI]],
  [Infinity, ['Kekuatan otot mendekati sisi sehat', 'Kembali bekerja dan berolahraga secara bertahap tanpa nyeri', NYERI]],
], ['Sendi bergerak mendekati sisi sehat', NYERI, 'Kembali bekerja dan berolahraga secara bertahap tanpa nyeri']);
p('op-lutut-ganti', 'Pasca ganti sendi lutut', 'APTA TKA 2020', 'post joint replacement (knee)', [
  [6, ['Lutut lurus penuh dan menekuk bertahap sampai minimal 90°', 'Berjalan aman dengan alat bantu dan pindah tempat secara mandiri', NYERI, 'Bengkak lutut berkurang']],
  [12, ['Lutut menekuk minimal 110°', 'Naik turun tangga dengan berpegangan', 'Bangkit dari kursi tanpa bantuan tangan', NYERI]],
  [Infinity, ['Berjalan 30 menit tanpa alat bantu', 'Naik turun tangga bergantian kaki', 'Kekuatan paha mendekati sisi sehat', NYERI]],
], ['Lutut lurus penuh dan menekuk makin mendekati 110°', 'Berjalan dan naik tangga dengan aman', 'Bangkit dari kursi tanpa bantuan tangan', NYERI]);
p('op-panggul-ganti', 'Pasca ganti sendi panggul', 'praktik umum', 'post joint replacement (hip)', [
  [6, ['Berjalan aman dengan alat bantu dan pindah tempat secara mandiri', 'Mematuhi pantangan gerak panggul dari dokter bedah', NYERI, 'Otot bokong dan paha aktif kembali']],
  [12, ['Berjalan tanpa pincang, alat bantu makin sedikit', 'Naik turun tangga dengan berpegangan', 'Berdiri satu kaki 10 detik dengan panggul stabil', NYERI]],
  [Infinity, ['Berjalan 30 menit tanpa alat bantu', 'Naik turun tangga bergantian kaki', 'Memakai kaus kaki dan sepatu sendiri sesuai izin dokter', NYERI]],
], ['Berjalan aman, dengan alat bantu makin sedikit', 'Mematuhi pantangan gerak panggul dari dokter bedah', 'Naik turun tangga dengan aman', NYERI]);
p('op-patah', 'Pasca operasi patah tulang', 'JOSPT patah panggul 2021, praktik umum', 'post op fracture', [
  [6, [LINDUNG, 'Sendi di sekitar patahan bergerak bertahap sesuai izin dokter bedah', NYERI, 'Bengkak berkurang']],
  [12, ['Sendi di sekitar patahan bergerak mendekati sisi sehat', 'Anggota gerak dipakai beraktivitas sesuai batas beban dari dokter', 'Kekuatan otot bertambah tanpa nyeri di lokasi patahan', NYERI]],
  [Infinity, ['Kekuatan otot mendekati sisi sehat', 'Aktivitas harian kembali seperti sebelum cedera', 'Kembali bekerja atau berolahraga bertahap sesuai izin dokter', NYERI]],
], ['Sendi di sekitar patahan bergerak mendekati sisi sehat', NYERI, 'Anggota gerak dipakai beraktivitas sesuai batas beban dari dokter', 'Kekuatan otot mendekati sisi sehat']);
p('op-patah-tungkai', 'Pasca operasi patah tulang tungkai', 'JOSPT patah panggul 2021', 'post op fracture femur', [
  [6, ['Pindah dan berjalan aman dengan alat bantu sesuai batas beban dari dokter', 'Lutut dan panggul bergerak bertahap sesuai izin dokter bedah', NYERI, 'Mengencangkan otot paha dengan kuat']],
  [12, ['Berjalan makin jauh, dengan alat bantu makin sedikit', 'Lutut dan panggul bergerak mendekati sisi sehat', 'Bangkit dari kursi tanpa bantuan tangan', NYERI]],
  [Infinity, ['Berjalan 30 menit tanpa pincang', 'Naik turun tangga bergantian kaki', 'Kekuatan tungkai mendekati sisi sehat', NYERI]],
], ['Berjalan makin jauh, dengan alat bantu makin sedikit', 'Lutut dan panggul bergerak mendekati sisi sehat', NYERI, 'Kekuatan tungkai mendekati sisi sehat']);
p('op-patah-lengan', 'Pasca operasi patah tulang lengan', 'JOSPT radius distal 2024, praktik umum', 'post op fracture humerus | post op fracture ulna', [
  [6, [LINDUNG, 'Bahu, siku, dan jari bergerak bertahap sesuai izin dokter bedah', NYERI, 'Bengkak lengan dan tangan berkurang']],
  [12, ['Lengan dapat dipakai makan, berpakaian, dan membersihkan diri', 'Gerak bahu, siku, dan pergelangan mendekati sisi sehat', 'Menggenggam benda ringan tanpa nyeri', NYERI]],
  [Infinity, ['Kekuatan lengan dan genggam mendekati sisi sehat', 'Mengangkat dan membawa barang tanpa nyeri', 'Kembali bekerja atau berolahraga bertahap sesuai izin dokter', NYERI]],
], ['Gerak bahu, siku, dan pergelangan mendekati sisi sehat', 'Lengan dapat dipakai makan, berpakaian, dan membersihkan diri', NYERI, 'Kekuatan lengan dan genggam mendekati sisi sehat']);
p('op-ankle', 'Pasca operasi ligamen pergelangan kaki', 'praktik umum', 'post op atfl repair', [
  [6, [LINDUNG, 'Otot paha dan panggul tetap kuat selama kaki dilindungi', NYERI, 'Bengkak pergelangan kaki berkurang']],
  [12, ['Berjalan tanpa sepatu penyangga dan alat bantu sesuai izin dokter', 'Pergelangan kaki bergerak mendekati sisi sehat', 'Berdiri satu kaki 10 detik dengan stabil', NYERI]],
  [Infinity, ['Berdiri satu kaki 30 detik dengan stabil', 'Jinjit satu kaki 20 kali tanpa nyeri', 'Berlari dan berganti arah bertahap tanpa goyah']],
], ['Berjalan tanpa alat bantu dan tanpa goyah', 'Pergelangan kaki bergerak mendekati sisi sehat', 'Berdiri satu kaki 30 detik dengan stabil', NYERI]);
p('op-tendon', 'Pasca jahit tendon', 'praktik umum', 'post op tendon repair', [
  [6, [LINDUNG, 'Sendi di sekitarnya tetap lentur dengan gerak yang diizinkan', NYERI, 'Bengkak berkurang']],
  [12, ['Gerak aktif bertahap mendekati sisi sehat', 'Aktivitas ringan sehari-hari tanpa nyeri', NYERI]],
  [Infinity, ['Kekuatan otot mendekati sisi sehat', 'Aktivitas harian dan pekerjaan kembali normal', 'Kembali berolahraga bertahap sesuai izin dokter']],
], [LINDUNG, 'Gerak aktif bertahap mendekati sisi sehat', NYERI, 'Kekuatan otot mendekati sisi sehat']);
p('op-pinggang', 'Pasca operasi pinggang', 'praktik umum', 'post op lumbar', [
  [6, ['Berjalan rutin setiap hari, makin lama bertahap', 'Bangun, duduk, dan mengangkat dengan cara aman sesuai pantangan dokter', NYERI, 'Nyeri atau kesemutan di tungkai berkurang']],
  [12, ['Duduk dan berdiri 1 jam tanpa nyeri pinggang', 'Otot perut dan punggung lebih kuat menopang pinggang', 'Berjalan 30 menit tanpa nyeri', NYERI]],
  [Infinity, ['Kembali bekerja dan beraktivitas bertahap tanpa nyeri', 'Mengangkat barang ringan dengan cara aman', 'Berjalan 30 menit tanpa nyeri', NYERI]],
], ['Berjalan makin jauh setiap hari', 'Duduk dan berdiri 1 jam tanpa nyeri pinggang', NYERI, 'Bangun, duduk, dan mengangkat dengan cara aman']);
p('op-luka', 'Pasca pembersihan luka (debridement)', 'praktik umum', 'post op debridement', [
  [6, ['Luka membaik tanpa tanda infeksi', 'Sendi di dekat luka tetap bergerak sesuai izin dokter bedah', NYERI, 'Pindah dan bergerak tanpa menekan luka']],
  [Infinity, ['Sendi di dekat luka bergerak mendekati sisi sehat', 'Otot di sekitar luka kembali kuat', 'Beraktivitas harian tanpa nyeri di bekas luka', NYERI]],
], ['Luka membaik tanpa tanda infeksi', 'Sendi di dekat luka bergerak mendekati sisi sehat', NYERI]);
p('op-umum', 'Pemulihan setelah operasi (jenis tidak disebut)', 'praktik umum', 'encounter for orthopedic aftercare', [], [
  LINDUNG, 'Sendi di sekitar operasi bergerak bertahap mendekati sisi sehat', NYERI, 'Beraktivitas harian dengan bantuan makin sedikit',
]);

// ───────────────────────── Bagian tubuh untuk diagnosa umum ─────────────────────────
// Diagnosa umum ("Myalgia", "Joint stiffness", "Strain", ...) mengikuti bagian yang dipilih terapis di SOAP.
const BAGIAN = [
  [/leher|pundak|servikal/i, 'leher'], [/skapula/i, 'belikat'], [/bahu|klavikula|humerus/i, 'bahu'], [/lengan atas|epikondilus|olekranon|siku/i, 'siku'],
  [/lengan bawah|radius|ulna|karpal|pergelangan tangan/i, 'pergelangan-tangan'], [/tangan|jari tangan/i, 'jari'], [/dada/i, 'dada'],
  [/punggung atas|torakal|iga/i, 'punggung-atas'], [/pinggang|punggung bawah|lumbal/i, 'pinggang'], [/tulang ekor/i, 'tulang-ekor'], [/bokong|iskium/i, 'bokong'],
  [/panggul|\bhip\b|pelvis|femur|SIA[SI]|trokanter/i, 'panggul-oa'], [/paha depan|\bpaha\b(?! (?:belakang|dalam))/i, 'paha-depan'], [/paha belakang/i, 'paha-belakang'], [/paha dalam/i, 'selangkangan'],
  [/lutut|patella|tibia|tulang kering/i, 'lutut-depan'], [/betis/i, 'betis'], [/pergelangan kaki|maleolus/i, 'ankle'],
  [/telapak kaki|kalkaneus|tumit/i, 'tumit'], [/jari kaki|metatarsal/i, 'kaki-depan'],
];
// Kelompok yang target aktivitasnya diambil dari bagian tubuh.
const IKUT_BAGIAN = new Set(['otot', 'pegal-olahraga', 'sendi-kaku', 'patah-tulang', 'op-patah', 'op-luka', 'patah-tungkai']);

const KELOMPOK = new Map([...DAFTAR, ...PASCA].map((g) => [g.id, g]));
const PETA = new Map([...DAFTAR, ...PASCA].flatMap((g) => g.diagnosa.map((d) => [d, g])));

// Diagnosa yang diketik bebas atau nama lain: dikenali dari katanya, urut dari yang paling khusus.
const TEBAKAN = [
  [/stroke|hemipar|hemipleg/i, 'stroke'], [/parkinson/i, 'parkinson'], [/bell'?s|facial palsy/i, 'wajah'], [/vertigo|bppv/i, 'vertigo'], [/skolio|scolio/i, 'skoliosis'],
  [/pneumon|bronk|bronc/i, 'paru-dahak'], [/ppok|copd/i, 'paru-kronis'],
  [/(?:post|pasca).{0,8}(?:orif|op\b|operasi).*(?:femur|tibia|patella|ankle)/i, 'op-patah-tungkai'], [/(?:post|pasca).{0,8}(?:orif|op\b|operasi).*(?:humerus|radius|ulna)/i, 'op-patah-lengan'], [/(?:post|pasca)[ -]?(?:orif|op\b|operasi)/i, 'op-umum'],
  [/frozen/i, 'bahu-beku'], [/carpal tunnel|\bcts\b/i, 'carpal-tunnel'], [/cervical root|radikulopati servikal/i, 'leher-menjalar'], [/\bhnp\b|hernia nuk|ischialgia|iskialgia|skiatika/i, 'pinggang-menjalar'],
  [/osteoart\w* lutut|\boa (?:genu|lutut|knee)|osteoart\w* genu/i, 'lutut-oa'], [/\bacl\b/i, 'lutut-ligamen'], [/menis/i, 'lutut-meniskus'], [/plantar|tumit/i, 'tumit'], [/ankle/i, 'ankle'], [/shin|shint/i, 'tulang-kering'],
  [/lbp|low back|pinggang/i, 'pinggang'], [/leher|cervical/i, 'leher'], [/bahu|shoulder/i, 'bahu'], [/lutut|knee/i, 'lutut-depan'], [/siku|elbow/i, 'siku'],
  [/fraktur|fracture|patah/i, 'patah-tulang'], [/strain|myalg|otot/i, 'otot'],
];

/** Kelompok target untuk satu label diagnosa (boleh dengan "(bagian)" di belakangnya), atau null bila tidak dikenal. */
export const kelompokTarget = (label) => {
  const nama = String(label || '').trim().toLowerCase();
  if (!nama) return null;
  const utuh = PETA.get(nama);
  if (utuh) return { kelompok: utuh, bagian: null };
  const m = /^(.*?)\s*\((.*)\)$/.exec(nama);
  const g = m && PETA.get(m[1]);
  if (g) return { kelompok: g, bagian: IKUT_BAGIAN.has(g.id) ? KELOMPOK.get(BAGIAN.find(([re]) => re.test(m[2]))?.[1]) || null : null };
  const tebak = TEBAKAN.find(([re]) => re.test(nama));
  return tebak ? { kelompok: KELOMPOK.get(tebak[1]), bagian: null } : null;
};

/** Semua nama diagnosa yang punya kelompok, untuk uji dan dokumen. */
export const daftarKelompok = () => [...KELOMPOK.values()];

/**
 * Target khas satu diagnosa, urut dari yang utama. NYERI menandai tempat target nyeri.
 * @param keadaan { transferMandiri, dudukBaik, berdiriBaik, lenganBaik }: yang sudah tercapai tidak ditawarkan.
 * @param minggu minggu sejak operasi (diagnosa pasca operasi), null bila tidak diketahui.
 */
export const targetKhas = (label, { keadaan = {}, minggu = null } = {}) => {
  const hasil = kelompokTarget(label);
  if (!hasil) return { kelompok: null, target: [] };
  const { kelompok, bagian } = hasil;
  let isi = kelompok.target;
  if (!isi) {
    const fase = Number.isFinite(minggu) && minggu >= 0 ? kelompok.fase.find(([sampai]) => minggu < sampai) : null;
    isi = fase ? fase[1] : kelompok.umum;
  }
  const teks = isi.filter((t) => typeof t === 'string' || !t.tercapai(keadaan)).map((t) => t.teks || t);
  if (!bagian) return { kelompok, target: teks };
  // Diagnosa umum: nyeri, lalu aktivitas bagian tubuhnya, lalu target diagnosanya.
  const aktivitas = bagian.target.map((t) => t.teks || t).filter((t) => t !== NYERI).slice(0, 2);
  return { kelompok, bagian, target: kelompok.id.startsWith('op-') || kelompok.id.startsWith('patah') ? [...teks.slice(0, 3), ...(minggu === null || minggu >= 6 ? aktivitas : []), ...teks.slice(3)] : [...teks.slice(0, 1), ...aktivitas, ...teks.slice(1)] };
};
