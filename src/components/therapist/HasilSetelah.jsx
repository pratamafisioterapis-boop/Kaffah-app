import React from 'react';
import { cn } from '@/lib/utils';
import { bacaNyeri } from '@/lib/nyeriSoap';
import { susunSetelah } from '@/lib/setelahTerapi';
import { nilaiAwal } from '@/lib/ukuranUtama';

/** Hasil sebelum dan setelah terapi, baca saja. record: baris medical_records dengan `setelah`. */
const HasilSetelah = ({ record, setelah, vital, className }) => {
  const isi = [setelah ?? record?.setelah].flat()[0];
  if (!isi) return null;
  const baris = susunSetelah(isi, { nyeri: bacaNyeri(record || {}), objective: record?.objective, utama: nilaiAwal(isi.utama, record), sistolik: vital?.systolic, diastolik: vital?.diastolic });
  return (
    <ul className={cn('space-y-1 text-sm text-slate-800', className)}>
      {baris.map((b) => <li key={b.label} className="break-words">{b.label}: {b.awal ? `${b.awal} menjadi ` : ''}<strong className="font-semibold">{b.kini}</strong></li>)}
    </ul>
  );
};

export default HasilSetelah;
