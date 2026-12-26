import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';
import { cn } from '@/lib/utils';
import { bacaNyeri } from '@/lib/nyeriSoap';
import { GERAK_WAJAH, kunciUkuran, namaUkuran, nilaiSoap, terisiUkuran, ukuranDari } from '@/lib/ukuranUtama';
import { bacaTemuan, masihBermasalah } from '@/lib/temuanSoap';
import { fmtClock } from '@/lib/soapReminder';
import { kabari, kalimatHasil } from '@/lib/kabarPulau';
import { periksaSetelah, statusSetelah, susunSetelah, tagihanSetelah, tensi, tulisSetelah, waktuSetelah } from '@/lib/setelahTerapi';
import { BarisTemuan } from './SesiLanjutan';
import { TombolNyeri } from './TombolNyeri';
import IsianUkuran, { teksAwal } from './IsianUkuran';
import { Wajib } from './PlanDaftar';

/** Isi hasil setelah terapi satu sesi. sesi: { recordId, name, patientId, vitals, setelah } (useTherapistToday). */
export const DialogSetelahTerapi = ({ sesi, onTutup }) => {
  const { toast } = useToast();
  const [soap, setSoap] = useState(null); // null = memuat
  const [nyeri, setNyeri] = useState(null);
  const [utama, setUtama] = useState({}); // ukuran utama selain nyeri: { [kunciUkuran]: nilai }
  const [td, setTd] = useState({ sistolik: '', diastolik: '' });
  const [kini, setKini] = useState({});
  const [semua, setSemua] = useState(false);
  const [simpan, setSimpan] = useState(false);

  useEffect(() => {
    if (!sesi?.recordId) return undefined;
    let batal = false;
    setSoap(null); setSemua(false);
    const ada = sesi.setelah;
    setNyeri(ada?.nyeri ?? null);
    setUtama(Object.fromEntries((Array.isArray(ada?.utama) ? ada.utama : []).map((x) => [kunciUkuran({ ...x, jenis: x.kunci }), x.nilai])));
    setTd({ sistolik: ada?.sistolik ?? '', diastolik: ada?.diastolik ?? '' });
    setKini(Object.fromEntries(bacaTemuan(ada?.temuan).map((t) => [t.key, t])));
    supabase.from('medical_records').select('subjective, objective, plan_data').eq('id', sesi.recordId).maybeSingle().then(({ data, error }) => {
      if (batal) return;
      if (error || !data) { toast({ variant: 'destructive', title: 'SOAP gagal dimuat', description: error?.message }); onTutup(); return; }
      setSoap(data);
    });
    return () => { batal = true; };
  }, [sesi?.recordId]); // eslint-disable-line react-hooks/exhaustive-deps

  const awal = useMemo(() => bacaTemuan(soap?.objective), [soap]);
  const dulu = useMemo(() => Object.fromEntries(awal.map((t) => [t.key, t])), [awal]);
  const ukuran = useMemo(() => ukuranDari(sesi?.diagnosa), [sesi?.diagnosa]), lain = ukuran.filter((u) => u.kunci !== 'nyeri'), nyeriWajib = lain.length < ukuran.length;
  const utamaAwal = useMemo(() => Object.fromEntries(nilaiSoap(ukuran, { ukur: soap?.objective, aktivitas: soap?.plan_data?.aktivitas }).map((x) => [kunciUkuran({ ...x, jenis: x.kunci }), x.nilai])), [ukuran, soap]);
  const nyeriAwal = soap ? bacaNyeri(soap) : null;
  const tdAwal = sesi?.vitals?.systolic && sesi?.vitals?.diastolic ? `${sesi.vitals.systolic}/${sesi.vitals.diastolic}` : '';
  const adaWajah = ukuran.some((u) => u.jenis === 'wajah');
  const periksa = awal.filter((t) => !(adaWajah && GERAK_WAJAH.some((g) => g.re.test(t.label)))); // gerak wajah sudah ditanya di atas
  const dulu4 = periksa.filter(masihBermasalah).slice(0, 4).map((t) => t.key);
  const tampil = periksa.filter((t) => semua || dulu4.includes(t.key) || kini[t.key]);
  // Hasil lama untuk temuan yang sudah tidak ada di SOAP (SOAP direvisi) tetap disimpan.
  const lepas = Object.values(kini).filter((t) => t && !dulu[t.key]);

  const kirim = async () => {
    const salah = periksaSetelah({ ukuran, nilai: utama, nyeri, ...td });
    if (salah) { toast({ variant: 'destructive', title: salah }); return; }
    setSimpan(true);
    const temuan = tulisSetelah([...awal.filter((t) => kini[t.key]).map((t) => ({ kini: kini[t.key], awal: t })), ...lepas.map((t) => ({ kini: t }))]);
    const isiUtama = lain.map((u) => ({ kunci: u.kunci, dx: u.dx, nilai: utama[kunciUkuran(u)] })).filter((x, i) => terisiUkuran(lain[i], x.nilai));
    const { error } = await supabase.rpc('simpan_setelah_terapi', {
      p_record_id: sesi.recordId, p_nyeri: nyeri, p_utama: isiUtama, p_temuan: temuan || null,
      p_sistolik: td.sistolik === '' ? null : Number(td.sistolik), p_diastolik: td.diastolik === '' ? null : Number(td.diastolik),
    });
    setSimpan(false);
    if (error) { toast({ variant: 'destructive', title: 'Hasil setelah terapi gagal disimpan', description: /patient_id/.test(error.message) ? 'Pasien belum terdaftar. Simpan lagi setelah admin mendaftarkannya.' : error.message }); return; }
    const { judul, ikon } = kalimatHasil(susunSetelah({ nyeri, utama: isiUtama }, { nyeri: nyeriAwal, utama: lain.map((u) => ({ kunci: u.kunci, dx: u.dx, nilai: utamaAwal[kunciUkuran(u)] ?? null })) }), sesi.diagnosa);
    if (!kabari({ id: `hasil:${sesi.id}`, nada: 'hijau', ikon, judul, isi: `Hasil setelah terapi ${sesi.name} tersimpan`, sesi: sesi.id, depan: true })) toast({ title: 'Hasil setelah terapi disimpan' });
    window.dispatchEvent(new CustomEvent('medical-record-updated', { detail: { patientId: sesi.patientId } }));
    onTutup();
  };

  return (
    <Dialog open={!!sesi} onOpenChange={(o) => !o && !simpan && onTutup()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto" aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader><DialogTitle>Setelah terapi: {sesi?.name}</DialogTitle></DialogHeader>
        {!soap ? <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-app-accent" /></div> : (
          <div className="space-y-5">
            {lain.map((u) => {
              const k = kunciUkuran(u), mula = utamaAwal[k] ?? null;
              return (
                <section key={k} aria-label={`${namaUkuran(u)} setelah terapi`} className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="text-base font-bold text-slate-900">{u.jenis === 'aktivitas' ? utama[k]?.teks || mula?.teks || u.aktivitas : `${namaUkuran(u)} setelah terapi`} <Wajib /></h3>
                    <span className="shrink-0 text-sm text-slate-600">{teksAwal(u, mula)}</span>
                  </div>
                  <IsianUkuran u={u} nilai={utama[k]} awal={mula} disabled={simpan} onUbah={(n) => setUtama((p) => ({ ...p, [k]: n }))} />
                </section>
              );
            })}

            <section aria-label="Nyeri setelah terapi" className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900">Nyeri setelah terapi {nyeriWajib ? <Wajib /> : '(opsional)'}</h3>
                {nyeriAwal !== null && <span className="shrink-0 text-sm text-slate-600">Awal {nyeriAwal}/10</span>}
              </div>
              <TombolNyeri label="Nyeri setelah terapi" nilai={nyeri} disabled={simpan} onPilih={setNyeri} />
            </section>

            <section aria-label="Tensi setelah terapi" className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-base font-bold text-slate-900">Tensi (opsional)</h3>
                {tdAwal && <span className="shrink-0 text-sm text-slate-600">Awal {tdAwal}</span>}
              </div>
              <div className="flex items-center gap-2">
                {[['sistolik', 'Tensi atas'], ['diastolik', 'Tensi bawah']].map(([k, l], i) => (
                  <React.Fragment key={k}>
                    {i > 0 && <span className="text-lg text-slate-500" aria-hidden="true">/</span>}
                    <Input type="number" inputMode="numeric" min={i ? 20 : 30} max={i ? 200 : 300} aria-label={l} value={td[k]} disabled={simpan}
                      onChange={(e) => setTd((p) => ({ ...p, [k]: e.target.value }))} className="h-11 w-24 text-center text-base font-bold tabular-nums" />
                  </React.Fragment>
                ))}
                <span className="text-sm text-slate-600">mmHg</span>
              </div>
            </section>

            {periksa.length > 0 && (
              <section aria-label="Pemeriksaan lain" className="space-y-3">
                <h3 className="text-base font-bold text-slate-900">Pemeriksaan lain (opsional)</h3>
                {tampil.map((t) => (
                  <BarisTemuan key={t.key} lalu={t} kini={kini[t.key]} kata="Awal" disabled={simpan}
                    onUbah={(baru) => setKini((p) => { const n = { ...p }; if (baru) n[t.key] = baru; else delete n[t.key]; return n; })} />
                ))}
                {(semua || periksa.length > tampil.length) && (
                  <Button type="button" variant="outline" className="h-11 w-full" aria-expanded={semua} onClick={() => setSemua((v) => !v)}>
                    {semua ? 'Ringkas lagi' : `Pemeriksaan lainnya (${periksa.length - tampil.length})`}
                    <ChevronDown className={cn('ml-1.5 h-4 w-4 transition-transform', semua && 'rotate-180')} aria-hidden="true" />
                  </Button>
                )}
              </section>
            )}
          </div>
        )}
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={onTutup} disabled={simpan}>Batal</Button>
          <Button type="button" className="h-11" onClick={kirim} disabled={simpan || !soap}>{simpan ? 'Menyimpan…' : 'Simpan hasil'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const URUT = { isi: 0, nanti: 1, sudah: 2 };

/** Kartu beranda: hasil setelah terapi pasien hari ini. Hanya sesi yang SOAP-nya sudah ditulis. */
const KartuSetelahTerapi = ({ today, className }) => {
  const [buka, setBuka] = useState(null);
  const now = today?.now || Date.now();
  const rows = (today?.sessions || []).map((s) => ({ ...s, st: statusSetelah(s, now) })).filter((s) => s.st)
    .sort((a, b) => URUT[a.st] - URUT[b.st] || waktuSetelah(a) - waktuSetelah(b));
  if (!rows.length) return null;
  const kurang = rows.filter((s) => s.st === 'isi').length;
  return (
    <section aria-label="Setelah terapi" className={cn('rounded-app-lg border border-app-border bg-white p-4', className)}>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-[17px] font-extrabold text-app-ink">Setelah terapi</h3>
        {kurang > 0 ? <Badge variant="warning">{kurang} belum diisi</Badge> : rows.every((s) => s.st === 'sudah') && <Badge variant="success">Lengkap</Badge>}
      </div>
      <ul className="divide-y divide-slate-100">
        {rows.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-semibold text-slate-900">{s.name}</p>
              <p className="text-sm text-slate-600">
                {s.st === 'sudah' ? [...susunSetelah(s.setelah).filter((b) => b.label !== 'Tekanan darah').slice(0, 1).map((b) => `${b.label} ${b.kini.toLowerCase()}`), tensi(s.setelah) && `${tensi(s.setelah)} mmHg`].filter(Boolean).join(', ')
                  : s.st === 'isi' ? `${new Intl.ListFormat('id').format(tagihanSetelah(s, now))} setelah terapi belum diisi` : `Diisi menjelang pukul ${fmtClock(waktuSetelah(s) + 20 * 60000)}`}
              </p>
            </div>
            <Button type="button" variant={s.st === 'isi' ? 'default' : 'outline'} className="h-11 shrink-0" aria-label={`${s.st === 'sudah' ? 'Ubah' : 'Isi'} hasil ${s.name}`} onClick={() => setBuka(s)}>{s.st === 'sudah' ? 'Ubah' : 'Isi hasil'}</Button>
          </li>
        ))}
      </ul>
      <DialogSetelahTerapi sesi={buka} onTutup={() => setBuka(null)} />
    </section>
  );
};

export default KartuSetelahTerapi;
