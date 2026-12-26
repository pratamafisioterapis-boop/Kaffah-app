import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { barisJeda, latihanKlinik, pakaiTimer, siapJalan } from '@/lib/latihanKlinik';
import { freqLabel } from '@/lib/exerciseFreq';
import { BarisLatihan, LembarLatihan } from '@/pages/portal/air/Latihan';
import { Cincin } from '@/pages/portal/air/Beranda';
import TimerAir from '@/pages/portal/air/TimerAir';
import HitungSet from '@/pages/portal/air/HitungSet';
import SkalaAir from '@/pages/portal/air/SkalaAir';
import { fmtDate, useMedia } from '@/pages/portal/air/data';
import { getar } from '@/pages/portal/air/air';
import { useKunciLayar } from '@/pages/portal/air/layar';
import UbahDosis from './UbahDosis';
import TambahLatihan from './TambahLatihan';
import '@/pages/portal/air/air.css';
import '@/pages/portal/air/lebar.css';
import './latihanKlinik.css';

// Latihan saat sesi di klinik, dijalankan dari HP terapis. Daftar, lembar latihan, timer, dan hitung setnya komponen portal pasien (air/),
// jadi tampilannya ikut berubah bila portal berubah. Bedanya: latihan dan dosis bisa diubah, dan hasilnya tidak masuk kepatuhan home program.
// Skema: supabase/migrations/20261226270000_dosis_latihan_klinik.sql dan 20261226330000_tambah_hapus_latihan_klinik.sql
const MUTU = { good: 'Gerakan baik', needs_correction: 'Perlu koreksi' };
const panggilRpc = async (nama, isi) => { const { data, error } = await supabase.rpc(nama, isi); if (error) throw error; return data; };
const sebab = (e, cadangan) => (/^(P0|22|42501)/.test(e?.code || '') && e.message ? e.message : cadangan);
const istirahat = (e) => { const j = barisJeda(e, e.dose).find((x) => x.label === 'Istirahat antarset' && !x.mati); return j && `Istirahat ${j.nilai} detik`; };
const idBaru = () => { try { return crypto.randomUUID(); } catch { return null; } };

const Terakhir = ({ x }) => {
  const isi = [x.dose, x.sets_done != null && `${x.sets_done}${x.sets_target ? ` dari ${x.sets_target}` : ''} set`, x.pain != null && `Nyeri ${x.pain}`, MUTU[x.quality]].filter(Boolean).join(' · ');
  return <section className="k"><b className="jdl">Terakhir di klinik, {fmtDate(x.on)}</b><p className="tks">{isi}</p>{x.note && <p className="tks ket">{x.note}</p>}</section>;
};

