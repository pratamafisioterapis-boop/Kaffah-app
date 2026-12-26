// Kemajuan aktivitas: satu aktivitas per keluhan. Terapis memilih ukuran konkretnya (ukurAktivitas.js), empat keterangan untuk pasien dihitung dari sana.
// Tersimpan di plan_data.aktivitas: [{ dx: '<diagnosa huruf kecil>', teks, status, ukur, tingkat, dari }]. SOAP lama hanya punya status.
// ukur: kalimat pilihannya; tingkat 0..dari: letaknya di daftar pilihan. Yang terbawa ke sesi berikutnya hanya nama aktivitasnya (salinanAktivitas).
// Saat SOAP disimpan, barisnya juga ditulis di Subjective. Uji: node scripts/test-aktivitas.mjs

import { ukurAktivitas } from './ukurAktivitas.js';

export const STATUS_AKTIVITAS = [
  { key: 'belum', label: 'Belum bisa' },
  { key: 'bantuan', label: 'Bisa dengan bantuan' },
  { key: 'sulit', label: 'Bisa sendiri, masih sulit' },
  { key: 'lancar', label: 'Sudah lancar' },
];
const rapi = (t) => String(t ?? '').replace(/[\n;:]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.+$/, '');
export const labelStatus = (key) => STATUS_AKTIVITAS.find((s) => s.key === key)?.label || '';
export const kunciDx = (label) => String(label || '').trim().toLowerCase();

// Contoh aktivitas per bagian tubuh; terapis bisa menulis sendiri.
const CONTOH = [
  [/bell|facial|wajah/i, ['Menutup mata rapat', 'Minum tanpa tumpah', 'Mengunyah']],
  [/stroke|hemi|cerebral|parkinson|spinal cord|guillain|paraple|tetraple|ataks/i, ['Bangun dari tempat tidur', 'Berdiri dari kursi', 'Berjalan di rumah', 'Memakai baju']],
  [/pneumon|bronk|bronch|asma|asthma|copd|ppok|tb paru|napas/i, ['Berjalan tanpa sesak', 'Naik turun tangga', 'Tidur nyenyak']],
  [/vertigo|bppv|vestib|balance|keseimbangan/i, ['Berjalan tanpa pegangan', 'Bangun dari tempat tidur', 'Menoleh sambil berjalan']],
  [/shoulder|bahu|rotator|impingement|supraspinat|bicip|klavikula|clavic|skapul|acromio/i, ['Mengangkat tangan', 'Memakai baju', 'Menyisir rambut', 'Tidur miring']],
  [/elbow|siku|wrist|tangan|carpal|quervain|trigger|jari|finger|radius|ulna/i, ['Menggenggam', 'Membuka tutup botol', 'Mengetik', 'Mengangkat barang']],
  [/neck|cervic|servik|leher|tortico|text neck/i, ['Menoleh', 'Duduk di depan laptop', 'Tidur nyenyak', 'Menunduk lama']],
  [/low back|lumb|pinggang|punggung|hnp|sciat|iskial|scolio|skolio|sacro|sij|piriform|spondy|kypho|lordo/i, ['Duduk lama', 'Membungkuk', 'Mengangkat barang', 'Bangun dari tempat tidur']],
  [/knee|genu|lutut|acl|pcl|mcl|menis|patel|pfps|hip|panggul|femur|ankle|kaki|foot|achil|plantar|fasci|calca|tumit|hamstring|quadri|calf|betis|tibia/i, ['Berjalan', 'Naik turun tangga', 'Jongkok', 'Berdiri lama']],
];
export const contohAktivitas = (label) => CONTOH.find(([re]) => re.test(label || ''))?.[1] || ['Berjalan', 'Naik turun tangga', 'Duduk lama', 'Mengangkat barang'];

export const aktivitasDari = (planData, label) => (Array.isArray(planData?.aktivitas) ? planData.aktivitas : []).find((a) => a?.dx === kunciDx(label)) || null;
/** Ubah satu aktivitas di plan_data. p: { teks? } atau hasil jawabAktivitas. */
export const ubahAktivitas = (planData, label, p) => {
  const dx = kunciDx(label), lama = aktivitasDari(planData, label);
  const lain = (Array.isArray(planData?.aktivitas) ? planData.aktivitas : []).filter((a) => a?.dx !== dx);
  // Ganti aktivitas berarti jawabannya ikut kosong.
  const ganti = p.teks !== undefined && kunciDx(p.teks) !== kunciDx(lama?.teks);
  const baru = ganti ? { dx, teks: '', status: '', ...p } : { dx, teks: '', status: '', ...lama, ...p };
  return { ...(planData || {}), aktivitas: baru.teks || baru.status ? [...lain, baru] : lain };
};
/** Isian satu aktivitas dari pilihan ke-i di ukurannya. */
export const jawabAktivitas = (teks, label, i) => {
  const { pilih } = ukurAktivitas(teks, label);
  return { teks, status: pilih[i].status, ukur: pilih[i].ukur, tingkat: i, dari: pilih.length - 1 };
};
// Rapat tidaknya mata sudah ditanya di gerak wajah, jadi tidak ditanya dua kali.
const sudahDiukur = (dx, teks) => /bell|facial/i.test(dx) && /menutup mata/i.test(teks || '');
export const bolehAktivitas = (label, teks) => !sudahDiukur(label, teks);
/** Aktivitas sesi lalu untuk sesi baru: namanya saja. Jawabannya ditanyakan lagi, tidak terisi sendiri. */
export const salinanAktivitas = (planData) => {
  if (!Array.isArray(planData?.aktivitas)) return planData;
  const { aktivitas, ...sisa } = planData, isi = aktivitas.filter((a) => a?.teks && !sudahDiukur(a.dx, a.teks)).map((a) => ({ dx: a.dx, teks: a.teks, status: '' }));
  return isi.length ? { ...sisa, aktivitas: isi } : sisa;
};
/** Sesi lanjutan: diagnosa yang aktivitasnya sudah dicatat sesi lalu tapi hari ini belum dijawab. */
export const aktivitasKurang = (planData, lalu, labels) => (labels || []).filter((l) => {
  const dulu = aktivitasDari(lalu, l), kini = aktivitasDari(planData, l);
  return dulu?.teks && labelStatus(dulu.status) && !sudahDiukur(dulu.dx, dulu.teks) && !(kini?.teks && labelStatus(kini.status));
});

