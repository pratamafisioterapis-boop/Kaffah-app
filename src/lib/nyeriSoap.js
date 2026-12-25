// Nyeri hari ini (0-10) di SOAP: satu tempat isi, satu tempat simpan.
// Diisi lewat tombol angka (SubjectiveQuickFields, atau Lanjutan kilat pada kunjungan lanjutan) dan
// disimpan HANYA di Objective, karena grafik nyeri portal pasien (`portal_extract_nprs`), goal, dan aturan
// wajib NPRS membacanya dari sana. SOAP lama yang mencatatnya di Subjective tetap terbaca.
import { currentProgressVas } from '@/components/therapist/ObjectiveProgressUpdate';
import { objectiveNprs } from '@/lib/nprsRule';
import { nrsFromSubjective } from '@/lib/soapDictation';

// Hanya angka yang ditulis tombol; kalimat yang diketik terapis di belakangnya tidak ikut diganti.
const BARIS = /(^|\n)\*\*Skala nyeri \(NPRS\):\*\* *\d{1,2}\/10\.?/i;
const BARIS_SUBJECTIVE = /(^|\n)\*\*Skala Nyeri \(NRS\):\*\*(?: *\d{1,2} *\/ *10\.?)?/i;
const DARI_TEMPLATE = /(NPRS *: *\(?)\d{1,2}(\)? *\/ *10)/i;
const PROGRES = /nyeri sekarang *\d{1,2}\/10(?: *\((?:turun dari|naik dari|tetap) (\d{1,2})\/10\))?/i;

const rapikan = (t) => t.replace(/\n{3,}/g, '\n\n').trim();
// Baris dibuang beserta barisnya; bila ada ketikan di belakangnya, ketikan itu tetap di baris sendiri.
const buang = (t, re) => rapikan(t.replace(re, (m, awal, i) => (/^[^\S\n]*\S/.test(t.slice(i + m.length)) ? awal : '')));

/** Buang angka nyeri dari Subjective (cara lama, atau hasil dikte). */
export const tanpaNyeriSubjective = (subjective) => (
  BARIS_SUBJECTIVE.test(subjective || '') ? buang(String(subjective), BARIS_SUBJECTIVE) : subjective || ''
);

/** Nyeri hari ini yang tercatat, atau null. */
export const bacaNyeri = ({ subjective, objective }) => (
  currentProgressVas(objective) ?? objectiveNprs(objective) ?? nrsFromSubjective(subjective)
);

/** Pasang, ganti, atau hapus (n = null) nyeri hari ini. Teks lain tidak disentuh. */
export const tulisNyeri = ({ subjective, objective }, n) => {
  const teks = String(objective || '').replace(/\s+$/, '');
  const hasil = (o) => ({ subjective: tanpaNyeriSubjective(subjective), objective: o });
  // Kunjungan lanjutan: angka hari ini ada di baris "Update Kondisi".
  if (n !== null && currentProgressVas(teks) !== null) {
    return hasil(teks.replace(PROGRES, (_, dulu) => {
      const banding = dulu === undefined ? '' : n < Number(dulu) ? ` (turun dari ${dulu}/10)` : n > Number(dulu) ? ` (naik dari ${dulu}/10)` : ` (tetap ${dulu}/10)`;
      return `nyeri sekarang ${n}/10${banding}`;
    }).replace(/(Update Kondisi: )n(?=yeri sekarang)/i, '$1N'));
  }
  if (n === null) {
    const tanpaProgres = teks.replace(/(^|\n)Update Kondisi:[^\n]*/i, (baris, awal) => {
      const isi = baris.replace(/^\n?Update Kondisi:/i, '').replace(PROGRES, '').replace(/^[ ,]+/, '');
      return /[\p{L}\d]/u.test(isi) ? `${awal}Update Kondisi: ${isi.charAt(0).toUpperCase()}${isi.slice(1)}` : awal;
    });
    return hasil(buang(tanpaProgres, BARIS).replace(DARI_TEMPLATE, '$1.....$2'));
  }
  if (BARIS.test(teks)) return hasil(teks.replace(BARIS, `$1**Skala nyeri (NPRS):** ${n}/10.`));
  if (DARI_TEMPLATE.test(teks)) return hasil(teks.replace(DARI_TEMPLATE, `$1${n}$2`));
  return hasil([teks, `**Skala nyeri (NPRS):** ${n}/10.`].filter(Boolean).join('\n'));
};

/** Pisahkan baris nyeri dari Objective: { baris, sisa }. Untuk fitur yang mengganti atau menambah teks Objective. */
export const pisahNyeri = (objective) => {
  const teks = String(objective || ''), baris = (BARIS.exec(teks)?.[0] || '').trim();
  return { baris, sisa: baris ? buang(teks, BARIS) : teks };
};

/**
 * Template Objective tanpa isian NPRS, karena nyeri sudah diisi lewat tombol angka.
 * Isian gabungan "nyeri dan gatal" menyisakan gatalnya. Judul yang jadi kosong ikut dibuang.
 */
export const templateTanpaNyeri = (template) => {
  if (!/NPRS/i.test(template || '')) return template;
  const baris = template.split('\n')
    .map((l) => l.replace(/^(\s*)NPRS \(nyeri dan gatal\)/i, '$1Gatal (0-10)'))
    .filter((l) => !/^\s*(?:- )?NPRS\s*:?\s*\(\.+\)\s*\/\s*10\s*\.?\s*$/i.test(l));
  return baris.filter((l, i) => {
    if (!/^\s*Pengukuran\s*$/i.test(l)) return true;
    const lanjut = baris.slice(i + 1).find((x) => x.trim());
    return !!lanjut && !/^@@VARIAN/.test(lanjut) && (/^\s*- /.test(lanjut) || / : /.test(lanjut));
  }).join('\n').trim();
};
