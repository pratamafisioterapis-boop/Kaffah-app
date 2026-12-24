import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buatMaterial, muatGeometri, sumbuPanjang } from '@/lib/anatomi3d/mesin';
import { STRUKTUR, EKSTRA } from '@/lib/anatomi3d/struktur';
import { KASUS, REGIO, padaGrade } from '@/lib/anatomi3d/kasus';
import { warnaNyeri } from './bagian';

// Peraga sendi 3D untuk pasien. Bentuknya anatomi asli (Z-Anatomy, public/anatomi3d/*.glb); lutut dan panggul benar-benar
// menekuk sesuai derajat yang diukur terapis, bagian tubuh lain diam. Daerah nyeri menyala sesuai skala nyeri 0-10.
// Koordinat cm: +Y atas, +Z depan, sisi kanan tubuh = X negatif; sisi kiri = cermin.

const LUTUT = new THREE.Vector3(-7.7, 45.3, 2.1); // sumbu tekuk lewat kondilus femur
const PANGGUL = new THREE.Vector3(-8.9, 86.4, 4.6); // pusat kaput femur
const KAKI = [new THREE.Vector3(-8, 1.2, -3.8), new THREE.Vector3(-8, 1.5, 18), new THREE.Vector3(-8, 7, 1)]; // tumit, ujung jari, pergelangan
const DERAJAT = Math.PI / 180, JARI = 19; // jari-jari busur sudut (cm)

const PAHA_DEPAN = /^(rectus_femoris|vastus)/;
const LINTAS_LUTUT = /^(sartorius|gracilis|iliotibial|long_head_of_biceps_f|short_head_of_biceps_f|semi|lateral_head_of_gastro|medial_head_of_gastro)/;
const DI_ATAS = /^(hip_bone|femur|gluteus|tensor|adductor)/;
const LIGAMEN = /(cruciate|collateral)_ligament/;
// Bobot tekuk lutut per titik: 0 ikut paha, 1 ikut betis; [y bawah, y atas] = bertahap, meniru jaringan yang meregang di atas sendi.
const bobotLutut = (id) => {
  if (id === 'patella') return [0.62, 0.62];
  if (DI_ATAS.test(id)) return [0, 0];
  if (PAHA_DEPAN.test(id)) return [38, 53];
  if (LIGAMEN.test(id)) return [41.2, 45.6];
  if (LINTAS_LUTUT.test(id)) return [39, 50];
  return [1, 1];
};
const bobotPanggul = (id) => (id === 'hip_bone' ? [0, 0] : /^(gluteus|tensor|rectus|sartorius|iliotibial|adductor|gracilis|long_head_of_b|semi)/.test(id) ? [74, 91] : [1, 1]);

const GLSL = `
uniform float uLutut, uPanggul; uniform vec3 uSL, uSP; uniform vec2 uBL, uBP;
float bobot(vec2 b, float y) { return b.y > 1.5 ? 1. - smoothstep(b.x, b.y, y) : b.x; }
vec3 putarX(vec3 p, float a) { float s = sin(a), c = cos(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
vec3 tekuk(vec3 p, vec3 q, float t) { float a = uLutut * bobot(uBL, q.y), b = -uPanggul * bobot(uBP, q.y);
  p = putarX(p - uSL * t, a) + uSL * t; return putarX(p - uSP * t, b) + uSP * t; }
`;
const pasangTekuk = (mat, u) => {
  const lama = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    lama?.call(mat, sh, r); Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${GLSL}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = tekuk(objectNormal, position, 0.);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = tekuk(transformed, position, 1.);');
  };
  const kunci = mat.customProgramCacheKey?.() || '';
  mat.customProgramCacheKey = () => `${kunci}-sendi3d-${mat.type}`;
  return mat;
};

const putarX = (v, pusat, a) => v.sub(pusat).applyAxisAngle(new THREE.Vector3(1, 0, 0), a).add(pusat);

