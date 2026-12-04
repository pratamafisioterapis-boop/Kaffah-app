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
Pakai `supabase/functions/_shared/clinic_time.ts` (`getClinicTz`, `ymdIn`, `partsIn`, `tzLabel`); zona selalu dilewatkan sebagai
parameter, bukan state global. Sudah memakainya: `send-whatsapp`, `generate-therapy-reminder`, `google-sheets-sync`,
`send-therapist-notifications` (periode SOAP dan "hari ini" per klinik terapis). Edge function harus dideploy ulang agar berlaku.

## Sengaja tetap WITA (milik Kaffah)
Asisten AI WhatsApp: `wa-ai-reply`, `_shared/wa_ai_logic.ts`, `wa-ai-revision-notify`, `wa-admin-reply-times`, serta bot Telegram
(`telegram-webhook`, skema `tgreport`, `tg_izin_*`) tidak per klinik. Jangan diubah tanpa keputusan pemilik.

## Belum dikonfigurasi (masih WITA / UTC tertanam)
- Fungsi database lintas klinik / cron global: `generate_today_daily_recaps`, `soap_first_send_reminders`, `recalc_prepaid_package_sessions`,
  `email_therapist_tomorrow_schedule`, `feedback_wa_process_one`, `homecare_time_audit`, `revoke_*`,
  `notify_*_telegram`, `notify_owner_soap_hday_checkpoint`, `notify_waiting_list_telegram`, trigger referral.
- Jadwal cron `pg_cron` ditulis dalam UTC (mis. 21:30 WIB = 14:30 UTC); tidak mengikuti zona klinik.
- Pembuatan `appointment_date` dari jam slot (`constructAppointmentDateTime`) dan sebagian tampilan jam masih memakai zona perangkat.
