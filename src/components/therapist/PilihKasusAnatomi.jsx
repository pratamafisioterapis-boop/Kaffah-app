import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { KASUS, REGIO, tombolRegio } from '@/lib/anatomi3d/kasus';

// Pilihan regio dan kasus di menu Anatomi 3D: satu tombol, isinya kolom cari, daftar regio (kiri), dan kasusnya (kanan).
// Mengetuk regio hanya mengganti daftar kasus; model baru dimuat saat kasusnya diketuk.
// Tidak memakai portal ke body: saat layar penuh asli, hanya isi panggung yang terlihat.

// Urutan tampil dari kepala ke kaki. Regio baru yang belum tercantum di sini tetap muncul di akhir.
const URUTAN = ['kepala', 'servikal', 'bahu', 'punggung', 'siku', 'lumbal', 'tangan', 'panggul', 'paha', 'lutut', 'betis', 'kaki'];
const DAFTAR = [...new Set([...URUTAN, ...Object.keys(REGIO)])].filter((id) => !REGIO[id].di)
  .map((id) => ({ id, label: REGIO[id].label, isi: KASUS.filter((k) => tombolRegio(k) === id) }));
const utuh = (nama) => nama.replace(/–/g, '–\u2060'); // "L4–L5" tidak terbelah di ujung baris

const PilihKasusAnatomi = ({ kasus, buka, setBuka, onPilih }) => {
  const tombolRef = useRef(null);
  const panelRef = useRef(null);
  const regioRef = useRef(null);
  const daftarRef = useRef(null);
  const [cari, setCari] = useState('');
  const [dilihat, setDilihat] = useState(null); // regio yang sedang dilihat; null = regio kasus terpilih

  const regio = DAFTAR.find((r) => r.id === (dilihat ?? tombolRegio(kasus)));
  const kata = cari.trim().toLowerCase();
  const hasil = useMemo(() => {
    if (!kata) return null;
    const w = kata.split(/\s+/);
    return DAFTAR.flatMap((r) => r.isi.filter((k) => w.every((x) => `${k.nama} ${k.judul} ${k.sub} ${r.label}`.toLowerCase().includes(x))).map((k) => ({ k, label: r.label })));
  }, [kata]);
  const baris = hasil ?? regio.isi.map((k) => ({ k }));

  // Tinggi panel berhenti di atas menu bawah aplikasi, tepi panggung, dan papan ketik HP.
  useLayoutEffect(() => {
    if (!buka) return undefined;
    const panel = panelRef.current, panggung = panel.closest('.h3d-stage'), vv = window.visualViewport;
    const ukur = () => {
      const batas = [panggung.getBoundingClientRect().bottom, vv ? vv.offsetTop + vv.height : window.innerHeight];
      if (!panggung.classList.contains('penuh')) document.querySelectorAll('nav[aria-label="Menu utama"]').forEach((n) => { if (n.offsetHeight) batas.push(n.offsetTop); });
      panel.style.height = `${Math.max(240, Math.min(660, Math.min(...batas) - tombolRef.current.getBoundingClientRect().top - 8))}px`;
    };
    ukur();
    const ro = new ResizeObserver(ukur); ro.observe(panggung);
    vv?.addEventListener('resize', ukur);
    return () => { ro.disconnect(); vv?.removeEventListener('resize', ukur); };
  }, [buka]);

  // Dibuka: regio dan kasus terpilih langsung terlihat, tanpa memunculkan papan ketik HP.
  useLayoutEffect(() => {
    if (!buka) return;
    const tengah = (d, b) => { d.scrollTop += b.getBoundingClientRect().top - d.getBoundingClientRect().top - (d.clientHeight - b.offsetHeight) / 2; };
    const r = regioRef.current.querySelector('[aria-pressed="true"]'), b = daftarRef.current.querySelector('[aria-selected="true"]');
    if (r) tengah(regioRef.current, r);
    if (b) { tengah(daftarRef.current, b); b.focus({ preventScroll: true }); }
  }, [buka]);
  useEffect(() => { if (!buka) { setCari(''); setDilihat(null); } }, [buka]);

  const keAtas = () => daftarRef.current?.scrollTo({ top: 0 });
  const gantiCari = (v) => { setCari(v); keAtas(); };
  const tutup = () => { setBuka(false); tombolRef.current?.focus({ preventScroll: true }); };
  const tombol = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); tutup(); return; } // jangan ikut menutup layar penuh
    const input = panelRef.current.querySelector('input'), aktif = document.activeElement;
    const kolom = [regioRef.current, daftarRef.current].find((d) => d?.contains(aktif));
    let tuju;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const isi = [input, ...(kolom ?? daftarRef.current).querySelectorAll('button')];
      tuju = isi[isi.indexOf(aktif) + (e.key === 'ArrowDown' ? 1 : -1)];
    } else if (e.key === 'ArrowLeft' && kolom === daftarRef.current) tuju = regioRef.current?.querySelector('[aria-pressed="true"]');
    else if (e.key === 'ArrowRight' && kolom && kolom === regioRef.current) tuju = daftarRef.current.querySelector('[aria-selected="true"]') ?? daftarRef.current.querySelector('button');
    else return;
    e.preventDefault();
    tuju?.focus();
  };

  return (
    <div className="h3d-select">
      <button ref={tombolRef} type="button" className="h3d-pemilih" aria-haspopup="listbox" aria-expanded={buka} aria-label={`Kasus: ${REGIO[tombolRegio(kasus)].label}, ${kasus.nama}`} onClick={() => setBuka(!buka)}>
        <span><small>{REGIO[tombolRegio(kasus)].label}</small>{utuh(kasus.nama)}</span>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" /></svg>
      </button>
      {buka && (
        <>
          <div className="h3d-tirai" onClick={tutup} />
          <div ref={panelRef} className="h3d-daftar" onKeyDown={tombol}>
            <div className="h3d-atas">
              <div className="h3d-cari">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M16.5 16.5L21 21" /></svg>
                <input type="text" enterKeyHint="search" autoComplete="off" aria-label="Cari kasus" placeholder="Cari kasus" value={cari} onChange={(e) => gantiCari(e.target.value)} />
                {cari && (
                  <button type="button" aria-label="Hapus pencarian" onClick={() => { gantiCari(''); panelRef.current.querySelector('input').focus(); }}>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                )}
              </div>
              <button type="button" className="h3d-tutup" aria-label="Tutup daftar" onClick={tutup}>
                <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 12l5-5 5 5" /></svg>
              </button>
            </div>
            <div className={`h3d-kolom${hasil ? ' hasil' : ''}`}>
              {!hasil && (
                <div ref={regioRef} className="h3d-regio" role="group" aria-label="Regio tubuh">
                  {DAFTAR.map((r) => (
                    <button key={r.id} type="button" aria-pressed={r.id === regio.id} onClick={() => { setDilihat(r.id); keAtas(); }}>{r.label}</button>
                  ))}
                </div>
              )}
              <div ref={daftarRef} className="h3d-isi" role="listbox" aria-label={hasil ? 'Hasil pencarian' : `Kasus ${regio.label}`}>
                {baris.map(({ k, label }) => (
                  <button key={k.id} type="button" role="option" aria-selected={k.id === kasus.id} onClick={() => { onPilih(k); tutup(); }}>
                    <span>{utuh(k.nama)}</span>
                    {label && <small>{label}</small>}
                  </button>
                ))}
                {!baris.length && <p className="h3d-kosong" role="status">Kasus tidak ditemukan.</p>}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default PilihKasusAnatomi;
