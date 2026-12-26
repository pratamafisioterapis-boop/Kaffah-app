// Ukuran konkret tiap aktivitas: satu pertanyaan, pilihannya urut dari yang paling terbatas ke yang bebas.
// Terapis memilih yang terjadi hari ini; keterangan untuk pasien (belum, bantuan, sulit, lancar) dihitung dari pilihannya.
// Isi klinisnya (pertanyaan, batas, dan artinya) diperiksa pemilik klinik. Uji: node scripts/test-aktivitas.mjs

const B = 'belum', D = 'bantuan', S = 'sulit', L = 'lancar';
const waktu = (awal = null) => [...(awal ? [[awal, B]] : []), ['Di bawah 10 menit', S], ['10 sampai 30 menit', S], ['30 sampai 60 menit', S], ['Bebas', L]];
const DIRI = [['Belum bisa', B], ['Dibantu orang', D], ['Sendiri, lambat atau pakai cara lain', S], ['Sendiri, masih ada keluhan', S], ['Sendiri, tanpa keluhan', L]];
const GERAK = [['Hampir tidak bergerak', B], ['Kurang dari setengah', S], ['Lebih dari setengah', S], ['Hampir penuh', S], ['Penuh', L]];
const MAKANAN = [['Hanya cair atau bubur', S], ['Makanan lunak', S], ['Makanan biasa, masih ada keluhan', S], ['Makanan biasa, tanpa keluhan', L]];

/**
 * nama: tulisan di SOAP dan portal. cari: cara menyebutnya di cerita pasien atau target. Urut: yang lebih khusus dulu.
 * pilih: [pilihan, keterangan pasien]; keterangannya tidak boleh turun di pilihan yang lebih baik.
 */
