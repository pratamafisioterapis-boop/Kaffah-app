-- Kolom hitung `phone_digits` untuk pencarian pasien berdasarkan nomor HP.
--
-- Nomor HP di patients.phone tersimpan dalam beberapa bentuk ("085740455222",
-- "0857-4045-5222", "+62 857-4045-5222"). Fungsi ini mengembalikan angkanya
-- saja, sehingga aplikasi bisa mencari `phone_digits.ilike.%85740455222%`
-- dan menemukan semua bentuk itu (lihat src/lib/patientSearch.js).
--
-- Ini "computed field" PostgREST: fungsi yang menerima satu baris patients.
-- Tidak menambah kolom di tabel, tidak ikut select('*'), tidak bisa ditulis,
-- dan tidak mengubah data apa pun. RLS tabel patients tetap berlaku.

create or replace function public.phone_digits(p public.patients)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(coalesce(p.phone, ''), '\D', '', 'g');
$$;

comment on function public.phone_digits(public.patients) is
  'Nomor HP pasien, angka saja (untuk pencarian no. HP dengan format apa pun).';

grant execute on function public.phone_digits(public.patients) to authenticated, service_role;

notify pgrst, 'reload schema';
