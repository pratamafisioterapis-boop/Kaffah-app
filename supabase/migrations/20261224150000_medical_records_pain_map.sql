-- Tanda lokasi nyeri yang ditunjuk pasien pada gambar tubuh saat pengisian SOAP.
alter table public.medical_records add column if not exists pain_map jsonb;
comment on column public.medical_records.pain_map is 'Lokasi nyeri di gambar tubuh: { badan: pria|wanita, titik: [{ id, pandang, x, y, nama, nyeri, rasa, luas, jalur }] }. Kalimatnya tetap ada di kolom subjective.';
