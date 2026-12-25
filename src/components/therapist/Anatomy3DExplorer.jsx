import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KASUS, REGIO, LAPISAN, namaLapisan, padaGrade, tombolRegio } from '@/lib/anatomi3d/kasus';
import { STRUKTUR } from '@/lib/anatomi3d/struktur';
import './anatomy3dCases.css';

// Menu "Anatomi 3D" di akun terapis: model anatomi asli (atlas Z-Anatomy) per kasus. Terapis memilih regio dan
// kasus, membandingkan normal dengan sakit, menyalakan lapisan, dan menyentuh struktur untuk melihat namanya.
// Data kasus di src/lib/anatomi3d/kasus.js, mesin three.js di mesin.js (dimuat terpisah).

const DISC_SVG = (herniated, uid) => `<svg viewBox="0 0 160 112" role="img" aria-label="${herniated ? 'Diskus dengan herniasi' : 'Diskus normal'}">
  <defs>
    <linearGradient id="${uid}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d84c4"/><stop offset="1" stop-color="#5d5496"/></linearGradient>
    <radialGradient id="${uid}t" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#e4def8"/><stop offset="1" stop-color="#a69cdb"/></radialGradient>
    <radialGradient id="${uid}n" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#bfe0ff"/><stop offset=".6" stop-color="#4f9cf0"/><stop offset="1" stop-color="#2f6fd0"/></radialGradient>
    <radialGradient id="${uid}r" cx=".4" cy=".3" r=".9"><stop offset="0" stop-color="#ffb4a0"/><stop offset=".5" stop-color="#ff5a42"/><stop offset="1" stop-color="#c42a1e"/></radialGradient>
  </defs>
  <ellipse cx="80" cy="96" rx="62" ry="10" fill="rgba(0,0,0,.35)"/>
  ${herniated ? `<ellipse cx="136" cy="60" rx="21" ry="16" fill="url(#${uid}r)" opacity=".95"/>` : ''}
  <path d="M14 48v16c0 17 29 30 66 30s66-13 66-30V48z" fill="url(#${uid}s)"/>
  <ellipse cx="80" cy="48" rx="66" ry="31" fill="url(#${uid}t)"/>
  <ellipse cx="80" cy="48" rx="57" ry="26.5" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.2"/>
  <ellipse cx="80" cy="48" rx="48" ry="22" fill="none" stroke="rgba(110,98,175,.5)" stroke-width="1.2"/>
  <ellipse cx="80" cy="48" rx="39" ry="18" fill="none" stroke="rgba(255,255,255,.4)" stroke-width="1.2"/>
  <ellipse cx="${herniated ? 86 : 80}" cy="48" rx="27" ry="12.5" fill="url(#${uid}n)"/>
  ${herniated
    ? `<path d="M96 41c14-4 30-3 40 3 9 5 7 17-3 20-12 3-26 0-37-7z" fill="url(#${uid}r)"/><ellipse cx="124" cy="46" rx="9" ry="3" fill="rgba(255,255,255,.35)"/>`
    : '<ellipse cx="72" cy="43" rx="10" ry="3.6" fill="rgba(255,255,255,.35)"/>'}
</svg>`;

const MINI_NAMES = [
  ...Array.from({ length: 7 }, (_, i) => `C${i + 1}`),
  ...Array.from({ length: 12 }, (_, i) => `T${i + 1}`),
  ...Array.from({ length: 5 }, (_, i) => `L${i + 1}`),
  'S1',
];
const MiniSpine = ({ upper, lower }) => {
  const a = MINI_NAMES.indexOf(upper), b = MINI_NAMES.indexOf(lower);
  let y = 40;
  const items = MINI_NAMES.map((nm, i) => {
    const t = nm[0];
    const h = t === 'C' ? 5.2 : t === 'T' ? 6.4 : t === 'L' ? 8 : 16;
    const w = t === 'C' ? 9 : t === 'T' ? 12 : t === 'L' ? 16 : 17;
    const cx = 50 + 7 * Math.sin((i / 24) * Math.PI * 2 + 1.3) + (t === 'S' ? 4 : 0);
    const on = i === a || i === b;
    const it = { nm, x: cx - w / 2, y, w, h, on };
    y += h + 1.6;
    return it;
  });
  return (
    <svg viewBox="0 0 100 250" aria-hidden="true">
      <ellipse cx="52" cy="22" rx="13" ry="15" fill="rgba(110,160,230,.18)" stroke="rgba(150,195,255,.4)" />
      <path d="M18 62Q20 44 42 40L62 40Q84 44 86 62L84 150Q88 190 78 224Q62 232 54 226Q44 232 26 224Q16 190 18 150Z" fill="rgba(80,130,200,.1)" stroke="rgba(150,195,255,.3)" />
      {items.map((it) => <rect key={it.nm} x={it.x} y={it.y} width={it.w} height={it.h} rx="2" fill={it.on ? '#ffb347' : '#e0c79d'} />)}
      {items.filter((it) => it.on).map((it) => <rect key={`${it.nm}-hi`} x={it.x - 3} y={it.y - 2} width={it.w + 6} height={it.h + 4} rx="4" fill="none" stroke="#ff4a3a" strokeWidth="1.5" />)}
    </svg>
  );
};

