// Transkrip percakapan anamnesis (terapis + pasien) -> cerita Subjective yang rapi.
//
// Deterministik dan berjalan di perangkat: tanpa AI berbayar, tanpa jaringan. Pengenalan suara
// browser tidak memberi tanda baca dan tidak tahu siapa yang bicara, jadi file ini:
//   1. membakukan ucapan ("nggak", "boyok", "dua mingguan") ke bahasa Indonesia baku,
//   2. memecahnya menjadi kalimat dan mengenali pasangan tanya-jawab,
//   3. menarik fakta (lokasi, onset, NRS, pemberat, riwayat, ...) lewat kamus fisioterapi,
//   4. merangkai fakta itu menjadi paragraf.
//
// Prinsip rekam medis: JANGAN MENEBAK. Fakta yang ambigu (jawaban tidak jelas, dua angka
// berbeda) tidak ditulis ke cerita, tetapi dikembalikan di `check` agar terapis memastikan.
// Kalimat yang tidak terpakai dikembalikan di `leftovers`, jadi tidak ada ucapan yang hilang diam-diam.

// ───────────────────────── 1. Pembakuan bahasa ─────────────────────────

const NUM_WORDS = {
  nol: 0, satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11,
};
const NUM_ALT = Object.keys(NUM_WORDS).join('|');
const UNIT = 'hari|minggu|bulan|tahun';
const MONTHS = 'januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember';
// Kata yang biasa diulang tanpa mengubah arti: "pegal-pegal", "nyeri nyeri".
const REDUP = 'pegal|ngilu|linu|kaku|kram|sakit|nyeri|kebas|lemas|kesemutan|bengkak';

const REPLACEMENTS = [
  [/\b(?:e+h+|em+|hm+|anu|apa ya namanya|apa namanya|gitu(?: ya| lho| loh)?|sih|deh|dong|lho|loh|nih|tuh|kok|nah|oke|ok|gini)\b/g, ' '],
  [/\b(?:ngg?ak|engg?ak|kagak|gak|ga|ndak|mboten|tak)\b/g, 'tidak'],
  [/\b(?:kada|tdk)\b/g, 'tidak'],
  [/\b(?:udah|udh|dah|sampun|wis|sdh)\b/g, 'sudah'],
  [/\bblm\b/g, 'belum'], [/\byg\b/g, 'yang'], [/\b(?:dg|dgn)\b/g, 'dengan'], [/\b(?:krn|karna|soalnya)\b/g, 'karena'], [/\bjg\b/g, 'juga'],
  [/\baja\b/g, 'saja'],
  [/\b(?:klo|nek)\b/g, 'kalau'],
  [/\b(?:lungguh)\b/g, 'duduk'], [/\bturu\b/g, 'tidur'], [/\bmlaku\b/g, 'jalan'], [/\bsuwe\b/g, 'lama'], [/\bkulo\b/g, 'saya'],
  [/\b(?:loro|lara)\b/g, 'sakit'], [/\brong (?=hari|minggu|bulan|tahun)/g, '2 '],
  [/\bpegel(nya)?\b/g, 'pegal$1'], [/\bpegel-pegel\b/g, 'pegal'],
  [new RegExp(`\\b(${REDUP})[- ]\\1(?![\\w-])`, 'g'), '$1'],
  [/\bsupir\b/g, 'sopir'],
  [/\bpenak\b/g, 'enak'],
  [/\b(?:cidera|cidra)\b/g, 'cedera'],
  [/\bkalo\b/g, 'kalau'],
  [/\b(?:gimana)\b/g, 'bagaimana'],
  [/\bdimana\b/g, 'di mana'],
  [/\bkemana\b/g, 'ke mana'],
  [/\b(?:banget|bgt)\b/g, 'sekali'],
  [/\b(?:pengen|kepengen|kepingin|pingin|pengin)\b/g, 'ingin'],
  [/\bcuman\b/g, 'cuma'],
  [/\btrus\b/g, 'terus'],
  [/\babis\b/g, 'habis'],
  [/\b(?:sampe|nyampe)\b/g, 'sampai'],
  [/\bpake\b/g, 'pakai'],
  [/\bjadinya\b/g, 'jadi'],
  // "kesemutan nggak, tapi kebas iya": dikontraskan, jadi pasti menyangkal.
  [/\btidak (?=(?:tapi|tetapi|cuma|hanya) )/g, 'tidak ada '],
  [/\b(?:inggih|nggih|he ?eh|heem|iyo|yap)\b/g, 'iya'],
  [/\bboyok(e|ku|nya)?\b/g, 'pinggang'],
  [/\bgeger(e|ku|nya)?\b/g, 'punggung'],
  [/\bgulu(ne|ku|nya)?\b/g, 'leher'],
  [/\bsikil(e|ku|nya)?\b/g, 'kaki'],
  [/\b(?:dengkul)(e|ku|nya)?\b/g, 'lutut'],
  [/\bpundak/g, 'bahu'],
  [/\b(?:engkel|ankle)/g, 'pergelangan kaki'],
  [/\b(?:pantat)/g, 'bokong'],
  [/\b(?:gringgingen|gringgingan|semutan|kesemuten)\b/g, 'kesemutan'],
  [/\b(?:njarem|kemeng|kemang)\b/g, 'pegal'],
  [/\bjari jari\b/g, 'jari-jari'],
  [/\bseminggu\b(?!\s+(?:sekali|(?:\d+|satu|dua|tiga|empat|lima|enam|tujuh) ?(?:kali|x)))/g, (m, off, str) => (/(?:kali|x)\s*$/.test(str.slice(0, off)) ? m : '1 minggu')],
  [/\bsebulan\b(?!\s+(?:sekali|(?:\d+|satu|dua|tiga|empat|lima|enam|tujuh) ?(?:kali|x)))/g, (m, off, str) => (/(?:kali|x)\s*$/.test(str.slice(0, off)) ? m : '1 bulan')],
  [/\bsetahun\b(?!\s+(?:sekali|(?:\d+|satu|dua|tiga|empat|lima|enam|tujuh) ?(?:kali|x)))/g, (m, off, str) => (/(?:kali|x)\s*$/.test(str.slice(0, off)) ? m : '1 tahun')],
  [/\bsetengah tahun\b/g, '6 bulan'],
  [new RegExp(`\\b(${NUM_ALT})(?=\\s+(?:sampai\\s+\\S+\\s+)?(?:${UNIT})(?:an)?\\b)`, 'g'), (_, w) => String(NUM_WORDS[w])],
  [new RegExp(`\\b(\\d{1,3})\\s*(?:sampai|-)\\s*(${NUM_ALT})(?=\\s+(?:${UNIT}))`, 'g'), (_, a, w) => `${a} sampai ${NUM_WORDS[w]}`],
  [new RegExp(`\\b(\\d{1,3})\\s*-\\s*(\\d{1,3})(?=\\s+(?:${UNIT}))`, 'g'), '$1 sampai $2'],
  [new RegExp(`\\b(\\d{1,3})\\s+(${UNIT})an\\b`, 'g'), '$1 $2'],
  [/\b(?:beberapa|berapa) (hari|minggu|bulan|tahun)an\b/g, 'beberapa $1'],
  // "nyerinya cuma 3": pembatas angka, bukan awal kalimat baru.
  [new RegExp(`\\b(?:cuma|hanya|tinggal|paling)\\s+(?=(?:\\d|(?:${NUM_ALT})\\b))`, 'g'), ''],
  [/\s+/g, ' '],
];

const normalize = (raw) => REPLACEMENTS
  .reduce((t, [re, to]) => t.replace(re, to), String(raw || '').toLowerCase())
  .trim();

const cap = (s) => (s ? `${s.charAt(0).toUpperCase()}${s.slice(1)}` : '');

/** Kalimat sisa dalam bentuk layak catat: kata ganti orang pertama menjadi "pasien". */
const tidySentence = (s) => {
  const t = s
    .replace(/\b(?:bu|pak|mbak|mas|kak|dok)\b/g, ' ')
    .replace(/\b(?:saya|aku)\b/g, 'pasien')
    .replace(/\b(mri|ct|usg|emg|bab|bak|bb|acl|pcl|mcl|lcl|hnp)\b/g, (x) => x.toUpperCase())
    .replace(/\b([clts])(\d{1,2})\b/g, (x) => x.toUpperCase())
    .replace(/\s+/g, ' ')
    .replace(/^(?:ya|iya|jadi|terus|soalnya|kalau itu)\s+/, '')
    .trim();
  return t ? `${cap(t)}.` : '';
};

// ───────────────────────── 2. Kamus ─────────────────────────

// Tiap entri: [tipe, regex, data]. Urutan menentukan prioritas (frasa panjang lebih dulu).
const NYA = '(?:nya|ku|e)?';
const PARTS = [
  'punggung bawah', 'punggung atas', 'punggung tengah', 'pinggang bawah', 'pinggang', 'tulang ekor', 'tulang belikat', 'belikat',
  'leher belakang', 'leher', 'tengkuk', 'lengan atas', 'lengan bawah', 'lengan', 'siku', 'pergelangan tangan',
  'telapak tangan', 'punggung tangan', 'jari-jari tangan', 'jari tangan', 'ibu jari', 'jempol tangan', 'jari-jari kaki', 'jari kaki', 'jempol kaki', 'jempol', 'jari-jari', 'jari telunjuk', 'jari tengah', 'jari manis', 'jari kelingking', 'kelingking', 'telunjuk', 'jari',
  'pinggul', 'panggul', 'bokong', 'selangkangan', 'paha', 'lutut', 'betis', 'tulang kering', 'tempurung lutut', 'pergelangan kaki',
  'tumit', 'ketiak', 'tulang rusuk', 'rusuk', 'tungkai', 'punggung kaki', 'telapak kaki', 'kaki', 'tangan', 'bahu', 'rahang', 'kepala', 'dada', 'punggung',
];

