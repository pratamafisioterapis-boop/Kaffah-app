# Kaffah App — catatan untuk Claude

## WhatsApp (WAJIB baca sebelum menyentuh apa pun yang berhubungan dengan WA)

Klinik memakai **dua nomor WhatsApp resmi (WABA)** dari dua provider berbeda:

- **Watzap** — 0812-3333-9435 — jalur utama (pesan otomatis, inbox, AI). Kredensial di tabel `wa_settings`.
- **Bablast** — 0852-4596-5745 ("nomor Kimmy") — jalur tambahan untuk chat masuk + balasan AI. API key di secret `BABLAST_WABA_API_KEY`.

Peta lengkap (file mana untuk perubahan apa, jebakan penamaan, saklar per jalur) ada di
**`docs/WA_PROVIDERS.md`**. Baca itu dulu, lalu `docs/WA_AI_ASSISTANT.md` bila menyangkut AI.

Peringatan cepat:
- Tombol / toast berlabel "Bablast" di kalender booking (label sengaja dipertahankan) sebenarnya saklar **Watzap** = `wa_settings.enabled`; saklar Bablast asli hanya di `AiChannelToggles.jsx`.
- Pesan otomatis terjadwal (reminder, invoice, follow-up, feedback) hanya lewat Watzap; Bablast tidak punya template.
- Jangan menulis API key/token ke repo.
- Ubah nomor/provider/alur WA → perbarui `docs/WA_PROVIDERS.md` di commit yang sama.

## Teks di UI (WAJIB dibaca sebelum menambah atau mengubah teks)

**Jangan tambahkan teks penjelasan di UI kecuali tanpa teks itu user bisa salah mengisi atau salah bertindak.**

- **Hapus** deskripsi yang hanya mengulang judul, label, atau tombol (halaman, kartu, dialog, toast).
- **Ringkas** yang masih perlu: satu kalimat, sekitar 10 kata.
- **Pindahkan** penjelasan yang jarang dibutuhkan ke ikon "i": `<InfoTip>…</InfoTip>` dari `@/components/ui/info-tip` (diketuk di HP).
- **Pertahankan** peringatan yang tidak bisa dibatalkan, syarat isian, dan keterangan yang mencegah salah bayar, salah kirim, atau salah pasien.
- Setiap isian punya label. Placeholder hanya contoh isi, bukan pengganti label. Jangan hapus `aria-label`.
- Toast sukses cukup judul yang menyebut hasilnya ("Tarif disimpan"), tanpa "Berhasil" ditambah kalimat yang sama. Toast gagal menyebut apa yang gagal.
- Bahasa Indonesia, istilah sama untuk hal yang sama. Jangan sebut detail teknis (nama tabel, cron, API) kepada user.
- Dialog tanpa `DialogDescription`: beri `aria-describedby={undefined}` pada `DialogContent`.

## UI/UX halaman staf: gaya "kaca" (WAJIB dibaca sebelum menambah atau mengubah tampilan)

Contoh kode tiap pola ada di **`docs/UI_STYLE.md`**. Tujuannya satu: halaman baru terlihat seperti sudah ada sejak awal.
Tiru halaman yang sudah ada (contoh terbaik: `PackageRecaps.jsx`), jangan mengarang bentuk baru.

**Cara kerjanya**
- Semua gaya ada di `src/gaya/`. `Gaya.jsx` menyalakannya (`html[data-kaca='on']`) hanya di halaman staf; landing, booking pasien, login, dan portal pasien tidak ikut. Selektor baru di `kaca.css` wajib diawali `html[data-kaca='on']`.
- Kaca, bayangan, sudut, dan gerak terpasang otomatis pada kelas biasa (`bg-white` + `rounded-app-lg` + `border`). Jadi tulis Tailwind biasa; jangan membuat efek kaca, `backdrop-blur`, atau gradien sendiri.
- Rute staf baru di luar awalan yang sudah ada: tambahkan ke `STAF` di `src/gaya/kaca.js`.

**Susunan halaman:** `PageHero` (sampul) → `BilahHalaman` (tab, cari, saring, menu lain, satu tombol utama) → isi. Satu halaman satu tombol utama; aksi lain masuk menu "…".

**Warna punya arti tetap**, jangan dipakai sebagai hiasan:

| Warna | Arti |
|---|---|
| Biru (`app-accent`) | aksi utama, yang sedang aktif, tautan |
| Hijau | berhasil, lunas, slot tersedia |
| Kuning / oranye | perlu perhatian, menunggu, slot penuh |
| Merah | gagal, hapus, terlambat |
| Ungu | paket |
| Abu (`slate`) | netral, tidak aktif |

- Jangan menulis hex baru. Pakai kelas Tailwind atau `app-accent`, `app-soft`, `app-ink`, `app-muted`, `app-border`. Palet dan jarak `5`/`7` adalah variabel di `tailwind.config.js`; halaman publik memakai nilai bawaan.
- Status selalu disertai kata, tidak hanya warna.
- Pengecualian: ikon menu akun terapis (menu bawah, menu HP, tombol cepat beranda) memakai warna pastel tetap per menu, diatur di `NADA` (`src/gaya/Dock.jsx`). Menu baru ditambahkan di sana; jangan memakai warna ini di tempat lain.

**Komponen: pakai yang ada**
- Tombol `Button`, status `Badge`, dialog `Dialog`, saklar `Switch`, info `InfoTip`. Tab `Tabs` atau `data-kseg` (dengan `aria-pressed`). Pilihan cepat `data-kchips`.
- Konfirmasi `confirmAction`; hasil dan kegagalan `toast` atau `beriTahu`. Jangan `window.alert` / `window.confirm`. Isian yang salah otomatis ditandai di kolomnya bila pesan toast menyebut nama labelnya.
- Ikon hanya dari `lucide-react`, 16px di tombol. Tombol berisi ikon saja wajib punya `aria-label`.

**HP dulu, lalu desktop**
- Tabel di desktop menjadi kartu di HP (`sm:hidden` / `hidden sm:block`). Halaman tidak boleh melebar melebihi layar.
- Nama, nominal, dan tanggal tidak boleh terpotong atau bertumpuk: turun baris, bukan `truncate`. Nominal memakai `tabular-nums`.
- Target sentuh minimal 40px, tombol utama 48px, jarak antartombol 8px. Jarak memakai kelipatan 8 (`2`, `4`, `6`, `8`).
- Dialog panjang: `max-h-[90vh] overflow-y-auto`, tombol simpan tetap terjangkau, satu tombol tutup saja.

**Gerak** sudah otomatis (halaman, dialog, tab, angka). Bila perlu gerak baru: 150-300ms, hanya `transform` dan `opacity`, tanpa menahan klik, dan mati pada `prefers-reduced-motion`. Angka yang menghitung naik (`src/gaya/gerak.js`) wajib berakhir di nilai aslinya walau halaman berubah di tengah gerak. Uji: `node scripts/test-gerak-angka.mjs`.

**Setiap layar punya empat keadaan:** memuat, kosong, gagal, berisi.

**Halaman bersama:** appointment owner dan admin adalah komponen yang sama (`AdminAppointmentBooking.jsx`). Akun terapis memakai kerangka sendiri (`TherapistShell.jsx`, `Pulau.jsx`): tanpa kolom cari dan lonceng.

