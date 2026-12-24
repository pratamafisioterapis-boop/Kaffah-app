// Tahap 1: lapisan kulit atlas Z-Anatomy -> kedalaman, arah permukaan, dan area tubuh per piksel. Cara pakai: README.md di folder ini.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [sumber, keluar, wanita] = process.argv.slice(2); // wanita: anatomy-female.glb dari paket open-anatomy-3d
if (!wanita) throw new Error('Pakai: node raster.mjs <folder rilis atlas> <folder kerja> <anatomy-female.glb>');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const manifest = JSON.parse(fs.readFileSync(path.join(sumber, 'manifest.json'), 'utf8'));
const pemilik = new Map();
for (const s of manifest.structures) if (s.id.startsWith('regions.')) for (const m of s.meshes || []) pemilik.set(m, s.id.slice(8));
const BUANG = /hair|eyelash/; // rambut dan alis tidak digambar

const nama = [''], nomor = new Map();
const tubuhPria = async () => {
  const pos = [], tri = [], idT = [];
  const doc = await io.read(path.join(sumber, manifest.chunks.find((c) => c.system === 'regions').files.standard.path));
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const w = node.getWorldMatrix();
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), I = p.getAttribute('_ID'), ix = p.getIndices(), b = pos.length / 3, v = [], q = [];
      for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); for (let k = 0; k < 3; k++) pos.push(100 * (w[k] * v[0] + w[4 + k] * v[1] + w[8 + k] * v[2] + w[12 + k])); }
      for (let i = 0; i < ix.getCount(); i += 3) {
        I.getElement(ix.getScalar(i), q); const n = pemilik.get(q[0]); if (!n || BUANG.test(n)) continue;
        if (!nomor.has(n)) { nomor.set(n, nama.length); nama.push(n); }
        tri.push(b + ix.getScalar(i), b + ix.getScalar(i + 1), b + ix.getScalar(i + 2)); idT.push(nomor.get(n));
      }
    }
  }
  return { pos, tri, idT, balik: (t) => (nama[idT[t / 3]].endsWith('_l') ? -1 : 1) }; // sisi kiri adalah cermin sisi kanan, urutan titiknya terbalik
};
const tubuhWanita = async () => { // hanya kulit; areanya dipindahkan dari tubuh pria di warna.py
  const pos = [], tri = [], doc = await io.read(wanita), node = doc.getRoot().listNodes().find((n) => n.getName() === 'skin' && n.getMesh()), w = node.getWorldMatrix(), v = [];
  for (const p of node.getMesh().listPrimitives()) {
    const P = p.getAttribute('POSITION'), b = pos.length / 3;
    for (let i = 0; i < P.getCount(); i++) { P.getElement(i, v); for (let k = 0; k < 3; k++) pos.push(100 * (w[k] * v[0] + w[4 + k] * v[1] + w[8 + k] * v[2] + w[12 + k])); }
    for (const i of p.getIndices().getArray()) tri.push(b + i);
  }
  hadapkanTelapak(pos, tri);
  return { pos, tri, idT: new Array(tri.length / 3).fill(1), balik: () => 1 };
};
// Tangan model wanita menghadap paha. Lengan dibuka sedikit dari bahu, lalu lengan bawah diputar sampai telapak menghadap depan.
function hadapkanTelapak(pos, tri, BUKA = 0.15, PUTAR = 1.35) {
  const n = pos.length / 3, halus = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  const celah = (y) => (y > 117 ? 13.4 + (y - 117) * 0.22 : y > 105 ? 13.4 : y > 88 ? 13.4 + (105 - y) * 0.31 : 18.9 + (88 - y) * 0.03);
  const kunci = new Map(), wakil = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((j) => Math.round(pos[i * 3 + j] * 200)).join(); if (!kunci.has(k)) kunci.set(k, i); wakil[i] = kunci.get(k); }
  let w = new Float64Array(n); const lengan = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1]; lengan[i] = Math.abs(pos[i * 3]) > celah(y) && y > 60 && y < 134 ? 1 : 0; w[i] = lengan[i]; }
  for (let u = 0; u < 60; u++) { // bobot dihaluskan supaya ketiak dan bahu tidak robek
    const jml = new Float64Array(n), bagi = new Float64Array(n);
    for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = wakil[tri[t + k]], b = wakil[tri[t + ((k + 1) % 3)]]; jml[a] += w[b]; jml[b] += w[a]; bagi[a]++; bagi[b]++; }
    const baru = w.slice(); for (let i = 0; i < n; i++) if (wakil[i] === i && pos[i * 3 + 1] > 108 && bagi[i]) baru[i] = (w[i] + jml[i] / bagi[i]) / 2;
    w = baru;
  }
  for (const s of [-1, 1]) {
    const pusat = (y) => { let x = 0, z = 0, m = 0; for (let i = 0; i < n; i++) if (lengan[i] && pos[i * 3] * s > 0 && Math.abs(pos[i * 3 + 1] - y) < 1.2) { x += pos[i * 3]; z += pos[i * 3 + 2]; m++; } return [x / m, z / m]; };
    const [ex, ez] = pusat(104), [px, pz] = pusat(86), sumbu = (y) => { const k = (y - 104) / (86 - 104); return [ex + (px - ex) * k, ez + (pz - ez) * k]; };
    for (let i = 0; i < n; i++) {
      if (pos[i * 3] * s <= 0) continue; const o = i * 3, y = pos[o + 1];
      if (lengan[i] && y < 108) { const [cx, cz] = sumbu(y), a = s * PUTAR * halus(108, 85, y), X = pos[o] - cx, Z = pos[o + 2] - cz; pos[o] = cx + X * Math.cos(a) + Z * Math.sin(a); pos[o + 2] = cz - X * Math.sin(a) + Z * Math.cos(a); }
      const b = s * BUKA * w[wakil[i]], X = pos[o] - s * 15.5, Y = y - 128; pos[o] = s * 15.5 + X * Math.cos(b) - Y * Math.sin(b); pos[o + 1] = 128 + X * Math.sin(b) + Y * Math.cos(b);
    }
  }
}

