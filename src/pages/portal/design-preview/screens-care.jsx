import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CalendarCheck, Check, ChevronLeft, ClipboardList, Clock, MessageCircle, Paperclip, Send, ShieldCheck, Users } from 'lucide-react';
import { Avatar, Btn, Card, CardHead, Chip, Dropdown, Empty, Field, Note, Pill, Sheet, Skeleton, Source, Tabs } from './kit';
import { PainScale, painTone } from './screens-exercise';
import { ErrorBlock } from './screens-main';
import { portalApi } from '@/lib/patientPortal';
import { SOURCES, dayOf, dotTime, fmtDate, fmtTime, initials, shortName } from './data';

const TAGS = ['Nyeri saat berjalan', 'Kaku pagi hari', 'Bengkak', 'Nyeri naik tangga', 'Terasa lemah', 'Sulit tidur'];
// Pilihan area tubuh hanyalah opsi antarmuka; hasilnya disimpan ke larik `tags` yang sudah ada ("Area: ..."), tanpa kolom baru.
const BODY = ['Leher', 'Bahu', 'Punggung atas', 'Punggung bawah', 'Pinggul', 'Lutut', 'Pergelangan kaki', 'Siku', 'Pergelangan tangan', 'Lainnya'];
const PAIN_WORDS = ['Tidak nyeri', 'Sangat ringan', 'Ringan', 'Ringan', 'Sedang', 'Sedang', 'Cukup berat', 'Berat', 'Berat', 'Sangat berat', 'Tak tertahankan'];