**Sebelum selesai**, buka halaman di lebar 390, 768, dan 1280, termasuk dialog dan setelah tombol simpan, dengan nama panjang dan data kosong. Cek juga satu halaman publik bila menyentuh `kaca.css` atau `tailwind.config.js`.

## Perintah suara (akun owner)

- Semua di `src/suara/`; hanya dimuat di `/owner/...` untuk **owner Kaffah** (`KAFFAH_CLINIC_ID`), klinik lain tidak. Tanpa AI: maksud dikenali dari kata kunci (`lokal.js` pertanyaan dasar, `bank.js` dan `tanya.js` bank pertanyaan, `aksi.js` booking, `izin.js` izin pemilik, `ubah.js` jam kerja, libur terapis lain, panggilan, follow-up), suara memakai kemampuan browser.
- Semua ucapan masuk lewat `tanggapi` di `obrol.js`: sambungan obrolan ("ulangi", "lebih singkat", "bukan, maksud saya") → perintah → pertanyaan.
- Jawaban boleh membawa `rinci` (daftar yang tampil di layar, tidak dibacakan). Kalimat yang dibacakan tetap pendek.
- Pertanyaan baru ditambahkan di `tanya.js` (`TANYA`, diperiksa lebih dulu) atau `bank.js` (`BANK`), contohnya di `DAFTAR` (`bank.js`) (tampil dan bisa diketuk di aplikasi). Semua contoh di `DAFTAR` wajib terjawab.
- `data.js` satu-satunya tempat query: selalu saring `clinic_id`, pakai zona klinik (`clinicTime.js`), dan pakai fungsi yang sama dengan tab Finance. Aturan keuangan berubah di `api.js` ikut dengan sendirinya.
- Booking lewat suara memakai fungsi yang sama dengan kalender, jadi pasien menerima WhatsApp yang sama. Aturan baru di `SlotBookingForm.jsx` / `confirmMove` harus ditiru di `aksi.js`.
- Ragam ucapan (logat, "-nya", "batalin", salah dengar, angka) disamakan dulu di `bahasa.js`; kata baru ditambahkan di sana, bukan di tiap aturan. Kata pelengkap yang boleh diabaikan ada di `ISIAN` (`lokal.js`).
- Izin owner sebagai terapis (`izin.js`) mengikuti aturan `/izin` Telegram (`tg_izin_apply`) dan hanya untuk dirinya sendiri; ubah salah satu, samakan yang lain. Libur terapis lain di `ubah.js` memakai `leave_type` `other`/`personal`/`sick`, tidak pernah `weekly_off` atau `annual`.
- Setoran tunai tidak bisa dicatat lewat suara: hanya admin, wajib foto bukti. Jangan dibuatkan jalan pintas.
- Setiap perubahan baru lewat suara memanggil `catatUbah` (`terakhir.js`) dengan kebalikannya, supaya "batalkan yang barusan" bekerja.
- Kalimat yang dikenali didokumentasikan untuk pemilik di `docs/PERINTAH_SUARA.html` dan `.pdf` (dicetak dari HTML itu); perbarui keduanya bila daftar berubah.
- Pemilik disapa "Pak Adi"/"Bapak" (`sapa` di `lokal.js`); tulis jawaban dengan "Anda", gantinya otomatis.
- Tidak paham = bilang tidak paham. Jangan menebak. Semua perubahan jadwal wajib berakhir dengan "Setuju, ubah, atau batal?" (`PILIH` di `aksi.js`, diucapkan atau diketuk), dan sesi yang sudah berjalan, dibayar, atau punya invoice ditolak.

## Pindah akun (owner, super admin)

- Menyiapkan kode halaman sebelum dibuka selalu lewat `siapkanHalaman` (`src/lib/staleChunk.js`), bukan `import(...).catch()`: sesudah ada versi baru, unduhan yang gagal memuat ulang halaman dan ketukan pertama hilang.
- Kembali ke akun asal lewat `pulihkanAsal` (`SupabaseAuthContext.jsx`): sesi yang terbuka dicocokkan dengan email asalnya, dan asalnya baru dilepas sesudah berhasil.
- Uji: `node scripts/test-pindah-akun.mjs`.

## SOAP berlaku sama di semua klinik

- Semua klinik memakai alur dan form SOAP yang sama (`MedicalRecordForm.jsx`). Jangan membuat cabang per klinik; perubahan SOAP dirasakan terapis semua klinik, jadi uji juga ke SOAP klinik lain.
- Yang tetap khusus Kaffah di form itu bukan isi SOAP: Recovery (DOMS) di luar paket, dan PDF Pasien karena logo dan alamatnya milik Kaffah. SOAP sebelum pembayaran dan wajib NPRS diatur per klinik di `soap_first_settings`.
- Template S/O tersimpan per klinik di `operational_options`. Mengubah template Kaffah tidak ikut mengubah klinik lain.
- Tanggal dan jam memakai zona klinik (`clinicTime.js`): Praxis WIB, Kaffah WITA.

## Lokasi nyeri di SOAP (`medical_records.pain_map`)

- Pasien menunjuk di gambar tubuh (`src/components/therapist/petaNyeri/`, nama area di `src/lib/petaTubuh/area.js`).
- Kalimatnya satu baris `**Lokasi nyeri:**` di Subjective, selalu lewat `tulisLokasi` (`titik.js`). Fitur yang menimpa Subjective wajib memasang baris itu lagi, seperti `handleApplyTemplate`.
- Gambar mengikuti jenis kelamin pasien. Koordinat tanda mengikuti `badan` yang tersimpan, jadi jangan menukar gambarnya.
- Salin dari kunjungan lalu membawa tempatnya saja, tanpa angka nyeri.
- Membuat ulang gambar: `tools/peta-tubuh/README.md`.
- Dermatom (`PetaDermatom.jsx`, `src/lib/petaTubuh/dermatom.js`): hasil rasa raba hanya tersimpan sebagai satu baris `**Rasa raba (dermatom):**` di Objective, tanpa kolom database. Area yang terganggu menampilkan kemungkinan gangguan motorik (`MOTORIK`); itu hanya pengingat untuk diuji, jangan pernah ditulis ke SOAP. Fitur yang menimpa atau menambah teks Objective memakai `pisahDermatom` agar baris itu tetap utuh.

## Nyeri hari ini di SOAP (NPRS/NRS)

- Satu tempat isi: tombol 0-10 di Subjective, layar Sesi lanjutan atau kartu Lanjutan kilat (kunjungan lanjutan), atau daftar pengukuran (pasca operasi). Jangan menambah isian kedua; NPRS di template Objective disembunyikan lewat `templateTanpaNyeri`.
- Satu tempat simpan: Objective, lewat `tulisNyeri` / `bacaNyeri` (`src/lib/nyeriSoap.js`). Portal pasien (`portal_extract_nprs`), goal, dan aturan wajib NPRS membacanya dari sana. Fitur yang menimpa Objective memakai `pisahTetap` di `MedicalRecordForm.jsx`.

## Sesi lanjutan di SOAP (diagnosa sama)

