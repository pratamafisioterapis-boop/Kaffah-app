# Asisten AI balasan WhatsApp (Kaffah)

Status: sudah ditulis, BELUM di-deploy, AI MATI secara default.
Knowledge klinik Kaffah: `docs/AI_KNOWLEDGE_KAFFAH.md` (salinan di database). Klinik lain mengisi knowledge-nya di aplikasi (lihat "Profil per klinik" di bawah).

## Profil per klinik (multi-klinik)
- **Model:** semua panggilan AI Kaffah memakai Haiku (arahan owner 26 Des 2026). Sumber tunggalnya `_shared/ai_model.ts`: `hanyaHaiku()` mengabaikan secret yang berisi model lain (`WA_AI_MODEL`, `WA_AI_FAST_MODEL`, `WA_AI_OTHER_CLINIC_MODEL`, dst.), jadi tidak ada cadangan Sonnet yang jalan diam-diam. Klinik lain memakai `OTHER_CLINIC_MODEL` lewat `modelFor()`, juga hanya Haiku.
Diatur owner di Pengaturan → WhatsApp → tab **Asisten AI**:
- **Nama klinik** (`wa_ai_settings.clinic_name`): dipakai dalam prompt ("Kamu adalah asisten virtual admin WhatsApp {nama}"). Kosong = "klinik".
- **Gaya jawaban** (`ai_style`): sapaan, nada, panjang, emoji, dan penutup. Disisipkan sebagai "GAYA JAWABAN KLINIK INI" sebelum knowledge dan menang atas gaya bawaan bila bertentangan.
- **Format balasan** (`ai_style_config`, JSON): sapaan, nada, panjang maksimal, emoji, penutup, kata terlarang, kalimat khas per situasi (salam, jadwal penuh, tarif, lokasi), dan contoh percakapan (maks. 8). Diubah menjadi aturan prompt oleh `compileStyle()`; di aplikasi diisi lewat `AiStyleEditor.jsx`.
- **Contoh percakapan** (tabel `wa_ai_examples`, kartu "Contoh percakapan AI"): tiga jenis per klinik.
  - `diinginkan`: pesan pasien + balasan klinik yang ingin ditiru.
  - `dihindari`: pesan pasien + balasan yang tidak boleh ditiru.
  - `koreksi`: pesan pasien + balasan AI yang salah + balasan yang benar. Dibuat dari tombol "Koreksi balasan ini" di riwayat balasan AI (`source_log_id` menunjuk ke log itu). Koreksi tidak menarik pesan yang sudah terkirim.
  - Impor: tempel chat dengan baris `Pasien:` dan `Klinik:`; pasangan berurutan dibaca otomatis.
  - Dirangkai `examplesBlock()` di `wa-ai-reply` (maks. 80 contoh aktif, koreksi paling dulu) dan disisipkan ke prompt sebelum arahan owner. Nonaktifkan contoh tanpa menghapus lewat tombol "Nonaktifkan".
- **Knowledge klinik** (`knowledge_override`): satu-satunya sumber fakta klinik. Kosong = AI tidak menjawab soal tarif/jadwal/kebijakan dan menyerahkan ke admin. Knowledge bawaan Kaffah (`_shared/wa_ai_knowledge.ts`) HANYA dipakai untuk `KAFFAH_CLINIC_ID`, tidak pernah untuk klinik lain.
- **Bablast API Key** (`wa_settings.bablast_api_key`), di Pengaturan → WhatsApp di samping Watzap.

Aturan operasional yang masih khusus Kaffah dibungkus `kaffahOnly` di `systemPrompt`: nama terapis, tarif 200rb, jam 14.30 (sesi satu keluhan 60 menit), dan brosur. Pengaman stroke dan jam 14.30 di kode juga hanya untuk Kaffah. Pengaman pasien recovery laki-laki (Fisio Adi tidak ditawarkan/dibooking; pasien recovery wanita boleh) memakai `isMaleRecoveryPatient` di `wa-ai-reply`: jenis kelamin pasien + rekap kunjungan terakhir bertipe recovery. Brosur (`send_brochure`) menolak untuk klinik lain. Untuk klinik baru, aturan itu tidak ikut, dan jawabannya harus datang dari knowledge klinik itu.

Migrasi: `20261217210000_clinic_ai_profile.sql` (kolom baru + nama klinik Kaffah). Setelahnya deploy `wa-ai-reply` dan `wa-inbox-send`.

Sumber knowledge Kaffah: `docs/AI_KNOWLEDGE_KAFFAH.md`. Bila diubah, jalankan `node tools/sync-ai-knowledge.js` lalu jalankan SQL-nya; ini hanya untuk Kaffah.

## Alur
Pesan pasien -> `wa-watzap-webhook` -> inbox -> `wa-ai-reply` (mendaftarkan ke antrean `wa_ai_queue`).
Hanya bila `wa_ai_settings.enabled = true`. Kapan AI bertindak diatur `ai_mode`:
- `both` (bawaan): jam buka -> menunggu admin diam `delay_seconds` (bawaan 300 = 5 menit);
  jam tutup -> membalas langsung (`closed_delay_seconds` = 0).
- `closed_only`: hanya saat jam tutup. `silent_only`: kapan pun, menunggu admin diam.
Jam buka diatur di `business_hours` (WITA, per hari 0=Minggu..6=Sabtu, [buka, tutup]; null = tutup).
Penyapu `pg_cron` ("wa-ai-sweep", tiap menit) memproses antrean yang jatuh tempo. Sebelum membalas, AI memeriksa:
pesan masih yang terbaru (hanya teks/tombol/kontak; stiker dan gambar tidak dihitung, jadi tidak membatalkan teks sebelumnya), admin belum membalas (di aplikasi DAN lewat Watzap `/conversations`), chat tidak dijeda/diserahkan.
Bila pengecekan ke Watzap gagal, AI TIDAK mengirim (gagal dengan aman) dan mencatat alasannya.
`mode = simulate` hanya mencatat ke `wa_ai_logs`; `mode = live` mengirim dan membuat booking.
`mode = review`: untuk SETIAP pesan pasien (tanpa penyaring jam/nomor uji/balasan admin/jeda) AI menyusun draf lalu mengirim
pesan pasien + draf ke Telegram owner (secret TELEGRAM_BOT_TOKEN dan TELEGRAM_CHAT_ID). Tidak ada pesan ke pasien, tidak ada booking.
Butuh migrasi `20261120130000_wa_ai_review_mode.sql` (menambah nilai 'review' pada aturan mode).
Kasus berisiko / home care / reward / komplain / lampiran: `ai_handoff = true`, AI diam sampai admin membersihkannya.

## Urutan penerapan yang aman
1. Jalankan migrasi `20261120090000_wa_ai_assistant.sql` lalu `20261120110000_wa_ai_schedule_queue.sql` (AI tetap mati).
2. Deploy `wa-ai-reply` dengan verify_jwt = false, lalu deploy ulang `wa-watzap-webhook`.
   Pastikan secret `ANTHROPIC_API_KEY` ada (opsional `WA_AI_MODEL`).
3. Uji terbatas, mode simulate, hanya nomor Anda:
   ```sql
   update wa_ai_settings
      set enabled = true, mode = 'simulate', test_phones = array['62812XXXXXXXX']
    where clinic_id = '<clinic_id>';
   ```
   Kirim pesan dari nomor itu, lalu baca hasilnya:
   ```sql
   select created_at, outcome, skip_reason, reply_text, handoff_reason, planned_actions
     from wa_ai_logs order by created_at desc limit 20;
   ```
4. Bila jawaban sudah sesuai: ganti `mode = 'live'` (masih dengan `test_phones`), uji booking sungguhan.
5. Kosongkan `test_phones` (`'{}'`) hanya setelah Anda menyetujui.

## Mematikan seketika
```sql
update wa_ai_settings set enabled = false where clinic_id = '<clinic_id>';
```
Mematikan AI untuk satu percakapan: `update wa_inbox_conversations set ai_paused = true where id = '<id>';`
Membersihkan serah-terima: `update wa_inbox_conversations set ai_handoff = false where id = '<id>';`

Reschedule & cancel: AI memindahkan jadwal yang sudah terbooking (alat `reschedule_booking`, update
`appointments.appointment_date/therapist_id` dan `status = 'rescheduled'`, sama dengan jalur reschedule di aplikasi
sehingga ikut terhitung di laporan reschedule; trigger `handle_reschedule_whatsapp` mengirim konfirmasi ke pasien)
dan membatalkan (`cancel_booking`, status `cancelled`; trigger `notify_booking_cancelled` memberi notifikasi ke
owner/admin/terapis). Keduanya hanya untuk jadwal milik nomor pengirim dan bukan home care; `action_by_name`
diisi "Asisten AI WhatsApp" dan `action_by_role` = `ai` (bisa dipisahkan dari reschedule oleh admin/owner). Saat pasien minta batal, AI menyarankan jadwal ulang dulu.

Serah-terima bersifat DIAM: saat AI menyerahkan chat ke admin (home care, komplain, klaim reward,
kwitansi, pertanyaan pasca-terapi, ubah/batal jadwal, darurat, lampiran), AI tidak mengirim pesan apa pun
ke pasien; chat hanya ditandai "Diserahkan ke admin". Pesan yang tidak perlu dibalas ("ok", "siap",
emoji) juga dilewati tanpa balasan dan tanpa serah-terima.

## Antarmuka di aplikasi
Pengaturan WhatsApp -> tab **Asisten AI**: tombol aktif/mati, mode (simulasi/live), kapan AI membalas, jam operasional,
nomor uji, kontrol per percakapan (diserahkan ke admin / dijeda / cari chat untuk dijeda), dan riwayat balasan AI.
Hanya owner yang dapat mengubah pengaturan; owner dan admin dapat mengelola status per percakapan.
(Tampilan inbox percakapan `/owner/wa-inbox` yang disebut di docs/WHATSAPP_CLOUD_API.md tidak ada di repo ini.)

## Yang belum ada
- Uji dengan API Claude dan Watzap sungguhan belum dilakukan dari sesi ini.

## Memperbarui knowledge AI (tanpa deploy ulang)
Knowledge dibaca dari kolom `wa_ai_settings.knowledge_override`. Sumbernya `docs/AI_KNOWLEDGE_KAFFAH.md`.
Setelah mengubah dokumen: jalankan `node tools/sync-ai-knowledge.js`, lalu jalankan isi
`supabase/.temp-knowledge.sql` di SQL Editor Supabase. Bila kolom kosong, fungsi memakai cadangan singkat
di `supabase/functions/_shared/wa_ai_knowledge.ts`.

