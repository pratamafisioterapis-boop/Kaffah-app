// Membuat public/anatomi3d/<regio>.glb dari atlas Z-Anatomy (CC BY-SA 4.0). Cara pakai: lihat README.md di folder ini.
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, meshopt } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { REGIO } from './regio.mjs';

const [sumber, keluar, hanya] = process.argv.slice(2); // hanya: nama satu regio (opsional)
if (!sumber || !keluar) throw new Error('Pakai: node bangun.mjs <folder rilis atlas> <folder keluaran>');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const manifest = JSON.parse(fs.readFileSync(path.join(sumber, 'manifest.json'), 'utf8'));

const pemilik = new Map(); // nomor mesh -> nama pendek
for (const st of manifest.structures) {
  if (st.side === 'left') continue;
  const nama = st.id.split('.').pop().replace(/_r$/, '');
  for (const m of st.meshes || []) pemilik.set(m, nama);
}
const perlu = new Set(Object.values(REGIO).flatMap((r) => [...r.struktur, ...Object.values(r.gabung || {}).flat(), ...Object.values(r.pisah || {}).map((p) => p[0])]));

// nama -> { pos: [], idx: [] } dalam cm
const bentuk = new Map();
for (const c of manifest.chunks) {
  if (!['joints', 'skeletal', 'nervous', 'muscular', 'cardiovascular'].includes(c.system)) continue;
  const doc = await io.read(path.join(sumber, c.files.standard.path));
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue;
    const w = node.getWorldMatrix();
    for (const p of mesh.listPrimitives()) {
      const P = p.getAttribute('POSITION'), I = p.getAttribute('_ID'), ix = p.getIndices(), peta = new Map(), v = [], q = [];
      for (let i = 0; i < ix.getCount(); i++) {
        const a = ix.getScalar(i); I.getElement(a, q);
        const nama = pemilik.get(q[0]); if (!nama || !perlu.has(nama)) continue;
        let b = bentuk.get(nama); if (!b) bentuk.set(nama, (b = { pos: [], idx: [] }));
        if (!peta.has(a)) {
          P.getElement(a, v); peta.set(a, b.pos.length / 3);
          for (let k = 0; k < 3; k++) b.pos.push(100 * (w[k] * v[0] + w[4 + k] * v[1] + w[8 + k] * v[2] + w[12 + k]));
        }
        b.idx.push(peta.get(a));
      }
    }
  }
}

