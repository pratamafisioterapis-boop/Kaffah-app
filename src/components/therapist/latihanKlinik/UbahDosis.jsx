import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { fmtClock } from '@/lib/exerciseTimer';
import { bacaDosis, ubahDosis } from '@/lib/dosis';
import { geser, useTahanUlang } from '@/hooks/useTahanUlang';
import { barisJeda, contohDosis, samaDenganRumah, tidakBerubah, timerUntuk } from '@/lib/latihanKlinik';

const Baris = ({ label, nilai, kurang, tambah }) => (
  <div><span>{label}</span><button type="button" aria-label={`Kurangi ${label}`} {...kurang}><Minus size={17} strokeWidth={2.6} /></button><b>{nilai}</b><button type="button" aria-label={`Tambah ${label}`} {...tambah}><Plus size={17} strokeWidth={2.6} /></button></div>
);

// Mengubah dosis dan istirahat satu latihan saat sesi. Bawaannya hanya untuk klinik, supaya program di rumah tidak berubah tanpa sengaja.
// simpan(dosis, timer, rumah) menjawab null bila berhasil, atau kalimat galat.
const UbahDosis = ({ e, simpan, onTutup }) => {
  const [teks, setTeks] = useState(e.dose), [jeda, setJeda] = useState({}), [rumah, setRumah] = useState(false), [kirim, setKirim] = useState(false), [galat, setGalat] = useState('');
  const angka = bacaDosis(teks) || [], timer = timerUntuk(e, teks, jeda), daftarJeda = barisJeda(e, teks, jeda), contoh = contohDosis(e, teks);
  const tombolDosis = useTahanUlang((d, jenis, maks) => setTeks((t) => { const a = bacaDosis(t)?.find((x) => x.jenis === jenis); return a ? ubahDosis(t, jenis, geser(a.nilai, d, 1, maks)) : t; }));
  const tombolJeda = useTahanUlang((d, kunci, awal) => setJeda((j) => ({ ...j, [kunci]: geser(j[kunci] ?? awal, d, 0, 300) })));
  const kosong = !teks.trim(), diam = tidakBerubah(e, teks, timer) && !(rumah && e.percobaan);
  const kirimkan = async (dosis, tmr, keRumah) => {
    setKirim(true); setGalat(''); const g = await simpan(dosis, tmr, keRumah);
    if (g) { setGalat(g); setKirim(false); }
  };
  const pakai = () => (!rumah && samaDenganRumah(e, teks, timer) ? kirimkan('', null, false) : kirimkan(teks.trim(), timer, rumah));
  return (
    <div className="alas" onClick={() => !kirim && onTutup()}>
      <div className="lapis lk-dosis" role="dialog" aria-modal="true" aria-label={`Ubah dosis ${e.title}`} onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); if (!kirim) onTutup(); } }}>
        <b>Ubah dosis {e.title}</b>
        <div className="lk-gulir">
          {(angka.length > 0 || daftarJeda.length > 0) && (
            <div className="k tm-baris">
              {angka.map((a) => <Baris key={a.jenis} label={a.label} nilai={a.nilai} kurang={tombolDosis(-1, 5, a.jenis, a.maks)} tambah={tombolDosis(1, 5, a.jenis, a.maks)} />)}
              {daftarJeda.map((j) => <Baris key={j.kunci} label={j.label} nilai={fmtClock(j.nilai)} kurang={tombolJeda(-1, 5, j.kunci, j.nilai)} tambah={tombolJeda(1, 5, j.kunci, j.nilai)} />)}
            </div>
          )}
          {contoh.length > 0 && <div className="pilih" role="group" aria-label="Contoh dosis">{contoh.map((c) => <button key={c} type="button" onClick={() => setTeks(c)}>{c}</button>)}</div>}
          <label className="lk-teks"><span>Tulisan dosis</span><input value={teks} maxLength={200} onChange={(ev) => setTeks(ev.target.value)} placeholder="Contoh: 3 x 10, beban 1 kg" autoComplete="off" /></label>
          <div className="lk-untuk" role="group" aria-label="Berlaku untuk">
            <button type="button" aria-pressed={!rumah} onClick={() => setRumah(false)}><b>Klinik saja</b><i>{e.rumah.dose ? `Di rumah tetap ${e.rumah.dose}` : 'Dosis di rumah tetap'}</i></button>
            <button type="button" aria-pressed={rumah} onClick={() => setRumah(true)}><b>Klinik dan rumah</b><i>Portal pasien ikut berubah</i></button>
          </div>
          {galat && <p className="galat" role="alert">{galat}</p>}
        </div>
        <button type="button" className="tombol" disabled={kosong || diam || kirim} onClick={pakai}>{kirim ? 'Menyimpan' : rumah ? 'Simpan untuk klinik dan rumah' : 'Pakai di klinik'}</button>
        {e.percobaan && <button type="button" className="tipis" disabled={kirim} onClick={() => kirimkan('', null, false)}>Kembali ke dosis rumah</button>}
        <button type="button" className="tipis" disabled={kirim} onClick={onTutup}>Batal</button>
      </div>
    </div>
  );
};
export default UbahDosis;
