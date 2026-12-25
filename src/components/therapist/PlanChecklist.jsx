import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Check, ChevronDown, Film, Timer, Upload, Loader2, Plus, Search, VideoOff, X } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { EXERCISE_TYPES } from '@/lib/exerciseTimer';
import { DEFAULT_FREQ, denganJadwal, freqLabel } from '@/lib/exerciseFreq';
import ExerciseFreqPicker from '@/components/therapist/ExerciseFreqPicker';
import { getPlanForDiagnoses, getPlanOptions, getPlanExercisesByIds, searchPlanExercises, getPlanExercisesByMuscle, getPlanMuscleCounts } from '@/lib/api';
import { matchMuscles, ALL_MUSCLES } from '@/data/muscles';
import MuscleExerciseFinder from '@/components/therapist/MuscleExerciseFinder';
import AutoProgramPanel from '@/components/therapist/AutoProgramPanel';
import { PHASE_TITLES, REQUIRED_MANUAL_OPTIONS, NEBULIZER_OPTION, mergePlanPhases, buildPlanText } from '@/data/planModalities';
import GoalTreatment from '@/components/therapist/GoalTreatment';
import TanpaLatihan from '@/components/therapist/TanpaLatihan';
import { BarisDurasi, BarisLatihan, Judul, Pilihan, TombolLain, Wajib } from '@/components/therapist/PlanDaftar';
import { durasiSah, saranTampil } from '@/lib/planSoap';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import { useSimpleMode } from '@/hooks/useSimpleMode';
import ExerciseProgramBar, { QuickDose } from '@/components/therapist/ExerciseProgramBar';
import ClinicExerciseVideoDialog from '@/components/therapist/ClinicExerciseVideoDialog';
import ExerciseTimerConfigDialog from '@/components/therapist/ExerciseTimerConfigDialog';

const VIDEO_BUCKET = 'exercise-videos';

// Penanda ada/tidaknya video latihan (hanya ditampilkan jika fitur video aktif untuk klinik).
const VideoTag = ({ has }) => (has
  ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"><Film className="h-3 w-3" /> Ada video</span>
  : <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500"><VideoOff className="h-3 w-3" /> Belum ada video</span>);

const EMPTY = { epa: [], manual: [], dose: {}, nebulizer: {}, exercises: {}, exDose: {}, exTimer: {}, exType: {}, exFreq: {}, notes: '' };

// Di HP, pemilih dibuka sebagai lembar penuh dari bawah: kolom cari langsung terlihat,
// daftar bisa di-scroll satu lapis, dan tombol "Selesai" selalu terjangkau jempol.
const PickerSheet = ({ open, onClose, title, count, children }) => (
  <DialogPrimitive.Root open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-[80] bg-black/50 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
      <DialogPrimitive.Content
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => e.preventDefault()}
        className="fixed inset-x-0 bottom-0 z-[81] flex h-[92dvh] flex-col rounded-t-3xl bg-white shadow-2xl outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom"
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 py-2.5 pl-4 pr-2">
          <div className="min-w-0">
            <DialogPrimitive.Title className="text-base font-extrabold text-slate-900">{title}</DialogPrimitive.Title>
            <p className="text-xs text-slate-500">{count > 0 ? `${count} dipilih` : 'Ketuk untuk menambahkan'}</p>
          </div>
          <DialogPrimitive.Close aria-label="Tutup" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-slate-500 active:bg-slate-100">
            <X className="h-5 w-5" />
          </DialogPrimitive.Close>
        </div>
        <div className="soap-daftar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">{children}</div>
        <div className="border-t border-slate-100 bg-white px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3">
          <Button type="button" className="h-12 w-full rounded-[16px] text-[15px] font-extrabold" onClick={onClose}>
            Selesai{count > 0 ? ` · ${count} dipilih` : ''}
          </Button>
        </div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>
);

// Daftar lengkap di balik "... lain": lembar penuh di HP, terbuka di tempat di layar lebar.
const Lainnya = ({ label, judul, jumlah, open, onToggle, children }) => {
  const isMobile = useIsMobile();
  return (
    <>
      <TombolLain buka={open && !isMobile} onClick={onToggle}>{label}</TombolLain>
      {open && !isMobile && <div className="col-span-full rounded-[11px] bg-[#f3f7fb] p-3">{children}</div>}
      {isMobile && <PickerSheet open={open} onClose={onToggle} title={judul} count={jumlah}>{children}</PickerSheet>}
    </>
  );
};

const dmyShort = (iso) => { const [, m, d] = String(iso).slice(0, 10).split('-'); return `${d}/${m}`; };

// Status centang pasien di portal: hari ini / terakhir kali. Yang belum dikerjakan tidak ditandai.
const DoneTag = ({ log, today }) => {
  if (!log) return null;
  const isToday = log.last === today;
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium', isToday ? 'bg-emerald-500 text-white' : 'bg-emerald-50 text-emerald-700')}>
      <Check className="h-3 w-3" strokeWidth={3} />
      {isToday ? 'Sudah dilakukan hari ini' : `Terakhir ${dmyShort(log.last)}`}
      {log.sets && ` · ${log.sets[0]}${log.sets[1] ? ` dari ${log.sets[1]}` : ''} set`}
      {log.count > 1 && ` · ${log.count}× (14 hari)`}
      {log.pain != null && ` · NRS ${log.pain}`}
    </span>
  );
};

// Tipe latihan di resep menentukan timer di portal pasien: isotonik = tanpa timer, isometrik = dengan timer.
const TypePicker = ({ name, value, onChange }) => (
  <div role="group" aria-label={`Tipe latihan ${name}`} className="sd-seg" style={{ '--n': 2 }}>
    {[['isotonic', 'Isotonik'], ['isometric', 'Isometrik (timer)']].map(([v, label]) => (
      <button key={v} type="button" data-noscale="" aria-pressed={value === v} onClick={() => onChange(v)} className="sd-opt">{label}</button>
    ))}
  </div>
);

