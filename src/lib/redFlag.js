// Skrining red flag: satu baris di Subjective. Wajib untuk pasien baru dan keluhan baru.
export const BARIS_RED_FLAG = /(^|\n)\*\*Skrining red flag:\*\*[^\n]*/i;

/** 'none' | 'ada' | null (belum diisi) */
export const bacaRedFlag = (subjective) => {
  const m = BARIS_RED_FLAG.exec(subjective || '');
  if (!m) return null;
  return /tidak ditemukan/i.test(m[0]) ? 'none' : 'ada';
};
