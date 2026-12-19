# Meta Conversions API (dataset Kaffah physio)

Status: **kode dan tes sudah ada, belum di-deploy. Belum terhubung ke alur booking.**

## Yang sudah dibangun

| Bagian | Berkas |
|---|---|
| Hash nomor (aturan normalisasi Meta), body event, pengiriman | `supabase/functions/_shared/meta_capi.ts` (+ `_test.ts`) |
| Endpoint internal `meta-capi-event` | `supabase/functions/meta-capi-event/index.ts` |
| Pencatatan per `event_id` (anti dobel, audit tanpa data pribadi) | `supabase/migrations/20261219180000_meta_capi_events.sql` |

Event yang didukung: `Schedule` (booking) dan `Lead`.

## Data yang dikirim (minimum)

- `event_name`, `event_time`, `event_id`, `action_source: website`, `event_source_url: https://kaffahphysio.id`.
- `user_data.ph`: **hash SHA-256 nomor telepon** (angka saja, kode negara 62). Tidak ada nama, email, tanggal lahir, atau ID pasien.
- Nomor mentah tidak pernah ditulis ke log atau tabel. Pemanggil yang sudah punya hash boleh mengirim `ph_sha256` langsung.

## Setup (oleh owner di Meta Events Manager)

1. Dataset milik portofolio **Kaffah physio**: salin **Dataset ID**. Simpan sebagai secret `META_CAPI_DATASET_ID`.
2. Buat **System User** access token dengan izin untuk dataset itu. Simpan sebagai `META_CAPI_ACCESS_TOKEN` (jangan ditulis di repo atau chat).
3. Untuk uji, buat *Test Event Code* di Test events dan simpan sebagai `META_CAPI_TEST_EVENT_CODE`. Hapus secret ini setelah uji selesai, agar event produksi tidak masuk ke tab uji.
4. Migrasi `20261219180000_meta_capi_events.sql`.
5. Deploy `meta-capi-event` dengan `verify_jwt = false`, setelah owner menyetujui deploy.
6. Uji: `POST /functions/v1/meta-capi-event` dengan `x-internal-secret`, body `{"event":"Schedule","event_id":"test-1","phone":"0812..."}`.
   Event muncul di Test events. Panggilan kedua dengan `event_id` yang sama dilewati (`duplicate: true`).

## Belum ada (perlu keputusan dan verifikasi)

- **Trigger booking**: belum dibuat. Skema tabel `appointments` tidak ada di folder migrasi, dan percobaan membaca
  `information_schema` dari sesi ini ditolak izinnya, jadi kolom (`guest_phone`, `booker_phone`, `status`, `clinic_id`)
  belum terverifikasi. Rencananya: trigger `AFTER INSERT` yang menghitung hash di SQL dengan `sha256(convert_to(..., 'UTF8'))`
  dan memanggil `meta-capi-event` dengan `ph_sha256`, hanya untuk booking yang tidak dibatalkan.
- **Definisi `Lead`**: perlu keputusan owner. Pilihan: pendaftaran pasien baru, atau pertama kali pasien menghubungi klinik lewat WA/IG.
- Tidak ada event dari sisi browser (Pixel). Hanya server-side, supaya tidak ada skrip pelacak tambahan di situs.
