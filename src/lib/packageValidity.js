// Masa berlaku paket. Paket dengan kode RU di akhir nama (mis. "Paket 5 RU", "Paket 8 RU")
// tidak punya masa berlaku: tanggal habis tidak diisi, dan pengingat otomatis tidak dikirim.
// Aturan ini disepakati klinik Kaffah (20 Des 2026).

/** Apakah jenis/nama paket ini tanpa masa berlaku (berakhiran " RU")? */
export function isNoExpiryPackage(label) {
  return /\bRU\s*$/i.test(String(label || '').trim());
}

/** Masa berlaku (hari) untuk paket baru: null untuk paket tanpa masa berlaku, selain itu katalog atau 30. */
export function defaultValidityDays(label, catalogDays) {
  if (isNoExpiryPackage(label)) return null;
  return catalogDays || 30;
}
