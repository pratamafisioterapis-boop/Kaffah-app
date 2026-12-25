// Data kasus menu "Anatomi 3D". Kasus baru: tambahkan di kasus/*.js (dan strukturnya di tools/anatomi3d/regio.mjs bila belum ada di berkas glb).
// Koordinat dalam cm: +Y atas, +Z depan, sisi kanan tubuh = X negatif.
//
// efek (keadaan sakit; tombol Normal mengembalikannya ke bentuk asli):
//   tonjol / dorong : titik di sekitar `titik` tergeser sejauh `arah`, makin jauh makin kecil (radius)
//   geser           : seluruh struktur tergeser; `dariY` [a, b] = bertahap dari tinggi a ke b
//   putar           : berputar `sudut` derajat pada sumbu `arah` lewat `titik`; geser dan putar menerima dariY atau dariX [a, b], atau dariArah [nx, ny, nz, a, b] (menurut n.p)
//   lengkung        : skoliosis; tiap kurva {y puncak, tinggi, simpang, rotasi}, z = sumbu putar ruas
//   fragmen         : potongan diskus lepas dari `asal` ke `titik`
//   bengkak         : permukaan mengembang setebal `tebal`
//   osteofit        : tonjolan tulang tidak rata setebal `tebal`
//   robek           : celah tegak lurus `arah` selebar 2 x `lebar`, hanya di dalam `radius`
//   warna           : tanpa perubahan bentuk
//   hilang          : struktur tidak ada lagi (diangkat atau diganti saat operasi)
//   tanam           : benda baru `id` (namanya di struktur.js): bentuk 'bola' {titik, ukuran, arah?, mangkuk?}, 'tabung' {jalur, tebal | [tebal di sepanjang jalur]},
//                     atau 'cangkang' {dari: tulang, bidang: [[nx, ny, nz, d]] (tersisa n.p >= d), tebal} untuk lapisan logam mengikuti bentuk tulang
// Semua boleh diberi `warna` (dan titikWarna / radiusWarna bila areanya berbeda). Maksimal 3 warna per struktur.
// potong: jendela pada tulang (bagian dengan x < potong.x, atau x > potong.x bila sisi: 1, dan z < potong.z di rentang y dibuang) agar kanal saraf terlihat.
// kamera.hp: pengali jarak di layar tegak (bawaan 1.25).
// jangkau: jarak dari pusat regio tempat model memudar (bawaan radius regio).
// hanya: hanya struktur ini yang ditampilkan (untuk berkas yang isinya banyak).
// tampil: struktur tambahan yang bawaannya tersembunyi (EKSTRA di struktur.js).
// grade: { sistem, awal: indeks bawaan, daftar: [{ kode, arti, n }] }; efek dan label boleh berupa fungsi (n) => [...] agar bentuk mengikuti grade.
//   Hanya untuk diagnosis yang memang punya sistem grade baku.
// label: [struktur, teks, titik terdekat, hanya saat sakit]

import { TULANG_BELAKANG } from './kasus/tulangBelakang';
import { LENGAN } from './kasus/lengan';
import { TUNGKAI } from './kasus/tungkai';
import { KEPALA_LEHER } from './kasus/kepalaLeher';
import { OTOT_BATANG } from './kasus/ototBatang';
import { CEDERA_LENGAN } from './kasus/cederaLengan';
import { CEDERA_TUNGKAI } from './kasus/cederaTungkai';