- Bukan pasca operasi: terapis mengisi `SesiLanjutan.jsx`; form S/O/A/P lama ada di balik "Lihat SOAP lengkap". Pasca operasi tetap memakai kartu Lanjutan kilat.
- S dan O mulai kosong dan hanya berisi keadaan hari ini. Nilai sesi lalu hanya pembanding, dibaca dari SOAP satu rangkaian diagnosa (`keadaanLalu`, `src/lib/temuanSoap.js`). Jangan menyalin Objective lama ke sini.
- Temuan satu baris `- Label : nilai (sebelumnya ...)`, bentuk yang sama dengan hasil template. Selalu lewat `bacaTemuan` / `tulisTemuan` supaya terbaca lagi di sesi berikutnya.
- Rasa raba yang terganggu di pemeriksaan terakhirnya (`rabaLalu`) ditawarkan lagi di sesi berikutnya. Refleks tendon punya empat hasil; hanya "normal" yang dianggap baik.
- Riwayat nyeri dan pengingat "Nyeri belum turun" (`src/lib/perjalananNyeri.js`): muncul bila nyeri hari ini tidak lebih rendah dari tiga catatan sebelumnya. Hanya mengingatkan, tidak menahan simpan.
- Ukuran lingkar wajib punya tujuan ukur (bengkak atau atrofi); tujuan itu yang menentukan naik atau turun berarti membaik. Beda di bawah 1 cm dianggap tetap.
- Jalur mana pun yang menyalin Objective memakai `objectiveSalinan`: nyeri, "Update Kondisi", dan tanda vital milik kunjungan lalu.
- Uji: `node scripts/test-temuan-soap.mjs` dan `node scripts/test-anamnesis-story.mjs`.

## Lingkar tungkai di kasus lutut

- Tujuh titik dari tengah patella, tiap 5 cm sampai 15 cm ke atas dan ke bawah, semua opsional (`LingkarTungkai.jsx`, aturan di `src/lib/lingkarTungkai.js`). SOP dan cara menilai di `docs/LINGKAR_LUTUT.md`.
- Satu titik satu baris di Objective, selalu lewat `tulisLingkar` / `bacaLingkar`. Bentuk barisnya juga dibaca `portal_ukur` (SQL).
- Batas menilai (1 cm, 1,7 cm, betis 3 cm) dan pengingat 14 hari disetujui pemilik; jangan diubah tanpa persetujuannya. Hanya mengingatkan, tidak menahan simpan.
- Pasca operasi: tiga titik ikut menjadi pengukuran episode (`KODE_POSTOP`). Bagian tubuh lain tetap memakai `KartuLingkar`.
- Uji: `node scripts/test-lingkar-tungkai.mjs`.

## Setelah terapi

- Hasil pemeriksaan sesudah terapi ada di tabel `soap_setelah_terapi` (satu per SOAP), diisi dari kartu di beranda terapis (`SetelahTerapi.jsx`) atau pulau sesi, juga setelah invoice terbit, tanpa revisi. Aturan murni di `src/lib/setelahTerapi.js`. Berlaku di semua klinik; notifikasinya hanya klinik SOAP-first (`ingatkan_setelah_terapi`, cron).
- Wajib: ukuran utama diagnosanya (lihat di bawah). Nyeri yang bukan ukuran utama, tensi, dan pemeriksaan lain opsional. Sudah lengkap atau belum hanya ditentukan `kurangSetelah(diagnosa, setelah)`. Jangan pernah menulisnya ke Objective: grafik nyeri portal, goal, dan aturan NPRS membaca nyeri SEBELUM terapi dari sana.
- Temuannya menjadi nilai awal sesi berikutnya (`keadaanLalu`, `sesudah: true`); pembanding nyeri tetap nyeri awal sesi lalu.
- Tampil di portal (`portal_get_progress`: `vas_after`, `after`), PDF pasien, riwayat SOAP, dan Audit (penanda "Setelah terapi kosong" mulai besoknya).
- Admin: sesi selesai yang ukuran utamanya kosong (`kosongSetelah`, sejak `MULAI_SETELAH`, hanya klinik SOAP-first) diberi garis merah dan tulisan "Setelah terapi kosong" di daftar Daily Recap serta kotak merah di Detail Recap. Admin tidak mengisinya, jadi tidak ada tombol isi.
- Uji: `node scripts/test-setelah-terapi.mjs`.

## Kabar di pulau sesi

- Pulau di atas akun terapis (`src/gaya/Pulau.jsx`) juga menampilkan kabar: melebar sekitar 4 detik lalu kembali. Aturan murni dan antreannya di `src/lib/kabarPulau.js`. Berlaku di semua klinik.
- Mengirim kabar dari halaman terapis: `if (!kabari({...})) toast({...})`. `kabari` menjawab `false` bila pulaunya tidak ada (akun lain memakai komponen yang sama), jadi toast cadangannya selalu ditulis. Pesan yang tidak dicakup pulau tetap toast.
- Warna: hijau berhasil, biru kabar baru, oranye perlu perhatian, merah gagal atau kurang. Merah menetap sampai beres (`cabutKabar`).
- Ukuran utama setelah terapi masih kosong saat sesi berakhir: pil merah. Bila pasien berikutnya sudah jalan, pil tetap di sesi itu dengan tanda "1 belum". Yang ditagih hanya ditentukan `kurangSetelah`.
- Kabar dari orang lain (booking hari ini, batal, pindah, tensi dari admin) didapat dari membandingkan dua bacaan jadwal yang lengkap di `useTherapistToday` (tiap 60 detik), bukan realtime. Perubahan oleh terapis itu sendiri tidak dikabarkan.
- Simpan SOAP gagal karena jaringan boleh diulang dari pulau. Ulangan tidak boleh membuat SOAP kedua: bila ternyata sudah masuk, yang ada diperbarui.
- Uji: `node scripts/test-kabar-pulau.mjs`.

## Ukuran utama per kelompok diagnosa

- `src/lib/ukuranUtama.js`: tiap kelompok diagnosa (kelompok yang sama dengan `targetDiagnosa.js`) punya satu ukuran utama: skala 0-10 (nyeri, sesak, pusing, kesemutan, kedutan, lelah), gerak wajah (5 gerakan, 4 tingkat), atau aktivitas (ukuran konkret di `ukurAktivitas.js`). Yang tidak disebut memakai nyeri. Daftarnya disetujui pemilik klinik; jangan mengubahnya tanpa persetujuannya.
- Ukuran utama tampil paling besar di portal (`air/Utama.jsx`) dan PDF, wajib di SOAP baru, dan wajib di "Setelah terapi". Nyeri menjadi tambahan. SOAP lama yang diedit tidak ditagih (`kurangUkuran`). Aturan `requires_nprs` tetap berlaku sendiri.
- Tempat simpan: skala selain nyeri satu baris `**Sesak:** 4/10.` di Objective, gerak wajah baris `- Angkat alis : sedikit bergerak` di Objective, aktivitas di `plan_data.aktivitas`, sesudah terapi di `soap_setelah_terapi.utama`, laporan pasien di `patient_portal_feedback.ukuran`.
- Portal tidak pernah menerima Objective utuh: hanya baris yang disaring `portal_ukur` (SQL). Baris baru yang perlu dibaca pasien ditambahkan di sana juga. Bentuk isian dijaga `ukuran_sah` (SQL).
- "Lemah" di SOAP lama bisa berarti sedikit atau hampir penuh, jadi ditampilkan tetapi tidak pernah dibandingkan.
- Portal: teks yang menyebut nyeri (fase pertama, pilihan keluhan, pertanyaan setelah latihan, batas latihan) mengikuti ukuran utama; daftarnya di `air/data.js`. Kekuatan otot hanya diambil dari bawah judul MMT, karena tonus (Ashworth) memakai nama baris yang sama.
- Revisi SOAP setelah invoice boleh mengisi dan mengubah ukuran utama.
- Uji: `node scripts/test-ukuran-utama.mjs`.

