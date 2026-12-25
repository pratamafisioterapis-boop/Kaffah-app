// Layar masuk portal pasien: cincin logam cair dan tulang belakang 3D (WebGL, tanpa pustaka).
// Bentuk tulang T10 sampai sakrum: Z-Anatomy (CC BY-SA 4.0), berdasarkan BodyParts3D. Lihat public/anatomi3d/LISENSI.txt.
const FS_CINCIN = `precision highp float;uniform float R,rb,t,ri,cx,cy,pr,H,px;uniform vec2 b;
float D(vec2 p){vec2 c=vec2(cx,cy);float q=atan(p.y-c.y,p.x-c.x);float d=abs(length(p-c)-R-.9*sin(q*3.+t*1.3)-.6*sin(q*5.-t*1.7)-ri*sin(q*7.+t*26.))-13.;float e=length(p-b)-rb;float k=30.,h=max(k-abs(d-e),0.)/k;return min(d,e)-h*h*k*.25;}
vec3 env(vec3 d){vec3 c=mix(vec3(.56,.67,.82),vec3(.95,.97,1.),smoothstep(-.7,.5,d.y));c=mix(c,vec3(.05,.27,.70),.8*exp(-pow((d.y+.16+.12*d.x)/.16,2.)));c+=.9*smoothstep(.70,.83,dot(d,normalize(vec3(-.45,.8,.45))));c+=.5*smoothstep(.90,.95,dot(d,normalize(vec3(.75,.35,.5))));c+=vec3(0.,.28,.58)*.8*smoothstep(.35,1.,dot(d,normalize(vec3(.7,-.6,.3))));return c;}
void main(){vec2 p=vec2(gl_FragCoord.x,H-gl_FragCoord.y)/px;float d=D(p);if(d>34.){gl_FragColor=vec4(0.);return;}
float a=1.-smoothstep(-.5,.5,d),w=13.+(rb-13.)*(1.-smoothstep(rb*.6,rb*2.1,length(p-b))),q=clamp(1.+d/w,0.,1.);vec2 g=vec2(D(p+vec2(.7,0.))-d,D(p+vec2(0.,.7))-d)/.7;vec3 n=normalize(vec3(g.x*q,-g.y*q,sqrt(max(1.-q*q,.0004))));
vec3 c=env(reflect(vec3(0.,0.,-1.),n));c=mix(c,vec3(.25,.42,.72),.4*smoothstep(.88,1.,q));c=clamp(c,0.,1.);
float ag=mod(atan(p.x-cx,cy-p.y)+6.28319,6.28319),is=(1.-smoothstep(pr-.05,pr+.05,ag))*smoothstep(0.,.06,pr);float lm=dot(c,vec3(.3,.5,.2));c=mix(c,mix(vec3(0.,.22,.72),vec3(.45,.78,1.),smoothstep(.35,.95,lm))+vec3(.55)*smoothstep(.93,1.,lm),.88*is);
float s=0.;if(a<1.){float e=1.-smoothstep(-10.,24.,D(p-vec2(0.,13.)));s=e*e*.3*(1.-a);}gl_FragColor=vec4(c*a+vec3(.12,.2,.36)*s,a+s);}`;
const VS_TULANG = `attribute vec3 p,n;attribute vec2 k;uniform float r,s,w,z;varying vec3 N,P;varying vec2 K;
void main(){vec3 q=p/600.;float a=.085*s*sin(w-q.y*.075);float x=1.5*s*(sin(w*1.-q.y*.075)-.35*sin(w));q.x+=x;float t=a*.9*cos(w-q.y*.075)/max(.0001,1.);q.y+=q.x*t*.35;
float o=r+.16*s*sin(w*.5+q.y*.05),C=cos(o),S=sin(o);vec3 u=vec3(q.x*C+q.z*S,q.y,q.z*C-q.x*S);vec3 m=normalize(n);m=vec3(m.x*C+m.z*S,m.y,m.z*C-m.x*S);
float e=.10,ce=cos(e),se=sin(e);u=vec3(u.x,u.y*ce-u.z*se,u.y*se+u.z*ce);m=vec3(m.x,m.y*ce-m.z*se,m.y*se+m.z*ce);N=m;P=vec3(u.xy,q.y);K=k;float d=1.-u.z*.012;gl_Position=vec4(u.x*z/d,u.y*z/d,-u.z*.03,1.);}`;
const FS_TULANG = `precision highp float;varying vec3 N,P;varying vec2 K;uniform float w,al,nz;
vec3 env(vec3 d){vec3 c=mix(vec3(.50,.62,.80),vec3(.97,.985,1.),smoothstep(-.7,.55,d.y));c+=.8*smoothstep(.72,.90,dot(d,normalize(vec3(-.5,.75,.45))));c+=vec3(.05,.35,.7)*.5*smoothstep(.4,1.,dot(d,normalize(vec3(.8,-.3,.2))));return c;}
void main(){vec3 n=normalize(N);if(!gl_FrontFacing)n=-n;float ao=pow(K.x,1.5);vec3 L=normalize(vec3(-.45,.7,.65));float l=max(0.,dot(n,L)),f=pow(1.-max(0.,n.z),3.);
vec3 r=reflect(vec3(0.,0.,-1.),n);float sp=pow(max(0.,dot(r,L)),38.);float g=P.z*.11-w*1.1;float nyala=pow(.5+.5*sin(g),6.);
vec3 tl=vec3(.955,.965,.985)*(.30+.78*l)+env(n)*.09;tl=mix(vec3(.08,.20,.44),tl,mix(.16,1.,ao));tl+=sp*.42*ao+vec3(.35,.62,1.)*f*.42;
vec3 ds=mix(vec3(.0,.20,.62),vec3(.02,.58,.95),.35+.65*l)*mix(.55,1.,ao)+sp*.8+vec3(.3,.7,1.)*f*.5;ds+=vec3(.10,.42,.55)*nyala;
vec3 c=mix(tl+vec3(.02,.10,.20)*nyala*(1.-ao)*1.6,ds,K.y);
float a=al;gl_FragColor=vec4(min(c,1.)*a,a);}`;
const LAYAR = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const PUTAR = Math.PI * 2;