const DAFTAR = [
  // Duduk, bangun, berpindah
  { nama: 'Duduk sendiri', cari: /duduk (?:sendiri|tegak tanpa|seimbang)/, tanya: 'Duduknya sekarang bagaimana?', pilih: [['Belum bisa', B], ['Ditopang orang', D], ['Bertumpu pada tangan', S], ['Sendiri, masih goyah', S], ['Sendiri, stabil', L]] },
  { nama: 'Pindah ke kursi', cari: /\b(?:ber)?pindah (?:dari|ke) |\btransfer\b/, tanya: 'Berapa orang yang membantu pindah?', pilih: [['Belum bisa', B], ['Dibantu dua orang', D], ['Dibantu satu orang', D], ['Sendiri, perlu diawasi', S], ['Sendiri, aman', L]] },
  { nama: 'Berdiri dari kursi', cari: /bangkit(?! (?:dari )?(?:tidur|tempat))|(?:berdiri|bangun)(?: dari)?(?: posisi)? (?:dari )?(?:kursi|duduk)|dari duduk (?:ke|menuju) berdiri|duduk ke berdiri/, tanya: 'Berdiri dari kursinya bagaimana?', pilih: [['Belum bisa', B], ['Dibantu orang', D], ['Bertumpu kedua tangan', S], ['Tanpa tangan, masih ada keluhan', S], ['Tanpa tangan, lancar', L]] },
  { nama: 'Langkah pertama pagi hari', cari: /langkah pertama/, tanya: 'Langkah pertama setelah bangun tidur?', pilih: [['Harus berpegangan', D], ['Pincang lebih dari 10 menit', S], ['Pincang beberapa langkah', S], ['Langsung lancar', L]] },
  { nama: 'Bangun dari tempat tidur', cari: /(?:bangun|bangkit|berbalik|duduk)(?: dari| di)? (?:tempat )?tidur/, tanya: 'Bangun dari tempat tidurnya bagaimana?', pilih: [['Belum bisa', B], ['Dibantu orang', D], ['Sendiri, pelan atau berpegangan', S], ['Sendiri, masih ada keluhan', S], ['Sendiri, lancar', L]] },
  { nama: 'Tidur miring', cari: /tidur (?:miring|menindih|pada sisi|di sisi)|menindih sisi/, tanya: 'Kuat miring ke sisi yang sakit berapa lama?', pilih: [['Belum bisa', B], ['Di bawah 30 menit', S], ['Beberapa jam', S], ['Semalaman', L]] },
  { nama: 'Tidur nyenyak', cari: /\btidur(?:nya)?(?: (?:lebih )?nyenyak| malam| (?:tidak )?terganggu| tanpa terbangun)|(?:sulit|susah|tidak bisa) tidur|\bterbangun\b/, tanya: 'Tadi malam terbangun berapa kali karena keluhan?', pilih: [['Hampir tidak tidur', B], ['3 kali atau lebih', S], ['1 sampai 2 kali', S], ['Tidak terbangun', L]] },
  // Berjalan dan tungkai
  { nama: 'Berjalan dengan tumit menapak', cari: /(?:berjalan dengan )?tumit menapak|jalan jinjit/, tanya: 'Seberapa sering tumitnya menapak?', pilih: [['Selalu jinjit', B], ['Menapak kalau diingatkan', D], ['Lebih sering menapak', S], ['Selalu menapak', L]] },
  { nama: 'Mengangkat kaki saat melangkah', cari: /mengangkat kaki saat melangkah|kaki (?:terseret|terangkat saat melangkah)/, tanya: 'Kakinya terseret saat berjalan?', pilih: [['Selalu terseret', B], ['Terangkat dengan penyangga', D], ['Sering tersandung', S], ['Sesekali tersandung', S], ['Tidak terseret', L]] },
  { nama: 'Menoleh sambil berjalan', cari: /menoleh sambil (?:ber)?jalan|(?:ber)?jalan sambil menoleh/, tanya: 'Jalannya saat menoleh bagaimana?', pilih: [['Belum bisa', B], ['Harus berpegangan', D], ['Sendiri, masih goyah', S], ['Stabil', L]] },
  { nama: 'Berjalan tanpa pegangan', cari: /berjalan (?:tanpa pegangan|stabil)/, tanya: 'Sejauh mana tanpa pegangan?', pilih: [['Belum bisa', B], ['Harus berpegangan', D], ['Beberapa langkah', S], ['Di dalam rumah', S], ['Di mana saja, stabil', L]] },
  { nama: 'Berjalan di rumah', cari: /berjalan (?:\p{L}+ )?(?:di )?(?:dalam )?rumah|berjalan (?:tanpa|dengan) (?:alat bantu|kaki palsu)/, tanya: 'Berjalan di dalam rumahnya bagaimana?', pilih: [['Belum bisa', B], ['Dibantu orang', D], ['Sendiri, masih goyah', S], ['Stabil dengan alat bantu', S], ['Stabil tanpa alat bantu', L]] },
  { nama: 'Naik turun tangga', cari: /(?:naik(?: turun)? |turun )?(?:satu lantai )?\btangga\b/, tanya: 'Sejauh mana naik turun tangganya?', pilih: [['Belum bisa', B], ['Satu per satu sambil pegangan', D], ['Di bawah satu lantai', S], ['Satu lantai, masih ada keluhan', S], ['Satu lantai atau lebih, bebas', L]] },
  { nama: 'Jongkok', cari: /jongkok|\bsquat/, tanya: 'Sejauh mana jongkoknya?', pilih: [['Belum bisa', B], ['Sambil berpegangan', D], ['Setengah jongkok', S], ['Penuh, masih ada keluhan', S], ['Penuh, tanpa keluhan', L]] },
  { nama: 'Berlari', cari: /\b(?:ber)?lari\b/, tanya: 'Kuat berlari berapa lama tanpa keluhan?', pilih: [['Belum bisa', B], ['Di bawah 5 menit', S], ['5 sampai 15 menit', S], ['15 sampai 30 menit', S], ['Seperti biasa', L]] },
  { nama: 'Berjalan', cari: /(?<!gaya )\b(?:ber)?jalan\b(?! (?:tidak rata|rata))/, tanya: 'Kuat berjalan berapa lama sebelum keluhan muncul?', pilih: [['Belum bisa', B], ['Dibantu orang atau alat', D], ['Di bawah 10 menit', S], ['10 sampai 30 menit', S], ['Lebih dari 30 menit', L]] },
  { nama: 'Berdiri lama', cari: /\bberdiri\b(?! (?:satu kaki|dari|tegak))/, tanya: 'Kuat berdiri berapa lama sebelum keluhan muncul?', pilih: waktu('Belum bisa') },
  { nama: 'Sholat', cari: /\bs(?:h)?alat\b|\bsholat\b|\bsujud\b|\brukuk\b/, tanya: 'Gerakan sholatnya sejauh mana?', pilih: [['Duduk di kursi', D], ['Berdiri, sujud di kursi', S], ['Gerakan penuh, masih ada keluhan', S], ['Gerakan penuh, tanpa keluhan', L]] },
  { nama: 'Duduk di lantai', cari: /bersila|berlutut|duduk di lantai|menyilangkan kaki/, tanya: 'Kuat duduk di lantai berapa lama?', pilih: waktu('Belum bisa') },
  { nama: 'Berkendara', cari: /berkendara|menyetir|mengemudi|naik motor/, tanya: 'Kuat berkendara berapa lama sebelum keluhan muncul?', pilih: waktu('Belum bisa') },
  // Leher, punggung, pinggang
  { nama: 'Duduk di depan laptop', cari: /(?:duduk |bekerja )?(?:di )?(?:depan )?(?:laptop|komputer|layar)/, tanya: 'Kuat bekerja di depan layar berapa lama?', pilih: waktu() },
  { nama: 'Duduk lama', cari: /\bduduk\b(?: (?:bekerja|belajar)(?: atau (?:bekerja|belajar))?)?/, tanya: 'Kuat duduk berapa lama sebelum keluhan muncul?', pilih: waktu() },
  { nama: 'Menunduk lama', cari: /menunduk/, tanya: 'Kuat menunduk berapa lama sebelum keluhan muncul?', pilih: waktu() },
  { nama: 'Menoleh', cari: /menoleh/, tanya: 'Menoleh ke sisi yang lebih sulit sejauh mana?', pilih: [['Hampir tidak bisa', B], ['Setengah', S], ['Penuh, masih ada keluhan', S], ['Penuh, tanpa keluhan', L]] },
  { nama: 'Memutar badan', cari: /memutar badan/, tanya: 'Memutar badan ke sisi yang lebih sulit sejauh mana?', pilih: [['Hampir tidak bisa', B], ['Setengah', S], ['Penuh, masih ada keluhan', S], ['Penuh, tanpa keluhan', L]] },
  { nama: 'Membungkuk', cari: /membungkuk(?! ke belakang)/, tanya: 'Ujung jari sampai mana saat membungkuk?', pilih: [['Belum sampai lutut', B], ['Sampai lutut', S], ['Sampai betis', S], ['Menyentuh lantai, masih ada keluhan', S], ['Menyentuh lantai, tanpa keluhan', L]] },
  { nama: 'Menahan postur tegak sendiri', cari: /postur tegak/, tanya: 'Kuat menahan tegak berapa lama?', pilih: [['Belum bisa', B], ['Kalau diingatkan', D], ['Di bawah 5 menit', S], ['5 sampai 15 menit', S], ['Lebih dari 15 menit', L]] },
  // Bahu dan lengan
  { nama: 'Menjangkau ke belakang', cari: /menjangkau (?:ke )?(?:belakang|punggung)/, tanya: 'Tangan sampai mana di belakang badan?', pilih: [['Belum sampai bokong', B], ['Sampai bokong', S], ['Sampai pinggang', S], ['Sampai tulang belikat', L]] },
  { nama: 'Mengangkat tangan', cari: /mengangkat (?:tangan|lengan)|lengan (?:\p{L}+ ){0,4}diangkat|di atas kepala|\boverhead\b|menjangkau ke atas|(?:mengambil barang di )?rak atas/, tanya: 'Terangkat setinggi apa?', pilih: [['Belum sampai dada', B], ['Setinggi dada', S], ['Setinggi bahu', S], ['Di atas kepala, masih ada keluhan', S], ['Di atas kepala, tanpa keluhan', L]] },
  { nama: 'Mengangkat barang', cari: /mengangkat|menggendong|membawa (?:tas|barang)/, tanya: 'Beban terberat yang terangkat tanpa keluhan?', pilih: [['Belum bisa', B], ['Di bawah 1 kg (gelas, piring)', S], ['1 sampai 5 kg (tas belanja)', S], ['5 sampai 10 kg (ember isi)', S], ['Di atas 10 kg', L]] },
  { nama: 'Menyisir rambut', cari: /menyisir/, tanya: 'Menyisir rambutnya bagaimana?', pilih: DIRI },
  { nama: 'Mengancing baju', cari: /mengancing/, tanya: 'Mengancing bajunya bagaimana?', pilih: [['Belum bisa', B], ['Dibantu orang', D], ['Sendiri, sangat lambat', S], ['Sendiri, sesekali meleset', S], ['Sendiri, lancar', L]] },
  { nama: 'Memakai baju', cari: /memakai (?:baju|pakaian)|mengenakan pakaian|\bberpakaian\b/, tanya: 'Memakai bajunya bagaimana?', pilih: DIRI },
  { nama: 'Memakai kaus kaki', cari: /kaus kaki|kaos kaki|memakai (?:sepatu|celana)/, tanya: 'Memakai kaus kakinya bagaimana?', pilih: DIRI },
  { nama: 'Mandi', cari: /\bmandi\b(?!ri)|ke toilet/, tanya: 'Mandinya bagaimana?', pilih: DIRI },
  // Tangan
  { nama: 'Membuka tutup botol', cari: /\bbotol\b|memutar (?:kunci|gagang)|memeras/, tanya: 'Membuka tutup botolnya bagaimana?', pilih: [['Belum bisa', B], ['Dibantu orang atau tangan lain', D], ['Tutup longgar saja', S], ['Tutup rapat, masih ada keluhan', S], ['Tutup rapat, tanpa keluhan', L]] },
  { nama: 'Mengetik', cari: /mengetik|memakai (?:hp|ponsel)|\bmouse\b/, tanya: 'Kuat mengetik atau memakai HP berapa lama?', pilih: waktu('Belum bisa') },
  { nama: 'Menulis', cari: /menulis/, tanya: 'Kuat menulis berapa lama?', pilih: waktu('Belum bisa') },
  { nama: 'Menggenggam', cari: /menggenggam|memegang/, tanya: 'Benda terberat yang tergenggam?', pilih: [['Belum bisa', B], ['Benda ringan (sendok, HP)', S], ['Gelas penuh', S], ['Barang berat, masih ada keluhan', S], ['Barang berat, tanpa keluhan', L]] },
  { nama: 'Meluruskan pergelangan tangan', cari: /meluruskan pergelangan/, tanya: 'Lurusnya sejauh mana?', pilih: GERAK },
  { nama: 'Menekuk dan meluruskan jari', cari: /(?:menekuk|meluruskan)[\p{L} ]*jari|jari menekuk|jari tersangkut/, tanya: 'Jarinya tersangkut saat menekuk dan lurus?', pilih: [['Terkunci, tidak lepas sendiri', B], ['Lepas dibantu tangan lain', D], ['Sering tersangkut', S], ['Sesekali tersangkut', S], ['Lancar', L]] },
  { nama: 'Menekuk dan meluruskan siku', cari: /(?:menekuk|meluruskan)[\p{L} ]*siku/, tanya: 'Gerak sikunya sejauh mana?', pilih: GERAK },
  { nama: 'Menggerakkan sendi yang kaku', cari: /menggerakkan sendi/, tanya: 'Gerak sendinya sejauh mana?', pilih: GERAK },
  // Wajah, makan, bicara. "tidak tumpah" didahulukan supaya "makan dan minum tidak tumpah" satu hal.
  { nama: 'Menutup mata rapat', cari: /menutup mata|\bmata\b[\p{L} ]*menutup/, tanya: 'Matanya menutup sejauh mana?', pilih: [['Belum menutup', B], ['Setengah', S], ['Hampir rapat', S], ['Rapat', L]] },
  { nama: 'Minum tanpa tumpah', cari: /(?:makan dan )?\bminum\b(?: (?:tanpa|tidak) tumpah)?|\btumpah\b/, tanya: 'Minumnya tumpah dari mulut?', pilih: [['Selalu tumpah', B], ['Pakai sedotan atau bibir ditahan', D], ['Sering tumpah', S], ['Sesekali tumpah', S], ['Tidak tumpah', L]] },
  { nama: 'Mengunyah', cari: /mengunyah|\bmenguap\b/, tanya: 'Makanan apa yang bisa dikunyah?', pilih: MAKANAN },
  { nama: 'Mengucapkan kata', cari: /mengucapkan/, tanya: 'Sudah berapa kata yang dipakai?', pilih: [['Belum ada', B], ['1 sampai 10 kata', S], ['11 sampai 50 kata', S], ['Menggabungkan dua kata', S], ['Kalimat lengkap', L]] },
  { nama: 'Berbicara', cari: /\b(?:ber)?bicara\b/, tanya: 'Ucapannya bisa dimengerti siapa?', pilih: [['Belum bisa', B], ['Keluarga saja', S], ['Orang lain, harus diulang', S], ['Orang lain, masih kurang jelas', S], ['Jelas seperti biasa', L]] },
  { nama: 'Makan', cari: /\bmakan\b(?!an)/, tanya: 'Makannya bagaimana?', pilih: DIRI },
  // Lain-lain
  { nama: 'Menahan BAK saat batuk atau tertawa', cari: /menahan bak|tanpa bocor/, tanya: 'Seberapa sering bocor?', pilih: [['Setiap hari', B], ['Beberapa kali seminggu', S], ['Seminggu sekali atau kurang', S], ['Tidak bocor', L]] },
  { nama: 'Menarik napas dalam', cari: /menarik napas/, tanya: 'Tarikan napasnya sejauh mana?', pilih: [['Belum bisa', B], ['Berhenti di tengah', S], ['Penuh, masih ada keluhan', S], ['Penuh, tanpa keluhan', L]] },
  { nama: 'Berolahraga', cari: /(?:ber)?olahraga|melempar|melompat|\blompat\b|menendang/, tanya: 'Olahraganya sudah sejauh mana?', pilih: [['Belum bisa', B], ['Latihan ringan', S], ['Setengah dari biasanya', S], ['Hampir seperti biasa', S], ['Seperti biasa', L]] },
  { nama: 'Bekerja', cari: /\bbekerja\b(?! sebagai| dengan posisi| di depan)|menyapu|mengepel|memasak|mencuci|pekerjaan rumah/, tanya: 'Pekerjaannya sudah sejauh mana?', pilih: [['Belum bisa', B], ['Tugas ringan saja', S], ['Setengah hari', S], ['Sehari penuh, masih ada keluhan', S], ['Seperti biasa', L]] },
].map((x) => ({ ...x, cari: new RegExp(x.cari.source, 'iu') }));

