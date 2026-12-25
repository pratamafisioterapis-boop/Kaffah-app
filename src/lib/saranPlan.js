// Saran Plan per diagnosa: tindakan yang paling sering dipakai untuk diagnosa itu di klinik ini.
// Hanya menghitung dan menawarkan; tidak ada yang terpilih sendiri.
import { supabase } from '@/lib/customSupabaseClient';
import { bagianDari, bagianKurang, infoBagian, kunciDiagnosa } from '@/lib/bagianDiagnosa';

const BATAS = { epa: 4, manual: 6, exercises: 8 };
const HARI = 180;

const idLatihan = (pd) => Object.keys(pd?.exercises || {}).filter((id) => pd.exercises[id]);
const daftar = (raw) => {
  let d = raw || [];
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = [d]; } }
  return Array.isArray(d) ? d : [d];
};

/**
 * records: [{ patient_id, plan_data }] -> { pasien, epa: [nama], manual: [nama], exercises: [id] }, tersering dulu.
 * Dihitung per pasien, bukan per kunjungan: Plan yang disalin tiap sesi tidak menambah hitungan.
 */
export const hitungSaran = (records) => {
  const hitung = { epa: new Map(), manual: new Map(), exercises: new Map() };
  const pasien = new Set();
  (records || []).forEach((r) => {
    if (!r?.plan_data) return;
    pasien.add(r.patient_id);
    const isi = { epa: r.plan_data.epa || [], manual: r.plan_data.manual || [], exercises: idLatihan(r.plan_data) };
    Object.entries(isi).forEach(([k, list]) => list.forEach((x) => {
      if (!hitung[k].has(x)) hitung[k].set(x, new Set());
      hitung[k].get(x).add(r.patient_id);
    }));
  });
  const minimal = pasien.size >= 5 ? 2 : 1;
  const urut = (k) => [...hitung[k]]
    .filter(([, s]) => s.size >= minimal)
    .sort((a, b) => b[1].size - a[1].size || String(a[0]).localeCompare(String(b[0])))
    .slice(0, BATAS[k]).map(([x]) => x);
  return { pasien: pasien.size, epa: urut('epa'), manual: urut('manual'), exercises: urut('exercises') };
};

const sama = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Saran untuk satu diagnosa. Diagnosa umum (mis. Myalgia) hanya membaca pasien dengan bagian tubuh yang sama. */
export const ambilSaran = async ({ id, label, region, clinicId }) => {
  const sejak = new Date(Date.now() - HARI * 86400000).toISOString().slice(0, 10);
  const { data: recaps, error } = await supabase.from('daily_recaps').select('id, diagnosis')
    .eq('clinic_id', clinicId).contains('diagnosis', JSON.stringify([id])).gte('recap_date', sejak)
    .order('recap_date', { ascending: false }).limit(150);
  if (error) throw error;
  // Kunjungan dua diagnosa mencampur tindakan keduanya, jadi dipakai hanya bila yang satu diagnosa terlalu sedikit.
  const satu = (recaps || []).filter((r) => daftar(r.diagnosis).length === 1);
  const dipakai = satu.length >= 5 ? satu : (recaps || []);
  if (!dipakai.length) return hitungSaran([]);
  const { data: soap, error: e2 } = await supabase.from('medical_records').select('patient_id, plan_data, diagnosis_region')
    .in('daily_recap_id', dipakai.map((r) => r.id));
  if (e2) throw e2;
  const umum = !!infoBagian(label);
  if (umum && bagianKurang(region, label)) return hitungSaran([]);
  const kini = umum ? bagianDari(region, label) : null;
  return hitungSaran((soap || []).filter((r) => !umum || sama(r.diagnosis_region?.[kunciDiagnosa(label)], kini)));
};

const gabung = (a, b) => [...new Set([...(a || []), ...(b || [])])];
/** Plan episode lama ditambahkan ke Plan hari ini. Yang sudah diisi hari ini menang; target lama tidak ikut. */
export const gabungPlan = (kini, lama) => {
  const a = kini || {}, b = lama || {};
  const out = { ...a, epa: gabung(a.epa, b.epa), manual: gabung(a.manual, b.manual), notes: String(a.notes || '').trim() ? a.notes : (b.notes || '') };
  ['dose', 'nebulizer', 'exercises', 'exDose', 'exTimer', 'exType', 'exFreq'].forEach((k) => { out[k] = { ...(b[k] || {}), ...(a[k] || {}) }; });
  return out;
};