## Bagian S/O/A/P yang mengecil

- Hanya satu bagian terbuka (`bagianBuka` di `MedicalRecordForm.jsx`), di semua ukuran layar. Bagian lain disembunyikan dengan CSS, jangan dilepas: isian, template, dan rekaman yang belum dimasukkan ada di dalamnya.
- Menggulir atau memfokus isian di dalam bagian selalu lewat `tuju(id)`, yang membuka bagiannya dulu. `scrollIntoView` langsung tidak bekerja di bagian yang mengecil.
- Status di judul (`src/lib/statusSoap.js`) memakai pengecekan yang sama dengan `handleSubmit`. Syarat simpan baru ditambahkan juga di `kurangDi`, supaya tidak tertulis "Lengkap" padahal akan ditolak. Uji: `node scripts/test-status-soap.mjs`.

## SOAP pasien guest (belum terdaftar)

- Alamat form selalu lewat `alamatFormSoap` (`src/lib/alamatSoap.js`): guest memakai `guest` di tempat id pasien dan wajib membawa `dailyRecapId`. SOAP tersimpan di recap-nya dengan `patient_id` kosong.
- Penautan ke pasien hanya lewat recap yang sama, tidak pernah dari nama atau nomor HP. Form tidak mengirim `patient_id` kosong, supaya tautan yang baru dibuat admin tidak terhapus.
- Tombol yang butuh data pasien (portal, PDF, latihan di klinik) tidak ditampilkan selama guest; yang ditolak saat simpan selalu disebut alasannya.

## Isian wajib SOAP

- Latihan: minimal satu, atau `plan_data.tanpa_latihan` (alasan, `TanpaLatihan.jsx`). Alasan tidak ikut tersalin ke sesi berikutnya (`planSalinan`). Aturan di `kurangPlan` (`src/lib/planSoap.js`).
- Skrining red flag: wajib untuk pasien baru dan keluhan baru, tidak untuk sesi lanjutan (`src/lib/redFlag.js`).
- SOAP lama yang diedit tidak ditagih untuk isian yang memang sudah kosong.
- TTV satu catatan per kunjungan (`recap_vital_signs`), diisi admin atau terapis, siapa pun yang duluan. Tensi, nadi, SpO2 wajib. Di hari kunjungan dibetulkan lewat `koreksi_ttv` (nilai lama di kolom `koreksi`, baris Vital Sign di SOAP ikut berubah), sesudahnya lewat `vitals_edit`. Di klinik `ttv_required`, template Objective tidak menanyakan tensi, nadi, dan SpO2 lagi (`templateTanpaVital`).

## Sisi, aktivitas, lab

- Sisi keluhan ditanyakan sekali di bawah Diagnosa, atau diambil dari bagian tubuh, Data operasi, atau gambar tubuh (`src/lib/sisiKeluhan.js`). Di template, pilihan "(kanan/kiri)" ikut terpilih saat kalimatnya diisi dan tetap bisa diganti. Kalimat yang hanya berisi pertanyaan sisi tidak diisi otomatis, karena mengisinya berarti menyatakan pemeriksaannya positif.
- Kemajuan aktivitas: satu per diagnosa di `plan_data.aktivitas` (`src/lib/aktivitas.js`, `KartuAktivitas.jsx`). Terapis menjawab pertanyaan konkret (`src/lib/ukurAktivitas.js`, `PilihUkur.jsx`), empat keterangan untuk pasien dihitung dari jawabannya. Jangan mengembalikan pilihan langsung keempat keterangan itu.
- Pertanyaan, batas, dan arti tiap pilihan di `ukurAktivitas.js` adalah isi klinis yang diperiksa pemilik. Aktivitas baru di target atau contoh wajib punya ukuran di sana.
- Yang disebut pasien di Subjective ditawarkan lebih dulu (`aktivitasDariKeluhan`).
- Ke sesi berikutnya hanya nama aktivitasnya yang terbawa (`salinanAktivitas`). Jawaban sesi lalu ditampilkan, jawaban hari ini wajib dipilih (`aktivitasKurang`). SOAP lama yang diedit tidak ditagih.
- Kondisi yang ditulis memburuk padahal aktivitasnya membaik, atau sebaliknya, ditanyakan lagi saat simpan (`arah_aktivitas` di `cekSoap.js`).
- Saat simpan ditulis sebagai baris `**Aktivitas:**` di Subjective. Tampil di portal dan PDF beserta ukurannya.
- `plan_data.notes` adalah "Catatan untuk pasien": terbaca pasien di portal dan PDF, jangan dipakai untuk catatan internal.
- Lab dan rontgen (`lab_radiology_data`) tampil di riwayat, pratinjau admin, dan SOAP berikutnya lewat `HasilLab.jsx`.
- Uji: `node scripts/test-sisi-keluhan.mjs`, `node scripts/test-aktivitas.mjs`.

## Rekam anamnesis di SOAP

- Layar `AnamnesisRecorder.jsx`, perekam `useSpeechTranscript.js`, penyusun cerita `src/lib/anamnesisStory.js`. Tanpa AI dan tanpa jaringan selain pengenalan suara browser.
- Jangan menebak: yang ambigu masuk `check`, angka nyeri ganda masuk `nrsOptions` (dipilih terapis), ucapan yang tidak tertulis di cerita masuk `leftovers`. Tidak boleh ada ucapan yang hilang diam-diam.
- Pertanyaan yang dijawab "tidak" tidak boleh menjadi fakta. Kata baru ditambahkan di kamus (`REPLACEMENTS`, `ACTIVITIES`, `HISTORY`, `SYMPTOMS`), bukan sebagai aturan khusus.
- Kata "sejak N ..." hanya untuk awal keluhan karena dibaca `onsetHelpers`; lama penyakit ditulis "(sudah N tahun)".
- Browser bisa menyatukan tanya dan jawab dalam satu baris: dipotong dari jeda bicara (`jedaUcapan.js`), lalu dari pola pertanyaan (`breakQuestions`). Aturan baru diuji juga dengan percakapan satu baris.
- Suntingan terapis dan rekaman yang belum dimasukkan tidak boleh hilang: tersimpan di draf perangkat, dan form mengingatkan sebelum disimpan.
- Topik dan jawaban yang terpisah baris ("bisa jongkok" - "tidak bisa") disatukan di `pairTopic`; jawaban yang bisa milik dua pertanyaan dibuat `unsure`, bukan ditebak.
- Uji: `node scripts/test-anamnesis-story.mjs` dan `node scripts/test-percakapan-anamnesis.mjs` (percakapan di `percakapan-anamnesis.mjs`, dibaca empat cara). Fakta salah harus 0. Ucapan nyata yang salah dibaca ditambahkan ke sana, tanpa identitas pasien.

