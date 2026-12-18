import React from 'react';
import Navbar from '@/components/landing/Navbar';
import Footer from '@/components/landing/Footer';
import PageSEO from '@/components/seo/PageSEO';
import { BUSINESS } from '@/lib/businessInfo';

const SECTIONS = [
  {
    title: '1. Ketentuan Umum',
    body: [
      `Syarat dan Ketentuan Layanan ini mengatur penggunaan situs ${BUSINESS.url}, pemesanan jadwal, serta layanan fisioterapi di ${BUSINESS.name} ("kami"). Dengan memesan jadwal atau menggunakan layanan kami, Anda dianggap telah membaca dan menyetujui ketentuan ini.`,
    ],
  },
  {
    title: '2. Layanan',
    body: [
      `${BUSINESS.name} menyediakan layanan fisioterapi, termasuk pemeriksaan, terapi, dan rehabilitasi, oleh terapis yang berkompeten. Daftar layanan dan paket dapat dilihat di situs kami dan dapat berubah sewaktu-waktu.`,
    ],
  },
  {
    title: '3. Pemesanan Jadwal',
    list: [
      'Jadwal dapat dipesan melalui halaman booking di situs, WhatsApp, atau Instagram klinik.',
      'Pemesanan dianggap terkonfirmasi setelah klinik mengirimkan konfirmasi kepada Anda.',
      'Anda wajib memberikan data yang benar dan lengkap, terutama nama dan nomor WhatsApp yang aktif.',
    ],
  },
  {
    title: '4. Perubahan dan Pembatalan Jadwal',
    body: [
      'Jika Anda tidak dapat hadir, mohon beri tahu kami sebelumnya melalui WhatsApp agar jadwal dapat digunakan pasien lain. Permintaan perubahan jadwal akan kami upayakan sesuai ketersediaan terapis.',
    ],
  },
  {
    title: '5. Kondisi Kesehatan',
    body: [
      'Informasi kondisi kesehatan yang Anda berikan (riwayat penyakit, obat, cedera, atau operasi) penting bagi keselamatan terapi. Mohon sampaikan dengan jujur dan lengkap, dan beri tahu terapis bila kondisi Anda berubah.',
      'Layanan fisioterapi bukan pengganti penanganan medis darurat. Jika Anda mengalami keluhan berat atau gawat, segera hubungi fasilitas gawat darurat terdekat.',
    ],
  },
  {
    title: '6. Pembayaran',
    body: [
      'Biaya layanan mengikuti tarif yang berlaku saat transaksi dilakukan. Pembayaran dilakukan sesuai metode yang tersedia di klinik, dan kuitansi atau invoice dapat diminta setelah layanan.',
    ],
  },
  {
    title: '7. Komunikasi Melalui WhatsApp dan Instagram',
    body: [
      'Kami dapat menghubungi Anda melalui WhatsApp terkait jadwal, pengingat, dan tindak lanjut terapi. Pesan Instagram dapat dibalas oleh asisten AI klinik dan/atau admin, dan bila Anda ingin booking atau mengubah jadwal, kami mengarahkan Anda ke WhatsApp klinik. Kami tidak mengirim pesan promosi yang tidak Anda minta, kecuali informasi layanan yang berkaitan dengan jadwal Anda.',
    ],
  },
  {
    title: '8. Hak Kekayaan Intelektual',
    body: [
      'Seluruh konten di situs dan materi edukasi kami, termasuk teks, foto, dan video, dilindungi hak cipta dan hanya boleh digunakan untuk keperluan pribadi dan non-komersial, kecuali dengan izin tertulis dari kami.',
    ],
  },
  {
    title: '9. Batasan Tanggung Jawab',
    body: [
      'Informasi di situs kami bersifat umum dan tidak menggantikan konsultasi langsung dengan terapis. Sejauh diizinkan hukum, kami tidak bertanggung jawab atas kerugian tidak langsung yang timbul dari penggunaan informasi di situs, atau dari keterlambatan dan gangguan di luar kendali kami.',
    ],
  },
  {
    title: '10. Hukum yang Berlaku',
    body: [
      'Ketentuan ini tunduk pada hukum Republik Indonesia. Sengketa diupayakan diselesaikan secara musyawarah terlebih dahulu.',
    ],
  },
  {
    title: '11. Perubahan Ketentuan',
    body: [
      'Kami dapat memperbarui ketentuan ini dari waktu ke waktu. Versi terbaru selalu tersedia di halaman ini beserta tanggal pembaruannya.',
    ],
  },
];

const SyaratLayananPage = () => (
  <div className="min-h-screen bg-white font-sans text-slate-900">
    <PageSEO
      title="Syarat dan Ketentuan Layanan | Kaffah Physiotherapy"
      description="Syarat dan ketentuan layanan Kaffah Physiotherapy: pemesanan jadwal, perubahan jadwal, pembayaran, dan komunikasi melalui WhatsApp serta Instagram."
      path="/syarat-layanan"
    />
    <Navbar />
    <main>
      <section className="pt-32 pb-10 bg-gradient-to-br from-blue-50 to-white">
        <div className="container mx-auto px-4 md:px-6 max-w-3xl">
          <h1 className="text-3xl md:text-5xl font-bold text-slate-900 mb-4 leading-tight">Syarat dan Ketentuan Layanan</h1>
          <p className="text-slate-500 text-sm">Terakhir diperbarui: 18 Desember 2026</p>
        </div>
      </section>
      <section className="py-10 bg-white">
        <div className="container mx-auto px-4 md:px-6 max-w-3xl space-y-8">
          {SECTIONS.map((s) => (
            <div key={s.title}>
              <h2 className="text-xl font-bold text-slate-900 mb-3">{s.title}</h2>
              {s.body?.map((p, i) => (
                <p key={i} className="text-slate-600 leading-relaxed mb-3">{p}</p>
              ))}
              {s.list && (
                <ul className="list-disc pl-6 space-y-2 text-slate-600 leading-relaxed mb-3">
                  {s.list.map((li, i) => <li key={i}>{li}</li>)}
                </ul>
              )}
            </div>
          ))}
          <div>
            <h2 className="text-xl font-bold text-slate-900 mb-3">12. Kontak</h2>
            <p className="text-slate-600 leading-relaxed">
              {BUSINESS.name}<br />
              {BUSINESS.addressDisplay}<br />
              Email: <a href={`mailto:${BUSINESS.email}`} className="text-kaffah-blue hover:underline">{BUSINESS.email}</a><br />
              WhatsApp: <a href={BUSINESS.whatsappUrl} target="_blank" rel="noopener noreferrer" className="text-kaffah-blue hover:underline">{BUSINESS.whatsappDisplay}</a>
            </p>
          </div>
        </div>
      </section>
    </main>
    <Footer />
  </div>
);

export default SyaratLayananPage;
