import { freqLabel } from '@/lib/exerciseFreq';
import { jsPDF } from 'jspdf';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { BUSINESS } from '@/lib/businessInfo';
import { mergeLists } from '@/lib/educationMerge';
import { findGlossaryEntry } from '@/lib/soapGlossary';
import { pilahSaran, susunLaporan } from '@/lib/laporanTerapi/isi';
import { pisahSkala, pisahWajah, SKALA } from '@/lib/ukuranUtama';
import { cm, GAMBAR, lawan, pisahLingkar } from '@/lib/lingkarTungkai';
import { LAMBANG, TULISAN } from '@/lib/laporanTerapi/logo';

// PDF "Laporan Terapi" untuk pasien klinik Kaffah: sampul, kondisi dan hasil pemeriksaan, latihan di rumah, lalu setelah pulang.
// Isinya dari SOAP yang sudah dibuat terapis (src/lib/laporanTerapi/isi.js); istilah medis disertai arti sederhana di tempatnya.
// Warna rata tanpa gradasi dan tanpa transparansi: sebagian penampil PDF menggambarnya dengan warna yang salah.

const DEEP = [2, 43, 87];
const NAVY = [4, 70, 135];
const SKY = [0, 169, 236];
const MALAM = [0, 23, 58];
const INK = [27, 43, 61];
const MUTED = [85, 104, 124];
const LINE = [201, 214, 227];
const SOFT = [238, 242, 246];
const PUTIH = [255, 255, 255];
const GREEN = [21, 128, 61];
const RED = [176, 32, 26];

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 16;
const CONTENT_W = PAGE_W - MARGIN * 2;
const KANAN = PAGE_W - MARGIN;
const TOP = 12;
const BOTTOM = PAGE_H - 17;
const PT = 0.3528;

// Font tertanam hanya berisi huruf Latin-1: tanda lain diganti yang setara atau dibuang.
const clean = (s) =>
  String(s ?? '')
    .replace(/\*\*/g, '')
    .replace(/≤\s*/g, 'maksimal ')
    .replace(/≥\s*/g, 'minimal ')
    .replace(/→/g, 'menjadi')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/[•●▪·]/g, '-')
    .replace(/\u00a0/g, ' ')
    .replace(/\(\.{3,}\)/g, '-')
    .replace(/[^\n\t\x20-\x7E¡-ÿ]/g, '');

const tinggi = (size, rasio = 1.4) => size * PT * rasio;

// ── Parser teks SOAP (hasil template/ketikan terapis) menjadi blok terstruktur ──
export const parseClinicalText = (text) => {
  const lines = clean(text).split('\n').map((l) => l.trim()).filter((l) => l && !/^@@/.test(l));
  const isBullet = (l) => /^(-|\*)\s+\S/.test(l);
  const isKv = (l) => {
    const m = l.match(/^([^:]{2,60}?)\s*:\s+(\S.*)$/);
    return !!m && m[1].trim().split(/\s+/).length <= 7 && !/^(-|\*|\d+[.)])\s/.test(l);
  };
  const blocks = [];
  lines.forEach((line, i) => {
    const next = lines[i + 1];
    if (isBullet(line)) {
      blocks.push({ type: 'bullet', text: line.replace(/^(-|\*)\s+/, '') });
      return;
    }
    const num = line.match(/^(\d+)[.)]\s+(.*)$/);
    if (num) {
      blocks.push({ type: 'num', n: num[1], text: num[2] });
      return;
    }
    if (/^[^:]{2,60}:$/.test(line)) {
      blocks.push({ type: 'heading', text: line.replace(/:$/, '') });
      return;
    }
    if (isKv(line)) {
      const m = line.match(/^([^:]{2,60}?)\s*:\s+(\S.*)$/);
      blocks.push({ type: 'kv', label: m[1].trim(), value: m[2].trim() });
      return;
    }
    const words = line.split(/\s+/).length;
    const looksLikeTitle = words <= 5 && line.length <= 40 && !/[.!?,;]$/.test(line);
    if (looksLikeTitle && next && (isBullet(next) || isKv(next))) {
      blocks.push({ type: 'heading', text: line });
      return;
    }
    blocks.push({ type: 'para', text: line });
  });
  return blocks;
};

const formatVisitDate = (value) => {
  if (!value) return '-';
  try {
    const d = /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? new Date(`${value}T00:00:00`) : new Date(value);
    return format(d, 'd MMMM yyyy', { locale: idLocale });
  } catch (_e) {
    return '-';
  }
};

const safeFileName = (s) => clean(s).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'Pasien';

// ── Aset: huruf dan latar sampul ──
const HURUF = { ringan: 300, biasa: 400, tebal: 600 };
let aset = null;
const base64 = async (url, tipe) => {
  const res = await fetch(url);
  // Alamat yang salah dijawab halaman HTML oleh server, bukan 404.
  if (!res.ok || /text\/html/.test(res.headers.get('content-type') || '')) throw new Error(`${tipe} laporan tidak bisa dimuat`);
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onloadend = () => (r.result ? resolve(String(r.result).split(',')[1]) : reject(r.error));
    r.readAsDataURL(blob);
  });
};
/** Dimuat sekali per kunjungan halaman; bila gagal, percobaan berikutnya memuat ulang. */
export const muatAsetLaporan = () => {
  aset ||= Promise.all([
    base64('/laporan-terapi/sampul.jpg', 'Sampul'),
    // Gambar tungkai hanya pelengkap tabel ukuran: gagal dimuat, laporannya tetap jadi.
    Promise.all(['kanan', 'kiri'].map((s) => base64(`/laporan-terapi/tungkai-${s}.jpg`, 'Gambar').then((d) => [s, `data:image/jpeg;base64,${d}`]))).then(Object.fromEntries).catch(() => ({})),
    ...Object.entries(HURUF).map(([k, w]) => base64(`/laporan-terapi/HankenGrotesk-${w}.ttf`, 'Huruf').then((d) => [k, d])),
  ]).then(([sampul, tungkai, ...huruf]) => ({ sampul: `data:image/jpeg;base64,${sampul}`, tungkai, huruf: Object.fromEntries(huruf) }))
    .catch((err) => { aset = null; throw err; });
  return aset;
};

