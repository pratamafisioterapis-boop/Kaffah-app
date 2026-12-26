// Membaca dan mengubah teks dosis latihan ("3 x 10", "10 kali x tahan 5 detik, 3 set", "20 menit"). Fungsi murni.
// Yang diubah hanya angkanya, jadi kalimat terapis tetap utuh. Bentuk yang tidak dikenali seluruhnya bernilai null: dosis tidak pernah ditebak.

const NAMA = { set: 'Set', ulang: 'Ulangan', detik: 'Detik', menit: 'Menit' };
const MAKS = { set: 10, ulang: 100, detik: 300, menit: 90 };
const URUT = ['set', 'ulang', 'detik', 'menit'];

// Angka yang bukan set, ulangan, atau lama: beban, sudut, dan frekuensi. Diganti titik supaya letak huruf lain tidak bergeser.
const BUKAN_DOSIS = [
  /\d+(?:[.,]\d+)?\s*(?:kg|lbs?|cm|derajat|°|%)(?![a-z])/gi,
  /\b(?:tiap|setiap|per)\s*\d+\s*(?:hari|jam|menit|minggu)\b/gi,
  /\d+\s*(?:x|×|kali)\s*(?:sehari|seminggu|(?:per|\/)\s*(?:hari|minggu))\b/gi,
];
const SATUAN = [['set', /^\s*(?:sets?|seri)\b/i], ['detik', /^\s*(?:detik|dtk)\b/i], ['menit', /^\s*(?:menit|mnt)\b/i], ['ulang', /^\s*(?:kali|repetisi|reps?|napas|langkah|siklus)\b/i]];

// Beban ditulis di ujung dosis: "3 x 10, beban 1 kg". Isinya bebas, jadi tidak ikut dibaca sebagai angka dosis.
const BEBAN = /, beban (.*)$/i;
export const bacaBeban = (teks) => BEBAN.exec(String(teks || ''))?.[1] || '';
export const tanpaBeban = (teks) => String(teks || '').replace(BEBAN, '');
export const tulisBeban = (teks, beban) => { const b = String(beban || '').trimStart(); return b ? `${tanpaBeban(teks)}, beban ${b}` : tanpaBeban(teks); };

/** [{ jenis, nilai, awal, akhir }] tiap angka dosis di teksnya, atau null. */
const urai = (teks) => {
  const asli = tanpaBeban(teks);
  const t = BUKAN_DOSIS.reduce((s, re) => s.replace(re, (m) => '.'.repeat(m.length)), asli);
  const angka = [...t.matchAll(/\d+/g)].map((m) => ({ nilai: Number(m[0]), awal: m.index, akhir: m.index + m[0].length }));
  if (!angka.length || angka.length > 3) return null;
  // "10-15 kali", "1,5 menit", "L5": bukan satu angka utuh.
  if (angka.some((a) => /[a-wyz.,/-]\s*$/i.test(t.slice(Math.max(0, a.awal - 1), a.awal)) || /^\s*(?:-|\/|[.,]\d)/.test(t.slice(a.akhir)))) return null;
  angka.forEach((a) => { a.jenis = SATUAN.find(([, re]) => re.test(t.slice(a.akhir)))?.[0] || null; a.kali = a.jenis === 'ulang'; });
  const polos = angka.filter((a) => !a.jenis);
  // Angka tanpa satuan harus bersambung dengan tanda kali ("3 x 10"), atau berdiri sendiri.
  const bersambung = (a) => /[x×]\s*(?:tahan\s*(?:selama\s*)?)?$/i.test(t.slice(0, a.awal)) || /^\s*[x×]/i.test(t.slice(a.akhir));
  if (polos.some((a) => !bersambung(a) && t.trim() !== String(a.nilai))) return null;
  const ada = (j) => angka.some((a) => a.jenis === j);
  if (polos.length === 2) {
    if (ada('set')) return null;
    const [a, b] = polos, ulangDulu = a.nilai >= 8 && b.nilai <= 5; // "10 x 3" = 10 ulangan, 3 set, sama dengan yang dibaca pasien
    a.jenis = ulangDulu ? 'ulang' : 'set'; b.jenis = ulangDulu ? 'set' : 'ulang';
  } else if (polos.length === 1) {
    const a = polos[0];
    if (ada('set')) a.jenis = 'ulang';
    else if (ada('ulang')) a.jenis = 'set';
    else if (ada('detik') || ada('menit')) a.jenis = a.nilai >= 8 ? 'ulang' : 'set';
    else a.jenis = 'ulang';
  } else if (polos.length > 2) return null;
  // "3 kali x 10 kali" dan "2 menit ... 30 detik": dua angka sejenis tidak bisa dibedakan.
  if (new Set(angka.map((a) => a.jenis)).size !== angka.length || (ada('detik') && ada('menit'))) return null;
  return angka;
};

