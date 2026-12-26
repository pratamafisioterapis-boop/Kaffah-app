import React, { useState } from 'react';
import { kirimHasil } from './data';

const HASIL = { menunggu: 'Tandai', oke: 'Oke', perbaiki: 'Perlu diperbaiki' };
const JENIS = [['soap', 'Isi SOAP'], ['tampilan', 'Tampilan']];

/** Bilah review di atas layar pasien: pindah portal/PDF dan menandai hasilnya. Hasilnya juga mengubah kartu di grup. */
const Bilah = ({ buka, setBuka, sesi, kartu, setKartu, habis }) => {
  const [lembar, setLembar] = useState(null), [jenis, setJenis] = useState('soap'), [catatan, setCatatan] = useState(''), [sibuk, setSibuk] = useState(false), [galat, setGalat] = useState('');
  const tutup = () => { if (!sibuk) { setLembar(null); setGalat(''); } };
  const tandai = async (isi) => {
    setSibuk(true); setGalat('');
    try { setKartu(await kirimHasil(sesi, isi)); setLembar(null); setCatatan(''); } catch (e) { if (e.sessionInvalid) habis(); else setGalat('Belum tersimpan. Coba lagi.'); }
    setSibuk(false);
  };
  const mulai = () => { setJenis(kartu.jenis || 'soap'); setCatatan(kartu.catatan || ''); setLembar('tulis'); };
  return (
    <>
      <div className="tj">
        <div className="tj-seg" role="group" aria-label="Yang ditampilkan">{[['portal', 'Portal'], ['pdf', 'PDF']].map(([k, l]) => <button type="button" key={k} aria-pressed={buka === k} onClick={() => setBuka(k)}>{l}</button>)}</div>
        <span>Hanya lihat,<br />tidak tersimpan</span>
        <button type="button" className={`tj-h ${kartu.status}`} onClick={() => setLembar('pilih')}>{HASIL[kartu.status]}</button>
      </div>
      {lembar && (
        <div className="alas tj-alas" onClick={tutup}><div className="lapis" role="dialog" aria-modal="true" aria-label="Hasil review" onClick={(e) => e.stopPropagation()}>
          <b>{kartu.nama}</b>
          {lembar === 'pilih' ? (
            <>
              {kartu.status === 'perbaiki' && <p className="tj-c">{kartu.catatan}</p>}
              <button type="button" className="tombol" disabled={sibuk} onClick={() => tandai({ status: 'oke' })}>{sibuk ? 'Menyimpan…' : 'Oke'}</button>
              <button type="button" className="tipis" disabled={sibuk} onClick={mulai}>{kartu.status === 'perbaiki' ? 'Ubah catatan' : 'Perlu diperbaiki'}</button>
            </>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); if (catatan.trim()) tandai({ status: 'perbaiki', jenis, catatan: catatan.trim() }); }}>
              <div className="tj-seg penuh" role="group" aria-label="Yang perlu diperbaiki">{JENIS.map(([k, l]) => <button type="button" key={k} aria-pressed={jenis === k} onClick={() => setJenis(k)}>{l}</button>)}</div>
              <label htmlFor="tj-catatan">Yang perlu diperbaiki</label>
              <textarea id="tj-catatan" rows={4} maxLength={1000} value={catatan} onChange={(e) => setCatatan(e.target.value)} />
              {jenis === 'soap' && <p className="ket">Terapisnya dikabari di aplikasi.</p>}
              <button className="tombol" disabled={sibuk || !catatan.trim()}>{sibuk ? 'Menyimpan…' : 'Simpan catatan'}</button>
            </form>
          )}
          {galat && <p className="galat" role="alert">{galat}</p>}
          <button type="button" className="tipis" disabled={sibuk} onClick={tutup}>Tutup</button>
        </div></div>
      )}
    </>
  );
};
export default Bilah;