## Ringkasan pasien di beranda terapis

- Kartu "Pasien hari ini" dan tab Ringkasan (`RingkasanPasien.jsx`) memakai satu perhitungan, `ringkasPasien` (`src/lib/ringkasanPasien.js`; datanya diambil di `ringkasanPasienApi.js`).
- Hanya membaca SOAP rangkaian yang sedang berjalan (`seriSekarang`); tidak menyimpan dan tidak mengusulkan apa pun. Berlaku di semua klinik.
- Riwayat kesehatan dan pantangan ditampilkan sesuai kalimat di SOAP, tidak diterjemahkan menjadi label penyakit. Yang disangkal, milik keluarga, atau belum diisi tidak ikut.
- Pola teks SOAP baru: sesuaikan di sini dan uji ke SOAP lama. Uji: `node scripts/test-ringkasan-pasien.mjs`.

## Saran latihan di beranda terapis (tab Saran)

- Hitungan murni di `src/lib/saranSesi.js`, data di `saranSesiApi.js`, tampilan `SaranSesi.jsx`. Tidak memakai AI dan tidak ada yang terpilih sendiri.
- Fase menurut nyeri terakhir: 7-10 fase 1, 4-6 fase 2, 0-3 fase 3. Pasca operasi memakai fase protokolnya (`postop_episodes`), bukan nyeri.
- "Belum membaik" = nyeri tidak turun dalam 3 sesi (`macet` di `ringkasPasien`): fase tidak dinaikkan, yang ditawarkan latihan yang belum dicoba.
- Red flag di SOAP terakhir atau nyeri belum tercatat: latihan tidak ditampilkan.
- Terapis hanya melihat diagnosa yang disetujui pemilik kliniknya (Pengaturan > Saran Latihan, tabel `saran_latihan_disetujui`). Yang tersimpan adalah salinan; mengubah `diagnosis_exercise_plans` tidak mengubah yang sudah disetujui.
- Fase menurut nyeri hanya untuk diagnosa otot, sendi, dan cedera olahraga (`bisaFaseNyeri`). Patah tulang, tumor, saraf, dan paru menunggu dokter atau ukuran lain, jangan dimasukkan.
- Pilihan terapis dibawa ke form lewat `location.state.saranPlan`, masuk ke Plan setelah jenis kunjungan "sama" dipilih, dan harus dikonfirmasi di Tindakan hari ini kecuali terapis mengubahnya lagi di sana.
- Uji: `node scripts/test-saran-sesi.mjs`.

## Jenis kunjungan dan saran Plan di SOAP

- SOAP pasien lama dibuka dengan empat pilihan (`JenisKunjungan.jsx`): lanjutan, sama + keluhan baru, keluhan lama kambuh, keluhan baru. Dua yang pertama tersimpan sebagai `soap_continuation` 'same', dua lainnya 'different'.
- Diagnosa yang pernah ditangani menampilkan data episode terakhirnya (`AcuanLama`) hanya sebagai pembanding. S dan O lama tidak disalin; Plan lama masuk hanya bila terapis menekan "Pakai Plan ini".
- Template S dan O tertutup sampai ikonnya diketuk, dan kedua kolom boleh langsung diketik.
- Atrofi yang tercatat di Objective tanpa ukuran menawarkan "Ukur lingkar" (cm) di `KartuLingkar`; hasilnya terbaca lagi di sesi berikutnya. Teks template di database tidak diubah.
- Lama pengisian SOAP baru dicatat di `soap_fill_times` (`src/lib/lamaSoap.js`), hanya detik saat form dipakai. Gagal mencatat tidak boleh menggagalkan simpan. Ringkasannya hanya untuk owner: tab "Lama isi" di Pengajuan & Audit SOAP (Kaffah) atau menu Lama Pengisian SOAP (klinik lain) (`LamaPengisianSoap.jsx`, `src/lib/analisaLamaSoap.js`), memakai nilai tengah. Uji: `node scripts/test-lama-soap.mjs`.
- Saran Plan (`src/lib/saranPlan.js`) dihitung dari 180 hari terakhir per pasien, bukan per kunjungan. Tidak ada yang terpilih sendiri. Sarannya langsung tampil sebagai tombol; pilihan selain itu di tombol "… lain".

## Isian Plan di SOAP

- Aturan murni di `src/lib/planSoap.js`, tampilan `PlanChecklist.jsx` + `PlanDaftar.jsx` (gaya `sd-*` yang sama dengan S dan O). Berlaku di semua klinik.
- Wajib sebelum simpan: durasi setiap modalitas dan minimal satu target terapi (`kurangPlan`). Durasi manual therapy dan latihan tidak wajib. SOAP lama yang diedit tidak ditagih untuk yang memang sudah kosong.
- Target tersimpan di `plan_data.goals`, tidak ikut di teks Plan. Tampil juga di klinik yang belum memakai aplikasi pasien, jadi jangan disembunyikan lagi lewat pengaturan portal.
- Saran target (`src/lib/goalSuggestions.js`): target khas diagnosa dari `src/lib/targetDiagnosa.js` paling atas, lalu target dari temuan S/O. Diagnosa baru wajib dimasukkan ke salah satu kelompok di sana. Isi klinisnya diperiksa pemilik; pasca operasi mengikuti minggu sejak operasi, dan geraknya tidak pernah melewati batas dokter bedah.
- Persen target dihitung dari hasil periksa (`src/lib/capaianTarget.js`): nyeri memakai angka saat pasien datang, bukan setelah terapi; memburuk berarti persennya turun. Yang tidak punya ukuran dipilih terapis: Belum 0, Sebagian 50, Hampir 80, Tercapai 100. Jangan mengembalikan penggeser persen.
- Koreksi terapis disimpan sebagai `cara: 'koreksi'` dengan `hitung` (angka sistem), dan bertahan selama hasil periksanya sama. `progress` selalu bilangan bulat 0-100 karena dibaca SQL portal.
- Persen hanya ditulis saat SOAP itu disimpan. SOAP lama tidak pernah dihitung ulang; `plan_data` ikut menentukan sidik pemeriksaan portal dan PDF.
- Kalimat target baru yang berisi angka perlu polanya di `capaianTarget.js`. Uji: `node scripts/test-capaian-target.mjs`.
- Yang ditulis tidak ada, sudah normal, atau hanya hasil tes ligamen tidak boleh menjadi target. Uji: `node scripts/test-target-diagnosa.mjs`.
- Sesi lanjutan: tindakan diubah di tempat (`editorPlan` di `SesiLanjutan.jsx`), tidak membuka SOAP lengkap. Konfirmasi tindakan hanya diminta selama isinya masih bawaan (`tindakanBawaan`: Plan sesi lalu, saran dari beranda, atau "Pakai Plan ini"); sesudah terapis mengubah tindakan, durasi, atau dosisnya, tombolnya hilang. Mengisi durasi yang kosong di Plan sesi lalu belum dihitung memilih.
- Latihan pasca operasi (`PostopSession.jsx`) dan home program memakai `PlanChecklist` tanpa modalitas dan target.
- Uji: `node scripts/test-plan-soap.mjs`.

## Pengecekan isi SOAP sebelum disimpan

