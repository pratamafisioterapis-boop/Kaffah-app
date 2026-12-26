import React, { useState, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useParams, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, ArrowLeft, Save, Copy, History, CalendarDays, Clock, Sparkles, RefreshCw, TrendingUp, ChevronDown, Activity, ClipboardCheck, Mic, X } from 'lucide-react';
import { buildPlanText, mergePlanPhases } from '@/data/planModalities';
import CekResep from '@/components/therapist/CekResep';
import { perluDicek, tandaResep } from '@/lib/cekResep';
import { exerciseIdsOf, getCurrentProgram, programItemsOf, withHomeProgram } from '@/lib/homeProgram';
import { fetchRecapVitals, formatVitalsLine } from '@/lib/recapVitals';
import RecapVitalsDialog from '@/components/shared/RecapVitalsDialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { rankDiagnosisAktif } from '@/lib/diagnosisSearch';
import { getTherapistPatients, createMedicalRecord, getMedicalRecords, updateMedicalRecord, getPatients, getPatientById, getTherapistSoapLockStatus, getPatientOnsetInfo, getDiagnosisOptions, getDiagnosisSubjectiveTemplates, getSubjectiveVariables, getIcfTitles, getEducationForDiagnoses, getPlanExercisesByIds, getPlanForDiagnoses } from '@/lib/api';
import { generateIcfAssessment, analyzeIcf, icfCodesOf } from '@/lib/icfAssessment';
import { buildEducationText } from '@/lib/educationMerge';
import { formatOnsetDuration, classifyOnsetPhase, deriveOnsetFromSubjective, refreshOnsetInSubjective } from '@/lib/onsetHelpers';
import { KAFFAH_CLINIC_ID } from '@/lib/subjectiveTemplate';
import { clinicYmd } from '@/lib/clinicTime';
import SearchableSelect from '@/components/ui/searchable-select';
import PilihBagian from '@/components/therapist/PilihBagian';
import PilihOperasi from '@/components/therapist/PilihOperasi';
import KartuFase from '@/components/therapist/KartuFase';
import { useFaseOperasi } from '@/hooks/useFaseOperasi';
import { bacaBukti, bacaFase, denganFase, kodeUkurFase, nilaiSyarat, perluAlasan, tanpaBukti, tanpaFase, tulisBukti, tulisFase, usulanFase } from '@/lib/buktiFase';
import { bagianBeda, bagianDari, bagianKurang, denganSisiOperasi, infoBagian, istilahDari, kunciDiagnosa, labelDenganBagian, labelPencarian, pasangIstilah, regionDisimpan, SISI, templateDenganBagian } from '@/lib/bagianDiagnosa';
import PostopSinceBanner from '@/components/therapist/PostopSinceBanner';
import PostopEpisodeCard from '@/components/therapist/PostopEpisodeCard';
import PostopObjectiveBuilder from '@/components/therapist/PostopObjectiveBuilder';
import { isPostopLabel, guessRegion, applyMeasureBlock, stripMeasureBlock, entriesToRows } from '@/lib/postopSoap';
import { createEpisodeFromSoap, perbaruiNamaKasus, saveSoapMeasurements, tetapkanFase } from '@/lib/postopSoapApi';
import SubjectiveTemplateBuilder from '@/components/therapist/SubjectiveTemplateBuilder';
import ObjectiveProgressUpdate from '@/components/therapist/ObjectiveProgressUpdate';
import PlanChecklist from '@/components/therapist/PlanChecklist';
import VoiceDictationButton from '@/components/therapist/VoiceDictationButton';
import { applyProgressNote } from '@/components/therapist/SoapContinuation';
import QuickFollowUp from '@/components/therapist/QuickFollowUp';
import SesiLanjutan, { KartuLingkar, TombolSoapLengkap } from '@/components/therapist/SesiLanjutan';
import { JenisKunjungan, AcuanLama } from '@/components/therapist/JenisKunjungan';
import { useSaranPlan } from '@/hooks/useSaranPlan';
import { terapkanSaran } from '@/lib/saranSesi';
import { ambilRiwayat, bisaKambuh } from '@/lib/riwayatDiagnosa';
import { gabungPlan } from '@/lib/saranPlan';
import { kurangPlan, planSalinan, rapikanPlan, targetSah, tindakanBawaan } from '@/lib/planSoap';
import { bacaRedFlag } from '@/lib/redFlag';
import { bolehNaik } from '@/lib/kenaikan';
import { aktivitasKurang, rapikanAktivitas, tulisAktivitas, ubahAktivitas } from '@/lib/aktivitas';
import { susunTarget } from '@/lib/capaianTarget';
import { sisiBagian, sisiTitik, tanyaSisi } from '@/lib/sisiKeluhan';
import KartuAktivitas from '@/components/therapist/KartuAktivitas';
import KartuUkuran, { idUkuran } from '@/components/therapist/KartuUkuran';
import { kurangUkuran, namaUkuran, nilaiLalu, nyeriUtama, pisahSkala, pisahWajah, templateTanpaWajah, ukuranDari, ukuranUtama } from '@/lib/ukuranUtama';
import HasilLab, { adaLab } from '@/components/therapist/HasilLab';
import { simpanLamaSoap, useLamaSoap } from '@/lib/lamaSoap';
import { bacaPerkembangan, ISI_KOSONG, kurangLanjutan, tulisPerkembangan } from '@/lib/sesiLanjutan';
import LingkarTungkai from '@/components/therapist/LingkarTungkai';
import { adaLingkar, bacaLingkar, gabungUkurPostop, kasusLutut, KODE_POSTOP, pisahLingkar } from '@/lib/lingkarTungkai';
import { adaVital, keadaanLalu, objectiveSalinan, pasangVital, rangkaianBerjalan, templateTanpaVital } from '@/lib/temuanSoap';
import AutoGrowTextarea from '@/components/therapist/AutoGrowTextarea';
import { PROGRESS_LINE_RE, applyProgressLine, buildProgressLine, currentProgressVas, previousVas } from '@/components/therapist/ObjectiveProgressUpdate';
import AnamnesisRecorder from '@/components/therapist/AnamnesisRecorder';
import { mergeAnamnesis } from '@/lib/anamnesisStory';
import { confirmAction } from '@/lib/confirmAction';
import SubjectiveDictationBox from '@/components/therapist/SubjectiveDictationBox';
import SubjectiveQuickFields from '@/components/therapist/SubjectiveQuickFields';
import KartuLokasiNyeri from '@/components/therapist/petaNyeri/KartuLokasiNyeri';
import KartuDermatom from '@/components/therapist/petaNyeri/KartuDermatom';
import { adaLokasi, tulisLokasi } from '@/lib/petaTubuh/titik';
import { pisahDermatom, rabaLalu } from '@/lib/petaTubuh/dermatom';
import { normalizeGender } from '@/lib/patientHelpers';
import { appendSubjective, nrsFromSubjective } from '@/lib/soapDictation';
import { TemuanKolom, DialogAlasan } from '@/components/therapist/CekSoap';
import { isiSegmen, ukurSalah, NAMA_KOLOM, rapikanLubang, tanpaAlasan, temuanSimpan, tulisAlasan } from '@/lib/cekSoap';
import { cuplikan, LABEL_STATUS, statusBagian } from '@/lib/statusSoap';
import { bacaNyeri, pisahNyeri, tanpaNyeriSubjective, templateTanpaNyeri, tulisNyeri } from '@/lib/nyeriSoap';
import { loadFontStylesheet } from '@/lib/loadFont';
import '@/components/therapist/soapForm.css';
import { cabutKabar, kabari } from '@/lib/kabarPulau';
import { jenisGalat } from '@/lib/pesanError';
import { soapDraftKey, loadSoapDraft, saveSoapDraft, clearSoapDraft, hasSoapContent, draftDiffers } from '@/lib/soapDraft';
import LabRadiologyUpload from '@/components/therapist/LabRadiologyUpload';
import SOAPHistoryModal from '@/components/therapist/SOAPHistoryModal';
import SoapPatientPdfButton from '@/components/therapist/SoapPatientPdfButton';
import { isValidUUID } from '@/lib/utils';
import { validatePatientId, handleUndefinedPatientId } from '@/lib/validationHelpers';
import { format } from 'date-fns';
import { supabase } from '@/lib/customSupabaseClient';
import { useSoapFirstSettings } from '@/hooks/useSoapFirst';
import { todayWita, isSoapFirstActiveOn, ttvRequiredFor, reviseLockedSoap, setRecoveryOutsidePackage, requestOverride } from '@/lib/soapFirst';
import { fetchNprsRequiredDiagnosisIds, checkNprs } from '@/lib/nprsRule';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useAssessmentMode } from '@/hooks/useAssessmentMode';
import { suggestGoals } from '@/lib/goalSuggestions';
import { effectiveProcedureCode, namaKasusBaru, operasiTerpilih, pilihanOperasi, weeksSince } from '@/lib/postop';
import { id } from 'date-fns/locale';

// daily_recaps.diagnosis bisa berupa array, string JSON, atau string tunggal.
const normalizeDiagnosis = (raw) => {
  let diag = raw || [];
  if (typeof diag === 'string') {
    try { diag = JSON.parse(diag); } catch { diag = [diag]; }
  }
  if (!Array.isArray(diag)) diag = diag ? [diag] : [];
  return diag;
};

const SEC_HINT = {
  subjective: 'Keluhan, NRS, red flag',
  objective: 'Tanda vital dan pemeriksaan',
  assessment: 'Terisi otomatis dari S dan O',
  plan: 'Modalitas, latihan, target',
};

// Baris yang ditulis tombol (nyeri, ukuran utama, lingkar tungkai, rasa raba) berdiri sendiri di Objective: { baris, sisa }.
const pisahTetap = (objective) => {
  const nyeri = pisahNyeri(objective);
  const skala = pisahSkala(nyeri.sisa), wajah = pisahWajah(skala.sisa), lingkar = pisahLingkar(wajah.sisa), raba = pisahDermatom(lingkar.sisa);
  return { baris: [nyeri.baris, skala.baris, wajah.baris, lingkar.baris, raba.baris].filter(Boolean).join('\n'), sisa: raba.sisa };
};
// Angka nyeri dan skala lain dari tombol belum membuat Objective terisi, kecuali ukuran utama di sesi lanjutan.
const isiObjective = (d) => { const o = pisahNyeri(d.objective).sisa; return /(?:^|\n)Update Perkembangan:/i.test(d.subjective || '') ? o : pisahSkala(o).sisa; };
const terisi = (data, key) => !!String((key === 'objective' ? isiObjective(data) : key === 'assessment' ? tanpaFase(data[key]) : data[key]) || '').trim();

const KOSONG = [];
// Bagian SOAP tempat isian layar Sesi lanjutan ditulis.
const BAGIAN_LANJUTAN = { 'lanjutan-kondisi': 'subjective', 'soap-sec-subjective': 'subjective', 'lanjutan-nyeri': 'objective', 'lanjutan-periksa': 'objective', 'lanjutan-tindakan': 'plan', 'lanjutan-konfirmasi': 'plan', 'lanjutan-target': 'plan' };
const bagianUkuran = (u) => (u.jenis === 'wajah' ? 'objective' : 'subjective'); // letak isiannya di form
const WARNA_STATUS = { kosong: 'bg-[#FBE6E3] text-[#B03226]', betulkan: 'bg-[#FBE6E3] text-[#B03226]', kurang: 'bg-amber-100 text-amber-900', lengkap: 'bg-[#E2F5EA] text-[#1B7F52]' };

