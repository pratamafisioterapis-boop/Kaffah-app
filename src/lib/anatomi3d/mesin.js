import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { STRUKTUR, EKSTRA } from './struktur';
import { REGIO } from './kasus';

// Mesin menu "Anatomi 3D". Bentuk berasal dari atlas Z-Anatomy (public/anatomi3d/<regio>.glb, satuan cm);
// kondisi sakit adalah perubahan pada bentuk asli itu (menonjol, bergeser, bengkak, robek), bukan model terpisah.
// Efek per kasus dijelaskan di kasus.js.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const halus = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const vek = (a) => new THREE.Vector3(...a);
const riak = (x, y, z) => Math.sin(x * 5.1 + y * 3.3) * Math.cos(z * 4.7 + x * 2.9) * 0.6 + Math.sin(x * 11.3 + z * 9.1 + y * 7.3) * 0.4;

// warna, kekasaran, lapisan kilap, dan serat tiap jenis jaringan
const JARINGAN = {
  tulang: { color: 0xe6d3ae, roughness: 0.72, clearcoat: 0, pola: 1 },
  diskus: { color: 0xb9b2dc, roughness: 0.4, clearcoat: 0.4, pola: 0 },
  nukleus: { color: 0x5fb0ff, roughness: 0.2, clearcoat: 1, pola: 0 },
  ligamen: { color: 0xdfe3e6, roughness: 0.45, clearcoat: 0.3, pola: 2 },
  kapsul: { color: 0xc9d6e4, roughness: 0.5, clearcoat: 0.3, pola: 0, opacity: 0.38 },
  tendon: { color: 0xe9e2d2, roughness: 0.38, clearcoat: 0.4, pola: 2 },
  otot: { color: 0xa8453c, roughness: 0.5, clearcoat: 0.25, pola: 2 },
  saraf: { color: 0xf5c330, roughness: 0.35, clearcoat: 0.5, pola: 0 },
  bursa: { color: 0x67b7d8, roughness: 0.2, clearcoat: 1, pola: 0, opacity: 0.8 },
  otak: { color: 0xd8b0a2, roughness: 0.42, clearcoat: 0.5, pola: 0 },
  motorik: { color: 0xc98a86, roughness: 0.42, clearcoat: 0.5, pola: 0 },
  arteri: { color: 0xc23a30, roughness: 0.35, clearcoat: 0.6, pola: 0 },
  vena: { color: 0x4f6fb5, roughness: 0.35, clearcoat: 0.6, pola: 0 },
  logam: { color: 0xb9c0c8, roughness: 0.26, clearcoat: 0.6, pola: 0, metalness: 0.75 },
  polietilen: { color: 0xf1f3f5, roughness: 0.4, clearcoat: 0.3, pola: 0 },
  cangkok: { color: 0xe9e2d2, roughness: 0.38, clearcoat: 0.4, pola: 0 },
  benang: { color: 0x2b6fc0, roughness: 0.4, clearcoat: 0.4, pola: 0 },
  trombus: { color: 0x5a0f12, roughness: 0.4, clearcoat: 0.5, pola: 0 },
  kista: { color: 0x2f93c4, roughness: 0.2, clearcoat: 1, pola: 0 },
};
const LAPIS = { tulang: 'tulang', diskus: 'diskus', nukleus: 'diskus', ligamen: 'ligamen', kapsul: 'kapsul', tendon: 'otot', otot: 'otot', saraf: 'saraf', bursa: 'bursa', otak: 'otak', motorik: 'otak', arteri: 'pembuluh', vena: 'pembuluh', logam: 'implan', polietilen: 'implan', cangkok: 'implan', benang: 'implan', trombus: 'pembuluh', kista: 'bursa' };
export const lapisDari = (id) => LAPIS[STRUKTUR[id]?.[1]];

const ISI = { diskus: [0.42, 0.38, 0.6], nukleus: [0.2, 0.45, 0.85] }; // warna isi pada bidang potong; bawaan = spongiosa tulang

const MAKS_ZONA = 3;
const GLSL_UMUM = `
varying vec3 vAsli;
uniform float uT, uPola, uSorot, uPudar0, uPudar1, uPucat; // uPucat: jaringan di luar daerah nyeri memucat (portal pasien)
uniform vec3 uPusat, uSerat, uIsi;
uniform vec4 uZona[${MAKS_ZONA}]; uniform vec4 uZonaWarna[${MAKS_ZONA}];
uniform vec4 uTendon;
uniform vec4 uRobek; uniform vec4 uRobekArah; uniform float uPotongArah; uniform vec4 uPotong; // x, z, y bawah, y atas
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
 mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float tepiRobek(){ if(uRobekArah.w<=0.) return 9.;
 float d=dot(vAsli-uRobek.xyz,uRobekArah.xyz)+(n3(vAsli*5.)-.5)*min(uRobekArah.w,.24)*1.2+(n3(vAsli*13.)-.5)*min(uRobekArah.w,.24)*.5;
 float w=uRobekArah.w*uT*(1.-smoothstep(uRobek.w*.75,uRobek.w,distance(vAsli,uRobek.xyz)));
 return w<=.004?9.:abs(d)-w; }
`;

