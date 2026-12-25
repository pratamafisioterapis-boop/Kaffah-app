// Merkuri: tetesan logam cair yang menyatu dan berpisah, dihitung kartu grafis (WebGL).
// Satu gambar dipakai bersama oleh semua tempat yang sedang memuat, jadi bebannya tetap satu.
// Untuk sapaan pembuka (SplashScreen.jsx) logamnya bisa membuka menjadi cincin, dengan warna logam per peran.
// Berkas ini berjalan di pekerja (pekerja.js) atau, bila browser belum mendukung, di halaman.
const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const FS = `precision highp float;uniform vec2 r;uniform float t,b;uniform vec3 w;
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float map(vec3 p){
if(b>.001){float z=1.-b,q=atan(p.y,p.x);
float c=length(vec2(length(p.xy-vec2(0.,.05*sin(t)*z))-1.12*b,p.z))-mix(.5,.085,1.-z*z)-b*(.03*sin(q*3.+t*1.3)+.016*sin(q*5.-t*1.7));
if(b>.97)return c;
c=sm(c,length(p-vec3(.78*sin(t*1.1),.42*cos(t*.9),.3*cos(t*1.1)))-.36*z+.03,.5*z+.001);
c=sm(c,length(p-vec3(.62*cos(t*.8+2.),.72*sin(t*1.2+1.),.3*sin(t)))-.3*z+.03,.5*z+.001);
return sm(c,length(p-vec3(-.74*sin(t*.9+.8),-.62*cos(t*1.05),.2))-.25*z+.03,.45*z+.001);}
float d=length(p-vec3(.0,.05*sin(t),0.))-.5;
d=sm(d,length(p-vec3(.78*sin(t*1.1),.42*cos(t*.9),.3*cos(t*1.1)))-.33,.5);
d=sm(d,length(p-vec3(.62*cos(t*.8+2.),.72*sin(t*1.2+1.),.3*sin(t)))-.27,.5);
return sm(d,length(p-vec3(-.74*sin(t*.9+.8),-.62*cos(t*1.05),.2))-.22,.45);}
vec3 nr(vec3 p){vec2 e=vec2(.002,0.);return normalize(vec3(map(p+e.xyy)-map(p-e.xyy),map(p+e.yxy)-map(p-e.yxy),map(p+e.yyx)-map(p-e.yyx)));}
vec3 env(vec3 d){vec3 c=mix(vec3(.60,.72,.88),vec3(.93,.96,1.),smoothstep(-.8,.55,d.y));
c=mix(c,vec3(.05,.30,.74),.8*exp(-pow((d.y+.1+.12*d.x)/.17,2.)));
c+=.9*smoothstep(.70,.82,dot(d,normalize(vec3(-.45,.8,.45))));c+=.55*smoothstep(.90,.95,dot(d,normalize(vec3(.75,.35,.5))));
c+=vec3(.0,.30,.62)*.7*smoothstep(.35,1.,dot(d,normalize(vec3(.7,-.6,.3))));return c;}
void main(){vec2 u=(2.*gl_FragCoord.xy-r)/r.y;vec3 o=vec3(0.,0.,4.2),d=normalize(vec3(u*.34,-1.));
gl_FragColor=vec4(0.);if(length(cross(o,d))>1.4)return;
float s=2.4,m=9.;bool k=false;
float g=b>.001?.85:.92;
for(int i=0;i<70;i++){float h=map(o+d*s);m=min(m,h);if(h<.0015){k=true;break;}s+=h*g;if(s>5.8)break;}
float px=2.9/r.y;if(!k&&m>px)return;
float a=k?1.:1.-m/px;vec3 p=o+d*s,n=nr(p);float f=pow(1.-max(dot(n,-d),0.),4.);
vec3 c=env(reflect(d,n))*mix(vec3(.88,.93,1.),vec3(1.),f);c=clamp(mix(c,vec3(.8,.9,1.),f*.5),0.,1.);
float L=dot(c,vec3(.3,.59,.11));
c=mix(c,vec3(.985,.985,1.)*(.5+.5*smoothstep(.1,.95,L)),w.x);c=mix(c,vec3(.05,.055,.07)+.92*pow(L,3.2),w.y);gl_FragColor=vec4(c*a,a);}`;

