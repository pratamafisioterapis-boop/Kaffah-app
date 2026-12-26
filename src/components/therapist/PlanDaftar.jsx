import React, { useState } from 'react';
import { Check, ChevronDown, Plus, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { durasiKetuk, durasiSah, PILIHAN_DURASI, rapikanDurasi } from '@/lib/planSoap';
import './soapDaftar.css';

// Potongan tampilan Plan. Bentuknya sama dengan isian template S dan O (soapDaftar.css).

export const Wajib = () => <span className="text-rose-700" aria-label="wajib">*</span>;

export const Judul = ({ children, jumlah, info }) => (
  <div className="sd-judul">
    <h4>{children}</h4>
    {info}
    {jumlah > 0 && <span className="tabular-nums">{jumlah} dipilih</span>}
  </div>
);

/** Pilihan ketuk: sekali untuk memilih, sekali lagi untuk melepas. */
export const Pilihan = ({ label, daftar, dipilih, onUbah, children }) => (
  <div role="group" aria-label={label} className="sd-plan-grid">
    {daftar.map((x) => {
      const on = dipilih.includes(x);
      return <button key={x} type="button" data-noscale="" aria-pressed={on} onClick={() => onUbah(x, on)} className="sd-opt">{x}</button>;
    })}
    {children}
  </div>
);

export const TombolLain = ({ buka, onClick, children, className }) => (
  <button type="button" data-noscale="" aria-expanded={buka} onClick={onClick} className={cn('sd-opt sd-lain', className)}>
    {buka ? <X className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />}{buka ? 'Tutup' : children}
  </button>
);

/** Durasi satu modalitas: ketuk 5, 10, 15, 20, atau tulis sendiri ("2x15 menit", "2000 shot"). */
export const BarisDurasi = ({ nama, nilai, onUbah, tandai = false, disabled = false }) => {
  const isi = String(nilai || '');
  const ketuk = durasiKetuk(isi);
  const [lain, setLain] = useState(false);
  const bukaLain = lain || (!!isi.trim() && ketuk === null);
  const kurang = tandai && !durasiSah(isi);
  return (
    <div className="sd-row">
      <div className="sd-label">{nama}{kurang && <small role="alert" className="!font-semibold !text-rose-700">Durasi belum diisi</small>}</div>
      <div className="sd-jawab">
        <div role="group" aria-label={`Durasi ${nama}, menit`} className={cn('sd-seg', kurang && '!border-rose-600')} style={{ '--n': PILIHAN_DURASI.length + 1 }}>
          {PILIHAN_DURASI.map((n) => {
            const on = !bukaLain && ketuk === n;
            return <button key={n} type="button" data-noscale="" disabled={disabled} aria-pressed={on} aria-label={`${n} menit`} onClick={() => { setLain(false); onUbah(on ? '' : `${n} menit`); }} className="sd-opt tabular-nums">{n}</button>;
          })}
          <button type="button" data-noscale="" disabled={disabled} aria-pressed={bukaLain} onClick={() => { if (bukaLain && ketuk === null) onUbah(''); setLain(!bukaLain); }} className="sd-opt">Lain</button>
        </div>
        {bukaLain && (
          <input type="text" value={isi} disabled={disabled} maxLength={60} aria-label={`Durasi ${nama}`} placeholder="Mis. 2x15 menit"
            onChange={(e) => { setLain(true); onUbah(e.target.value); }} onBlur={(e) => { const rapi = rapikanDurasi(e.target.value); if (rapi !== isi) onUbah(rapi); }} className="sd-input" />
        )}
      </div>
    </div>
  );
};

/** Satu latihan satu baris. Dosis, jadwal, timer, dan video ada di balik panah. */
export const BarisLatihan = ({ nama, ket, tanda, gambar, aktif, onKetuk, buka, onBuka, children }) => (
  <li className="sd-latihan">
    <div className="flex items-stretch gap-2">
      {gambar}
      <button type="button" data-noscale="" aria-pressed={aktif} onClick={onKetuk} className="sd-centang min-w-0 flex-1">
        <span aria-hidden="true">{aktif && <Check className="h-3.5 w-3.5" />}</span>
        <div className="min-w-0 flex-1">
          {nama}
          {ket && <small>{ket}</small>}
          {tanda}
        </div>
      </button>
      {aktif && (
        <button type="button" data-noscale="" aria-expanded={buka} aria-label={`Atur ${nama}`} onClick={onBuka} className="sd-opt w-11 shrink-0">
          <ChevronDown className={cn('h-4 w-4 transition-transform', buka && 'rotate-180')} aria-hidden="true" />
        </button>
      )}
    </div>
    {aktif && buka && <div className="sd-atur">{children}</div>}
  </li>
);
