-- Template fase rekonstruksi PCL (draft). Disusun dari teks asli: tinjauan 2021 (KSSTA, PMID 33125531, teks lengkap),
-- tinjauan 2013 (PMID 22484415), 2008 (PMID 18251084), dan tinjauan berbasis bukti 2016 (JAAOS, PMID 27097125):
-- "tidak ada bukti berkualitas tinggi tentang imobilisasi, weight bearing, brace, atau protokol rehabilitasi".
insert into public.postop_measure_defs
 (code,name,category,regions,unit,scale_min,scale_max,higher_is_better,bilateral,threshold_note,source_url,verified) values
 ('pcl_laxity','Laksitas posterior (posterior drawer / instrumented)','laxity','{knee}','grade atau mm',null,null,false,true,
  'Titik akhir tegas (firm endpoint) pada posterior drawer diperlukan sebelum kembali ke olahraga cutting/pivoting (tinjauan 2021)',
  'https://pubmed.ncbi.nlm.nih.gov/33125531/',true)
on conflict (code) do nothing;

insert into public.postop_protocol_templates (clinic_id, region, procedure_code, name, note, phases, source_refs) values
(null,'knee','pcl_recon','Rekonstruksi PCL',
 'Terverifikasi ke teks asli (tinjauan 2021, 2013, 2008). Evidensi lemah: tinjauan berbasis bukti 2016 menyatakan tidak ada bukti berkualitas tinggi tentang imobilisasi, weight bearing, brace, atau protokol rehabilitasi, dan protokol dilaporkan tidak konsisten. Berbeda dari ACL, rehabilitasi PCL dianjurkan lambat dan hati-hati; faktor risiko kegagalan graft antara lain protokol yang terlalu dini atau terlalu progresif. Untuk cedera ligamen ganda (mis. sudut posterolateral/posteromedial), ikuti protokol operator.',
 $j$[
 {"key":"protect","label":"Fase 1: Proteksi graft","weeks":[0,6],
  "goals":["Lindungi graft dan cegah posterior tibial sag","Kendalikan bengkak dan nyeri","Aktivasi quadriceps"],
  "restrictions":["Brace dengan penopang tibia posterior, terkunci ekstensi penuh, selama 3-6 minggu pertama (tinjauan 2021)","Weight bearing: tinjauan 2021 menyebut WBAT dengan brace terkunci, dan di bagian lain parsial di awal lalu penuh; ikuti operator","Latihan ROM dilakukan telungkup (prone) untuk meminimalkan aktivitas hamstring dan melawan sag tibia akibat gravitasi (tinjauan 2021, 2013)","Imobilisasi awal bila diperlukan, lalu ROM pasif prone agar graft tidak terbebani (tinjauan 2013)"],
  "criteria":[{"t":"Bengkak terkendali","m":"swelling_girth"},{"t":"Kontrol quadriceps baik"},{"t":"Izin operator untuk lepas brace terkunci dan menambah beban"}]},
 {"key":"strengthen","label":"Fase 2: Weight bearing penuh dan penguatan quadriceps","weeks":[6,24],
  "goals":["Weight bearing penuh","Penekanan kuat pada penguatan quadriceps","ROM bertahap sesuai operator"],
  "restrictions":["Brace fungsional hingga sekitar 6 bulan untuk mendukung penyembuhan dan mencegah subluksasi tibia posterior yang menetap (tinjauan 2021)","Rehabilitasi dianjurkan lambat dan hati-hati dibanding ACL (tinjauan 2008)","Hindari progresi yang terlalu cepat: protokol yang terlalu dini atau terlalu progresif adalah faktor risiko kegagalan graft (tinjauan 2021)"],
  "criteria":[{"t":"ROM sesuai target operator","m":"rom_flex"},{"t":"Kekuatan quadriceps membaik dibanding sisi sehat","m":"quad_strength"},{"t":"Tidak ada bengkak berulang","m":"swelling_girth"}]},
 {"key":"sport","label":"Fase 3: Jogging dan latihan spesifik olahraga","weeks":[24,52],
  "goals":["Jogging dan latihan spesifik olahraga (sering dimulai sekitar bulan ke-6)","Kembali ke aktivitas dan olahraga bertahap"],
  "restrictions":["Kembali ke olahraga cutting/pivoting memerlukan ROM penuh, kekuatan quadriceps, dan titik akhir tegas pada posterior drawer (tinjauan 2021)","Bisa mencapai 12 bulan; kembali olahraga pada 16 minggu pernah dilaporkan pada atlet level tinggi (tinjauan 2021), jangan dijadikan patokan umum"],
  "criteria":[{"t":"ROM penuh","m":"rom_flex"},{"t":"Kekuatan quadriceps","m":"quad_strength"},{"t":"Titik akhir tegas pada posterior drawer","m":"pcl_laxity"},{"t":"Izin operator"}]}
 ]$j$::jsonb,
 $j$[{"t":"Evolving evidence in the treatment of primary and recurrent PCL injuries, part 2 (KSSTA 2021)","u":"https://pubmed.ncbi.nlm.nih.gov/33125531/"},{"t":"PCL tears: functional and postoperative rehabilitation (KSSTA 2013)","u":"https://pubmed.ncbi.nlm.nih.gov/22484415/"},{"t":"PCL rehabilitation: how slow should we go? (Arthroscopy 2008)","u":"https://pubmed.ncbi.nlm.nih.gov/18251084/"},{"t":"Management of PCL injuries: an evidence-based review (JAAOS 2016)","u":"https://pubmed.ncbi.nlm.nih.gov/27097125/"}]$j$::jsonb)
on conflict (procedure_code) where clinic_id is null do nothing;
