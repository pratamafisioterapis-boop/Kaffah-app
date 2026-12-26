import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, Check, Timer, Upload, Loader2, Search } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { Button } from '@/components/ui/button';
import { useIsMobile } from '@/hooks/use-mobile';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { DEFAULT_FREQ, denganJadwal, freqLabel } from '@/lib/exerciseFreq';
import ExerciseFreqPicker from '@/components/therapist/ExerciseFreqPicker';
import { getPlanOptions, getPlanExercisesByIds } from '@/lib/api';
import AturDosis from '@/components/therapist/AturDosis';
import PilihLatihan from '@/components/therapist/PilihLatihan';
import LembarPilih from '@/components/therapist/LembarPilih';
import LatihanSendiri from '@/components/therapist/LatihanSendiri';
import { useKatalogLatihan } from '@/hooks/useKatalogLatihan';
import AutoProgramPanel from '@/components/therapist/AutoProgramPanel';
import { REQUIRED_MANUAL_OPTIONS, NEBULIZER_OPTION, buildPlanText } from '@/data/planModalities';
import { LihatLatihan, TombolGambar } from '@/components/therapist/MediaLatihan';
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

const EMPTY = { epa: [], manual: [], dose: {}, nebulizer: {}, exercises: {}, exDose: {}, exTimer: {}, exType: {}, exFreq: {}, notes: '' };