export function buatMaterial(jenis, pusat, radius) {
  const j = JARINGAN[jenis];
  const m = new THREE.MeshPhysicalMaterial({ color: j.color, roughness: j.roughness, clearcoat: j.clearcoat, clearcoatRoughness: 0.3, side: THREE.DoubleSide, envMapIntensity: j.metalness ? 0.95 : 0.38, metalness: j.metalness ?? 0 });
  m.opacity = j.opacity ?? 1;
  m.transparent = m.opacity < 1; m.depthWrite = !m.transparent;
  if (jenis !== 'tulang') { m.polygonOffset = true; m.polygonOffsetFactor = -1.5; m.polygonOffsetUnits = -60; } // jaringan lunak tipis menempel di tulang
  const nol = () => Array.from({ length: MAKS_ZONA }, () => new THREE.Vector4(0, 0, 0, 0));
  const u = {
    uT: { value: 0 }, uPola: { value: j.pola }, uSorot: { value: 0 }, uPudar0: { value: radius * 0.74 }, uPudar1: { value: radius * 0.97 }, uPucat: { value: 0 },
    uPusat: { value: vek(pusat) }, uIsi: { value: new THREE.Color(...(ISI[jenis] ?? [0.5, 0.3, 0.17])) }, uSerat: { value: new THREE.Vector3(0, 1, 0) },
    uZona: { value: nol() }, uZonaWarna: { value: nol() }, uTendon: { value: new THREE.Vector4(0, 0, 0, 0) },
    uRobek: { value: new THREE.Vector4(0, 0, 0, 0) }, uRobekArah: { value: new THREE.Vector4(0, 0, 0, 0) }, uPotong: { value: new THREE.Vector4(0, 0, 0, 0) }, uPotongArah: { value: -1 },
  };
  m.userData = { u, opacity: m.opacity };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAsli;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAsli = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${GLSL_UMUM}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float jauh = distance(vAsli, uPusat);
        float pudar = 1. - smoothstep(uPudar0, uPudar1, jauh);
        if (pudar < .01) discard;
        if (uPotong.w > 0. && (vAsli.x - uPotong.x) * uPotongArah > 0. && vAsli.z < uPotong.y && vAsli.y > uPotong.z && vAsli.y < uPotong.w) discard;
        float robek = tepiRobek(); if (robek < 0.) discard;
        if (uPola > 1.5) { // serat searah sumbu panjang otot / ligamen
          vec3 s = vAsli - uSerat * dot(vAsli, uSerat) * .94;
          float f = n3(s * 9.) * .6 + n3(s * 22.) * .4;
          diffuseColor.rgb *= .74 + .5 * f;
        } else if (uPola > .5) {
          float b = n3(vAsli * 2.2) * .5 + n3(vAsli * 9.) * .3 + n3(vAsli * 34.) * .2;
          diffuseColor.rgb *= mix(vec3(.8,.7,.56), vec3(1.1,1.09,1.06), b);
        }
        if (uTendon.w > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.75,.64) * (.8 + .4 * n3((vAsli - uSerat * dot(vAsli, uSerat) * .94) * 16.)), 1. - smoothstep(uTendon.w * .55, uTendon.w, distance(vAsli, uTendon.xyz)));
        if (uPucat > 0.) { float abu = dot(diffuseColor.rgb, vec3(.3, .59, .11)); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(abu), diffuseColor.rgb, .34) * .8 + vec3(.3, .27, .27), uPucat); }
        vec3 nyala = vec3(.5,.05,.02) * .55;
        float panas = 0.; vec3 isi = uIsi * (.8 + .45 * (n3(vAsli * 16.) * .6 + n3(vAsli * 34.) * .4));
        for (int i = 0; i < ${MAKS_ZONA}; i++) { if (uZona[i].w > 0.) {
          float z = (1. - smoothstep(uZona[i].w * mix(.3, .55, uPucat), uZona[i].w, distance(vAsli, uZona[i].xyz))) * uZonaWarna[i].w * uT;
          diffuseColor.rgb = mix(diffuseColor.rgb, uZonaWarna[i].rgb, z); isi = mix(isi, uZonaWarna[i].rgb * .6, z);
          nyala = mix(nyala, uZonaWarna[i].rgb * .3, uPucat);
          panas = max(panas, z * smoothstep(.2, .5, uZonaWarna[i].r - uZonaWarna[i].b)); // warna kusam (degenerasi) tidak ikut menyala
        } }
        if (robek < 9.) { float e = (1. - smoothstep(0., .28, robek)) * uT; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.03,.02), e); panas = max(panas, e * .7); }
        if (!gl_FrontFacing) diffuseColor.rgb *= .6;
        bool irisan = uPotong.w > 0. && !gl_FrontFacing; // isi pada bidang potong: warna rata`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += nyala * panas + vec3(.1,.28,.6) * uSorot;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (uPola > .5) { vec3 sp = uPola > 1.5 ? (vAsli - uSerat * dot(vAsli, uSerat) * .94) * 14. : vAsli * 11.;
          float a = n3(sp), k = uPola > 1.5 ? .16 : .12;
          normal = normalize(normal + k * (vec3(n3(sp + vec3(.35,0,0)), n3(sp + vec3(0,.35,0)), n3(sp + vec3(0,0,.35))) - a)); }`)
      .replace('#include <opaque_fragment>', `if (irisan) outgoingLight = isi * .8;
        #include <opaque_fragment>`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef OPAQUE\ngl_FragColor *= pudar;\n#else\ngl_FragColor.a *= pudar;\n#endif');
  };
  m.customProgramCacheKey = () => 'anatomi3d';
  return m;
}