const UMUM = { nama: '', tanya: 'Sekarang bagaimana?', pilih: DIRI };
const WAJAH = /bell|facial|wajah|temporo|rahang/i;

/** Ukuran satu aktivitas: { nama, tanya, pilih: [{ ukur, status }] }. Yang tidak dikenal memakai ukuran umum. */
export const ukurAktivitas = (teks, label = '') => {
  const t = String(teks || '').trim();
  const x = DAFTAR.find((d) => d.nama.toLowerCase() === t.toLowerCase()) || DAFTAR.find((d) => d.cari.test(t)) || UMUM;
  // "Makan" pada kelemahan wajah dan rahang soal jenis makanannya, bukan tangannya.
  const pakai = x.nama === 'Makan' && WAJAH.test(label) ? { ...x, tanya: 'Makanan apa yang bisa dimakan?', pilih: MAKANAN } : x;
  // "Mandi dan berpakaian": satu isian untuk dua hal, jadi pertanyaannya tidak menyebut salah satunya.
  const tanya = pakai.pilih === DIRI && / dan /i.test(t) ? UMUM.tanya : pakai.tanya;
  return { nama: pakai.nama, tanya, pilih: pakai.pilih.map(([ukur, status]) => ({ ukur, status })) };
};
/** Semua ukuran, untuk uji dan dokumen. */
export const semuaUkuran = () => DAFTAR.map((d) => ukurAktivitas(d.nama));

