import React, { useState } from 'react';
import { bacaDosis, tanpaBeban, tulisBeban, ubahDosis } from '@/lib/dosis';
import { ALAT_BEBAN, bacaAlat, barisJeda, contohDosis, pilihanAngka, pilihanKg, samaDenganRumah, tidakBerubah, timerUntuk, tulisAlat, tulisKg } from '@/lib/latihanKlinik';
import GulirAngka from './GulirAngka';

const NAMA = { set: ['Set', ''], ulang: ['Ulangan', 'kali'], detik: ['Lama', 'detik'], menit: ['Lama', 'menit'] };
const Pilihan = ({ label, daftar, onPilih }) => <div className="pilih" role="group" aria-label={label}>{daftar.map(([k, nama, on]) => <button key={k} type="button" aria-pressed={on} onClick={() => onPilih(k)}>{nama}</button>)}</div>;

// Mengubah dosis, beban, dan istirahat satu latihan saat sesi. Bawaannya hanya untuk klinik, supaya program di rumah tidak berubah tanpa sengaja.
// simpan(dosis, timer, rumah) menjawab null bila berhasil, atau kalimat galat.
const UbahDosis = ({ e, simpan, onTutup }) => {
  // Angka yang digulir selalu diterapkan ke teks asalnya, jadi kembali ke angka semula berarti kembali ke tulisan semula.
  const [dasar, setDasar] = useState(e.dose), [ubahan, setUbahan] = useState({}), [jeda, setJeda] = useState({}), [rumah, setRumah] = useState(false), [kirim, setKirim] = useState(false), [galat, setGalat] = useState('');
  const teks = ['set', 'ulang', 'detik', 'menit'].reduce((t, j) => (ubahan[j] ? ubahDosis(t, j, ubahan[j]) : t), dasar);
  const [tulis, setTulis] = useState(() => !bacaDosis(e.dose)), [bebanLain] = useState(() => bacaAlat(e.dose).lain);
  const angka = bacaDosis(teks) || [], timer = timerUntuk(e, teks, jeda), daftarJeda = barisJeda(e, teks, jeda), contoh = contohDosis(e, teks), beban = bacaAlat(teks), alat = ALAT_BEBAN.find((a) => a.kunci === beban.alat);
  const ganti = (t) => { setDasar(t); setUbahan({}); };
  const kosong = !tanpaBeban(teks).trim(), diam = tidakBerubah(e, teks, timer) && !(rumah && (e.percobaan || e.hanya_klinik));
  const kirimkan = async (dosis, tmr, keRumah) => {
    setKirim(true); setGalat(''); const g = await simpan(dosis, tmr, keRumah);
    if (g) { setGalat(g); setKirim(false); }
  };
  const pakai = () => (!rumah && samaDenganRumah(e, teks, timer) ? kirimkan('', null, false) : kirimkan(teks.trim(), timer, rumah));
  const pilihAlat = (k) => setDasar((t) => (k === 'lain' ? tulisBeban(t, bebanLain) : tulisAlat(t, k, beban.kg)));
  const roda = [
    ...angka.map((a) => <GulirAngka key={a.jenis} label={NAMA[a.jenis][0]} satuan={NAMA[a.jenis][1]} daftar={pilihanAngka(a.jenis, a.nilai)} nilai={a.nilai} onUbah={(n) => setUbahan((u) => ({ ...u, [a.jenis]: n }))} />),
    ...daftarJeda.map((j) => <GulirAngka key={j.kunci} label={j.label} satuan="detik" daftar={pilihanAngka('jeda', j.nilai)} nilai={j.nilai} mati={j.mati} onUbah={(n) => setJeda((x) => ({ ...x, [j.kunci]: n }))} />),
    alat?.maks && <GulirAngka key={alat.kunci} label={alat.nama} satuan="kg" daftar={pilihanKg(alat.kunci, beban.kg)} nilai={beban.kg} tulis={tulisKg} onUbah={(n) => setDasar((t) => tulisAlat(t, alat.kunci, n))} />,
  ].filter(Boolean);
  return (
    <div className="alas" onClick={() => !kirim && onTutup()}>
      <div className="lapis lk-dosis" role="dialog" aria-modal="true" aria-label={`Ubah dosis ${e.title}`} onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); if (!kirim) onTutup(); } }}>
        <b>{e.title}</b>
        <div className="lk-gulir">
          {!kosong && <p className="lk-hasil" role="status">{teks}</p>}
          {roda.length > 0 && <div className="lk-rak" style={{ '--n': roda.length > 4 ? 3 : roda.length }}>{roda}</div>}
          {(contoh.length > 0 || e.lalu) && <Pilihan label="Dosis lain" daftar={[...(e.lalu ? [[e.lalu, `Terakhir di klinik: ${e.lalu}`, teks === e.lalu]] : []), ...contoh.map((c) => [c, c, false])]} onPilih={ganti} />}
          {!kosong && <div className="lk-beban"><span>Beban</span>
            <Pilihan label="Beban" daftar={[['', 'Tanpa beban', !beban.alat && !beban.lain], ...ALAT_BEBAN.map((a) => [a.kunci, a.nama, a.kunci === beban.alat]), ...(bebanLain ? [['lain', bebanLain, beban.lain === bebanLain]] : [])]} onPilih={pilihAlat} />
            {alat?.tingkat && <Pilihan label={`Tingkat ${alat.nama}`} daftar={alat.tingkat.map((t) => [t, t[0].toUpperCase() + t.slice(1), t === beban.tingkat])} onPilih={(t) => setDasar((d) => tulisAlat(d, alat.kunci, t))} />}
          </div>}
          {tulis ? <label className="lk-teks"><span>Tulisan dosis</span><input value={teks} maxLength={200} onChange={(ev) => ganti(ev.target.value)} placeholder="Contoh: 3 x 10" autoComplete="off" /></label>
            : <button type="button" className="lk-tulis" onClick={() => setTulis(true)}>Tulis dosis sendiri</button>}
          <div className="lk-untuk" role="group" aria-label="Berlaku untuk">
            <button type="button" aria-pressed={!rumah} onClick={() => setRumah(false)}><b>Klinik saja</b><i>{e.hanya_klinik ? 'Tidak ada di program rumah' : e.rumah.dose ? `Di rumah tetap ${e.rumah.dose}` : 'Dosis di rumah tetap'}</i></button>
            <button type="button" aria-pressed={rumah} onClick={() => setRumah(true)}><b>Klinik dan rumah</b><i>Portal pasien ikut berubah</i></button>
          </div>
          {galat && <p className="galat" role="alert">{galat}</p>}
        </div>
        <button type="button" className="tombol" disabled={kosong || diam || kirim} onClick={pakai}>{kirim ? 'Menyimpan' : rumah ? 'Simpan untuk klinik dan rumah' : 'Pakai di klinik'}</button>
        {e.percobaan && !e.hanya_klinik && <button type="button" className="tipis" disabled={kirim} onClick={() => kirimkan('', null, false)}>Kembali ke dosis rumah</button>}
        <button type="button" className="tipis" disabled={kirim} onClick={onTutup}>Batal</button>
      </div>
    </div>
  );
};
export default UbahDosis;