const rakit = (g, vs, fs, atribut) => {
  const p = g.createProgram();
  for (const [jenis, isi] of [[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]]) { const s = g.createShader(jenis); g.shaderSource(s, isi); g.compileShader(s); g.attachShader(p, s); }
  atribut.forEach((n, i) => g.bindAttribLocation(p, i, n)); g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
  g.useProgram(p); const u = {};
  return (n, ...v) => { u[n] = u[n] || g.getUniformLocation(p, n); g[`uniform${v.length}f`](u[n], ...v); };
};

const buatCincin = (c) => {
  const g = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false }), u = g && rakit(g, LAYAR, FS_CINCIN, ['a']); if (!u) return null;
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  return { g, u };
};

const buatTulang = (c, siap, gagal) => {
  const g = typeof DecompressionStream === 'undefined' ? null : c.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true }), u = g && rakit(g, VS_TULANG, FS_TULANG, ['p', 'n', 'k']); if (!u) return null;
  const t = { g, u, n: 0 };
  fetch('/anatomi3d/tulang-masuk.bin').then((r) => { if (!r.ok) throw new Error('tulang'); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }).then((a) => {
    // kepala: jumlah titik dan indeks; lalu 12 byte per titik (disusun per byte supaya mampat), lalu indeks
    const [nv, ni] = new Uint32Array(a, 0, 2), k = new Uint8Array(a, 8, nv * 12), v = new Uint8Array(nv * 12);
    for (let j = 0; j < 12; j++) for (let i = 0; i < nv; i++) v[i * 12 + j] = k[j * nv + i];
    g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, v, g.STATIC_DRAW);
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint8Array(a.slice(8 + nv * 12)), g.STATIC_DRAW);
    [[3, g.SHORT, false, 0], [3, g.BYTE, true, 6], [2, g.UNSIGNED_BYTE, true, 9]].forEach(([n, y, z, o], i) => { g.enableVertexAttribArray(i); g.vertexAttribPointer(i, n, y, z, 12, o); });
    g.enable(g.DEPTH_TEST); t.n = ni; siap();
  }).catch(gagal);
  return t;
};

