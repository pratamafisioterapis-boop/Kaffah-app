import React, { useState, useEffect, useRef } from 'react';
import { useCalendarAutoRefresh } from '@/hooks/useCalendarAutoRefresh';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertTriangle,
  ClipboardList,
  Phone,
  CalendarRange
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { format, addDays, isValid } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import WorkloadHint from '@/components/admin/WorkloadHint';

import {
  getActivePhysiotherapists,
  getAppointments,
  getPhysiotherapistByUserId,
  getAvailableSlots,
  updateAppointment,
  getPatientByPhone,
  getClinicTherapistsSoapLockStatus
} from '@/lib/api';

import TherapistCard from './booking/TherapistCard';
import SlotBookingForm from './booking/SlotBookingForm';
import SlotHoldForm from '@/components/admin/booking/SlotHoldForm';
import ManualBookingForm from './booking/ManualBookingForm';
import BookedSlotDetailModal from './booking/BookedSlotDetailModal';
import ScheduleTemplateModal from './booking/ScheduleTemplateModal';
import { useAppointmentDrag } from './booking/useAppointmentDrag';
import {
  DragGhost,
  DayDropStrip,
  RescheduleConfirmDialog,
  RescheduleSlotPickerDialog
} from './booking/RescheduleDragUI';
import WeeklyScheduleView from '@/components/owner/WeeklyScheduleView';

