import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Calendar, Loader2, Plus, Search, X, Clock, Play, Square,
  ChevronLeft, ChevronRight, ChevronDown, ArrowUpDown, ArrowUp, ArrowDown, AlertTriangle, BarChart3, CreditCard, Users, CheckCircle2
} from 'lucide-react';
import { getDailyRecaps, getDailyRecapsTotalAmount, getPackagePaymentsTotal, getPhysiotherapists, getCachedClinicId } from '@/lib/api';
import InvoiceStatusButton from '@/components/admin/InvoiceStatusButton';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { 
  getPatients,
  setDailyRecapStartTime,
  setDailyRecapEndTime,
  getAllRecapOptions
} from '@/lib/api';
import { cn, buildRecapOptionsMap, resolveRecapServiceLabel } from '@/lib/utils';
import { 
  formatDateIndonesian, 
  formatTime, 
  getCurrentTimeWithSeconds, 
  displayDateID, 
  parseDateFromDisplay,
  isValidDateFormat
} from '@/lib/dateFormatHelpers';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { useAppointmentState } from '@/contexts/AppointmentStateContext'; 
import { supabase } from '@/lib/customSupabaseClient';
import InvoiceModal from '@/components/admin/InvoiceModal';
import AlkesSalesDialog from '@/components/admin/AlkesSalesDialog';
import { sortRecapsByStatus, sortRecapsKaffah, packageSessionLabel } from '@/lib/dailyRecapHelpers';
import DatePicker from '@/components/DatePicker';
import DailyRecapModal from '@/components/shared/DailyRecapModal';
import DailyRecapDetailModal from '@/components/shared/DailyRecapDetailModal';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { KAFFAH_CLINIC_ID, PRAXIS_CLINIC_ID } from '@/lib/clinicIds';
import PageHero from '@/components/shared/PageHero';
import SendClinaraDialog from '@/components/admin/patients/SendClinaraDialog';
import KirimLaporanDialog from '@/components/admin/KirimLaporanDialog';
import { bacaStatusLaporan } from '@/lib/laporanTerapi/kirim';
import { keadaanLaporan, kunciOke, perluOke } from '@/lib/laporanTerapi/statusKirim';
import { GarisMerah, LaporanStatusButton, PortalStatusButton, SetelahMark, SoapMark, TtvMark } from '@/components/admin/RecapRowMarks';
import { useSoapFirstSettings } from '@/hooks/useSoapFirst';
import { isSoapFirstActiveOn, ttvRequiredFor } from '@/lib/soapFirst';
import { kosongSetelah, MULAI_SETELAH } from '@/lib/setelahTerapi';
import PaidOnNote from '@/components/shared/PaidOnNote';
import { clinicShifted } from '@/lib/clinicTime';

// Pasien yang menerima layanan (bukan pemilik paket) berhak atas tautan portal.
const getPortalPatient = (recap) => recap.actual_patients || recap.patients || null;

// Tanggal WITA (UTC+8) untuk offset hari tertentu dari hari ini, dipakai
// oleh navigasi panah kiri/kanan pada tombol "Hari Ini".
const getMakassarDateForOffset = (offsetDays) => {
  const now = new Date();
  const wita = clinicShifted(now);
  wita.setUTCDate(wita.getUTCDate() + offsetDays);
  return wita;
};

const getMakassarDateStringForOffset = (offsetDays) => {
  const wita = getMakassarDateForOffset(offsetDays);
  return wita.toISOString().split('T')[0];
};

// Label singkat (mis. "Sen, 14 Sep") dari tanggal WITA yang sama dengan yang
// dipakai untuk query/tabel. Dibangun manual dari getter UTC (bukan
// date-fns `format`, yang membaca lewat timezone lokal browser) supaya tidak
// pernah selisih satu hari dengan data yang ditampilkan di tabel.
const WEEKDAY_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const getMakassarDayLabel = (offsetDays) => {
  const wita = getMakassarDateForOffset(offsetDays);
  const weekday = WEEKDAY_SHORT_ID[wita.getUTCDay()];
  const day = String(wita.getUTCDate()).padStart(2, '0');
  const month = MONTH_SHORT_ID[wita.getUTCMonth()];
  return `${weekday}, ${day} ${month}`;
};

const getTherapistName = (recap) => {
  if (recap.therapist_name && recap.therapist_name !== '-') {
    return recap.therapist_name;
  }
  if (recap.therapist?.name) {
    return recap.therapist.name;
  }
  return '-';
};

