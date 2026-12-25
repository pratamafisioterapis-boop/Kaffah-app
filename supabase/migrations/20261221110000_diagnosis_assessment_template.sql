-- Template Assessment (SOAP) per diagnosa, melengkapi subjective_template & objective_template.
-- Bila diagnosa terpilih punya assessment_template, kolom Assessment di form rekam medis
-- terisi dari teks ini (selama mode otomatis aktif); bila tidak, perilaku lama (ICF / nama diagnosa).
ALTER TABLE public.operational_options
  ADD COLUMN IF NOT EXISTS assessment_template text;

-- Isi awal: Post op lumbar (dicocokkan lewat nama, hanya baris yang masih kosong).
UPDATE public.operational_options
   SET assessment_template = $t$Post operasi lumbal (ICD-10: Z98.1 + Z47.8)
Body structure/function: nyeri pada area lumbal dan sekitar luka operasi, keterbatasan lingkup gerak sendi lumbal, penurunan kekuatan otot core dan ekstremitas bawah, serta gangguan stabilitas lumbal.
Activity limitation: kesulitan duduk-berdiri, berjalan, membungkuk, dan mengangkat beban.
Participation restriction: terbatas dalam aktivitas sehari-hari dan pekerjaan.
Perhatian: hindari fleksi, rotasi, dan angkat berat sesuai instruksi dokter bedah.$t$
 WHERE category = 'diagnosa'
   AND lower(btrim(label)) = 'post op lumbar'
   AND assessment_template IS NULL;
