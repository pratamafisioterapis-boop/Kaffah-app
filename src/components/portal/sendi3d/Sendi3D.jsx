import React, { useEffect, useRef, useState } from 'react';

// Peraga anatomi 3D (three.js dimuat hanya bila komponen ini tampil).
// bagian: hasil bagianTubuh() di bagian.js; sudut: derajat terukur atau null; sehat: derajat sisi sehat; nyeri: 0-10.
const Sendi3D = ({ bagian, kiri: sisiKiri = false, sudut = null, sehat = null, nyeri = 0, label, tinggi = 300 }) => {
  const wadah = useRef(null), kanvas = useRef(null), svg = useRef(null), mesin = useRef(null), nilai = useRef({});
  const [status, setStatus] = useState('muat'); const [coba, setCoba] = useState(0);
  const kiri = sisiKiri && !bagian.dua; // model dua sisi tidak dicerminkan
  const gerak = bagian.gerak && (sudut != null || bagian.id === 'lutut') ? bagian.gerak : null;
  nilai.current = { sudut: sudut ?? (bagian.id === 'lutut' ? 38 : 0), sehat, nyeri };
  const adaUkur = sudut != null;

  useEffect(() => {
    let mati = false; setStatus('muat');
    const g = svg.current, el = (n) => g?.querySelector(`[data-g=${n}]`);
    const onGaris = (d) => {
      if (!g || !adaUkur) return;
      const L = (n, a, b) => { const e = el(n); if (!e) return; e.setAttribute('x1', a[0]); e.setAttribute('y1', a[1]); e.setAttribute('x2', b[0]); e.setAttribute('y2', b[1]); };
      L('lurus', d.pusat, d.lurus); L('ujung', d.pusat, d.ujung); el('busur').setAttribute('d', d.busur); el('isi').setAttribute('d', `${d.busur}L${d.pusat.join(' ')}Z`);
      el('titik').setAttribute('cx', d.pusat[0]); el('titik').setAttribute('cy', d.pusat[1]);
      if (d.sehat) L('sehat', d.sehat[0], d.sehat[1]);
      g.style.opacity = 1;
    };
    import('./mesinSendi').then(({ buatSendi }) => {
      if (mati) return null;
      mesin.current = buatSendi({ canvas: kanvas.current, wadah: wadah.current, onGaris });
      return mesin.current.pasang({ regio: bagian.id, gerak, kiri, kasus: bagian.kasus, pandang: bagian.pandang, busur: adaUkur, khusus: bagian.regio && bagian }).then((ok) => { if (ok && !mati) { mesin.current.atur(nilai.current); setStatus('siap'); } });
    }).catch(() => { if (!mati) setStatus('gagal'); });
    return () => { mati = true; mesin.current?.dispose(); mesin.current = null; };
  }, [bagian.id, bagian.kasus, bagian.panas, gerak, kiri, adaUkur, coba]);
  useEffect(() => { mesin.current?.atur(nilai.current); }, [sudut, sehat, nyeri, status]);

  return (
    <div ref={wadah} className="s3d" style={{ height: tinggi }}>
      <canvas key={`${bagian.id}-${gerak}-${kiri}-${coba}`} ref={kanvas} role="img" aria-label={label} data-siap={status === 'siap' || undefined} />
      <svg ref={svg} aria-hidden="true" style={{ opacity: 0 }}>
        <path data-g="isi" className="isi" /><line data-g="lurus" className="lurus" /><line data-g="ujung" className="ujung" />
        {sehat != null && <line data-g="sehat" className="sehat" />}<path data-g="busur" className="busur" /><circle data-g="titik" r="5.5" className="titik" />
      </svg>
      {status === 'muat' && <span className="s3d-m" role="status">Menyiapkan gambar 3D</span>}
      {status === 'gagal' && <span className="s3d-m">Gambar 3D belum bisa dimuat.<button type="button" onClick={() => setCoba((n) => n + 1)}>Coba lagi</button></span>}
    </div>
  );
};

export default Sendi3D;
