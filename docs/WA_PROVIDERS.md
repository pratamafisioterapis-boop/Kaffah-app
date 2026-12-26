# Peta provider WhatsApp Kaffah (Watzap & Bablast)

Dokumen ini adalah **titik awal** setiap kali ada perubahan yang menyangkut pengiriman
atau penerimaan WhatsApp. Baca dulu sebelum mengubah kode, supaya tahu jalur mana
yang dipengaruhi.

## Dua nomor WhatsApp resmi (WABA)

| | **Watzap** | **Bablast** |
|---|---|---|
| Nomor | **0812-3333-9435** (62 812 3333 9435) | **0852-4596-5745** (62 852 4596 5745) |
| Sebutan di kode/UI | "Watzap", "nomor resmi", `waba` | "Bablast", "nomor Kimmy", `bablast` |
| Peran utama | Jalur UTAMA: semua pesan otomatis (reminder, invoice, follow-up, feedback, ulang tahun, dokumen klinis) + inbox + AI | Jalur TAMBAHAN: pasien yang chat ke nomor ini dibalas AI / admin. Tidak dipakai untuk pesan otomatis terjadwal |
| API | `https://api.watzap.id/v1/...` | `https://api.bablast.id/waba/send` |
| Kredensial | Tabel `wa_settings` (`api_key`, `number_key`), diisi di Pengaturan → WhatsApp | Tabel `wa_settings.bablast_api_key` per klinik, diisi di Pengaturan → WhatsApp (kolom "Bablast API Key"). Secret `BABLAST_WABA_API_KEY` hanya cadangan untuk klinik Kaffah |
| Pesan masuk | Webhook `wa-watzap-webhook?token=...` (bungkus format Meta `data.root_value`) | Webhook yang SAMA (`wa-watzap-webhook`), dikenali dari field `sender_code` |
| Template WABA | Ya (`waba_send_message_template`) | Tidak dipakai dari kode ini |
| Balas bebas | Hanya dalam 24 jam sejak pasien terakhir chat | Sama; hanya teks (gambar/flyer dikirim sebagai judul + tautan) |

> Catatan: di beberapa migrasi Bablast disebut "nomor WA Web Kimmy", tetapi kode
> pengirimnya (`sendTextBablast`) memakai endpoint **WABA** Bablast. Anggap keduanya nomor resmi.
> Jangan menaruh API key di file ini atau di repo.

Satu percakapan pasien membawa penanda jalur: `wa_inbox_messages.channel`
(`'waba'` = Watzap, `'bablast'` = Bablast). Balasan AI **otomatis memakai jalur yang
sama dengan pesan masuk terakhir pasien**.

## Multi-klinik
Setiap klinik punya baris sendiri di `wa_settings` (kredensial WABA) dan `wa_ai_settings` (nama klinik, gaya, knowledge, jam). Aturan operasional yang masih khas Kaffah (jam 14.30 khusus satu keluhan, tarif 200rb, nama terapis, brosur, ajakan review Google) hanya aktif untuk `KAFFAH_CLINIC_ID` di `wa-ai-reply`.

## Mau ubah apa → buka file mana

### A. Pesan OTOMATIS ke pasien (selalu lewat Watzap)
| Fitur | Lokasi |
|---|---|
| Reminder terapi, konfirmasi booking, reschedule/cancel | SQL function di `supabase/migrations/` (`net.http_post` ke `api.watzap.id`), terbaru: `20261120100000_reminder_button_reply.sql`; edge `whatsapp-scheduler`, `send-whatsapp`, `process-booking-whatsapp-now` |
| Invoice / kwitansi PDF | `20261122220000_kaffah_invoice_template_fallback.sql` (+ `20261127100000_invoice_wa_verify_delivery.sql` untuk cek terkirim) |
| Dokumen klinis (resume medis, surat keterangan) | `20261122230000_kaffah_clinical_doc_delivery.sql`, `src/lib/clinicalDocWhatsApp.js` |
| PDF Laporan Terapi dari Daily Recaps | `20261226250000_laporan_pdf_daily_recap.sql` (rel yang sama dengan dokumen klinis; saklar template `wa_settings.laporan_template_aktif`), `src/lib/laporanTerapi/kirim.js`, `src/components/admin/KirimLaporanDialog.jsx` |
| Feedback pasca-terapi | `20261125160000_kaffah_feedback_wa_auto.sql` |
| Follow-up manual dari admin (tombol kirim) | `src/lib/whatsappFollowUpService.js` (`sendViaWatzap`) |
| Isi/teks template pesan | UI Pengaturan → WhatsApp → Template (`WhatsAppMessagePreview.jsx`, `src/components/whatsapp/`) |
| Jadwal & jam kirim | `WhatsAppScheduleConfig.jsx` |

