import React from 'react';
import { Baby, Banknote, Layers, Stethoscope, Users } from 'lucide-react';
import FinanceTile from '@/components/owner/finance/FinanceTile';
import { rupiah } from '@/utils/jasaFisio/hitung';
import { BarisTotal, InputRp, IsianPdf, Sel, Tabel } from './ui';
import { bulanLabel, geserBulan } from './bulan';

const persen = (r) => `${(r * 100).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
const jumlah = (d, k) => rupiah(d.reduce((s, x) => s + x[k], 0));

const TabHitungan = ({ h, bulan, isi, pdf, kira, onIsi }) => {
  const isian = (kunci, label) => <IsianPdf kunci={kunci} isi={isi} pdf={pdf} kira={kira} onChange={onIsi} label={label} />;
  const kunciSwasta = { bpjs: 'swasta.bpjs', ranap: 'swasta.ranap' };
  return (
    <div className="space-y-4">
      <FinanceTile icon={Banknote} tone="sky" title="1. Total masuk">
        <Tabel kolom={['Sumber', 'Sebelum PPh (laporan)', 'Setelah PPh (rekening)', 'Rasio']}>
          {h.masuk.map((s) => (
            <tr key={s.id}>
              <Sel kiri>{s.label}<span className="block text-xs text-app-muted">{bulanLabel(geserBulan(bulan, -s.jeda))}</span></Sel>
              <Sel>{s.id === 'cob' ? <span className="text-slate-500">{rupiah(s.sebelum)}</span> : isian(`sebelum.${s.id}`, `${s.label} sebelum PPh`)}</Sel>
              <Sel><InputRp aria-label={`${s.label} setelah PPh`} value={isi[`setelah.${s.id}`] ?? null} onChange={(v) => onIsi(`setelah.${s.id}`, v)} /></Sel>
              <Sel>{persen(s.rasio)}</Sel>
            </tr>
          ))}
          <BarisTotal><Sel kiri tebal>Total</Sel><Sel tebal>{rupiah(h.totalSebelum)}</Sel><Sel tebal>{rupiah(h.totalMasuk)}</Sel><Sel tebal>{persen(h.totalSebelum ? h.totalMasuk / h.totalSebelum : 0)}</Sel></BarisTotal>
        </Tabel>
      </FinanceTile>

      <FinanceTile icon={Stethoscope} tone="acc" title="2. Tindakan saja, tanpa konsul dan visite">
        <Tabel kolom={['Sumber', 'Sebelum PPh', 'Setelah PPh', 'Pajak', 'Setelah pajak', 'Konsul + visite']}>
          {h.tindakan.map((t) => (
            <tr key={t.id}>
              <Sel kiri>{t.label}</Sel><Sel>{isian(`tindakan.${t.id}`, `Tindakan ${t.label}`)}</Sel>
              <Sel>{rupiah(t.setelah)}</Sel><Sel>{rupiah(t.pajak)}</Sel><Sel>{rupiah(t.bersih)}</Sel><Sel>{rupiah(t.konsul)}</Sel>
            </tr>
          ))}
          <BarisTotal><Sel kiri tebal>Total</Sel>{['sebelum', 'setelah', 'pajak', 'bersih', 'konsul'].map((k) => <Sel key={k} tebal>{jumlah(h.tindakan, k)}</Sel>)}</BarisTotal>
        </Tabel>
      </FinanceTile>

      <FinanceTile icon={Users} tone="ind" title="3. Swasta dan ranap">
        <Tabel kolom={['Sumber', 'Sebelum PPh', 'Setelah PPh', 'Setelah pajak', 'Terapis 50%', 'Dokter 50%']}>
          {h.swasta.map((s) => (
            <tr key={s.id}>
              <Sel kiri>{s.label}</Sel>
              <Sel>{kunciSwasta[s.id] ? isian(kunciSwasta[s.id], s.label) : rupiah(s.sebelum)}</Sel>
              <Sel>{rupiah(s.setelah)}</Sel><Sel>{rupiah(s.bersih)}</Sel><Sel>{rupiah(s.terapis)}</Sel><Sel>{rupiah(s.dokter)}</Sel>
            </tr>
          ))}
          <BarisTotal><Sel kiri tebal>Total</Sel>{['sebelum', 'setelah', 'bersih', 'terapis', 'dokter'].map((k) => <Sel key={k} tebal>{jumlah(h.swasta, k)}</Sel>)}</BarisTotal>
        </Tabel>
      </FinanceTile>

      <FinanceTile icon={Baby} tone="vio" title="4. Tumbuh kembang">
        <Tabel kolom={['Sumber', 'Sebelum PPh', 'Setelah PPh', 'Setelah pajak', 'Dokter', 'Tumbang', 'Fisio']}>
          {h.tumbang.map((t) => (
            <tr key={t.id}>
              <Sel kiri>{t.label}</Sel><Sel>{isian(`tumbang.${t.id}`, t.label)}</Sel>
              <Sel>{rupiah(t.setelah)}</Sel><Sel>{rupiah(t.bersih)}</Sel><Sel>{rupiah(t.dokter)}</Sel><Sel>{rupiah(t.tumbang)}</Sel><Sel>{rupiah(t.fisio)}</Sel>
            </tr>
          ))}
          <BarisTotal><Sel kiri tebal>Total</Sel>{['sebelum', 'setelah', 'bersih', 'dokter', 'tumbang', 'fisio'].map((k) => <Sel key={k} tebal>{jumlah(h.tumbang, k)}</Sel>)}</BarisTotal>
        </Tabel>
      </FinanceTile>

      <FinanceTile icon={Layers} tone="warn" title="5. Pool fisioterapi, semua setelah pajak">
        <Tabel kolom={['Sumber', 'Tindakan', 'Swasta', 'Ranap', 'Tumbang', 'Pool']}>
          {h.poolRinci.map((p) => (
            <tr key={p.label}>
              <Sel kiri>{p.label}</Sel><Sel>{rupiah(p.tindakan)}</Sel><Sel>{rupiah(-p.swasta)}</Sel><Sel>{rupiah(-p.ranap)}</Sel><Sel>{rupiah(-p.tumbang)}</Sel><Sel tebal>{rupiah(p.pool)}</Sel>
            </tr>
          ))}
          <BarisTotal><Sel kiri tebal>Total</Sel><Sel tebal>{jumlah(h.poolRinci, 'tindakan')}</Sel>{['swasta', 'ranap', 'tumbang'].map((k) => <Sel key={k} tebal>{rupiah(-h.poolRinci.reduce((s, x) => s + x[k], 0))}</Sel>)}<Sel tebal>{rupiah(h.pool)}</Sel></BarisTotal>
        </Tabel>
      </FinanceTile>
    </div>
  );
};

export default TabHitungan;