const URUTAN = (k) => STATUS_AKTIVITAS.findIndex((s) => s.key === k);
/** Beda dua catatan aktivitas yang sama: > 0 membaik. Memakai ukuran konkretnya bila keduanya punya, selain itu keterangannya. */
export const bedaAktivitas = (awal, kini) => {
  if (!awal || !kini || kunciDx(awal.teks) !== kunciDx(kini.teks)) return 0;
  const ukur = Number.isInteger(awal.tingkat) && Number.isInteger(kini.tingkat) && awal.dari === kini.dari;
  return ukur ? kini.tingkat - awal.tingkat : URUTAN(kini.status) - URUTAN(awal.status);
};
/** Ukuran konkretnya, atau '' bila tidak ada atau hanya mengulang keterangannya. */
export const ukuranNyata = (a) => { const u = String(a?.ukur || '').trim(); return /^(?:belum bisa|belum ada|bebas|dibantu orang|lancar)$/i.test(u) ? '' : u; };
/** "Bisa sendiri, masih sulit (10 sampai 30 menit)" */
export const tulisKemampuan = (a) => { const u = ukuranNyata(a); return `${labelStatus(a?.status)}${u ? ` (${u.replace(/\s*\([^)]*\)/g, '').replace(/^[A-Z](?=[a-z])/, (x) => x.toLowerCase())})` : ''}`; };

/** Yang layak disimpan: aktivitasnya tertulis, statusnya dipilih, dan diagnosanya masih dipakai. */
export const rapikanAktivitas = (planData, labels) => {
  if (!planData || planData.aktivitas === undefined) return planData;
  const urut = labels.map(kunciDx);
  const isi = planData.aktivitas.map((a) => ({ ...a, teks: rapi(a?.teks) })).filter((a) => a.teks && labelStatus(a.status) && (!urut.length || urut.includes(a.dx)))
    .sort((a, b) => urut.indexOf(a.dx) - urut.indexOf(b.dx));
  const { aktivitas: _, ...sisa } = planData;
  return isi.length ? { ...sisa, aktivitas: isi } : sisa;
};

export const BARIS_AKTIVITAS = /(^|\n)\*\*Aktivitas:\*\*[^\n]*/i;
/** Pasang, ganti, atau hapus baris "Aktivitas" di Subjective. Teks lain tidak disentuh. */
export const tulisAktivitas = (subjective, planData) => {
  const teks = String(subjective || ''), daftar = Array.isArray(planData?.aktivitas) ? planData.aktivitas : [];
  const baris = daftar.length ? `**Aktivitas:** ${daftar.map((a) => `${rapi(a.teks)}, ${tulisKemampuan(a).toLowerCase()}`).join('; ')}.` : '';
  if (BARIS_AKTIVITAS.test(teks)) return baris ? teks.replace(BARIS_AKTIVITAS, (_, awal) => `${awal}${baris}`) : teks.replace(BARIS_AKTIVITAS, '').replace(/\n{3,}/g, '\n\n').trim();
  return baris ? [teks.replace(/\s+$/, ''), baris].filter(Boolean).join('\n') : teks;
};

/**
 * Kemajuan tiap aktivitas dari beberapa sesi. sesi: [{ aktivitas }] urut dari yang terlama.
 * -> [{ teks, awal, kini, naik, status, ukur, mula }]; awal kosong bila baru dicatat sekali atau aktivitasnya diganti. status dan ukur: keterangan dan ukuran hari ini, terpisah; mula: ukuran awalnya saja.
 */
export const kemajuanAktivitas = (sesi) => {
  const ada = (sesi || []).map((s) => (Array.isArray(s?.aktivitas) ? s.aktivitas : [])).filter((l) => l.length);
  const akhir = ada.at(-1) || [], sah = (a) => URUTAN(a?.status) >= 0;
  return akhir.filter((a) => a?.teks && sah(a)).map((a) => {
    const deret = ada.flatMap((l) => l.filter((x) => x?.dx === a.dx && kunciDx(x.teks) === kunciDx(a.teks) && sah(x)));
    const awal = deret.length > 1 ? deret[0] : null;
    return { teks: a.teks, kini: tulisKemampuan(a), awal: awal ? tulisKemampuan(awal) : '', naik: bedaAktivitas(awal, a), status: labelStatus(a.status), ukur: ukuranNyata(a), mula: awal ? ukuranNyata(awal) || labelStatus(awal.status) : '' };
  });
};
