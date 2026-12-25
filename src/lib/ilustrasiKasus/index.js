// Ilustrasi diagnosa untuk PDF pasien: gambar tunggal (gambar.js), atau "Normal | sakit" (data.js) bila belum ada.
// Rincian: docs/ILUSTRASI_KASUS.md.
import { ILUSTRASI, ILUSTRASI_DIAGNOSA } from './data';
import { gambarDiagnosa } from './gambar';
import TITIK from './titik.json';

const RASIO = 680 / 900; // tinggi : lebar gambar

const muatGambar = async (nama, folder = 'ilustrasi-kasus') => {
  const res = await fetch(`/${folder}/${nama}.jpg`);
  if (!res.ok || !/image\/jpe?g/.test(res.headers.get('content-type') || '')) throw new Error(`Gambar ${nama} tidak ditemukan`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => (reader.result ? resolve(reader.result) : reject(reader.error));
    reader.readAsDataURL(blob);
  });
};

// Data satu ilustrasi tanpa gambarnya; null bila tidak ada.
export const susunIlustrasi = (id) => {
  const isi = ILUSTRASI[id];
  if (!isi) return null;
  const [judul, ringkas, bagianSendiri, pinjam] = isi;
  const gambar = pinjam || id;
  const titik = TITIK[gambar];
  const bagian = bagianSendiri || ILUSTRASI[gambar]?.[2];
  if (!titik || !bagian) return null;
  return {
    gambar, judul, ringkas, rasio: RASIO,
    normal: { titik: titik.n }, sakit: { titik: titik.s },
    bagian: bagian.map(([, nama, arti], i) => ({ nama, arti, di: titik.no[i], panas: titik.panas.includes(i) })),
  };
};

// Kalimat yang menunjuk gambar "Normal | sakit" tidak cocok untuk gambar tunggal.
const tanpaRujukanGambar = (teks) => String(teks || '').split(/(?<=[.!?])\s+/).filter((k) => !/\bgambar\b/i.test(k)).join(' ');

const muatBaru = async (kunci) => {
  const g = gambarDiagnosa(kunci);
  if (!g) return null;
  try {
    return { gambar: `baru:${g[0]}`, src: await muatGambar(g[0], 'ilustrasi-diagnosa'), merah: g[1], ringkas: tanpaRujukanGambar(susunIlustrasi(ILUSTRASI_DIAGNOSA[kunci])?.ringkas) };
  } catch (err) {
    console.warn('[ilustrasiKasus]', err);
    return null;
  }
};

const muatLama = async (kunci) => {
  const il = susunIlustrasi(ILUSTRASI_DIAGNOSA[kunci]);
  if (!il) return null;
  try {
    const [normal, sakit] = await Promise.all([muatGambar(`${il.gambar}-normal`), muatGambar(`${il.gambar}-sakit`)]);
    return { ...il, normal: { ...il.normal, src: normal }, sakit: { ...il.sakit, src: sakit } };
  } catch (err) {
    console.warn('[ilustrasiKasus]', err);
    return null;
  }
};

/**
 * Ilustrasi untuk diagnosa terpilih: { 'nama diagnosa (huruf kecil)': ilustrasi }.
 *   gambar tunggal: { gambar, src, merah, ringkas }; "Normal | sakit": { gambar, normal, sakit, bagian, ringkas, ... }.
 * Yang gagal dimuat dilewati, supaya PDF tetap jadi. PDF menampilkan gambar yang sama hanya sekali.
 */
export const muatIlustrasiKasus = async (labels = []) => {
  const kunci = [...new Set(labels.map((l) => String(l).trim().toLowerCase()))];
  const hasil = await Promise.all(kunci.map(async (k) => [k, (await muatBaru(k)) || (await muatLama(k))]));
  return Object.fromEntries(hasil.filter(([, il]) => il));
};
