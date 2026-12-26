import React from 'react';
import { bacaSkala, bacaWajah, GERAK_WAJAH, kunciUkuran, namaUkuran, tulisSkala, tulisWajah } from '@/lib/ukuranUtama';
import IsianUkuran, { teksAwal } from './IsianUkuran';
import { Wajib } from './PlanDaftar';

export const idUkuran = (u) => `ukuran-${u.jenis}`;

/**
 * Isian ukuran utama hari ini di SOAP: skala selain nyeri dan gerak wajah, tersimpan di Objective.
 * Aktivitas diisi di KartuAktivitas. lalu: (u) => { nilai, sesudah } dari sesi sebelumnya, atau null.
 */
const KartuUkuran = ({ ukuran, objective, onObjective, lalu, disabled, tandai = false }) => ukuran.filter((u) => u.jenis !== 'aktivitas').map((u) => {
  const nilai = u.jenis === 'skala' ? bacaSkala(objective, u.kunci) : bacaWajah(objective), dulu = lalu?.(u) || null;
  const kosong = u.jenis === 'skala' ? nilai === null : !GERAK_WAJAH.every((g) => nilai?.[g.key] != null);
  const ubah = (n) => onObjective((o) => (u.jenis === 'skala' ? tulisSkala(o, u.kunci, n)
    : GERAK_WAJAH.reduce((t, g) => ((n?.[g.key] ?? null) === (nilai?.[g.key] ?? null) ? t : tulisWajah(t, g.key, n?.[g.key] ?? null)), o)));
  return (
    <section key={kunciUkuran(u)} id={idUkuran(u)} aria-label={namaUkuran(u)} className="scroll-mt-20 space-y-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-bold text-slate-900">{namaUkuran(u)} sekarang <Wajib /></h3>
        {dulu && <span className="shrink-0 text-sm text-slate-600">{teksAwal(u, dulu.nilai, 'Lalu')}{dulu.sesudah && u.jenis === 'skala' ? ' (setelah terapi)' : ''}</span>}
      </div>
      <IsianUkuran u={u} nilai={nilai} awal={dulu?.nilai} kata="Lalu" disabled={disabled} onUbah={ubah} />
      {tandai && kosong && <p role="alert" className="text-sm font-semibold text-rose-700">{u.jenis === 'wajah' ? 'Lengkapi kelima gerakan' : 'Pilih angkanya'}</p>}
    </section>
  );
});

export default KartuUkuran;
