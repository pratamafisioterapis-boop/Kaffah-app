// Data untuk saran latihan sesi (src/lib/saranSesi.js) dan persetujuannya oleh pemilik klinik.
import { supabase } from '@/lib/customSupabaseClient';
import { getDiagnosisOptions, getPlanExercisesByIds } from '@/lib/api';
import { infoBagian, kunciDiagnosa, labelPencarian } from '@/lib/bagianDiagnosa';
import { effectiveProcedureCode, formatSinceSurgery, isConservative, pickTemplate, suggestPhaseKey, weeksSince } from '@/lib/postop';
import { isPostopLabel } from '@/lib/postopSoap';
import { bisaFaseNyeri, gabungRencana, menungguDokter, susunSaran } from '@/lib/saranSesi';

const TABEL = 'saran_latihan_disetujui';

const latihanDari = async (ids) => {
  const { data, error } = await getPlanExercisesByIds([...new Set(ids)]);
  if (error) throw error;
  return data;
};
const idSoap = (seri) => seri.slice(0, 5).flatMap((r) => Object.keys(r.plan_data?.exercises || {}));

const protokolPostop = async (patientId, hariIni) => {
  const { data: eps, error } = await supabase.from('postop_episodes').select('*')
    .eq('patient_id', patientId).eq('status', 'active').order('surgery_date', { ascending: false }).limit(1);
  if (error) throw error;
  const ep = eps?.[0];
  if (!ep || isConservative(ep)) return null;
  let phases = ep.custom_phases;
  if (!phases) {
    const { data, error: e2 } = await supabase.from('postop_protocol_templates').select('id, clinic_id, procedure_code, phases')
      .eq('procedure_code', effectiveProcedureCode(ep)).eq('is_active', true);
    if (e2) throw e2;
    phases = pickTemplate(data, ep)?.phases;
  }
  const kunci = ep.phase_key || suggestPhaseKey(phases, weeksSince(ep.surgery_date, hariIni));
  const i = (phases || []).findIndex((p) => p.key === kunci);
  if (i < 0 || !phases[i].exercises?.length) return null;
  return {
    label: phases[i].label, latihan: phases[i].exercises, berikut: (phases[i + 1]?.exercises || []).map((e) => e.id),
    batasan: [ep.surgeon_restrictions && `Restriksi operator: ${ep.surgeon_restrictions}`, ...(phases[i].restrictions || [])].filter(Boolean),
    waktu: `${formatSinceSurgery(ep.surgery_date, hariIni).text} sejak operasi`,
  };
};

/**
 * Saran untuk satu pasien, atau null bila belum ada yang boleh ditampilkan (diagnosa belum disetujui pemilik, protokol belum ada).
 * diagnosaHariIni: diagnosa kunjungan hari ini bila sudah diisi; bila berbeda dari SOAP terakhir, riwayatnya tidak berlaku.
 */
export const ambilSaranSesi = async ({ clinicId, patientId, ringkas, td, hariIni, diagnosaHariIni = [] }) => {
  const seri = ringkas?.seri || [];
  const diagnosa = seri.find((r) => r.diagnosis?.length)?.diagnosis || [];
  if (!diagnosa.length || (diagnosaHariIni.length && !diagnosaHariIni.some((d) => diagnosa.includes(d)))) return null;
  if (diagnosa.some(isPostopLabel)) {
    const postop = await protokolPostop(patientId, hariIni);
    if (!postop) return null;
    const lib = await latihanDari([...postop.latihan.map((e) => e.id), ...postop.berikut, ...idSoap(seri)]);
    return { diagnosa: diagnosa.filter(isPostopLabel), ...susunSaran({ ringkas, lib, td, postop }) };
  }
  if (diagnosa.some(menungguDokter)) return null;
  const { data, error } = await supabase.from(TABEL).select('diagnosis_key, rencana').eq('clinic_id', clinicId).in('diagnosis_key', diagnosa.map(kunciDiagnosa));
  if (error) throw error;
  const region = seri.find((r) => r.diagnosis_region)?.diagnosis_region || null;
  const setuju = diagnosa.map((label) => {
    const baris = (data || []).find((x) => x.diagnosis_key === kunciDiagnosa(label));
    return { label, rencana: baris ? labelPencarian([label], region).map((l) => baris.rencana[kunciDiagnosa(l)]).filter(Boolean) : [] };
  }).filter((x) => x.rencana.length);
  if (!setuju.length) return null;
  const rencana = gabungRencana(setuju.flatMap((x) => x.rencana));
  const kode = rencana.c.flatMap((k) => k.match(/\b[A-Z]{2}\d{2}\b/g) || []);
  const lib = await latihanDari([...rencana.f.flat(), ...kode, ...idSoap(seri)]);
  return { diagnosa: setuju.map((x) => x.label), ...susunSaran({ ringkas, rencana, lib, td }) };
};

