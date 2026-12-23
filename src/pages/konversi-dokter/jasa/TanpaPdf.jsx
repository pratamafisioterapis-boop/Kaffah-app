import React from 'react';
import { FileSignature, Gauge } from 'lucide-react';
import FinanceTile from '@/components/owner/finance/FinanceTile';
import { cn } from '@/lib/utils';
import { rupiah } from '@/utils/jasaFisio/hitung';
import { InputRp, IsianPdf, Sel, Tabel } from './ui';
import { bulanLabel, geserBulan } from './bulan';

const persen = (r) => `${(r * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;

// Isian saat RS hanya memberi laporan bertanda tangan (total dan tindakan).
const TanpaPdf = ({ h, bulan, data, pdf, taksiran, acuan, onIsi, onData }) => {
  const { isi } = data;
  const dasar = (t) => {
    if ((isi[t.kunci] ?? null) !== null) return 'Diketik sendiri di Hitungan';
    if (t.kunci === 'swasta.ranap') return t.nilai === null ? 'Butuh lembar ranap di Excel terapis' : 'Dari tarif di daftar terapis';
    if (t.pasien) return `${t.pasien.toLocaleString('id-ID')} pasien x ${rupiah(t.nilai / t.pasien)}`;
    if (t.porsi === undefined) return 'Belum ada bulan acuan, ketik di Hitungan';
    return `${persen(t.porsi)} dari tindakan ${t.sumber}, seperti ${bulanLabel(acuan.bulan)}`;
  };
  return (
    <div className="space-y-4">
      <FinanceTile icon={FileSignature} tone="sky" title="Dari laporan bertanda tangan dan rekening">
        <Tabel kolom={['Sumber', 'Total sebelum PPh', 'Tindakan saja', 'Masuk rekening']}>
          {h.masuk.map((s) => (
            <tr key={s.id}>
              <Sel kiri>{s.label}<span className="block text-xs text-app-muted">{bulanLabel(geserBulan(bulan, -s.jeda))}</span></Sel>
              <Sel>{s.id !== 'cob' && <IsianPdf kunci={`sebelum.${s.id}`} isi={isi} pdf={pdf} onChange={onIsi} label={`${s.label} total sebelum PPh`} />}</Sel>
              <Sel>{s.id !== 'cob' && <IsianPdf kunci={`tindakan.${s.id}`} isi={isi} pdf={pdf} onChange={onIsi} label={`${s.label} tindakan saja`} />}</Sel>
              <Sel><InputRp aria-label={`${s.label} masuk rekening`} value={isi[`setelah.${s.id}`] ?? null} onChange={(v) => onIsi(`setelah.${s.id}`, v)} /></Sel>
            </tr>
          ))}
        </Tabel>
      </FinanceTile>

      <FinanceTile icon={Gauge} tone="warn" title="Angka perkiraan">
        <ul className="divide-y divide-slate-100">
          {taksiran.map((t) => {
            const nilai = isi[t.kunci] ?? t.nilai;
            return (
              <li key={t.kunci} className="flex items-start justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 font-medium text-app-ink">{t.label}<span className="block text-xs font-normal text-app-muted">{dasar(t)}</span></span>
                <span className={cn('whitespace-nowrap font-semibold tabular-nums', nilai === null ? 'text-slate-400' : 'text-app-ink')}>{nilai === null ? '-' : rupiah(nilai)}</span>
              </li>
            );
          })}
        </ul>
        <label className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-sm text-slate-600">
          <span className="min-w-0 flex-1 basis-56">Jumlah pasien tumbang BPJS<span className="block text-xs text-app-muted">Boleh kosong. Kalau diisi, tumbang dan OT Pertama dihitung per pasien.</span></span>
          <span className="w-32"><InputRp value={data.pasienTumbang} onChange={(v) => onData({ pasienTumbang: v })} /></span>
        </label>
      </FinanceTile>
    </div>
  );
};

export default TanpaPdf;
