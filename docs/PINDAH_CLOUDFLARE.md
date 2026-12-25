# Pindah hosting dari Vercel ke Cloudflare

Alasan: biaya. Paket gratis Vercel tidak boleh dipakai untuk usaha. Dipakai **Cloudflare Workers + static assets**, bukan
Pages, karena satu rute `*.clinara.id/*` langsung melayani semua klinik dan file statis tidak memakan kuota.

**Status: disiapkan, belum aktif.** Situs masih dilayani Vercel sampai langkah 4 dan 5 dijalankan.

## Isi kode
| Bagian | File |
|---|---|
| Alamat (pengganti `rewrites` dan pengalihan clinara.id ke www) | `cloudflare/worker.js` |
| Header file statis, dibuat dari `vercel.json` | `tools/cloudflare-headers.js` -> `dist/_headers` |
| Pengaturan | `wrangler.jsonc` |
| Ikon portal (sharp tidak jalan di Workers) | `supabase/functions/portal-icon/` |
| Uji | `npm run build:cloudflare && node scripts/test-cloudflare.mjs` |

`api/*.js` dipakai bersama oleh Vercel dan Cloudflare, kecuali `api/portal-icon.js` (khusus Vercel).
Selama keduanya hidup, perubahan alamat di `vercel.json` harus ditiru di `cloudflare/worker.js`.

## Langkah (berurutan)
1. **Gabung ke `main`**, lalu deploy fungsi `portal-icon` lewat workflow "Deploy WA functions".
2. **Buat Worker** di dashboard Cloudflare (akun yang memegang kaffahphysio.id): Workers & Pages -> Create -> Import a repository ->
   Kaffah-app. Nama `kaffah-app`, build `npm run build:cloudflare`, deploy `npx wrangler@4 deploy`, cabang `main`.
   Matikan build untuk cabang selain `main` (jatah gratis 3.000 menit per bulan).
3. **Uji di alamat `*.workers.dev`:** login, kalender, rekap, foto/video, portal pasien.
4. **kaffahphysio.id** (DNS sudah di Cloudflare): tambah rute `kaffahphysio.id/*` dan `www.kaffahphysio.id/*` ke Worker.
   DNS ke Vercel dibiarkan dengan awan oranye. **Batal = hapus rutenya**, situs kembali ke Vercel.
5. **clinara.id** (DNS masih di Rumahweb):
   1. Tambahkan domain di Cloudflare. Salin SEMUA record dari Rumahweb, termasuk email (MX, TXT/SPF, DKIM, DMARC), dan cocokkan satu per satu.
      `@`, `www`, dan `*` tetap ke Vercel, awan abu.
   2. Ganti nameserver di Rumahweb, tunggu aktif, cek situs dan email.
   3. Setelah sertifikat aktif, ubah ketiganya ke awan oranye (SSL "Full (strict)"), lalu tambah rute `clinara.id/*` dan `*.clinara.id/*`.
6. Nyalakan "Always Use HTTPS" di kedua domain.
7. Pasang secret Supabase `HOSTING=cloudflare`, lalu deploy `manage-clinic-domain` (subdomain klinik baru tidak perlu didaftarkan).
8. Pantau sekitar satu minggu. Baru batalkan Vercel Pro dan putuskan proyeknya dari GitHub.

## Cek setelah tiap domain pindah
`/`, `/login`, satu `/p/<token>`, pasang aplikasi portal (ikon klinik), `/i/<id>` dikirim ke WhatsApp sendiri (gambar pratinjau),
`/r/<id>`, `/wa/<kode>`, notifikasi, dan satu alamat klinik `<nama>.clinara.id`.

## Yang berbeda
- Domain milik klinik sendiri (`custom_domain`) belum didukung; per 25 Des 2026 belum ada yang memakai.
- Logo WebP tidak bisa dibuat menjadi ikon portal; dipakai ikon Clinara.
- Batas gratis Worker: 100.000 permintaan per hari di luar file statis, CPU 10 ms per permintaan. Pantau di dashboard.
