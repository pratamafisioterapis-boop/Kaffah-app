import { supabase } from '@/lib/customSupabaseClient';
import { posterPath } from '@/lib/videoPoster';

const VIDEO = 'exercise-videos';
const GAMBAR = 'exercise-illustrations';
const UMUR = 50 * 60 * 1000; // tautan berlaku 60 menit
const simpanan = new Map(); // id -> { url, sampai }
let antre = new Map(); // id -> [resolve]

const tautan = async (bucket, paths) => {
  if (!paths.length) return {};
  const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, 3600);
  return Object.fromEntries((data || []).filter((x) => x.signedUrl).map((x) => [x.path, x.signedUrl]));
};

// Satu permintaan untuk semua kartu yang tampil bersamaan. Sampul video dulu, gambar latihan sebagai cadangan.
const ambil = async () => {
  const kini = antre;
  antre = new Map();
  const ids = [...kini.keys()];
  const hasil = {};
  try {
    const [v, g] = await Promise.all([
      supabase.from('exercise_video_assets').select('exercise_id').in('exercise_id', ids),
      supabase.from('exercise_illustrations').select('exercise_id, storage_path, small_path').in('exercise_id', ids),
    ]);
    const berVideo = (v.data || []).map((r) => r.exercise_id);
    const sampul = await tautan(VIDEO, berVideo.map(posterPath));
    berVideo.forEach((id) => { if (sampul[posterPath(id)]) hasil[id] = sampul[posterPath(id)]; });
    const sisa = (g.data || []).filter((r) => !hasil[r.exercise_id]);
    const gambar = await tautan(GAMBAR, sisa.map((r) => r.small_path || r.storage_path));
    sisa.forEach((r) => { const u = gambar[r.small_path || r.storage_path]; if (u) hasil[r.exercise_id] = u; });
  } catch { /* kartu tetap bisa dipakai tanpa gambar */ }
  kini.forEach((terima, id) => {
    if (hasil[id]) simpanan.set(id, { url: hasil[id], sampai: Date.now() + UMUR });
    terima.forEach((fn) => fn(hasil[id] || ''));
  });
};

/** Gambar kecil satu latihan; '' bila tidak ada. */
export const gambarKecil = (id) => {
  const ada = simpanan.get(id);
  if (ada && ada.sampai > Date.now()) return Promise.resolve(ada.url);
  return new Promise((terima) => {
    if (!antre.size) setTimeout(ambil, 30);
    antre.set(id, [...(antre.get(id) || []), terima]);
  });
};

/** Media satu latihan: { video, gambar: [url], milikKlinik }. Video klinik sendiri menggantikan video bawaan, sama seperti di portal. */
export const mediaLatihan = async (id, clinicId) => {
  const [own, def] = await Promise.all([
    clinicId ? supabase.from('clinic_exercise_videos').select('storage_path').eq('clinic_id', clinicId).eq('exercise_id', id).maybeSingle() : { data: null },
    supabase.from('exercise_video_assets').select('storage_path, small_path').eq('exercise_id', id).maybeSingle(),
  ]);
  const path = own.data?.storage_path || def.data?.small_path || def.data?.storage_path;
  if (path) {
    const url = (await tautan(VIDEO, [path]))[path];
    if (url) return { video: url, gambar: [], milikKlinik: !!own.data?.storage_path };
  }
  const [langkah, satu] = await Promise.all([
    supabase.from('exercise_illustration_steps').select('storage_path, small_path').eq('exercise_id', id).order('step_number'),
    supabase.from('exercise_illustrations').select('storage_path, small_path').eq('exercise_id', id),
  ]);
  const paths = ((langkah.data?.length ? langkah.data : satu.data) || []).map((r) => r.small_path || r.storage_path);
  const urls = await tautan(GAMBAR, paths);
  return { video: '', gambar: paths.map((p) => urls[p]).filter(Boolean), milikKlinik: false };
};
