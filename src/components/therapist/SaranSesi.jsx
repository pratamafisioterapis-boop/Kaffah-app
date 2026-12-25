import React from 'react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { AlertTriangle, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Kartu } from './RingkasanPasien';

const tgl = (v) => format(new Date(v), 'd MMM', { locale: localeId });

const Pilihan = ({ x, on, onClick, terkunci }) => {
  const isi = (
    <span className="min-w-0 flex-1">
      <span className="block break-words text-[15px] font-semibold leading-snug text-slate-900">{x.nama}</span>
      {x.dosis && <span className="block break-words text-sm text-slate-600">{x.dosis}</span>}
      {x.catatan && <span className="block break-words text-sm text-slate-700">{x.catatan}</span>}
    </span>
  );
  if (terkunci) return <li className="flex py-2">{isi}</li>;
  return (
    <li>
      <button type="button" aria-pressed={on} onClick={onClick} className="flex min-h-[44px] w-full items-start gap-3 py-2 text-left">
        <span aria-hidden="true" className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2', on ? 'border-app-accent bg-app-accent text-white' : 'border-slate-400 bg-white')}>{on && <Check className="h-4 w-4" />}</span>
        {isi}
      </button>
    </li>
  );
};
const Daftar = ({ judul, kanan, items, pilih, onPilih, terkunci }) => items.length > 0 && (
  <Kartu judul={judul} kanan={kanan}>
    <ul className="divide-y divide-slate-100">{items.map((x) => <Pilihan key={x.id} x={x} on={!!pilih?.has(x.id)} onClick={() => onPilih(x.id)} terkunci={terkunci} />)}</ul>
  </Kartu>
);

/** Tab Saran. saran: ambilSaranSesi(); pilih: Set id latihan; bisaPilih: ada SOAP hari ini yang belum diisi. */
const SaranSesi = ({ saran, pilih, onPilih, bisaPilih }) => {
  const { macet, tahan, fase, postop } = saran;
  return (
    <div className="gap-3 md:columns-2 [&>*]:mb-3 [&>*]:break-inside-avoid">
      {tahan ? (
        <section className="flex gap-2.5 rounded-app-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="font-medium">{tahan === 'redflag' ? 'Ada red flag di SOAP terakhir. Pastikan dulu sebelum memberi latihan.' : 'Nyeri belum tercatat, jadi fase latihan belum bisa ditentukan. Isi nyeri di SOAP hari ini.'}</p>
        </section>
      ) : (
        <section aria-label="Fase latihan" className="rounded-app-lg bg-app-soft p-4 text-slate-900">
          <p className="break-words text-base font-bold">{saran.judul}</p>
          {fase && <div aria-hidden="true" className="my-2 flex gap-1">{[1, 2, 3].map((n) => <i key={n} className={cn('h-1.5 flex-1 rounded-full', n <= fase ? 'bg-app-accent' : 'bg-app-accent/25')} />)}</div>}
          <p className="break-words text-sm text-slate-700">{saran.dasar}{saran.dasarTanggal && `, ${tgl(saran.dasarTanggal)}`} · {saran.diagnosa.join(', ')}</p>
        </section>
      )}
      {macet && !tahan && (
        <section className="flex gap-2.5 rounded-app-lg border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0 space-y-1">
            <p className="font-bold">Belum membaik</p>
            <p>Nyeri {macet.angka.join(' → ')} dalam 3 sesi terakhir. Bila sesi ini tetap sama, diskusikan dengan fisioterapis senior atau dokter perujuk.</p>
          </div>
        </section>
      )}
      {saran.periksa.length > 0 && (
        <Kartu judul="Periksa ulang dulu">
          <ul className="divide-y divide-slate-100">{saran.periksa.map((p) => (
            <li key={p.label} className="py-2 text-sm"><p className="break-words font-semibold text-slate-900">{p.label}</p><p className="break-words text-slate-600">{p.kini}{p.tanggal && `, ${tgl(p.tanggal)}`}</p></li>
          ))}</ul>
        </Kartu>
      )}
      <Daftar judul={macet && !postop ? 'Belum dicoba' : 'Latihan baru'} items={saran.baru} pilih={pilih} onPilih={onPilih} terkunci={!bisaPilih} />
      {!tahan && saran.baru.length === 0 && <Kartu judul="Latihan baru"><p className="text-sm text-slate-600">Semua latihan fase ini sudah dipakai.</p></Kartu>}
      <Daftar judul="Bisa dihentikan" items={saran.lama} pilih={pilih} onPilih={onPilih} terkunci={!bisaPilih} />
      <Daftar judul={macet ? 'Dipakai sesi lalu' : 'Teruskan'} items={saran.teruskan.map((x) => ({ ...x, catatan: '' }))} terkunci />
      {saran.tunda && (
        <Kartu judul="Tunda dulu">
          <p className="break-words text-sm font-semibold text-slate-900">{saran.tunda.nama.join(', ')}</p>
          <p className="mt-1 text-sm text-slate-700">{saran.tunda.syarat}</p>
        </Kartu>
      )}
      {saran.peringatan.length > 0 && (
        <Kartu judul="Perhatikan">
          <ul className="space-y-1.5 text-sm text-slate-800">{saran.peringatan.map((k) => (
            <li key={k} className="flex gap-2 break-words"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" /><span className="min-w-0">{k}</span></li>
          ))}</ul>
        </Kartu>
      )}
    </div>
  );
};

export default SaranSesi;
