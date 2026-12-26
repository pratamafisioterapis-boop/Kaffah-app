// Status tiap bagian SOAP (S, O, A, P) untuk judul bagian yang mengecil. Sumbernya sama dengan pengecekan simpan,
// jadi bagian yang akan ditolak saat disimpan tidak pernah ditulis "Lengkap". Uji: node scripts/test-status-soap.mjs

const BELUM_ADA_ISI = ['asal', 's_skor', 's_nama', 'o_skor', 'o_nama']; // kode temuan cekSoap.js yang berarti belum diisi
export const LABEL_STATUS = { kosong: 'Kosong', kurang: 'Belum lengkap', betulkan: 'Betulkan', lengkap: 'Lengkap' };

/**
 * @param terisi  bagian sudah ada tulisannya
 * @param kurang  isian wajib di bagian ini yang belum diisi, mis. ['skrining red flag']
 * @param temuan  temuan cekSoap.js milik bagian ini; hanya yang 'tolak' menahan simpan
 * @returns { kode: 'kosong' | 'kurang' | 'betulkan' | 'lengkap', pesan, tanpaIsi: isinya sendiri belum ada }
 */
export const statusBagian = ({ terisi, kurang = [], temuan = [] }) => {
  if (!terisi) return { kode: 'kosong', pesan: '', tanpaIsi: true };
  const tolak = temuan.filter((t) => t.tingkat === 'tolak'), belum = tolak.find((t) => BELUM_ADA_ISI.includes(t.kode));
  if (belum) return { kode: 'kurang', pesan: belum.pesan, tanpaIsi: true };
  if (kurang.length) return { kode: 'kurang', pesan: `Kurang: ${kurang.join(', ')}`, tanpaIsi: false };
  if (tolak.length) return { kode: 'betulkan', pesan: tolak[0].pesan, tanpaIsi: false };
  return { kode: 'lengkap', pesan: '', tanpaIsi: false };
};

/** Isi bagian dalam satu baris, untuk judul bagian yang mengecil. Baris yang hanya judul ("Palpasi :") dilewati. */
export const cuplikan = (teks) => String(teks || '').replace(/\*\*/g, '').split('\n').map((b) => b.replace(/^\s*[-•]\s*/, '').trim()).filter((b) => b && !/:$/.test(b)).join(' · ').slice(0, 160);