// ── Persetujuan (pemilik) ──
/** Rencana yang diperiksa untuk satu diagnosa: satu baris, atau satu per bagian tubuh untuk diagnosa umum. */
const barisRencana = (label) => {
  const kunci = kunciDiagnosa(label);
  const bagian = infoBagian(label)?.daftar.filter((s) => !s.umum) || [];
  return [{ kunci, nama: bagian.length ? 'Umum' : '' }, ...bagian.map((s) => ({ kunci: `${kunci} ${s.id}`, nama: s.nama }))];
};

/** Sepuluh diagnosa terbanyak klinik ini dan yang sudah disetujui, beserta rencana latihannya. */
export const ambilPersetujuan = async (clinicId) => {
  const [{ data: opsi, error: e1 }, { data: setuju, error: e2 }] = await Promise.all([
    getDiagnosisOptions(),
    supabase.from(TABEL).select('diagnosis_key, rencana, approved_by_name, approved_at').eq('clinic_id', clinicId),
  ]);
  if (e1 || e2) throw e1 || e2;
  const sudah = new Map((setuju || []).map((x) => [x.diagnosis_key, x]));
  const urut = (opsi || []).filter((o) => o.usage > 0 && !o.diganti && !isPostopLabel(o.label)).sort((a, b) => b.usage - a.usage);
  const calon = urut.slice(0, 40).concat((opsi || []).filter((o) => sudah.has(kunciDiagnosa(o.label))));
  const { data: baris, error: e3 } = await supabase.from('diagnosis_exercise_plans').select('diagnosis_key, service, phase1, phase2, phase3, caution')
    .in('diagnosis_key', [...new Set(calon.flatMap((o) => barisRencana(o.label).map((b) => b.kunci)))]);
  if (e3) throw e3;
  const plan = Object.fromEntries((baris || []).map((p) => [p.diagnosis_key, p]));
  const punya = urut.filter((o) => bisaFaseNyeri(plan[kunciDiagnosa(o.label)]));
  const atas = punya.slice(0, 10);
  const lain = (opsi || []).filter((o) => sudah.has(kunciDiagnosa(o.label)) && !atas.some((x) => x.id === o.id));
  const daftar = [...atas, ...lain].map((o) => {
    const kunci = kunciDiagnosa(o.label), izin = sudah.get(kunci) || null;
    const isi = barisRencana(o.label).filter((b) => plan[b.kunci])
      .map((b) => ({ ...b, asli: { f: [plan[b.kunci].phase1, plan[b.kunci].phase2, plan[b.kunci].phase3], c: plan[b.kunci].caution || '' } }));
    return { kunci, label: o.label, usage: o.usage, izin, baris: isi };
  });
  const kode = daftar.flatMap((d) => [...d.baris.map((b) => b.asli), ...Object.values(d.izin?.rencana || {})]).flatMap((r) => [...(r.f || []).flat(), ...((r.c || '').match(/\b[A-Z]{2}\d{2}\b/g) || [])]);
  return { daftar, lib: await latihanDari(kode) };
};

export const simpanPersetujuan = async ({ clinicId, kunci, rencana, nama }) => {
  const { data, error } = await supabase.from(TABEL)
    .upsert({ clinic_id: clinicId, diagnosis_key: kunci, rencana, approved_by_name: nama, approved_at: new Date().toISOString() }, { onConflict: 'clinic_id,diagnosis_key' })
    .select('diagnosis_key, rencana, approved_by_name, approved_at').maybeSingle();
  return { data, error: error || (data ? null : new Error('Tidak tersimpan')) };
};
export const tarikPersetujuan = async (clinicId, kunci) => {
  const { data, error } = await supabase.from(TABEL).delete().eq('clinic_id', clinicId).eq('diagnosis_key', kunci).select('diagnosis_key');
  return { error: error || (data?.length ? null : new Error('Tidak terhapus')) };
};
