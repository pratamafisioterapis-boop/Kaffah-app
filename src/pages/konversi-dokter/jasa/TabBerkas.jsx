import React, { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, FileSpreadsheet, Loader2, Trash2, UploadCloud } from 'lucide-react';
import FinanceTile from '@/components/owner/finance/FinanceTile';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { JENIS } from '@/utils/jasaFisio/pdf';
import { rupiah } from '@/utils/jasaFisio/hitung';
import { bulanLabel, geserBulan } from './bulan';

const TabBerkas = ({ tanpaPdf, bulan, berkas, daftarTerapis, sibuk, gagal, onUnggah, onHapus, onGantiJenis, onHapusDaftar }) => {
  const ref = useRef(null);
  const [seret, setSeret] = useState(false);
  const kirim = (files) => { if (files?.length) onUnggah([...files]); };
  const jumlahDaftar = Object.values(daftarTerapis || {}).reduce((s, r) => s + r.length, 0);

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setSeret(true); }}
        onDragLeave={() => setSeret(false)}
        onDrop={(e) => { e.preventDefault(); setSeret(false); kirim(e.dataTransfer.files); }}
        className={cn('rounded-[22px] border-2 border-dashed bg-white px-4 py-8 text-center transition-colors', seret ? 'border-app-accent bg-app-soft' : 'border-app-border')}
      >
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-app-soft text-app-accent">
          {sibuk ? <Loader2 className="h-6 w-6 animate-spin" /> : <UploadCloud className="h-6 w-6" />}
        </span>
        <p className="font-semibold text-app-ink">{sibuk ? `Membaca ${sibuk}` : (tanpaPdf ? 'Daftar tindakan dari terapis swasta' : 'Masukkan semua berkas bulan ini sekaligus')}</p>
        <p className="mx-auto mt-1 max-w-md text-sm text-app-muted">
          {tanpaPdf
            ? 'Excel yang biasa, untuk membagi swasta dan ranap per terapis. Kalau ada sebagian PDF, masukkan juga, angkanya menggantikan perkiraan.'
            : 'PDF jasa dokter per pasien dan Excel daftar tindakan dari terapis swasta. Jenisnya dikenali dari judul.'}
        </p>
        <input ref={ref} type="file" multiple accept=".pdf,.xlsx,.xls" className="hidden" onChange={(e) => { kirim(e.target.files); e.target.value = ''; }} />
        <Button className="mt-4" disabled={!!sibuk} onClick={() => ref.current?.click()}>Pilih berkas</Button>
      </div>

      {gagal.length > 0 && (
        <ul className="space-y-1.5 rounded-app border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {gagal.map((g) => <li key={g.nama}><b className="break-all">{g.nama}</b>: {g.pesan}</li>)}
        </ul>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {Object.entries(JENIS).filter(([jenis]) => !tanpaPdf || berkas[jenis]).map(([jenis, { label, jeda }]) => {
          const b = berkas[jenis];
          const harus = geserBulan(bulan, -jeda);
          const salahBulan = b?.bulan && b.bulan !== harus;
          const selisih = b ? Math.abs(b.terbaca - b.tercetak) : 0;
          return (
            <section key={jenis} className={cn('rounded-[18px] border bg-white p-4 shadow-sm', b ? 'border-slate-100' : 'border-dashed border-app-border')}>
              <div className="flex items-start gap-3">
                <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]', b ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400')}>
                  {b ? <CheckCircle2 className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-app-ink">{label}</p>
                  <p className="text-xs text-app-muted">Pelayanan {bulanLabel(harus)}</p>
                </div>
                {b && (
                  <button type="button" aria-label={`Hapus ${label}`} onClick={() => onHapus(jenis)} className="flex h-9 w-9 items-center justify-center rounded-app-sm text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
              {b ? (
                <div className="mt-3 space-y-2">
                  <p className="text-lg font-bold tabular-nums text-app-ink">{rupiah(b.ringkas.total)}</p>
                  <p className="break-all text-xs text-app-muted">{b.nama} · {b.ringkas.baris.toLocaleString('id-ID')} baris</p>
                  {!/^bpjs/.test(jenis) && (
                    <div className="flex flex-wrap items-center gap-2">
                      {!b.yakin && <span className="text-xs font-medium text-amber-700">Pastikan pagi atau swasta:</span>}
                      <Select value={/Swasta$/.test(jenis) ? 'Swasta' : 'Pagi'} onValueChange={(v) => onGantiJenis(jenis, jenis.replace(/Pagi$|Swasta$/, v))}>
                        <SelectTrigger className="h-8 w-28 bg-white text-xs" aria-label={`Jenis ${label}`}><SelectValue /></SelectTrigger>
                        <SelectContent><SelectItem value="Pagi">Pagi</SelectItem><SelectItem value="Swasta">Swasta</SelectItem></SelectContent>
                      </Select>
                    </div>
                  )}
                  {salahBulan && <Catatan>Isi PDF {bulanLabel(b.bulan)}, seharusnya {bulanLabel(harus)}.</Catatan>}
                  {selisih > 1000 && <Catatan>Yang terbaca {rupiah(b.terbaca)}, yang tercetak {rupiah(b.tercetak)}. Cek lagi PDF-nya.</Catatan>}
                  {/Pagi$/.test(jenis) && jenis !== 'bpjsPagi' && b.ringkas.adaPoli === false && (
                    <Catatan>PDF ini tidak menulis poli, jadi angka tumbangnya diisi sendiri di Hitungan.</Catatan>
                  )}
                </div>
              ) : <p className="mt-3 text-sm text-app-muted">Belum ada PDF.</p>}
            </section>
          );
        })}
      </div>

      <FinanceTile
        tone="pos" icon={FileSpreadsheet} title="Daftar tindakan dari terapis swasta"
        action={jumlahDaftar > 0 && <Button size="sm" variant="ghost" onClick={onHapusDaftar}>Hapus</Button>}
      >
        {jumlahDaftar > 0 ? (
          <p className="text-sm text-slate-600">
            {[['bpjsSwasta', 'BPJS'], ['asuransiSwasta', 'asuransi'], ['tunaiSwasta', 'tunai'], ['ranap', 'ranap']]
              .filter(([k]) => daftarTerapis[k]?.length).map(([k, l]) => `${daftarTerapis[k].length} ${l}`).join(', ')}
            . {tanpaPdf ? 'Dibagi menurut tarif tindakan' : 'Sudah dicocokkan dengan PDF'}, hasilnya di Terapis swasta.
          </p>
        ) : (
          <p className="text-sm text-app-muted">
            Belum ada. Pakai Excel yang biasa: satu lembar per jenis (BPJS, non BPJS, tunai, ranap) dengan kolom registrasi, tindakan, dan keterangan nama fisioterapis. Tanpa Excel, nama bisa dipilih satu per satu di Terapis swasta.
          </p>
        )}
      </FinanceTile>
    </div>
  );
};

const Catatan = ({ children }) => (
  <p className="flex gap-1.5 text-xs text-amber-800"><AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" />{children}</p>
);

export default TabBerkas;