const TITIK_TUBUH = { kepala: [50, 24], leherdepan: [43, 49], belikat: [42, 60], pinggang: [46, 106], ekor: [50, 128], betis: [40, 192], tungkai: [40, 158], bahu: [29, 66], siku: [22, 100], tangan: [17, 132], panggul: [38, 126], paha: [40, 146], lutut: [40, 170], kaki: [40, 222] };
const MiniTubuh = ({ regio }) => {
  const [x, y] = TITIK_TUBUH[regio] ?? TITIK_TUBUH[REGIO[regio].di];
  return (
    <svg viewBox="0 0 100 250" aria-hidden="true">
      <g fill="rgba(110,160,230,.2)" stroke="rgba(150,195,255,.45)" strokeLinejoin="round">
        <ellipse cx="50" cy="27" rx="10.5" ry="13" />
        <path d="M45 40h10v7c4 4 12 4 17 7 6 4 6 12 7 20l4 26 4 30c1 6-6 7-7 1l-6-30-5-24-1 22c0 10 5 18 4 34l-5 38-2 40 5 11c1 4-9 4-11 1l-2-12-3-40-3-36-3 36-3 40-2 12c-2 3-12 3-11-1l5-11-2-40-5-38c-1-16 4-24 4-34l-1-22-5 24-6 30c-1 6-8 5-7-1l4-30 4-26c1-8 1-16 7-20 5-3 13-3 17-7z" />
      </g>
      <circle cx={x} cy={y} r="9" fill="rgba(255,74,58,.25)" stroke="#ff4a3a" strokeWidth="1.5" /><circle cx={x} cy={y} r="3" fill="#ff4a3a" />
    </svg>
  );
};

const Tool = ({ icon, label, ...p }) => (
  <button type="button" className="h3d-tool" {...p}>
    <svg viewBox="0 0 28 28" aria-hidden="true">{icon}</svg><span>{label}</span>
  </button>
);

// iPad: layar penuh bawaan tertutup sendiri saat digeser ke bawah, padahal geser = memutar model. Cukup lapisan CSS.
const layarPenuhAsli = () => document.fullscreenEnabled && !(navigator.maxTouchPoints > 1 && /iP|Mac/.test(navigator.platform));

const lapisAwal = (k) => Object.fromEntries(Object.keys(LAPISAN).map((l) => [l, k.lapis.includes(l)]));

const TOMBOL = Object.entries(REGIO).filter(([, r]) => !r.di);
const AWAL = KASUS.find((k) => k.id === 'hnp-l4_l5');