export const ComplaintScreen = ({ c, params }) => {
  const [tab, setTab] = useState(params?.tab || 'lapor');
  const hist = c.feedbackList;
  const [vas, setVas] = useState(null); const [areas, setAreas] = useState([]); const [tags, setTags] = useState([]); const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false); const [sent, setSent] = useState(false); const [sel, setSel] = useState(null);
  const toggle = (arr, set, v) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const submit = async (e) => {
    e.preventDefault(); if (vas == null) return;
    setBusy(true);
    const ok = await c.act.submitFeedback(vas, [...areas.map((a) => `Area: ${a}`), ...tags], msg.trim());
    setBusy(false);
    if (ok) { setVas(null); setAreas([]); setTags([]); setMsg(''); setSent(true); }
  };
  return (
    <>
      <div className="kx-hello"><h1>Bagaimana kondisi Anda hari ini?</h1><p className="t-body t-2">Laporan Anda dibaca terapis sebelum sesi berikutnya.</p></div>
      <Tabs value={tab} onChange={setTab} label="Keluhan" options={[['lapor', 'Lapor keluhan'], ['riwayat', `Riwayat (${hist.length})`]]} />
      {tab === 'lapor' && (sent ? (
        <Card className="stack" style={{ textAlign: 'center', alignItems: 'center', maxWidth: 520, margin: '0 auto', width: '100%' }}>
          <span className="kx-ck" style={{ background: 'var(--teal)', borderColor: 'var(--teal)', color: '#fff', width: 64, height: 64, display: 'grid' }}><Check size={32} strokeWidth={3} /></span>
          <h2>Laporan terkirim</h2><p className="t-body t-2">Terapis akan membacanya sebelum sesi berikutnya. Bila nyeri memburuk, kabari lewat Chat.</p>
          <div className="row" style={{ width: '100%' }}><Btn variant="line" block onClick={() => setSent(false)}>Kirim laporan lain</Btn><Btn block onClick={() => c.nav('chat')}>Buka chat</Btn></div>
        </Card>
      ) : (
        <form className="kx-grid g21" onSubmit={submit}>
          <Card className="stack" style={{ gap: 24 }}>
            <Field label="Seberapa nyeri saat ini?">
              <div className="row" style={{ marginBottom: 12, alignItems: 'baseline' }} aria-live="polite"><span className="display">{vas == null ? '–' : vas}</span><span className="t-body t-2">{vas == null ? 'Pilih angka di bawah' : PAIN_WORDS[vas]}</span></div>
              <PainScale value={vas} onChange={setVas} />
            </Field>
            <Field label="Area yang terasa nyeri"><div className="kx-chips">{BODY.map((b) => <Chip key={b} on={areas.includes(b)} onClick={() => toggle(areas, setAreas, b)}>{b}</Chip>)}</div></Field>
            <Field label="Yang Anda rasakan"><div className="kx-chips">{TAGS.map((t) => <Chip key={t} on={tags.includes(t)} onClick={() => toggle(tags, setTags, t)}>{t}</Chip>)}</div></Field>
            <Field label="Cerita singkat (opsional)"><textarea className="kx-textarea" maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Misalnya: nyeri muncul setelah menyetir 1 jam." /></Field>
          </Card>
          <div className="stack">
            <Card>
              <CardHead icon={Camera} title="Lampiran foto" />
              <p className="t-sm t-2" style={{ marginBottom: 12 }}>Belum didukung: fungsi pengiriman laporan saat ini hanya menerima nilai nyeri, label, dan teks. Tombol dinonaktifkan agar tidak menjanjikan fitur yang belum ada.</p>
              <Btn variant="line" block icon={Camera} disabled>Tambah foto</Btn>
              <div style={{ marginTop: 10 }}><Source fn={`${SOURCES.feedback.fn} (tanpa lampiran)`} /></div>
            </Card>
            <Btn variant="blue" size="lg" block type="submit" disabled={busy || vas == null} icon={Send}>{busy ? 'Mengirim…' : 'Kirim ke terapis'}</Btn>
            {vas != null && vas >= 7 && <Note tone="err" icon={ShieldCheck}>Nyeri berat? Kabari terapis lewat Chat agar segera ditindaklanjuti.</Note>}
          </div>
        </form>
      ))}
      {tab === 'riwayat' && (
        c.status.feedback === 'error' ? <ErrorBlock c={c} keys="feedback" /> :
        hist.length === 0 ? <Empty icon={ClipboardList} title="Belum ada laporan" text="Laporan yang Anda kirim akan tampil di sini." source={SOURCES.feedback.fn} /> : (
          <Card>
            <CardHead icon={ClipboardList} title="Riwayat laporan" sub="Ketuk untuk detail" />
            <ul className="kx-tl">{hist.map((f) => (
              <li key={f.at} className={`click ${f.vas >= 7 ? '' : 'done'}`} onClick={() => setSel(f)}>
                <div className="row"><h4 className="sp">{fmtDate(f.at, { day: 'numeric', month: 'long', year: 'numeric' })} · {fmtTime(f.at)}</h4>{f.local && <Pill tone="mute">Contoh lokal</Pill>}<Pill tone={f.vas >= 7 ? 'err' : f.vas >= 4 ? 'warn' : 'ok'}>Nyeri {f.vas}/10</Pill></div>
                <p className="t-sm t-2" style={{ marginTop: 4 }}>{[(f.tags || []).join(', '), f.message].filter(Boolean).join('. ') || 'Tanpa catatan.'}</p>
              </li>))}</ul>
          </Card>
        )
      )}
      <Sheet open={!!sel} onClose={() => setSel(null)} title="Detail laporan">
        {sel && <div className="stack"><p className="t-sm t-2">{fmtDate(sel.at, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, {fmtTime(sel.at)}</p>
          <div className="row"><span className="display">{sel.vas}</span><span className="t-body t-2">/10 · {PAIN_WORDS[sel.vas]}</span></div>
          {(sel.tags || []).length > 0 && <div className="kx-chips">{sel.tags.map((t) => <Pill key={t} tone="mute">{t}</Pill>)}</div>}
          <p className="t-body" style={{ whiteSpace: 'pre-line' }}>{sel.message || 'Tanpa catatan.'}</p></div>}
      </Sheet>
    </>
  );
};

// ---------------------------------------------------------------- Chat
export const TherapistCard = ({ c }) => {
  const name = c.data.home?.therapist;
  const prof = (c.data.bookingOptions?.therapists || []).find((t) => shortName(t.name) === shortName(name));
  return (
    <Card>
      <div className="row" style={{ gap: 14 }}>
        <Avatar name={shortName(name || c.data.home?.clinic?.name || '').replace(/^Ft\.?\s*/i, '')} src={prof?.avatar_url} size="lg" navy={!prof?.avatar_url} />
        <div className="sp"><h3>{name ? shortName(name) : 'Terapis Anda'}</h3><p className="t-sm t-2">{prof?.specialization || 'Fisioterapis'}</p></div>
      </div>
      <hr className="kx-divider" />
      <p className="t-sm t-2"><Clock size={14} style={{ verticalAlign: -2, marginRight: 6 }} />Balasan datang saat terapis bertugas.</p>
      <p className="t-xs t-2" style={{ marginTop: 8 }}>Status online tidak tersedia dari sistem (belum ada sumber data kehadiran), jadi tidak ditampilkan.</p>
    </Card>
  );
};

export const ChatScreen = ({ c }) => {
  const msgs = c.messageList; const [text, setText] = useState(''); const box = useRef(null); const n = useRef(0);
  const [err, setErr] = useState('');
  useEffect(() => { if (box.current && msgs.length !== n.current) box.current.scrollTop = box.current.scrollHeight; n.current = msgs.length; }, [msgs]);
  const send = async (e, quick) => {
    if (e) e.preventDefault();
    const body = (quick || text).trim(); if (!body) return;
    setText(''); setErr('');
    const ok = await c.act.sendMessage(body);
    if (!ok) { setErr('Pesan gagal dikirim.'); setText(body); }
  };
  const th = c.data.home?.therapist;
  let lastDay = '';
  return (
    <div className="kx-chat" role="region" aria-label="Chat dengan fisioterapis">
      <div className="row" style={{ padding: 14, borderBottom: '1px solid var(--border)' }}>
        <Avatar name={shortName(th || '').replace(/^Ft\.?\s*/i, '')} navy /><div className="sp"><h3>{th ? shortName(th) : 'Terapis Anda'}</h3><p className="t-xs t-2">Terapis Anda · balasan datang saat terapis bertugas</p></div>
      </div>
      <div className="kx-msgs" ref={box}>
        {c.status.messages === 'error' ? <ErrorBlock c={c} keys="messages" title="Chat belum bisa dimuat" /> : !c.data.messages ? <Skeleton h={48} w="60%" r={18} /> : msgs.length === 0 ? <Empty icon={MessageCircle} title="Belum ada pesan" text="Tulis pertanyaan Anda di bawah." source={SOURCES.messages.fn} /> : null}
        {msgs.map((m, i) => {
          const day = fmtDate(m.at, { day: 'numeric', month: 'long', year: 'numeric' }); const show = day !== lastDay; lastDay = day;
          return (<React.Fragment key={i}>{show && <div className="kx-day">{day}</div>}
            <div className={`kx-bub ${m.sender === 'patient' ? 'me' : 'them'}`}>{m.body}<small>{fmtTime(m.at)}{m.local ? ' · contoh lokal' : ''}</small></div></React.Fragment>);
        })}
      </div>
      {err && <p className="t-sm" style={{ color: '#B4444B', padding: '8px 16px' }} role="alert">{err}</p>}
      <div className="kx-quick">{['Nyeri bertambah', 'Tanya soal latihan', 'Minta ubah jadwal'].map((q) => <button key={q} type="button" className="kx-chip" onClick={() => send(null, q)}>{q}</button>)}</div>
      <form className="kx-compose" onSubmit={send}>
        <button type="button" className="kx-ibtn" disabled aria-label="Lampiran belum didukung" title="Lampiran belum didukung oleh chat portal saat ini"><Paperclip size={20} /></button>
        <input className="kx-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={th ? `Tulis pesan untuk ${shortName(th).split(' ')[0]}` : 'Tulis pesan'} aria-label="Pesan" maxLength={2000} />
        <button className="kx-btn blue" style={{ width: 44, padding: 0 }} aria-label="Kirim" disabled={!text.trim()}><Send size={18} /></button>
      </form>
    </div>
  );
};

// ---------------------------------------------------------------- Booking
const StepBar = ({ step, onGo }) => (
  <div className="kx-stepbar" aria-label="Langkah booking">
    {[['Fisioterapis', Users], ['Tanggal & jam', CalendarCheck], ['Konfirmasi', Check]].map(([l], i) => (
      <React.Fragment key={l}>{i > 0 && <span className="ln" />}
        <button type="button" className={`s ${step === i + 1 ? 'on' : step > i + 1 ? 'ok' : ''}`} onClick={() => step > i + 1 && onGo(i + 1)} disabled={step <= i + 1}><i>{step > i + 1 ? <Check size={13} strokeWidth={3} /> : i + 1}</i><span>{l}</span></button></React.Fragment>))}
  </div>
);

export const BookingScreen = ({ c, params }) => {
  const { data, status, features } = { data: c.data, status: c.status, features: c.data.features };
  const opts = data.bookingOptions; const slots = data.bookingSlots;
  const [step, setStep] = useState(params?.step || 1);
  const [tid, setTid] = useState(null); const [date, setDate] = useState(null); const [pick, setPick] = useState(null);
  const [note, setNote] = useState(''); const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  const therapists = useMemo(() => [...(opts?.therapists || [])].sort((a, b) => (b.id === opts?.last_therapist_id) - (a.id === opts?.last_therapist_id)), [opts]);
  // Pilihan awal mengikuti aturan portal produksi: terapis terakhir yang punya slot, lalu tanggal terdekat.
  useEffect(() => {
    if (!opts || !slots) return;
    const has = (id) => slots.some((x) => x.therapist_id === id);
    const first = therapists.find((t) => has(t.id));
    const id = opts.last_therapist_id && has(opts.last_therapist_id) ? opts.last_therapist_id : first?.id || opts.last_therapist_id || null;
    setTid((cur) => cur || id);
    const d = [...new Set(slots.filter((x) => x.therapist_id === id).map((x) => x.date))].sort()[0] || null;
    setDate((cur) => cur || d);
    if (params?.step === 3) setPick((cur) => cur || slots.filter((x) => x.therapist_id === id && x.date === d)[0]?.start || null);
  }, [opts, slots, therapists, params?.step]);

  if (status.bookingOptions === 'error' || status.bookingSlots === 'error') return <ErrorBlock c={c} keys={['bookingOptions', 'bookingSlots']} title="Jadwal belum bisa dimuat" />;
  if (features && features.booking_enabled !== true) return <Empty icon={CalendarCheck} title="Booking mandiri belum diaktifkan" text="Klinik ini belum mengaktifkan booking dari portal. Hubungi klinik lewat Chat untuk mengatur jadwal." source={SOURCES.features.fn} action={<Btn variant="soft" onClick={() => c.nav('chat')}>Buka chat</Btn>} />;
  if (!opts || !slots) return <><Skeleton h={32} w="50%" /><Skeleton h={90} r={18} /><Skeleton h={90} r={18} /></>;

  const mine = slots.filter((x) => x.therapist_id === tid);
  const countOn = (d) => mine.filter((x) => x.date === d).length;
  const onDay = mine.filter((x) => x.date === date);
  const tName = (id) => shortName(therapists.find((t) => t.id === id)?.name);
  const othersOnDay = therapists.filter((t) => t.id !== tid && slots.some((x) => x.date === date && x.therapist_id === t.id));
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d.toLocaleDateString('sv-SE'); });
  const lead = (dayOf(days[0]).getDay() + 6) % 7; // minggu mulai Senin
  const chooseT = (id) => { setTid(id); setPick(null); const d = [...new Set(slots.filter((x) => x.therapist_id === id).map((x) => x.date))].sort(); if (!d.includes(date)) setDate(d[0] || date); };
  const t = therapists.find((x) => x.id === tid);
  const confirm = async () => {
    const summary = { date, time: pick, therapist: shortName(t?.name) };
    if (!c.live) { setDone(summary); return; }
    setBusy(true); setErr('');
    try { await portalApi.book(c.session, tid, date, pick, note.trim()); setNote(''); setDone(summary); c.reload(['home', 'bookingSlots']); }
    catch (e) {
      if (e.sessionInvalid) c.onInvalid?.();
      else { setErr(e.message || 'Booking gagal. Coba lagi.'); setPick(null); setStep(2); c.reload(['bookingSlots']); }
    }
    setBusy(false);
  };

  if (done) {
    return (
      <Card className="stack" style={{ textAlign: 'center', alignItems: 'center', maxWidth: 520, margin: '0 auto', width: '100%' }}>
        <span className="kx-ck" style={{ background: 'var(--teal)', borderColor: 'var(--teal)', color: '#fff', width: 64, height: 64, display: 'grid' }}><CalendarCheck size={30} /></span>
        <h2>Jadwal terbooking</h2><p className="display" style={{ fontSize: 24, lineHeight: '30px' }}>{fmtDate(done.date, { weekday: 'long', day: 'numeric', month: 'long' })}, {dotTime(done.time)}</p>
        <p className="t-body t-2">Bersama {done.therapist}.</p>
        {c.live ? <Note tone="info" icon={ShieldCheck}>Jadwal Anda sudah tercatat di klinik. Terapis akan menyiapkan sesi Anda.</Note> : <Note tone="info" icon={ShieldCheck}>Pratinjau desain: booking ini disimulasikan dan <b>tidak</b> dibuat di sistem klinik.</Note>}
        <Btn block onClick={() => c.nav('home')}>Kembali ke beranda</Btn>
      </Card>
    );
  }
  return (
    <>
      <div className="kx-hello"><h1>Booking jadwal</h1><p className="t-body t-2">Pilih fisioterapis, hari, dan jam terapi berikutnya.</p></div>
      <StepBar step={step} onGo={setStep} />
      {step === 1 && (
        <div className="stack">
          {therapists.length === 0 ? <Empty icon={Users} title="Belum ada fisioterapis tersedia" source={SOURCES.bookingOptions.fn} /> : (
            <div className="kx-grid g2">{therapists.map((x) => {
              const n = slots.filter((s) => s.therapist_id === x.id).length;
              return (
                <button key={x.id} className="kx-pick" aria-pressed={x.id === tid} onClick={() => chooseT(x.id)}>
                  <Avatar name={shortName(x.name)} src={x.avatar_url} size="lg" /><span className="sp"><b className="t-body" style={{ display: 'block' }}>{shortName(x.name)}</b>
                    <span className="t-sm t-2">{x.id === opts.last_therapist_id ? 'Terakhir menangani Anda' : x.specialization || 'Fisioterapis'}</span>
                    <span style={{ display: 'block', marginTop: 6 }}><Pill tone={n ? 'teal' : 'mute'}>{n ? `${n} slot 14 hari` : 'Penuh'}</Pill></span></span>
                  {x.id === tid && <Check size={20} color="#2586B8" />}
                </button>);
            })}</div>
          )}
          <Btn size="lg" disabled={!tid} onClick={() => setStep(2)}>Lanjut pilih tanggal</Btn>
        </div>
      )}
      {step === 2 && (
        <div className="kx-grid g21">
          <Card>
            <CardHead title="Pilih tanggal" sub={t ? `Jadwal ${shortName(t.name)} · 14 hari ke depan` : undefined} action={<Btn variant="soft" size="sm" onClick={() => setStep(1)}>Ganti terapis</Btn>} />
            <div className="kx-cal" role="group" aria-label="Pilih tanggal">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => <span className="h" key={d}>{d}</span>)}
              {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
              {days.map((d) => { const n = countOn(d); return (
                <button key={d} className={n ? 'has' : ''} disabled={!n} aria-pressed={date === d} aria-label={`${fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' })}, ${n ? `${n} slot` : 'penuh'}`} onClick={() => { setDate(d); setPick(null); }}>{dayOf(d).getDate()}</button>); })}
            </div>
            <p className="t-xs t-2" style={{ marginTop: 12 }}><i style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'var(--teal)', marginRight: 6 }} />Titik hijau = ada slot kosong</p>
          </Card>
          <Card>
            <CardHead icon={Clock} title={date ? fmtDate(date, { weekday: 'long', day: 'numeric', month: 'short' }) : 'Jam tersedia'} sub={date ? (onDay.length ? `${onDay.length} jam tersedia` : 'Tidak ada jam') : undefined} />
            {!tid || !date ? <Empty icon={CalendarCheck} title="Belum ada jadwal kosong" text="Semua slot dua minggu ke depan terisi. Hubungi klinik lewat Chat agar dicarikan jadwal." source={SOURCES.bookingSlots.fn} /> : onDay.length > 0 ? (
              <div className="kx-slots">{onDay.map((x) => <button key={x.start} aria-pressed={pick === x.start} onClick={() => setPick(x.start)}>{dotTime(x.start)}</button>)}</div>
            ) : (
              <div className="stack-s"><p className="t-body">Jadwal {tName(tid)} penuh di tanggal ini.</p>{othersOnDay.map((x) => <Btn key={x.id} variant="line" block onClick={() => chooseT(x.id)}>Lihat jadwal {shortName(x.name)}</Btn>)}</div>
            )}
            <Btn block style={{ marginTop: 16 }} disabled={!pick} onClick={() => setStep(3)}>Lanjut konfirmasi</Btn>
          </Card>
        </div>
      )}
      {step === 3 && (
        <div className="kx-grid g2">
          <Card>
            <CardHead icon={CalendarCheck} title="Ringkasan booking" />
            {!pick ? <Empty title="Belum memilih jam" action={<Btn variant="soft" onClick={() => setStep(2)}>Pilih jam</Btn>} /> : (
              <div className="stack-s">
                <div className="row"><Avatar name={shortName(t?.name)} src={t?.avatar_url} /><div className="sp"><b>{shortName(t?.name)}</b><p className="t-sm t-2">{t?.specialization || 'Fisioterapis'}</p></div></div>
                <hr className="kx-divider" style={{ margin: '8px 0' }} />
                <div className="row"><CalendarCheck size={18} className="t-2" /><b className="sp">{fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b></div>
                <div className="row"><Clock size={18} className="t-2" /><b className="sp num">{dotTime(pick)}</b></div>
              </div>)}
          </Card>
          <div className="stack">
            <Card><Field label="Catatan untuk terapis (opsional)"><textarea className="kx-textarea" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Misalnya: mohon jadwal setelah pukul 16.00" /></Field></Card>
            {!c.live && <Note tone="info" icon={ShieldCheck}>Pratinjau desain: tombol di bawah menyimulasikan booking dan tidak membuat janji temu sungguhan.</Note>}
            {err && <Note tone="warn" icon={ShieldCheck}>{err}</Note>}
            <Btn variant="blue" size="lg" block disabled={!pick || busy} onClick={confirm}>{busy ? 'Memproses…' : 'Konfirmasi booking'}</Btn>
            <Btn variant="ghost" block onClick={() => setStep(2)}>Ubah tanggal / jam</Btn>
          </div>
        </div>
      )}
    </>
  );
};