export const AWAL = 1.4; // detik ke berapa gambar diam /merkuri.webp diambil, supaya sambungannya tidak terlihat

const siapkan = (kanvas) => {
  const g = kanvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true });
  if (!g) return null;
  const p = g.createProgram();
  for (const [jenis, isi] of [[g.VERTEX_SHADER, VS], [g.FRAGMENT_SHADER, FS]]) {
    const s = g.createShader(jenis); g.shaderSource(s, isi); g.compileShader(s); g.attachShader(p, s);
  }
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) return null;
  g.useProgram(p);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const a = g.getAttribLocation(p, 'a'); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  const [r, t, b, w] = ['r', 't', 'b', 'w'].map((n) => g.getUniformLocation(p, n));
  return (sisi, waktu, cincin = 0, logam = '') => {
    if (kanvas.width !== sisi) { kanvas.width = sisi; kanvas.height = sisi; }
    g.viewport(0, 0, sisi, sisi); g.uniform2f(r, sisi, sisi); g.uniform1f(t, waktu); g.uniform1f(b, cincin);
    const k = Math.min(1, cincin / .8); g.uniform3f(w, logam === 'platinum' ? k : 0, logam === 'titanium' ? k : 0, 0); g.drawArrays(g.TRIANGLES, 0, 3);
  };
};

/** @returns {{tambah, buka, hapus}|null} null bila perangkat tidak punya WebGL. */
export const buatPanggung = (kanvas, { tampil, gagal }) => {
  let gambar = null;
  try { gambar = siapkan(kanvas); } catch { /* tanpa WebGL */ }
  if (!gambar) return null;
  const isi = new Map();
  let jalan = 0, mulai = 0, henti = 0, lalu = 0, skala = 1, lama = [];
  const berhenti = () => { cancelAnimationFrame(jalan); jalan = 0; henti = performance.now(); };
  const gugur = () => { berhenti(); isi.clear(); gagal(); };
  kanvas.addEventListener?.('webglcontextlost', gugur);
  const bingkai = (kini) => {
    jalan = requestAnimationFrame(bingkai);
    const jeda = kini - lalu; lalu = kini;
    // Perangkat tersendat: turunkan ketajaman; tetap berat di titik terendah: kembali ke gambar diam.
    if (jeda > 0 && jeda < 500 && lama.push(jeda) >= 12) {
      const rata = lama.reduce((a, b) => a + b) / lama.length; lama = [];
      if (rata > 80 && skala <= .5) { gugur(); return; }
      if (rata > 26) skala = Math.max(.5, skala * .75);
    }
    const waktu = AWAL + (kini - mulai) / 1000;
    const biasa = [...isi.values()].filter((x) => !x.cincin).map((x) => x.sisi);
    if (biasa.length) gambar(Math.round(Math.max(...biasa) * skala), waktu);
    // Cincin digambar sendiri-sendiri, setelah yang biasa disalin.
    [...isi].sort((a, b) => !!a[1].cincin - !!b[1].cincin).forEach(([id, x]) => {
      if (x.cincin) {
        const q = x.buka ? Math.min(1, (kini - x.buka) / 1000) : 0;
        gambar(Math.round(x.sisi * skala), waktu, Math.max(0, q * q * (3 - 2 * q)), x.cincin);
      }
      x.c.clearRect(0, 0, x.sisi, x.sisi); x.c.drawImage(kanvas, 0, 0, x.sisi, x.sisi);
      if (!x.sudah) { x.sudah = true; tampil(id); }
    });
  };
  return {
    tambah(id, tujuan, cincin) {
      const c = tujuan.getContext('2d'); if (!c) return;
      isi.set(id, { c, sisi: tujuan.width, cincin });
      if (jalan) return;
      const kini = performance.now();
      // Layar memuat yang berurutan (buka aplikasi, lalu isi halaman) melanjutkan gerak yang sama.
      if (!mulai || kini - henti > 400) mulai = kini;
      lalu = 0; lama = []; jalan = requestAnimationFrame(bingkai);
    },
    buka(id) { const x = isi.get(id); if (x) x.buka = performance.now(); },
    hapus(id) { isi.delete(id); if (!isi.size && jalan) berhenti(); },
  };
};
