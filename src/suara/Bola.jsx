import React, { useEffect, useRef } from 'react';
// Bola kaca 3D (WebGL): sinar masuk lewat permukaan kaca, dibiaskan, lalu ditelusuri menembus pusaran air di dalamnya.
// Bisa diputar dengan jari. Resolusi turun sendiri bila HP tidak kuat; berhenti digambar saat ditutup.
const V = 'attribute vec2 p;varying vec2 u;void main(){u=p;gl_Position=vec4(p,0.,1.);}';
const F = `precision highp float;varying vec2 u;uniform float t,g,w,px;uniform vec2 r;uniform sampler2D d;
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 q=(i.xy+vec2(37.,17.)*i.z)+f.xy;vec2 v=texture2D(d,(q+.5)/256.).yx;return mix(v.x,v.y,f.z);}
mat2 R(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float riak(vec3 p){return n3(p*1.9+vec3(0.,t*.7,t*.3))-.5+(n3(p*4.2-vec3(t*.9,0.,t*.5))-.5)*.35;}
float D(vec3 p){return length(p)-1.-w*riak(p);}
// studio: kotak cahaya besar di kiri atas, garis cahaya di kanan, cakrawala biru di bawah
vec3 langit(vec3 v){vec3 c=mix(vec3(.004,.010,.022),vec3(.03,.09,.19),smoothstep(-.6,.9,v.y));
 vec3 a=normalize(vec3(-.62,.66,.52));float k=dot(v,a);vec3 s=normalize(cross(a,vec3(0.,1.,0.)));vec3 e=cross(s,a);vec2 b=abs(vec2(dot(v,s),dot(v,e)));
 c+=vec3(1.05,1.2,1.35)*smoothstep(.34,.27,b.x)*smoothstep(.26,.19,b.y)*step(0.,k)*1.35;
 c+=vec3(.35,.62,1.)*smoothstep(.12,0.,abs(v.x-.78))*smoothstep(-.7,.1,v.y)*smoothstep(.95,.3,v.y)*.9;
 c+=vec3(.12,.38,.85)*smoothstep(.3,0.,abs(v.y+.62))*.55;return c;}
mat3 putar;
// kerapatan & cahaya pusaran di titik p (di dalam bola)
vec4 air(vec3 p){p=putar*p;float q=length(p.xy);float m=t*.5+3.3*exp(-q*1.5);p.xy=R(m)*p.xy;
 vec3 o=p*1.7+vec3(0.,0.,t*.12);float a=n3(o),b=n3(o*2.3+a*2.1),c=n3(o*5.3+b*2.4),e2=n3(o*11.+c*2.);
 float th=atan(p.y,p.x+1e-4);float len=.5+.5*sin(th*2.+q*7.+a*4.2);
 float z=p.z-(a-.5)*1.05*q-.24*sin(th*2.+q*4.6);float lembar=exp(-z*z*(15.-7.*q));
 float isi=len*.62+b*.46+c*.18;float k=lembar*smoothstep(.62,.98,isi)*smoothstep(1.,.86,length(p));
 float urat=1.-abs(fract(isi*3.1+c*.35)*2.-1.);float busa=smoothstep(.66,1.,urat)*lembar*(.35+.65*e2)*smoothstep(1.,.86,length(p));
 float r1=length(p);float gel=smoothstep(.72,.80,n3(p*13.+vec3(0.,-t*1.1,0.)))*smoothstep(.95,.6,r1)*.55; // gelembung halus
 vec3 e=mix(vec3(.006,.05,.20),vec3(.07,.34,.92),smoothstep(.05,.7,k));e=mix(e,vec3(.62,.86,1.),smoothstep(.55,1.,k*(.45+c*.95)));
 float inti=exp(-dot(p,p)*26.);
 return vec4(e*k*2.6+vec3(.78,.93,1.)*busa*2.3+vec3(.45,.75,1.)*gel*b+vec3(.6,.85,1.)*inti*(1.6+3.*g),k*2.6+busa*1.8+gel*.3+.03);}
void main(){vec3 ro=vec3(0.,0.,4.4),rd=normalize(vec3(u*1.075,-4.05));
 float B=dot(ro,rd),rr=1.+w*.75,C=dot(ro,ro),q0=B*B-C+rr*rr;if(q0<0.){gl_FragColor=vec4(0.);return;}
 float l=-B-sqrt(q0),mn=9.;bool kena=false;vec3 p=ro+rd*l;
 if(w<.002){kena=true;}else for(int i=0;i<18;i++){float e=D(p);mn=min(mn,e);if(e<.0015){kena=true;break;}l+=e*.9;if(l>-B+.35)break;p=ro+rd*l;}
 float tepi=kena?1.:1.-smoothstep(0.,px*1.6,mn);if(tepi<=0.){gl_FragColor=vec4(0.);return;}
 float cy=cos(r.x),sy=sin(r.x),cx=cos(r.y),sx=sin(r.y);putar=mat3(cy,0.,sy,0.,1.,0.,-sy,0.,cy)*mat3(1.,0.,0.,0.,cx,-sx,0.,sx,cx);
 vec2 h=vec2(.012,0.);vec3 n=normalize(p);if(w>.001)n=normalize(vec3(D(p+h.xyy)-D(p-h.xyy),D(p+h.yxy)-D(p-h.yxy),D(p+h.yyx)-D(p-h.yyx)));
 vec3 m=p*3.1+vec3(0.,t*.35,0.);float a0=n3(m);n=normalize(n+(vec3(n3(m+h.xyy*9.),n3(m+h.yxy*9.),n3(m+h.yyx*9.))-a0)*(.05+.6*w));
 float cs=max(0.,-dot(rd,n));float fr=.035+.965*pow(1.-cs,4.2);
 vec3 v=refract(rd,n,1./1.22);float pj=max(.02,-2.*dot(p,v));
 vec3 col=vec3(0.);float tr=1.;const int N=26;float dl=pj/float(N);float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(t*60.)*5.588,vec2(.06711056,.00583715))));
 for(int i=0;i<N;i++){vec4 c=air(p+v*(float(i)+j)*dl);float a=1.-exp(-c.a*dl*2.3);col+=tr*c.rgb*a*(1.05+.55*g);tr*=1.-a;if(tr<.03)break;}
 vec3 ex=p+v*pj,ne=-normalize(ex);
 col+=tr*(langit(reflect(v,ne))*.42+vec3(.004,.014,.034));
 col+=vec3(.30,.66,1.)*pow(max(0.,dot(normalize(ex),normalize(vec3(.5,-.72,-.1)))),7.)*(.55+.5*g)*(.35+.65*tr);
 vec3 pan=langit(reflect(rd,n));col=mix(col,pan,fr);col+=pan*.26;
 col+=vec3(.22,.55,1.)*pow(1.-cs,3.4)*(.5+.5*g);
 float kl=pow(max(0.,dot(reflect(rd,n),normalize(vec3(-.55,.68,.6)))),90.);col+=kl*1.1;
 col=max(col,0.);col=col*(1.+col*.28)/(1.+col*.5);gl_FragColor=vec4(col*tepi,tepi);}`;
