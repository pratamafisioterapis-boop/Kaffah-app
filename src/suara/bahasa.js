// Menyamakan ucapan sehari-hari ke kata yang dikenali: logat, akhiran "-nya" dan "-in", salah dengar, dan angka.
// Kata baru cukup ditambahkan di sini; berlaku untuk pertanyaan maupun perintah booking.
const GANTI = [
  // sapaan dan partikel yang tidak mengubah arti
  [/^((hai|halo|hallo|hei|hey|ok|oke|okay) )?(kaffah|kaffa|kafah|kafa|kava|kavah|kapah|kapal)( |$)/, '$1'],
  [/\b(dong|donk|sih|deh|nih|tuh|kok|loh|lho|lah|kah|gitu|eh|em|hmm)\b/g, ' '],
  // waktu
  [/\b(kemaren|kemarennya|kemarinnya)\b/g, 'kemarin'], [/\b(ntar|entar)\b/g, 'nanti'], [/\b(tgl)\b/g, 'tanggal'], [/\bjum'at\b/g, 'jumat'], [/\bahad\b/g, 'minggu'], [/\b(hr)\b/g, 'hari'], [/\bnopember\b/g, 'november'], [/\bpebruari\b/g, 'februari'],
  // kata tanya dan kata kerja
  [/\b(gimana|gimanakah|bagaimanakah|kayak apa|kaya apa)\b/g, 'bagaimana'], [/\b(brp|berapakah|berapaan)\b/g, 'berapa'], [/\bsiapakah\b/g, 'siapa'], [/\baja\b/g, 'saja'], [/\b(knp|kenapakah|ngapa)\b/g, 'kenapa'],
  [/\b(batalin|cancelin|kensel|kancel)\b/g, 'batalkan'], [/\b(pindahin|geserin|undurin|mundurkan|mundurin|riskedul|reskedul|re schedule|re-schedule)\b/g, 'pindahkan'], [/\bmajuin\b/g, 'majukan'], [/\b(hapusin|apus|apusin|hapuskan)\b/g, 'hapus'],
  [/\b(jadwalin|daftarin|bookingin|bukingin)\b/g, 'jadwalkan'], [/\b(masukin|masukan)\b/g, 'masukkan'], [/\b(buatin|bikinin)\b/g, 'buatkan'], [/\bbukain\b/g, 'bukakan'],
  // istilah klinik dan salah dengar
  [/\bvisio\b/g, 'fisio'], [/\b(folow ?up|follow-?up|folo ?ap|polow ?up|pollow ?up|foloap)\b/g, 'follow up'], [/\b(nyetor|nyetorin|setorin)\b/g, 'setor'], [/\b(kesh|kes)\b/g, 'tunai'], [/\b(cet|chatting|chatingan|chattingan)\b/g, 'chat'], [/\b(dibales|bales|balesin)\b/g, 'dibalas'], [/\b(liburin|liburkan)\b/g, 'libur'],
  [/\b(ijin|izinin|perizinan|idzin)\b/g, 'izin'], [/\b(nggak|enggak|engga|gak|ga|ngga) (jadi|masuk|praktek|praktik)\b/g, 'tidak $2'],
  [/\b(boking|buking|bukingan|bookingnya|bookingan|bokingan)\b/g, 'booking'], [/\b(jadual|skedul|schedule|agenda)\b/g, 'jadwal'], [/\b(pasen|pacient|patient)\b/g, 'pasien'], [/\b(fisioterapis|physiotherapist|therapist|teraphis)\b/g, 'terapis'],
  [/\b(om set|omsed|omzed|omset|omzet|revenue|penjualan|pendapatan kotor)\b/g, 'pendapatan'], [/\b(uang|duit|dana) (yang )?(masuk|didapat|diterima)\b/g, 'pendapatan'], [/\b(uang|duit|dana) (yang )?(keluar|dikeluarkan)\b/g, 'pengeluaran'], [/\bcuan\b/g, 'untung'], [/\bduit\b/g, 'uang'],
  [/\b(slotnya|selot|slott)\b/g, 'slot'], [/\b(es o a p|s o a p|sope|soup)\b/g, 'soap'], [/\b(stoknya|setok)\b/g, 'stok'], [/\b(utilitas|utilisasinya|okupansi)\b/g, 'utilisasi'],
];
const NYA = /\b(omset|omzet|omzed|duit|uang|booking|soap|stock|izin|untung|pendapatan|pemasukan|penghasilan|pengeluaran|keuntungan|laba|profit|biaya|jadwal|pasien|terapis|paket|sesi|kunjungan|stok|barang|slot|ulasan|rating|jumlah|total|rekap|laporan|klinik|sisa|jam|hari|tanggal|terapi|nama)nya\b/g;
const SATUAN = { satu: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9 };
const S = Object.keys(SATUAN).join('|');
const angka = (q) => q.replace(/\bsepuluh\b/g, '10').replace(/\bsebelas\b/g, '11').replace(new RegExp(`\\b(${S}) belas\\b`, 'g'), (_, a) => 10 + SATUAN[a])
  .replace(new RegExp(`\\b(${S}) puluh( (${S})\\b)?`, 'g'), (_, a, _b, c) => SATUAN[a] * 10 + (SATUAN[c] || 0)).replace(new RegExp(`\\b(${S})\\b`, 'g'), (x) => SATUAN[x]);

export const bakukan = (t) => {
  let q = String(t || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/(\d)[.:](\d\d)\b/g, '$1:$2').replace(/[?!,;"]|\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  q = q.replace(NYA, '$1');
  for (const [a, b] of GANTI) q = q.replace(a, b).replace(/\s+/g, ' ').trim();
  return angka(q).replace(/\s+/g, ' ').trim();
};

export const jarak = (a, b) => { const d = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const s = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = s; } } return d[b.length]; };
// Kata kunci yang salah satu huruf ("pendapatn") dibetulkan, kecuali kata itu memang bagian dari nama orang.
const KUNCI = ['pendapatan', 'pemasukan', 'pengeluaran', 'keuntungan', 'jadwal', 'booking', 'pasien', 'terapis', 'utilisasi', 'kunjungan', 'laporan', 'ringkasan', 'kosong', 'kemarin', 'antrean', 'ulasan'];
const BENAR = new Set(['terapi', 'laporkan', 'kosongkan', 'balasan', 'pasiennya']);
export const betulkan = (q, nama) => q.split(' ').map((w) => (w.length < 6 || KUNCI.includes(w) || BENAR.has(w) || nama.has(w) ? w : KUNCI.find((k) => k.length > 5 && jarak(w, k) === 1) || w)).join(' ');
