import React, { useMemo, useState } from 'react';
import { Clock, Download, ListChecks, Plus, Search, UserCheck } from 'lucide-react';
import FinanceTile, { TileEmpty } from '@/components/owner/finance/FinanceTile';
import SegControl from '@/components/owner/finance/SegControl';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { rupiah } from '@/utils/jasaFisio/hitung';
import { TANPA_NAMA } from '@/utils/jasaFisio/terapis';
import { BarisTotal, Sel, Tabel } from './ui';

const LABEL = { bpjsSwasta: 'BPJS', asuransiSwasta: 'Asuransi', tunaiSwasta: 'Tunai', ranap: 'Ranap' };
const HALAMAN = 40;

const TabTerapis = ({ h, rows, per, belumCair, terapis, onNama, onTambahTerapis, onUnduh }) => {
  const tanpaNama = rows.filter((r) => !r.oleh.length).length;
  const [saring, setSaring] = useState(tanpaNama ? 'kosong' : 'semua');
  const [cari, setCari] = useState('');
  const [batas, setBatas] = useState(HALAMAN);
  const [namaBaru, setNamaBaru] = useState('');
  const [terbuka, setTerbuka] = useState(null);

  const tampil = useMemo(() => {
    const q = cari.trim().toUpperCase();
    return rows.filter((r) => (saring === 'semua' || (saring === 'kosong' ? !r.oleh.length || r.id === terbuka : r.oleh.includes(saring)))
      && (!q || `${r.nama} ${r.reg} ${r.tindakan}`.toUpperCase().includes(q)));
  }, [rows, saring, cari, terbuka]);

  const jumlah = (k) => per.reduce((s, p) => s + p[k], 0);
  const ranapTanpaOrang = h.terapisSwasta - jumlah('total');
  const tambah = () => { if (namaBaru.trim()) { onTambahTerapis(namaBaru.trim().toUpperCase()); setNamaBaru(''); } };

  if (!rows.length) {
    return <FinanceTile icon={UserCheck} tone="ind" title="Pembagian per terapis"><TileEmpty>Masukkan PDF swasta atau daftar dari terapis di Berkas, nanti pembagian per terapis muncul di sini.</TileEmpty></FinanceTile>;
  }

  return (
    <div className="space-y-4">
      <FinanceTile
        icon={UserCheck} tone="ind" title="Pembagian per terapis"
        action={<Button size="sm" variant="outline" onClick={onUnduh}><Download className="mr-1.5 h-4 w-4" />Excel</Button>}
      >
        <Tabel kolom={['Terapis', 'BPJS', 'Asuransi', 'Tunai', 'Ranap', 'Total']}>
          {per.map((p) => (
            <tr key={p.nama}>
              <Sel kiri className={cn('font-medium', p.nama === TANPA_NAMA && 'text-amber-700')}>{p.nama === TANPA_NAMA ? 'Belum ada nama' : p.nama}<span className="block text-xs font-normal text-app-muted">{p.tindakan} tindakan</span></Sel>
              {['bpjsSwasta', 'asuransiSwasta', 'tunaiSwasta', 'ranap'].map((k) => <Sel key={k}>{rupiah(p[k])}</Sel>)}
              <Sel tebal>{rupiah(p.total)}</Sel>
            </tr>
          ))}
          <BarisTotal><Sel kiri tebal>Total</Sel>{['bpjsSwasta', 'asuransiSwasta', 'tunaiSwasta', 'ranap', 'total'].map((k) => <Sel key={k} tebal>{rupiah(jumlah(k))}</Sel>)}</BarisTotal>
        </Tabel>
        {Math.abs(ranapTanpaOrang) >= 1 && (
          <p className="mt-3 rounded-app bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Bagian terapis di Hitungan {rupiah(h.terapisSwasta)}, {ranapTanpaOrang > 0 ? 'lebih' : 'kurang'} {rupiah(Math.abs(ranapTanpaOrang))} dari daftar ini. Biasanya karena angka ranap diketik sendiri dan belum sama dengan tindakan yang cocok di PDF.
          </p>
        )}
      </FinanceTile>

      <FinanceTile icon={ListChecks} tone="sky" title="Tindakan dan nama terapisnya">
        <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center">
          <SegControl
            value={saring} onChange={(v) => { setSaring(v); setBatas(HALAMAN); setTerbuka(null); }}
            items={[{ value: 'kosong', label: `Belum ada nama (${tanpaNama})` }, { value: 'semua', label: 'Semua' }, ...terapis.map((t) => ({ value: t, label: t }))]}
          />
          <div className="relative lg:ml-auto lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-muted" />
            <Input aria-label="Cari tindakan" className="h-9 pl-9" placeholder="Nama, registrasi, tindakan" value={cari} onChange={(e) => { setCari(e.target.value); setBatas(HALAMAN); }} />
          </div>
        </div>

        {tampil.length === 0 ? <TileEmpty>{saring === 'kosong' ? 'Semua tindakan sudah ada nama terapisnya.' : 'Tidak ada yang cocok.'}</TileEmpty> : (
          <ul className="divide-y divide-slate-100">
            {tampil.slice(0, batas).map((r) => (
              <li key={r.id} className="grid gap-2 py-2.5 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center md:gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-app-ink">{r.nama}</p>
                  <p className="text-xs text-app-muted">{r.tgl} · {LABEL[r.sumber]} · {r.tindakan} · {r.reg}</p>
                </div>
                <p className="text-sm font-semibold tabular-nums text-app-ink md:text-right">{rupiah(r.nilai)}</p>
                <div className="flex flex-wrap gap-1.5">
                  {terapis.map((t) => {
                    const pilih = r.oleh.includes(t);
                    return (
                      <button
                        key={t} type="button" aria-pressed={pilih}
                        onClick={() => { setTerbuka(r.id); onNama(r.id, pilih ? r.oleh.filter((x) => x !== t) : [...r.oleh, t]); }}
                        className={cn('min-h-[36px] rounded-full border px-3 text-xs font-semibold transition-colors', pilih ? 'border-app-accent bg-app-accent text-white' : 'border-app-border bg-white text-slate-600 hover:border-app-accent hover:text-app-accent')}
                      >{t}</button>
                    );
                  })}
                </div>
              </li>
            ))}
          </ul>
        )}
        {tampil.length > batas && <Button variant="outline" size="sm" className="mt-3 w-full" onClick={() => setBatas(batas + HALAMAN)}>Tampilkan {Math.min(HALAMAN, tampil.length - batas)} lagi dari {tampil.length - batas}</Button>}

        <div className="mt-4 flex gap-2 border-t border-slate-100 pt-4">
          <Input aria-label="Nama terapis baru" className="h-9 max-w-xs" placeholder="Tambah nama terapis" value={namaBaru} onChange={(e) => setNamaBaru(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && tambah()} />
          <Button size="sm" variant="outline" onClick={tambah}><Plus className="mr-1.5 h-4 w-4" />Tambah</Button>
        </div>
      </FinanceTile>

      {belumCair.length > 0 && (
        <FinanceTile icon={Clock} tone="warn" title={`Ada di daftar terapis, tidak ada di PDF (${belumCair.length})`}>
          <p className="mb-2 text-sm text-app-muted">Nilainya belum dihitung. Biasanya belum cair, cek di PDF bulan berikutnya.</p>
          <ul className="divide-y divide-slate-100 text-sm">
            {belumCair.map((b, i) => (
              <li key={i} className="py-2">
                <span className="font-medium text-app-ink">{b.nama}</span>
                <span className="block text-xs text-app-muted">{b.tgl} · {LABEL[b.sumber]} · {b.tindakan} · {b.reg} · {b.oleh.join(' & ') || 'tanpa nama'}</span>
              </li>
            ))}
          </ul>
        </FinanceTile>
      )}
    </div>
  );
};

export default TabTerapis;
