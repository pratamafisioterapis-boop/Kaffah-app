import React, { useState } from 'react';
import { ALASAN_TANPA_LATIHAN, alasanSah } from '@/lib/planSoap';
import { TombolLain } from '@/components/therapist/PlanDaftar';

/** Alasan belum ada latihan. Tampil hanya bila belum satu pun latihan dipilih; memilih latihan menggantikannya. */
const TanpaLatihan = ({ nilai = '', onUbah, tandai = false, disabled = false }) => {
  const [buka, setBuka] = useState(false);
  const [lain, setLain] = useState(!!nilai && !ALASAN_TANPA_LATIHAN.includes(nilai));
  const terbuka = buka || !!nilai || lain;
  return (
    <div className="soap-root"><div className="soap-daftar">
      {tandai && !alasanSah(nilai) && <p role="alert" className="pb-2 text-sm font-semibold text-rose-700">Pilih minimal satu latihan, atau alasan belum diberi latihan</p>}
      {!terbuka
        ? <TombolLain className="w-full" onClick={() => !disabled && setBuka(true)}>Belum diberi latihan</TombolLain>
        : (
          <div role="group" aria-label="Alasan belum diberi latihan">
            <p className="sd-head">Alasan belum diberi latihan</p>
            <div className="grid grid-cols-2 gap-2">
              {[...ALASAN_TANPA_LATIHAN, 'Lainnya'].map((a) => {
                const on = a === 'Lainnya' ? lain : !lain && nilai === a;
                return (
                  <button key={a} type="button" data-noscale="" disabled={disabled} aria-pressed={on} className="sd-opt"
                    onClick={() => { setBuka(true); setLain(a === 'Lainnya' && !on); onUbah(on || a === 'Lainnya' ? '' : a); }}>
                    {a}
                  </button>
                );
              })}
            </div>
            {lain && (
              <label className="mt-2 block text-sm font-medium">Tulis alasannya
                <input type="text" value={nilai} maxLength={120} disabled={disabled} onChange={(e) => onUbah(e.target.value)} className="sd-input mt-1 font-normal" />
              </label>
            )}
          </div>
        )}
    </div></div>
  );
};

export default TanpaLatihan;
