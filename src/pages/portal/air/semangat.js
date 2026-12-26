// Satu kalimat di bawah sapaan. Isinya dari keadaan pasien hari ini, bukan kutipan motivasi:
// tanpa tanda seru, tanpa janji sembuh, dan tidak menyemangati berlatih saat nyerinya berat.
const pilihHarian = (l, tgl) => l[Math.floor((tgl.getTime() - tgl.getTimezoneOffset() * 60000) / 864e5) % l.length];

/** n skala utama sekarang (null = belum diisi atau ukurannya bukan skala), nama skalanya, kabar = perubahan ukuran yang bukan skala, seri nilainya per sesi, beruntun hari latihan, sesi = jam sesi bila hari ini. */
export const kalimat = ({ n, selesai = 0, total = 0, seri = [], nama = 'Nyeri', kabar = null, beruntun = 0, sesi, kini = new Date() }) => {
  if (n >= 7) return 'Pelan-pelan saja, tidak perlu dipaksakan.';
  if (total && selesai >= total) return 'Latihan hari ini tuntas. Selamat beristirahat.';
  if (sesi) return `Sampai jumpa di sesi pukul ${sesi}.`;
  if (selesai) return total - selesai === 1 ? 'Tinggal satu latihan lagi.' : `${selesai} latihan sudah selesai. Bagus.`;
  const l = [], turun = seri.length > 1 ? seri[0] - seri[seri.length - 1] : 0;
  // turun hanya disebut bila skala sekarang memang tidak naik lagi
  if (turun >= 2 && (n == null || n <= seri[seri.length - 1])) l.push(`${nama} sudah turun ${turun} poin. Teruskan.`);
  if (kabar?.arah > 0) l.push(`${kabar.judul}. Teruskan.`);
  if (total && beruntun > 1) l.push(`Sudah ${beruntun} hari berturut-turut berlatih.`);
  if (total) l.push('Mulai dari satu latihan dulu.', 'Sedikit setiap hari sudah cukup.');
  return l.length ? pilihHarian(l, kini) : 'Semoga hari ini terasa lebih ringan.';
};
