import React, { useMemo, useState } from 'react';
import { Activity, Check, ChevronDown, Minus, Pencil, Plus, Ruler } from 'lucide-react';
import { format } from 'date-fns';
import { id as localeId } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { sisiTitik } from '@/lib/sisiKeluhan';
import { useToast } from '@/components/ui/use-toast';
import { STATUS } from '@/components/therapist/SoapContinuation';
import { applyProgressLine, buildProgressLine, currentProgressVas, ITEMS, STATES } from '@/components/therapist/ObjectiveProgressUpdate';
import KartuLokasiNyeri from '@/components/therapist/petaNyeri/KartuLokasiNyeri';
import KartuDermatom from '@/components/therapist/petaNyeri/KartuDermatom';
import AnamnesisRecorder from '@/components/therapist/AnamnesisRecorder';
import VoiceDictationButton from '@/components/therapist/VoiceDictationButton';
import { adalahLingkar, atrofiBelumDiukur, bacaTemuan, kunciTemuan, masihBermasalah, nilaiPerubahan, ringkasTemuan, tulisAngka, tulisTemuan, TUJUAN } from '@/lib/temuanSoap';
import { labelLingkar } from '@/lib/lingkarTungkai';
import { bacaKualitatif, daftarTindakan, HOME, ubahTindakan } from '@/lib/sesiLanjutan';
import GoalTreatment from '@/components/therapist/GoalTreatment';
import { BarisDurasi, Wajib } from '@/components/therapist/PlanDaftar';
import TanpaLatihan from '@/components/therapist/TanpaLatihan';
import KartuAktivitas from '@/components/therapist/KartuAktivitas';
import { DIAM, HIJAU, MERAH, TOMBOL, TombolNyeri } from '@/components/therapist/TombolNyeri';
import KartuUkuran from '@/components/therapist/KartuUkuran';
import { GERAK_WAJAH } from '@/lib/ukuranUtama';
import IsianAngka from '@/components/therapist/IsianAngka';
import IsianEkstensi from '@/components/therapist/IsianEkstensi';
import { angkaIsian, labelEkstensi } from '@/lib/romEkstensi';
import LingkarTungkai from '@/components/therapist/LingkarTungkai';
import HasilLab from '@/components/therapist/HasilLab';
import BarisResep from '@/components/therapist/BarisResep';
import { arahDosis } from '@/lib/cekResep';
import { izinNaik } from '@/lib/kenaikan';
import { durasiSah, tanpaDurasi } from '@/lib/planSoap';
import { perjalananNyeri } from '@/lib/perjalananNyeri';

const BIRU = 'border-app-accent bg-app-accent text-white';
const ABU = 'border-slate-600 bg-slate-600 text-white';
const WARNA_ARAH = { baik: 'text-emerald-700', buruk: 'text-rose-700', tetap: 'text-slate-600', netral: 'text-slate-600' };
const NADA = { better: HIJAU, same: ABU, worse: MERAH };
const tanggal = (v) => { try { return format(new Date(v), 'd MMM', { locale: localeId }); } catch { return ''; } };

const Bagian = ({ id, judul, label = judul, kanan, children }) => (
  <section id={id} aria-label={label} className="scroll-mt-20 space-y-2.5 bg-white px-4 py-4 sm:px-6">
    {judul && (
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-bold text-slate-900">{judul}</h3>
        {kanan && <span className="shrink-0 text-sm text-slate-600">{kanan}</span>}
      </div>
    )}
    {children}
  </section>
);

