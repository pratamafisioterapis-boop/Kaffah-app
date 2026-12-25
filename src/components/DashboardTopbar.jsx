import { sanitizeSearchTerm } from '@/lib/safeFilter';
import { searchPatientsWith } from '@/lib/patientSearch';
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  Search, Bell, X, User as UserIcon,
  Calendar as CalendarIcon, LayoutGrid, Activity as ActivityIcon,
  Package as PackageIcon, FileText as FileTextIcon, Award, Loader2, ClipboardCheck
} from 'lucide-react';
import { TombolSuara } from '@/suara/TombolSuara';
import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';
import { supabase } from '@/lib/customSupabaseClient';
import { OVERRIDE_KIND_LABELS } from '@/lib/soapFirst';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import OwnerAccountSwitcher from '@/components/owner/OwnerAccountSwitcher';
import AdminTherapistSwitcher from '@/components/admin/AdminTherapistSwitcher';
import { cn } from '@/lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { isLightLoadModeEnabled } from '@/lib/lightLoadMode';

const ACTIVITY_LIMIT = 20;

// Pengajuan terapis yang menunggu persetujuan owner. Selama masih pending,
// item tampil sebagai notifikasi belum dibaca di lonceng; klik membawa owner
// ke halaman approval terkait. Hilang otomatis setelah ditinjau.
const APPROVAL_LINKS = {
  leave: '/owner/physiotherapist-management?tab=timeoff',
  swap: '/owner/physiotherapist-management?tab=timeoff',
  soap: '/owner/settings?tab=subjective_template',
};

function formatHm(t) {
  return t ? String(t).slice(0, 5) : '';
}