Aturan penting: di luar 24 jam hanya **template WABA** yang boleh; di dalam 24 jam
boleh teks/file bebas. Banyak SQL function bercabang berdasarkan jendela 24 jam ini.

### B. Pesan MASUK & inbox
- `supabase/functions/wa-watzap-webhook/index.ts` — satu pintu untuk Watzap DAN Bablast.
  - Watzap: payload `data.root_value` (format Meta). Bablast: payload ber-`sender_code`
    (`fromBablast()`), event `incoming_message` / `outgoing_message` / status.
  - Bablast hanya meneruskan status pesan keluar tanpa isi untuk balasan admin dari HP
    (dicatat sebagai "balasan admin dari HP/dashboard Bablast").
  - Kartu kontak ("share kontak") dari pasien: Watzap `type: "contacts"` (format Meta), Bablast
    `message_type: "contacts"` dengan isi di `metadata.message.contacts` (cadangan `metadata.contacts`).
    Keduanya disimpan sebagai `msg_type = 'contacts'` dengan teks `👤 Kontak dibagikan: Nama, 08…` (satu baris
    per kontak, `_shared/wa_contact.ts`) dan diteruskan ke wa-ai-reply seperti teks. Pesan Bablast jenis lain
    (gambar, suara, dokumen) masih dilewati webhook.
- `supabase/functions/watzap-webhook/` — webhook lama (status pesan), jangan dihapus tanpa cek.
- `supabase/functions/_shared/inbox.ts`, tabel `wa_inbox_conversations`, `wa_inbox_messages`
  (kolom `channel`), `wa_watzap_raw` (payload mentah, berguna untuk debug), `wa_watzap_config` (token webhook).
- Balas manual dari aplikasi: `supabase/functions/wa-inbox-send/` — kedua nomor. Menerima `{conversation_id, channel, body}`, mengirim lewat
  nomor tempat pasien menghubungi (Watzap `waba_send_message` atau Bablast `/waba/send` dengan `wa_settings.bablast_api_key` klinik), dan menghitung
  jendela 24 jam PER NOMOR (pesan masuk terakhir pada `channel` yang sama). Dipakai halaman Inbox WhatsApp dan Lead Belum Booking.
  `wa-watzap-send` (hanya Watzap, jendela per percakapan) tidak lagi dipakai UI baru.
- UI: `src/components/admin/WaInboxPage.jsx` (`/admin/inbox`, `/owner/inbox`, hanya Kaffah) membaca RPC `wa_inbox_threads`
  (thread per percakapan+nomor) dan `wa_inbox_messages` (realtime). `WaLeadsPage.jsx` (`/lead-booking`) memakai RPC
  `wa_leads_belum_booking` + tabel `wa_lead_touches`.