// Pilihan satu jawaban; ketuk lagi untuk mengosongkan.
const Pilihan = ({ label, daftar, nilai, onPilih, disabled, kolom = 3 }) => (
  <div role="group" aria-label={label} className={cn('grid gap-1.5', kolom === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
    {daftar.map((o) => (
      <button key={String(o.key)} type="button" disabled={disabled} aria-pressed={nilai === o.key} onClick={() => onPilih(nilai === o.key ? null : o.key)}
        className={cn(TOMBOL, nilai === o.key ? (o.nada || BIRU) : DIAM)}>{o.label}</button>
    ))}
  </div>
);

const Verdik = ({ v }) => (v ? <span className={cn('text-sm font-semibold', WARNA_ARAH[v.arah])}>{v.teks}</span> : null);
const YA_TIDAK_NYERI = [{ key: false, label: 'Tidak nyeri', nada: HIJAU }, { key: true, label: 'Nyeri', nada: MERAH }];

/** Ekstensi lutut atau siku: arah dan derajat. Arah yang derajatnya belum diisi hanya ada di layar, tidak masuk Objective. */
const UbahEkstensi = ({ lalu, isi, disabled, onUbah }) => {
  const [teks, setTeks] = useState('');
  // Minus di catatan lama tidak pasti artinya, jadi arahnya tidak dipilihkan.
  const pasti = (t) => (t.nilai == null || (t.nilai < 0 && !t.kata) ? '' : t.nilai);
  const nilai = isi.nilai ?? null;
  return (
    <IsianEkstensi label={`${lalu.label} hari ini`} polos disabled={disabled} lalu={pasti(lalu)} value={angkaIsian(teks) === nilai ? teks : pasti(isi)}
      onChange={(v) => { setTeks(v); onUbah(angkaIsian(v)); }} />
  );
};

/** Satu temuan dari sesi lalu: angka, pilihan dua keadaan, atau nyeri saat gerak. */
export const BarisTemuan = ({ lalu, kini, onUbah, disabled, kata = 'Lalu' }) => {
  const dasar = { ...lalu, nyeri: null, banding: null, derajat: null, ket: '', nilai: null };
  const isi = kini || dasar;
  const ubah = (p) => {
    const next = { ...isi, ...p };
    onUbah(next.nilai == null && next.nyeri == null ? null : next);
  };
  const lingkar = adalahLingkar(lalu), ekstensi = lalu.jenis === 'angka' && labelEkstensi(lalu.label);
  const tujuan = isi.tujuan || lalu.tujuan || (/bengkak|edema|sendi/i.test(lalu.label) ? 'bengkak' : undefined);
  const jaga = (n) => Math.min(lalu.maks, Math.max(lalu.min, Math.round(n * 100) / 100));
  const langkah = (d) => ubah({ nilai: isi.nilai == null ? lalu.nilai : jaga(isi.nilai + d), ...(lingkar ? { tujuan } : {}) });
  const verdik = kini ? nilaiPerubahan(kini, lalu) : null;
  const buruk = lalu.jenis === 'pilih' ? lalu.pasangan[1] : null;
  const satuan = lalu.skala5 ? '/5' : lalu.unit === 'derajat' ? '°' : lalu.unit;

  return (
    <div className="space-y-2 border-b border-slate-200 pb-3 last:border-0 last:pb-0">
      <div className={cn('grid items-center gap-x-3 gap-y-2', lalu.jenis === 'angka' && !ekstensi ? 'grid-cols-[minmax(0,1fr)_152px]' : 'grid-cols-1')}>
        <div className="min-w-0">
          <div className="break-words font-semibold leading-snug text-slate-900">{lalu.label}</div>
          <div className="text-sm text-slate-600">{kata} {ringkasTemuan(lalu)}{lalu.sesudah ? ' (setelah terapi)' : ''}{lalu.usang ? ` · ${tanggal(lalu.tanggal)}` : ''}</div>
        </div>
        {ekstensi && <UbahEkstensi lalu={lalu} isi={isi} disabled={disabled} onUbah={(n) => ubah({ jenis: 'angka', unit: 'derajat', kata: true, nilai: n, ...(n === null ? { nyeri: null } : {}) })} />}
        {lalu.jenis === 'angka' && !ekstensi && (
          <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] overflow-hidden rounded-xl border border-slate-300">
            <button type="button" disabled={disabled} aria-label={`Kurangi ${lalu.label}`} onClick={() => langkah(-lalu.langkah)} className="grid h-11 place-items-center bg-app-soft text-app-accent-hover"><Minus className="h-4 w-4" /></button>
            <span className="relative">
              <IsianAngka nilai={isi.nilai} min={lalu.min} maks={lalu.maks} disabled={disabled} aria-label={`${lalu.label} hari ini${satuan ? ` (${satuan})` : ''}`} placeholder="–"
                onUbah={(n) => ubah({ nilai: n, ...(n === null ? { nyeri: null } : {}), ...(lingkar ? { tujuan } : {}) })} className={satuan && satuan.length < 3 ? 'pr-4' : ''} />
              {isi.nilai != null && satuan && satuan.length < 3 && <span aria-hidden="true" className="pointer-events-none absolute right-0.5 top-3.5 text-xs text-slate-500">{satuan}</span>}
            </span>
            <button type="button" disabled={disabled} aria-label={`Tambah ${lalu.label}`} onClick={() => langkah(lalu.langkah)} className="grid h-11 place-items-center bg-app-soft text-app-accent-hover"><Plus className="h-4 w-4" /></button>
          </div>
        )}
      </div>

      {lalu.jenis === 'pilih' && (
        <Pilihan label={`${lalu.label} hari ini`} kolom={2} disabled={disabled} nilai={isi.nilai}
          daftar={lalu.pasangan.map((p, i) => ({ key: p, label: p.charAt(0).toUpperCase() + p.slice(1), nada: i ? MERAH : HIJAU }))}
          onPilih={(v) => ubah({ nilai: v, derajat: null, area: v === lalu.nilai ? lalu.area : undefined, ...(v === null ? { nyeri: null } : {}) })} />
      )}
      {lalu.jenis === 'pilih' && lalu.derajat != null && isi.nilai === buruk && (
        <label className="flex items-center gap-2 text-sm text-slate-700">Pada derajat ke
          <span className="w-20 overflow-hidden rounded-xl border border-slate-300"><IsianAngka nilai={isi.derajat} disabled={disabled} placeholder={String(lalu.derajat)} aria-label={`${lalu.label} pada derajat ke`} onUbah={(n) => ubah({ derajat: n })} /></span>
        </label>
      )}
      {(lalu.jenis === 'nyeri' || (lalu.nyeri !== null && isi.nilai != null)) && (
        <Pilihan label={`Nyeri saat ${lalu.label}`} kolom={2} disabled={disabled} nilai={isi.nyeri} daftar={YA_TIDAK_NYERI} onPilih={(v) => ubah({ nyeri: v })} />
      )}
      {lingkar && isi.nilai != null && (
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-sm text-slate-700">Sisi {(lalu.banding?.sisi) || (/kanan/i.test(lalu.label) ? 'kiri' : 'kanan')} hari ini
            <span className="w-24 overflow-hidden rounded-xl border border-slate-300">
              <IsianAngka nilai={isi.banding?.nilai} disabled={disabled} placeholder={lalu.banding ? tulisAngka(lalu.banding.nilai) : 'cm'} aria-label={`Lingkar sisi sebaliknya untuk ${lalu.label}`}
                onUbah={(n) => ubah({ banding: n === null ? null : { sisi: lalu.banding?.sisi || (/kanan/i.test(lalu.label) ? 'kiri' : 'kanan'), nilai: n } })} />
            </span> cm
          </label>
          <Pilihan label="Tujuan ukur" kolom={2} disabled={disabled} nilai={isi.tujuan} daftar={TUJUAN} onPilih={(v) => ubah({ tujuan: v || undefined })} />
        </div>
      )}
      {kini && (
        <div className="flex items-center justify-between gap-3">
          <Verdik v={verdik} />
          <button type="button" disabled={disabled} onClick={() => onUbah(null)} aria-label={`${lalu.label} tidak diperiksa`} className="tap-target ml-auto shrink-0 py-1 text-sm text-app-accent-hover underline">Tidak diperiksa</button>
        </div>
      )}
    </div>
  );
};

const LOKASI_LINGKAR = ['Paha', 'Betis', 'Lutut', 'Pergelangan kaki', 'Lengan atas', 'Lengan bawah', 'Pergelangan tangan'];
const CONTOH_TITIK = { Paha: '10 cm di atas patella', Betis: '10 cm di bawah patella', 'Lengan atas': '10 cm di atas siku', 'Lengan bawah': '10 cm di bawah siku' };
/** Ukuran lingkar baru (cm), untuk bengkak atau atrofi. */
const UkurLingkar = ({ onSimpan, onBatal, disabled, lokasi = '', tujuan = null, sisi = null }) => {
  const [d, setD] = useState({ lokasi, sisi: ['kanan', 'kiri'].includes(sisi) ? sisi : '', titik: CONTOH_TITIK[lokasi] || '', nilai: null, lain: null, tujuan });
  const set = (p) => setD((x) => ({ ...x, ...p }));
  const siap = d.lokasi && d.sisi && d.nilai != null && d.tujuan;
  const simpan = () => {
    const label = `Lingkar ${d.lokasi.toLowerCase()} ${d.sisi}${d.titik.trim() ? ` (${d.titik.trim().replace(/[():]/g, ' ').replace(/\s+/g, ' ')})` : ''}`;
    onSimpan({ key: kunciTemuan(label), label, jenis: 'angka', unit: 'cm', nilai: d.nilai, nyeri: null, tujuan: d.tujuan, banding: d.lain == null ? null : { sisi: d.sisi === 'kanan' ? 'kiri' : 'kanan', nilai: d.lain } });
  };
  return (
    <div className="space-y-3 rounded-xl border border-slate-300 p-3">
      <h4 className="font-semibold text-slate-900">Ukur lingkar</h4>
      <div role="group" aria-label="Lokasi ukur" className="flex flex-wrap gap-1.5">
        {LOKASI_LINGKAR.map((l) => <button key={l} type="button" disabled={disabled} aria-pressed={d.lokasi === l} onClick={() => set({ lokasi: l, titik: d.titik && d.titik !== CONTOH_TITIK[d.lokasi] ? d.titik : CONTOH_TITIK[l] || '' })} className={cn(TOMBOL, 'px-3', d.lokasi === l ? BIRU : DIAM)}>{l}</button>)}
      </div>
      <Pilihan label="Sisi yang dirawat" kolom={2} nilai={d.sisi} disabled={disabled} daftar={[{ key: 'kanan', label: 'Kanan' }, { key: 'kiri', label: 'Kiri' }]} onPilih={(v) => set({ sisi: v || '' })} />
      <label className="block text-sm text-slate-700">Titik ukur
        <input value={d.titik} disabled={disabled} onChange={(e) => set({ titik: e.target.value })} placeholder="Mis. 10 cm di atas patella" className="mt-1 block h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none focus:border-app-accent" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        {[['nilai', d.sisi ? `Sisi ${d.sisi} (cm)` : 'Sisi dirawat (cm)'], ['lain', 'Sisi sebaliknya (cm)']].map(([k, l]) => (
          <label key={k} className="block text-sm text-slate-700">{l}
            <span className="mt-1 block overflow-hidden rounded-xl border border-slate-300"><IsianAngka nilai={d[k]} disabled={disabled} onUbah={(n) => set({ [k]: n })} /></span>
          </label>
        ))}
      </div>
      <Pilihan label="Tujuan ukur" kolom={2} nilai={d.tujuan} disabled={disabled} daftar={TUJUAN} onPilih={(v) => set({ tujuan: v })} />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onBatal} className={cn(TOMBOL, DIAM)}>Batal</button>
        <button type="button" onClick={simpan} disabled={!siap || disabled} className={cn(TOMBOL, BIRU)}>Tambahkan</button>
      </div>
    </div>
  );
};

