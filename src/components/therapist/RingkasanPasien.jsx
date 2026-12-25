import React, { useState } from 'react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { AlertTriangle, FileText } from 'lucide-react';
import { cn } from '@/lib/utils';
import { deriveOnsetFromSubjective, formatOnsetAgo } from '@/lib/onsetHelpers';

const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const tgl = (v) => format(new Date(v), 'd MMM', { locale: localeId });
const tglTahun = (v) => format(new Date(v), 'd MMM yyyy', { locale: localeId });
const NADA = {
  baik: 'border-emerald-200 bg-emerald-50 text-emerald-800', buruk: 'border-amber-200 bg-amber-50 text-amber-800',
  tetap: 'border-slate-200 bg-slate-100 text-slate-700', netral: 'border-slate-200 bg-slate-100 text-slate-700',
};
export const Tanda = ({ arah = 'tetap', children }) => (
  <span className={cn('inline-block shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-semibold', NADA[arah] || NADA.tetap)}>{children}</span>
);

export const Kartu = ({ judul, kanan, children }) => (
  <section aria-label={judul} className="rounded-app-lg border border-slate-100 bg-white p-4 shadow-sm">
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h3 className="text-[15px] font-bold text-slate-900">{judul}</h3>
      {kanan && <span className="text-xs text-slate-600">{kanan}</span>}
    </div>
    {children}
  </section>
);

