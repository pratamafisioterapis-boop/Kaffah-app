// Saran untuk pasien, dipakai PDF dan "Panduan di rumah" di portal supaya isinya sama: sedikit, tidak berulang, bahasanya tenang.
// Teks SOAP tidak diubah, hanya diringkas saat ditampilkan, tanpa AI. Aturan dan daftar tandanya: docs/LAPORAN_TERAPI.md.
// Uji: node scripts/test-saran-pasien.mjs

/** Judul yang sama di PDF dan portal. */
export const JUDUL = { lakukan: 'Lakukan', hindari: 'Hindari', kabari: 'Kabari kami kalau', darurat: 'Langsung ke dokter atau IGD kalau' };
export const BATAS = { lakukan: 4, hindari: 3, kabari: 4 };

const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const kecil = (s) => (/^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));
const rapi = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const kunci = (s) => rapi(s).toLowerCase().replace(/[–—]/g, '-').replace(/[.\s]+$/, '');

// ── Memilah teks Edukasi ──
const PENANDA = /^(?:[-•*]|\d+[.)])\s+/;
const HINDARI = /^(?:hindari|jangan|tidak boleh|kurangi|batasi)\b/i;
const TANDA = /^(?:informasikan|apabila|segera|bila|jika|hubungi)\b|\bhubungi\b|\bsegera (?:ke|hubungi|kontrol|periksa)\b/i;
const pilah = (teks) => {
  const out = { lakukan: [], hindari: [], tanda: [], lain: [] };
  let bagian = '';
  String(teks ?? '').split('\n').map((l) => l.trim()).filter((l) => l && !/^@@|^EDUKASI PASIEN/.test(l)).forEach((l) => {
    if (/^[^:]{2,60}:$/.test(l)) {
      bagian = /hindari/i.test(l) ? 'hindari' : /segera|dokter/i.test(l) ? 'tanda' : /lakukan/i.test(l) ? 'lakukan' : 'lain';
      if (bagian === 'lain') out.lain.push(l);
      return;
    }
    const butir = PENANDA.test(l), isi = l.replace(PENANDA, '');
    if (butir && bagian) out[bagian].push(bagian === 'lain' ? l : isi);
    else if (HINDARI.test(isi) && butir) out.hindari.push(isi);
    else if (TANDA.test(isi)) out.tanda.push(isi);
    else (butir ? out.lakukan : out.lain).push(isi);
  });
  return out;
};

