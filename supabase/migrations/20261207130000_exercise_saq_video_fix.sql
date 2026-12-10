-- Video "QS01.mp4" sebenarnya memperagakan Short Arc Quadriceps (SAQ), bukan Quad set.
-- Tambahkan SAQ sebagai latihan terpisah (KN20) dan pindahkan videonya dari Quad set (KN01).
-- Quad set tetap ada di katalog/template; videonya menunggu unggahan yang benar.

insert into public.plan_exercises (id, name, grp, how_to, dose, progression, caution, muscles_primary, muscles_secondary, progression_ladder)
values (
  'KN20',
  'Short arc quadriceps (SAQ)',
  'Penguatan',
  'Berbaring telentang, ganjal gulungan handuk atau foam roll di bawah lutut. Luruskan lutut sampai penuh dengan mengangkat tumit, tahan, lalu turunkan perlahan.',
  '10 kali x tahan 5 detik',
  'Tahan lebih lama; tambah beban pergelangan ringan',
  'Jangan memaksa lutut mengunci; hentikan bila nyeri bertambah. Ikuti batas ekstensi dari operator.',
  '{Quadriceps}',
  '{}',
  array['10×tahan 5 dtk','10×tahan 8 dtk','10×tahan 10 dtk']
)
on conflict (id) do nothing;

update public.exercise_video_assets
set exercise_id = 'KN20'
where exercise_id = 'KN01' and storage_path = 'QS01.mp4'
  and exists (select 1 from public.plan_exercises where id = 'KN20')
  and not exists (select 1 from public.exercise_video_assets where exercise_id = 'KN20');