const CARI = 'h-11 rounded-[11px] border-[#b7c6d6] bg-white pl-9 text-base';
const OptionPicker = ({ options, selected, onAdd }) => {
  const [q, setQ] = useState('');
  const list = options.filter((o) => !selected.includes(o) && o.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
        <Input aria-label="Cari" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari..." className={CARI} />
      </div>
      <Pilihan label="Pilihan lain" daftar={list} dipilih={[]} onUbah={(o) => onAdd(o)} />
      {list.length === 0 && <p className="text-sm text-slate-600">Tidak ada pilihan lain.</p>}
    </div>
  );
};

const ExerciseDetail = ({ ex }) => (
  <div className="space-y-1 text-sm leading-snug text-slate-700">
    {ex.h && <p><span className="font-semibold">Cara:</span> {ex.h}</p>}
    {ex.p && <p><span className="font-semibold">Progresi:</span> {ex.p}</p>}
    {ex.c && <p><span className="font-semibold">Perhatian:</span> {ex.c}</p>}
  </div>
);

/**
 * Isian Plan SOAP: modalitas, manual therapy, latihan, target, catatan. Bentuknya sama dengan isian S dan O.
 * value: { epa, manual, dose, exercises: {id: true}, exDose: {id: teks}, goals, notes } | null
 * saran: tindakan tersering per diagnosa, langsung tampil sebagai pilihan (null = sedang dimuat, undefined = tanpa saran).
 *   Tidak ada yang terpilih sendiri; daftar lengkap ada di balik "... lain".
 * tandai: durasi dan target yang belum diisi diberi tanda merah (menyala setelah simpan ditolak).
 * defaultFreq: jadwal utama (halaman Home Program); latihan tanpa jadwal sendiri mengikutinya.
 * onChange(data, text, exerciseNames): text = ringkasan untuk kolom `plan`; exerciseNames = latihan terpilih.
 */
