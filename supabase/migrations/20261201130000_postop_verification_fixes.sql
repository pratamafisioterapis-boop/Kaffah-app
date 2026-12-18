-- Koreksi hasil verifikasi ke teks asli (Europe PMC, OHSU, OSU, Stony Brook, HSS, Aspetar CPG).
-- Yang tidak bisa dijangkau (NHS, Edmonton, MGB, UVA, UNM, SLU, Grindem 2016, OARSI Dobson 2013,
-- Sagepub Lysholm PASS) ditandai "belum diverifikasi" atau dihapus, tidak dibiarkan tampak terverifikasi.

-- 1) ACL: kriteria lari dari Aspetar CPG 2023 (bukan "Melbourne Guide"), baterai RTS Kyritsis, kriteria minimal Aspetar.
update public.postop_protocol_templates set
 note='Diverifikasi ke teks asli: van Melick 2016 (abstrak), Aspetar CPG 2023, Kyritsis 2016, Davies (hop test). Kriteria lari Aspetar adalah usulan panel yang menyatakan "meski tanpa temuan penelitian". Tidak ada kesepakatan ambang objektif antar sumber.',
 phases=$j$[
 {"key":"impairment","label":"Fase 1: Pemulihan gangguan","weeks":[0,12],
  "goals":["Ekstensi penuh setara sisi sehat","Kendalikan efusi dan nyeri","Aktivasi quadriceps, gait normal","Fleksi bertahap, mobilitas patella"],
  "restrictions":["Ikuti instruksi operator (jenis graft, prosedur tambahan, brace)","Bila disertai repair meniskus, pakai template kombinasi","Weight bearing awal progresif dan terkontrol sejak minggu pertama sesuai toleransi dan instruksi operasi; imobilisasi tidak mengurangi nyeri dan dapat menyebabkan atrofi otot (Aspetar 2023)","Kriteria mulai lari di bawah adalah usulan panel Aspetar, bukan hasil uji"],
  "criteria":[{"t":"Fleksi >=95% ROM dan ekstensi penuh","m":"rom_flex","ref":true},{"t":"Efusi tidak ada atau trace","m":"swelling_girth","ref":true},{"t":"Quadriceps LSI >80%","m":"quad_strength","ref":true},{"t":"LSI >80% impuls eksentrik countermovement jump (bila ada force plate)","ref":true},{"t":"Aqua jogging / Alter-G tanpa nyeri, dan hop berulang satu kaki (pogo) tanpa nyeri","ref":true}]},
 {"key":"running_strength","label":"Fase 2: Penguatan dan mulai lari","weeks":[12,26],
  "goals":["Lari bertahap","Penguatan progresif quadriceps dan hamstring","Kontrol neuromuskular dan kualitas gerak"],
  "restrictions":["Mulai lari hanya bila kriteria Fase 1 terpenuhi","Progresi antar fase dipandu baterai kekuatan, hop, kualitas gerak, dan tes psikologis (van Melick 2016); ambang numerik tidak seragam antar sumber"],
  "criteria":[{"t":"Tidak ada efusi atau nyeri baru setelah lari","m":"swelling_girth"},{"t":"Baterai kekuatan, hop (single, triple, crossover, 6 m timed) dan kualitas gerak","m":"hop_single","ref":true}]},
 {"key":"sport_specific","label":"Fase 3: Latihan spesifik olahraga","weeks":[26,39],
  "goals":["Agility, lompat, hop, plyometric","Latihan spesifik cabang olahraga","Kepercayaan diri"],
  "restrictions":["Kontak/pivot penuh belum diizinkan sebelum lulus baterai","Kriteria Kyritsis 2016 adalah baterai yang diusulkan (28 pasien, 6,5 bulan pasca ACLR, hanya 2 lulus semua); belum divalidasi terhadap cedera ulang"],
  "criteria":[{"t":"LSI >90% pada isokinetik dan hop (Kyritsis 2016)","m":"quad_strength","ref":true},{"t":"LESS <5","m":"less","ref":true},{"t":"ACL-RSI >56 (Kyritsis); SCB 12 bulan 64,2 pada satu studi 76 pasien","m":"acl_rsi","ref":true}]},
 {"key":"return_to_play","label":"Fase 4: Kembali ke olahraga","weeks":[39,52],
  "goals":["Kembali bertahap","Program pencegahan cedera berkelanjutan"],
  "restrictions":["Total rehabilitasi 9-12 bulan (van Melick 2016)","Jangan putuskan kembali ke olahraga hanya berdasarkan waktu"],
  "criteria":[{"t":"Tanpa nyeri atau bengkak, ROM penuh, lutut stabil (pivot shift, Lachman, laksitas terukur) (kriteria minimal Aspetar untuk atlet profesional)","ref":true},{"t":"PROM dan kesiapan psikologis normal (IKDC, ACL-RSI, TSK)","m":"ikdc","ref":true},{"t":"Isokinetik quadriceps dan hamstring 60 derajat/detik simetri 100% untuk olahraga pivot intensitas tinggi; minimal kembalikan nilai absolut pra-operasi","m":"quad_strength","ref":true},{"t":"Countermovement jump dan drop jump >90% simetri tinggi dan impuls","ref":true},{"t":"Selesaikan program latihan spesifik olahraga"}]}
 ]$j$::jsonb,
 source_refs=$j$[{"t":"van Melick 2016, BJSM (pedoman KNGF)","u":"https://pubmed.ncbi.nlm.nih.gov/27539507/"},{"t":"Aspetar clinical practice guideline on rehabilitation after ACLR, BJSM 2023","u":"https://doi.org/10.1136/bjsports-2022-106158"},{"t":"Kyritsis 2016, baterai RTS","u":"https://pubmed.ncbi.nlm.nih.gov/27423208/"},{"t":"Davies, kajian kritis hop test","u":"https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7018781/"}]$j$::jsonb
