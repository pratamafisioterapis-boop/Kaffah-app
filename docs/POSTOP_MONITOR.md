# Pemantauan Pasien Pasca Operasi Ortopedi

Status: **migrasi sudah diterapkan ke database; UI tahap 1 sudah ada** (daftar pasien, buat episode, catat pengukuran, grafik tren, LSI).
Template fase (17 prosedur, semua `draft`) sudah ada: ACL, PCL, repair meniskus, **ACL + repair meniskus (kombinasi)**, rotator cuff, stabilisasi bahu anterior, artroplasti bahu, Achilles, ORIF pergelangan kaki, ORIF radius distal, THA, TKA, artroskopi panggul, MPFL, diskektomi dan fusi lumbal, repair tendon fleksor tangan.
Template lutut (ACL, meniskus repair, meniscectomy, PCL, ACL + meniskus, PCL + meniskus) disusun ulang menjadi 4 fase: lihat `docs/SPORTMEDICINE_ALUR.md` Tahap 13 (migrasi `20261207100000`, sudah diterapkan 2026-12-06).
Belum ada template: laminektomi, fiksasi fraktur panggul/femur, fraktur siku.
Belum ada: kaitan resep latihan per fase, dashboard ringkasan lintas pasien, verifikasi sumber primer, editor template.

## Cara mengaktifkan untuk satu klinik
1. Super Admin membuat klinik baru dan akun therapist-nya (alur biasa).
2. Aktifkan modul: `update public.clinics set postop_enabled = true where id = '<clinic_id>';`
3. Opsional: sembunyikan menu lain lewat `clinics.disabled_features_by_role` (key `therapist_remuneration`, dll). Aktifkan `patient_portal_enabled` bila memakai Clinara.
Menu "Pasien Pasca Operasi" hanya tampil di klinik dengan `postop_enabled = true` (default mati).

## Kode
- `src/lib/postop.js` logika murni (minggu pasca operasi, LSI, deret tren, validasi).
- `src/components/therapist/PostopMonitor.jsx` daftar + form episode (termasuk pasien baru).
- `src/components/therapist/PostopEpisodeDetail.jsx` detail, input pengukuran, grafik.
- Route `/therapist/pasca-operasi`; saklar `requiresPostop` di `DashboardLayout.jsx`.

## Tujuan
Satu akun sederhana untuk memantau pasien pasca operasi ortopedi **lintas regio** (lutut, panggul, bahu, pergelangan kaki/kaki, tulang belakang, siku/tangan). Isinya: dashboard, riwayat kunjungan, SOAP, resep latihan (Clinara portal), dan pengukuran objektif. Tanpa keuangan, tanpa follow-up management.

## Keputusan arsitektur
- **Klinik/tenant terpisah** (`clinics` baru, `clinic_id` sendiri). Pasien tidak tercampur dengan klinik yang ada.
- **Memakai role `therapist` yang sudah ada**, bukan role baru. Menu therapist memang sudah tanpa keuangan/follow-up. `Remunerasi` disembunyikan lewat `clinics.disabled_features_by_role` (perlu key baru di `src/lib/featureCatalog.js`, karena saat ini belum ada key untuk Remunerasi). Portal Clinara aktif via `clinics.patient_portal_enabled`.
- **Protokol dan pengukuran berbasis data**, bukan hard-code ke lutut: regio/prosedur baru = tambah baris di `postop_protocol_templates` / `postop_measure_defs`.
- Catatan: `medical_records.daily_recap_id` wajib diisi, jadi SOAP existing terikat ke kunjungan (`daily_recaps`). Alur SOAP dipakai apa adanya; episode pasca operasi menempel ke pasien, bukan menggantikan SOAP.

## Tabel (migrasi `20261201100000_postop_monitor_foundation.sql`)
- `postop_measure_defs` pustaka pengukuran (global). `verified=false` sampai dicek ke makalah primer.
- `postop_protocol_templates` fase, restriksi, dan kriteria naik fase dalam jsonb, bisa diedit per klinik.
- `postop_episodes` pasien, prosedur, sisi, tanggal operasi, operator, restriksi dari operator.
- `postop_measurements` hasil ukur per episode, per sisi (operated/contralateral).
- RLS: baca/tulis terbatas `clinic_id` sendiri untuk owner/admin/therapist; definisi global hanya super_admin yang menulis.