// ── Lakukan dan Hindari ──
// [topik, pola, urutan (kecil = didahulukan), kalimat pendek]. Satu topik tampil sekali. Tanpa kalimat pendek: teks aslinya, dipotong di anak kalimat pertama.
const LAKUKAN = [
  ['anjuran', /^ikuti (?:anjuran|instruksi) dokter/i, 1, 'Ikuti anjuran dokter soal penyangga, batas gerak, dan beban.'],
  ['alat', /alas kaki yang pas dan alat bantu/i, 1, 'Pakai alas kaki yang pas dan alat bantu jalan sesuai anjuran.'],
  ['penyangga', /penyangga|bidai|korset|alat bantu jalan|bersol keras|sebelum diizinkan/i, 1],
  ['gizi', /berprotein/i, 4, 'Makan cukup protein, jangan merokok, dan jaga gula darah bila diabetes.'],
  ['tinggi', /lebih tinggi dari/i, 2],
  ['luka', /\bluka\b|balutan/i, 2, 'Jaga luka tetap bersih dan kering.'],
  ['kulit', /periksa (?:kulit|kaki|kedua kaki)|prostesis|stump/i, 2],
  ['mata', /lindungi mata/i, 2, 'Lindungi mata dari debu dan angin, dan jaga agar tidak kering.'],
  ['latihan', /latihan di rumah|sesuai program|yang telah diajarkan/i, 3, 'Lakukan latihan di rumah sesuai jadwal dari terapis.'],
  ['imbang', /keseimbangan di dekat/i, 3, 'Latihan keseimbangan selalu di dekat pegangan yang kokoh.'],
  ['rumah', /rumah aman|lingkungan rumah|area rumah|amankan rumah/i, 3, 'Pastikan rumah aman: lantai tidak licin, terang, dan ada pegangan.'],
  ['gula', /penyakit penyerta|gula darah/i, 6.5, 'Bila punya diabetes atau penyakit lain, kontrol rutin sesuai anjuran dokter.'],
  ['obat', /minum obat/i, 4, 'Minum obat dan kontrol rutin sesuai anjuran dokter.'],
  ['bangun', /misalnya duduk terlebih dahulu/i, 4, 'Bangun perlahan: duduk dulu sebentar, baru berdiri.'],
  ['istirahat', /jeda istirahat/i, 4, 'Selingi aktivitas dengan istirahat, lalu naikkan sedikit demi sedikit.'],
  ['bahu', /^gerakkan bahu/i, 5, 'Gerakkan bahu ringan setiap hari, jangan didiamkan.'],
  ['angkat', /tekuk lutut dan dekatkan/i, 5, 'Saat mengangkat beban, tekuk lutut dan dekatkan beban ke badan.'],
  ['sepatu', /ruang jari/i, 5, 'Pilih sepatu yang lapang di jari, jangan yang sempit atau berhak tinggi.'],
  ['kaki', /alas kaki/i, 5, 'Pakai alas kaki yang empuk dan menopang.'],
  ['aktif', /tetap (?:aktif|bergerak|beraktivitas|gerakkan)|aktivitas ringan/i, 6, 'Tetap bergerak ringan sesuai kemampuan.'],
  // Cedera baru: dingin didahulukan, dan yang hangat tidak ikut tampil.
  ['kompres', /^kompres dingin pada/i, 6, 'Kompres dingin 10-15 menit bila nyeri atau bengkak.'],
  ['kompres', /^kompres hangat.*kompres dingin/i, 7, 'Kompres hangat 10-15 menit saat kaku, kompres dingin saat nyeri setelah aktivitas.'],
  ['kompres', /^kompres/i, 7],
  ['jeda', /ubah posisi|setiap 30|ergonomi|layar|posisi duduk|postur/i, 7],
  ['tahap', /bertahap/i, 8, 'Naikkan aktivitas sedikit demi sedikit.'],
  ['catat', /catat perkembangan|sampaikan perkembangan/i, 9],
];
const HINDAR = [
  ['lari', /sampai kekuatan otot/i, 1, 'Menendang, lari cepat, atau berubah arah mendadak sampai otot kuat kembali.'],
  ['putar', /memutar lutut saat/i, 1, 'Memutar lutut saat kaki menapak dan jongkok dalam, sampai dinyatakan aman.'],
  ['izin', /diizinkan|dinyatakan aman|\bluka\b|tumit/i, 1],
  ['duduk', /^(?:hindari|jangan) (?:duduk|berdiri)(?: atau berdiri)? (?:terlalu )?lama/i, 4, 'Duduk atau berdiri terlalu lama. Ubah posisi tiap 30-45 menit.'],
  ['silang', /bersila|menyilang/i, 5, 'Duduk bersila atau menyilangkan kaki.'],
  ['jongkok', /^kurangi sementara.*jongkok/i, 5, 'Kurangi jongkok dalam, berlutut, dan naik turun tangga selama nyeri.'],
  ['jongkok', /jongkok|berlutut/i, 5],
  ['lengan', /^kurangi sementara aktivitas mengangkat lengan/i, 5, 'Kurangi mengangkat lengan di atas kepala dan membawa beban berat.'],
  ['tidur', /menindih/i, 5],
  ['lari', /lari|tendang|lompat/i, 5],
  ['beban', /beban|\btas\b/i, 5],
  ['genggam', /menggenggam|menjepit/i, 5],
  ['cedera', /memicu nyeri pada area cedera/i, 6, 'Kurangi dulu aktivitas yang memicu nyeri.'],
  ['pijat', /pijatan/i, 6, 'Pijatan keras di area yang baru cedera.'],
  ['tekan', /menekan area/i, 7, 'Menekan area yang kesemutan atau baal terlalu lama.'],
];