// Aktivitas: [pola, bentuk baku]. Dipakai untuk pemberat, peringan, keterbatasan, dan pencetus.
const ACTIVITIES = [
  ['(?:bangun|berdiri) dari (?:duduk|kursi)|(?:dari )?duduk (?:mau )?ke berdiri', 'bangkit dari duduk'],
  ['bangun tidur|bangun pagi', 'bangun tidur'],
  ['bangun dari (?:tidur|kasur|ranjang)', 'bangun dari tempat tidur'],
  ['naik turun tangga|naik-turun tangga', 'naik turun tangga'],
  ['naik tangga|menaiki tangga', 'naik tangga'], ['turun tangga|menuruni tangga', 'turun tangga'],
  ['kelamaan duduk|(?:lama|terlalu lama) duduk|duduk (?:yang )?(?:terlalu |agak )?(?:lama|kelamaan)', 'duduk lama'],
  ['duduk bersila|bersila|duduk sila|sila', 'duduk bersila'], ['duduk', 'duduk'],
  ['(?:lama|terlalu lama) berdiri|berdiri (?:yang )?(?:terlalu |agak )?(?:lama|kelamaan)', 'berdiri lama'], ['berdiri', 'berdiri'],
  ['(?:jalan|berjalan) (?:yang )?(?:terlalu |agak )?jauh', 'berjalan jauh'], ['(?:jalan|berjalan) (?:yang )?(?:terlalu |agak )?lama', 'berjalan lama'],
  ['jalan-jalan|jalan kaki|berjalan|jalan', 'berjalan'],
  ['jongkok|nongkrong', 'jongkok'], ['sujud', 'sujud'], ['rukuk|ruku', 'rukuk'], ['(?:sholat|salat|shalat)', 'salat'],
  ['membungkuk|mbungkuk|nunduk|menunduk|bungkuk', 'membungkuk'], ['menoleh|noleh|nengok|menengok', 'menoleh'],
  ['(?:angkat|ngangkat|mengangkat|angkat-angkat)(?: (?:barang|beban|yang))? (?:berat|berat-berat)|angkat beban|angkat-angkat', 'mengangkat beban berat'],
  ['(?:angkat|ngangkat|mengangkat) (galon|barang|anak|cucu|karung|kardus|lemari|kasur|ember|gelas|panci|koper|tas|belanjaan|motor|jemuran|tangan|lengan|kaki)', (m) => `mengangkat ${m}`],
  ['(?:gendong|menggendong|nggendong)(?: (?:anak|cucu|bayi))?', 'menggendong anak'],
  ['(?:tidur )?miring (?:ke )?(kanan|kiri)', (m) => `berbaring miring ke ${m}`], ['tidur miring|miring', 'berbaring miring'],
  ['tidur telentang|tidur terlentang|telentang|terlentang', 'berbaring telentang'], ['tidur tengkurap|tengkurap', 'berbaring tengkurap'],
  ['rebahan|berbaring|baring|tiduran|baringan', 'berbaring'], ['tidur', 'tidur'],
  ['batuk', 'batuk'], ['bersin', 'bersin'], ['mengejan|ngeden', 'mengejan'],
  ['lari|berlari|jogging|joging', 'berlari'], ['olahraga|olah raga', 'berolahraga'], ['(?:main |bermain )?futsal', 'bermain futsal'], ['(?:main |bermain )?(?:badminton|bulu ?tangkis)', 'bermain badminton'],
  ['sepak bola|main bola|bermain bola', 'bermain sepak bola'], ['nge-?gym|gym', 'latihan di gym'],
  ['nyetir|menyetir|mengemudi', 'menyetir'], ['(?:naik|bawa|mengendarai) motor|motoran', 'mengendarai motor'],
  ['bersepeda|sepedaan|(?:naik|main) sepeda', 'bersepeda'], ['(?:main |bermain )?padel', 'bermain padel'], ['(?:main |bermain )?tenn?is(?! meja)', 'bermain tenis'], ['(?:main |bermain )?basket', 'bermain basket'],
  ['(?:main |bermain )?vol[il]y?', 'bermain voli'], ['berenang|renang', 'berenang'], ['(?:latihan )?silat', 'silat'], ['(yoga|pilates)', (m) => m], ['squat', 'squat'], ['melompat|lompat|loncat', 'melompat'],
  ['(?:tidur )?(?:menindih|nindih|ketindihan|tertindih|ketindih)', 'berbaring menindih sisi yang sakit'],
  ['menjangkau|meraih|ngambil barang|mengambil barang', 'menjangkau atau mengambil barang'], ['berlutut', 'berlutut'], ['menengadah|mendongak|ndangak', 'menengadah'],
  ['(?:pertama )?(?:kali )?(?:menapak|napak|menumpu|nginjak|menginjak)(?: lantai| tanah)?', 'menapak'], ['pindah posisi|ganti posisi|berpindah posisi|mengganti posisi', 'berganti posisi'],
  ['diangkat|ngangkat(?=nya)', 'diangkat'], ['diputar|memutar|berputar|muter', 'diputar'], ['(?:pakai|memakai) (?:sepatu|sandal)', 'memakai sepatu'],
  ['(?:membuka|buka|mbuka) (?:botol|toples|pintu)', 'membuka tutup botol atau pintu'], ['memeras|meras', 'memeras'], ['keramas', 'keramas'], ['setrika|menyetrika|nyetrika', 'menyetrika'],
  ['menguap', 'menguap'], ['mengunyah|ngunyah', 'mengunyah'], ['(?:bawa|membawa|nenteng) (?:tas|barang|beban)(?: berat)?', 'membawa beban'], ['perjalanan jauh', 'perjalanan jauh'],
  ['ditekuk|menekuk|nekuk', 'ditekuk'], ['diluruskan|dilurusin|meluruskan', 'diluruskan'], ['digerakkan|digerakin|digerakan|gerak|bergerak', 'digerakkan'],
  ['ditekan|dipencet', 'ditekan'], ['kecapekan|kecapean|kelelahan|capek|capai', 'kelelahan'],
  ['(?:udara |cuaca |hawa )dingin|kena ac|kedinginan', 'cuaca dingin'], ['malam hari|malam-malam|kalau malam|pas malam|malam', 'malam hari'], ['pagi hari|pagi-pagi|pagi', 'pagi hari'],
  ['nyapu|menyapu', 'menyapu'], ['ngepel|mengepel', 'mengepel'], ['cuci baju|nyuci|mencuci', 'mencuci'], ['masak|memasak', 'memasak'],
  ['ngetik|mengetik|main komputer|di depan laptop|di depan komputer', 'bekerja di depan komputer'], ['nulis|menulis', 'menulis'], ['main hp|lihat hp', 'menggunakan ponsel'],
  ['(?:pakai|memakai|ganti|lepas) baju|berpakaian|pakai (?:kaos|bra)', 'berpakaian'], ['sisiran|(?:menyisir|nyisir)(?: rambut)?', 'menyisir rambut'], ['mandi', 'mandi'],
  ['menggenggam|genggam|nggenggam', 'menggenggam'], ['aktivitas berat|kerja berat', 'aktivitas berat'], ['aktivitas|beraktivitas|kegiatan', 'beraktivitas'],
  ['istirahat|diistirahatkan|dibuat istirahat', 'istirahat', 'ease'], ['kompres (?:air )?(?:hangat|panas)|dikompres (?:air )?(?:hangat|panas)', 'kompres hangat', 'ease'],
  ['kompres (?:air )?(?:dingin|es)|dikompres (?:air )?(?:dingin|es)', 'kompres dingin', 'ease'],
  ['koyo|balsem|minyak kayu putih|salep', 'pemakaian obat oles atau koyo', 'ease'],
  ['(?:dibuat )?bergerak dulu|pemanasan', 'pemanasan', 'ease'],
  ['stretching|peregangan|di ?stretching', 'peregangan', 'ease'],
];

const TREATMENTS = [
  ['dipijat|dipijet|pijat|pijet|diurut|urut', 'pijat'],
  ['minum obat|obat anti ?nyeri|obat pereda nyeri|obat-obatan|obatnya|obat', 'konsumsi obat'],
  ['berobat|pengobatan|diobati', 'pengobatan'],
  ['dokter saraf', 'pemeriksaan ke dokter saraf'], ['dokter (?:tulang|ortopedi|orthopedi)|ortopedi|orthopedi', 'pemeriksaan ke dokter ortopedi'],
  ['dokter|puskesmas|igd', 'pemeriksaan ke dokter'], ['rontgen|ronsen|rongsen|x-?ray', 'pemeriksaan rontgen'], ['mri', 'pemeriksaan MRI'], ['usg', 'pemeriksaan USG'], ['ct ?scan', 'pemeriksaan CT scan'],
  ['fisioterapi|fisio', 'fisioterapi'], ['dioperasi|operasi', 'operasi'], ['akupunktur|akupuntur|tusuk jarum', 'akupunktur'], ['bekam|dibekam', 'bekam'],
  ['disuntik|suntik|injeksi', 'suntikan'],
];

const HISTORY = [
  ['darah tinggi|hipertensi|tensi tinggi', 'hipertensi'], ['diabetes|kencing manis|gula darah|sakit gula|gula', 'diabetes'],
  ['kolesterol', 'kolesterol tinggi'], ['asam urat', 'asam urat'], ['(?:sakit |penyakit )?jantung', 'penyakit jantung'], ['stroke', 'stroke'],
  ['(?:sakit )?maag|gerd|asam lambung', 'gangguan lambung'], ['asma', 'asma'], ['tbc?|flek paru', 'TBC'], ['tiroid|gondok', 'gangguan tiroid'], ['epilepsi|ayan', 'epilepsi'], ['pengapuran(?: lutut| sendi)?', 'pengapuran sendi'], ['(?:saraf (?:ke|ter)jepit|hnp)', 'saraf terjepit'], ['patah tulang', 'patah tulang'], ['osteoporosis|tulang keropos', 'osteoporosis'],
  ['alergi(?: obat| makanan| dingin| debu)?', 'alergi'], ['kanker|tumor', 'kanker atau tumor', 'red'],
  ['jatuh dari (motor|tangga|sepeda|tempat tidur|kasur|kursi|pohon)', (m) => `jatuh dari ${m}`, 'event'],
  ['jatuh (?:lagi )?di (kamar mandi|tangga|rumah)', (m) => `jatuh di ${m}`, 'event'],
  ['terpeleset|kepleset|kepeleset', 'terpeleset', 'event'], ['tersandung|kesandung', 'tersandung', 'event'], ['terpuntir|kepuntir|terpelintir|kepelintir', 'terpuntir', 'event'], ['tabrakan|ditabrak|ketabrak', 'kecelakaan', 'event'], ['trauma', 'trauma', 'event'], ['melahirkan|lahiran', 'melahirkan', 'event'], ['cedera', 'cedera', 'event'], ['terjatuh|jatuh', 'jatuh', 'event'],
  ['kecelakaan(?: motor| mobil| lalu lintas)?', 'kecelakaan', 'event'], ['keseleo|kesleo|terkilir|kecetit|kecengklak', 'terkilir', 'event'],
  ['terbentur|kebentur', 'terbentur', 'event'], ['salah (?:tidur|bantal)', 'salah posisi tidur', 'event'], ['salah (?:posisi|gerak|gerakan)', 'salah gerakan', 'event'],
];

const SYMPTOMS = [
  ['(?:menjalar|njalar|nyebar|menyebar|merambat|nembus|tembus)(?:nya)?', 'menjalar', 'rad'],
  ['(?:kebas|baal|mati rasa|kesemutan) (?:di )?(?:(?:daerah|area|bagian|sekitar) )?(?:selangkangan|anus|dubur)|selangkangan(?:nya)? (?:terasa )?(?:kebas|baal|mati rasa|kesemutan)', 'kebas di area selangkangan', 'red'],
  ['kesemutan(?:nya)?', 'kesemutan'], ['(?:kebas|baal|mati rasa|kebal)(?:nya)?', 'kebas'], ['(?:bengkak|membengkak)(?:nya)?', 'bengkak'], ['(?:kram|keram)(?:nya)?', 'kram'], ['memar|lebam', 'memar'], ['kemerahan|merah', 'kemerahan'],
  ['tidak bertenaga|tidak ada tenaga|kelemahan|lemah|lemas', 'kelemahan'], ['sakit kepala|nyeri kepala', 'sakit kepala'], ['pusing(?:nya)?', 'pusing'], ['sesak(?: napas| nafas)?', 'sesak napas', 'red'], ['(?:jalan(?:nya)? )?pincang', 'jalan pincang'],
  ['(?:kunci|terkunci|ngunci|mengunci)(?:an)?', 'sendi terasa terkunci'], ['goyah|goyang|tidak stabil', 'terasa goyah'], ['(?:ada )?bunyi|berbunyi|(?:bunyi )?(?:klik|krek|kretek)(?:[- ](?:klik|krek|kretek))?', 'bunyi saat bergerak'], ['pelo|cadel', 'bicara pelo'], ['mual', 'mual'],
  ['demam|badan panas|panas badan|meriang', 'demam', 'red'],
  ['(?:berat badan|bb)(?:nya)? (?:saya )?(?:turun|berkurang|menurun|susut)(?: drastis)?|penurunan berat badan', 'penurunan berat badan', 'red'],
  ['(?:tidak bisa|sulit|susah|gangguan|kesulitan) (?:menahan |nahan |untuk )?(?:bab|bak|buang air(?: kecil| besar)?|kencing|pipis)|(?:bab|bak|buang air(?: kecil| besar)?|kencing|pipis)(?:nya)? (?:jadi |agak )?(?:susah|sulit|tidak lancar|tidak bisa|tidak terasa)|tidak lancar (?:bab|bak|kencing|pipis)(?:nya)?|ngompol', 'gangguan BAB/BAK', 'red'],
];

const QUALITIES = [
  ['(?:seperti |kayak |rasa )?(?:ditusuk-tusuk|tertusuk-tusuk|ditusuk|tertusuk|nusuk|menusuk)', 'seperti ditusuk'],
  ['(?:seperti |kayak )?(?:ditarik|ketarik|tertarik|narik)', 'seperti tertarik'],
  ['(?:seperti |kayak |rasa |terasa )(?:terbakar|kebakar|panas)|terbakar', 'terasa panas seperti terbakar'],
  ['(?:seperti |kayak )?(?:kesetrum|tersetrum|nyetrum)', 'seperti tersetrum'],
  ['nyut-nyutan|nyut nyutan|cenut-cenut|cenut cenut|cekot-cekot|cekot cekot|berdenyut|senut-senut|senut senut', 'berdenyut'],
];

const OCCUPATIONS = [
  'ibu rumah tangga', 'karyawan swasta', 'karyawan', 'pegawai negeri', 'pns', 'guru', 'dosen', 'petani', 'sopir', 'driver ojol', 'pedagang', 'pensiunan',
  'mahasiswa', 'mahasiswi', 'nelayan', 'tukang', 'teknisi', 'satpam', 'dokter', 'operator', 'mekanik', 'pramusaji', 'kurir', 'barista', 'koki', 'pelajar', 'perawat', 'bidan', 'buruh pabrik', 'buruh', 'wiraswasta', 'penjahit', 'polisi', 'tentara', 'kuli bangunan', 'admin', 'kasir', 'atlet',
];