// Daftar lengkap di balik "... lain": lembar penuh di HP, terbuka di tempat di layar lebar.
const Lainnya = ({ label, judul, jumlah, open, onToggle, children }) => {
  const isMobile = useIsMobile();
  return (
    <>
      <TombolLain buka={open && !isMobile} onClick={onToggle}>{label}</TombolLain>
      {open && !isMobile && <div className="col-span-full rounded-[11px] bg-[#f3f7fb] p-3">{children}</div>}
      {isMobile && <LembarPilih open={open} onClose={onToggle} title={judul} count={jumlah}>{children}</LembarPilih>}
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
 * nyeri: nyeri hari ini (0-10 atau null), menentukan fase yang terbuka duluan.
 * onChange(data, text, exerciseNames): text = ringkasan untuk kolom `plan`; exerciseNames = latihan terpilih.
 */
const PlanChecklist = ({ diagnosisLabels, value, onChange, goalsEnabled = false, previousGoals = null, capaian = [], goalSuggestions = [], showVideo = false, previousProgram = null, phaseProgram = null, showModalities = true, showNotes = true, autoProgram = null, saran = undefined, patientId = null, defaultFreq = null, tandai = false, nyeri = null }) => {
  const { catalog, setCatalog, loading, merged, videoIds, query, setQuery, propsPilih } = useKatalogLatihan(diagnosisLabels, { nyeri, showVideo });
  const [options, setOptions] = useState({ epa: [], manual: [] });
  const [openPicker, setOpenPicker] = useState(null);
  const [aturId, setAturId] = useState(null); // latihan yang dosis dan jadwalnya sedang dibuka
  const [durasiManual, setDurasiManual] = useState(false);
  const [bukaCatatan, setBukaCatatan] = useState(false);
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const [showCustom, setShowCustom] = useState(false);
  const { simple: simpleMode } = useSimpleMode();
  const [programs, setPrograms] = useState([]);
  const [programBusy, setProgramBusy] = useState(false);
  const [preview, setPreview] = useState(null); // { id, pilih } latihan yang sedang dilihat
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

  // Lihat video dan cara satu latihan; pilih = cara menambahkannya bila belum dipilih.
  const lihat = (id, pilih) => setPreview({ id, pilih });
  useEffect(() => {
    let alive = true;
    getPlanOptions().then(({ data: opts }) => alive && setOptions({
      epa: opts.epa,
      manual: [...opts.manual, ...REQUIRED_MANUAL_OPTIONS.filter((o) => !opts.manual.includes(o))],
    }));
    return () => { alive = false; };
  }, []);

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

  // Latihan buatan klinik sendiri langsung terpilih.
  const pakaiSendiri = (id, ex) => {
    setCatalog((prev) => ({ ...prev, exercises: { ...prev.exercises, [id]: ex } }));
    emit({ ...data, exercises: { ...data.exercises, [id]: true } }, { [id]: ex });
    setShowCustom(false);
    setQuery('');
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
  // Template fase hanya menampilkan latihan yang belum ada di saran per diagnosa, supaya daftar tidak ganda.
  const coveredIds = new Set(merged.phases.flat());
  const phaseExtra = phaseItems.filter((it) => !coveredIds.has(it.id));

  const latihanLain = (
    <PilihLatihan
      {...propsPilih}
      template={phaseExtra.length > 0 ? { label: phaseProgram.label, items: phaseExtra.map((it) => ({ ...it, onPilih: () => addPhaseExercise(it) })) } : null}
      dipilih={data.exercises}
      onTambah={addExercise}
      onLepas={removeExercise}
      onLihat={lihat}
      formSendiri={showCustom ? <LatihanSendiri nama={query.trim()} onBatal={() => setShowCustom(false)} onSimpan={pakaiSendiri} /> : null}
      onSendiri={() => setShowCustom(true)}
    />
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
                  gambar={<TombolGambar id={id} nama={ex.n} video={videoIds.has(id)} onLihat={() => lihat(id, () => addExercise(id))} />}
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
                    <AturDosis dosis={(data.exDose[id] || '').trim() ? data.exDose[id] : ex.d} onUbah={(t) => setExDose(id, t)} />
                    {simpleMode && !(data.exDose[id] || '').trim() ? <QuickDose onPick={(t) => setExDose(id, t)} /> : null}
                    <TypePicker name={ex.n} value={typeOf(id)} onChange={(t) => setExType(id, t)} />
                    <div className="sd-plan-grid">
                      <button type="button" data-noscale="" onClick={() => setFreqFor(freqFor === id ? null : id)} aria-expanded={freqFor === id} aria-label={`Jadwal ${ex.n}: ${freqLabel(freq)}`} className="sd-opt gap-1.5"><CalendarClock className="h-4 w-4 shrink-0" aria-hidden="true" />{freqLabel(freq)}</button>
                      {typeOf(id) === 'isometric' && <button type="button" data-noscale="" onClick={() => setTimerFor({ id, name: ex.n })} className="sd-opt gap-1.5"><Timer className="h-4 w-4 shrink-0" aria-hidden="true" />{data.exTimer?.[id] ? 'Timer diatur' : 'Atur timer'}</button>}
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
      <LihatLatihan
        latihan={preview && catalog.exercises[preview.id] ? { id: preview.id, nama: catalog.exercises[preview.id].n, cara: catalog.exercises[preview.id].h, perhatian: catalog.exercises[preview.id].c, dosis: data.exDose[preview.id] || catalog.exercises[preview.id].d } : null}
        dipilih={!!(preview && data.exercises[preview.id])}
        onPilih={() => { preview.pilih(); setPreview(null); }}
        onTutup={() => setPreview(null)}
      />

      {goalsEnabled && (
        <GoalTreatment goals={data.goals} previousGoals={previousGoals} capaian={capaian} suggestions={goalSuggestions} tandai={tandai} onChange={(goals) => emit({ ...data, goals })} />
      )}

      {showNotes && (data.notes || bukaCatatan ? (
        <section aria-label="Catatan untuk pasien">
          <Judul>Catatan untuk pasien</Judul>
          <Textarea aria-label="Catatan untuk pasien" autoFocus={bukaCatatan && !data.notes}
            className="min-h-[80px] resize-none rounded-[11px] border-[#b7c6d6] bg-white text-base"
            value={data.notes}
            onChange={(e) => { setBukaCatatan(true); emit({ ...data, notes: e.target.value }); }}
          />
        </section>
      ) : <TombolLain className="w-full" onClick={() => setBukaCatatan(true)}>Catatan untuk pasien</TombolLain>)}
    </div>
    </div>
  );
};

export default PlanChecklist;