const PENTING = 1; // urutan 1: larangan dan alat dari dokter, tiap kalimat berdiri sendiri dan tidak dipotong
const potong = (s) => {
  const m = /^(.{18,}?)(?:;|\. |, (?:lalu|serta|karena|agar|kemudian|terutama)\b|,? dan (?:gunakan|cari|usahakan|hindari|lakukan|tingkatkan|topang|jaga|beristirahat|gerakkan|fokus|pakai|ubah)\b)/i.exec(s);
  return rapi((m ? m[1] : s).replace(/[.\s]+$/, ''));
};
/** Satu baris saran -> { topik, urut, teks }. Di bawah judul "Hindari", kata "Hindari"/"Jangan" di depan tidak diulang. */
const ringkasBaris = (baris, daftar, judulHindari) => {
  const [topik, , urut, pendek] = daftar.find(([, re]) => re.test(baris)) || [kunci(baris), null, 6];
  const isi = urut === PENTING ? rapi(baris).replace(/[.\s]+$/, '') : potong(baris);
  const teks = pendek || `${besar(judulHindari ? isi.replace(/^(?:hindari|jangan|tidak boleh)\s+/i, '').replace(/(, (?:dan|serta)|;) hindari /gi, ' dan ') : isi)}.`;
  return { topik: urut === PENTING && !pendek ? kunci(teks) : topik, urut, teks };
};
const ringkasDaftar = (baris, sendiri, daftar, batas, judulHindari, tanpa = []) => {
  const milik = baris.filter(sendiri).map((b) => (judulHindari ? besar(b.replace(/^(?:hindari|jangan)\s+/i, '')) : besar(b)));
  const topikMilik = baris.filter(sendiri).map((b) => ringkasBaris(b, daftar, judulHindari).topik);
  const lihat = new Set([...topikMilik, ...tanpa]);
  const umum = baris.filter((b) => !sendiri(b)).map((b) => ringkasBaris(b, daftar, judulHindari))
    .map((x, i) => ({ ...x, i })).sort((a, b) => a.urut - b.urut || a.i - b.i)
    .filter((x) => !lihat.has(x.topik) && lihat.add(x.topik));
  const dipakai = umum.slice(0, Math.max(batas - milik.length, 0));
  return { teks: [...milik, ...dipakai.map((x) => x.teks)], topik: [...topikMilik, ...dipakai.map((x) => x.topik)] };
};