- Di `src/lib/cekSoap.js`, dipanggil `handleSubmit` di `MedicalRecordForm.jsx`. `tolak` = pasti salah, tidak bisa disimpan. `cek` = janggal tapi bisa benar, terapis menulis alasan yang masuk sebagai baris `Catatan terapis:`.
- Aturan baru diuji dulu ke SOAP lama: hitung yang tertangkap dan baca yang salah tangkap. Yang bisa benar secara klinis tidak boleh `tolak`. Pesan tidak pernah mengusulkan nilai klinis.
- Teks buatan aplikasi tidak boleh membuat terapis tertolak: hasil template dan salinan SOAP lama lewat `rapikanLubang`, pilihan "L...." lewat `isiSegmen`.
- Saat mengedit, temuan yang memang sudah ada di SOAP tersimpan tidak ditagih lagi.
- Daftar SOAP belum terisi di Laporan Bulanan membuka form SOAP yang sama, supaya tidak ada pintu tanpa pengecekan.
- Kolom isian angka baru wajib punya batas: `batasAngka` / `pesanAngka` (template), `min` dan `maks` di `IsianAngka` (sesi lanjutan), `ukurSalah` (pengukuran pasca operasi).
- Uji: `node scripts/test-cek-soap.mjs`.

## Cek resep latihan sebelum SOAP disimpan

- `CekResep.jsx` dipanggil `handleSubmit` setelah `cekSoap`: satu kartu per latihan baru atau berubah (`perluDicek`, `src/lib/cekResep.js`) berisi video, cara, dosis, dan jadwal. Wajib di semua klinik; latihan yang sama dengan program sebelumnya tidak ditanyakan. Uji: `node scripts/test-cek-resep.mjs`.
- Gambar dan video latihan di SOAP selalu lewat `MediaLatihan.jsx` (`KartuLatihan`, `TombolGambar`, `LihatLatihan`) dan `src/lib/gambarLatihan.js`: video klinik sendiri, lalu video bawaan, lalu gambar.
- Lembar pilih latihan: `PilihLatihan.jsx`, aturan di `src/lib/pilihLatihan.js`. Saran diagnosa paling atas, fase yang terbuka duluan mengikuti nyeri hari ini dengan `bisaFaseNyeri` yang sama seperti tab Saran. Yang sudah dipilih tetap tampil bertanda centang. Uji: `node scripts/test-pilih-latihan.mjs`.
- Tombol "Video tidak cocok" menulis ke `laporan_media_latihan` lewat `laporkan_media_latihan`; hanya owner Kaffah yang membaca, di Review Video Latihan (`LaporanLatihan.jsx`). Jangan memuat data pasien di sana.
- Pilihan naik di sesi lanjutan (`src/lib/kenaikan.js`): langkah, batas atas, dan batas nyerinya disetujui pemilik; jangan diubah tanpa persetujuannya. Nyeri 0-3 semua pilihan, 4-6 hanya langkah pertama, 7-10 atau nyeri naik tidak ada. Tidak ada saran untuk patah tulang, tumor, saraf pusat, paru, yang menunggu dokter, dan red flag. Pengingat "dosis sama" tidak muncul untuk peregangan dan gerak pasif. Beban ditulis di ujung dosis ("3 x 10, beban 1 kg") lewat `tulisBeban`. Uji: `node scripts/test-kenaikan.mjs`.
- Dosis dibaca dan diubah hanya lewat `bacaDosis` / `ubahDosis` (`src/lib/dosis.js`), tombolnya `AturDosis.jsx`. Bila angka barunya membuat set dan ulangan tertukar, satuannya ditulis ("7 kali x 3"). Bentuk yang tidak dikenali tetap diketik, tidak ditebak. Timer pasien (`parseDose`) memakai pembaca yang sama, jadi bentuk baru diuji di keduanya. Uji: `node scripts/test-dosis.mjs`.
- Sesi lanjutan: tiap latihan sesi lalu punya Teruskan, Naikkan, Hentikan (`BarisResep.jsx`). Resep yang sama 3 sesi berturut-turut (`sesiSama`) hanya diingatkan; dosis tidak pernah berubah sendiri.

## Bagian tubuh pada diagnosa umum (Joint stiffness, Myofascial pain syndrome, Myalgia, DOMS, Strain, Contusion, Fracture, Post op fracture, Avulsion fracture, Post op debridement)

- Diagnosanya tidak menyebut lokasi, jadi terapis wajib memilih sendi, area otot, tulang, atau tempat luka dan sisinya di SOAP (`PilihBagian.jsx`, daftar di `src/lib/bagianDiagnosa.js`), tersimpan di `medical_records.diagnosis_region`.
- Nama bagiannya mengisi template S/O, Assessment, dan PDF pasien. Latihan dan saran diambil dari kunci `<diagnosa> <id bagian>` di `diagnosis_exercise_plans` dan `diagnosis_education`; bagian baru wajib punya baris di keduanya untuk setiap diagnosa yang memakainya.
- Contusion juga menawarkan sendi dan tulang kering (`MEMAR`), karena memar tidak hanya di otot. Avulsion fracture memakai tempat menempelnya otot (`AVULSI`), bukan daftar tulang utuh. Uji: `node scripts/test-bagian-diagnosa.mjs`.
- Diagnosa umum baru: tambahkan di `DIAGNOSA`, jangan membuat satu diagnosa per lokasi.
- Sisi Post op fracture dan Post op debridement mengikuti Data operasi (`denganSisiOperasi`), tidak ditanyakan dua kali.
- Diagnosa per tulang yang lama (`DIAGNOSA_DIGANTI`) hanya disembunyikan dari pilihan rekap dan SOAP (`rankDiagnosisAktif`). Jangan dinonaktifkan di database: namanya hilang dari catatan dan PDF lama.
- Fitur yang mencari latihan atau edukasi dari nama diagnosa memakai `labelPencarian`; yang menampilkan nama diagnosa SOAP memakai `labelDenganBagian`.

## Nama lain diagnosa di pencarian

- Diagnosa baru jangan langsung ditambah: cek dulu apakah istilahnya cukup menjadi nama lain dari diagnosa yang ada. Kamusnya `src/lib/namaLainDiagnosa.js` (isinya diperiksa pemilik), mesin pencarinya `src/lib/diagnosisSearch.js`.
- `sama` = hanya beda nama, cukup diarahkan. `rinci` = lebih spesifik ("supraspinatus tear"), ikut tercatat bila diketik lengkap. Bahasa awam ("saraf kejepit") selalu `sama`.
- Istilah yang tercatat disimpan di `medical_records.diagnosis_region.istilah` dan tampil lewat `labelDenganBagian`. Baca dan ubah hanya lewat `istilahDari`, `pasangIstilah`, `regionDisimpan` (`bagianDiagnosa.js`).
- Diagnosa dobel disembunyikan lewat `DIAGNOSA_DIGANTI`, sama seperti diagnosa per tulang.
- Uji: `node scripts/test-cari-diagnosa.mjs`; daftar diagnosa di dalamnya diperbarui bila diagnosa ditambah.

## Jenis operasi dari diagnosa pasca operasi