const LEXICON = [
  ['skip', 'rumah sakit|kamar mandi|terima kasih|assalamualaikum|selamat (?:pagi|siang|sore|malam)|kira-kira|kurang lebih|tidak apa-apa'],
  ...SYMPTOMS.map(([re, label, kind]) => ['sym', re, { label, kind }]),
  ...HISTORY.map(([re, label, kind]) => ['his', re, { label, kind }]),
  ['limit', 'tidak (?:bisa|kuat|mampu|sanggup|tahan)|belum (?:bisa|kuat|mampu)|susah|sulit|kesulitan|kesusahan|terbatas|terganggu'],
  ['worse', 'tidak (?:enak|nyaman)'],
  ...QUALITIES.map(([re, label]) => ['qual', re, { label }]),
  ['pattern', 'hilang[- ]timbul|kumat[- ]kumatan|kambuh[- ]kambuhan|muncul[- ]hilang|datang[- ]pergi|kadang-kadang|kadang muncul|kadang hilang', { label: 'hilang timbul' }],
  ['pattern', 'terus[- ]menerus|terus-terusan|terus terusan|sepanjang hari|setiap saat', { label: 'menetap sepanjang waktu' }],
  ['sudden', 'tiba-tiba|mendadak|langsung sakit', { label: 'mendadak' }],
  ['sudden', 'perlahan(?:-lahan)?|pelan-pelan|lama-lama|lama-kelamaan|bertahap', { label: 'bertahap' }],
  ...ACTIVITIES.map(([re, label, kind]) => ['act', re, { label, kind }]),
  ...TREATMENTS.map(([re, label]) => ['treat', re, { label }]),
  ['cause', 'setelah|sesudah|sehabis|habis|gara-gara|akibat|karena|awalnya|mulanya|awal mulanya'],
  ['goal', 'ingin(?:nya)?|harapan(?:nya)?|berharap|target(?:nya)?'],
  ['better', '(?:lebih |agak |mulai )?(?:enakan|enak|berkurang|mendingan|membaik|mereda|reda|hilang|ringan|lega|nyaman)'],
  ['worse', `(?:(?:tambah|makin|semakin|lebih|paling|bertambah|terasa|kerasa|jadi) )*(?:sakit|nyeri)${NYA}`, { pain: true }],
  ['worse', '(?:(?:tambah|makin|semakin|lebih|paling|bertambah|terasa|kerasa) )*(?:parah|kambuh|kumat|berat|memberat|muncul)|bertambah|kerasa|terasa'],
  ['ache', `(?:(?:tambah|makin|semakin|lebih|paling|bertambah|terasa|kerasa) )*(ngilu|linu|pegal|kaku|tegang)${NYA}`],
  ['body', `(kedua )?(${PARTS.join('|')})${NYA}((?: (?:yang|sebelah|bagian|sisi|saya|sini|ini|itu))*(?: (kanan(?: (?:dan|sama) )?kiri|kanan|kiri|dua-duanya|keduanya)))?`],
  ['side', '(?:sebelah |yang |sisi |bagian )*(kanan|kiri|dua-duanya|keduanya)'],
  ['ok', 'aman|normal|lancar|baik-baik saja|baik-baik|baik'],
  ['neg', 'tidak|belum|tanpa|bukan'],
  ['has', 'ada|pernah|punya|mengalami|merasa|merasakan|rasa|riwayat|keluhan|sampai|disertai'],
  ['join', 'dan|sama|atau|maupun|juga'],
  ['comma', ','],
  ['voc', 'bu|pak|mbak|mas|kak|dok|ibu|bapak'],
  ['conn', 'kalau|saat|waktu|pas|ketika|bila|jika|buat|untuk|dipakai|dibuat|dibawa|pakai|dengan|itu|ini|lagi|sekali|sangat|terutama|apalagi|di|ke|pada|posisi|baru|kadang|sering|mulai|jadi|saya|pasien|dia|ya|iya|sudah|masih|selalu|biasanya|mau|bisa|kembali|dulu|sedikit|agak|yang|nya|misalnya|kayak|seperti|lama|bekas|malah|tetap|pasti|suka|langsung|setiap|tiap|selama|saja|terlalu|masih|agar|supaya|rasanya|paling|juga'],
  ['word', "[^\\s,]+"],
].map(([type, src, data]) => ({ type, re: new RegExp(`(?:${src})(?![\\p{L}\\p{N}-])`, 'uy'), data: data || {} }));

const AMOUNT = / ((?:(?:selama|lebih dari|sekitar) )?\d{1,3}(?: sampai \d{1,3})? (?:menit|jam|km|kilo|meter|langkah)\b)/uy;

const lex = (text) => {
  const toks = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === ' ') { i += 1; continue; }
    let hit = null;
    for (const entry of LEXICON) {
      entry.re.lastIndex = i;
      const m = entry.re.exec(text);
      if (m) { hit = { type: entry.type, m, data: entry.data }; break; }
    }
    if (!hit) { i += 1; continue; }
    const { type, m, data } = hit;
    const label = typeof data.label === 'function' ? data.label(m.slice(1).find(Boolean) || '') : data.label;
    toks.push({ type, raw: m[0], m, ...data, label });
    i += m[0].length;
    // "duduk lebih dari 30 menit": lamanya ikut aktivitasnya.
    if (type === 'act') {
      AMOUNT.lastIndex = i;
      const a = AMOUNT.exec(text);
      if (a) { toks[toks.length - 1].label = `${label.replace(/ lama$/, '')} ${a[1].trim()}`; i += a[0].length; }
    }
  }
  return toks;
};

// ───────────────────────── 3. Kalimat dan tanya-jawab ─────────────────────────

const VOC = '(?:bu|pak|mbak|mas|kak|dok|ibu|bapak)';
const INTERROG = /\b(?:apakah|berapa|kapan|bagaimana|di mana|ke mana(?!-)|kenapa|mengapa|apa saja|ngapain|diapakan|apa yang|(?:sebelah|bagian|yang) mana)\b|^apa\b|\bapa(?: (?:bu|pak|mbak|mas|kak|dok|ya))*$|\b(?:keluhan|kabar|kerja|pekerjaan|hobi|harapan|target)(?:nya)? apa\b|^(?:harapan|target|tujuan|pekerjaan|hobi|kerja|keluhan)(?:nya)?(?: atau \S+)?$|\bkanan (?:apa|atau) (?:yang |sebelah )?kiri\b|\bkiri (?:apa|atau) (?:yang |sebelah )?kanan\b/;
const NOT_INTERROG = /\btidak (?:tahu|ingat|paham)\b/;
const YN_QUESTION = new RegExp(`^(?:(?:terus|kalau|untuk|jadi) )?(?:ada|apa|pernah|bisa|sudah)\\b.*\\b(?:tidak|belum)(?: ${VOC}| ya)*$`);
// "menjalar tidak bu": bisa pertanyaan, bisa jawaban. Baru jelas dari kalimat sesudahnya.
const ASKS = /^(?:(?:terus|kalau|dan) )?(?:ada|apakah|pernah|punya)\b/;
const MID_TAG = /^(?!tidak\b)(?:\S+ ){0,3}(?:sakit|nyeri|terasa|kerasa|kesemutan|kebas|menjalar)(?:nya)? tidak (?:kalau|saat|waktu|pas|ketika)\b/;
// "kalau salat bisa tidak bu": "tidak" + sapaan pasien di ujung kalimat selalu bertanya.
const ASK_TAG = /^(?!tidak\b|ya\b|iya\b|kayaknya\b)\S+(?: \S+)* tidak (?:bu|pak|ibu|bapak|mbak)$/;
const TAG_NO = new RegExp(`\\S+ (?:tidak|belum)(?: ${VOC}| ya)*$`);

// Awal pertanyaan baku selalu membuka kalimat baru, walau perekam menyambung semuanya dalam satu baris.
const Q_START = new RegExp(`(\\S+)\\s+(?=(?:sejak kapan|dari kapan|sudah berapa (?:lama|hari|minggu|bulan|tahun)|apakah|awal(?:nya|mulanya)? (?:kenapa|bagaimana|gara-gara apa)|(?:skala|nyeri|sakit)(?:nya)?(?: nyeri(?:nya)?)? berapa|kalau (?:skala|dinilai|angka)|sudah pernah|(?:ada|punya) riwayat|(?:paling )?(?:sakit|nyeri)(?:nya)? (?:pas )?kapan|(?:sebelah|bagian|yang) mana|enakan(?:nya)? kalau (?:apa|ngapain|bagaimana)|(?:kerja|pekerjaan)(?:nya)? apa|harapan(?:nya)? apa|(?:bertambah|berkurang|memberat|enakan|kesulitan|kesulitannya)(?:nya)? (?:(?:kalau|saat|pas) )?(?:apa|kapan|ngapain)|aktivitas apa|(?:pernah|ada)(?: (?!tidak\\b|ada\\b|pernah\\b|${VOC}\\b)\\S+){1,5} (?:tidak (?:${VOC}|tidak|iya|ya)|${VOC} (?:tidak|belum|iya|ada|pernah))\\b)(?:\\b|$))`, 'g');
// "... ya 7 mas menjalar tidak bu iya ...": pertanyaan pendek sesudah sapaan.
const Q_AFTER_VOC = new RegExp(`(\\b${VOC}) (?=(?!tidak\\b|iya\\b|ya\\b)\\S+(?: (?!tidak\\b|${VOC}\\b)\\S+){0,4} tidak ${VOC}\\b)`, 'g');
const ANSWER_START = '(?:sudah|belum|baru|sejak|habis|setelah|karena|gara-gara|iya|ya|tidak|sekitar|kadang|ini)';
const HEADS = [
  // "sejak kapan bu sudah dua minggu" -> pertanyaan | jawaban
  new RegExp(`^(?!.*\\bmana\\b.*\\b(?:apa|atau) (?:kanan|kiri)\\b)([^\\n?]*?\\b(?:apakah|berapa|kapan|bagaimana|di mana|kenapa|mengapa|mana|apa|ngapain)\\b(?: \\S+){0,6}? ${VOC})\\s+(?=\\S)(?!${VOC}\\b|kanan (?:apa|atau)|kiri (?:apa|atau)|(?:setelah|sejak|sesudah|habis) (?:terapi|sesi)|(?:dari |antara )?(?:0|1|nol|satu) (?:sampai|hingga))`),
  // "awalnya kenapa habis angkat galon"
  new RegExp(`^([^\\n?]*?\\b(?:kenapa|kapan|ngapain|berapa|bagaimana|berapa dari (?:0|nol) sampai (?:10|sepuluh)|(?:0|nol) sampai (?:10|sepuluh) berapa))\\s+(?=${ANSWER_START}\\b|(?:kalau|\\d)(?! dari))(?!(?:setelah|sejak|sesudah|habis) (?:terapi|sesi)|kalau (?:dibuat|dipakai) \\S+$)`),
  // "ada kesemutan tidak bu tidak ada" -> pertanyaan | jawaban
  new RegExp(`^((?:ada|pernah|apakah|apa|bisa)\\b[^\\n?]{2,60}?\\btidak (?:${VOC}|ya)(?: ${VOC}| ya)?)\\s+(?=\\S)`),
  /^((?:ada|pernah|apakah|apa|bisa)\b[^\n?]{2,60}?\btidak)\s+(?=(?:tidak|iya|belum)\b)/,
  // "ada riwayat operasi bu belum pernah"
  new RegExp(`^((?:ada|pernah|punya)\\b(?: (?!tidak\\b|belum\\b)\\S+){1,6}? ${VOC})\\s+(?=(?:tidak|belum|iya|ada|pernah)\\b)`),
  // "bertambah kalau apa duduk"
  new RegExp(`^([^\\n?]*?\\b(?:kalau|saat|pas|kesulitan|aktivitas|harapannya) apa(?: saja)?)\\s+(?=\\S)(?!${VOC}\\b|ya\\b|yang\\b)`),
  // "menjalar tidak bu iya sampai ke betis"
  new RegExp(`^((?!tidak\\b)\\S+(?: (?!tidak\\b)\\S+){0,5} tidak ${VOC})\\s+(?=(?:iya|ya|tidak|belum|ada|kadang|pernah)\\b)`),
];

const breakQuestions = (utterance) => utterance
  // "tidak ada riwayat operasi" jangan sampai terbelah menjadi "ada riwayat operasi".
  .replace(Q_START, (m, before) => (/^(?:tidak|belum|tanpa|apakah|juga|memang|masih|bukan)$/.test(before) ? m : `${before}\n`))
  .replace(/^((?:tidak|belum)(?: ada| pernah)?) (?=(?:tiba-tiba|mendadak|perlahan|pelan-pelan|langsung sakit|bertahap)\b)/, '$1\n')
  .replace(Q_AFTER_VOC, '$1\n')
  .split('\n')
  .map((line) => {
    const out = [];
    let rest = line.trim();
    for (let n = 0; n < 40 && rest; n += 1) {
      const m = HEADS.map((re) => re.exec(rest)).filter(Boolean).sort((x, y) => x[1].length - y[1].length)[0];
      if (!m) break;
      out.push(`${m[1]}?`);
      rest = rest.slice(m[0].length).trim();
      // Jawaban singkat yang langsung disambung topik lain: "tidak ada kalau darah tinggi ada".
      const bare = /^((?:tidak|belum) (?:ada|pernah)|iya|tidak)\s+(?=kalau\b)/.exec(rest);
      if (bare) { out.push(bare[1]); rest = rest.slice(bare[0].length); }
    }
    if (rest) out.push(rest);
    return out.join('\n');
  })
  .join('\n');

const LALU = new RegExp(`\\b(${UNIT}|yang|malam|${MONTHS}) lalu\\b`, 'g');
const toSegments = (lines) => {
  const segs = [];
  lines.forEach((line) => {
    // "2 minggu lalu" penanda waktu, bukan kata sambung.
    const text = breakQuestions(normalize(line)).replace(LALU, '$1 lalu_');
    text
      .replace(/\?/g, '?\n')
      .split(/[\n;!]|\.(?!\d)|\b(?:tetapi|tapi|cuma|hanya|namun|sedangkan|kemudian|lalu(?!\s+lintas))\b|\bterus\b(?![- ](?:menerus|terusan))/)
      .forEach((part) => {
        const t = (part || '').replace(/lalu_/g, 'lalu').replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '');
        if (!t) return;
        const asked = t.endsWith('?');
        const body = t.replace(/\?+$/, '').trim();
        if (body) segs.push({ text: body, q: asked, toks: lex(body), used: false });
      });
  });
  segs.forEach((s) => {
    if (!s.q) s.q = (INTERROG.test(s.text) && !NOT_INTERROG.test(s.text)) || YN_QUESTION.test(s.text);
  });
  segs.forEach((s, i) => {
    const next = segs[i + 1];
    // Intonasi tanya tidak terbaca: "kesemutan" lalu dijawab "tidak" berarti itu pertanyaan.
    if (!s.q && next && BARE_NO.test(next.text) && !s.toks.some((t) => t.type === 'neg' || t.type === 'limit')) s.q = true;
    // "ada jatuh atau terbentur" - "tidak ada, tiba-tiba saja sakit".
    if (!s.q && next && !next.q && ASKS.test(s.text) && s.toks.some((t) => FINDING.has(t.type)) && !s.toks.some((t) => t.type === 'neg') && answerTo(s, next) === 'no') s.q = true;
    // "ada jantung, darah tinggi, diabetes" - "darah tinggi saja": yang ditanyakan lebih banyak dari yang diiyakan.
    if (!s.q && next && !next.q && ASKS.test(s.text)) {
      const asked = s.toks.filter((t) => FINDING.has(t.type)).map((t) => t.label);
      const said = next.toks.filter((t) => FINDING.has(t.type)).map((t) => t.label);
      if (asked.length > 1 && said.length && said.length < asked.length && said.every((l) => asked.includes(l))) s.q = true;
    }
    if (!s.q && ASK_TAG.test(s.text)) s.q = true;
    if (!s.q && next && /^(?:yang )?kanan kiri$/.test(s.text) && next.toks.some((t) => t.type === 'side')) s.q = true;
    // "masih sakit tidak kalau duduk"
    if (!s.q && MID_TAG.test(s.text) && next && !next.q) s.q = true;
    if (!s.q && next && /^(?:ada|apakah|pernah)\b/.test(s.text) && /^(?:iya|ya|ada|pernah)(?: (?:ada|bu|pak|mas|mbak|dok))*$/.test(next.text)) s.q = true;
    if (!s.q && next && TAG_NO.test(s.text) && !next.q && answerTo(s, next) !== 'unsure') s.q = true;
  });
  return segs;
};