// ── Kapan langsung ke dokter, dan kapan cukup mengabari klinik ──
// DARURAT tidak pernah dibuang karena batas jumlah, hanya digabung menjadi satu kalimat. Urutannya dari yang paling berbahaya.
// Isi klinisnya milik pemilik klinik; jangan menghapus atau memindah tanda tanpa persetujuannya.
const DARURAT = {
  sesak: 'tiba-tiba sesak napas', sesakberat: 'sesak makin berat', dada: 'nyeri dada', bibir: 'bibir kebiruan', batukdarah: 'batuk darah',
  sadar: 'kesadaran menurun', pingsan: 'pingsan', kejang: 'kejang', pelo: 'bicara pelo', mencong: 'wajah mencong', lemah: 'lengan atau kaki tiba-tiba lemah',
  ganda: 'pandangan ganda', lihat: 'penglihatan terganggu', mata: 'mata sangat merah dan nyeri', telan: 'sulit menelan', putar: 'pusing berputar hebat',
  kepala: 'sakit kepala hebat yang tidak biasa', bentur: 'sakit kepala setelah terbentur', leherkaku: 'demam dengan leher kaku', leher: 'nyeri leher setelah jatuh atau kecelakaan',
  buangair: 'sulit kencing atau menahan buang air', selangkangan: 'baal di selangkangan', tungkai: 'kaki makin lemah', lemahcepat: 'rasa lemah yang cepat memburuk',
  kencang: 'nyeri hebat dengan otot sangat kencang', pucat: 'kaki atau jari pucat/kebiruan', kakipucat: 'kaki pucat/kebiruan', jaripucat: 'jari pucat/kebiruan', hitam: 'kulit atau luka menghitam',
  betis: 'betis bengkak dan nyeri', luka: 'luka makin merah atau bernanah', demammerah: 'demam disertai bengkak merah', demampanggul: 'demam disertai nyeri panggul', demam: 'demam',
  tumpuan: 'tidak bisa menapak', napak: 'tidak bisa menapak setelah jatuh', cedera: 'tidak bisa menapak, bergerak, atau berubah bentuk setelah cedera', bentuk: 'tidak bisa digerakkan atau berubah bentuk setelah cedera', cepat: 'bengkak cepat membesar', lepas: 'sendi lepas lagi', jatuh: 'jatuh sampai cedera',
  perut: 'nyeri perut hebat mendadak', muntah: 'muntah terus', babdarah: 'buang air besar berdarah', darah: 'perdarahan yang tidak biasa', bau: 'keluar cairan berbau',
  kencing: 'tidak bisa kencing', kencingdarah: 'kencing berdarah', teh: 'kencing berwarna gelap seperti teh', rahang: 'rahang terkunci', benturan: 'nyeri hebat setelah terbentur', diri: 'muncul keinginan menyakiti diri',
  lututkunci: 'lutut terkunci atau goyah', lututlurus: 'lutut tidak bisa diluruskan sendiri', ujungjari: 'ujung jari tidak bisa ditekuk atau diluruskan', kelingking: 'jari manis dan kelingking baal atau lemah',
  tanganjatuh: 'pergelangan tangan atau jari tidak bisa diangkat', tumit: 'kulit belakang tumit pucat atau menghitam', lipatpaha: 'nyeri selangkangan mendadak bertambah', kakipendek: 'kaki tampak lebih pendek',
  anakdiam: 'anak tidak mau menggerakkan tangan atau kakinya', anakmundur: 'kemampuan anak yang sudah ada hilang',
};
// Yang bisa menunggu balasan klinik; urutannya yang didahulukan bila lebih dari batas.
const KABARI = {
  umum: 'Keluhan bertambah atau muncul keluhan baru.', baru: 'Muncul demam, bengkak, kesemutan, atau rasa lemah.', kikuk: 'Tangan terasa kikuk atau jalan jadi sulit.',
  saraf: 'Kesemutan, baal, atau rasa lemah bertambah.', leherputar: 'Muncul pusing berputar, atau lengan terasa lemah.', takbangun: 'Sulit bangun sendiri, atau badan makin lemah.', tumpu: 'Tidak bisa menapak atau menggerakkan sendi.',
  waspada: 'Demam, nyeri hebat di malam hari, atau berat badan turun.', trauma: 'Nyeri setelah jatuh atau terbentur keras.', lukabaal: 'Ada luka yang sulit sembuh.',
  kunci: 'Lutut terkunci atau terasa goyah.', bengkak: 'Bengkak bertambah.', benjolan: 'Muncul benjolan keras, atau lutut makin sulit ditekuk.', tanganpanas: 'Tangan tetap bengkak, panas, atau nyeri seperti terbakar.',
  jarisilang: 'Jari tampak menyilang saat menggenggam.', postur: 'Bentuk punggung cepat berubah, terutama pada anak dan remaja.', memar: 'Mudah memar, atau jantung berdebar saat berdiri.', telinga: 'Pendengaran terganggu atau pusing menetap.', hamil: 'Ada kemungkinan hamil.',
};
// Dipakai bila demam sudah ada di DARURAT, supaya satu tanda tidak punya dua anjuran.
const TANPA_DEMAM = { baru: 'Muncul bengkak, kesemutan, atau rasa lemah.', waspada: 'Nyeri hebat di malam hari, atau berat badan turun.' };
// Kalimat tanda di template (education_lists.red dan penutup diagnosis_education.advice) -> tandanya. Kalimat yang tidak ada di sini tampil apa adanya.
const TANDA_BAKU = Object.fromEntries(`
Sesak napas mendadak memburuk atau napas sangat cepat. => sesakberat
Nyeri dada, batuk darah, atau bibir kebiruan. => dada batukdarah bibir
Demam tinggi atau kesadaran menurun. => demam sadar
Nyeri baru yang berbeda dari biasanya. => umum
Kelemahan, mati rasa, atau gangguan BAK/BAB. => buangair saraf
Demam, penurunan berat badan, atau perasaan putus asa/berniat menyakiti diri. => diri waspada
Jatuh dengan cedera atau tidak bisa bangun sendiri. => jatuh takbangun
Pusing, pingsan, atau nyeri dada. => pingsan dada
Kelemahan atau bicara pelo yang tiba-tiba. => pelo lemah
Penurunan berat badan atau kondisi umum memburuk. => takbangun waspada
Nyeri makin berat atau tidak membaik setelah beberapa minggu. => umum
Muncul kelemahan, kesemutan, bengkak, atau demam baru. => baru
Keluhan baru yang membuat Anda khawatir. => umum
Demam, muntah terus, BAB berdarah/hitam. => demam muntah babdarah
Nyeri hebat mendadak atau perut keras. => perut
Penurunan berat badan tanpa sebab atau kemungkinan hamil. => waspada hamil
Demam, luka merah/bernanah/terbuka. => demam luka
Betis bengkak, nyeri, atau hangat; sesak napas mendadak. => betis sesak
Nyeri makin hebat atau kesemutan/baal baru. => umum saraf
Ujung anggota gerak dingin atau kebiruan. => jaripucat
Deformitas atau tidak bisa menumpu/menggerakkan sama sekali. => bentuk
Baal, ujung dingin/pucat, atau kebiruan. => jaripucat saraf
Bengkak yang cepat membesar atau nyeri makin hebat. => cepat umum
Demam atau area merah dan hangat. => demammerah
Tidak bisa menumpu sama sekali atau terlihat berubah bentuk. => tumpu
Kaki bengkak, merah, hangat disertai demam. => demammerah
Kaki dingin, pucat, atau kebiruan. => kakipucat
Luka kaki sulit sembuh (terutama bila diabetes). => lukabaal
Sendi baru bengkak, merah, hangat, atau demam. => demammerah
Kelemahan, mati rasa, atau gangguan penglihatan/mata merah. => lihat mata saraf
Penurunan berat badan atau sesak napas. => sesak waspada
Nyeri makin berat atau menjalar disertai kesemutan. => umum saraf
Kelainan bentuk yang cepat memburuk (terutama pada anak/remaja). => postur
Gangguan napas atau nyeri dada. => sesak dada
Lutut terkunci dan tidak bisa diluruskan. => kunci
Lutut bengkak cepat, merah, hangat, atau demam. => demammerah cepat
Tidak bisa menumpu setelah cedera. => napak
Betis bengkak dan nyeri (curiga bekuan darah). => betis
Bahu tidak bisa digerakkan atau berubah bentuk setelah cedera. => bentuk
Nyeri dada atau lengan kiri disertai sesak/keringat dingin. => dada sesak
Lengan lemah, kesemutan, atau bengkak mendadak. => saraf bengkak
Demam atau bahu merah dan hangat. => demammerah
Pusing berputar hebat, pandangan ganda, bicara pelo, atau sulit menelan. => putar ganda pelo telan
Lengan atau tangan makin lemah atau kesemutan menetap. => saraf
Sulit berjalan atau tangan makin kikuk. => kikuk
Nyeri leher setelah kecelakaan atau jatuh. => leher
Nyeri kepala terburuk seumur hidup atau muncul mendadak. => kepala
Demam dengan leher kaku. => leherkaku
Kelemahan, bicara pelo, atau gangguan penglihatan. => pelo lemah lihat
Nyeri kepala setelah benturan kepala. => bentur
Kejang, kelemahan mendadak, atau tidak mau menggerakkan anggota gerak. => kejang anakdiam
Demam dengan nyeri sendi atau pincang. => demam
Kemampuan yang sudah dimiliki hilang (kemunduran). => anakmundur
Nyeri makin hebat dengan otot tegang atau keras disertai baal (segera ke IGD). => kencang
Bengkak makin besar. => bengkak
Tidak bisa menggerakkan sendi sama sekali. => tumpu
Nyeri dada, sesak napas, atau keringat dingin. => dada sesak
Demam atau penurunan berat badan tanpa sebab. => waspada
Nyeri hebat di malam hari. => waspada
Kelemahan atau baal pada tungkai. => tungkai
Demam disertai nyeri panggul dan sulit menumpu. => demampanggul
Jari atau tangan pucat, biru, dingin, atau kesemutan menetap. => jaripucat saraf
Kelemahan tangan yang makin berat. => saraf
Bengkak merah hangat disertai demam. => demammerah
Deformitas atau tidak bisa menggerakkan jari setelah cedera. => bentuk
Kelemahan yang cepat memburuk atau kedua sisi terkena. => lemahcepat
Gangguan BAK/BAB. => buangair
Luka yang tidak terasa atau sulit sembuh pada area yang baal. => lukabaal
Nyeri hebat malam hari atau penurunan berat badan. => waspada
Sulit menahan BAK/BAB atau baal di area selangkangan. => buangair selangkangan
Kelemahan tungkai makin berat atau kesemutan meluas. => tungkai saraf
Demam, nyeri hebat di malam hari, atau berat badan turun tanpa sebab. => waspada
Nyeri setelah jatuh atau benturan keras. => trauma
Sendi lepas dan tidak kembali, nyeri hebat, atau bengkak cepat. => lepas cepat
Pusing berdiri, pingsan, atau berdebar. => pingsan memar
Mudah memar parah atau luka sulit sembuh. => memar lukabaal
Nyeri hebat dan tidak bisa menumpu setelah jatuh. => napak
Demam disertai nyeri sendi panggul. => demampanggul
Kelemahan tungkai atau gangguan BAK/BAB. => tungkai buangair
Nyeri malam yang makin berat. => waspada
Siku bengkak, merah, hangat disertai demam. => demammerah
Siku berubah bentuk atau tidak bisa digerakkan setelah cedera. => bentuk
Kesemutan atau lemah di tangan yang makin berat. => saraf
Kelemahan lengan/tungkai, bicara pelo, atau nyeri kepala hebat. => lemah pelo kepala
Mata sangat merah, nyeri, atau penglihatan menurun. => mata lihat
Gejala makin memburuk dengan cepat. => umum
Kelemahan, bicara pelo, atau wajah mencong yang baru atau tiba-tiba memburuk. => lemah pelo mencong
Nyeri kepala hebat mendadak atau kejang. => kepala kejang
Jatuh dengan cedera, sesak napas, atau demam. => jatuh sesak demam
Pandangan ganda, bicara pelo, kelemahan atau baal pada wajah/anggota gerak. => ganda pelo lemah
Nyeri kepala hebat mendadak atau sulit berjalan. => kepala kikuk
Pusing disertai pingsan, nyeri dada, atau berdebar hebat. => pingsan dada
Perdarahan tidak normal, demam, atau cairan berbau. => darah demam bau
Nyeri hebat, betis bengkak-nyeri, atau sesak napas. => betis sesak umum
Urin tidak bisa keluar atau darah dalam urin. => kencing kencingdarah
Rahang terkunci dan tidak bisa dibuka atau ditutup. => rahang
Bengkak wajah, demam, atau nyeri hebat setelah benturan. => demammerah benturan
Gangguan pendengaran atau pusing yang menetap. => telinga
Informasikan kepada terapis apabila keluhan terasa bertambah atau muncul keluhan baru, agar program dapat disesuaikan. => umum
Segera ke dokter apabila nyeri makin hebat, muncul baal baru, atau betis bengkak dan nyeri. => betis umum saraf
Informasikan kepada dokter atau terapis apabila terdapat demam, luka yang kemerahan atau mengeluarkan cairan, maupun bengkak dan nyeri pada betis. => demam luka betis
Informasikan kepada terapis apabila keluhan terasa bertambah, atau muncul kesemutan, kelemahan pada tungkai, maupun gangguan buang air kecil dan besar. => umum saraf tungkai buangair
Segera ke dokter apabila terdapat demam, luka yang kemerahan atau mengeluarkan cairan, maupun bengkak dan nyeri pada betis. => demam luka betis
Segera ke dokter apabila demam, luka makin merah, bernanah, berbau, atau menghitam, maupun betis bengkak dan nyeri. => demam luka hitam betis
Segera ke dokter apabila urin berwarna gelap seperti teh atau badan terasa sangat lemah setelah latihan berat. => teh
Informasikan kepada terapis apabila keluhan terasa bertambah, atau muncul pusing berputar, kelemahan lengan, maupun kesemutan yang bertambah. => umum leherputar saraf
Apabila muncul kelemahan baru, bicara pelo, atau nyeri kepala hebat yang tidak biasa, sebaiknya segera hubungi dokter. => lemah pelo kepala
Informasikan kepada dokter apabila sesak terasa bertambah berat, atau disertai demam tinggi maupun nyeri dada. => sesakberat demam dada
Apabila pusing disertai pandangan ganda, bicara pelo, atau kelemahan pada wajah maupun anggota gerak, sebaiknya segera hubungi dokter. => ganda pelo lemah
Informasikan kepada dokter atau terapis apabila terdapat perdarahan yang tidak biasa, demam, atau nyeri yang bertambah. => darah demam umum
Segera ke IGD apabila nyeri dada disertai sesak napas, keringat dingin, atau menjalar ke lengan dan rahang. => dada sesak
Segera ke dokter apabila muncul kelemahan tungkai atau gangguan buang air kecil dan besar. => tungkai buangair
Segera ke dokter apabila betis bengkak, merah, dan hangat, atau muncul sesak napas mendadak. => betis sesak
Segera ke dokter apabila lengan bawah terasa sangat kencang dan nyeri hebat, atau jari baal dan pucat. => kencang jaripucat
Apabila muncul kelemahan pada lengan atau tungkai, bicara pelo, atau nyeri kepala hebat, sebaiknya segera hubungi dokter. => lemah pelo kepala
Informasikan kepada terapis atau dokter anak apabila terdapat kejang atau kemampuan anak yang sebelumnya sudah dimiliki menurun. => kejang anakmundur
Segera ke IGD apabila betis terasa sangat kencang dengan nyeri hebat, atau jari kaki baal dan pucat. => kencang kakipucat
Apabila muncul nyeri kepala yang sangat hebat dan mendadak, atau disertai kelemahan maupun gangguan penglihatan, sebaiknya segera hubungi dokter. => kepala lemah lihat
Segera ke IGD apabila muncul sesak napas atau nyeri dada. => sesak dada
Informasikan kepada dokter apabila tangan tetap bengkak, panas, atau nyeri terbakar. => tanganpanas
Segera ke IGD apabila sesak napas, demam, atau batuk berdarah. => sesak demam batukdarah
Informasikan kepada dokter apabila jari tampak menyilang saat menggenggam. => jarisilang
Informasikan kepada dokter apabila terdapat demam, muntah terus-menerus, atau buang air besar berdarah. => demam muntah babdarah
Segera ke dokter apabila lutut kembali panas, bengkak, dan sangat nyeri. => demammerah
Informasikan kepada terapis atau dokter apabila muncul benjolan keras di paha atau lutut makin sulit ditekuk. => benjolan
Segera ke IGD apabila tungkai bawah terasa sangat kencang dan nyeri hebat, atau kaki baal. => kencang
Segera ke IGD apabila tungkai bawah terasa sangat kencang dengan nyeri hebat, atau jari kaki baal dan pucat. => kencang kakipucat
Segera ke IGD apabila tungkai mendadak lemah atau muncul gangguan buang air kecil dan besar. => tungkai buangair
Segera ke dokter apabila lutut terkunci atau terasa goyah. => lututkunci
Segera ke dokter apabila jari manis dan kelingking baal atau lemah. => kelingking
Segera ke dokter apabila ujung jari tidak bisa ditekuk atau diluruskan. => ujungjari
Segera ke IGD apabila kulit di belakang tumit pucat atau menghitam. => tumit
Segera ke dokter apabila lutut tidak bisa diluruskan sendiri. => lututlurus
Segera ke dokter apabila tidak bisa menumpu, lutut terkunci, atau bengkak cepat membesar. => tumpuan lututkunci cepat
Segera ke dokter apabila tidak bisa menumpu pada kaki yang cedera. => tumpuan
Segera ke dokter apabila siku terasa lepas lagi, jari terasa baal, atau tangan menjadi dingin dan pucat. => lepas jaripucat saraf
Segera ke dokter apabila jari berubah bentuk, terasa baal, pucat, atau ujung jari tidak bisa diluruskan. => bentuk jaripucat ujungjari saraf
Segera ke dokter apabila pergelangan tangan atau jari tidak bisa diangkat. => tanganjatuh
Segera ke dokter apabila nyeri selangkangan mendadak bertambah atau kaki tampak lebih pendek. => lipatpaha kakipendek
`.trim().split('\n').map((l) => l.split(' => ')).map(([kalimat, kode]) => [kunci(kalimat), kode.split(' ')]));