const PlanChecklist = ({ diagnosisLabels, value, onChange, goalsEnabled = false, previousGoals = null, goalSuggestions = [], showVideo = false, previousProgram = null, phaseProgram = null, showModalities = true, showNotes = true, autoProgram = null, saran = undefined, patientId = null, defaultFreq = null, tandai = false }) => {
  // Daftar latihan diambil dari database untuk diagnosa terpilih (disimpan kumulatif).
  const [catalog, setCatalog] = useState({ byDiagnosis: {}, exercises: {}, fetched: [] });
  const [loading, setLoading] = useState(false);
  const [options, setOptions] = useState({ epa: [], manual: [] });
  const [openPicker, setOpenPicker] = useState(null);
  const [openPhase, setOpenPhase] = useState(0);
  const [aturId, setAturId] = useState(null); // latihan yang dosis dan jadwalnya sedang dibuka
  const [durasiManual, setDurasiManual] = useState(false);
  const [bukaCatatan, setBukaCatatan] = useState(false);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const [showCustom, setShowCustom] = useState(false);
  const [customForm, setCustomForm] = useState({ n: '', h: '', d: '', mp: [], t: 'isotonic' });
  const [savingCustom, setSavingCustom] = useState(false);
  const { simple: simpleMode } = useSimpleMode();
  const [programs, setPrograms] = useState([]);
  const [programBusy, setProgramBusy] = useState(false);
  const [results, setResults] = useState({});
  // Filter per otot target: otot terpilih manual, regio, jenis latihan, dan cache hasil per otot.
  const [pickedMuscle, setPickedMuscle] = useState('');
  const [muscleRegion, setMuscleRegion] = useState('Pinggul');
  const [muscleType, setMuscleType] = useState('Semua');
  const [muscleCache, setMuscleCache] = useState({}); // otot -> { data, error }
  const [muscleLoading, setMuscleLoading] = useState(false);
  const [muscleCounts, setMuscleCounts] = useState({});
  const [videoIds, setVideoIds] = useState(new Set());
  const [preview, setPreview] = useState(null); // { id, name, url }
  const [timerFor, setTimerFor] = useState(null); // { id, name }
  const [freqFor, setFreqFor] = useState(null); // id latihan yang jadwalnya sedang diatur
  const [clinicVideo, setClinicVideo] = useState(null); // { id, name } latihan yang videonya diatur
  const [ownVideoIds, setOwnVideoIds] = useState(new Set());
  const data = { ...EMPTY, ...(value || {}) };
  // Pilihan yang dilepas tetap terlihat di tempatnya, dan isian dosisnya kembali bila diketuk lagi.
  const pernah = useRef({ epa: [], manual: [], exercises: [] });
  const ingat = useRef({});
  if (!value) { pernah.current = { epa: [], manual: [], exercises: [] }; ingat.current = {}; }
  const daftarTampil = (key, dipilih) => {
    const awal = saranTampil(saran, key), lama = pernah.current[key];
    dipilih.forEach((x) => { if (!lama.includes(x)) lama.push(x); });
    return [...awal, ...lama.filter((x) => !awal.includes(x))];
  };

  useEffect(() => {
    if (!showVideo) return undefined;
    let alive = true;
    supabase.from('exercise_video_assets').select('exercise_id').then(({ data: rows }) => {
      if (alive) setVideoIds(new Set((rows || []).map((r) => r.exercise_id)));
    });
    return () => { alive = false; };
  }, [showVideo]);

  // Centang latihan oleh pasien di portal (14 hari terakhir): exercise_id -> { last, count, pain }.
  const [doneLogs, setDoneLogs] = useState({});
  const todayIso = new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10); // WIB
  useEffect(() => {
    if (!patientId) { setDoneLogs({}); return undefined; }
    let alive = true;
    const since = new Date(Date.now() + 7 * 3600 * 1000 - 13 * 86400000).toISOString().slice(0, 10);
    supabase.from('patient_exercise_logs').select('exercise_id, done_on, pain_nrs, sets_done, sets_target')
      .eq('patient_id', patientId).eq('is_done', true).gte('done_on', since).order('done_on')
      .then(({ data: rows }) => {
        if (!alive) return;
        const map = {};
        (rows || []).forEach((r) => {
          const cur = map[r.exercise_id] || { last: '', count: 0, pain: null };
          cur.count += 1;
          cur.last = r.done_on;
          cur.pain = r.pain_nrs ?? cur.pain;
          cur.sets = r.sets_done != null ? [r.sets_done, r.sets_target] : null; // set pada hari terakhir
          map[r.exercise_id] = cur;
        });
        setDoneLogs(map);
      });
    return () => { alive = false; };
  }, [patientId]);

  const ownClinicId = userDetails?.clinic_id;
  useEffect(() => {
    if (!ownClinicId) return undefined;
    let alive = true;
    supabase.from('clinic_exercise_videos').select('exercise_id').eq('clinic_id', ownClinicId).then(({ data: rows }) => {
      if (alive) setOwnVideoIds(new Set((rows || []).map((r) => r.exercise_id)));
    });
    return () => { alive = false; };
  }, [ownClinicId]);
  const onVideoChanged = (id, has) => setOwnVideoIds((cur) => { const n = new Set(cur); if (has) n.add(id); else n.delete(id); return n; });

  const openPreview = async (id, name) => {
    setPreview({ id, name, url: null });
    const { data: asset } = await supabase.from('exercise_video_assets').select('storage_path').eq('exercise_id', id).maybeSingle();
    const { data: signed } = asset ? await supabase.storage.from(VIDEO_BUCKET).createSignedUrl(asset.storage_path, 1800) : { data: null };
    setPreview((cur) => (cur?.id === id ? { ...cur, url: signed?.signedUrl || '' } : cur));
  };
  const videoTag = (id) => (showVideo ? <VideoTag has={videoIds.has(id)} /> : null);

  useEffect(() => {
    let alive = true;
    getPlanOptions().then(({ data: opts }) => alive && setOptions({
      epa: opts.epa,
      manual: [...opts.manual, ...REQUIRED_MANUAL_OPTIONS.filter((o) => !opts.manual.includes(o))],
    }));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const missing = diagnosisLabels.filter((l) => !catalog.fetched.includes(String(l).trim().toLowerCase()));
    if (missing.length === 0) return undefined;
    let alive = true;
    setLoading(true);
    getPlanForDiagnoses(missing).then(({ data: res }) => {
      if (!alive) return;
      setCatalog((prev) => ({
        byDiagnosis: { ...prev.byDiagnosis, ...res.byDiagnosis },
        exercises: { ...prev.exercises, ...res.exercises },
        fetched: [...new Set([...prev.fetched, ...missing.map((l) => String(l).trim().toLowerCase())])],
      }));
      setLoading(false);
    });
    return () => { alive = false; };
  }, [diagnosisLabels, catalog.fetched]);

  // Latihan tambahan tersimpan yang belum ada di katalog (mis. saat membuka rekam medis lama).
  const selectedIds = Object.keys(data.exercises).filter((id) => data.exercises[id]);
  const unknownIds = selectedIds.filter((id) => !catalog.exercises[id]).join(',');
  useEffect(() => {
    if (!unknownIds) return undefined;
    let alive = true;
    getPlanExercisesByIds(unknownIds.split(',')).then(({ data: res }) => {
      if (alive) setCatalog((prev) => ({ ...prev, exercises: { ...prev.exercises, ...res } }));
    });
    return () => { alive = false; };
  }, [unknownIds]);

  // Latihan di panel saran (saran undefined = panel tertutup, null = sedang dimuat).
  const saranMissing = [...new Set((saran || []).flatMap((g) => g.exercises))].filter((id) => !catalog.exercises[id]).join(',');
  useEffect(() => {
    if (!saranMissing) return undefined;
    let alive = true;
    getPlanExercisesByIds(saranMissing.split(',')).then(({ data: res }) => {
      if (alive) setCatalog((prev) => ({ ...prev, exercises: { ...prev.exercises, ...res } }));
    });
    return () => { alive = false; };
  }, [saranMissing]);

  // Latihan template fase aktif (pasca-operasi) ikut dimuat ke katalog agar bisa jadi saran.
  const phaseItems = useMemo(() => (phaseProgram?.items || []).filter((it) => it && it.id), [phaseProgram]);
  const phaseMissing = phaseItems.map((it) => it.id).filter((id) => !catalog.exercises[id]).join(',');
  useEffect(() => {
    if (!phaseMissing) return undefined;
    let alive = true;
    getPlanExercisesByIds(phaseMissing.split(',')).then(({ data: res }) => {
      if (alive) setCatalog((prev) => ({ ...prev, exercises: { ...prev.exercises, ...res } }));
    });
    return () => { alive = false; };
  }, [phaseMissing]);

  // Paket program latihan milik klinik (hanya klinik mode sederhana).
  const clinicIdForPrograms = userDetails?.clinic_id;
  useEffect(() => {
    if (!simpleMode || !clinicIdForPrograms) { setPrograms([]); return undefined; }
    let alive = true;
    supabase.from('exercise_program_templates').select('id, name, items').eq('clinic_id', clinicIdForPrograms).order('name')
      .then(({ data: rows }) => { if (alive) setPrograms(rows || []); });
    return () => { alive = false; };
  }, [simpleMode, clinicIdForPrograms]);

  // Pencarian exercise di seluruh katalog (debounce).
  useEffect(() => {
    if (query.trim().length < 2) { setResults({}); setSearching(false); return undefined; }
    let alive = true;
    setSearching(true);
    const t = setTimeout(() => {
      searchPlanExercises(query).then(({ data: res }) => {
        if (!alive) return;
        setResults(res);
        setCatalog((prev) => ({ ...prev, exercises: { ...prev.exercises, ...res } }));
        setSearching(false);
      });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [query]);

  useEffect(() => {
    let alive = true;
    getPlanMuscleCounts().then(({ data: counts }) => { if (alive) setMuscleCounts(counts); });
    return () => { alive = false; };
  }, []);

  // Otot aktif: dikenali dari teks pencarian, atau dipilih lewat chip.
  const searchText = query.trim();
  const matchedMuscles = useMemo(() => matchMuscles(searchText), [searchText]);
  const activeMuscle = searchText.length >= 2
    ? (matchedMuscles.includes(pickedMuscle) ? pickedMuscle : (matchedMuscles[0] || ''))
    : pickedMuscle;
  const activeCached = activeMuscle ? muscleCache[activeMuscle] : null;
  useEffect(() => {
    if (!activeMuscle || muscleCache[activeMuscle]) { setMuscleLoading(false); return undefined; }
    let alive = true;
    setMuscleLoading(true);
    getPlanExercisesByMuscle(activeMuscle).then(({ data: res, error }) => {
      if (!alive) return;
      setMuscleCache((prev) => ({ ...prev, [activeMuscle]: { data: res, error } }));
      if (!error) setCatalog((prev) => ({ ...prev, exercises: { ...prev.exercises, ...res } }));
      setMuscleLoading(false);
    });
    return () => { alive = false; };
  }, [activeMuscle, muscleCache]);
  const muscleItems = useMemo(() => {
    const res = activeCached?.data || {};
    return Object.keys(res).map((id) => ({ id, ex: res[id] }));
  }, [activeCached]);

  const merged = useMemo(
    () => mergePlanPhases(diagnosisLabels, catalog.byDiagnosis),
    [catalog, diagnosisLabels]
  );

  const emit = (next, extra = {}) => {
    const all = { ...catalog.exercises, ...extra };
    const names = Object.keys(next.exercises || {})
      .filter((id) => next.exercises[id] && all[id])
      .map((id) => all[id].n);
    tulisUlang.current = loading || Object.keys(next.exercises || {}).some((id) => next.exercises[id] && !all[id]);
    onChange(next, buildPlanText(next, merged.phases, all), names);
  };
  // Pilihan yang diketuk sebelum daftar latihan selesai dimuat: teks Plan ditulis ulang begitu nama latihannya ada.
  const tulisUlang = useRef(false);
  useEffect(() => {
    if (value && tulisUlang.current && !loading && !unknownIds) emit(data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, loading, unknownIds]);
  const addItem = (key) => (opt) => emit({ ...data, [key]: [...data[key], opt], dose: ingat.current[opt] ? { ...data.dose, [opt]: ingat.current[opt] } : data.dose });
  const removeItem = (key) => (opt) => {
    const dose = { ...data.dose };
    ingat.current[opt] = dose[opt];
    delete dose[opt];
    const next = { ...data, [key]: data[key].filter((x) => x !== opt), dose };
    if (opt === NEBULIZER_OPTION) next.nebulizer = {};
    emit(next);
  };
  const setNebulizer = (field, on) => emit({ ...data, nebulizer: { ...data.nebulizer, [field]: on } });
  const setDose = (name, text) => emit({ ...data, dose: { ...data.dose, [name]: text } });
  // Tipe yang pernah dipilih untuk pasien ini ikut terbawa saat latihannya dipakai lagi; selain itu ikut perpustakaan.
  const withType = (map, id, type) => {
    const t = map?.[id] || type || (previousProgram || []).find((p) => p.id === id)?.type;
    return t ? { ...map, [id]: t } : (map || {});
  };
  const jadwalLalu = (id) => (previousProgram || []).find((p) => p.id === id)?.freq;
  const addExercise = (id) => {
    const next = { ...data, exercises: { ...data.exercises, [id]: true }, exType: withType(data.exType, id) };
    if (!ingat.current[id]) next.exFreq = denganJadwal(data.exFreq, id, jadwalLalu(id) || catalog.exercises[id]?.fr);
    Object.entries(ingat.current[id] || {}).forEach(([k, v]) => { if (v !== undefined) next[k] = { ...(next[k] || {}), [id]: v }; });
    emit(next);
  };
  const addPhaseExercise = (it) => emit({
    ...data,
    exercises: { ...data.exercises, [it.id]: true },
    exDose: it.dose && !data.exDose[it.id] ? { ...data.exDose, [it.id]: it.dose } : data.exDose,
    exType: withType(data.exType, it.id, it.type),
    exFreq: denganJadwal(data.exFreq, it.id, it.freq || jadwalLalu(it.id) || catalog.exercises[it.id]?.fr),
  });

  // Exercise buatan sendiri (tidak ada di katalog): disimpan di plan_exercises milik klinik ini,
  // sehingga ikut muncul di pencarian, program Clinara pasien, dan PDF.
  const openCustom = (name = '') => { setCustomForm({ n: name, h: '', d: '', mp: [], t: 'isotonic' }); setShowCustom(true); };
  const saveCustom = async () => {
    const n = customForm.n.trim();
    if (!n) { toast({ variant: 'destructive', title: 'Nama latihan wajib diisi' }); return; }
    if (!userDetails?.clinic_id) { toast({ variant: 'destructive', title: 'Klinik tidak dikenali' }); return; }
    setSavingCustom(true);
    const id = `x-${crypto.randomUUID()}`;
    const row = { id, name: n, grp: 'Tambahan klinik', how_to: customForm.h.trim() || null, dose: customForm.d.trim() || null, clinic_id: userDetails.clinic_id, exercise_type: customForm.t || 'isotonic' };
    if (customForm.mp.length) row.muscles_primary = customForm.mp; // hanya dikirim bila diisi (kolom baru)
    const { error } = await supabase.from('plan_exercises').insert(row);
    setSavingCustom(false);
    if (error) { toast({ variant: 'destructive', title: 'Latihan gagal disimpan', description: error.message }); return; }
    const ex = { n, g: row.grp, h: row.how_to, d: row.dose, p: null, c: null, t: row.exercise_type, mp: customForm.mp, ms: [] };
    setCatalog((prev) => ({ ...prev, exercises: { ...prev.exercises, [id]: ex } }));
    emit({ ...data, exercises: { ...data.exercises, [id]: true } }, { [id]: ex });
    setShowCustom(false);
    setQuery('');
    toast({ title: 'Latihan ditambahkan', description: n });
  };
  const removeExercise = (id) => {
    ingat.current[id] = Object.fromEntries(['exDose', 'exTimer', 'exType', 'exFreq'].map((k) => [k, data[k]?.[id]]));
    const exercises = { ...data.exercises };
    const exDose = { ...data.exDose };
    delete exercises[id];
    delete exDose[id];
    const exTimer = { ...(data.exTimer || {}) };
    delete exTimer[id];
    const exType = { ...(data.exType || {}) };
    delete exType[id];
    const exFreq = { ...(data.exFreq || {}) };
    delete exFreq[id];
    emit({ ...data, exercises, exDose, exTimer, exType, exFreq });
  };
  const typeOf = (id) => data.exType?.[id] || catalog.exercises[id]?.t || 'isotonic';
  const setExType = (id, t) => emit({ ...data, exType: { ...(data.exType || {}), [id]: t } });
  const setExTimer = (id, cfg) => {
    const exTimer = { ...(data.exTimer || {}) };
    if (cfg) exTimer[id] = cfg; else delete exTimer[id];
    emit({ ...data, exTimer });
  };
  const setExFreq = (id, freq) => {
    const exFreq = { ...(data.exFreq || {}) };
    if (freq) exFreq[id] = freq; else delete exFreq[id];
    emit({ ...data, exFreq });
  };
  const setExDose = (id, text) => emit({ ...data, exDose: { ...data.exDose, [id]: text } });

  // Terapkan sekumpulan latihan (program terakhir / paket) sekaligus; dosis yang sudah diisi tidak ditimpa.
  const applyProgram = async (items, overwriteDose = false) => {
    const list = (items || []).filter((it) => it && it.id);
    if (list.length === 0) return;
    setProgramBusy(true);
    const missing = list.map((it) => it.id).filter((id) => !catalog.exercises[id]);
    let loaded = {};
    if (missing.length) {
      const { data: res } = await getPlanExercisesByIds(missing);
      loaded = res || {};
      setCatalog((prev) => ({ ...prev, exercises: { ...prev.exercises, ...loaded } }));
    }
    const exercises = { ...data.exercises };
    const exDose = { ...data.exDose };
    let exType = data.exType || {};
    let exFreq = data.exFreq || {};
    let added = 0;
    list.forEach((it) => {
      if (!catalog.exercises[it.id] && !loaded[it.id]) return; // latihan sudah tidak ada di katalog
      if (!exercises[it.id]) added += 1;
      exercises[it.id] = true;
      if (it.dose && (overwriteDose || !exDose[it.id])) exDose[it.id] = it.dose;
      exType = withType(exType, it.id, it.type);
      // Program terakhir dipakai apa adanya: tanpa jadwal berarti memang setiap hari.
      exFreq = denganJadwal(exFreq, it.id, it.freq || (items !== previousProgram && !data.exercises[it.id] ? (catalog.exercises[it.id] || loaded[it.id]).fr : null));
    });
    emit({ ...data, exercises, exDose, exType, exFreq }, loaded);
    setProgramBusy(false);
    toast({ title: added ? `${added} latihan ditambahkan` : 'Semua latihan sudah ada' });
  };
  const saveProgram = async (name) => {
    if (!userDetails?.clinic_id) return false;
    setProgramBusy(true);
    const items = selectedIds.map((id) => ({ id, dose: (data.exDose[id] || '').trim(), type: typeOf(id) }));
    const { data: row, error } = await supabase.from('exercise_program_templates')
      .insert({ clinic_id: userDetails.clinic_id, name, items }).select('id, name, items').single();
    setProgramBusy(false);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menyimpan paket', description: error.message }); return false; }
    setPrograms((list) => [...list, row].sort((a, b) => a.name.localeCompare(b.name)));
    toast({ title: 'Paket disimpan', description: name });
    return true;
  };
  const deleteProgram = async (id) => {
    const { error } = await supabase.from('exercise_program_templates').delete().eq('id', id);
    if (error) { toast({ variant: 'destructive', title: 'Gagal menghapus paket', description: error.message }); return; }
    setPrograms((list) => list.filter((p) => p.id !== id));
  };

  const togglePicker = (name) => setOpenPicker((cur) => (cur === name ? null : name));
  const totalExercises = merged.phases.reduce((n, ids) => n + ids.length, 0);
  // Template fase hanya menampilkan latihan yang belum ada di saran per diagnosa, supaya daftar tidak ganda.
  const coveredIds = new Set(merged.phases.flat());
  const phaseExtra = phaseItems.filter((it) => !coveredIds.has(it.id));
  const searchIds = Object.keys(results).filter((id) => !data.exercises[id] && !(activeMuscle && muscleCache[activeMuscle]?.data?.[id]));
  const searchMode = query.trim().length >= 2;

  const latihanLain = (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <Input value={query} onChange={(e) => { setQuery(e.target.value); setPickedMuscle(''); setMuscleType('Semua'); }} placeholder="Cari nama latihan atau otot..." aria-label="Cari nama latihan atau otot" className={CARI} />
      </div>
      {showCustom ? (
        <div className="space-y-2 rounded-app border border-app-accent/40 bg-white p-3">
          <p className="text-xs font-semibold text-slate-700">Latihan baru (hanya untuk klinik ini)</p>
          <Input aria-label="Nama latihan" value={customForm.n} onChange={(e) => setCustomForm({ ...customForm, n: e.target.value })} placeholder="Nama latihan" className="h-11 rounded-app-sm text-base" autoFocus />
          <Textarea aria-label="Cara melakukan" value={customForm.h} onChange={(e) => setCustomForm({ ...customForm, h: e.target.value })} placeholder="Cara melakukan (opsional)" rows={2} className="rounded-app-sm text-base" />
          <Input aria-label="Dosis" value={customForm.d} onChange={(e) => setCustomForm({ ...customForm, d: e.target.value })} placeholder="Dosis, mis. 3 x 10 atau 10 x tahan 5 detik (opsional)" className="h-11 rounded-app-sm text-base" />
          <select value={customForm.t || 'isotonic'} onChange={(e) => setCustomForm({ ...customForm, t: e.target.value })} aria-label="Tipe latihan" className="h-11 w-full rounded-app-sm border border-slate-200 bg-white px-2 text-base">
            {EXERCISE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <div className="space-y-1">
            <p className="text-[11px] font-semibold text-slate-600">Otot target (opsional)</p>
            <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
              {ALL_MUSCLES.map((m) => {
                const on = customForm.mp.includes(m);
                return (
                  <button key={m} type="button" aria-pressed={on}
                    onClick={() => setCustomForm({ ...customForm, mp: on ? customForm.mp.filter((x) => x !== m) : [...customForm.mp, m] })}
                    className={cn('min-h-[40px] rounded-full border px-3 text-sm', on ? 'border-app-accent bg-app-accent text-white' : 'border-slate-200 text-slate-600')}>{m}</button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCustom(false)} disabled={savingCustom} className="min-h-[44px] rounded-app-sm border border-slate-300 bg-white px-4 text-sm text-slate-700 hover:bg-slate-50">Batal</button>
            <button type="button" onClick={saveCustom} disabled={savingCustom} className="inline-flex items-center gap-1 rounded-app-sm bg-app-accent min-h-[44px] px-4 text-sm font-semibold text-white hover:bg-app-accent-hover disabled:opacity-60">
              {savingCustom && <Loader2 className="h-3 w-3 animate-spin" />} Simpan dan pilih
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => openCustom(query.trim())} className="inline-flex min-h-[40px] items-center gap-1.5 text-left text-sm font-semibold text-app-accent-hover hover:underline">
          <Plus className="h-3.5 w-3.5" /> Tidak ada di daftar? Tambah latihan sendiri
        </button>
      )}
      <MuscleExerciseFinder
        searchMode={searchMode}
        matched={matchedMuscles}
        active={activeMuscle}
        onPick={setPickedMuscle}
        region={muscleRegion}
        onRegion={(r) => { setMuscleRegion(r); setPickedMuscle(''); setMuscleType('Semua'); }}
        type={muscleType}
        onType={setMuscleType}
        items={muscleItems}
        counts={muscleCounts}
        loading={muscleLoading}
        error={activeCached?.error}
        selected={data.exercises}
        onAdd={addExercise}
        videoTag={videoTag}
      />
      {searchMode ? (
        <div className="space-y-1.5 sm:max-h-64 sm:overflow-y-auto">
          {activeMuscle && searchIds.length > 0 && <p className="text-xs font-semibold text-slate-700">Cocok dengan nama latihan</p>}
          {searching && <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Mencari...</div>}
          {!searching && searchIds.length === 0 && !activeMuscle && <p className="text-xs text-slate-500">Tidak ada latihan yang cocok.</p>}
          {searchIds.map((id) => (
            <button key={id} type="button" onClick={() => addExercise(id)} className="flex w-full items-center justify-between gap-2 rounded-app border border-slate-200 bg-white px-3 py-3 text-left hover:border-app-accent/50 hover:bg-app-soft">
              <span className="min-w-0">
                <span className="block text-sm font-medium text-slate-800">{results[id].n}</span>
                <span className="block text-xs text-slate-500">{[results[id].g, results[id].d].filter(Boolean).join(' · ')}</span>
                {videoTag(id)}
              </span>
              <Plus className="h-4 w-4 shrink-0 text-app-accent" />
            </button>
          ))}
        </div>
      ) : activeMuscle ? null : (
        <div className="space-y-2">
          {loading && <div className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Memuat daftar latihan...</div>}
          {diagnosisLabels.length === 0 && <p className="text-xs text-slate-500">Pilih diagnosa atau cari latihan.</p>}
          {!loading && diagnosisLabels.length > 0 && totalExercises === 0 && phaseItems.length === 0 && <p className="text-xs text-slate-500">Belum ada saran untuk diagnosa ini.</p>}
          {phaseExtra.length > 0 && (() => {
            const avail = phaseExtra.filter((it) => catalog.exercises[it.id] && !data.exercises[it.id]);
            return (
              <div className="rounded-app border border-sky-200 bg-white">
                <p className="px-3 py-2 text-sm font-semibold text-slate-700">
                  Template {phaseProgram.label}
                  <span className="ml-2 text-xs font-normal text-slate-500">{phaseExtra.length - avail.length}/{phaseExtra.length}</span>
                </p>
                <ul className="space-y-1.5 px-2 pb-2">
                  {avail.length === 0 && <li className="px-1 py-1 text-xs text-slate-500">Semua latihan template ini sudah dipilih.</li>}
                  {avail.map((it) => (
                    <li key={it.id}>
                      <button type="button" onClick={() => addPhaseExercise(it)} className="flex w-full items-center justify-between gap-2 rounded-app-sm border border-slate-100 px-3 py-3 text-left hover:border-app-accent/50 hover:bg-app-soft">
                        <span className="min-w-0">
                          <span className="block text-sm font-medium text-slate-800">{catalog.exercises[it.id].n}</span>
                          <span className="block text-xs text-slate-500">{it.dose || catalog.exercises[it.id].d}</span>
                          {videoTag(it.id)}
                        </span>
                        <Plus className="h-4 w-4 shrink-0 text-app-accent" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })()}
          {merged.phases.map((ids, i) => {
            const avail = ids.filter((id) => catalog.exercises[id] && !data.exercises[id]);
            if (!ids.length) return null;
            return (
              <div key={PHASE_TITLES[i]} className="rounded-app border border-slate-200 bg-white">
                <button type="button" onClick={() => setOpenPhase(openPhase === i ? -1 : i)} className="flex w-full items-center justify-between px-3 py-2 text-left">
                  <span className="text-sm font-semibold text-slate-700">{PHASE_TITLES[i]}</span>
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    {ids.length - avail.length}/{ids.length}
                    <ChevronDown className={cn('h-4 w-4 transition-transform', openPhase === i && 'rotate-180')} />
                  </span>
                </button>
                {openPhase === i && (
                  <ul className="space-y-1.5 px-2 pb-2">
                    {avail.length === 0 && <li className="px-1 py-1 text-xs text-slate-500">Semua latihan fase ini sudah dipilih.</li>}
                    {avail.map((id) => (
                      <li key={id}>
                        <button type="button" onClick={() => addExercise(id)} className="flex w-full items-center justify-between gap-2 rounded-app-sm border border-slate-100 px-3 py-3 text-left hover:border-app-accent/50 hover:bg-app-soft">
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-slate-800">{catalog.exercises[id].n}</span>
                            <span className="block text-xs text-slate-500">{catalog.exercises[id].d}</span>
                            {videoTag(id)}
                          </span>
                          <Plus className="h-4 w-4 shrink-0 text-app-accent" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  const adaSaran = (saran || []).filter((g) => g.epa.length + g.manual.length + g.exercises.length > 0);
  // "… lain" hanya masuk akal bila sudah ada pilihan yang tampil.
  const namaLain = (nama, tampil) => (tampil ? `${nama} lain` : `Pilih ${nama.toLowerCase()}`);
  const latihanLainLabel = namaLain('Latihan', daftarTampil('exercises', selectedIds).length > 0);
  const tindakan = (key, title, list) => {
    const lain = namaLain(title, daftarTampil(key, data[key]).length > 0);
    return (
    <section aria-label={title}>
      <Judul jumlah={data[key].length}>{title}</Judul>
      <Pilihan label={title} daftar={daftarTampil(key, data[key])} dipilih={data[key]} onUbah={(x, on) => (on ? removeItem : addItem)(key)(x)}>
        <Lainnya label={lain} judul={lain} jumlah={data[key].length} open={openPicker === key} onToggle={() => togglePicker(key)}>
          <OptionPicker options={list} selected={data[key]} onAdd={addItem(key)} />
        </Lainnya>
      </Pilihan>
    </section>
    );
  };
  const pakaiDurasiManual = durasiManual || data.manual.some((x) => durasiSah(data.dose[x]));

  return (
    <div className="soap-root">
    <div className="soap-daftar space-y-5">
      {saran === null && <p className="flex min-h-[40px] items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Memuat saran</p>}
      {adaSaran.length > 0 && <p className="sd-catatan !py-0">Pilihan awal: paling sering untuk {adaSaran.map((g) => g.label).join(' dan ')}.</p>}

      {showModalities && (
        <div>
          {tindakan('epa', 'Modalitas', options.epa)}
          {data.epa.length > 0 && (
            <div className="mt-2">
              <p className="sd-head">Durasi (menit) <Wajib /></p>
              {data.epa.map((x) => <BarisDurasi key={x} nama={x} nilai={data.dose[x]} onUbah={(t) => setDose(x, t)} tandai={tandai} />)}
            </div>
          )}
          {data.epa.includes(NEBULIZER_OPTION) && (
            <div className="mt-2">
              <p className="sd-head">Perlengkapan nebulizer</p>
              <p className="sd-catatan !pt-0">Biaya masuk rekap. Jangan pilih bila milik pasien.</p>
              <div className="sd-grid">
                {[['mask', 'Masker dari klinik'], ['drug', 'Obat dari klinik']].map(([field, label]) => {
                  const on = !!data.nebulizer?.[field];
                  return (
                    <button key={field} type="button" data-noscale="" aria-pressed={on} onClick={() => setNebulizer(field, !on)} className="sd-centang">
                      <span aria-hidden="true">{on && <Check className="h-3.5 w-3.5" />}</span>{label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {showModalities && (
        <div>
          {tindakan('manual', 'Manual therapy', options.manual)}
          {data.manual.length > 0 && (pakaiDurasiManual
            ? <div className="mt-2"><p className="sd-head">Durasi (menit), opsional</p>{data.manual.map((x) => <BarisDurasi key={x} nama={x} nilai={data.dose[x]} onUbah={(t) => setDose(x, t)} />)}</div>
            : <button type="button" onClick={() => setDurasiManual(true)} className="mt-1 min-h-[40px] text-sm font-semibold text-app-accent-hover hover:underline">Isi durasi (opsional)</button>)}
        </div>
      )}

      <section aria-label="Latihan">
        <Judul jumlah={selectedIds.length}>Latihan <Wajib /></Judul>
        <div className="space-y-2">
          {autoProgram && (
            <AutoProgramPanel
              phaseLabel={autoProgram.phaseLabel}
              items={autoProgram.items}
              records={autoProgram.records}
              clinicalRows={autoProgram.clinicalRows}
              busy={programBusy}
              onApply={(items) => applyProgram(items, true)}
            />
          )}
          {simpleMode && (
            <ExerciseProgramBar
              programs={programs}
              previousProgram={previousProgram}
              phaseProgram={phaseProgram}
              selectedIds={selectedIds}
              onApply={applyProgram}
              onSave={saveProgram}
              onDelete={deleteProgram}
              busy={programBusy}
            />
          )}
          <ul className="m-0 list-none p-0">
            {daftarTampil('exercises', selectedIds).map((id) => {
              const ex = catalog.exercises[id];
              const on = !!data.exercises[id];
              if (!ex) return on ? <li key={id} className="flex min-h-[44px] items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Memuat latihan</li> : null;
              const freq = data.exFreq?.[id] || defaultFreq || DEFAULT_FREQ;
              return (
                <BarisLatihan
                  key={id}
                  nama={ex.n}
                  ket={[(on && data.exDose[id]) || ex.d, on && (data.exFreq?.[id] || defaultFreq) && freqLabel(freq)].filter(Boolean).join(' · ')}
                  tanda={on && doneLogs[id] ? <span className="mt-1 block"><DoneTag log={doneLogs[id]} today={todayIso} /></span> : null}
                  aktif={on}
                  onKetuk={() => (on ? removeExercise(id) : addExercise(id))}
                  buka={aturId === id}
                  onBuka={() => { setAturId(aturId === id ? null : id); setFreqFor(null); }}
                >
                  <div className="space-y-3">
                    <label className="block text-sm font-medium">Dosis
                      <input type="text" value={data.exDose[id] || ''} onChange={(e) => setExDose(id, e.target.value)} placeholder={ex.d || 'Mis. 3 x 10'} aria-label={`Dosis ${ex.n}`} className="sd-input mt-1 font-normal" />
                    </label>
                    {simpleMode && !(data.exDose[id] || '').trim() ? <QuickDose onPick={(t) => setExDose(id, t)} /> : null}
                    <TypePicker name={ex.n} value={typeOf(id)} onChange={(t) => setExType(id, t)} />
                    <div className="sd-plan-grid">
                      <button type="button" data-noscale="" onClick={() => setFreqFor(freqFor === id ? null : id)} aria-expanded={freqFor === id} aria-label={`Jadwal ${ex.n}: ${freqLabel(freq)}`} className="sd-opt gap-1.5"><CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />{freqLabel(freq)}</button>
                      {typeOf(id) === 'isometric' && <button type="button" data-noscale="" onClick={() => setTimerFor({ id, name: ex.n })} className="sd-opt gap-1.5"><Timer className="h-4 w-4 shrink-0" aria-hidden="true" />{data.exTimer?.[id] ? 'Timer diatur' : 'Atur timer'}</button>}
                      {showVideo && videoIds.has(id) && <button type="button" data-noscale="" onClick={() => openPreview(id, ex.n)} className="sd-opt gap-1.5"><Film className="h-4 w-4 shrink-0" aria-hidden="true" />Lihat video</button>}
                      {ownClinicId && <button type="button" data-noscale="" onClick={() => setClinicVideo({ id, name: ex.n })} className="sd-opt gap-1.5"><Upload className="h-4 w-4 shrink-0" aria-hidden="true" />{ownVideoIds.has(id) ? 'Video klinik' : 'Unggah video'}</button>}
                    </div>
                    {freqFor === id && (
                      <div className="max-w-md space-y-3">
                        <ExerciseFreqPicker name={ex.n} value={freq} onChange={(f) => setExFreq(id, f)} />
                        {defaultFreq && data.exFreq?.[id] && (
                          <Button type="button" variant="outline" size="sm" className="h-10" onClick={() => setExFreq(id, null)}>Ikuti jadwal utama</Button>
                        )}
                      </div>
                    )}
                    <ExerciseDetail ex={ex} />
                  </div>
                </BarisLatihan>
              );
            })}
            {loading && selectedIds.every((id) => catalog.exercises[id]) && adaSaran.length > 0 && !daftarTampil('exercises', selectedIds).some((id) => catalog.exercises[id]) && (
              <li className="flex min-h-[44px] items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Memuat latihan</li>
            )}
          </ul>
          <div className="grid gap-2">
            <Lainnya label={latihanLainLabel} judul={latihanLainLabel} jumlah={selectedIds.length} open={openPicker === 'exercise'} onToggle={() => togglePicker('exercise')}>{latihanLain}</Lainnya>
            {selectedIds.length === 0 && <TanpaLatihan nilai={data.tanpa_latihan} tandai={tandai} onUbah={(a) => emit({ ...data, tanpa_latihan: a })} />}
          </div>
          {merged.cautions.map((c) => (
            <p key={c.label} className="rounded-app-sm bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <span className="font-semibold">Perhatian{merged.cautions.length > 1 ? ` (${c.label})` : ''}:</span> {c.text}
            </p>
          ))}
        </div>
      </section>

      <ExerciseTimerConfigDialog exercise={timerFor} dose={timerFor ? data.exDose[timerFor.id] : ''} value={timerFor ? data.exTimer?.[timerFor.id] : null}
        onSave={(cfg) => { setExTimer(timerFor.id, cfg); setTimerFor(null); }} onClose={() => setTimerFor(null)} />
      <ClinicExerciseVideoDialog exercise={clinicVideo} onClose={() => setClinicVideo(null)} onChanged={onVideoChanged} />
      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{preview?.name}</DialogTitle></DialogHeader>
          {preview?.url
            ? <video src={preview.url} controls autoPlay playsInline className="w-full rounded-lg bg-black" />
            : <div className="flex h-40 items-center justify-center gap-2 rounded-lg bg-slate-100 text-sm text-slate-500">
                {preview?.url === '' ? 'Video tidak dapat dimuat.' : <><Loader2 className="h-4 w-4 animate-spin" /> Memuat video…</>}
              </div>}
        </DialogContent>
      </Dialog>

      {goalsEnabled && (
        <GoalTreatment goals={data.goals} previousGoals={previousGoals} suggestions={goalSuggestions} tandai={tandai} onChange={(goals) => emit({ ...data, goals })} />
      )}

      {showNotes && (data.notes || bukaCatatan ? (
        <section aria-label="Catatan">
          <Judul>Catatan</Judul>
          <Textarea aria-label="Catatan Plan" autoFocus={bukaCatatan && !data.notes} placeholder="Mis. edukasi, frekuensi kunjungan"
            className="min-h-[80px] resize-none rounded-[11px] border-[#b7c6d6] bg-white text-base"
            value={data.notes}
            onChange={(e) => { setBukaCatatan(true); emit({ ...data, notes: e.target.value }); }}
          />
        </section>
      ) : <TombolLain className="w-full" onClick={() => setBukaCatatan(true)}>Catatan</TombolLain>)}
    </div>
    </div>
  );
};

export default PlanChecklist;