- Jenis operasi dan penentu naik fase dibaca dari diagnosa (`effectiveProcedureCode`, `penentuFase` di `src/lib/postop.js`), tidak ditanyakan ke terapis. `null` = diagnosanya belum menyebut operasi yang mana; jangan ditebak.
- Hanya Post op lumbar dan Post Arthroscopy yang menampilkan satu ketukan pilihan (`PilihOperasi.jsx`, `PILIHAN_OPERASI`), tidak wajib. Tersimpan sebagai istilah diagnosa dan ikut memperbarui nama kasus yang sudah ada (`namaKasusBaru`).
- Uji: `node scripts/test-operasi-diagnosa.mjs`.

## Syarat naik fase setelah operasi

- `src/lib/buktiFase.js`, kartu `KartuFase.jsx` di Objective. Syarat Fase 1 ke 2 dan Fase 2 ke 3 hanya untuk ACL + jahit meniskus, ganti sendi lutut, dan ganti sendi panggul, Fase 3 ke 4 hanya untuk ACL + jahit meniskus, disetujui pemilik; jangan mengubah atau menambah operasi dan fase lain tanpa persetujuannya. Tabelnya di `docs/POSTOP_MONITOR.md`.
- Hanya temuan hari ini yang dihitung. Belum diperiksa tidak pernah dianggap lulus; MMT tidak menggantikan dinamometer; tanpa dinamometer dipakai leg extension dengan batas 90%, bukan 80%. Red flag di Subjective berarti tahan dan hubungi dokter. Waktu hanya batas paling cepat, tidak pernah menaikkan fase.
- Aplikasi mengusulkan, terapis menetapkan; berbeda dari usulan diminta alasan. Hanya mengingatkan, tidak menahan simpan.
- Ekstensi, fleksi, nyeri, dan kekuatan quadriceps dibaca dari Pengukuran, jangan dibuat isian kedua. Mini squat satu kaki dan jenis robekan meniskus baru ditanyakan sejak minggu 12, squat 60° dan lompat sejak minggu 22 (`tunda`). Blok "Syarat fase:" tidak ikut tersalin ke sesi berikutnya dan tidak tampil di PDF pasien (`tanpaBukti`).
- Keputusan ditulis satu baris `**Fase rehabilitasi:**` di Assessment lewat `tulisFase`; fitur yang menimpa Assessment memakai `denganFase`. `postop_episodes.phase_key` hanya berubah dari SOAP terbaru.
- Uji: `node scripts/test-bukti-fase.mjs`.

## Ekstensi lutut dan siku

- Pasca operasi (`rom_ext`): satu angka bertanda di `postop_measurements`: positif kurang lurus, 0 lurus, minus hiperekstensi. Diisi lewat tombol arah (`IsianEkstensi.jsx`), karena keyboard angka HP tidak punya tanda minus. Jangan mengganti dengan kolom angka biasa.
- Di layar, Objective, portal, dan PDF selalu ditulis dengan kata (`kataEkstensi`, `src/lib/romEkstensi.js`), tidak pernah "-5".
- Tidak memakai LSI, tetapi selisih derajat. Membaik = makin dekat ke sisi sehat; tanpa sisi sehat, hiperekstensi tidak dinilai.
- SOAP lain hanya menulis katanya di Objective ("- Ekstensi lutut : hiperekstensi 5 derajat, nyeri Ada"), lewat template (`tok.ekstensi`) dan sesi lanjutan (`UbahEkstensi`). Angka polos di catatan lama dibiarkan dan dibaca kurang lurus; minus lama tidak pasti artinya, jadi arahnya tidak dipilihkan dan perubahannya tidak dinilai.
- Uji: `node scripts/test-rom-ekstensi.mjs`.

## Latihan di klinik (tombol Latihan di beranda terapis)

- `src/components/therapist/latihanKlinik/`, dijalankan dari HP terapis, semua klinik. Daftar, lembar latihan, timer, hitung set, dan skala nyerinya komponen portal pasien (`src/pages/portal/air/`); jangan membuat salinannya. Mengubah komponen itu berarti mengubah dua tempat, jadi cek keduanya.
- Dosis di klinik boleh berbeda dari di rumah. Bawaannya "Klinik saja": tersimpan di `clinic_exercise_doses`, tidak menyentuh SOAP, portal, atau PDF. "Klinik dan rumah" lewat `therapist_ubah_dosis_latihan`: SOAP hari ini milik terapis itu selama belum terkunci (termasuk teks Plan), selain itu baris home program baru. SOAP kunjungan lalu dan yang berinvoice tidak pernah diubah.
- Dosis klinik sekarang masih berlaku hari itu saja. Tombol tambah dan hapus latihan baru tampil setelah database mengirim `hanya_klinik`.
- Lembar tambah latihannya sama dengan Plan SOAP: tampilan `PilihLatihan.jsx`, data `useKatalogLatihan`, lembar `LembarPilih.jsx`, latihan buatan klinik `LatihanSendiri.jsx`. Jangan membuat pemilih lain.
- Istirahat antar set bawaan di klinik: 20 detik untuk isotonik tanpa tahan, 30 detik untuk isometrik dan yang ditahan (`JEDA_ISOTONIK`, `JEDA_TAHAN`), ditetapkan pemilik; jeda antarulangan tidak ikut. Yang diatur terapis selalu menang. Portal pasien memakai bawaannya sendiri (`JEDA_SET`, 45 detik), jadi latihan diberikan ke timer lewat `siapJalan`.
- Istirahat latihan repetisi yang diatur terapis tersimpan sebagai `{ setRest }` saja di pengaturan timer, dibaca lewat `jedaSet`, berlaku juga di portal. Pengaturan yang berisi `work` milik latihan tahan.
- Angka dosis digulir (`GulirAngka.jsx`), diterapkan ke teks dosis lewat `ubahDosis` supaya kata lainnya utuh. Beban (sandbag, barbell, kettlebell per 0,5 kg; mini band ringan, sedang, berat) ditulis di ujung dosis lewat `tulisAlat`, misalnya "3 x 10, beban sandbag 2 kg", jadi ikut terbaca di portal, SOAP, dan PDF.
- Di layar timer klinik dosis tidak bisa digeser; hanya lewat "Ubah dosis", supaya yang tercatat sama dengan yang dijalankan.
- Hasilnya di `clinic_exercise_sessions` (dosis yang dipakai dan dosis rumah saat itu; kosong bila latihannya hanya ada di klinik), terpisah dari kepatuhan home program. Yang dibatalkan ditandai `cancelled_at`, tidak dihapus.
- Aturan murni di `src/lib/latihanKlinik.js`. Uji: `node scripts/test-latihan-klinik.mjs`.

## Home program (latihan di rumah)

- Latihan yang dilihat pasien = yang terakhir diatur terapis, home program atau SOAP. Selalu lewat `patient_exercise_plan` (server) atau `getCurrentProgram` (`src/lib/homeProgram.js`), jangan membaca SOAP terakhir langsung. Rincian di `docs/HOME_PROGRAM.md`.
- Jangan mengganti isi (nama, gerakan, video) sebuah kode latihan: kodenya dipakai `diagnosis_exercise_plans` dan resep pasien. Gerakan lain = kode baru. Nama, cara melakukan, gambar, dan video satu kode harus gerakan yang sama.
- Kode latihan yang pernah berganti isi, jangan dipakai lagi untuk arti lamanya di rencana diagnosa baru: chin tuck `RO01` (bukan `CX01`), eksorotasi band `BA01` (bukan `SH08`), endorotasi band `RT01` (bukan `SH09`), step-down `SX18` (bukan `KN06`), abduksi hip band `CW01` (bukan `HP11`).