/** Kalimat template tanda waspada yang sudah punya ringkasannya; dipakai uji. */
export const tandaDikenal = (kalimat) => !!TANDA_BAKU[kunci(kalimat)];

// Tanda yang sudah tercakup tanda lain.
const TERCAKUP = [['sesak', 'sesakberat'], ['lemahcepat', 'tungkai'], ['demammerah', 'demam'], ['demampanggul', 'demam'], ['leherkaku', 'demam'], ['kencing', 'buangair'], ['saraf', 'baru'], ['bengkak', 'baru'], ['leherputar', 'putar'],
  ['kakipucat', 'pucat'], ['jaripucat', 'pucat'], ['napak', 'cedera'], ['bentuk', 'cedera'], ['napak', 'tumpuan'], ['tumpu', 'tumpuan'], ['kunci', 'lututkunci']];
const AWALAN = /^.*?\b(?:apabila|bila|jika|kalau)\s+(?:muncul |terdapat |merasa )?/i;
const sambung = (list) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')}${list.length > 2 || / atau /.test(list.join()) ? ',' : ''} atau ${list[list.length - 1]}`);

// Lebih dari lima tanda: dibagi dua kalimat supaya tetap enak dibaca.
const kalimatDarurat = (list) => {
  if (!list.length) return '';
  const n = list.length > 5 ? Math.ceil(list.length / 2) : list.length;
  return `${besar(sambung(list.slice(0, n)))}.${n < list.length ? ` Begitu juga kalau ${sambung(list.slice(n))}.` : ''}`;
};