/**
 * akar: seluruh layar; kanvas: cincin; kanvasTulang, poster, cadangan: tulang dan pengganti tanpa WebGL;
 * alas: latar yang dilubangi saat masuk; ruang(): kotak tempat cincin pada layar yang sedang tampil.
 */
export const pasangMasuk = ({ akar, kanvas, kanvasTulang, poster, cadangan, alas, ruang }) => {
  const tenang = window.matchMedia('(prefers-reduced-motion: reduce)');
  let layar = 'sapa', fase = 'isi', n = 0, riak = 0, sudut = 0, putaran = 0, awal = performance.now(), W = 0, H = 0, px = 1, cx = 0, tuju = { y: 0, R: 120 }, rSapa = 120;
  let hidup = false, mati = false, sampai = 0, sebelum = 0, jam = 0, af = 0, usai = null, geser = null, arah = 0;
  const R = [6, 0], Y = [0, 0], a = [-3.4, 0], rb = [16, 0], go = [0, 0], pr = [0, 0], tampak = [0, 0], putarTulang = [0, 0];
  const cincin = buatCincin(kanvas), pakaiPoster = () => { poster.hidden = false; };
  if (!cincin) cadangan.hidden = false;

  // pegas: s = [nilai, kecepatan]
  const pegas = (s, t, k, r, dt) => { for (let i = 0; i < 2; i++) { const e = dt / 2; s[1] += (k * (t - s[0]) - 2 * r * Math.sqrt(k) * s[1]) * e; s[0] += s[1] * e; } if (tenang.matches) { s[0] = t; s[1] = 0; } };

  const ukur = () => {
    const l = akar.getBoundingClientRect(), k = ruang(layar).getBoundingClientRect(); if (!l.width || !k.width) return;
    if (l.width !== W || l.height !== H) { W = l.width; H = l.height; px = Math.min(2, window.devicePixelRatio || 1); kanvas.width = Math.round(W * px); kanvas.height = Math.round(H * px); }
    cx = k.left - l.left + k.width / 2;
    const r = Math.max(48, Math.min(layar === 'sapa' ? 126 : 116, Math.min(k.width, k.height) / 2 - (layar === 'sapa' ? 30 : 24))), baru = !tuju.y;
    tuju = { y: k.top - l.top + k.height / 2, R: r }; if (layar === 'sapa') rSapa = r; if (baru) Y[0] = tuju.y;
    akar.style.setProperty('--msk-s', (r / 116).toFixed(3)); jalan();
  };

  const gambarTulang = (dt, diam) => {
    const sapa = layar === 'sapa'; pegas(tampak, sapa ? 1 : 0, sapa ? 26 : 420, 1, dt); const m = Math.max(0, Math.min(1, tampak[0]));
    const letak = `translate(${cx - 132}px,${Y[0] - 132}px) scale(${rSapa / 126})`; kanvasTulang.style.transform = letak; poster.style.transform = letak; poster.style.opacity = m;
    if (!tulang?.n) return;
    if (geser == null) arah += (Math.round(arah / PUTAR) * PUTAR - arah) * Math.min(1, dt * .5);
    pegas(putarTulang, arah, 120, .75, dt); const { g, u } = tulang; g.viewport(0, 0, 528, 528); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); if (m < .01) return;
    const w = diam ? 1 : jam; u('r', .95 + putarTulang[0] + (diam ? 0 : .5 * Math.sin(w * .55)) + (1 - m) * (sapa ? -1.6 : 1.6)); u('s', diam ? 0 : 1); u('w', w * 1.25); u('z', .0418 * (sapa ? .8 + .2 * m : .55 + .45 * m)); u('al', m);
    g.drawElements(g.TRIANGLES, tulang.n, g.UNSIGNED_SHORT, 0);
  };

  const lukis = (dt) => {
    const ok = fase === 'ok', cek = fase === 'cek', sapa = layar === 'sapa', diam = tenang.matches, penuh = Math.hypot(Math.max(cx, W - cx), Math.max(tuju.y, H - tuju.y)) + 30, isi = fase === 'salah' ? 0 : n;
    if (sapa) { if (!diam) sudut += dt * .75; if (performance.now() - awal < 60000) sampai = performance.now() + 2600; }
    else if (cek) { if (!diam) sudut += dt * 9; sampai = performance.now() + 2600; } else if (!ok) sudut = putaran + isi / 8 * PUTAR;
    pegas(R, ok ? penuh + 40 : tuju.R, ok ? 13 : 60, ok ? 1 : .55, dt); pegas(Y, tuju.y, 60, .8, dt); pegas(a, sudut, 70, .78, dt); pegas(rb, 22 * Math.max(.7, Math.min(1, tuju.R / 116)), 260, .45, dt); pegas(go, 0, 420, .2, dt); pegas(pr, sapa ? 0 : isi / 8 * 6.35, 70, 1, dt); riak *= Math.exp(-dt * 4.5);
    const r = Math.max(1, R[0]), y = Y[0], x = cx + go[0];
    if (ok) {
      sampai = performance.now() + 2600; alas.style.clipPath = `path(evenodd,"M0 0H${W}V${H}H0ZM${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z")`;
      if (r > penuh && usai) { const f = usai; usai = null; f(); }
    }
    gambarTulang(dt, diam);
    if (!cincin) { cadangan.style.transform = `translate(${x - 100}px,${y - 100}px) scale(${r / 91})`; return; }
    const { g, u } = cincin, b = (r + 60) * px, x0 = Math.max(0, x * px - b), y0 = Math.max(0, kanvas.height - y * px - b);
    g.viewport(0, 0, kanvas.width, kanvas.height); g.disable(g.SCISSOR_TEST); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.SCISSOR_TEST); g.scissor(x0, y0, Math.min(kanvas.width - x0, 2 * b), Math.min(kanvas.height - y0, 2 * b));
    u('R', r); u('rb', rb[0]); u('t', diam ? 0 : jam); u('ri', diam ? 0 : riak); u('cx', x); u('cy', y); u('H', kanvas.height); u('px', px); u('pr', Math.max(0, pr[0])); u('b', x + Math.sin(a[0]) * r, y - Math.cos(a[0]) * r); g.drawArrays(g.TRIANGLES, 0, 3);
  };

  // gambar hanya berjalan selama ada gerak, lalu tidur
  function jalan() {
    sampai = performance.now() + 2600; if (hidup || mati) return; hidup = true; sebelum = performance.now();
    const f = (t) => { if (mati) return; if (t > sampai) { hidup = false; return; } const dt = Math.min(.032, Math.max(.001, (t - sebelum) / 1000)); sebelum = t; jam += dt; lukis(dt); af = requestAnimationFrame(f); };
    af = requestAnimationFrame(f);
  }

  const tulang = buatTulang(kanvasTulang, () => { if (!mati) jalan(); }, pakaiPoster); if (!tulang) pakaiPoster();
  const amati = new ResizeObserver(ukur); amati.observe(akar); amati.observe(ruang('sapa')); amati.observe(ruang('isi')); ukur();

  return {
    layar(l) { if (l === layar) return; if (l === 'isi') { putaran = Math.ceil((a[0] - .4) / PUTAR) * PUTAR; riak = 3; } else { sudut = a[0]; awal = performance.now(); riak = 2; } layar = l; n = 0; ukur(); },
    isi(j) { if (j > n) { riak = Math.min(3.2, riak + 1.8); rb[1] += 130; } else if (j < n) riak = 1.2; n = j; jalan(); },
    tolak() { riak = 5; go[1] = 700; jalan(); },
    fase(f) { if (f === fase) return; if (f === 'salah') { putaran += Math.round((a[0] - putaran) / PUTAR) * PUTAR; riak = 5; go[1] = 700; } fase = f; jalan(); },
    buka(f) { usai = f; fase = 'ok'; jalan(); },
    pegang(x) { geser = x; awal = performance.now(); jalan(); },
    seret(x) { if (geser == null) return; arah += (x - geser) * .014; geser = x; awal = performance.now(); jalan(); },
    lepas() { geser = null; },
    bongkar() { mati = true; cancelAnimationFrame(af); amati.disconnect(); [cincin, tulang].forEach((o) => o?.g.getExtension('WEBGL_lose_context')?.loseContext()); },
  };
};