## Koreksi owner, skor harian, flyer, terapis langganan
- **Koreksi lewat Telegram**: setiap draf di Telegram bisa di-reply owner. Balasan "ok"/"sip"/👍 = draf tepat;
  teks lain = jawaban yang benar. Bot `telegram-webhook` meneruskan reply & `/skor` ke `wa-ai-reply`
  (`{telegram_update}` dengan bearer service role). Disimpan di `wa_ai_corrections`; 30 koreksi terbaru ikut
  ke prompt AI sebagai "KOREKSI DARI OWNER" sehingga langsung berlaku.
- **Skor harian**: cron `wa-ai-daily-score` (21.40 WITA) memanggil `{daily_report:true}`. Draf mode review
  dibandingkan dengan balasan admin asli di Watzap, dinilai sesuai/sebagian/tidak (kolom `verdict`,
  `admin_reply` di `wa_ai_logs`), lalu ringkasan dikirim ke Telegram. `/skor` di Telegram menjalankannya kapan saja.
- **Flyer**: alat `send_brochure` (paket_reguler, recovery) mengirim gambar dari `https://kaffahphysio.id/flyers/`
  lewat `waba_send_image_url` sebelum balasan teks (mode live). Di mode review hanya ditampilkan rencananya.
- **Terapis langganan**: `lookup_patient` mengembalikan `therapist_history` (terapis aktif yang pernah menangani,
  urut terbanyak lalu terbaru). AI mengecek jadwal terapis urutan pertama, lalu berikutnya; terapis lain hanya
  ditawarkan dengan persetujuan pasien.
- **Terapis pilihan pasien**: bila pasien menyebut terapis tertentu (mis. "sama Dila") yang tidak kosong di jam diminta,
  AI wajib mencari jam lain untuk terapis itu (hari sama/berikutnya; untuk pasien berdua, jam yang kosong bagi kedua terapis)
  sebelum menawarkan terapis lain, dan terapis pengganti hanya dengan persetujuan pasien. Latar: kasus Jumat 17.00 yang
  hanya menawarkan Adi+Alma padahal Dila kosong.
- **Sapaan pasien lain**: nama tamu tanpa sapaan otomatis diberi "Ka" oleh sistem (`withKaPrefix`). Bila hubungan sudah
  disebut di chat (suami/istri/bapak/ibu), AI menulis sapaannya sendiri (mis. "Bapak Faisal") agar tidak jadi "Ka Faisal".

## Mengatur AI lewat Telegram (owner)
- **Koreksi**: reply pesan draf (juga draf "tidak dibalas AI"/diserahkan ke admin) dengan jawaban atau arahan yang benar.
  "ok"/👍 = draf tepat. Jika draf tidak tercatat (mis. pengiriman sempat timeout), konteks diambil dari isi pesan yang di-reply.
- **Aturan umum**: tulis langsung tanpa reply (min. 12 karakter), mis. "jangan balas dulu, jeda minimal 2 menit".
  Tersimpan di `wa_ai_corrections` (kind `rule`/`correction`) dan masuk prompt sebagai "ARAHAN DARI OWNER" (40 terbaru).
- **Jeda menjawab**: `/jeda 2 menit` atau tulis di arahan (mis. "beri jeda minimal 2 menit"); disimpan di
  `wa_ai_settings.min_delay_seconds` (bawaan 120 detik) dan berlaku di mode review & live. Di mode review hanya pesan
  pasien terbaru yang dibuatkan draf setelah jeda (pesan beruntun digabung).
- Perintah: `/status`, `/jeda`, `/aturan` (daftar), `/hapus N`, `/skor`.
- Pesan tombol template (`msg_type = button`) diperlakukan seperti teks: "Hadir" dibalas "Terima kasih atas konfirmasinya ya {sapaan} 🙏", "Reschedule"/"Cancel" ditangani AI. Template pengingat hanya ada di Watzap, jadi untuk tombol dan balasan teks singkat (≤40 huruf) AI ikut membaca template 36 jam terakhir dari Watzap untuk mengetahui sapaan (satu nomor banyak pasien: sapa orang tua).
- Tombol **"Cek Jadwal Tersedia"** (template pengingat paket `paket_sisa_sesi`): AI memanggil `lookup_patient`, lalu `get_available_slots` untuk **besok** dengan terapis langganan urutan pertama (`therapist_history`) dan menampilkan jadwal terapis itu saja. Bila terapis langganan tidak punya slot besok, dicek hari berikutnya untuk terapis yang sama; terapis lain hanya dengan persetujuan pasien. Hanya menampilkan jadwal, tidak membooking sebelum pasien memilih jam.