where clinic_id is null and procedure_code='acl_recon';

-- 2) Meniskus: ikuti Tabel 1 dan 2 konsensus EU-US 2024 (menggantikan ringkasan sekunder yang keliru).
update public.postop_protocol_templates set
 note='Diverifikasi ke teks asli konsensus EU-US 2024 Bagian I (Tabel 1 dan 2). Tidak ada protokol berbasis bukti tunggal; protokol berbasis kriteria dan milestone direkomendasikan. Pemetaan durasi ke fase pada Tabel 2 tidak terbaca jelas.',
 phases=$j$[
 {"key":"protect","label":"Fase 1: Proteksi repair","weeks":null,
  "goals":["Lindungi repair","Kendalikan nyeri dan efusi","Ekstensi penuh, aktivasi quadriceps"],
  "restrictions":["Robekan vertikal stabil: beban penuh, tanpa kruk, tanpa pembatasan ROM atau brace (konsensus EU-US 2024, Tabel 1)","Perbaikan robekan vertikal kompleks: beban penuh dengan kruk dan brace","Robekan oblik lengkap dan radial: tanpa beban 4-6 minggu; ROM 0-90 derajat selama 4-6 minggu","Lesi horizontal pada atlet muda: beban parsial atau tanpa beban 4 minggu; ROM 0-90 derajat 4 minggu","Robekan root: tanpa beban 6 minggu; ROM 0-90 derajat 4 minggu","Lesi ramp: tidak ada rekomendasi spesifik","Hindari squat dalam, lompat, dan gerak rotasi lutut minimal 4 bulan; robekan vertikal longitudinal: mini squat sampai 30 derajat minggu 4-8, 45 derajat minggu 8-12, 60-90 derajat minggu 13-16 (Grade D)","Ikuti instruksi operator"],
  "criteria":[{"t":"Gerak pasif penuh atau hampir penuh","m":"rom_flex"},{"t":"Tanpa efusi","m":"swelling_girth"},{"t":"Kontrol neuromuskular quadriceps baik"}]},
 {"key":"restorative","label":"Fase 2: Restoratif","weeks":null,
  "goals":["Beban dan ROM penuh bertahap","Penguatan progresif"],
  "restrictions":["Tabel 2 konsensus mencantumkan durasi rehabilitasi minimal 4 bulan dan 6-9 bulan; pemetaan ke jenis robekan tidak terbaca jelas, tentukan bersama operator"],
  "criteria":[{"t":"ROM aktif penuh","m":"rom_flex"},{"t":"Kekuatan >=80% sisi sehat (idealnya)","m":"quad_strength"},{"t":"Kontrol dinamis lutut satu kaki memadai"}]},
 {"key":"return_activity","label":"Fase 3: Kembali beraktivitas dan olahraga","weeks":null,
  "goals":["Lari, plyometric, lalu aktivitas olahraga bertahap"],
  "restrictions":["Berbasis kriteria DAN waktu; capai milestone progresif (efusi, ROM, kekuatan quadriceps, kontrol neuromuskular), bukan hanya waktu penyembuhan","Rujuk ke operator bila nyeri menetap, kaku atau efusi berulang, ketidakstabilan, gejala mekanis, gejala neurologis, curiga infeksi atau DVT"],
  "criteria":[{"t":"Lulus tes kekuatan dan fungsi, tanpa gejala"},{"t":"Izin operator"}]}
 ]$j$::jsonb,
 source_refs=$j$[{"t":"EU-US Meniscus Rehabilitation 2024 Consensus, Bagian I (ESSKA-AOSSM-AASPT)","u":"https://doi.org/10.1177/23259671251343088"},{"t":"Panduan HSS (brace terkunci 0 derajat, fleksi maksimal 90 derajat fase 1, WB sesuai operator)","u":"https://www.hss.edu/files/HSSRehabilitationClinicalGuidelines-Knee-MeniscusRepair-Post-operative.pdf"},{"t":"Spang 2018, review sistematik","u":"https://pubmed.ncbi.nlm.nih.gov/29682310/"}]$j$::jsonb
