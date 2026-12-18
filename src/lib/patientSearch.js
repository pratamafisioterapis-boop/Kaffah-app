// Pencarian pasien bersama (nama, no. RM, no. HP).
//
// Nomor HP di tabel `patients` tersimpan dalam berbagai bentuk: "085740455222",
// "0857-4045-5222", "+62 857-4045-5222". Pengguna juga mengetik sesukanya.
// Supaya semua bentuk itu saling ketemu, ketikan yang terlihat seperti nomor HP
// diubah menjadi angka saja (tanpa 0 / 62 di depan), lalu dicocokkan ke kolom
// hitung `phone_digits` (lihat migrasi 20261215180000_patient_phone_digits.sql),
// yaitu nomor HP yang sudah dibuang semua selain angka.
//
// Selama migrasi itu belum dipasang, pencarian jatuh kembali ke kolom `phone`
// biasa (tetap ketemu untuk nomor yang tersimpan tanpa strip/spasi).

import { sanitizeSearchTerm } from './safeFilter.js';

/**
 * Angka inti nomor HP dari ketikan pengguna, atau null bila ketikan bukan
 * nomor HP. "0857-4045-5222", "+62 857 4045 5222", "6285740455222" dan
 * "85740455222" semuanya menjadi "85740455222".
 */
export function phoneSearchDigits(raw) {
  const text = String(raw ?? '').trim();
  if (!/^[+\d\s().-]+$/.test(text)) return null;
  let digits = text.replace(/\D/g, '');
  if (digits.length < 4) return null;
  // "62" di depan hanya kode negara bila jelas nomor lengkap, supaya potongan
  // seperti "6222" tetap dicari apa adanya.
  if (digits.startsWith('62') && (text.startsWith('+') || digits.length >= 10)) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1);
  }
  return digits.length >= 3 ? digits : null;
}

/**
 * String filter untuk `.or()` PostgREST: nama, no. RM, no. HP (apa adanya),
 * ditambah no. HP versi angka saja bila ketikan terlihat seperti nomor HP.
 * Mengembalikan null bila ketikan kosong.
 */
export function patientSearchOr(raw, { phoneDigits = true } = {}) {
  const term = sanitizeSearchTerm(raw);
  if (!term) return null;
  const parts = [
    `full_name.ilike.%${term}%`,
    `medical_record_number.ilike.%${term}%`,
    `phone.ilike.%${term}%`,
  ];
  const digits = phoneSearchDigits(raw);
  if (digits) {
    parts.push(phoneDigits ? `phone_digits.ilike.%${digits}%` : `phone.ilike.%${digits}%`);
  }
  return parts.join(',');
}

const isMissingPhoneDigits = (error) =>
  Boolean(error) && /phone_digits/i.test(`${error.message || ''} ${error.details || ''} ${error.hint || ''}`);

/**
 * Jalankan query pencarian pasien. `makeQuery(orFilter)` membangun query
 * Supabase dengan `.or(orFilter)`. Bila kolom `phone_digits` belum ada di
 * database, query diulang sekali tanpa kolom itu.
 */
export async function searchPatientsWith(raw, makeQuery) {
  const result = await makeQuery(patientSearchOr(raw));
  if (result?.error && isMissingPhoneDigits(result.error)) {
    return makeQuery(patientSearchOr(raw, { phoneDigits: false }));
  }
  return result;
}