const AdminAppointmentBooking = () => {
  const { user, userDetails } = useAuth();
  const { toast } = useToast();

  const [date, setDate] = useState(() => {
  const saved = localStorage.getItem('appointment_date');
  return saved ? new Date(saved) : new Date();
});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [therapists, setTherapists] = useState([]);
  const [therapistLeaveStatus, setTherapistLeaveStatus] = useState({});
  const [therapistLeaveReason, setTherapistLeaveReason] = useState({});
  const [therapistReplacement, setTherapistReplacement] = useState({});
  const [therapistSwapPartner, setTherapistSwapPartner] = useState({});
  const [therapistPartialLeave, setTherapistPartialLeave] = useState({});
  const [soapStatusByTherapist, setSoapStatusByTherapist] = useState({});
  const [schedulesMap, setSchedulesMap] = useState({});
  const [appointments, setAppointments] = useState([]);
  const fetchSeqRef = useRef(0);
  const [activeModal, setActiveModal] = useState(null);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
const [patientHistory, setPatientHistory] = useState([]);
  const [isWatzapEnabled, setIsWatzapEnabled] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [viewMode, setViewMode] = useState('day'); // 'day' | 'week'
  const [weekRefreshKey, setWeekRefreshKey] = useState(0);
  const [holds, setHolds] = useState([]); // jadwal tahan (hold) aktif untuk tanggal yang dibuka
const formattedDateFull = date
  ? format(date, "EEEE, dd MMMM yyyy", { locale: idLocale })
  : '';
  useEffect(() => {

  loadInitialData();

  const fetchWASettings = async () => {
    if (!userDetails?.clinic_id) return;

    const { data } = await supabase
      .from('wa_settings')
      .select('enabled')
      .eq('clinic_id', userDetails.clinic_id)
      .maybeSingle();

    if (data) {
      setIsWatzapEnabled(data.enabled);
    }
  };

  fetchWASettings();

}, [user, userDetails]);

  useEffect(() => {
  if (date) {
    localStorage.setItem('appointment_date', date.toISOString());
  }
}, [date]);

  useEffect(() => {
    if (therapists.length > 0) {
      fetchDayData(date);
    }
  }, [date, therapists]);

  useEffect(() => {
    if (therapists.length > 0) {
      loadSoapStatus();
    }
  }, [therapists]);

  const loadSoapStatus = async () => {
    const { data } = await getClinicTherapistsSoapLockStatus();
    if (Array.isArray(data)) {
      const map = {};
      data.forEach(s => { map[s.therapist_id] = s; });
      setSoapStatusByTherapist(map);
    }
  };

  // Realtime + refresh saat tab aktif lagi + polling cadangan (lihat hook).
  // Ref dipakai agar callback selalu membaca tanggal & terapis terbaru.
  const dateRef = useRef(date);
  dateRef.current = date;
  const therapistsRef = useRef(therapists);
  therapistsRef.current = therapists;
  useCalendarAutoRefresh(() => {
    if (therapistsRef.current.length > 0) fetchDayData(dateRef.current);
  });

  // SOAP lock berbasis umur bisa berubah murni karena waktu berjalan (tanpa ada
  // write ke appointments/therapist_time_off), jadi realtime subscription di atas
  // tidak menangkapnya. Poll berkala supaya kartu terapis (badge terkunci & slot
  // kosong) tetap akurat walau tab dibiarkan terbuka melewati ambang batas umur.
  useEffect(() => {
    if (therapists.length === 0) return;

    const intervalId = setInterval(() => {
      fetchDayData(date);
      loadSoapStatus();
    }, 3 * 60 * 1000);

    return () => clearInterval(intervalId);
  }, [date, therapists]);

  const loadInitialData = async () => {
    setLoading(true);
    setError(null);

    try {
      if (userDetails?.role === 'therapist' || userDetails?.role === 'physiotherapist') {
        const { data } = await getPhysiotherapistByUserId(user.id);
        setTherapists(data ? [data] : []);
      } else {
        const { data } = await getActivePhysiotherapists();
        setTherapists(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      setError("Gagal memuat data fisioterapis.");
    }

    setLoading(false);
  };

  const fetchDayData = async (selectedDate) => {
    if (!selectedDate || !isValid(selectedDate)) return;

    setError(null);

    // Realtime event, polling, dan handleSuccess bisa memicu beberapa fetch
    // bersamaan. Hanya hasil fetch terbaru yang boleh dipakai, kalau tidak
    // booking baru bisa tampil sementara slot kosongnya masih data lama.
    const seq = ++fetchSeqRef.current;

    try {
      const dateStr = format(selectedDate, 'yyyy-MM-dd');

      const { data: apps } = await getAppointments({
        startDate: `${dateStr}T00:00:00`,
        endDate: `${dateStr}T23:59:59`
      });

      const rawApps = Array.isArray(apps) ? apps : [];

      // Pasien baru = booking belum terhubung ke patient_id (belum terdaftar).
      // Pasien lama = sudah punya patient_id.
      const mappedApps = rawApps.map(a => ({
        ...a,
        is_new_patient: !a.patient_id
      }));

      const { data: slots } = await getAvailableSlots(dateStr);

      const newSchedulesMap = {};
      const statusMap = {};

      therapists.forEach(t => {
        statusMap[t.id] = 'tidak_ada_jadwal';
        newSchedulesMap[t.id] = [];
      });

      // Satu terapis bisa punya slot dengan status campuran di hari yang sama
      // (mis. sebagian 'terisi' karena sudah dibooking, sisanya 'terkunci' karena
      // SOAP menunggak). Rangking eksplisit ini memastikan status yang paling
      // relevan buat admin (terkunci lebih penting daripada terisi) yang menang,
      // bukan sekadar status slot terakhir yang diproses.
      const STATUS_RANK = { aktif: 3, terkunci: 2, terisi: 1 };

      if (Array.isArray(slots)) {
        slots.forEach(s => {
          if (!s.therapist_id) return;

          if (s.status) {
            const currentRank = STATUS_RANK[statusMap[s.therapist_id]] ?? -1;
            const newRank = STATUS_RANK[s.status] ?? 0;
            if (newRank >= currentRank) {
              statusMap[s.therapist_id] = s.status;
            }
          }

          const slotObj = {
            id: `${s.therapist_id}_${s.slot_start}`,
            slot_start_time: s.slot_start,
            slot_end_time: s.slot_end,
            duration_minutes: s.duration_minutes || 60,
            status: s.status
          };

          if (!newSchedulesMap[s.therapist_id]) {
            newSchedulesMap[s.therapist_id] = [];
          }
          newSchedulesMap[s.therapist_id].push(slotObj);
        });
        Object.keys(newSchedulesMap).forEach((therapistId) => {
  newSchedulesMap[therapistId].sort((a, b) =>
    a.slot_start_time.localeCompare(b.slot_start_time)
  );
});
      }

      // Cek langsung therapist_time_off agar hari tanpa slot (libur mingguan/cuti)
      // tetap terdeteksi dan badge-nya tampil di kartu terapis.
      const reasonMap = {};
      const replacementMap = {};
      const partialMap = {};
      const { data: timeOffRows } = await supabase
        .from('therapist_time_off')
        .select('therapist_id, reason, leave_type, start_time, end_time')
        .lte('start_date', dateStr)
        .gte('end_date', dateStr);

      // Jadwal pengganti izin yang slotnya belum dibuat (slot baru digenerate 30 hari ke depan)
      // tetap harus terbaca sebagai hari pengganti, bukan libur.
      const { data: extraShiftRows } = await supabase
        .from('therapist_extra_shifts')
        .select('therapist_id')
        .eq('shift_date', dateStr);
      const hasExtraShift = new Set((extraShiftRows || []).map(r => r.therapist_id));

      // Tukar jadwal Minggu yang disetujui: tiap terapis ditandai dengan nama rekan tukarnya.
      const swapPartnerMap = {};
      const { data: swapRows } = await supabase
        .from('therapist_sunday_swap_requests')
        .select('therapist_id, therapist_name, substitute_id, substitute_name')
        .eq('swap_date', dateStr)
        .eq('status', 'approved');
      (swapRows || []).forEach(r => {
        swapPartnerMap[r.therapist_id] = r.substitute_name;
        swapPartnerMap[r.substitute_id] = r.therapist_name;
      });

      (timeOffRows || []).forEach(row => {
        // Izin parsial (jam tertentu): hanya slot di jam itu yang ditutup (sudah
        // berstatus 'cuti' dari RPC dan tidak ditampilkan sebagai slot kosong).
        // Terapis tetap aktif di jam lainnya, jadi jangan tandai seharian cuti.
        if (row.start_time && row.end_time) {
          if (!partialMap[row.therapist_id]) partialMap[row.therapist_id] = [];
          partialMap[row.therapist_id].push({
            start: String(row.start_time).slice(0, 5),
            end: String(row.end_time).slice(0, 5),
            label: (row.reason || '').split(' - ')[0].trim() || 'Izin'
          });
          return;
        }
        // Kategori disimpan sebagai "<Kategori> - <catatan>" (lihat TherapistTimeOffForm).
        // Ambil kategorinya saja — jangan cari kata "cuti" di seluruh string,
        // karena kategori yang valid adalah Cuti/Sakit/Libur/Training/Izin Pribadi/Lainnya
        // dan catatan bebas bisa memuat kata apa saja, termasuk "cuti" secara kebetulan.
        const category = (row.reason || '').split(' - ')[0].trim().toLowerCase();
        const label = category.includes('sakit') ? 'Sakit'
          : category.includes('training') ? 'Training'
          : category.includes('cuti') ? 'Cuti'
          : category.includes('izin') ? 'Izin Pribadi'
          : category.includes('libur') ? 'Libur'
          : category.includes('organisasi') ? 'Kegiatan Organisasi'
          : category === 'event' ? 'Event'
          : (row.reason || '').split(' - ')[0].trim() || 'Lainnya';
        // Libur mingguan tidak menutup hari itu bila terapis punya slot aktif dari jadwal pengganti.
        if (row.leave_type === 'weekly_off' && (['aktif', 'terisi', 'terkunci'].includes(statusMap[row.therapist_id]) || hasExtraShift.has(row.therapist_id))) {
          replacementMap[row.therapist_id] = true;
          return;
        }
        statusMap[row.therapist_id] = 'cuti';
        reasonMap[row.therapist_id] = label;
      });

      // Jadwal tahan aktif pada hari ini (WITA). Hanya admin/owner yang bisa membacanya (RLS).
      const { data: holdRows } = await supabase
        .from('slot_holds')
        .select('id, therapist_id, patient_name, patient_phone, hold_start, duration_minutes, hold_mode, expires_at')
        .eq('status', 'active')
        .gt('expires_at', new Date().toISOString())
        .gte('hold_start', `${dateStr}T00:00:00+08:00`)
        .lt('hold_start', `${dateStr}T23:59:59+08:00`);

      if (seq !== fetchSeqRef.current) return;

      setAppointments(mappedApps);
      setHolds(holdRows || []);
      setSchedulesMap(newSchedulesMap);
      setTherapistLeaveStatus(statusMap);
      setTherapistLeaveReason(reasonMap);
      setTherapistReplacement(replacementMap);
      setTherapistSwapPartner(swapPartnerMap);
      setTherapistPartialLeave(partialMap);

    } catch (err) {
      setError("Gagal memuat jadwal.");
      toast({
        variant: "destructive",
        title: "Gagal Memuat Data",
        description: err.message
      });
    }

    setLoading(false);
  };

  const closeModal = () => setActiveModal(null);

  // ---- Drag & drop reschedule ----
  const [pendingMove, setPendingMove] = useState(null); // { app, to: { dateKey, therapistId, time } }
  const [slotPicker, setSlotPicker] = useState(null); // { app, dateKey }
  const [movingSaving, setMovingSaving] = useState(false);

  const requestMove = (app, to) => {
    const sameSlot =
      format(new Date(app.appointment_date), 'yyyy-MM-dd') === to.dateKey &&
      app.therapist_id === to.therapistId &&
      format(new Date(app.appointment_date), 'HH:mm') === to.time;
    if (sameSlot) return;
    setSlotPicker(null);
    setPendingMove({ app, to });
  };

  const { dragApp, onAppointmentPointerDown, setGhostNode } = useAppointmentDrag({
    enabled: viewMode === 'day' && !activeModal && !pendingMove && !slotPicker && !showHistoryModal,
    onDropOnSlot: (app, slot) =>
      requestMove(app, {
        dateKey: format(dateRef.current, 'yyyy-MM-dd'),
        therapistId: slot.therapistId,
        time: slot.time
      }),
    onDropOnDay: (app, dateKey) => setSlotPicker({ app, dateKey })
  });

  const confirmMove = async () => {
    if (!pendingMove) return;
    const { app, to } = pendingMove;
    setMovingSaving(true);
    try {
      // Slot bisa terambil orang lain sejak kartu dilepas; cek ulang sebelum menyimpan.
      const { data: slots } = await getAvailableSlots(to.dateKey, to.therapistId);
      const stillFree = (Array.isArray(slots) ? slots : []).some(
        (s) => s.status === 'aktif' && String(s.slot_start).slice(0, 5) === to.time
      );
      if (!stillFree) {
        toast({
          variant: 'destructive',
          title: 'Slot sudah tidak tersedia',
          description: 'Slot tujuan baru saja terisi atau ditutup. Pilih slot lain.'
        });
        setPendingMove(null);
        fetchDayData(dateRef.current);
        return;
      }

      const { error: updateError } = await updateAppointment(app.id, {
        appointment_date: new Date(`${to.dateKey}T${to.time}`).toISOString(),
        therapist_id: to.therapistId,
        status: 'rescheduled',
        action_by: user?.id,
        action_by_name: userDetails?.full_name,
        action_by_role: userDetails?.role
      });
      if (updateError) throw updateError;

      toast({ title: 'Berhasil reschedule', description: 'Appointment dipindahkan.' });
      setPendingMove(null);

      if (to.dateKey !== format(dateRef.current, 'yyyy-MM-dd')) {
        const [y, m, d] = to.dateKey.split('-').map(Number);
        setDate(new Date(y, m - 1, d)); // pindah ke hari tujuan agar hasilnya langsung terlihat
        setWeekRefreshKey((k) => k + 1);
      } else {
        handleSuccess();
      }
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal reschedule', description: err?.message });
    } finally {
      setMovingSaving(false);
    }
  };

  const handleSuccess = () => {
    setTimeout(() => fetchDayData(date), 200);
    setWeekRefreshKey((k) => k + 1);
  };
const handleHoldRelease = async (hold) => {
    const { error } = await supabase.rpc('slot_hold_release', { p_hold_id: hold.id });
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal melepas jadwal tahan', description: error.message });
      return;
    }
    toast({ title: 'Jadwal tahan dilepas', description: `${hold.patient_name} · slot kembali kosong.` });
    handleSuccess();
  };
const handleViewHistory = async (patientId, guestName, guestPhone) => {

  let resolvedPatientId = patientId;

  // Booking guest yang belum ter-link ke patient_id — coba cocokkan lewat
  // nomor telepon ke pasien terdaftar yang sudah ada sebelum menyerah.
  if (!resolvedPatientId && guestPhone) {
    const { data: matchedPatient } = await getPatientByPhone(guestPhone);
    resolvedPatientId = matchedPatient?.id || null;
  }

  if (!resolvedPatientId) {
    toast({
      variant: "destructive",
      title: "Patient tidak ditemukan"
    });
    return;
  }
  // Beberapa appointment awalnya booking guest lalu baru ter-link ke pasien
  // terdaftar di sisi daily_recaps saja (appointments.patient_id tetap null).
  // Ambil juga appointment_id dari daily_recaps supaya riwayat tidak bolong.
  const { data: linkedRecaps } = await supabase
    .from('daily_recaps')
    .select('appointment_id')
    .eq('patient_id', resolvedPatientId)
    .not('appointment_id', 'is', null);

  const recapAppointmentIds = [...new Set((linkedRecaps || []).map((r) => r.appointment_id))];

  let query = supabase
    .from('appointments')
    .select(`
      *,
      patient:patients(full_name),
      therapist:physiotherapists(name)
    `)
    .order('appointment_date', { ascending: false });

  query = recapAppointmentIds.length > 0
    ? query.or(`patient_id.eq.${resolvedPatientId},id.in.(${recapAppointmentIds.join(',')})`)
    : query.eq('patient_id', resolvedPatientId);

  const { data, error } = await query;

  if (error) {
    toast({
      variant: "destructive",
      title: "Gagal ambil history"
    });
    return;
  }

  setPatientHistory(data || []);
  setShowHistoryModal(true);
};
  const getModalLeaveStatus = () => {
    if (!activeModal?.data?.therapist?.id) return 'aktif';
    // Slot dari tampilan mingguan sudah difilter hanya yang aktif (bukan cuti/terkunci).
    if (activeModal.date) return 'aktif';
    return therapistLeaveStatus[activeModal.data.therapist.id] || 'aktif';
  };

  return (
    <div className="w-full px-4 md:px-6 xl:px-8 2xl:px-12 space-y-6 pb-12">

      <WorkloadHint />

      {/* HEADER */}
<div data-drag-header className="bg-white rounded-app shadow-sm border border-slate-100 p-4 sm:p-6 sticky top-2 sm:top-4 z-20 overflow-hidden space-y-4">

  {/* TITLE */}
  <div>
    <h1 className="text-2xl font-bold text-slate-800">
      Booking Appointment
    </h1>
    <p className="text-slate-500 text-sm">
      Kelola jadwal dan booking pasien secara real-time
    </p>
  </div>

  {/* View Mode Toggle */}
  <div className="grid grid-cols-2 gap-1 p-1 rounded-app bg-slate-100 sm:inline-grid sm:w-auto">
    {[
      { key: 'day', label: 'Jadwal Harian', icon: CalendarIcon },
      { key: 'week', label: 'Jadwal Mingguan', icon: CalendarRange },
    ].map(({ key, label, icon: Icon }) => (
      <button
        key={key}
        type="button"
        onClick={() => setViewMode(key)}
        className={`flex items-center justify-center gap-2 px-4 py-2 rounded-app-sm text-sm font-semibold transition-[color,background-color,border-color,box-shadow,transform,opacity] ${
          viewMode === key
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-500 hover:text-slate-700'
        }`}
      >
        <Icon className="h-4 w-4" />
        {label}
      </button>
    ))}
  </div>

  {/* Saklar WhatsApp otomatis (Watzap) = wa_settings.enabled */}
  <div className="bg-slate-50 border border-slate-200 rounded-app px-3.5 py-2 space-y-0.5">

  <div className="flex items-center justify-between gap-2">
  <div className="flex items-center gap-2 min-w-0">
    <div className="h-7 w-7 rounded-full bg-green-500 flex items-center justify-center shrink-0">
      <Phone className="h-3.5 w-3.5 text-white" fill="white" />
    </div>
    <p className="text-sm font-bold text-slate-800 leading-tight">WaAuto</p>
  </div>

  <button
    onClick={async () => {

  if (!userDetails?.clinic_id) return;

  // ambil current row KHUSUS klinik ini
  const { data: current } = await supabase
    .from('wa_settings')
    .select('id, enabled')
    .eq('clinic_id', userDetails.clinic_id)
    .maybeSingle();

  let result;

  if (current) {
    const newValue = !current.enabled;
    result = await supabase
      .from('wa_settings')
      .update({
        enabled: newValue,
        updated_at: new Date().toISOString(),
        ...(newValue && {
          last_enabled_at: new Date().toISOString()
        })
      })
      .eq('id', current.id)
      .select('id, enabled')
      .single();
  } else {
    // belum ada row untuk klinik ini -> buat baru
    result = await supabase
      .from('wa_settings')
      .insert({
        clinic_id: userDetails.clinic_id,
        enabled: true,
        last_enabled_at: new Date().toISOString()
      })
      .select('id, enabled')
      .single();
  }

  const { data, error } = result;

  if (!error && data) {

    setIsWatzapEnabled(data.enabled);

    toast({
      title: data.enabled
        ? 'Bablast Aktif'
        : 'Bablast Nonaktif',

      description: data.enabled
        ? 'WhatsApp otomatis diaktifkan'
        : 'WhatsApp otomatis dimatikan'
    });

  }

}}
    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-300 shrink-0 ${
      isWatzapEnabled
        ? 'bg-app-accent'
        : 'bg-gray-300'
    }`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-300 ${
        isWatzapEnabled
          ? 'translate-x-6'
          : 'translate-x-1'
      }`}
    />
  </button>
  </div>
  <p className="text-xs text-slate-500 leading-snug pl-9">Otomatis kirim notifikasi via WhatsApp</p>
  </div>

  {/* Controls Row */}
  <div className={`items-center gap-1.5 w-full min-w-0 ${viewMode === 'day' ? 'flex' : 'hidden'}`}>

    {/* Date Controller */}
    <div className="flex items-center gap-0.5 min-w-0 flex-1 h-9 overflow-hidden bg-slate-50 p-0.5 rounded-app-sm border border-slate-200">

  {/* tombol kiri */}
  <Button
    variant="ghost"
    size="icon"
    className="h-7 w-7 shrink-0"
    onClick={() => setDate(addDays(date, -1))}
  >
    <ChevronLeft className="w-4 h-4" />
  </Button>

  {/* tanggal */}
  <Popover>
    <PopoverTrigger asChild>
      <Button
        variant="ghost"
        className="flex-1 min-w-0 justify-center text-center px-1 overflow-hidden"
      >
        <CalendarIcon className="mr-1 h-3.5 w-3.5 shrink-0 text-slate-500 hidden sm:block" />

        <span className="text-[10px] sm:text-sm font-semibold tracking-tight break-words sm:truncate text-slate-700">
  {formattedDateFull}
</span>
      </Button>
    </PopoverTrigger>

    <PopoverContent className="w-auto p-0" align="end">
      <Calendar
        mode="single"
        selected={date}
        onSelect={(d) => d && setDate(d)}
        initialFocus
      />
    </PopoverContent>
  </Popover>

  {/* tombol kanan */}
  <Button
    variant="ghost"
    size="icon"
    className="h-7 w-7 shrink-0"
    onClick={() => setDate(addDays(date, 1))}
  >
    <ChevronRight className="w-4 h-4" />
  </Button>

</div>

    {/* Tombol Template Jadwal */}
    <Button
      variant="outline"
      size="icon"
      className="h-9 w-9 shrink-0 bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
      onClick={() => setShowTemplateModal(true)}
      title="Copy Template Jadwal Tersedia"
    >
      <ClipboardList className="h-4 w-4" />
    </Button>
  </div>

  {/* Strip hari: muncul hanya saat kartu appointment sedang diseret */}
  {dragApp && viewMode === 'day' && (
    <DayDropStrip originDate={dragApp.appointment_date} viewDate={date} />
  )}
</div>

      {/* ERROR */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-app flex items-center gap-3">
          <AlertTriangle className="w-5 h-5" />
          <p className="text-sm">{error}</p>
        </div>
      )}

      {/* CONTENT */}
      {viewMode === 'week' ? (
        !loading && (
          <WeeklyScheduleView
            therapists={therapists}
            date={date}
            onDateChange={setDate}
            onOpenDay={(d) => { setDate(d); setViewMode('day'); }}
            refreshKey={weekRefreshKey}
            onSlotClick={(slot, t, slotDate) =>
              setActiveModal({ type: 'slot', data: { slot, therapist: t }, date: slotDate })
            }
            onAppointmentClick={(app) => setActiveModal({ type: 'detail', data: app })}
          />
        )
      ) : loading ? (
        <div className="flex flex-col items-center justify-center h-64 gap-4 bg-white rounded-app-lg border shadow-sm">
          <Loader2 className="w-10 h-10 animate-spin text-app-accent" />
          <p className="text-slate-500">Memuat jadwal...</p>
        </div>
      ) : (
          <div className="grid grid-cols-1 sm:grid-cols-1 md:grid-cols-2 xl:grid-cols-2 2xl:grid-cols-3 gap-6">
          {[...therapists]
  .sort((a, b) => {
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const todayStr = format(now, 'yyyy-MM-dd');
    const selectedStr = format(date, 'yyyy-MM-dd');
    const isToday = selectedStr === todayStr;

    const getSortKey = (therapist) => {
      const slots = schedulesMap[therapist.id] || [];
      const leaveStatus = therapistLeaveStatus[therapist.id] || 'aktif';

      // Group 3: Tidak ada jadwal / cuti / non_active
      if (
        slots.length === 0 ||
        ['tidak_ada_jadwal', 'cuti', 'non_active', 'terkunci'].includes(leaveStatus)
      ) {
        return { group: 3, time: '99:99' };
      }

      // Group 2: Full booked (semua slot terisi)
      const allFull = slots.every(s => s.status === 'terisi');
      if (allFull) {
        return { group: 2, time: '99:99' };
      }

      // Ambil slot aktif paling awal
      const aktifSlots = slots.filter(s => s.status === 'aktif' || !s.status);
      const sorted = [...aktifSlots].sort((x, y) =>
        (x.slot_start_time || '').localeCompare(y.slot_start_time || '')
      );
      const firstSlot = sorted[0]?.slot_start_time || '99:99';

      // Group 1: Hari ini dan jam slot sudah lewat
      if (isToday && firstSlot < currentTime) {
        return { group: 1, time: firstSlot };
      }

      // Group 0: Slot masih akan datang / bukan hari ini
      return { group: 0, time: firstSlot };
    };

    const keyA = getSortKey(a);
    const keyB = getSortKey(b);

    if (keyA.group !== keyB.group) return keyA.group - keyB.group;
    return keyA.time.localeCompare(keyB.time);
  })
  .map((therapist) => {
            const slots = schedulesMap[therapist.id] || [];
            const therapistApps = appointments
  .filter(a => a.therapist_id === therapist.id)
  .filter(a => {
    // tetap tampilkan semua termasuk cancelled
    return true;
  });
            const leaveStatus = therapistLeaveStatus[therapist.id] || 'aktif';

            return (
              <TherapistCard
                key={therapist.id}
                therapist={therapist}
                scheduleSlots={slots}
                appointments={therapistApps}
                date={date}
                leaveStatus={leaveStatus}
                leaveReason={therapistLeaveReason[therapist.id]}
                replacement={!!therapistReplacement[therapist.id]}
                swapPartner={therapistSwapPartner[therapist.id] || null}
                partialLeaves={therapistPartialLeave[therapist.id]}
                soapStatus={soapStatusByTherapist[therapist.id]}
                onSlotClick={(slot, t) => setActiveModal({ type: 'slot', data: { slot, therapist: t } })}
                onManualBooking={(t) => setActiveModal({ type: 'manual', data: { therapist: t } })}
                onAppointmentClick={(app) => setActiveModal({ type: 'detail', data: app })}
                holds={holds.filter((h) => h.therapist_id === therapist.id)}
                onHoldRelease={handleHoldRelease}
                onPatientClick={handleViewHistory}
                onAppointmentPointerDown={onAppointmentPointerDown}
                dragActive={!!dragApp}
                dragAppId={dragApp?.id || null}
              />
            );
          })}
        </div>
      )}

      <DragGhost
        app={dragApp}
        therapistName={
          dragApp
            ? dragApp.therapist?.name || therapists.find((t) => t.id === dragApp.therapist_id)?.name || ''
            : ''
        }
        setNode={setGhostNode}
      />

      <RescheduleSlotPickerDialog
        picker={slotPicker}
        therapists={therapists}
        onPick={(app, to) => requestMove(app, to)}
        onClose={() => setSlotPicker(null)}
      />

      <RescheduleConfirmDialog
        pending={pendingMove}
        therapists={therapists}
        saving={movingSaving}
        onConfirm={confirmMove}
        onCancel={() => setPendingMove(null)}
      />

      <Dialog open={!!activeModal} onOpenChange={(open) => !open && closeModal()}>
        <DialogContent className="w-full max-w-xl bg-white p-6 rounded-app-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader className="mb-4">
            <DialogTitle>
              {activeModal?.type === 'slot' && 'Booking Slot'}
              {activeModal?.type === 'hold' && 'Tahan Jadwal'}
              {activeModal?.type === 'manual' && 'Booking Manual'}
              {activeModal?.type === 'detail' && 'Detail Appointment'}
            </DialogTitle>
          </DialogHeader>

          {activeModal?.type === 'slot' && (
            <>
              <div className="mb-4 flex justify-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setActiveModal({ type: 'hold', data: activeModal.data, date: activeModal.date })}
                >
                  Tahan jadwal ini (tanpa booking)
                </Button>
              </div>
              <SlotBookingForm
                slot={activeModal.data.slot}
                therapist={activeModal.data.therapist}
                date={activeModal.date || date}
                leaveStatus={getModalLeaveStatus()}
                onClose={closeModal}
                onSuccess={handleSuccess}
              />
            </>
          )}

          {activeModal?.type === 'hold' && (
            <SlotHoldForm
              slot={activeModal.data.slot}
              therapist={activeModal.data.therapist}
              date={activeModal.date || date}
              onClose={closeModal}
              onSuccess={handleSuccess}
            />
          )}

          {activeModal?.type === 'manual' && (
            <ManualBookingForm
              therapist={activeModal.data.therapist}
              date={date}
              leaveStatus={getModalLeaveStatus()}
              onClose={closeModal}
              onSuccess={handleSuccess}
            />
          )}

          {activeModal?.type === 'detail' && (
            <BookedSlotDetailModal
              appointment={activeModal.data}
              onClose={closeModal}
              onSuccess={handleSuccess}
              onViewHistory={handleViewHistory}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={showHistoryModal}
        onOpenChange={setShowHistoryModal}
      >
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Riwayat Appointment</DialogTitle>
            <DialogDescription>
              History appointment pasien
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 mt-4">
            {patientHistory.length > 0 ? (
              patientHistory
                .sort(
                  (a, b) =>
                    new Date(b.appointment_date) - new Date(a.appointment_date)
                )
                .map((item) => {
                  const isCancelled = item.status?.toLowerCase() === 'cancelled';
                  const isUpcoming =
                    !isCancelled && new Date(item.appointment_date) > new Date();

                  return (
                    <div
                      key={item.id}
                      className={`border rounded-app p-4 ${isCancelled ? 'bg-red-50 border-red-200' : 'bg-slate-50'}`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-semibold text-slate-800">
                            {item.patient?.full_name || item.guest_name || '-'}
                          </p>

                          <p className="text-sm text-slate-500">
                            {item.therapist?.name || '-'}
                          </p>
                        </div>

                        <Badge
                          className={
                            isCancelled
                              ? 'bg-red-100 text-red-700'
                              : isUpcoming
                              ? 'bg-green-100 text-green-700'
                              : 'bg-slate-200 text-slate-700'
                          }
                        >
                          {isCancelled ? 'Cancelled' : isUpcoming ? 'Upcoming' : item.status || '-'}
                        </Badge>
                      </div>

                      <div className="mt-2 text-sm text-slate-600">
                        {item.appointment_date
                          ? format(
                              new Date(item.appointment_date),
                              'EEEE, dd MMMM yyyy HH:mm',
                              { locale: idLocale }
                            )
                          : '-'}
                      </div>

                      {item.notes && (
                        <div className="mt-2 text-sm italic text-slate-500">
                          {item.notes}
                        </div>
                      )}
                    </div>
                  );
                })
            ) : (
              <div className="text-center text-slate-500 py-10">
                Tidak ada history appointment
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ScheduleTemplateModal
        open={showTemplateModal}
        onOpenChange={setShowTemplateModal}
        date={date}
        therapists={therapists}
        schedulesMap={schedulesMap}
        therapistLeaveStatus={therapistLeaveStatus}
      />

    </div>
  );
};

export default AdminAppointmentBooking;