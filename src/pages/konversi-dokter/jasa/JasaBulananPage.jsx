import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarDays, CheckCircle2, CloudOff, FileSpreadsheet, Loader2 } from 'lucide-react';
import MonthYearSelect from '@/components/MonthYearSelect';
import SegControl from '@/components/owner/finance/SegControl';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { cn } from '@/lib/utils';
import { JENIS, JENIS_SWASTA, bacaPdfJasa, ringkasPdf } from '@/utils/jasaFisio/pdf';
import { bacaDaftarTerapis, cocokkan, hitungPerTerapis, pecahTindakan, unitDariDaftar } from '@/utils/jasaFisio/terapis';
import { angkaDariPdf, angkaDipakai, hitungJasa, perkirakan, rupiah } from '@/utils/jasaFisio/hitung';
import { muatAcuan, muatBulan, simpanBulan } from '@/utils/jasaFisio/api';
import { unduhPerTerapis } from '@/utils/jasaFisio/excel';
import { bulanIni, bulanLabel, geserBulan } from './bulan';
import TabBerkas from './TabBerkas';
import TanpaPdf from './TanpaPdf';
import DialogSpreadsheet from './DialogSpreadsheet';
import TabHitungan from './TabHitungan';
import TabPembagian from './TabPembagian';
import TabTerapis from './TabTerapis';
import DialogPenyesuaian from './DialogPenyesuaian';

const TAB = [
  { value: 'berkas', label: 'Berkas' },
  { value: 'hitungan', label: 'Hitungan' },
  { value: 'pembagian', label: 'Pembagian' },
  { value: 'terapis', label: 'Terapis swasta' },
];

const tanpaKunci = (obj, kunci) => Object.fromEntries(Object.entries(obj || {}).filter(([k]) => k !== kunci));

