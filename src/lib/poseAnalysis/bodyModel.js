// Proporsi siluet panduan kamera per pasien, dari usia, jenis kelamin, tinggi dan berat badan.
// Semua nilai relatif terhadap tinggi badan (0 = lantai, 1 = puncak kepala). Pendekatan kasar untuk panduan visual.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const ageYears = (birth, now = new Date()) => {
  if (!birth) return null;
  const b = new Date(birth);
  if (Number.isNaN(b.getTime())) return null;
  return (now - b) / (365.25 * 864e5);
};

export const bodyModel = (patient) => {
  const age = ageYears(patient?.birth_date);
  const kid = age != null && age < 16;
  const a = kid ? clamp(age, 2, 16) : 25;
  const t = kid ? (a - 2) / 14 : 1; // 0 = balita, 1 = dewasa
  const lerp = (x, y) => x + (y - x) * t;
  const h = Number(patient?.height_cm) || null;
  const w = Number(patient?.weight_kg) || null;
  const bmi = h && w ? w / ((h / 100) ** 2) : null;
  // BMI acuan menurut usia (anak lebih rendah), perempuan sedikit lebih rendah.
  const ref = lerp(15.5, 22) - (patient?.gender === 'Perempuan' ? 0.8 : 0);
  const wf = bmi ? clamp(Math.sqrt(bmi / ref), 0.78, 1.45) : 1;
  const female = patient?.gender === 'Perempuan';
  return {
    heightCm: h, weightKg: w, bmi, age, wf,
    head: lerp(0.19, 0.125),            // tinggi kepala
    shoulderY: lerp(0.80, 0.82),        // tinggi bahu dari lantai
    hipY: lerp(0.47, 0.52),             // tinggi sendi panggul dari lantai
    shoulderHalf: lerp(0.10, 0.125) * (female ? 0.92 : 1) * wf,
    hipHalf: lerp(0.075, 0.09) * (female ? 1.08 : 1) * wf,
    ankleHalf: 0.03 * wf,
    depthHalf: lerp(0.05, 0.065) * wf,
    armLen: lerp(0.30, 0.34),
  };
};

export const bodyLabel = (m) => {
  const parts = [];
  if (m.heightCm) parts.push(`${Math.round(m.heightCm)} cm`);
  if (m.weightKg) parts.push(`${Math.round(m.weightKg)} kg`);
  if (m.bmi) parts.push(`IMT ${m.bmi.toFixed(1).replace('.', ',')}`);
  return parts.join(' · ');
};
