// Data tanda nyeri dan kalimatnya di Subjective. Terpisah dari area.js (peta 90 KB) supaya form SOAP tetap ringan.
// badan: 'pria' | 'wanita' = gambar yang dipakai; koordinat titik mengikuti gambar itu.
// titik: { id, pandang, x, y, nama, nyeri: 0-10 | null, rasa: [], luas: 0-2, jalur: [{ pandang, x, y, nama }] }

export const PANDANG = {
  depan: { label: 'Depan', x: [-36, 36], y: [-2, 174] },
  belakang: { label: 'Belakang', x: [-36, 36], y: [-2, 174] },
  telapak: { label: 'Telapak kaki', x: [-18, 18], y: [-9, 23] },
};
// Batas lengan dan badan di gambar, dari atas ke bawah: [tinggi, jarak dari garis tengah] cm. selangkangan: di bawahnya kaki terpisah.
export const BADAN = {
  pria: { selangkangan: 71, celah: [[131, 16.6], [115, 16.6], [105, 17], [95, 18.5], [85, 20], [66, 20.7], [-2, 20.7]] },
  wanita: { selangkangan: 73, celah: [[128, 13.6], [117, 13.8], [105, 15.5], [95, 18.7], [85, 21.8], [66, 22.5], [-2, 22.5]] },
};
export const RASA = ['Pegal', 'Tajam', 'Kesemutan', 'Kebas', 'Panas', 'Kaku'];
export const LUAS = [{ label: 'Kecil', cm: 3.2 }, { label: 'Sedang', cm: 6 }, { label: 'Luas', cm: 10 }];

const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const kalimatTitik = (t) => {
  const jalur = (t.jalur || []).map((j) => j.nama).filter((n, i, a) => n !== (i ? a[i - 1] : t.nama));
  return [`${besar(t.nama)}${t.nyeri == null ? '' : ` ${t.nyeri}/10`}`, ...(t.rasa || []).map((r) => r.toLowerCase()), t.luas === 2 && 'area luas', jalur.length && `menjalar ke ${jalur.slice(0, -1).join(', ')}${jalur.length > 1 ? ' sampai ' : ''}${jalur[jalur.length - 1]}`].filter(Boolean).join(', ');
};
const BARIS = /(^|\n)\*\*Lokasi nyeri:\*\*[^\n]*/i;
export const adaLokasi = (subjective) => BARIS.test(subjective || '');
/** Pasang, ganti, atau hapus baris "Lokasi nyeri" di Subjective. Teks lain tidak disentuh. */
export const tulisLokasi = (subjective, titik) => {
  const teks = String(subjective || '').replace(/\s+$/, ''), isi = titik.length > 1 ? titik.map((t, i) => `${i + 1}) ${kalimatTitik(t)}`).join('; ') : titik.map(kalimatTitik).join('');
  const baris = isi && `**Lokasi nyeri:** ${isi}.`;
  if (!baris) return teks.replace(BARIS, '').replace(/\n{3,}/g, '\n\n').trim();
  return BARIS.test(teks) ? teks.replace(BARIS, (_, awal) => `${awal}${baris}`) : [baris, teks].filter(Boolean).join('\n');
};