## Barcode portal di akun terapis

- Tombol "Portal" di kartu "Pasien hari ini" dan Riwayat Pasien membuka `BarcodePortal.jsx`; hanya tampil bila portal aktif di klinik (`usePortalEnabled`).
- Tautannya lewat `ambilBarcodePortal` (`src/lib/patientPortal.js`): pasien tanpa tautan langsung dibuatkan. Tautan yang masih hidup tidak pernah diganti diam-diam, karena yang lama langsung mati di HP pasien.
- QR dibuat di browser (`gambarQr`), jangan memakai layanan luar.

## PDF Laporan Terapi untuk pasien (Kaffah)

- Tata letak di `src/lib/soapPatientPdf.js`, isi yang dihitung dari SOAP di `src/lib/laporanTerapi/isi.js`. Rincian dan aturan di `docs/LAPORAN_TERAPI.md`.
- Lakukan, Hindari, dan kapan menghubungi klinik diringkas `src/lib/laporanTerapi/saran.js`, dipakai PDF dan portal. Tanda darurat di sana tidak boleh hilang; mengubahnya perlu persetujuan pemilik. Uji: `node scripts/test-saran-pasien.mjs`.
- Tanpa gradasi dan transparansi (tampil merah muda di sebagian penampil PDF), tanpa nomor rekam medis, dan hanya menampilkan yang tercatat di SOAP.
- Gambar diagnosa: `src/lib/ilustrasiKasus/gambar.js` lebih dulu, gambar "Normal | sakit" sebagai cadangan. Uji: `node scripts/test-laporan-terapi.mjs`.
- Admin mengirimnya dari tombol PDF di Daily Recaps (`KirimLaporanDialog.jsx`), dengan status per baris di `clinical_doc_deliveries`. Portal dan PDF di sana terkunci sampai pemilik menekan Oke di grup Telegram (`kunciOke`, `tinjau_belum_oke`). Alur di `docs/LAPORAN_TERAPI.md`. Uji: `node scripts/test-kirim-laporan.mjs`.

## Ilustrasi kasus di PDF pasien

- Gambar "Normal | sakit" di bagian Penjelasan Kasus: teks dan daftar diagnosa di `src/lib/ilustrasiKasus/data.js`, gambar dan letak angka dibuat oleh `tools/ilustrasi-kasus` (jangan diubah dengan tangan). Rincian dan aturan di `docs/ILUSTRASI_KASUS.md`.
- Diagnosa umum sengaja tanpa gambar. Baris lisensi di bawah gambar wajib tetap ada. Kasus 3D yang diubah di `src/lib/anatomi3d/kasus` tidak otomatis mengubah gambar PDF; buat ulang gambarnya.

## Review portal dan PDF pasien lewat Telegram (`/tinjau`)

- Owner membuka portal dan PDF pasien dari grup Telegram tanpa tanggal lahir. Alur, keamanan, dan cara menyambungkan grup di `docs/TINJAU_PORTAL.md`.
- Hanya baca. Data pasien dibaca `tinjau_sebagai_pasien` lewat `portal_get_*` yang sama lalu digulung balik; jangan menambah jalan yang menulis atau yang memakai token portal asli.
- Fungsi `tinjau_*` hanya untuk service_role, satu-satunya pintunya Edge Function `portal-tinjau`. Pesan grup tanpa diagnosa, angka, tanggal lahir, atau tautan portal pasien.
- Uji: `node scripts/test-tinjau-portal.mjs`.

## Laporan aktivitas portal pasien ke Telegram

- Buka portal, latihan, pasang aplikasi, pesan, dan keluhan pasien Kaffah dikirim ke grup owner (`/grup_portalpasien`). Alur dan batasnya di `docs/LAPORAN_PORTAL.md`.
- Pencatatan tidak boleh menahan atau menggagalkan aksi pasien: di browser lewat `useCatatAktivitas`, di database pemicunya menelan kesalahan sendiri.
- Halaman review owner dan mode coba tidak pernah dicatat sebagai aktivitas pasien. Uji: `node scripts/test-laporan-portal.mjs`.

## Bot penjawab pesan portal pasien

- Pesan pasien atau keluarganya di portal Kaffah disiapkan jawabannya oleh bot, dan owner menekan **Kirim** di grup Telegram aktivitas portal. Alur, pengetahuan umum, dan setelan (`/botportal tombol|otomatis|mati`) di `docs/BOT_PORTAL.md`.
- Mode `tombol`: tidak satu pun masuk ke portal tanpa tombol itu, termasuk kabar "diteruskan ke terapis". Jalannya hanya `portal_bot_kirim`; jangan menambah jalan lain.
- Tanda genting, obat, diagnosis, keluhan bertambah, jadwal, dan biaya ditangkap `saring` tanpa AI dan selalu ke orang. Mengendurkannya perlu persetujuan owner.
- Bahasa jawaban santai dan tidak menakuti (arahan owner 26 Des 2026): tanpa dokter, IGD, atau daftar tanda bahaya. Penulisnya bisa keluarga: sebut nama panggilan pasien, jangan "Anda".
- Bahannya hanya yang tampil di portal pasien itu. Uji: `node --experimental-strip-types scripts/test-bot-portal.mjs`.

## Panggilan pasien (`patients.nickname`)

- Panggilan yang diisi admin tidak boleh disusun ulang. Panggilan otomatis (awalan usia + `callNameOf`, melewati gelar dan singkatan) hanya untuk pasien baru
  atau bila panggilan tersimpan memang hasil otomatis (`isCustomNickname` di `patientHelpers.js`).
- Form edit hanya mengirim `nickname` bila nilainya diubah di form itu.
- Setiap perubahan tercatat di tabel `patient_nickname_history` (nilai lama, baru, pengubah).

## Deploy edge function (WAJIB: selalu dari `main`)

Beberapa sesi Claude bekerja paralel di branch masing-masing. Deploy dari branch sesi **menimpa** perubahan sesi lain
yang sudah aktif di server (pernah terjadi 20 Des 2026: fix wa-ai-reply hilang dua kali dalam satu jam).

Alurnya:
1. Commit di branch sesi → buat PR → merge ke `main` (minta izin pengguna untuk merge).
2. Baru deploy, **dari `main`**: workflow "Deploy WA functions" dengan `ref=main`
   (`gh api -X POST repos/pratamafisioterapis-boop/Kaffah-app/actions/workflows/deploy-wa-functions.yml/dispatches -f ref=main -f 'inputs[functions]=wa-ai-reply'`).
3. Jangan deploy dari branch `claude/...`. Kalau perbaikan darurat harus aktif sebelum merge, gabungkan dulu `origin/main`
   terbaru ke branch, deploy, lalu segera merge PR-nya dan deploy ulang dari `main`.
4. Sebelum deploy, cek run terakhir workflow (`.../deploy-wa-functions.yml/runs?per_page=3`); laporkan bila ada deploy dari branch lain.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