where clinic_id is null and procedure_code='meniscus_repair';

-- 3) Stabilisasi bahu anterior: kriteria Stony Brook dipindah ke fase yang benar; klaim Edmonton/MGB dibuang (tidak terverifikasi).
update public.postop_protocol_templates set
 note='Untuk instabilitas ANTERIOR. Diverifikasi: protokol Stony Brook (Bankart anterior) dan HSS (sling sekitar 3 minggu, olahraga interval mulai bulan ke-5). Protokol Stony Brook berorientasi atlet overhead.',
 phases=$j$[
 {"key":"protect","label":"Fase 1: Proteksi","weeks":[0,6],
  "goals":["Lindungi kapsul","Kendalikan nyeri","Gerak siku dan tangan"],
  "restrictions":["Sling sekitar 3 minggu menurut HSS, sesuai instruksi operator","Tanpa PROM paksa; hindari stres pada sendi bahu anterior; bila disertai tenodesis biseps, tanpa penguatan biseps 8 minggu (HSS)"],
  "criteria":[{"t":"ROM pasif sesuai batas operator"}]},
 {"key":"intermediate","label":"Fase 2: ROM dan penguatan awal","weeks":[6,12],
  "goals":["ROM aktif penuh dalam batas","Penguatan rotator cuff dan skapula"],
  "restrictions":["Rotasi eksternal bertahap sesuai operator"],
  "criteria":[{"t":"Nyeri 0/10 dan simetri ROM >90% (kriteria naik ke Fase 3, Stony Brook)","m":"rom_other","ref":true},{"t":"Simetri kekuatan ER dan IR 70%, simetri tes endurance 80% (Stony Brook)","m":"hhd_generic","ref":true}]},
 {"key":"advanced","label":"Fase 3: Plyometrik dan power","weeks":[12,20],
  "goals":["Plyometrik dan gerakan power","Penguatan progresif","Program interval throwing sekitar minggu 16 dengan izin dokter"],
  "restrictions":["Hindari posisi risiko luksasi sampai diizinkan"],
  "criteria":[{"t":"Nyeri 0/10, simetri kekuatan ER dan IR >80%, rasio kekuatan ER/IR >66% (Stony Brook)","m":"hhd_generic","ref":true},{"t":"Simetri >90% pada tes endurance ER/IR dan seated shot-put (Stony Brook)","ref":true}]},
 {"key":"return","label":"Fase 4: Kembali ke olahraga","weeks":[20,40],
  "goals":["Aktivitas spesifik olahraga bertahap"],
  "restrictions":["Program olahraga interval mulai sekitar bulan ke-5 (HSS); kembali bermain umumnya setelah minggu 20 (Stony Brook); butuh persetujuan dokter"],
  "criteria":[{"t":"Kriteria kembali bermain Stony Brook: nyeri 0/10, simetri kekuatan ER dan IR >90%, rasio ER/IR >66%, simetri tes endurance dan seated shot-put >95%, tes stabilitas rantai tertutup ekstremitas atas >1 menit, persetujuan dokter","m":"hhd_generic","ref":true}]}
 ]$j$::jsonb,
 source_refs=$j$[{"t":"Protokol Stony Brook: Bankart anterior artroskopi","u":"https://www.stonybrookmedicine.edu/node/5361"},{"t":"HSS stabilisasi anterior","u":"https://www.hss.edu/files/HSSRehabilitationClinicalGuidelines-Shoulder-AnteriorStabilization-Post-Operative.pdf"}]$j$::jsonb
where clinic_id is null and procedure_code='shoulder_stabilization';

