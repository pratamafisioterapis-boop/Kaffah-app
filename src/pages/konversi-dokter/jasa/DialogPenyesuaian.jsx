import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { rupiah } from '@/utils/jasaFisio/hitung';
import { cn } from '@/lib/utils';
import { InputRp, Sel, Tabel } from './ui';

const PERSEN = [['pajak', 'Pajak'], ['dokterTumbang', 'Dokter dari tumbang'], ['otTumbang', 'OT Pertama untuk tumbang'], ['otFisio', 'OT Pertama untuk fisio'], ['bagianKhusus', 'Bagian Om Phius dari pool-nya']];
const NOMINAL = [['kasPerOrang', 'Kas per orang'], ['potonganDibagi', 'Potongan sebelum dibagi ke tim'], ['potonganKhusus', 'Potongan sebelum bagian Om Phius']];

const InputPersen = ({ value, onChange, ...props }) => {
  const [teks, setTeks] = useState(String(value ?? '').replace('.', ','));
  return (
    <Input
      inputMode="decimal" className="h-9 w-20 text-right tabular-nums" value={teks}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d,.]/g, '');
        setTeks(t);
        const v = parseFloat(t.replace(',', '.'));
        onChange(Number.isNaN(v) ? 0 : v);
      }}
      {...props}
    />
  );
};

const DialogPenyesuaian = ({ open, onOpenChange, h, data, onData }) => {
  const { penerima, aturan } = data;
  const [nama, setNama] = useState('');
  const ubah = (id, isi) => onData({ penerima: penerima.map((p) => (p.id === id ? { ...p, ...isi } : p)) });
  const jumlahPersen = penerima.reduce((s, p) => s + (p.peran === 'tetap' ? 0 : Number(p.persen) || 0), 0);
  const tambah = () => {
    if (!nama.trim()) return;
    onData({ penerima: [...penerima, { id: crypto.randomUUID(), nama: nama.trim(), peran: 'tetap', pribadi: null, tf: null }] });
    setNama('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Penyesuaian dan angka tetap</DialogTitle>
          <DialogDescription>Ikut terbawa ke bulan berikutnya. Ubah kalau aturannya berubah.</DialogDescription>
        </DialogHeader>

        <Tabel kolom={['Nama', 'Persen', 'Penyesuaian pribadi', 'Penyesuaian TF', '']}>
          {penerima.map((p) => (
            <tr key={p.id}>
              <Sel kiri><Input aria-label="Nama" className="h-9 min-w-[110px]" value={p.nama} onChange={(e) => ubah(p.id, { nama: e.target.value })} /></Sel>
              <Sel>{p.peran !== 'tetap' && <InputPersen aria-label={`Persen ${p.nama}`} value={p.persen} onChange={(v) => ubah(p.id, { persen: v })} />}</Sel>
              <Sel><InputRp minus aria-label={`Penyesuaian pribadi ${p.nama}`} value={p.pribadi ?? null} onChange={(v) => ubah(p.id, { pribadi: v })} /></Sel>
              <Sel>{p.peran !== 'tetap' && <InputRp minus aria-label={`Penyesuaian TF ${p.nama}`} value={p.tf ?? null} onChange={(v) => ubah(p.id, { tf: v })} />}</Sel>
              <Sel>{p.peran === 'tetap' && <button type="button" aria-label={`Hapus ${p.nama}`} onClick={() => onData({ penerima: penerima.filter((x) => x.id !== p.id) })} className="flex h-9 w-9 items-center justify-center rounded-app-sm text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>}</Sel>
            </tr>
          ))}
        </Tabel>
        <div className="flex gap-2">
          <Input aria-label="Nama penerima baru" className="h-9" placeholder="Nama penerima nominal tetap" value={nama} onChange={(e) => setNama(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && tambah()} />
          <Button size="sm" variant="outline" onClick={tambah}><Plus className="mr-1.5 h-4 w-4" />Tambah</Button>
        </div>
        <div className={cn('rounded-app p-3 text-sm', h.klop && Math.abs(jumlahPersen - 100) < 0.001 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>
          Jumlah persen {jumlahPersen.toLocaleString('id-ID')}%. Selisih {rupiah(h.selisih)}{h.klop ? ', klop.' : '. Penyesuaian harus saling menutup sampai selisihnya nol.'}
        </div>

        <h4 className="pt-1 text-sm font-semibold text-app-ink">Angka tetap</h4>
        <div className="grid gap-3 sm:grid-cols-2">
          {PERSEN.map(([k, l]) => (
            <label key={k} className="flex items-center justify-between gap-3 text-sm text-slate-600">{l} (%)
              <InputPersen value={+(aturan[k] * 100).toFixed(4)} onChange={(v) => onData({ aturan: { ...aturan, [k]: v / 100 } })} />
            </label>
          ))}
          {NOMINAL.map(([k, l]) => (
            <label key={k} className="flex items-center justify-between gap-3 text-sm text-slate-600">{l}
              <span className="w-36"><InputRp value={aturan[k]} onChange={(v) => onData({ aturan: { ...aturan, [k]: v ?? 0 } })} /></span>
            </label>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default DialogPenyesuaian;