const TAMBAHAN = /(?: x|,) \d+ set$/i;
const pisahTambahan = (teks) => String(teks).trimEnd().replace(TAMBAHAN, '');

/** "10 kali x tahan 5 detik" -> [{ jenis: 'set', nilai: 1 }, { jenis: 'ulang', nilai: 10 }, ...]; null bila tidak dikenali. Set yang tidak ditulis berarti 1. */
export const bacaDosis = (teks) => {
  const angka = urai(teks);
  if (!angka) return null;
  const isi = angka.map(({ jenis, nilai }) => ({ jenis, nilai }));
  if (!isi.some((a) => a.jenis === 'set') && isi.some((a) => a.jenis === 'ulang')) isi.push({ jenis: 'set', nilai: 1 });
  return isi.sort((a, b) => URUT.indexOf(a.jenis) - URUT.indexOf(b.jenis)).map((a) => ({ ...a, label: NAMA[a.jenis], maks: MAKS[a.jenis] }));
};

/** Ganti satu angka tanpa mengubah kalimat lainnya. Set ditambahkan di akhir bila belum tertulis, dan dilepas lagi saat kembali 1. */
export const ubahDosis = (teks, jenis, nilai) => tulisBeban(ubahAngka(tanpaBeban(teks), jenis, nilai), bacaBeban(teks));
// "10 x 3" yang ulangannya turun ke 7 akan terbaca 7 set x 3 ulangan. Satuannya ditulis supaya set dan ulangan tidak tertukar.
const tegaskan = (teks, maksud) => {
  const angka = urai(teks);
  if (!angka || angka.every((x) => maksud[x.jenis] === x.nilai)) return teks;
  const a = angka[0], jenis = ['ulang', 'set'].find((j) => maksud[j] === a.nilai && j !== a.jenis);
  return jenis ? `${teks.slice(0, a.akhir)} ${jenis === 'set' ? 'set' : 'kali'}${teks.slice(a.akhir)}` : teks;
};
const ubahAngka = (asli, jenis, nilai) => {
  const angka = urai(asli);
  if (!angka) return asli;
  const n = Math.min(MAKS[jenis], Math.max(1, Math.round(nilai)));
  const a = angka.find((x) => x.jenis === jenis);
  if (jenis === 'set' && n === 1 && TAMBAHAN.test(asli.trimEnd()) && urai(pisahTambahan(asli))?.some((x) => x.jenis === 'ulang')) return pisahTambahan(asli);
  if (a) return tegaskan(asli.slice(0, a.awal) + n + asli.slice(a.akhir), Object.fromEntries(angka.map((x) => [x.jenis, x === a ? n : x.nilai])));
  if (jenis !== 'set' || n === 1) return asli;
  const t = asli.trimEnd();
  return `${t}${/,|tahan|detik/i.test(t) ? ',' : ' x'} ${n} set`;
};

/** Langkah tombol: detik dan menit melompat 5 supaya tidak perlu mengetuk berkali-kali; angka kecil tetap satu per satu. */
export const langkahDosis = (jenis, nilai, arah) => {
  const batas = { detik: 5, menit: 10 }[jenis];
  const lompat = batas && (arah > 0 ? nilai >= batas : nilai > batas) ? 5 : 1;
  return Math.min(MAKS[jenis], Math.max(1, nilai + arah * lompat));
};