// Satu regio = satu berkas model. `di`: kasusnya tampil di tombol regio lain; tanpa `di` = punya tombol sendiri.
export const REGIO = {
  kepala: { label: 'Kepala', pusat: [0, 156, 4], radius: 19 },
  otak: { di: 'kepala', pusat: [0, 161, 3], radius: 16 },
  lumbal: { label: 'Lumbal', pusat: [0, 100.5, 2.5], radius: 11 },
  servikal: { label: 'Servikal', pusat: [0, 147, 2.5], radius: 9 },
  punggung: { label: 'Punggung', pusat: [0, 117, 4], radius: 38 },
  pinggang: { di: 'lumbal', pusat: [0, 104, -1], radius: 19 },
  belikat: { di: 'servikal', pusat: [0, 136, -2], radius: 25 },
  leherdepan: { di: 'servikal', pusat: [-6, 142.5, 4], radius: 13 },
  bahu: { label: 'Bahu', pusat: [-15, 138, 1], radius: 14 },
  siku: { label: 'Siku', pusat: [-23, 109, 2], radius: 12 },
  tangan: { label: 'Tangan', pusat: [-27, 82.5, 8.5], radius: 15 },
  panggul: { label: 'Panggul', pusat: [-8, 87.5, 1.5], radius: 15 },
  ekor: { di: 'panggul', pusat: [0, 88, -1], radius: 13 },
  paha: { label: 'Paha', pusat: [-8, 63, 2], radius: 30 },
  lutut: { label: 'Lutut', pusat: [-7.7, 43.5, 2.5], radius: 12 },
  betis: { label: 'Betis', pusat: [-8.5, 25, 3], radius: 30 },
  tungkai: { di: 'paha', pusat: [-8, 50, 3], radius: 62 },
  kaki: { label: 'Kaki', pusat: [-8.5, 7, 4], radius: 17 },
  sarafkaki: { di: 'kaki', pusat: [-9, 10, 6], radius: 22 },
  // hanya untuk gambar PDF (tools/ilustrasi-kasus/baru.js)
  lenganatas: { di: 'bahu', pusat: [-19.5, 124, 3], radius: 23 },
  dadadepan: { di: 'bahu', pusat: [-9, 132, 7], radius: 20 },
  lenganbawah: { di: 'siku', pusat: [-25, 96, 4], radius: 21 },
  jaritangan: { di: 'tangan', pusat: [-28, 77, 10], radius: 13 },
  jarikaki: { di: 'kaki', pusat: [-9, 3, 11], radius: 13 },
};
/** Tombol regio tempat kasus ini berada. `tombol` pada kasus mengalahkan regio modelnya. */
export const tombolRegio = (k) => k.tombol ?? REGIO[k.regio].di ?? k.regio;

export const LAPISAN = {
  tulang: { nama: 'Tulang', warna: '#e6d3ae' },
  diskus: { nama: 'Diskus dan nukleus', warna: '#a79fe0' },
  ligamen: { nama: 'Ligamen', warna: '#dfe3e6' },
  kapsul: { nama: 'Kapsul sendi', warna: '#9fb8d3' },
  otot: { nama: 'Otot dan tendon', warna: '#c0564b' },
  saraf: { nama: 'Saraf', warna: '#f3c63a' },
  bursa: { nama: 'Bursa', warna: '#67b7d8' },
  otak: { nama: 'Otak', warna: '#d8b0a2' },
  pembuluh: { nama: 'Pembuluh darah', warna: '#c23a30' },
  implan: { nama: 'Implan dan cangkok', warna: '#b9c0c8' },
};
// Nama lapisan "diskus" berbeda per regio
export const namaLapisan = (k, regio) => (k !== 'diskus' ? k === 'bursa' && regio === 'tangan' ? 'Selubung tendon' : LAPISAN[k].nama
  : regio === 'lutut' ? 'Meniskus' : ['bahu', 'panggul'].includes(regio) ? 'Labrum' : regio === 'kepala' ? 'Diskus sendi rahang' : LAPISAN.diskus.nama);

export const KASUS = [...KEPALA_LEHER, ...TULANG_BELAKANG, ...OTOT_BATANG, ...LENGAN, ...CEDERA_LENGAN, ...TUNGKAI, ...CEDERA_TUNGKAI];

/** Kasus dengan efek dan label sesuai grade terpilih (indeks); kasus tanpa grade dikembalikan apa adanya. */
export const padaGrade = (kasus, i) => {
  if (!kasus.grade) return kasus;
  const { n } = kasus.grade.daftar[i], isi = (v) => (typeof v === 'function' ? v(n) : v);
  return { ...kasus, efek: isi(kasus.efek), label: isi(kasus.label) };
};