// ── Pembantu gambar halaman ──
const gambarJalur = (doc, d, kotak, x, y, skala, warna) => {
  doc.setFillColor(...warna);
  const px = (v) => x + (v - kotak[0]) * skala;
  const py = (v) => y + (v - kotak[1]) * skala;
  (d.match(/[MLCZ][^MLCZ]*/g) || []).forEach((bagian) => {
    const n = (bagian.slice(1).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
    if (bagian[0] === 'M') doc.moveTo(px(n[0]), py(n[1]));
    else if (bagian[0] === 'Z') doc.close();
    else if (bagian[0] === 'L') for (let i = 0; i < n.length; i += 2) doc.lineTo(px(n[i]), py(n[i + 1]));
    else for (let i = 0; i < n.length; i += 6) doc.curveTo(px(n[i]), py(n[i + 1]), px(n[i + 2]), py(n[i + 3]), px(n[i + 4]), py(n[i + 5]));
  });
  doc.fillEvenOdd();
};
/** Lambang K setinggi h mm; mengembalikan lebarnya. */
const gambarLambang = (doc, x, y, h, gelap) => {
  const s = h / LAMBANG.kotak[3];
  gambarJalur(doc, LAMBANG.huruf, LAMBANG.kotak, x, y, s, SKY);
  gambarJalur(doc, LAMBANG.tulang, LAMBANG.kotak, x, y, s, gelap ? PUTIH : NAVY);
  return LAMBANG.kotak[2] * s;
};
const gambarLogo = (doc, x, y, h, gelap) => {
  const w = gambarLambang(doc, x, y, h, gelap);
  const hT = h * 0.67;
  const s = hT / TULISAN.kotak[3];
  const xT = x + w + h * 0.18;
  gambarJalur(doc, TULISAN.nama, TULISAN.kotak, xT, y + (h - hT) / 2, s, gelap ? PUTIH : SKY);
  gambarJalur(doc, TULISAN.bidang, TULISAN.kotak, xT, y + (h - hT) / 2, s, gelap ? PUTIH : NAVY);
};

class Layout {
  constructor(doc) {
    this.doc = doc;
    this.y = TOP;
  }

  huruf(w, size) {
    this.doc.setFont('Hanken', w);
    this.doc.setFontSize(size);
  }

  pecah(str, lebar, size, w = 'biasa') {
    this.huruf(w, size);
    return this.doc.splitTextToSize(clean(str), lebar);
  }

  // Satu baris; y = tepi atas huruf.
  tulis(str, x, y, size, { w = 'biasa', color = INK, align = 'left', rapat = 0 } = {}) {
    this.huruf(w, size);
    this.doc.setTextColor(...color);
    this.doc.text(str, x, y + size * PT * 0.95, { align, ...(rapat ? { charSpace: rapat } : {}) });
  }

  halamanBaru(judul) {
    this.doc.addPage();
    this.y = TOP;
    gambarLambang(this.doc, KANAN - 7.5, TOP, 13);
    if (judul) {
      this.tulis(judul, MARGIN, TOP + 0.5, 30, { w: 'ringan', color: DEEP, rapat: -0.25 });
      this.y = TOP + 18;
    } else this.y = TOP + 19;
  }

  // Bagian baru memakai halaman baru, kecuali halaman lanjutan yang masih kosong separuh.
  bagian(judul) {
    if (this.doc.getNumberOfPages() < 3 || this.y > PAGE_H * 0.42) { this.halamanBaru(judul); return; }
    this.y += 6;
    this.tulis(judul, MARGIN, this.y, 30, { w: 'ringan', color: DEEP, rapat: -0.25 });
    this.y += 17.5;
  }

  ensure(h) {
    if (this.y + h > BOTTOM) { this.halamanBaru(); return true; }
    return false;
  }

  garis(y = this.y, color = LINE, tebal = 0.2, x1 = MARGIN, x2 = KANAN) {
    this.doc.setDrawColor(...color);
    this.doc.setLineWidth(tebal);
    this.doc.line(x1, y, x2, y);
  }

  // Kolom teks: dihitung dulu (h), baru digambar. baris: [{ t, size, w, color, after, lh, tanda }]
  kolom(isi, lebar) {
    const baris = isi.filter((b) => b && clean(b.t).trim()).map((b) => {
      const o = { size: 10.5, w: 'biasa', color: INK, after: 1.2, lh: 1.42, ...b };
      const masuk = o.tanda ? 5.5 : 0;
      return { ...o, masuk, teks: this.pecah(o.t, lebar - masuk, o.size, o.w) };
    });
    const h = baris.reduce((n, b) => n + b.teks.length * tinggi(b.size, b.lh) + b.after, 0);
    const gambar = (x, y0) => {
      let y = y0;
      baris.forEach((b) => {
        if (b.tanda) this.tanda(b.tanda, x, y + b.size * PT * 0.62);
        b.teks.forEach((t) => { this.tulis(t, x + b.masuk, y, b.size, b); y += tinggi(b.size, b.lh); });
        y += b.after;
      });
      return y;
    };
    return { h, gambar };
  }

  // Tanda di depan butir; y = tengah huruf.
  tanda(jenis, x, y) {
    const { doc } = this;
    if (jenis === 'ok') {
      doc.setDrawColor(...SKY);
      doc.setLineWidth(0.6);
      doc.line(x + 0.4, y, x + 1.5, y + 1.1);
      doc.line(x + 1.5, y + 1.1, x + 3.6, y - 1.2);
    } else if (jenis === 'tujuan') {
      doc.setDrawColor(...SKY);
      doc.setLineWidth(0.55);
      doc.circle(x + 1.7, y, 1.4, 'S');
    } else {
      doc.setFillColor(...(jenis === 'jangan' ? RED : NAVY));
      doc.rect(x, y - 0.3, 2.8, 0.6, 'F');
    }
  }

  // Teks panjang selebar halaman, boleh terbagi ke halaman berikutnya.
  para(str, { size = 10.5, w = 'biasa', color = INK, after = 2 } = {}) {
    this.pecah(str, CONTENT_W, size, w).forEach((t) => {
      this.ensure(tinggi(size));
      this.tulis(t, MARGIN, this.y, size, { w, color });
      this.y += tinggi(size);
    });
    this.y += after;
  }

  h2(judul, { ruang = 20, color = DEEP } = {}) {
    this.ensure(8 + ruang);
    this.tulis(clean(judul), MARGIN, this.y, 14, { w: 'tebal', color, rapat: -0.05 });
    this.y += 8;
  }

  // Dua kolom berjudul berdampingan. Kolom kosong dilewati; satu kolom memakai seluruh lebar. Terlalu panjang: ditumpuk.
  duaKolom(kolom) {
    const ada = kolom.filter((k) => k && k.isi.some((b) => clean(b.t).trim()));
    if (!ada.length) return;
    const gap = 10;
    const lebar = ada.length > 1 ? (CONTENT_W - gap) / 2 : CONTENT_W;
    const siap = ada.map((k) => this.kolom([{ t: k.judul, size: 14, w: 'tebal', color: DEEP, after: 1.6 }, ...k.isi], lebar));
    const h = Math.max(...siap.map((k) => k.h));
    if (h > BOTTOM - TOP - 25) {
      ada.forEach((k) => {
        this.h2(k.judul);
        k.isi.forEach((b) => {
          const satu = this.kolom([b], CONTENT_W);
          this.ensure(satu.h);
          this.y = satu.gambar(MARGIN, this.y);
        });
        this.y += 4;
      });
      return;
    }
    this.ensure(h);
    siap.forEach((k, i) => k.gambar(MARGIN + i * (lebar + gap), this.y));
    this.y += h + 5;
  }

  // Tabel tipis: kepala: [judul], lebar: [mm], baris: [[sel]]; sel = teks atau { t, w, color }.
  tabel(kepala, lebar, baris, x0 = MARGIN) {
    const x = lebar.map((_, i) => x0 + lebar.slice(0, i).reduce((a, b) => a + b, 0));
    const judul = () => {
      kepala.forEach((t, i) => this.tulis(t, x[i], this.y, 9, { color: MUTED }));
      this.y += 5.4;
      this.garis(this.y, LINE, 0.2, x0);
    };
    if (kepala.length) judul();
    baris.forEach((sel) => {
      const kol = sel.map((c, i) => this.kolom([{ size: 10, lh: 1.35, after: 0, ...(typeof c === 'string' ? { t: c } : c) }], lebar[i] - 3));
      const h = Math.max(...kol.map((k) => k.h)) + 2.6;
      if (this.ensure(h) && kepala.length) judul();
      kol.forEach((k, i) => k.gambar(x[i], this.y + 1.2));
      this.y += h;
      this.garis(this.y, LINE, 0.2, x0);
    });
    this.y += 6;
  }

  // Pita selebar halaman dengan latar rata.
  pita(h, warna = SOFT) {
    this.ensure(h);
    this.doc.setFillColor(...warna);
    this.doc.rect(0, this.y, PAGE_W + 1, h, 'F');
    return this.y;
  }

  // Ukuran ilustrasi kasus: dihitung dulu supaya gambar, arti angka, dan penjelasannya tetap di satu halaman.
  ukurIlustrasi(il) {
    const { doc } = this;
    const gap = 4;
    const lebar = (CONTENT_W - gap) / 2;
    const tinggiGambar = lebar * il.rasio;
    doc.setFont('Hanken', 'biasa');
    doc.setFontSize(8.5);
    const arti = il.bagian.map((b) => doc.splitTextToSize(clean(b.arti), lebar - 8));
    const baris = [];
    for (let i = 0; i < arti.length; i += 2) {
      baris.push(Math.max(...arti.slice(i, i + 2).map((l) => tinggi(9) + l.length * tinggi(8.5) + 2)));
    }
    doc.setFontSize(9);
    const isi = doc.splitTextToSize(clean(il.ringkas), CONTENT_W);
    const tinggiIsi = isi.length * tinggi(9) + 2;
    const total = 8 + tinggiGambar + 4 + baris.reduce((a, b) => a + b, 0) + tinggiIsi + 12;
    return { gap, lebar, tinggiGambar, arti, baris, isi, tinggiIsi, total };
  }

  // Ilustrasi kasus: panel Normal dan panel sakit dengan angka yang sama, arti tiap angka, lalu "Yang terjadi".
  illustration(il) {
    const { doc } = this;
    const { gap, lebar, tinggiGambar, arti, baris, isi, tinggiIsi, total } = this.ukurIlustrasi(il);
    const kepala = 8;
    this.ensure(total);
    const top = this.y;
    [[il.normal, 'Normal', GREEN], [il.sakit, il.judul, RED]].forEach(([g, judul, warna], i) => {
      const x = MARGIN + i * (lebar + gap);
      doc.addImage(g.src, 'JPEG', x, top + kepala, lebar, tinggiGambar);
      doc.setFillColor(...warna);
      doc.rect(x, top, lebar, kepala, 'F');
      doc.setDrawColor(...warna);
      doc.setLineWidth(0.4);
      doc.rect(x, top, lebar, kepala + tinggiGambar, 'S');
      doc.setFont('Hanken', 'tebal');
      doc.setFontSize(10);
      doc.setTextColor(255, 255, 255);
      doc.text(clean(judul), x + lebar / 2, top + 5.4, { align: 'center' });
      il.bagian.forEach((b, k) => {
        const t = g.titik[k];
        if (!t) return; // bagian sakit tidak ada pada panel Normal
        const [px, py] = [x + t[0] * lebar, top + kepala + t[1] * tinggiGambar];
        const [nx, ny] = [x + b.di[0] * lebar, top + kepala + b.di[1] * tinggiGambar];
        const c = b.panas ? RED : NAVY;
        doc.setDrawColor(...c);
        doc.setFillColor(...c);
        doc.setLineWidth(0.35);
        doc.line(nx, ny, px, py);
        doc.circle(px, py, 0.8, 'F');
        doc.circle(nx, ny, 2.6, 'F');
        doc.setFontSize(8.5);
        doc.text(String(k + 1), nx, ny + 1.05, { align: 'center' });
      });
    });
    this.y = top + kepala + tinggiGambar + 4;

    il.bagian.forEach((b, k) => {
      const y = this.y;
      const x = MARGIN + (k % 2) * (lebar + gap);
      const c = b.panas ? RED : NAVY;
      doc.setFillColor(...c);
      doc.circle(x + 2.6, y + 2.3, 2.3, 'F');
      doc.setFont('Hanken', 'tebal');
      doc.setFontSize(8);
      doc.setTextColor(255, 255, 255);
      doc.text(String(k + 1), x + 2.6, y + 3.3, { align: 'center' });
      this.tulis(clean(b.nama), x + 7, this.y, 9, { w: 'tebal', color: c });
      this.y += tinggi(9);
      arti[k].forEach((l) => { this.tulis(l, x + 7, this.y, 8.5); this.y += tinggi(8.5); });
      this.y = k % 2 || k === il.bagian.length - 1 ? y + baris[Math.floor(k / 2)] : y;
    });

    this.y += 1;
    isi.forEach((l) => { this.tulis(l, MARGIN, this.y, 9); this.y += tinggi(9); });
    this.y += 2;
    this.tulis(CATATAN_GAMBAR, MARGIN, this.y, 7.5, { color: MUTED });
    this.y += tinggi(7.5);
    this.tulis('Model: Z-Anatomy dan BodyParts3D (c) DBCLS, diadaptasi, lisensi CC BY-SA 4.0.', MARGIN, this.y, 7.5, { color: MUTED });
    this.y += 8;
  }
}

const CATATAN_GAMBAR = 'Gambar ilustrasi, bukan foto atau pindaian tubuh Anda. Sisi dan beratnya keluhan dapat berbeda.';

// ── Sampul ──
const drawCover = (doc, L, { sampul, patientName, visitDate, diagnosisText, therapistName, label }) => {
  doc.setFillColor(...MALAM);
  doc.rect(0, 0, PAGE_W + 1, PAGE_H + 1, 'F');
  doc.addImage(sampul, 'JPEG', 0, 0, PAGE_W + 0.2, PAGE_H + 0.2);
  gambarLogo(doc, 17, 17, 23, true);
  L.tulis('Laporan', 16, 72, 60, { w: 'ringan', color: PUTIH, rapat: -0.6 });
  L.tulis('terapi', 16, 93.2, 60, { w: 'ringan', color: PUTIH, rapat: -0.6 });
  L.tulis(label, 17, 119, 14, { color: [207, 232, 248] });

  // Nama atau diagnosa yang panjang turun baris; kotaknya tumbuh ke atas, bukan terpotong.
  const lebar = [76, 92];
  const kol = [[['Pasien', patientName], ['Diagnosis', diagnosisText]], [['Tanggal', visitDate], ['Fisioterapis', therapistName]]];
  const siap = kol.map((baris) => baris.map(([l, v], i) => {
    const isi = clean(v) || '-';
    const size = L.pecah(isi, lebar[i], 17, 'tebal').length > 2 ? 13 : 17;
    return L.kolom([{ t: l, size: 12, color: [169, 211, 239], after: 0, lh: 1.3 }, { t: isi, size, w: 'tebal', color: PUTIH, after: 0, lh: 1.2 }], lebar[i]);
  }));
  const h = siap.map((b) => Math.max(...b.map((k) => k.h)));
  let y = PAGE_H - 15 - h[0] - h[1] - 5;
  L.garis(y - 5, [140, 152, 168], 0.3, 17, PAGE_W - 17);
  siap.forEach((b, i) => { b.forEach((k, j) => k.gambar(17 + j * 84, y)); y += h[i] + 5; });
};

// ── Halaman kondisi ──
const drawIdentitas = (doc, L, { patientName, visitDate, therapistName, label }) => {
  gambarLogo(doc, MARGIN, TOP, 15);
  L.tulis('Laporan terapi', KANAN, TOP + 2.5, 10, { color: MUTED, align: 'right' });
  L.tulis(label, KANAN, TOP + 7.8, 10, { w: 'tebal', align: 'right' });
  L.y = TOP + 20;
  L.garis(L.y, DEEP, 0.25);
  const lebar = [68, 46, 64];
  const kol = [['Nama pasien', patientName], ['Tanggal kunjungan', visitDate], ['Fisioterapis', therapistName]]
    .map(([l, v], i) => L.kolom([{ t: l, size: 9, color: MUTED, after: 0.3 }, { t: clean(v) || '-', w: 'tebal', after: 0, lh: 1.3 }], lebar[i] - 4));
  const h = Math.max(...kol.map((k) => k.h));
  kol.forEach((k, i) => k.gambar(MARGIN + [0, 68, 114][i], L.y + 2.6));
  L.y += h + 5;
  L.garis();
  L.y += 6;
};

const daftar = (items, tanda, lain = {}) => items.map((t) => ({ t, tanda, ...lain }));

// Satu diagnosa: gambar di kiri; nama, yang terjadi, dan (kunjungan pertama) penyebabnya di kanan.
const drawKasus = (doc, L, { nama, il, penjelasan: c, pertama, utama }) => {
  const adaTeks = !!c?.overview;
  const satu = il?.src;
  const kiri = satu ? (utama ? 56 : 46) : 0;
  const x = MARGIN + (kiri ? kiri + 9 : 0);
  const kanan = L.kolom([
    { t: nama, size: utama ? 21 : 17, w: 'ringan', color: DEEP, lh: 1.15, after: 2.4 },
    { t: adaTeks ? c.overview : (satu ? il.ringkas : ''), size: 10.5, after: 2.4 },
    ...(pertama && adaTeks && c.causes?.length ? [{ t: 'Penyebab', w: 'tebal', color: NAVY, after: 0.2 }, ...daftar(c.causes, 'butir', { size: 10, after: 0.6 })] : []),
    ...(pertama && adaTeks && c.risks?.length ? [{ t: 'Faktor risiko', w: 'tebal', color: NAVY, after: 0.2 }, ...daftar(c.risks, 'butir', { size: 10, after: 0.6 })] : []),
  ], CONTENT_W - (x - MARGIN));
  const bawah = satu ? L.kolom([{ t: `Bagian merah: ${il.merah}.`, size: 9, after: 0.6 }, { t: CATATAN_GAMBAR, size: 7.5, color: MUTED, after: 0 }], kiri) : null;
  const h = Math.max(kanan.h, satu ? kiri + 2 + bawah.h : 0);
  L.ensure(Math.min(h, 200));
  const top = L.y;
  if (satu) {
    doc.addImage(il.src, 'JPEG', MARGIN, top, kiri, kiri);
    bawah.gambar(MARGIN, top + kiri + 2);
  }
  kanan.gambar(x, top);
  L.y = top + h + 4;
  if (il?.normal) L.illustration({ ...il, ringkas: adaTeks ? '' : il.ringkas });
  if (!adaTeks) return;
  if (pertama && c.mechanism) L.para(c.mechanism, { size: 10 });
  const pmids = (c.refs || []).map((r) => r.pmid).filter(Boolean);
  if (pmids.length) L.para(`Rujukan ilmiah (PubMed): ${pmids.join(', ')}`, { size: 8, color: MUTED });
};

// Lingkar tungkai: gambar kaki dengan garis ukurnya, tabel tiap titik, lalu artinya untuk lutut, paha, dan betis.
const drawLingkar = (doc, L, k, gambar) => {
  const lebar = 28, s = lebar / GAMBAR.lebar, tinggiGambar = GAMBAR.tinggi * s, adaAwal = k.titik.some((t) => t.awal), adaSehat = !k.dua && k.titik.some((t) => t.kini.sehat != null);
  L.ensure(8 + Math.max(gambar ? tinggiGambar + 5 : 0, 7.4 * (k.titik.length + 1)) + 12);
  L.h2(`Ukuran lingkar kaki ${k.sisi}`);
  const atas = L.y, x0 = gambar ? MARGIN + lebar + 8 : MARGIN;
  if (gambar) {
    doc.addImage(gambar, 'JPEG', MARGIN, atas, lebar, tinggiGambar);
    k.titik.forEach((t) => {
      const tepi = GAMBAR.tepi[t.jarak], [a, b] = k.sisi === 'kiri' ? [GAMBAR.lebar - tepi[1], GAMBAR.lebar - tepi[0]] : tepi;
      L.garis(atas + GAMBAR.y(t.jarak) * s, t.jarak ? SKY : DEEP, t.jarak ? 0.5 : 0.8, MARGIN + a * s, MARGIN + b * s);
    });
    ['Gambar: Z-Anatomy,', 'BodyParts3D, CC BY-SA 4.0'].forEach((t, i) => L.tulis(t, MARGIN, atas + tinggiGambar + 1 + i * 2.2, 5, { color: MUTED }));
  }
  const kolom = [['Titik ukur', 1.3], ...(adaAwal ? [['Awal', 1]] : []), ['Sekarang', 1], ...(adaSehat ? [[`Kaki ${lawan(k.sisi)}`, 1]] : [])], satuan = (KANAN - x0) / kolom.reduce((n, [, w]) => n + w, 0);
  L.tabel(kolom.map(([t]) => t), kolom.map(([, w]) => w * satuan), k.titik.map((t) => [
    t.nama, ...(adaAwal ? [{ t: t.awal ? cm(t.awal.nilai) : '-', color: MUTED }] : []), { t: cm(t.kini.nilai), w: 'tebal' }, ...(adaSehat ? [t.kini.sehat == null ? '-' : cm(t.kini.sehat)] : []),
  ]), x0);
  if (gambar) L.y = Math.max(L.y, atas + tinggiGambar + 9);
  k.zona.forEach((z) => {
    const isi = L.kolom([{ t: `${z.nama}: ${z.judul}. ${z.kalimat}`, tanda: 'butir' }], CONTENT_W);
    L.ensure(isi.h);
    L.y = isi.gambar(MARGIN, L.y);
  });
  L.y += 5;
};

const drawSkala = (doc, L, { kini, awal, kunci = 'nyeri' }, pertama) => {
  const { nama, kata } = SKALA[kunci], ujung = kunci === 'nyeri' ? 'Nyeri terberat' : kata[10];
  const h = 27;
  const top = L.pita(h);
  const [satu, dua] = awal === null ? [`${nama} hari ini`, `${kini} dari 10`]
    : kini === awal ? [`${nama} masih`, `${kini} dari 10`] : [kini < awal ? `${nama} turun dari` : `${nama} naik dari`, `${awal} menjadi ${kini}`];
  L.tulis(satu, MARGIN, top + 4.5, 14, { w: 'tebal', color: DEEP });
  L.tulis(dua, MARGIN, top + 10.6, 14, { w: 'tebal', color: DEEP });
  L.tulis(pertama ? 'Titik awal untuk kunjungan berikutnya' : 'Skala 0 sampai 10', MARGIN, top + 18, 9, { color: MUTED });
  const x0 = MARGIN + 72;
  const w = KANAN - 2 - x0;
  const px = (n) => x0 + (w * n) / 10;
  const y = top + 13;
  L.garis(y, [172, 197, 220], 0.9, x0, px(10));
  if (awal !== null && awal !== kini) L.garis(y, kini < awal ? SKY : RED, 1.3, px(Math.min(awal, kini)), px(Math.max(awal, kini)));
  for (let n = 0; n <= 10; n += 1) {
    if (n !== kini && n !== awal) { doc.setFillColor(172, 197, 220); doc.circle(px(n), y, 0.7, 'F'); }
    L.tulis(String(n), px(n), y + 3.4, 8, { align: 'center', color: MUTED });
  }
  L.tulis(kata[0], px(0), y + 7.6, 8, { color: MUTED });
  L.tulis(ujung, px(10) + 2, y + 7.6, 8, { color: MUTED, align: 'right' });
  const titik = (n, isi) => {
    doc.setDrawColor(...(isi ? SOFT : MUTED));
    doc.setLineWidth(0.6);
    doc.setFillColor(...(isi ? NAVY : PUTIH));
    doc.circle(px(n), y, isi ? 2.4 : 1.9, 'FD');
  };
  if (awal !== null && awal !== kini) {
    titik(awal, false);
    // Angka berdekatan: tulisannya menjauh supaya tidak bertumpuk.
    const kiri = awal < kini;
    L.tulis(`Awal ${awal}`, px(awal) + (kiri ? 2 : -2), y - 8, 9, { color: MUTED, align: kiri ? 'right' : 'left' });
    titik(kini, true);
    L.tulis(`Sekarang ${kini}`, px(kini) + (kiri ? -2 : 2), y - 8, 9.5, { w: 'tebal', color: NAVY, align: kiri ? 'left' : 'right' });
  } else {
    titik(kini, true);
    L.tulis(`${pertama || awal === null ? 'Hari ini' : 'Sekarang'} ${kini}`, px(kini), y - 8, 9.5, { w: 'tebal', color: NAVY, align: kini > 9 ? 'right' : kini < 1 ? 'left' : 'center' });
  }
  L.y = top + h + 7;
};

const renderBlocks = (L, blocks) => {
  let kv = [];
  const habis = () => { if (kv.length) L.tabel([], [70, CONTENT_W - 70], kv.map((b) => [b.label, { t: b.value, w: 'tebal' }])); kv = []; };
  blocks.forEach((b) => {
    if (b.type === 'kv') { kv.push(b); return; }
    habis();
    if (b.type === 'para') { L.para(b.text); return; }
    const k = b.type === 'heading' ? L.kolom([{ t: b.text, w: 'tebal', color: NAVY }], CONTENT_W)
      : L.kolom([{ t: b.type === 'num' ? `${b.n}. ${b.text}` : b.text, tanda: b.type === 'num' ? null : 'butir' }], CONTENT_W);
    L.ensure(k.h + (b.type === 'heading' ? 8 : 0));
    L.y = k.gambar(MARGIN, L.y);
  });
  habis();
  L.y += 4;
};

// ── Latihan ──
const KOL_LATIHAN = 44;
const drawLatihan = (doc, L, { nama, dosis, jadwal, cara, perhatian, gambar = [] }) => {
  const x = MARGIN + KOL_LATIHAN + 6;
  const lebar = KANAN - x;
  const kiri = L.kolom([
    { t: nama, size: 12.5, w: 'tebal', color: DEEP, lh: 1.22, after: 2 },
    { t: dosis, size: 12.5, w: 'biasa', lh: 1.25, after: 1 },
    { t: jadwal, size: 10, color: MUTED, after: 0 },
  ], KOL_LATIHAN);
  // Kotak gambar seragam 16:9, dua atau tiga per baris; gambar tidak dipotong.
  const per = gambar.length <= 1 ? 1 : gambar.length === 2 || gambar.length === 4 ? 2 : 3;
  const w = per === 1 ? 62 : (lebar - (per - 1) * 2) / per;
  const hG = (w * 9) / 16;
  const nBaris = Math.ceil(gambar.length / per);
  const teks = L.kolom([
    { t: cara, size: 10, after: 0.8 },
    { t: perhatian, size: 10, w: 'tebal', color: NAVY, after: 0 },
  ], lebar);
  const hKanan = (gambar.length ? nBaris * (hG + 2) + 0.5 : 0) + teks.h;
  const h = Math.max(kiri.h, hKanan) + 7;
  L.ensure(h);
  const top = L.y;
  L.garis(top);
  kiri.gambar(MARGIN, top + 3.4);
  gambar.forEach((src, i) => {
    const gx = x + (i % per) * (w + 2);
    const gy = top + 3.6 + Math.floor(i / per) * (hG + 2);
    const p = doc.getImageProperties(src);
    const s = Math.min((w - 1) / p.width, (hG - 1) / p.height);
    doc.addImage(src, 'JPEG', gx + (w - p.width * s) / 2, gy + (hG - p.height * s) / 2, p.width * s, p.height * s);
    doc.setDrawColor(...LINE);
    doc.setLineWidth(0.2);
    doc.roundedRect(gx, gy, w, hG, 1.6, 1.6, 'S');
    if (gambar.length > 1) {
      doc.setFillColor(...NAVY);
      doc.circle(gx + 3.6, gy + hG - 3.6, 2.3, 'F');
      L.tulis(String(i + 1), gx + 3.6, gy + hG - 5.1, 8.5, { w: 'tebal', color: PUTIH, align: 'center' });
    }
  });
  teks.gambar(x, top + 3.4 + (hKanan - teks.h));
  L.y = top + h;
};

// ── Penutup: kontak klinik ──
const TINGGI_KONTAK = 42;
const drawKontak = (doc, L) => {
  if (L.y + 4 > PAGE_H - TINGGI_KONTAK) L.halamanBaru();
  const y = PAGE_H - TINGGI_KONTAK;
  doc.setFillColor(...MALAM);
  doc.rect(0, y, PAGE_W + 1, TINGGI_KONTAK + 1, 'F');
  const terang = [207, 226, 242];
  L.kolom([
    { t: 'Jadwalkan kontrol berikutnya', size: 20, w: 'ringan', color: PUTIH, lh: 1.15, after: 2.2 },
    { t: `WhatsApp ${BUSINESS.whatsappDisplay}`, w: 'tebal', color: PUTIH, after: 0 },
  ], 78).gambar(MARGIN, y + 8.5);
  L.kolom([
    { t: BUSINESS.addressDisplay, size: 9.5, color: terang, after: 0.8 },
    ...BUSINESS.hoursDisplay.map((j) => ({ t: `${j.days} ${j.hours} WITA`, size: 9.5, color: terang, after: 0 })),
    { t: `${BUSINESS.url.replace('https://', '')}  |  @${BUSINESS.instagramUrl.split('/').filter(Boolean).pop()}`, size: 9.5, color: terang, after: 0 },
  ], 82).gambar(KANAN - 82, y + 9);
};

/**
 * data: {
 *   aset: hasil muatAsetLaporan(),
 *   patient: { full_name }, visitDate: 'yyyy-MM-dd', therapistName, diagnoses: [label],
 *   record: { subjective, objective, plan, plan_data, education },
 *   riwayat, kunjungan: lihat susunLaporan (src/lib/laporanTerapi/isi.js),
 *   setelah: baris soap_setelah_terapi atau null, vital: baris recap_vital_signs (tensi sebelum terapi) atau null,
 *   exercises: { [id]: { n, h, d, p, c } }, exerciseImages: { [id]: [dataURL JPEG] },
 *   education: { [kunci diagnosa]: { name, do, avoid, red } },
 *   caseExplanation: { [kunci diagnosa]: { overview, mechanism, causes, risks, refs } },  // hanya yang sudah direview
 *   illustrations: { [kunci diagnosa]: ilustrasi },  // dari muatIlustrasiKasus (src/lib/ilustrasiKasus)
 * }
 */
export const generateSoapPatientPDF = (data) => {
  const { aset: { sampul, huruf, tungkai }, patient, visitDate, diagnoses = [], record = {}, riwayat = [], kunjungan = null, exercises = {}, exerciseImages = {}, education = {}, caseExplanation = {}, illustrations = {}, setelah = null, vital = null } = data;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true, putOnlyUsedFonts: true });
  Object.entries(huruf).forEach(([gaya, isi]) => {
    doc.addFileToVFS(`Hanken-${gaya}.ttf`, isi);
    doc.addFont(`Hanken-${gaya}.ttf`, 'Hanken', gaya, 'Identity-H');
  });
  doc.setProperties({ title: 'Laporan Terapi', author: BUSINESS.name });
  const L = new Layout(doc);
  const planData = record.plan_data || null;
  const isi = susunLaporan({ riwayat: riwayat.length ? riwayat : [{ ...record, tanggal: visitDate, ini: true }], kunjungan, goals: planData?.goals || [], setelah, vital });
  const pertama = isi.ke === 1 && !!isi.label;
  const patientName = clean(patient?.full_name || 'Pasien');
  const kepala = { patientName, visitDate: formatVisitDate(visitDate), therapistName: clean(data.therapistName || '-'), label: isi.label };
  const eduList = Object.values(education || {}).filter(Boolean);

  drawCover(doc, L, { ...kepala, sampul, diagnosisText: diagnoses.join(', ') || '-' });

  // ── Halaman 1: kondisi ──
  doc.addPage();
  L.y = TOP;
  drawIdentitas(doc, L, kepala);
  const dipakai = new Set();
  diagnoses.forEach((nama, i) => {
    const kunci = String(nama).trim().toLowerCase();
    let il = illustrations[kunci];
    // Dua diagnosa dengan gambar yang sama: gambarnya cukup sekali.
    if (il && dipakai.has(il.gambar)) il = null;
    if (il) dipakai.add(il.gambar);
    drawKasus(doc, L, { nama, il, penjelasan: caseExplanation[kunci], pertama, utama: i === 0 });
  });

  const tabelUbah = (judul, baris) => {
    L.h2(judul, { ruang: 18 });
    if (baris.some((b) => b.awal)) L.tabel(['', 'Awal', 'Sekarang'], [66, 56, 56], baris.map((b) => [b.label, { t: b.awal || '-', color: MUTED }, { t: b.kini, w: 'tebal' }]));
    else L.tabel([], [84, 94], baris.map((b) => [b.label, { t: b.kini, w: 'tebal' }]));
  };
  // Ukuran utama diagnosanya lebih dulu, nyeri menyusul sebagai tambahan.
  isi.utama.forEach((x) => (x.u.jenis === 'skala' ? drawSkala(doc, L, { kini: x.kini, awal: x.awal, kunci: x.u.kunci }, pertama) : tabelUbah(x.u.jenis === 'wajah' ? 'Gerak wajah' : 'Kemampuan utama', x.baris)));
  if (isi.nyeri) drawSkala(doc, L, isi.nyeri, pertama);
  if (isi.setelah.length) {
    L.h2('Sebelum dan setelah terapi hari ini', { ruang: 18 });
    L.tabel(['', 'Sebelum', 'Setelah'], [84, 47, 47], isi.setelah.map((b) => [b.label, { t: b.awal || '-', color: MUTED }, { t: b.kini, w: 'tebal' }]));
  }

  if (isi.aktivitas.length) {
    tabelUbah('Aktivitas sehari-hari', isi.aktivitas.map((a) => ({ ...a, label: a.teks })));
  }

  const { kabar, isi: keluhan, sejak } = isi.keluhan;
  const teksKeluhan = [kabar, ...keluhan, sejak && `Dirasakan sejak ${sejak} yang lalu.`].filter(Boolean);
  const kanan = isi.membaik.length ? { judul: 'Yang sudah membaik', isi: daftar(isi.membaik, 'ok') }
    : isi.target.length ? { judul: 'Target terapi', isi: daftar(isi.target, 'tujuan') } : null;
  L.duaKolom([{ judul: 'Keluhan Anda', isi: teksKeluhan.map((t) => ({ t })) }, kanan]);
  if (isi.membaik.length && isi.target.length) L.duaKolom([{ judul: 'Target terapi', isi: daftar(isi.target, 'tujuan') }]);

  isi.lingkar.forEach((k) => drawLingkar(doc, L, k, tungkai?.[k.sisi]));

  if (isi.hasil.length) {
    L.h2('Hasil pemeriksaan', { ruang: 18 });
    const nilai = (t) => ({ t, w: 'tebal' });
    const baris = isi.hasil.filter((h) => !h.normal);
    const normal = isi.hasil.filter((h) => h.normal);
    if (baris.length && isi.adaAwal) L.tabel(['Yang diperiksa', 'Awal', 'Sekarang', 'Artinya'], [54, 26, 30, 68], baris.map((h) => [h.label, { t: h.awal || '-', color: MUTED }, nilai(h.kini), h.arti]));
    else if (baris.length) L.tabel(['Yang diperiksa', 'Hasil', 'Artinya'], [60, 38, 80], baris.map((h) => [h.label, nilai(h.kini), h.arti]));
    if (normal.length) {
      if (baris.length) L.y -= 3;
      const k = L.kolom([{ t: `Hasil lain yang normal: ${normal.map((h) => `${h.label} ${h.kini.toLowerCase()}`).join(', ')}.`, size: 10 }], CONTENT_W);
      L.ensure(k.h);
      L.y = k.gambar(MARGIN, L.y);
    }
  } else {
    // Objective yang diketik bebas: tampilkan apa adanya.
    const tanpaLingkar = pisahLingkar(record.objective).sisa;
    const teks = pisahSkala(isi.utama.some((x) => x.u.jenis === 'wajah') ? pisahWajah(tanpaLingkar).sisa : tanpaLingkar).sisa; // ukuran utama sudah tampil di atas
    const blok = parseClinicalText(teks).filter((b) => !/^Update Kondisi/i.test(b.label || ''));
    if (blok.length) { L.h2('Hasil pemeriksaan'); renderBlocks(L, blok); }
  }

  // ── Latihan di rumah ──
  const exerciseIds = Object.keys(planData?.exercises || {}).filter((id) => planData.exercises[id] && exercises[id]);
  if (exerciseIds.length) {
    L.bagian('Latihan di rumah');
    exerciseIds.forEach((id) => {
      const ex = exercises[id];
      drawLatihan(doc, L, { nama: ex.n, dosis: (planData.exDose?.[id] || '').trim() || ex.d, jadwal: freqLabel(planData.exFreq?.[id]), cara: ex.h, perhatian: ex.c, gambar: exerciseImages[id] });
    });
    L.garis();
    L.y += 6;
  }

  // ── Setelah pulang ──
  const saran = pilahSaran(parseClinicalText(record.education));
  const adaSaran = saran.lakukan.length || saran.hindari.length || saran.lain.length || saran.penutup.length;
  const lakukan = adaSaran ? saran.lakukan : mergeLists(eduList.map((e) => e.do || []));
  const hindari = adaSaran ? saran.hindari : mergeLists(eduList.map((e) => e.avoid || []));
  const bahaya = mergeLists([saran.bahaya, ...eduList.map((e) => e.red || [])]);
  const tindakan = [...(planData?.epa || []), ...(planData?.manual || [])]
    .map((nama) => [{ t: nama, w: 'tebal' }, (planData.dose?.[nama] || '').trim(), findGlossaryEntry(nama)?.lay || '']);

  L.bagian('Setelah pulang');
  L.garis(L.y - 2, DEEP, 0.25);
  L.y += 4;
  L.duaKolom([lakukan.length && { judul: 'Lakukan', isi: daftar(lakukan, 'ok') }, hindari.length && { judul: 'Hindari', isi: daftar(hindari, 'jangan') }]);
  if (saran.lain.length) renderBlocks(L, saran.lain);
  saran.penutup.forEach((t) => L.para(t));

  if (bahaya.length) {
    const k = L.kolom([{ t: 'Segera hubungi kami atau dokter bila', size: 14, w: 'tebal', color: RED, after: 2 }, ...daftar(bahaya, 'jangan')], CONTENT_W);
    const top = L.pita(k.h + 12);
    k.gambar(MARGIN, top + 6);
    L.y = top + k.h + 19;
  }
  if (tindakan.length) {
    L.h2('Terapi yang diberikan hari ini');
    L.tabel([], [50, 36, 92], tindakan);
  }
  if (planData?.notes?.trim()) { L.h2('Catatan untuk pasien'); L.para(planData.notes); }
  // Rekam medis lama tanpa checklist: tampilkan teks Plan apa adanya.
  if (!planData && record.plan) { L.h2('Terapi dan latihan'); renderBlocks(L, parseClinicalText(record.plan)); }
  drawKontak(doc, L);

  const halaman = doc.getNumberOfPages() - 1;
  for (let p = 1; p <= halaman; p += 1) {
    doc.setPage(p + 1);
    if (p === halaman) break; // halaman terakhir ditutup kontak klinik
    const y = PAGE_H - 11.5;
    L.tulis(p === 1 ? 'Ringkasan terapi, tidak menggantikan pemeriksaan dokter.' : patientName, MARGIN, y, 8.5, { color: MUTED });
    L.tulis(`${p} / ${halaman}`, KANAN, y, 8.5, { color: MUTED, align: 'right' });
  }

  const stamp = /^\d{4}-\d{2}-\d{2}$/.test(String(visitDate)) ? String(visitDate).replace(/-/g, '') : format(new Date(), 'yyyyMMdd');
  return {
    blob: doc.output('blob'),
    fileName: `Laporan_Terapi_${safeFileName(patientName)}_${stamp}.pdf`,
  };
};
