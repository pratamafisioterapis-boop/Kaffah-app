import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { getPlanExercisesByMuscle, getPlanForDiagnoses, getPlanMuscleCounts, searchPlanExercises } from '@/lib/api';
import { matchMuscles } from '@/data/muscles';
import { mergePlanPhases } from '@/data/planModalities';
import { faseAwal, ototAwal, wilayahAwal } from '@/lib/pilihLatihan';

/**
 * Data untuk lembar pilih latihan (PilihLatihan.jsx): saran diagnosa per fase, cari nama, dan cari otot.
 * Dipakai Plan SOAP (PlanChecklist) dan Latihan di klinik (TambahLatihan). propsPilih = semua isian PilihLatihan selain yang dipilih.
 */
export const useKatalogLatihan = (diagnosisLabels, { nyeri = null, showVideo = true } = {}) => {
  // Daftar latihan diambil dari database untuk diagnosa terpilih (disimpan kumulatif).
  const [catalog, setCatalog] = useState({ byDiagnosis: {}, exercises: {}, fetched: [] });
  const [loading, setLoading] = useState(false);
  const [tabFase, setTabFase] = useState(null); // null = mengikuti nyeri hari ini
  const [gagalMuat, setGagalMuat] = useState(false);
  const [ulang, setUlang] = useState(0);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState({});
  const [gagalCari, setGagalCari] = useState(false);
  // Filter per otot target: otot terpilih manual, regio, jenis latihan, dan cache hasil per otot.
  const [pickedMuscle, setPickedMuscle] = useState('');
  const [muscleRegion, setMuscleRegion] = useState(null); // null = mengikuti diagnosa
  const [muscleCache, setMuscleCache] = useState({}); // otot -> { data, error }
  const [muscleLoading, setMuscleLoading] = useState(false);
  const [muscleCounts, setMuscleCounts] = useState({});
  const [videoIds, setVideoIds] = useState(new Set());

  useEffect(() => {
    if (!showVideo) return undefined;
    let alive = true;
    supabase.from('exercise_video_assets').select('exercise_id').then(({ data: rows }) => {
      if (alive) setVideoIds(new Set((rows || []).map((r) => r.exercise_id)));
    });
    return () => { alive = false; };
  }, [showVideo]);

  useEffect(() => {
    const missing = diagnosisLabels.filter((l) => !catalog.fetched.includes(String(l).trim().toLowerCase()));
    if (missing.length === 0) return undefined;
    let alive = true;
    setLoading(true);
    setGagalMuat(false);
    getPlanForDiagnoses(missing).catch((error) => ({ error })).then(({ data: res, error }) => {
      if (!alive) return;
      if (error) { setGagalMuat(true); setLoading(false); return; }
      setCatalog((prev) => ({
        byDiagnosis: { ...prev.byDiagnosis, ...res.byDiagnosis },
        exercises: { ...prev.exercises, ...res.exercises },
        fetched: [...new Set([...prev.fetched, ...missing.map((l) => String(l).trim().toLowerCase())])],
      }));
      setLoading(false);
    });
    return () => { alive = false; };
  }, [diagnosisLabels, catalog.fetched, ulang]);

  // Pencarian exercise di seluruh katalog (debounce).
  useEffect(() => {
    if (query.trim().length < 2) { setResults({}); setSearching(false); return undefined; }
    let alive = true;
    setSearching(true);
    const t = setTimeout(() => {
      searchPlanExercises(query).catch((error) => ({ data: {}, error })).then(({ data: res, error }) => {
        if (!alive) return;
        setGagalCari(!!error);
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

  const merged = useMemo(
    () => mergePlanPhases(diagnosisLabels, catalog.byDiagnosis),
    [catalog, diagnosisLabels]
  );
  const wilayahDiagnosa = useMemo(() => wilayahAwal(merged.phases, catalog.exercises), [merged, catalog.exercises]);

  // Otot aktif: dikenali dari teks pencarian, atau dipilih lewat chip.
  const searchText = query.trim();
  const matchedMuscles = useMemo(() => matchMuscles(searchText), [searchText]);
  const activeMuscle = searchText.length >= 2
    ? (matchedMuscles.includes(pickedMuscle) ? pickedMuscle : ototAwal(matchedMuscles, wilayahDiagnosa))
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

  const awal = faseAwal(diagnosisLabels.map((l) => catalog.byDiagnosis[String(l).trim().toLowerCase()]?.plan), merged.phases, nyeri);
  const hasilCari = useMemo(() => Object.keys(results), [results]);
  const propsPilih = {
    adaDiagnosa: diagnosisLabels.length > 0,
    memuat: loading,
    gagal: gagalMuat,
    onUlang: () => setUlang((n) => n + 1),
    phases: merged.phases,
    lib: catalog.exercises,
    awal,
    nyeri,
    tab: tabFase,
    onTab: setTabFase,
    query,
    onQuery: (q) => { setQuery(q); setPickedMuscle(''); },
    mencari: searching,
    hasil: hasilCari,
    gagalCari,
    otot: {
      cocok: matchedMuscles, aktif: activeMuscle, items: muscleItems, angka: muscleCounts, memuat: muscleLoading, gagal: !!activeCached?.error,
      wilayah: muscleRegion ?? wilayahDiagnosa, onPilih: setPickedMuscle, onWilayah: (r) => { setMuscleRegion(r); setPickedMuscle(''); },
    },
    adaVideo: (id) => videoIds.has(id),
  };
  return { catalog, setCatalog, loading, merged, videoIds, query, setQuery, propsPilih };
};
