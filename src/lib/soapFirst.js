// SOAP-first (khusus klinik yang mengaktifkannya, saat ini Kaffah): SOAP wajib selesai
// sebelum pembayaran. Semua aturan ditegakkan di database (trigger); file ini hanya
// membantu tampilan dan perhitungan insentif.
import { supabase } from '@/lib/customSupabaseClient';
import { clinicShifted } from '@/lib/clinicTime';

export const OVERRIDE_KIND_LABELS = {
  payment_unlock: 'Buka kunci pembayaran',
  incentive_restore: 'Pulihkan insentif terapis',
  homecare_discount: 'Diskon homecare',
  xtratime: 'Tandai Xtratime',
  package_extend: 'Perpanjang masa aktif paket',
  amount_adjust: 'Ubah nominal',
  manual_discount: 'Diskon manual (perlu persetujuan)',
  vitals_edit: 'Ubah tanda vital (TTV)',
  recovery_outside_package: 'Recovery di luar paket',
  discount_adjust: 'Ubah diskon (invoice terbit)',
  recap_delete: 'Hapus recap & appointment (invoice terbit)',
  package_change: 'Ubah paket (invoice terbit)',
  package_release: 'Lepas dari paket (bayar reguler)',
  free_patient: 'Pasien FREE (perlu persetujuan)',
};

export const OVERRIDE_STATUS_LABELS = {
  pending: 'Menunggu',
  approved: 'Disetujui',
  rejected: 'Ditolak',
};

export const INCENTIVE_REASON_LABELS = {
  soap_terlambat: 'SOAP terlambat',
  soap_tidak_diisi: 'SOAP tidak diisi',
  ditandai_owner: 'Ditandai owner (SOAP tidak memenuhi ketentuan)',
};

// Label netral untuk terapis: tidak membuka aturan waktunya.
export const NEUTRAL_ZERO_LABEL = 'Tidak memenuhi ketentuan SOAP';

export const todayWita = () => clinicShifted().toISOString().split('T')[0];

export const isSoapFirstActiveOn = (settings, isoDate) => (
  !!settings && !!settings.enabled && !!isoDate && String(isoDate).slice(0, 10) >= settings.start_date
);

// TTV bagian dari SOAP: berlaku bila klinik mengaktifkannya dan jam pasien >= ttv_required_from.
// Pasien sebelum batas waktu tetap memakai sistem lama.
export const ttvRequiredFor = (settings, recap) => {
  if (!settings?.enabled || !settings.ttv_required) return false;
  if (!settings.ttv_required_from) return true;
  const ref = recap?.appointment?.appointment_date || recap?.start_time || recap?.created_at;
  if (!ref) return true;
  return new Date(ref) >= new Date(settings.ttv_required_from);
};

export const fetchSoapFirstSettings = async () => {
  const { data, error } = await supabase.from('soap_first_settings').select('*').maybeSingle();
  if (error) return null;
  return data || null;
};

export const fetchRecapQuote = async (recapId, packageLabel = null, specialType = null) => {
  const { data, error } = await supabase.rpc('soap_first_quote', {
    p_recap_id: recapId,
    p_package_label: packageLabel || null,
    p_special_type: specialType == null ? null : specialType,
  });
  if (error) throw error;
  return data || { active: false };
};