/** Ukur lingkar di Objective pasien baru atau keluhan baru. Bila template mencatat atrofi, ukurannya langsung ditawarkan. lain: kasus lutut, yang tungkainya diukur di LingkarTungkai. */
export const KartuLingkar = ({ objective, onObjective, disabled, sisi = null, lain = false }) => {
  const [buka, setBuka] = useState(false);
  const atrofi = lain ? null : atrofiBelumDiukur(objective);
  if (buka) {
    return (
      <div className="mb-3">
        <UkurLingkar
          disabled={disabled}
          lokasi={atrofi?.lokasi || ''}
          sisi={sisi}
          tujuan={atrofi ? 'atrofi' : null}
          onBatal={() => setBuka(false)}
          onSimpan={(t) => { onObjective((o) => tulisTemuan(o, t.key, t)); setBuka(false); }}
        />
      </div>
    );
  }
  return (
    <div className="mb-3 space-y-1.5">
      {atrofi && <p className="text-sm text-slate-700">Kalau ada atrofi, ukur lingkarnya supaya perubahannya terlihat di sesi berikutnya.</p>}
      <button type="button" disabled={disabled} onClick={() => setBuka(true)} className={cn(TOMBOL, 'flex w-full items-center justify-center gap-1.5', DIAM, 'text-app-accent-hover')}>
        <Ruler className="h-4 w-4" aria-hidden="true" /> {lain ? 'Ukur lingkar bagian lain' : 'Ukur lingkar'}
      </button>
    </div>
  );
};

