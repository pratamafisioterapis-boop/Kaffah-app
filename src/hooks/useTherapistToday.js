import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { useSoapFirstSettings } from '@/hooks/useSoapFirst';
import { isSoapFirstActiveOn, todayWita, ttvRequiredFor } from '@/lib/soapFirst';
import { isApptOpen, slotOf } from '@/lib/soapReminder';
import { visibleInterval } from '@/lib/visibleInterval';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// daily_recaps.diagnosis menyimpan id operational_options (kadang JSON string), bukan teks.
const diagnosisIds = (d) => {
  let v = d;
  if (typeof v === 'string' && v.trim().startsWith('[')) {
    try { v = JSON.parse(v); } catch { /* biarkan string apa adanya */ }
  }
  return (Array.isArray(v) ? v.flat() : [v]).filter(Boolean);
};

const firstDiagnosis = (d, labels) => {
  const first = diagnosisIds(d)[0];
  if (!first) return '';
  if (labels[first]) return labels[first];
  return UUID_RE.test(first) ? '' : String(first);
};

// Yang belum ada supaya SOAP tercatat selesai, disebut persis: SOAP (ditulis terapis), diagnosa, TTV (diisi admin atau terapis).
const missingLabel = (parts) => (parts.length <= 1
  ? (parts[0] || null)
  : `${parts.slice(0, -1).join(', ')} dan ${parts[parts.length - 1]}`);

export const missingParts = (s, settings) => {
  if (s.soapDone) return [];
  const parts = [];
  if (!s.soapWritten) parts.push('SOAP');
  if (!s.hasDiagnosis) parts.push('diagnosa');
  if (!s.hasTtv && ttvRequiredFor(settings, s.recapRef)) parts.push('TTV');
  return parts;
};

const normalize = (r, labels, soapRecapIds, ttvByRecap, setelahByRecap) => {
  const slot = slotOf(r.appointment);
  return {
    id: r.id,
    patientId: r.actual_patient_id || r.patient_id || null,
    name: r.actual_patients?.full_name || r.patients?.full_name || r.full_name || r.guest_name || 'Pasien',
    diagnosis: firstDiagnosis(r.diagnosis, labels),
    diagnosa: diagnosisIds(r.diagnosis).map((d) => labels[d] || (UUID_RE.test(d) ? '' : String(d))).filter(Boolean),
    startedAt: r.start_time || null,
    endedAt: r.end_time || null,
    soapDone: !!r.soap_completed_at,
    soapWritten: soapRecapIds.has(r.id),
    hasDiagnosis: diagnosisIds(r.diagnosis).length > 0,
    hasTtv: ttvByRecap.has(r.id),
    vitals: ttvByRecap.get(r.id) || null,
    recordId: soapRecapIds.get(r.id) || null,
    setelah: setelahByRecap.get(r.id) || null,
    recapRef: { appointment: r.appointment, start_time: r.start_time },
    slot,
    apptOpen: isApptOpen(r.appointment?.status),
    // Untuk kabar di pulau sesi (src/lib/kabarPulau.js).
    apptId: r.appointment?.id || null,
    oleh: r.appointment?.action_by || null,
    pindahan: r.appointment?.status === 'rescheduled',
    homecare: !!r.appointment?.is_homecare,
  };
};

// Jam berdetak supaya sisa waktu sesi ikut berjalan tanpa refetch.
export const useNow = (intervalMs = 30000) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
};

