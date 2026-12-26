import React, { useEffect, useState } from 'react';
import { LayarMuat } from '@/gaya/merkuri/Merkuri';
import PdfHalaman from '@/components/shared/PdfHalaman';
import { buatPdfPasien } from '@/lib/laporanTerapi/buatPdf';
import { muatPdf, sumberTinjau } from './data';

// PDF Laporan Terapi dari SOAP yang direview, disusun sekarang dengan susunan yang sama dengan tombol PDF Pasien.
const TinjauPdf = ({ sesi, habis }) => {
  const [url, setUrl] = useState(null), [gagal, setGagal] = useState(false), [ulang, setUlang] = useState(0);
  useEffect(() => {
    let hidup = true, alamat = null; setGagal(false); setUrl(null);
    (async () => {
      try {
        const d = await muatPdf(sesi), { blob } = await buatPdfPasien(d.rec, sumberTinjau(sesi, d));
        if (!hidup) return; alamat = URL.createObjectURL(blob); setUrl(alamat);
      } catch (e) { console.error('[TinjauPdf]', e); if (hidup) { if (e.sessionInvalid) habis(); else setGagal(true); } }
    })();
    return () => { hidup = false; if (alamat) URL.revokeObjectURL(alamat); };
  }, [sesi, habis, ulang]);
  if (gagal) return <div className="tunggu"><p>PDF belum bisa dibuat.</p><button type="button" className="tombol" onClick={() => setUlang((n) => n + 1)}>Coba lagi</button></div>;
  return url ? <div className="gl tj-pdf"><PdfHalaman url={url} /></div> : <LayarMuat />;
};
export default TinjauPdf;