export function buatSendi({ canvas, wadah, onGaris }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), ruang = new RoomEnvironment();
  const env = pm.fromScene(ruang, 0.04); scene.environment = env.texture; pm.dispose(); ruang.dispose();
  const kamera = new THREE.PerspectiveCamera(22, 1, 1, 800);
  const kunci = new THREE.DirectionalLight(0xfff4e6, 2.5); kunci.castShadow = true; kunci.shadow.mapSize.set(1024, 1024);
  kunci.shadow.bias = -0.0008; kunci.shadow.normalBias = 0.12; kunci.shadow.radius = 5;
  const tepi = new THREE.DirectionalLight(0x8fbaff, 1.9);
  scene.add(kunci, kunci.target, tepi, tepi.target);

  // sudut dan nyeri bergerak dengan pegas supaya perubahan terasa hidup dan bisa disela kapan saja
  const pegas = (v) => ({ v, t: v, k: 0 });
  const S = { grup: null, mesh: [], gerak: null, kiri: false, sudut: pegas(0), nyeri: pegas(0), sehat: null, putar: pegas(0), angkat: 0, masuk: 1 };
  const U = { uLutut: { value: 0 }, uPanggul: { value: 0 }, uSL: { value: LUTUT }, uSP: { value: PANGGUL } };
  let raf = 0, mati = false, kini = 0, W = 0, H = 0, no = 0, tampak = true;
  const minta = () => { if (!raf && !mati && tampak) { kini = performance.now(); raf = requestAnimationFrame(detak); } };

  function bersihkan() {
    if (!S.grup) return;
    scene.remove(S.grup); S.mesh.forEach((m) => { m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial?.dispose(); });
    S.grup = null; S.mesh = [];
  }

  async function pasang({ regio, gerak, kiri, kasus, pandang, busur, khusus }) {
    const urut = ++no, berkas = gerak ? 'tungkai' : khusus?.berkas || regio, geos = await muatGeometri(berkas);
    if (mati || urut !== no) { geos.forEach((g) => g.dispose()); return false; }
    bersihkan();
    const K0 = !gerak && KASUS.find((k) => k.id === kasus), K = K0 && padaGrade(K0, K0.grade?.awal ?? 0), R = khusus?.regio || REGIO[regio];
    const dekat = gerak === 'lutut' && !busur; // tanpa ukuran tekuk: lutut diperbesar, paha dan betis memudar
    const pusat = dekat ? [-8, 44, 3] : gerak === 'lutut' ? [-8, 32, 3] : gerak === 'panggul' ? [-8, 60, 5] : R.pusat;
    const panas = gerak === 'lutut' ? [-8, 44.5, 4.5, 9] : gerak === 'panggul' ? [-11, 86, 5, 11] : khusus?.panas || (() => {
      const e = K?.efek.find((x) => x.warna && x.titik) || K?.efek.find((x) => x.titik); const t = e?.titikWarna || e?.titik || R.pusat;
      return [...t, Math.max(R.radius * 0.42, e?.radiusWarna || e?.radius || 0)];
    })();
    const letak = panas.length && !Array.isArray(panas[0]) ? [panas] : panas; // satu atau beberapa daerah nyeri
    const grup = new THREE.Group();
    for (const [id, geo] of geos) {
      const jenis = STRUKTUR[id]?.[1];
      const buang = !jenis || (gerak ? (gerak === 'lutut' ? /^(hip_bone|gluteus|tensor|iliotibial)/ : /^(gluteus|iliotibial|tensor)/).test(id) : EKSTRA.has(id) && !khusus?.tampil?.test(id) || jenis === 'kapsul' || jenis === 'bursa' || K?.sembunyi?.includes(id) || khusus?.sembunyi?.test(id));
      if (buang) { geo.dispose(); continue; }
      const mat = buatMaterial(jenis, pusat, gerak ? 62 : K?.jangkau ?? R.radius), u = mat.userData.u;
      if (khusus?.depan?.test(id)) { mat.polygonOffsetFactor = -6; mat.polygonOffsetUnits = -4000; }
      if (gerak === 'lutut') { u.uPudar0.value = dekat ? 17 : 42; u.uPudar1.value = dekat ? 25 : 52; }
      if (gerak === 'panggul') { u.uPudar0.value = 200; u.uPudar1.value = 210; }
      if (u.uPola.value === 2) u.uSerat.value.copy(sumbuPanjang(geo));
      const td = STRUKTUR[id][2]; if (td) u.uTendon.value.set(...td);
      letak.forEach((p, i) => u.uZona.value[i].set(...p)); u.uT.value = 1;
      u.uPucat.value = letak.length ? 1 : 0; // merah hanya untuk nyeri, juga saat nyerinya sudah 0
      const uu = { ...U, uBL: { value: new THREE.Vector2(...bobotLutut(id)) }, uBP: { value: new THREE.Vector2(...bobotPanggul(id)) } };
      if (gerak) pasangTekuk(mat, uu);
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
      if (gerak) m.customDepthMaterial = pasangTekuk(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), uu);
      grup.add(m); S.mesh.push(m);
    }
    if (khusus?.cermin) { const c = new THREE.Group(); c.scale.x = -1; S.mesh.forEach((m) => c.add(m.clone())); grup.add(c); }
    grup.scale.x = kiri ? -1 : 1; scene.add(grup);
    Object.assign(S, { grup, letak, dekat, gerak, kiri, R, busur, kam: khusus?.kamera || (pandang && KASUS.find((k) => k.id === pandang) || K)?.kamera });
    S.sudut.v = 0; S.sudut.k = 0; S.masuk = 0; minta();
    return true;
  }

  // ── posisi tungkai: telentang, tumit bergeser di alas saat lutut menekuk ──
  const titik = (p) => { const v = p.clone(); if (v.y < LUTUT.y - 1) putarX(v, LUTUT, U.uLutut.value); return putarX(v, PANGGUL, -U.uPanggul.value); };
  function pose(d) {
    if (S.gerak === 'lutut') {
      U.uLutut.value = d * DERAJAT; U.uPanggul.value = 0;
      const a = titik(KAKI[2]).sub(PANGGUL), a0 = KAKI[2].clone().sub(PANGGUL), f = Math.atan2(a.z, -a.y) - Math.atan2(a0.z, -a0.y);
      S.grup.position.set(0, 0, 0); S.grup.rotation.x = 0;
      // putar seluruh tungkai di panggul supaya tumit tetap di alas
      const m = new THREE.Matrix4().makeTranslation(PANGGUL.x, PANGGUL.y, PANGGUL.z).multiply(new THREE.Matrix4().makeRotationX(f)).multiply(new THREE.Matrix4().makeTranslation(-PANGGUL.x, -PANGGUL.y, -PANGGUL.z));
      S.M = m;
    } else { U.uPanggul.value = d * DERAJAT; U.uLutut.value = Math.min(110, d * 1.05) * DERAJAT; S.M = new THREE.Matrix4(); }
    const c = new THREE.Matrix4().makeScale(S.kiri ? -1 : 1, 1, 1);
    S.grup.matrixAutoUpdate = false; S.grup.matrix.multiplyMatrices(c, S.M); S.grup.matrixWorldNeedsUpdate = true;
    S.C = S.grup.matrix;
  }
  const dunia = (p) => titik(p).applyMatrix4(S.C);

  const layar = (v) => { const p = v.clone().project(kamera); return [(p.x * 0.5 + 0.5) * W, (-p.y * 0.5 + 0.5) * H]; };
  function garis() {
    if (!S.gerak || !onGaris) return;
    const engsel = S.gerak === 'lutut' ? LUTUT : PANGGUL, tengah = dunia(engsel), sm = S.kiri ? -1 : 1;
    const arahLurus = (S.gerak === 'lutut' ? new THREE.Vector3(0, -1, 0) : new THREE.Vector3(0, -1, 0)).transformDirection(S.M);
    const tanda = S.gerak === 'lutut' ? 1 : -1, r = JARI;
    const di = (g, j = r) => { const v = arahLurus.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), tanda * g * DERAJAT); v.x *= sm; return layar(tengah.clone().addScaledVector(v, j)); };
    const d = S.sudut.v, n = Math.max(2, Math.round(Math.abs(d) / 5)), busur = Array.from({ length: n + 1 }, (_, i) => di((d * i) / n));
    onGaris({
      pusat: layar(tengah), lurus: di(0, r + 7), ujung: di(d, r + 7), busur: `M${busur.map((p) => p.map((x) => x.toFixed(1)).join(' ')).join('L')}`,
      sehat: S.sehat == null ? null : [di(S.sehat, 4), di(S.sehat, r + 7)], label: di(d * 0.5, r + 9),
    });
  }

  function arahKamera() {
    const p = S.putar.v + (1 - S.masuk) * 0.7;
    if (S.gerak) {
      const x = S.kiri ? 1 : -1, v = new THREE.Vector3(x, -0.16, 0.3).normalize();
      kamera.up.set(0, 0, 1); return v.applyAxisAngle(kamera.up, p * (S.kiri ? -1 : 1));
    }
    const a = new THREE.Vector3(...(S.kam?.arah || [-0.4, 0.1, 1])).normalize(); if (S.kiri) a.x *= -1;
    kamera.up.set(0, 1, 0); return a.applyAxisAngle(kamera.up, p);
  }
  function bingkai() {
    const arah = arahKamera(), pusat = new THREE.Vector3(); let jarak;
    if (S.gerak) {
      const T = S.dekat ? [[24, 3], [24, -3], [64, 9], [64, -1], [46, 9], [52, -3]].map(([y, z]) => dunia(new THREE.Vector3(-8, y, z))) : [...KAKI.map(dunia), dunia(new THREE.Vector3(-8, S.gerak === 'lutut' ? 76 : 88, 11)), dunia(new THREE.Vector3(-8, S.gerak === 'lutut' ? 74 : 86, -3)), dunia(new THREE.Vector3(-8, 46, 9)), dunia(new THREE.Vector3(-8, 52, -3))];
      if (S.gerak === 'panggul') T.push(new THREE.Vector3(-8 * (S.kiri ? -1 : 1), 101, 0), new THREE.Vector3(-8 * (S.kiri ? -1 : 1), 90, 11));
      if (S.busur) { // busur sudut ikut masuk bingkai
        const c = dunia(S.gerak === 'lutut' ? LUTUT : PANGGUL), a = new THREE.Vector3(0, -1, 0).transformDirection(S.M), t = S.gerak === 'lutut' ? 1 : -1;
        const maks = Math.max(S.sudut.v, S.sehat || 0); for (let i = 0; i <= 4; i++) T.push(a.clone().applyAxisAngle(new THREE.Vector3(1, 0, 0), t * maks * DERAJAT * i / 4).multiplyScalar(JARI + 8).add(c));
      }
      const kanan = new THREE.Vector3().crossVectors(kamera.up, arah).normalize(), atas = new THREE.Vector3().crossVectors(arah, kanan).normalize();
      const b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
      T.forEach((v) => { const x = v.dot(kanan), y = v.dot(atas); b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); });
      const kx = b.x1 - b.x0 + 11, ky = b.y1 - b.y0 + 9, tan = Math.tan((kamera.fov * DERAJAT) / 2);
      jarak = Math.max(ky / 2 / tan, kx / 2 / tan / kamera.aspect);
      pusat.addScaledVector(kanan, (b.x0 + b.x1) / 2).addScaledVector(atas, (b.y0 + b.y1) / 2).addScaledVector(arah, T[5].dot(arah));
    } else {
      pusat.set(...(S.kam?.pusat || S.R.pusat)); if (S.kiri) pusat.x *= -1;
      jarak = (S.R.radius * 0.94) / Math.tan((kamera.fov * DERAJAT) / 2) / Math.min(1, kamera.aspect);
    }
    kamera.position.copy(pusat).addScaledVector(arah, jarak * (1 + (1 - S.masuk) * 0.12)); kamera.lookAt(pusat); kamera.updateMatrixWorld();
    const r = S.gerak ? 50 : S.R.radius * 1.2, q = kamera.quaternion;
    kunci.target.position.copy(pusat); kunci.position.copy(pusat).add(new THREE.Vector3(-0.5, 0.95, 0.75).applyQuaternion(q).multiplyScalar(r * 2));
    tepi.target.position.copy(pusat); tepi.position.copy(pusat).add(new THREE.Vector3(0.9, 0.35, -0.8).applyQuaternion(q).multiplyScalar(r * 2));
    const s = kunci.shadow.camera; if (s.right !== r) { Object.assign(s, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 5 }); s.updateProjectionMatrix(); }
  }

  const W_NYERI = new THREE.Color();
  const TENANG = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const langkah = (p, dt, kaku, redam) => {
    if (TENANG) { p.v = p.t; p.k = 0; return false; }
    p.k += ((p.t - p.v) * kaku - p.k * redam) * dt; p.v += p.k * dt;
    if (Math.abs(p.t - p.v) < 0.02 && Math.abs(p.k) < 0.05) { p.v = p.t; p.k = 0; return false; }
    return true;
  };
  function detak(now) {
    raf = 0; if (mati) return;
    const dt = Math.min(0.033, (now - kini) / 1000 || 0.016); kini = now;
    if (!S.grup || !W) return;
    let lagi = langkah(S.sudut, dt, 60, 15.5); lagi = langkah(S.nyeri, dt, 60, 15.5) || lagi;
    if (!seret) lagi = langkah(S.putar, dt, 40, 12) || lagi;
    if (S.masuk < 1) { S.masuk = TENANG ? 1 : Math.min(1, S.masuk + dt / 1.3); lagi = true; if (S.masuk > 0.995) S.masuk = 1; }
    const n = Math.max(0, S.nyeri.v), kuat = Math.min(1, n) * 0.96, luas = 0.85 + n * 0.035, w = W_NYERI.set(warnaNyeri(n));
    S.mesh.forEach((m) => {
      const u = m.material.userData.u; u.uZonaWarna.value.forEach((z) => z.set(w.r, w.g, w.b, kuat)); S.letak.forEach((p, i) => { u.uZona.value[i].w = p[3] * luas; });
    });
    if (S.gerak) pose(S.sudut.v);
    bingkai(); renderer.render(scene, kamera); garis();
    if (lagi) minta();
  }

  // ── putar dengan jari: ke samping memutar model, ke atas/bawah tetap menggulir halaman ──
  let seret = null;
  const turun = (e) => { if (e.isPrimary) { seret = { x: e.clientX, p: S.putar.v }; try { canvas.setPointerCapture(e.pointerId); } catch { /* abaikan */ } } };
  const geser = (e) => { if (!seret) return; const d = (seret.x - e.clientX) / Math.max(200, W) * 3.2; S.putar.v = S.putar.t = S.gerak ? Math.max(-1.15, Math.min(1.15, seret.p + d)) : seret.p + d; S.putar.k = 0; minta(); };
  const lepas = () => { if (!seret) return; seret = null; if (S.gerak) S.putar.t = 0; minta(); };
  canvas.style.touchAction = 'pan-y';
  canvas.addEventListener('pointerdown', turun); canvas.addEventListener('pointermove', geser); canvas.addEventListener('pointerup', lepas); canvas.addEventListener('pointercancel', lepas);

  const ro = new ResizeObserver(() => {
    W = wadah.clientWidth; H = wadah.clientHeight; if (!W || !H) return;
    renderer.setSize(W, H, false); kamera.aspect = W / H; kamera.updateProjectionMatrix(); minta();
  });
  ro.observe(wadah);
  const io = new IntersectionObserver(([e]) => { tampak = e.isIntersecting; if (tampak) minta(); });
  io.observe(wadah);

  return {
    pasang,
    atur({ sudut, sehat, nyeri }) { if (sudut != null) S.sudut.t = sudut; S.sehat = sehat ?? null; S.nyeri.t = nyeri ?? 0; minta(); },
    dispose() {
      mati = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect();
      canvas.removeEventListener('pointerdown', turun); canvas.removeEventListener('pointermove', geser); canvas.removeEventListener('pointerup', lepas); canvas.removeEventListener('pointercancel', lepas);
      bersihkan(); env.dispose(); renderer.dispose();
    },
  };
}
