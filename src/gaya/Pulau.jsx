import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, Check, ChevronLeft, ChevronRight, ClipboardCheck, PlaneTakeoff, Activity, Dumbbell, Bone } from 'lucide-react';
import { reminderLevel } from '@/lib/soapReminder';
import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';
import { getAvailableSlots } from '@/lib/api';
import { nada } from '@/gaya/Dock';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DialogSetelahTerapi } from '@/components/therapist/SetelahTerapi';
import { statusSetelah, tagihanSetelah } from '@/lib/setelahTerapi';
import { IsiTtv, KelengkapanHariIni, alamatSoap, labelSoap } from '@/gaya/Kelengkapan';
import { formatVitalsLine } from '@/lib/recapVitals';
import TherapistBookingCalendar from '@/components/therapist/TherapistBookingCalendar';

const pegas = { type: 'spring', bounce: 0.18, duration: 0.5 };
const jam = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`; };
const lama = (m) => (m >= 60 ? `${Math.floor(m / 60)}j ${m % 60 ? `${m % 60}m` : ''}`.trim() : `${m} mnt`);
const inisial = (n) => String(n || 'P').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const letak = (s, now) => (!s.slot ? 'lepas' : now < s.slot.start ? 'nanti' : now <= s.slot.end ? 'jalan' : 'lewat');

// Pulau sesi: pil hitam di atas semua halaman terapis. Ketuk untuk membesar, geser antar sesi hari ini.
export const Pulau = ({ today }) => {
  const nav = useNavigate(); const [buka, setBuka] = useState(false); const [pilih, setPilih] = useState(null); const [ttv, setTtv] = useState(null); const [sesudah, setSesudah] = useState(null); const ref = useRef(null);
  const now = today?.now || Date.now(); const rows = today?.sessions || [];
  const utama = useMemo(() => { const f = (k) => rows.findIndex((s) => letak(s, now) === k && (k !== 'lewat' || (today?.soapActive && !s.soapDone) || statusSetelah(s, now) === 'isi')); return [f('jalan'), f('nanti'), f('lewat')].find((i) => i >= 0) ?? -1; }, [rows, now, today?.soapActive]);
  useEffect(() => { if (!buka) { setPilih(null); return undefined; } const t = (e) => { if (e.type === 'keydown' ? e.key === 'Escape' : !ref.current?.contains(e.target)) setBuka(false); }; document.addEventListener('pointerdown', t); document.addEventListener('keydown', t); return () => { document.removeEventListener('pointerdown', t); document.removeEventListener('keydown', t); }; }, [buka]);
  if (!today || today.loading) return <div className="pl-tempat" />;
  const i = pilih ?? (utama < 0 ? 0 : utama); const s = rows[i]; const st = s && letak(s, now); const habis = utama < 0;
  const sisa = s?.slot ? Math.ceil((st === 'nanti' ? s.slot.start - now : s.slot.end - now) / 60000) : 0;
  const maju = !s?.slot ? 0 : st === 'nanti' ? 0 : st === 'lewat' ? 1 : (now - s.slot.start) / (s.slot.end - s.slot.start);
  const warna = st === 'nanti' ? '#64a8ff' : s?.soapDone || !today.soapActive ? '#32d074' : { crit: '#ff5a4f', warn: '#ffb340', info: '#ffb340' }[st === 'jalan' ? reminderLevel(sisa) : 'crit'];
  const kurang = new Intl.ListFormat('id').format(s?.soapMissingParts || []);
  const ket = !s ? '' : st === 'jalan' ? `sisa ${lama(sisa)}` : st === 'nanti' ? `${lama(sisa)} lagi` : st === 'lewat' ? (today.soapActive && !s.soapDone ? 'SOAP belum' : statusSetelah(s, now) === 'isi' ? 'isi hasil' : 'selesai') : 'tanpa jadwal';
  return (
    <div className="pl-tempat">
      <motion.div ref={ref} layout transition={pegas} className="pl" data-buka={buka || undefined} style={{ borderRadius: buka ? 32 : 20 }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {!buka ? (
            <motion.button key="kecil" type="button" className="pl-kecil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} onClick={() => rows.length && setBuka(true)} aria-expanded={false} aria-label={habis ? 'Sesi hari ini' : `Sesi ${s.name}, ${ket}`}>
              {habis ? (<><Check style={{ color: '#32d074' }} /><b>{rows.length ? 'Semua sesi selesai' : 'Tidak ada sesi hari ini'}</b></>) : (<><i style={{ background: warna }} /><b>{s.name}</b><em style={{ color: warna }}>{ket}</em></>)}
            </motion.button>
          ) : (
            <motion.div key="besar" className="pl-besar" role="group" aria-label={`Sesi ${i + 1} dari ${rows.length}`} initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: 0.08 } }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
              <button type="button" className="pl-atas" onClick={() => setBuka(false)} aria-label="Kecilkan">
                <span className="pl-ava">{inisial(s.name)}</span>
                <span className="pl-nama"><b>{s.name}</b><small>{s.diagnosis || 'Belum ada diagnosa'}</small></span>
                <em style={{ color: warna }}>{ket}</em>
              </button>
              <div className="pl-garis"><span>{s.slot ? jam(s.slot.start) : '--.--'}</span><u><motion.i initial={false} animate={{ width: `${Math.round(maju * 100)}%` }} transition={pegas} style={{ background: warna }} /></u><span>{s.slot ? jam(s.slot.end) : '--.--'}</span></div>
              {today.soapActive && !s.soapDone && kurang && <p>{kurang} belum diisi</p>}
              {statusSetelah(s, now) === 'isi' && <p>{new Intl.ListFormat('id').format(tagihanSetelah(s, now))} setelah terapi belum diisi</p>}
              {s.vitals && <p className="pl-ttv">{formatVitalsLine(s.vitals)}</p>}
              <div className="pl-aksi">
                <button type="button" onClick={() => setPilih(Math.max(0, i - 1))} disabled={i === 0} aria-label="Sesi sebelumnya"><ChevronLeft /></button>
                <button type="button" className="pl-isi" onClick={() => { setBuka(false); nav(alamatSoap(s, today.today)); }}>{labelSoap(s)}</button>
                {today.ttvActive && !s.hasTtv && <button type="button" className="pl-isi" onClick={() => { setBuka(false); setTtv(s); }}>Isi TTV</button>}
                {statusSetelah(s, now) === 'isi' && <button type="button" className="pl-isi" onClick={() => { setBuka(false); setSesudah(s); }}>Setelah terapi</button>}
                <button type="button" onClick={() => setPilih(Math.min(rows.length - 1, i + 1))} disabled={i === rows.length - 1} aria-label="Sesi berikutnya"><ChevronRight /></button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      <IsiTtv sesi={ttv} onTutup={() => setTtv(null)} />
      <DialogSetelahTerapi sesi={sesudah} onTutup={() => setSesudah(null)} />
    </div>);
};

const Ring = ({ r, v, c }) => { const k = 2 * Math.PI * r; return (<><circle cx="60" cy="60" r={r} fill="none" stroke="rgb(0 0 0/.07)" strokeWidth="11" /><motion.circle cx="60" cy="60" r={r} fill="none" stroke={c} strokeWidth="11" strokeLinecap="round" transform="rotate(-90 60 60)" strokeDasharray={k} initial={{ strokeDashoffset: k }} animate={{ strokeDashoffset: k * (1 - Math.max(0.001, Math.min(1, v))) }} transition={{ type: 'spring', bounce: 0, duration: 1.4, delay: 0.15 }} /></>); };

const Angka = ({ v, l }) => { const t = String(v).padStart(2, '0'); return (<div className="pw-angka"><span>{t.split('').map((d, i) => <b key={i + d} className="pw-digit">{d}</b>)}</span><small>{l}</small></div>); };

const Hitung = ({ rows, now }) => {
  const [t, setT] = useState(Date.now()); useEffect(() => { const x = setInterval(() => setT(Date.now()), 1000); return () => clearInterval(x); }, []);
  const jalan = rows.find((s) => letak(s, now) === 'jalan'); const nanti = rows.find((s) => letak(s, now) === 'nanti'); const s = jalan || nanti;
  if (!s) return <div className="pw pw-hitung"><small>Hari ini</small><strong>{rows.length ? 'Semua sesi sudah lewat' : 'Belum ada sesi terjadwal'}</strong></div>;
  const d = Math.max(0, Math.floor(((jalan ? s.slot.end : s.slot.start) - t) / 1000));
  return (<div className="pw pw-hitung"><small>{jalan ? 'Sesi berakhir dalam' : 'Sesi berikutnya dalam'}</small><div className="pw-jam"><Angka v={Math.floor(d / 3600)} l="jam" /><s>:</s><Angka v={Math.floor(d / 60) % 60} l="menit" /><s>:</s><Angka v={d % 60} l="detik" /></div><strong>{s.name}</strong></div>);
};

const HARI = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const kunci = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TANDA = { ada: 'masih ada slot kosong', penuh: 'slot penuh' };
// Status tiap tanggal: 'ada' (masih ada slot kosong) atau 'penuh'. Tanggal lewat, libur, dan cuti tidak ditandai.
const useSlotBulan = (therapist, d, now) => {
  const [data, setData] = useState({}); const [versi, setVersi] = useState(0); const hari = kunci(new Date(now)); const bulan = kunci(d);
  useEffect(() => {
    if (!therapist?.id) return undefined; let batal = false; const [y, m] = bulan.split('-').map(Number); const antre = []; const hasil = {};
    for (let t = 1; t <= new Date(y, m, 0).getDate(); t++) { const k = `${bulan.slice(0, 8)}${String(t).padStart(2, '0')}`; if (k >= hari) antre.push(k); }
    const jalan = async () => { for (let k = antre.shift(); k && !batal; k = antre.shift()) {
      const { data: s } = await getAvailableSlots(k, therapist.id); if (batal) return; if (!s) continue;
      const kosong = s.filter((x) => x.status === 'aktif' || !x.status).length; const buka = s.some((x) => x.status !== 'cuti');
      const n = { status: kosong ? 'ada' : buka && s.length ? 'penuh' : '', kosong, total: s.length }; hasil[k] = n;
    } };
    Promise.all([jalan(), jalan()]).then(() => { if (!batal) setData((o) => ({ ...o, ...hasil })); }); return () => { batal = true; };
  }, [therapist?.id, bulan, hari, versi]);
  return [data, () => setVersi((v) => v + 1)];
};

const Kalender = ({ now, therapist }) => {
  const n = new Date(now); const [g, setG] = useState(0); const [pilih, setPilih] = useState(null); const d = new Date(n.getFullYear(), n.getMonth() + g, 1);
  const awal = (d.getDay() + 6) % 7; const jml = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); const ini = kunci(n);
  const [slot, segar] = useSlotBulan(therapist, d, now); const p = pilih && slot[kunci(pilih)];
  return (<div className="pw pw-kal"><header><b>{new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(d)}</b><span><button type="button" aria-label="Bulan sebelumnya" onClick={() => setG(g - 1)}><ChevronLeft /></button><button type="button" aria-label="Bulan berikutnya" onClick={() => setG(g + 1)}><ChevronRight /></button></span></header>
    <motion.div key={g} className="pw-tgl" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ type: 'spring', bounce: 0, duration: 0.3 }}>{HARI.map((h) => <small key={h}>{h}</small>)}{Array.from({ length: awal }, (_, i) => <i key={`k${i}`} />)}{Array.from({ length: jml }, (_, i) => { const t = new Date(d.getFullYear(), d.getMonth(), i + 1); const k = kunci(t); const st = slot[k]?.status; return <button type="button" key={i} data-slot={st || undefined} data-lewat={k < ini || undefined} aria-current={k === ini ? 'date' : undefined} aria-label={`Lihat slot tanggal ${i + 1}${st ? `, ${TANDA[st]}` : ''}`} onClick={() => setPilih(t)}>{i + 1}</button>; })}</motion.div>
    <p className="pw-ket"><span data-slot="ada">Masih ada</span><span data-slot="penuh">Penuh</span></p>
    <Dialog open={!!pilih} onOpenChange={(o) => !o && setPilih(null)}>
      <DialogContent className="pw-pop w-[calc(100%-32px)] max-w-[460px] max-h-[82vh] overflow-y-auto p-0 gap-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader className="pw-pop-judul"><DialogTitle>{pilih && new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }).format(pilih)}</DialogTitle><DialogDescription>{p?.status === 'ada' ? <em data-slot="ada">{p.kosong} slot masih ada</em> : p?.status === 'penuh' ? <em data-slot="penuh">Slot penuh</em> : pilih && kunci(pilih) < ini ? 'Jadwal yang sudah lewat' : 'Belum ada slot dibuka'}</DialogDescription></DialogHeader>
        {pilih && <TherapistBookingCalendar key={kunci(pilih)} therapist={therapist} tanggal={pilih} popup onBerubah={segar} />}
      </DialogContent>
    </Dialog></div>);
};

// Beranda: sapaan lalu widget. Daftar pasien, target, dan grafik tetap memakai kartu aslinya di bawah.
export const PulauBeranda = ({ therapist, sapa, nama, motivasi, now, rows, done, soapActive, soapLoaded, soapPending, ttvActive, hari }) => {
  const nav = useNavigate(); const [rinci, setRinci] = useState(false); const terisi = rows.filter((s) => s.hasTtv).length; const n = rows.length || 1; const pakai = soapActive && soapLoaded;
  // Home Program butuh portal pasien, jadi klinik selain Kaffah tetap memakai Izin dan Gerak.
  const cepat = therapist?.clinic_id === KAFFAH_CLINIC_ID ? [['Home program', Dumbbell, '/therapist/home-program', 0, 'Home Program'], ['Anatomi 3D', Bone, '/therapist/anatomi-3d', 0, '3D Anatomi']] : [['Ajukan izin', PlaneTakeoff, '/therapist/leave', 0, 'Izin'], ['Analisis gerak', Activity, '/therapist/analisis-gerak', 0, 'Gerak']];
  const tombol = [['Kalender booking', CalendarDays, '/therapist/booking', 0, 'Jadwal'], ['Evaluasi SOAP', ClipboardCheck, '/therapist/records', pakai ? soapPending : 0, 'SOAP'], ...cepat];
  const cincin = [['Sesi', done, 'var(--mk1)'], ...(pakai ? [['SOAP', rows.length - soapPending, 'var(--mk2)']] : []), ...(pakai && ttvActive ? [['TTV', terisi, 'var(--mk3)']] : [])];
  return (
    <section className="ph" aria-label="Ringkasan hari ini">
      <div className="mk-sapa"><h1>{sapa}, {nama}</h1><p>{motivasi}</p></div>
      <div className="pw-grid">
        <div className="pw pw-kontrol">{tombol.map(([l, I, p, b, k]) => <motion.button key={l} type="button" whileTap={{ scale: 0.9 }} transition={pegas} data-nada={nada(p)} onClick={() => nav(p)} aria-label={b ? `${l}, ${b} belum lengkap` : l} title={l}><span><I />{b > 0 && <em>{b}</em>}</span><small>{k}</small></motion.button>)}</div>
        <motion.button type="button" whileTap={{ scale: 0.97 }} transition={pegas} className="pw pw-ring" onClick={() => setRinci(true)} aria-haspopup="dialog" aria-label={`Rincian hari ini: ${cincin.map(([l, v]) => `${l} ${v} dari ${rows.length}`).join(', ')}`}>
          <span className="pw-cincin"><svg viewBox="0 0 120 120" aria-hidden="true">{cincin.map(([l, v, c], i) => <Ring key={l} r={52 - i * 15} v={v / n} c={c} />)}</svg></span>
          <span className="pw-legenda">{cincin.map(([l, v, c]) => <span key={l}><small><i style={{ background: c }} />{l}</small><b>{v}/{rows.length}</b></span>)}</span>
        </motion.button>
        <Hitung rows={rows} now={now} />
        <Kalender now={now} therapist={therapist} />
      </div>
      <KelengkapanHariIni buka={rinci} onTutup={() => setRinci(false)} rows={rows} hari={hari} soap={pakai} ttv={pakai && ttvActive} />
    </section>);
};

const JUDUL = { '/therapist/booking': ['Kalender', 'Jadwal sesi dan slot kosong Anda.'], '/therapist/appointments': ['Riwayat Pasien', 'Kunjungan yang pernah Anda tangani.'], '/therapist/records': ['Evaluasi Pasien', 'SOAP yang perlu dilengkapi.'], '/therapist/leave': ['Izin', 'Ajukan izin dan pantau persetujuannya.'], '/therapist/remuneration': ['Remunerasi', 'Pencapaian Anda pada periode ini.'], '/therapist/drive-upload': ['Dokumen', 'Unggah konten dan lihat dokumen kerja.'] };
export const JudulPulau = ({ path }) => { const j = JUDUL[path.replace(/\/$/, '').replace(/^\/admin\/as-therapist/, '/therapist')]; return j ? <div className="mk-sapa pl-judul"><h1>{j[0]}</h1><p>{j[1]}</p></div> : null; };