- Nama chat bisa diubah admin: kolom `wa_inbox_conversations.custom_name` (kosong = nama otomatis); RPC `wa_inbox_threads`
  mengembalikan `display_name` (custom_name > nama pasien > nama kontak > nomor). Di host `inbox.clinara.id`,
  Pasien terdaftar dicocokkan lewat nomor (`wa_digits9`) dan tampil dengan sapaan (fungsi `wa_patient_display`: sapaan klinik dari `patients.nickname` — Pak/Bapak/Ibu/Mas/Mba/Ka/An. —, bila kosong ditebak dari `gender` + umur: perempuan ≥35 th Ibu, laki-laki ≥40 th Bapak, anak <13 th Adik, selain itu Mbak/Mas); yang tidak terdaftar diberi tanda "Pasien baru". `wa_inbox_threads` juga mengembalikan `lead_status` (followup/belum_booking dari `wa_leads_belum_booking`) untuk quick action di atas daftar.
  Grup keluarga yang dibaca agent untuk nomor pengirim hanya grup berjenis keluarga (`family_groups.kind`); pasien baru dari chat WA bisa otomatis masuk grup lewat trigger `trg_family_auto_link` bila aturannya dinyalakan di menu Keluarga Pasien (detail: `docs/WA_AI_ASSISTANT.md`).
  Nomor staf (`physiotherapists.phone` → tag "Terapis"; `users.phone` role admin/owner → "Admin"/"Owner") ditandai lewat kolom `staff_role`/`staff_name` (helper `wa_staff_phones`; sumber ketiga: tabel `wa_staff_contacts` untuk staf tanpa akun/data terapis — tambah baris `(clinic_id, phone, name, role)` untuk menandai nomor lain), tidak diberi tag Pasien baru/lead. Nomor staf otomatis disinkronkan ke `wa_ai_settings.ignored_phones` (trigger di `physiotherapists` & `users`) sehingga AI tidak membalas dan tidak muncul sebagai lead.
  Pesan otomatis (template pengingat, kwitansi, dokumen; 30 hari) ikut menentukan urutan & preview daftar `wa_inbox_threads` untuk jalur Watzap, dan trigger `wa_auto_conv` membuat `wa_inbox_conversations` bila nomor penerima belum punya percakapan (pasien yang belum pernah membalas). Balasan admin dari HP/dasbor Watzap disalin `wa-ai-reply` (`backfillAdminMessages`, wa_message_id `wz-<id>`) dan diberi `origin='admin_device'` (juga lewat trigger `wa_inbox_mark_wz_admin`).
  Edge `wa-watzap-pull` (JWT staf; dipanggil UI saat chat Watzap dibuka & tiap 20 dtk) juga menyalin balasan admin dari riwayat Watzap tanpa menunggu AI; pesan sistem (kuesioner/konfirmasi jadwal/kwitansi/pengingat) disaring. Deploy lewat workflow `deploy-wa-functions` (`functions=wa-watzap-pull`).
  Sinkron UI: realtime `wa_inbox_messages`/`wa_inbox_conversations` (debounce) + refresh saat aplikasi dibuka lagi (visibilitychange/focus/online/pageshow) + saat realtime tersambung ulang + polling cadangan 12 dtk (pesan otomatis tidak memicu realtime). Pesan yang diketik admin dari HP/dashboard Watzap tidak punya webhook, jadi tidak muncul otomatis (lihat bagian Watzap). Warna avatar inbox: terapis biru, admin/owner ungu, pasien lama hijau, pasien baru oranye.
  `DashboardLayout` memakai kerangka minimal (tanpa sidebar/topbar/tombol +) dan inbox tampil layar penuh bergaya chat + glassmorphism.
- Pesan otomatis/template Watzap (pengingat, konfirmasi booking, ulang tahun, paket, reward) TIDAK ditulis ke `wa_inbox_messages` (supaya `wa-ai-reply` tidak mengira admin sudah membalas); inbox menampilkannya dari `follow_up_queue` lewat RPC `wa_inbox_automated_messages` (hanya di thread Watzap). RPC yang sama juga memuat kwitansi (`invoice_wa_sends`, dengan status centang dari `delivery_status`) dan dokumen klinis (`clinical_doc_deliveries`). Teks PDF-nya tidak disimpan, jadi tampil sebagai "📄 Kwitansi terapi (PDF)".
- Status terkirim/dibaca: `supabase/functions/wa-watzap-status/` (Watzap tanpa callback: inbox menariknya berkala saat chat terbuka). Bablast: event `message_delivered`/`message_read` di `wa-watzap-webhook` memajukan status; status untuk pesan yang tak dikenal (diketik admin dari HP/dashboard Bablast) dicatat sebagai balasan keluar berisi placeholder. Centang di inbox: 1 = pending/terkirim, 2 abu = sampai, 2 biru = dibaca.