const LEAD = `(?:(?:oh|wah|ya|iya|kayaknya|sepertinya|alhamdulillah|kalau itu|${VOC}) )*`;
const UNSURE_ANSWER = new RegExp(`^${LEAD}(?:tidak|belum) (?:tahu|terlalu|begitu|seberapa|sering|selalu|yakin|ingat|pasti)`);
const NO_ANSWER = new RegExp(`^${LEAD}(?:tidak|belum|bukan)(?: juga)?(?: (?:ada|pernah|sampai|sama sekali|${VOC}|ya|,).*)?$`);
const BARE_NO = new RegExp(`^${LEAD}(?:tidak|belum)(?: (?:ada|pernah|juga|sama sekali|${VOC}|ya|sih))*$`);
const YES_ANSWER = /^(?:oh |ya |iya |kadang )*(?:iya|ya|ada|pernah|betul|benar|kadang|sering|lumayan|sedikit|punya|sudah(?= pernah|$))\b(?! apa)/;

function bareAnswer(text) {
  if (!text) return 'unsure';
  if (UNSURE_ANSWER.test(text)) return 'unsure';
  if (NO_ANSWER.test(text)) return 'no';
  if (YES_ANSWER.test(text)) return 'yes';
  return 'unsure';
}

// Jawaban `next` atas pertanyaan `s`. "ada kesemutan" - "tidak ada demam" membahas hal lain, bukan jawaban.
function answerTo(s, next) {
  const asked = s.toks.filter((t) => FINDING.has(t.type) || t.type === 'act' || t.type === 'worse');
  const said = next.toks.filter((t) => FINDING.has(t.type));
  const same = said.filter((t) => asked.some((x) => x.label === t.label));
  const ans = bareAnswer(next.text);
  if (same.length && next.toks[next.toks.indexOf(same[0]) - 1]?.type === 'neg') return 'no';
  if (ans === 'no') return said.length && !same.length && next.toks.findIndex((t) => FINDING.has(t.type)) <= 2 ? 'unsure' : 'no';
  if (ans === 'yes') return 'yes';
  // "berat badan turun tidak" - "turun, 5 kilo"; "masih sakit tidak kalau duduk" - "kalau duduk lama masih".
  if (/\b(?:tidak|belum|bukan)\b/.test(next.text) || UNSURE_ANSWER.test(next.text)) return ans;
  const words = asked.filter((t) => FINDING.has(t.type)).flatMap((t) => t.raw.split(' ')).filter((w) => w.length > 3);
  if (next.text.split(' ').some((w) => words.includes(w)) || (/\bmasih\b/.test(next.text) && !next.toks.some((t) => t.type === 'better'))) return 'yes';
  return ans;
}

const answerOf = (segs, i) => {
  const next = segs[i + 1];
  // "ada kesemutan?" - "di jari kaki": menyebut tempatnya berarti ada.
  if (next && !next.q && segs[i].toks.filter((t) => FINDING.has(t.type)).length === 1 && segs[i].toks.some((t) => t.type === 'sym')
    && /^(?:ya |iya )?(?:di|sampai|sebelah|bagian) /.test(next.text) && next.toks.some((t) => t.type === 'body')) return 'yes';
  return !next || next.q ? 'unsure' : answerTo(segs[i], next);
};

// Status satu temuan di dalam satu kalimat: 'yes' | 'no' | 'unsure'.
const FINDING = new Set(['sym', 'his', 'treat', 'qual', 'ache']);
// Penyakit orang lain dan tindakan yang baru rencana bukan riwayat pasien.
const OTHERS = /\b(?:suami|istri|bapak saya|ibu saya|bapaknya|ibunya|mama|papa|orang ?tua|keluarga|anak saya|kakak|adik|teman|tetangga|mertua|nenek|kakek)\b/;
const PLANNED = /\b(?:takut|harus|disuruh|disarankan|dianjurkan|rencana|rencananya|akan|mau|belum mau|ingin|perlu|sebaiknya)\b/;
const GONE = /\b(?:hilang|reda|mereda)\b/;
const polarity = (segs, si, ti) => {
  const { toks, q, text } = segs[si];
  const kindOf = toks[ti].type;
  if (kindOf === 'his' && OTHERS.test(text)) return 'other';
  if (kindOf === 'treat' && (OTHERS.test(text) || PLANNED.test(text))) return 'other';
  if (q) {
    const ans = answerOf(segs, si);
    if (ans === 'yes' && toks.filter((t) => FINDING.has(t.type)).length > 1) return 'unsure';
    return ans;
  }
  // "kesemutannya sudah hilang" bukan keluhan yang masih ada.
  if (kindOf === 'sym' || kindOf === 'ache') {
    let n = ti + 1;
    while (toks[n] && (['conn', 'has', 'voc'].includes(toks[n].type) || (['join', 'sym', 'ache'].includes(toks[n].type) && toks[n].raw !== 'atau'))) n += 1;
    if (toks[n]?.type === 'better' && GONE.test(toks[n].raw) && toks[n + 1]?.raw !== 'timbul' && !toks.slice(n + 1).some((t) => t.type === 'act')) return 'gone';
    if (toks[n]?.type === 'neg' && toks[n - 1]?.raw === 'sudah' && !toks.slice(n + 1).some((t) => !['has', 'conn', 'voc'].includes(t.type))) return 'gone';
    let p = ti - 1;
    while (toks[p]?.type === 'has') p -= 1;
    if (toks[p]?.type === 'neg' && toks[p - 1]?.raw === 'sudah') return 'gone';
  }
  // "ada jantung hipertensi diabetes hipertensi saja": yang diulang adalah jawabannya, sisanya belum pasti.
  if (kindOf === 'his') {
    const times = (l) => toks.filter((t) => t.type === 'his' && t.label === l).length;
    if (times(toks[ti].label) === 1 && toks.some((t) => t.type === 'his' && times(t.label) > 1)) return 'unsure';
  }
  const deniedAfter = () => {
    let n = ti + 1;
    while (['has', 'voc'].includes(toks[n]?.type)) n += 1;
    return toks[n]?.type === 'neg';
  };
  // Mundur: "tidak ada kesemutan atau kebas"
  let afterFinding = false;
  let viaComma = false;
  for (let k = ti - 1; k >= 0; k -= 1) {
    const t = toks[k];
    // "tidak, berat badan turun tidak": sangkalan di dua sisi bisa milik pertanyaan lain.
    if (t.type === 'neg') return viaComma || (toks[ti + 1]?.type === 'neg' && !/^(?:kecelakaan|jatuh)/.test(toks[ti].label || '') && toks.length > ti + 2 && !FINDING.has(toks[ti + 2].type) && !(toks[ti + 2].type === 'has')) ? 'unsure' : 'no';
    if (t.type === 'has') {
      // "tidak ada riwayat operasi maupun jatuh": sangkalannya bisa di depan beberapa kata.
      let h = k;
      while (toks[h]?.type === 'has') h -= 1;
      if (!afterFinding || toks[h]?.type === 'neg') continue;
    }
    if (t.type === 'join') continue;
    if (t.type === 'comma') { viaComma = true; continue; }
    if (FINDING.has(t.type) && (toks[k + 1]?.type === 'join' || toks[k + 1]?.type === 'comma')) { afterFinding = true; continue; }
    break;
  }
  if (toks[ti + 1]?.type === 'ok') return 'no';
  // Maju: "kesemutan tidak ada", "demam juga tidak"
  let k = ti + 1;
  while (toks[k]?.type === 'join' || toks[k]?.raw === 'ya') k += 1;
  if (toks[k]?.type === 'neg') {
    const rest = toks.slice(k + 1).filter((t) => t.type !== 'voc');
    const trailing = rest.filter((t) => t.raw !== 'ya');
    if (!trailing.length) {
      // "diabetes tidak" berdiri sendiri bisa berarti bertanya. Pasti menyangkal bila ada
      // "juga" atau dikontraskan: "darah tinggi ada, diabetes tidak".
      const contrast = toks.slice(0, ti).some((t, n) => t.raw === 'ada' && FINDING.has(toks[n - 1]?.type));
      return toks[k - 1].raw === 'juga' || contrast ? 'no' : 'unsure';
    }
    // "disertai bengkak tidak ada demam": sangkalannya milik temuan berikutnya.
    if (trailing[0].type === 'has' && toks[ti - 1]?.raw !== 'ada' && FINDING.has(trailing[1]?.type) && trailing[2]?.type !== 'neg') return 'yes';
    if (trailing[0].type === 'has') return trailing.length === 1 && toks[ti - 1]?.raw !== 'ada' ? 'no' : 'unsure';
  }
  // "operasi belum pernah ada alergi ...": sangkalan menempel tetapi kalimatnya berlanjut.
  return deniedAfter() ? 'unsure' : 'yes';
};

// ───────────────────────── 4. Penarikan fakta ─────────────────────────

const uniq = (arr) => [...new Set(arr.filter(Boolean))];
const list = (arr, last = 'dan') => {
  if (arr.length <= 1) return arr[0] || '';
  if (arr.length === 2) return `${arr[0]} ${last} ${arr[1]}`;
  return `${arr.slice(0, -1).join(', ')}, ${last} ${arr[arr.length - 1]}`;
};

const sideOf = (raw) => {
  if (!raw) return '';
  if (/dua-duanya|keduanya|kanan.*kiri/.test(raw)) return 'kanan dan kiri';
  return raw;
};
const bodyOf = (tok) => ({ part: tok.m[2], side: tok.m[1] ? 'kanan dan kiri' : sideOf(tok.m[4]) });
const bodyText = (b) => [b.part, b.side].filter(Boolean).join(' ');

const TRIG = new Set(['worse', 'better', 'limit', 'cause', 'goal', 'ache']);
const BRIDGE = new Set(['conn', 'join', 'comma', 'voc', 'act', 'body', 'side', 'has', 'qual']);

// Pemicu yang menempel pada aktivitas ke satu arah (hanya melewati kata penghubung).
const reach = (toks, from, step) => {
  let crossed = false;
  for (let k = from + step; k >= 0 && k < toks.length; k += step) {
    const t = toks[k];
    if (TRIG.has(t.type)) {
      const negated = toks[k - 1]?.type === 'neg' || toks[k - 1]?.raw === 'jarang';
      return { kind: negated ? 'none' : (t.type === 'ache' ? 'worse' : t.type), index: k, crossed };
    }
    if (!BRIDGE.has(t.type)) return null;
    if ((t.type === 'act' && toks[k - step].type !== 'join') || t.type === 'comma') crossed = true;
  }
  return null;
};

const classifyActivity = (toks, ti) => {
  const left = reach(toks, ti, -1);
  let right = reach(toks, ti, 1);
  // "tidak bisa tidur gara-gara sakit": penyebab selalu mendahului kejadiannya.
  if (right?.kind === 'cause') right = null;
  // "habis duduk lama sakit": penghubung waktu, bukan pencetus.
  if (left?.kind === 'cause' && right && !['cause', 'none'].includes(right.kind) && !/awal|mula|gara/.test(toks[left.index].raw)) return right.kind;
  // "tidur sudah nyaman": aktivitasnya yang membaik, bukan peringan.
  if (right?.kind === 'better' && !left && toks.slice(ti + 1, right.index).some((t) => t.raw === 'sudah')) return 'none';
  if (left?.kind === 'cause') {
    const said = toks[left.index].raw;
    // "habis jalan beberapa langkah berkurang": bukan pencetus dan artinya tidak pasti.
    if (/^(?:habis|sehabis|setelah|sesudah)$/.test(said) && toks.slice(ti + 1).some((t) => t.type === 'better' || t.type === 'worse')) return 'none';
    return 'cause';
  }
  if (!left || !right) return (left || right)?.kind || null;
  // "bertambah saat membungkuk, batuk, dan duduk berkurang saat berdiri": pemicu yang diikuti "saat" berlaku ke kanan.
  const forward = (k) => /^(?:saat|kalau|dengan|bila|jika|ketika|pas|waktu|setelah)$/.test(toks[k + 1]?.raw || '') && toks.slice(k + 2, k + 5).some((t) => t.type === 'act');
  if (forward(left.index) && forward(right.index)) return left.kind;
  // Terjepit dua pemicu: buang arah yang harus melompati aktivitas lain, lalu ikuti pola
  // kalimatnya ("sakit kalau duduk" atau "kalau duduk sakit"), terbaca dari kata terakhir.
  if (left.crossed !== right.crossed) return left.crossed ? right.kind : left.kind;
  const lastKey = toks.filter((t) => t.type === 'act' || t.type === 'treat' || TRIG.has(t.type)).pop();
  return TRIG.has(lastKey.type) ? right.kind : left.kind;
};

