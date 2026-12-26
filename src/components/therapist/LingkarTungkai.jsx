import React, { useMemo, useState } from 'react';
import { Minus, Plus, Ruler } from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { InfoTip } from '@/components/ui/info-tip';
import IsianAngka from '@/components/therapist/IsianAngka';
import { DIAM, TOMBOL } from '@/components/therapist/TombolNyeri';
import { AMBANG_BEDA_TERAPIS, artiTitik, bacaLingkar, BATAS_LINGKAR, cm, GAMBAR, keadaan, lawan, namaTitik, pengingatLingkar, perubahan, selisih, SISI, TITIK, titikTerakhir, tulisLingkar } from '@/lib/lingkarTungkai';

const BIRU = 'border-app-accent bg-app-accent text-white';
const NADA = { besar: 'border-amber-400 bg-amber-50', kecil: 'border-app-accent/50 bg-app-soft', awas: 'border-rose-600 bg-rose-50' };
const WARNA_ARAH = { baik: 'text-emerald-700', buruk: 'text-rose-700', tetap: 'text-slate-600', netral: 'text-slate-600' };
const SKALA = 1.08; // jarak 5 cm = 54px, cukup untuk satu kotak isian
const tanggal = (v) => { try { return format(new Date(v), 'd MMM', { locale: localeId }); } catch { return ''; } };
const LEBAR_KOTAK = 'w-[clamp(64px,calc((100%-178px)/2),84px)]'; // menyempit di layar kecil supaya tidak menutupi kaki
const angka = (n) => cm(n).replace(' cm', '');
const besar = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const Gambar = ({ kiri }) => (
  <svg viewBox={`0 0 ${GAMBAR.lebar} ${GAMBAR.tinggi}`} width={GAMBAR.lebar * SKALA} height={GAMBAR.tinggi * SKALA} aria-hidden="true" className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2">
    <g transform={kiri ? `translate(${GAMBAR.lebar} 0) scale(-1 1)` : undefined}>
      <image href="/peta-tubuh/tungkai.webp" width={GAMBAR.lebar} height={GAMBAR.tinggi} />
      {TITIK.map((j) => { const [a, b] = GAMBAR.tepi[j], y = GAMBAR.y(j) - 2; return <path key={j} d={`M${a} ${y}Q${(a + b) / 2} ${y + 11} ${b} ${y}`} fill="none" strokeLinecap="round" strokeWidth={j ? 3 : 4.5} className="stroke-app-accent" />; })}
    </g>
    {TITIK.map((j) => { const w = j ? 74 : 86, y = GAMBAR.y(j); return <g key={j}><rect x={88 - w / 2} y={y - 9.5} width={w} height="19" rx="9.5" className="fill-white stroke-app-accent" /><text x="88" y={y + 3.9} textAnchor="middle" fontSize="11" fontWeight="700" className="fill-slate-900">{namaTitik(j)}</text></g>; })}
  </svg>
);

const Kotak = ({ jarak, sisi, nilai, lalu, nada, disabled, onUbah }) => (
  <label className={cn(LEBAR_KOTAK, 'absolute flex h-[50px] -translate-y-1/2 cursor-text flex-col justify-center overflow-hidden rounded-xl border bg-white text-center focus-within:border-app-accent focus-within:ring-2 focus-within:ring-app-accent/20', sisi === 'kanan' ? 'left-0' : 'right-0', nada ? NADA[nada] : 'border-slate-300')} style={{ top: GAMBAR.y(jarak) * SKALA }}>
    <IsianAngka nilai={nilai} {...BATAS_LINGKAR} disabled={disabled} onUbah={onUbah} aria-label={`${namaTitik(jarak)}, kaki ${sisi} (cm)`} className={cn('bg-transparent focus:bg-transparent', lalu == null ? 'h-full' : 'h-7')} />
    {lalu != null && <span className="text-xs leading-none text-slate-600">lalu {angka(lalu)}</span>}
  </label>
);

/**
 * Lingkar tungkai kasus lutut: angka diketik di samping garisnya, semua titik opsional. Tersimpan sebagai baris di Objective.
 * riwayat: SOAP sebelumnya dalam satu rangkaian ([] di kunjungan pertama); dipakai untuk angka "lalu" dan pengingat.
 */