### C. Asisten AI balasan WhatsApp
Lihat `docs/WA_AI_ASSISTANT.md` (alur lengkap) dan `docs/AI_KNOWLEDGE_KAFFAH.md` (isi pengetahuan).
- Logika & pengiriman: `supabase/functions/wa-ai-reply/index.ts`
  - Pasien mengabari terlambat (23 Des 2026): AI diam, serah-terima ke admin. Aturan di `supabase/functions/_shared/wa_late.ts`.
  - Jadwal tahan (23 Des 2026): admin menahan slot atas nama pasien lewat RPC `slot_hold_create`; saat pasien setuju AI memanggil `confirm_slot_hold`. Aturan di `_shared/wa_slot_hold.ts`, migrasi `20261223120000_slot_holds.sql`.
  - Home care (22 Des 2026): AI tidak menjawab bisa/tersedia dan tidak menjanjikan slot; hanya menanyakan keluhan dan alamat, lalu menyerahkan ke admin. Bila admin sudah menyatakan penuh hari itu, chat diserahkan diam. Aturan di `supabase/functions/_shared/wa_homecare.ts`, detail di `docs/WA_AI_ASSISTANT.md`.
  - `sendText()` → memilih jalur; `sendTextBablast()` → Bablast; sisanya Watzap `waba_send_message`.
  - `sendImage()` → Watzap `waba_send_image_url`; Bablast hanya teks + tautan.
  - Pemilihan jalur ada di fungsi yang membaca `last.channel` (cari `"jalur AI dimatikan"`).
  - Booking/pindah jadwal oleh AI di chat **Bablast**: template konfirmasi resmi tetap terkirim lewat Watzap (nomor lain, thread lain), jadi AI juga
    mengirim konfirmasi singkat di chat Bablast beserta nomor asal konfirmasi resmi (`bablastConfirmText` + `bablastBookingNote` di `_shared/wa_ai_logic.ts`,
    nomor dari `ig_accounts.wa_contact` atau `clinics.phone`). Di chat Watzap AI tetap diam karena konfirmasi sistem muncul di thread yang sama.
- Follow-up otomatis setelah pesan jadwal yang belum dibalas (3 jam, lalu besok 12.00 WITA; lewat jalur pesan terakhir, hanya dalam 24 jam): `followupScan` di `wa-ai-reply`, logika di `_shared/wa_followup.ts`, saklar `wa_ai_settings.followup_enabled` (bawaan MATI). Pasien lama mendapat teks langkah 1 tanpa pertanyaan prosedur. Lihat `docs/WA_AI_ASSISTANT.md`.
- Terapis minta pesannya diteruskan ke pasien ("tolong forward ke wa mamahnya <pasien>"): `handleTherapistForward` di `wa-ai-reply`, dikirim lewat jalur chat terakhir pasien (Watzap atau Bablast), hanya dalam 24 jam; log `wa_therapist_forwards`. Saklar sama dengan relay terapis (`therapist_relay_enabled`). Detail: `docs/WA_AI_ASSISTANT.md` bagian "Terapis minta pesan diteruskan ke pasien".
- Saklar per jalur (owner): `src/components/owner/AiChannelToggles.jsx`
  → kolom `wa_ai_settings.ai_watzap_enabled` / `ai_bablast_enabled`
  (migrasi `20261124160000_wa_ai_channel_toggles.sql`).
- Saklar utama AI: `wa_ai_settings.enabled`; mode `simulate | review | live`.
- Deploy cepat: GitHub Actions "Deploy WA functions" (`.github/workflows/deploy-wa-functions.yml`),
  `--no-verify-jwt`. **Selalu jalankan dari `main` setelah PR di-merge**, bukan dari branch sesi (deploy dari branch
  menimpa perubahan sesi lain yang sudah aktif). Alur lengkap: bagian "Deploy edge function" di `CLAUDE.md`.

### D. Pengaturan & kredensial
- UI isi API key Watzap: `src/components/owner/WhatsAppSettings.jsx` (`WaApiKeySection`)
  → `upsertWaApiSettings` di `src/lib/api.js` → tabel `wa_settings`
  (`api_provider` selalu `'watzap'`; `number_key = 'ALL'` artinya belum memilih nomor,
  dan pengiriman inbox/AI akan ditolak).
- **Kunci tidak pernah dibaca klien.** Role `anon`/`authenticated` tidak punya SELECT pada
  `wa_settings.api_key` dan `bablast_api_key` (migrasi `20261218100000_wa_settings_hide_api_keys.sql`).
  Status untuk UI diambil lewat RPC `wa_settings_status()` (`has_api_key`, `has_bablast_key`,
  `api_key_hint` 4 karakter terakhir untuk owner). Kolom input kunci selalu kosong; kosong saat
  simpan = kunci lama tetap. Jangan menambah `select('*')` / `api_key` ke kode klien.