-- 4) ACL + meniskus: tandai yang belum terverifikasi, tambah review root repair + ACLR yang terverifikasi.
update public.postop_protocol_templates set
 note='Kombinasi: restriksi awal ditentukan repair meniskus (lihat template Repair meniskus untuk beban/ROM per jenis robekan), kriteria lari dan lompat mengikuti ACL. Gunakan yang paling restriktif. Tidak ditemukan studi head-to-head. Terverifikasi: review sistematik root repair + ACLR (11 studi, bukti berkualitas rendah). Protokol UVA, UNM, SLU belum diverifikasi.',
 phases=(replace(replace(replace(phases::text,
  'Pola protokol institusi: toe-touch (sekitar 25%) minggu 0-2 lalu sekitar 50% hingga minggu 4-6; brace 0-90 derajat sekitar 6 minggu; tanpa fleksi paksa (contoh UVA, UNM, SLU)',
  'Contoh protokol institusi (UVA, UNM, SLU; BELUM diverifikasi): toe-touch sekitar 25% minggu 0-2 lalu sekitar 50% hingga minggu 4-6; brace 0-90 derajat sekitar 6 minggu'),
  'Root repair + ACL: umumnya non/toe-touch weight bearing 4-6 minggu, fleksi 0-90 derajat',
  'Review sistematik 11 studi (root repair posterolateral + ACLR): sebagian besar penulis menyarankan non-weight-bearing atau toe-touch 4-6 minggu dan fleksi 0-90 derajat; beban dan gerak penuh bertahap pada minggu 8-12; tidak ada data komparatif'),
  'Ikuti operator; pakai restriksi paling ketat dari kedua prosedur',
  'Ikuti operator; pakai restriksi paling ketat dari kedua prosedur; untuk beban/ROM menurut jenis robekan meniskus lihat konsensus EU-US 2024'))::jsonb,
 source_refs=(replace(replace(replace(replace(source_refs::text,
  'Protokol UVA: ACL + repair meniskus','Protokol UVA: ACL + repair meniskus (belum diverifikasi)'),
  'Protokol UNM','Protokol UNM (belum diverifikasi)'),
  'Protokol SLU','Protokol SLU (belum diverifikasi)'),
  'Review root repair + ACLR (2025)','Review sistematik root repair posterolateral + ACLR (J Clin Med 2026), terverifikasi'))::jsonb
where clinic_id is null and procedure_code='acl_meniscus_repair';
update public.postop_protocol_templates set
 source_refs=replace(source_refs::text,'https://www.mdpi.com/2077-0383/15/2/542','https://doi.org/10.3390/jcm15020542')::jsonb
where clinic_id is null and procedure_code='acl_meniscus_repair';

-- 5) Rotator cuff: hanya OHSU yang terverifikasi; sisanya ditandai.
update public.postop_protocol_templates set
 note='Evidensi rehabilitasi bervariasi; tidak ada konsensus kriteria progresi. Terverifikasi: protokol OHSU 2024 (sling, tanpa gerak aktif, kriteria >90% ROM pasif). Protokol NHS dan MOON belum diverifikasi.',
 phases=(replace(replace(replace(replace(phases::text,
  'Sling hampir terus menerus; ROM pasif bertahap dalam zona aman, mulai sekitar hari ke-7 pada beberapa protokol',
  'Sling sepanjang waktu kecuali mandi, berpakaian, dan latihan; fase proteksi minggu 0 hingga 4-8 (lihat catatan operasi); gerak pasif penting kecuali dibatasi operator (OHSU 2024)'),
  'ROM pasif penuh (target sekitar minggu 6)','ROM pasif penuh'),
  'Tanpa penguatan beban sebelum sekitar minggu 12','Tanpa penguatan beban sebelum izin operator'),
  'Penyembuhan tendon mencapai kekuatan maksimal sekitar 12-16 minggu; izin operator sebelum beban berat',
  'Penguatan beban setelah izin operator; angka 12 minggu dan kematangan tendon 12-16 minggu berasal dari sumber yang belum diverifikasi'))::jsonb,
 source_refs=(replace(replace(source_refs::text,'Protokol NHS','Protokol NHS (belum diverifikasi)'),'HSS panduan bahu','HSS panduan bahu (belum diperiksa)'))::jsonb
where clinic_id is null and procedure_code='rcr';

