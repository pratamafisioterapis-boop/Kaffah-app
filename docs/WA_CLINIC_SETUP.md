# Menyiapkan WhatsApp Business resmi untuk klinik baru

Dokumen untuk developer. Ada dua opsi. Keduanya menghasilkan nomor WABA resmi yang dipakai aplikasi, tetapi cara kerja dan tingkat kesiapannya di kode berbeda.

| | **Opsi A: BSP (Watzap / Bablast)** | **Opsi B: Meta Cloud API langsung** |
|---|---|---|
| Status di kode | **Sudah jalan** (jalur utama, dipakai AI) | Kode inbox/kirim sudah ada, **nonaktif**; AI **belum** tersambung |
| Kontrak | Lewat vendor (berbayar per paket) | Langsung ke Meta, tanpa vendor perantara |
| Setup | Ringan: daftar di vendor, isi kunci di aplikasi | Berat: Meta Business Manager, System User, webhook, verifikasi bisnis |
| Kredensial di aplikasi | `wa_settings` (api_key, number_key) dan `bablast_api_key` | Panel "Cloud API" (WABA ID, Phone Number ID, Access Token) |
| Cocok untuk | Klinik baru yang ingin langsung jalan dengan AI | Klinik yang ingin lepas dari vendor dan siap menambah pekerjaan kode |

Rekomendasi: mulai dengan **Opsi A** untuk klinik baru. Pindah ke Opsi B hanya setelah Opsi B dibangun untuk AI (lihat bagian "Pekerjaan yang masih dibutuhkan" di Opsi B).

---

## Opsi A: BSP (Watzap atau Bablast)

### Langkah developer (sekali per klinik)

1. **Daftarkan nomor di vendor.** Di dashboard Watzap (atau Bablast), hubungkan nomor WhatsApp Business klinik. Catat:
   - Watzap: `api_key` dan `number_key` (isi `ALL` bila hanya satu nomor terhubung).
   - Bablast: API key WABA.
2. **Buat konfigurasi webhook klinik.** Setiap klinik punya token webhook sendiri (tabel `wa_watzap_config`, token acak, tidak pernah di repo):
   ```sql
   insert into public.wa_watzap_config (clinic_id, token)
   values ('<clinic_id>', encode(gen_random_bytes(24), 'hex'));
   ```
3. **Pasang URL webhook di dashboard vendor.** Format:
   `https://<project>.supabase.co/functions/v1/wa-watzap-webhook?token=<token dari langkah 2>`
   Webhook yang sama dipakai Watzap dan Bablast; vendor dikenali dari payload-nya.
4. **Pastikan baris pengaturan AI klinik ada.** Cek `select * from wa_ai_settings where clinic_id = '<clinic_id>'`. Bila belum ada, buat dengan `enabled = false` dan `mode = 'simulate'`.

### Langkah owner (di aplikasi, Pengaturan → WhatsApp)

1. **Kredensial WABA.** Isi Watzap API Key dan Number Key, lalu aktifkan. Untuk nomor Bablast, isi "Bablast API Key" (opsional).
2. **Identitas dan format balasan (tab Asisten AI).**
   - Nama klinik.
   - Format balasan: sapaan, nada, panjang, emoji, penutup, kata yang dilarang, kalimat khas per situasi, dan contoh percakapan.
   - Catatan gaya tambahan (opsional).
3. **Knowledge klinik.** Tulis alamat, jam buka, tarif, layanan, terapis, dan kebijakan. Ini satu-satunya sumber fakta AI.
4. **Uji dulu.** Pada mode **simulasi** dengan nomor uji, kirim beberapa pesan dari nomor sendiri, lalu periksa riwayat AI. Setelah sesuai, ganti ke **live** dan kosongkan nomor uji.

### Cara memeriksa setelah setup

- Pesan masuk muncul di Inbox dengan kanal yang benar (`waba` atau `bablast`).
- Balasan AI keluar lewat nomor yang sama dengan pesan masuk terakhir pasien.
- Jendela 24 jam dihitung per nomor. Di luar 24 jam, teks bebas tidak boleh dikirim.

---

## Opsi B: Meta Cloud API langsung

### Yang sudah ada

- Tabel dan RLS: `supabase/migrations/20261029200000_wa_cloud_api.sql`. Token Meta disimpan di `wa_meta_credentials` dan hanya bisa dibaca Edge Function.
- Webhook Meta: `supabase/functions/wa-webhook` (pesan masuk, status, status template).
- Aksi staf: `supabase/functions/wa-cloud` (kirim, template, broadcast).
- UI: Pengaturan → WhatsApp → panel "Cloud API", dan menu Inbox.
- Panduan rinci pengaktifan dan aturan Meta: `docs/WHATSAPP_CLOUD_API.md`.

### Langkah developer

1. **Di Meta:** buat App tipe Business, tambahkan produk WhatsApp, pastikan WABA berada di Business Portfolio klinik, buat System User dengan izin `whatsapp_business_management` dan `whatsapp_business_messaging`, lalu buat token permanen.
2. **Secret Supabase:** `META_APP_SECRET` (verifikasi tanda tangan webhook) dan `META_WEBHOOK_VERIFY_TOKEN` (string acak buatan sendiri).
3. **Migrasi:** `supabase db push`, termasuk `20261029200000_wa_cloud_api.sql`.
4. **Aktifkan panel di build frontend:** `VITE_WA_CLOUD_ENABLED=true`.
5. **Deploy:** `supabase functions deploy wa-cloud`, lalu `supabase functions deploy wa-webhook --no-verify-jwt`.
6. **Webhook di Meta:** Callback URL `https://<project>.supabase.co/functions/v1/wa-webhook`, Verify Token = `META_WEBHOOK_VERIFY_TOKEN`. Subscribe `messages` dan `message_template_status_update`.

### Langkah owner

1. Pengaturan → WhatsApp → Cloud API: isi WABA ID, Phone Number ID, Access Token, lalu Hubungkan.
2. Tab Template → Sinkronkan dari Meta. Template harus berstatus APPROVED untuk pesan di luar 24 jam.
3. Format balasan dan knowledge diisi di tab Asisten AI, sama seperti Opsi A.

### Pekerjaan yang masih dibutuhkan (AI belum bisa lewat Cloud API)

Ini yang membuat Opsi B belum siap untuk AI:

- **Pemicu AI.** `wa-webhook` tidak memanggil `wa-ai-reply`. Pesan masuk dari Cloud API harus diteruskan ke antrean AI yang sama seperti jalur Watzap.
- **Kanal pengiriman.** `sendText` dan `sendImage` di `wa-ai-reply` hanya mengenal `waba`, `bablast`, dan `instagram`. Tambahkan kanal `cloud` yang memanggil Graph API dengan Access Token klinik.
- **Jendela 24 jam.** Untuk kanal Cloud, teks bebas hanya boleh dalam 24 jam sejak pesan pasien terakhir. Di luar itu, AI hanya boleh memakai template yang berstatus APPROVED.
- **Nomor tunggal.** Nomor yang sudah dipakai Cloud API tidak bisa dipakai aplikasi WhatsApp Business biasa, kecuali mode Coexistence. Cek ini di Meta Business Manager sebelum migrasi dari Opsi A.

Estimasi: satu sampai dua minggu kerja developer untuk tiga poin pertama, plus pengujian dengan nomor sungguhan.