const renderPatientName = (recap) => {
  const ownerName = recap.patients?.full_name;
  const actualName = recap.actual_patients?.full_name;
  const guestName = recap.guest_name;

  const mainName = actualName || ownerName || guestName || 'Nama tidak tersedia';
  
  const isDifferent = recap.actual_patient_id && recap.patient_id && recap.actual_patient_id !== recap.patient_id;
  
  return (
    <div className="flex flex-col items-center justify-center">
      <span className="font-bold text-slate-900">{mainName}</span>
      {isDifferent && ownerName && (
        <span className="text-sm text-slate-500 font-medium mt-0.5">
          (Paket: {ownerName})
        </span>
      )}
    </div>
  );
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const formatShortDate = (d) => {
  const m = String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${Number(m[3])} ${MONTHS_SHORT[Number(m[2]) - 1]} ${m[1]}` : formatDateIndonesian(d);
};

const DailyRecap = ({ hideControls = false, showPaymentFilter = false }) => {
  const location = useLocation();
  const { toast } = useToast();
  const { clinicName, userDetails } = useAuth();
  // Tombol portal Clinara di rekap harian hanya untuk klinik Kaffah.
  const isPraxis = userDetails?.clinic_id === PRAXIS_CLINIC_ID;
  const portalButtonEnabled = userDetails?.clinic_id === KAFFAH_CLINIC_ID;
  const [alkesOpen, setAlkesOpen] = useState(false);
  const [alkesEnabled, setAlkesEnabled] = useState(false);
  const isMounted = useRef(true);
  const isPWA = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const { lastSyncTime } = useAppointmentState(); 
  
  // Penjualan alkes hanya untuk klinik dengan template invoice kwitansi (Praxis).
  useEffect(() => {
    if (!userDetails?.clinic_id) { setAlkesEnabled(false); return; }
    let cancelled = false;
    supabase.from('clinics').select('invoice_template').eq('id', userDetails.clinic_id).maybeSingle()
      .then(({ data }) => { if (!cancelled) setAlkesEnabled(data?.invoice_template === 'kwitansi'); });
    return () => { cancelled = true; };
  }, [userDetails?.clinic_id]);

  const [recaps, setRecaps] = useState([]);
  const [activeFilter, setActiveFilter] = useState(() => {
    // Default ke "Hari Ini" bila tidak ada rentang multi-hari tersimpan.
    try {
      const saved = JSON.parse(localStorage.getItem("admin_daily_recap_date_range") || 'null');
      if (saved?.startDate && saved?.endDate && saved.startDate !== saved.endDate) return null;
    } catch (e) { }
    return 'today';
  });
  const [todayOffset, setTodayOffset] = useState(0);
  const [selectedTherapist, setSelectedTherapist] = useState('');
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('');
  const [paymentMethodOptions, setPaymentMethodOptions] = useState([]);
  const [totalAmount, setTotalAmount] = useState(0);
  // Pembayaran paket di awal (Praxis) dalam periode: uang masuk tanpa baris rekap.
  const [pkgPaymentsTotal, setPkgPaymentsTotal] = useState(0);
  const therapistOptions = useMemo(() => {
  const map = new Map();

  recaps.forEach(r => {
    if (r.therapist_id && r.display_therapist_name) {
      map.set(r.therapist_id, r.display_therapist_name);
    }
  });

  return Array.from(map.entries()).map(([id, name]) => ({
    id,
    name
  }));
}, [recaps]);
  const [therapists, setTherapists] = useState([]);
  // Cache for options (diagnosa, service_type, etc.)
  const [optionsMap, setOptionsMap] = useState({});

  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: null, direction: null });

  const [showStartCalendar, setShowStartCalendar] = useState(false);
  const [showEndCalendar, setShowEndCalendar] = useState(false);

  const [dateRange, setDateRange] = useState(() => {
    const now = new Date();

    // Pakai timezone Makassar (WITA = UTC+8)
    const todayMakassar = clinicShifted(now)
      .toISOString()
      .split('T')[0];

    const defaultRange = {
      start: todayMakassar,
      end: todayMakassar
    };

    try {
      const saved = localStorage.getItem("admin_daily_recap_date_range");
      if (saved) {
        const parsed = JSON.parse(saved);
        // Rentang satu hari (mis. "Hari Ini" kemarin) tidak dipulihkan, supaya
        // saat dibuka di hari berikutnya tampilan tidak tertinggal di tanggal lama.
        if (parsed.startDate && parsed.endDate && parsed.startDate !== parsed.endDate) {
          return {
            start: parsed.startDate,
            end: parsed.endDate
          };
        }
      }
    } catch (e) { }

    return defaultRange;
  });

  const [dateRangeDisplay, setDateRangeDisplay] = useState({
    start: displayDateID(dateRange.start),
    end: displayDateID(dateRange.end)
  });

  const [dateErrors, setDateErrors] = useState({ start: '', end: '' });
  const [queryDateRange, setQueryDateRange] = useState(dateRange);

  const [limit, setLimit] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);

  const [loadingRecaps, setLoadingRecaps] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [selectedRecap, setSelectedRecap] = useState(null);
  const [invoiceModalOpen, setInvoiceModalOpen] = useState(false);
const [selectedInvoiceData, setSelectedInvoiceData] = useState(null);
  const [portalPatient, setPortalPatient] = useState(null);
  // patient_id -> waktu tautan portal terakhir dikirim (hanya tautan yang masih hidup)
  const [portalSentMap, setPortalSentMap] = useState({});
  const { settings: soapFirstSettings } = useSoapFirstSettings();
  const [modalMode, setModalMode] = useState('add');
useEffect(() => {
  fetchRecaps();
}, [location.pathname]);
  useEffect(() => { isMounted.current = true; return () => { isMounted.current = false; }; }, []);
  useEffect(() => {
    const channel = supabase
      .channel('admin_daily_recaps_invoice_status')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'daily_recaps' },
        (payload) => {
          setRecaps(prev =>
            prev.map(r =>
              r.id === payload.new.id
                ? { ...r, invoice_wa_status: payload.new.invoice_wa_status, invoice_wa_sent_at: payload.new.invoice_wa_sent_at }
                : r
            )
          );
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);
  useEffect(() => {
  const fetchTherapists = async () => {
    const { data, error } = await getPhysiotherapists();
    if (data && !error) {
      setTherapists(data);
    }
  };

  fetchTherapists();
}, []);
  
  // 1. Fetch Options on Mount
  useEffect(() => {
    const fetchOptions = async () => {
      const { data, error } = await getAllRecapOptions();
      if (data && !error) {
        const mapping = buildRecapOptionsMap(data);
        setOptionsMap(mapping);
      }
    };
    // Re-fetch whenever data syncs (e.g. a new diagnosis/service option was
    // added elsewhere after this page mounted) so labels never fall back to
    // showing the raw option UUID.
    fetchOptions();
  }, [lastSyncTime]);

  useEffect(() => {
    if (!showPaymentFilter) return;
    const fetchPaymentMethods = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;
      const userRow = { clinic_id: await getCachedClinicId(userId) };

      const { data } = await supabase
        .from('operational_options')
        .select('id, label')
        .eq('category', 'payment_method')
        .eq('clinic_id', userRow?.clinic_id)
        .eq('is_active', true);
      setPaymentMethodOptions(data || []);
    };
    fetchPaymentMethods();
  }, [showPaymentFilter]);

  useEffect(() => {
    if (!showPaymentFilter) return;
    const fetchTotal = async () => {
      if (!queryDateRange.start || !queryDateRange.end) return;
      const { data } = await getDailyRecapsTotalAmount({
        startDate: queryDateRange.start,
        endDate: queryDateRange.end,
        search: debouncedSearch,
        therapistId: selectedTherapist || null,
        paymentMethod: selectedPaymentMethod || null,
      });
      // Pembayaran paket tidak punya terapis/nama di rekap: ikut dihitung hanya bila filter terapis & cari kosong.
      const pkgTotal = (selectedTherapist || debouncedSearch.trim())
        ? 0
        : await getPackagePaymentsTotal({
            startDate: queryDateRange.start,
            endDate: queryDateRange.end,
            paymentMethod: selectedPaymentMethod || null,
          });
      if (isMounted.current) {
        setTotalAmount(data || 0);
        setPkgPaymentsTotal(pkgTotal || 0);
      }
    };
    fetchTotal();
  }, [showPaymentFilter, queryDateRange, debouncedSearch, selectedTherapist, selectedPaymentMethod]);

  useEffect(() => { setCurrentPage(1); if (queryDateRange?.start && queryDateRange?.end) { localStorage.setItem(
  "admin_daily_recap_date_range",
  JSON.stringify({
    startDate: queryDateRange.start,
    endDate: queryDateRange.end
  })
); } }, [queryDateRange]);
  useEffect(() => { const timer = setTimeout(() => { setDebouncedSearch(searchTerm); setCurrentPage(1); }, 500); return () => clearTimeout(timer); }, [searchTerm]);
  
  useEffect(() => {
    if (dateRange.start && dateRange.end && !dateErrors.start && !dateErrors.end) {
      setQueryDateRange(dateRange);
      setCurrentPage(1);
    }
  }, [dateRange, dateErrors]);

  useEffect(() => { 
  fetchRecaps(); 
}, [
  queryDateRange, 
  currentPage, 
  limit, 
  debouncedSearch, 
  sortConfig, 
  lastSyncTime, 
  selectedTherapist,
  selectedPaymentMethod
]);
  useEffect(() => {
  const interval = setInterval(() => {
    const now = new Date();

    const todayMakassar = clinicShifted(now)
      .toISOString()
      .split('T')[0];

    // 🔥 HANYA RESET kalau filter = today DAN tidak sedang geser hari (offset 0),
    // terlepas dari localStorage
    if (activeFilter === 'today' && todayOffset === 0) {
      if (
        dateRange.start !== todayMakassar ||
        dateRange.end !== todayMakassar
      ) {
        setDateRange({
          start: todayMakassar,
          end: todayMakassar
        });
      }
    }
  }, 60000);

  return () => clearInterval(interval);
}, [activeFilter, dateRange, todayOffset]);
  const fetchRecaps = useCallback(async () => {
    if (!queryDateRange.start || !queryDateRange.end) return;
    setLoadingRecaps(true);

    try {
      const { data, count, error } = await getDailyRecaps({
  startDate: queryDateRange.start,
  endDate: queryDateRange.end,
  search: debouncedSearch,
  therapistId: selectedTherapist || null, // 🔥 TAMBAH INI
  paymentMethod: showPaymentFilter ? (selectedPaymentMethod || null) : null,
  limit,
  offset: (currentPage - 1) * limit,
  sort: sortConfig
});
      if (error) throw error;

      if (isMounted.current) {
        const safeData = data || [];
        const formatted = safeData.map(r => ({
          ...r,
           start_time: r.start_time,
end_time: r.end_time,
          date: r.recap_date,
          display_therapist_name: getTherapistName(r),
        package_type: r.package_type,
        amount_original: r.amount_original ?? (
    r.discount_type === 'percentage'
      ? Math.round(r.amount / (1 - (r.discount_value || 0) / 100))
      : r.discount_type === 'nominal'
      ? r.amount + (r.discount_value || 0)
      : r.amount
  )
}));
        const defaultSort = userDetails?.clinic_id === KAFFAH_CLINIC_ID ? sortRecapsKaffah : sortRecapsByStatus;
        setRecaps(sortConfig.key ? formatted : defaultSort(formatted));
        setTotalRecords(count || 0);
        setTotalPages(Math.ceil((count || 0) / limit) || 1);
      }
    } catch (err) { 
      console.error("❌ Error fetching recaps:", err);
      toast({ variant: "destructive", title: "Gagal", description: "Gagal memuat data." });
    } finally { 
      if (isMounted.current) setLoadingRecaps(false); 
    }
  }, [queryDateRange, currentPage, limit, debouncedSearch, sortConfig, toast, selectedTherapist, selectedPaymentMethod, userDetails?.clinic_id]);

  const loadPortalSent = useCallback(async (recapList) => {
    const ids = [...new Set((recapList || []).map((r) => getPortalPatient(r)?.id).filter(Boolean))];
    if (ids.length === 0) { setPortalSentMap({}); return; }
    const { data, error } = await supabase
      .from('patient_portal_links')
      .select('patient_id, sent_at, last_opened_at')
      .in('patient_id', ids)
      .neq('status', 'revoked')
      .or('sent_at.not.is.null,last_opened_at.not.is.null'); // dibuka lewat barcode terapis = sudah sampai ke pasien
    if (error || !isMounted.current) return; // fitur portal belum aktif: semua tampil "belum dikirim"
    setPortalSentMap(Object.fromEntries((data || []).map((l) => [l.patient_id, l.sent_at || l.last_opened_at])));
  }, []);

  useEffect(() => { loadPortalSent(recaps); }, [recaps, loadPortalSent]);

  // TTV: tandai recap yang sudah punya tanda vital (tabel recap_vital_signs, satu baris per recap).
  const [vitalsFilledMap, setVitalsFilledMap] = useState({});
  const loadVitalsFilled = useCallback(async (recapList) => {
    const ids = (recapList || []).map((r) => r.id).filter(Boolean);
    if (ids.length === 0) { setVitalsFilledMap({}); return; }
    const { data, error } = await supabase.from('recap_vital_signs').select('recap_id').in('recap_id', ids);
    if (error || !isMounted.current) return;
    setVitalsFilledMap(Object.fromEntries((data || []).map((v) => [v.recap_id, true])));
  }, []);

  // Muat ulang saat daftar berubah dan saat detail ditutup (TTV bisa diisi dari dalam detail).
  useEffect(() => { loadVitalsFilled(recaps); }, [recaps, isDetailModalOpen, loadVitalsFilled]);

  // TTV bagian dari SOAP di klinik yang mengaktifkannya (ttv_required, sejak ttv_required_from): sudah diisi -> centang hijau,
  // belum diisi -> abu-abu. Di klinik lain badge hanya muncul bila TTV sudah diisi.
  const renderTtvMark = (recap, className) => {
    const done = !!vitalsFilledMap[recap.id];
    if (!done && !(showSoapMark(recap) && ttvRequiredFor(soapFirstSettings, recap))) return null;
    return <TtvMark done={done} className={className} />;
  };

  // Hasil setelah terapi per recap, untuk tanda merah. null = belum termuat, jadi belum ada yang ditandai.
  const [setelahMap, setSetelahMap] = useState(null);
  const loadSetelah = useCallback(async (recapList) => {
    const ids = (recapList || []).filter((r) => r.id && r.end_time && r.recap_date >= MULAI_SETELAH).map((r) => r.id);
    if (ids.length === 0) { setSetelahMap({}); return; }
    const { data, error } = await supabase.from('soap_setelah_terapi').select('daily_recap_id, nyeri, utama').in('daily_recap_id', ids);
    if (error || !isMounted.current) return;
    setSetelahMap(Object.fromEntries((data || []).map((s) => [s.daily_recap_id, s])));
  }, []);
  useEffect(() => { loadSetelah(recaps); }, [recaps, isDetailModalOpen, loadSetelah]);
  // Hanya di klinik SOAP-first, sama dengan tagihannya ke terapis.
  const setelahKosong = (recap) => (setelahMap && showSoapMark(recap) ? kosongSetelah(recap, recap.diagnosis, setelahMap[recap.id]) : []);

  // PDF Laporan Terapi (Kaffah): status kirim per recap. Recap yang belum ada di sini belum termuat, tombolnya belum tampil; null = SOAP belum ada.
  const [laporanMap, setLaporanMap] = useState({});
  const [laporanRecap, setLaporanRecap] = useState(null);
  const loadLaporan = useCallback(async (recapList) => {
    const ids = (recapList || []).map((r) => r.id).filter(Boolean);
    if (!portalButtonEnabled || ids.length === 0) return;
    try {
      const status = await bacaStatusLaporan(ids);
      if (isMounted.current) setLaporanMap(Object.fromEntries(ids.map((id) => [id, status[id] || null])));
    } catch (err) {
      console.error('[DailyRecap] status PDF', err);
    }
  }, [portalButtonEnabled]);
  useEffect(() => { loadLaporan(recaps); }, [recaps, isDetailModalOpen, loadLaporan]);
  const kunciRecap = (recap) => (portalButtonEnabled ? kunciOke({ recap, baris: laporanMap[recap.id] }) : null);
  // Oke dari Telegram, SOAP yang diubah setelah Oke, balasan Watzap, dan tombol yang ditekan pasien terjadi di server, jadi dibaca ulang berkala.
  const adaDitunggu = recaps.some((r) => (portalButtonEnabled && perluOke(r)) || kunciRecap(r) || ['mengirim', 'mengirim_dokumen', 'menunggu_tombol'].includes(laporanMap[r.id]?.status));
  useEffect(() => {
    if (!adaDitunggu) return undefined;
    const jeda = setInterval(() => { if (!document.hidden) { loadLaporan(recaps); loadSetelah(recaps); } }, 30000);
    return () => clearInterval(jeda);
  }, [adaDitunggu, recaps, loadLaporan, loadSetelah]);

  const handleLaporan = (recap, keadaan) => {
    if (keadaan.kunci !== 'belum') { setLaporanRecap(recap); return; }
    toast({ title: 'PDF belum bisa dikirim', description: keadaan.judul });
    // Terapis mungkin baru saja melengkapinya.
    loadSetelah(recaps);
    loadLaporan(recaps);
  };
  const renderLaporan = (recap, className) => {
    const baris = laporanMap[recap.id];
    if (baris === undefined || !showSoapMark(recap) || !getPortalPatient(recap)) return null;
    const keadaan = keadaanLaporan({ recap, kosong: setelahKosong(recap), baris });
    return <LaporanStatusButton className={className} keadaan={keadaan} dikirimAt={baris?.dikirim_at} onClick={() => handleLaporan(recap, keadaan)} />;
  };

  const getPortalSentAt = (recap) => portalSentMap[getPortalPatient(recap)?.id] || null;
  // SOAP hanya relevan di klinik SOAP-first (soap_completed_at diisi trigger).
  const showSoapMark = (recap) => isSoapFirstActiveOn(soapFirstSettings, recap.date);

  const handleRowClick = (recap) => {
    setSelectedRecap(recap);
    setIsDetailModalOpen(true);
  };

  const handleEditFromDetail = (recap) => {
    setSelectedRecap(recap);
    setModalMode('edit');
    setIsAddModalOpen(true);
  };

  const handleAddRecap = () => {
    setSelectedRecap(null);
    setModalMode('add');
    setIsAddModalOpen(true);
  };

  const handleStartRecap = async (e, recapId) => {
    e.stopPropagation();
    if (!recapId) return;

    const now = new Date();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const timeString = `${hours}:${minutes}:${seconds}`;


    setActionLoadingId(recapId);
    try {
      const { data, error } = await setDailyRecapStartTime(recapId, timeString);
      
      if (error) {
        console.error("[UI] Error starting recap:", error);
        toast({ 
          variant: "destructive", 
          title: "Gagal Memulai Sesi", 
          description: error.message || "Terjadi kesalahan saat memulai sesi." 
        });
      } else {
        toast({ 
  title: "Sesi Dimulai", 
  description: `Waktu mulai tercatat: ${timeString}`,
  className: "bg-app-accent text-white border-none"
});

// 🔥 UPDATE STATE LANGSUNG (INI KUNCI)
setRecaps(prev =>
  prev.map(item =>
    item.id === recapId
      ? { ...item, start_time: new Date().toISOString() }
      : item
  )
);


      }
    } catch (e) {
      console.error("[UI] Exception in handleStartRecap:", e);
      toast({ variant: "destructive", title: "Gagal", description: e.message });
    } finally { 
      setActionLoadingId(null); 
    }
  };

  const handleEndRecap = async (e, recapId) => {
  e.stopPropagation();
  if (!recapId) return;

  setActionLoadingId(recapId);

  try {
    const { data, error } = await setDailyRecapEndTime(recapId);

    if (error) {
      toast({
        variant: "destructive",
        title: "Gagal Mengakhiri Sesi",
        description: error.message || "Terjadi kesalahan."
      });
    } else {
      const nowISO = new Date().toISOString(); // 🔥 PENTING

      toast({
        title: "Sesi Selesai",
        className: "bg-green-600 text-white border-none"
      });

      // 🔥 UPDATE STATE YANG BENAR
      setRecaps(prev =>
        prev.map(item =>
          item.id === recapId
            ? { ...item, end_time: nowISO }
            : item
        )
      );
    }
  } catch (e) {
    toast({
      variant: "destructive",
      title: "Gagal",
      description: e.message
    });
  } finally {
    setActionLoadingId(null);
  }
};
const getPremiumPastelBadge = (text) => {
  if (!text) return 'bg-slate-100 text-slate-500 border-0';

return /paket|package|registered/i.test(text) ? 'bg-violet-50 text-violet-700 border-0' : /free|gratis/i.test(text) ? 'bg-emerald-50 text-emerald-700 border-0' : 'bg-slate-100 text-slate-700 border-0';
};

  const renderDiagnoses = (diagnosis) => {
    if (!diagnosis || diagnosis.length === 0) return '-';

    const mappedDiagnoses = diagnosis.map(d => optionsMap[d] || d);

    return (
      <div className="flex flex-wrap gap-1 justify-center">
        {mappedDiagnoses.slice(0, 3).map((d, i) => (
          <Badge
            key={i}
            variant="outline"
            className="text-sm font-medium px-2.5 py-1 rounded-md border-slate-200"
          >
            {d}
          </Badge>
        ))}
        {mappedDiagnoses.length > 3 && (
          <span className="text-sm text-slate-500">
            +{mappedDiagnoses.length - 3}
          </span>
        )}
      </div>
    );
  };


  return (
    <div className="space-y-6">
      {!hideControls && (
        <>
        {/* Hero Banner */}
        <PageHero image="/hero/clinara-recap-hero.webp" title="Rekap" highlight="Harian" />
        <div className="flex flex-col gap-2 bg-white p-2.5 sm:p-3 rounded-[20px] border border-slate-100 shadow-sm">
          {!isPWA && <div className="hidden"><h1 className="text-2xl font-bold text-slate-900">Rekap Harian</h1></div>}

          {alkesEnabled && (
            <div className="flex justify-end">
              <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setAlkesOpen(true)}>
                <Plus className="w-3.5 h-3.5 mr-1" />Penjualan Alkes
              </Button>
            </div>
          )}

          {/* Filter Tombol Periode */}
          <div className="grid grid-cols-4 gap-1.5">
            <div
              className={cn(
                'relative flex items-center justify-center h-[46px] sm:h-[52px] rounded-app border transition-[color,background-color,border-color,box-shadow,transform,opacity]',
                activeFilter === 'today'
                  ? 'bg-app-accent border-app-accent text-white shadow-sm shadow-app-accent/25'
                  : 'bg-[#EEF5FC] border-[#DCE8F5] text-[#0F2A4A] hover:bg-[#E3EFFB]'
              )}
            >
              <button
                type="button"
                aria-label="Hari sebelumnya"
                onClick={(e) => {
                  e.stopPropagation();
                  const newOffset = todayOffset - 1;
                  const target = getMakassarDateStringForOffset(newOffset);

                  setTodayOffset(newOffset);
                  setActiveFilter('today');
                  setDateRange({ start: target, end: target });
                  setDateRangeDisplay({
                    start: displayDateID(target),
                    end: displayDateID(target)
                  });
                }}
                className={cn(
                  'hidden sm:block absolute left-0.5 sm:left-1 p-1 rounded-full',
                  activeFilter === 'today' ? 'hover:bg-white/20' : 'hover:bg-[#DCE8F5]'
                )}
              >
                <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2.5} />
              </button>

              <button
                type="button"
                onClick={() => {
                  setTodayOffset(0);
                  setActiveFilter('today');

                  const today = getMakassarDateStringForOffset(0);
                  setDateRange({ start: today, end: today });
                  setDateRangeDisplay({
                    start: displayDateID(today),
                    end: displayDateID(today)
                  });
                }}
                className="flex flex-col items-center justify-center gap-0.5 h-full px-1 sm:px-5 min-w-0"
              >
                <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" strokeWidth={2} />
                <span
                  className={cn(
                    'font-semibold leading-tight text-center whitespace-nowrap',
                    todayOffset === 0 ? 'text-xs sm:text-sm' : 'text-xs'
                  )}
                >
                  {todayOffset === 0
                    ? 'Hari Ini'
                    : getMakassarDayLabel(todayOffset)}
                </span>
              </button>

              <button
                type="button"
                aria-label="Hari berikutnya"
                onClick={(e) => {
                  e.stopPropagation();
                  const newOffset = todayOffset + 1;
                  const target = getMakassarDateStringForOffset(newOffset);

                  setTodayOffset(newOffset);
                  setActiveFilter('today');
                  setDateRange({ start: target, end: target });
                  setDateRangeDisplay({
                    start: displayDateID(target),
                    end: displayDateID(target)
                  });
                }}
                className={cn(
                  'hidden sm:block absolute right-0.5 sm:right-1 p-1 rounded-full',
                  activeFilter === 'today' ? 'hover:bg-white/20' : 'hover:bg-[#DCE8F5]'
                )}
              >
                <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2.5} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                const now = new Date();

                // 🔥 shift ke WITA (+8) dulu, baru pakai getter UTC - biar hasilnya
                // konsisten & tidak tergantung timezone perangkat admin (sama seperti
                // filter "Hari Ini"/"Bulan Ini")
                const base = clinicShifted(now);

                const day = base.getUTCDay(); // 0 (Minggu) - 6 (Sabtu)

                // 🔥 hitung offset ke Senin (ISO)
                const diffToMonday = (day + 6) % 7;

                const monday = new Date(base);
                monday.setUTCDate(base.getUTCDate() - diffToMonday);

                const sunday = new Date(monday);
                sunday.setUTCDate(monday.getUTCDate() + 6);

                const start = monday.toISOString().split('T')[0];
                const end = sunday.toISOString().split('T')[0];

                setActiveFilter('week');

                setDateRange({ start, end });
                setDateRangeDisplay({
                  start: displayDateID(start),
                  end: displayDateID(end)
                });
              }}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 h-[46px] sm:h-[52px] rounded-app border transition-[color,background-color,border-color,box-shadow,transform,opacity] px-1',
                activeFilter === 'week'
                  ? 'bg-app-accent border-app-accent text-white shadow-sm shadow-app-accent/25'
                  : 'bg-[#EEF5FC] border-[#DCE8F5] text-[#0F2A4A] hover:bg-[#E3EFFB]'
              )}
            >
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
              <span className="text-xs font-semibold leading-tight text-center">Minggu Ini</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const base = clinicShifted(now);

                const firstDay = new Date(base.getFullYear(), base.getMonth(), 1);
                const lastDay = new Date(base.getFullYear(), base.getMonth() + 1, 0);

                // 🔥 format manual (bukan toISOString)
                const formatLocal = (date) => {
                  const y = date.getFullYear();
                  const m = String(date.getMonth() + 1).padStart(2, '0');
                  const d = String(date.getDate()).padStart(2, '0');
                  return `${y}-${m}-${d}`;
                };

                const start = formatLocal(firstDay);
                const end = formatLocal(lastDay);

                setActiveFilter('month');

                setDateRange({ start, end });
                setDateRangeDisplay({
                  start: displayDateID(start),
                  end: displayDateID(end)
                });
              }}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 h-[46px] sm:h-[52px] rounded-app border transition-[color,background-color,border-color,box-shadow,transform,opacity] px-1',
                activeFilter === 'month'
                  ? 'bg-app-accent border-app-accent text-white shadow-sm shadow-app-accent/25'
                  : 'bg-[#EEF5FC] border-[#DCE8F5] text-[#0F2A4A] hover:bg-[#E3EFFB]'
              )}
            >
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
              <span className="text-xs font-semibold leading-tight text-center">Bulan Ini</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const now = new Date();
                const formatLocal = (date) => {
                  const y = date.getFullYear();
                  const m = String(date.getMonth() + 1).padStart(2, '0');
                  const d = String(date.getDate()).padStart(2, '0');
                  return `${y}-${m}-${d}`;
                };
                let start, end;
                if (now.getDate() >= 28) {
                  start = formatLocal(new Date(now.getFullYear(), now.getMonth(), 28));
                  end = formatLocal(new Date(now.getFullYear(), now.getMonth() + 1, 27));
                } else {
                  start = formatLocal(new Date(now.getFullYear(), now.getMonth() - 1, 28));
                  end = formatLocal(new Date(now.getFullYear(), now.getMonth(), 27));
                }
                setActiveFilter('period');
                setDateRange({ start, end });
                setDateRangeDisplay({
                  start: displayDateID(start),
                  end: displayDateID(end)
                });
              }}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 h-[46px] sm:h-[52px] rounded-app border transition-[color,background-color,border-color,box-shadow,transform,opacity] px-1',
                activeFilter === 'period'
                  ? 'bg-app-accent border-app-accent text-white shadow-sm shadow-app-accent/25'
                  : 'bg-[#EEF5FC] border-[#DCE8F5] text-[#0F2A4A] hover:bg-[#E3EFFB]'
              )}
            >
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} />
              <span className="text-xs font-semibold leading-tight text-center">Periode Ini</span>
            </button>
          </div>

          {/* Filter Tanggal */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Calendar className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              <Input
                value={dateRangeDisplay.start}
                onChange={(e) => {
                  setActiveFilter(null);
                  setDateRangeDisplay(p => ({ ...p, start: e.target.value }));
                }}
                className="h-9 sm:h-10 w-full pl-7 pr-1 text-sm rounded-app border border-[#D8E2EB]"
                onClick={() => setShowStartCalendar(true)}
              />

              {showStartCalendar && (
                <DatePicker
                  value={parseDateFromDisplay(dateRangeDisplay.start)}
                  onChange={(d) => {
                    setActiveFilter(null);
                    setDateRange(p => ({ ...p, start: d }));
                    setDateRangeDisplay(p => ({ ...p, start: displayDateID(d) }));
                    setShowStartCalendar(false);
                  }}
                  onClose={() => setShowStartCalendar(false)}
                />
              )}
            </div>

            <span className="text-slate-500 font-medium shrink-0 -mx-0.5">-</span>

            <div className="relative flex-1 min-w-0">
              <Calendar className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              <Input
                value={dateRangeDisplay.end}
                onChange={(e) => {
                  setActiveFilter(null);
                  setDateRangeDisplay(p => ({ ...p, end: e.target.value }));
                }}
                className="h-9 sm:h-10 w-full pl-7 pr-1 text-sm rounded-app border border-[#D8E2EB]"
                onClick={() => setShowEndCalendar(true)}
              />

              {showEndCalendar && (
                <DatePicker
                  value={parseDateFromDisplay(dateRangeDisplay.end)}
                  onChange={(d) => {
                    setActiveFilter(null);
                    setDateRange(p => ({ ...p, end: d }));
                    setDateRangeDisplay(p => ({ ...p, end: displayDateID(d) }));
                    setShowEndCalendar(false);
                  }}
                  onClose={() => setShowEndCalendar(false)}
                />
              )}
            </div>
          </div>

          {/* Terapis + Cari Pasien (satu baris di tablet/desktop), atau Terapis + Metode Pembayaran (satu baris di semua ukuran) */}
          <div className={cn('flex gap-2', showPaymentFilter ? 'flex-row' : 'flex-col sm:flex-row')}>
            <div className={cn('relative', showPaymentFilter ? 'flex-1 min-w-0' : 'sm:flex-1')}>
              <Users className={cn('w-4 h-4 absolute top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none z-10', showPaymentFilter ? 'left-2 sm:left-3' : 'left-3')} />
              <select
                value={selectedTherapist}
                onChange={(e) => {
                  setSelectedTherapist(e.target.value);
                  setCurrentPage(1);
                }}
                className={cn('w-full h-9 sm:h-10 rounded-app transition-[color,background-color,border-color,box-shadow,transform,opacity] appearance-none cursor-pointer bg-white text-slate-700 border border-[#D8E2EB] hover:bg-slate-50', showPaymentFilter ? 'pl-7 pr-6 sm:pl-9 sm:pr-9 text-xs sm:text-sm' : 'pl-9 pr-9 text-sm')}
              >
                <option value="">Semua Terapis</option>

                {therapistOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <ChevronDown className={cn('w-4 h-4 absolute top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none', showPaymentFilter ? 'right-1.5 sm:right-3' : 'right-3')} />
            </div>

            {!showPaymentFilter && (
              <div className="relative sm:flex-1">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
                <Input
                  placeholder="Cari Pasien..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-9 sm:h-10 w-full pl-9 text-sm rounded-app border border-[#D8E2EB]"
                />
              </div>
            )}

            {showPaymentFilter && (
              <div className="relative flex-1 min-w-0">
                <CreditCard className="w-4 h-4 absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 text-slate-500 z-10 pointer-events-none" />
                <select
                  value={selectedPaymentMethod}
                  onChange={(e) => { setSelectedPaymentMethod(e.target.value); setCurrentPage(1); }}
                  className="w-full h-9 sm:h-10 rounded-app pl-7 pr-6 sm:pl-9 sm:pr-9 text-xs sm:text-sm appearance-none cursor-pointer border bg-white text-slate-700 border-[#D8E2EB] hover:bg-slate-50"
                >
                  <option value="">Semua Metode</option>
                  {paymentMethodOptions.map((pm) => (
                    <option key={pm.id} value={pm.label}>{pm.label}</option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 absolute right-1.5 sm:right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              </div>
            )}
          </div>

          {showPaymentFilter && (
            <>
              {/* Total Revenue */}
              <div className="w-full flex items-center gap-1.5 px-3 h-8 rounded-app bg-emerald-50 border border-emerald-100">
                <BarChart3 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="text-xs sm:text-sm font-medium text-emerald-700 whitespace-nowrap">
                  Total: <span className="font-bold">{new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(totalAmount + pkgPaymentsTotal)}</span>
                  {pkgPaymentsTotal > 0 && (
                    <span className="ml-1 font-normal text-emerald-600">(termasuk bayar paket di awal {new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(pkgPaymentsTotal)})</span>
                  )}
                </span>
              </div>
            </>
          )}

          {showPaymentFilter && (
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none" />
              <Input
                placeholder="Cari Pasien..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-9 sm:h-10 w-full pl-9 text-sm rounded-app border border-[#D8E2EB]"
              />
            </div>
          )}
        </div>
        </>
      )}

      <div className="bg-white rounded-app shadow-sm border border-slate-200 overflow-hidden">
        <>
          {/* ── CARD LAYOUT (mobile/narrow) ── */}
          <div className="min-[1120px]:hidden space-y-2.5 p-2 bg-slate-50/60">
            {loadingRecaps ? (
              <div className="p-8 text-center"><Loader2 className="animate-spin mx-auto w-6 h-6 text-app-accent-bright"/></div>
            ) : recaps.length === 0 ? (
              <div className="p-8 text-center text-slate-500 flex flex-col items-center gap-2">
                <Search className="w-8 h-8 text-slate-300"/>
                <p>Tidak ada data rekap harian.</p>
              </div>
            ) : recaps.map((recap, idx) => {
              const serviceLabel = resolveRecapServiceLabel(recap, optionsMap);
              const patientTypeLabel = optionsMap[recap.patient_type] || recap.patient_type || '-';
              const packageLabel = recap.package_type || '-';
              const mainName = recap.actual_patients?.full_name || recap.patients?.full_name || recap.guest_name || 'Nama tidak tersedia';
              const isDifferent = recap.actual_patient_id && recap.patient_id && recap.actual_patient_id !== recap.patient_id;

              const portalPatient = portalButtonEnabled ? getPortalPatient(recap) : null;
              const kosong = setelahKosong(recap);
              const tagCls = 'inline-flex items-center rounded-lg px-2 py-0.5 text-xs font-medium';

              return (
                <div
                  key={recap.id}
                  onClick={() => handleRowClick(recap)}
                  className={cn('relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm cursor-pointer active:bg-app-soft transition-colors', kosong.length > 0 && 'pl-[18px]')}
                >
                  {kosong.length > 0 && <GarisMerah />}
                  {/* Header: tanggal (kiri), SOAP + status (kanan) */}
                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                    <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-slate-500">
                      <Calendar className="h-4 w-4 shrink-0" />
                      <span className="text-xs font-medium">{recap.date ? formatShortDate(recap.date) : '-'}</span>
                    </div>
                    {/* Badge membungkus ke baris bawah (rata kiri) bila tidak muat, tidak lagi terpotong */}
                    <div className="flex min-w-0 flex-wrap items-center gap-1 whitespace-nowrap">
                      {showSoapMark(recap) && <SoapMark done={!!recap.soap_completed_at} className="py-1" />}
                      {renderTtvMark(recap, 'py-1')}
                      {recap.end_time
                        ? <Badge className="gap-1 rounded-full bg-emerald-50 text-emerald-700 border-0 text-xs px-2 py-1 whitespace-nowrap"><CheckCircle2 className="h-3.5 w-3.5" />Selesai</Badge>
                        : recap.start_time
                        ? <Badge className="rounded-full bg-amber-50 text-amber-700 border-0 text-xs py-1">Berlangsung</Badge>
                        : <Badge className="rounded-full bg-slate-100 text-slate-500 border-0 text-xs py-1">Belum</Badge>}
                    </div>
                  </div>

                  {/* Nama pasien (kiri) + nominal (kanan) */}
                  <div className="mt-2.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[15px] font-bold leading-tight text-slate-900 break-words">{mainName}</div>
                      {isDifferent && recap.patients?.full_name && (
                        <div className="text-xs text-slate-500">(Paket: {recap.patients.full_name})</div>
                      )}
                      <div className="mt-0.5 text-xs text-slate-500">{recap.display_therapist_name}</div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="whitespace-nowrap text-[15px] font-bold text-app-accent">Rp {(parseFloat(recap.amount || 0) + parseFloat(recap.goods_amount || 0)).toLocaleString('id-ID')}</span>
                      {parseFloat(recap.tips_amount) > 0 && (
                        <span className="whitespace-nowrap text-xs font-semibold text-amber-600">Rp {parseFloat(recap.tips_amount).toLocaleString('id-ID')} (tips)</span>
                      )}
                      <PaidOnNote recap={recap} />
                      {parseFloat(recap.goods_amount) > 0 && recap.goods_payment_method && recap.goods_payment_method !== recap.payment_method && (
                        <span className="whitespace-nowrap text-xs font-medium capitalize text-slate-500">Barang: {optionsMap[recap.goods_payment_method] || recap.goods_payment_method}</span>
                      )}
                      {parseFloat(recap.amount) > 0 && !recap.payment_method && recap.special_type !== 'free' && (
                        <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600">Metode belum diisi</span>
                      )}
                    </div>
                  </div>

                  {/* Tag baris 1: tipe pasien, paket, di luar paket */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <span className={cn(tagCls, getPremiumPastelBadge(patientTypeLabel))}>{patientTypeLabel}</span>
                    {packageLabel !== '-' && <span className={cn(tagCls, /paket/i.test(packageLabel) ? 'bg-violet-50 text-violet-700' : 'bg-slate-100 text-slate-700')}>{packageLabel}</span>}
                    {recap.session_number && <span className={cn(tagCls, 'bg-violet-50 text-violet-700')}>{recap.session_number === recap.package_total_sessions ? 'Sesi Terakhir' : `Sesi ${recap.session_number}`}</span>}
                    {recap.bypass_package_id && <span title={recap.bypass_reason || ''} className={cn(tagCls, 'bg-amber-50 text-amber-700')}>Di luar paket</span>}
                  </div>
                  {/* Tag baris 2: diagnosa (Kaffah) atau layanan */}
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {portalButtonEnabled ? (
                      (Array.isArray(recap.diagnosis) ? recap.diagnosis : []).map((d, i) => (
                        <span key={i} className={cn(tagCls, 'bg-slate-100 text-slate-700')}>{optionsMap[d] || d}</span>
                      ))
                    ) : (
                      <span className={cn(tagCls, 'bg-slate-100 text-slate-700')}>{serviceLabel}</span>
                    )}
                  </div>

                  {/* Sesi: tombol mulai / selesai / jam terapi */}
                  <div className="mt-3" onClick={(e) => e.stopPropagation()}>
                    {recap.start_time == null ? (
                      <Button size="sm" className="h-10 w-full text-sm bg-app-accent hover:bg-app-accent-hover rounded-xl" onClick={(e) => handleStartRecap(e, recap.id)} disabled={actionLoadingId === recap.id}>
                        {actionLoadingId === recap.id ? <Loader2 className="w-4 h-4 animate-spin"/> : <><Play className="w-4 h-4 mr-1.5"/>Mulai Sesi</>}
                      </Button>
                    ) : !recap.end_time ? (
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm text-blue-700 bg-blue-50 px-2.5 py-2 rounded-xl shrink-0">{formatTime(new Date(recap.start_time))}</span>
                        <Button size="sm" className="h-10 text-sm bg-green-600 hover:bg-green-700 text-white flex-1 rounded-xl" onClick={(e) => handleEndRecap(e, recap.id)} disabled={actionLoadingId === recap.id}>
                          {actionLoadingId === recap.id ? <Loader2 className="w-4 h-4 animate-spin"/> : <><Square className="w-4 h-4 mr-1.5"/>Selesai</>}
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-1.5" onClick={() => handleRowClick(recap)}>
                          <SetelahMark kosong={kosong} />
                          <div className="flex w-fit items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs text-slate-600">
                            <Clock className="h-3.5 w-3.5 text-slate-500" />
                            <span>{formatTime(new Date(recap.start_time))}</span>
                            <span className="text-slate-400">–</span>
                            <span>{formatTime(new Date(recap.end_time))}</span>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {portalPatient && (
                            <PortalStatusButton
                              className="h-11 w-auto flex-auto rounded-xl px-2 text-sm"
                              sentAt={getPortalSentAt(recap)}
                              kunci={kunciRecap(recap)}
                              onClick={() => setPortalPatient(portalPatient)}
                            />
                          )}
                          {renderLaporan(recap, 'h-11 w-auto flex-auto rounded-xl px-2 text-sm')}
                          <InvoiceStatusButton
                            className="h-11 w-auto flex-auto rounded-xl px-2 text-sm"
                            recap={recap}
                            onClick={() => {
                              setSelectedInvoiceData(recap);
                              setInvoiceModalOpen(true);
                            }}
                          />
                        </div>
                        {portalPatient && kunciRecap(recap) && !(getPortalSentAt(recap) && laporanMap[recap.id]?.status) && (
                          <p className="text-xs text-slate-500">{kunciRecap(recap)}</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {/* ── TABLE LAYOUT (desktop/wide) ── */}
          <div className="hidden min-[1120px]:block w-full">
          <table className="w-full text-left table-fixed text-xs xl:text-xs 2xl:text-sm [&_.text-sm]:text-xs xl:[&_.text-sm]:text-xs 2xl:[&_.text-sm]:text-sm [&_td]:[overflow-wrap:break-word] [&_td]:[word-break:normal]">
            <colgroup>
              {(isPraxis
                ? [8, 11, 10, 10, 8, 13, 10, 9, 8, 6, 7]
                : portalButtonEnabled
                  // Kaffah: tanpa kolom Layanan, lebar dialihkan ke Diagnosa/Nama/Terapis
                  ? [8, 13, 13, 10, 7.5, 11.5, 9, 10.5, 8, 9.5]
                  : [9, 11, 10, 12, 9, 7, 10, 8, 9, 7, 8]
              ).map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}
            </colgroup>
            <thead className="bg-slate-100 text-slate-900 font-semibold border-b border-slate-300">
              <tr>
                <th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Tanggal</th>

<th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Nama Pasien</th>

<th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Diagnosa</th>

{!portalButtonEnabled && <th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Layanan</th>}

<th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Tipe</th>

<th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Paket</th>

<th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Terapis</th>

<th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Nominal</th>

<th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Status</th>

<th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Sesi</th>

<th className="px-1 xl:px-2 py-3 text-center text-slate-700 font-semibold text-xs xl:text-xs leading-tight">Invoice</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loadingRecaps ? <tr><td colSpan={portalButtonEnabled ? 10 : 11} className="p-8 text-center"><Loader2 className="animate-spin mx-auto w-6 h-6"/></td></tr> : 
               recaps.length === 0 ? <tr><td colSpan={portalButtonEnabled ? 10 : 11} className="p-8 text-center text-slate-500">
                 <div className="flex flex-col items-center justify-center py-6">
                   <Search className="w-8 h-8 text-slate-300 mb-2" />
                   <p>Tidak ada data rekap harian.</p>
                 </div>
               </td></tr> :
               recaps.map((recap, idx) => {
                 const serviceLabel = resolveRecapServiceLabel(recap, optionsMap);
                 const patientTypeLabel = optionsMap[recap.patient_type] || recap.patient_type || '-';
                 const packageLabel = recap.package_type || '-';
                 const kosong = setelahKosong(recap);
                 
                 return (
                  <motion.tr
                    key={recap.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className={cn(kosong.length > 0 ? "bg-red-50" : idx % 2 === 0 ? "bg-white" : "bg-slate-50", "transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200 cursor-pointer", kosong.length === 0 && "hover:bg-transparent")}
                    onClick={() => handleRowClick(recap)}
                  >
                     <td className="relative px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center text-black font-normal whitespace-normal">
  {kosong.length > 0 && <GarisMerah />}
  {(() => {
    const [dow, ...rest] = formatDateIndonesian(recap.date).split(', ');
    return rest.length ? (
      <>
        <span className="block text-slate-500 text-xs xl:text-xs leading-tight">{dow}</span>
        <span className="block font-medium leading-tight">{rest.join(', ').replace(/(\d+) (\w{3})\w* (\d{4})/, '$1 $2 $3')}</span>
      </>
    ) : dow;
  })()}
</td>
                     <td className="px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center">{renderPatientName(recap)}</td>
                     <td className="px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center whitespace-normal text-slate-600">{renderDiagnoses(recap.diagnosis)}</td>
                     {!portalButtonEnabled && <td className="px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center text-slate-600">{serviceLabel}</td>}
                     <td className="px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center">
                        <div className="max-w-full" onClick={(e) => e.stopPropagation()}>
                          <Badge className={cn("!inline-block max-w-full text-sm font-medium px-1 xl:px-2 py-0.5 rounded-md border-0 transition-none whitespace-normal break-words [overflow-wrap:anywhere] text-center leading-tight", getPremiumPastelBadge(patientTypeLabel))}>
                            {patientTypeLabel}
                          </Badge>
                        </div>
                     </td>
                     <td className={cn("px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center text-app-accent font-semibold", isPraxis && "whitespace-normal [overflow-wrap:normal]")}>
                       {packageLabel}
                       {packageSessionLabel(recap) && <div className="mt-0.5 text-xs font-medium text-violet-700">{packageSessionLabel(recap)}</div>}
                       {recap.bypass_package_id && (
                         <Badge title={recap.bypass_reason || ''} className="block mt-1 text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200 whitespace-normal leading-tight">Di luar paket</Badge>
                       )}
                     </td>
                     <td className="px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center text-slate-600">{recap.display_therapist_name}</td>
                     <td className="px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center">
                       <div className="font-semibold text-slate-800">Rp {(parseFloat(recap.amount || 0) + parseFloat(recap.goods_amount || 0)).toLocaleString('id-ID')}</div>
                       {parseFloat(recap.tips_amount) > 0 && (
                         <div className="text-xs font-semibold text-amber-600 whitespace-nowrap">Rp {parseFloat(recap.tips_amount).toLocaleString('id-ID')} (tips)</div>
                       )}
                       <PaidOnNote recap={recap} />
                       {Array.isArray(recap.payment_splits) && recap.payment_splits.length > 1 ? (
                         <div className="mt-0.5 space-y-0.5">
                           {recap.payment_splits.map((s, i) => (
                             <div key={s.id || i} className="text-xs text-slate-500 font-medium capitalize whitespace-nowrap">
                               {s.payment_method} {parseFloat(s.amount || 0).toLocaleString('id-ID')}
                             </div>
                           ))}
                         </div>
                       ) : recap.payment_method && (
                         <div className="text-xs text-slate-500 font-medium mt-0.5 capitalize">{recap.payment_method}</div>
                       )}
                       {parseFloat(recap.goods_amount) > 0 && recap.goods_payment_method && recap.goods_payment_method !== recap.payment_method && (
                         <div className="text-xs text-slate-500 font-medium capitalize whitespace-nowrap">Barang: {optionsMap[recap.goods_payment_method] || recap.goods_payment_method}</div>
                       )}
                       {parseFloat(recap.amount) > 0 && !recap.payment_method && recap.special_type !== 'free' && (
                         <div className="mt-0.5 inline-block rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-600">Metode belum diisi</div>
                       )}
                     </td>
                     <td className="px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center">
                       <div className="flex flex-col items-center gap-1">
                         {recap.end_time ? (
                           <Badge className="bg-emerald-50 text-emerald-700 border-0 px-1 xl:px-2 py-0.5 rounded-app-sm whitespace-normal text-center leading-tight">Selesai</Badge>
                         ) : recap.start_time ? (
                           <Badge className="bg-amber-50 text-amber-700 border-0 px-1 xl:px-2 py-0.5 rounded-app-sm whitespace-normal text-center leading-tight">Berlangsung</Badge>
                         ) : (
                           <Badge className="bg-slate-100 text-slate-500 border-0 px-1 xl:px-2 py-0.5 rounded-app-sm whitespace-normal text-center leading-tight">Belum</Badge>
                         )}
                         {showSoapMark(recap) && <SoapMark done={!!recap.soap_completed_at} />}
                         {renderTtvMark(recap)}
                         <SetelahMark kosong={kosong} className="px-1.5 text-center" />
                       </div>
                     </td>
                     <td className="px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center" onClick={(e) => e.stopPropagation()}>
                      {recap.start_time == null ? (
                                 <Button size="sm" className="h-7 w-full px-1 text-xs bg-app-accent hover:bg-app-accent-hover" onClick={(e) => handleStartRecap(e, recap.id)} disabled={actionLoadingId === recap.id}>
                          {actionLoadingId === recap.id ? <Loader2 className="w-3 h-3 animate-spin" /> : "Mulai"}
                        </Button>
                      ) : !recap.end_time ? (
                        <div className="flex flex-col gap-1">
                                         <span className="text-sm font-mono text-blue-600 bg-blue-50 rounded px-1">{formatTime(new Date(recap.start_time))}</span>
                                         <Button size="sm" className="h-6 w-full px-1 text-xs bg-green-600 hover:bg-green-700" onClick={(e) => handleEndRecap(e, recap.id)} disabled={actionLoadingId === recap.id}>
                            {actionLoadingId === recap.id ? <Loader2 className="w-3 h-3 animate-spin" /> : "Selesai"}
                          </Button>
                        </div>
                      ) : (
                                         <div className="text-sm font-mono text-slate-500 flex flex-col items-center leading-tight">
                          <span>{formatTime(new Date(recap.start_time))}</span>
                                             <span className="text-sm opacity-50">↓</span>
                          <span>{formatTime(new Date(recap.end_time))}</span>
                        </div>
                      )}
                    </td>
                    <td className="px-1 py-3 min-[1360px]:px-2 2xl:px-3 text-center" onClick={(e) => e.stopPropagation()}>
  <div className="flex flex-col items-center gap-1">
    <InvoiceStatusButton
      recap={recap}
      onClick={() => {
        setSelectedInvoiceData(recap);
        setInvoiceModalOpen(true);
      }}
    />
    {portalButtonEnabled && getPortalPatient(recap) && (
      <PortalStatusButton
        sentAt={getPortalSentAt(recap)}
        kunci={kunciRecap(recap)}
        onClick={() => setPortalPatient(getPortalPatient(recap))}
      />
    )}
    {renderLaporan(recap)}
  </div>
</td>
                  </motion.tr>
                 );
               })}
            </tbody>
          </table>
          </div>
        </>
        {/* ── end responsive card/table split ── */}
        <div className="p-4 border-t border-slate-100 flex justify-between items-center bg-white text-xs text-slate-500">
          <span>Hal {currentPage} dari {totalPages} ({totalRecords} data)</span>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" disabled={currentPage===1} onClick={() => setCurrentPage(p=>p-1)} className="h-7 px-2"><ChevronLeft className="w-3 h-3"/></Button>
            <Button variant="outline" size="sm" disabled={currentPage===totalPages} onClick={() => setCurrentPage(p=>p+1)} className="h-7 px-2"><ChevronRight className="w-3 h-3"/></Button>
          </div>
        </div>
      </div>

      <DailyRecapModal 
        isOpen={isAddModalOpen} 
        onClose={() => setIsAddModalOpen(false)} 
        mode={modalMode} 
        initialData={selectedRecap} 
        onSuccess={fetchRecaps} 
      />

      <DailyRecapDetailModal
        isOpen={isDetailModalOpen}
        onClose={() => setIsDetailModalOpen(false)}
        recap={selectedRecap}
        onEdit={handleEditFromDetail}
        onDelete={fetchRecaps}
      />
      <SendClinaraDialog
        patient={portalPatient}
        onClose={() => setPortalPatient(null)}
        onSent={() => loadPortalSent(recaps)}
      />
      <KirimLaporanDialog
        recap={laporanRecap}
        onClose={() => setLaporanRecap(null)}
        onChanged={() => loadLaporan(recaps)}
      />
      <InvoiceModal
  isOpen={invoiceModalOpen}
  onClose={() => setInvoiceModalOpen(false)}
  data={selectedInvoiceData}
  onSent={fetchRecaps}
/>
      {alkesEnabled && <AlkesSalesDialog isOpen={alkesOpen} onClose={() => setAlkesOpen(false)} />}
    </div>
  );
};

export default DailyRecap;