## Prinsip klinis yang dipakai
- Progresi **berbasis kriteria**, bukan hanya minggu. Minggu pasca operasi hanya sebagai penanda jadwal.
- Untuk meniskus dan rotator cuff **tidak ada protokol tunggal**; restriksi bergantung jenis robekan, teknik, dan operator. Karena itu ada kolom `surgeon_restrictions` yang menimpa template.
- LSI (limb symmetry index) bisa melebihkan fungsi bila sisi sehat ikut menurun. Tampilkan juga nilai absolut dan relatif berat badan.
- PROM dipasangkan dengan tes performa; keduanya menangkap hal berbeda pada fase awal.

## Pengukuran per regio (usulan)
Semua kunjungan: NPRS, ROM, bengkak, kontrol otot, cara jalan.

| Regio | PROM | Performa/objektif |
|---|---|---|
| Lutut (ACLR, meniskus) | KOOS, IKDC, Lysholm, Tegner, ACL-RSI | Kekuatan quad/hamstring (LSI + absolut/BB), hop (single, triple, crossover, 6 m), LESS, Y-Balance |
| Panggul (THA, artroskopi) | HOOS, Harris Hip Score | OARSI core: 30-s chair stand, 40 m fast walk, stair climb; TUG, 6MWT |
| Bahu (rotator cuff, stabilisasi) | ASES, Constant-Murley, SST, QuickDASH | ROM aktif/pasif, kekuatan HHD, kinesiofobia (TSK-11) |
| Pergelangan kaki/kaki (Achilles, fraktur) | ATRS, FAAM | ROM dorsofleksi, heel-rise, hop bila relevan |
| Tulang belakang (diskektomi, fusi) | ODI, NPRS punggung/tungkai | TUG, 6MWT, toleransi aktivitas |
| Siku/tangan | QuickDASH | ROM, grip/pinch dinamometer |