const LingkarTungkai = ({ objective, onObjective, sisi: sisiAwal = null, riwayat = [], userId = null, ingatkan = true, disabled = false }) => {
  const [buka, setBuka] = useState(false);
  const [sisiPilih, setSisiPilih] = useState(null);
  const kini = useMemo(() => bacaLingkar(objective), [objective]);
  const lalu = useMemo(() => titikTerakhir(riwayat), [riwayat]);
  const pengingat = useMemo(() => (ingatkan ? pengingatLingkar(riwayat) : null), [ingatkan, riwayat]);
  const sisiLalu = SISI.filter((s) => lalu[s]);
  const sisi = kini.sisi || sisiPilih || (sisiLalu.length === 2 ? 'keduanya' : sisiLalu[0]) || sisiAwal;
  const dirawat = sisi === 'keduanya' ? SISI : sisi ? [sisi] : [];
  const nilaiLalu = (j, s) => (dirawat.includes(s) ? lalu[s]?.[j]?.nilai : lalu[lawan(s)]?.[j]?.sehat) ?? null;

  // Dibaca lagi dari teks terbaru, supaya dua isian yang berurutan cepat tidak saling menimpa.
  const tulis = (ubah) => onObjective((o) => { const b = bacaLingkar(o); return tulisLingkar(o, ubah({ sisi: b.sisi || sisi, nilai: b.nilai }), lalu); });
  const isi = (j, s) => (n) => tulis((x) => ({ sisi, nilai: { ...x.nilai, [j]: { ...x.nilai[j], [s]: n } } }));
  // Mengosongkan satu-satunya angka tidak boleh menutup gambarnya atau mengganti sisinya saat sedang diketik.
  const isiGambar = (j, s) => (n) => { setBuka(true); setSisiPilih(sisi); isi(j, s)(n); };
  const gantiSisi = (s) => { setSisiPilih(s); if (kini.sisi) tulis((x) => ({ ...x, sisi: s })); };

  const terisi = Object.keys(kini.nilai).length > 0;
  const lengkap = buka || TITIK.some((j) => j && kini.nilai[j]);
  const cepat = !lengkap && dirawat.length > 0 && dirawat.every((s) => lalu[s]?.[0]);
  const tampil = lengkap || (terisi && !cepat);

  const hasil = dirawat.flatMap((s) => TITIK.filter((j) => kini.nilai[j]?.[s] != null).map((j) => {
    const l = lalu[s]?.[j], sehat = dirawat.length > 1 ? null : kini.nilai[j][lawan(s)] ?? l?.sehat ?? null, x = { nilai: kini.nilai[j][s], sehat };
    const beda = selisih(x), lain = !!(userId && l?.oleh && l.oleh !== userId), biasa = perubahan(j, x, l);
    const ubah = lain ? perubahan(j, x, l, AMBANG_BEDA_TERAPIS) : biasa;
    return { kunci: `${s}${j}`, j, beda, keadaan: keadaan(j, beda), ubah, samar: lain && ubah?.arah === 'tetap' && biasa?.arah !== 'tetap', nama: `${namaTitik(j)}${dirawat.length > 1 ? ` ${s}` : ''}` };
  }));
  const rata = hasil.filter((h) => h.keadaan === 'seimbang' && (!h.ubah || h.ubah.arah === 'tetap')), beda = hasil.filter((h) => !rata.includes(h));
  const awas = hasil.filter((h) => h.keadaan === 'awas').sort((a, b) => b.beda - a.beda)[0];
  const nada = (j, s) => { const h = hasil.find((x) => x.kunci === `${s}${j}`); return h && NADA[h.keadaan] ? h.keadaan : null; };

  return (
    <div className="space-y-3">
      {pengingat && !hasil.length && (
        <p role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-slate-800">
          <strong className="font-semibold">{pengingat.jenis === 'belum' ? 'Lingkar lutut belum pernah diukur' : 'Waktunya ukur ulang'}</strong>{pengingat.jenis === 'ulang' && `, terakhir ${pengingat.hari} hari lalu`}
        </p>
      )}

      {cepat && dirawat.map((s) => {
        const l = lalu[s][0], v = kini.nilai[0]?.[s] ?? null, nama = `Tengah patella ${s}`;
        const langkah = (d) => isi(0, s)(v == null ? l.nilai : Math.min(BATAS_LINGKAR.maks, Math.max(BATAS_LINGKAR.min, Math.round((v + d) * 10) / 10)));
        return (
          <div key={s} className="grid grid-cols-[minmax(0,1fr)_152px] items-center gap-x-3">
            <div className="min-w-0">
              <div className="font-semibold leading-snug text-slate-900">{nama}</div>
              <div className="text-sm text-slate-600">Lalu {cm(l.nilai)}, {tanggal(l.tanggal)}{l.sehat != null && dirawat.length < 2 ? ` · sehat ${cm(l.sehat)}` : ''}</div>
            </div>
            <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] overflow-hidden rounded-xl border border-slate-300">
              <button type="button" disabled={disabled} aria-label={`Kurangi ${nama}`} onClick={() => langkah(-0.5)} className="grid h-11 place-items-center bg-app-soft text-app-accent-hover"><Minus className="h-4 w-4" /></button>
              <IsianAngka nilai={v} {...BATAS_LINGKAR} disabled={disabled} placeholder="–" aria-label={`${nama} hari ini (cm)`} onUbah={isi(0, s)} />
              <button type="button" disabled={disabled} aria-label={`Tambah ${nama}`} onClick={() => langkah(0.5)} className="grid h-11 place-items-center bg-app-soft text-app-accent-hover"><Plus className="h-4 w-4" /></button>
            </div>
          </div>
        );
      })}

      {tampil ? (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-800">Kaki yang dirawat</span>
            <InfoTip label="Cara ukur">
              <ol className="list-decimal space-y-1 pl-4">
                <li>Telentang, lutut lurus, otot rileks. Ukur sebelum latihan.</li>
                <li>Tandai tengah patella, lalu tiap 5 cm ke atas dan ke bawah.</li>
                <li>Pita mendatar, menempel tanpa menekan.</li>
                <li>Kaki sehat dulu. Baca dua kali, pakai nilai tengahnya.</li>
                <li>Lewati titik yang luka, dibalut, atau tertutup brace.</li>
              </ol>
            </InfoTip>
          </div>
          <div role="group" aria-label="Kaki yang dirawat" className="grid grid-cols-3 gap-1.5">
            {[...SISI, 'keduanya'].map((s) => <button key={s} type="button" disabled={disabled} aria-pressed={sisi === s} onClick={() => gantiSisi(s)} className={cn(TOMBOL, sisi === s ? BIRU : DIAM)}>{besar(s)}</button>)}
          </div>
          {sisi && (
            <div className="mx-auto max-w-[400px]">
              <div className="flex justify-between pb-1 text-center text-sm font-semibold">
                {SISI.map((s) => <span key={s} className={cn(LEBAR_KOTAK, 'leading-tight', dirawat.includes(s) ? 'text-app-accent-hover' : 'text-slate-600')}>{besar(s)}<br />{dirawat.includes(s) ? 'dirawat' : 'sehat'}</span>)}
              </div>
              <div className="relative" style={{ height: GAMBAR.tinggi * SKALA }}>
                <Gambar kiri={sisi === 'kiri'} />
                {TITIK.map((j) => SISI.map((s) => <Kotak key={`${s}${j}`} jarak={j} sisi={s} nilai={kini.nilai[j]?.[s] ?? null} lalu={nilaiLalu(j, s)} nada={nada(j, s)} disabled={disabled} onUbah={isiGambar(j, s)} />))}
              </div>
              <p className="pt-2 text-center text-sm text-slate-600">Dalam cm. Isi titik yang diukur saja.</p>
            </div>
          )}
        </>
      ) : (
        <button type="button" disabled={disabled} onClick={() => setBuka(true)} className={cn(TOMBOL, 'flex w-full items-center justify-center gap-1.5', DIAM, 'text-app-accent-hover')}>
          <Ruler className="h-4 w-4" aria-hidden="true" /> {cepat ? 'Ukur titik lain' : 'Ukur lingkar lutut'}
        </button>
      )}

      {hasil.length > 0 && (
        <ul aria-label="Hasil lingkar" className="space-y-2 border-t border-slate-200 pt-3 text-sm">
          {beda.map((h) => (
            <li key={h.kunci} className="flex items-start justify-between gap-3">
              <span className="min-w-0"><span className="block font-semibold text-slate-900">{h.nama}</span>
                {(dirawat.length < 2) && <span className="block text-slate-600">{artiTitik(h.j, h.beda)}</span>}
                {h.samar && <span className="block text-slate-600">Pengukurnya beda, selisih di bawah 1,7 cm belum dihitung</span>}</span>
              {h.ubah && <span className={cn('shrink-0 text-right font-semibold', WARNA_ARAH[h.ubah.arah])}>{h.ubah.teks}</span>}
            </li>
          ))}
          {rata.length > 0 && <li><span className="block font-semibold text-slate-900">{rata.length === TITIK.length ? 'Semua titik' : rata.map((h) => h.nama).join(', ')}</span><span className="text-slate-600">Seimbang dengan kaki sehat</span></li>}
        </ul>
      )}
      {awas && (
        <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
          <strong className="block font-semibold">Betis lebih besar {cm(awas.beda)}</strong>
          Periksa nyeri, hangat, dan merah di betis. Bila curiga DVT, hentikan terapi dan rujuk.
        </div>
      )}
    </div>
  );
};

export default LingkarTungkai;
