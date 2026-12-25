-- Tinggi dan berat badan pasien: dipakai Analisis Gerak untuk menyesuaikan siluet panduan kamera.
alter table public.patients add column if not exists height_cm numeric(5,1) check (height_cm is null or (height_cm between 40 and 250));
alter table public.patients add column if not exists weight_kg numeric(5,1) check (weight_kg is null or (weight_kg between 3 and 300));