- Pengiriman Watzap dari browser (follow-up manual) lewat edge function `wa-send-watzap-text`
  (JWT staf, kunci dibaca service role). Jangan memanggil `api.watzap.id` langsung dari `src/`.
- Kunci Bablast per klinik: kolom "Bablast API Key" di Pengaturan → WhatsApp (`wa_settings.bablast_api_key`). Fungsi `bablastKey()` di `wa-ai-reply` dan `wa-inbox-send` membacanya; secret `BABLAST_WABA_API_KEY` dipakai hanya bila kolom kosong **dan** klinik itu Kaffah (`KAFFAH_CLINIC_ID`), supaya klinik lain tidak pernah keluar lewat nomor Kaffah.
- Nama klinik dan gaya jawaban AI per klinik: `wa_ai_settings.clinic_name` dan `ai_style` (tab Asisten AI). Knowledge per klinik: `wa_ai_settings.knowledge_override`.
- Secret lain: `WATZAP_WEBHOOK_TOKEN` (lihat `supabase/functions/README.md`).

## Jebakan / hal yang membingungkan

1. **Tombol di kalender booking berlabel "Bablast" (sengaja dipertahankan), padahal saklar Watzap.**
   `AdminAppointmentBooking.jsx` (dipakai admin dan owner), `SlotBookingForm.jsx`
   menamai toast "Bablast Aktif/Nonaktif" (variabel state: `isWatzapEnabled`), tetapi yang diubah adalah `wa_settings.enabled`
   (saklar WhatsApp otomatis via **Watzap**). Ini nama warisan, bukan saklar Bablast.
   Saklar Bablast yang asli hanya ada di `AiChannelToggles.jsx` (khusus balasan AI).
2. Bablast **tidak** punya template dan tidak dipakai pesan terjadwal. Mengubah teks
   reminder/invoice/follow-up berarti mengubah jalur Watzap saja.
3. Flyer/gambar lewat Bablast jadi teks + tautan (API sesi hanya teks).
4. Meta Cloud API langsung (`wa-cloud`, `wa-webhook`, `docs/WHATSAPP_CLOUD_API.md`) adalah
   jalur ke-3 yang **NONAKTIF** (butuh `VITE_WA_CLOUD_ENABLED=true`). Jangan dikira provider aktif.
5. `process-booking-whatsapp-now` masih mengecek `api_provider !== 'wablas'` (sisa provider lama), bukan Bablast.
6. Payload webhook yang tidak dikenali tetap aman di tabel `wa_watzap_raw`; mulai debugging dari sana.

## Saklar WaAuto (`wa_settings.enabled`) hanya untuk pengiriman otomatis
Tombol "WaAuto" di kalender booking (`wa_settings.enabled`) hanya mematikan pesan OTOMATIS Watzap (follow-up/reminder terjadwal). Ia TIDAK
memengaruhi inbox, balasan manual (`wa-watzap-send`, `wa-watzap-status`) maupun balasan AI (`wa-ai-reply`): syaratnya hanya `inbox_enabled`,
`api_key` dan `number_key`. Hidup-mati AI lewat saklar di akun owner (`wa_ai_settings.enabled`, `AiChannelToggles.jsx`).
(Dulu `enabled=false` membuat AI gagal kirim dengan "Inbox WhatsApp belum aktif", 10 Des 2026.)

## Booking lewat perintah suara (`src/suara/aksi.js`)

Memanggil `createAppointment` / `updateAppointment` yang sama dengan kalender (termasuk `p_disable_whatsapp` dari
`wa_settings_status`), jadi pesan booking, reschedule, dan pembatalan terkirim lewat jalur Watzap yang sama.

"Hentikan follow-up Budi" (`src/suara/ubah.js`) mengubah `follow_up_queue` yang masih `pending` (tipe `follow_up`,
`package_manual`, `package_expiry`) menjadi `cancelled`. Pengingat terapi tidak tersentuh, dan follow-up baru tetap
terbit setelah kunjungan berikutnya. Suara tidak pernah mengirim pesan WhatsApp sendiri.