const Anatomy3DExplorer = () => {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const labelsRef = useRef(null);
  const leadersRef = useRef(null);
  const viewerRef = useRef(null);
  const regioRef = useRef(null);

  const [kasus, setKasus] = useState(AWAL);
  const [grade, setGrade] = useState(AWAL.grade?.awal ?? 0);
  const [sakit, setSakit] = useState(true);
  const [lapis, setLapis] = useState(() => lapisAwal(AWAL));
  const [ada, setAda] = useState(AWAL.lapis); // lapisan yang tersedia pada kasus ini
  const [tembus, setTembus] = useState(false);
  const [auto, setAuto] = useState(false);
  const [catatan, setCatatan] = useState(true); // label nama struktur di sekitar model
  const [penuh, setPenuh] = useState(false);
  const [pilihan, setPilihan] = useState(null);
  const [hintGone, setHintGone] = useState(false);
  const [siap, setSiap] = useState(false);
  const [status, setStatus] = useState('loading'); // loading | ready | gagal | tidakDidukung
  const [ulang, setUlang] = useState(0);

  const tombol = tombolRegio(kasus);
  const pilihKasus = useCallback((k) => { setKasus(k); setGrade(k.grade?.awal ?? 0); setLapis(lapisAwal(k)); setSakit(true); setPilihan(null); }, []);

  const pilihGrade = (i) => { setGrade(i); setSakit(true); };
  const tampil = useMemo(() => padaGrade(kasus, grade), [kasus, grade]);

  // Buat penampil sekali; three.js dimuat terpisah agar bundel dashboard tetap kecil.
  useEffect(() => {
    let batal = false;
    import('@/lib/anatomi3d/mesin').then(({ buatPenampil }) => {
      if (batal) return;
      try {
        viewerRef.current = buatPenampil({
          canvas: canvasRef.current, panggung: stageRef.current, wadahLabel: labelsRef.current, wadahGaris: leadersRef.current,
          onSentuh: () => setHintGone(true), onPilih: setPilihan,
        });
        setSiap(true);
      } catch (e) {
        console.error('[Anatomi 3D] gagal membuat penampil', e);
        setStatus('tidakDidukung');
      }
    }).catch((e) => { console.error('[Anatomi 3D] gagal memuat mesin 3D', e); if (!batal) setStatus('tidakDidukung'); });
    return () => { batal = true; viewerRef.current?.dispose(); viewerRef.current = null; };
  }, []);

  useEffect(() => { if (siap) viewerRef.current.setLapis(lapis); }, [siap, lapis]);
  useEffect(() => { if (siap) viewerRef.current.setSakit(sakit); }, [siap, sakit]);
  useEffect(() => { if (siap) viewerRef.current.setTembus(tembus); }, [siap, tembus]);
  useEffect(() => { if (siap) viewerRef.current.setPutar(auto); }, [siap, auto]);
  useEffect(() => {
    if (!siap) return undefined;
    let batal = false;
    const tunda = setTimeout(() => setStatus('loading'), 150); // model yang sudah diunduh tampil tanpa kedip
    viewerRef.current.setKasus(tampil)
      .then((l) => { if (!batal && l) { setAda(l); setStatus('ready'); } })
      .catch((e) => { console.error('[Anatomi 3D] gagal memuat model', e); if (!batal) setStatus('gagal'); })
      .finally(() => clearTimeout(tunda));
    return () => { batal = true; clearTimeout(tunda); };
  }, [siap, tampil, ulang]);

  // Regio aktif selalu terlihat di baris yang bisa digeser (HP), tanpa menggulir halaman.
  useEffect(() => {
    const baris = regioRef.current, b = baris?.querySelector('[aria-pressed="true"]');
    if (b) baris.scrollTo({ left: b.offsetLeft - (baris.clientWidth - b.offsetWidth) / 2 });
  }, [tombol]);

  // Layar penuh: panggung menutupi seluruh aplikasi (berlaku juga di iPhone), ditambah layar penuh peramban bila ada.
  const gantiPenuh = () => {
    if (!penuh && layarPenuhAsli()) stageRef.current.requestFullscreen().catch(() => {});
    setPenuh(!penuh);
  };
  useEffect(() => {
    if (!penuh) return undefined;
    const tutup = () => setPenuh(false);
    const tombol = (e) => { if (e.key === 'Escape') tutup(); };
    const berubah = () => { if (!document.fullscreenElement) tutup(); };
    const gulir = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', tombol); document.addEventListener('fullscreenchange', berubah);
    return () => {
      document.body.style.overflow = gulir;
      document.removeEventListener('keydown', tombol); document.removeEventListener('fullscreenchange', berubah);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [penuh]);

  const reset = () => { setLapis(lapisAwal(kasus)); setCatatan(true); setGrade(kasus.grade?.awal ?? 0); setTembus(false); setAuto(false); setSakit(true); setPilihan(null); viewerRef.current?.sorot(null); viewerRef.current?.resetPandangan(); };

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-extrabold text-app-ink">Anatomi 3D</h1>

      <div className="h3d">
        <section ref={stageRef} className={`h3d-stage${penuh ? ' penuh' : ''}${catatan ? '' : ' tanpa-catatan'}`} aria-label={`Model 3D ${kasus.judul}`}>
          <canvas ref={canvasRef} className="h3d-gl" aria-label="Model 3D interaktif. Geser ke samping untuk memutar, scroll atau cubit untuk zoom." />
          <svg ref={leadersRef} className="h3d-leaders" aria-hidden="true" />
          <div ref={labelsRef} className="h3d-labels" aria-hidden="true" />

          <header className="h3d-top">
            <div ref={regioRef} className="h3d-seg h3d-regio" role="group" aria-label="Regio tubuh">
              {TOMBOL.map(([rk, r]) => (
                <button key={rk} type="button" aria-pressed={tombol === rk}
                  onClick={() => { if (tombol !== rk) pilihKasus(KASUS.find((k) => tombolRegio(k) === rk)); }}>{r.label}</button>
              ))}
            </div>
            <label className="h3d-select">
              <span className="h3d-sr">Pilih kasus</span>
              <select value={kasus.id} onChange={(e) => pilihKasus(KASUS.find((k) => k.id === e.target.value))}>
                {TOMBOL.map(([rk, r]) => (
                  <optgroup key={rk} label={r.label}>
                    {KASUS.filter((k) => tombolRegio(k) === rk).map((k) => <option key={k.id} value={k.id}>{k.nama}</option>)}
                  </optgroup>
                ))}
              </select>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 8l5 5 5-5" /></svg>
            </label>
            <button type="button" className="h3d-penuh" aria-label={penuh ? 'Keluar dari layar penuh' : 'Layar penuh'} onClick={gantiPenuh}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={penuh ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} /></svg>
            </button>
          </header>

          <nav className="h3d-tools" aria-label="Kontrol model">
            <Tool label="Putar" aria-label="Putar otomatis" aria-pressed={auto} onClick={() => setAuto((v) => !v)}
              icon={<><path d="M22.5 11.5A9 9 0 0 0 6.2 8.8M5.5 16.5a9 9 0 0 0 16.3 2.7" /><path d="M6 4v5h5M22 24v-5h-5" /></>} />
            <Tool label="Perbesar" aria-label="Perbesar" onClick={() => viewerRef.current?.zoom(0.78)}
              icon={<><circle cx="12" cy="12" r="8" /><path d="M18 18l6 6M12 8.5v7M8.5 12h7" /></>} />
            <Tool label="Perkecil" aria-label="Perkecil" onClick={() => viewerRef.current?.zoom(1.28)}
              icon={<><circle cx="12" cy="12" r="8" /><path d="M18 18l6 6M8.5 12h7" /></>} />
            <Tool label="Tembus" aria-label="Tulang tembus pandang" aria-pressed={tembus} onClick={() => setTembus((v) => !v)}
              icon={<><path d="M14 4l10 5.5-10 5.5-10-5.5z" /><path d="M4 14l10 5.5L24 14M4 18.5L14 24l10-5.5" /></>} />
            <Tool label="Catatan" aria-label="Sembunyikan catatan" aria-pressed={!catatan} onClick={() => setCatatan((v) => !v)}
              icon={<><path d="M12 6h9a2.5 2.5 0 0 1 2.5 2.5v8A2.5 2.5 0 0 1 22 18.8M18 19h-4.5L9 23v-4H7a2.5 2.5 0 0 1-2.5-2.5v-8A2.5 2.5 0 0 1 7 6" /><path d="M4 3l20 21" /></>} />
            <Tool label="Reset" aria-label="Kembalikan tampilan awal" onClick={reset}
              icon={<><path d="M5 14a9 9 0 1 0 3-6.7" /><path d="M5 5v5h5" /></>} />
          </nav>

          <div className="h3d-mini" aria-hidden="true">{kasus.mini ? <MiniSpine upper={kasus.mini[0]} lower={kasus.mini[1]} /> : <MiniTubuh regio={kasus.regio} />}</div>

          <div className="h3d-bawah">
            {kasus.grade && (
              <div className="h3d-seg h3d-grade" role="group" aria-label={`Grade menurut ${kasus.grade.sistem}`}>
                {kasus.grade.daftar.map((g, i) => (
                  <button key={g.kode} type="button" aria-pressed={sakit && grade === i} title={g.arti} onClick={() => pilihGrade(i)}>{g.kode}</button>
                ))}
              </div>
            )}
            <div className="h3d-seg h3d-mode" role="group" aria-label="Kondisi">
              <button type="button" aria-pressed={!sakit} onClick={() => setSakit(false)}>Normal</button>
              <button type="button" aria-pressed={sakit} onClick={() => setSakit(true)}>{kasus.sakit}</button>
            </div>
          </div>
          {pilihan
            ? <div className={`h3d-hint h3d-pilih${kasus.grade ? ' naik' : ''}`} role="status">{STRUKTUR[pilihan][0]}</div>
            : <div className={`h3d-hint${hintGone ? ' gone' : ''}${kasus.grade ? ' naik' : ''}`}>Seret untuk memutar · sentuh struktur untuk namanya</div>}
          {status === 'loading' && <div className="h3d-msg" role="status">Memuat model 3D…</div>}
          {status === 'gagal' && (
            <div className="h3d-msg" role="alert"><div><b>Model 3D gagal dimuat.</b><div className="h3d-seg h3d-ulang"><button type="button" aria-pressed="true" onClick={() => { setStatus('loading'); setUlang((n) => n + 1); }}>Coba lagi</button></div></div></div>
          )}
          {status === 'tidakDidukung' && <div className="h3d-msg" role="alert"><b>Model 3D tidak didukung peramban ini.</b></div>}
        </section>

        <aside className="h3d-panel" aria-live="polite">
          <section className="h3d-card">
            <h2 className="h3d-judul">{kasus.judul}</h2>
            <p className="h3d-sub">{kasus.sub}</p>
            <p className="h3d-desc">{kasus.desc}</p>
          </section>

          {kasus.grade && (
            <section className="h3d-card">
              <h2>Grade · {kasus.grade.sistem}</h2>
              <ul className="h3d-daftar-grade">
                {kasus.grade.daftar.map((g, i) => (
                  <li key={g.kode}>
                    <button type="button" aria-pressed={sakit && grade === i} onClick={() => pilihGrade(i)}><b>{g.kode}</b><span>{g.arti}</span></button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="h3d-card">
            <h2>Gambaran klinis</h2>
            <ul className="h3d-clin">
              {kasus.clin.map(([k, v]) => <li key={k}><b>{k}</b><span>{v}</span></li>)}
            </ul>
          </section>

          {kasus.banding && (
            <section className="h3d-card">
              <h2>Perbandingan Diskus</h2>
              <div className="h3d-cmp">
                <figure className={sakit ? '' : 'on'}><div dangerouslySetInnerHTML={{ __html: DISC_SVG(false, 'dn') }} /><figcaption>Diskus Normal</figcaption></figure>
                <figure className={sakit ? 'on' : ''}><div dangerouslySetInnerHTML={{ __html: DISC_SVG(true, 'dh') }} /><figcaption>Diskus dengan HNP</figcaption></figure>
              </div>
            </section>
          )}

          <section className="h3d-card">
            <h2>Komponen Anatomi</h2>
            <ul className="h3d-comp">
              {Object.keys(LAPISAN).filter((k) => ada.includes(k)).map((k) => {
                const nama = namaLapisan(k, kasus.regio);
                return (
                  <li key={k}>
                    <span className="h3d-dot" style={{ background: LAPISAN[k].warna }} />
                    <span className="h3d-nm">{nama}</span>
                    <button type="button" className="h3d-eye" role="switch" aria-checked={lapis[k]} aria-label={`Tampilkan ${nama}`}
                      onClick={() => setLapis((p) => ({ ...p, [k]: !p[k] }))}>
                      {lapis[k]
                        ? <svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
                        : <svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 7.5A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2" /></svg>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
          {/* Atribusi wajib menurut lisensi CC BY-SA 4.0, jangan dihapus */}
          <p className="h3d-note">Ilustrasi edukasi, bukan pengganti pemeriksaan klinis. Model: <a href="https://www.z-anatomy.com" target="_blank" rel="noreferrer">Z-Anatomy</a> dan BodyParts3D © DBCLS, diadaptasi, lisensi <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noreferrer">CC BY-SA 4.0</a>.</p>
        </aside>
      </div>
    </div>
  );
};

export default Anatomy3DExplorer;
