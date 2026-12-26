// Hubungan antar anggota Grup Keluarga.
//
// Staf memilih "A adalah <hubungan> dari B". Di database disimpan satu arah
// ("from adalah relation dari to"); hubungan kebalikan (anak, cucu, keponakan,
// menantu) disimpan dengan arah dibalik. Lihat migrasi
// 20261216100000_family_kinds_suggestions.sql (family_relation_store).

export const RELATION_CHOICES = [
  { value: 'pasangan', label: 'Pasangan' },
  { value: 'anak', label: 'Anak' },
  { value: 'orang_tua', label: 'Orang tua' },
  { value: 'saudara', label: 'Saudara kandung' },
  { value: 'cucu', label: 'Cucu' },
  { value: 'kakek_nenek', label: 'Kakek atau nenek' },
  { value: 'keponakan', label: 'Keponakan' },
  { value: 'paman_bibi', label: 'Paman atau bibi' },
  { value: 'sepupu', label: 'Sepupu' },
  { value: 'menantu', label: 'Menantu' },
  { value: 'mertua', label: 'Mertua' },
  { value: 'ipar', label: 'Ipar' },
  { value: 'kerabat', label: 'Kerabat lain' },
  { value: 'teman', label: 'Teman' },
  { value: 'kolega', label: 'Kolega' },
];

// Pilihan yang sudah ada sebelum migrasi di atas dijalankan.
export const BASIC_RELATIONS = ['pasangan', 'anak', 'orang_tua', 'saudara', 'kerabat'];

const LABEL = Object.fromEntries(RELATION_CHOICES.map((r) => [r.value, r.label]));
export const relationLabel = (rel) => LABEL[rel] || rel || '';

// pilihan → [nilai tersimpan, dibalik?]
const STORE = {
  anak: ['orang_tua', true],
  cucu: ['kakek_nenek', true],
  keponakan: ['paman_bibi', true],
  menantu: ['mertua', true],
};
export const toStored = (rel) => STORE[rel] || [rel, false];

// Kebalikan pilihan: bila A anak dari B, maka B orang tua dari A.
const INVERSE = {
  anak: 'orang_tua', orang_tua: 'anak',
  cucu: 'kakek_nenek', kakek_nenek: 'cucu',
  keponakan: 'paman_bibi', paman_bibi: 'keponakan',
  menantu: 'mertua', mertua: 'menantu',
};
export const inverseRelation = (rel) => INVERSE[rel] || rel;

// Baris tersimpan dibaca dari sudut pandang anggota `memberId`:
// "memberId adalah <hasil> dari anggota lain".
export const relationOf = (row, memberId) => {
  if (row.from_member_id === memberId) return row.relation;
  return inverseRelation(row.relation);
};

// Label yang memuat dua sebutan ("Kakek atau nenek") dipilih salah satunya
// bila jenis kelamin tercatat; tanpa data, label umumnya dipakai.
const BY_GENDER = {
  pasangan: ['Suami', 'Istri'],
  orang_tua: ['Ayah', 'Ibu'],
  kakek_nenek: ['Kakek', 'Nenek'],
  paman_bibi: ['Paman', 'Bibi'],
};
// gender memakai hasil normalizeGender: 'Laki-laki' atau 'Perempuan'.
export const relationLabelFor = (rel, gender) => {
  const i = ['Laki-laki', 'Perempuan'].indexOf(gender);
  return (i >= 0 && BY_GENDER[rel]?.[i]) || relationLabel(rel);
};

// Anggota lain dari grup-grup keluarga pasien, satu baris per orang, dengan
// hubungan dilihat dari pasien ini ("dia adalah <relations> pasien").
export const familyOf = (groups, patientId) => {
  const people = new Map();
  for (const g of groups || []) {
    const members = (g.family_members || []).filter((m) => m.patients);
    const me = members.find((m) => m.patient_id === patientId);
    if (!me) continue;
    for (const m of members) {
      if (m.patient_id === patientId) continue;
      const person = people.get(m.patient_id)
        || { patientId: m.patient_id, name: m.patients.full_name, gender: m.patients.gender, relations: [] };
      for (const r of g.family_relations || []) {
        const pair = [r.from_member_id, r.to_member_id];
        if (!pair.includes(me.id) || !pair.includes(m.id)) continue;
        const rel = relationOf(r, m.id);
        if (!person.relations.includes(rel)) person.relations.push(rel);
      }
      people.set(m.patient_id, person);
    }
  }
  // Yang hubungannya sudah diisi lebih dulu.
  return [...people.values()].sort((a, b) => (
    (b.relations.length > 0) - (a.relations.length > 0)
    || String(a.name || '').localeCompare(String(b.name || ''), 'id')
  ));
};

// Kalimat untuk satu baris tersimpan.
export const relationSentence = (row, fromName, toName) =>
  `${fromName} adalah ${relationLabel(row.relation).toLowerCase()} dari ${toName}`;

export const GROUP_KINDS = [
  { value: 'keluarga', label: 'Keluarga' },
  { value: 'teman', label: 'Teman' },
  { value: 'kolega', label: 'Kolega' },
];
export const kindLabel = (k) => (GROUP_KINDS.find((x) => x.value === k) || GROUP_KINDS[0]).label;

// Generasi relatif untuk menyusun pohon: orang tua satu tingkat di atas anak.
export const GENERATION_STEP = {
  orang_tua: -1, anak: 1,
  kakek_nenek: -2, cucu: 2,
  paman_bibi: -1, keponakan: 1,
  mertua: -1, menantu: 1,
};