const JasaBulananPage = () => {
  const { user } = useAuth();
  const { toast } = useToast();
  const [bulan, setBulan] = useState(bulanIni);
  const [tab, setTab] = useState('berkas');
  const [data, setData] = useState(null);
  const [baris, setBaris] = useState({});
  const [galat, setGalat] = useState('');
  const [status, setStatus] = useState('');
  const [sibuk, setSibuk] = useState('');
  const [gagal, setGagal] = useState([]);
  // PDF yang bulan pelayanannya bukan untuk bulan cair yang dipilih, menunggu keputusan.
  const [tertahan, setTertahan] = useState([]);
  const setelahMuat = useRef(null);
  const [penyesuaian, setPenyesuaian] = useState(false);
  const [acuan, setAcuan] = useState(null);
  const [spreadsheet, setSpreadsheet] = useState(false);

  // Kembali dari persetujuan Google (edge function jasa-spreadsheet).
  useEffect(() => {
    const hasil = new URLSearchParams(window.location.search).get('google');
    if (!hasil) return;
    window.history.replaceState(null, '', window.location.pathname);
    if (hasil === 'tersambung') { toast({ title: 'Akun Google tersambung' }); setSpreadsheet(true); return; }
    toast({
      variant: 'destructive', title: 'Akun Google belum tersambung',
      description: { izin: 'Izin Google Spreadsheet belum dicentang. Ulangi dan centang izinnya.', batal: 'Persetujuan dibatalkan.', kedaluwarsa: 'Waktunya habis, ulangi lagi.' }[hasil] || 'Ulangi sekali lagi.',
    });
  }, [toast]);

  // ── Muat dan simpan otomatis ──
  const kini = useRef({ data: null, baris: {} });
  const antrean = useRef(null);
  const jam = useRef(null);
  const mentah = useRef({});

  const simpan = useCallback(async () => {
    clearTimeout(jam.current);
    const a = antrean.current;
    if (!a) return true;
    antrean.current = null;
    setStatus('menyimpan');
    try {
      await simpanBulan(user.id, a.bulan, a.isi);
      setStatus(antrean.current ? 'menyimpan' : 'tersimpan');
      return true;
    } catch (e) {
      // Yang belum tersimpan digabung lagi, isian yang lebih baru tetap menang.
      antrean.current = { bulan: a.bulan, isi: { ...a.isi, ...(antrean.current?.isi || {}) } };
      setStatus('gagal');
      return false;
    }
  }, [user?.id]);

  const jadwalkan = useCallback((isi) => {
    antrean.current = { bulan, isi: { ...(antrean.current?.isi || {}), ...isi } };
    setStatus('menyimpan');
    clearTimeout(jam.current);
    jam.current = setTimeout(simpan, 700);
  }, [bulan, simpan]);

  const ubahData = useCallback((isi) => {
    kini.current.data = { ...kini.current.data, ...isi };
    setData(kini.current.data);
    jadwalkan({ data: kini.current.data });
  }, [jadwalkan]);

  const ubahBaris = useCallback((isi) => {
    kini.current.baris = { ...kini.current.baris, ...isi };
    setBaris(kini.current.baris);
    jadwalkan({ data: kini.current.data, baris: kini.current.baris });
  }, [jadwalkan]);

  const muat = useCallback(async () => {
    if (!user?.id) return undefined;
    setData(null); setGalat(''); setStatus(''); setGagal([]); setTertahan([]);
    mentah.current = {};
    try {
      const [hasil, a] = await Promise.all([muatBulan(user.id, bulan), muatAcuan(user.id, bulan)]);
      return { ...hasil, acuan: a, bulan };
    } catch (e) {
      return { galat: e.message || 'Tidak bisa memuat data.' };
    }
  }, [user?.id, bulan]);

  const terapkan = useCallback((hasil) => {
    if (!hasil) return;
    if (hasil.galat) { setGalat(hasil.galat); return; }
    kini.current = { bulan: hasil.bulan, data: hasil.data, baris: hasil.baris };
    setData(hasil.data); setBaris(hasil.baris); setAcuan(hasil.acuan);
  }, []);

  useEffect(() => {
    let aktif = true;
    muat().then((x) => { if (aktif) terapkan(x); });
    return () => { aktif = false; };
  }, [muat, terapkan]);

  useEffect(() => {
    const tahan = (e) => { if (antrean.current) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', tahan);
    return () => { window.removeEventListener('beforeunload', tahan); simpan(); };
  }, [simpan]);

  const gantiBulan = async (b) => {
    if (b === bulan || sibuk) return false;
    if (!(await simpan())) {
      toast({ variant: 'destructive', title: 'Belum tersimpan', description: 'Periksa koneksi dulu, baru pindah bulan.' });
      return false;
    }
    setBulan(b);
    return true;
  };

  // ── Berkas ──
  const pasangPdf = (jenis, h) => {
    const lama = kini.current.data.berkas[jenis];
    mentah.current[jenis] = h;
    const b = {
      nama: h.namaFile, yakin: h.yakin, tercetak: h.tercetak, terbaca: h.terbaca,
      bulan: h.periode ? `${h.periode.awal.slice(6)}-${h.periode.awal.slice(3, 5)}` : null,
      ringkas: ringkasPdf(jenis, h.rows, h.tercetak),
    };
    ubahData({ berkas: { ...kini.current.data.berkas, [jenis]: b } });
    const br = kini.current.baris;
    const bedaIsi = !lama || lama.tercetak !== b.tercetak || lama.ringkas.baris !== b.ringkas.baris;
    const manual = bedaIsi ? Object.fromEntries(Object.entries(br.manual || {}).filter(([id]) => !id.startsWith(`${jenis}-`))) : br.manual;
    if (JENIS_SWASTA.includes(jenis)) {
      ubahBaris({ manual, unit: { ...br.unit, [jenis]: pecahTindakan(h.rows, jenis) } });
    } else if (jenis !== 'bpjsPagi') {
      const inap = pecahTindakan(h.rows.filter((r) => r.inap), jenis).map((u) => ({ ...u, sumber: 'ranap', asal: jenis }));
      ubahBaris({ manual, inap: { ...br.inap, [jenis]: inap } });
    }
  };

  // Setelah pindah bulan cair, PDF yang tadi ditahan langsung dimasukkan di bulan itu.
  useEffect(() => {
    // kini.bulan memastikan data yang tampil sudah milik bulan tujuan, bukan sisa bulan lama.
    if (!data || setelahMuat.current?.bulan !== bulan || kini.current.bulan !== bulan) return;
    const { pdf: daftar } = setelahMuat.current;
    setelahMuat.current = null;
    daftar.forEach((h) => pasangPdf(h.jenis, h));
    toast({ title: `${daftar.length} PDF masuk ke ${bulanLabel(bulan)}` });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, bulan]);

  const pindahkanTertahan = async (cair) => {
    setelahMuat.current = { bulan: cair, pdf: tertahan.filter((t) => t.cair === cair).map((t) => t.h) };
    if (!(await gantiBulan(cair))) setelahMuat.current = null;
  };
  const pakaiTertahan = (i) => {
    pasangPdf(tertahan[i].h.jenis, tertahan[i].h);
    setTertahan(tertahan.filter((_, x) => x !== i));
  };

  const hapusPdf = (jenis) => {
    delete mentah.current[jenis];
    ubahData({ berkas: tanpaKunci(kini.current.data.berkas, jenis) });
    const br = kini.current.baris;
    ubahBaris({ unit: tanpaKunci(br.unit, jenis), inap: tanpaKunci(br.inap, jenis) });
  };

  const gantiJenis = (dari, ke) => {
    const h = mentah.current[dari];
    if (dari === ke) return;
    if (!h) { toast({ title: 'Masukkan PDF-nya sekali lagi', description: 'Jenis hanya bisa diganti tepat setelah PDF dimasukkan.' }); return; }
    const tukar = mentah.current[ke];
    hapusPdf(dari);
    if (tukar) pasangPdf(dari, { ...tukar, yakin: true });
    pasangPdf(ke, { ...h, yakin: true });
  };

  // `slot`: berkas pengganti untuk satu kotak tertentu.
  const unggah = async (files, slot = null) => {
    const salah = [];
    const tahan = [];
    const masuk = {};
    setGagal([]);
    for (const f of files) {
      setSibuk(f.name);
      // Beri kesempatan layar menggambar nama berkas sebelum PDF besar dibaca.
      await new Promise((r) => { setTimeout(r, 30); });
      try {
        if (/\.pdf$/i.test(f.name)) {
          const h = await bacaPdfJasa(f);
          if (slot && slot !== h.jenis) {
            const penjamin = (j) => j.replace(/Pagi$|Swasta$/, '');
            if (penjamin(slot) !== penjamin(h.jenis) || h.jenis.startsWith('bpjs')) throw new Error(`ini ${JENIS[h.jenis].label}, bukan ${JENIS[slot].label}. Berkas lama tidak diganti.`);
            h.jenis = slot; h.yakin = true;
          }
          if (masuk[h.jenis]) throw new Error(`jenisnya sama dengan ${masuk[h.jenis]}, jadi tidak dipakai. Masukkan terpisah kalau ini yang benar.`);
          masuk[h.jenis] = f.name;
          const cair = h.periode && geserBulan(`${h.periode.awal.slice(6)}-${h.periode.awal.slice(3, 5)}`, JENIS[h.jenis].jeda);
          if (cair && cair !== bulan) tahan.push({ h, cair });
          else pasangPdf(h.jenis, h);
        } else {
          if (slot) throw new Error('kotak ini untuk PDF.');
          const { daftar, terapis } = bacaDaftarTerapis(await f.arrayBuffer(), kini.current.data.terapis);
          if (!Object.keys(daftar).length) throw new Error('kolom registrasi dan tindakan tidak ditemukan.');
          ubahData({ terapis });
          const br = kini.current.baris;
          ubahBaris({
            daftar: { ...br.daftar, ...daftar },
            daftarNama: { ...br.daftarNama, ...Object.fromEntries(Object.keys(daftar).map((k) => [k, f.name])) },
          });
        }
      } catch (e) {
        salah.push({ nama: f.name, pesan: e.message || 'tidak bisa dibaca.' });
      }
    }
    setSibuk('');
    setGagal(salah);
    setTertahan((t) => [...t.filter((x) => !tahan.some((y) => y.h.jenis === x.h.jenis)), ...tahan]);
    const ok = files.length - salah.length - tahan.length;
    if (ok) toast({ title: `${ok} berkas terbaca` });
  };

  // ── Hitungan ──
  const tanpaPdf = !!data?.tanpaPdf;
  const cocok = useMemo(() => {
    const manual = baris.manual || {};
    const daftar = baris.daftar || {};
    const beriNama = (rows) => rows.map((r) => (manual[r.id] ? { ...r, oleh: manual[r.id], cocok: 'manual' } : r));
    let rows = [];
    const belumCair = [];
    JENIS_SWASTA.forEach((j) => {
      const c = cocokkan(baris.unit?.[j] || [], (baris.unit?.[j] && daftar[j]) || []);
      rows = rows.concat(beriNama(c.rows));
      belumCair.push(...c.belumCair.map((b) => ({ ...b, sumber: j })));
    });
    const inap = Object.values(baris.inap || {}).flat();
    let ranap = null;
    if (inap.length && daftar.ranap?.length) {
      const reg = new Set(daftar.ranap.map((d) => d.reg));
      const c = cocokkan(inap.filter((u) => reg.has(u.reg)), daftar.ranap, { ketat: true });
      const kena = c.rows.filter((r) => r.cocok);
      ranap = kena.reduce((s, r) => s + r.hak, 0);
      rows = rows.concat(beriNama(kena));
      belumCair.push(...c.belumCair.map((b) => ({ ...b, sumber: 'ranap' })));
    }
    return { rows, belumCair, ranap };
  }, [baris]);

  const pdf = useMemo(() => angkaDariPdf(data?.berkas, cocok.ranap), [data?.berkas, cocok.ranap]);
  // Tanpa PDF: ranap dihitung dari tarif di daftar terapis, sisanya dari porsi bulan acuan.
  const ranapKira = useMemo(
    () => (tanpaPdf && baris.daftar?.ranap?.length ? unitDariDaftar(baris.daftar.ranap, 'ranap') : []),
    [tanpaPdf, baris.daftar]
  );
  const taksiran = useMemo(() => (tanpaPdf ? perkirakan({
    isi: data.isi, pdf, acuan, pasienTumbang: data.pasienTumbang,
    ranap: ranapKira.length ? ranapKira.reduce((s, r) => s + r.hak, 0) : null,
  }) : []), [tanpaPdf, data?.isi, data?.pasienTumbang, pdf, acuan, ranapKira]);
  const kira = useMemo(() => Object.fromEntries(taksiran.map((t) => [t.kunci, t.nilai])), [taksiran]);
  const h = useMemo(() => {
    if (!data) return null;
    const otomatis = { ...pdf };
    Object.entries(kira).forEach(([k, v]) => { otomatis[k] = v; });
    return hitungJasa({ ...data, pdf: otomatis });
  }, [data, pdf, kira]);
  const semuaBaris = useMemo(() => {
    if (!tanpaPdf || !h) return cocok.rows;
    const nilai = { bpjsSwasta: h.swasta[0].sebelum, asuransiSwasta: h.swasta[1].sebelum, tunaiSwasta: h.swasta[2].sebelum };
    const kiraan = JENIS_SWASTA.filter((j) => !baris.unit?.[j] && baris.daftar?.[j]?.length)
      .flatMap((j) => unitDariDaftar(baris.daftar[j], j, nilai[j]));
    if (cocok.ranap === null) kiraan.push(...ranapKira);
    return cocok.rows.concat(kiraan.map((r) => (baris.manual?.[r.id] ? { ...r, oleh: baris.manual[r.id] } : r)));
  }, [tanpaPdf, h, cocok, baris, ranapKira]);
  const swasta = useMemo(() => {
    if (!h) return { rows: [], per: [] };
    const rasio = { ...h.rasio, bpjsSwasta: h.rasio.bpjs };
    const { pajak } = data.aturan;
    return {
      rows: semuaBaris.map((r) => ({ ...r, nilai: (r.hak * (rasio[r.asal || r.sumber] || 0) * (1 - pajak)) / 2 })),
      per: hitungPerTerapis(semuaBaris, rasio, { pajak }),
    };
  }, [h, semuaBaris, data?.aturan]);

  const dipakaiKira = taksiran.filter((t) => t.nilai !== null && (data.isi[t.kunci] ?? null) === null);
  const kosong = h && h.totalMasuk === 0;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-60">
          <h1 className="text-xl font-bold tracking-tight text-app-ink sm:text-2xl">Jasa fisioterapi</h1>
          <p className="flex min-h-[20px] items-center gap-1.5 text-sm text-app-muted" role="status">
            {status === 'menyimpan' && <><Loader2 className="h-3.5 w-3.5 animate-spin" />Menyimpan</>}
            {status === 'tersimpan' && <><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />Tersimpan</>}
            {status === 'gagal' && <><CloudOff className="h-3.5 w-3.5 text-rose-600" />Belum tersimpan <button type="button" className="font-semibold text-app-accent underline" onClick={simpan}>Coba lagi</button></>}
            {!status && 'Dibayar bulan yang dipilih'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-app-muted" />
          <MonthYearSelect value={bulan} onChange={gantiBulan} className="w-40 sm:w-44" />
          <Button variant="outline" size="sm" disabled={!data || kosong} onClick={() => setSpreadsheet(true)}><FileSpreadsheet className="mr-1.5 h-4 w-4" />Spreadsheet</Button>
        </div>
      </header>

      {galat && (
        <div className="rounded-app border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <p className="font-semibold">Data {bulanLabel(bulan)} tidak bisa dimuat.</p>
          <p className="mt-1 break-words">{galat}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => muat().then(terapkan)}>Coba lagi</Button>
        </div>
      )}
      {!data && !galat && <div className="flex justify-center py-24"><Loader2 className="h-7 w-7 animate-spin text-app-accent" /></div>}

      {data && h && (
        <>
          <section className="rounded-[22px] border border-slate-100 bg-white p-4 shadow-sm md:p-5">
            <div className={cn('mb-4 flex items-center gap-2 text-sm font-semibold', kosong ? 'text-app-muted' : h.klop ? 'text-emerald-700' : 'text-rose-700')}>
              {kosong ? 'Isi uang masuk rekening di Hitungan, hasilnya langsung muncul.' : h.klop
                ? <><CheckCircle2 className="h-4 w-4 shrink-0" />Klop, semua pembagian sama dengan total masuk</>
                : <><AlertTriangle className="h-4 w-4 shrink-0" />Belum klop, selisih {rupiah(h.selisih)}</>}
            </div>
            {dipakaiKira.length > 0 && !kosong && (
              <p className="-mt-2 mb-4 text-sm text-amber-800">Masih memakai perkiraan: {dipakaiKira.map((t) => t.label).join(', ')}.</p>
            )}
            <dl className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-3 xl:grid-cols-6">
              {[['Total masuk', h.totalMasuk], ['Fisioterapi di-TF', h.totalTf], ['Dokter', h.dokter], ['Terapis swasta dan ranap', h.terapisSwasta], ['Terapis tumbang', h.terapisTumbang], ['Sisa tabungan pajak', h.tabunganSisa]].map(([l, v]) => (
                <div key={l} className="min-w-0">
                  <dt className="text-xs text-app-muted">{l}</dt>
                  <dd className="mt-0.5 text-[15px] font-bold tabular-nums text-app-ink sm:text-lg xl:text-base">{rupiah(kosong ? 0 : v)}</dd>
                </div>
              ))}
            </dl>
          </section>

          <SegControl items={TAB} value={tab} onChange={setTab} />

          {tab === 'berkas' && (
            <SegControl
              value={tanpaPdf ? 'tanpa' : 'pdf'} onChange={(v) => ubahData({ tanpaPdf: v === 'tanpa' })}
              items={[{ value: 'pdf', label: 'Ada PDF per pasien' }, { value: 'tanpa', label: 'Tanpa PDF per pasien' }]}
            />
          )}
          {tab === 'berkas' && tanpaPdf && (
            <TanpaPdf
              h={h} bulan={bulan} data={data} pdf={pdf} taksiran={taksiran} acuan={acuan} onData={ubahData}
              onIsi={(k, v) => ubahData({ isi: v === null ? tanpaKunci(data.isi, k) : { ...data.isi, [k]: v } })}
            />
          )}
          {tab === 'berkas' && (
            <TabBerkas
              tanpaPdf={tanpaPdf}
              bulan={bulan} onBulan={gantiBulan} berkas={data.berkas} daftarTerapis={baris.daftar} daftarNama={baris.daftarNama} sibuk={sibuk} gagal={gagal}
              tertahan={tertahan} onPindah={pindahkanTertahan} onPakai={pakaiTertahan} onBuang={(i) => setTertahan(tertahan.filter((_, x) => x !== i))}
              bisaGantiJenis={(j) => !!mentah.current[j]}
              onUnggah={unggah} onHapus={hapusPdf} onGantiJenis={gantiJenis} onHapusDaftar={(j) => ubahBaris({ daftar: tanpaKunci(baris.daftar, j), daftarNama: tanpaKunci(baris.daftarNama, j) })}
            />
          )}
          {tab === 'hitungan' && <TabHitungan h={h} bulan={bulan} isi={data.isi} pdf={pdf} kira={kira} onIsi={(k, v) => ubahData({ isi: v === null ? tanpaKunci(data.isi, k) : { ...data.isi, [k]: v } })} />}
          {tab === 'pembagian' && <TabPembagian h={h} data={data} onData={ubahData} onPenyesuaian={() => setPenyesuaian(true)} />}
          {tab === 'terapis' && (
            <TabTerapis
              h={h} rows={swasta.rows} per={swasta.per} belumCair={cocok.belumCair} terapis={data.terapis}
              onNama={(id, oleh) => ubahBaris({ manual: { ...baris.manual, [id]: oleh } })}
              onTambahTerapis={(t) => { if (!data.terapis.includes(t)) ubahData({ terapis: [...data.terapis, t] }); }}
              onUnduh={() => unduhPerTerapis({ per: swasta.per, rows: swasta.rows, label: bulanLabel(bulan) })}
            />
          )}
          {spreadsheet && (
            <DialogSpreadsheet
              onClose={() => setSpreadsheet(false)} bulan={bulan} h={h} data={data} onData={ubahData}
              angka={angkaDipakai(data.isi, { ...pdf, ...kira })}
            />
          )}
          <DialogPenyesuaian open={penyesuaian} onOpenChange={setPenyesuaian} h={h} data={data} onData={ubahData} />
        </>
      )}
    </div>
  );
};

export default JasaBulananPage;
