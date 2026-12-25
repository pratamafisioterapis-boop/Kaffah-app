-- Tangga progresi dosis per latihan (urutan dari dosis awal ke yang lebih berat), untuk saran naik level
-- di program latihan otomatis. USULAN AWAL dari dosis di template fase: tinjau dan ubah sesuai praktik klinik.
-- Langkah terakhir otomatis ditambahkan aplikasi: teks kolom progression (bila ada) atau "Tambah beban atau tahanan bertahap".
-- Latihan yang tidak diisi di sini memakai tangga yang dihitung aplikasi dari dosis template.
alter table public.plan_exercises add column if not exists progression_ladder text[];

update public.plan_exercises p
set progression_ladder = v.ladder
from (values
('AK01',array['3×10','3×12','3×15']::text[]),
('AK02',array['3×15']::text[]),
('AK06',array['3×15']::text[]),
('AK07',array['3×15']::text[]),
('AK08',array['10×tahan 5 dtk','10×tahan 8 dtk','10×tahan 10 dtk']::text[]),
('AK09',array['3×12','3×15']::text[]),
('AK10',array['3×30 dtk','3×45 dtk','3×60 dtk']::text[]),
('AK11',array['3×30 dtk','3×45 dtk','3×60 dtk']::text[]),
('AK16',array['3×6','3×8','3×10']::text[]),
('AK17',array['3×5','3×7','3×9']::text[]),
('AK20',array['3×10','3×12','3×15']::text[]),
('AN01',array['3×10','3×12','3×15']::text[]),
('CG01',array['3×10','3×12','3×15']::text[]),
('CZ01',array['3×8','3×10','3×12']::text[]),
('DJ01',array['3×10','3×12','3×15']::text[]),
('DL01',array['3×10','3×12','3×15']::text[]),
('DM01',array['3×15']::text[]),
('GL01',array['3×12','3×15']::text[]),
('GN02',array['10 mnt','15 mnt','20 mnt']::text[]),
('GN11',array['10 mnt','15 mnt','20 mnt']::text[]),
('HP02',array['3×12','3×15']::text[]),
('HP03',array['3×12','3×15']::text[]),
('HP09',array['10×tahan 5 dtk','10×tahan 8 dtk','10×tahan 10 dtk']::text[]),
('HP12',array['3×10','3×12','3×15']::text[]),
('HP13',array['3×10','3×12','3×15']::text[]),
('HP14',array['3×12','3×15']::text[]),
('HP17',array['3×10','3×12','3×15']::text[]),
('HP18',array['3×8','3×10','3×12']::text[]),
('HP24',array['10×tahan 5 dtk','10×tahan 8 dtk','10×tahan 10 dtk']::text[]),
('KN01',array['10×tahan 5 dtk','10×tahan 8 dtk','10×tahan 10 dtk']::text[]),
('KN03',array['3×10','3×12','3×15']::text[]),
('KN04',array['3×15']::text[]),
('KN05',array['3×30 dtk','3×45 dtk','3×60 dtk']::text[]),
('KN06',array['3×10','3×12','3×15']::text[]),
('KN07',array['3×10','3×12','3×15']::text[]),
('KN09',array['3×10','3×12','3×15']::text[]),
('KN10',array['3×8','3×10','3×12']::text[]),
('KN17',array['3×30 dtk','3×45 dtk','3×60 dtk']::text[]),
('KN18',array['3×8','3×10','3×12']::text[]),
('KN19',array['3×30 dtk','3×45 dtk','3×60 dtk']::text[]),
('LB07',array['10×tahan 5 dtk','10×tahan 8 dtk','10×tahan 10 dtk']::text[]),
('LB08',array['3×10','3×12','3×15']::text[]),
('LB09',array['3×8','3×10','3×12']::text[]),
('LE01',array['3×15']::text[]),
('NR06',array['5 mnt','10 mnt','15 mnt']::text[])
) as v(id, ladder)
where p.id = v.id and p.clinic_id is null and p.progression_ladder is null;