## Sumber (hasil riset awal, belum diverifikasi ke makalah primer)
- Baterai RTS lutut: [Richmond et al.](https://knowledge.lancashire.ac.uk/id/eprint/59394/1/59394%20Richmond%20et%20al.%20VOR.pdf), [Kyritsis et al.](https://pubmed.ncbi.nlm.nih.gov/27423208/)
- Defisit kekuatan: [review 2014](https://pubmed.ncbi.nlm.nih.gov/25091127/); hop test: [Davies et al.](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7018781/)
- LSI: [meta-analisis](https://pmc.ncbi.nlm.nih.gov/articles/PMC9808831), [LSI melebihkan fungsi](https://pubmed.ncbi.nlm.nih.gov/28355978/)
- PROM lutut (SCB/PASS): [PMC9083051](https://pmc.ncbi.nlm.nih.gov/articles/PMC9083051)
- Meniskus: [Spang 2018](https://pubmed.ncbi.nlm.nih.gov/29682310/), [review naratif](https://link.springer.com/article/10.1186/s40634-022-00521-8), [HSS](https://www.hss.edu/files/HSSRehabilitationClinicalGuidelines-Knee-MeniscusRepair-Post-operative.pdf)
- OARSI performance tests: [Dobson et al.](https://ourarchive.otago.ac.nz/esploro/outputs/journalArticle/OARSI-recommended-performance-based-tests-to-assess/9926516874901891)
- Panggul PROM: [HOOS/Harris (PMC10293490)](https://pmc.ncbi.nlm.nih.gov/articles/PMC10293490)
- Lumbal: [ODI PASS](https://pubmed.ncbi.nlm.nih.gov/36122296/), [ODI setelah fusi](https://pubmed.ncbi.nlm.nih.gov/20362247/)
- Achilles: [RCT ATRS](https://pubmed.ncbi.nlm.nih.gov/24013347/), [mobilisasi dini](https://pmc.ncbi.nlm.nih.gov/articles/PMC7076581)
- Rotator cuff: [meta-analisis rehab dini vs tertunda](https://pubmed.ncbi.nlm.nih.gov/34048450/)

## Belum selesai / perlu verifikasi
- Verifikasi ambang dan MCID ke sumber primer (Grindem 2016, Roos KOOS, Irrgang IKDC, Webster ACL-RSI, dst.). Jangan jadikan kriteria otomatis sebelum `verified=true`.
- Template protokol per prosedur (isi fase) belum ada; harus disusun bersama operator, bukan diasumsikan.
- Tidak ada konsensus untuk kriteria progresi rotator cuff yang ditemukan di pencarian awal.
- UI lanjutan: template/fase protokol, kaitan resep latihan per fase, dashboard ringkasan lintas pasien, pengingat pasien tertinggal di beranda.
- Tidak menyentuh jalur WhatsApp, jadi `docs/WA_PROVIDERS.md` tidak berubah.

## Template fase (migrasi `20261201120000_postop_templates.sql`)
- Disimpan global (`clinic_id` NULL), `review_status = 'draft'`. Bentuk `phases`: `[{key,label,weeks,goals,restrictions,criteria:[{t,m?,ref?}]}]`.
- Jenis operasi dibaca dari diagnosa, tidak ditanyakan lagi: `effectiveProcedureCode` (`src/lib/postop.js`) membaca nama kasus, yang sudah memuat bagian tubuh dan istilahnya. `penentuFase` menentukan apa yang menaikkan fase: kondisi, waktu dan kondisi, atau izin dokter dan kondisi. `null` = diagnosanya belum menyebut operasi yang mana, jangan ditebak. `penentuFase` belum dipakai di layar. Post op lumbar dan Post Arthroscopy menampilkan pilihan "Operasi yang dilakukan" di SOAP (`PilihOperasi.jsx`). Uji: `node scripts/test-operasi-diagnosa.mjs`.
- **Kartu "Syarat ke Fase 2", "3", dan "4"** (`KartuFase.jsx`, aturan di `src/lib/buktiFase.js`) muncul di Objective untuk tiga operasi yang syaratnya sudah disetujui pemilik. Dari Fase 1 ke 2:

  | Operasi | Paling cepat | Syarat |
  |---|---|---|
  | ACL + jahit meniskus | Minggu 6 | Ekstensi penuh, fleksi minimal 115°, efusi tidak ada atau trace, angkat tungkai lurus tanpa lag, jalan normal tanpa alat |
  | Ganti sendi lutut | Tanpa batas | Ekstensi penuh, fleksi minimal 110°, angkat tungkai lurus tanpa lag, jalan normal tanpa alat, bengkak minimal |
  | Ganti sendi panggul | Tanpa batas | Jalan tanpa nyeri, tanpa alat, tanpa Trendelenburg |

  Dari Fase 2 ke 3:

  | Operasi | Paling cepat | Syarat |
  |---|---|---|
  | ACL + jahit meniskus | Minggu 12 | Ekstensi penuh, fleksi selisih paling banyak 10° dari sisi sehat, efusi tidak ada atau trace, jalan normal tanpa alat, mini squat satu kaki 30° 5 kali terkontrol; robekan kompleks, radial, root, atau horizontal perlu izin dokter |
  | Ganti sendi lutut | Tanpa batas | Ekstensi penuh, fleksi minimal 120°, bengkak minimal, bangun dari kursi 5 kali tanpa tangan, naik turun tangga bergantian (boleh berpegangan) |
  | Ganti sendi panggul | Tanpa batas | Jalan tanpa nyeri dan tanpa alat, berdiri satu kaki 10 detik (panggul rata, badan tegak), abduktor MMT minimal 4, bangun dari kursi 5 kali tanpa tangan, naik turun tangga bergantian (boleh berpegangan) |

  Mini squat satu kaki dan jenis robekan baru ditanyakan sejak minggu 12 (`tunda`), supaya jahitan tidak dibebani lebih awal. Kekuatan 80% sisi sehat sengaja tidak dipakai di sini: itu syarat Fase 3 ke 4. Hiperekstensi dianggap lurus penuh. Batas minggu 12 ACL + meniskus dari konsensus meniskus EU-US 2024 (doi 10.1002/ksa.12674, tingkat D); fleksi 120° dibandingkan dengan Bade 2017 (doi 10.1002/acr.23139). Mini squat 30° dan bangun dari kursi 5 kali adalah kesepakatan klinik; selisih 10°, MMT 4, dan tangga berasal dari protokol rumah sakit yang hanya terbaca cuplikannya.

  Dari Fase 3 ke 4 (mulai lari dan lompat), hanya ACL + jahit meniskus, paling cepat minggu 22:

  | Syarat | Lulus bila | Dasar |
  |---|---|---|
  | Ekstensi, fleksi | Lurus; minimal 95% sisi sehat | Pedoman Aspetar 2023 (doi 10.1136/bjsports-2022-106158) |
  | Nyeri (NPRS) | 0-1 | Tinjauan Rambaud 2018 (doi 10.1136/bjsports-2017-098602) |
  | Kekuatan quadriceps (dinamometer) | Minimal 80% sisi sehat | Aspetar; konsensus meniskus (doi 10.1177/23259671251343088) |
  | Tanpa dinamometer: leg extension | Minimal 90% sisi sehat | Kesepakatan klinik; dilebihkan dibanding dinamometer (doi 10.2519/jospt.2017.6651) |
  | Efusi | Tidak ada atau trace | Aspetar |
  | Lutut mengunci atau goyah | Tidak ada | Kriteria template fase |
  | Squat satu kaki 60°, 10 kali | Lutut tidak jatuh ke dalam | Kesepakatan klinik |
  | Lompat kecil satu kaki, 10 kali | Tanpa nyeri | Aspetar, jumlahnya kesepakatan klinik |
  | Robekan kompleks, radial, root, atau horizontal | Dokter mengizinkan | Konsensus meniskus |

  Kekuatan, squat, lompat, dan izin dokter baru ditanyakan sejak minggu 22. Leg extension (`leg_extension`): satu kaki, lutut 90 sampai 45 derajat, beban terberat yang sanggup diangkat 10 kali, bila dokter mengizinkan. Penelitiannya memakai beban satu kali angkat; 10 kali dipilih klinik supaya lebih ringan. Bila keduanya terisi, dinamometer yang dipakai. MMT tidak menggantikan dinamometer; klinik tanpa kedua alat membiarkannya "Belum diperiksa" dan terapis menulis alasan bila tetap naik. Dinamometer genggam bisa meloloskan yang masih lemah (doi 10.1007/s00167-018-5245-3), jadi hasilnya dibaca bersama squat dan lompat. Kembali ke olahraga penuh belum punya syarat di aplikasi. Ganti sendi lutut dan panggul berakhir di Fase 3.

  Ekstensi dan fleksi dibaca dari Pengukuran (sisi operasi), sisanya diketuk dan ditulis sebagai blok "Syarat fase:" di Objective. Keputusan terapis satu baris `**Fase rehabilitasi:**` di Assessment (sekaligus riwayatnya) dan mengisi `postop_episodes.phase_key` saat SOAP disimpan. Uji: `node scripts/test-bukti-fase.mjs`.
- `weeks` hanya perkiraan jadwal (null bila sumber tidak memberi waktu). **Fase aktual ditetapkan manual** (`postop_episodes.phase_key`) berdasarkan kriteria, bukan waktu.
- `ref: true` = angka hanya referensi dari satu sumber, belum divalidasi. Restriksi operator (`surgeon_restrictions`) selalu menimpa template.
- Kombinasi ACL + meniskus: pakai prosedur "Rekonstruksi ACL + repair meniskus"; restriksi awal mengikuti repair meniskus, kriteria lari/lompat mengikuti ACL, selalu pakai yang paling restriktif. Tidak ditemukan studi head-to-head; sumbernya protokol institusi (UVA, UNM, SLU) dan satu review root repair + ACLR.
- Template THA, TKA, dan beberapa lain adalah kerangka umum karena rincian pedoman tidak terkonfirmasi pada pencarian; wajib dicocokkan dengan protokol operator.
- Template tanpa angka waktu (hip arthroscopy, MPFL, tendon fleksor, kriteria RTS meniskus) memang sengaja kualitatif: sumbernya menyatakan tidak ada konsensus.

## SOAP pasca operasi (form SOAP klinik biasa, mis. Kaffah)
Memilih diagnosa pasca operasi di form SOAP mengganti template pengisian. Diagnosa dikenali dari label (`isPostopLabel` di `src/lib/postopSoap.js`: "Post op ...", "Post Amputation", "Post Arthroscopy", "Post joint replacement ..."; "Post-COVID", "Posterior ...", "Postural ..." tidak ikut).
- **Data operasi sekali isi**: `PostopEpisodeCard.jsx`. Pasien tanpa episode aktif mengisi sisi + tanggal operasi; episode (`postop_episodes`) dibuat saat SOAP disimpan, nama kasus = nama diagnosa. Sesi berikutnya tampil banner "Pasca operasi N minggu" dan tanggal bisa diubah (`PostopEpisodeEditDialog`).
- **Objective = daftar pengukuran**: `PostopObjectiveBuilder.jsx` memakai `postop_measure_defs` (NPRS, lingkar, ROM, kekuatan, fungsi). Pengukuran sesi lalu otomatis terpilih; paket per fase (0-6, 6-12, >12 minggu) hanya pintasan. Hasil menjadi blok "Pengukuran:" di teks Objective dan baris `postop_measurements` (`value_json.recap_id` mencegah dobel saat SOAP diedit).
- **Lanjutan kilat**: untuk diagnosa pasca operasi kartu hanya memuat kondisi keseluruhan; NRS dan parameter diisi lewat daftar pengukuran.
- Subjective, Assessment, Plan tidak berubah.
- Pengukuran MMT 0-5 (`mmt`) ditambahkan migrasi `20261209150000_postop_mmt_measure.sql` (belum tentu sudah diterapkan; tanpanya MMT tidak muncul di daftar).
- Kode: `src/lib/postopSoap.js` (logika murni), `src/lib/postopSoapApi.js` (akses database).
