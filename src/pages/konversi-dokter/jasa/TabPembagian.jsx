import React from 'react';
import { CheckCircle2, Wallet, PiggyBank, Plus, Settings2, Stethoscope, Trash2 } from 'lucide-react';
import FinanceTile from '@/components/owner/finance/FinanceTile';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { rupiah } from '@/utils/jasaFisio/hitung';
import { BarisTotal, InputRp, Sel, Tabel } from './ui';

const TabPembagian = ({ h, data, onData, onPenyesuaian }) => {
  const { tabungan, diTf } = data;
  const ubahTabungan = (id, isi) => onData({ tabungan: tabungan.map((t) => (t.id === id ? { ...t, ...isi } : t)) });
  const pos = [['Kas', h.kas], ['Pad dan lain-lain', h.pad], ['Pembelanjaan', h.belanja]].filter(([, v]) => v);
  const tujuan = [...h.orang.filter((o) => o.peran !== 'dokter').map((o) => ({ v: o.id, l: `TF ${o.nama}` })), { v: 'pad', l: 'Pad' }, { v: 'belanja', l: 'Pembelanjaan' }];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <FinanceTile
        icon={Wallet} tone="pos" title="Laporan final"
        action={<Button size="sm" variant="outline" onClick={onPenyesuaian}><Settings2 className="mr-1.5 h-4 w-4" />Penyesuaian</Button>}
      >
        {/* Di HP cukup nama dan Total TF, supaya angkanya tidak perlu digeser. */}
        <Tabel kolom={['Nama', 'Persen', 'Bagian pool', 'Total TF']} className="max-sm:[&_:is(th,td):nth-child(2)]:hidden max-sm:[&_:is(th,td):nth-child(3)]:hidden">
          {h.orang.map((o) => (
            <tr key={o.id}>
              <Sel kiri className="font-medium">{o.nama}</Sel>
              <Sel>{o.peran === 'tetap' ? '' : `${Number(o.persen).toLocaleString('id-ID')}%`}</Sel>
              <Sel>{o.peran === 'tetap' ? '' : rupiah(o.pool)}</Sel>
              <Sel tebal>{rupiah(o.tf)}</Sel>
            </tr>
          ))}
          {pos.map(([l, v]) => <tr key={l}><Sel kiri className="font-medium">{l}</Sel><Sel /><Sel /><Sel tebal>{rupiah(v)}</Sel></tr>)}
          <BarisTotal><Sel kiri tebal>Total TF, tanpa dokter</Sel><Sel /><Sel /><Sel tebal>{rupiah(h.totalTf)}</Sel></BarisTotal>
        </Tabel>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-app-muted">Jumlah yang di-TF</span>
            <InputRp value={diTf} onChange={(v) => onData({ diTf: v })} />
          </label>
          <div>
            <span className="mb-1 block text-xs font-semibold text-app-muted">Lebih (uang makan-makan)</span>
            <p className={cn('flex h-9 items-center justify-end text-base font-bold tabular-nums', h.uangMakan < 0 ? 'text-rose-600' : 'text-app-ink')}>
              {h.uangMakan === null ? '-' : rupiah(h.uangMakan)}
            </p>
          </div>
        </div>
      </FinanceTile>

      <div className="space-y-4">
        <FinanceTile icon={PiggyBank} tone="warn" title="Tabungan pajak">
          <Angka label={`${(data.aturan.pajak * 100).toLocaleString("id-ID")}% dari total masuk`} nilai={h.tabunganAwal} />
          <ul className="my-3 space-y-3 border-y border-slate-100 py-3">
            {tabungan.map((t) => (
              <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <Input aria-label="Keterangan" className="h-9" placeholder="Untuk apa" value={t.ket} onChange={(e) => ubahTabungan(t.id, { ket: e.target.value })} />
                <button type="button" aria-label={`Hapus ${t.ket || 'penggunaan'}`} onClick={() => onData({ tabungan: tabungan.filter((x) => x.id !== t.id) })} className="flex h-9 w-9 items-center justify-center rounded-app-sm text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
                <div className="col-span-2 grid grid-cols-2 gap-2">
                  <InputRp aria-label="Nilai" value={t.nilai} onChange={(v) => ubahTabungan(t.id, { nilai: v })} />
                  <Select value={t.ke} onValueChange={(v) => ubahTabungan(t.id, { ke: v })}>
                    <SelectTrigger className="h-9 bg-white" aria-label="Masuk ke"><SelectValue placeholder="Masuk ke" /></SelectTrigger>
                    <SelectContent>{tujuan.map((x) => <SelectItem key={x.v} value={x.v}>{x.l}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </li>
            ))}
            <li><Button size="sm" variant="outline" onClick={() => onData({ tabungan: [...tabungan, { id: crypto.randomUUID(), ket: '', nilai: null, ke: 'belanja' }] })}><Plus className="mr-1.5 h-4 w-4" />Tambah penggunaan</Button></li>
          </ul>
          <Angka label="Dipakai" nilai={h.tabunganPakai} />
          <Angka label="Sisa tabungan pajak" nilai={h.tabunganSisa} tebal />
        </FinanceTile>

        <FinanceTile icon={Stethoscope} tone="sky" title="Jaspel dokter">
          {h.jaspelDokter.map((j) => <Angka key={j.label} {...j} />)}
          <Angka label="Total" nilai={h.dokter} tebal />
        </FinanceTile>

        <FinanceTile icon={CheckCircle2} tone={h.klop ? 'pos' : 'neg'} title="Cek klop">
          {h.klopRinci.map((j) => <Angka key={j.label} {...j} />)}
          <Angka label="Total masuk setelah PPh" nilai={h.totalMasuk} tebal />
          <Angka label="Selisih" nilai={h.selisih} tebal className={h.klop ? 'text-emerald-700' : 'text-rose-600'} />
        </FinanceTile>
      </div>
    </div>
  );
};

const Angka = ({ label, nilai, tebal, className }) => (
  <p className={cn('flex items-baseline justify-between gap-3 py-1 text-sm', tebal ? 'font-semibold text-app-ink' : 'text-slate-600', className)}>
    <span>{label}</span><span className="whitespace-nowrap tabular-nums">{rupiah(nilai)}</span>
  </p>
);

export default TabPembagian;