const ringkasTanda = (baris, sendiri) => {
  const kode = new Set(), milik = { kabari: [], darurat: [] };
  baris.forEach((b) => {
    const baku = !sendiri(b) && TANDA_BAKU[kunci(b)];
    if (baku) { baku.forEach((k) => kode.add(k)); return; }
    const isi = rapi(b).replace(/[.\s]+$/, ''), pendek = AWALAN.test(isi) ? isi.replace(AWALAN, '') : isi;
    if (/\b(?:dokter|IGD|rumah sakit)\b/i.test(isi) || !TANDA.test(isi)) milik.darurat.push(kecil(pendek));
    else milik.kabari.push(`${besar(pendek)}.`);
  });
  if (baris.length) kode.add('umum');
  if (kode.has('demammerah') && kode.has('demampanggul')) kode.add('demam');
  if (kode.has('kakipucat') && kode.has('jaripucat')) kode.add('pucat');
  if (kode.has('napak') && kode.has('bentuk')) kode.add('cedera');
  TERCAKUP.forEach(([a, b]) => { if (kode.has(b)) kode.delete(a); });
  const demam = ['demam', 'demammerah', 'demampanggul', 'leherkaku'].some((k) => kode.has(k));
  const pakai = (daftar) => Object.keys(daftar).filter((k) => kode.has(k)).map((k) => (demam && TANPA_DEMAM[k]) || daftar[k]);
  const darurat = [...new Set([...milik.darurat, ...pakai(DARURAT)])];
  return {
    kabari: [...milik.kabari, ...pakai(KABARI).slice(0, Math.max(BATAS.kabari - milik.kabari.length, 0))],
    darurat: kalimatDarurat(darurat),
  };
};

