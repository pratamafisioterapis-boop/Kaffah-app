// Data kasus menu "Anatomi 3D". Kasus baru: tambahkan di kasus/*.js (dan strukturnya di tools/anatomi3d/regio.mjs bila belum ada di berkas glb).
// Koordinat dalam cm: +Y atas, +Z depan, sisi kanan tubuh = X negatif.
//
// efek (keadaan sakit; tombol Normal mengembalikannya ke bentuk asli):
//   tonjol / dorong : titik di sekitar `titik` tergeser sejauh `arah`, makin jauh makin kecil (radius)
//   geser           : seluruh struktur tergeser; `dariY` [a, b] = bertahap dari tinggi a ke b
//   putar           : berputar `sudut` derajat pada sumbu `arah` lewat `titik`; geser dan putar menerima dariY atau dariX [a, b]
//   lengkung        : skoliosis; tiap kurva {y puncak, tinggi, simpang, rotasi}, z = sumbu putar ruas
//   fragmen         : potongan diskus lepas dari `asal` ke `titik`
//   bengkak         : permukaan mengembang setebal `tebal`
//   osteofit        : tonjolan tulang tidak rata setebal `tebal`
//   robek           : celah tegak lurus `arah` selebar 2 x `lebar`, hanya di dalam `radius`
//   warna           : tanpa perubahan bentuk
// Semua boleh diberi `warna` (dan titikWarna / radiusWarna bila areanya berbeda). Maksimal 3 warna per struktur.
// potong: jendela pada tulang (bagian dengan x < potong.x, atau x > potong.x bila sisi: 1, dan z < potong.z di rentang y dibuang) agar kanal saraf terlihat.
// kamera.hp: pengali jarak di layar tegak (bawaan 1.25).
// jangkau: jarak dari pusat regio tempat model memudar (bawaan radius regio).
// tampil: struktur tambahan yang bawaannya tersembunyi (EKSTRA di struktur.js).
// grade: { sistem, awal: indeks bawaan, daftar: [{ kode, arti, n }] }; efek dan label boleh berupa fungsi (n) => [...] agar bentuk mengikuti grade.
//   Hanya untuk diagnosis yang memang punya sistem grade baku.
// label: [struktur, teks, titik terdekat, hanya saat sakit]

import { TULANG_BELAKANG } from './kasus/tulangBelakang';
import { LENGAN } from './kasus/lengan';
import { TUNGKAI } from './kasus/tungkai';

export const REGIO = {
  lumbal: { label: 'Lumbal', pusat: [0, 100.5, 2.5], radius: 11 },
  servikal: { label: 'Servikal', pusat: [0, 147, 2.5], radius: 9 },
  punggung: { label: 'Punggung', pusat: [0, 117, 4], radius: 38 },
  bahu: { label: 'Bahu', pusat: [-15, 138, 1], radius: 14 },
  siku: { label: 'Siku', pusat: [-23, 109, 2], radius: 12 },
  tangan: { label: 'Tangan', pusat: [-27, 82.5, 8.5], radius: 15 },
  panggul: { label: 'Panggul', pusat: [-8, 87.5, 1.5], radius: 15 },
  paha: { label: 'Paha', pusat: [-8, 63, 2], radius: 30 },
  lutut: { label: 'Lutut', pusat: [-7.7, 43.5, 2.5], radius: 12 },
  kaki: { label: 'Kaki', pusat: [-8.5, 7, 4], radius: 17 },
};

export const LAPISAN = {
  tulang: { nama: 'Tulang', warna: '#e6d3ae' },
  diskus: { nama: 'Diskus dan nukleus', warna: '#a79fe0' },
  ligamen: { nama: 'Ligamen', warna: '#dfe3e6' },
  kapsul: { nama: 'Kapsul sendi', warna: '#9fb8d3' },
  otot: { nama: 'Otot dan tendon', warna: '#c0564b' },
  saraf: { nama: 'Saraf', warna: '#f3c63a' },
  bursa: { nama: 'Bursa', warna: '#67b7d8' },
};
// Nama lapisan "diskus" berbeda per regio
export const namaLapisan = (k, regio) => (k !== 'diskus' ? k === 'bursa' && regio === 'tangan' ? 'Selubung tendon' : LAPISAN[k].nama
  : regio === 'lutut' ? 'Meniskus' : ['bahu', 'panggul'].includes(regio) ? 'Labrum' : LAPISAN.diskus.nama);

export const KASUS = [...TULANG_BELAKANG, ...LENGAN, ...TUNGKAI];

/** Kasus dengan efek dan label sesuai grade terpilih (indeks); kasus tanpa grade dikembalikan apa adanya. */
export const padaGrade = (kasus, i) => {
  if (!kasus.grade) return kasus;
  const { n } = kasus.grade.daftar[i], isi = (v) => (typeof v === 'function' ? v(n) : v);
  return { ...kasus, efek: isi(kasus.efek), label: isi(kasus.label) };
};
