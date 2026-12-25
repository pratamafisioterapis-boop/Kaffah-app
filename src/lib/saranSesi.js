// Saran latihan untuk sesi hari ini (tab Saran di beranda terapis). Fungsi murni, tanpa database.
// Isinya hanya memilih dari rencana latihan yang sudah disetujui pemilik klinik (atau protokol pasca operasi);
// tidak ada latihan yang dikarang di sini, dan tidak ada yang terpilih sendiri.
import { denganJadwal } from './exerciseFreq.js';

export const NAMA_FASE = ['awal', 'menengah', 'lanjut'];
const BATAS_BARU = 6;

/** Fase latihan menurut nyeri: 7-10 fase 1, 4-6 fase 2, 0-3 fase 3. Hasilnya indeks 0-2. */
export const faseDariNyeri = (nyeri) => (nyeri >= 7 ? 0 : nyeri >= 4 ? 1 : 2);
const SYARAT_NYERI = ['', 'Tunggu nyeri 6/10 atau kurang.', 'Tunggu nyeri 3/10 atau kurang.'];

const PATAH_TUMOR = /fract|fraktur|malunion|nonunion|tumor|neoplasm/i;
/** Diagnosa yang fase latihannya menunggu dokter, bukan nyeri. */
export const menungguDokter = (nama) => PATAH_TUMOR.test(nama || '');
/** Boleh memakai fase menurut nyeri: otot, sendi, dan cedera olahraga yang tidak menunggu izin dokter. plan: baris diagnosis_exercise_plans. */
export const bisaFaseNyeri = (plan) => ['Musculoskeletal Treatment', 'Sport Injury Treatment'].includes(plan?.service)
  && !menungguDokter(plan.diagnosis_key) && !/dokter|ortopedi|operator|onkolog|efusi/i.test(plan.caution || '');

const idLatihan = (pd) => Object.keys(pd?.exercises || {}).filter((id) => pd.exercises[id]);
const unik = (list) => [...new Set(list)];

/** Gabungkan rencana beberapa diagnosa: { f: [[id]...], c: [teks] }. */
export const gabungRencana = (daftar) => ({
  f: [0, 1, 2].map((i) => unik(daftar.flatMap((r) => r?.f?.[i] || []))),
  c: unik(daftar.map((r) => String(r?.c || '').trim()).filter(Boolean)),
});

/** Kode latihan di teks perhatian (mis. "LB04 hanya bila ...") diganti namanya. */
export const teksPerhatian = (teks, lib) => String(teks || '').replace(/\b[A-Z]{2}\d{2}\b/g, (id) => lib?.[id]?.n || id);

/**
 * ringkas: hasil ringkasPasien. rencana: gabungRencana(). lib: { id: { n, d, c } }. td: ambilTekananDarah().
 * postop: { label, latihan: [{ id, dose }], berikut: [id], batasan: [teks], waktu } bila pasien pasca operasi; fasenya menurut jadwal protokol, bukan nyeri.
 */
