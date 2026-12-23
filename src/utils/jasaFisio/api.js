// Simpan dan muat Jasa Bulanan. Satu baris per akun per bulan (RLS: pemilik saja).

import { supabase } from '@/lib/customSupabaseClient';
import { ATURAN_AWAL, PENERIMA_AWAL, porsiBulan } from './hitung';

const TABEL = 'insentif_bulanan_laporan';

const kosong = () => ({
  isi: {}, berkas: {}, tabungan: [], diTf: null, tanpaPdf: false, pasienTumbang: null, spreadsheetId: null,
  aturan: { ...ATURAN_AWAL }, penerima: PENERIMA_AWAL.map((p) => ({ ...p })), terapis: [],
});

// Bulan sebelumnya yang datanya asli (bukan perkiraan), untuk porsi tanpa PDF.
export async function muatAcuan(userId, bulan) {
  const { data, error } = await supabase.from(TABEL).select('periode_bulan, data')
    .eq('owner_user_id', userId).lt('periode_bulan', `${bulan}-01`).not('data->penerima', 'is', null)
    .order('periode_bulan', { ascending: false }).limit(12);
  if (error) throw error;
  for (const b of data || []) {
    const porsi = b.data.tanpaPdf ? {} : porsiBulan(b.data);
    if (Object.keys(porsi).length) return { bulan: b.periode_bulan.slice(0, 7), porsi };
  }
  return null;
}

export async function muatBulan(userId, bulan) {
  const tgl = `${bulan}-01`;
  const { data: ada, error } = await supabase.from(TABEL).select('data, baris')
    .eq('owner_user_id', userId).eq('periode_bulan', tgl).maybeSingle();
  if (error) throw error;
  if (ada?.data?.penerima) return { data: { ...kosong(), ...ada.data }, baris: ada.baris || {}, baru: false };

  // Bulan baru: susunan penerima, penyesuaian, dan daftar terapis ikut bulan terakhir yang terisi.
  const { data: lalu, error: e2 } = await supabase.from(TABEL).select('data')
    .eq('owner_user_id', userId).lt('periode_bulan', tgl).not('data->penerima', 'is', null)
    .order('periode_bulan', { ascending: false }).limit(1).maybeSingle();
  if (e2) throw e2;
  const d = lalu?.data || {};
  const data = kosong();
  ['aturan', 'penerima', 'terapis', 'spreadsheetId'].forEach((k) => { if (d[k]) data[k] = d[k]; });
  return { data, baris: {}, baru: true };
}

export async function simpanBulan(userId, bulan, isi) {
  const { error } = await supabase.from(TABEL)
    .upsert({ owner_user_id: userId, periode_bulan: `${bulan}-01`, ...isi }, { onConflict: 'owner_user_id,periode_bulan' });
  if (error) throw error;
}

export const idSpreadsheet = (teks) => /\/d\/([\w-]{20,})/.exec(teks || '')?.[1] || (/^[\w-]{20,}$/.test((teks || '').trim()) ? teks.trim() : null);

// Fungsi server yang menyalin format Desember 2026 ke tab bulan ini di spreadsheet utama.
export async function panggilSpreadsheet(body) {
  const { data, error } = await supabase.functions.invoke('jasa-spreadsheet', { body });
  if (error) {
    const isi = await error.context?.json?.().catch(() => null);
    throw new Error(isi?.error || 'Tidak bisa menghubungi server.');
  }
  if (data?.error) throw Object.assign(new Error(data.error), { kode: data.kode });
  return data;
}