export function sumbuPanjang(geo) { // arah serat = sumbu utama sebaran titik
  const p = geo.attributes.position, c = new THREE.Vector3(), v = new THREE.Vector3(), a = new THREE.Vector3(0.3, 1, 0.2), b = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) c.add(v.fromBufferAttribute(p, i)); c.divideScalar(p.count);
  const langkah = Math.max(1, Math.floor(p.count / 400));
  for (let k = 0; k < 8; k++) { b.set(0, 0, 0); for (let i = 0; i < p.count; i += langkah) { v.fromBufferAttribute(p, i).sub(c); b.addScaledVector(v, v.dot(a)); } a.copy(b).normalize(); }
  return a;
}

// Berkas glb satu regio -> Map(nama struktur, geometri dalam cm)
export const muatGeometri = (regio) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/anatomi3d/${regio}.glb`).then((g) => {
  const hasil = new Map(); g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.geometry.attributes.position, arr = new Float32Array(src.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < src.count; i++) v.fromBufferAttribute(src, i).applyMatrix4(o.matrixWorld).toArray(arr, i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); geo.setIndex(o.geometry.index); geo.computeVertexNormals();
    hasil.set(o.name, geo);
  });
  return hasil;
});

// Pergeseran satu titik akibat semua efek bentuk pada struktur ini (keadaan sakit penuh, t = 1).
const bertahap = (e, p) => (e.dariArah ? halus(e.dariArah[3], e.dariArah[4], p.x * e.dariArah[0] + p.y * e.dariArah[1] + p.z * e.dariArah[2]) : e.dariY ? halus(e.dariY[0], e.dariY[1], p.y) : e.dariX ? halus(e.dariX[0], e.dariX[1], p.x) : 1);
// Benda yang hanya ada pada keadaan sakit atau setelah operasi (efek `tanam`): bola, tabung, atau cangkang logam dari permukaan tulang.
// Hasil: titik saat tersembunyi dan titik saat penuh; keduanya dihubungkan morph.
// titik kembar disatukan supaya permukaannya halus, tidak bersegi-segi
function satukan(tersembunyi, penuh) {
  const nomor = new Map(), index = [], a = [], b = [];
  for (let i = 0; i < penuh.length; i += 3) {
    const kunci = `${penuh[i].toFixed(3)} ${penuh[i + 1].toFixed(3)} ${penuh[i + 2].toFixed(3)}`;
    if (!nomor.has(kunci)) { nomor.set(kunci, nomor.size); for (let k = 0; k < 3; k++) { a.push(tersembunyi[i + k]); b.push(penuh[i + k]); } }
    index.push(nomor.get(kunci));
  }
  return { tersembunyi: a, penuh: b, index };
}
function bentukTanam(e, geos) {
  if (e.bentuk === 'cangkang') { // salinan permukaan tulang `dari`, dipotong bidang [nx, ny, nz, d] (yang tersisa n.p >= d), lalu ditebalkan
    const A = geos.get(e.dari), P = A.attributes.position, N = A.attributes.normal, I = A.index, isi = [];
    for (let i = 0; i < I.count; i += 3) {
      let poli = [0, 1, 2].map((k) => { const j = I.getX(i + k); return [P.getX(j), P.getY(j), P.getZ(j), N.getX(j), N.getY(j), N.getZ(j)]; });
      for (const [x, y, z, d] of e.bidang) {
        const jarak = (v) => v[0] * x + v[1] * y + v[2] * z - d, baru = [];
        poli.forEach((v, k) => {
          const w = poli[(k + 1) % poli.length], a = jarak(v), b = jarak(w);
          if (a >= 0) baru.push(v);
          if ((a >= 0) !== (b >= 0)) baru.push(v.map((q, m) => q + (w[m] - q) * (a / (a - b))));
        });
        poli = baru; if (poli.length < 3) break;
      }
      for (let k = 1; k + 1 < poli.length; k++) isi.push(poli[0], poli[k], poli[k + 1]);
    }
    const tersembunyi = [], penuh = [];
    for (const v of isi) for (let k = 0; k < 3; k++) { tersembunyi.push(v[k] - v[k + 3] * 0.2); penuh.push(v[k] + v[k + 3] * e.tebal + (e.geser?.[k] ?? 0)); }
    return satukan(tersembunyi, penuh);
  }
  if (e.bentuk === 'bola') {
    const g = new THREE.IcosahedronGeometry(1, 6), P = g.attributes.position, penuh = [], tersembunyi = [], c = e.titik, v = new THREE.Vector3(), arah = e.arah && new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vek(e.arah).normalize());
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (e.mangkuk && v.y < 0) v.y = 0; // mangkuk: setengah bola menghadap `arah`
      v.multiply(vek(e.ukuran)); if (arah) v.applyQuaternion(arah);
      penuh.push(c[0] + v.x, c[1] + v.y, c[2] + v.z); tersembunyi.push(...c);
    }
    g.dispose(); return satukan(tersembunyi, penuh);
  }
  const kurva = new THREE.CatmullRomCurve3(e.jalur.map(vek)), n = 60, g = new THREE.TubeGeometry(kurva, n, 1, 18), P = g.attributes.position, p = new THREE.Vector3(), c = new THREE.Vector3(), penuh = [], tersembunyi = [];
  const T = Array.isArray(e.tebal) ? e.tebal : [e.tebal, e.tebal], tebal = (u) => { const x = u * (T.length - 1), i = Math.min(T.length - 2, Math.floor(x)); return T[i] + (T[i + 1] - T[i]) * (x - i); };
  for (let i = 0; i < P.count; i++) {
    const u = Math.floor(i / 19) / n, ujung = Math.min(1, Math.sqrt(Math.min(u, 1 - u) * 24)); // ujung membulat
    kurva.getPointAt(u, c); p.fromBufferAttribute(P, i).sub(c).multiplyScalar(tebal(u) * ujung).add(c);
    penuh.push(p.x, p.y, p.z); tersembunyi.push(c.x, c.y, c.z);
  }
  const index = g.index.clone(); g.dispose(); return { tersembunyi, penuh, index };
}

const BENTUK = ['tonjol', 'dorong', 'geser', 'putar', 'lengkung', 'bengkak', 'osteofit'];
const _q = new THREE.Vector3();
function geserTitik(efek, p, n, out) {
  out.set(0, 0, 0);
  for (const e of efek) {
    const g = () => { const d = p.distanceTo(e._c) / e.radius; return Math.exp(-d * d * 2); };
    if (e.tipe === 'tonjol' || e.tipe === 'dorong') out.addScaledVector(e._v, g());
    else if (e.tipe === 'geser') out.addScaledVector(e._v, bertahap(e, p));
    else if (e.tipe === 'putar') { const w = bertahap(e, p); if (w) out.add(_q.copy(p).sub(e._c).applyAxisAngle(e._v, e.sudut * w * Math.PI / 180).add(e._c).sub(p)); }
    else if (e.tipe === 'lengkung') for (const k of e.kurva) { // lengkung ke samping, ruas ikut miring dan berotasi
      const u = (p.y - k.y) / k.tinggi; if (Math.abs(u) >= 1) continue;
      const a = Math.PI * u / 2, w = Math.cos(a) ** 2, landai = -k.simpang * Math.PI / (2 * k.tinggi) * Math.sin(2 * a), r = k.rotasi * w * Math.PI / 180, z = p.z - e.z;
      out.x += k.simpang * w - z * Math.sin(r) + p.x * (Math.cos(r) - 1); out.z += p.x * Math.sin(r) + z * (Math.cos(r) - 1); out.y -= landai * p.x;
    }
    else if (e.tipe === 'bengkak' && n) out.addScaledVector(n, e.tebal * (e.radius ? g() : 1));
    else if (e.tipe === 'osteofit' && n) out.addScaledVector(n, e.tebal * g() * Math.max(0, riak(p.x * 0.8, p.y * 0.8, p.z * 0.8) + 0.25));
  }
  return out;
}

export function buatPenampil({ canvas, panggung, wadahLabel, wadahGaris, onSentuh, onPilih }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const ruang = new RoomEnvironment();
  const lingkungan = pmrem.fromScene(ruang, 0.04); scene.environment = lingkungan.texture; pmrem.dispose(); ruang.dispose();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 200);
  const lampu = new THREE.Group(); camera.add(lampu); scene.add(camera); // lampu ikut kamera: sisi yang dilihat selalu terang
  const kunci = new THREE.DirectionalLight(0xfff1de, 2.1); kunci.castShadow = true; kunci.shadow.mapSize.set(1024, 1024); kunci.shadow.bias = -0.0006; kunci.shadow.normalBias = 0.06; kunci.shadow.radius = 4; lampu.add(kunci, kunci.target);
  const tepi = new THREE.DirectionalLight(0x6aa5ff, 1.9);  lampu.add(tepi, tepi.target);

  // arah lampu dihitung ulang terhadap titik pandang supaya bayangan selalu mencakup model
  function aturLampu(target, radius) {
    camera.updateMatrixWorld();
    const c = camera.worldToLocal(target.clone());
    kunci.target.position.copy(c); kunci.position.copy(c).add(new THREE.Vector3(-0.55, 0.85, 0.75).multiplyScalar(radius * 2));
    tepi.target.position.copy(c); tepi.position.copy(c).add(new THREE.Vector3(0.9, 0.3, -0.8).multiplyScalar(radius * 2));
    const s = kunci.shadow.camera; if (s.right !== radius) { Object.assign(s, { left: -radius, right: radius, top: radius, bottom: -radius, near: 0.1, far: radius * 5 }); s.updateProjectionMatrix(); }
  }

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, autoRotateSpeed: 3, rotateSpeed: 0.8, zoomSpeed: 0.8, enablePan: false });
  // OrbitControls memasang touch-action:none sehingga halaman tidak bisa digulir di HP.
  // pan-y: geser atas/bawah = gulir halaman; geser ke samping dan cubit tetap ke model.
  canvas.style.touchAction = 'pan-y';

  const simpanan = new Map(); // regio -> Promise<Map<id, geometry>>
  const S = { kasus: null, grup: null, mesh: new Map(), t: 1, tuju: 1, lapis: {}, tembus: false, sorot: null };
  let label = [], tw = null, raf = 0, mati = false, kini = performance.now(), perlu = true, antrean = 0;
  const kPos = new THREE.Vector3(), kTuju = new THREE.Vector3();
  const minta = () => { perlu = true; };

  function muat(regio) {
    if (!simpanan.has(regio)) {
      const p = muatGeometri(regio);
      p.catch(() => simpanan.delete(regio)); // gagal unduh: percobaan berikutnya mengunduh lagi
      simpanan.set(regio, p);
    }
    return simpanan.get(regio);
  }

  const kena = (e, id) => e.pada === '*' || !!e.pada?.includes(id);
  function bersihkan() {
    if (!S.grup) return;
    for (const m of S.mesh.values()) { m.geometry.dispose(); m.userData.penuh?.dispose(); m.material.dispose(); }
    scene.remove(S.grup); S.grup = null; S.mesh.clear(); S.sorot = null;
  }

  function bangun(kasus, geos) {
    bersihkan();
    const R = REGIO[kasus.regio], grup = new THREE.Group();
    const efek = kasus.efek.map((e) => ({ ...e, _c: e.titik && vek(e.titik), _v: e.arah && vek(e.arah) }));
    for (const [id, asal] of geos) {
      const jenis = STRUKTUR[id]?.[1];
      if (!jenis || (kasus.hanya && !kasus.hanya.includes(id)) || kasus.sembunyi?.includes(id) || (EKSTRA.has(id) && !kasus.tampil?.includes(id))) continue;
      const milik = efek.filter((e) => kena(e, id));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', asal.attributes.position); geo.setAttribute('normal', asal.attributes.normal); geo.setIndex(asal.index);
      const bentuk = milik.filter((e) => BENTUK.includes(e.tipe));
      if (bentuk.length) {
        const P = asal.attributes.position, N = asal.attributes.normal, d = new Float32Array(P.count * 3), jadi = new Float32Array(P.count * 3);
        const p = new THREE.Vector3(), n = new THREE.Vector3(), o = new THREE.Vector3();
        for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i); geserTitik(bentuk, p, n, o).toArray(d, i * 3); p.add(o).toArray(jadi, i * 3); }
        const bantu = new THREE.BufferGeometry(); bantu.setAttribute('position', new THREE.BufferAttribute(jadi, 3)); bantu.setIndex(asal.index); bantu.computeVertexNormals();
        const dn = bantu.attributes.normal.array; for (let i = 0; i < dn.length; i++) dn[i] -= N.array[i];
        geo.morphTargetsRelative = true;
        geo.morphAttributes.position = [new THREE.BufferAttribute(d, 3)]; geo.morphAttributes.normal = [new THREE.BufferAttribute(dn, 3)];
      }
      const mat = buatMaterial(jenis, R.pusat, kasus.jangkau ?? R.radius), u = mat.userData.u;
      if (JARINGAN[jenis].pola === 2) u.uSerat.value.copy(sumbuPanjang(asal));
      const td = STRUKTUR[id][2]; if (td) u.uTendon.value.set(...td);
      milik.filter((e) => e.warna).slice(0, MAKS_ZONA).forEach((e, i) => {
        const w = new THREE.Color(e.warna); u.uZona.value[i].set(...(e.titikWarna || e.titik || R.pusat), e.radiusWarna || e.radius || 99); u.uZonaWarna.value[i].set(w.r, w.g, w.b, e.kuat ?? 0.85);
      });
      const rb = milik.find((e) => e.tipe === 'robek');
      if (rb) { const n = vek(rb.arah).normalize(); u.uRobek.value.set(...rb.titik, rb.radius); u.uRobekArah.value.set(n.x, n.y, n.z, rb.lebar); }
      const pt = kasus.potong?.pada.includes(id) && kasus.potong; if (pt) { u.uPotong.value.set(pt.x, pt.z, pt.y[0], pt.y[1]); u.uPotongArah.value = pt.sisi ?? -1; }
      const mesh = new THREE.Mesh(geo, mat); mesh.name = id; mesh.userData = { efek: bentuk, jenis, hilang: milik.some((e) => e.tipe === 'hilang') }; mesh.frustumCulled = false;
      mesh.castShadow = !pt && !mat.transparent; mesh.receiveShadow = true;
      mesh.renderOrder = jenis === 'kapsul' ? 3 : jenis === 'bursa' ? 2 : 0;
      grup.add(mesh); S.mesh.set(id, mesh);
    }
    for (const e of efek.filter((x) => x.tipe === 'fragmen')) { // potongan diskus lepas: tumbuh dari `asal` ke `titik`
      const bola = new THREE.IcosahedronGeometry(1, 5), P = bola.attributes.position, dasar = new Float32Array(P.count * 3), d = new Float32Array(P.count * 3), v = new THREE.Vector3(), a = vek(e.asal);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i); v.multiplyScalar(1 + 0.22 * riak(v.x * 0.45, v.y * 0.45, v.z * 0.45)).multiply(vek(e.ukuran));
        a.toArray(dasar, i * 3); v.add(e._c).sub(a).toArray(d, i * 3); P.setXYZ(i, v.x, v.y, v.z);
      }
      bola.computeVertexNormals(); P.array.set(dasar); bola.morphTargetsRelative = true; bola.morphAttributes.position = [new THREE.BufferAttribute(d, 3)];
      const mat = buatMaterial('diskus', R.pusat, R.radius), w = new THREE.Color(e.warna), u = mat.userData.u;
      u.uZona.value[0].set(...e.asal, 9); u.uZonaWarna.value[0].set(w.r, w.g, w.b, 1);
      const mesh = new THREE.Mesh(bola, mat); mesh.name = 'fragmen_diskus'; mesh.userData = { efek: [{ tipe: 'geser', _v: vek(e.titik).sub(vek(e.asal)) }], jenis: 'diskus', lahir: true };
      mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; grup.add(mesh); S.mesh.set('fragmen_diskus', mesh);
    }
    for (const e of efek.filter((x) => x.tipe === 'tanam')) {
      const { tersembunyi, penuh, index } = bentukTanam(e, geos), jenis = STRUKTUR[e.id][1], jadi = new THREE.BufferGeometry(), geo = new THREE.BufferGeometry();
      jadi.setAttribute('position', new THREE.Float32BufferAttribute(penuh, 3)); jadi.setIndex(index); jadi.computeVertexNormals();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(tersembunyi, 3)); geo.setAttribute('normal', jadi.attributes.normal); geo.setIndex(index);
      geo.morphTargetsRelative = true; geo.morphAttributes.position = [new THREE.Float32BufferAttribute(penuh.map((v, i) => v - tersembunyi[i]), 3)];
      const mat = buatMaterial(jenis, R.pusat, kasus.jangkau ?? R.radius); mat.polygonOffset = false;
      const mesh = new THREE.Mesh(geo, mat); mesh.name = e.id; mesh.userData = { efek: [], jenis, tanam: true, penuh: jadi };
      mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = !mat.transparent; grup.add(mesh); S.mesh.set(e.id, mesh);
    }
    scene.add(grup); S.grup = grup; S.kasus = kasus;
    terapkanT(); terapkanLapis(); buatLabel();
    kTuju.copy(vek(kasus.kamera.pusat)); kPos.copy(kTuju).addScaledVector(vek(kasus.kamera.arah).normalize(), jarakKamera());
    controls.minDistance = 4; controls.maxDistance = Math.max(60, R.radius * 7);
  }
  const jarakKamera = () => S.kasus.kamera.jarak * (camera.aspect < 0.9 ? S.kasus.kamera.hp ?? 1.25 : 1);

  // `tanam` baru ada pada keadaan sakit; `hilang` (diganti atau diangkat saat operasi) sebaliknya
  const tampak = (m) => !!S.lapis[LAPIS[m.userData.jenis]] && !(m.userData.tanam && S.t < 0.03) && !(m.userData.hilang && S.t > 0.5);
  function terapkanT() {
    for (const m of S.mesh.values()) { if (m.morphTargetInfluences) m.morphTargetInfluences[0] = S.t; m.material.userData.u.uT.value = S.t; m.visible = tampak(m); }
    minta();
  }
  function terapkanLapis() {
    for (const [id, m] of S.mesh) {
      const jenis = m.userData.jenis;
      m.visible = tampak(m);
      const o = jenis === 'tulang' && S.tembus ? 0.22 : S.kasus.redup?.includes(id) ? 0.3 : m.material.userData.opacity;
      m.material.opacity = o; const tr = o < 1;
      if (m.material.transparent !== tr) { m.material.transparent = tr; m.material.needsUpdate = true; }
      m.material.depthWrite = !tr; m.castShadow = !tr && !S.kasus.potong?.pada.includes(id);
    }
    minta();
  }

  // ── label: dua kolom di kiri dan kanan model, disusun ulang tiap gerak supaya tidak bertumpuk ──
  function buatLabel() {
    wadahLabel.innerHTML = ''; wadahGaris.innerHTML = '';
    label = S.kasus.label.map(([id, teks, titik, panas]) => {
      const el = document.createElement('div'); el.className = `h3d-lbl${panas ? ' hot' : ''}`; el.textContent = teks; wadahLabel.appendChild(el);
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line'), dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', '3.4'); if (panas) ln.classList.add('hot'); wadahGaris.append(ln, dot);
      const mesh = S.mesh.get(id), dasar = titikTerdekat(mesh, vek(titik)), g = new THREE.Vector3();
      if (mesh) geserTitik(mesh.userData.efek, dasar.p, dasar.n, g);
      return { id, el, ln, dot, panas, mesh, p: dasar.p, g, sisi: 0, y: null, w: el.offsetWidth, h: el.offsetHeight };
    });
  }
  function titikTerdekat(mesh, t) {
    const hasil = { p: t.clone(), n: new THREE.Vector3() }; if (!mesh) return hasil;
    const geo = mesh.userData.penuh ?? mesh.geometry, P = geo.attributes.position, v = new THREE.Vector3(); let best = Infinity;
    for (let i = 0; i < P.count; i++) { const d = v.fromBufferAttribute(P, i).distanceToSquared(t); if (d < best) { best = d; hasil.p.copy(v); hasil.n.fromBufferAttribute(geo.attributes.normal, i); } }
    return hasil;
  }
  const tmp = new THREE.Vector3();
  function susunLabel(W, H) {
    const sempit = W < 700, atas = 76, bawah = H - (sempit ? 74 : 84) - (S.kasus.grade ? 78 : 0), kolom = [[], []];
    for (const l of label) {
      const tampak = l.mesh?.visible && (!l.panas || S.t > 0.5);
      tmp.copy(l.p).addScaledVector(l.g, S.t).project(camera);
      l.ax = (tmp.x * 0.5 + 0.5) * W; l.ay = (-tmp.y * 0.5 + 0.5) * H;
      const ada = tampak && tmp.z < 1 && l.ax > 0 && l.ax < W && l.ay > 0 && l.ay < H;
      l.el.classList.toggle('off', !ada); l.ln.style.display = l.dot.style.display = ada ? '' : 'none';
      if (!ada) { l.y = null; continue; }
      const kiri = l.ax < W / 2 - (l.sisi === -1 ? -24 : l.sisi === 1 ? 24 : 0);
      if ((kiri ? -1 : 1) !== l.sisi) { l.sisi = kiri ? -1 : 1; l.y = null; }
      kolom[kiri ? 0 : 1].push(l);
    }
    // seimbangkan: satu sisi terlalu penuh, pindahkan yang paling dekat tengah
    for (const [a, b] of [[0, 1], [1, 0]]) while (kolom[a].length > kolom[b].length + 2) {
      kolom[a].sort((x, y) => Math.abs(x.ax - W / 2) - Math.abs(y.ax - W / 2)); const l = kolom[a].shift(); kolom[b].push(l);
    }
    let bergerak = false;
    kolom.forEach((k, s) => {
      k.sort((x, y) => x.ay - y.ay); const jeda = 8; let y = atas;
      for (const l of k) { l.ty = Math.max(y, l.ay - l.h / 2); y = l.ty + l.h + jeda; }
      let batas = bawah; for (let i = k.length - 1; i >= 0; i--) { k[i].ty = Math.min(k[i].ty, batas - k[i].h); batas = k[i].ty - jeda; }
      for (const l of k) {
        const y0 = l.y ?? l.ty; l.y = y0 + (l.ty - y0) * 0.25; if (Math.abs(l.ty - l.y) > 0.4) bergerak = true; else l.y = l.ty;
        const kiriBatas = window.innerWidth < 1024 ? 80 : 118; // lebar bilah alat
        const x = s === 0 ? Math.max(kiriBatas, Math.min(l.ax - l.w - 40, W * 0.3 - l.w)) : Math.min(W - l.w - 10, Math.max(l.ax + 40, W * 0.7));
        l.el.style.transform = `translate(${x.toFixed(1)}px,${l.y.toFixed(1)}px)`;
        const lx = l.ax > x + l.w / 2 ? x + l.w : x;
        l.ln.setAttribute('x1', lx.toFixed(1)); l.ln.setAttribute('y1', (l.y + l.h / 2).toFixed(1)); l.ln.setAttribute('x2', l.ax.toFixed(1)); l.ln.setAttribute('y2', l.ay.toFixed(1));
        l.dot.setAttribute('cx', l.ax.toFixed(1)); l.dot.setAttribute('cy', l.ay.toFixed(1));
      }
    });
    return bergerak;
  }

  // ── sentuh struktur untuk melihat namanya ──
  const sinar = new THREE.Raycaster(); let tekan = null;
  const turun = (e) => { tekan = e.isPrimary ? [e.clientX, e.clientY] : null; };
  const lepas = (e) => {
    if (!tekan || Math.hypot(e.clientX - tekan[0], e.clientY - tekan[1]) > 7) return;
    const r = canvas.getBoundingClientRect(), R = REGIO[S.kasus?.regio]; if (!R) return;
    sinar.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const pusat = vek(R.pusat);
    const h = sinar.intersectObjects([...S.mesh.values()].filter((m) => m.visible && m.material.opacity > 0.35), false).find((x) => x.point.distanceTo(pusat) < R.radius * 0.93);
    sorot(h ? h.object.name : null); onPilih?.(h ? h.object.name : null);
  };
  function sorot(id) {
    if (S.sorot) { const m = S.mesh.get(S.sorot); if (m) m.material.userData.u.uSorot.value = 0; }
    S.sorot = id; const m = id && S.mesh.get(id); if (m) m.material.userData.u.uSorot.value = 0.5; minta();
  }
  canvas.addEventListener('pointerdown', turun); canvas.addEventListener('pointerup', lepas);

  // ── kamera ──
  function terbang(p, t, ms = 650) { tw = { s: performance.now(), ms, p0: camera.position.clone(), t0: controls.target.clone(), p, t }; minta(); }
  controls.addEventListener('start', () => { tw = null; onSentuh?.(); });
  controls.addEventListener('change', minta);

  function ukur() {
    const w = panggung.clientWidth, h = panggung.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
    for (const l of label) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
    minta();
  }
  const ro = new ResizeObserver(ukur); ro.observe(panggung);

  function detak(now) {
    if (mati) return;
    raf = requestAnimationFrame(detak);
    const dt = Math.min(0.05, (now - kini) / 1000); kini = now;
    if (!S.kasus) return;
    if (S.t !== S.tuju) { S.t += (S.tuju - S.t) * Math.min(1, dt * 4.2); if (Math.abs(S.t - S.tuju) < 0.004) S.t = S.tuju; terapkanT(); }
    if (tw) {
      const k = Math.min(1, (now - tw.s) / tw.ms), e = 1 - Math.pow(1 - k, 3);
      camera.position.lerpVectors(tw.p0, tw.p, e); controls.target.lerpVectors(tw.t0, tw.t, e); if (k >= 1) tw = null; minta();
    }
    controls.update();
    if (!perlu) return; // diam = tidak menggambar, hemat baterai
    perlu = false;
    aturLampu(controls.target, REGIO[S.kasus.regio].radius);
    renderer.render(scene, camera);
    if (susunLabel(panggung.clientWidth, panggung.clientHeight)) perlu = true;
  }
  ukur(); raf = requestAnimationFrame(detak);
  const lapisanAda = () => [...new Set([...S.mesh.values()].map((m) => LAPIS[m.userData.jenis]))]; // lapisan yang ada di kasus ini

  return {
    async setKasus(kasus) {
      const no = ++antrean, sama = S.kasus?.regio === kasus.regio, gantiGrade = S.kasus?.id === kasus.id;
      const geos = await muat(kasus.regio);
      if (mati || no !== antrean) return null;
      if (gantiGrade && S.tuju === 1) S.t = 0.4; // grade lain pada kasus yang sama: bentuk berubah, sudut pandang tetap
      const pilih = gantiGrade ? S.sorot : null;
      bangun(kasus, geos); if (pilih) sorot(pilih);
      if (gantiGrade) return lapisanAda();
      if (sama) terbang(kPos.clone(), kTuju.clone(), 700);
      else { tw = null; camera.position.copy(kPos); controls.target.copy(kTuju); controls.update(); }
      return lapisanAda();
    },
    setSakit(on) { S.tuju = on ? 1 : 0; minta(); },
    setLapis(l) { S.lapis = { ...l }; if (S.kasus) terapkanLapis(); },
    setTembus(on) { S.tembus = on; if (S.kasus) terapkanLapis(); },
    setPutar(on) { controls.autoRotate = on; minta(); },
    sorot,
    zoom(f) {
      const off = camera.position.clone().sub(controls.target);
      off.setLength(clamp(off.length() * f, controls.minDistance, controls.maxDistance));
      terbang(controls.target.clone().add(off), controls.target.clone(), 320);
    },
    resetPandangan() { if (S.kasus) { kPos.copy(kTuju).addScaledVector(vek(S.kasus.kamera.arah).normalize(), jarakKamera()); terbang(kPos.clone(), kTuju.clone(), 700); } },
    dispose() {
      mati = true; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      canvas.removeEventListener('pointerdown', turun); canvas.removeEventListener('pointerup', lepas);
      bersihkan(); wadahLabel.innerHTML = ''; wadahGaris.innerHTML = '';
      simpanan.forEach((p) => p.then((g) => g.forEach((x) => x.dispose())).catch(() => {}));
      lingkungan.dispose(); renderer.dispose();
    },
  };
}
