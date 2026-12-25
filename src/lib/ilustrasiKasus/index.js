// Ilustrasi "Normal | sakit" untuk bagian Penjelasan Kasus pada PDF pasien. Rincian: docs/ILUSTRASI_KASUS.md.
import { ILUSTRASI, ILUSTRASI_DIAGNOSA } from './data';
import TITIK from './titik.json';

const RASIO = 680 / 900; // tinggi : lebar gambar

const muatGambar = async (nama) => {
  const res = await fetch(`/ilustrasi-kasus/${nama}.jpg`);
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

/**
 * Ilustrasi untuk diagnosa terpilih: { 'nama diagnosa (huruf kecil)': ilustrasi }.
 * Gambar yang sama hanya dipakai sekali per laporan. Yang gagal dimuat dilewati, supaya PDF tetap jadi.
 */
export const muatIlustrasiKasus = async (labels = []) => {
  const kunci = [...new Set(labels.map((l) => String(l).trim().toLowerCase()))];
  const dipakai = new Set();
  const daftar = kunci
    .map((k) => [k, susunIlustrasi(ILUSTRASI_DIAGNOSA[k])])
    .filter(([, il]) => il && !dipakai.has(il.gambar) && dipakai.add(il.gambar));
  const hasil = await Promise.all(daftar.map(async ([k, il]) => {
    try {
      const [normal, sakit] = await Promise.all([muatGambar(`${il.gambar}-normal`), muatGambar(`${il.gambar}-sakit`)]);
      return [k, { ...il, normal: { ...il.normal, src: normal }, sakit: { ...il.sakit, src: sakit } }];
    } catch (err) {
      console.warn('[ilustrasiKasus]', err);
      return null;
    }
  }));
  return Object.fromEntries(hasil.filter(Boolean));
};