const DUR = `(\\d{1,3}|beberapa)(?: sampai (\\d{1,3}))? (${UNIT})( lebih)?(?! lagi)`;
const APPROX = '(?:(?:sekitar|kurang lebih|hampir|kira-kira|ada|sudah|dari|berlangsung) )*';
const ONSET_PATTERNS = [
  new RegExp(`\\b(?:sejak|dari|mulai) ${APPROX}${DUR}`),
  new RegExp(`\\b${DUR} (?:yang lalu|lalu|ini|terakhir|belakangan)`),
  new RegExp(`\\b(?:sudah|selama|hampir|sekitar|kurang lebih|kira-kira|baru) ${APPROX}${DUR}`),
];
// Durasi yang menempel langsung pada nyerinya aman walau kalimatnya juga menyebut obat.
const ONSET_PAIN = new RegExp(`\\b(?:nyeri|sakit|keluhan)(?:nya)?(?: (?:sudah|sejak|selama|sekitar|kurang lebih))* ${DUR}`);
const WHEN = `kemarin lusa|kemarin|tadi pagi|tadi malam|semalam|(?:hari|bulan|minggu|tahun) (?:lalu|kemarin)|(?:awal |akhir |pertengahan )?(?:bulan )?(?:${MONTHS})(?: (?:tahun )?(?:19|20)\\d{2}| lalu| kemarin)?|(?:tahun )?(?:19|20)\\d{2}`;
const ONSET_WORDS = new RegExp(`\\b(?:sejak|dari|mulai|mulainya) (?:sekitar )?(${WHEN}|lama|dulu|kecil)\\b`);
const ONSET_ANSWER = new RegExp(`^(?:ya |iya |baru |sekitar |kayaknya |sudah )*(${WHEN}|lama|dulu)\\b`);
const ONSET_Q = /\b(?:sejak kapan|dari kapan|mulai kapan|kapan (?:mulai|pertama|awal)|(?:sudah|udah) berapa (?:lama|hari|minggu|bulan|tahun)|berapa lama)\b/;
const durText = (m) => `${m[1]}${m[2] ? ` sampai ${m[2]}` : ''} ${m[3]}${m[4] || ''}`;
// Umur dan jadwal bukan lama keluhan.
const NOT_ONSET = /\b(?:kontrol|cuti|hamil)\b/;
const withoutAge = (text) => text.replace(new RegExp(`\\b(?:ber)?(?:umur|usia)(?:nya)?(?: (?:sudah|sekitar|baru))* \\d{1,3} (?:${UNIT})`, 'g'), ' ');
const onsetSource = (s) => !s.q && !NOT_ONSET.test(s.text) && !s.toks.some((t) => t.type === 'treat' || (t.type === 'his' && (t.kind !== 'event' || /\b(?:pernah|dulu|riwayat)\b/.test(s.text))));

const extractOnset = (segs, check) => {
  for (let i = 0; i < segs.length; i += 1) {
    if (!ONSET_Q.test(segs[i].text)) continue;
    // "sudah berapa lama minum obatnya" menanyakan obat, bukan keluhan.
    if (segs[i].toks.some((t) => t.type === 'treat' || (t.type === 'his' && t.kind !== 'event'))) continue;
    const answer = [segs[i], segs[i + 1], ...(segs[i + 1]?.q ? [] : [segs[i + 2]])].filter((s, k) => s && (k === 0 || !s.q));
    for (const s of answer) {
      const m = new RegExp(`\\b${DUR}`).exec(s.text);
      const w = !m && (ONSET_WORDS.exec(s.text) || (s !== segs[i] && ONSET_ANSWER.exec(s.text)));
      if (m || w) { s.used = true; return m ? `sejak ${durText(m)} yang lalu` : onsetWord(w[1]); }
    }
  }
  for (const re of [...ONSET_PATTERNS, ONSET_PAIN]) {
    const hits = segs.filter(re === ONSET_PAIN ? (s) => !s.q && !NOT_ONSET.test(s.text) : onsetSource)
      .map((s) => ({ s, m: re.exec(withoutAge(s.text)) })).filter((x) => x.m);
    if (hits.length) {
      const texts = uniq(hits.map((h) => durText(h.m)));
      hits.forEach((h) => { h.s.used = true; });
      if (texts.length === 1) return `sejak ${texts[0]} yang lalu`;
      check.push(`Lama keluhan terdengar berbeda: ${texts.join(' / ')}`);
      return '';
    }
  }
  for (const s of segs) {
    const w = onsetSource(s) && ONSET_WORDS.exec(s.text);
    if (w) { s.used = true; return onsetWord(w[1]); }
  }
  return '';
};

function onsetWord(w) {
  if (/^(?:hari|minggu|bulan|tahun) (?:lalu|kemarin)$/.test(w)) return `sejak 1 ${w.split(' ')[0]} yang lalu`;
  if (/^(?:19|20)\d{2}$/.test(w)) return `sejak tahun ${w}`;
  const month = w.replace(new RegExp(`\\b(?:${MONTHS})\\b`), cap);
  return `sejak ${month !== w && !/bulan/.test(w) ? `bulan ${month}` : month}`;
}

const SCALE_RANGE = new RegExp(`\\b(?:dari |antara )?(?:0|1|nol|satu) (?:sampai|hingga|ke|-) (?:10|sepuluh)\\b|\\b(?:0|1)-10\\b`);
const NUM = `(?:10|[0-9]|${NUM_ALT})`;
const toNum = (s) => (s in NUM_WORDS ? NUM_WORDS[s] : Number(s));
// "7,5" atau "tujuh setengah"
const HALF = new RegExp(`\\b(${NUM})(?:[.,]5| ?setengah)\\b`, 'g');
const NRS_DIRECT = new RegExp(`\\b(${NUM})(?: (?:sampai|atau) (${NUM}))? ?(?:dari|per|/) ?(?:10|sepuluh)\\b`);
const NRS_LABELLED = new RegExp(`\\b(?:skala|nrs|vas|angka)(?:nya)?(?: nyeri(?:nya)?)?(?: (?:di|ya|sekitar|sekarang|angka|itu))* (${NUM})\\b(?: (?:sampai|atau) (${NUM})\\b)?(?! (?:${UNIT}|kali|jam|menit))`);
const NRS_Q = /^(?:(?:terus|kalau|untuk|sekarang) )?(?:skala(?:nya)?|nrs|vas|angka(?:nya)?)(?: nyeri(?:nya)?)?(?: (?:bu|pak|mbak|mas|kak|ibu|bapak))?$|\b(?:skala|nilai|angka|nyeri|sakit)(?:nya)?\b.*\bberapa\b(?! (?:lama|kali|hari|minggu|bulan|tahun|jam|menit))|\bberapa\b.*\b(?:skala(?:nya)?|nyerinya|sakitnya|nilainya|angkanya|dari (?:10|sepuluh))\b/;

// "nyerinya 5", "sakitnya masih 6", "nyeri nol": angka harus menutup kalimat supaya jumlah lain tidak terbaca sebagai nilai.
const NRS_PAIN = new RegExp(`\\b(?:nyeri|sakit)(?:nya)?(?: (?:masih|sekarang|hari ini|sekitar|kira-kira|di|angka|itu|ya|jadi|menjadi|sudah|turun|naik|ke|skala|nilainya|antara|dapat|mungkin|kalau))* (${NUM})(?: (?:sampai|atau) (${NUM}))?(?: (?:${VOC}|saja|lah|sekarang|hari ini))*(?: (?:kalau|saat|waktu|pas) .*)?$`);
const NRS_CHANGE = new RegExp(`\\b(?:dari|sebelumnya|kemarin|awalnya|dulu) (${NUM})(?: (?:${VOC}|sekarang|sudah|turun|naik|tinggal))* (?:jadi|menjadi|ke|sekarang)(?: (?:jadi|tinggal|ke|di|angka|sekitar))* (${NUM})\\b(?! (?:${UNIT}|kali|jam|menit))`);
const NRS_STATE = new RegExp(`\\b(?:diam|istirahat|(?:di)?gerak(?:kan|in)?|bergerak|jalan|aktivitas|beraktivitas|duduk|malam|dipakai|tidur)(?: (?:sekitar|bisa|itu|ya))* (${NUM})(?= |$)(?! (?:sampai|menit|jam|kali|meter|km|kilo|langkah|${UNIT}))|\\b(${NUM}) (?:kalau|saat|waktu|pas) (?:diam|istirahat|(?:di)?gerak|bergerak|jalan|aktivitas)`, 'g');
const PAST = /\b(?:sebelumnya|dulu|kemarin|awalnya|minggu lalu|sesi lalu|pertama kali|waktu itu)\b/;

const extractNrs = (segs, check, options = []) => {
  const values = [];
  const take = (m, s, past = false) => {
    if (!m) return;
    const a = toNum(m[1]);
    const b = m[2] === undefined ? a : toNum(m[2]);
    if (a > 10 || b > 10) return;
    s.used = true;
    values.push({ s, past, lo: Math.min(a, b), hi: Math.max(a, b), v: a === b ? `${a}` : `${Math.min(a, b)} sampai ${Math.max(a, b)}` });
  };
  segs.forEach((s, i) => {
    const ranged = SCALE_RANGE.test(s.text);
    // "7,5" menjadi rentang 7 sampai 8, supaya terapis yang memilih.
    const text = s.text.replace(SCALE_RANGE, ' ').replace(HALF, (_, d) => `${toNum(d)} sampai ${toNum(d) + 1}`).replace(/\s+/g, ' ').trim();
    const past = PAST.test(text) && !/\b(?:sekarang|hari ini)\b/.test(text);
    const before = values.length;
    const change = /\b(?:nyeri|sakit|skala|nrs|vas|angka)/.test(text) || (segs[i - 1] && NRS_Q.test(segs[i - 1].text)) ? NRS_CHANGE.exec(text) : null;
    if (change) take([change[0], change[2]], s);
    else if (!s.q || !/\bberapa\b/.test(text)) take(NRS_DIRECT.exec(text) || NRS_LABELLED.exec(text) || (s.q ? null : NRS_PAIN.exec(text)), s, past);
    if (values.length > before) return;
    if (ranged || NRS_Q.test(text)) {
      s.used = true;
      // "nyerinya berapa" - "dari 0 sampai 10" - "tujuh": skalanya sendiri bukan jawaban.
      const scaleOnly = segs[i + 1] && !segs[i + 1].text.replace(SCALE_RANGE, '').trim();
      const next = segs[scaleOnly ? i + 2 : i + 1];
      if (next && (!next.q || /^\d/.test(next.text)) && !NRS_DIRECT.test(next.text) && !NRS_CHANGE.test(next.text)) {
        const re = new RegExp(`(?:^|[^\\w-])(${NUM})(?![\\w-])(?: (?:sampai|atau) (${NUM})\\b)?(?! (?:${UNIT}|kali|jam|menit|kilo|kg|orang|anak))`, 'g');
        [...next.text.replace(HALF, (_, d) => `${toNum(d)} sampai ${toNum(d) + 1}`).matchAll(re)].forEach((m) => take(m, next, PAST.test(next.text) && !/\bsekarang\b/.test(next.text)));
      }
    }
  });
  // "nyeri diam 2 gerak 6", atau "0 kalau diam" lalu "kalau dipakai jalan 5".
  segs.forEach((s, i) => {
    if (s.q) return;
    const pairs = [...s.text.matchAll(NRS_STATE)];
    const near = [segs[i - 1], segs[i - 2]].some((p) => p && (NRS_Q.test(p.text) || values.some((x) => x.s === p)));
    if (!pairs.length || !(near || pairs.length > 1 || /\b(?:skala|nrs|vas)\b/.test(s.text))) return;
    pairs.forEach((m) => take([m[0], m[1] || m[2]], s));
  });
  // Angka masa lalu hanya pembanding bila angka sekarang juga disebut.
  const now = values.some((x) => !x.past) ? values.filter((x) => !x.past) : values;
  const found = uniq(now.map((x) => x.v));
  if (found.length > 1 || (found.length === 1 && /sampai/.test(found[0]))) options.push(...uniq(now.flatMap((x) => [x.lo, x.hi]).map(String)).map(Number).sort((x, y) => x - y));
  if (found.length > 1) { check.push(`Terdengar beberapa angka nyeri: ${found.join(' / ')}`); return ''; }
  if (found.length === 1 && /sampai/.test(found[0])) check.push(`NRS berupa rentang (${found[0]}), pilih satu angka`);
  return found[0] || '';
};