// sumbu layar: [kanan, atas, ke arah mata]; kotak dalam cm [x0, x1, y0, y1]; sk = piksel per cm
const PANDANG = {
  depan: { r: [1, 0, 0], u: [0, 1, 0], m: [0, 0, 1], kotak: [-36, 36, -2, 174], sk: 20 },
  belakang: { r: [-1, 0, 0], u: [0, 1, 0], m: [0, 0, -1], kotak: [-36, 36, -2, 174], sk: 20 },
  telapak: { r: [1, 0, 0], u: [0, 0, 1], m: [0, -1, 0], kotak: [-18, 18, -9, 23], sk: 40, maksY: 12 },
};
const arahPermukaan = ({ pos, tri, balik }) => { // titik yang berimpit berbagi arah, juga di batas area
  const kunci = new Map(), wakil = new Int32Array(pos.length / 3), N = new Float64Array(pos.length);
  for (let i = 0; i < wakil.length; i++) { const k = [0, 1, 2].map((j) => Math.round(pos[i * 3 + j] * 50)).join(); if (!kunci.has(k)) kunci.set(k, i); wakil[i] = kunci.get(k); }
  for (let t = 0; t < tri.length; t += 3) {
    const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]].map((i) => i * 3), f = balik(t);
    const u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]);
    const n = [f * (u[1] * v[2] - u[2] * v[1]), f * (u[2] * v[0] - u[0] * v[2]), f * (u[0] * v[1] - u[1] * v[0])];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[wakil[i / 3] * 3 + k] += n[k];
  }
  for (let i = 0; i < wakil.length; i++) { const w = wakil[i] * 3; if (w === i * 3) { const l = Math.hypot(N[w], N[w + 1], N[w + 2]) || 1; for (let k = 0; k < 3; k++) N[w + k] /= l; } }
  return { wakil, N };
};
const dot = (a, i, A) => a[0] * A[i] + a[1] * A[i + 1] + a[2] * A[i + 2];
fs.mkdirSync(keluar, { recursive: true });
for (const [siapa, muat] of [['pria', tubuhPria], ['wanita', tubuhWanita]]) {
const tubuh = await muat(), { pos, tri, idT } = tubuh, { wakil, N } = arahPermukaan(tubuh);
for (const [nm, { r, u, m, kotak: [x0, x1, y0, y1], sk, maksY }] of Object.entries(PANDANG)) {
  const W = (x1 - x0) * sk, H = (y1 - y0) * sk, Z = new Float32Array(W * H).fill(-1e9), D = new Float32Array(W * H * 3), A = new Uint8Array(W * H);
  for (let t = 0; t < tri.length; t += 3) {
    const i = [tri[t] * 3, tri[t + 1] * 3, tri[t + 2] * 3]; if (maksY && i.some((j) => pos[j + 1] > maksY)) continue;
    const X = i.map((j) => (dot(r, j, pos) - x0) * sk), Y = i.map((j) => (y1 - dot(u, j, pos)) * sk), K = i.map((j) => dot(m, j, pos));
    const L = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (Math.abs(L) < 1e-9) continue;
    const n = i.map((j) => { const w = wakil[j / 3] * 3; return [dot(r, w, N), dot(u, w, N), dot(m, w, N)]; });
    for (let y = Math.max(0, Math.ceil(Math.min(...Y) - 0.5)); y <= Math.min(H - 1, Math.floor(Math.max(...Y) - 0.5)); y++) for (let x = Math.max(0, Math.ceil(Math.min(...X) - 0.5)); x <= Math.min(W - 1, Math.floor(Math.max(...X) - 0.5)); x++) {
      const px = x + 0.5, py = y + 0.5;
      const b = ((px - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (py - Y[0])) / L, c = ((X[1] - X[0]) * (py - Y[0]) - (px - X[0]) * (Y[1] - Y[0])) / L, a = 1 - b - c;
      if (a < -1e-6 || b < -1e-6 || c < -1e-6) continue;
      const z = a * K[0] + b * K[1] + c * K[2], o = y * W + x; if (z <= Z[o]) continue;
      Z[o] = z; A[o] = idT[t / 3]; for (let k = 0; k < 3; k++) D[o * 3 + k] = a * n[0][k] + b * n[1][k] + c * n[2][k];
    }
  }
  fs.writeFileSync(path.join(keluar, `${siapa}-${nm}.z`), Z); fs.writeFileSync(path.join(keluar, `${siapa}-${nm}.n`), D); fs.writeFileSync(path.join(keluar, `${siapa}-${nm}.a`), A);
}
}
fs.writeFileSync(path.join(keluar, 'info.json'), JSON.stringify({ nama, pandang: PANDANG }));
