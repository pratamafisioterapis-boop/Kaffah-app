// Kemajuan aktivitas: satu aktivitas per keluhan, dinilai dengan empat keterangan (tanpa angka).
// Tersimpan di plan_data.aktivitas: [{ dx: '<diagnosa huruf kecil>', teks, status }], jadi terbawa ke sesi berikutnya sebagai isian awal.
// Saat SOAP disimpan, barisnya juga ditulis di Subjective. Uji: node scripts/test-aktivitas.mjs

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
/** Ubah satu aktivitas di plan_data. p: { teks?, status? } */
export const ubahAktivitas = (planData, label, p) => {
  const dx = kunciDx(label), lama = aktivitasDari(planData, label);
  const lain = (Array.isArray(planData?.aktivitas) ? planData.aktivitas : []).filter((a) => a?.dx !== dx);
  const baru = { dx, teks: '', status: '', ...lama, ...p };
  return { ...(planData || {}), aktivitas: baru.teks || baru.status ? [...lain, baru] : lain };
};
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
  const baris = daftar.length ? `**Aktivitas:** ${daftar.map((a) => `${rapi(a.teks)}, ${labelStatus(a.status).toLowerCase()}`).join('; ')}.` : '';
  if (BARIS_AKTIVITAS.test(teks)) return baris ? teks.replace(BARIS_AKTIVITAS, (_, awal) => `${awal}${baris}`) : teks.replace(BARIS_AKTIVITAS, '').replace(/\n{3,}/g, '\n\n').trim();
  return baris ? [teks.replace(/\s+$/, ''), baris].filter(Boolean).join('\n') : teks;
};

/**
 * Kemajuan tiap aktivitas dari beberapa sesi. sesi: [{ aktivitas }] urut dari yang terlama.
 * -> [{ teks, awal, kini, naik }]; awal kosong bila baru dicatat sekali atau aktivitasnya diganti.
 */
export const kemajuanAktivitas = (sesi) => {
  const ada = (sesi || []).map((s) => (Array.isArray(s?.aktivitas) ? s.aktivitas : [])).filter((l) => l.length);
  const akhir = ada.at(-1) || [];
  const nilai = (k) => STATUS_AKTIVITAS.findIndex((s) => s.key === k);
  return akhir.filter((a) => a?.teks && nilai(a.status) >= 0).map((a) => {
    const deret = ada.flatMap((l) => l.filter((x) => x?.dx === a.dx && kunciDx(x.teks) === kunciDx(a.teks) && nilai(x.status) >= 0));
    const awal = deret.length > 1 ? deret[0] : null;
    return { teks: a.teks, kini: labelStatus(a.status), awal: awal ? labelStatus(awal.status) : '', naik: awal ? nilai(a.status) - nilai(awal.status) : 0 };
  });
};