## Cara minta perubahan ke Claude (contoh)

- "Ubah teks reminder terapi" → bagian A (Watzap).
- "AI jangan balas lewat Bablast" → bagian C, saklar `ai_bablast_enabled`.
- "Pasien chat ke 0852… tidak muncul di inbox" → bagian B, cek `wa_watzap_raw` dan `fromBablast()`.
- "Ganti nomor Watzap" → bagian D (`wa_settings.number_key`) + update tabel di dokumen ini.

> Bila nomor, provider, atau alur berubah, **perbarui dokumen ini** di commit yang sama.

## Praxis: jadwal pesan vs pengiriman
Jadwal pesan Praxis (`wa_schedule_config`) disamakan dengan Kaffah (migrasi `20261204120000_praxis_wa_schedule_like_kaffah.sql`),
tetapi Praxis tidak punya `wa_settings` (tanpa api_key) sehingga semua pesan tetap dikirim manual lewat wa.me dari Follow Up Management.

## Zona waktu jadwal pesan
Jam di `wa_schedule_config` (`time`, `send_time`) adalah jam dinding di **zona waktu klinik** (`clinics.timezone`, diatur owner di
Pengaturan > Jam & Zona Waktu; bawaan Praxis = WIB, lainnya = WITA). Cron mencocokkannya lewat `clinic_now_hhmm(clinic_id)`;
label di `WhatsAppScheduleConfig.jsx` ikut zona klinik. Detail dan daftar yang belum dikonfigurasi: `docs/CLINIC_TIMEZONE.md`.
Fungsi terkait: `generate_follow_up_daily`, `generate_therapy_reminder_today`, `send_follow_up_queue`, `send_therapy_reminder`.
Jam ulang tahun / kedaluwarsa paket di cron tetap tertanam (tidak dari config).

## Kirim manual reminder terapi (Follow Up)
Tombol kirim reminder terapi **Kaffah** di halaman Follow Up (`FollowUpManagementPage.jsx`, `FollowUpManagement.jsx`, `FollowUpCategory.jsx`)
memanggil RPC `send_therapy_reminder_now` → template WABA `reminder_terapi_konfirmasi` (tombol Hadir/Reschedule/Cancel), sama dengan pengiriman otomatis.
Klinik lain (mis. Praxis) tetap membuka wa.me dengan `message_content`. Penentu: `isTherapyReminder()` di `src/lib/reminderTemplate.js`.

## Jebakan: process_booking_whatsapp_auto ikut mengirim reminder terapi
`process_booking_whatsapp_auto()` dipicu tiap booking/reschedule baru dan memproses semua `follow_up_queue` pending. Untuk Kaffah,
`therapy_reminder` sengaja dilewati (migrasi `20261206100000_kaffah_therapy_reminder_only_scheduled.sql`) supaya hanya cron
`send_therapy_reminder()` yang mengirimnya pada `send_time`, memakai template bertombol `reminder_terapi_konfirmasi`.
Klinik lain masih memakai jalur lama (`pengingat_terapi`).

## Jebakan: `api_key` tidak bisa dibaca role `authenticated`
Kolom `wa_settings.api_key` dan `bablast_api_key` hanya bisa dibaca `service_role`. Fungsi SECURITY INVOKER yang membacanya
gagal bila dipanggil dari aplikasi (reschedule manual dari kalender), dengan error `permission denied for table wa_settings`.
Gejalanya: pasien tidak menerima notifikasi reschedule, dan antrean `follow_up_queue` berstatus `failed`. `process_booking_whatsapp_auto()`
dan `send_follow_up_whatsapp()` sekarang SECURITY DEFINER (`20261221100000_wa_api_key_reads_definer.sql`). Fungsi lain yang juga
membaca `api_key` belum diubah. Bila fungsi baru membaca `api_key`, jadikan SECURITY DEFINER juga.

## Balasan follow-up WA dicatat ke profil pasien (`follow_up_feedback`)

Pesan follow-up "Bagaimana kondisi Anda setelah sesi fisioterapi..." dan balasan pasiennya dicatat,
lalu dibaca AI. **Tidak ada pesan yang dikirim ke pasien oleh alur ini**; ia hanya membaca.