const GrafikNyeri = ({ deret }) => {
  // Yang pertama dan lima terakhir, supaya tanggalnya tetap terbaca di HP.
  const d = deret.length > 6 ? [deret[0], ...deret.slice(-5)] : deret;
  const x = (i) => 26 + (i * 288) / (d.length - 1), y = (n) => 88 - n * 6.4;
  return (
    <svg viewBox="0 0 340 118" role="img" aria-label={`Nyeri ${d.map((p) => `${p.nyeri} pada ${tgl(p.tanggal)}`).join(', ')}`} className="mx-auto block w-full max-w-md">
      <path d="M8 96H332" className="stroke-slate-200" />
      <path d={d.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.nyeri)}`).join(' ')} fill="none" strokeWidth="2.5" strokeLinejoin="round" className="stroke-app-accent" />
      {d.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.nyeri)} r="4.5" className="fill-app-accent" />
          <text x={x(i)} y={y(p.nyeri) - 10} textAnchor="middle" fontSize="13" fontWeight="700" className="fill-slate-900">{p.nyeri}</text>
          <text x={x(i)} y="113" textAnchor="middle" fontSize="11" className="fill-slate-600">{tgl(p.tanggal)}</text>
        </g>
      ))}
    </svg>
  );
};

const Nyeri = ({ nyeri }) => {
  const { deret, awal, kini, macet } = nyeri;
  const lebih = deret.length > 1;
  const arah = kini < awal ? 'baik' : kini > awal ? 'buruk' : 'tetap';
  return (
    <Kartu judul="Nyeri" kanan={lebih ? <Tanda arah={macet ? 'buruk' : arah}>{macet ? 'Belum turun' : { baik: 'Membaik', buruk: 'Memburuk', tetap: 'Tetap' }[arah]}</Tanda> : tgl(deret[0].tanggal)}>
      {lebih ? <GrafikNyeri deret={deret} /> : <p className="text-2xl font-bold tabular-nums text-slate-900">{kini}/10</p>}
    </Kartu>
  );
};

const Pemeriksaan = ({ daftar, td }) => {
  const [semua, setSemua] = useState(false);
  const tampil = semua ? daftar : daftar.slice(0, 6);
  if (!daftar.length && !td) return null;
  return (
    <Kartu judul="Pemeriksaan" kanan={daftar.some((p) => p.awal) ? 'awal → terakhir' : null}>
      <ul className="divide-y divide-slate-100">
        {tampil.map((p) => {
          const [hasil, rincian] = (p.arah?.teks || '').split(' · '); // rincian turun baris supaya nama pemeriksaan tidak terjepit
          return (
          <li key={p.key} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              <p className="break-words text-sm text-slate-700">{p.label}{p.usang && <span className="text-xs text-slate-500"> ({tgl(p.tanggal)})</span>}</p>
              <p className="break-words text-[15px] font-semibold tabular-nums text-slate-900">{p.awal && p.awal !== p.kini && <span className="font-normal text-slate-600">{p.awal} → </span>}{p.kini}</p>
              {rincian && <p className="break-words text-xs text-slate-600">{besar(rincian)}</p>}
            </div>
            {hasil && <Tanda arah={p.arah.arah}>{besar(hasil)}</Tanda>}
          </li>
          );
        })}
        {td && (
          <li className="py-2">
            <p className="text-sm text-slate-700">Tekanan darah <span className="text-xs text-slate-500">({tgl(td.tanggal)})</span></p>
            <p className="text-[15px] font-semibold tabular-nums text-slate-900">{td.teks} mmHg</p>
          </li>
        )}
      </ul>
      {daftar.length > 6 && (
        <button type="button" aria-expanded={semua} onClick={() => setSemua((v) => !v)} className="min-h-[44px] w-full text-sm font-semibold text-app-accent-hover">
          {semua ? 'Tampilkan lebih sedikit' : `Tampilkan ${daftar.length - 6} lainnya`}
        </button>
      )}
    </Kartu>
  );
};

/** Satu layar tentang pasien: keluhan, nyeri, pemeriksaan, dan tindakan sesi lalu. data: ringkasPasien(); td: ambilTekananDarah(). */
const RingkasanPasien = ({ data, td }) => {
  if (!data) {
    return (
      <div className="py-12 text-center text-sm text-slate-600">
        <FileText className="mx-auto mb-2 h-8 w-8 text-slate-300" aria-hidden="true" />
        Belum ada SOAP untuk pasien ini.
      </div>
    );
  }
  const { keluhan, kabar, nyeri, perhatian, pemeriksaan, lalu } = data;
  const sejak = keluhan?.sejak && formatOnsetAgo(deriveOnsetFromSubjective(`sejak ${keluhan.sejak} yang lalu`, keluhan.tanggal));
  const awas = [...(td?.tinggi ? [`Tekanan darah terakhir ${td.teks} mmHg, ${tgl(td.tanggal)}.`] : []), ...perhatian];
  return (
    <div className="gap-3 md:columns-2 [&>*]:mb-3 [&>*]:break-inside-avoid">
      {awas.length > 0 && (
        <section aria-label="Perlu diperhatikan" className="flex gap-2.5 rounded-app-lg border border-amber-200 bg-amber-50 p-3.5 text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <ul className="min-w-0 space-y-1 text-sm font-medium">{awas.map((k) => <li key={k} className="break-words">{k}</li>)}</ul>
        </section>
      )}
      {(keluhan || kabar) && (
        <Kartu judul="Keluhan" kanan={keluhan && tgl(keluhan.tanggal)}>
          <div className="space-y-1.5 break-words text-sm leading-relaxed text-slate-800">
            {keluhan && <p className="font-medium">{keluhan.utama}</p>}
            {keluhan?.rinci.map((k) => <p key={k}>{k}</p>)}
            {sejak && <p className="text-slate-600">Dirasakan sejak {sejak}.</p>}
            {kabar && <p className="rounded-app bg-app-soft px-3 py-2"><span className="font-semibold">Perkembangan {tgl(data.terakhir)}:</span> {kabar}</p>}
          </div>
        </Kartu>
      )}
      {nyeri && <Nyeri nyeri={nyeri} />}
      <Pemeriksaan daftar={pemeriksaan} td={td} />
      {lalu && (
        <Kartu judul="Tindakan sesi lalu" kanan={[tglTahun(lalu.tanggal), lalu.terapis].filter(Boolean).join(' · ')}>
          <div className="space-y-2 text-sm text-slate-800">
            {lalu.grup.map((g) => (
              <div key={g.judul}>
                <p className="text-xs font-semibold text-slate-600">{g.judul}</p>
                <ul className="mt-0.5 space-y-0.5">{g.isi.map((x, i) => <li key={`${x}${i}`} className="break-words">{x}</li>)}</ul>
              </div>
            ))}
            {lalu.lain && <p className="whitespace-pre-line break-words">{lalu.lain}</p>}
          </div>
        </Kartu>
      )}
    </div>
  );
};

export default RingkasanPasien;
