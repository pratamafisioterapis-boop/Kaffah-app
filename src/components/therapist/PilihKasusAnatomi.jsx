import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { KASUS, REGIO, tombolRegio } from '@/lib/anatomi3d/kasus';

// Pilihan kasus di menu Anatomi 3D: daftar per regio dengan kolom cari, bergaya sama dengan panel lain di panggung.
// Tidak memakai portal ke body: saat layar penuh asli, hanya isi panggung yang terlihat.

const PilihKasusAnatomi = ({ kasus, buka, setBuka, onPilih }) => {
  const tombolRef = useRef(null);
  const panelRef = useRef(null);
  const daftarRef = useRef(null);
  const [cari, setCari] = useState('');

  const kelompok = useMemo(() => {
    const kata = cari.toLowerCase().split(/\s+/).filter(Boolean);
    return Object.entries(REGIO).filter(([, r]) => !r.di).map(([id, r]) => ({
      id, label: r.label,
      isi: KASUS.filter((k) => tombolRegio(k) === id && kata.every((w) => `${k.nama} ${k.judul} ${k.sub} ${r.label}`.toLowerCase().includes(w))),
    })).filter((g) => g.isi.length);
  }, [cari]);

  // Dibuka: kasus terpilih langsung terlihat di tengah daftar, tanpa memunculkan papan ketik HP.
  useLayoutEffect(() => {
    if (!buka) return;
    const d = daftarRef.current, b = d.querySelector('[aria-selected="true"]');
    if (!b) return;
    d.scrollTop += b.getBoundingClientRect().top - d.getBoundingClientRect().top - (d.clientHeight - b.offsetHeight) / 2;
    b.focus({ preventScroll: true });
  }, [buka]);
  useEffect(() => { if (!buka) setCari(''); }, [buka]);
  useEffect(() => { if (cari) daftarRef.current?.scrollTo({ top: 0 }); }, [cari]);

  const tutup = () => { setBuka(false); tombolRef.current?.focus({ preventScroll: true }); };
  const tombol = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); tutup(); return; } // jangan ikut menutup layar penuh
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const isi = [...panelRef.current.querySelectorAll('input, [role="option"]')];
    isi[isi.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
  };

  return (
    <div className="h3d-select">
      <button ref={tombolRef} type="button" className="h3d-pemilih" aria-haspopup="listbox" aria-expanded={buka} aria-label={`Kasus: ${kasus.nama}`} onClick={() => setBuka(!buka)}>
        <span>{kasus.nama}</span>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" /></svg>
      </button>
      {buka && (
        <>
          <div className="h3d-tirai" onClick={tutup} />
          <div ref={panelRef} className="h3d-daftar" onKeyDown={tombol}>
            <div className="h3d-cari">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M16.5 16.5L21 21" /></svg>
              <input type="text" enterKeyHint="search" autoComplete="off" aria-label="Cari kasus" placeholder="Cari kasus" value={cari} onChange={(e) => setCari(e.target.value)} />
              {cari && (
                <button type="button" aria-label="Hapus pencarian" onClick={() => { setCari(''); panelRef.current.querySelector('input').focus(); }}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              )}
            </div>
            <div ref={daftarRef} className="h3d-isi" role="listbox" aria-label="Pilih kasus">
              {kelompok.map((g) => (
                <div key={g.id} role="group" aria-label={g.label}>
                  <div className="h3d-kepala" aria-hidden="true">{g.label}</div>
                  {g.isi.map((k) => (
                    <button key={k.id} type="button" role="option" aria-selected={k.id === kasus.id} onClick={() => { onPilih(k); tutup(); }}>
                      <span>{k.nama}</span>
                      {k.id === kasus.id && <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                    </button>
                  ))}
                </div>
              ))}
              {!kelompok.length && <p className="h3d-kosong" role="status">Kasus tidak ditemukan.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default PilihKasusAnatomi;
