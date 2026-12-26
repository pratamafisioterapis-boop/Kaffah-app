import { supabase } from '@/lib/customSupabaseClient';
import { guessRegion, entriesToRows } from '@/lib/postopSoap';
import { todayWita } from '@/lib/soapFirst';

// Episode aktif terbaru milik pasien (satu pasien bisa punya beberapa; yang terbaru dipakai).
export const getActiveEpisode = async (patientId) => {
  const { data, error } = await supabase.from('postop_episodes').select('*')
    .eq('patient_id', patientId).eq('status', 'active')
    .order('surgery_date', { ascending: false }).limit(1);
  return { data: data?.[0] || null, error };
};

// Dibuat saat SOAP pasca operasi pertama disimpan. Nama kasus = nama diagnosa yang dipilih.
export const createEpisodeFromSoap = async ({ clinicId, therapistId, patientId, labels, laterality, surgeryDate }) => {
  const region = guessRegion(labels);
  return supabase.from('postop_episodes').insert({
    clinic_id: clinicId,
    patient_id: patientId,
    therapist_id: therapistId || null,
    region,
    procedure_code: 'other',
    procedure_name: labels.join(' + '),
    laterality: laterality || null,
    surgery_date: surgeryDate,
    episode_type: 'postop',
    status: 'active',
  }).select('*').single();
};

// Operasi yang baru dipilih di SOAP (mis. "fusi lumbal" untuk Post op lumbar) ikut ke kasus yang sudah ada.
export const perbaruiNamaKasus = (episode, nama) => supabase.from('postop_episodes').update({
  procedure_name: nama,
  region: episode.region === 'other' ? guessRegion([nama]) : episode.region,
  updated_at: new Date().toISOString(),
}).eq('id', episode.id);

// Fase yang ditetapkan terapis di SOAP. Tab Saran dan aplikasi pasien membaca kolom yang sama.
export const tetapkanFase = (episodeId, faseKey) => supabase.from('postop_episodes')
  .update({ phase_key: faseKey, updated_at: new Date().toISOString() }).eq('id', episodeId);

export const getMeasureDefs = () => supabase.from('postop_measure_defs').select('*').order('name');

export const getEpisodeMeasurements = (episodeId) => supabase.from('postop_measurements')
  .select('measure_code, measured_at, side, value, value_json, created_at')
  .eq('episode_id', episodeId).order('measured_at', { ascending: false }).limit(400);

// Simpan pengukuran satu SOAP. Disimpan ulang (edit SOAP) tanpa menggandakan: baris sesi ini dihapus dulu.
export const saveSoapMeasurements = async ({ clinicId, episodeId, recapId, defs, values, userId, date }) => {
  if (recapId) {
    await supabase.from('postop_measurements').delete()
      .eq('episode_id', episodeId).eq('value_json->>recap_id', recapId);
  }
  const rows = entriesToRows(defs, values).map((r) => ({
    ...r,
    clinic_id: clinicId,
    episode_id: episodeId,
    measured_at: date || todayWita(),
    value_json: recapId ? { recap_id: recapId } : null,
    recorded_by: userId || null,
  }));
  if (rows.length === 0) return { error: null };
  return supabase.from('postop_measurements').insert(rows);
};