/** Nama aktivitas yang disebut di satu teks, urut kemunculannya. Yang khusus menutup yang umum di tempat yang sama. diAwal: hanya yang membuka kalimatnya. */
export const aktivitasDisebut = (teks, diAwal = false) => {
  let sisa = String(teks || '').replace(/,?\s*(?:misalnya|seperti)\b[^.;\n]*/gi, '').replace(/-/g, ' ');
  const kena = [];
  DAFTAR.forEach((d) => {
    const m = d.cari.exec(sisa);
    if (!m) return;
    kena.push({ nama: d.nama, i: m.index });
    sisa = sisa.replace(new RegExp(d.cari.source, 'giu'), (x) => '#'.repeat(x.length));
  });
  return kena.filter((x) => !diAwal || x.i === 0).sort((a, b) => a.i - b.i).map((x) => x.nama);
};

const SULIT = /\b(?:kesulitan|sulit|susah|tidak bisa|belum bisa|tidak mampu|belum mampu|tidak kuat|terganggu|terbatas)\b|\b(?:bertambah|memberat|dirasakan|terasa|muncul|terutama|nyeri|sakit)\b[^,]{0,25}?\b(?:saat|ketika|setelah|kalau|bila)\b/i;
/**
 * Aktivitas yang dikeluhkan pasien di Subjective. Yang disangkal, yang meringankan, dan gambaran pekerjaan tidak ikut.
 * ke: urutan keluhannya bila SOAP berisi dua keluhan (kalimat template memisahkannya dengan "keluhan lainnya").
 */
