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

## Arti mengganti zona
Angka jam yang tersimpan (mis. jadwal pesan 07:00, jam buka) tidak digeser; jam itu dibaca di zona baru. Jam di mutasi bank/QRIS
selalu WIB (sifat data sumber), tampilannya dikonversi ke zona klinik.

## Edge functions
Pakai `supabase/functions/_shared/clinic_time.ts` (`getClinicTz`, `ymdIn`, `partsIn`, `clinicParts`, `clinicTimestamp`, `tzOffsetMs`,
`tzLabel`); zona selalu dilewatkan sebagai parameter (mis. `ctx.tz` di `wa-ai-reply`, argumen `tz` di `wa_ai_logic.ts`), bukan state
global. Sudah memakainya: `send-whatsapp`, `generate-therapy-reminder`, `google-sheets-sync`, `send-therapist-notifications`
(periode SOAP dan "hari ini" per klinik terapis), `wa-ai-reply` + `_shared/wa_ai_logic.ts` (jam buka AI, slot, label waktu, pemindai
waiting list per klinik), `wa-ai-revision-notify`, dan `telegram-webhook` (zona klinik bot lewat RPC `tg_clinic_tz()`; bila RPC belum
ada dipakai bawaan). Edge function harus dideploy ulang agar berlaku.

## Job harian per klinik (cron)
Satu cron tiap menit, `clinic-daily-jobs-tick` -> `clinic_daily_jobs_tick()`, menjalankan job tiap klinik pada jam dinding zona
kliniknya. Jam bawaan (sama dengan cron UTC lama, kini dibaca di zona klinik) ada di `clinic_job_time()`; override per klinik di
tabel `clinic_job_schedule (clinic_id, job_key, run_time 'HH:MM')`. Job: `recalc_prepaid` 00:05, `daily_recaps` 00:10,
`package_expiry` 05:00, `birthday_generate` 07:55, `birthday_send` 09:00,
`telegram_report_weekday` 21:00 (Sen-Jum) dan `telegram_report_weekend` 17:30 (Sab-Min) untuk laporan malam Telegram, `email_jadwal_besok` 21:30
(ketiganya hanya untuk klinik bot Telegram, `tgreport.clinic_id()`). Fungsinya menerima `p_clinic` opsional
(`generate_today_daily_recaps`, `recalc_prepaid_package_sessions`, `generate_birthday_greetings`, `generate_smart_package_expiry`,
`send_birthday_greetings`). Menambah job: tambah baris di `clinic_job_time()` dan `clinic_daily_jobs_tick()`.

## Sengaja tetap UTC / sesi
- Cron lain berjam UTC: `auto-expire-packages-daily`, `carry-over-unmet-therapist-targets`, `expire-booking-followups-daily`,
  `regenerate-slots-safe-daily`, `google-sheets-daily-sync`, `send_daily_report_direct`, `therapist-nightly-notifications` (21:30 WIB).
  Hanya memengaruhi saat jalan, bukan tanggal data.
- Jam stempel Watzap (+07:00, `wa-admin-reply-times`) dan mutasi bank adalah WIB menurut sumber datanya.
- Fungsi yang memakai `CURRENT_DATE` / `CURRENT_TIME` memakai zona sesi database (Asia/Makassar); untuk Praxis tanggalnya bisa
  berbeda hanya pada 23:00-00:00 WIB.
- Pembuatan `appointment_date` dari jam slot (`constructAppointmentDateTime`) dan sebagian tampilan jam masih memakai zona perangkat.
