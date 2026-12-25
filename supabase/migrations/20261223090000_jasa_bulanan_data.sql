-- Halaman Jasa Bulanan (konversi-dokter) menyimpan isian di satu kolom jsonb,
-- dan baris PDF swasta/ranap beserta daftar terapis di kolom terpisah supaya
-- simpan otomatis tidak mengirim ulang ratusan baris.
-- Kolom lama dibiarkan; tidak dipakai lagi oleh aplikasi.
alter table public.insentif_bulanan_laporan
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists baris jsonb not null default '{}'::jsonb;