## Waiting list
- Tabel `waiting_list` (migrasi `20261121100000_waiting_list.sql`): nomor pasien, nama, tanggal yang diinginkan, jam (`time_from`/`time_to` atau label pagi/siang/sore/malam/bebas), terapis pria/wanita/bebas, catatan, status (waiting, notified, booked, cancelled), sumber (`ai_whatsapp`/`manual`).
- AI memakai alat `add_to_waiting_list` bila slot yang diinginkan penuh/tidak cocok dan pasien tidak memilih alternatif, lalu membalas "Baik {sapaan}, apabila ada pasien yang cancel {kondisi} maka akan kami infokan secepatnya 🙏". Di mode review hanya tampil sebagai rencana di Telegram. Permintaan sama dari nomor yang sama diperbarui, bukan digandakan. Kolom `party_size` (berdua dst.): pemindai hanya menawarkan jam yang punya slot kosong cukup (terapis berbeda). Setelah tawaran, AI wajib menjawab semua pertanyaan pasien dulu.
- Halaman admin/owner **Waiting List** (menu Clinic Management; di Kaffah: Jadwal & Rekap): daftar menunggu / sudah dikabari / selesai, badge "Ada slot cocok" (dicek otomatis dari slot kosong terapis, sesuai jam & jenis kelamin terapis), tombol "Kabari via WA" (membuka WhatsApp dengan pesan siap kirim dan menandai sudah dikabari), tandai sudah booking/batal, dan tambah manual.
- Booking baru (jalur apa pun) dari pasien atau nomor yang sama otomatis mengubah entri `waiting`/`notified` menjadi `booked` (trigger `trg_waiting_list_close_on_booking` di `appointments`), jadi hilang dari daftar menunggu dan tidak lagi ditawari slot. Booking yang sudah ada sebelum entri dibuat tidak menutupnya.
- **Pengirim bukan pasien**: yang chat adalah pemilik HP, belum tentu pasien yang tercatat di nomor itu atau yang
- **Pemilik nomor HP (data pasien).** Di form pasien, "Pemilik Nomor HP: Keluarga" mencatat nama, hubungan, dan sapaan pemilik nomor bila nomor pasien sebenarnya milik keluarga yang mendaftarkan (kolom `patients.phone_owner_*`). Agent lalu menyapa pemilik nomor (mis. "Kak Dewi") dan menyebut pasien sebagai orang ketiga ("untuk Ibu Ani"). Tanda ini mengalahkan tebakan dari nama profil/riwayat chat. Migrasi `20261215140000_patient_phone_owner.sql` harus dipasang sebelum aplikasi web dipakai mengisi kolom ini. Pilihan "Pemilik Nomor HP: Pasien sendiri" memastikan nomor itu milik pasien (`phone_owner_relation = 'sendiri'`, nama pemilik kosong): agent langsung menganggap pengirimnya pasien itu dan tidak bertanya "apakah benar ini dengan ...?" walau nama profil WhatsApp berbeda (migrasi `20261215190000_phone_owner_self.sql`). Kosong di kedua pilihan = belum dipastikan (perilaku lama).
- **Grup keluarga, teman, kolega (menu Keluarga Pasien).** Grup di `family_groups` punya jenis (`kind`: keluarga, teman, kolega). Agent WA (`family_lookup_by_sender`) hanya membaca grup berjenis **keluarga**; grup teman atau kolega (mis. dari data direferensi oleh) tidak membuat pengirim bisa melihat atau mendaftarkan anggota lain. Hubungan dari sudut pandang pengirim kini juga bisa kakek_nenek/cucu, paman_bibi/keponakan, mertua/menantu, sepupu, ipar, teman, kolega. Aturan otomatis per klinik (`family_auto_rules`, diatur di menu) memasukkan pasien baru, termasuk yang dibuat agent WA, ke grup yang cocok lewat trigger `trg_family_auto_link` di `patients`. Migrasi `20261216100000_family_kinds_suggestions.sql`.
- **Pasien lama yang terhubung lewat rujukan (`_shared/wa_linked.ts`).** Bila pengirim menyebut orang lain dengan kata hubungan ("berdua sama kakak saya", "daftarin ibu saya") dan orang itu tidak ada di nomor ini maupun grup keluarga, wa-ai-reply mengecek pasien aktif yang terhubung dengan pasien di nomor chat lewat `patients.referred_by_patient_id` (dua arah: yang dirujuk pengirim dan yang merujuk pengirim). Yang jelas tidak mungkin disaring (kakak harus lebih tua, adik lebih muda, suami laki-laki, dst). Tepat satu cocok: agent mengonfirmasi dengan nama panggilan yang tercatat ("Untuk Ibu Lisa ya, Bu?") tanpa meminta nama lengkap, lalu membooking dengan `patient_id` pasien itu (pengirim = pemesan). Beberapa cocok: agent menyebut pilihan sapaannya. Petunjuk hanya muncul bila pengirim menyebut orang lain, dan hanya nama yang cocok yang ditunjukkan. Pasien terhubung masuk `contactPatientIds` (boleh dibooking, jadwal/paketnya tidak dibuka). Bila agent hendak membuat pasien baru dengan nama yang cocok pasien terhubung, `create_booking` menolak dan menunjuk `patient_id`-nya. Sapaan selalu nama panggilan yang tercatat, tidak dibentuk dari kata hubungan.
- Setelah booking LIVE pasien terhubung itu, hubungan yang disebut pengirim (kakak/adik/ibu/bapak/anak/suami/istri/nenek/kakek, cocok umur & jenis kelamin) dicatat lewat RPC `family_link_from_chat`: grup keluarga dibuat/ditambah, hubungan keliru yang dicatat sistem diganti (isian staf tidak), pasien lain dikeluarkan dari grup teman hasil rujukan bersama pengirim, panggilan disimpan sebagai alias. Kode biasa, tanpa panggilan AI tambahan; nama & panggilan tidak diubah.
- **Hubungan keluarga dari chat, tanpa booking (Kaffah, `_shared/wa_hubungan.ts`, `catatHubunganChat`).** Setiap pesan WA masuk dibaca dengan kode biasa (tanpa AI), terpisah dari balasan dan tidak bergantung pada saklar AI, jadi tetap jalan saat staf yang membalas. "nenek saya" / "suamiku" dicatat ke grup keluarga hanya bila pengirimnya pasti (nama profil WA cocok dengan tepat satu pasien di nomor itu, atau data pemilik nomor) dan tepat satu pasien cocok: namanya disebut dalam sehari yang sama, atau satu-satunya yang cocok umur dan jenis kelaminnya di nomor atau grup keluarga yang sama. Kakak, adik, mertua, ipar, sepupu, tante, om, keponakan, dan pasien bernomor lain (terhubung lewat rujukan) harus disebut namanya. "Ibu saya mau tanya" (sapaan), ingkaran, dan "teman ibu saya" tidak dihitung. Ragu = tidak dicatat. Sebutan sebelum 26 Des 2026 19.40 WITA diabaikan.
- Isian staf tidak pernah diubah oleh chat, dan yang pernah dihapus staf tidak dicatat lagi (dijaga di RPC `family_link_from_chat`). Uji: `node --experimental-strip-types scripts/test-wa-hubungan.ts`.
- Sebutan teman/rekan/kolega: selain pasien rujukan, anggota grup teman/kolega yang juga memuat pengirim ikut dicek dan dikonfirmasi dengan sapaan tercatat. Hubungan teman tidak ditulis ulang ke database.
  dibooking (mis. Bu Ani chat dari HP-nya mendaftarkan suaminya Pak Adi, nomornya tercatat atas nama Pak Adi). Sapaan
  selalu untuk pengirim; pasien disebut sebagai orang ketiga ("jadwal Bapak Adi ya Bu"). Tebakan pengirim ada di
  `_shared/wa_sender.ts` (nama profil WhatsApp cocok tepat satu pasien > satu-satunya pasien di nomor, kecuali chat
  menyebut "suami/istri/ibu saya" dan pasien itu justru yang didaftarkan, dilihat dari nama/jenis kelamin > sapaan
  netral). Dipakai untuk balasan baku ("sama sama ...", "Hadir": "Terima kasih atas konfirmasinya untuk jadwal Ka Faisal
  ya Ibu Sukma 🙏") dan sebagai baris PENGIRIM CHAT di konteks AI. Uji: `node --experimental-strip-types scripts/test-wa-sender.ts`.
- **Tidak bertanya "sendiri atau keluarga" bila sudah jelas (25 Des 2026, pengganti #1749):** bila yang terakhir terapi dari nomor itu adalah pengirimnya sendiri,
  jadwal dianggap untuknya (baris `PASIEN DEFAULT`, `unnamedPatientHint` dan `senderIsLatest`). Tetap ditanya bila tanggal terakhirnya sama dengan pasien lain,
  atau pesan terbaru pengirim menyebut keluarga atau "atas nama X". Pasien **tidak** dikenali dari nama yang diketik saja: nama depan mudah kebetulan sama,
  dan orang lain bisa membuka atau mengubah jadwal pasien.
- Sapaan pasien yang belum terdaftar mengikuti sapaan yang dipakai admin di riwayat ("ka", "kak", ...). Pesan beruntun dijawab sebagai satu kesimpulan setelah jeda.
- **Sapaan konsisten dalam satu chat.** Urutan sapaan pasien: (1) field `sapaan` pada jadwal di `get_my_appointments` (dari `sapaanDariNama()` di `_shared/wa_ai_logic.ts`, mis. "Pak Taufik Sutrisno" -> "Pak"), bila pengirim adalah pasien/pemesan jadwal itu; (2) sapaan admin di riwayat; (3) "Kak". Kasus: pasien dibooking sebagai "Pak ...", lalu chat reschedule sempat dijawab "Kak" karena pengirim belum terdaftar dan riwayat admin tidak memuat sapaan. Sekarang sapaan jadwal dipakai di semua balasan dalam chat itu. Contoh kalimat di prompt memakai placeholder `{sapaan}`, bukan "kak" tetap, karena model menyalin contoh apa adanya (kasus 21 Des 2026: pengirim "Bapak Erwin" disapa "Pak" lalu "kak" di balasan sesudah booking untuk istrinya). Nickname pasien terdaftar sudah berawalan Pak/Bu/Kak/Mas/Mbak sesuai usia dan jenis kelamin (migrasi `20261215170000_nickname_follows_age.sql`).

## Badge konfirmasi reminder terapi
Kartu reminder di Follow Up Management menampilkan **Hadir** (tombol Hadir atau balasan teks seperti "baik", "insyaallah iya", "siap"),
**Minta ubah jadwal**, **Minta batal**, atau **Belum konfirmasi** (reminder sudah terkirim tetapi belum dibalas). Balasan teks dicatat
oleh `record_reminder_text_reply` (dipanggil `wa-watzap-webhook`); kata penolak/ragu (tidak, batal, reschedule, telat, maaf, ...) tidak dihitung hadir,
dan Reschedule/Cancel dari tombol tidak ditimpa. Satu nomor untuk beberapa pasien: semua reminder hari itu di nomor tersebut ikut ditandai.

## Kartu kontak yang dibagikan ("share kontak")
Pasien lama kadang mendaftarkan orang baru dengan membagikan kontak WhatsApp, bukan mengetik nomornya. Webhook menyimpan kartu itu
sebagai teks `👤 Kontak dibagikan: Nama, 08…` (`_shared/wa_contact.ts`), lalu wa-ai-reply membacanya dari transkrip:
- Nomor kartu dicocokkan ke pasien terdaftar (`ai_patient_ids_by_phone`). Terdaftar: boleh dibooking dengan `patient_id` itu (disimpan di
  `ctx.contactPatientIds`, TIDAK ikut `allowedPatientIds`, jadi jadwal/paket pasien itu tidak terbuka ke pengirim). Belum terdaftar:
  `create_booking` dengan `booked_for_other=true` + `patient_phone` dari kartu.
- Pengirim = pemesan: nomornya disimpan di `appointments.booker_phone` (migrasi `20261217100000_appointments_booker_phone.sql`), tampil
  "Dipesan oleh" di detail jadwal, dan `ai_guest_appointment_ids` juga mencocokkan `booker_phone` supaya pemesan tetap bisa mengurus jadwal itu.
- Kartu dikirim SESUDAH booking dibuat (jadwal tamu masih memakai nomor pengirim): alat `attach_contact_phone` memindahkan `guest_phone` ke
  nomor kartu (pengingat berikutnya ke pasien) tanpa booking ulang dan tanpa mengirim ulang konfirmasi.
- Nama di kartu bisa julukan ("Coach Mila"): `guest_name` memakai nama yang disebut pengirim di chat.

### Nomor terdaftar yang DIKETIK pengirim
Pasien lama kadang chat dari nomor lain lalu mengetik nomor terdaftarnya ("atas nama alviannus/evelyn, yang pake nomor 0821…").
`statedPhonesFromTranscript` (`_shared/wa_contact.ts`) membaca nomor di baris Pasien (bukan nomor pengirim, bukan kartu kontak), lalu
`statedPhonesContext` (wa-ai-reply) mencocokkannya ke pasien terdaftar dengan aturan yang sama seperti kartu kontak (`ctx.contactPatientIds`,
pengirim = pemesan, jadwal/paket tidak dibuka) dan menambah blok "NOMOR TERDAFTAR YANG DISEBUT PENGIRIM".
- Satu nomor dipakai beberapa pasien: pakai pasien yang disebut jelas; bila pengirim menyebut gabungan nama atau tidak jelas, pakai pasien yang
  **terapi paling baru** (aturan owner). Terapi terakhir sama: tanya sekali.
- `create_booking` menolak booking tamu yang namanya (termasuk gabungan "A/B") cocok dengan pasien di nomor itu dan menyuruh memakai `patient_id`.

Uji: `node --experimental-strip-types scripts/test-wa-contact.ts`.

## Nomor yang diabaikan AI
Kolom `wa_ai_settings.ignored_phones` (text[], migrasi `20261121130000_wa_ai_ignored_phones.sql`) berisi nomor yang tidak ditanggapi AI sama sekali:
tidak ada balasan dan tidak ada draf ke Telegram (mis. nomor admin sendiri: 6282159018652, 6287872290608). Format bebas (08…/62…/+62…), dinormalkan saat dibandingkan.
```sql
update wa_ai_settings set ignored_phones = array['6282159018652','6287872290608'] where clinic_id = '<clinic_id>';
```

## Uji regresi (soal tetap)
Tabel `wa_ai_eval_cases` berisi soal tetap: transkrip + jawaban/tindakan yang benar (`expected`, jenis `reply`/`silent`/`handoff`/`booking`). Soal berasal dari
daftar tulisan tangan, dari log yang dinilai (sesuai/tidak/koreksi) dan bertambah otomatis dari setiap koreksi owner di Telegram serta draf yang dinilai "tidak".
Transkrip boleh memakai `{{D+1}}`, `{{TGL+1}}`, `{{HARI+1}}` (relatif terhadap hari ini WITA).
- Jalan uji dimulai dengan `/uji` di Telegram, atau OTOMATIS saat `wa_ai_settings.knowledge_override` berubah (jeda minimal 60 menit antar jalan otomatis).
  SQL manual: `select wa_ai_eval_start('<clinic_id>', 'manual')`.
- Penyapu (cron `wa-ai-sweep`, tiap menit) mengerjakan 6 soal per menit di mode simulasi (tanpa menulis apa pun ke pasien/booking), menilai hasilnya
  (handoff/silent dinilai pasti, reply/booking dinilai Claude), lalu mengirim laporan ke Telegram: skor, perbandingan dengan jalan sebelumnya, soal yang MEMBURUK/MEMBAIK dan yang masih salah.
- Hasil: `wa_ai_eval_runs` dan `wa_ai_eval_results` (draf, tindakan, verdict). Selisih kecil bisa karena variasi jawaban AI.

### Membandingkan dua model
`scripts/compare-wa-models.mjs --models <haiku A>,<haiku B>` menjalankan soal uji pada dua model lewat aksi `model_compare` (simulasi murni). Hanya model
Haiku yang diterima; jangan menjalankan uji dengan model lain (biaya API).

### Uji ulang chat lama (`uji_ulang`)
Aksi `{ uji_ulang: true, log_ids: [maks 4] }` dengan header `x-cron-token` menjawab ulang chat nyata dari `wa_ai_logs` sesuai waktu aslinya. Simulasi murni:
tidak menulis booking, tidak mengirim WA atau Telegram. Hasil: balasan, serah-terima dan alasannya, tindakan, token, dan hasil yang dulu.

### Uji ulang booking nyata (replay log)
`scripts/replay-wa-booking-logs.mjs` mengambil N booking AI terakhir dari `wa_ai_logs` (mode live, outcome replied, ada `create_booking`), menyusun ulang
percakapannya persis seperti produksi (20 pesan sampai pesan pasien itu, waktu "sekarang" = waktu pesan asli), lalu meminta model uji menjawab ulang lewat
aksi `replay_logs` di `wa-ai-reply` (simulasi murni: tidak menulis booking, tidak mengirim WA). Keputusan model uji (terapis, tanggal+jam, pasien/nama tamu)
dibandingkan dengan yang dulu dipilih model produksi.
```
SUPABASE_URL=https://<proyek>.supabase.co SUPABASE_SERVICE_ROLE_KEY=<kunci> \
  node scripts/replay-wa-booking-logs.mjs --total 100 --out laporan.md
```
- Jadwal kosong masa lalu sudah tidak ada, jadi pada replay tiap terapis dianggap kosong 08:00-20:00 (+ slot yang dulu dipilih). Yang diuji hanya PEMAHAMAN
  model; pengaman slot/pasien di kode produksi tidak berubah.
- Hanya model Haiku; tidak ada model kontrol kecuali `--control-model` diisi model Haiku lain.
- "Hanya terapis beda" dihitung terpisah (pasien yang tidak menyebut terapis memang boleh dipilihkan siapa saja). Kode keluar 1 bila ada beda di hal penting.
- Replay menyembunyikan data yang baru ada SESUDAH pesan asli: booking yang dibuat setelahnya dan pasien yang didaftarkan setelahnya (dulu masih tamu).
- Hasil 67 booking (5 Des 2026, sebelum pengaman): Haiku 0 salah jam/tanggal, tetapi ~22% tidak menyelesaikan booking (diam, bertanya ulang, atau handoff).

### Pengaman untuk Haiku (`_shared/wa_pengaman.ts`, 26 Des 2026)
Semua berupa pemeriksaan kode, bukan tambahan prompt. Uji: `node --experimental-strip-types scripts/test-wa-pengaman.ts`.
1. **Serah-terima ditahan sekali** (`tahanSerahTerima`): bila AI memanggil `handoff_to_admin` untuk urusan jadwal/tarif/info klinik dengan alasan "belum jelas",
   "belum terdaftar", dan sejenisnya, alat menolak satu kali dan meminta AI menjawab atau bertanya satu hal. Bila tetap diserahkan, serah-terima jalan.
   Komplain, medis, home care, terlambat, bukti bayar, dan bagian admin lain langsung diserahkan seperti biasa.
2. **Tidak boleh diam** (`perluDijawab`): balasan kosong untuk pesan yang perlu dijawab diulang di giliran yang sama. Penutup ("ok makasih") tetap boleh diam.
3. **Balasan diperiksa sebelum dikirim** (`periksaBalasan`): mengaku sudah booking/batal/pindah tanpa alatnya, jam atau harga yang tidak ada di data, hari yang tidak cocok dengan tanggalnya, menanyakan nama yang
   sudah ada, "saya cekkan dulu" tanpa kelanjutan, dan balasan yang berulang. AI diminta memperbaiki sekali; bila klaim/jam/harga masih salah, diserahkan ke admin.
   Booking juga ditahan sekali bila pasien baru bertanya "jam 19 bisakah?" (`masihBertanya`): dijawab "masih ada, berkenan kami jadwalkan?" dulu.
4. **Ulang dari awal** (`jawabAgen`): hasil kosong diulang di Haiku dengan usaha berpikir `high`. Masih gagal = diserahkan ke admin beserta alasannya, tidak pernah hilang diam-diam.
5. **Gangguan API** (`denganUlang`): 429, 5xx, dan timeout dicoba lagi dengan jeda.
6. **Sesi yang sudah lewat** (`_shared/wa_sesi.ts`): status jadwal tetap `confirmed` setelah terapi, jadi keadaan dihitung dari jam jadwal + durasi dan `daily_recaps.start_time/end_time`
   (belum mulai, berlangsung, selesai, atau lewat tanpa catatan datang). Model menerimanya sebagai `keadaan_sekarang` di tiap jadwal. Balasan yang menyebut sesi lewat seolah masih akan datang
   ("sampai ketemu nanti jam 15.00") ditulis ulang sekali; bila masih salah, hanya bagian itu yang dibuang supaya pasien tetap dibalas. Jam hari lain, jadwal berikutnya, pasien yang terlambat,
   dan penjadwalan ulang tidak ditahan. Uji: `node --experimental-strip-types scripts/test-wa-sesi.ts`.
   PDF laporan terapi dan kwitansi tidak ada di inbox maupun riwayat Watzap, jadi `dokumenOtomatis` memasukkannya ke transkrip sebagai "Klinik (dokumen otomatis)".
   Uji tanpa mengirim: `uji_ulang` dengan `simulasi: { waktu, pesan, jadwal_lain, tanpa_rekap }`.

Aturan prompt "ragu = diam" (22 Nov) diganti: satu hal yang belum jelas ditanyakan satu kali dengan kalimat pendek; diam/serah-terima hanya untuk bagian admin.

### Peringatan Telegram "booking mungkin belum selesai" (`WA_AI_BOOKING_ALERT=1`)
Pelengkap untuk model murah: bagi owner tahu percakapan jadwal yang tidak berujung booking. Aktif hanya bila secret `WA_AI_BOOKING_ALERT` = `1` atau `2` dan mode `live`. Pengiriman ke Telegram sendiri gratis (bukan kredit Claude).
Setelah AI selesai pada giliran itu, pesan Telegram dikirim bila percakapan bersifat jadwal (bukan FAQ), tidak ada booking/pembatalan pada giliran itu, dan:
- AI menyerahkan ke admin (kecuali home care), atau
- aturan teks (GRATIS, tanpa API Claude) menilai pasien tampak sudah memberi keterangan cukup: klinik sudah meminta nama, pasien sudah membalas sesudahnya, dan ada jam yang disebut, tetapi AI tidak membooking.
  `WA_AI_BOOKING_ALERT=1` = hanya aturan teks (tanpa kredit); `=2` = aturan teks + satu panggilan Haiku kecil bila aturan tidak menangkap (sedikit kredit, lebih lengkap).
Pertanyaan wajar AI (nama/jam/terapis belum ada) tidak dilaporkan, jadi Telegram tidak banjir. Isi: nama dan nomor pasien, alasan, 6 baris terakhir percakapan, balasan AI.
Tujuan: grup khusus bila owner mengetik `/grup_followupbooking` di grup itu (route `booking_followup`), lalu `TELEGRAM_BOOKING_ALERT_CHAT_ID` bila diisi, lalu chat utama (`TELEGRAM_CHAT_ID`). Butuh `telegram-webhook` ter-deploy. Gagal kirim hanya dicatat di log; balasan ke pasien tidak terganggu.
Catatan: pesan yang diserahkan ke admin tidak otomatis ke Telegram tanpa saklar ini (selama ini hanya ditandai di inbox).

## Waiting list: peringatan slot kosong
Tiap menit penyapu mencocokkan waiting list berstatus `waiting` dengan slot kosong (tanggal, rentang jam/label, jenis kelamin terapis). Slot baru yang cocok dikirim
SEKALI ke grup Telegram Waiting List dengan format tetap (Pasien, Hari, Jam, Terapis, WA berupa link wa.me, catatan satu baris bila ada, daftar slot kosong); dicatat di `waiting_list_alerts` agar tidak berulang. Bila AI tidak sempat mengabari pasien lewat WA, pesan menulis alasannya dan admin menghubungi lewat link WA. Hanya aktif pukul 07.00-22.00 WITA.
Format notifikasi waiting list baru/diperbarui dibuat oleh trigger `notify_waiting_list_telegram` (migrasi `20261219130000_waiting_list_telegram_format.sql`).

### Aturan peringatan waiting list (diperbarui)
- Pasien menyebut tanggal tertentu: peringatan bila ada slot cocok di tanggal itu.
- Pasien tidak menyebut tanggal: peringatan hanya untuk slot cocok yang kosong HARI INI atau yang BARU kosong dalam 3 hari ke depan (pembatalan, reschedule, cuti dicabut). Slot baru kosong dideteksi dengan membandingkan snapshot slot (`wa_slot_snapshot`, `wa_slot_snapshot_dates`) antar penyapuan; tanggal yang baru pertama kali dilihat hanya dijadikan patokan tanpa peringatan.

### Pembatas tawaran WA waiting list
- Satu nomor = satu permintaan aktif: `add_to_waiting_list` memperbarui entri `waiting` terbaru, menutup (`cancelled`) duplikatnya, dan mempertahankan `party_size` / tanggal lama bila pasien tidak menyebutnya lagi.
- Entri yang baru dibuat/diperbarui < 30 menit tidak ditawari otomatis (slot cocok sudah diperiksa di chat); peringatan Telegram tetap jalan.
- Maks 1 tawaran WA per pasien per 6 jam dan 2 per 24 jam (dihitung dari pesan keluar "ada pasien yang cancel di jam" di percakapan, lintas entri).
- Jam pasti (`time_from == time_to`, mis. "bisanya jam 16.00") diberi toleransi +30 menit; 17:00 tidak ikut.
- Untuk `party_size` > 1 teks tawaran berbunyi "tersedia untuk N orang sekaligus (dengan Fisio A dan Fisio B)".

### Lampiran dilewati
`wa-watzap-webhook` hanya memberi tahu AI untuk pesan `text` dan `button`. Gambar, dokumen, voice note, stiker, lokasi, dll. tidak dibaca dan tidak dibalas AI (tidak ada draf Telegram); admin yang menangani. Pesan tetap tersimpan di inbox.

## Follow-up otomatis setelah pesan jadwal (`followupScan`, `_shared/wa_followup.ts`)
Pasien yang sudah diberi jadwal (pesan klinik terakhir berisi "jadwal"/"slot"/"tersedia"/jam seperti 10.00) tetapi belum membalas:
- Follow-up 1 sekitar **3 jam** setelah pesan jadwal, hanya saat jam buka (`business_hours`).
- Follow-up 2 **besok pukul 12.00 WITA**, hanya bila masih belum dibalas. Setelah itu berhenti.
- Pasien membalas, atau klinik mengirim pesan lain, membuat follow-up berhenti (status `stopped`).
- **Pasien tidak jadi.** Bila pesan pasien memuat penolakan/penundaan (`isDeclineReply` di `_shared/wa_followup.ts`: "ga jadi", "belum bisa melanjutkan", "nanti saja", "batal"), follow-up yang berjalan berhenti dengan catatan "pasien tidak jadi / menunda", dan balasan klinik sesudahnya tidak memulai follow-up baru. Pertanyaan biasa dan reschedule ("tidak bisa hari ini, besok saja") tidak dihitung sebagai penolakan. Begitu pasien mengirim pesan lain yang bukan penolakan, aturan ini tidak lagi menghalangi follow-up dari tawaran jadwal berikutnya.
- **Pengaman sebelum kirim:** bila nomor itu sudah punya jadwal yang dibuat sejak pesan pemicu (admin, AI, atau aplikasi; selain yang dibatalkan), follow-up berhenti dengan catatan "pasien sudah punya jadwal sejak pesan pemicu" (`sudahAdaJadwalSejak` di `wa-ai-reply`). Bila pengecekan database gagal, follow-up juga dihentikan, supaya tidak salah kirim.
- Konfirmasi jadwal yang sudah dibuat ("sudah kami jadwalkan ... 19.00") bukan pemicu, karena pasien sudah punya jadwal. Kasus 21 Des 2026: follow-up terkirim sebelum pasien sempat membalas "Sudah".
- Pesan pemicu harus berupa tawaran jadwal: memuat jam (mis. 10.00), atau kata "tersedia"/"slot"/"kosong". Kata "jadwal" saja tidak cukup, dan teks follow-up itu sendiri tidak pernah dijadikan pemicu. Balasan penutup setelah pasien menunda (mis. "kabari saja, kami bantu carikan jadwalnya") tidak memulai follow-up baru (kasus 21 Des 2026).
- Dilewati (status `skipped`) bila chat dijeda/diserahkan ke admin, nomor diabaikan, atau jalur dimatikan owner. Di dalam 24 jam sejak pesan pasien terakhir, teks bebas sesuai langkah (`FOLLOWUP_TEXTS`). Di luar itu, satu template Meta untuk langkah mana pun (Watzap saja; nama `FOLLOWUP_TEMPLATE_NAME` di `_shared/wa_followup.ts` = `follow_up_jadwal`, sudah APPROVED Meta, bahasa `id`; tidak memakai secret). Body template: `{{salam}} kak, kami mau menanyakan apakah jadwal konsultasi yang kami kirim sudah cocok? Kalau kakak masih ingin booking atau ada yang ingin ditanyakan soal keluhannya, kami siap bantu kapan saja ya.` dengan parameter bernama `salam` = Selamat pagi/siang/sore/malam (WITA: <11.00, <15.00, <18.00, selainnya malam). Bagian setelah sapaan harus sama persis dengan `FOLLOWUP_TEMPLATE_TAIL` di `_shared/wa_followup.ts`. Bila template belum diset atau jalurnya Bablast, follow-up dilewati (status `done`).
- Teks ada di `FOLLOWUP_TEXTS` (`_shared/wa_followup.ts`) dan dikirim lewat `sendText` sesuai jalur pesan terakhir (Watzap/Bablast).
- **Pasien lama** (nomor chat cocok dengan pasien yang sudah punya rekap selesai atau jadwal yang sudah lewat; cek `sapaanPasienLama` di `wa-ai-reply`) mendapat teks `followupTextReturning` di `_shared/wa_followup.ts`: sapaan = nickname dari database (sudah berawalan Pak/Bu/Kak/Mas/Mbak; fallback "Kak"), dan langkah 1 tidak lagi menanyakan "soal prosedur terapinya". Pasien baru tetap "Halo kak" dengan `FOLLOWUP_TEXTS`. Template Meta tidak berubah.
- Tabel `wa_schedule_followups` (satu baris per pesan jadwal), migrasi `20261220130000_wa_schedule_followup.sql`.
- **Mati secara default.** Nyalakan per klinik dengan `update wa_ai_settings set followup_enabled = true where clinic_id = '<clinic_id>';` (AI harus `enabled` dan `mode = 'live'`). Tidak ada tombol di aplikasi.
- Saat dinyalakan, hanya pesan jadwal yang berumur sekitar 3 jam yang didaftarkan; riwayat lama tidak dikirimi follow-up.
- Pesan jadwal yang berisi "booking" tanpa menyebut jadwal tidak dihitung. Konfirmasi booking yang menyebut "jadwal" bisa ikut terdaftar; bila itu mengganggu, persempit `isScheduleOffer`.
- Uji: `node --experimental-strip-types scripts/test-wa-followup.ts`.

## Follow-up kondisi -> ajakan review Google (khusus Kaffah)

Bila pesan klinik terakhir adalah follow-up kondisi pasca terapi dari admin (mis. "Bagaimana kondisi Anda saat ini setelah menjalani sesi fisioterapi...") dan pasien membalas positif ("Alhamdulillah sudah membaik"), AI membalas dengan teks ajakan review + link Google klinik (`https://g.co/kgs/kfaVhzG`), seperti yang biasa dikirim admin, dengan sapaan sesuai nickname pasien terdaftar (default "Kak" bila nomor belum terdaftar/ambigu). Penilaian positif/tidak memakai model cepat; balasan negatif, pertanyaan, atau minta jadwal tetap lewat alur biasa. Sapaan konsisten dalam satu pesan: nama lengkap (mis. "Mas Heldi") hanya di awal, lalu bentuk pendeknya yang sama (mis. "Mas") di kalimat berikutnya, tidak dicampur dengan "Kakak"/"Ka". Teks dibuat ringkas tanpa pengulangan (sapaan disebut sekali, satu permintaan review, satu link, lalu terima kasih), bernada berharap. Link hanya dikirim sekali per percakapan. Hanya aktif untuk klinik Kaffah (`KAFFAH_CLINIC_ID` di `wa-ai-reply/index.ts`).

### Status Google Review per pasien

Kolom `patients.google_review_status` (`link_sent` / `reviewed`). AI menandai `link_sent` setelah mengirim link; admin menandai `reviewed` lewat dialog pasien ("Google Review") atau massal lewat tombol "Tandai Sudah Review Google" di daftar pasien (tempel nomor HP / nama; untuk pasien lama). AI tidak mengirim link bila ada pasien di nomor itu berstatus `reviewed`, atau `link_sent` dalam 90 hari terakhir. Klik link di halaman feedback bukan bukti review, jadi tidak dipakai.

## Balasan admin dari HP/dasbor (nomor resmi/WABA) & pengaman balasan kosong
- Webhook nomor resmi hanya mengirim pesan MASUK (`incoming_chat`); balasan admin dari HP/dasbor tidak pernah masuk `wa_inbox_messages`.
  Sebelum memproses pesan, `wa-ai-reply` menyalin balasan admin 48 jam terakhir dari riwayat Watzap ke inbox (`wa_message_id` = `wz-<id>`,
  `channel = waba`, tanpa duplikat), sehingga riwayat percakapan AI, cek "admin sudah membalas", dan inbox aplikasi lengkap.
- Konfirmasi booking/reschedule otomatis SENGAJA dihitung sebagai balasan klinik. Data 12-25 Des 2026: 11 dari 12 pesan yang dilewati karena ada booking di sela itu
  memang sudah terjawab oleh konfirmasinya ("jam 7 aja kak" lalu dibooking); mengabaikannya membuat AI membalas dobel.
- Balasan kosong model untuk pesan yang jelas butuh tanggapan (ada tanda tanya, keluhan/bagian tubuh, jadwal/booking/harga/lokasi):
  AI diminta menyusun ulang SEKALI dengan arahan tegas (lanjutkan booking: tanya nama lengkap, lalu create_booking; aksi `retry_balasan_kosong` di log).
  Hanya bila masih kosong, pesan diserahkan ke admin (`handoff`, diam) dengan alasan berisi cuplikan pesan; tidak lagi dicatat `tidak_perlu_dibalas`.
- Log `tidak_perlu_dibalas` kini menyimpan cuplikan pesan di `error_message` untuk memudahkan penelusuran.
- Prompt: `[[KOSONG]]` hanya untuk penutup sederhana; kelanjutan booking (pasien menyebut keluhan setelah memilih jam/terapis) wajib dilanjutkan.

### Pencocokan nomor pasien
Pasien dicari lewat fungsi database `ai_patient_ids_by_phone` (abaikan tanda baca di `patients.phone`, mis. "0878-1907-2614"; 9 digit terakhir). Jangan memakai `.in("phone", variants)` untuk tabel `patients`.

### Tautan wa.me di notifikasi "AI tidak membalas"
Notifikasi Telegram handoff (`wa-ai-revision-notify`) yang memuat "Saran jawaban AI" kini menyertakan tautan `https://wa.me/<nomor>?text=<saran>`. Admin tinggal klik, WhatsApp terbuka dengan saran sudah terisi, lalu kirim manual. Tautan hanya muncul bila ada saran jawaban.

### Deteksi home care hanya 2 hari terakhir
`isHomecareChat` hanya memeriksa pesan 2 hari terakhir di transkrip. Sebelumnya satu kata "homecare" dari beberapa hari lalu membuat SEMUA pesan berikutnya
diserahkan ke admin (AI diam), walau pasien sudah datang ke klinik (kasus 12 Des 2026, "Iya boleh kak 15.30 aja" tidak dibalas). Deploy ulang `wa-ai-reply` agar berlaku.

## Relay terapis (titipan pasien & keluhan pasca terapi) — hanya Kaffah, jalur Watzap
- Alat `notify_therapist` (di `wa-ai-reply`) mengirim template Meta `titipan_pasien_ke_terapis` / `keluhan_pasien_pasca_terapi`
  (parameter bernama: nama_terapis, nama_pasien, jadwal|tanggal_terapi, isi_pesan|keluhan) ke `physiotherapists.phone`,
  mencatat ke `wa_therapist_relays`, dan mengirim ringkasan ke Telegram owner. Gagal = handoff ke admin.
- Saklar: `wa_ai_settings.therapist_relay_enabled` (bawaan MATI). Mode simulate/review hanya mencatat rencana aksi.
- Pengaman: chat dari nomor terapis (`physiotherapists.phone`) tidak pernah dijawab AI sebagai pasien (`isTherapistPhone`).
- Jawaban terapis (`handleTherapistMessage`, dipanggil dari `enqueue` untuk pesan dari nomor terapis): dicocokkan dengan satu keluhan
  `keluhan_pasca` berstatus `sent` (48 jam terakhir), diolah AI (aturan `RELAY_REWRITE_SYSTEM`: isi medis tidak diubah, hanya bahasa),
  LANGSUNG dikirim ke pasien lewat jalur chat pasien, dicatat `forwarded`, salinannya ke Telegram owner.
  Tidak diteruskan (status `escalated` + Telegram) bila: lebih dari satu keluhan terbuka, jawaban tidak jelas, hasil olahan bocor/kosong,
  jendela 24 jam pasien sudah lewat, atau kirim gagal. Balasan atas titipan tidak diteruskan ke pasien, hanya ke Telegram.
- Pengingat (`relayReminderScan`, ikut penyapu tiap menit): keluhan belum dibalas terapis >3 jam, hanya saat jam buka (`business_hours`),
  sekali per keluhan, lewat Telegram owner.

### Terapis minta pesan diteruskan ke pasien
Latar: 20 Des 2026 Fisio Annisa mengirim 3 link video + daftar latihan bahu ke nomor klinik, lalu "Tolong forward ke wa
mamahnya muhammad rafly". Sistem tidak paham; link pertama malah tercatat sebagai "balasan" titipan pasien lain.
- `parseForwardRequest` (`_shared/wa_therapist_forward.ts`) mengenali "forward/fwd/teruskan/terusin/sampaikan/kirim ... ke <nama>"
  dari nomor terapis, dicek di `handleTherapistMessage` SEBELUM pencocokan relay. Kata hubungan/sapaan (mamahnya, ibu, wa, ka) dibuang.
- Pasien dicari hanya di antara pasien terapis itu (jadwal 180 hari terakhir / mendatang), ejaan longgar (rafly = rafli),
  semua kata nama harus cocok. Tidak ketemu (untuk forward/teruskan) atau lebih dari satu → terapis diminta menulis nama lengkap.
- Isi = pesan teks terapis tepat sebelum permintaan (mundur sampai pesan klinik, jeda > 15 menit, > 90 menit, atau permintaan
  sebelumnya; stiker/"oke" dilewati), atau hanya pesan yang dikutip (Balas). Dikirim APA ADANYA (tidak diolah AI), didahului
  "Halo, berikut pesan dari Fisio X untuk <pasien> 🙏", lewat jalur chat terakhir pasien.
- Foto/video/file belum diteruskan otomatis; jendela 24 jam pasien tertutup atau gagal kirim → terapis dikabari dan admin
  diminta meneruskan manual lewat Telegram (`TELEGRAM_PESAN_TERAPIS_CHAT_ID`). Belum ada template Meta untuk pesan terapis → pasien.
- Setelah terkirim: terapis menerima "✅ Sudah diteruskan ke WA <pasien> (nomor …1234): N pesan", salinan ke Telegram.
- Saklar: `therapist_relay_enabled`; mode selain `live` hanya rencana di Telegram. Log & anti-dobel: tabel `wa_therapist_forwards`
  (unik per pesan permintaan, migrasi `20261220210000_wa_therapist_forwards.sql`). Uji: `node --experimental-strip-types scripts/test-wa-therapist-forward.ts`.

### Nada balasan untuk laporan kemajuan pasien (aturan prompt `LAPORAN KEMAJUAN & TAWARAN KONTROL`)
- Pasien yang hanya melapor kondisinya membaik: balasan singkat dan hangat, tanpa tanya jadwal, tanpa ajakan kontrol/booking.
- Keluhan pasca terapi: diteruskan ke terapis lewat relay, lalu tawaran kontrol diberikan sekali sebagai pilihan.
- Pertanyaan aktivitas (lari, angkat beban, dll.): tidak diberi progres, diarahkan ke penilaian terapis.
- Gaya tidak hard selling; tanda bahaya mengikuti aturan red flag.

## Handover ke admin (per klinik)

Diatur di tab AI, bagian "Handover ke admin". Kolom di `wa_ai_settings` (migrasi `20261217240000_ai_handover_config.sql`):

- `handover_mode`: `silent` (default, perilaku lama) atau `phrase`.
  - `silent`: AI tidak membalas pasien; chat ditandai `ai_handoff` dan admin mengambil alih.
  - `phrase`: AI mengirim `handover_phrase` (atau kalimat standar bila kosong) ke pasien, lalu chat ditandai `ai_handoff` untuk admin.
- `handover_triggers`: pemicu preset yang diaktifkan atau dimatikan (`{"komplain": false}`). Kunci yang tidak ada dianggap aktif. Pemicu "Keadaan darurat" selalu aktif.
- `handover_custom`: pemicu tambahan bebas dari klinik, satu per baris. Ikut masuk ke aturan handoff di prompt.

Daftar preset ada di dua tempat yang harus sama kuncinya: `HANDOVER_PRESETS` di `supabase/functions/wa-ai-reply/index.ts` dan `HANDOVER_PRESET_OPTIONS` di `src/components/owner/AiHandoverEditor.jsx`.

## Home care: pengumpulan data (tahap 2, saklar `homecare_intake_enabled`)
- Saklar `wa_ai_settings.homecare_intake_enabled` (bawaan MATI, migrasi `20261220210000_homecare_requests.sql`). Bila mati, chat home care tetap diserahkan ke admin seperti sebelumnya.
- **Aturan 22 Des 2026 (kasus Selvinia):** agent TIDAK menjawab apakah home care bisa/tersedia dan TIDAK menjanjikan slot. Dibuat di `_shared/wa_homecare.ts` (diuji `scripts/test-wa-homecare.ts`):
  1. Bila hari itu ada baris klinik/admin yang menyatakan home care penuh (`homecareFullOnDay`), `homecareIntake` mengembalikan `null` → chat diserahkan diam ke admin, tanpa balasan. Pernyataan penuh berlaku sampai akhir hari (WITA), walau ada balasan agent keliru di riwayat.
  2. Bila belum penuh, prompt intake hanya meminta keluhan dan alamat lengkap ("akan dicek dulu jadwalnya"). Pagar kode `homecareClaimsAvailable` mengganti balasan yang masih menyatakan "bisa/tersedia" dengan `HOMECARE_SAFE_REPLY`.
  3. `HOMECARE_RE` juga mengenali "dirumah", "di rumah" (bukan "di rumah sakit"), dan "rmh", karena pasien sering menulis begitu.
- **Titipan ke terapis (23 Des 2026):** terapis penerima titipan/keluhan pasca terapi diambil dari jadwal pasien hari itu (WITA), atau jadwal aktif terdekat, lewat `scheduleTherapistFor` di `wa-ai-reply`; baru kemudian pilihan agent (bila terhubung dengan pasien), lalu terapis kunjungan terakhir. Pertanyaan klinis tetap ke terapis kunjungan terakhir. Aturan di `_shared/wa_relay_therapist.ts` (diuji `scripts/test-wa-relay-therapist.ts`). Kasus: Bu Yayuk, 23 Des 2026 13.57 WITA, titipan terkirim ke Annisa padahal jadwal 14.30 dipegang Alma; `patient_id` relay yang null kini diisi dari jadwal bila nama pasien tidak cocok.
- **Pasien mengabari terlambat (23 Des 2026):** bila pesan teks pasien memuat kata telat/terlambat/kesiangan/ketinggalan/molor (`_shared/wa_late.ts`, diuji `scripts/test-wa-late.ts`), AI TIDAK membalas. Chat diserahkan diam ke admin (`ai_handoff`), seperti lampiran. Kasus: Ibu Yayuk, 23 Des 2026 13.56 WITA.
- Bila nyala dan mode `live`, `homecareIntake` di `wa-ai-reply` menanyakan keluhan dan alamat (tanpa menjawab bisa/tidak; nama pengirim, nama pasien, dan hubungan TIDAK ditanyakan; dicatat bila disebut sendiri, nama pasien jatuh ke nama kontak WA). Data lengkap = keluhan + alamat; saat itu AI DIAM (tanpa terima kasih atau "data dicek", tanpa serah-terima; log `homecare_menunggu_persetujuan`), ringkasan ke Telegram, pasien dikabari lewat jadwal setelah owner setuju. Balasan harus nyambung dengan chat sebelumnya: tanggapi dulu pesan terakhir pasien, bila klinik sudah menjawab harga cukup ditegaskan singkat sesuai jawaban klinik (include semua = termasuk perjalanan), tanpa "dikonfirmasi nanti" dan tanpa biaya baru, lalu tanyakan data yang belum ada. Harga dan jam tidak disebut bila klinik belum menyebutnya.
- Intake dan balasan YA/tidak pasien atas jadwal home care berjalan di jalur live (`handleInbound`). Sampai 21 Des 2026 keduanya hanya dipanggil dari `reviewToTelegram`, padahal hanya aktif di mode live, sehingga chat home care selalu diserahkan ke admin walau saklar nyala. Serah-terima tetap DIAM (tidak ada pesan "diserahkan ke admin" ke pasien), sesuai permintaan owner. Bila klinik sudah menyebut harga di chat, intake tidak membantahnya dan tidak menambah rincian biaya baru.
- Data dicatat di `wa_homecare_requests` (tahap `collecting` lalu `waiting_approval`). Saat data lengkap, ringkasan dikirim sekali ke grup Telegram route `homecare` (`/grup_homecare`).
- Belum ada di tahap ini: tombol Setuju/Tidak setuju, pilihan terapis dan jam, template WA ke terapis dan pasien, serta pembuatan booking. Pada tahap ini tidak ada pesan ke terapis.

## Home care: tombol Telegram (tahap 3)
- Ringkasan permintaan di grup `homecare` punya tombol **Setuju** (`hc:y`) dan **Tidak setuju** (`hc:n`). Tombol diteruskan `telegram-webhook` (`forwardHomecare`) ke `wa-ai-reply` (`handleHomecareCallback`) dan hanya diterima dari owner.
- Setuju: status `approved`, lalu pilihan terapis (`hc:t:<uuid>`) dari `physiotherapists` dengan `homecare_eligible = true`.
- Pilih terapis: jam ditawarkan dari `homecare_times`, jam rekomendasi (`homecare_recommended`) diberi ⭐. Pilih jam (`hc:j:HHMM`) menyimpan `chosen_time`. Tombol "Pilih terapis lagi" (`hc:b`) mengulang pilihan terapis.
- Migrasi `20261220211000_homecare_therapists.sql` mengisi penanda awal dengan nama: Prasetyo (09:00, 15:30, rekomendasi 15:30) dan Alma/Nur Fadila (09:00, 10:00, 11:00, rekomendasi 10:00). Owner bisa mengubah kolomnya langsung di tabel.
- Belum ada di tahap ini: pesan WA ke terapis, pilihan hari dari terapis, pesan konfirmasi ke pasien, dan booking. Tidak ada pesan ke terapis atau pasien dari tombol.
- Setelah jam dipilih, owner memilih tipe waktu di Telegram: **Dalam jam kerja** (`hc:d`) atau **Luar jam kerja** (`hc:l`). Disimpan di `wa_homecare_requests.homecare_time_type` (migrasi `20261220212000_homecare_time_type.sql`). Tipe waktu ini menentukan langkah tarif saat booking home care dibuat (tahap 4).
- Tidak setuju (`hc:n`): permintaan berstatus `rejected`, pasien dikirimi pesan "home care belum bisa kami tangani untuk alamat tersebut", lalu chat diserahkan ke admin (`ai_handoff`). Diagnosa atau keluhan yang tidak disetujui owner juga ditangani dengan cara ini.
- Tidak setuju (`hc:n`) sekarang meminta alasan dulu: **Lokasi di luar jangkauan** (`hc:r1`) atau **Keluhan belum bisa ditangani** (`hc:r2`). Pesan ke pasien dipilih sesuai alasan (`HOMECARE_REJECT_DRAFT`), lalu chat diserahkan ke admin. Alasan disimpan di `wa_homecare_requests.reject_reason` (migrasi `20261220213000_homecare_reject_reason.sql`).

## Home care: terapis, konfirmasi pasien, booking (tahap 4)
- Setelah tipe waktu dipilih (`hc:d`/`hc:l`), AI mengirim permintaan ke terapis yang dipilih: template `homecare_cek_terapis` (parameter: nama_terapis, keluhan, alamat, jam). Stage menjadi `therapist_asked`.
- Teks biasa dipakai bila jendela 24 jam terbuka, template bila tertutup (`sendHomecareTo`). Berlaku untuk terapis dan pasien.
- Balasan terapis (dicek di `enqueue` sebelum relay biasa): AI membaca hari dan kesediaan, lalu stage menjadi `schedule_asked`. Pasien dikirimi konfirmasi: template `homecare_konfirmasi_jadwal` (hari, jam, terapis, biaya). Ringkasan ke Telegram. Jika tidak jelas, admin diberi tahu di Telegram.
- Balasan pasien (dicek sebelum aturan home care): YA membuat booking home care lewat `create_appointment_safe` (`p_is_homecare: true`), menyimpan `homecare_time_type`, lalu memanggil `process-booking-whatsapp-now` dengan `is_homecare: true`. Stage `booked`. Tidak ya/tidak: admin diberi tahu, chat diserahkan.
- Booking memakai data tamu (`p_guest_*`), tanpa `patient_id`. Belum ada penautan ke data pasien yang sudah terdaftar.
- Template `homecare_cek_terapis` dan `homecare_konfirmasi_jadwal` harus disetujui Meta dan parameternya sesuai nama di atas sebelum bisa dipakai.

## Home care: pasien lama
- Nomor yang sudah tercatat sebagai pasien (`patientIdsByPhone`) dikenali sebagai pasien lama. Permintaan ditautkan ke `patient_id`, dan ringkasan di Telegram diberi label "(pasien lama)" beserta `prev_info`: terapis sebelumnya dan jadwal home care terakhir.
- Tombol terapis menandai terapis sebelumnya dengan "⭐ ... (sebelumnya)". Owner tetap memilih terapis, jam, dan tipe waktu seperti pasien baru, lalu permintaan dikirim ke terapis. Booking memakai `p_patient_id` (bukan data tamu).
- Pasien lama yang riwayat terakhirnya home care dan menanyakan jadwal ("kapan bisa lanjut", dst.) tanpa menyebut "home care" juga masuk alur ini (`isReturningHomecareAsk`), hanya bila saklar `homecare_intake_enabled` nyala dan riwayat terakhir dalam 90 hari. Migrasi `20261220215000_homecare_returning_patient.sql`.
- Jawaban setuju pasien hanya dibaca bila pendek dan seluruhnya berisi kata setuju ("ya", "iya kak boleh", "berkenan", "silakan dijadwalkan"). Jawaban lain ("mau tanya dulu", usulan jam lain "bisa jam 3?") diserahkan ke admin, karena salah membaca berarti booking salah.
- Terapis menolak ("tidak bisa"): permintaan kembali ke tahap pilih terapis (stage `approved`, data terapis/jam/tipe waktu dikosongkan). Telegram mengirim pesan baru dengan tombol terapis lain (terapis yang menolak tidak ditampilkan), dan `telegram_message_id` dipindah ke pesan itu. Bila tidak ada terapis lain yang aktif, admin diberi tahu.
- Balasan terapis dibaca sebagai tiga hasil: `bisa` (dengan tanggal), `tidak`, atau `belum_jelas`.

- **Menanyakan jadwal (26 Des 2026, `homecareLamaMintaJadwal`):** pasien home care lama yang meminta jadwal lagi dibalas "kami bantu cekkan dulu jadwalnya ke terapisnya", tanpa jam,
  dan permintaannya langsung masuk jalur Telegram (tombol Setuju, stage `waiting_approval`): setelah Setuju pasien ditanya hari dan jam, owner memilih terapis, terapis ditanya lewat WA,
  lalu pasien dikonfirmasi. **Biaya tidak disebut** ke pasien yang sudah pernah home care (`pernahHomecare`), kecuali ia menanyakannya; di template `homecare_konfirmasi_jadwal`
  kolom biaya wajib diisi, jadi diisi "sama seperti sebelumnya". Pasien home care baru tetap diberi tahu biayanya.
  Keluhan dan alamat diambil dari chat atau data pasien, tidak ditanyakan ulang. Dikenali dari nomor terdaftar (kunjungan terakhir home care, 90 hari) atau, bila nomornya
  belum terdaftar, dari isi chat (`pasienHomecareLama`); nama yang cocok hanya ditulis sebagai petunjuk untuk owner, tidak ditautkan. Bila pencatatan atau Telegram gagal, pasien
  tetap dibalas dan chat ditandai untuk admin. Bila chat sebelumnya hanya bertanya soal home care, AI menanyakan dulu: di klinik atau di rumah (`tempatBelumJelas`).

## Home care: setelah owner Setuju (21 Des 2026)
Migrasi `20261221100000_homecare_patient_schedule.sql` (stage `schedule_requested`, kolom `patient_pref_text/day/time`).
1. Tombol **Setuju** (`hc:y`) tidak lagi langsung memilih terapis. AI mengirim WA ke pasien (`homecareApprovedText`): bisa dilayani, biaya Rp300.000 per sesi termasuk pemeriksaan, konsultasi, terapi, dan perjalanan (versi "seperti info sebelumnya" bila klinik sudah menyebut 300rb di chat), lalu menanyakan hari dan jam yang diinginkan. Stage `schedule_requested`. Gagal kirim (mis. lewat 24 jam) → owner dikabari di Telegram, stage tetap `waiting_approval`.
2. Jawaban pasien dibaca `alurHomecareBerjalan` (lihat bagian berikutnya). Hari/jam home care: AI diam ke pasien. Jelas → stage `approved`, pesan Telegram BARU berisi "🗓 Pasien ingin: ..." dan tombol terapis (`telegram_message_id` pindah ke pesan itu). Tidak jelas → hanya dikabarkan ke grup.
3. Pilih terapis → pilih jam: jam permintaan pasien ditambahkan dan ditandai 🙋. Lalu tipe waktu, lalu WA ke terapis (hari permintaan pasien ikut di parameter `jam` template `homecare_cek_terapis`). Selanjutnya sama: terapis bisa → konfirmasi ke pasien → YA → booking.

## Home care: pasien menulis hal lain selagi permintaannya berjalan (26 Des 2026)
Kasus: sesudah disetujui, pasien menulis tiga pesan ("kalau kami yang datang ke klinik", "ada daftar biayanya", "biayanya"). Hanya pesan terakhir yang dibaca,
tidak ada hari/jam, jadi AI diam. Sekarang `alurHomecareBerjalan` (`wa-ai-reply`) membaca SEMUA pesan sejak balasan klinik terakhir (`pesanBelumDibalas`) dan
aturan arahnya ada di `_shared/wa_homecare_alih.ts` (diuji `scripts/test-wa-homecare-alih.ts`):
- **klinik**: pasien bertanya atau pindah ke terapi di klinik. Agent biasa yang menjawab (biaya, jadwal, booking klinik). Permintaan home care ditutup: stage `cancelled`,
  kolom `error` = `pindah_klinik:<tahap asal>`, tombol Telegramnya dilepas, dan grup home care dikabari. Sesudah itu "besok jam 4" berarti jadwal klinik, juga bila jawaban
  di antaranya ditulis admin (`tempatTerakhir`). Bila pasien meminta home care lagi dalam 7 hari, permintaan yang sama dibuka lagi tanpa persetujuan ulang bila tadinya sudah disetujui.
- **jadwal**: hari/jam home care tetap ke Telegram, AI diam. Pertanyaan yang ikut ditulis tampil sebagai "Pesan lengkapnya".
- **jawab**: pertanyaan lain dijawab agent, permintaan tetap berjalan. Selama itu alat jadwal dan booking klinik terkunci (`ctx.homecareBerjalan`). Sebelum owner Setuju, balasan yang
  menjanjikan home care ditahan; biaya home care yang belum pernah disebut klinik juga ditahan (`sebutBiayaHomecareBaru`). Yang tidak bisa dijawab dikabarkan ke grup.
- **diam**: penutup, menunda, dan urusan jadwal selagi menunggu: seperti sebelumnya.
- Tulisan pasien menang atas bacaan model. Model hanya boleh mengarahkan ke klinik bila kata klinik memang ada di pesan pasien atau pesan klinik terakhir, supaya jadwal home care tidak terbooking di klinik.
- Berlaku di semua tahap: `collecting` (hanya pindah ke klinik; sisanya intake), `waiting_approval`, `schedule_requested`, `approved`, `therapist_asked`, `schedule_asked`. Di `approved` dan `therapist_asked`
  pesan baru dulu membuat permintaan dobel; sekarang hanya dikabarkan ke grup. Permintaan yang tidak bergerak 14 hari tidak lagi menangkap pesan.
- Uji tanpa mengirim: `uji_ulang` dengan `simulasi.tahap_homecare` (stage, atau `pindah_klinik:<stage>`).

## Home care: pasien kembali beberapa hari kemudian, dan hari yang sudah disebut (26 Des 2026)
Kasus: keluhan sudah tercatat, pasien bilang "nanti saya kabari", lalu 57 jam kemudian menulis "klo bsok bisa datang k rumah?", "klo nda senin juga tidak masalah", dan alamatnya. Chatnya dilempar ke admin
tanpa kartu Telegram, karena obrolan home care hanya diingat 2 hari dan "k rumah" tidak dikenali.
- `HOMECARE_RE` mengenali "k rumah", "krumah", "k rmh", "krmh", "kermh", "dtg ke rumah", "home service". "Di rumah" yang disingkat ("drmh") hanya bersama terapi/fisio/pijat/visit, karena pasien klinik sering menulisnya untuk hal lain.
- Permintaan `collecting` / `waiting_approval` berlaku 14 hari dan dilanjutkan dengan data yang sudah tercatat. Sesudah 2 hari (`sudahJeda`), pesan yang tidak menyebut home care dibaca model dulu dan hanya dilanjutkan bila jelas soal
  kunjungan ke rumah DAN pesannya menyebut home care atau alamat (`lanjutkanPermintaan`); untuk hari/jam saja, agent biasa menanyakan "di klinik atau di rumah?". Sapaan, pertanyaan umum, pindah ke klinik, dan nomor yang sejak itu punya jadwal klinik (`keKlinikSejak`) tetap dilayani agent biasa. Lebih dari 14 hari: permintaan baru.
- Saat keluhan dan alamat lengkap, hari/jam yang sudah disebut pasien dibaca sekali (`bacaJadwalDiminta`, aturan di `_shared/wa_homecare_jadwal.ts`) dan tampil di kartu sebagai "Permintaan pasien" dengan tanggal, termasuk pilihan kedua.
  Sesudah Setuju pasien tidak ditanya hari lagi: pesannya "kami bantu cekkan dulu ke terapisnya", tahapnya langsung `approved`, dan kartu yang sama menampilkan pilihan terapis. Hari yang sudah lewat saat Setuju ditekan ditanyakan seperti biasa.
- Selagi menunggu Setuju, kartu dikirim ulang bila pasien menyebut hari/jam baru atau menulis lagi setelah lebih dari sehari; kartu lama dilepas tombolnya.
- Admin sudah menolak kunjungannya dari HP (`penolakanKlinik`, mis. "belum bisa kami jangkau"): kartunya menampilkan kalimat itu dengan tombol "Tetap setuju" dan "Tutup tanpa pesan". Dicek saat kartu dibuat DAN saat Setuju / Tidak setuju
  ditekan, supaya pesan otomatis tidak bertentangan dengan jawaban admin. `{ homecare_tutup: "<id>" }` (token cron) menutup kartu tanpa pesan.
- Manual: `{ homecare_lanjutkan: "<id permintaan>", kirim?: true }` dengan token cron menaruh kartu untuk permintaan `collecting` yang datanya sudah lengkap di chat. Tanpa `kirim` hanya memperlihatkan isinya. Pasien tidak pernah dikirimi pesan.
- Uji: `scripts/test-wa-homecare-jadwal.ts`; `uji_ulang` dengan `simulasi.tahap_homecare = "collecting"` dan `simulasi.data_homecare`.

## Follow-up jadwal: pemicu dan pengaman (23 Des 2026)
- Pemicu (`isScheduleOffer` di `_shared/wa_followup.ts`) hanya pesan yang benar-benar menawarkan slot: daftar dua jam atau lebih, kata slot/tersedia/masih kosong, atau satu jam yang ditanyakan. Pesan keterlambatan ("sedikit terlambat dari jadwal jam 12.00") dan jam tutup tidak lagi memicu. Janji "bila ada jadwal kosong" tanpa jam juga tidak.
- Kasus: follow-up "apakah jadwal terapi yang kami kirim tadi sudah cocok?" terkirim ke Ibu Leni/Ibu Hafsah 23 Des 14.41 WITA, padahal pasien sudah booking, hadir, dan dikirimi kwitansi.
- Pengaman tambahan (`sudahJadwalAtauKwitansiHariIni` di `wa-ai-reply`): follow-up berhenti bila pasien sudah punya jadwal pada hari WITA itu (sebelum pemicu sekalipun), atau sudah ada kwitansi `invoice_wa_sends` untuk nomornya hari itu. Kwitansi dikirim Watzap otomatis dan tidak tercatat di `wa_inbox_messages`, jadi pengecekan "klinik mengirim pesan lain" tidak melihatnya.
- Uji: `scripts/test-wa-followup.ts` (14 uji).

## Jadwal tahan (hold) atas nama pasien (23 Des 2026)
Dibuat untuk kasus admin memblokir slot sebelum pasien setuju (mis. reschedule ke 24 Des 15.00): sebelumnya blokir berupa booking biasa dengan nama tamu, sehingga AI menganggap slot itu penuh dan pasien yang sudah setuju tidak bisa dikonversi.
- Tabel `slot_holds` (migrasi `20261223120000_slot_holds.sql`): status `active` / `converted` / `released`, `expires_at` = 24 jam sejak dibuat atau jam jadwal, mana yang lebih dulu. Pasien lama lewat `patient_id`; pasien baru cukup `patient_name` dan `patient_phone`.
- Hold memblokir slot di `get_available_slots_with_status_by_date` (status `terisi`) dan di `check_slot_availability`, jadi AI dan admin tidak bisa membooking slot itu. Hold TIDAK membuat appointment, sehingga tidak memicu pesan WA apa pun.
- Dibuat dan dilepas lewat RPC `slot_hold_create` dan `slot_hold_release`, hanya untuk admin/owner. Tombol ada di kalender admin: klik slot kosong, lalu "Tahan jadwal ini (tanpa booking)" (`src/components/admin/booking/SlotHoldForm.jsx`). Di form itu juga bisa melihat dan melepas hold hari itu.
- Durasi (`p_until_reply`, pilihan admin saat membuat hold): `false` = 24 jam atau jam jadwal (`hold_mode = 'timed'`); `true` = sampai pasien membalas (`hold_mode = 'until_reply'`, berlaku sampai jam jadwal). Pasien setuju: `confirm_slot_hold`. Pasien menolak: `release_slot_hold` (melepas hold, jadwalnya bisa ditawarkan lagi). Selama belum membalas, hold tetap ditahan.
- Saat pasien setuju, AI memanggil tool `confirm_slot_hold` (hanya untuk hold yang nomornya cocok dengan chat, `_shared/wa_slot_hold.ts`). `slot_hold_convert` menandai hold `converted` lalu membuat booking (`create_appointment_safe`) atau memindahkan jadwal lama (`reschedule_appointment_safe`), dalam satu transaksi. Konfirmasi ke pasien datang dari trigger booking yang sudah ada.
- Pasien lain (bukan pemilik tahanan) tidak ditawari slot tahanan, dan AI tidak boleh menyebut ada tahanan atau "dipesan orang lain"; cukup tawarkan jam lain yang tersedia. Pemilik tahanan ditawari jadwal tahannya lewat konteks JADWAL TAHAN.
- Nomor keluarga: form hold punya kolom "No. WA lain (opsional)" (`extra_phones`). Chat dari nomor utama atau nomor itu sama-sama dikenali sebagai pemilik hold. Pengaturannya langsung di form hold, tidak lewat data pasien.
- Uji: `scripts/test-wa-slot-hold.ts`.

## Pasien tidak bisa hadir, tanpa jadwal pengganti (kasus Reyna, 24 Des 2026)
Kasus: pasien chat 07.55 "untuk physio reyna hari ini blm bisa krn ... gak ada yg ngantar", tanpa menyebut hari atau jam pengganti. Sebelumnya AI membalas "kami tahan dulu", sementara jadwal tetap terbooking.

Alurnya:
1. Pasien bilang tidak bisa hadir tanpa hari atau jam pengganti. AI memanggil `cancel_booking` dengan reason diawali tag `[pasien tidak bisa hadir; jadwal pengganti belum ditentukan]`. Di database, jadwal itu tidak dihapus: statusnya `cancelled` dan kolom `appointments.cancelled_for_reschedule_at` diisi (fungsi `cancel_appointment_pending_reschedule`). AI lalu menanyakan hari dan jam pengganti.
2. Di daftar jadwal pasien (`get_my_appointments`), jadwal itu tetap muncul dengan status "dibatalkan sementara, menunggu jadwal pengganti".
3. Pasien memilih hari dan jam baru: AI memindahkan jadwal yang sama dengan `reschedule_booking` (`reschedule_appointment_safe`). Status menjadi `rescheduled`, kolom penanda dikosongkan, dan template reschedule terkirim ke pasien seperti reschedule biasa. AI tidak membuat booking baru.
4. Bila pasien tidak memberi jadwal pengganti, jadwal tetap `cancelled` dengan penanda, dan admin melihatnya di kalender.

Pengaman:
- Pembatalan dengan tag ditolak bila rekap harian jadwal itu sudah punya kwitansi, metode pembayaran, prabayar, atau invoice. Kasus itu diserahkan ke admin.
- Pembatalan dengan tag memicu efek trigger yang sama seperti pembatalan biasa: slot dibebaskan, notifikasi Telegram owner, rekap harian yang belum dibayar dihapus (`trg_appointment_update_recap`). Tidak ada WA otomatis ke pasien dari pembatalan.
- Trigger WA reschedule (`handle_reschedule_whatsapp`) sekarang juga mengirim template bila perubahan berasal dari jadwal yang dibatalkan sementara, ditandai `app.reschedule_from_pending`. Perubahan jadwal `cancelled` biasa tetap tidak mengirim WA.
- Kabar telat tetap diserahkan ke admin dan tidak pernah dianggap batal.
- Jalur `cancel_booking` tanpa tag belum diberi pengaman yang sama. Itu perilaku yang sudah ada sebelumnya.

Kode: `supabase/functions/_shared/wa_cancel_pending.ts` (deteksi), `wa-ai-reply/index.ts` (aturan prompt, tag, pemanggilan RPC, daftar jadwal), migrasi `supabase/migrations/20261224090000_pending_cancel_reschedule.sql`. Uji: `scripts/test-wa-cancel-pending.ts`.

## Jadwal penuh = "full booked" (24 Des 2026)
- Hari dianggap penuh bila semua terapis yang praktik hari itu sudah penuh (slot terisi). Terapis libur, izin, atau cuti tidak dihitung, dan satu terapis izin tidak membatalkan status penuh.
- `get_available_slots` memberi `full_dates` (penuh untuk semua terapis yang cocok) dan `full_by_gender` (penuh per laki-laki/perempuan). Data jadwal awal yang dimuat otomatis ikut membawa info ini, termasuk untuk hari ini walaupun hari lain masih kosong.
- Slot yang masih terlalu mepet, sudah lewat, atau terkunci tidak dihitung penuh. Alasannya masing-masing: `mepet`, `lewat`, `terkunci`.
- Jawaban untuk hari yang penuh: "sudah full booked", lalu tawarkan hari lain yang masih ada. Logika di `_shared/wa_full_booked.ts`, diuji `scripts/test-wa-full-booked.ts` (14 uji).

## Terapis cuti disebut "cuti" (25 Des 2026)
Aturan owner: bila pasien menanyakan terapis yang sedang cuti, agent bilang "sedang cuti", bukan "libur" atau "tidak tersedia".

| Catatan di `therapist_time_off` (seharian) | `reason` untuk agent | Jawaban ke pasien |
|---|---|---|
| `annual` | `cuti` | "sedang cuti" |
| `weekly_off`, tanggal merah, tukar jadwal Minggu | `libur` | "sedang libur" (libur klinik: kliniknya yang libur) |
| izin, sakit, event, training, lainnya, atau tanpa jadwal praktik | `tidak_praktik` | "belum ada jadwal dengan terapis itu", tanpa alasan |

- Izin dan sakit tidak pernah dikirim ke AI, jadi alasannya tidak bisa bocor ke pasien.
- Setelah menyebut cuti atau libur, agent menawarkan hari lain terapis itu atau terapis lain.
- Data jadwal awal yang dimuat otomatis ikut membawa daftar terapis yang cuti atau libur pada tanggal yang dimuat.
- Terapis cuti tetap tidak dihitung dalam "full booked". Logika di `_shared/wa_full_booked.ts` (`offLabelsForDate`).
