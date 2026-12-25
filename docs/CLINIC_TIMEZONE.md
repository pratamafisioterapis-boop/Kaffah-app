# Zona waktu klinik

Satu pengaturan per klinik: kolom `clinics.timezone` (`Asia/Jakarta` WIB, `Asia/Makassar` WITA, `Asia/Jayapura` WIT).
Owner mengubahnya di **Pengaturan > Jam & Zona Waktu** (`ClinicTimezoneSettings.jsx`). Bawaan: Praxis = WIB, klinik lain
(Kaffah, Grand Physiocare, dst.) = WITA. Jangan menulis `'Asia/Makassar'`, `+8 jam`, atau label "WITA"/"WIB" langsung di kode baru.

## Cara memakai
- **Frontend**: `src/lib/clinicTime.js` (`getClinicTimezone`, `clinicToday`, `clinicYmd`, `clinicHm`, `clinicShifted`,
  `clinicWallToDate`, `tzLabel`, `useClinicTimezone` untuk label yang ikut berubah). Dimuat saat login oleh
  `SupabaseAuthContext` (dari `fetchClinicRow`) dan disimpan di localStorage agar tidak berkedip.
  Halaman booking publik memuatnya lewat RPC `public_clinic_timezone(clinic_id)`.
- **Database**: `clinic_tz(clinic_id)`, `clinic_local(ts, clinic_id)`, `clinic_now_hhmm(clinic_id)`, `clinic_today(clinic_id)`,
  plus `therapist_tz`, `patient_tz`, `appointment_tz`, `recap_tz`, `package_tz`. Di fungsi/trigger gunakan
  `AT TIME ZONE public.clinic_tz(...)`, bukan literal zona.

- **Portal pasien** (`/p/:token`): zona datang dari `portal_get_branding` (`timezone`) dan dipasang `AirPage.jsx`, jadi jam, tanggal, dan
  booking mengikuti zona klinik walau HP pasien memakai zona lain. `fmtDate` menerima timestamp atau `'yyyy-MM-dd'`, bukan `...T00:00:00`.
  `portal_get_booking_slots` dan `portal_book_appointment` memakai `clinic_tz`. Hitungan "hari ini" latihan masih `current_date` (WITA).

## Arti mengganti zona
Angka jam yang tersimpan (mis. jadwal pesan 07:00, jam buka) tidak digeser; jam itu dibaca di zona baru. Jam di mutasi bank/QRIS
selalu WIB (sifat data sumber), tampilannya dikonversi ke zona klinik.

## Edge functions
Pakai `supabase/functions/_shared/clinic_time.ts` (`getClinicTz`, `ymdIn`, `partsIn`, `tzLabel`); zona selalu dilewatkan sebagai
parameter, bukan state global. Sudah memakainya: `send-whatsapp`, `generate-therapy-reminder`, `google-sheets-sync`,
`send-therapist-notifications` (periode SOAP dan "hari ini" per klinik terapis). Edge function harus dideploy ulang agar berlaku.

## Job harian per klinik (cron)
Satu cron tiap menit, `clinic-daily-jobs-tick` -> `clinic_daily_jobs_tick()`, menjalankan job tiap klinik pada jam dinding zona
kliniknya. Jam bawaan (sama dengan cron UTC lama, kini dibaca di zona klinik) ada di `clinic_job_time()`; override per klinik di
tabel `clinic_job_schedule (clinic_id, job_key, run_time 'HH:MM')`. Job: `recalc_prepaid` 00:05, `daily_recaps` 00:10,
`package_expiry` 05:00, `birthday_generate` 07:55, `birthday_send` 09:00. Fungsinya menerima `p_clinic` opsional
(`generate_today_daily_recaps`, `recalc_prepaid_package_sessions`, `generate_birthday_greetings`, `generate_smart_package_expiry`,
`send_birthday_greetings`). Menambah job: tambah baris di `clinic_job_time()` dan `clinic_daily_jobs_tick()`.

## Sengaja tetap WITA / UTC (milik Kaffah atau berjadwal global)
- Asisten AI WhatsApp (`wa-ai-reply`, `_shared/wa_ai_logic.ts`, `wa-ai-revision-notify`, `wa-admin-reply-times`) dan bot Telegram
  (`telegram-webhook`, skema `tgreport`, `tg_izin_*`, `notify_*_telegram`), serta `email_therapist_tomorrow_schedule` (hanya Kaffah).
- Cron lain berjam UTC: `auto-expire-packages-daily`, `carry-over-unmet-therapist-targets`, `expire-booking-followups-daily`,
  `regenerate-slots-safe-daily`, `google-sheets-daily-sync`, `send_daily_report_direct`, `therapist-nightly-notifications` (21:30 WIB),
  laporan Telegram. Hanya memengaruhi saat jalan, bukan tanggal data.
- Fungsi yang memakai `CURRENT_DATE` / `CURRENT_TIME` memakai zona sesi database (Asia/Makassar); untuk Praxis tanggalnya bisa
  berbeda hanya pada 23:00-00:00 WIB.
- Pembuatan `appointment_date` dari jam slot (`constructAppointmentDateTime`) dan sebagian tampilan jam masih memakai zona perangkat.
