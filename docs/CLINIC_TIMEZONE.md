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

## Belum dikonfigurasi (masih WITA / UTC tertanam)
- Edge functions: `wa-ai-reply`, `_shared/wa_ai_logic.ts` (`witaParts`, `witaTimestamp`, jam buka AI), `wa-ai-revision-notify`,
  `telegram-webhook`, `send-therapist-notifications` (WIB), `generate-therapy-reminder`, `send-whatsapp`, `google-sheets-sync`.
- Fungsi database lintas klinik / cron global: `generate_today_daily_recaps`, `soap_first_send_reminders`, `recalc_prepaid_package_sessions`,
  `email_therapist_tomorrow_schedule`, `feedback_wa_process_one`, `homecare_time_audit`, `revoke_*`, `tg_izin_*`,
  `notify_*_telegram`, `notify_owner_soap_hday_checkpoint`, `notify_waiting_list_telegram`, trigger referral, skema `tgreport`.
- Jadwal cron `pg_cron` ditulis dalam UTC (mis. 21:30 WIB = 14:30 UTC); tidak mengikuti zona klinik.
- Pembuatan `appointment_date` dari jam slot (`constructAppointmentDateTime`) dan sebagian tampilan jam masih memakai zona perangkat.