// Lokasi utama, sisi, dan arah penjalaran.
const extractLocation = (segs, check) => {
  const mentions = [];
  const radTargets = [];
  const askedSide = [];
  segs.forEach((s, i) => {
    const rad = s.toks.findIndex((t) => t.kind === 'rad');
    const prev = segs[i - 1];
    const answersRad = !s.q && prev?.q && prev.toks.some((t) => t.kind === 'rad' || /ke mana/.test(prev.text)) && bareAnswer(s.text) !== 'no';
    s.toks.forEach((t, k) => {
      if (t.type === 'side' && !s.q && prev?.q && (/\bmana\b/.test(prev.text) || /kanan.*kiri|kiri.*kanan/.test(prev.text))) { askedSide.push(sideOf(t.m[1])); s.used = true; }
      if (t.type === 'side' && !s.q && /\b(?:bukan|salah|maksud(?:nya)?)\b/.test(s.text) && !s.toks.some((x) => x.type === 'body')) askedSide.push(sideOf(t.m[1]));
      if (t.type === 'sym' && !t.kind && !t.at && !s.toks.some((x) => x.type === 'body')) {
        const near = s.toks.slice(k + 1).find((x) => x.type === 'side' && /^(?:sebelah|sisi|bagian)/.test(x.raw));
        if (near) t.at = `sisi ${sideOf(near.m[1])}`;
      }
      if (t.type !== 'body') return;
      const body = bodyOf(t);
      // "pinggang saya sakit sekali sebelah kanan": sisi disebut belakangan.
      if (!body.side && s.toks.filter((x) => x.type === 'body').length === 1) {
        const later = s.toks.slice(k + 1).filter((x) => x.type === 'side' && /^(?:sebelah|yang|bagian|sisi) /.test(x.raw));
        if (later.length === 1) body.side = sideOf(later[0].m[1]);
      }
      const from = s.toks[k - 1]?.raw === 'dari';
      if (!from && ((rad >= 0 && k > rad) || answersRad)) {
        if (!s.q && (rad < 0 || polarity(segs, i, rad) === 'yes')) { radTargets.push(bodyText(body)); s.used = true; }
        return;
      }
      if (s.q) return;
      // "kesemutan di jari kaki" milik gejalanya, bukan lokasi keluhan utama.
      let j = k - 1;
      while (j >= 0 && (s.toks[j].type === 'conn' || s.toks[j].type === 'has')) j -= 1;
      if (s.toks[j]?.type === 'sym') { s.toks[j].at = bodyText(body); return; }
      // "tangan kanan dan kaki kanan lemah": gejalanya di semua tempat yang disebut.
      let g = k + 1;
      while (['join', 'comma', 'body', 'conn'].includes(s.toks[g]?.type)) g += 1;
      if (s.toks[g]?.type === 'sym' && s.toks[g].kind !== 'rad' && !s.toks.some((x) => x.pain || x.type === 'ache')) { s.toks[g].at = uniq([...(s.toks[g].at ? [s.toks[g].at] : []), bodyText(body)]).join(' dan '); return; }
      const askedSym = prev?.q && prev.toks.filter((x) => x.type === 'sym');
      if (askedSym?.length === 1 && bareAnswer(s.text) === 'yes') { askedSym[0].at = bodyText(body); s.used = true; return; }
      const pain = s.toks.some((x) => x.pain || x.type === 'ache' || x.raw === 'keluhan');
      const answersWhere = prev?.q && /\bmana\b/.test(prev.text);
      const joined = s.toks[k - 1]?.type === 'join' && s.toks[k - 2]?.type === 'body';
      mentions.push({ ...body, score: (pain ? 2 : 0) + (answersWhere ? 2 : 0), seg: i, joined, s });
    });
  });
  if (!mentions.length) return { parts: [], radTargets: uniq(radTargets) };
  const best = Math.max(...mentions.map((m) => m.score));
  const first = mentions.find((m) => m.score === best);
  first.s.used = true;
  const chiefs = [first, ...mentions.filter((m) => m !== first && m.seg === first.seg && m.joined)];
  const parts = chiefs.map((c) => {
    const sides = uniq([...mentions.filter((m) => m.part === c.part).map((m) => m.side), ...(chiefs.length === 1 ? askedSide : [])]);
    mentions.filter((m) => m.part === c.part && m.side).forEach((m) => { m.s.used = true; });
    if (sides.length > 1) { check.push(`Sisi ${c.part} terdengar berbeda: ${sides.join(' / ')}`); return c.part; }
    return bodyText({ part: c.part, side: sides[0] });
  });
  const names = chiefs.map((c) => c.part);
  const others = uniq(mentions.filter((m) => !names.includes(m.part) && m.score >= 2).map(bodyText));
  if (others.length) check.push(`Lokasi lain yang disebut: ${others.join(', ')}`);
  return { parts: uniq(parts), radTargets: uniq(radTargets) };
};

// "jatuh dari tangga 2 tahun yang lalu", "diabetes sudah 5 tahun". Kata "sejak" sengaja tidak dipakai:
// onsetHelpers membaca "sejak N ..." di Subjective sebagai awal keluhan.
const whenOf = (text, t) => {
  if (NOT_ONSET.test(text)) return '';
  const re = new RegExp(`\\b${DUR}`);
  const m = re.exec(text.slice(text.indexOf(t.raw) + t.raw.length)) || ((text.match(new RegExp(re, 'g')) || []).length === 1 ? re.exec(text) : null);
  if (!m) return '';
  if (t.type === 'his' && t.kind !== 'event') return /\b(?:sudah|sejak|selama|dari)\b/.test(text) ? ` (sudah ${durText(m)})` : '';
  return /\b(?:lalu|sudah|sejak)\b/.test(text) && (t.kind === 'event' || t.label === 'operasi') ? ` ${durText(m)} yang lalu` : '';
};

// Kumpulkan bukti tiap temuan dari semua kalimat; bukti yang bertentangan menjadi 'unsure'.
const collectFindings = (segs, types) => {
  const map = new Map();
  segs.forEach((s, si) => s.toks.forEach((t, ti) => {
    if (!types.includes(t.type)) return;
    const st = polarity(segs, si, ti);
    if (st === 'other') return;
    const f = map.get(t.label) || { label: t.label, type: t.type, kind: t.kind, yes: 0, no: 0, at: '' };
    if (st === 'gone') { f.gone = true; s.used = true; map.set(t.label, f); return; }
    if (st !== 'unsure') { f[st] += 1; s.used = true; if (s.q && segs[si + 1]) segs[si + 1].answered = true; }
    if (st === 'yes' && t.at) f.at = t.at;
    if (st === 'yes' && !s.q && ['his', 'treat'].includes(t.type) && s.toks.filter((x) => ['his', 'treat'].includes(x.type)).length === 1) f.when = f.when || whenOf(s.text, t);
    map.set(t.label, f);
  }));
  return [...map.values()].map((f) => ({
    ...f,
    status: f.gone ? 'gone' : f.yes && !f.no ? 'yes' : f.no && !f.yes ? 'no' : 'unsure',
  }));
};

const TOPIC_Q = [
  ['limit', /\b(?:susah|sulit|kesulitan|terganggu|terbatas|tidak bisa)\b/],
  ['goal', /\b(?:harapan(?:nya)?|target(?:nya)?|ingin(?:nya)?)\b/],
  ['better', /\b(?:enakan|berkurang|mendingan|membaik|reda|ringan|enak|hilang)\b/],
  ['worse', /\b(?:sakit|nyeri|kambuh|parah|berat|memberat|bertambah|muncul)(?:nya)?\b.*\b(?:kapan|saat|kalau|apa|bagaimana)\b|\b(?:kapan|saat apa|apa yang|apa)\b.*\b(?:sakit|nyeri|kambuh|parah|memberat|bertambah|muncul)(?:nya)?\b/],
];
const CAUSE_Q = /\b(?:kenapa|mengapa|gara-gara apa|karena apa|penyebab(?:nya)?|awal(?:nya| mulanya))\b/;

const questionTopic = (s) => {
  if (!s?.q) return null;
  if (ONSET_Q.test(s.text) || NRS_Q.test(s.text) || SCALE_RANGE.test(s.text)) return null;
  if (CAUSE_Q.test(s.text)) return 'cause';
  if (s.toks.some((t) => t.type === 'act') || !(INTERROG.test(s.text) || /\bapa\b/.test(s.text))) return null;
  const hit = TOPIC_Q.find(([, re]) => re.test(s.text));
  return hit ? hit[0] : null;
};

// "kesulitan ditekuk" tidak lazim: bentuk aktifnya untuk keterbatasan dan harapan.
const ACTIVE_FORM = { ditekuk: 'menekuk', diluruskan: 'meluruskan', digerakkan: 'menggerakkan', diangkat: 'mengangkat', diputar: 'memutar', ditekan: 'menekan' };

const activeForm = (label, s) => {
  const parts = uniq(s.toks.filter((t) => t.type === 'body').map((t) => t.m[2]));
  return ACTIVE_FORM[label] ? [ACTIVE_FORM[label], parts.length === 1 ? parts[0] : ''].filter(Boolean).join(' ') : label;
};

const extractActivities = (segs, check) => {
  const out = { worse: [], better: [], limit: [], cause: [], goal: [] };
  let lastKind = null;
  segs.forEach((s, i) => {
    const topic = questionTopic(segs[i - 1]);
    // "kalau naik tangga sakit" - "turun tangga juga"
    const inherit = /\bjuga$/.test(s.text) && !s.q ? lastKind : null;
    if (!s.q) lastKind = null;
    s.toks.forEach((t, ti) => {
      const isEaseTreat = t.type === 'treat' && /^(?:pijat|konsumsi obat|fisioterapi)$/.test(t.label);
      if (t.type !== 'act' && !isEaseTreat) return;
      let kind = classifyActivity(s.toks, ti);
      if (s.q) {
        const ans = answerOf(segs, i);
        if (ans === 'no' || !kind || kind === 'none') return;
        if (ans === 'unsure') { check.push(`Jawaban untuk "${s.text}" belum jelas`); return; }
      } else if ((!kind || (kind === 'cause' && topic !== 'cause')) && topic && bareAnswer(s.text) !== 'no') kind = topic;
      // "masih sakit tidak kalau duduk" - "kalau duduk lama masih"
      const asked = segs[i - 1];
      if (!kind && !s.q && asked?.q && !NRS_Q.test(asked.text) && /^(?:kalau|saat|waktu|pas)\b|\bmasih\b/.test(s.text) && asked.toks.some((x) => x.type === 'worse') && !asked.toks.some((x) => x.type === 'better') && bareAnswer(s.text) !== 'no' && !s.toks.some((x) => x.type === 'neg')) kind = 'worse';
      if (!kind) kind = inherit;
      if (!kind || kind === 'none') return;
      if (['worse', 'better', 'limit'].includes(kind)) lastKind = kind;
      if (!s.q && TAG_NO.test(s.text) && ['worse', 'better'].includes(kind)) { check.push(`Jawaban untuk "${s.text}" belum jelas`); return; }
      if (isEaseTreat && kind !== 'better') return;
      if (t.kind === 'ease' && kind !== 'better') return;
      // Kelelahan / cuaca / waktu bukan hal yang "sulit dilakukan" atau diharapkan.
      if (/^(?:kelelahan|cuaca dingin|malam hari|pagi hari|ditekan)$/.test(t.label) && kind !== 'worse') return;
      out[kind].push(kind === 'limit' || kind === 'goal' ? activeForm(t.label, s) : t.label);
      s.used = true;
    });
  });
  // "duduk" dan "duduk lama": cukup yang lebih rinci.
  Object.keys(out).forEach((k) => { out[k] = uniq(out[k]).filter((a, _, all) => !all.some((b) => b !== a && b.startsWith(`${a} `))); });
  const both = out.worse.filter((a) => out.better.includes(a));
  if (both.length) {
    check.push(`Memperberat atau meringankan? ${both.join(', ')}`);
    out.worse = out.worse.filter((a) => !both.includes(a));
    out.better = out.better.filter((a) => !both.includes(a));
  }
  return out;
};

const extractCauseEvents = (segs) => {
  const events = new Set();
  segs.forEach((s, i) => s.toks.forEach((t, k) => {
    if (t.kind !== 'event' || s.q) return;
    if (polarity(segs, i, k) !== 'yes') return;
    let j = k - 1;
    while (j >= 0 && ['conn', 'has'].includes(s.toks[j].type) && s.toks[j].raw !== 'pernah') j -= 1;
    const prev = segs[i - 1];
    if (/^salah /.test(t.label) && !/\bpernah\b/.test(s.text)) events.add(t.label);
    if (s.toks[j]?.type === 'cause' || s.toks[j]?.raw === 'sejak' || (prev?.q && CAUSE_Q.test(prev.text))) events.add(t.label);
  }));
  return [...events];
};

const extractBowel = (segs) => {
  const re = /\b(?:bab|bak|buang air|kencing|pipis)\b/;
  const ok = /\b(?:normal|lancar|aman|biasa|baik|tidak ada (?:masalah|gangguan|keluhan))\b/;
  let seen = false;
  for (let i = 0; i < segs.length; i += 1) {
    const s = segs[i];
    if (!re.test(s.text) || /kencing manis/.test(s.text)) continue;
    seen = true;
    const next = segs[i + 1];
    if ((!s.q && ok.test(s.text) && !/\btidak (?:normal|lancar)\b/.test(s.text)) || (next && !next.q && (ok.test(next.text) || (/gangguan|masalah|keluhan/.test(s.text) && bareAnswer(next.text) === 'no')) && !/tidak (?:normal|lancar)/.test(next.text))) {
      s.used = true; if (next && !ok.test(s.text)) next.used = true;
      return 'no';
    }
  }
  return seen ? 'unsure' : null;
};

const extractOccupation = (segs) => {
  const re = new RegExp(`\\b(${OCCUPATIONS.join('|')})\\b`);
  for (let i = 0; i < segs.length; i += 1) {
    const s = segs[i];
    const m = !s.q && re.exec(s.text);
    if (!m) continue;
    const about = /\b(?:kerja|bekerja|pekerjaan|profesi|sehari-hari)/;
    if (new RegExp(`^(?:saya|pasien) (?:seorang |memang )?${m[1]}\\b`).test(s.text) || /^(?:ibu rumah tangga|pensiunan)$/.test(m[1]) || about.test(s.text) || (segs[i - 1]?.q && about.test(segs[i - 1].text))) {
      s.used = true;
      return m[1] === 'pns' ? 'PNS' : m[1];
    }
  }
  return '';
};