export const aktivitasDariKeluhan = (subjective, ke = 0, jumlah = 1) => {
  const kalimat = String(subjective || '').replace(/\*\*[^*]+:\*\*[^\n]*/g, '').split(/(?<!\b[A-Z])[.;\n](?=\s|$)/), kuat = [], lemah = [];
  kalimat.forEach((k) => {
    if (/(?:tidak (?:ada|terdapat|ditemukan|merasakan|mengalami|kesulitan|sulit|nyeri|sakit)|menyangkal|tanpa (?:nyeri|kesulitan|keluhan)|bekerja sebagai|mampu berpindah, duduk)/i.test(k)) return;
    const bagian = k.split(/,?\s*(?:sedangkan|dan) pada (?:keluhan|diagnosa) lain(?:nya)?\s*:?\s*/i);
    const isi = (jumlah > 1 && bagian.length > 1 ? [bagian[Math.min(ke, bagian.length - 1)]] : bagian).join('. ')
      .replace(/\bberkurang\b[^,.]*/gi, '').replace(/\b(?:dipicu|sejak|tidak (?:dirasakan|terasa)|setelah bangun tidur)\b[^,.]*/gi, '');
    if (!SULIT.test(isi)) return;
    // Yang dibaca hanya dari kata "sulit" atau "saat" ke belakang, supaya nama keluhannya tidak ikut.
    const m = SULIT.exec(isi);
    (/kesulitan|sulit|susah|tidak bisa|belum bisa|tidak mampu|belum mampu/i.test(isi) ? kuat : lemah).push(...aktivitasDisebut(isi.slice(m.index)));
  });
  return [...new Set([...kuat, ...lemah])];
};
/** Dari SOAP terbaru ke yang lama: berhenti di yang pertama menyebut aktivitas. */
export const keluhanPertama = (daftar, ke, jumlah) => { for (const s of daftar || []) { const x = aktivitasDariKeluhan(s, ke, jumlah); if (x.length) return x; } return []; };