export const requestOverride = async ({ kind, recapId = null, packageId = null, reason, payload = {} }) => {
  if (kind === 'recap_delete') {
    const { data, error } = await supabase.rpc('request_invoiced_recap_delete', { p_recap_id: recapId, p_reason: reason });
    if (error) throw error;
    return data;
  }
  if (kind === 'package_change') {
    const { data, error } = await supabase.rpc('request_invoiced_package_change', {
      p_recap_id: recapId, p_package_label: payload?.package_label, p_reason: reason,
    });
    if (error) throw error;
    return data;
  }
  if (kind === 'package_release') {
    const { data, error } = await supabase.rpc('request_package_release', { p_recap_id: recapId, p_reason: reason });
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase.rpc('soap_first_request_override', {
    p_kind: kind,
    p_recap_id: recapId,
    p_reason: reason,
    p_payload: payload,
    p_package_id: packageId,
  });
  if (error) throw error;
  return data;
};

// Khusus Kaffah: sesi lanjutan paket diambil sebagai Recovery (DOMS) tanpa memotong kuota paket,
// atau dikembalikan ke paket. Aturan ditegakkan RPC; setelah invoice terbit harus lewat override owner.
export const setRecoveryOutsidePackage = async ({ recapId, outside, reason = null }) => {
  const { error } = await supabase.rpc('set_recovery_outside_package', {
    p_recap_id: recapId,
    p_outside: outside,
    p_reason: reason,
  });
  if (error) throw error;
};

export const decideOverride = async (id, approve, note = null) => {
  const { error } = await supabase.rpc('soap_first_decide_override', {
    p_id: id,
    p_approve: approve,
    p_note: note,
  });
  if (error) throw error;
};

export const flagRecapIncentive = async (recapId, zero, reason = null) => {
  const { error } = await supabase.rpc('soap_first_owner_flag', {
    p_recap_id: recapId,
    p_zero: zero,
    p_reason: reason,
  });
  if (error) throw error;
};

// isi: semua kolom SOAP yang tampil di form (teks, plan_data, education, pain_map, diagnosis_region,
// lab_radiology_data) + diagnosis dan service_type untuk rekap. Hasil: { billing_note } bila tagihan perlu dicek admin.
export const reviseLockedSoap = async ({ recordId, isi, reason }) => {
  const { data, error } = await supabase.rpc('soap_first_revise_soap_lengkap', { p_record_id: recordId, p_isi: isi, p_reason: reason });
  if (error) throw error;
  return data || {};
};

/**
 * Menandai recap yang insentifnya nol karena SOAP terlambat / tidak diisi.
 * Hasil: salinan array dengan `_incentiveZeroed` + `_incentiveReason` pada recap terkait.
 * Klinik tanpa fitur ini tidak terpengaruh (server mengembalikan zeroed=false).
 * strict=true: kegagalan membaca status melempar error (supaya gaji tidak terhitung terlalu besar).
 */
export const markIncentiveFlags = async (recaps, { strict = true } = {}) => {
  const list = Array.isArray(recaps) ? recaps : [];
  const ids = list.map((r) => r?.id).filter(Boolean);
  if (ids.length === 0) return list;
  const flags = new Map();
  try {
    for (let i = 0; i < ids.length; i += 150) {
      const { data, error } = await supabase.rpc('get_recap_incentive_flags', { p_recap_ids: ids.slice(i, i + 150) });
      if (error) throw error;
      (data || []).forEach((f) => flags.set(f.recap_id, f));
    }
  } catch (err) {
    if (strict) throw new Error(`Gagal membaca status insentif SOAP: ${err.message || err}`);
    console.error('Gagal membaca status insentif SOAP', err);
    return list;
  }
  return list.map((r) => {
    const f = flags.get(r.id);
    return f?.zeroed ? { ...r, _incentiveZeroed: true, _incentiveReason: f.reason } : r;
  });
};

const parseDiagnosisIds = (d) => {
  let list = [];
  if (typeof d === 'string') { try { list = JSON.parse(d); } catch { list = [d]; } } else if (Array.isArray(d)) list = d;
  if (!Array.isArray(list)) list = [list];
  return list.flat().filter(Boolean);
};
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Hitung sesi yang melanggar aturan SOAP (insentif nol: terlambat / tidak diisi / ditandai owner)
 * pada rentang tanggal recap. Hasil: { total, byTherapist: [{ id, name, count, terlambat, tidakDiisi, ditandai, sessions }] }.
 * Tiap sesi: { id, date, time, patient, diagnoses, reason }.
 * Klinik tanpa fitur SOAP-first menghasilkan nol karena server tidak menandai apa pun.
 */
export const fetchSoapViolations = async ({ startDate, endDate, therapistId = null }) => {
  let q = supabase
    .from('daily_recaps')
    .select('id, therapist_id, therapist_name, recap_date, full_name, guest_name, diagnosis, appointment:appointments!appointment_id(appointment_date)')
    .gte('recap_date', startDate)
    .lte('recap_date', endDate)
    .limit(5000);
  if (therapistId) q = q.eq('therapist_id', therapistId);
  const { data, error } = await q;
  if (error) throw error;
  // Terapis full salary tidak memakai insentif per sesi, jadi tidak ada pelanggaran SOAP untuk mereka.
  const therapistIds = [...new Set((data || []).map((r) => r.therapist_id).filter(Boolean))];
  const fullSalaryIds = new Set();
  if (therapistIds.length) {
    const { data: ths } = await supabase.from('therapists').select('id, salary_scheme').in('id', therapistIds);
    (ths || []).forEach((t) => { if ((t.salary_scheme || 'full_salary') === 'full_salary') fullSalaryIds.add(t.id); });
  }
  const rows = (data || []).filter((r) => !fullSalaryIds.has(r.therapist_id));
  const flagged = (await markIncentiveFlags(rows, { strict: true })).filter((r) => r._incentiveZeroed);

  const ids = [...new Set(flagged.flatMap((r) => parseDiagnosisIds(r.diagnosis)).filter((d) => UUID_RE.test(d)))];
  const labels = {};
  if (ids.length) {
    const { data: opts } = await supabase.from('operational_options').select('id, label').in('id', ids);
    (opts || []).forEach((o) => { labels[o.id] = o.label; });
  }

  const map = new Map();
  flagged.forEach((r) => {
    const key = r.therapist_id || r.therapist_name || '-';
    const row = map.get(key) || { id: key, name: r.therapist_name || 'Tanpa nama', count: 0, terlambat: 0, tidakDiisi: 0, ditandai: 0, sessions: [] };
    row.count += 1;
    if (r._incentiveReason === 'soap_terlambat') row.terlambat += 1;
    else if (r._incentiveReason === 'soap_tidak_diisi') row.tidakDiisi += 1;
    else row.ditandai += 1;
    row.sessions.push({
      id: r.id,
      date: r.recap_date,
      startAt: r.appointment?.appointment_date || null,
      patient: r.full_name || r.guest_name || 'Pasien',
      diagnoses: parseDiagnosisIds(r.diagnosis).map((d) => labels[d] || (UUID_RE.test(d) ? null : d)).filter(Boolean),
      reason: r._incentiveReason,
    });
    map.set(key, row);
  });
  map.forEach((row) => row.sessions.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.startAt || '').localeCompare(String(a.startAt || ''))));
  return { total: flagged.length, byTherapist: [...map.values()].sort((a, b) => b.count - a.count) };
};