const LatihanKlinik = ({ patient, onClose }) => {
  const id = patient.id, [program, setProgram] = useState(null), [gagal, setGagal] = useState(false), [kabar, setKabar] = useState('');
  const [lembar, setLembar] = useState(null), [timer, setTimer] = useState(false), [ubah, setUbah] = useState(false), [skala, setSkala] = useState(null), [hasil, setHasil] = useState(null), [kirim, setKirim] = useState(false), tk = useRef(null);
  const [tambah, setTambah] = useState(false), [modeHapus, setModeHapus] = useState(false), [buang, setBuang] = useState(null), [urung, setUrung] = useState(null), tu = useRef(null), mundurTambah = useRef(null);
  useKunciLayar();
  useEffect(() => () => { clearTimeout(tk.current); clearTimeout(tu.current); }, []);
  const beri = (t) => { setKabar(t); clearTimeout(tk.current); tk.current = setTimeout(() => setKabar(''), 2600); };

  const muat = useCallback(async () => {
    setGagal(false);
    try { setProgram((await panggilRpc('therapist_get_exercise_program', { p_patient_id: id })) || []); } catch { setGagal(true); }
  }, [id]);
  useEffect(() => { muat(); }, [muat]);
  // coba: tautan video tidak disimpan di HP terapis (lihat useMedia)
  const api = useMemo(() => {
    const ambil = async (ids) => { const { data, error } = await supabase.functions.invoke('portal-exercise-video', { body: { patient_id: id, exercise_ids: ids } }); if (error) throw error; return data?.items || {}; };
    return { coba: true, videoUrls: (_, ids) => ambil(ids), videoUrl: async (_, x) => (await ambil([x]))[x]?.url || null };
  }, [id]);
  const media = useMedia('klinik', id, program, api);
  const daftar = useMemo(() => (program || []).map(latihanKlinik), [program]);
  const e = daftar.find((x) => x.exercise_id === lembar) || null, selesai = daftar.filter((x) => x.done_today).length;
  const jalan = useMemo(() => e && siapJalan(e), [e]);
  const ganti = (kode, isi) => setProgram((p) => p.map((x) => (x.exercise_id === kode ? { ...x, ...isi } : x)));

  // Tombol kembali HP menutup lapisan paling atas, bukan meninggalkan beranda. Selama timer jalan tombol itu diabaikan.
  const mundur = useRef(null);
  mundur.current = () => {
    if (hasil || skala || kirim) return true;
    if (tambah) { if (!mundurTambah.current?.()) setTambah(false); return true; }
    if (buang) { setBuang(null); return true; }
    if (ubah) { setUbah(false); return true; }
    if (timer) { beri('Tekan X untuk keluar dari latihan'); return true; }
    if (lembar) { setLembar(null); return true; }
    if (modeHapus) { setModeHapus(false); return true; }
    onClose(); return false;
  };
  useEffect(() => {
    const tanda = () => window.history.pushState({ ...window.history.state, latihanKlinik: true }, '');
    if (!window.history.state?.latihanKlinik) tanda();
    const f = () => { if (mundur.current()) tanda(); };
    window.addEventListener('popstate', f);
    return () => { window.removeEventListener('popstate', f); if (window.history.state?.latihanKlinik) window.history.back(); };
  }, []);

  const simpanDosis = async (dosis, tmr, rumah) => {
    let tempat;
    try { tempat = await panggilRpc('therapist_ubah_dosis_latihan', { p_patient_id: id, p_exercise_id: e.exercise_id, p_dose: dosis, p_timer: tmr, p_rumah: rumah }); } catch (x) { return sebab(x, 'Dosis gagal disimpan. Coba lagi.'); }
    ganti(e.exercise_id, rumah ? { dose: dosis, timer: tmr, clinic_dose: null, clinic_timer: null, hanya_klinik: false } : { clinic_dose: dosis || null, clinic_timer: dosis ? tmr : null });
    setUbah(false);
    beri(!rumah ? (dosis ? 'Dosis klinik dipakai' : 'Kembali ke dosis rumah') : tempat === 'soap' ? 'Dosis di SOAP dan portal diubah' : 'Dosis di portal diubah');
    return null;
  };

  const simpanTambahan = async (ids, rumah) => {
    try { await panggilRpc('therapist_tambah_latihan_klinik', { p_patient_id: id, p_exercise_ids: ids, p_rumah: rumah }); } catch (x) { return sebab(x, 'Latihan gagal ditambahkan. Coba lagi.'); }
    setTambah(false); setModeHapus(false); beri(`${ids.length} latihan ditambahkan`); await muat();
    return null;
  };
  const hapus = async (x, rumah) => {
    setKirim(true);
    try { await panggilRpc('therapist_hapus_latihan_klinik', { p_patient_id: id, p_exercise_id: x.exercise_id, p_rumah: rumah }); } catch (g) { setKirim(false); setBuang({ ...x, galat: sebab(g, 'Latihan gagal dihapus. Coba lagi.') }); return; }
    setKirim(false); setBuang(null); setLembar(null); setProgram((p) => p.filter((y) => y.exercise_id !== x.exercise_id));
    setUrung({ kode: x.exercise_id, teks: `${x.title} dihapus${rumah ? ' dari klinik dan rumah' : ''}` }); clearTimeout(tu.current); tu.current = setTimeout(() => setUrung(null), 10000);
  };
  const mintaHapus = (x) => (x.hanya_klinik ? hapus(x, false) : setBuang(x));
  const urungkan = async () => {
    const u = urung; clearTimeout(tu.current); setUrung(null);
    try { await panggilRpc('therapist_urungkan_hapus_latihan', { p_patient_id: id, p_exercise_id: u.kode }); beri('Latihan dikembalikan'); } catch (g) { beri(sebab(g, 'Belum bisa dikembalikan. Tambahkan lagi dari Tambah.')); }
    await muat();
  };

  const tanyaNyeri = (x, dari, detik = null, set = null) => setSkala({ judul: `Nyeri setelah ${x.title.length > 28 ? 'latihan ini' : x.title}?`, dari, e: x, detik, set });
  const usaiSkala = (r) => { const s = skala; setSkala(null); setHasil({ ...s, id: idBaru(), nyeri: r?.v ?? null, catatan: r?.catatan || '' }); };
  const catat = async (mutu) => {
    const h = hasil; setKirim(true);
    try {
      await panggilRpc('therapist_catat_latihan_klinik', { p_patient_id: id, p_exercise_id: h.e.exercise_id, p_hasil: { id: h.id, dose: h.e.dose, duration: h.detik || null, pain: h.nyeri, note: h.catatan, quality: mutu, sets_done: h.set?.selesai ?? null, sets_target: h.set?.target ?? null } });
    } catch (x) { setKirim(false); setHasil({ ...h, galat: sebab(x, 'Hasil belum tersimpan. Pilih lagi untuk mengulang.') }); return; }
    setKirim(false); setHasil(null); setTimer(false); setLembar(null);
    ganti(h.e.exercise_id, { done_today: true }); getar([12, 40, 12]); beri('Latihan dicatat selesai');
  };
  const batalkan = async (x) => {
    try { await panggilRpc('therapist_batalkan_latihan_klinik', { p_patient_id: id, p_exercise_id: x.exercise_id }); } catch (g) { beri(sebab(g, 'Tanda selesai gagal dibatalkan')); return; }
    ganti(x.exercise_id, { done_today: false }); setLembar(null); beri('Tanda selesai dibatalkan');
  };

  const tertutup = !!(e || skala || hasil || tambah || buang), mode = modeHapus && daftar.length > 0;
  // Database yang belum punya fungsi tambah dan hapus tidak mengirim hanya_klinik: tombolnya belum ditampilkan.
  const bisaAtur = daftar.some((x) => x.hanya_klinik !== undefined);
  return createPortal(
    <div className="air lk" role="dialog" aria-modal="true" aria-label={`Latihan sesi ${patient.name}`}>
      <main className="hal" inert={tertutup ? '' : undefined}>
        <div className="gl"><div className="kolom daftar">
          <h1 className="judul">Latihan di klinik<span>{patient.name}</span></h1>
          {!program && !gagal && [0, 1, 2].map((i) => <span key={i} className="rangka" style={{ height: 96 }} />)}
          {gagal && !program && <section className="k"><p>Latihan belum bisa dimuat. Periksa internet.</p><button type="button" className="tombol" onClick={muat}>Coba lagi</button></section>}
          {program && !daftar.length && <section className="k"><p>Belum ada latihan. Tambahkan di Plan SOAP atau Home Program.</p></section>}
          {daftar.length > 0 && <section className="k lat-r"><Cincin selesai={selesai} total={daftar.length} /><b>{selesai === daftar.length ? 'Latihan sesi ini selesai' : `${daftar.length - selesai} latihan lagi di sesi ini`}</b></section>}
          {bisaAtur && <div className="lk-aksi">{mode ? <button type="button" className="tombol" onClick={() => setModeHapus(false)}>Selesai menghapus</button> : <>
            <button type="button" className="tipis" onClick={() => setTambah(true)}><Plus size={19} strokeWidth={2.4} />Tambah latihan</button><button type="button" className="tipis" onClick={() => setModeHapus(true)}><Minus size={19} strokeWidth={2.4} />Hapus</button></>}</div>}
          {daftar.map((x) => <BarisLatihan key={x.exercise_id} e={x.percobaan || x.hanya_klinik ? { ...x, freq: null } : x} media={media} buka={(y) => setLembar(y.exercise_id)} onCentang={(_, dari) => (x.done_today ? batalkan(x) : tanyaNyeri(x, dari))}
            aksi={mode && <button type="button" className="lk-buang" disabled={kirim} aria-label={`Hapus ${x.title}`} onClick={() => mintaHapus(x)}><Trash2 size={20} /></button>}
            ket={x.hanya_klinik ? <em className="lk-coba">Hanya di klinik hari ini</em> : x.beda ? <em className="lk-coba">Dosis klinik, di rumah {x.rumah.dose || 'tanpa dosis'}</em> : x.lalu && <em className="lk-lalu">Terakhir di klinik {x.lalu}</em>} />)}
        </div></div>
        <button type="button" className="tutup lk-tutup" onClick={onClose} aria-label="Tutup latihan"><X size={22} /></button>
      </main>
      {e && <LembarLatihan e={e} media={media} diam={!!(timer || skala || hasil || ubah || buang)} onTutup={() => { if (!timer && !ubah && !skala && !hasil && !buang) setLembar(null); }} onTimer={() => setTimer(true)} onSelesai={(x) => tanyaNyeri(x, null)} onBatalkan={batalkan}>
        <section className="k lk-dos"><span><b>{e.dose || 'Belum ada dosis'}</b>{istirahat(e) && <i>{istirahat(e)} antarset</i>}<i>{e.hanya_klinik ? 'Hanya di klinik hari ini' : e.beda ? `Dosis klinik. Di rumah ${[e.rumah.dose || 'tanpa dosis', freqLabel(e.freq)].filter(Boolean).join(' · ')}` : ['Sama dengan dosis di rumah', freqLabel(e.freq)].filter(Boolean).join(', ')}</i></span>
          <button type="button" onClick={() => setUbah(true)}><SlidersHorizontal size={17} />Dosis dan beban</button>{bisaAtur && <button type="button" className="lk-buang" disabled={kirim} aria-label="Hapus latihan" onClick={() => mintaHapus(e)}><Trash2 size={19} /></button>}</section>
        {e.last_clinic && <Terakhir x={e.last_clinic} />}
      </LembarLatihan>}
      {e && timer && (pakaiTimer(e)
        ? <TimerAir key={`${e.dose}${JSON.stringify(e.timer)}`} latihan={jalan} media={media} onTutup={() => setTimer(false)} onUbah={() => setUbah(true)} onSelesai={(detik) => tanyaNyeri(e, null, detik)} />
        : <HitungSet latihan={jalan} media={media} onTutup={() => setTimer(false)} onSelesai={(detik, set) => tanyaNyeri(e, null, detik, set)} />)}
      {e && ubah && <UbahDosis e={e} simpan={simpanDosis} onTutup={() => setUbah(false)} />}
      {skala && <SkalaAir judul={skala.judul} awal={0} dari={skala.dari} batal="Lewati" catatan onSelesai={usaiSkala} />}
      {hasil && <div className="alas"><div className="lapis" role="alertdialog" aria-modal="true" aria-label="Kualitas gerakan">
        <b>Kualitas gerakan {hasil.e.title}?</b>{hasil.galat && <p className="galat" role="alert">{hasil.galat}</p>}
        <button type="button" className="tombol" disabled={kirim} onClick={() => catat('good')}>Baik</button>
        <button type="button" className="tipis" disabled={kirim} onClick={() => catat('needs_correction')}>Perlu koreksi</button>
        <button type="button" className="tipis" disabled={kirim} onClick={() => catat(null)}>Lewati, langsung catat</button>
      </div></div>}
      {tambah && <TambahLatihan patientId={id} ada={Object.fromEntries(daftar.map((x) => [x.exercise_id, true]))} simpan={simpanTambahan} onTutup={() => setTambah(false)} mundur={mundurTambah} />}
      {buang && <div className="alas"><div className="lapis" role="alertdialog" aria-modal="true" aria-label={`Hapus ${buang.title}`}>
        <b>Hapus {buang.title}?</b>{buang.galat && <p className="galat" role="alert">{buang.galat}</p>}
        <button type="button" className="tombol" disabled={kirim} onClick={() => hapus(buang, false)}>Klinik saja, hari ini</button>
        {!buang.hanya_klinik && <button type="button" className="tipis" disabled={kirim} onClick={() => hapus(buang, true)}>Klinik dan rumah</button>}
        <button type="button" className="tipis" disabled={kirim} onClick={() => setBuang(null)}>Batal</button>
      </div></div>}
      {urung && !tertutup && <div className="lk-urung" role="status"><span>{urung.teks}</span><button type="button" onClick={urungkan}>Urungkan</button></div>}
      {kabar && <div className="kabar" role="status">{kabar}</div>}
    </div>, document.body);
};
export default LatihanKlinik;