function belah({ pos, idx }) { // satu segitiga jadi empat; titik tepi dipakai bersama
  const P = pos.slice(), out = [], tengah = new Map();
  const mid = (a, b) => {
    const k = a < b ? `${a}_${b}` : `${b}_${a}`;
    if (!tengah.has(k)) { tengah.set(k, P.length / 3); for (let i = 0; i < 3; i++) P.push((pos[a * 3 + i] + pos[b * 3 + i]) / 2); }
    return tengah.get(k);
  };
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, c] = idx.slice(i, i + 3), x = mid(a, b), y = mid(b, c), z = mid(c, a);
    out.push(a, x, z, x, b, y, z, y, c, x, y, z);
  }
  return { pos: P, idx: out };
}
function las({ pos, idx }) { // satukan titik yang berimpit agar permukaan mulus dan tidak pecah saat berubah
  const peta = new Map(), P = [], ke = [];
  for (let i = 0; i < pos.length; i += 3) {
    const k = `${Math.round(pos[i] * 2000)}_${Math.round(pos[i + 1] * 2000)}_${Math.round(pos[i + 2] * 2000)}`;
    if (!peta.has(k)) { peta.set(k, P.length / 3); P.push(pos[i], pos[i + 1], pos[i + 2]); }
    ke.push(peta.get(k));
  }
  const out = [];
  for (let i = 0; i < idx.length; i += 3) {
    const a = ke[idx[i]], b = ke[idx[i + 1]], c = ke[idx[i + 2]];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  return { pos: P, idx: out };
}

fs.mkdirSync(keluar, { recursive: true });
for (const [regio, r] of Object.entries(REGIO).filter(([k]) => !hanya || k === hanya)) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene(regio), hilang = [];
  doc.getRoot().getAsset().copyright = 'Z-Anatomy, CC BY-SA 4.0; BodyParts3D (c) DBCLS, CC BY 4.0';
  let tri = 0;
  for (const [nama, bagian] of Object.entries(r.gabung || {})) { // beberapa struktur atlas menjadi satu nama
    const jadi = { pos: [], idx: [] };
    for (const n of bagian) { const b = bentuk.get(n); if (!b) { hilang.push(n); continue; } const o = jadi.pos.length / 3; for (const v of b.pos) jadi.pos.push(v); for (const i of b.idx) jadi.idx.push(i + o); }
    if (jadi.idx.length) bentuk.set(nama, jadi);
  }
  for (const [nama, [asal, ...bola]] of Object.entries(r.pisah || {})) { // potongan lepas (pusatnya di dalam salah satu bola [x, y, z, radius]) dipindah menjadi nama sendiri
    const b = las(bentuk.get(asal)), induk = b.pos.map((_, i) => i), cari = (i) => { while (induk[i] !== i) i = induk[i] = induk[induk[i]]; return i; };
    for (let i = 0; i < b.idx.length; i += 3) { induk[cari(b.idx[i])] = cari(b.idx[i + 1]); induk[cari(b.idx[i + 1])] = cari(b.idx[i + 2]); }
    const pusat = new Map();
    for (let i = 0; i < b.pos.length / 3; i++) { const k = cari(i), q = pusat.get(k) ?? [0, 0, 0, 0]; for (let j = 0; j < 3; j++) q[j] += b.pos[i * 3 + j]; q[3]++; pusat.set(k, q); }
    const milik = (i) => { const q = pusat.get(cari(i)); return bola.some((c) => Math.hypot(q[0] / q[3] - c[0], q[1] / q[3] - c[1], q[2] / q[3] - c[2]) < c[3]); };
    const ambil = [], sisa = []; for (let i = 0; i < b.idx.length; i += 3) (milik(b.idx[i]) ? ambil : sisa).push(...b.idx.slice(i, i + 3));
    if (!ambil.length) hilang.push(nama);
    bentuk.set(asal, { pos: b.pos, idx: sisa }); bentuk.set(nama, { pos: b.pos, idx: ambil });
  }
  const daftar = [...r.struktur.map((n) => [n, n]), ...(r.cermin || []).map((n) => [n, `${n}_kiri`])];
  for (const [asal, nama] of daftar) {
    let b = bentuk.get(asal);
    if (b && asal !== nama) b = { pos: b.pos.map((v, i) => (i % 3 ? v : -v)), idx: b.idx.map((_, i, a) => a[i - (i % 3) + [0, 2, 1][i % 3]]) };
    if (!b) { hilang.push(nama); continue; }
    b = las(b);
    const dalam = (i) => Math.hypot(b.pos[i * 3] - r.pusat[0], b.pos[i * 3 + 1] - r.pusat[1], b.pos[i * 3 + 2] - r.pusat[2]) < r.radius;
    const idx = [];
    for (let i = 0; i < b.idx.length; i += 3) if (dalam(b.idx[i]) || dalam(b.idx[i + 1]) || dalam(b.idx[i + 2])) idx.push(b.idx[i], b.idx[i + 1], b.idx[i + 2]);
    if (!idx.length) { hilang.push(`${nama} (di luar radius)`); continue; }
    const baru = new Map(), pos = [];
    b = { idx: idx.map((i) => { if (!baru.has(i)) { baru.set(i, pos.length / 3); pos.push(b.pos[i * 3], b.pos[i * 3 + 1], b.pos[i * 3 + 2]); } return baru.get(i); }), pos };
    for (let k = 0; k < (r.halus?.[nama] || 0); k++) b = belah(b);
    tri += b.idx.length / 3;
    const prim = doc.createPrimitive()
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(b.pos)).setBuffer(buf))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(b.pos.length / 3 > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx)).setBuffer(buf));
    scene.addChild(doc.createNode(nama).setMesh(doc.createMesh(nama).addPrimitive(prim)));
  }
  await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14 }));
  const f = path.join(keluar, `${regio}.glb`);
  await io.write(f, doc);
  console.log(regio, `${(fs.statSync(f).size / 1024).toFixed(0)} KB`, `${tri} segitiga`, hilang.length ? `TIDAK ADA: ${hilang.join(', ')}` : '');
}
