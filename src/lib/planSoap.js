// Aturan isian Plan SOAP: durasi modalitas dan target terapi wajib diisi. Tampilannya: PlanChecklist.jsx.
// Uji: node scripts/test-plan-soap.mjs

/** Durasi yang tinggal diketuk (menit). Paling sering dipakai di SOAP: 10, 15, 20, dan 5. */
export const PILIHAN_DURASI = [5, 10, 15, 20];

const teks = (v) => String(v ?? '').trim();
/** Durasi dianggap terisi bila ada angkanya. "Betis" atau "0 menit" belum; "2x15 menit (Knee)" dan "2000 shot" sudah. */
export const durasiSah = (d) => /[1-9]/.test(teks(d));
/** "15 menit" -> 15. null bila bukan salah satu pilihan ketuk. */
export const durasiKetuk = (d) => {
  const n = Number(/^(\d{1,3})\s*(?:menit)?$/i.exec(teks(d))?.[1]);
  return PILIHAN_DURASI.includes(n) ? n : null;
};
/** Angka saja di kolom "Lain" dianggap menit. */
export const rapikanDurasi = (d) => (/^\d{1,3}$/.test(teks(d)) ? `${teks(d)} menit` : teks(d));

export const tanpaDurasi = (pd) => (Array.isArray(pd?.epa) ? pd.epa : []).filter((n) => !durasiSah(pd.dose?.[n]));
export const targetSah = (g) => (teks(g?.text).match(/\p{L}/gu) || []).length >= 5;
export const adaTarget = (pd) => (Array.isArray(pd?.goals) ? pd.goals : []).some(targetSah);
/** Baris target yang dibiarkan kosong tidak ikut tersimpan. */
export const buangTargetKosong = (pd) => (Array.isArray(pd?.goals) ? { ...pd, goals: pd.goals.filter((g) => teks(g?.text)) } : pd);

/**
 * Yang wajib dan belum diisi: [{ id: 'durasi' | 'target', teks }].
 * tersimpan: plan_data SOAP yang sedang diedit. Yang memang sudah kosong di sana tidak ditagih lagi.
 */
export const kurangPlan = (kini, tersimpan = undefined) => {
  const lama = tersimpan === undefined ? null : new Set(tanpaDurasi(tersimpan));
  const durasi = tanpaDurasi(kini).filter((n) => !lama?.has(n));
  const target = !adaTarget(kini) && (tersimpan === undefined || adaTarget(tersimpan));
  return [
    durasi.length > 0 && { id: 'durasi', teks: durasi.length === 1 ? `durasi ${durasi[0]}` : `durasi ${durasi.length} modalitas` },
    target && { id: 'target', teks: 'target terapi' },
  ].filter(Boolean);
};

const MAKS = { epa: [4, 6], manual: [4, 6], exercises: [5, 8] };
/** Saran semua diagnosa jadi satu daftar pendek; bergantian per diagnosa supaya keduanya terwakili. */
export const saranTampil = (grup, key) => {
  const isi = (grup || []).map((g) => g[key] || []).filter((l) => l.length);
  const out = [];
  for (let i = 0; isi.some((l) => i < l.length); i += 1) isi.forEach((l) => { if (l[i] !== undefined && !out.includes(l[i])) out.push(l[i]); });
  return out.slice(0, MAKS[key][isi.length > 1 ? 1 : 0]);
};