// Terapis kepala meninjau izin & tukar shift (bukan template SOAP) milik
// terapis lain, lewat halaman Izin di dashboard terapis.
async function loadPendingApprovals(clinicId, { headUserId = null } = {}) {
  const isHead = !!headUserId;
  const scope = (q) => {
    let scoped = clinicId ? q.eq('clinic_id', clinicId) : q;
    if (isHead) scoped = scoped.neq('requested_by', headUserId);
    return scoped;
  };
  const link = isHead ? '/therapist/leave' : null;
  const safe = (promise) => promise.then((r) => r, () => ({ data: [] }));
  const [leaveRes, swapRes, sundayRes, soapRes, overrideRes] = await Promise.all([
    safe(scope(supabase
      .from('therapist_leave_requests')
      .select('id, therapist_name, leave_date, is_partial, start_time, end_time, created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(ACTIVITY_LIMIT))),
    safe(scope(supabase
      .from('therapist_shift_swap_requests')
      .select('id, therapist_name, swap_date, to_start_time, to_end_time, created_at')
      .eq('status', 'pending')
      .order('created_at', { ascending: false })
      .limit(ACTIVITY_LIMIT))),
    isHead
      ? Promise.resolve({ data: [] })
      : safe(scope(supabase
        .from('therapist_sunday_swap_requests')
        .select('id, therapist_name, substitute_name, swap_date, created_at')
        .eq('status', 'pending_owner')
        .order('created_at', { ascending: false })
        .limit(ACTIVITY_LIMIT))),
    isHead
      ? Promise.resolve({ data: [] })
      : safe(scope(supabase
        .from('soap_template_change_requests')
        .select('id, requested_by_name, field, created_at, diagnosis:operational_options!diagnosis_id(label)')
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .limit(ACTIVITY_LIMIT))),
    isHead
      ? Promise.resolve({ data: [] })
      : safe(scope(supabase
        .from('soap_overrides')
        .select('id, kind, reason, requested_by_name, requested_at')
        .eq('status', 'pending')
        .order('requested_at', { ascending: false })
        .limit(ACTIVITY_LIMIT))),
  ]);

  const base = { isRead: false, actorRole: 'therapist', actorRoleRaw: 'therapist', isApproval: true };
  return [
    ...(leaveRes.data || []).map((r) => ({
      ...base,
      id: `leave-${r.id}`,
      time: r.created_at,
      link: link || APPROVAL_LINKS.leave,
      actorName: r.therapist_name || 'Terapis',
      text: `mengajukan izin ${r.is_partial ? `pukul ${formatHm(r.start_time)}–${formatHm(r.end_time)}` : 'seharian'} pada ${formatShortDate(r.leave_date)} — menunggu persetujuan`,
    })),
    ...(swapRes.data || []).map((r) => ({
      ...base,
      id: `swap-${r.id}`,
      time: r.created_at,
      link: link || APPROVAL_LINKS.swap,
      actorName: r.therapist_name || 'Terapis',
      text: `mengajukan tukar shift pada ${formatShortDate(r.swap_date)} (${formatHm(r.to_start_time)}–${formatHm(r.to_end_time)}) — menunggu persetujuan`,
    })),
    ...(sundayRes.data || []).map((r) => ({
      ...base,
      id: `sunday-${r.id}`,
      time: r.created_at,
      link: APPROVAL_LINKS.swap,
      actorName: r.therapist_name || 'Terapis',
      text: `tukar jadwal Minggu ${formatShortDate(r.swap_date)} dengan ${r.substitute_name || 'rekan'} (sudah disetujui ${r.substitute_name || 'rekan'}) — menunggu persetujuan`,
    })),
    ...(overrideRes.data || []).map((r) => ({
      ...base,
      id: `override-${r.id}`,
      time: r.requested_at,
      link: '/owner/overrides',
      actorName: r.requested_by_name || 'Admin',
      actorRole: 'admin',
      actorRoleRaw: 'admin',
      text: `mengajukan pengecualian "${OVERRIDE_KIND_LABELS[r.kind] || r.kind}" — ${r.reason} — menunggu persetujuan`,
    })),
    ...(soapRes.data || []).map((r) => ({
      ...base,
      id: `soap-${r.id}`,
      time: r.created_at,
      link: APPROVAL_LINKS.soap,
      actorName: r.requested_by_name || 'Terapis',
      text: `mengajukan perubahan template ${r.field === 'objective_template' ? 'Objective' : 'Subjective'} untuk ${r.diagnosis?.label || 'diagnosa'} — menunggu persetujuan`,
    })),
  ];
}

function timeAgo(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '-';
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'Baru saja';
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function formatApptDate(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '-';
  return `${d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} • ${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`;
}

// Weekday + date + time, used in the activity feed so a notification says
// exactly which day and what time an appointment/session is for.
function formatActivityDateTime(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  const dateLabel = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  const timeLabel = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  return `${dateLabel}, pukul ${timeLabel}`;
}

// Jam saja, format 09.00 (id-ID), dipakai untuk waktu SOAP selesai & slot sesi.
function formatClock(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function formatShortDate(dateStr) {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function formatCurrency(value) {
  if (value === null || value === undefined || value === '') return '-';
  return `Rp ${Number(value).toLocaleString('id-ID')}`;
}

function flattenNavItems(items) {
  const out = [];
  (items || []).forEach((item) => {
    if (item.path) out.push({ label: item.label, path: item.path });
    (item.submenu || []).forEach((sub) => {
      if (sub.path) out.push({ label: `${item.label} · ${sub.label}`, path: sub.path });
    });
  });
  return out;
}

// `changes` on appointment audit rows is either the raw row (INSERT/DELETE)
// or { old, new } (UPDATE) — action_by_name/action_by_role live inside it.
// `patientNameById` resolves the patient's name for registered patients,
// since the appointment row itself only stores patient_id (guest_name
// already covers walk-ins directly).
function mapAppointmentLog(row, patientNameById = {}) {
  const c = row.changes || {};
  const data = row.action === 'UPDATE' ? (c.new || c) : c;
  const old = row.action === 'UPDATE' ? (c.old || null) : null;
  const who = data.guest_name || patientNameById[data.patient_id] || 'pasien';
  const actorRoleRaw = (data.action_by_role || '').toLowerCase();
  const actorRole = actorRoleRaw === 'therapist' ? 'therapist' : 'admin';
  const when = formatActivityDateTime(data.appointment_date);
  const scheduleSuffix = when ? ` untuk jadwal ${when}` : '';

  let text;
  if (row.action === 'INSERT') {
    text = `menambahkan appointment baru untuk ${who}${scheduleSuffix}`;
  } else if (row.action === 'DELETE') {
    text = `menghapus appointment ${who}${scheduleSuffix}`;
  } else if (old && old.status !== data.status && data.status === 'cancelled') {
    text = `membatalkan appointment ${who}${scheduleSuffix}`;
  } else {
    text = `memperbarui appointment ${who}${scheduleSuffix}`;
  }

  return {
    id: row.id,
    time: row.created_at,
    isRead: !!row.is_read,
    actorName: data.action_by_name || 'Seseorang',
    actorRole,
    actorRoleRaw,
    text,
  };
}

function mapRecapLog(row) {
  const data = (row.changes || {}).new || {};
  const who = data.full_name || data.guest_name || 'pasien';
  const when = formatActivityDateTime(data.start_time);
  const scheduleSuffix = when ? ` (sesi ${when})` : '';
  return {
    id: row.id,
    time: row.created_at,
    isRead: !!row.is_read,
    actorName: data.therapist_name || 'Terapis',
    actorRole: 'therapist',
    actorRoleRaw: 'therapist',
    text: `menyelesaikan sesi terapi untuk ${who}${scheduleSuffix}`,
  };
}

// SOAP yang baru diisi terapis. Tidak ada baris audit_logs untuk
// medical_records, jadi dibaca langsung dari tabelnya: created_at = jam SOAP
// selesai, slot booking appointment (jam mulai + durasi) = slot pasien; kalau
// appointment tidak ada, jatuh ke start_time–end_time sesi.
function mapSoapRecord(row) {
  const recap = row.daily_recap || {};
  const who = row.patients?.full_name || recap.full_name || recap.guest_name || 'pasien';
  const doneAt = formatClock(row.created_at);
  const appt = recap.appointment;
  const apptStart = appt?.appointment_date ? new Date(appt.appointment_date) : null;
  const hasApptSlot = apptStart && !isNaN(apptStart.getTime());
  const slotStart = hasApptSlot ? formatClock(apptStart) : formatClock(recap.start_time);
  const slotEnd = hasApptSlot
    ? (appt.duration_minutes ? formatClock(new Date(apptStart.getTime() + appt.duration_minutes * 60000)) : null)
    : formatClock(recap.end_time);
  const slot = slotStart ? `slot ${slotStart}${slotEnd ? `–${slotEnd}` : ''}` : null;
  const details = [doneAt ? `selesai pukul ${doneAt}` : null, slot].filter(Boolean).join(', ');
  return {
    id: `soap-done-${row.id}`,
    time: row.created_at,
    isRead: true,
    isSoapDone: true,
    actorName: recap.therapist_name || 'Terapis',
    actorRole: 'therapist',
    actorRoleRaw: 'therapist',
    text: `menyelesaikan SOAP ${who}${details ? ` (${details})` : ''}`,
  };
}

// Ringkasan pasien: total sesi selesai, terapis paling sering menangani,
// tanggal sesi terakhir, dan paket yang sedang aktif (kalau ada).
async function loadPatientSummary(patientId) {
  try {
    const [{ count: totalSessions }, { data: completedRecaps }, { data: activePackage }] = await Promise.all([
      supabase
        .from('daily_recaps')
        .select('id', { count: 'exact', head: true })
        .eq('patient_id', patientId)
        .eq('status', 'completed'),
      supabase
        .from('daily_recaps')
        .select('recap_date, therapist:physiotherapists!therapist_id(name)')
        .eq('patient_id', patientId)
        .eq('status', 'completed')
        .order('recap_date', { ascending: false })
        .limit(50),
      supabase
        .from('package_tracking')
        .select('package_name, sessions_used, total_sessions, status')
        .eq('patient_id', patientId)
        .in('status', ['aktif', 'diperpanjang', 'active'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const recaps = completedRecaps || [];
    const therapistCounts = {};
    recaps.forEach((r) => {
      const name = r.therapist?.name;
      if (!name) return;
      therapistCounts[name] = (therapistCounts[name] || 0) + 1;
    });
    const favoriteTherapist = Object.entries(therapistCounts).sort((a, b) => b[1] - a[1])[0] || null;

    return {
      totalSessions: totalSessions || 0,
      lastSessionDate: recaps[0]?.recap_date || null,
      favoriteTherapistName: favoriteTherapist?.[0] || null,
      favoriteTherapistCount: favoriteTherapist?.[1] || 0,
      activePackage: activePackage || null,
    };
  } catch (err) {
    console.error('Failed to load patient summary:', err);
    return null;
  }
}

// Fetches the full record for the quick-search detail popup so a click can
// show data inline instead of forcing a trip to the record's own page.
async function loadDetailData(type, id) {
  if (type === 'patient') {
    const [{ data: patient, error }, summary] = await Promise.all([
      supabase.from('patients').select('*').eq('id', id).single(),
      loadPatientSummary(id),
    ]);
    if (error) throw error;
    return { ...patient, summary };
  }

  if (type === 'appointment') {
    const { data, error } = await supabase
      .from('appointments')
      .select('*, patients(full_name, medical_record_number, phone), therapist:physiotherapists!therapist_id(name), service:services!service_id(name)')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  }

  if (type === 'package') {
    const { data, error } = await supabase
      .from('package_tracking')
      .select('*, patients(full_name, medical_record_number, phone)')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  }

  if (type === 'medicalRecord') {
    const { data, error } = await supabase
      .from('medical_records')
      .select('*, patients(full_name, medical_record_number), daily_recap:daily_recaps(recap_date)')
      .eq('id', id)
      .single();
    if (error) throw error;
    if (!data?.created_by) return data;
    const { data: therapist } = await supabase
      .from('physiotherapists')
      .select('name')
      .eq('user_id', data.created_by)
      .maybeSingle();
    return { ...data, therapist_name: therapist?.name || null };
  }

  return null;
}

// minimal: tanpa kolom cari dan lonceng aktivitas (mode sport medicine); hanya pengalih akun yang tersisa bila ada.
const DashboardTopbar = ({ role, userName, clinicName, navItems = [], clinicId, variant = 'default', minimal = false }) => {
  const topbarLocation = useLocation();
  // Admin accounts (incl. an owner viewing as admin) may only hop into a
  // therapist's SOAP page — never to the owner or another admin account.
  const isAdminSwitcherContext = role === 'admin' || topbarLocation.pathname.startsWith('/admin/as-therapist');
  const navigate = useNavigate();
  const { impersonationOrigin, user } = useAuth();
  const ownerOrigin = impersonationOrigin?.origin_role === 'owner' ? impersonationOrigin : null;
  // An owner who hopped into an admin account keeps the owner switcher (back to
  // Owner, full admin/therapist views). The SOAP-only admin switcher is for
  // admins who logged in with their own username/password.
  const showOwnerSwitcher = !!ownerOrigin || (role === 'owner' && !isAdminSwitcherContext);
  const showAdminTherapistSwitcher = isAdminSwitcherContext && !ownerOrigin;
  const searchRef = useRef(null);
  const bellRef = useRef(null);
  const inputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [results, setResults] = useState({ patients: [], appointments: [], packages: [], medicalRecords: [], menu: [], summary: null });

  // Detail popup shown when a search result is clicked, instead of jumping
  // straight to that record's full page.
  const [detail, setDetail] = useState(null); // { type, id } | null
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [activities, setActivities] = useState([]);
  const [isLoadingActivities, setIsLoadingActivities] = useState(true);
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [activityFilter, setActivityFilter] = useState('all');

  // Terapis kepala ikut menerima pengajuan izin / tukar shift di lonceng.
  const [isHeadTherapist, setIsHeadTherapist] = useState(false);
  useEffect(() => {
    if (role !== 'therapist' || !user?.id) {
      setIsHeadTherapist(false);
      return undefined;
    }
    let cancelled = false;
    supabase
      .from('physiotherapists')
      .select('id')
      .eq('user_id', user.id)
      .eq('is_head_therapist', true)
      .neq('is_active', false)
      .limit(1)
      .then(({ data }) => { if (!cancelled) setIsHeadTherapist((data || []).length > 0); },
        () => {});
    return () => { cancelled = true; };
  }, [role, user?.id]);
  const canReviewRequests = role === 'owner' || isHeadTherapist;

  const menuItems = useMemo(() => flattenNavItems(navItems), [navItems]);

  // ⌘K / Ctrl+K to open search, Esc to close popovers
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
        setTimeout(() => inputRef.current?.focus(), 0);
      }
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsActivityOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setIsSearchOpen(false);
      if (bellRef.current && !bellRef.current.contains(e.target)) setIsActivityOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const q = sanitizeSearchTerm(query);
    if (q.length < 2) {
      setResults({ patients: [], appointments: [], packages: [], medicalRecords: [], menu: [], summary: null });
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    const handle = setTimeout(async () => {
      try {
        const menuMatches = menuItems
          .filter((m) => m.label.toLowerCase().includes(q.toLowerCase()))
          .slice(0, 5);

        // Match by name, no. RM, or no. HP (any format: 0857-4045-5222,
        // +62 857..., spaces) so a receptionist can search however the
        // patient gives their info.
        const { data: patientRows, error: patientError } = await searchPatientsWith(query, (orFilter) => {
          let patientQuery = supabase
            .from('patients')
            .select('id, full_name, medical_record_number, phone')
            .or(orFilter)
            .limit(5);
          if (clinicId) patientQuery = patientQuery.eq('clinic_id', clinicId);
          return patientQuery;
        });
        if (patientError) console.error('Patient search error:', patientError);

        const patientIds = (patientRows || []).map((p) => p.id);

        let apptQuery = supabase
          .from('appointments')
          .select('id, appointment_date, status, guest_name, patient_id, patients(full_name)')
          .order('appointment_date', { ascending: false })
          .limit(5);
        if (clinicId) apptQuery = apptQuery.eq('clinic_id', clinicId);
        apptQuery = patientIds.length
          ? apptQuery.or(`patient_id.in.(${patientIds.join(',')}),guest_name.ilike.%${q}%`)
          : apptQuery.ilike('guest_name', `%${q}%`);

        // Each of these is a nice-to-have on top of the patient/appointment
        // match above — a failure here (RLS, a bad join, a network blip)
        // should never blank out results the user already has.
        let packagePromise = Promise.resolve({ data: [] });
        let medicalRecordPromise = Promise.resolve({ data: [] });
        if (patientIds.length) {
          packagePromise = supabase
            .from('package_tracking')
            .select('id, package_name, sessions_used, total_sessions, status, patient_id, patients(full_name)')
            .in('patient_id', patientIds)
            .order('created_at', { ascending: false })
            .limit(5);

          medicalRecordPromise = supabase
            .from('medical_records')
            .select('id, patient_id, created_at, created_by, assessment, patients(full_name), daily_recap:daily_recaps(recap_date)')
            .in('patient_id', patientIds)
            .order('created_at', { ascending: false })
            .limit(5);
        }

        const [apptResult, packageResult, mrResult] = await Promise.all([
          apptQuery.then((r) => r, (err) => ({ data: [], error: err })),
          packagePromise.then((r) => r, (err) => ({ data: [], error: err })),
          medicalRecordPromise.then((r) => r, (err) => ({ data: [], error: err })),
        ]);
        if (apptResult.error) console.error('Appointment search error:', apptResult.error);
        if (packageResult.error) console.error('Package search error:', packageResult.error);
        if (mrResult.error) console.error('Medical record search error:', mrResult.error);

        let medicalRecords = mrResult.data || [];
        const therapistIds = [...new Set(medicalRecords.map((r) => r.created_by).filter(Boolean))];
        if (therapistIds.length) {
          try {
            const { data: therapists } = await supabase
              .from('physiotherapists')
              .select('user_id, name')
              .in('user_id', therapistIds);
            const nameByUserId = Object.fromEntries((therapists || []).map((t) => [t.user_id, t.name]));
            medicalRecords = medicalRecords.map((r) => ({ ...r, therapist_name: nameByUserId[r.created_by] || null }));
          } catch (err) {
            console.error('Therapist name lookup error:', err);
          }
        }

        // Only worth the extra round-trip when the search clearly points at one
        // patient (e.g. by no. RM/HP) — not on every keystroke of a name search.
        let summary = null;
        if (patientIds.length === 1) {
          summary = await loadPatientSummary(patientIds[0]);
        }

        setResults({
          patients: patientRows || [],
          appointments: apptResult.data || [],
          packages: packageResult.data || [],
          medicalRecords,
          menu: menuMatches,
          summary,
        });
      } catch (err) {
        console.error('Search error:', err);
        setResults({ patients: [], appointments: [], packages: [], medicalRecords: [], menu: [], summary: null });
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(handle);
  }, [query, menuItems, clinicId]);

  // Spinner hanya untuk muat pertama; refresh berikutnya (realtime / buka
  // lonceng) berjalan diam-diam supaya daftar lama tetap terlihat.
  const hasLoadedActivities = useRef(false);
  const loadActivities = useCallback(async () => {
    if (!hasLoadedActivities.current) setIsLoadingActivities(true);
    try {
      let apptLogQuery = supabase
        .from('audit_logs')
        .select('id, action, resource_type, changes, created_at, is_read')
        .eq('resource_type', 'appointments')
        .order('created_at', { ascending: false })
        .limit(ACTIVITY_LIMIT);
      let recapLogQuery = supabase
        .from('audit_logs')
        .select('id, action, resource_type, changes, created_at, is_read')
        .eq('resource_type', 'daily_recaps')
        .eq('action', 'UPDATE')
        .eq('changes->new->>status', 'completed')
        .neq('changes->old->>status', 'completed')
        .order('created_at', { ascending: false })
        .limit(ACTIVITY_LIMIT);
      let soapQuery = supabase
        .from('medical_records')
        .select('id, created_at, patients(full_name), daily_recap:daily_recaps(start_time, end_time, therapist_name, full_name, guest_name, appointment:appointments!appointment_id(appointment_date, duration_minutes))')
        .is('filled_by_admin_id', null)
        .not('daily_recap_id', 'is', null)
        .order('created_at', { ascending: false })
        .limit(ACTIVITY_LIMIT);
      if (clinicId) {
        apptLogQuery = apptLogQuery.eq('clinic_id', clinicId);
        recapLogQuery = recapLogQuery.eq('clinic_id', clinicId);
        soapQuery = soapQuery.eq('clinic_id', clinicId);
      }

      const approvalsPromise = canReviewRequests
        ? loadPendingApprovals(clinicId, { headUserId: role === 'owner' ? null : user?.id })
        : Promise.resolve([]);
      // Opsional: kegagalan (mis. RLS) tidak boleh mengosongkan feed lain.
      const soapPromise = soapQuery.then((r) => r, () => ({ data: [] }));
      const [{ data: apptLogs }, { data: recapLogs }, approvals, { data: soapRows }] = await Promise.all([apptLogQuery, recapLogQuery, approvalsPromise, soapPromise]);

      // Registered-patient appointments only carry patient_id in the audit
      // row, so resolve their names in one batch (guest_name already covers
      // walk-ins without a lookup).
      const patientIds = [...new Set((apptLogs || [])
        .map((row) => {
          const c = row.changes || {};
          const data = row.action === 'UPDATE' ? (c.new || c) : c;
          return !data.guest_name && data.patient_id ? data.patient_id : null;
        })
        .filter(Boolean))];

      let patientNameById = {};
      if (patientIds.length) {
        const { data: patientRows } = await supabase
          .from('patients')
          .select('id, full_name')
          .in('id', patientIds);
        patientNameById = Object.fromEntries((patientRows || []).map((p) => [p.id, p.full_name]));
      }

      let mapped = [
        ...(apptLogs || []).map((row) => mapAppointmentLog(row, patientNameById)),
        ...(recapLogs || []).map(mapRecapLog),
        ...(soapRows || []).map(mapSoapRecord),
      ]
        .sort((a, b) => new Date(b.time) - new Date(a.time))
        .slice(0, ACTIVITY_LIMIT);

      // Owner: pengajuan terapis yang belum ditinjau selalu tampil paling atas.
      if (canReviewRequests) {
        mapped = [
          ...approvals.sort((a, b) => new Date(b.time) - new Date(a.time)),
          ...mapped,
        ];
      }

      // Admin's notification feed must never include the owner's own
      // activity; the owner's feed keeps seeing every admin/therapist action.
      if (role === 'admin') {
        mapped = mapped.filter((item) => item.actorRoleRaw !== 'owner');
      }

      setActivities(mapped);
      hasLoadedActivities.current = true;
    } catch (err) {
      console.error('Failed to load activity center:', err);
    } finally {
      setIsLoadingActivities(false);
    }
  }, [clinicId, role, canReviewRequests, user?.id]);

  useEffect(() => { loadActivities(); }, [loadActivities]);

  // Setiap perubahan daily_recaps/appointments menulis baris audit_logs, jadi
  // event realtime bisa datang beruntun. Gabungkan jadi satu muat ulang agar
  // tidak membanjiri database (yang ikut memperlambat semua menu).
  const reloadTimerRef = useRef(null);
  const scheduleReload = useCallback(() => {
    clearTimeout(reloadTimerRef.current);
    reloadTimerRef.current = setTimeout(() => loadActivities(), 2000);
  }, [loadActivities]);
  useEffect(() => () => clearTimeout(reloadTimerRef.current), []);

  useEffect(() => {
    const clinicFilter = clinicId ? { filter: `clinic_id=eq.${clinicId}` } : {};
    const channel = supabase
      .channel('topbar-audit-logs')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'audit_logs', ...clinicFilter }, scheduleReload)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'medical_records', ...clinicFilter }, scheduleReload)
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [scheduleReload, clinicId]);

  // Pengajuan baru / yang baru ditinjau memperbarui lonceng owner langsung.
  useEffect(() => {
    if (!canReviewRequests) return undefined;
    let channel = supabase.channel('topbar-approval-requests');
    ['therapist_leave_requests', 'therapist_shift_swap_requests', 'therapist_sunday_swap_requests', 'soap_template_change_requests', 'soap_overrides'].forEach((table) => {
      channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, scheduleReload);
    });
    channel.subscribe();
    return () => supabase.removeChannel(channel);
  }, [canReviewRequests, scheduleReload]);

  const unreadCount = activities.filter((a) => !a.isRead).length;
  const filteredActivities = activityFilter === 'all'
    ? activities
    : activities.filter((a) => a.actorRole === activityFilter);

  const handleActivityClick = (item) => {
    if (item.isApproval) {
      setIsActivityOpen(false);
      navigate(item.link);
      return;
    }
    if (item.isSoapDone) return;
    markAsRead(item.id);
  };

  const markAsRead = async (id) => {
    setActivities((prev) => prev.map((a) => (a.id === id ? { ...a, isRead: true } : a)));
    await supabase.rpc('mark_audit_log_read', { p_id: id });
  };

  useEffect(() => {
    if (!detail) {
      setDetailData(null);
      return;
    }
    let cancelled = false;
    setDetailLoading(true);
    setDetailData(null);
    loadDetailData(detail.type, detail.id)
      .then((data) => { if (!cancelled) setDetailData(data); })
      .catch((err) => console.error('Failed to load detail:', err))
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [detail]);

  // Opens the detail popup for a search result instead of navigating away —
  // closes the dropdown but keeps the query so it's still there if the user
  // closes the popup and wants to pick a different result.
  const openDetail = (type, id) => {
    setIsSearchOpen(false);
    setDetail({ type, id });
  };

  const closeDetail = () => setDetail(null);

  const goTo = (path) => {
    navigate(path);
    setIsSearchOpen(false);
    setQuery('');
  };

  const hasQuery = query.trim().length >= 2;
  const hasResults = results.patients.length || results.appointments.length
    || results.packages.length || results.medicalRecords.length || results.menu.length;

  if (minimal && !showOwnerSwitcher && !(showAdminTherapistSwitcher && !isLightLoadModeEnabled())) return null;

  return (
    <>
    <div data-kmin={minimal || undefined} className={cn(
        'relative sticky top-0 z-40 mb-4 -mx-4 sm:mx-0 px-4 sm:px-0 pt-2.5 sm:pt-0 pb-2 sm:pb-0 backdrop-blur-sm rounded-b-[20px] sm:rounded-none',
        variant === 'v2'
          ? 'bg-gradient-to-b from-app-soft/80 via-[#EDF3F7]/95 to-[#EDF3F7]/95 sm:bg-none sm:bg-[#EDF3F7]/95'
          : 'bg-gradient-to-b from-app-soft/80 via-[#F5F9FC]/95 to-[#F5F9FC]/95 sm:bg-none sm:bg-[#F5F9FC]/95'
      )}>
      {/* Clipped separately from the content below so it never crops the
          search results dropdown, which must overflow past this header. */}
      <div className="absolute inset-0 overflow-hidden rounded-b-[20px] pointer-events-none sm:hidden" aria-hidden="true">
        <div className="absolute -top-12 -right-8 w-28 h-28 rounded-full bg-app-accent/10 blur-2xl" />
        <div className="absolute -top-6 right-16 w-14 h-14 rounded-full bg-app-accent-bright/10 blur-xl" />
      </div>
      <div className="relative flex items-center gap-2 sm:gap-3">
        {!minimal && (
        <div data-kcari="" className="relative flex-1 min-w-0 max-w-md" ref={searchRef}>
          <div
            className={cn(
              'flex items-center gap-1.5 bg-white border rounded-full sm:rounded-app px-2.5 h-9 transition-colors shadow-sm',
              isSearchOpen ? 'border-app-accent' : 'border-app-border'
            )}
          >
            <Search className="w-3.5 h-3.5 text-app-muted flex-shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setIsSearchOpen(true); }}
              onFocus={() => setIsSearchOpen(true)}
              placeholder="Cari pasien, jadwal…"
              className="flex-1 min-w-0 bg-transparent outline-none text-[13px] sm:text-sm text-app-ink placeholder:text-app-muted placeholder:truncate"
            />
            {query && (
              <button
                onClick={() => { setQuery(''); inputRef.current?.focus(); }}
                className="text-app-muted hover:text-app-ink flex-shrink-0"
                aria-label="Hapus pencarian"
              >
                <X className="w-3 h-3" />
              </button>
            )}
            {role === 'owner' && clinicId === KAFFAH_CLINIC_ID && !isAdminSwitcherContext && <TombolSuara />}
          </div>

          {isSearchOpen && hasQuery && (
            <div className="absolute left-0 right-0 mt-2 bg-white border border-app-border rounded-app shadow-lg max-h-[70vh] overflow-y-auto z-30">
              {isSearching ? (
                <div className="p-4 text-sm text-app-muted">Mencari...</div>
              ) : !hasResults ? (
                <div className="p-4 text-sm text-app-muted">Tidak ada hasil untuk &ldquo;{query}&rdquo;</div>
              ) : (
                <div className="py-2">
                  {results.summary && (
                    <div className="mx-2 mb-2 p-3 rounded-app-sm bg-app-soft border border-app-border">
                      <div className="text-xs font-bold uppercase tracking-wider text-app-accent mb-1.5">Ringkasan Pasien</div>
                      <div className="grid grid-cols-2 gap-y-2 gap-x-3 text-xs text-app-ink">
                        <div className="flex flex-col">
                          <span className="text-app-muted">Total sesi selesai</span>
                          <span className="font-medium">{results.summary.totalSessions}x</span>
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-app-muted">Terapis favorit</span>
                          <span className="font-medium flex items-start gap-1">
                            {results.summary.favoriteTherapistName ? (
                              <>
                                <Award className="w-3 h-3 text-app-accent flex-shrink-0 mt-0.5" />
                                <span className="break-words">{results.summary.favoriteTherapistName} ({results.summary.favoriteTherapistCount}x)</span>
                              </>
                            ) : '-'}
                          </span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-app-muted">Sesi terakhir</span>
                          <span className="font-medium">{results.summary.lastSessionDate ? formatShortDate(results.summary.lastSessionDate) : '-'}</span>
                        </div>
                        <div className="flex flex-col min-w-0">
                          <span className="text-app-muted">Paket aktif</span>
                          <span className="font-medium break-words">
                            {results.summary.activePackage
                              ? `${results.summary.activePackage.package_name} (${results.summary.activePackage.sessions_used}/${results.summary.activePackage.total_sessions})`
                              : '-'}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {results.patients.length > 0 && (
                    <div className="px-2">
                      <div className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-app-muted">Pasien</div>
                      {results.patients.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => openDetail('patient', p.id)}
                          className="w-full flex items-center gap-3 px-2 py-2 rounded-app-sm hover:bg-[#F5F9FC] text-left"
                        >
                          <span className="w-8 h-8 rounded-full bg-app-soft flex items-center justify-center text-app-accent flex-shrink-0">
                            <UserIcon className="w-4 h-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-app-ink break-words sm:truncate">{p.full_name}</span>
                            <span className="block text-xs text-app-muted break-words sm:truncate">{p.medical_record_number || 'Pasien'}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {results.appointments.length > 0 && (
                    <div className="px-2 mt-1">
                      <div className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-app-muted">Appointment</div>
                      {results.appointments.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => openDetail('appointment', a.id)}
                          className="w-full flex items-center gap-3 px-2 py-2 rounded-app-sm hover:bg-[#F5F9FC] text-left"
                        >
                          <span className="w-8 h-8 rounded-full bg-app-soft flex items-center justify-center text-app-accent flex-shrink-0">
                            <CalendarIcon className="w-4 h-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-app-ink break-words sm:truncate">{a.patients?.full_name || a.guest_name || 'Tamu'}</span>
                            <span className="block text-xs text-app-muted break-words sm:truncate">{formatApptDate(a.appointment_date)}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {results.packages.length > 0 && (
                    <div className="px-2 mt-1">
                      <div className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-app-muted">Rekap Paket</div>
                      {results.packages.map((pkg) => (
                        <button
                          key={pkg.id}
                          onClick={() => openDetail('package', pkg.id)}
                          className="w-full flex items-center gap-3 px-2 py-2 rounded-app-sm hover:bg-[#F5F9FC] text-left"
                        >
                          <span className="w-8 h-8 rounded-full bg-app-soft flex items-center justify-center text-app-accent flex-shrink-0">
                            <PackageIcon className="w-4 h-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-app-ink break-words sm:truncate">{pkg.package_name} · {pkg.patients?.full_name}</span>
                            <span className="block text-xs text-app-muted break-words sm:truncate">
                              {pkg.sessions_used}/{pkg.total_sessions} sesi · {pkg.status || '-'}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {results.medicalRecords.length > 0 && (
                    <div className="px-2 mt-1">
                      <div className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-app-muted">Medical Record</div>
                      {results.medicalRecords.map((mr) => (
                        <button
                          key={mr.id}
                          onClick={() => openDetail('medicalRecord', mr.id)}
                          className="w-full flex items-center gap-3 px-2 py-2 rounded-app-sm hover:bg-[#F5F9FC] text-left"
                        >
                          <span className="w-8 h-8 rounded-full bg-app-soft flex items-center justify-center text-app-accent flex-shrink-0">
                            <FileTextIcon className="w-4 h-4" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-app-ink break-words sm:truncate">{mr.patients?.full_name || 'Pasien'}</span>
                            <span className="block text-xs text-app-muted break-words sm:truncate">
                              {formatShortDate(mr.daily_recap?.recap_date || mr.created_at)}
                              {mr.therapist_name ? ` · ${mr.therapist_name}` : ''}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {results.menu.length > 0 && (
                    <div className="px-2 mt-1">
                      <div className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-app-muted">Menu</div>
                      {results.menu.map((m, i) => (
                        <button
                          key={`${m.path}-${i}`}
                          onClick={() => goTo(m.path)}
                          className="w-full flex items-center gap-3 px-2 py-2 rounded-app-sm hover:bg-[#F5F9FC] text-left"
                        >
                          <span className="w-8 h-8 rounded-full bg-app-soft flex items-center justify-center text-app-accent flex-shrink-0">
                            <LayoutGrid className="w-4 h-4" />
                          </span>
                          <span className="text-sm font-medium text-app-ink">{m.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
        )}

        {showOwnerSwitcher && (
          <OwnerAccountSwitcher clinicId={ownerOrigin?.origin_clinic_id || clinicId} />
        )}

        {showAdminTherapistSwitcher && !isLightLoadModeEnabled() && (
          <AdminTherapistSwitcher clinicId={clinicId} />
        )}

        {!minimal && (
        <div className="relative flex-shrink-0" ref={bellRef}>
          <button
            onClick={() => {
              setIsActivityOpen((o) => !o);
            }}
            className="relative w-9 h-9 rounded-full sm:rounded-app border border-app-border bg-white flex items-center justify-center text-app-ink hover:text-app-accent hover:bg-[#F5F9FC] transition-colors shadow-sm"
            aria-label="Aktivitas"
          >
            <Bell className="w-3.5 h-3.5" />
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#F16063] border border-white" />
            )}
          </button>

          {isActivityOpen && (
            <div className="absolute right-0 mt-2 w-[340px] max-w-[85vw] bg-white border border-app-border rounded-app shadow-lg z-30 overflow-hidden">
              <div className="px-4 pt-3 pb-2 border-b border-app-border">
                <p className="text-sm font-bold text-app-ink">Aktivitas</p>
                <p className="text-xs text-app-muted">Aktivitas terbaru klinik</p>
                <div data-kchips="" className="flex items-center gap-1.5 mt-2">
                  {[['all', 'Semua'], ['admin', 'Admin'], ['therapist', 'Terapis']].map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setActivityFilter(key)} aria-pressed={activityFilter === key}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-xs font-medium transition-colors',
                        activityFilter === key ? 'bg-app-soft text-app-accent' : 'text-app-muted hover:bg-[#F5F9FC]'
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-80 overflow-y-auto">
                {isLoadingActivities ? (
                  <div className="p-4 text-sm text-app-muted">Memuat aktivitas...</div>
                ) : filteredActivities.length === 0 ? (
                  <div className="p-4 text-sm text-app-muted">Belum ada aktivitas.</div>
                ) : (
                  filteredActivities.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => handleActivityClick(item)}
                      className={cn(
                        'w-full flex items-start gap-3 px-4 py-3 text-left border-b border-[#F5F9FC] last:border-0 hover:bg-[#F5F9FC] transition-colors',
                        !item.isRead && 'bg-app-soft/40'
                      )}
                    >
                      <span
                        className={cn(
                          'w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0',
                          item.actorRole === 'therapist' ? 'bg-[#E6FBF9] text-[#35C8C1]' : 'bg-app-soft text-app-accent'
                        )}
                      >
                        {item.isApproval
                          ? <ClipboardCheck className="w-4 h-4" />
                          : item.actorRole === 'therapist' ? <ActivityIcon className="w-4 h-4" /> : <UserIcon className="w-4 h-4" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-app-ink">
                          <span className="font-semibold">{item.actorName}</span> {item.text}
                        </span>
                        <span className="block text-xs text-app-muted mt-0.5">{timeAgo(item.time)}</span>
                      </span>
                      {!item.isRead && <span className="w-2 h-2 rounded-full bg-app-accent mt-1.5 flex-shrink-0" />}
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
        )}

      </div>
    </div>

    <Dialog open={!!detail} onOpenChange={(open) => !open && closeDetail()}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        {detailLoading ? (
          <div className="py-10 flex items-center justify-center text-app-muted">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Memuat detail...
          </div>
        ) : !detailData ? (
          <div className="py-10 text-center text-sm text-app-muted">Data tidak ditemukan.</div>
        ) : detail?.type === 'patient' ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <UserIcon className="w-5 h-5 text-app-accent" /> {detailData.full_name}
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
              <DetailField label="No RM" value={detailData.medical_record_number} />
              <DetailField label="No HP" value={detailData.phone} />
              <DetailField label="Nama Panggilan" value={detailData.nickname} />
              <DetailField label="Gender" value={detailData.gender} />
              <DetailField label="Tgl Lahir" value={detailData.birth_date ? formatShortDate(detailData.birth_date) : null} />
              <DetailField label="Status" value={detailData.status} />
              <DetailField label="Alamat" value={detailData.address} full />
            </div>
            {detailData.summary && (
              <div className="p-3 rounded-app-sm bg-app-soft border border-app-border grid grid-cols-2 gap-y-2 gap-x-3 text-xs text-app-ink">
                <DetailField label="Total sesi selesai" value={`${detailData.summary.totalSessions}x`} />
                <DetailField
                  label="Terapis favorit"
                  value={detailData.summary.favoriteTherapistName
                    ? `${detailData.summary.favoriteTherapistName} (${detailData.summary.favoriteTherapistCount}x)`
                    : null}
                />
                <DetailField label="Sesi terakhir" value={detailData.summary.lastSessionDate ? formatShortDate(detailData.summary.lastSessionDate) : null} />
                <DetailField
                  label="Paket aktif"
                  value={detailData.summary.activePackage
                    ? `${detailData.summary.activePackage.package_name} (${detailData.summary.activePackage.sessions_used}/${detailData.summary.activePackage.total_sessions})`
                    : null}
                />
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => goTo(`/${role}/database-patients`)}>Lihat Semua Data Pasien</Button>
            </DialogFooter>
          </>
        ) : detail?.type === 'appointment' ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-app-accent" /> {detailData.patients?.full_name || detailData.guest_name || 'Tamu'}
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
              <DetailField label="Tanggal & Jam" value={formatApptDate(detailData.appointment_date)} full />
              <DetailField label="Durasi" value={detailData.duration_minutes ? `${detailData.duration_minutes} menit` : null} />
              <DetailField label="Status" value={detailData.status} />
              <DetailField label="Layanan" value={detailData.service?.name} />
              <DetailField label="Terapis" value={detailData.therapist?.name} />
              <DetailField label="No HP" value={detailData.patients?.phone || detailData.guest_phone} />
              <DetailField label="Keluhan" value={detailData.guest_complaint} full />
              <DetailField label="Catatan" value={detailData.notes} full />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => goTo(`/${role}/appointments`)}>Buka Booking Calendar</Button>
            </DialogFooter>
          </>
        ) : detail?.type === 'package' ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <PackageIcon className="w-5 h-5 text-app-accent" /> {detailData.package_name}
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
              <DetailField label="Pasien" value={detailData.patients?.full_name} full />
              <DetailField label="Sesi Terpakai" value={`${detailData.sessions_used ?? 0}/${detailData.total_sessions ?? 0}`} />
              <DetailField label="Sisa Sesi" value={detailData.sessions_remaining} />
              <DetailField label="Status" value={detailData.status} />
              <DetailField label="Mulai" value={detailData.start_date ? formatShortDate(detailData.start_date) : null} />
              <DetailField label="Berakhir" value={detailData.end_date ? formatShortDate(detailData.end_date) : null} />
              <DetailField label="Metode Bayar" value={detailData.payment_method} />
              <DetailField label="Nominal" value={formatCurrency(detailData.nominal)} />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => goTo(`/${role}/package-recaps`)}>Lihat Rekap Paket</Button>
            </DialogFooter>
          </>
        ) : detail?.type === 'medicalRecord' ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileTextIcon className="w-5 h-5 text-app-accent" /> {detailData.patients?.full_name || 'Pasien'}
              </DialogTitle>
            </DialogHeader>
            <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
              <DetailField label="Tanggal" value={formatShortDate(detailData.daily_recap?.recap_date || detailData.created_at)} />
              <DetailField label="Terapis" value={detailData.therapist_name} />
              <DetailField label="Subjective" value={detailData.subjective} full />
              <DetailField label="Objective" value={detailData.objective} full />
              <DetailField label="Assessment" value={detailData.assessment} full />
              <DetailField label="Plan" value={detailData.plan} full />
              <DetailField label="Catatan Tambahan" value={detailData.treatment_notes} full />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => goTo(`/${role}/medical-records`)}>Lihat Semua Medical Record</Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
    </>
  );
};

const DetailField = ({ label, value, full }) => (
  <div className={cn('flex flex-col min-w-0', full && 'col-span-2')}>
    <span className="text-xs text-app-muted">{label}</span>
    <span className="font-medium text-app-ink break-words">{value || '-'}</span>
  </div>
);

export default DashboardTopbar;
