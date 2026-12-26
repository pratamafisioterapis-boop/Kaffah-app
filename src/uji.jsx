// Hanya cabang uji, tidak untuk main. Data karangan.
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Home } from 'lucide-react';
import Gaya from '@/gaya/Gaya';
import { AuthProvider } from '@/contexts/SupabaseAuthContext';
import { ThemeProvider } from '@/contexts/ThemeContext';
import { Toaster } from '@/components/ui/toaster';
import { toast } from '@/components/ui/use-toast';
import TherapistShell from '@/components/therapist/TherapistShell';
import { Pulau } from '@/gaya/Pulau';
import { cabutKabar, kabari } from '@/lib/kabarPulau';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

const M = 60000, T0 = Date.now();
const S = (id, name, mulai, akhir, x = {}) => ({ id, apptId: null, name, patientId: null, diagnosis: 'Low back pain', diagnosa: ['Low back pain'], slot: { start: T0 + mulai * M, end: T0 + akhir * M }, startedAt: new Date(T0 + mulai * M).toISOString(), endedAt: null,
  recapRef: { appointment: { appointment_date: new Date(T0 + mulai * M).toISOString(), duration_minutes: akhir - mulai } }, soapWritten: false, soapDone: false, hasDiagnosis: true, hasTtv: true, vitals: { systolic: 120, diastolic: 80, pulse: 78, spo2: 98 }, recordId: null, setelah: null, apptOpen: true, soapMissingParts: ['SOAP'], soapMissing: 'SOAP', ...x });
