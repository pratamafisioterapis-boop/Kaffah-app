import { supabase } from '@/lib/customSupabaseClient';
import { resizeImageToJpeg } from '@/lib/imageResize';

const BUCKET = 'exercise-illustrations';

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** [{ exercise_id, url }] urut langkah -> { [id latihan]: [dataURL JPEG] }. Yang gagal diunduh dilewati. */
export const unduhGambarLatihan = async (rows = []) => {
  const images = await Promise.all(rows.map(async (r) => {
    if (!r.url) return null;
    try {
      const res = await fetch(r.url, { signal: AbortSignal.timeout(15000) });
      if (!res.ok) return null;
      return await toDataUrl(await resizeImageToJpeg(await res.blob(), 640, 0.82));
    } catch { return null; }
  }));
  const result = {};
  rows.forEach((r, i) => { if (images[i]) (result[r.exercise_id] ||= []).push(images[i]); });
  return result;
};

// Gambar tiap langkah latihan untuk PDF pasien -> { [id latihan]: [dataURL JPEG, urut langkah] }.
// Diubah ke JPEG karena jsPDF tidak bisa memuat WebP. Gambar yang gagal dimuat dilewati: PDF tetap jadi.
export const getExerciseImages = async (ids = []) => {
  if (!ids.length) return {};
  try {
    const [steps, single] = await Promise.all([
      supabase.from('exercise_illustration_steps').select('exercise_id, step_number, storage_path, small_path')
        .in('exercise_id', ids).order('step_number'),
      supabase.from('exercise_illustrations').select('exercise_id, storage_path, small_path').in('exercise_id', ids),
    ]);
    const withSteps = new Set((steps.data || []).map((r) => r.exercise_id));
    const rows = [...(steps.data || []), ...(single.data || []).filter((r) => !withSteps.has(r.exercise_id))];
    if (!rows.length) return {};

    const { data: signed } = await supabase.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.small_path || r.storage_path), 600);
    return await unduhGambarLatihan(rows.map((r, i) => ({ exercise_id: r.exercise_id, url: signed?.[i]?.signedUrl })));
  } catch { return {}; }
};