-- 6) Achilles: terverifikasi RCT 135, kohort 266, protokol OSU.
update public.postop_protocol_templates set
 note='Terverifikasi ke teks asli: RCT 135 pasien (tidak ada beda bermakna pada 12 bulan), kohort retrospektif 266 pasien (imobilisasi 0/2/4/6 minggu), protokol OSU 2022.',
 phases=(replace(replace(replace(phases::text,
  'Imobilisasi sekitar 2 minggu pada satu studi; protokol lain mobilisasi dini',
  'Non-weight-bearing hari 0-14 atau sesuai operator (protokol OSU); kohort retrospektif 266 pasien: imobilisasi 2 minggu memberi skor rata-rata terbaik dibanding 0, 4, 6 minggu'),
  'Lepas boot sesuai operator','Mulai lepas boot sekitar minggu 8 (protokol OSU)'),
  'Tidak ada konsensus waktu; berdasarkan kriteria','Pemulihan diperkirakan 6-9 bulan, kembali ke olahraga 9-12 bulan (protokol OSU); berdasarkan kriteria'))::jsonb
where clinic_id is null and procedure_code='achilles_repair';

-- 7) Lumbal: klaim MCID 12,8 tidak didukung sumbernya; ODI PASS cutoff 25,2 terverifikasi.
update public.postop_protocol_templates set
 note=note||' Terverifikasi: waktu fisioterapi (PMC11084320) dan cutoff PASS ODI 25,2 (PubMed 36122296). MCID fusi 12,8 dihapus karena sumber yang dikutip tidak memuatnya.',
 phases=replace(phases::text,'ODI membaik (MCID pasca fusi sekitar 12,8 pada satu studi)','ODI membaik (cutoff PASS sekitar 25,2 pada bedah lumbar minimal invasif, termasuk fusi)')::jsonb,
 source_refs=replace(replace(source_refs::text,'Ambang minimal pasca fusi lumbal','ODI PASS, bedah lumbar minimal invasif (cutoff 25,2)'),'20362247','36122296')::jsonb
where clinic_id is null and procedure_code='lumbar_fusion';
update public.postop_protocol_templates set
 note=note||' Terverifikasi: waktu fisioterapi (PMC11084320) dan cutoff PASS ODI 25,2.',
 phases=replace(phases::text,'ODI <25 (PASS pada satu studi bedah lumbar minimal invasif)','ODI sekitar 25 (cutoff PASS 25,2; AUC 0,872; bedah lumbar minimal invasif)')::jsonb
where clinic_id is null and procedure_code='lumbar_discectomy';

-- 8) Pustaka pengukuran: angka SCB terverifikasi (76 pasien, dua anchor); klaim tak didukung dihapus.
update public.postop_measure_defs set verified=true, source_url='https://pmc.ncbi.nlm.nih.gov/articles/PMC9083051',
 threshold_note='SCB 12 bulan 85,1 (anchor 1) atau 77,7 (anchor 2); 76 pasien ACLR, Jeon 2022' where code='ikdc';
update public.postop_measure_defs set verified=true, source_url='https://pmc.ncbi.nlm.nih.gov/articles/PMC9083051',
 threshold_note='SCB 12 bulan 88,0 (anchor 1) atau 84,5 (anchor 2); 76 pasien ACLR. Angka PASS 85 belum terverifikasi' where code='lysholm';
update public.postop_measure_defs set verified=true, source_url='https://pmc.ncbi.nlm.nih.gov/articles/PMC9083051',
 threshold_note='SCB 12 bulan 6,5 (anchor 1) atau 5,5 (anchor 2); 76 pasien ACLR' where code='tegner';
update public.postop_measure_defs set verified=true, source_url='https://pmc.ncbi.nlm.nih.gov/articles/PMC9083051',
 threshold_note='Baterai Kyritsis: >56 (terverifikasi). SCB 12 bulan 64,2 (anchor 1) atau 57,1 (anchor 2); 76 pasien ACLR' where code='acl_rsi';
update public.postop_measure_defs set verified=true, source_url='https://pubmed.ncbi.nlm.nih.gov/27423208/',
 threshold_note='Kriteria Kyritsis 2016: LESS <5 (usulan baterai, belum divalidasi terhadap cedera ulang)' where code='less';
update public.postop_measure_defs set verified=true, source_url='https://pubmed.ncbi.nlm.nih.gov/36122296/',
 threshold_note='PASS: cutoff ODI 25,2 (AUC 0,872) pada bedah lumbar minimal invasif. MCID fusi 12,8 belum terverifikasi' where code='odi';
update public.postop_measure_defs set verified=false, source_url=null,
 threshold_note='Pita skor umum belum diverifikasi ke sumber primer' where code='harris_hip';