- Sumber pesan keluar: `follow_up_queue` (tipe `follow_up`, dikirim admin dari halaman Follow Up)
  dan pesan keluar di `wa_inbox_messages` yang teksnya follow-up (diketik admin dari HP Watzap).
  Keduanya digabung bila ke nomor yang sama dalam 12 jam. Pesan Bablast dari HP tidak punya isi
  di inbox, jadi hanya tertangkap lewat `follow_up_queue`.
- Balasan: pesan teks masuk dari nomor yang sama (9 digit terakhir, `wa_digits9`) di nomor Watzap
  maupun Bablast, sampai 5 hari atau sampai follow-up berikutnya ke nomor itu.
- `follow_up_feedback_collect()` (SQL) mengumpulkan; cron `follow-up-feedback` (07.00–22.00 WITA)
  menjalankannya lalu memanggil edge function `follow-up-feedback-analyze`, yang menulis
  membaik/sama/memburuk, skor nyeri bila disebut, ingin jadwal atau tidak, dan ringkasan.
- Tampil di: profil pasien (mode simpel) dan Riwayat Klinis terapis ("Progres dari follow-up WA"),
  serta halaman Follow Up tab Follow Up untuk owner/admin (ringkasan + "Masih sakit, belum ada jadwal").
- Mengubah teks follow-up? Pastikan pola di `follow_up_feedback_is_followup_text()` masih cocok.

## Pengingat paket pintar (Watzap, template `paket_sisa_sesi_v2`; menggantikan `paket_sisa_sesi`, tanpa tombol Booking Online)

- Logika waktu: `supabase/functions/_shared/package_reminder.ts` (tes: `scripts/test-package-reminder.ts`). Waktu pengingat mengikuti ritme tiap pasien, bukan jadwal tetap H-7/H-14: pasien dikirimi saat melewati ritmenya (jarak sejak sesi terakhir), saat sisa sesi tidak akan habis sebelum masa berlaku, saat jarak sesi melebar, atau di 3 hari terakhir. Ritme = target manual (`package_tracking.target_sesi_per_minggu`) > pace 8 minggu terakhir > default (paket <=3 sesi 1x/minggu, >3 sesi 2x/minggu).
- Tanggal sesi diambil dari `daily_recaps` per paket (`package_tracking_id`), bukan dari janji pemilik, supaya sesi yang dipakai anggota keluarga (`actual_patient_id` berbeda dari pemilik) ikut terhitung. Janji mendatang pemakai lain paket juga membuat paket dilewati. (Tabel `package_shares`/`package_usage_history` belum terisi, jangan dijadikan sumber.)
- Dilewati: pasien yang punya janji mendatang, baru terapi <3 hari, atau sudah diingatkan <7 hari lalu.
- Penjadwal: `supabase/functions/_shared/package_reminder_scan.ts`, dipanggil dari penyapu `wa-ai-reply`. Paket biasa dikirim lewat template (kategori MARKETING, maks 8 per klinik per hari). Paket RU (nama berakhiran " RU", tanpa masa berlaku) tidak dikirim otomatis: muncul sebagai kartu `follow_up_queue.follow_up_type = 'package_manual'` di tab Paket (Follow Up Management) dengan tombol "WA Mi" (tautan wa.me). Kartu yang belum dikerjakan digulung ke hari ini sampai ditangani.
- Pengaman: `PACKAGE_REMINDER_TEMPLATE_APPROVED` (kode) dan `wa_ai_settings.package_reminder_enabled` (default false, per klinik).
- Hasil keputusan tercatat di `package_reminder_log`.
- Generator antrean lama (`generate_smart_package_expiry`, tipe `package_expiry`) sudah dimatikan; versi asli di `supabase/rollbacks/`.

## Template reschedule: klinik dan homecare

Pesan reschedule memilih template dari `appointments.is_homecare`: `reschedule_appointment` (di klinik) atau
`reschedule_appointment_homecare` (terapis datang). Klinik tanpa template homecare memakai template klinik. Dipilih di
`handle_reschedule_whatsapp()` (migrasi `20261209170000`); `follow_up_type` antrean tetap `reschedule_appointment`.
Teksnya diubah di Pengaturan WhatsApp, "Reschedule Klinik" dan "Reschedule Homecare".
