// Aturan isian layar "Sesi lanjutan" (diagnosa sama). Tampilannya: SesiLanjutan.jsx.
import { applyProgressNote, PROGRESS_NOTE_RE, STATUS } from '@/components/therapist/SoapContinuation';
import { ITEMS, PROGRESS_LINE_RE, STATES } from '@/components/therapist/ObjectiveProgressUpdate';
import { bacaTemuan } from '@/lib/temuanSoap';
import { pisahDermatom } from '@/lib/petaTubuh/dermatom';
import { freqLabel } from '@/lib/exerciseFreq';
import { kurangPlan } from '@/lib/planSoap';

// planOk: teks Plan saat tindakan bawaannya dikonfirmasi. bawaan: Plan setelah saran atau Plan lama dimasukkan.
export const ISI_KOSONG = { kondisi: '', pemicu: '', catatan: '', home: '', planOk: '', bawaan: null };
export const HOME = [{ key: 'Rutin', teks: 'rutin' }, { key: 'Kadang', teks: 'kadang-kadang' }, { key: 'Belum', teks: 'belum dikerjakan' }];

const satuBaris = (s) => { const t = String(s || '').replace(/\s*\n+\s*/g, ' ').trim().replace(/\.+$/, ''); return t.charAt(0).toUpperCase() + t.slice(1); };

/** Baris "Update Perkembangan" di Subjective dari isian kartu. */
export const tulisPerkembangan = (subjective, isi) => {
  const home = HOME.find((h) => h.key === isi.home);
  const bagian = [
    isi.kondisi,
    isi.kondisi === 'Memburuk' && satuBaris(isi.pemicu) && `Pemicu: ${String(isi.pemicu).replace(/\s*\n+\s*/g, ' ').trim().replace(/\.+$/, '')}`,
    satuBaris(isi.catatan),
    home && `Home program: ${home.teks}`,
  ].filter(Boolean);
  return applyProgressNote(subjective, bagian.length ? `Update Perkembangan: ${bagian.join('. ')}.` : '');
};

/** Untuk draf yang dibuat sebelum layar ini ada: kondisi dan catatan dibaca dari teksnya. */
export const bacaPerkembangan = (subjective) => {
  const teks = PROGRESS_NOTE_RE.exec(subjective || '')?.[0]?.replace(/^\n/, '').replace(/^Update Perkembangan:\s*/i, '') || '';
  const kondisi = STATUS.find((s) => teks.startsWith(s.key))?.key || '';
  return { ...ISI_KOSONG, kondisi, catatan: kondisi ? teks.slice(kondisi.length).replace(/^\.\s*/, '') : teks };
};

export const bacaKualitatif = (objective) => {
  const baris = PROGRESS_LINE_RE.exec(objective || '')?.[0]?.toLowerCase() || '';
  const out = {};
  ITEMS.forEach((it) => STATES.forEach((st) => { if (baris.includes(it.text[st.key].toLowerCase())) out[it.key] = st.key; }));
  return out;
};

/** Tindakan di plan_data sebagai daftar datar. dasar: Plan sesi lalu, supaya yang dilewati tetap terlihat. */
export const daftarTindakan = (dasar, kini, lib) => {
  const ids = (pd) => Object.keys(pd?.exercises || {}).filter((id) => pd.exercises[id]);
  const gabung = (a, b) => [...new Set([...(a || []), ...(b || [])])];
  const dosis = (n) => kini?.dose?.[n] || dasar?.dose?.[n] || '';
  const alat = (key) => gabung(dasar?.[key], kini?.[key]).map((n) => ({ key, id: n, nama: [n, dosis(n)].filter(Boolean).join(', '), aktif: !!kini?.[key]?.includes(n) }));
  const latihan = gabung(ids(dasar), ids(kini)).map((id) => ({
    key: 'exercises', id, aktif: !!kini?.exercises?.[id],
    nama: [lib?.[id]?.n, kini?.exDose?.[id] || dasar?.exDose?.[id] || lib?.[id]?.d, freqLabel(kini?.exFreq?.[id] || dasar?.exFreq?.[id])].filter(Boolean).join(', '),
  }));
  return [...alat('epa'), ...alat('manual'), ...latihan];
};