// ───────────────────────── 5. Penyusunan cerita ─────────────────────────

const SMALL_TALK = /\b(?:terima kasih|assalamualaikum|waalaikumsalam|selamat (?:pagi|siang|sore|malam)|silakan|silahkan|permisi|perkenalkan)\b/;

const FILLER_WORD = new RegExp(`^(?:${NUM_ALT}|\\d+|\\d+\\/10|sejak|hari|minggu|bulan|tahun|skala|nyerinya|intensitas|mengeluh|mengeluhkan|datang|nrs|vas|dari|lalu|sekitar|hampir|menit|jam|lebih|katanya|kayaknya|sepertinya|alhamdulillah|setahun|sini|situ|dikit|kabarnya)$`);

const contentWords = (s) => s.toks.filter((t) => t.type === 'word' && t.raw.length > 2 && !FILLER_WORD.test(t.raw)).length;

// Sisi yang lebih berat bila keluhannya di dua sisi.
const heavierSide = (segs) => {
  for (const s of segs) {
    const m = !s.q && /\b(?:lebih|paling) (?:sakit|nyeri|parah|berat|kerasa|terasa)(?:nya)? (?:di |yang |sebelah |sisi |bagian )*(kanan|kiri)\b|\b(?:yang |sebelah |sisi )(kanan|kiri) (?:lebih|paling) (?:sakit|nyeri|parah|berat|kerasa|terasa)/.exec(s.text);
    if (m) { s.used = true; return m[1] || m[2]; }
  }
  return '';
};

// Fakta yang dikenali kamus tetapi tidak muncul di hasil akhir: kalimatnya tetap ditawarkan ke terapis.
const LOOSE = new Set(['act', 'his', 'treat', 'sym', 'qual', 'pattern', 'sudden', 'ache', 'body']);
const collectLeftovers = (segs, written) => {
  const done = written.toLowerCase();
  const said = (t) => {
    if (t.type === 'body') return done.includes(t.m[2]);
    if (t.type === 'ache') return done.includes(t.m[1]);
    const l = String(t.label || '').toLowerCase();
    return !l || done.includes(l) || done.includes(String(ACTIVE_FORM[l] || l).toLowerCase()) || (t.kind === 'rad' && done.includes('menjalar'));
  };
  return uniq(segs.filter((s) => {
    if (s.q || s.home || SMALL_TALK.test(s.text)) return false;
    const words = contentWords(s);
    // "dipijat malah tambah sakit": akibat buruk penanganan tidak punya tempat di cerita, jadi selalu ditawarkan.
    if (s.toks.some((t) => t.type === 'treat') && s.toks.some((t) => t.type === 'worse' && /\b(?:tambah|makin|semakin|lebih|bertambah|parah|kambuh)\b/.test(t.raw))) return true;
    if (s.toks.some((t) => LOOSE.has(t.type) && !said(t))) return s.toks.length >= 2 || words > 0 || !s.used;
    // Angka (lama, jumlah, nilai) yang terdengar tetapi tidak tertulis.
    if ((s.text.match(/\b\d+\b/g) || []).some((x) => !new RegExp(`\\b${x}\\b`).test(done))) return true;
    if (s.used) return words >= 2;
    return words >= 1 && s.toks.length >= 2;
  }).map((s) => tidySentence(s.text)));
};

/**
 * @param {string|string[]} transcript satu ucapan per baris
 * @returns {{ text: string, facts: number, check: string[], missing: string[], redFlags: string[], leftovers: string[] }}
 *   text: teks Subjective ("" bila tidak ada fakta yang terbaca)
 *   check: hal ambigu yang sengaja tidak ditulis
 *   nrsOptions: angka nyeri yang terdengar bila lebih dari satu, untuk dipilih terapis
 *   missing: topik anamnesis yang belum terdengar
 *   leftovers: kalimat yang belum masuk cerita, sudah dirapikan
 */
export const buildAnamnesisStory = (transcript) => {
  const lines = (Array.isArray(transcript) ? transcript : String(transcript || '').split('\n')).map((l) => String(l || '').trim()).filter(Boolean);
  const segs = toSegments(lines);
  const check = [];

  const onset = extractOnset(segs, check);
  const nrsOptions = [];
  const nrs = extractNrs(segs, check, nrsOptions);
  const { parts, radTargets } = extractLocation(segs, check);
  const acts = extractActivities(segs, check);
  const causeEvents = extractCauseEvents(segs);
  const findings = collectFindings(segs, ['sym', 'his', 'treat', 'qual', 'ache', 'pattern', 'sudden']);
  let bowel = extractBowel(segs);
  if (bowel === 'no' && findings.some((f) => f.label === 'gangguan BAB/BAK' && f.yes)) bowel = 'unsure';
  const job = extractOccupation(segs);

  const by = (type, status) => findings.filter((f) => f.type === type && f.status === status);
  const label = (f) => (f.at ? `${f.label} di ${f.at}` : f.label);
  const hasPain = segs.some((s, i) => s.toks.some((t, k) => t.pain && s.toks[k - 1]?.type !== 'neg' && !(s.q && answerOf(segs, i) === 'no')));
  // Token "ache" tidak punya label tetap: ambil kata dasarnya.
  const aches = uniq(segs.flatMap((s, i) => s.toks.map((t, k) => (t.type === 'ache' && polarity(segs, i, k) === 'yes' ? t.m[1] : ''))));
  if (aches.length) segs.forEach((s) => { if (!s.q && s.toks.some((t) => t.type === 'ache')) s.used = true; });

  const symptoms = by('sym', 'yes').filter((f) => f.kind !== 'rad');
  const firstSymptom = symptoms.find((f) => f.kind !== 'red');
  const rad = findings.find((f) => f.kind === 'rad');
  let main = '';
  let extraAches = aches;
  if (hasPain) main = 'nyeri';
  else if (aches.length) { main = `rasa ${aches[0]}`; extraAches = aches.slice(1); }
  else if (firstSymptom) main = label(firstSymptom);
  else if (parts.length) main = 'keluhan';
  // "jatuh dari motor" sudah menyebut "jatuh". Bila yang umum disangkal, terapis yang memastikan.
  findings.filter((f) => f.kind === 'event').forEach((f) => {
    const detail = findings.find((x) => x !== f && x.kind === 'event' && x.status === 'yes' && x.label.startsWith(`${f.label} `));
    if (!detail) return;
    if (f.status === 'no') check.push(`Ada atau tidak: ${detail.label}`);
    if (f.status === 'no') detail.status = 'skip';
    if (f.when && !detail.when) detail.when = f.when;
    f.status = 'skip';
  });
  const otherSymptoms = firstSymptom && main === label(firstSymptom) ? symptoms.filter((f) => f !== firstSymptom) : symptoms;

  // Keluhan utama
  const chief = main
    ? `Pasien datang dengan ${main === 'keluhan' ? 'keluhan' : `keluhan ${main}`}${parts.length && !(firstSymptom?.at && main === label(firstSymptom)) ? ` pada ${list(parts)}` : ''}${onset ? ` ${onset}` : ''}.`
    : (onset ? `Pasien datang dengan keluhan yang dirasakan ${onset}.` : '');

  // Riwayat sekarang
  const story = [];
  const sudden = by('sudden', 'yes');
  // Kejadian yang waktunya sama dengan awal keluhan adalah pencetusnya.
  findings.filter((f) => f.kind === 'event' && f.status === 'yes' && f.when && onset === `sejak${f.when}` && !causeEvents.includes(f.label)).forEach((f) => causeEvents.push(f.label));
  const causes = uniq([...causeEvents, ...acts.cause]);
  if (causes.length || sudden.length === 1) {
    story.push(`Keluhan muncul${sudden.length === 1 ? ` secara ${sudden[0].label}` : ''}${causes.length ? ` setelah ${list(causes.filter((c) => !causes.some((x) => x !== c && x.startsWith(`${c} `))).map((c) => { const f = findings.find((x) => x.label === c); return f?.when && !onset ? `${c}${f.when}` : c; }))}` : ''}.`);
  }
  const quality = by('qual', 'yes').map((f) => f.label);
  const pattern = by('pattern', 'yes');
  const feel = [];
  if (quality.length) feel.push(`dirasakan ${list(quality)}`);
  if (extraAches.length) feel.push(`disertai rasa ${list(extraAches)}`);
  if (pattern.length === 1) feel.push(`bersifat ${pattern[0].label}`);
  if (nrs) feel.push(`dengan intensitas ${nrs} dari 10`);
  const spreads = radTargets.length > 0 || rad?.status === 'yes';
  if (spreads) feel.push(`menjalar${radTargets.length ? ` hingga ke ${list(radTargets)}` : ''}`);
  const subject = hasPain || !main ? 'Nyeri' : 'Keluhan';
  if (feel.length === 1 && nrs) story.push(`Intensitas ${subject.toLowerCase()} ${nrs} dari 10.`);
  else if (feel.length) {
    const last = feel.length > 1 ? feel.pop() : null;
    story.push(`${subject} ${feel.join(', ')}${last ? (/^dengan/.test(last) ? ` ${last}` : `${feel.length > 1 ? ',' : ''} dan ${last}`) : ''}.`);
  }
  const heavier = /^.*\bkanan dan kiri\b/.test(parts.join(' ')) ? heavierSide(segs) : '';
  if (heavier) story.push(`Lebih berat pada sisi ${heavier}.`);
  if (!spreads && rad?.status === 'no') story.push(`${subject} tidak menjalar.`);
  if (otherSymptoms.length) story.push(`Pasien ${main ? 'juga ' : ''}mengeluhkan ${list(otherSymptoms.map(label))}.`);

  const gone = findings.filter((f) => f.type === 'sym' && f.status === 'gone').map((f) => f.label);
  if (gone.includes('menjalar')) story.push(`${subject} sudah tidak menjalar.`);
  const goneRest = gone.filter((g) => g !== 'menjalar');
  if (goneRest.length) story.push(`${cap(list(goneRest))} yang sempat dirasakan sudah hilang.`);

  const worse = acts.worse;
  const better = acts.better;
  if (worse.length && better.length) story.push(`Keluhan bertambah saat ${list(worse)}, serta berkurang dengan ${list(better)}.`);
  else if (worse.length) story.push(`Keluhan bertambah saat ${list(worse)}.`);
  else if (better.length) story.push(`Keluhan berkurang dengan ${list(better)}.`);
  if (acts.limit.length) story.push(`Dalam kegiatan sehari-hari, pasien kesulitan ${list(acts.limit)}.`);
  // Tiap penyangkalan mengulang "tidak ada": pembaca ICF memeriksa teks per klausa.
  const denied = [...by('sym', 'no').filter((f) => f.kind !== 'rad' && f.label !== 'gangguan BAB/BAK').map((f) => f.label), ...(bowel === 'no' ? ['gangguan BAB/BAK'] : [])];
  if (denied.length) story.push(`${cap(list(denied.map((d) => `tidak ada ${d}`)))}.`);
  if (acts.goal.length) story.push(`Pasien berharap dapat kembali ${list(acts.goal)} tanpa keluhan.`);

  // Riwayat dahulu, pengobatan, pekerjaan
  const past = [];
  const history = by('his', 'yes').filter((f) => !causeEvents.includes(f.label)).map((f) => `${f.label}${f.when || ''}`);
  if (history.length) past.push(`Pasien memiliki riwayat ${list(history)}.`);
  const noHistory = by('his', 'no').map((f) => f.label);
  if (noHistory.length) past.push(`${cap(list(noHistory.map((h) => `tidak ada riwayat ${h}`)))}.`);
  const treated = by('treat', 'yes').filter((f) => f.label !== 'pengobatan').map((f) => `${f.label}${f.when || ''}`);
  if (treated.length) past.push(`Penanganan yang pernah dijalani: ${list(treated)}.`);
  const untreated = by('treat', 'no').filter((f) => f.label !== 'pengobatan' || !treated.length).map((f) => f.label);
  if (untreated.length) past.push(`Pasien belum pernah menjalani ${list(untreated, 'maupun')}.`);
  if (job) past.push(`Sehari-hari pasien ${/^(?:ibu rumah tangga|pensiunan|mahasisw[ai]|pelajar)$/.test(job) ? 'adalah' : 'bekerja sebagai'} ${job}.`);

  findings.filter((f) => f.status === 'unsure' && f.type !== 'ache' && f.label !== 'pengobatan' && !(f.kind === 'rad' && spreads)).forEach((f) => check.push(`Ada atau tidak: ${f.label}`));
  if (bowel === 'unsure' && !findings.some((f) => f.label === 'gangguan BAB/BAK' && f.status !== 'yes')) check.push('Ada atau tidak: gangguan BAB/BAK');

  const redFlags = findings.filter((f) => f.kind === 'red' && f.status === 'yes').map((f) => f.label);
  segs.forEach((s) => { if (/\bred ?flags?\b/.test(s.text)) s.used = true; });
  const noRedFlag = !redFlags.length && lines.some((l) => /\b(?:tidak ada|tanpa|nihil) red ?flags?\b/.test(normalize(l)));

  const out = [];
  if (chief) out.push(`**Keluhan Utama:** ${chief}`);
  if (story.length) out.push(`**Riwayat Sekarang:** ${story.join(' ')}`);
  if (past.length) out.push(`**Riwayat Dahulu:** ${past.join(' ')}`);
  if (/^\d+$/.test(nrs)) out.push(`**Skala Nyeri (NRS):** ${nrs}/10.`);
  if (noRedFlag) out.push('**Skrining red flag:** tidak ditemukan.');

  const missing = [
    [!parts.length && !symptoms.some((f) => f.at), 'lokasi keluhan'],
    [!onset && !check.some((c) => c.startsWith('Lama keluhan')), 'sejak kapan'],
    [!nrs && !check.some((c) => c.includes('angka nyeri')), 'skala nyeri'],
    [!worse.length, 'yang memperberat'],
    [!better.length, 'yang meringankan'],
    [!findings.some((f) => f.type === 'his'), 'riwayat penyakit'],
    [!findings.some((f) => f.type === 'treat'), 'riwayat pengobatan'],
    [!noRedFlag && !bowel && !findings.some((f) => f.kind === 'red'), 'tanda bahaya (demam, berat badan turun, BAB/BAK)'],
  ].filter(([m]) => m).map(([, l]) => l);

  const leftovers = collectLeftovers(segs, [...out, ...check, ...redFlags].join(' '));

  return {
    text: out.join('\n'),
    facts: out.length ? story.length + past.length + (chief ? 1 : 0) : 0,
    check: uniq(check),
    nrsOptions,
    missing,
    redFlags,
    leftovers,
  };
};

