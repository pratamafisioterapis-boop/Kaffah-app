// Bunyi timer: tiap tahap punya karakter sendiri supaya dikenali tanpa melihat layar.
// Semua nada di atas 300 Hz karena pengeras suara HP lemah di nada rendah.
//   prepare  dua ketukan kayu, nada tetap          work    tiga nada naik, terang dan tegas
//   rest     dua nada lonceng turun, lembut        setrest gong panjang, dipukul dua kali
//   cooldown tiga nada harpa turun pelan           selesai  lagu pendek naik
const LONCENG = [[1, 1], [2, 0.22], [3, 0.07]], GONG = [[1, 1], [1.51, 0.5], [2.76, 0.42], [4.1, 0.16]], KAYU = [[1, 1], [2.6, 0.3]], TERANG = [[1, 1], [2, 0.5], [3, 0.3], [4, 0.14]];
// [frekuensi, mulai, lama, kuat, warna, serangan]
const BUNYI = {
  prepare: [[620, 0, 0.13, 0.55, KAYU], [620, 0.2, 0.13, 0.55, KAYU]],
  work: [[784, 0, 0.13, 0.34, TERANG], [988, 0.13, 0.13, 0.34, TERANG], [1319, 0.26, 0.62, 0.42, TERANG]],
  rest: [[880, 0, 0.8, 0.34, LONCENG], [587, 0.24, 1.2, 0.36, LONCENG]],
  setrest: [[349, 0, 1.5, 0.46, GONG], [349, 0.62, 2.2, 0.46, GONG]],
  cooldown: [[784, 0, 1, 0.24, LONCENG, 0.05], [659, 0.32, 1, 0.24, LONCENG, 0.05], [523, 0.64, 1.5, 0.26, LONCENG, 0.05]],
  selesai: [[523, 0, 0.5, 0.3, LONCENG], [659, 0.14, 0.5, 0.3, LONCENG], [784, 0.28, 0.5, 0.3, LONCENG], [1047, 0.42, 0.9, 0.34, LONCENG], [784, 0.42, 0.9, 0.16, LONCENG]],
  // hitungan 3 detik terakhir: tinggi = bersiap bergerak, rendah = sebentar lagi berhenti
  tikGerak: [[1319, 0, 0.12, 0.55, LONCENG]], tikHenti: [[494, 0, 0.13, 0.62, KAYU]],
};
export const GETAR = { prepare: [60, 90, 60], work: [320], rest: [110, 90, 110], setrest: [110, 80, 110, 80, 110], cooldown: [180, 120, 90], selesai: [200, 100, 200, 100, 300] };

const pusat = new WeakMap();
const keluaran = (c) => { if (!pusat.has(c)) { const k = c.createDynamicsCompressor(); k.threshold.value = -10; k.ratio.value = 6; k.attack.value = 0.002; k.release.value = 0.12; k.connect(c.destination); pusat.set(c, k); } return pusat.get(c); };
export const mainkan = (c, jenis, mulai = c.currentTime) => (BUNYI[jenis] || BUNYI.rest).forEach(([f, t0, lama, kuat, warna, serang = 0.008]) => warna.forEach(([m, a], i) => {
  const o = c.createOscillator(), g = c.createGain(), t = mulai + t0, l = lama / (1 + i * 0.35); o.frequency.value = f * m;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kuat * a, t + serang); g.gain.exponentialRampToValueAtTime(0.0001, t + serang + l);
  o.connect(g); g.connect(keluaran(c)); o.start(t); o.stop(t + serang + l + 0.02);
}));
