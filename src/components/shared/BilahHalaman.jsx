import React, { useState } from 'react';
import { Search, SlidersHorizontal, MoreHorizontal, Plus, X, Check } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';

// Satu susunan untuk semua halaman, tepat di bawah sampul:
//   tab (bila ada)
//   kiri: cari / tanggal -> saring -> menu lain -> tombol utama (selalu paling kanan)
//   baris saringan yang sedang aktif (hanya muncul bila ada)
const Bulat = React.forwardRef(({ label, tanda, className, children, ...p }, ref) => (
  <button ref={ref} type="button" aria-label={label} title={label} className={cn('kb-b', className)} {...p}>
    {children}{tanda ? <i className="kb-t" aria-hidden="true" /> : null}
  </button>
));
Bulat.displayName = 'Bulat';

const BilahHalaman = ({ tab, cari, isi, saring = [], aksi = [], utama, info, className }) => {
  const [bukaMenu, setBukaMenu] = useState(false);
  const lain = aksi.filter(Boolean);
  const aktif = saring.filter((s) => s.nilai !== s.awal);
  const nama = (s) => s.pilihan.find((o) => o.nilai === s.nilai)?.label;
  const alat = cari || isi || saring.length || utama;
  const menu = lain.length > 0 && (
    <Popover open={bukaMenu} onOpenChange={setBukaMenu}>
      <PopoverTrigger asChild><Bulat label="Menu lain"><MoreHorizontal /></Bulat></PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} className="kb-menu w-60 p-1.5" role="menu">
        {lain.map(({ label, ikon: Ikon, saklar, onClick, disabled }) => (
          <button key={label} type="button" role={saklar === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={saklar} disabled={disabled}
            onClick={() => { if (saklar === undefined) setBukaMenu(false); onClick(); }}>
            <Ikon /><span>{label}</span>{saklar !== undefined && <em data-on={saklar} />}
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
  return (
    <div data-kbilah="" className={className}>
      {tab && (
        <div className="kb-r">
          <div data-kseg="full" className="flex min-w-0 flex-1 rounded-2xl bg-white p-1">
            {tab.pilihan.map(({ nilai, label, ikon: Ikon }) => (
              <button key={nilai} type="button" aria-pressed={tab.nilai === nilai} onClick={() => tab.onUbah(nilai)}>{Ikon && <Ikon />}<span>{label}</span></button>
            ))}
          </div>
          {!alat && menu}
        </div>
      )}
      {alat ? (
        <div className="kb-r">
          {cari && (
            <label className="kb-cari"><Search aria-hidden="true" />
              <input type="search" aria-label={cari.label} placeholder={cari.label} value={cari.nilai} onChange={(e) => cari.onUbah(e.target.value)} />
              {cari.nilai && <button type="button" aria-label="Hapus pencarian" onClick={() => cari.onUbah('')}><X /></button>}
            </label>
          )}
          {isi}
          {saring.length > 0 && (
            <Popover>
              <PopoverTrigger asChild><Bulat label="Saring" tanda={aktif.length > 0}><SlidersHorizontal /></Bulat></PopoverTrigger>
              <PopoverContent align="end" sideOffset={8} className="kb-menu w-60 p-1.5">
                {saring.map((s) => (
                  <div key={s.label} role="radiogroup" aria-label={s.label}>
                    <b>{s.label}</b>
                    {s.pilihan.map((o) => (
                      <button key={o.nilai} type="button" role="radio" aria-checked={s.nilai === o.nilai} onClick={() => s.onUbah(o.nilai)}>
                        <span>{o.label}</span>{o.jumlah !== undefined && <small>{o.jumlah}</small>}<Check className={s.nilai === o.nilai ? '' : 'invisible'} />
                      </button>
                    ))}
                  </div>
                ))}
              </PopoverContent>
            </Popover>
          )}
          {menu}
          {utama && <button type="button" className="kb-u" aria-label={utama.label} onClick={utama.onClick}><Plus /><span>{utama.label}</span></button>}
        </div>
      ) : null}
      {(aktif.length > 0 || info) && (
        <div className="kb-a">
          {info}
          {aktif.map((s) => <button key={s.label} type="button" aria-label={`Hapus saringan ${nama(s)}`} onClick={() => s.onUbah(s.awal)}>{nama(s)}<X /></button>)}
        </div>
      )}
    </div>
  );
};

export default BilahHalaman;