// ───────────────────────── 6. Sesi lanjutan: hanya perubahan ─────────────────────────

const ABLE = /\b(?:sudah|sekarang|mulai|lumayan|baru)\b(?:(?! tidak| belum).)*\bbisa\b|^bisa\b/;
const HOME_WORD = /\b(?:latihan(?:nya)?|home program|gerakan(?:nya)? di rumah|pr(?:nya)?)\b/;
const HOME_ANSWER = [
  ['Kadang', /\b(?:kadang|jarang|kalau sempat|kalau ingat|bolong|tidak (?:selalu|rutin|setiap|tiap|sering))\b/],
  ['Belum', /\b(?:tidak sempat|belum sempat|belum|lupa|tidak pernah|tidak dikerjakan|tidak dilakukan|tidak)\b/],
  ['Rutin', /\b(?:rutin|(?:setiap|tiap) (?:hari|pagi|malam|sore)|rajin|terus)\b/],
];
const SINCE = [
  ['Membaik', /\b(?:lebih |agak |mulai |sudah |jauh |jadi )*(?:enakan|lebih enak|mendingan|membaik|lebih baik|lebih ringan|nyerinya berkurang|sakitnya berkurang|sudah berkurang|(?:banyak |sedikit )?berkurang(?: jauh| banyak| sedikit)?|hilang|sudah jarang (?:sakit|nyeri|kambuh)|sudah tidak (?:terlalu |begitu |terasa |ada )?(?:sakit|nyeri)(?:nya)?)\b/],
  ['Memburuk', /\b(?:memburuk|(?:tambah|makin|semakin|lebih) (?:sakit|nyeri|parah|berat)|kambuh(?: lagi)?|kumat(?: lagi)?|(?:jadi |muncul )?(?:sakit|nyeri) lagi)\b/],
  ['Tetap', /\b(?:masih sama|sama saja|sama seperti|begitu saja|tidak ada perubahan|belum ada perubahan|tetap sama)\b/],
];

const homeAnswer = (segs) => {
  for (let i = 0; i < segs.length; i += 1) {
    if (!HOME_WORD.test(segs[i].text)) continue;
    // "latihannya dikerjakan bu" - "kadang-kadang mas": pertanyaannya sering tanpa kata tanya.
    const next = segs[i + 1];
    const short = !segs[i].q && next && !next.q && next.text.split(' ').length <= 4 && !next.toks.some((t) => ['act', 'body', 'sym', 'worse'].includes(t.type));
    const said = [segs[i], ...(segs[i].q ? segs.slice(i + 1, i + 3) : short ? [next] : [])].filter((s) => !s.q);
    for (const s of said) {
      const hit = HOME_ANSWER.find(([, re]) => re.test(s.text)) || (segs[i].q && bareAnswer(s.text) === 'no' ? ['Belum'] : null);
      if (hit) { segs[i].home = true; s.home = true; s.used = true; return hit[0]; }
    }
    segs[i].home = true;
  }
  return null;
};

/**
 * Cerita singkat untuk sesi lanjutan: hanya yang berubah sejak sesi lalu, tanpa "Pasien datang dengan keluhan".
 * Aturan kehati-hatiannya sama: yang ambigu masuk `check`, bukan ke cerita.
 * @returns {{ text, status: 'Membaik'|'Tetap'|'Memburuk'|null, nrs: number|null, home: 'Rutin'|'Kadang'|'Belum'|null, check, missing, redFlags, leftovers }}
 */
export const buildFollowUpStory = (transcript) => {
  const lines = (Array.isArray(transcript) ? transcript : String(transcript || '').split('\n')).map((l) => String(l || '').trim()).filter(Boolean);
  const segs = toSegments(lines);
  const check = [];
  const nrsOptions = [];
  const nrsText = extractNrs(segs, check, nrsOptions);
  const nrs = /^\d+$/.test(nrsText) ? Number(nrsText) : null;
  const home = homeAnswer(segs);

  const states = [];
  segs.forEach((s, si) => {
    if (s.q) return;
    // "kesemutannya sudah hilang" adalah perubahan satu gejala, bukan kondisi umum.
    if (s.toks.some((t, ti) => t.type === 'sym' && t.kind !== 'rad' && polarity(segs, si, ti) !== 'no')) return;
    SINCE.forEach(([key, re]) => {
      const m = re.exec(s.text);
      // "enakan kalau rebahan" adalah peringan, bukan kondisi sejak sesi lalu.
      if (!m || /\b(?:tidak|belum)\s*$/.test(s.text.slice(0, m.index)) || /^\s*(?:lagi |itu |ya )?(?:kalau|saat|waktu|pas|ketika|dengan|buat|setelah|habis)\b/.test(s.text.slice(m.index + m[0].length)) || /\b(?:kalau|saat|waktu|pas|ketika)\b[^,]*$/.test(s.text.slice(0, m.index))) return;
      states.push({ key, now: /\b(?:sekarang|hari ini)\b/.test(s.text), s });
    });
  });
  // "habis terapi tambah sakit, sekarang sudah enakan": yang disebut "sekarang" yang berlaku.
  const current = uniq(states.filter((x) => x.now).map((x) => x.key));
  const valid = current.length === 1 ? states.filter((x) => x.now) : states;
  valid.forEach((x) => { x.s.used = true; });
  const said = uniq(valid.map((x) => x.key));
  if (said.length > 1) check.push(`Kondisi terdengar berbeda: ${said.map((x) => x.toLowerCase()).join(' / ')}`);
  const status = said.length === 1 ? said[0] : null;

  // "sekarang bisa naik tangga": kemampuan baru, dikeluarkan dulu supaya tidak terbaca sebagai pemberat atau peringan.
  const able = [];
  segs.forEach((s) => {
    if (s.q || !ABLE.test(s.text)) return;
    const at = s.toks.findIndex((t) => t.type === 'conn' && t.raw === 'bisa');
    if (at < 0) return;
    const acts = s.toks.slice(at).filter((t) => t.type === 'act' && t.kind !== 'ease');
    if (!acts.length) return;
    const without = /\btanpa (pegangan|tongkat|walker|kruk|bantuan|nyeri|sakit|dibantu)\b/.exec(s.text);
    able.push(`${list(uniq(acts.map((t) => t.label)))}${without ? ` tanpa ${without[1] === 'sakit' ? 'nyeri' : without[1]}` : ''}`);
    s.toks = s.toks.slice(0, at);
    s.used = true;
  });
  // "tidur sudah nyaman"
  const eased = [];
  segs.forEach((s) => {
    if (s.q || s.home) return;
    const at = s.toks.findIndex((t, k) => t.type === 'act' && t.kind !== 'ease' && s.toks[k + 1]?.raw === 'sudah' && s.toks.slice(k + 2, k + 4).some((x) => x.type === 'better'));
    if (at < 0) return;
    eased.push(s.toks[at].label);
    s.toks = s.toks.filter((_, k) => k !== at);
    s.used = true;
  });
  const rest = segs.filter((s) => !s.home);
  const acts = extractActivities(rest, check);
  const events = extractCauseEvents(rest);
  const found = collectFindings(rest, ['sym', 'treat']);
  const gone = found.filter((f) => f.type === 'sym' && f.status === 'gone').map((f) => f.label);
  const yes = found.filter((f) => f.status === 'yes'), no = found.filter((f) => f.status === 'no');
  const aches = uniq(rest.flatMap((s, i) => s.toks.map((t, k) => (t.type === 'ache' && !s.q && polarity(rest, i, k) === 'yes' ? t.m[1] : ''))));
  const label = (f) => (f.at ? `${f.label} di ${f.at}` : f.label);
  found.filter((f) => f.status === 'unsure' && f.label !== 'pengobatan').forEach((f) => check.push(`Ada atau tidak: ${f.label}`));

  const out = [];
  if (status) out.push({ Membaik: 'Keluhan membaik sejak sesi lalu.', Memburuk: 'Keluhan memburuk sejak sesi lalu.', Tetap: 'Keluhan masih sama seperti sesi lalu.' }[status]);
  const causes = uniq([...events, ...acts.cause]);
  if (causes.length) out.push(`Keluhan muncul lagi setelah ${list(causes)}.`);
  if (able.length) out.push(`Sudah bisa ${list(uniq(able))}.`);
  if (acts.worse.length) out.push(`Masih terasa saat ${list(acts.worse)}.`);
  if (acts.better.length) out.push(`Berkurang dengan ${list(acts.better)}.`);
  if (acts.limit.length) out.push(`Masih kesulitan ${list(acts.limit)}.`);
  const symptoms = yes.filter((f) => f.type === 'sym').map(label);
  if (symptoms.length) out.push(`Ada ${list(symptoms)}.`);
  if (aches.length) out.push(`Masih ada rasa ${list(aches)}.`);
  if (gone.includes('menjalar')) out.push('Nyeri sudah tidak menjalar.');
  const goneRest = gone.filter((g) => g !== 'menjalar');
  if (goneRest.length) out.push(`${cap(list(goneRest))} sudah hilang.`);
  if (eased.length) out.push(`Sudah lebih nyaman saat ${list(uniq(eased))}.`);
  const denied = no.filter((f) => f.type === 'sym').map((f) => f.label);
  if (denied.length) out.push(`${cap(list(denied.map((d) => `tidak ada ${d}`)))}.`);
  const treated = yes.filter((f) => f.type === 'treat' && !['fisioterapi', 'pengobatan'].includes(f.label)).map((f) => f.label);
  if (treated.length) out.push(`Di luar sesi: ${list(treated)}.`);

  return {
    text: out.join(' '),
    status,
    nrs,
    nrsOptions,
    home,
    check: uniq(check),
    missing: [[!status && said.length < 2, 'kondisi sejak sesi lalu'], [!nrsText, 'skala nyeri'], [!home, 'latihan di rumah']].filter(([m]) => m).map(([, l]) => l),
    redFlags: yes.filter((f) => f.kind === 'red').map((f) => f.label),
    leftovers: collectLeftovers(segs, [...out, ...check, nrsText].join(' ')),
  };
};

const NRS_LINE = /(^|\n)\*\*Skala Nyeri \(NRS\):\*\*[^\n]*/i;
const RED_LINE = /(^|\n)\*\*Skrining red flag:\*\*[^\n]*/i;
const sentencesOf = (t) => t.split(/\.\s+/).map((x) => x.replace(/\.$/, '').trim()).filter(Boolean);
const wordsOf = (t) => t.toLowerCase().match(/[\p{L}\d/-]+/gu) || [];

/**
 * Tambahkan cerita ke Subjective tanpa menimpa isinya. Baris NRS / red flag yang sudah
 * dipilih terapis dipertahankan, jadi tidak pernah ada dua baris yang bertentangan.
 * Judul yang sudah ada tidak diulang: kalimat barunya disambung di baris itu.
 */
export const mergeAnamnesis = (existing, addition) => {
  let base = String(existing || '').replace(/\s+$/, '');
  let add = String(addition || '').trim();
  [NRS_LINE, RED_LINE].forEach((re) => { if (re.test(base)) add = add.replace(re, ''); });
  add = add.trim();
  if (!base) return add;
  const rest = add.split('\n').filter((line) => {
    const m = /^\*\*(Keluhan Utama|Riwayat Sekarang|Riwayat Dahulu):\*\*\s*(.*)$/.exec(line);
    if (!m) return true;
    const at = new RegExp(`(^|\\n)(\\*\\*${m[1]}:\\*\\*)([^\\n]*)`, 'i');
    const old = at.exec(base);
    if (!old) return true;
    // Kalimat yang isinya sudah tercakup satu kalimat lama tidak diulang; "tidak" harus sama di keduanya.
    const known = sentencesOf(old[3]).map((x) => new Set(wordsOf(x)));
    const fresh = sentencesOf(m[2]).filter((x) => !known.some((k) => k.has('tidak') === wordsOf(x).includes('tidak') && wordsOf(x).every((w) => k.has(w))));
    if (fresh.length) {
      const before = old[3].trim();
      const joined = [before && !/[.!?]$/.test(before) ? `${before}.` : before, `${fresh.join('. ')}.`].filter(Boolean).join(' ');
      base = base.replace(at, (_, lead, title) => `${lead}${title} ${joined}`);
    }
    return false;
  }).join('\n').trim();
  return rest ? `${base}\n\n${rest}` : base;
};
