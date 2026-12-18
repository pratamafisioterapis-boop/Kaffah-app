// Kosakata otot target untuk filter exercise (kolom plan_exercises.muscles_primary / muscles_secondary).
// Nama baku di sini HARUS sama dengan isi kolom di database.
export const MUSCLE_REGIONS = [
  { name: 'Pinggul', muscles: ['Hip flexor', 'Gluteus maximus', 'Gluteus medius', 'Adduktor', 'Hip rotator'] },
  { name: 'Paha', muscles: ['Quadriceps', 'Hamstring'] },
  { name: 'Betis & kaki', muscles: ['Betis', 'Tibialis anterior', 'Peroneal', 'Otot kaki'] },
  { name: 'Core & napas', muscles: ['Transversus abdominis', 'Obliques', 'Erector spinae', 'Dasar panggul', 'Diafragma', 'Otot inspirasi'] },
  { name: 'Leher', muscles: ['Deep neck flexor', 'Upper trapezius', 'Levator scapulae', 'Skalenus', 'Sternocleidomastoid', 'Suboksipital'] },
  { name: 'Bahu', muscles: ['Rotator cuff', 'Deltoid', 'Lower trapezius', 'Rhomboid', 'Serratus anterior', 'Pectoralis'] },
  { name: 'Lengan', muscles: ['Biceps', 'Triceps', 'Fleksor pergelangan', 'Ekstensor pergelangan', 'Otot tangan'] },
];

export const ALL_MUSCLES = MUSCLE_REGIONS.flatMap((r) => r.muscles);

// Istilah lain (awam, Indonesia, Inggris) yang dikenali pencarian.
const SYNONYMS = {
  'Hip flexor': ['fleksor hip', 'fleksor pinggul', 'psoas', 'iliopsoas', 'rectus femoris'],
  'Gluteus maximus': ['glute max', 'glute', 'gluteal', 'pantat', 'bokong'],
  'Gluteus medius': ['glute med', 'glute', 'abduktor hip', 'abduktor pinggul'],
  Adduktor: ['adduktor', 'paha dalam', 'groin', 'selangkangan'],
  'Hip rotator': ['piriformis', 'rotator hip', 'rotator pinggul'],
  Quadriceps: ['quad', 'kuadrisep', 'paha depan'],
  Hamstring: ['paha belakang'],
  Betis: ['calf', 'gastrocnemius', 'soleus', 'gastroc'],
  'Tibialis anterior': ['tibialis', 'tulang kering'],
  Peroneal: ['peroneus', 'fibularis'],
  'Otot kaki': ['intrinsik kaki', 'telapak kaki', 'arkus', 'fascia plantar'],
  'Transversus abdominis': ['tra', 'core', 'perut dalam', 'transversus'],
  Obliques: ['oblik', 'samping perut'],
  'Erector spinae': ['punggung', 'ekstensor punggung', 'multifidus', 'paraspinal'],
  'Dasar panggul': ['pelvic floor', 'kegel'],
  Diafragma: ['diaphragm', 'otot napas'],
  'Otot inspirasi': ['otot pernapasan', 'inspiratory'],
  'Deep neck flexor': ['fleksor leher', 'dnf', 'leher dalam'],
  'Upper trapezius': ['trapezius atas', 'upper trap', 'trap', 'otot leher'],
  'Levator scapulae': ['levator', 'otot leher'],
  Skalenus: ['scalene', 'scalenus', 'otot leher'],
  Sternocleidomastoid: ['scm', 'sternokleidomastoid', 'otot leher'],
  Suboksipital: ['suboccipital', 'dasar tengkorak', 'otot leher'],
  'Rotator cuff': ['otot bahu', 'manset rotator', 'supraspinatus', 'infraspinatus', 'subscapularis', 'teres minor'],
  Deltoid: ['deltoideus', 'otot bahu'],
  'Lower trapezius': ['trapezius bawah', 'lower trap'],
  Rhomboid: ['rhomboideus'],
  'Serratus anterior': ['serratus'],
  Pectoralis: ['pectoral', 'dada', 'pektoralis'],
  Biceps: ['bisep', 'lengan depan'],
  Triceps: ['trisep', 'lengan belakang'],
  'Fleksor pergelangan': ['wrist flexor', 'fleksor tangan'],
  'Ekstensor pergelangan': ['wrist extensor', 'ekstensor tangan'],
  'Otot tangan': ['genggam', 'grip', 'jari'],
};

const words = (s) => s.toLowerCase().split(/\s+/);

// Otot yang cocok dengan teks pencarian (nama baku atau istilah lain). Kosong bila teks < 2 huruf.
export const matchMuscles = (query) => {
  const q = String(query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  return ALL_MUSCLES.filter((m) => [m.toLowerCase(), ...(SYNONYMS[m] || [])].some((term) => (
    term.startsWith(q)
    || (q.length >= 3 && words(term).some((w) => w.startsWith(q)))
    || (term.length >= 4 && q.includes(term))
  )));
};

export const regionOfMuscle = (muscle) => MUSCLE_REGIONS.find((r) => r.muscles.includes(muscle))?.name || null;
