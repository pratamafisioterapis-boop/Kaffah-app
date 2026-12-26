import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import PilihLatihan from '@/components/therapist/PilihLatihan';
import LembarPilih from '@/components/therapist/LembarPilih';
import LatihanSendiri from '@/components/therapist/LatihanSendiri';
import { LihatLatihan } from '@/components/therapist/MediaLatihan';
import { useKatalogLatihan } from '@/hooks/useKatalogLatihan';
import { labelDiagnosaTerakhir } from '@/lib/homeProgram';
import '@/components/therapist/soapDaftar.css';

const KOSONG = [];
// Lembar pilih latihan yang sama dengan Plan SOAP, untuk menambah latihan di tengah sesi.
// ada: { kode: true } yang sudah di daftar. simpan(ids, rumah) menjawab null bila berhasil, atau kalimat galat. mundur: lihat LatihanKlinik.
const TambahLatihan = ({ patientId, ada, simpan, onTutup, mundur }) => {
  const [labels, setLabels] = useState(KOSONG), [pilih, setPilih] = useState({}), [rumah, setRumah] = useState(false), [kirim, setKirim] = useState(false), [galat, setGalat] = useState(''), [sudah, setSudah] = useState(''), [lihat, setLihat] = useState(null), [sendiri, setSendiri] = useState(false);
  useEffect(() => { let hidup = true; labelDiagnosaTerakhir(patientId).then((l) => { if (hidup) setLabels(l); }).catch(() => {}); return () => { hidup = false; }; }, [patientId]);
  const { catalog, setCatalog, setQuery, query, propsPilih } = useKatalogLatihan(labels), lib = catalog.exercises, ids = Object.keys(pilih);
  mundur.current = () => { if (kirim) return true; if (lihat) { setLihat(null); return true; } return false; };
  useEffect(() => () => { mundur.current = null; }, [mundur]);

  const tambah = (id) => { setSudah(''); setPilih((p) => ({ ...p, [id]: true })); };
  const lepas = (id) => (ada[id] ? setSudah(`${lib[id]?.n} sudah ada di daftar`) : setPilih(({ [id]: _, ...sisa }) => sisa));
  const kirimkan = async () => { setKirim(true); setGalat(''); const g = await simpan(ids, rumah); if (g) { setGalat(g); setKirim(false); } };
  const kaki = (
    <div className="soap-daftar space-y-3">
      <div role="group" aria-label="Berlaku untuk" className="sd-seg" style={{ '--n': 2 }}>
        {[[false, 'Klinik saja'], [true, 'Klinik dan rumah']].map(([v, nama]) => <button key={nama} type="button" data-noscale="" aria-pressed={rumah === v} onClick={() => setRumah(v)} className="sd-opt">{nama}</button>)}
      </div>
      {galat && <p role="alert" className="text-sm text-rose-700">{galat}</p>}
      <Button type="button" className="h-12 w-full rounded-[16px] text-[15px] font-extrabold" disabled={!ids.length || kirim} onClick={kirimkan}>{kirim ? 'Menyimpan' : ids.length ? `Tambahkan ${ids.length} latihan` : 'Pilih latihan'}</Button>
    </div>
  );
  return (
    <>
      <LembarPilih open onClose={() => !kirim && onTutup()} title="Tambah latihan" ket={sudah || (ids.length ? `${ids.length} dipilih` : 'Ketuk untuk memilih')} kaki={kaki}>
        <PilihLatihan {...propsPilih} template={null} dipilih={{ ...ada, ...pilih }} onTambah={tambah} onLepas={lepas} onLihat={(id) => setLihat(id)}
          formSendiri={sendiri ? <LatihanSendiri nama={query.trim()} onBatal={() => setSendiri(false)} onSimpan={(id, ex) => { setCatalog((c) => ({ ...c, exercises: { ...c.exercises, [id]: ex } })); tambah(id); setSendiri(false); setQuery(''); }} /> : null}
          onSendiri={() => setSendiri(true)} />
      </LembarPilih>
      <LihatLatihan latihan={lihat && lib[lihat] ? { id: lihat, nama: lib[lihat].n, cara: lib[lihat].h, perhatian: lib[lihat].c, dosis: lib[lihat].d } : null} dipilih={!!(lihat && (ada[lihat] || pilih[lihat]))} onPilih={() => { tambah(lihat); setLihat(null); }} onTutup={() => setLihat(null)} />
    </>
  );
};
export default TambahLatihan;