/**
 * teks: medical_records.education. acuan: [{ advice, red: [] }] template diagnosa kunjungan itu.
 * Kalimat yang ditulis terapis sendiri didahulukan dan tidak dipotong; sisanya diisi dari template sampai batas.
 * Hasil: { lakukan: [], hindari: [], kabari: [], darurat: 'kalimat lanjutan JUDUL.darurat' | '', lain: ['teks bebas'] }
 */
export const saranPasien = (teks, acuan = []) => {
  const ref = (acuan || []).filter(Boolean);
  const asli = pilah(teks);
  // Edukasi kosong: pakai template diagnosanya.
  const p = asli.lakukan.length || asli.hindari.length || asli.tanda.length || asli.lain.length ? asli : pilah(ref.map((e) => e.advice || '').join('\n'));
  const baku = new Set(ref.flatMap((e) => [...String(e.advice || '').split('\n').map((l) => l.trim().replace(PENANDA, '')), ...(e.do || []), ...(e.avoid || []), ...(e.red || [])]).map(kunci));
  const sendiri = (b) => baku.size > 0 && !baku.has(kunci(b)) && !TANDA_BAKU[kunci(b)] && !/secara rutin sesuai arahan terapis/i.test(b);
  const hindari = ringkasDaftar(p.hindari, sendiri, HINDAR, BATAS.hindari, true);
  // "Jangan duduk terlalu lama" dan "ubah posisi tiap 30 menit" satu pesan yang sama.
  const lakukan = ringkasDaftar(p.lakukan, sendiri, LAKUKAN, BATAS.lakukan, false, hindari.topik.includes('duduk') ? ['jeda'] : []);
  return { lakukan: lakukan.teks, hindari: hindari.teks, ...ringkasTanda([...p.tanda, ...ref.flatMap((e) => e.red || [])], sendiri), lain: p.lain };
};