const MAP_LATIHAN = ['exDose', 'exTimer', 'exType', 'exFreq'];
/** Lewati atau kembalikan satu tindakan. Dosis dari sesi lalu ikut kembali. */
export const ubahTindakan = (dasar, kini, t) => {
  const pd = { ...(kini || {}) };
  if (t.key === 'exercises') {
    const ex = { ...(pd.exercises || {}) };
    if (t.aktif) delete ex[t.id]; else ex[t.id] = true;
    pd.exercises = ex;
    MAP_LATIHAN.forEach((k) => {
      const m = { ...(pd[k] || {}) };
      if (t.aktif) delete m[t.id]; else if (dasar?.[k]?.[t.id] !== undefined) m[t.id] = dasar[k][t.id];
      pd[k] = m;
    });
    return pd;
  }
  const dose = { ...(pd.dose || {}) };
  if (t.aktif) delete dose[t.id]; else if (dasar?.dose?.[t.id]) dose[t.id] = dasar.dose[t.id];
  pd.dose = dose;
  // Urutan sesi lalu dipertahankan saat dikembalikan.
  const pilih = new Set(t.aktif ? (pd[t.key] || []).filter((x) => x !== t.id) : [...(pd[t.key] || []), t.id]);
  pd[t.key] = [...(dasar?.[t.key] || []).filter((x) => pilih.has(x)), ...[...pilih].filter((x) => !dasar?.[t.key]?.includes(x))];
  if (t.id === 'Nebulizer') pd.nebulizer = t.aktif ? {} : { ...(dasar?.nebulizer || {}) };
  return pd;
};

/** Yang masih kurang sebelum SOAP sesi lanjutan boleh disimpan: [{ id, teks }]. id = bagian layar. */
/** bawaan: tindakannya belum diubah terapis (tindakanBawaan), jadi perlu dikonfirmasi. ukuranKurang: ukuran utama selain nyeri yang belum terisi: [{ id, teks }]; ukuranIsi: ada yang sudah terisi. */
export const kurangLanjutan = ({ ukuranKurang = [], ukuranIsi = false, isi, nyeriWajib, nyeri, objective, plan, planData, bawaan }) => {
  const diperiksa = ukuranIsi || nyeri !== null || Object.keys(bacaKualitatif(objective)).length > 0 || bacaTemuan(objective).length > 0 || !!pisahDermatom(objective).baris;
  const sisaPlan = kurangPlan(planData);
  const bagian = (id, ke) => sisaPlan.filter((k) => k.id === id).map((k) => ({ id: ke, teks: k.teks }));
  return [
    ...ukuranKurang,
    nyeriWajib && nyeri === null && { id: 'lanjutan-nyeri', teks: 'nyeri hari ini' },
    !isi.kondisi && { id: 'lanjutan-kondisi', teks: 'kondisi umum' },
    isi.kondisi === 'Memburuk' && !satuBaris(isi.pemicu) && { id: 'lanjutan-kondisi', teks: 'pemicu memburuk' },
    !(nyeriWajib && nyeri === null) && !ukuranKurang.length && !diperiksa && { id: 'lanjutan-periksa', teks: 'minimal satu pemeriksaan' },
    !String(plan || '').trim() && { id: 'lanjutan-tindakan', teks: 'minimal satu tindakan' },
    ...bagian('durasi', 'lanjutan-tindakan'),
    ...bagian('latihan', 'lanjutan-tindakan'),
    !!String(plan || '').trim() && bawaan && !isi.planOk && { id: 'lanjutan-konfirmasi', teks: 'konfirmasi tindakan' },
    ...bagian('target', 'lanjutan-target'),
  ].filter(Boolean);
};