// Judul Lab dan Edukasi, mengecil dengan cara yang sama seperti S/O/A/P.
const JudulTambahan = ({ judul, ket, buka, onClick }) => (
  <button type="button" onClick={onClick} aria-expanded={buka} className="flex min-h-[44px] w-full items-center gap-2.5 text-left">
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-sm font-bold text-[#10242F]">{judul}</span>
      {!buka && <span className="line-clamp-2 text-xs text-[#546A72]">{ket}</span>}
    </span>
    <ChevronDown className={`h-4 w-4 shrink-0 text-[#546A72] transition-transform ${buka ? 'rotate-180' : ''}`} aria-hidden="true" />
  </button>
);

const soapTarget = (r) => ({ objective: r.objective, nyeri: bacaNyeri(r), aktivitas: r.plan_data?.aktivitas, goals: r.plan_data?.goals });

const MedicalRecordForm = ({ therapist, basePath = '/therapist/records', filledByAdmin = false }) => {
  const { patientId: paramPatientId } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const dailyRecapId = searchParams.get('dailyRecapId');
  const recordId = searchParams.get('recordId');
  const dateParam = searchParams.get('date'); 
  
  const navigate = useNavigate();
  const { toast } = useToast();
  const { userDetails, user: authUser } = useAuth();
  const { mode: assessmentMode } = useAssessmentMode();
  const isDiagnosisMode = assessmentMode === 'diagnosis';
  
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(false);
  const [patients, setPatients] = useState([]);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [latestRecord, setLatestRecord] = useState(null);
  const [homeProgram, setHomeProgram] = useState(null);
  const homeProgramLoad = useRef(null);
  const [onsetInfo, setOnsetInfo] = useState(null);
  const [diagnosisOptions, setDiagnosisOptions] = useState([]);
  const [diagnosis, setDiagnosis] = useState([]);
  // Diagnosa yang wajib NPRS (diatur owner). Kosong = aturan tidak berlaku.
  const [nprsRequiredIds, setNprsRequiredIds] = useState(() => new Set());
  const [progressDialog, setProgressDialog] = useState(false);
  // SOAP-first: SOAP wajib lengkap & diagnosa maks. 2 sebelum pasien membayar; setelah invoice terbit SOAP terkunci (revisi lewat alasan).
  const { settings: sfSettings } = useSoapFirstSettings();
  const [recapInfo, setRecapInfo] = useState(null);
  // Sesi paket yang dibeli 1 keluhan hanya boleh 1 diagnosa (dihitung server).
  const [pkgMaxDiag, setPkgMaxDiag] = useState(2);
  const [reviseOpen, setReviseOpen] = useState(false);
  const [dxAwal, setDxAwal] = useState([]); // diagnosa yang sudah tercatat di rekap
  const [reviseReason, setReviseReason] = useState('');
  const [revising, setRevising] = useState(false);
  // Kaffah: Recovery (DOMS) di luar paket - tidak memotong kuota sesi paket.
  const [outsideReminderOpen, setOutsideReminderOpen] = useState(false);
  const [outsideChoiceState, setOutsideChoiceState] = useState(undefined); // 'outside' | undefined
  const [undoOpen, setUndoOpen] = useState(false);
  const [undoReason, setUndoReason] = useState('');
  const [undoBusy, setUndoBusy] = useState(false);
  const [recapTick, setRecapTick] = useState(0);
  // SOAP pasca operasi: data operasi (episode) + isian pengukuran Objective.
  const [postopEp, setPostopEp] = useState({ episode: null, draft: { laterality: '', surgery_date: '' }, loading: true });
  const [postopMeasure, setPostopMeasure] = useState({ values: {}, defs: [] });
  const [templateCache, setTemplateCache] = useState({});
  // Varian template per diagnosa (mis. HNP menjalar / tidak menjalar): dipilih di Subjective, Objective ikut.
  const [variantSel, setVariantSel] = useState({});
  const handleVariantSel = (key, name) => setVariantSel((prev) => ({ ...prev, [key]: name }));
  const [templateVariables, setTemplateVariables] = useState({});
  // Assessment disusun otomatis (format ICF) begitu S & O terisi, selama belum diedit manual.
  const [assessmentAuto, setAssessmentAuto] = useState(true);
  // Edukasi pasien: disusun dari template semua diagnosa terpilih, selama belum diedit manual.
  const [educationAuto, setEducationAuto] = useState(true);
  const [eduEntries, setEduEntries] = useState({});
  const [homeExercises, setHomeExercises] = useState([]);
  // Terapi lanjutan: diagnosa kunjungan sebelumnya + jawaban terapis (null | 'same' | 'different').
  const [prevDiagnosis, setPrevDiagnosis] = useState([]);
  const [continuation, setContinuation] = useState(null);
  const [reopenTemplate, setReopenTemplate] = useState({});
  // Jawaban di awal SOAP ('lanjutan' | 'tambah' | 'kambuh' | 'baru') dan diagnosa yang pernah ditangani.
  const [jenis, setJenis] = useState(null);
  const [riwayatDx, setRiwayatDx] = useState([]);
  const [planLama, setPlanLama] = useState({}); // recordId yang Plan-nya sudah dipakai
  const [ubahTindakanBuka, setUbahTindakanBuka] = useState(false); // editor Plan di layar sesi lanjutan
  const [tandaiPlan, setTandaiPlan] = useState(false); // menyala setelah simpan ditolak
  const [dikteBuka, setDikteBuka] = useState(false);
  const salinanRef = useRef(false); // form sedang memuat salinan kunjungan lalu
  // Layar sesi lanjutan: SOAP satu rangkaian diagnosa, jawaban yang tidak ada di Objective, dan Plan sesi lalu.
  const [rangkaian, setRangkaian] = useState([]);
  const [isiLanjutan, setIsiLanjutan] = useState(ISI_KOSONG);
  const [planDasar, setPlanDasar] = useState(null);
  const [soapLengkap, setSoapLengkap] = useState(false);
  const [titikDiubah, setTitikDiubah] = useState(false);
  const [nyeriSalinan, setNyeriSalinan] = useState(null); // nyeri SOAP yang disalin, untuk pembanding
  // Hanya satu bagian S/O/A/P yang terbuka supaya form tidak panjang; tiga lainnya mengecil. Isiannya tetap terpasang, hanya disembunyikan.
  const [bagianBuka, setBagianBuka] = useState('subjective');
  const naikkanRef = useRef(null);
  const ketukBagian = (key) => { naikkanRef.current = bagianBuka === key ? null : key; setBagianBuka(bagianBuka === key ? null : key); };
  // Bagian di atasnya ikut mengecil, jadi judul yang baru diketuk dibawa kembali ke atas layar.
  useLayoutEffect(() => {
    if (naikkanRef.current) document.getElementById(`soap-sec-${naikkanRef.current}`)?.scrollIntoView({ block: 'start' });
    naikkanRef.current = null;
  }, [bagianBuka]);
  // Menuju satu isian: bagian yang memuatnya dibuka dulu, karena isian di bagian yang mengecil tidak bisa digulir. id boleh fungsi pencari elemen.
  const tuju = (id, block = 'start') => {
    const cari = () => (typeof id === 'function' ? id() : document.getElementById(id));
    const bagian = cari()?.closest('[id^="soap-sec-"]');
    if (bagian) setBagianBuka(bagian.id.slice('soap-sec-'.length));
    setTimeout(() => cari()?.scrollIntoView({ behavior: 'smooth', block }), 80);
  };
  const [adaRekaman, setAdaRekaman] = useState(false); // rekaman di Subjective yang belum dimasukkan
  // Draf otomatis: isian disimpan di perangkat supaya tidak hilang bila halaman ter-refresh,
  // browser dimatikan sistem, atau layar mati sebelum sempat disimpan.
  const draftKey = soapDraftKey(therapist?.id, dailyRecapId || recordId || paramPatientId || 'new');
  const [pendingDraft, setPendingDraft] = useState(() => loadSoapDraft(soapDraftKey(therapist?.id, dailyRecapId || recordId || paramPatientId || 'new')));
  // Rekaman anamnesis hanya disimpan bila pasiennya pasti, supaya tidak terbawa ke pasien lain.
  const rekamKey = draftKey && (dailyRecapId || recordId || (paramPatientId && paramPatientId !== 'select')) ? `${draftKey}:anamnesis` : null;
  const rekamanRef = useRef({}); // rekaman yang belum dimasukkan ke SOAP
  const draftRef = useRef(null);
  const baselineRef = useRef(null); // isi record yang baru dimuat dari server (mode edit)
  const savedRef = useRef(false);
  // Gagal simpan karena jaringan: pulau sesi tetap merah sampai tersimpan, ketukannya mengulang simpan dari sini.
  const idGagal = `gagal:${draftKey}`;
  const kirimRef = useRef(null), sibukRef = useRef(false), gagalSejak = useRef(null);
  useEffect(() => () => { kirimRef.current = null; }, []); // form ditutup: ketukan membuka formnya lagi
  useEffect(() => { loadFontStylesheet('plus-jakarta-sans', 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600&display=swap'); }, []);
  const [formData, setFormData] = useState({
    patient_id: (paramPatientId !== 'select' && isValidUUID(paramPatientId)) ? paramPatientId : '',
    daily_recap_id: null,
    subjective: '',
    objective: '',
    assessment: '',
    plan: '',
    plan_data: null,
    pain_map: null,
    diagnosis_region: null,
    lab_radiology_data: null,
    education: '',
    record_type: 'DAILY_EVALUATION'
  });

  // SOAP untuk sesi ini sudah ada (mis. diagnosa belum masuk ke rekap): buka sebagai edit,
  // bukan buat baru, supaya simpan tidak ditolak "SOAP sudah ada untuk recap ini".
  useEffect(() => {
    if (recordId || !dailyRecapId || !isValidUUID(dailyRecapId)) return undefined;
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('medical_records')
        .select('id')
        .eq('daily_recap_id', dailyRecapId)
        .order('created_at', { ascending: false })
        .limit(1);
      if (cancelled || !data?.[0]?.id) return;
      const next = new URLSearchParams(searchParams);
      next.set('recordId', data[0].id);
      navigate({ search: `?${next.toString()}` }, { replace: true });
    })();
    return () => { cancelled = true; };
  }, [recordId, dailyRecapId]);

  useEffect(() => {
    if (therapist?.id) {
       loadPatients();
       if (recordId && isValidUUID(recordId)) {
         loadExistingRecord(recordId);
       }
    }
  }, [therapist, recordId, paramPatientId]);

  useEffect(() => {
    // Strict check for patient ID from params
    if (paramPatientId && !['select', 'guest'].includes(paramPatientId)) {
        const validation = validatePatientId(paramPatientId, 'MedicalRecordForm Param Check');
        if (validation.valid) {
            setFormData(prev => ({ ...prev, patient_id: paramPatientId }));
        } else {
            console.error("Invalid patientId param:", paramPatientId);
            // Optional: Redirect or show error, but better to just not set invalid ID
        }
    }
  }, [paramPatientId]);

  useEffect(() => {
    if (formData.patient_id && isValidUUID(formData.patient_id)) {
      const pid = formData.patient_id;
      let cancelled = false;
      // Onset dibaca dari Subjective yang ditulis terapis ("sejak 2 minggu yang lalu") pada SOAP pertama
      // episode diagnosa berjalan (mundur sampai SOAP yang dijawab "diagnosa berbeda"). Bila tidak ada,
      // dipakai tanggal onset dari rekam medis lengkap.
      (async () => {
        const { data: records } = await getMedicalRecords({ patientId: pid, limit: 20 });
        if (cancelled) return;
        const sorted = [...(records || [])].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        const episode = [];
        for (const r of sorted) {
          if (r.id === recordId) continue;
          episode.push(r);
          if (r.soap_continuation === 'different') break;
        }
        for (const r of episode.reverse()) {
          const onset = deriveOnsetFromSubjective(r.subjective, r.created_at);
          if (onset) { setOnsetInfo({ complaint_onset_date: onset, derived: true }); return; }
        }
        const { data } = await getPatientOnsetInfo(pid);
        if (cancelled) return;
        setOnsetInfo(data?.complaint_onset_date ? data : null);
      })();
      return () => { cancelled = true; };
    } else {
      setOnsetInfo(null);
      return undefined;
    }
  }, [formData.patient_id, recordId]);

  // Home program yang lebih baru dari SOAP terakhir: latihannya yang disalin, supaya SOAP kunjungan ini
  // tidak mengembalikan latihan lama ke portal pasien.
  useEffect(() => {
    setHomeProgram(null);
    homeProgramLoad.current = null;
    if (!isValidUUID(formData.patient_id)) return undefined;
    let cancelled = false;
    homeProgramLoad.current = (async () => {
      const { data: program } = await getCurrentProgram(formData.patient_id);
      if (cancelled || program?.source !== 'home') return null;
      const { data: lib } = await getPlanExercisesByIds(exerciseIdsOf(program.plan_data));
      const loaded = { ...program, lib: lib || {} };
      if (!cancelled) setHomeProgram(loaded);
      return loaded;
    })().catch(() => null);
    return () => { cancelled = true; };
  }, [formData.patient_id]);

  // Diagnosa disimpan di daily_recaps (satu sumber) sehingga otomatis tampil
  // di Daily Recaps admin/owner, dan sebaliknya yang diisi admin tampil di sini.
  const linkedRecapId = formData.daily_recap_id || dailyRecapId;
  // Pasien guest: kunjungannya belum tertaut ke data pasien. SOAP tersimpan di recap-nya dan ikut ke pasien setelah admin mendaftarkan (server).
  const pasienRecap = recapInfo ? recapInfo.actual_patient_id || recapInfo.patient_id : null;
  const guest = !isValidUUID(formData.patient_id) && !!recapInfo && !pasienRecap;
  const tanpaPasien = !formData.patient_id && !guest;
  useEffect(() => {
    if (paramPatientId === 'guest' && isValidUUID(pasienRecap)) navigate(`${basePath}/new/${pasienRecap}${location.search}`, { replace: true });
  }, [paramPatientId, pasienRecap]);

  useEffect(() => {
    getDiagnosisOptions().then(({ data }) => setDiagnosisOptions(data || []));
    fetchNprsRequiredDiagnosisIds().then(setNprsRequiredIds);
  }, []);

  useEffect(() => {
    if (!linkedRecapId || !isValidUUID(linkedRecapId)) return;
    supabase
      .from('daily_recaps')
      .select('patient_id, actual_patient_id, guest_name, diagnosis, recap_date, invoice_created_at, soap_completed_at, package_tracking_id, package_tracking:package_tracking_id(package_name), bypass_package_id, amount, amount_original, start_time, created_at, appointment:appointments!appointment_id(appointment_date, is_homecare, guest_gender)')
      .eq('id', linkedRecapId)
      .maybeSingle()
      .then(({ data }) => {
        const dx = normalizeDiagnosis(data?.diagnosis);
        setDxAwal(dx);
        setDiagnosis(dx);
        setRecapInfo(data || null);
      });
  }, [linkedRecapId, recapTick]);

  useEffect(() => {
    if (!linkedRecapId || !isValidUUID(linkedRecapId) || !recapInfo?.package_tracking_id) { setPkgMaxDiag(2); return; }
    supabase.rpc('package_max_diagnoses', { p_recap_id: linkedRecapId })
      .then(({ data }) => setPkgMaxDiag(Number(data) === 1 ? 1 : 2));
  }, [linkedRecapId, recapInfo?.package_tracking_id]);

  // Tanda vital yang diinput admin di Daily Recap atau terapis di pulau sesi (tertaut lewat daily_recap_id).
  const [recapVitals, setRecapVitals] = useState(null);
  useEffect(() => {
    if (!linkedRecapId || !isValidUUID(linkedRecapId)) { setRecapVitals(null); return undefined; }
    let cancelled = false;
    const muat = () => fetchRecapVitals(linkedRecapId).then((row) => { if (!cancelled) setRecapVitals(row); });
    muat();
    window.addEventListener('medical-record-updated', muat);
    return () => { cancelled = true; window.removeEventListener('medical-record-updated', muat); };
  }, [linkedRecapId]);
  const vitalsLine = formatVitalsLine(recapVitals);
  const [ttvBuka, setTtvBuka] = useState(false);
  // Lab dan rontgen dari SOAP sebelumnya, apa pun diagnosanya.
  const [labLalu, setLabLalu] = useState([]);
  useEffect(() => {
    setLabLalu([]);
    if (!isValidUUID(formData.patient_id)) return undefined;
    let cancelled = false;
    supabase.from('medical_records').select('id, created_at, lab_radiology_data').eq('patient_id', formData.patient_id).not('lab_radiology_data', 'is', null).order('created_at', { ascending: false }).limit(10)
      .then(({ data }) => { if (!cancelled) setLabLalu((data || []).filter((r) => r.id !== recordId && adaLab(r.lab_radiology_data)).slice(0, 5)); });
    return () => { cancelled = true; };
  }, [formData.patient_id, recordId]);

  useEffect(() => {
    getSubjectiveVariables().then(({ data }) => {
      setTemplateVariables(Object.fromEntries((data || []).map((v) => [v.key, v])));
    });
  }, []);

  useEffect(() => {
    getSubjectiveVariables().then(({ data }) => {
      setTemplateVariables(Object.fromEntries((data || []).map((v) => [v.key, v])));
    });
  }, []);

  // Template Subjective untuk diagnosa terpilih (hanya yang belum pernah dimuat).
  useEffect(() => {
    const missing = diagnosis.filter((d) => isValidUUID(d) && !(d in templateCache));
    if (missing.length === 0) return;
    getDiagnosisSubjectiveTemplates(missing).then(({ data }) => {
      setTemplateCache((prev) => {
        const next = { ...prev };
        missing.forEach((id) => { next[id] = null; });
        (data || []).forEach((row) => { next[row.id] = { label: row.label, template: row.subjective_template, objective: row.objective_template, assessment: row.assessment_template }; });
        return next;
      });
    });
  }, [diagnosis, templateCache]);

  // Hanya untuk Recovery (DOMS) di luar paket dan PDF pasien, yang memuat nama dan alamat Kaffah. SOAP-nya sama di semua klinik.
  const isKaffahClinic = (userDetails?.clinic_id || therapist?.clinic_id) === KAFFAH_CLINIC_ID;
  const lamaRef = useLamaSoap(!recordId);
  // Bagian tubuh per diagnosa. Sisi diagnosa pasca operasi mengikuti Data operasi.
  const sisiOperasi = postopEp.episode?.laterality || postopEp.draft.laterality;
  const region = useMemo(() => denganSisiOperasi(formData.diagnosis_region, sisiOperasi), [formData.diagnosis_region, sisiOperasi]);
  const perluBagian = (d) => !!infoBagian(templateCache[d]?.label);
  const isiBagian = (d, template) => (perluBagian(d) ? templateDenganBagian(template, region, templateCache[d].label) : template);
  // Kunci ikut bagian tubuh: isian template dikosongkan bila bagiannya diganti, supaya angka tidak pindah ke gerakan lain.
  const kunciTemplate = (d) => (perluBagian(d) ? `${d}:${JSON.stringify(bagianDari(region, templateCache[d].label))}` : d);
  // "Sama + keluhan baru": keluhan lama diisi di layar Sesi lanjutan, template hanya untuk keluhan barunya.
  const tambahan = continuation === 'same' && jenis === 'tambah';
  const dxTemplate = tambahan ? diagnosis.filter((d) => !prevDiagnosis.includes(d)) : diagnosis;
  const ttvWajib = !!linkedRecapId && ttvRequiredFor(sfSettings, recapInfo);
  const subjectiveTemplates = dxTemplate
    .map((d) => (templateCache[d]?.template ? { key: kunciTemplate(d), label: templateCache[d].label, template: isiBagian(d, templateCache[d].template) } : null))
    .filter(Boolean);
  const assessmentTemplateText = diagnosis
    .map((d) => templateCache[d]?.assessment)
    .filter(Boolean)
    .join('\n\n');
  const objectiveTemplates = dxTemplate
    .map((d) => (templateCache[d]?.objective ? { key: kunciTemplate(d), label: templateCache[d].label, template: isiSegmen((ukuranUtama(templateCache[d].label).jenis === 'wajah' ? templateTanpaWajah : String)(templateTanpaNyeri((ttvWajib ? templateTanpaVital : String)(isiBagian(d, templateCache[d].objective))))) } : null))
    .filter((t) => t?.template);

  // Sisi keluhan ditanyakan sekali di sini. Bila sudah diketahui dari bagian tubuh, Data operasi, atau gambar, tidak ditanyakan lagi.
  const [sisiPilih, setSisiPilih] = useState(null);
  const sisiDiagnosa = { right: 'kanan', left: 'kiri', bilateral: 'keduanya' }[sisiOperasi] || sisiBagian(dxTemplate.flatMap((d) => bagianDari(region, templateCache[d]?.label)));
  const sisi = sisiDiagnosa || sisiPilih || sisiTitik(formData.pain_map?.titik);
  const perluSisi = !sisiDiagnosa && !dxTemplate.some((d) => perluBagian(d)) && dxTemplate.some((d) => tanyaSisi(templateCache[d]?.template) || tanyaSisi(templateCache[d]?.objective));

  const latestGoals = latestRecord?.plan_data?.goals || null;
  // Latihan + dosis dari SOAP terakhir pasien, untuk tombol "Pakai program terakhir".
  const latestProgram = useMemo(() => {
    const pd = homeProgram?.plan_data || latestRecord?.plan_data;
    const items = programItemsOf(pd);
    return items.length ? items : null;
  }, [latestRecord, homeProgram]);
  const sfActive = isSoapFirstActiveOn(sfSettings, recapInfo?.recap_date);
  // Terkunci hanya bila invoice terbit DAN SOAP sudah selesai. Homecare boleh diinvoice sebelum SOAP
  // diisi; SOAP pertamanya tetap harus bisa diisi (tersimpan sebagai SOAP baru, bukan revisi).
  // SOAP yang sudah tersimpan selalu lewat revisi: server menolak ubahan teksnya setelah invoice terbit.
  const sfLocked = sfActive && !!recapInfo?.invoice_created_at && (!!recapInfo?.soap_completed_at || !!recordId);
  // Pilih DOMS pada sesi lanjutan paket -> tawarkan Recovery di luar paket (kuota tidak terpotong).
  const domsSelected = isKaffahClinic && diagnosis.some((d) => (
    String(diagnosisOptions.find((o) => o.id === d || o.value === d)?.label || '').toLowerCase().startsWith('doms')
  ));
  // Paket RU: DOMS otomatis dihitung Recovery, jadi tidak perlu memilih "di luar paket".
  const isRuPackage = /\sRU$/i.test(String(recapInfo?.package_tracking?.package_name || '').trim());
  const packageFollowup = !!recapInfo?.package_tracking_id && !isRuPackage && !(Number(recapInfo?.amount_original ?? recapInfo?.amount ?? 0) > 0);
  const isOutsidePackage = isKaffahClinic && !!recapInfo?.bypass_package_id;
  const askOutside = sfActive && domsSelected && packageFollowup && !sfLocked;
  // Lokasi nyeri di gambar tubuh. Gambar mengikuti jenis kelamin pasien; tanda yang sudah ada memakai gambar saat ditandai.
  const [patientGender, setPatientGender] = useState(undefined); // undefined = belum terbaca
  useEffect(() => {
    setPatientGender(undefined);
    if (guest) { setPatientGender(normalizeGender(recapInfo.appointment?.guest_gender) || null); return undefined; }
    if (!isValidUUID(formData.patient_id)) return undefined;
    let cancelled = false;
    supabase.from('patients').select('gender').eq('id', formData.patient_id).maybeSingle()
      .then(({ data }) => { if (!cancelled) setPatientGender(normalizeGender(data?.gender)); });
    return () => { cancelled = true; };
  }, [formData.patient_id, guest]);
  const painMarks = formData.pain_map?.titik || [];
  const painBody = (painMarks.length > 0 && formData.pain_map.badan) || (patientGender === 'L' ? 'pria' : 'wanita');
  const ubahTitik = (titik) => setFormData((prev) => ({
    ...prev,
    pain_map: titik.length > 0 ? { badan: painBody, titik } : null,
    subjective: tulisLokasi(prev.subjective, titik),
  }));
  const templatesOf = (key) => (key === 'subjective' ? subjectiveTemplates : key === 'objective' ? objectiveTemplates : []);
  // Template tertutup sampai ikonnya diketuk; Subjective dan Objective boleh langsung diketik atau didikte.

  const diagnosisLabels = useMemo(() => diagnosis
    .map((d) => {
      const opt = diagnosisOptions.find((o) => o.id === d || o.value === d);
      if (opt) return opt.label;
      return isValidUUID(d) ? null : d;
    })
    .filter(Boolean), [diagnosis, diagnosisOptions]);
  // Diagnosa umum (Joint stiffness, Myalgia, ...) wajib menyebut bagian tubuhnya: namanya ikut di Assessment,
  // latihan dan edukasi mengikuti bagian itu.
  const labelsUmum = useMemo(() => [...new Set(diagnosisLabels.filter(infoBagian))], [diagnosisLabels]);
  const labelsBagian = useMemo(() => diagnosisLabels.map((l) => labelDenganBagian(l, region, { klinis: true })), [diagnosisLabels, region]);
  const labelsCari = useMemo(() => (labelsUmum.length ? labelPencarian(diagnosisLabels, region) : diagnosisLabels), [labelsUmum, diagnosisLabels, region]);
  const umumKurang = labelsUmum.find((l) => bagianKurang(region, l) && !(sfLocked && dxAwal.some((d) => diagnosisOptions.find((o) => o.id === d)?.label === l)));
  const operasiUmum = [...new Set(diagnosisLabels.filter(pilihanOperasi))];
  const idBagian = (label) => `soap-bagian-${kunciDiagnosa(label).replace(/\W+/g, '-')}`;
  // Diagnosa pasca operasi mengganti template: data operasi sekali isi + Objective berupa daftar pengukuran.
  const postopSelected = diagnosisLabels.some(isPostopLabel);
  const handlePostopMeasures = ({ lines, values, defs, reset }) => {
    setPostopMeasure({ values, defs });
    setFormData((prev) => ({ ...prev, objective: reset ? stripMeasureBlock(prev.objective) : applyMeasureBlock(prev.objective, lines) }));
  };
  // Tengah patella, 10 cm atas, dan 10 cm bawah juga menjadi pengukuran episode (KODE_POSTOP).
  const ukurPostop = postopSelected ? gabungUkurPostop(postopMeasure.values, formData.objective, { right: 'kanan', left: 'kiri' }[sisiOperasi]) : {};
  const tanggalOperasi = postopEp.episode?.surgery_date || postopEp.draft.surgery_date || null;
  const mingguOperasi = postopSelected ? weeksSince(tanggalOperasi, String(recapInfo?.recap_date || '').slice(0, 10) || todayWita()) : null;
  // Fase setelah operasi (buktiFase.js): syaratnya dinilai dari Objective hari ini, keputusan terapis satu baris di Assessment.
  const kodeOperasi = postopSelected && !postopEp.loading
    ? effectiveProcedureCode(postopEp.episode || { procedure_name: diagnosisLabels.filter(isPostopLabel).map((l) => labelDenganBagian(l, region)).join(' + ') }) : null;
  const protokol = useFaseOperasi(kodeOperasi, postopEp.episode);
  const faseDipilih = bacaFase(formData.assessment);
  const urutanFase = protokol.fase.findIndex((f) => f.key === postopEp.episode?.phase_key) + 1;
  const faseKini = faseDipilih?.dari || urutanFase || 1;
  const barisFase = nilaiSyarat(kodeOperasi, { dari: faseKini, objective: formData.objective, nilai: ukurPostop, minggu: mingguOperasi });
  const usulan = usulanFase(kodeOperasi, barisFase, { dari: faseKini, minggu: mingguOperasi, bahaya: bacaRedFlag(formData.subjective) === 'ada' });
  // Fase kasus mengikuti SOAP terbaru; menyunting SOAP lama tidak boleh memundurkannya.
  const soapLama = !!recordId && !!latestRecord && new Date(latestRecord.created_at) > new Date(baselineRef.current?.created_at || 0);
  const faseDiubah = useRef(false); // fase kasus hanya berubah bila keputusannya disentuh di form ini
  const tulisKeputusan = (assessment, fase) => tulisFase(assessment, fase, { minggu: mingguOperasi, baris: fase?.arah === 'turun' ? [] : barisFase });
  const pilihFase = (fase) => {
    faseDiubah.current = true;
    setFormData((prev) => ({ ...prev, assessment: tulisKeputusan(prev.assessment, fase) }));
  };
  // Temuan diubah setelah fase ditetapkan: barisnya ikut. Menunggu pengukuran sesi ini selesai dimuat.
  const barisKeputusan = faseDipilih && !sfLocked && protokol.status === 'siap' && postopMeasure.defs.length > 0
    ? tulisKeputusan('', { ...faseDipilih, alasan: perluAlasan(faseDipilih.arah, usulan) ? faseDipilih.alasan : '' }) : null;
  useEffect(() => {
    if (!barisKeputusan) return;
    setFormData((prev) => {
      if (!bacaFase(prev.assessment)) return prev;
      const assessment = denganFase(tanpaFase(prev.assessment), barisKeputusan);
      return assessment === prev.assessment ? prev : { ...prev, assessment };
    });
  }, [barisKeputusan]);
  const goalSuggestions = useMemo(
    // Sesi lanjutan: S dan O hanya berisi perubahan, jadi temuan kunjungan lalu ikut dibaca untuk saran target.
    () => suggestGoals({
      subjective: formData.subjective || '',
      objective: tanpaBukti(formData.objective),
      subjectiveLalu: (continuation === 'same' && latestRecord?.subjective) || '',
      objectiveLalu: (continuation === 'same' && tanpaBukti(latestRecord?.objective)) || '',
      diagnoses: labelsBagian,
      mingguOperasi,
    }),
    [formData.subjective, formData.objective, labelsBagian, continuation, latestRecord, mingguOperasi],
  );

  // Judul resmi kode ICF dimuat dari database sesuai kode yang terdeteksi.
  const [icfTitles, setIcfTitles] = useState({});

  useEffect(() => {
    if (!assessmentAuto) return undefined;
    const susun = (teks) => setFormData((prev) => {
      const assessment = denganFase(teks, prev.assessment);
      return prev.assessment === assessment ? prev : { ...prev, assessment };
    });
    // Diagnosa terpilih yang punya template Assessment: pakai teks template itu.
    if (assessmentTemplateText) {
      susun(assessmentTemplateText);
      return undefined;
    }
    if (isDiagnosisMode) {
      // Satu diagnosa ditulis langsung; lebih dari satu dipisah per baris tanpa nomor.
      const text = labelsBagian.join('\n');
      susun(text);
      return undefined;
    }
    const timer = setTimeout(() => {
      const input = { subjective: formData.subjective, objective: tanpaBukti(formData.objective), diagnoses: labelsBagian };
      const missing = icfCodesOf(analyzeIcf(input)).filter((c) => !(c in icfTitles));
      if (missing.length) {
        getIcfTitles(missing).then(({ data }) => setIcfTitles((prev) => ({ ...prev, ...Object.fromEntries(missing.map((c) => [c, null])), ...data })));
      }
      const text = generateIcfAssessment({ ...input, titles: icfTitles });
      susun(text);
    }, 500);
    return () => clearTimeout(timer);
  }, [assessmentAuto, assessmentTemplateText, isDiagnosisMode, formData.subjective, formData.objective, labelsBagian, icfTitles]);

  useEffect(() => {
    const keys = labelsCari.map((l) => String(l).trim().toLowerCase());
    const missing = [...new Set(keys.filter((k) => !(k in eduEntries)))];
    if (missing.length === 0) return;
    getEducationForDiagnoses(missing).then(({ data }) => {
      setEduEntries((prev) => ({ ...prev, ...Object.fromEntries(missing.map((k) => [k, null])), ...data }));
    });
  }, [labelsCari, eduEntries]);

  useEffect(() => {
    if (!educationAuto) return;
    const entries = labelsCari.map((l) => eduEntries[String(l).trim().toLowerCase()]).filter(Boolean);
    const text = buildEducationText(entries, homeExercises);
    setFormData((prev) => (prev.education === text ? prev : { ...prev, education: text }));
  }, [educationAuto, labelsCari, eduEntries, homeExercises]);

  const canAutoAssess = assessmentTemplateText ? true : isDiagnosisMode ? diagnosisLabels.length > 0 : !!(formData.subjective.trim() && formData.objective.trim());

  const regenerateAssessment = () => {
    setAssessmentAuto(true);
    toast({
      title: isDiagnosisMode ? 'Assessment diisi ulang' : 'Assessment ICF disusun ulang',
      description: isDiagnosisMode ? 'Dibuat dari diagnosa terpilih. Silakan cek dan sesuaikan.' : 'Dibuat dari Subjective & Objective terbaru. Silakan cek dan sesuaikan.',
      className: 'bg-blue-50 border-blue-200 text-blue-800',
    });
  };

  // Teks yang boleh diganti template: salinan kunjungan lalu (terapi lanjutan), isi SOAP yang
  // sedang diedit, atau hasil template sebelumnya. Template yang dipilih ulang menggantikan teks
  // ini, bukan ditumpuk di bawahnya, supaya SOAP tidak ganda.
  const [templateBase, setTemplateBase] = useState({});

  const handleApplyTemplate = (field) => (text, { replace }) => {
    // Baris lokasi nyeri berasal dari gambar tubuh: disisihkan dulu, lalu dipasang lagi di hasilnya.
    const marks = field === 'subjective' ? painMarks : [];
    // Begitu juga baris nyeri dan rasa raba per dermatom di Objective.
    const tetap = field === 'objective' ? pisahTetap(formData.objective).baris : '';
    const strip = (t) => (field === 'objective' ? pisahTetap(t).sisa.trim() : field === 'subjective' && (marks.length > 0 || !adaLokasi(formData.subjective)) ? tulisLokasi(t, []) : (t || '').trim());
    const existing = strip(formData[field]);
    const base = strip(templateBase[field]);
    const replacesBase = !!existing && !!base && existing.startsWith(base);
    // Tambahan terapis setelah teks itu (mis. baris Update Kondisi) tetap dipertahankan.
    const extra = replacesBase ? existing.slice(base.length).trim() : '';
    const appends = !replacesBase && !replace && !!existing;
    const filled = appends ? `${existing}\n\n${text}` : extra ? `${text}\n${extra}` : text;
    const next = marks.length > 0 ? tulisLokasi(filled, marks) : tetap ? `${filled}\n${tetap}` : filled;
    setFormData((prev) => {
      const isi = { ...prev, [field]: next };
      // Isi lama yang diganti bisa memuat angka nyeri; templatenya tidak lagi menanyakannya.
      const nyeri = field === 'objective' && !isContinuing ? bacaNyeri(prev) : null;
      return nyeri !== null && bacaNyeri(isi) === null ? { ...isi, ...tulisNyeri(isi, nyeri) } : isi;
    });
    setTemplateBase((prev) => ({ ...prev, [field]: appends ? null : text }));
    toast({
      title: appends ? 'Template ditambahkan' : `${field === 'objective' ? 'Objective' : 'Subjective'} terisi`,
      description: replacesBase ? 'Template menggantikan isi sebelumnya.' : 'Silakan cek dan lengkapi bila perlu.',
      className: 'bg-blue-50 border-blue-200 text-blue-800',
    });
  };

  const loadExistingRecord = async (id) => {
  setInitialLoading(true);
  try {
    const { data, error } = await supabase
      .from('medical_records')
      .select(`
        *,
        patient:patients (
          id,
          full_name,
          medical_record_number
        )
      `)
      .eq('id', id)
      .single();

    if (error) throw error;

    // Assessment yang sudah ada dianggap hasil edit terapis: jangan ditimpa otomatis.
    setAssessmentAuto(!(data.assessment || '').trim());
    setEducationAuto(!(data.education || '').trim());

    // Isi lama boleh diganti template yang dipilih ulang saat edit, bukan ditumpuk.
    setTemplateBase({ subjective: data.subjective || '', objective: data.objective || '' });

    // Isi form SOAP
    setFormData({
      patient_id: data.patient_id || (isValidUUID(paramPatientId) ? paramPatientId : ''),
      daily_recap_id: data.daily_recap_id || null,
      subjective: data.subjective || '',
      objective: data.objective || '',
      assessment: data.assessment || '',
      plan: data.plan || '',
      // Record lama (teks saja) tampil sebagai catatan tambahan di checklist.
      plan_data: data.plan_data || (data.plan ? { notes: data.plan } : null),
      pain_map: data.pain_map || null,
      diagnosis_region: data.diagnosis_region || null,
      education: data.education || '',
      lab_radiology_data: data.lab_radiology_data || null,
      record_type: data.record_type || 'SOAP'
    });

    baselineRef.current = { subjective: data.subjective || '', objective: data.objective || '', assessment: data.assessment || '', plan: data.plan || '', plan_data: data.plan_data || null, education: data.education || '', created_at: data.created_at, soap_continuation: data.soap_continuation };

    // Pastikan dropdown memiliki data pasien yang sedang diedit
    if (data.patient) {
      setPatients(prev => {
        const exists = prev.some(p => p.id === data.patient.id);
        if (exists) return prev;
        return [
          {
            id: data.patient.id,
            value: data.patient.id,
            label: data.patient.full_name,
            full_name: data.patient.full_name,
            medical_record_number: data.patient.medical_record_number,
            phone: data.patient.phone || ''
          },
          ...prev
        ];
      });
    }

  } catch (err) {
    console.error("Failed to load existing record:", err);

    toast({
      variant: "destructive",
      title: "Gagal",
      description: "Gagal memuat data record."
    });

  } finally {
    setInitialLoading(false);
  }
};
  const loadPatients = async () => {
    try {
        let data = [];
        if (paramPatientId && paramPatientId !== 'select' && isValidUUID(paramPatientId)) {
           const { data: allPatients } = await getPatients();
           data = allPatients || [];

           // getPatients() hanya mengembalikan 50 pasien aktif teratas (alfabetis),
           // jadi pasien yang sedang dibuatkan catatan bisa saja tidak ikut ter-load
           // (muncul sebagai UUID mentah di dropdown). Pastikan dia selalu ada di daftar.
           if (!data.some(p => p.id === paramPatientId)) {
             const { data: targetPatient } = await getPatientById(paramPatientId);
             if (targetPatient) {
               data = [
                 {
                   id: targetPatient.id,
                   value: targetPatient.id,
                   label: targetPatient.full_name,
                   full_name: targetPatient.full_name,
                   medical_record_number: targetPatient.medical_record_number,
                   phone: targetPatient.phone || ''
                 },
                 ...data
               ];
             }
           }
        } else {
           const { data: assigned } = await getTherapistPatients(therapist.id);
           data = assigned || [];
        }
        setPatients(data || []);
    } catch (err) {
        console.error("Failed to load patients:", err);
    }
  };

  // Bagian tubuh dan istilah milik diagnosa yang sudah dilepas tidak ikut disimpan.
  const isiSimpan = () => {
    const plan_data = rapikanAktivitas(rapikanPlan(capaian.length ? { ...formData.plan_data, goals: capaian.map((x) => x.goal) } : formData.plan_data), diagnosisLabels);
    return {
    ...formData, plan_data,
    subjective: tulisAktivitas(formData.subjective, plan_data),
    // Tanda vital hari ini masuk sendiri ke Objective; barisnya di SOAP tersimpan mengikuti catatan TTV terbaru.
    objective: vitalsLine && (!recordId || adaVital(formData.objective)) ? pasangVital(formData.objective, vitalsLine) : formData.objective,
    diagnosis_region: diagnosisLabels.length ? regionDisimpan(region, diagnosisLabels) : region,
    };
  };

  // Tipe layanan diturunkan dari parent diagnosa (sama seperti form rekap admin);
  // tanpa ini rekap yang diagnosanya diisi terapis lewat SOAP tidak punya tipe layanan.
  const tipeLayanan = () => {
    const selected = diagnosis.map((id) => diagnosisOptions.find((o) => o.id === id || o.value === id)).filter(Boolean);
    if (selected.length <= 2) return selected[0]?.parent_id || null;
    const freq = {};
    selected.forEach((o) => { if (o.parent_id) freq[o.parent_id] = (freq[o.parent_id] || 0) + 1; });
    return Object.keys(freq).reduce((a, b) => (freq[a] >= freq[b] ? a : b), null);
  };

  // SOAP pasca operasi: buat episode bila belum ada, lalu simpan pengukuran sesi ini.
  const simpanUkuranPostop = async () => {
    if (!postopSelected || !isValidUUID(formData.patient_id)) return;
    try {
      const clinicId = userDetails?.clinic_id || therapist?.clinic_id;
      let episode = postopEp.episode;
      if (!episode) {
        const { data: created, error: epErr } = await createEpisodeFromSoap({
          clinicId, therapistId: therapist?.id, patientId: formData.patient_id,
          labels: diagnosisLabels.filter(isPostopLabel).map((l) => labelDenganBagian(l, region, { klinis: true, sisi: false })),
          laterality: postopEp.draft.laterality, surgeryDate: postopEp.draft.surgery_date,
        });
        if (epErr) throw epErr;
        episode = created;
      } else {
        const nama = diagnosisLabels.reduce((n, l) => namaKasusBaru({ ...episode, procedure_name: n }, l, labelDenganBagian(l, region)) || n, episode.procedure_name);
        if (nama !== episode.procedure_name) {
          const { error: namaErr } = await perbaruiNamaKasus(episode, nama);
          if (namaErr) throw namaErr;
        }
      }
      const keFase = faseDiubah.current && !soapLama && protokol.fase[(bacaFase(formData.assessment)?.ke || 0) - 1]?.key;
      if (keFase && keFase !== episode.phase_key) {
        const { error: faseErr } = await tetapkanFase(episode.id, keFase);
        if (faseErr) throw faseErr;
      }
      const { error: mErr } = await saveSoapMeasurements({
        clinicId, episodeId: episode.id, recapId: linkedRecapId && isValidUUID(linkedRecapId) ? linkedRecapId : null,
        defs: postopMeasure.defs, values: ukurPostop, userId: authUser?.id, date: dateParam || String(recapInfo?.recap_date || '').slice(0, 10) || undefined,
      });
      if (mErr) throw mErr;
    } catch (postopErr) {
      toast({ variant: "destructive", title: "SOAP tersimpan, tapi data operasi/pengukuran belum masuk", description: `${postopErr.message} Buka SOAP ini lagi lalu simpan ulang.` });
    }
  };

  const namaPasien = guest ? recapInfo.guest_name || 'Pasien baru' : patients.find((p) => p.id === formData.patient_id)?.full_name || '';

  const submitRevision = async () => {
    if (reviseReason.trim().length < 5) {
      toast({ variant: "destructive", title: "Alasan wajib diisi", description: "Tulis alasan revisi minimal 5 karakter." });
      return;
    }
    setRevising(true);
    try {
      const data = isiSimpan();
      const hasil = await reviseLockedSoap({
        recordId,
        isi: {
          ...Object.fromEntries(['subjective', 'objective', 'assessment', 'plan', 'education', 'plan_data', 'pain_map', 'diagnosis_region', 'lab_radiology_data'].map((k) => [k, data[k] ?? null])),
          ...(diagnosis.length > 0 ? { diagnosis, service_type: tipeLayanan() || '' } : {}),
        },
        reason: reviseReason.trim(),
      });
      await simpanUkuranPostop();
      if (hasil.billing_note || !kabari({ id: `soap:${linkedRecapId}`, nada: 'hijau', ikon: 'cek', judul: 'Revisi SOAP tersimpan', isi: namaPasien, sesi: linkedRecapId, depan: true })) toast({ title: "Revisi tersimpan", description: hasil.billing_note ? "Admin diminta mengecek tagihannya. Invoice tidak berubah." : undefined });
      cabutKabar(idGagal);
      setReviseOpen(false);
      savedRef.current = true;
      window.dispatchEvent(new CustomEvent('medical-record-updated', { detail: { patientId: formData.patient_id } }));
      navigate(-1);
    } catch (err) {
      toast({ variant: "destructive", title: "Gagal merevisi", description: err.message });
    } finally {
      setRevising(false);
    }
  };

  const submitUndoOutside = async () => {
    const reason = undoReason.trim();
    if (reason.length < 5) {
      toast({ variant: "destructive", title: "Alasan wajib diisi", description: "Tulis alasan minimal 5 karakter." });
      return;
    }
    setUndoBusy(true);
    try {
      if (recapInfo?.invoice_created_at) {
        await requestOverride({ kind: 'recovery_outside_package', recapId: linkedRecapId, reason, payload: { outside: false } });
        toast({ title: "Pengajuan terkirim" });
      } else {
        await setRecoveryOutsidePackage({ recapId: linkedRecapId, outside: false, reason });
        toast({ title: "Dikembalikan ke paket", description: "Sesi ini kembali memotong kuota paket." });
        setRecapTick((t) => t + 1);
      }
      setUndoOpen(false);
      setUndoReason('');
    } catch (err) {
      toast({ variant: "destructive", title: "Gagal", description: err.message });
    } finally {
      setUndoBusy(false);
    }
  };

  // ── Pengecekan isi SOAP (cekSoap.js) ──
  const [cekAktif, setCekAktif] = useState(false); // menyala setelah simpan ditolak, lalu mengikuti ketikan
  const [cekResep, setCekResep] = useState(null); // id latihan yang harus dicek sebelum simpan
  const resepOk = useRef('');
  const [tanyaCek, setTanyaCek] = useState([]);
  const [simpanLagi, setSimpanLagi] = useState(false);
  const konteksCek = {
    labels: labelsBagian,
    lalu: recordId ? null : latestRecord,
    hariIni: String(recapInfo?.recap_date || dateParam || todayWita()).slice(0, 10),
    // Tanda vital yang dicatat di hari lain tidak dipakai sebagai pembanding.
    vital: recapVitals && recapInfo?.recap_date && clinicYmd(recapVitals.created_at) === String(recapInfo.recap_date).slice(0, 10)
      ? { sistolik: recapVitals.systolic, diastolik: recapVitals.diastolic, nadi: recapVitals.pulse, spo2: Math.trunc(recapVitals.spo2 || 0) } : null,
  };
  // Galat di pengecekan sendiri tidak boleh menahan SOAP pasien.
  const periksaIsi = () => {
    try { return temuanSimpan(formData, recordId ? baselineRef.current : null, konteksCek); } catch (err) { console.error('Pengecekan isi SOAP gagal:', err); return []; }
  };
  // Dipakai status di judul tiap bagian. handleSubmit tetap memeriksa ulang sendiri.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const temuanKini = useMemo(periksaIsi, [formData.subjective, formData.objective, formData.assessment, formData.plan, labelsBagian.join('|'), latestRecord, recapInfo, recapVitals, recordId]);
  const temuanTampil = cekAktif ? temuanKini : [];
  const bukaTemuan = (temuan) => {
    setCekAktif(true);
    setSoapLengkap(true);
    tuju(`soap-sec-${temuan[0].kolom}`);
  };

  const handleSubmit = async (e, forcedChoice) => {
    e?.preventDefault?.();
    if (sibukRef.current) return;
    
    // Strict Validation before submit
    if (paramPatientId === 'guest' && !recapInfo) {
      toast({ variant: "destructive", title: "Data kunjungan masih dimuat", description: "Tunggu sebentar lalu simpan lagi." });
      return;
    }
    if (!guest && handleUndefinedPatientId(formData.patient_id, 'FormSubmit')) {
        return;
    }
    if (guest && postopSelected) {
      toast({ variant: "destructive", title: "Pasien belum terdaftar", description: "Diagnosa pasca operasi baru bisa disimpan setelah admin mendaftarkan pasien." });
      return;
    }
    
    if (linkedRecapId && isValidUUID(linkedRecapId) && diagnosis.length === 0) {
      toast({ variant: "destructive", title: "Diagnosa wajib diisi", description: "Pilih minimal satu diagnosa." });
      return;
    }

    // Kalimatnya sengaja tanpa "wajib/pilih": pesan seperti itu ditempel otomatis di kolom template yang mirip (pesanError.js).
    if (umumKurang) {
      const { judul } = infoBagian(umumKurang);
      toast({ variant: "destructive", title: bagianKurang(region, umumKurang) === 'sisi' ? `Sisi kanan/kiri untuk ${umumKurang} masih kosong` : `${judul} masih kosong`, description: "Tandai di bawah Diagnosa." });
      document.getElementById(idBagian(umumKurang))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    if (postopSelected) {
      if (postopEp.loading) {
        toast({ variant: "destructive", title: "Data operasi masih dimuat", description: "Tunggu sebentar lalu simpan lagi." });
        return;
      }
      if (!postopEp.episode && (!postopEp.draft.surgery_date || !postopEp.draft.laterality)) {
        toast({ variant: "destructive", title: "Data operasi belum lengkap", description: "Isi sisi operasi dan tanggal operasi." });
        return;
      }
      if (!postopEp.episode && postopEp.draft.surgery_date > todayWita()) {
        toast({ variant: "destructive", title: "Tanggal operasi di masa depan", description: "Periksa kembali tanggal operasi." });
        return;
      }
      if (entriesToRows(postopMeasure.defs, ukurPostop).length === 0 && !adaLingkar(formData.objective)) {
        toast({ variant: "destructive", title: "Pengukuran belum diisi", description: "Isi minimal satu pengukuran di Objective." });
        tuju('soap-sec-objective');
        return;
      }
    }

    if (postopSelected) {
      const salah = postopMeasure.defs.find((d) => ukurSalah(d, postopMeasure.values[d.code]));
      if (salah) {
        toast({ variant: "destructive", title: `${salah.name}: periksa isiannya`, description: `${ukurSalah(salah, postopMeasure.values[salah.code])}.` });
        tuju('soap-sec-objective');
        return;
      }
    }

    if (kurangRingkas.length > 0) {
      setTandaiPlan(true);
      toast({ variant: "destructive", title: "SOAP belum lengkap", description: `Kurang: ${kurangRingkas.map((k) => k.teks).join(', ')}.` });
      tuju(kurangRingkas[0].id, kurangRingkas[0].id === 'lanjutan-konfirmasi' ? 'center' : 'start');
      return;
    }

    if (nrsMissing) {
      toast({ variant: "destructive", title: "NRS hari ini wajib diisi", description: "Kunjungan lalu sudah mencatat NRS. Pilih skala nyeri hari ini di kartu Lanjutan kilat." });
      document.getElementById('quick-followup')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    if (nprsRule.missing) {
      if (nprsRule.where === 'lanjutan') {
        toast({ variant: "destructive", title: "NPRS hari ini wajib diisi", description: "Diagnosa ini wajib NPRS. Pilih skala nyeri hari ini di kartu Lanjutan kilat." });
        document.getElementById('quick-followup')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (nprsRule.where === 'postop') {
        toast({ variant: "destructive", title: "NPRS wajib diisi", description: "Diagnosa ini wajib NPRS. Isi pengukuran NPRS di Objective." });
        tuju('soap-sec-objective');
      } else {
        toast({ variant: "destructive", title: "NPRS wajib diisi", description: "Pilih angka nyeri hari ini di Subjective." });
        tuju('soap-sec-subjective');
      }
      return;
    }

    if (ukuranBelum.length > 0) {
      const u = ukuranBelum[0];
      setTandaiPlan(true);
      toast({ variant: "destructive", title: `${namaUkuran(u)} belum ${u.jenis === 'wajah' ? 'lengkap' : 'diisi'}`, description: "Ini ukuran utama untuk diagnosa pasien." });
      tuju(tempatUkuran(u), 'center');
      return;
    }

    if (lebihBelum.length > 0) {
      setTandaiPlan(true);
      toast({ variant: "destructive", title: "SOAP belum lengkap", description: `Kurang: ${lebihBelum.map((k) => k.teks).join(', ')}.` });
      tuju(lebihBelum[0].id);
      return;
    }

    if (redKurang) {
      setTandaiPlan(true);
      toast({ variant: "destructive", title: "Skrining red flag belum diisi", description: "Pilih di Subjective." });
      tuju('red-flag', 'center');
      return;
    }

    if (!formData.plan.trim()) {
      toast({ variant: "destructive", title: "Plan belum diisi", description: "Pilih minimal satu tindakan atau tulis catatan Plan." });
      tuju('soap-sec-plan');
      return;
    }

    if (sisaPlan.length > 0) {
      setTandaiPlan(true);
      setSoapLengkap(true);
      toast({ variant: "destructive", title: "Plan belum lengkap", description: `Kurang: ${sisaPlan.map((k) => k.teks).join(', ')}.` });
      // Yang belum diisi sudah bertanda merah; gulir ke tanda pertama.
      tuju(() => {
        const plan = document.getElementById('soap-sec-plan');
        return plan?.querySelector('.soap-daftar [role=alert]') || plan;
      }, 'center');
      return;
    }

    // Bagian yang mengecil tidak bisa difokuskan oleh validasi browser, jadi dicek di sini: yang kosong pertama dibuka.
    const emptySoap = ['subjective', 'objective', 'assessment'].filter((k) => !terisi(formData, k));
    if (emptySoap.length > 0) {
      setSoapLengkap(true);
      tuju(`soap-sec-${emptySoap[0]}`);
      toast({ variant: "destructive", title: "SOAP belum lengkap", description: `Lengkapi dulu: ${emptySoap.map((k) => ({ subjective: 'Subjective', objective: 'Objective', assessment: 'Assessment' }[k])).join(', ')}.` });
      return;
    }

    // Isi yang ngaco tidak bisa disimpan; yang janggal tapi bisa benar ditanyakan alasannya.
    const temuan = periksaIsi();
    const tolak = temuan.filter((t) => t.tingkat === 'tolak');
    if (tolak.length > 0) {
      bukaTemuan(tolak);
      toast({ variant: "destructive", title: "SOAP belum bisa disimpan", description: `Betulkan yang merah di ${[...new Set(tolak.map((t) => NAMA_KOLOM[t.kolom]))].join(' dan ')}.` });
      return;
    }
    if (temuan.length > 0) {
      setTanyaCek(temuan);
      return;
    }

    // Latihan baru atau berubah dicek dulu bersama videonya.
    const resepLama = recordId ? baselineRef.current?.plan_data : (homeProgram?.plan_data || latestRecord?.plan_data);
    const belumDicek = resepOk.current === formData.patient_id + tandaResep(formData.plan_data) ? [] : perluDicek(formData.plan_data, resepLama);
    if (belumDicek.length > 0) {
      setCekResep(belumDicek);
      return;
    }

    if (sfActive) {
      if (filledByAdmin) {
        toast({ variant: "destructive", title: "SOAP harus diisi terapis", description: "Di klinik ini SOAP hanya dapat diisi oleh terapis." });
        return;
      }
      if (diagnosis.length > 2) {
        toast({ variant: "destructive", title: "Diagnosa maksimal 2", description: "Pilih paling banyak dua diagnosa." });
        return;
      }
      if (diagnosis.length > pkgMaxDiag) {
        toast({ variant: "destructive", title: "Paket ini hanya 1 keluhan", description: "Pasien membeli paket untuk 1 keluhan, jadi hanya boleh 1 diagnosa. Untuk 2 keluhan, pasien perlu membayar tambahan (hubungi admin/owner)." });
        return;
      }
      const missing = [
        ['Subjective', formData.subjective],
        ['Objective', formData.objective],
        ['Assessment', formData.assessment],
        ['Plan', formData.plan],
      ].filter(([, v]) => !String(v || '').trim()).map(([k]) => k);
      if (missing.length > 0) {
        toast({ variant: "destructive", title: "SOAP belum lengkap", description: `Lengkapi dulu: ${missing.join(', ')}. SOAP dianggap selesai bila semua bagian terisi.` });
        return;
      }
      // Invoice sudah terbit: SOAP terkunci, perubahan harus lewat revisi beralasan.
      if (sfLocked && recordId && isValidUUID(recordId)) {
        setReviseReason('');
        setReviseOpen(true);
        return;
      }
    }

    // Sesi lanjutan paket + DOMS: terapis wajib memilih, tidak boleh memutus paket diam-diam.
    const outsideChoice = forcedChoice ?? outsideChoiceState;
    if (askOutside && outsideChoice === undefined) {
      setOutsideReminderOpen(true);
      return;
    }

    if (Object.values(rekamanRef.current).some(Boolean)
      && !(await confirmAction('Rekaman anamnesis belum dimasukkan ke SOAP dan akan terhapus. Simpan tanpa rekaman itu?', { confirmLabel: 'Simpan tanpa rekaman', cancelLabel: 'Kembali' }))) {
      tuju(() => document.querySelector('section[aria-label="Rekam anamnesis"]'), 'center');
      return;
    }

    setLoading(true);
    sibukRef.current = true;
    const mulaiSimpan = Date.now();
    try {
       const cleanData = isiSimpan();

       const payload = {
  ...cleanData,
  subjective: cleanData.subjective || '',
  objective: cleanData.objective || '',
  assessment: cleanData.assessment || '',
  plan: cleanData.plan || '',
  created_by: therapist.user_id,
  ...(filledByAdmin ? { filled_by_admin_id: authUser?.id } : {}),
};

// 🔥 HANYA CREATE MODE
const isCreate = !recordId;
if (isCreate) {
  payload.daily_recap_id = dailyRecapId;
}

       // Jawaban "diagnosa masih sama?" menentukan apakah portal pasien melanjutkan atau memulai progres baru.
       if (isCreate && continuation) payload.soap_continuation = continuation;

       if (dateParam && !recordId) {
          payload.created_at = `${dateParam}T12:00:00`;
       }

       // Ambil status kunci SEBELUM simpan, supaya bisa dibandingkan setelah
       // simpan untuk mendeteksi SOAP yang jadi ambang pembuka jadwal.
       let wasLocked = false;
       if (isCreate && therapist?.id) {
         const { data: lockStatus } = await getTherapistSoapLockStatus(therapist.id);
         wasLocked = !!lockStatus?.locked;
       }

       if (!isCreate && !payload.daily_recap_id) delete payload.daily_recap_id;
       // Guest: tautan ke pasien diisi server. Jangan mengirim kosong, supaya tautan yang baru dibuat admin tidak terhapus.
       if (!payload.patient_id) delete payload.patient_id;

       let result;
       if (recordId && isValidUUID(recordId)) {
         result = await updateMedicalRecord(recordId, payload);
       } else {
         result = await createMedicalRecord(payload);
         // Percobaan sebelumnya bisa sudah sampai ke server walaupun jawabannya putus. SOAP itu yang diperbarui, bukan dibuat lagi.
         if (result.error && gagalSejak.current) {
           const { data: masuk } = await supabase.from('medical_records').select('id').eq('daily_recap_id', payload.daily_recap_id)
             .eq('created_by', therapist.user_id).gte('created_at', new Date(gagalSejak.current).toISOString()).maybeSingle();
           const { created_at: _lewati, ...perbarui } = payload;
           if (masuk) result = await updateMedicalRecord(masuk.id, perbarui);
         }
       }

       if (result.error) throw result.error;

       const idBaru = Array.isArray(result.data) ? result.data[0]?.id : result.data?.id;
       if (isCreate) simpanLamaSoap({ recordId: idBaru, clinicId: userDetails?.clinic_id || therapist?.clinic_id, jenis: continuation ? jenis || (isContinuing ? 'lanjutan' : 'baru') : latestRecord ? 'baru' : 'pasien_baru', lama: lamaRef.current });

       // Tautkan diagnosa ke daily recap (terlihat oleh admin & owner)
       if (linkedRecapId && isValidUUID(linkedRecapId)) {
         const serviceParent = tipeLayanan();
         const recapUpdate = { diagnosis, updated_at: new Date().toISOString() };
         if (serviceParent) recapUpdate.service_type = serviceParent;
         // Coba ulang sampai 3x (jaringan putus-putus / update 0 baris tanpa error). SOAP sudah
         // tersimpan; tanpa diagnosa di rekap, SOAP tidak tercatat selesai dan pembayaran terkunci.
         let diagError = null;
         for (let attempt = 0; attempt < 3; attempt += 1) {
           if (attempt > 0) await new Promise((r) => setTimeout(r, 600 * attempt));
           const { data: updated, error } = await supabase
             .from('daily_recaps')
             .update(recapUpdate)
             .eq('id', linkedRecapId)
             .select('id');
           diagError = error || (!updated || updated.length === 0 ? new Error('Rekap sesi tidak ditemukan atau tidak bisa diubah.') : null);
           if (!diagError) break;
         }
         if (diagError) {
           toast({
             variant: "destructive",
             title: "SOAP tersimpan, tapi diagnosa BELUM masuk ke rekap",
             description: `${diagError.message} Buka SOAP ini lagi, pilih diagnosa, lalu simpan ulang agar SOAP tercatat selesai.`,
             duration: 15000,
           });
         } else if (askOutside && outsideChoice === 'outside') {
           try {
             await setRecoveryOutsidePackage({ recapId: linkedRecapId, outside: true });
             toast({ title: 'Kuota paket tidak terpotong, dibayar terpisah.' });
           } catch (err) {
             toast({ variant: "destructive", title: "SOAP tersimpan, gagal memisahkan dari paket", description: err.message });
           }
         }
       }

       await simpanUkuranPostop();

       window.dispatchEvent(new CustomEvent('medical-record-updated', {
         detail: { patientId: formData.patient_id }
       }));

       const hariIni = String(recapInfo?.recap_date || '').slice(0, 10) === todayWita();
       cabutKabar(idGagal);
       if (!kabari({ id: `soap:${linkedRecapId}`, nada: 'hijau', ikon: 'cek', judul: recordId ? 'SOAP diperbarui' : 'SOAP tersimpan', isi: [namaPasien, isCreate && hariIni && 'lanjut isi setelah terapi'].filter(Boolean).join(', '), sesi: linkedRecapId, ke: isCreate ? 'setelah' : undefined, depan: true })) toast({ title: recordId ? "Rekam medis diperbarui" : "Rekam medis disimpan" });

       // SOAP ini yang membuat jumlah SOAP belum diisi turun di bawah ambang
       // batas -> jadwal baru saja terbuka kembali. Beri tahu terapis
       // langsung supaya tidak menunda-nunda mengisi SOAP yang tersisa.
       if (isCreate && wasLocked && therapist?.id) {
         const { data: lockStatusAfter } = await getTherapistSoapLockStatus(therapist.id);
         if (!lockStatusAfter?.locked) {
           toast({
             title: 'Jadwal terbuka lagi. SOAP Anda sudah lengkap.',
             className: "bg-green-50 border-green-200 text-green-800",
             duration: 8000,
           });
         }
       }

       savedRef.current = true;
       clearSoapDraft(draftKey);
       clearSoapDraft(rekamKey);
       clearSoapDraft(rekamKey && `${rekamKey}-baru`);
       navigate(-1);
       // Halaman tujuan baru terpasang setelah navigasi; kirim ulang agar status SOAP-nya ikut segar.
       setTimeout(() => {
         window.dispatchEvent(new CustomEvent('medical-record-updated', {
           detail: { patientId: formData.patient_id }
         }));
       }, 300);
    } catch (err) {
       const jenis = err.isNetworkError ? 'jaringan' : jenisGalat(err.message);
       const alamat = `${location.pathname}${location.search}`;
       if (jenis === 'jaringan' || jenis === 'sibuk') gagalSejak.current = gagalSejak.current || mulaiSimpan;
       if (!['jaringan', 'sibuk'].includes(jenis) || !kabari({
         id: idGagal, nada: 'merah', ikon: 'gagal', tetap: true, depan: true, judul: 'SOAP belum tersimpan', ringkas: 'coba lagi',
         isi: `${jenis === 'jaringan' ? 'Internet putus' : 'Server sibuk'}, ketuk untuk coba lagi`,
         ketuk: (ke) => (kirimRef.current ? kirimRef.current(null, forcedChoice) : ke(alamat)), // form sudah ditutup: dibuka lagi, isiannya ada di draf
       })) toast({ variant: "destructive", title: "Gagal", description: err.message });
    } finally {
       sibukRef.current = false;
       setLoading(false);
    }
  };
  kirimRef.current = handleSubmit;

  // Kunjungan sebelumnya (terbaru) untuk pasien ini; tombol Riwayat/Salin hanya muncul bila ada.
  useEffect(() => {
    let cancelled = false;
    setLatestRecord(null);
    setRangkaian([]);
    setPrevDiagnosis([]);
    setContinuation(null);
    setJenis(null);
    if (!formData.patient_id || !isValidUUID(formData.patient_id)) return;
    (async () => {
      try {
        const { data } = await getMedicalRecords({ patientId: formData.patient_id });
        if (cancelled || !data) return;
        const sorted = data
          .filter(r => r.id !== recordId)
          .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        setLatestRecord(sorted[0] || null);
        setRangkaian(rangkaianBerjalan(sorted));

        // Diagnosa tersimpan di daily_recaps; ambil dari kunjungan terbaru yang diagnosanya terisi.
        const recapIds = [...new Set(sorted.map(r => r.daily_recap_id).filter(isValidUUID))].slice(0, 8);
        if (recapIds.length === 0) return;
        const { data: recaps } = await supabase.from('daily_recaps').select('id, diagnosis').in('id', recapIds);
        if (cancelled) return;
        const byId = Object.fromEntries((recaps || []).map(r => [r.id, normalizeDiagnosis(r.diagnosis)]));
        const hit = recapIds.map(rid => byId[rid]).find(d => d && d.length > 0);
        setPrevDiagnosis(hit || []);
      } catch (err) {
        console.error('Error fetching previous SOAP', err);
      }
    })();
    return () => { cancelled = true; };
  }, [formData.patient_id, recordId]);

  useEffect(() => {
    setRiwayatDx([]);
    if (recordId || !isValidUUID(formData.patient_id)) return undefined;
    let cancelled = false;
    ambilRiwayat(formData.patient_id).then((x) => { if (!cancelled) setRiwayatDx(x); }).catch(() => {});
    return () => { cancelled = true; };
  }, [formData.patient_id, recordId]);

  const handleCopySOAP = async (record, { continuing = false } = {}) => {
    if (!record) return;
    salinanRef.current = continuing;
    const ringkasBaru = continuing && !prevDiagnosisLabels.some(isPostopLabel);
    const home = await homeProgramLoad.current; // ketukan cepat tidak boleh menyalin latihan lama
    setAssessmentAuto(continuing);
    // Baris perkembangan kunjungan lalu sudah basi; terapis menulis yang baru.
    // Tanda yang baru dibuat pasien hari ini dipertahankan. Dari kunjungan lalu hanya tempatnya; angka nyerinya sudah basi.
    const oldMap = record.pain_map?.titik?.length ? { ...record.pain_map, titik: record.pain_map.titik.map((t) => ({ ...t, nyeri: null })) } : null;
    const todayMap = draftRef.current?.formData?.pain_map; // isi terkini, karena fungsi ini sempat menunggu
    const painMap = todayMap?.titik?.length ? todayMap : oldMap;
    const refreshed = applyProgressNote(refreshOnsetInSubjective(
      record.subjective || '',
      onsetInfo?.complaint_onset_date || deriveOnsetFromSubjective(record.subjective, record.created_at)
    ), '');
    const rapi = (t) => rapikanLubang(tanpaAlasan(t));
    const copiedSubjective = rapi(tanpaNyeriSubjective(painMap ? tulisLokasi(refreshed, painMap.titik) : refreshed));
    // Nyeri, "Update Kondisi", dan tanda vital milik kunjungan lalu tidak ikut tersalin.
    const copiedObjective = rapi(objectiveSalinan(record.objective));
    setNyeriSalinan(previousVas(record.objective) ?? nrsFromSubjective(record.subjective));
    setTemplateBase(ringkasBaru ? {} : { subjective: copiedSubjective, objective: copiedObjective });
    const recordPlan = record.plan_data || (record.plan ? { notes: record.plan } : null);
    const copiedPlan = planSalinan(home ? withHomeProgram(recordPlan, home) : recordPlan);
    setPlanDasar(copiedPlan);
    setIsiLanjutan(ISI_KOSONG);
    setTitikDiubah(!!todayMap?.titik?.length);
    setSoapLengkap(false);
    setUbahTindakanBuka(false);
    setTandaiPlan(false);
    setFormData(prev => ({
      ...prev,
      // Layar sesi lanjutan mulai dari kosong: S dan O hanya berisi keadaan hari ini.
      subjective: ringkasBaru ? tulisLokasi('', painMap?.titik || []) : copiedSubjective,
      objective: ringkasBaru ? pasangVital('', vitalsLineRef.current) : copiedObjective,
      assessment: tanpaFase(record.assessment),
      plan: home ? buildPlanText(copiedPlan, [], home.lib) : (record.plan || '').replace(/\n?Latihan: belum diberi \([^\n]*\)/, ''),
      plan_data: copiedPlan,
      pain_map: painMap,
      diagnosis_region: prev.diagnosis_region || record.diagnosis_region || null,
    }));
    toast({
      title: continuing ? 'Lanjutan terapi siap. Isi perubahannya.' : 'SOAP disalin, durasi onset disesuaikan.',
      className: "bg-blue-50 border-blue-200 text-blue-800"
    });
    // Salin SOAP biasa: tawarkan update kondisi lewat dialog. Terapi lanjutan memakai kartu
    // Lanjutan kilat di atas form, jadi dialog tidak dibuka.
    if (!continuing && copiedObjective) setProgressDialog(true);
  };

  const continueSameDiagnosis = () => {
    setDiagnosis(prevDiagnosis);
    setContinuation('same');
    setReopenTemplate({});
    handleCopySOAP(latestRecord, { continuing: true });
  };
  const prevDiagnosisLabels = prevDiagnosis
    .map((d) => diagnosisOptions.find((o) => o.id === d || o.value === d)?.label || (isValidUUID(d) ? null : d))
    .filter(Boolean);
  const chooseDifferentDiagnosis = () => {
    // Bila sebelumnya memilih "sama" lalu berubah pikiran, buang isian yang disalin otomatis.
    if (continuation === 'same' || salinanRef.current) {
      salinanRef.current = false;
      setIsiLanjutan(ISI_KOSONG);
      setPlanDasar(null);
      setDiagnosis([]);
      setAssessmentAuto(true);
      setFormData((prev) => ({ ...prev, subjective: '', objective: '', assessment: '', plan: '', plan_data: null, pain_map: null, diagnosis_region: null }));
      setTemplateBase({});
    }
    setContinuation('different');
  };
  const labelDx = (d) => diagnosisOptions.find((o) => o.id === d || o.value === d)?.label || (isValidUUID(d) ? null : d);
  const pilihJenis = (pilihan, lama) => {
    if (pilihan === 'lanjutan' || pilihan === 'tambah') {
      // Berpindah antara keduanya tidak menghapus isian hari ini.
      if (salinanRef.current) {
        setContinuation('same');
        if (pilihan === 'lanjutan') setDiagnosis(prevDiagnosis);
      } else continueSameDiagnosis();
      if (pilihan === 'tambah') setBagianBuka('subjective');
    } else {
      chooseDifferentDiagnosis();
      if (pilihan === 'kambuh') setDiagnosis([lama.diagnosa]);
      else if (jenis === 'kambuh') setDiagnosis([]);
    }
    setJenis(pilihan);
  };
  const kambuh = bisaKambuh(riwayatDx, prevDiagnosis)
    .map((x) => ({ ...x, label: labelDx(x.diagnosa) }))
    .filter((x) => x.label && !isPostopLabel(x.label));
  const tambahMati = prevDiagnosis.length >= 2 ? 'Sudah 2 diagnosa' : sfActive && pkgMaxDiag === 1 ? 'Paket ini 1 keluhan' : '';
  // Diagnosa hari ini yang pernah ditangani: episode terakhirnya ditampilkan sebagai pembanding.
  const acuan = !recordId && !postopSelected && (continuation === 'different' || tambahan)
    ? riwayatDx.filter((x) => dxTemplate.includes(x.diagnosa) && labelDx(x.diagnosa)) : [];
  const pakaiPlanLama = async (rec) => {
    const lama = rec.plan_data || { notes: rec.plan };
    const [a, b] = await Promise.all([getPlanForDiagnoses(labelsCari), getPlanExercisesByIds([...new Set([...exerciseIdsOf(lama), ...exerciseIdsOf(draftRef.current?.formData?.plan_data)])])]);
    const lib = { ...(a.data?.exercises || {}), ...(b.data || {}) };
    const phases = mergePlanPhases(labelsCari, a.data?.byDiagnosis || {}).phases;
    const gabungan = gabungPlan(draftRef.current?.formData?.plan_data, lama);
    // Latihan yang sudah tidak ada di katalog tidak bisa ditulis ke Plan.
    gabungan.exercises = Object.fromEntries(Object.entries(gabungan.exercises).filter(([x, on]) => on && lib[x]));
    setFormData((prev) => ({ ...prev, plan_data: gabungan, plan: buildPlanText(gabungan, phases, lib) }));
    setIsiLanjutan((p) => ({ ...p, bawaan: gabungan, planOk: '' }));
    setHomeExercises(exerciseIdsOf(gabungan).map((x) => lib[x]?.n).filter(Boolean));
    setPlanLama((prev) => ({ ...prev, [rec.id]: true }));
  };
  // Pilihan dari tab Saran di beranda. Masuk sekali, setelah Plan sesi lalu tersalin; keluhan yang berbeda tidak memakainya.
  const saranPlan = !recordId ? location.state?.saranPlan : null;
  const saranRef = useRef(null);
  const saranSiap = !!saranPlan && (continuation === 'different' || (continuation === 'same' && !!planDasar));
  useEffect(() => {
    if (!saranSiap || saranRef.current === saranPlan) return;
    saranRef.current = saranPlan;
    (async () => {
      let judul = 'Saran tidak dipakai karena diagnosanya berbeda';
      if (continuation === 'same') {
        const semula = draftRef.current?.formData?.plan_data;
        const [a, b] = await Promise.all([getPlanForDiagnoses(labelsCari), getPlanExercisesByIds([...new Set([...exerciseIdsOf(semula), ...saranPlan.tambah.map((x) => x.id)])])]);
        if (a.error || b.error) throw a.error || b.error;
        const lib = { ...(a.data?.exercises || {}), ...(b.data || {}) };
        const hasil = terapkanSaran(draftRef.current?.formData?.plan_data, { ...saranPlan, tambah: saranPlan.tambah.filter((x) => lib[x.id]).map((x) => ({ ...x, jadwal: lib[x.id].fr })) });
        setFormData((prev) => ({ ...prev, plan_data: hasil, plan: buildPlanText(hasil, mergePlanPhases(labelsCari, a.data?.byDiagnosis || {}).phases, lib) }));
        setIsiLanjutan((p) => ({ ...p, bawaan: hasil, planOk: '' }));
        setHomeExercises(exerciseIdsOf(hasil).map((x) => lib[x]?.n).filter(Boolean));
        judul = `${saranPlan.tambah.length + saranPlan.lepas.length} saran masuk ke Plan`;
      }
      toast({ title: judul });
      navigate({ search: location.search }, { replace: true, state: null });
    })().catch(() => { saranRef.current = null; toast({ variant: 'destructive', title: 'Saran gagal dimasukkan ke Plan', description: 'Tambahkan latihannya di bagian Plan.' }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saranSiap]);
  // Layar sesi lanjutan menyembunyikan SOAP lengkap, jadi Plan (dan sarannya) baru dimuat saat dibuka.
  const sembunyiPlan = continuation === 'same' && !postopSelected && !recordId && !soapLengkap && !tambahan;
  const saranGrup = useSaranPlan(diagnosis.map((d) => ({ id: d, label: labelDx(d) })).filter((d) => d.label), region, userDetails?.clinic_id || therapist?.clinic_id, !postopSelected && (!sembunyiPlan || ubahTindakanBuka));
  const isContinuing = continuation === 'same';
  // Layar "Sesi lanjutan". Pasca operasi tetap memakai kartu Lanjutan kilat.
  const ringkas = isContinuing && !postopSelected && !recordId;
  const tertutup = ringkas && !soapLengkap && !tambahan;
  const lalu = useMemo(() => keadaanLalu(ringkas ? rangkaian : []), [ringkas, rangkaian]);
  const raba = useMemo(() => rabaLalu(ringkas ? rangkaian : []), [ringkas, rangkaian]);
  // NRS hari ini wajib di kunjungan lanjutan bila kunjungan lalu sudah mencatat NRS.
  const nrsDari = (r) => previousVas(r?.objective) ?? nrsFromSubjective(r?.subjective);
  const riwayatNyeri = useMemo(() => (ringkas ? rangkaian.map((r) => ({ nyeri: nrsDari(r), tanggal: r.created_at })) : []), [ringkas, rangkaian]);
  const riwayatPlan = useMemo(() => (ringkas ? rangkaian.map((r) => r.plan_data) : []), [ringkas, rangkaian]);
  const lastNrs = ringkas ? (rangkaian.map(nrsDari).find((n) => n !== null) ?? null) : nrsDari(latestRecord);
  const nrsRequired = isContinuing && !postopSelected && lastNrs !== null && nyeriUtama(diagnosisLabels);
  const nrsMissing = nrsRequired && currentProgressVas(formData.objective) === null;
  // Aturan wajib NPRS per diagnosa (hanya bila owner menyalakan nprs_required).
  const nprsRule = checkNprs({
    enabled: sfSettings?.nprs_required === true,
    requiredIds: nprsRequiredIds,
    diagnosis,
    continuation,
    subjective: formData.subjective,
    objective: formData.objective,
    postopSelected,
    postopRows: postopSelected ? entriesToRows(postopMeasure.defs, ukurPostop) : [],
  });

  // ── Layar sesi lanjutan ──
  const ubahIsi = (p) => {
    const next = { ...isiLanjutan, ...(typeof p === 'function' ? p(isiLanjutan) : p) };
    setIsiLanjutan(next);
    setFormData((prev) => ({ ...prev, subjective: tulisPerkembangan(prev.subjective, next) }));
  };
  const ubahObjective = (fn) => setFormData((prev) => ({ ...prev, objective: fn(prev.objective) }));
  // Tanda vital dari admin masuk sendiri ke Objective, juga bila baru diisi saat form sudah terbuka.
  const vitalsLineRef = useRef('');
  vitalsLineRef.current = vitalsLine;
  useEffect(() => {
    if (ringkas && vitalsLine) setFormData((prev) => ({ ...prev, objective: pasangVital(prev.objective, vitalsLine) }));
  }, [ringkas, vitalsLine]);
  // Nama dan fase latihan, untuk menyusun ulang teks Plan saat satu tindakan dilewati.
  const [katalogPlan, setKatalogPlan] = useState({ lib: {}, phases: [], naik: false, siap: false });
  const idLatihan = ringkas ? [...new Set([...exerciseIdsOf(planDasar), ...exerciseIdsOf(formData.plan_data)])].sort().join(',') : '';
  const labelPlan = ringkas ? labelsCari.join('|') : '';
  useEffect(() => {
    if (!ringkas) return undefined;
    let alive = true;
    (async () => {
      const ids = idLatihan ? idLatihan.split(',') : [];
      const [a, b] = await Promise.all([getPlanForDiagnoses(labelPlan.split('|').filter(Boolean)), getPlanExercisesByIds(ids)]);
      if (!alive) return;
      const lib = { ...(a.data?.exercises || {}), ...(b.data || {}) };
      const labels = labelPlan.split('|').filter(Boolean), rencana = a.data?.byDiagnosis || {};
      setKatalogPlan({ lib, phases: mergePlanPhases(labels, rencana).phases, naik: bolehNaik(labels, labels.map((l) => rencana[String(l).trim().toLowerCase()]?.plan)), siap: ids.every((x) => lib[x]) });
    })().catch(() => {});
    return () => { alive = false; };
  }, [ringkas, idLatihan, labelPlan]);
  const ubahPlan = (plan_data) => {
    setFormData((prev) => ({ ...prev, plan_data, plan: buildPlanText(plan_data, katalogPlan.phases, katalogPlan.lib) }));
    setHomeExercises(exerciseIdsOf(plan_data).map((x) => katalogPlan.lib[x]?.n).filter(Boolean));
  };
  const setAktivitas = (label, p) => setFormData((prev) => ({ ...prev, plan_data: ubahAktivitas(prev.plan_data, label, p) }));
  // Target tidak ikut teks Plan, jadi konfirmasi tindakan tidak perlu diulang.
  const ubahTarget = (goals) => setFormData((prev) => ({ ...prev, plan_data: { ...(prev.plan_data || {}), goals } }));
  // Durasi dan target. Saat mengedit, yang memang kosong di SOAP tersimpan tidak ditagih.
  const sisaPlan = recordId ? kurangPlan(formData.plan_data, baselineRef.current?.plan_data ?? null) : kurangPlan(formData.plan_data);
  const isianPlan = (lain = {}) => (
    <PlanChecklist
      diagnosisLabels={labelsCari}
      value={formData.plan_data}
      goalsEnabled
      patientId={isValidUUID(formData.patient_id) ? formData.patient_id : null}
      showVideo
      nyeri={postopSelected ? null : currentProgressVas(formData.objective) ?? bacaNyeri(formData)}
      previousGoals={latestGoals}
      previousProgram={latestProgram}
      goalSuggestions={goalSuggestions}
      capaian={capaian}
      saran={!postopSelected && diagnosis.length > 0 ? saranGrup : undefined}
      tandai={tandaiPlan}
      onChange={(plan_data, plan, names) => {
        setFormData((prev) => ({ ...prev, plan_data, plan }));
        setHomeExercises(names || []);
      }}
      {...lain}
    />
  );
  // Lingkar tungkai ditawarkan di kasus lutut. Sesi lanjutan memakai kartunya di layar itu, jadi tidak muncul dua kali.
  const idLuar = tambahan ? prevDiagnosis : diagnosis;
  const lingkarSesi = kasusLutut(idLuar.map(labelDx), region, postopSelected ? postopEp.episode?.region : null);
  const lingkarForm = ringkas ? tambahan && !lingkarSesi && kasusLutut(dxTemplate.map(labelDx), region) : lingkarSesi;
  const dasarEdit = recordId ? baselineRef.current : null;
  const riwayatLingkar = useMemo(() => {
    if (dasarEdit) return dasarEdit.soap_continuation === 'different' ? [] : rangkaian.filter((r) => new Date(r.created_at) < new Date(dasarEdit.created_at));
    return isContinuing ? rangkaian : [];
  }, [dasarEdit, isContinuing, rangkaian]);
  // Persen target dihitung dari hasil periksa (capaianTarget.js) dan baru ditulis saat SOAP ini disimpan.
  const riwayatTarget = useMemo(() => riwayatLingkar.map(soapTarget), [riwayatLingkar]);
  const goals = formData.plan_data?.goals, giat = formData.plan_data?.aktivitas;
  const capaian = useMemo(() => susunTarget(goals, { kini: soapTarget({ subjective: formData.subjective, objective: formData.objective, plan_data: { aktivitas: giat } }), riwayat: riwayatTarget, tersimpan: dasarEdit && soapTarget(dasarEdit) }),
    [goals, giat, formData.subjective, formData.objective, riwayatTarget, dasarEdit]);
  const lanjutBaru = isContinuing && !recordId;
  const targetBelum = lanjutBaru ? capaian.filter((x) => x.perlu && targetSah(x.goal)) : [];
  const aktivitasWajib = lanjutBaru ? aktivitasKurang(null, latestRecord?.plan_data, diagnosisLabels) : [];
  const aktivitasBelum = lanjutBaru ? aktivitasKurang(formData.plan_data, latestRecord?.plan_data, diagnosisLabels) : [];
  const ceritaPasien = [formData.subjective, ...(isContinuing ? rangkaian.map((r) => r.subjective) : [])];
  const propLingkar = { userId: authUser?.id, riwayat: lingkarSesi ? riwayatLingkar : KOSONG, ingatkan: !recordId };
  const lingkarDuaSisi = sisiOperasi === 'bilateral';

  // Hasil rekam anamnesis: ceritanya ke catatan; jawaban yang belum diisi terapis ikut terisi, yang sudah dipilih tidak ditimpa.
  const pakaiCerita = (text, hasil) => {
    const kondisi = !isiLanjutan.kondisi && hasil?.status ? hasil.status : '';
    const cerita = kondisi ? text.replace(/^Keluhan (?:membaik|memburuk|masih sama)[^.]*sesi lalu\.\s*/i, '') : text;
    ubahIsi((x) => ({
      catatan: [x.catatan.trim(), cerita.trim()].filter(Boolean).join(' '),
      ...(kondisi ? { kondisi } : {}),
      ...(!x.home && hasil?.home ? { home: hasil.home } : {}),
    }));
    if (hasil?.nrs != null) ubahObjective((o) => (currentProgressVas(o) !== null ? o : applyProgressLine(o, gabungNyeri(o, hasil.nrs))));
  };
  const gabungNyeri = (objective, nyeri) => {
    const lama = PROGRESS_LINE_RE.exec(objective || '')?.[0].trim().replace(/^Update Kondisi:\s*/i, '') || '';
    const baris = buildProgressLine({ vas: nyeri, prevVas: lastNrs, states: {} });
    return lama ? `${baris.replace(/\.$/, '')}, ${lama.charAt(0).toLowerCase()}${lama.slice(1)}` : baris;
  };
  // Ukuran utama selain nyeri (ukuranUtama.js) wajib di SOAP baru. Saat mengedit, yang memang kosong di SOAP tersimpan tidak ditagih.
  const ukuran = postopSelected || !diagnosisLabels.length ? [] : ukuranDari(diagnosisLabels).filter((u) => u.kunci !== 'nyeri');
  const ukuranBaru = tambahan ? ukuran.filter((u) => dxTemplate.map(labelDx).includes(u.dx)) : ukuran, ukuranLama = tambahan ? ukuran.filter((u) => !ukuranBaru.includes(u)) : ukuran;
  const ukuranBelum = kurangUkuran(ukuran, { ukur: formData.objective, aktivitas: formData.plan_data?.aktivitas }, recordId ? { ukur: baselineRef.current?.objective, aktivitas: baselineRef.current?.plan_data?.aktivitas } : null);
  const ukuranLalu = (u) => nilaiLalu(u, ringkas ? rangkaian : []);
  const aktivitasUtama = (l) => ukuran.find((u) => u.jenis === 'aktivitas' && u.dx === l)?.aktivitas;
  const tempatUkuran = (u) => (u.jenis !== 'aktivitas' ? idUkuran(u) : ringkas && ukuranLama.includes(u) ? 'lanjutan-aktivitas' : 'ukuran-aktivitas');
  const planBawaan = ringkas && tindakanBawaan(formData.plan_data, [planDasar, isiLanjutan.bawaan], katalogPlan.lib);
  const kurangRingkas = ringkas ? kurangLanjutan({
    ukuranKurang: ukuranBelum.map((u) => ({ id: tempatUkuran(u), teks: namaUkuran(u).toLowerCase(), bagian: bagianUkuran(u) })), ukuranIsi: ukuran.some((u) => u.jenis !== 'aktivitas' && !ukuranBelum.includes(u)),
    isi: isiLanjutan, nyeriWajib: nrsRequired || nprsRule.required, nyeri: currentProgressVas(formData.objective), objective: formData.objective, plan: formData.plan, planData: formData.plan_data, bawaan: planBawaan,
  }) : [];
  const lebihBelum = [
    ...(aktivitasBelum.some((l) => !ukuranBelum.some((u) => u.jenis === 'aktivitas' && u.dx === l)) ? [{ id: ringkas ? 'lanjutan-aktivitas' : 'ukuran-aktivitas', teks: 'aktivitas hari ini', bagian: 'subjective' }] : []),
    ...(targetBelum.length ? [{ id: ringkas ? 'lanjutan-target' : 'soap-sec-plan', teks: targetBelum.length > 1 ? `capaian ${targetBelum.length} target` : 'capaian target', bagian: 'plan' }] : []),
  ];
  if (ringkas) kurangRingkas.push(...lebihBelum);
  // Skrining red flag wajib untuk pasien baru dan keluhan baru. SOAP lama yang memang tanpa skrining tidak ditagih.
  const redWajib = recordId ? !!bacaRedFlag(baselineRef.current?.subjective) : !isContinuing || tambahan;
  const redKurang = redWajib && !bacaRedFlag(formData.subjective);
  if (ringkas && tambahan) {
    if (redKurang) kurangRingkas.push({ id: 'soap-sec-subjective', teks: 'skrining red flag' });
    if (dxTemplate.length === 0) kurangRingkas.unshift({ id: 'soap-diagnosa', teks: 'diagnosa keluhan baru' });
    if (!applyProgressNote(tulisLokasi(formData.subjective, []), '').trim()) kurangRingkas.push({ id: 'soap-sec-subjective', teks: 'Subjective keluhan baru' });
  }

  // ── Status bagian S/O/A/P, dari pengecekan yang sama dengan handleSubmit ──
  const kurangDi = {
    subjective: ringkas ? [] : [nprsRule.missing && nprsRule.where === 'awal' && 'nyeri hari ini', ...ukuranBelum.filter((u) => bagianUkuran(u) === 'subjective').map((u) => namaUkuran(u).toLowerCase()), redKurang && 'skrining red flag'],
    objective: ringkas ? [] : [postopSelected && (nprsRule.missing || (entriesToRows(postopMeasure.defs, ukurPostop).length === 0 && !adaLingkar(formData.objective))) && (nprsRule.missing ? 'NPRS' : 'pengukuran'), ...ukuranBelum.filter((u) => bagianUkuran(u) === 'objective').map((u) => namaUkuran(u).toLowerCase())],
    assessment: [],
    plan: ringkas ? [] : sisaPlan.map((k) => k.teks),
  };
  if (!ringkas) lebihBelum.forEach((k) => kurangDi[k.bagian].push(k.teks));
  if (ringkas) kurangRingkas.forEach((k) => { const b = k.bagian || BAGIAN_LANJUTAN[k.id]; if (b) kurangDi[b].push(k.teks); });
  const ukurDiLuarBatas = postopSelected ? postopMeasure.defs.map((d) => [d, ukurSalah(d, postopMeasure.values[d.code])]).filter(([, x]) => x).map(([d, x]) => ({ kode: 'ukur', tingkat: 'tolak', kolom: 'objective', pesan: `${d.name}: ${x}` })) : [];
  const statusSoap = Object.fromEntries(Object.keys(kurangDi).map((k) => [k, statusBagian({
    terisi: terisi(formData, k), kurang: kurangDi[k].filter(Boolean), temuan: [...temuanKini, ...ukurDiLuarBatas].filter((t) => t.kolom === k),
  })]));

  // Cerita atau dikte masuk ke Subjective. Angka nyerinya dipindah ke satu tempat yang sama dengan
  // tombol angka; angka yang sudah dipilih terapis tidak ditimpa.
  const [followKey, setFollowKey] = useState(0);
  const applyStory = (text, merge) => {
    const nyeri = postopSelected ? null : nrsFromSubjective(text);
    setFormData((prev) => {
      // Keluhan tambahan: angka nyerinya milik keluhan baru, jadi tetap di kalimatnya.
      if (nyeri === null || tambahan) return { ...prev, subjective: merge(prev.subjective, text) };
      const next = { ...prev, subjective: merge(prev.subjective, tanpaNyeriSubjective(text)) };
      if (!isContinuing) return bacaNyeri(prev) === null ? { ...next, ...tulisNyeri(next, nyeri) } : next;
      if (currentProgressVas(prev.objective) !== null) return next;
      return { ...next, objective: applyProgressLine(prev.objective, gabungNyeri(prev.objective, nyeri)) };
    });
    // Kartu Lanjutan kilat membaca ulang angkanya dari teks.
    if (nyeri !== null && isContinuing) setFollowKey((k) => k + 1);
  };

  const selesaiCekResep = async (hasil) => {
    const lama = formData.plan_data;
    setCekResep(null);
    if (JSON.stringify(hasil) !== JSON.stringify(lama)) {
      const [a, b] = await Promise.all([getPlanForDiagnoses(labelsCari), getPlanExercisesByIds(exerciseIdsOf(hasil))]);
      if (a.error || b.error) { toast({ variant: 'destructive', title: 'Perubahan resep gagal dipasang', description: 'Periksa internet lalu simpan lagi.' }); return; }
      const lib = { ...(a.data?.exercises || {}), ...(b.data || {}) };
      const teks = buildPlanText(hasil, mergePlanPhases(labelsCari, a.data?.byDiagnosis || {}).phases, lib);
      setFormData((prev) => ({ ...prev, plan_data: hasil, plan: teks }));
      setIsiLanjutan((p) => ({ ...p, planOk: teks })); // sudah dicek satu per satu di kartu resep
      setHomeExercises(exerciseIdsOf(hasil).map((x) => lib[x]?.n).filter(Boolean));
    }
    resepOk.current = formData.patient_id + tandaResep(hasil);
    setSimpanLagi(true);
  };

  // Alasan sudah ditulis ke kolomnya: simpan dilanjutkan setelah isian terbaru terpasang.
  useEffect(() => {
    if (!simpanLagi) return;
    setSimpanLagi(false);
    handleSubmit(null);
  }, [simpanLagi]);

  // ── Draf otomatis ──
  const offerDraft = !!pendingDraft && !initialLoading && draftDiffers(pendingDraft, formData, diagnosis);
  draftRef.current = { formData, diagnosis, continuation, assessmentAuto, educationAuto, templateBase, outsideChoiceState, isiLanjutan, planDasar, titikDiubah, jenis };
  // Mode edit: simpan draf hanya bila isi sudah berbeda dari record di server.
  const draftWorthSaving = () => {
    const d = draftRef.current;
    if (!hasSoapContent(d.formData, d.diagnosis)) return false;
    if (recordId) {
      const b = baselineRef.current;
      if (!b) return false;
      if (!draftDiffers({ formData: b, diagnosis: d.diagnosis }, d.formData, d.diagnosis)) return false;
    }
    return true;
  };
  const canAutosave = !!draftKey && !sfLocked && !offerDraft && !savedRef.current;
  const writeDraft = () => {
    if (!canAutosave || !draftWorthSaving()) return;
    const d = draftRef.current;
    const lab = JSON.stringify(d.formData.lab_radiology_data || null).length > 200000 ? null : d.formData.lab_radiology_data;
    saveSoapDraft(draftKey, { ...d, lama: { ...lamaRef.current }, formData: { ...d.formData, lab_radiology_data: lab } });
  };
  const writeDraftRef = useRef(writeDraft);
  writeDraftRef.current = writeDraft;
  useEffect(() => {
    const t = setTimeout(() => writeDraftRef.current(), 600);
    return () => clearTimeout(t);
  }, [draftKey, sfLocked, offerDraft, formData, diagnosis, continuation, assessmentAuto, educationAuto, templateBase, outsideChoiceState, isiLanjutan, planDasar, titikDiubah, jenis]);
  // Layar mati / pindah aplikasi / halaman ditutup: simpan seketika tanpa menunggu jeda.
  useEffect(() => {
    const flush = () => writeDraftRef.current();
    const onVis = () => { if (document.visibilityState === 'hidden') flush(); };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', flush);
      flush(); // pindah halaman sebelum jeda 600 ms lewat
    };
  }, []);
  const restoreDraft = () => {
    const d = pendingDraft;
    if (!d) return;
    setFormData((prev) => ({
      ...prev,
      ...d.formData,
      patient_id: prev.patient_id || d.formData?.patient_id || '',
      daily_recap_id: prev.daily_recap_id ?? d.formData?.daily_recap_id ?? null,
    }));
    setDiagnosis(Array.isArray(d.diagnosis) ? d.diagnosis : []);
    setContinuation(d.continuation || null);
    setJenis(d.jenis || { same: 'lanjutan', different: 'baru' }[d.continuation] || null);
    salinanRef.current = d.continuation === 'same';
    setAssessmentAuto(!!d.assessmentAuto);
    setEducationAuto(!!d.educationAuto);
    setTemplateBase(d.templateBase || {});
    setOutsideChoiceState(d.outsideChoiceState);
    setIsiLanjutan(d.isiLanjutan ? { ...ISI_KOSONG, ...d.isiLanjutan } : bacaPerkembangan(d.formData?.subjective));
    setPlanDasar(d.planDasar || d.formData?.plan_data || null);
    setTitikDiubah(!!d.titikDiubah);
    if (d.lama?.mulai) lamaRef.current = { mulai: d.lama.mulai, detik: lamaRef.current.detik + (Number(d.lama.detik) || 0) };
    setPendingDraft(null);
    toast({ title: 'Draf dipulihkan', className: 'bg-blue-50 border-blue-200 text-blue-800' });
  };
  const discardDraft = () => {
    clearSoapDraft(draftKey);
    cabutKabar(idGagal);
    setPendingDraft(null);
  };
  // TTV satu catatan bersama admin; di hari kunjungan bisa diisi atau dibetulkan dari sini.
  const ttvBisa = !!linkedRecapId && !!recapInfo && String(recapInfo.recap_date || '').slice(0, 10) === todayWita() && (ttvWajib || !!recapVitals);
  const askContinuation = !recordId && !!latestRecord && prevDiagnosisLabels.length > 0;

  const patientOptions = patients.map(p => ({
    value: p.id,
    label: p.full_name
  }));
  const isPWA = (() => {
    try {
      return window.matchMedia('(display-mode: standalone)').matches ||
        window.navigator.standalone === true;
    } catch { return false; }
  })();

  if (initialLoading) return <div className="flex justify-center py-10"><Loader2 className="animate-spin text-app-accent" /></div>;

  const soapFields = [
    { key: 'subjective',  label: 'Subjective',  short: 'S', placeholder: 'Keluhan pasien, riwayat penyakit...', accent: 'border-l-app-accent-bright',    badge: 'bg-app-accent-bright',    labelColor: 'text-app-accent-hover'   },
    { key: 'objective',   label: 'Objective',   short: 'O', placeholder: 'Hasil observasi, pemeriksaan fisik, vital signs...', accent: 'border-l-teal-400',    badge: 'bg-teal-500',    labelColor: 'text-teal-700'   },
    { key: 'assessment',  label: 'Assessment',  short: 'A', placeholder: isDiagnosisMode ? 'Terisi otomatis dari diagnosa yang dipilih...' : 'Terisi otomatis (format ICF) setelah Subjective & Objective diisi...', accent: 'border-l-violet-400',  badge: 'bg-violet-500',  labelColor: 'text-violet-700' },
    { key: 'plan',        label: 'Plan',        short: 'P', placeholder: 'Rencana terapi, edukasi, home program...', accent: 'border-l-rose-400',    badge: 'bg-rose-500',    labelColor: 'text-rose-700'   },
  ];

  return (
    <div className={`soap-v2 ${isPWA ? "space-y-0" : "max-w-3xl mx-auto space-y-5"}`}>

      {/* ── Header ── */}
      <div className={`flex items-center gap-1.5 ${isPWA ? 'px-4 py-3 bg-white border-b' : 'px-1 sm:gap-2 sm:px-0'}`}>
        <Button variant="ghost" size="icon" aria-label="Kembali" className="shrink-0 rounded-app" onClick={() => {
          if (window.history.length > 1) {
            navigate(-1);
          } else {
            navigate(basePath);
          }
        }}>
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div className="min-w-0 flex-1">
          <h2 className={`font-bold text-slate-900 truncate ${isPWA ? 'text-base' : 'text-base sm:text-xl'}`}>
            {isPWA
              ? (recordId ? 'Edit Catatan' : 'Catatan SOAP')
              : (<><span className="sm:hidden">{recordId ? 'Edit Catatan' : 'Catatan SOAP'}</span><span className="hidden sm:inline">{recordId ? 'Edit Catatan Medis' : 'Buat Catatan Medis (SOAP)'}</span></>)}
          </h2>
          {dateParam && (
            <span className="mt-0.5 flex items-center gap-1 whitespace-nowrap text-xs font-medium text-app-accent">
              <CalendarDays className="w-3.5 h-3.5 shrink-0" />
              {format(new Date(dateParam), 'd MMM yyyy', { locale: id })}
            </span>
          )}
        </div>
        {formData.patient_id && isValidUUID(formData.patient_id) && latestRecord && (
          <div className="flex items-center gap-1.5 shrink-0">
{!ringkas && (
            <Button
              variant="outline"
              size="sm"
              title="Salin SOAP terakhir"
              aria-label="Salin SOAP terakhir"
              className="h-10 gap-1.5 text-emerald-600 border-emerald-200 hover:bg-emerald-50 rounded-app text-xs max-sm:h-9 max-sm:w-9 max-sm:px-0"
              onClick={() => handleCopySOAP(latestRecord)}
            >
              <Copy className="w-4 h-4" />
              <span className="max-sm:hidden">Salin SOAP Terakhir</span>
            </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              title="Lihat SOAP sebelumnya"
              aria-label="Lihat SOAP sebelumnya"
              className="h-10 gap-1.5 text-blue-600 border-blue-200 hover:bg-blue-50 rounded-app text-xs max-sm:h-9 max-sm:w-9 max-sm:px-0"
              onClick={() => setIsHistoryOpen(true)}
            >
              <History className="w-4 h-4" />
              <span className="max-sm:hidden">Lihat SOAP Sebelumnya</span>
            </Button>
          </div>
        )}
      </div>

      {/* ── Form ── */}
      <Card className={`border-slate-200 shadow-sm ${isPWA ? 'rounded-none border-x-0' : 'rounded-app-lg'}`}>
        <CardContent className="p-0">
          <form onSubmit={handleSubmit} noValidate>
            {(() => {
              const pn = namaPasien;
              if (!pn) return null;
              const ini = pn.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
              const pkg = recapInfo?.package_tracking?.package_name;
              return (
                <div className="flex items-center gap-2.5 border-b border-[#D5E1E2] bg-app-soft px-4 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-app-accent text-[13px] font-extrabold text-white">{ini}</div>
                  <div className="min-w-0">
                    <b className="block truncate text-sm text-[#10242F]">{pn}</b>
                    <small className="text-xs text-[#546A72]">{[guest && 'Belum terdaftar', pkg || 'Non-paket', isContinuing ? 'Kunjungan lanjutan' : (latestRecord ? null : 'Kunjungan pertama')].filter(Boolean).join(' · ')}</small>
                  </div>
                  {isKaffahClinic && !guest && recordId && isValidUUID(recordId) && (
                    <SoapPatientPdfButton
                      record={{ id: recordId, patient_id: formData.patient_id }}
                      className="ml-auto h-9 shrink-0 gap-1 rounded-lg border-app-accent/30 px-2.5 text-xs text-app-accent hover:bg-white"
                    />
                  )}
                </div>
              );
            })()}
            {guest && (
              <p role="status" className="border-b border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-900 sm:px-6">SOAP bisa disimpan sekarang. Masuk ke rekam medis setelah admin mendaftarkan pasien.</p>
            )}
            {offerDraft && (
              <div role="alert" className={`${isPWA ? 'px-4 py-3' : 'px-6 py-4'} border-b bg-amber-50 space-y-2`}>
                <p className="text-sm text-amber-900">
                  Ada isian belum tersimpan, terakhir {format(new Date(pendingDraft.savedAt), 'd MMM, HH:mm', { locale: id })}.
                </p>
                <div className="flex gap-2">
                  <Button type="button" size="sm" className="bg-app-accent hover:bg-app-accent-hover" onClick={restoreDraft}>Pulihkan isian</Button>
                  <Button type="button" size="sm" variant="outline" onClick={discardDraft}>Buang</Button>
                </div>
              </div>
            )}
            {sfActive && (
              <div className={`${isPWA ? 'px-4 py-3' : 'px-6 py-4'} border-b border-[#F2A93B]/40 bg-[#FDF0D8] text-[#7A4700] text-xs leading-relaxed space-y-1`}>
                {recapInfo?.appointment?.is_homecare ? (
                  <>
                    <p className="font-bold">🏠 SOAP homecare: isi paling lambat 23.59 hari kunjungan</p>
                    <p>Lengkapi SOAP sebelum 23.59. SOAP asal-asalan: insentif tidak dihitung.</p>
                  </>
                ) : (
                  <>
                    <p className="font-bold">🔒 SOAP diisi sebelum pasien membayar</p>
                    <p className="sm:hidden">Lengkapi SOAP sebelum pasien membayar.</p>
                    <details className="sm:hidden">
                      <summary className="cursor-pointer font-semibold underline-offset-2">Aturan lengkap</summary>
                      <p className="mt-1">Tagihan terbuka setelah SOAP selesai. SOAP asal-asalan: insentif tidak dihitung.</p>
                    </details>
                    <p className="hidden sm:block">Lengkapi S, O, A, P dan diagnosa. SOAP asal-asalan: insentif tidak dihitung.</p>
                  </>
                )}
                {recapInfo?.soap_completed_at && !sfLocked && (
                  <p className="text-emerald-700 font-medium">SOAP sudah tercatat selesai ({format(new Date(recapInfo.soap_completed_at), 'HH:mm')}).</p>
                )}
                {sfLocked && (
                  <p className="text-amber-700 font-medium">Invoice sudah terbit. Perubahan dicatat sebagai revisi.</p>
                )}
              </div>
            )}

            {!postopSelected && <PostopSinceBanner patientId={formData.patient_id} className="px-4 pt-4 sm:px-6" />}

            {/* Nama Pasien (disembunyikan bila nama sudah tampil di header pasien) */}
            <div className={`${isPWA ? 'px-4 py-4' : 'px-4 py-4 sm:px-6 sm:py-5'} border-b bg-white ${guest || patients.some((x) => x.id === formData.patient_id) ? 'hidden' : ''}`}>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">Nama Pasien</label>
              <SearchableSelect
                options={patientOptions}
                value={formData.patient_id}
                onChange={(val) => setFormData({...formData, patient_id: val})}
                disabled={true}
                placeholder="Cari Pasien..."
              />
              {paramPatientId !== 'select' && !patients.find(p => p.id === paramPatientId) && (
                <p className="text-xs text-amber-600 mt-1">Memuat data pasien terpilih...</p>
              )}
              {onsetInfo?.complaint_onset_date && continuation !== 'different' && (() => {
                const duration = formatOnsetDuration(onsetInfo.complaint_onset_date);
                const phase = classifyOnsetPhase(onsetInfo.complaint_onset_date);
                const phaseStyles = {
                  amber: 'bg-amber-50 border-amber-200 text-amber-800',
                  blue: 'bg-blue-50 border-blue-200 text-blue-800',
                  rose: 'bg-rose-50 border-rose-200 text-rose-800',
                };
                return (
                  <div className={`mt-3 flex items-start gap-2 rounded-app border px-3 py-2.5 ${phaseStyles[phase?.color] || 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                    <Clock className="w-4 h-4 mt-0.5 shrink-0" />
                    <p className="text-xs leading-relaxed">
                      <span className="font-semibold">Pengingat:</span> pasien sudah <strong>{duration}</strong> mengalami keluhan ini
                      {phase && <> (<strong>{phase.label}</strong>)</>}
                      {onsetInfo.derived
                        ? <> (perkiraan dari Subjective)</>
                        : <>, sejak {format(new Date(`${onsetInfo.complaint_onset_date}T00:00:00`), 'dd MMMM yyyy', { locale: id })}</>}.
                    </p>
                  </div>
                );
              })()}
            </div>

            {/* Terapi lanjutan: diagnosa masih sama? */}
            {askContinuation && (
              <JenisKunjungan
                tanggal={latestRecord.created_at}
                diagnosisLabels={prevDiagnosisLabels}
                jenis={continuation ? jenis || (isContinuing ? 'lanjutan' : 'baru') : null}
                kambuh={kambuh}
                tambahMati={tambahMati}
                onPilih={pilihJenis}
                onReset={() => setContinuation(null)}
                onOpenHistory={() => setIsHistoryOpen(true)}
              />
            )}

            {/* Lanjutan kilat: hanya jawab perubahan sejak kunjungan lalu */}
            {ringkas && (
              <SesiLanjutan
                objective={formData.objective}
                onObjective={ubahObjective}
                isi={isiLanjutan}
                onIsi={ubahIsi}
                lingkar={lingkarSesi ? { ...propLingkar, sisi: tambahan ? null : sisi } : null}
                lalu={lalu}
                raba={raba}
                riwayatNyeri={riwayatNyeri}
                labels={tambahan ? prevDiagnosisLabels : diagnosisLabels}
                ukuran={ukuranLama}
                ukuranLalu={ukuranLalu}
                tandaiUkuran={tandaiPlan}
                planLalu={latestRecord?.plan_data}
                cerita={ceritaPasien}
                aktivitasWajib={aktivitasWajib}
                onAktivitas={setAktivitas}
                labLalu={labLalu}
                nyeriLalu={lastNrs}
                nyeriSesudah={[rangkaian[0]?.setelah].flat()[0]?.nyeri ?? null}
                nyeriWajib={nrsRequired || nprsRule.required}
                vitalsLine={vitalsLine}
                onTtv={ttvBisa ? () => setTtvBuka(true) : null}
                sesiKe={rangkaian.length < 20 ? rangkaian.length + 1 : null}
                badan={painBody}
                titik={painMarks}
                titikDiubah={titikDiubah}
                titikTerkunci={sfLocked || tanpaPasien || (painMarks.length === 0 && patientGender === undefined)}
                onTitik={(titik) => { setTitikDiubah(true); ubahTitik(titik); }}
                plan={formData.plan}
                planData={formData.plan_data}
                planDasar={planDasar}
                bawaan={planBawaan}
                planLama={riwayatPlan}
                bolehNaik={katalogPlan.naik}
                redFlag={[formData.subjective, latestRecord?.subjective].some((s) => bacaRedFlag(s) === 'ada')}
                lib={katalogPlan.lib}
                planSiap={katalogPlan.siap}
                onPlan={ubahPlan}
                editorPlan={ubahTindakanBuka ? isianPlan({ goalsEnabled: false }) : null}
                onEditorPlan={setUbahTindakanBuka}
                saranTarget={goalSuggestions}
                capaian={capaian}
                onTarget={ubahTarget}
                tandaiPlan={tandaiPlan}
                onCerita={pakaiCerita}
                onRekaman={(ada) => { rekamanRef.current.utama = ada; }}
                storageKey={rekamKey}
                disabled={sfLocked}
              />
            )}
            {isContinuing && !ringkas && (
              <QuickFollowUp
                key={followKey}
                subjective={formData.subjective}
                objective={formData.objective}
                disabled={sfLocked}
                nrsRequired={nrsRequired || (nprsRule.required && nprsRule.where === 'lanjutan')}
                postop={postopSelected}
                prevVas={lastNrs}
                onChange={({ subjective, objective }) => setFormData((prev) => ({ ...prev, subjective, objective }))}
              />
            )}

            {ringkas && !tambahan && <TombolSoapLengkap buka={soapLengkap} onClick={() => setSoapLengkap((v) => !v)} />}

            {/* Diagnosa. Sesi lanjutan: sudah terisi dari sesi lalu, jadi ikut disembunyikan kecuali perlu diubah. */}
            <div id="soap-diagnosa" className={`scroll-mt-16 ${isPWA ? 'px-4 py-4' : 'px-6 py-5'} border-b bg-white ${tertutup && diagnosis.length > 0 && diagnosis.length <= pkgMaxDiag ? 'hidden' : ''}`}>
              <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-2">
                {tambahan ? 'Diagnosa, tambah keluhan baru' : 'Diagnosa'} <span className="text-red-500">*</span>
              </label>
              <SearchableSelect
                options={diagnosisOptions}
                value={diagnosis}
                onChange={(v) => {
                  if (sfActive && Array.isArray(v) && v.length > 2) {
                    toast({ variant: "destructive", title: "Diagnosa maksimal 2", description: "Pilih paling banyak dua diagnosa." });
                    return;
                  }
                  if (sfActive && Array.isArray(v) && v.length > pkgMaxDiag) {
                    toast({ variant: "destructive", title: "Paket ini hanya 1 keluhan", description: "Pasien membeli paket untuk 1 keluhan, jadi hanya boleh 1 diagnosa. Untuk 2 keluhan, pasien perlu membayar tambahan (hubungi admin/owner)." });
                    return;
                  }
                  setDiagnosis(v);
                  // Pilihan "di luar paket" hanya berlaku selama DOMS terpilih.
                  const hasDoms = Array.isArray(v) && v.some((d) => (
                    String(diagnosisOptions.find((o) => o.id === d || o.value === d)?.label || '').toLowerCase().startsWith('doms')
                  ));
                  if (!hasDoms) setOutsideChoiceState(undefined);
                }}
                rankOptions={rankDiagnosisAktif}
                // Istilah yang lebih spesifik ("supraspinatus tear") ikut tercatat di SOAP.
                onPick={(o) => setFormData((prev) => ({ ...prev, diagnosis_region: pasangIstilah(prev.diagnosis_region, o.label, o.cocok?.catat ? o.cocok.istilah : '') }))}
                multiple={true}
                allowCreate={false}
                notFoundText="Diagnosa tidak ditemukan. Hubungi owner untuk menambahkan."
                placeholder="Pilih diagnosa..."
              />
              <p className="text-xs text-slate-500 mt-1">
                {sfActive
                  ? (pkgMaxDiag === 1
                    ? 'Paket 1 keluhan: maksimal 1 diagnosa.'
                    : 'Maksimal 2 diagnosa, menentukan tagihan.')
                  : 'Tertaut otomatis ke Daily Recap.'}
              </p>
              {diagnosisLabels.filter((l) => istilahDari(region, l) && operasiTerpilih(l, istilahDari(region, l)) !== istilahDari(region, l)).map((l) => (
                <div key={l} className="mt-2 flex items-center justify-between gap-2 rounded-[10px] bg-app-soft pl-3 text-sm text-app-ink">
                  <span className="py-2">Tercatat di SOAP: {l} <strong>({istilahDari(region, l)})</strong></span>
                  <button
                    type="button"
                    aria-label={`Hapus istilah ${istilahDari(region, l)}`}
                    className="flex h-10 w-10 shrink-0 items-center justify-center text-slate-500 hover:text-red-600"
                    onClick={() => setFormData((prev) => ({ ...prev, diagnosis_region: pasangIstilah(prev.diagnosis_region, l, '') }))}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {labelsUmum.map((l, i) => (
              <PilihBagian
                key={l}
                id={idBagian(l)}
                info={labelsUmum.length > 1 ? { ...infoBagian(l), judul: `${infoBagian(l).judul} (${l})` } : infoBagian(l)}
                className={isPWA ? 'px-4 py-4' : 'px-6 py-5'}
                value={bagianDari(region, l)}
                beda={i === labelsUmum.length - 1 ? bagianBeda(`${formData.subjective}\n${formData.objective}`, region, labelsUmum) : []}
                onChange={(v) => setFormData((prev) => ({ ...prev, diagnosis_region: { ...prev.diagnosis_region, [kunciDiagnosa(l)]: v } }))}
              />
            ))}

            {operasiUmum.map((l) => (
              <PilihOperasi
                key={l}
                judul={operasiUmum.length > 1 ? `Operasi yang dilakukan (${l})` : 'Operasi yang dilakukan'}
                pilihan={pilihanOperasi(l)}
                value={operasiTerpilih(l, istilahDari(region, l))}
                disabled={sfLocked}
                onChange={(v) => setFormData((prev) => ({ ...prev, diagnosis_region: pasangIstilah(prev.diagnosis_region, l, v) }))}
                className={isPWA ? 'px-4 py-4' : 'px-6 py-5'}
              />
            ))}

            {perluSisi && !(ringkas && !tambahan) && (
              <div className={`border-b bg-white ${isPWA ? 'px-4 py-4' : 'px-6 py-5'}`}>
                <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Sisi keluhan</div>
                <div role="group" aria-label="Sisi keluhan" className="flex max-w-sm overflow-hidden rounded-[10px] border border-[#D5E1E2]">
                  {SISI.map(([key, label], i) => (
                    <button key={key} type="button" disabled={sfLocked} aria-pressed={sisi === key} onClick={() => setSisiPilih(key)} className={`min-h-[44px] flex-1 px-2 text-sm font-semibold ${i > 0 ? 'border-l border-[#D5E1E2]' : ''} ${sisi === key ? 'bg-app-accent text-white' : 'bg-white text-slate-700'}`}>{label}</button>
                  ))}
                </div>
              </div>
            )}

            {acuan.map((x) => (
              <AcuanLama
                key={x.recordId + x.diagnosa}
                label={labelDx(x.diagnosa)}
                recordId={x.recordId}
                tanggal={x.tanggal}
                sesi={x.sesi}
                disabled={sfLocked}
                planDipakai={!!planLama[x.recordId]}
                onPakaiPlan={pakaiPlanLama}
                onRecord={(rec) => {
                  // Bagian tubuh episode lama jadi isian awal; terapis tetap bisa menggantinya.
                  const k = kunciDiagnosa(labelDx(x.diagnosa)), v = rec.diagnosis_region?.[k];
                  if (v && jenis === 'kambuh') setFormData((prev) => (prev.diagnosis_region?.[k] ? prev : { ...prev, diagnosis_region: { ...prev.diagnosis_region, [k]: v } }));
                  const istilah = istilahDari(rec.diagnosis_region, labelDx(x.diagnosa));
                  if (istilah && jenis === 'kambuh') setFormData((prev) => (istilahDari(prev.diagnosis_region, k) ? prev : { ...prev, diagnosis_region: pasangIstilah(prev.diagnosis_region, k, istilah) }));
                }}
              />
            ))}

            {postopSelected && guest && (
              <p role="alert" className="border-b bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:px-6">Diagnosa pasca operasi baru bisa disimpan setelah admin mendaftarkan pasien. Isian ini tetap tersimpan sebagai draf di HP ini.</p>
            )}
            {postopSelected && isValidUUID(formData.patient_id) && (
              <PostopEpisodeCard patientId={formData.patient_id} disabled={sfLocked} onChange={setPostopEp} />
            )}

            {askOutside && (
              <div className={`${isPWA ? 'px-4 py-3' : 'px-6 py-4'} border-b bg-amber-50 flex items-start justify-between gap-3`}>
                <p className="text-sm text-amber-900">
                  {outsideChoiceState === 'outside'
                    ? <><strong>Recovery di luar paket.</strong> Kuota paket tidak terpotong; dipisahkan dari paket saat SOAP disimpan.</>
                    : <><strong>DOMS pada sesi paket.</strong> Tanpa dipilih di luar paket, sesi ini memotong kuota paket dan dihitung 1 keluhan (bukan Recovery).</>}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant={outsideChoiceState === 'outside' ? 'outline' : 'default'}
                  className="shrink-0"
                  onClick={() => setOutsideChoiceState(outsideChoiceState === 'outside' ? undefined : 'outside')}
                >
                  {outsideChoiceState === 'outside' ? 'Batalkan' : 'Ambil di luar paket'}
                </Button>
              </div>
            )}

            {isOutsidePackage && (
              <div className={`${isPWA ? 'px-4 py-3' : 'px-6 py-4'} border-b bg-amber-50 flex items-start justify-between gap-3`}>
                <p className="text-sm text-amber-900">
                  Recovery di luar paket: kuota tidak terpotong, dibayar terpisah.
                </p>
                <Button type="button" size="sm" variant="outline" onClick={() => setUndoOpen(true)}>
                  {recapInfo?.invoice_created_at ? 'Ajukan kembali ke paket' : 'Kembalikan ke paket'}
                </Button>
              </div>
            )}

            {(vitalsLine || ttvWajib) && !ringkas && (
              <div className={`${isPWA ? 'px-4 py-3' : 'px-4 py-3 sm:px-6 sm:py-4'} border-b bg-cyan-50/50 flex flex-wrap items-start gap-x-3 gap-y-2`}>
                <Activity className="w-4 h-4 text-cyan-700 mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1 basis-[70%]">
                  <p className="text-xs font-semibold uppercase tracking-wider text-cyan-800">Tanda Vital</p>
                  <p className="text-sm text-slate-800 break-words">{vitalsLine || 'Belum diisi. SOAP selesai setelah TTV diisi.'}</p>
                  {recapVitals?.notes && <p className="text-xs text-slate-500 mt-0.5">{recapVitals.notes}</p>}
                </div>
                {ttvBisa && <Button type="button" variant="outline" className="h-11 shrink-0" onClick={() => setTtvBuka(true)}>{vitalsLine ? 'Betulkan' : 'Isi TTV'}</Button>}
              </div>
            )}

            {/* SOAP Fields */}
            {(() => {
              const done = soapFields.filter((f) => statusSoap[f.key].kode === 'lengkap').length;
              return (
                <div className={`${isPWA ? 'px-4' : 'px-6'} border-t border-[#D5E1E2] bg-white py-3 ${tertutup ? 'hidden' : ''}`}>
                  <div className="mb-1.5 flex justify-between text-xs font-bold"><span>Kelengkapan</span><span className="font-mono tabular-nums">{done}/4</span></div>
                  <div className="h-[5px] overflow-hidden rounded-full bg-[#D5E1E2]"><div className="h-full rounded-full bg-app-accent transition-[width] duration-300" style={{ width: `${done * 25}%` }} /></div>
                </div>
              );
            })()}
            <div className={`grid grid-cols-1 gap-3 bg-[#F2F6F6] p-3 md:p-4 ${tertutup ? 'hidden' : ''}`}>
              {soapFields.map((field) => (
                <div
                  key={field.key}
                  id={`soap-sec-${field.key}`}
                  className="scroll-mt-16 min-w-0 overflow-hidden rounded-[14px] border border-[#D5E1E2] bg-white"
                >
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3.5 py-1.5">
                    <button
                      type="button"
                      onClick={() => ketukBagian(field.key)}
                      aria-expanded={bagianBuka === field.key}
                      aria-controls={`soap-body-${field.key}`}
                      className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] bg-app-soft font-extrabold text-app-accent">
                        {field.short}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-sm font-bold text-[#10242F]">{field.label}</span>
                        <span className="line-clamp-2 text-xs text-[#546A72]">
                          {bagianBuka === field.key ? SEC_HINT[field.key]
                            : (field.key === 'subjective' && adaRekaman && 'Rekaman belum dimasukkan') || statusSoap[field.key].pesan || cuplikan(formData[field.key]) || SEC_HINT[field.key]}
                        </span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2.5 py-[3px] text-[11px] font-bold ${WARNA_STATUS[statusSoap[field.key].kode]}`}>{LABEL_STATUS[statusSoap[field.key].kode]}</span>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-[#546A72] transition-transform ${bagianBuka === field.key ? 'rotate-180' : ''}`} aria-hidden="true" />
                    </button>
                    <div className={bagianBuka === field.key ? 'order-last flex w-full flex-wrap items-center justify-end gap-2 pb-1.5 md:contents' : 'hidden'}>
                    {field.key === 'assessment' && (
                      <span className="ml-auto flex items-center gap-1.5">
                        {assessmentAuto ? (
                          <span className="hidden items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-700 md:inline-flex">
                            <Sparkles className="h-3 w-3" /> {isDiagnosisMode ? 'Otomatis Diagnosis' : 'Otomatis ICF'}
                          </span>
                        ) : canAutoAssess && (
                          <button
                            type="button"
                            onClick={regenerateAssessment}
                            className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-white px-2 py-0.5 text-xs font-semibold text-violet-700 hover:bg-violet-50"
                          >
                            <RefreshCw className="h-3 w-3" /> {isDiagnosisMode ? 'Isi ulang dari diagnosa' : 'Susun ulang dari S & O'}
                          </button>
                        )}
                      </span>
                    )}
                    {field.key === 'objective' && !ringkas && formData.objective.trim() && (
                      <button
                        type="button"
                        onClick={() => setProgressDialog(true)}
                        className="ml-auto inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-100"
                      >
                        <TrendingUp className="h-3.5 w-3.5" /> Update kondisi
                      </button>
                    )}
                    {field.key === 'subjective' && (!ringkas || tambahan) && (
                      <button
                        type="button"
                        onClick={() => setDikteBuka((v) => !v)}
                        aria-expanded={dikteBuka}
                        aria-label="Dikte Subjective"
                        title="Dikte Subjective"
                        className={`flex h-11 w-11 items-center justify-center rounded-app border ${dikteBuka ? 'border-app-accent bg-app-accent text-white' : 'border-slate-300 bg-white text-app-accent-hover hover:bg-app-soft'}`}
                      >
                        <Mic className="h-5 w-5" aria-hidden="true" />
                      </button>
                    )}
                    {!(postopSelected && field.key === 'objective') && templatesOf(field.key).length > 0 && (() => {
                      const buka = !!reopenTemplate[field.key];
                      const nama = `Template ${field.label}`;
                      return (
                        <button
                          type="button"
                          onClick={() => setReopenTemplate((prev) => ({ ...prev, [field.key]: !buka }))}
                          aria-expanded={buka}
                          aria-label={nama}
                          title={nama}
                          className={`flex h-11 w-11 items-center justify-center rounded-app border border-app-accent ${buka ? 'bg-app-accent text-white' : 'bg-white text-app-accent-hover hover:bg-app-soft'}`}
                        >
                          <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
                        </button>
                      );
                    })()}
                    </div>
                  </div>
                  <div id={`soap-body-${field.key}`} className={`border-t border-[#D5E1E2] px-3.5 pb-4 pt-3.5 ${bagianBuka === field.key ? '' : 'hidden'}`}>
                  <TemuanKolom
                    temuan={temuanTampil.filter((t) => t.kolom === field.key)}
                    onRapikan={temuanTampil.some((t) => t.kolom === field.key && t.kode === 'lubang') && rapikanLubang(formData[field.key]) !== formData[field.key]
                      ? () => setFormData((prev) => ({ ...prev, [field.key]: rapikanLubang(prev[field.key]) })) : undefined}
                  />
                  {field.key === 'plan' ? (
                    <>
                    {isContinuing && !ringkas && (
                      <p className="mb-3 rounded-app bg-app-soft/60 px-3 py-2 text-sm leading-snug text-slate-600">
                        {homeProgram ? 'Disalin dari kunjungan lalu, latihan dari home program. Sesuaikan.' : 'Disalin dari kunjungan lalu. Sesuaikan.'}
                      </p>
                    )}
                    {!tertutup && isianPlan({ goalsEnabled: !ringkas })}
                    </>
                  ) : (
                  <>
                  {field.key === 'objective' && postopSelected && !postopEp.loading && (
                    <PostopObjectiveBuilder
                      episode={postopEp.episode}
                      region={postopEp.episode?.region || guessRegion(labelsBagian)}
                      surgeryDate={postopEp.episode?.surgery_date || postopEp.draft.surgery_date}
                      recapId={linkedRecapId && isValidUUID(linkedRecapId) ? linkedRecapId : null}
                      cekBatas
                      wajib={kodeUkurFase(kodeOperasi, faseKini, mingguOperasi)}
                      onDefs={(defs) => setPostopMeasure((prev) => ({ ...prev, defs }))}
                      kartuLain={lingkarForm && !lingkarDuaSisi ? KODE_POSTOP : null}
                      sudahDiKartu={(kode) => KODE_POSTOP[kode] in bacaLingkar(formData.objective).nilai}
                      onChange={handlePostopMeasures}
                    />
                  )}
                  {field.key === 'objective' && postopSelected && !postopEp.loading && (
                    <KartuFase
                      kode={kodeOperasi}
                      status={protokol.status}
                      onUlang={protokol.ulang}
                      fase={protokol.fase}
                      kini={faseKini}
                      ditetapkan={urutanFase > 0}
                      minggu={mingguOperasi}
                      baris={barisFase}
                      usulan={usulan}
                      pilihan={faseDipilih}
                      pesanDokter={postopEp.episode?.surgeon_restrictions}
                      disabled={sfLocked}
                      soapLama={soapLama}
                      onBukti={(kunci, isi) => ubahObjective((o) => tulisBukti(o, { ...bacaBukti(o), [kunci]: isi }))}
                      onPilih={pilihFase}
                    />
                  )}
                  {!(postopSelected && field.key === 'objective') && (field.key === 'subjective' || field.key === 'objective') && templatesOf(field.key).length > 0 && reopenTemplate[field.key] && (
                    <div className="mb-3 overflow-hidden rounded-app-lg border border-app-accent/15 bg-app-soft/30 p-3 max-sm:rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0">
                      <SubjectiveTemplateBuilder
                        embedded
                        templates={templatesOf(field.key)}
                        variables={templateVariables}
                        variantSel={variantSel}
                        onVariantSel={handleVariantSel}
                        currentText={field.key === 'subjective' && painMarks.length > 0 ? tulisLokasi(formData.subjective, []) : field.key === 'objective' ? pisahTetap(formData.objective).sisa : formData[field.key]}
                        replaceableText={field.key === 'subjective' && painMarks.length > 0 ? tulisLokasi(templateBase.subjective, []) : field.key === 'objective' ? pisahTetap(templateBase.objective).sisa : templateBase[field.key]}
                        onApply={(text, opts) => { handleApplyTemplate(field.key)(text, opts); setReopenTemplate((prev) => ({ ...prev, [field.key]: false })); }}
                        mode={field.key}
                        sisi={sisi}
                        rapikan={rapikanLubang}
                      />
                    </div>
                  )}
                  {!ringkas && field.key === 'subjective' && (
                    <>
                    {guest && painMarks.length === 0 && (
                      <div className="mb-2 flex items-center gap-2 text-sm text-slate-600" role="group" aria-label="Gambar tubuh">
                        Gambar tubuh:
                        {[['L', 'Pria'], ['P', 'Wanita']].map(([k, l]) => (
                          <button key={k} type="button" aria-pressed={(patientGender === 'L') === (k === 'L')} onClick={() => setPatientGender(k)} className={`h-10 rounded-full border px-4 text-sm ${(patientGender === 'L') === (k === 'L') ? 'border-app-accent bg-app-accent font-semibold text-white' : 'border-slate-200 bg-white text-slate-700'}`}>{l}</button>
                        ))}
                      </div>
                    )}
                    <KartuLokasiNyeri
                      badan={painBody}
                      titik={painMarks}
                      disabled={tanpaPasien || (painMarks.length === 0 && patientGender === undefined)}
                      onChange={ubahTitik}
                    />
                    </>
                  )}
                  {!ringkas && field.key === 'objective' && (
                    <KartuDermatom
                      badan={painBody}
                      objective={formData.objective}
                      nyeri={painMarks}
                      disabled={tanpaPasien}
                      onChange={(objective) => setFormData((prev) => ({ ...prev, objective }))}
                    />
                  )}
                  {lingkarForm && field.key === 'objective' && !(postopSelected && postopEp.loading) && (
                    <section aria-label="Lingkar lutut" className="mb-3 rounded-xl border border-slate-200 bg-white p-3">
                      <h4 className="mb-2.5 text-sm font-semibold text-slate-900">Lingkar lutut (opsional)</h4>
                      <LingkarTungkai {...propLingkar} sisi={sisi} objective={formData.objective} onObjective={ubahObjective} disabled={tanpaPasien || sfLocked} />
                    </section>
                  )}
                  {(!ringkas || tambahan) && !postopSelected && field.key === 'objective' && (
                    <KartuLingkar
                      lain={lingkarForm}
                      sisi={sisi}
                      objective={formData.objective}
                      onObjective={(fn) => setFormData((prev) => ({ ...prev, objective: fn(prev.objective) }))}
                      disabled={tanpaPasien}
                    />
                  )}
                  {(!ringkas || tambahan) && field.key === 'subjective' && (
                    // key: rekaman tidak boleh terbawa saat pasien pada form berganti.
                    <AnamnesisRecorder
                      key={`${rekamKey}:${formData.patient_id || ''}:${tambahan}`}
                      disabled={sfLocked}
                      storageKey={rekamKey && tambahan ? `${rekamKey}-baru` : rekamKey}
                      onPending={(ada) => { rekamanRef.current[tambahan ? 'baru' : 'utama'] = ada; setAdaRekaman(ada); }}
                      onApply={(text) => applyStory(text, mergeAnamnesis)}
                    />
                  )}
                  {field.key === 'subjective' && (!isContinuing || tambahan) && (
                    <SubjectiveQuickFields
                      redWajib={redWajib}
                      tandai={tandaiPlan}
                      subjective={formData.subjective}
                      onChange={(subjective) => setFormData((prev) => ({ ...prev, subjective }))}
                      showPain={!postopSelected && !tambahan}
                      pain={bacaNyeri(formData)}
                      onPain={(n) => setFormData((prev) => ({ ...prev, ...tulisNyeri(prev, n) }))}
                    />
                  )}
                  {(!ringkas || tambahan) && ['subjective', 'objective'].includes(field.key) && ukuranBaru.some((u) => u.jenis === (field.key === 'objective' ? 'wajah' : 'skala')) && (
                    <div className="mb-3 space-y-4">
                      <KartuUkuran ukuran={ukuranBaru.filter((u) => u.jenis === (field.key === 'objective' ? 'wajah' : 'skala'))} objective={formData.objective} onObjective={ubahObjective} tandai={tandaiPlan} />
                    </div>
                  )}
                  {(!ringkas || tambahan) && field.key === 'subjective' && dxTemplate.map(labelDx).some(Boolean) && (
                    <div id="ukuran-aktivitas" className="mb-3 scroll-mt-20">
                      <div className="mb-1.5 text-xs font-bold tracking-wide text-[#546A72]">{ukuranBaru.some((u) => u.jenis === 'aktivitas') ? 'Kemampuan sekarang' : `Aktivitas yang terganggu${aktivitasWajib.length ? '' : ' (opsional)'}`}</div>
                      <KartuAktivitas labels={dxTemplate.map(labelDx).filter(Boolean)} planData={formData.plan_data} lalu={isContinuing ? latestRecord?.plan_data : null} cerita={ceritaPasien} wajib={aktivitasWajib} utama={aktivitasUtama} tandai={tandaiPlan} onUbah={setAktivitas} />
                    </div>
                  )}
                  {(!ringkas || tambahan) && field.key === 'subjective' && dikteBuka && (
                    <SubjectiveDictationBox
                      onApply={(text) => applyStory(text, appendSubjective)}
                    />
                  )}
                  {field.key !== 'plan' && field.key !== 'subjective' && (
                    <VoiceDictationButton
                      disabled={bagianBuka !== field.key} // dikte berhenti saat bagiannya mengecil
                      onAppend={(text) => {
                        if (field.key === 'assessment') setAssessmentAuto(false);
                        setFormData((prev) => {
                          // baris rasa raba tetap berdiri sendiri, ucapan masuk ke teks sebelumnya
                          const { baris, sisa } = field.key === 'objective' ? pisahTetap(prev.objective) : { baris: '', sisa: prev[field.key] || '' };
                          const isi = sisa.trim() ? `${sisa.replace(/\s+$/, '')} ${text}` : text;
                          return { ...prev, [field.key]: baris ? `${isi}\n${baris}` : isi };
                        });
                      }}
                    />
                  )}
                  <AutoGrowTextarea
                    placeholder={field.placeholder}
                    className={`bg-slate-50/80 border-slate-200 resize-none rounded-app focus:bg-white focus:border-slate-300 transition-colors ${
                      field.key === 'assessment'
                        ? (isPWA ? 'min-h-[170px] text-base' : 'min-h-[170px] md:min-h-[300px]')
                        : (isPWA ? 'min-h-[96px] text-base' : 'min-h-[96px] md:min-h-[130px]')
                    }`}
                    value={formData[field.key]}
                    onChange={e => {
                      if (field.key === 'assessment') setAssessmentAuto(false);
                      setFormData({...formData, [field.key]: e.target.value});
                    }}
                    required
                  />
                  </>
                  )}
                  </div>
                </div>
              ))}
            </div>

            <div className={`space-y-3 bg-[#F2F6F6] px-3 pb-3 md:px-4 md:pb-4 ${tertutup ? 'hidden' : ''}`}>
            {/* Laboratory & Radiology */}
            <div id="soap-sec-lab" className="scroll-mt-16 rounded-[14px] border border-[#D5E1E2] bg-white px-3.5 py-1.5">
              <JudulTambahan judul="Lab dan rontgen" ket={adaLab(formData.lab_radiology_data) ? 'Sudah diisi' : labLalu.length > 0 && !ringkas ? 'Opsional, ada hasil dari sesi sebelumnya' : 'Opsional'} buka={bagianBuka === 'lab'} onClick={() => ketukBagian('lab')} />
              <div className={bagianBuka === 'lab' ? 'pb-3 pt-2' : 'hidden'}>
              {labLalu.length > 0 && !ringkas && <div className="mb-4 border-b border-slate-200 pb-3"><p className="mb-1.5 text-sm text-slate-600">Dari sesi sebelumnya</p><HasilLab catatan={labLalu} /></div>}
              <LabRadiologyUpload
                clinicId={userDetails?.clinic_id || therapist?.clinic_id}
                value={formData.lab_radiology_data}
                onChange={(lab_radiology_data) => setFormData((prev) => ({ ...prev, lab_radiology_data }))}
              />
              </div>
            </div>

            {/* Edukasi Pasien */}
            <div id="soap-sec-edukasi" className="scroll-mt-16 rounded-[14px] border border-[#D5E1E2] bg-white px-3.5 py-1.5">
              <JudulTambahan judul="Edukasi pasien" ket={cuplikan(formData.education) || 'Terisi otomatis setelah diagnosa dipilih'} buka={bagianBuka === 'edukasi'} onClick={() => ketukBagian('edukasi')} />
              <div className={bagianBuka === 'edukasi' ? 'pb-3 pt-1' : 'hidden'}>
              <div className="flex items-center gap-2 mb-2.5">
                <span className="ml-auto flex items-center gap-1.5">
                  {educationAuto ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">
                      <Sparkles className="h-3 w-3" /> Dari template diagnosa
                    </span>
                  ) : diagnosisLabels.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setEducationAuto(true)}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-white px-2 py-0.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      <RefreshCw className="h-3 w-3" /> Susun ulang dari diagnosa
                    </button>
                  )}
                </span>
              </div>
              <AutoGrowTextarea
                placeholder="Terisi otomatis dari template edukasi setelah diagnosa dipilih. Bisa diedit."
                className={`bg-slate-50/80 border-slate-200 resize-none rounded-app focus:bg-white focus:border-slate-300 transition-colors ${isPWA ? 'min-h-[150px] text-base' : 'min-h-[150px] md:min-h-[300px]'}`}
                value={formData.education}
                onChange={(e) => {
                  setEducationAuto(false);
                  setFormData({ ...formData, education: e.target.value });
                }}
              />
              </div>
            </div>

            </div>

            {/* Submit */}
            <div className={`sticky ${filledByAdmin ? 'bottom-0' : 'bottom-[calc(60px+var(--jarak-dok))]'} z-20 flex items-center gap-2 border-t border-[#D5E1E2] bg-white px-3.5 py-2.5 lg:bottom-0 lg:pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] shadow-[0_-4px_12px_rgba(16,36,47,0.06)]`}>
              <button
                type="button"
                className="h-11 shrink-0 rounded-xl px-3 text-sm font-semibold text-[#546A72] hover:bg-slate-100"
                onClick={() => {
                  savedRef.current = true;
                  clearSoapDraft(draftKey);
                  cabutKabar(idGagal);
                  if (window.history.length > 1) {
                    navigate(-1);
                  } else {
                    navigate(basePath);
                  }
                }}
              >
                Batal
              </button>
              <div className="min-w-0 flex-1 text-[11.5px] leading-snug text-[#546A72]" aria-live="polite">
                {(() => {
                  const kurang = soapFields.filter((f) => statusSoap[f.key].tanpaIsi).map((f) => f.label);
                  if (linkedRecapId && isValidUUID(linkedRecapId) && diagnosis.length === 0) kurang.unshift('Diagnosa');
                  if (umumKurang) kurang.unshift(infoBagian(umumKurang).judul);
                  if (ringkas) kurang.splice(0, kurang.length, ...kurang.filter((k) => !['Subjective', 'Objective', 'Plan'].includes(k)), ...kurangRingkas.map((k) => k.teks));
                  else if (nrsMissing) kurang.unshift('NRS hari ini');
                  else if (nprsRule.missing && nprsRule.where === 'lanjutan') kurang.push('Nyeri hari ini');
                  if (!ringkas) soapFields.forEach((f) => { if (f.key !== 'plan' || terisi(formData, 'plan')) kurang.push(...kurangDi[f.key].filter(Boolean)); });
                  const betulkan = soapFields.filter((f) => statusSoap[f.key].kode === 'betulkan').map((f) => f.label);
                  if (!kurang.length) return betulkan.length ? `Betulkan: ${betulkan.join(', ')}` : 'Semua lengkap';
                  const short = { Diagnosa: 'Dx', 'Sendi yang kaku': 'Sendi', 'Area otot yang nyeri': 'Area', 'Tulang yang patah': 'Tulang', Subjective: 'S', Objective: 'O', Assessment: 'A', Plan: 'P' };
                  return (
                    <>
                      <span className="sm:hidden">Kurang: {kurang.map((k) => short[k] || k).join(', ')}</span>
                      <span className="hidden sm:inline">Kurang: {kurang.join(', ')}</span>
                    </>
                  );
                })()}
              </div>
              <Button type="submit" className="h-11 shrink-0 rounded-xl bg-app-accent px-5 font-bold hover:bg-app-accent-hover" disabled={loading}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Save className="w-4 h-4 mr-2" /> Simpan SOAP</>}
              </Button>
            </div>

          </form>
        </CardContent>
      </Card>

      <Dialog open={progressDialog} onOpenChange={setProgressDialog}>
        <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto max-sm:pb-32">
          <DialogHeader>
            <DialogTitle>Update Kondisi Klinis</DialogTitle>
            <DialogDescription>Klik yang berubah dari terapi sebelumnya.</DialogDescription>
          </DialogHeader>
          <ObjectiveProgressUpdate
            currentText={formData.objective}
            lastVas={nyeriSalinan}
            onApply={(text) => {
              setFormData((prev) => ({ ...prev, objective: text }));
              setProgressDialog(false);
              toast({ title: 'Kondisi diperbarui', description: 'Baris "Update Kondisi" ditambahkan ke Objective.', className: 'bg-blue-50 border-blue-200 text-blue-800' });
            }}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={reviseOpen} onOpenChange={(v) => !revising && setReviseOpen(v)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Simpan revisi SOAP</DialogTitle>
            <DialogDescription>Portal dan PDF pasien ikut berubah. Invoice tidak berubah.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <label htmlFor="alasan-revisi" className="text-sm font-semibold text-slate-700">Alasan revisi</label>
            <Textarea id="alasan-revisi" value={reviseReason} onChange={(e) => setReviseReason(e.target.value)} rows={3} />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setReviseOpen(false)} disabled={revising}>Batal</Button>
            <Button type="button" onClick={submitRevision} disabled={revising}>
              {revising && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Simpan Revisi
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {ttvBuka && (
        <RecapVitalsDialog
          open
          onOpenChange={setTtvBuka}
          recap={{ ...recapInfo, id: linkedRecapId, patient_id: formData.patient_id }}
          existing={recapVitals}
          onDone={() => window.dispatchEvent(new CustomEvent('medical-record-updated', { detail: { patientId: formData.patient_id } }))}
        />
      )}
      {cekResep && <CekResep ids={cekResep} planData={formData.plan_data} onBatal={() => setCekResep(null)} onSelesai={selesaiCekResep} />}
      <DialogAlasan
        temuan={tanyaCek}
        onPerbaiki={() => { bukaTemuan(tanyaCek); setTanyaCek([]); }}
        onSimpan={(alasan) => { setFormData((prev) => tulisAlasan(prev, tanyaCek, alasan)); setTanyaCek([]); setSimpanLagi(true); }}
      />

      <Dialog open={outsideReminderOpen} onOpenChange={setOutsideReminderOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Recovery belum diambil di luar paket</DialogTitle>
            <DialogDescription>
              "Ambil di luar paket" belum dipilih. Sesi ini akan memotong kuota paket. Lanjutkan?
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Button type="button" onClick={() => setOutsideReminderOpen(false)}>
              Kembali, ambil di luar paket
            </Button>
            <Button type="button" variant="outline" onClick={() => { setOutsideReminderOpen(false); handleSubmit(null, 'package'); }}>
              Tetap simpan sebagai 1 keluhan
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={undoOpen} onOpenChange={(v) => !undoBusy && setUndoOpen(v)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Kembalikan sesi ke paket</DialogTitle>
            <DialogDescription>
              {recapInfo?.invoice_created_at
                ? 'Berlaku setelah disetujui owner.'
                : 'Sesi ini akan memotong kuota paket lagi.'}
            </DialogDescription>
          </DialogHeader>
          <Textarea value={undoReason} onChange={(e) => setUndoReason(e.target.value)} rows={3} placeholder="Alasan (wajib)" />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setUndoOpen(false)} disabled={undoBusy}>Batal</Button>
            <Button type="button" onClick={submitUndoOutside} disabled={undoBusy}>
              {undoBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {recapInfo?.invoice_created_at ? 'Kirim Pengajuan' : 'Kembalikan'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <SOAPHistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        patientId={formData.patient_id}
        onCopy={handleCopySOAP}
      />
    </div>
  );
};

export default MedicalRecordForm;