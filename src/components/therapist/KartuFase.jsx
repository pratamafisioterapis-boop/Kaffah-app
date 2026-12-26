import React from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PEMERIKSAAN, perluAlasan, syaratFase } from '@/lib/buktiFase';

const TANDA = { terpenuhi: ['Terpenuhi', 'bg-emerald-50 text-emerald-700'], belum: ['Belum', 'bg-rose-50 text-rose-700'], kosong: ['Belum diperiksa', 'bg-slate-100 text-slate-600'] };
const NADA = {
  naik: 'bg-emerald-50 text-emerald-800', tetap: 'bg-amber-50 text-amber-900', tunggu: 'bg-amber-50 text-amber-900',
  kosong: 'bg-slate-100 text-slate-700', tahan: 'bg-rose-50 text-rose-800',
};
const pil = (on) => cn('min-h-[40px] rounded-full border px-4 text-sm font-semibold disabled:opacity-60', on ? 'border-app-accent bg-app-soft text-app-accent' : 'border-[#D5E1E2] bg-white text-slate-700');

/**
 * Bukti klinis untuk naik fase setelah operasi, di Objective. Aturannya di src/lib/buktiFase.js.
 * fase: fase protokol; kini: urutan fase berjalan (mulai 1); ditetapkan: fase sudah pernah ditetapkan terapis.
 * soapLama: ada SOAP yang lebih baru, keputusannya hanya ditampilkan.
 * pilihan: keputusan di SOAP ini (bacaFase) atau null. onBukti(kunci, isi), onPilih({ arah, dari, ke, alasan } | null).
 */
const KartuFase = ({ kode, status, onUlang, fase, kini, ditetapkan, minggu, baris, usulan, pilihan, pesanDokter, soapLama = false, disabled = false, onBukti, onPilih }) => {
  if (status === 'tidak') return null;
  const syarat = fase[kini] ? syaratFase(kode, kini) : null;
  const min = syarat?.minggu;
  const waktu = [minggu != null && minggu >= 0 && `Minggu ke-${minggu} sejak operasi`, min != null && `paling cepat naik minggu ke-${min}`].filter(Boolean).join(', ');
  const arah = [
    ['tetap', `Tetap di Fase ${kini}`, kini],
    syarat && ['naik', `Naik ke Fase ${kini + 1}`, kini + 1],
    kini > 1 && ['turun', `Turun ke Fase ${kini - 1}`, kini - 1],
  ].filter(Boolean);
  const beda = pilihan && (syarat || pilihan.arah === 'turun') && perluAlasan(pilihan.arah, usulan);
  const ubah = (a, ke) => onPilih(pilihan?.arah === a ? null : { arah: a, dari: kini, ke, alasan: pilihan?.alasan || '' });

  return (
    <section aria-label="Fase rehabilitasi" className="mb-3 rounded-xl border border-slate-200 bg-white p-3">
      <h4 className="text-sm font-semibold text-slate-900">{status === 'siap' && syarat ? `Syarat ke Fase ${kini + 1}` : 'Fase rehabilitasi'}</h4>
      {status === 'memuat' && <p className="mt-1 text-sm text-slate-500">Memuat fase…</p>}
      {status === 'gagal' && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-rose-700" role="alert">
          Fase gagal dimuat. <Button type="button" variant="outline" size="sm" onClick={onUlang}>Coba lagi</Button>
        </div>
      )}
      {status === 'siap' && (
        <>
          <p className="mt-0.5 text-sm text-slate-600">{ditetapkan ? fase[kini - 1]?.label : 'Fase belum ditetapkan, dinilai dari Fase 1.'}</p>
          {waktu && <p className="text-xs text-slate-500">{waktu}</p>}
          {pesanDokter && <p className="mt-2 rounded-app bg-amber-50 px-3 py-2 text-sm text-amber-900"><strong>Pesan dokter:</strong> {pesanDokter}</p>}

          {syarat && (
            <ul className="mt-2 divide-y divide-slate-100">
              {baris.map((b) => (
                <li key={b.kunci} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-800">{b.nama}{b.jenis === 'ukur' && b.isi && <span className="font-normal tabular-nums"> {b.isi}</span>}</span>
                    <span className={cn('shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold', TANDA[b.status][1])}>{b.tunda ? `Mulai minggu ke-${min}` : TANDA[b.status][0]}</span>
                  </div>
                  {b.ket && b.status !== 'terpenuhi' && <p className="mt-0.5 text-xs text-slate-500">{b.ket}</p>}
                  {b.jenis === 'cek' && !b.tunda && (
                    <div role="group" aria-label={b.nama} className="mt-2 flex flex-wrap gap-2">
                      {PEMERIKSAAN[b.kunci].pilihan.map((x) => (
                        <button key={x} type="button" disabled={disabled} aria-pressed={b.isi === x} onClick={() => onBukti(b.kunci, b.isi === x ? null : x)} className={pil(b.isi === x)}>{x}</button>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}

          {syarat && (
            <div role="status" className={cn('rounded-app px-3 py-2.5 text-sm', NADA[usulan.kode])}>
              <strong className="block text-base">{usulan.judul}</strong>{usulan.ket}
            </div>
          )}

          <div className="mt-3 text-xs font-semibold uppercase tracking-wider text-slate-500">Keputusan terapis</div>
          <div role="group" aria-label="Keputusan fase" className="mt-1.5 flex flex-wrap gap-2">
            {arah.map(([a, teks, ke]) => (
              <button key={a} type="button" disabled={disabled || soapLama} aria-pressed={pilihan?.arah === a} onClick={() => ubah(a, ke)} className={pil(pilihan?.arah === a)}>{teks}</button>
            ))}
          </div>
          {soapLama && <p className="mt-1.5 text-sm text-slate-600">Fase hanya diubah dari SOAP terbaru.</p>}
          {beda && (
            <div className="mt-3">
              <label htmlFor="alasan-fase" className="mb-1 block text-sm font-semibold text-slate-700">Alasan</label>
              <Input id="alasan-fase" disabled={disabled || soapLama} value={pilihan.alasan} onChange={(e) => onPilih({ ...pilihan, alasan: e.target.value })} className="h-11 text-base" />
              {!pilihan.alasan.trim() && <p className="mt-1 text-sm text-amber-800">{pilihan.arah === 'turun' ? 'Tulis alasan turun fase.' : 'Berbeda dari usulan. Tulis alasannya.'}</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default KartuFase;
