// Pengenalan suara tanpa tanda baca sering menyatukan pertanyaan terapis dan jawaban pasien dalam satu
// baris panjang. Jeda bicara terlihat dari hasil sementara yang berhenti bertambah, jadi jeda itu dipakai
// untuk memotong baris saat hasil akhirnya datang.

export const JEDA_MS = 1200;

const kata = (t) => String(t || '').trim().split(/\s+/).filter(Boolean);

export const buatPencatatJeda = (jarak = JEDA_MS) => {
  let lama = [];
  let terakhir = 0;
  let tanda = [];
  return {
    /** Catat hasil sementara terbaru (seluruh teks yang belum final). */
    catat(teks, kini) {
      const w = kata(teks);
      if (w.length > lama.length) {
        if (lama.length && kini - terakhir >= jarak) tanda.push({ n: lama.length, akhir: lama[lama.length - 1].toLowerCase() });
        terakhir = kini;
      }
      if (w.length) lama = w;
    },
    /** Teks final dengan baris baru di tiap jeda. Jeda yang katanya tidak cocok lagi dilewati, bukan ditebak. */
    potong(teks) {
      const w = kata(teks);
      const batas = new Set();
      tanda.forEach(({ n, akhir }) => {
        const at = [n, n - 1, n + 1].find((x) => x > 0 && x < w.length && w[x - 1].toLowerCase() === akhir);
        if (at) batas.add(at);
      });
      lama = [];
      tanda = [];
      return w.map((x, i) => `${i === 0 ? '' : batas.has(i) ? '\n' : ' '}${x}`).join('');
    },
  };
};
