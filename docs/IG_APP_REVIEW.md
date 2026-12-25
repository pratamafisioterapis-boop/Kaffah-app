# Instagram App Review: bahan pengajuan

Dokumen kerja untuk mengajukan izin Instagram ke Meta (App Review) atas nama aplikasi "Kaffah dm".
Isinya disusun dari yang sudah berjalan di kode, supaya penjelasan ke Meta sesuai dengan perilaku asli.

## 1. Ringkasan layanan

Kaffah Physiotherapy (klinik fisioterapi) memakai aplikasi ini untuk satu hal: menjawab pesan
Instagram Direct dari pasien yang sudah lebih dulu menghubungi akun klinik, lalu mengarahkan pasien ke
WhatsApp klinik untuk booking. Aplikasi tidak mengirim pesan ke orang yang belum pernah menghubungi akun.

## 2. Izin yang diajukan dan alasannya

| Izin | Dipakai untuk | Status saat ini |
|---|---|---|
| `instagram_business_basic` | membaca profil dasar akun bisnis klinik (ID, username) | belum dipastikan terpasang di aplikasi |
| `instagram_manage_messages` | menerima DM masuk dari pasien, dan mengirim balasan dalam percakapan yang dimulai pasien | "Siap untuk pengujian" |
| `instagram_manage_insights` | (rencana) statistik postingan dan akun untuk laporan bulanan klinik | "Siap untuk pengujian" |
| `instagram_content_publish` | (rencana, tahap 3) menerbitkan postingan dan Story yang sudah disetujui admin | belum ditambahkan |
| `instagram_manage_comments` | (rencana, tahap 3) membaca dan membalas komentar pada postingan klinik | belum ditambahkan |

Izin yang **tidak** diajukan: `instagram_public_content_access`, `business_asset_user_profile_access`,
`ads_management`, dan izin shopping. Tidak dipakai.

Catatan jujur untuk Meta: izin konten dan komentar baru diminta bila tahap 3 dimulai. Sampai itu,
pengajuan hanya mencakup pesan dan statistik.

## 3. Alur pengguna (untuk screencast)

1. Pasien (akun Instagram biasa) membuka Direct ke akun @kaffah_physio dan mengirim pesan.
2. Webhook Meta mengirim event pesan ke sistem klinik. Pesan dicatat di inbox internal klinik.
3. Asisten AI membalas pertanyaan umum dalam sekitar 30–45 detik. Balasan memakai nama akun pasien
   hanya untuk menyapa, dan menyertakan tautan `wa.me` ke WhatsApp klinik bila pasien ingin booking.
4. Admin klinik bisa melihat dan membalas percakapan yang sama dari dasbor internal.

Yang perlu ditunjukkan di video:
- Pasien mengirim DM dari akun uji (bukan akun pribadi siapa pun).
- Balasan muncul di Direct dalam waktu yang wajar.
- Tautan WhatsApp dibuka dan pesan pembuka sudah terisi.
- Dasbor internal yang menampilkan percakapan (opsional, tetapi membantu reviewer).

## 4. Data pengguna dan privasi

- Yang disimpan: ID pengirim Instagram (IGSID), username dan nama profil yang tampil publik, isi pesan,
  waktu pesan. Token akses disimpan di database dengan akses hanya untuk layanan server (RLS aktif).
- Tidak disimpan: kata sandi, data pembayaran, dan data di luar percakapan Direct.
- Penghapusan: pesan dan percakapan bisa dihapus oleh admin klinik. Permintaan hapus data dari pasien
  diproses lewat kontak klinik (WhatsApp 0812-3333-9435). Perlu ditambahkan ke kebijakan privasi publik.
- Kebijakan privasi publik dan URL-nya: **belum diisi**. Meta mewajibkan ini. Isi sebelum pengajuan.
- Penghapusan data pengguna lewat callback: **belum ada**. Meta mewajibkan endpoint ini untuk aplikasi
  yang menyimpan data pengguna. Perlu dibuat sebelum pengajuan.

## 5. Yang harus diisi Anda sebelum pengajuan

- [ ] URL kebijakan privasi (publik, berbahasa Indonesia dan Inggris)
- [ ] URL layanan / syarat penggunaan
- [ ] Ikon aplikasi dan nama tampilan yang final
- [ ] Email kontak untuk Meta (dari akun pemilik aplikasi)
- [ ] Verifikasi bisnis (Business Manager) bila diminta Meta
- [ ] Akun uji dengan peran Penguji Instagram, untuk reviewer

## 6. Langkah pengajuan di Meta App Dashboard

1. Buka aplikasi → **Penyiapan API dengan login terpadu** (Unified Login) → pastikan akun klinik tertaut.
2. Buka **Izin dan fitur** → pilih `instagram_manage_messages` dan `instagram_manage_insights` → **Minta akses lanjutan**.
3. Isi cara penggunaan untuk tiap izin dengan teks di bagian 2 dan 3 di atas.
4. Unggah video screencast (bagian 3).
5. Kirim. Meta biasanya membalas dalam beberapa hari sampai beberapa minggu.
6. Setelah disetujui, ubah mode aplikasi dari Development ke **Live**.

## 7. Tahap 3 (setelah izin disetujui)

Penerbitan postingan dan balasan komentar hanya dibangun setelah izinnya disetujui. Konten diterbitkan
hanya setelah disetujui admin klinik. Tidak ada DM massal, tidak ada follow atau like otomatis.