const ok = { soapWritten: true, soapDone: true, recordId: 'x', soapMissingParts: [], soapMissing: null };
const A = S('a', 'Muhammad Karangan Panjang Sekali', -95, -5, { ...ok, diagnosis: "Bell's palsy", diagnosa: ["Bell's palsy"] });
const A2 = S('a2', 'Contoh Dua', -190, -100, { ...ok, diagnosa: ['Low back pain'] });
const B = S('b', 'Siti Contoh Lestari', -4, 86), C = S('c', 'Budi Contoh', 100, 190);
const SK = {
  jalan: [B, C], merah: [A, C], merah2: [A2, A, C], belum: [A, B, C], jelang: [{ ...B, ...ok, slot: { start: T0 - 75 * M, end: T0 + 15 * M }, recapRef: { appointment: { appointment_date: new Date(T0 - 75 * M).toISOString(), duration_minutes: 90 } } }, C],
  tiga: [{ ...A, hasTtv: false, soapDone: false, soapMissingParts: ['TTV'], soapMissing: 'TTV' }, C], selesai: [{ ...A, setelah: { nyeri: 2 } }], kosong: [],
};
const Uji = () => {
  const [rows, setRows] = useState(SK.jalan); const [now, setNow] = useState(T0); const [dlg, setDlg] = useState(false);
  const hari = '2026-12-26'; const [baca, setBaca] = useState({ hari, list: SK.jalan });
  const pakai = (r) => { setRows(r); setBaca({ hari, list: r }); };
  const gagal = () => kabari({ id: 'gagal:1', nada: 'merah', ikon: 'gagal', tetap: true, depan: true, judul: 'SOAP belum tersimpan', ringkas: 'coba lagi', isi: 'Internet putus, ketuk untuk coba lagi', ketuk: () => { window.ulang = (window.ulang || 0) + 1; cabutKabar('gagal:1'); kabari({ id: 'soap:b', nada: 'hijau', ikon: 'cek', judul: 'SOAP tersimpan', isi: 'Siti Contoh Lestari, lanjut isi setelah terapi', sesi: 'b', ke: 'setelah', depan: true }); } });
  const T = ({ l, f }) => <button type="button" className="rounded-app-sm border bg-white p-3 text-sm" onClick={f}>{l}</button>;
  const today = { sessions: rows, baca, loading: false, soapActive: true, soapLoaded: true, ttvActive: true, now, today: hari };
  return (
    <TherapistShell navItems={[{ label: 'Dashboard', path: '/therapist', icon: 'Home' }]} iconMap={{ Home }} userName="Terapis Uji" clinicInfo={{ name: 'Klinik Uji' }} onLogout={() => {}} topSlot={<Pulau today={today} therapistId="t" />}>
      <div className="grid grid-cols-2 gap-2">
        {Object.keys(SK).map((k) => <T key={k} l={`skenario ${k}`} f={() => { setNow(Date.now()); pakai(SK[k]); }} />)}
        <T l="soap" f={() => kabari({ id: 'soap:b', nada: 'hijau', ikon: 'cek', judul: 'SOAP tersimpan', isi: 'Siti Contoh Lestari, lanjut isi setelah terapi', sesi: 'b', ke: 'setelah', depan: true })} />
        <T l="hasil" f={() => kabari({ id: 'h', nada: 'hijau', ikon: 'turun', judul: 'Nyeri 6 jadi 3', isi: 'Hasil setelah terapi Muhammad Karangan Panjang Sekali tersimpan', depan: true })} />
        <T l="tensi" f={() => pakai(rows.map((s, i) => (i ? s : { ...s, hasTtv: true })))} />
        <T l="tanpa tensi" f={() => pakai(rows.map((s) => ({ ...s, hasTtv: false })))} />
        <T l="booking" f={() => pakai([...rows, S(`n${Date.now()}`, 'Dewi Contoh', 200, 290)])} />
        <T l="pindah" f={() => pakai(rows.map((s) => (s.id === 'c' ? { ...s, slot: { start: s.slot.start + 60 * M, end: s.slot.end + 60 * M } } : s)))} />
        <T l="batal" f={() => kabari({ id: 'b', nada: 'oranye', ikon: 'batal', judul: 'Budi Contoh batal 15.30', isi: 'Slotnya kosong lagi' })} />
        <T l="sisa 10" f={() => { setNow(B.slot.end - 9.5 * M); }} />
        <T l="gagal" f={gagal} />
        <T l="toast" f={() => toast({ title: 'TTV tersimpan' })} />
        <T l="dialog" f={() => setDlg(true)} />
      </div>
      {Array.from({ length: 14 }, (_, i) => <div key={i} className="mt-4 rounded-app-lg border border-slate-200 bg-white p-6 text-sm">Kartu {i + 1}</div>)}
      <T l="gagal dari bawah" f={gagal} /> <T l="soap dari bawah" f={() => kabari({ id: 'soap:b', nada: 'hijau', ikon: 'cek', judul: 'SOAP tersimpan', isi: 'Siti Contoh Lestari', sesi: 'b', depan: true })} />
      <Dialog open={dlg} onOpenChange={setDlg}><DialogContent aria-describedby={undefined}><DialogTitle>Dialog uji</DialogTitle><T l="soap di dialog" f={() => kabari({ id: 'soap:d', nada: 'hijau', ikon: 'cek', judul: 'SOAP dari dialog', isi: 'Menunggu dialog ditutup' })} /></DialogContent></Dialog>
    </TherapistShell>
  );
};

// Lebar HP: isi dirender ke dalam iframe selebar itu, jadi vw dan media query ikut lebarnya.
const Bingkai = ({ lebar, children }) => {
  const [el, setEl] = useState(null); const [badan, setBadan] = useState(null);
  useEffect(() => {
    if (!el) return undefined; const d = el.contentDocument;
    const salin = () => { d.head.innerHTML = ''; document.querySelectorAll('style, link[rel=stylesheet]').forEach((n) => d.head.append(d.importNode(n, true))); Object.assign(d.documentElement.dataset, document.documentElement.dataset); };
    salin(); const t = setTimeout(salin, 1500); const r = d.createElement('div'); r.id = 'root'; d.body.append(r); setBadan(r); return () => clearTimeout(t);
  }, [el]);
  return <><iframe ref={setEl} title="HP" style={{ width: lebar, height: 640, border: '1px solid red' }} />{badan && createPortal(children, badan)}</>;
};
const lebar = Number(new URLSearchParams(window.location.search).get('lebar'));
ReactDOM.createRoot(document.getElementById('root')).render(<BrowserRouter><AuthProvider><ThemeProvider><Gaya />{lebar ? <Bingkai lebar={lebar}><Uji /></Bingkai> : <Uji />}<Toaster /></ThemeProvider></AuthProvider></BrowserRouter>);