//               laju putar, terang, riak permukaan
const RASA = { diam: [0.5, 0.1, 0.008], dengar: [1.05, 0.4, 0.028], pikir: [2.7, 0.3, 0.016], bicara: [1.35, 0.7, 0.045] };
const derau = (gl) => { const N = 256, a = new Uint8Array(N * N), o = new Uint8Array(N * N * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 256; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; o[i] = a[y * N + x]; o[i + 1] = a[((y - 17) & 255) * N + ((x - 37) & 255)]; o[i + 3] = 255; } gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); };

export default function Bola({ keadaan }) {
  const ref = useRef(null); const k = useRef(keadaan); k.current = keadaan;
  useEffect(() => {
    const c = ref.current; const gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' }); if (!gl) { c.dataset.polos = ''; return undefined; }
    const pr = gl.createProgram(); for (const [j, x] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, F]]) { const s = gl.createShader(j); gl.shaderSource(s, x); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(s)); gl.attachShader(pr, s); } gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { c.dataset.polos = ''; return undefined; } gl.useProgram(pr); derau(gl);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const l = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    const U = Object.fromEntries(['t', 'g', 'w', 'r', 'px'].map((x) => [x, gl.getUniformLocation(pr, x)]));
    const lebar = c.clientWidth || 240; let skala = Math.min(devicePixelRatio || 1, 1.75);
    const ukur = () => { const p = Math.max(96, Math.round(lebar * skala)); c.width = c.height = p; gl.viewport(0, 0, p, p); gl.uniform1f(U.px, 2 / p); }; ukur();
    // putar dengan jari: lengket 1:1, lalu lanjut dengan momentum dan kembali pelan ke sudut semula
    const a = { x: 0.35, y: -0.42, vx: 0, vy: 0, pegang: null, geser: 0 }; const T = c.parentElement;
    const turun = (e) => { a.pegang = { x: e.clientX, y: e.clientY, t: performance.now() }; a.geser = 0; T.setPointerCapture?.(e.pointerId); };
    const jalan = (e) => { if (!a.pegang) return; const n = performance.now(), dx = (e.clientX - a.pegang.x) / lebar * 2.6, dy = (e.clientY - a.pegang.y) / lebar * 2.6, dt = Math.max(8, n - a.pegang.t) / 1000; a.geser += Math.abs(e.clientX - a.pegang.x) + Math.abs(e.clientY - a.pegang.y); a.x += dx; a.y += dy; a.vx = dx / dt; a.vy = dy / dt; a.pegang = { x: e.clientX, y: e.clientY, t: n }; };
    const lepas = () => { a.pegang = null; }; const klik = (e) => { if (a.geser > 10) { e.stopPropagation(); e.preventDefault(); a.geser = 0; } };
    T.addEventListener('pointerdown', turun); T.addEventListener('pointermove', jalan); T.addEventListener('pointerup', lepas); T.addEventListener('pointercancel', lepas); T.addEventListener('click', klik, true);
    const tenang = matchMedia('(prefers-reduced-motion: reduce)').matches; const m = [0.5, 0.1, 0.012]; let t = 6, last = performance.now(), id = 0, berat = 0, hitung = 0, gulir = -999; const saatGulir = () => { gulir = performance.now(); }; window.addEventListener('scroll', saatGulir, { capture: true, passive: true });
    const gambar = (n) => {
      id = requestAnimationFrame(gambar); if (document.hidden) { last = n; return; } if (k.current === 'diam' && !a.pegang && (n - last < 40 || n - gulir < 180)) { if (n - gulir < 180) last = n; return; } // hemat baterai saat menunggu
      const jeda = n - last; const dt = Math.min(0.05, jeda / 1000); last = n; const s = RASA[k.current]; for (let i = 0; i < 3; i++) m[i] += (s[i] - m[i]) * Math.min(1, dt * (i ? 5 : 2.5));
      if (k.current !== 'diam' && ++hitung > 20) { berat += (jeda > 24 ? 1 : -0.5); if (berat < 0) berat = 0; if (berat > 14 && skala > 0.75) { skala *= 0.8; berat = 0; hitung = 0; ukur(); } }
      if (!a.pegang) { a.x += a.vx * dt; a.y += a.vy * dt; const re = Math.exp(-dt * 1.8); a.vx *= re; a.vy *= re; a.y += (-0.42 - a.y) * dt * 0.7; }
      const suku = k.current === 'bicara' ? 0.5 + 0.5 * Math.sin(n / 95) * Math.sin(n / 257) + 0.25 * Math.sin(n / 61) : k.current === 'dengar' ? 0.8 + 0.2 * Math.sin(n / 330) : 1;
      if (!tenang) t += dt * m[0]; const ay = tenang ? 0 : Math.sin(n / 2600) * 0.16;
      gl.uniform1f(U.t, t); gl.uniform1f(U.g, m[1] * suku); gl.uniform1f(U.w, tenang ? 0 : m[2] * (0.55 + 0.45 * suku)); gl.uniform2f(U.r, a.x + ay, a.y + ay * 0.6); gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    id = requestAnimationFrame(gambar);
    return () => { window.removeEventListener('scroll', saatGulir, { capture: true }); cancelAnimationFrame(id); T.removeEventListener('pointerdown', turun); T.removeEventListener('pointermove', jalan); T.removeEventListener('pointerup', lepas); T.removeEventListener('pointercancel', lepas); T.removeEventListener('click', klik, true); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  }, []);
  return <canvas ref={ref} className="ts-air" aria-hidden="true" />;
}
