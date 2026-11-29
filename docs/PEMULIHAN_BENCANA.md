# Panduan Pemulihan (Backup & Disaster Recovery)

Dokumen ini menjawab: *apa yang ter-backup, apa yang tidak, dan bagaimana memulihkan sistem bila ada kerusakan*.
Dibuat dari hasil audit 29 Nov 2026. Bagian bertanda **[BELUM DIVERIFIKASI]** perlu dicek manual di dashboard.

## 1. Gambaran sistem

| Komponen | Letak | Ter-backup oleh |
|---|---|---|
| Kode aplikasi (frontend + `api/`) | GitHub `pratamafisioterapis-boop/Kaffah-app`, dipasang di Vercel | GitHub |
| Database (Postgres 17, ±581 MB) | Supabase project `dqkejdamagvlhqvxaqej` (ap-southeast-1), paket **Pro** | Backup harian Supabase + PITR |
| Fungsi edge (±50) | Supabase | **Repo ini** (`supabase/functions/`), bukan backup Supabase |
| Migrasi / skema | `supabase/migrations/`, `supabase/manual/` | Repo (tidak lengkap — skema utuh ada di backup DB) |
| File di Storage (±6 GB) | Supabase Storage | **Tidak ada** (lihat bagian 4) |
| Rahasia fungsi edge & env Vercel | Supabase Secrets, Vercel Env | **Tidak ada** (lihat bagian 5) |
| Cron (`pg_cron`, 34 job), trigger, RLS, fungsi SQL | Di dalam database | Backup DB |
| Salinan data per klinik | Google Sheets (fitur "Backup Google Sheets", cron 23.00 WITA) | Cadangan sekunder, hanya klinik yang mengaktifkan |

## 2. Target pemulihan (usulan, sesuaikan dengan kebutuhan klinik)

- **RPO (data maksimal yang boleh hilang):** ±2 menit bila PITR aktif (`archive_timeout = 120 detik`); 24 jam bila hanya backup harian.
- **RTO (waktu pemulihan):** ±1–2 jam untuk database sebesar ini, ditambah waktu memasang ulang fungsi, secret, dan webhook (bagian 3).

> **[BELUM DIVERIFIKASI]** Database menunjukkan tanda kuat PITR aktif (`archive_mode = on`, WAL-G, puluhan ribu file WAL terarsip,
> arsip terakhir hanya beberapa menit sebelum pengecekan). Masa simpan PITR dan apakah add-on-nya benar aktif harus dikonfirmasi di
> *Dashboard → Database → Backups → Point in Time*.

## 3. Memulihkan database

1. Buka *Supabase Dashboard → Database → Backups*.
2. Pilih titik waktu (PITR) atau backup harian terakhir sebelum kerusakan.
3. Lebih aman: **pulihkan ke project baru** (opsi *Restore to new project*) lalu periksa, daripada menimpa produksi.
4. Setelah database pulih, pasang ulang hal-hal yang **tidak ikut di database**:
   1. **Secret fungsi edge** (daftar nama di `supabase/functions/README.md`) — isi ulang dari pengelola kata sandi.
   2. **Fungsi edge** — deploy dari folder `supabase/functions/` (`supabase functions deploy <nama>`; fungsi tanpa JWT perlu `--no-verify-jwt`, lihat README).
   3. **Env Vercel** — `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_FIREBASE_API_KEY`, `VITE_WA_CLOUD_ENABLED` (bila project baru, ganti URL/kunci).
   4. **Webhook eksternal** — WatZap (`wa-watzap-webhook?token=…`), Meta (`wa-webhook`), Telegram (`telegram-webhook` lewat aksi `setup`), OAuth redirect Google (`google-drive-oauth-callback`).
   5. **Cron** ikut pulih bersama database; cek `select jobname, active from cron.job;`.
   6. `internal_secrets` ikut pulih; bila project baru, pastikan trigger/cron memakai nilai yang sama (sudah otomatis karena di tabel yang sama).
5. Uji alur utama: login, buat appointment, buat kwitansi, notifikasi push, pesan WhatsApp masuk, portal pasien.

## 4. File Storage — **tidak ter-backup**

Backup database tidak menyertakan isi bucket. Ukuran saat audit: `exercise-videos` ±5,1 GB, `invoices` ±604 MB,
`remuneration-proofs` ±145 MB, `exercise-illustrations` ±98 MB, `payment-proofs` ±40 MB, `wa-media` ±32 MB,
`therapist-photos` ±28 MB, `images` ±15 MB, serta bucket privat `patient-ktp`, `medical-record-attachments`, `leave-proofs`,
`journal-documents`, `mou-documents`, `warning-letters`, `pemilih-ktp`.

Kwitansi (`invoices/inv/<id rekap>/…`) bisa dibuat ulang dari Daily Recap selama rekapnya ada. Dokumen lain (KTP, lampiran rekam
medis, bukti pembayaran, video) **tidak bisa dibuat ulang**.

Saran cadangan berkala (belum diterapkan): salin bucket ke penyimpanan lain lewat endpoint S3 Supabase Storage
(*Project Settings → Storage → S3 Connection*) memakai `rclone sync`, minimal mingguan untuk bucket pasien. **[BELUM DIUJI]** —
uji sekali dengan bucket kecil sebelum mengandalkannya.

## 5. Rahasia — **tidak ter-backup**

Nilai secret fungsi edge tidak bisa dibaca kembali dari Supabase setelah disimpan. Simpan salinannya di pengelola kata sandi
(satu entri per secret pada daftar di `supabase/functions/README.md`), dan catat tanggal terakhir diputar. Akun yang perlu
diamankan: Supabase, Vercel, GitHub, Google (OAuth + akun layanan), Firebase, Anthropic, Resend, Voyage, WatZap, Meta, Telegram.

## 6. Uji pemulihan (jadwalkan)

Backup yang belum pernah dicoba dipulihkan belum bisa dianggap backup.

| Uji | Frekuensi | Cara | Catat |
|---|---|---|---|
| Restore database ke project baru | tiap 3 bulan | Dashboard → Backups → Restore to new project | durasi, apa yang kurang |
| Deploy ulang semua fungsi dari repo | tiap 6 bulan | `supabase functions deploy` ke project uji | fungsi yang gagal |
| Salin bucket Storage | bulanan (setelah diotomasi) | `rclone sync` | selisih jumlah file |

Terakhir diuji: **belum pernah tercatat.**

## 7. Pengaturan yang perlu dicek di dashboard (tidak bisa dilihat dari kode)
- *Database → Backups*: PITR aktif? masa simpan?
- *Auth → Sign In / Providers*: pendaftaran mandiri (*Allow new users to sign up*) dimatikan.
- *Auth → Password Security*: aktifkan *leaked password protection*.
- *Auth → Rate limits*: batas login dan pengiriman OTP.
- *Auth → URL Configuration*: daftar redirect hanya domain milik klinik.