/**
 * SOAP sesi lanjutan (diagnosa sama): terapis hanya mengisi yang berubah. S dan O disusun dari isian ini;
 * yang tidak diperiksa tidak ditulis. Semua jawaban hari ini dibaca kembali dari teks Objective, jadi draf
 * dan suntingan di SOAP lengkap tetap sejalan.
 * bolehNaik dan redFlag: menentukan pilihan naik per latihan (kenaikan.js).
 * bawaan: tindakannya belum diubah terapis (tindakanBawaan), jadi masih perlu dikonfirmasi.
 * lalu: keadaanLalu() dari SOAP satu rangkaian. isi: jawaban yang tidak ada di Objective (ISI_KOSONG).
 */
const SesiLanjutan = ({
  objective, onObjective, isi, onIsi, lalu, raba, riwayatNyeri, nyeriLalu = null, nyeriSesudah = null, nyeriWajib = false, vitalsLine = '', onTtv = null, sesiKe = null,
  labels = [], lingkar = null, ukuran = [], ukuranLalu = null, tandaiUkuran = false, planLalu = null, cerita = [], aktivitasWajib = [], onAktivitas, labLalu = [], badan, titik, onTitik, titikTerkunci = false, titikDiubah = false,
  plan, planDasar, bawaan = true, planLama = [], bolehNaik = false, redFlag = false, planData, lib, planSiap, onPlan, editorPlan = null, onEditorPlan, saranTarget, capaian = [], onTarget, tandaiPlan = false, onCerita, onRekaman, storageKey = null, disabled = false,
}) => {
  const [semua, setSemua] = useState(false);
  const [ukur, setUkur] = useState(false);
  const [tandaiDurasi, setTandaiDurasi] = useState(false);
  const { toast } = useToast();
  const nyeri = currentProgressVas(objective);
  const jalan = useMemo(() => perjalananNyeri(riwayatNyeri, nyeri, !!sesiKe), [riwayatNyeri, nyeri, sesiKe]);
  const kualitatif = useMemo(() => bacaKualitatif(objective), [objective]);
  const kini = useMemo(() => Object.fromEntries(bacaTemuan(objective).map((t) => [t.key, t])), [objective]);
  const dulu = useMemo(() => Object.fromEntries(lalu.temuan.map((t) => [t.key, t])), [lalu]);

  const tulisUpdate = (p) => onObjective((o) => {
    const states = 'states' in p ? p.states : bacaKualitatif(o), v = 'nyeri' in p ? p.nyeri : currentProgressVas(o);
    const detail = Object.fromEntries(Object.keys(states).map((k) => [k, lalu.kualitatif[k]?.lokasi || '']));
    return applyProgressLine(o, buildProgressLine({ vas: v === null ? undefined : v, prevVas: nyeriLalu, states, detail }));
  });
  const setKualitatif = (key) => (v) => { const s = { ...kualitatif }; if (v === null) delete s[key]; else s[key] = v; tulisUpdate({ states: s }); };
  const setTemuan = (t) => (baru) => onObjective((o) => tulisTemuan(o, t.key, baru, dulu[t.key]));

  // Yang ditawarkan duluan: yang masih bermasalah di sesi lalu, paling banyak enam. Sisanya di "Temuan lain".
  const gerakWajah = ukuran.some((u) => u.jenis === 'wajah') ? (t) => GERAK_WAJAH.some((g) => g.re.test(t.label)) : () => false; // sudah ditanya di ukuran utama
  const sendiri = (t) => gerakWajah(t) || (!!lingkar && labelLingkar(t.label)); // punya kartu sendiri di layar ini
  const baruHariIni = Object.values(kini).filter((t) => !dulu[t.key] && !sendiri(t));
  const urut = lalu.temuan.filter((t) => !sendiri(t)).sort((a, b) => (b.jenis === 'angka') - (a.jenis === 'angka'));
  const utamaKunci = new Set(urut.filter(masihBermasalah).slice(0, 6).map((t) => t.key));
  const tampil = urut.filter((t) => semua || utamaKunci.has(t.key) || kini[t.key]);
  const adaGerak = lalu.temuan.some((t) => t.unit === 'derajat' || t.pasangan?.[0] === 'penuh' || t.jenis === 'nyeri');
  const adaOtot = lalu.temuan.some((t) => t.skala5);
  // "Fungsi / aktivitas harian" sudah terjawab lebih rinci di kartu aktivitas.
  const item = ITEMS.filter((it) => it.key !== 'function' || kualitatif.function || !planData?.aktivitas?.length);
  const itemUtama = item.filter((it) => lalu.kualitatif[it.key]?.ada);
  const itemLain = item.filter((it) => !itemUtama.includes(it) && !(it.key === 'rom' && adaGerak) && !(it.key === 'strength' && adaOtot));
  const itemTampil = [...itemUtama, ...itemLain.filter((it) => semua || kualitatif[it.key])];
  const sisa = urut.length - tampil.length + itemLain.filter((it) => !itemTampil.includes(it)).length;

  const tindakan = useMemo(() => daftarTindakan(planDasar, planData, lib), [planDasar, planData, lib]);
  const planOk = !!plan && !!isi.planOk;
  const planBerubah = tindakan.some((t) => !t.aktif) || tindakan.some((t) => (t.key === 'exercises' ? !planDasar?.exercises?.[t.id] : !planDasar?.[t.key]?.includes(t.id)))
    || Object.keys(planDasar?.exercises || {}).some((id) => planData?.exercises?.[id] && arahDosis(planData.exDose?.[id] || lib?.[id]?.d, planDasar.exDose?.[id] || lib?.[id]?.d));
  // Durasi yang belum ada di Plan sesi lalu diisi di sini; barisnya tetap tampil supaya bisa dibetulkan.
  const perluDurasi = (planData?.epa || []).filter((n) => !durasiSah(planDasar?.dose?.[n]));
  const konfirmasi = () => {
    const kosong = tanpaDurasi(planData);
    if (planOk || !kosong.length) { onIsi({ planOk: planOk ? '' : plan }); return; }
    setTandaiDurasi(true);
    toast({ variant: 'destructive', title: `Durasi ${kosong.join(', ')} masih kosong` });
  };
  const izin = izinNaik({ nyeri, lalu: nyeriLalu, boleh: bolehNaik, redFlag });
  const target = Array.isArray(planData?.goals) ? planData.goals : [];
  const adaLatihan = tindakan.some((t) => t.key === 'exercises');
  const latihanAktif = tindakan.some((t) => t.key === 'exercises' && t.aktif);

  // Aktivitas naik ke atas bila menjadi ukuran utama salah satu keluhannya.
  const aktivitasUtama = ukuran.some((u) => u.jenis === 'aktivitas');
  const bagianAktivitas = (
    <Bagian id="lanjutan-aktivitas" judul={aktivitasUtama ? 'Kemampuan sekarang' : 'Aktivitas yang terganggu'} kanan={aktivitasUtama || aktivitasWajib.length > 0 ? null : 'Opsional'}>
      <KartuAktivitas labels={labels} planData={planData} lalu={planLalu} cerita={cerita} wajib={aktivitasWajib} utama={(l) => ukuran.find((u) => u.jenis === 'aktivitas' && u.dx === l)?.aktivitas} tandai={tandaiUkuran} disabled={disabled} onUbah={onAktivitas} />
    </Bagian>
  );

  return (
    <div id="sesi-lanjutan" className="space-y-2 border-b border-slate-200 bg-[#E6EEF1] pb-2">
      <div className="flex items-start gap-2 bg-app-soft px-4 py-3 text-sm text-slate-800 sm:px-6">
        <Activity className="mt-0.5 h-4 w-4 shrink-0 text-app-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <strong className="block break-words font-semibold">{vitalsLine ? `TTV hari ini: ${vitalsLine}` : 'TTV hari ini belum diisi'}</strong>
          {sesiKe && <span>Sesi ke-{sesiKe} untuk diagnosa ini</span>}
        </div>
        {onTtv && <button type="button" onClick={onTtv} className={cn(TOMBOL, 'shrink-0 px-3', DIAM, 'text-app-accent-hover')}>{vitalsLine ? 'Betulkan' : 'Isi TTV'}</button>}
      </div>

      {ukuran.some((u) => u.jenis !== 'aktivitas') && (
        <div className="space-y-5 bg-white px-4 py-4 sm:px-6"><KartuUkuran ukuran={ukuran} objective={objective} onObjective={onObjective} lalu={ukuranLalu} tandai={tandaiUkuran} disabled={disabled} /></div>
      )}
      {aktivitasUtama && bagianAktivitas}

      <Bagian id="lanjutan-nyeri" judul="Nyeri sekarang" kanan={nyeriLalu !== null ? `Sesi lalu ${nyeriLalu}/10${nyeriSesudah !== null ? `, setelah terapi ${nyeriSesudah}/10` : ''}` : nyeriWajib ? null : 'Opsional'}>
        {jalan.deret.length > 1 && (
          <div className="text-sm text-slate-700">
            <h4 className="font-semibold text-slate-900">Nyeri sebelumnya</h4>
            <ol className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
              {jalan.deret.map((d, i) => (
                <li key={`${d.tgl}${i}`} className="whitespace-nowrap"><span className="text-slate-600">{i === 0 && sesiKe ? `Awal, ${d.tgl}` : `${jalan.lompat && i === 1 ? '… ' : ''}${d.tgl}`}</span> <strong className="font-bold tabular-nums">{d.nyeri}/10</strong></li>
              ))}
            </ol>
          </div>
        )}
        <TombolNyeri label="Nyeri sekarang" nilai={nyeri} disabled={disabled} onPilih={(n) => tulisUpdate({ nyeri: n })} />
        {jalan.banding && <p className="text-sm font-semibold text-slate-700">{jalan.banding}</p>}
        {jalan.macet && (
          <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-slate-800">
            <p><strong className="font-semibold">Nyeri belum turun sejak {jalan.macet.sejak}</strong> ({jalan.macet.angka.join(' → ')}). Tinjau tindakannya.</p>
            <button type="button" onClick={() => document.getElementById('lanjutan-tindakan')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className={cn(TOMBOL, 'mt-2 w-full', DIAM, 'text-app-accent-hover')}>Lihat tindakan hari ini</button>
          </div>
        )}
        <div className="pt-1 [&>div]:mb-0">
          <KartuLokasiNyeri badan={badan} titik={titik} disabled={titikTerkunci} onChange={onTitik} keterangan={titikDiubah ? 'Diubah hari ini' : 'Dari sesi lalu, tanpa angka nyeri'} />
        </div>
      </Bagian>

      <Bagian id="lanjutan-kondisi" judul="Kondisi umum">
        <Pilihan label="Kondisi umum" disabled={disabled} nilai={isi.kondisi} daftar={STATUS.map((s, i) => ({ key: s.key, label: s.key, nada: [HIJAU, ABU, MERAH][i] }))} onPilih={(v) => onIsi({ kondisi: v || '' })} />
        {isi.kondisi === 'Memburuk' && (
          <label className="block text-sm font-semibold text-rose-700">Apa pemicunya?
            <textarea value={isi.pemicu} disabled={disabled} onChange={(e) => onIsi({ pemicu: e.target.value })} rows={2} placeholder="Mis. jatuh, aktivitas berat, latihan berlebih" className="mt-1 block w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-normal text-slate-900 outline-none placeholder:text-slate-500 focus:border-app-accent" />
          </label>
        )}
      </Bagian>

      {!aktivitasUtama && bagianAktivitas}

      {labLalu.length > 0 && <Bagian id="lanjutan-lab" judul="Lab dan rontgen"><HasilLab catatan={labLalu} /></Bagian>}

      <Bagian id="lanjutan-periksa" judul="Yang berubah">
        {tampil.map((t) => <BarisTemuan key={t.key} lalu={t} kini={kini[t.key]} disabled={disabled} onUbah={setTemuan(t)} />)}
        {baruHariIni.map((t) => (
          <div key={t.key} className="flex items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="min-w-0"><div className="break-words font-semibold text-slate-900">{t.label}</div><div className="text-sm text-slate-600">{ringkasTemuan(t)}{t.banding ? `, ${t.banding.sisi} ${tulisAngka(t.banding.nilai)} cm` : ''}{t.tujuan ? `, tujuan ukur ${t.tujuan}` : ''} · baru hari ini</div></div>
            {t.tunggal && <button type="button" disabled={disabled} onClick={() => onObjective((o) => tulisTemuan(o, t.key, null))} className="tap-target shrink-0 text-sm text-app-accent-hover underline">Hapus</button>}
          </div>
        ))}
        {itemTampil.map((it) => {
          const k = lalu.kualitatif[it.key];
          return (
            <div key={it.key} className="space-y-1.5">
              <div className="leading-snug"><span className="font-semibold text-slate-900">{it.label}</span>{k?.ada && <span className="text-sm text-slate-600"> · lalu {k.lalu || 'ada'}{k.lokasi ? `: ${k.lokasi}` : ''}</span>}</div>
              <Pilihan label={it.label} disabled={disabled} nilai={kualitatif[it.key] || null} onPilih={setKualitatif(it.key)}
                daftar={STATES.map((s) => ({ key: s.key, nada: NADA[s.key], label: ['rom', 'strength', 'posture', 'function'].includes(it.key) ? s.label : { better: 'Berkurang', same: 'Tetap', worse: 'Bertambah' }[s.key] }))} />
            </div>
          );
        })}
        {(sisa > 0 || semua) && (
          <button type="button" aria-expanded={semua} onClick={() => setSemua((v) => !v)} className={cn(TOMBOL, 'flex w-full items-center justify-center gap-1.5 border-dashed', DIAM, 'text-app-accent-hover')}>
            {semua ? 'Ringkas lagi' : <><Plus className="h-4 w-4" /> Temuan lain ({sisa})</>}
          </button>
        )}
        {ukur
          ? <UkurLingkar disabled={disabled} sisi={sisiTitik(titik)} onBatal={() => setUkur(false)} onSimpan={(t) => { onObjective((o) => tulisTemuan(o, t.key, t, dulu[t.key])); setUkur(false); }} />
          : <button type="button" disabled={disabled} onClick={() => setUkur(true)} className={cn(TOMBOL, 'flex w-full items-center justify-center gap-1.5', DIAM, 'text-app-accent-hover')}><Ruler className="h-4 w-4" /> {lingkar ? 'Ukur lingkar bagian lain' : 'Ukur lingkar (bengkak atau atrofi)'}</button>}
        <p className="text-sm text-slate-600">Yang tidak diperiksa tidak ditulis di SOAP.</p>
        <div className="[&>div]:mb-0"><KartuDermatom badan={badan} objective={objective} nyeri={titik} lalu={raba} disabled={disabled} onChange={(o) => onObjective(() => o)} /></div>
      </Bagian>

      {lingkar && <Bagian id="lanjutan-lingkar" judul="Lingkar lutut" kanan="Opsional"><LingkarTungkai {...lingkar} objective={objective} onObjective={onObjective} disabled={disabled} /></Bagian>}

      <Bagian id="lanjutan-home" judul="Home program">
        <Pilihan label="Home program" disabled={disabled} nilai={isi.home} daftar={HOME.map((h) => ({ key: h.key, label: h.key }))} onPilih={(v) => onIsi({ home: v || '' })} />
        <label className="block text-sm text-slate-700">Cerita pasien (opsional)
          <textarea value={isi.catatan} disabled={disabled} onChange={(e) => onIsi({ catatan: e.target.value })} rows={isi.catatan.length > 90 ? 4 : 2} className="mt-1 block w-full resize-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base leading-relaxed text-slate-900 outline-none focus:border-app-accent" />
        </label>
        <VoiceDictationButton label="Dikte catatan" disabled={disabled} onAppend={(t) => onIsi((x) => ({ catatan: [x.catatan.trim(), t].filter(Boolean).join(' ') }))} />
        <div className="[&>section]:mb-0"><AnamnesisRecorder key={storageKey} lanjutan disabled={disabled} storageKey={storageKey} onApply={onCerita} onPending={onRekaman} /></div>
      </Bagian>

      <Bagian id="lanjutan-tindakan" judul="Tindakan hari ini" kanan={tindakan.length > 0 && !editorPlan ? 'Ketuk untuk melewati' : null}>
        {editorPlan || (<>
        <div className="space-y-1.5">
          {tindakan.map((t) => (t.key === 'exercises' && planDasar?.exercises?.[t.id] ? (
            <BarisResep key={t.id} t={t} dasar={planDasar} kini={planData} lama={planLama} izin={izin} lib={lib} onPlan={onPlan} disabled={disabled || !planSiap} />
          ) : (
            <button key={`${t.key}:${t.id}`} type="button" disabled={disabled || !planSiap} aria-pressed={t.aktif} onClick={() => onPlan(ubahTindakan(planDasar, planData, t))}
              className={cn('flex min-h-[44px] w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-sm font-medium', t.aktif ? 'border-app-accent/40 bg-app-soft text-slate-900' : 'border-slate-300 bg-white text-slate-600')}>
              <span className={cn('min-w-0 break-words', !t.aktif && 'line-through')}>{t.nama || 'Latihan'}</span>
              <span className="shrink-0">{t.key === 'exercises' ? (t.aktif ? 'Diberikan' : 'Dihentikan') : t.aktif ? 'Dilakukan' : 'Dilewati'}</span>
            </button>
          )))}
          {!tindakan.length && plan && <p className="whitespace-pre-line rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800">{plan}</p>}
          {planData?.notes?.trim() && tindakan.length > 0 && <p className="whitespace-pre-line text-sm text-slate-600">Catatan untuk pasien: {planData.notes.trim()}</p>}
          {adaLatihan && <p className="text-sm text-slate-600">Latihan yang dihentikan juga hilang dari latihan di rumah pasien.</p>}
        </div>
        {!latihanAktif && <TanpaLatihan nilai={planData?.tanpa_latihan} tandai={tandaiPlan} disabled={disabled || !planSiap} onUbah={(a) => onPlan({ ...planData, tanpa_latihan: a })} />}
        {perluDurasi.length > 0 && (
          <div className="soap-root"><div className="soap-daftar">
            <p className="sd-head">Durasi (menit) <Wajib /></p>
            {perluDurasi.map((n) => <BarisDurasi key={n} nama={n} nilai={planData?.dose?.[n]} disabled={disabled || !planSiap} tandai={tandaiPlan || tandaiDurasi} onUbah={(t) => onPlan({ ...planData, dose: { ...(planData?.dose || {}), [n]: t } })} />)}
          </div></div>
        )}
        </>)}
        <button type="button" disabled={disabled} aria-expanded={!!editorPlan} onClick={() => { onEditorPlan(!editorPlan); document.getElementById('lanjutan-tindakan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className={cn(TOMBOL, 'flex w-full items-center justify-center gap-1.5', DIAM, 'text-app-accent-hover')}>
          {editorPlan ? 'Selesai mengubah' : <><Pencil className="h-4 w-4" /> Tambah atau ubah tindakan</>}
        </button>
        {/* Tindakan yang sudah diubah terapis tidak perlu dikonfirmasi. */}
        {!!plan && bawaan && (
          <div id="lanjutan-konfirmasi" className="space-y-1.5">
            {tandaiPlan && !planOk && <p className="text-sm font-semibold text-rose-700">Tekan bila memang ini yang dilakukan hari ini.</p>}
            <button type="button" disabled={disabled} aria-pressed={planOk} onClick={konfirmasi} className={cn(TOMBOL, 'flex min-h-[48px] w-full items-center justify-center gap-1.5', planOk ? BIRU : tandaiPlan ? 'border-rose-600 bg-rose-50 text-rose-700' : 'border-app-accent bg-white text-app-accent-hover')}>
              {planOk ? <><Check className="h-4 w-4" /> Tindakan sudah dikonfirmasi</> : planBerubah ? 'Konfirmasi tindakan ini' : 'Sama seperti sesi lalu'}
            </button>
          </div>
        )}
      </Bagian>

      <Bagian id="lanjutan-target" judul={<>Target terapi <Wajib /></>} label="Target terapi">
        <div className="soap-daftar">
          <GoalTreatment judul={false} goals={target} capaian={capaian} suggestions={saranTarget} tandai={tandaiPlan} disabled={disabled} onChange={onTarget} />
        </div>
      </Bagian>
    </div>
  );
};

/** Tombol buka-tutup SOAP lengkap di bawah layar sesi lanjutan. */
export const TombolSoapLengkap = ({ buka, onClick }) => (
  <button type="button" aria-expanded={buka} onClick={onClick} className="flex min-h-[52px] w-full items-center justify-between bg-white px-4 text-left text-sm font-semibold text-app-accent-hover sm:px-6">
    {buka ? 'Tutup SOAP lengkap' : 'Lihat SOAP lengkap'}<ChevronDown className={cn('h-4 w-4 transition-transform', buka && 'rotate-180')} aria-hidden="true" />
  </button>
);

export default SesiLanjutan;