// Sesi terapis hari ini (dari daily_recaps + slot appointment) untuk banner agenda dan pengingat SOAP.
export const useTherapistToday = (therapistId) => {
  const { settings, loaded: soapLoaded } = useSoapFirstSettings();
  const today = todayWita();
  const soapActive = isSoapFirstActiveOn(settings, today);
  const ttvActive = soapActive && !!settings?.ttv_required;
  const [sessions, setSessions] = useState([]);
  const [baca, setBaca] = useState(null); // pembacaan terakhir yang utuh: { hari, list }, pembanding untuk kabar di pulau sesi
  const urut = useRef(0), terpasang = useRef(0);
  const [loading, setLoading] = useState(true);
  const now = useNow();

  const load = useCallback(async () => {
    if (!therapistId) { setSessions([]); setLoading(false); return; }
    urut.current += 1;
    const ke = urut.current;
    let utuh = true; // semua tabel terbaca; pembacaan yang bolong tidak dipakai sebagai pembanding
    const { data, error } = await supabase
      .from('daily_recaps')
      .select(`
        id, patient_id, actual_patient_id, full_name, guest_name, diagnosis,
        start_time, end_time, soap_completed_at,
        patients!patient_id(full_name),
        actual_patients:patients!actual_patient_id(full_name),
        appointment:appointments!appointment_id(id, appointment_date, duration_minutes, status, is_homecare, action_by)
      `)
      .eq('recap_date', today)
      .eq('therapist_id', therapistId)
      .limit(100);
    if (!error) {
      const ids = [...new Set((data || []).flatMap((r) => diagnosisIds(r.diagnosis)).filter((d) => UUID_RE.test(d)))];
      const labels = {};
      if (ids.length) {
        const { data: opts } = await supabase.from('operational_options').select('id, label').in('id', ids);
        (opts || []).forEach((o) => { labels[o.id] = o.label; });
      }
      const recapIds = (data || []).map((r) => r.id);
      const soapRecapIds = new Map(); // recap -> id SOAP yang sudah lengkap
      if (recapIds.length) {
        const { data: mrs, error: e1 } = await supabase
          .from('medical_records')
          .select('id, daily_recap_id, subjective, objective, assessment, plan')
          .in('daily_recap_id', recapIds);
        if (e1) utuh = false;
        (mrs || []).forEach((m) => {
          if ([m.subjective, m.objective, m.assessment, m.plan].every((v) => String(v || '').trim())) {
            soapRecapIds.set(m.daily_recap_id, m.id);
          }
        });
      }
      const ttvByRecap = new Map();
      if (recapIds.length) {
        const { data: vit, error: e2 } = await supabase.from('recap_vital_signs')
          .select('recap_id, systolic, diastolic, pulse, spo2, respiration, temperature, weight, height, notes, recorded_by')
          .in('recap_id', recapIds);
        if (e2) utuh = false;
        (vit || []).forEach((v) => ttvByRecap.set(v.recap_id, v));
      }
      const setelahByRecap = new Map();
      if (soapRecapIds.size) {
        const { data: st } = await supabase.from('soap_setelah_terapi')
          .select('daily_recap_id, nyeri, utama, sistolik, diastolik, temuan').in('daily_recap_id', [...soapRecapIds.keys()]);
        (st || []).forEach((x) => setelahByRecap.set(x.daily_recap_id, x));
      }
      const list = (data || []).map((r) => normalize(r, labels, soapRecapIds, ttvByRecap, setelahByRecap));
      list.sort((a, b) => (a.slot?.start ?? Infinity) - (b.slot?.start ?? Infinity));
      // Jawaban yang datang terlambat tidak boleh menimpa yang lebih baru.
      if (ke < terpasang.current) return;
      terpasang.current = ke;
      setSessions(list);
      if (utuh) setBaca({ hari: today, list });
    }
    setLoading(false);
  }, [therapistId, today]);

  useEffect(() => {
    load();
    const stopPoll = visibleInterval(load, 60000);
    // Setelah SOAP disimpan / tab kembali aktif, muat ulang segera supaya status "SOAP terisi"
    // langsung tampil tanpa menunggu interval. Muat ulang kedua menutup jeda trigger database.
    let retry;
    const refresh = () => {
      load();
      clearTimeout(retry);
      retry = setTimeout(load, 1500);
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    window.addEventListener('medical-record-updated', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      stopPoll();
      clearTimeout(retry);
      window.removeEventListener('medical-record-updated', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  // soapMissing: teks yang kurang, mis. "TTV", "SOAP", atau "SOAP dan TTV"; null bila tidak diketahui.
  const withMissing = useMemo(() => sessions.map((s) => {
    const parts = missingParts(s, settings);
    return { ...s, soapMissingParts: parts, soapMissing: missingLabel(parts) };
  }), [sessions, settings]);

  return { sessions: withMissing, baca, loading, soapActive, soapLoaded, ttvActive, now, today, reload: load };
};