export const susunSaran = ({ ringkas, rencana, lib, td = null, postop = null }) => {
  if (!ringkas || !(postop || rencana)) return null;
  const { nyeri, pemeriksaan, perhatian, redFlag, seri } = ringkas;
  const macet = nyeri?.macet || null;
  const hipertensi = perhatian.some((k) => /hipertensi|darah tinggi/i.test(k));
  const peringatan = [
    ...(postop?.batasan || []),
    ...(td?.tinggi ? [`Tekanan darah terakhir ${td.teks} mmHg. Ukur lagi sebelum latihan.`] : hipertensi ? ['Ukur tekanan darah sebelum latihan.'] : []),
    ...perhatian,
    ...(rencana?.c || []).map((k) => teksPerhatian(k, lib)),
  ];
  const kosong = { macet, peringatan, baru: [], teruskan: [], lama: [], tunda: null, periksa: [] };
  if (redFlag) return { ...kosong, tahan: 'redflag', redFlag };
  if (!postop && !nyeri) return { ...kosong, tahan: 'nyeri' };

  const fase = postop ? null : faseDariNyeri(nyeri.kini);
  const berisi = seri.filter((r) => idLatihan(r.plan_data).length);
  const terakhir = berisi[0]?.plan_data;
  const dipakai = idLatihan(terakhir).filter((id) => lib[id]);
  // Belum membaik: yang sudah dicoba di tiga sesi terakhir tidak ditawarkan lagi.
  const dicoba = new Set(berisi.slice(0, macet ? 3 : 1).flatMap((r) => idLatihan(r.plan_data)));
  const kini = postop ? postop.latihan.map((e) => e.id) : rencana.f[fase];
  const calon = macet && !postop ? unik([...kini, ...rencana.f.slice(0, fase).reverse().flat()]) : kini;
  const dosisProtokol = Object.fromEntries((postop?.latihan || []).map((e) => [e.id, e.dose]));
  const isi = (id, dosis) => ({ id, nama: lib[id].n, dosis: dosis || lib[id].d || '', catatan: lib[id].c || '' });

  // Dipakai sesi lalu tetapi bukan fase ini: terapis yang memutuskan dihentikan atau tidak.
  const faseMilik = (id) => (postop || kini.includes(id) ? -1 : rencana.f.findIndex((f) => f.includes(id)));
  const lama = dipakai.map((id) => ({ id, i: faseMilik(id) })).filter((x) => x.i > fase || (!macet && x.i >= 0 && x.i < fase));
  const berikut = (postop ? postop.berikut : rencana.f.slice(fase + 1).flat()) || [];
  const tunda = unik(berikut).filter((id) => lib[id] && !kini.includes(id) && !dipakai.includes(id));
  return {
    ...kosong, tahan: null, postop: !!postop,
    fase: fase === null ? null : fase + 1,
    judul: postop ? postop.label : `Fase ${fase + 1} dari 3: ${NAMA_FASE[fase]}`,
    dasar: postop ? postop.waktu : `Nyeri ${nyeri.kini}/10`,
    dasarTanggal: postop ? null : nyeri.deret[nyeri.deret.length - 1].tanggal,
    baru: calon.filter((id) => lib[id] && !dicoba.has(id)).slice(0, BATAS_BARU).map((id) => isi(id, dosisProtokol[id])),
    teruskan: [
      ...(terakhir?.epa || []).map((n) => ({ id: `epa:${n}`, nama: n, dosis: terakhir.dose?.[n] || '' })),
      ...(terakhir?.manual || []).map((n) => ({ id: `manual:${n}`, nama: n, dosis: terakhir.dose?.[n] || '' })),
      ...dipakai.filter((id) => !lama.some((x) => x.id === id)).map((id) => isi(id, terakhir.exDose?.[id])),
    ],
    lama: lama.map(({ id, i }) => ({ ...isi(id, terakhir.exDose?.[id]), catatan: i > fase ? `Latihan fase ${i + 1}, nyeri masih ${nyeri.kini}/10.` : `Latihan fase ${i + 1}, sudah terlewati.` })),
    tunda: tunda.length ? { nama: tunda.slice(0, 6).map((id) => lib[id].n), syarat: postop ? 'Menunggu fase berikutnya di protokol.' : SYARAT_NYERI[fase + 1] } : null,
    periksa: macet ? pemeriksaan.filter((p) => p.masalah).slice(0, 4).map((p) => ({ label: p.label, kini: p.kini, tanggal: p.tanggal || null })) : [],
  };
};

/** Pilihan terapis dimasukkan ke Plan hari ini. pilihan: { tambah: [{ id, dosis, jadwal }], lepas: [id] }. Dosis yang sudah diisi tidak ditimpa. */
export const terapkanSaran = (planData, pilihan) => {
  const pd = { ...(planData || {}), exercises: { ...(planData?.exercises || {}) } };
  const dosis = { ...(pd.exDose || {}) };
  pilihan.tambah.forEach((x) => {
    pd.exercises[x.id] = true;
    if (x.dosis && !dosis[x.id]) dosis[x.id] = x.dosis;
    if (!planData?.exercises?.[x.id]) pd.exFreq = denganJadwal(pd.exFreq, x.id, x.jadwal);
  });
  pd.exDose = dosis;
  pilihan.lepas.forEach((id) => {
    delete pd.exercises[id];
    ['exDose', 'exTimer', 'exType', 'exFreq'].forEach((k) => { if (pd[k]?.[id] !== undefined) { pd[k] = { ...pd[k] }; delete pd[k][id]; } });
  });
  return pd;
};
