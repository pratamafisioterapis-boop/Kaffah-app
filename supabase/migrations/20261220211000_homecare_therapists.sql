-- Alur home care tahap 3: penanda terapis home care, jam yang ditawarkan di Telegram, dan jam rekomendasi.
-- Isi awal diambil dari nama terapis (Prasetyo, Alma, Nur Fadila). Owner bisa mengubahnya langsung di tabel.

alter table public.physiotherapists
  add column if not exists homecare_eligible boolean not null default false,
  add column if not exists homecare_times text[] not null default '{}',
  add column if not exists homecare_recommended text;

comment on column public.physiotherapists.homecare_eligible is
  'Terapis yang muncul sebagai pilihan saat permintaan home care disetujui di Telegram.';
comment on column public.physiotherapists.homecare_times is
  'Jam (HH:MM) yang ditawarkan di Telegram untuk home care terapis ini.';
comment on column public.physiotherapists.homecare_recommended is
  'Jam yang diberi tanda rekomendasi (⭐) di Telegram.';

update public.physiotherapists
set homecare_eligible = true,
    homecare_times = array['09:00', '15:30'],
    homecare_recommended = '15:30'
where is_active and name ilike '%prasetyo%';

update public.physiotherapists
set homecare_eligible = true,
    homecare_times = array['09:00', '10:00', '11:00'],
    homecare_recommended = '10:00'
where is_active and (name ilike '%alma%' or name ilike '%fadila%');
