import React, { useRef, useState } from 'react';
import { Bell, BookOpen, Calendar, Check, ChevronRight, Dumbbell, EyeOff, LogOut, MessageCircle, Lock, StickyNote, ShieldCheck, Smartphone, Stethoscope, Trash2, User, WifiOff, Clock, Inbox, AlertTriangle, Info } from 'lucide-react';
import InstallApp from '@/components/portal/InstallApp';
import { saveDraft } from '@/lib/patientPortal';
import { Avatar, Btn, Card, CardHead, Empty, Note, Pill, Segmented, Sheet, Skeleton, Source } from './kit';
import { SOURCES, buildNotifications, fmtDate, shortName, fmtTime } from './data';

const REASONS = {
  invalid: 'Tautan ini tidak dikenali. Minta tautan baru ke klinik Anda.',
  locked: 'Tautan terkunci karena terlalu banyak salah tanggal lahir. Hubungi klinik untuk membukanya.',
  disabled: 'Akses ke tautan ini sedang dinonaktifkan oleh klinik. Hubungi klinik jika perlu.',
  expired: 'Tautan ini sudah kedaluwarsa. Minta tautan baru ke klinik Anda.',
};
const POINTS = ['Fase dan target terapi yang jelas', 'Grafik nyeri dari sesi ke sesi', 'Chat langsung dengan terapis'];

// Gerbang login. live=true: memanggil portal_verify sungguhan (dipakai di pintu masuk pratinjau). live=false: hanya contoh tampilan,
// TIDAK mengirim tanggal lahir ke server (percobaan salah menguras jatah dan bisa mengunci tautan pasien).
export const AuthScreen = ({ branding, onVerify, live, notice }) => {
  const [v, setV] = useState({ d: '', m: '', y: '' }); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState('normal'); const refs = [useRef(), useRef(), useRef()];
  const set = (k, max, i) => (e) => { const val = e.target.value.replace(/\D/g, '').slice(0, max); setV((p) => ({ ...p, [k]: val })); if (val.length === max && refs[i + 1]) refs[i + 1].current.focus(); };
  const name = branding?.clinic_name || 'Klinik';
  const submit = async (e) => {
    e.preventDefault();
    if (v.y.length !== 4 || !v.m || !v.d) { setErr('Isi tanggal, bulan, dan tahun lahir.'); return; }
    if (!live) { setErr(''); setDemo('sent'); return; }
    setBusy(true); setErr('');
    const res = await onVerify(`${v.y}-${v.m.padStart(2, '0')}-${v.d.padStart(2, '0')}`);
    setBusy(false);
    if (res && !res.ok) setErr(res.reason === 'mismatch' ? `Tanggal lahir tidak cocok. Sisa percobaan: ${res.remaining}.` : REASONS[res.reason] || 'Tidak bisa masuk. Coba lagi.');
  };
  const blocked = !live && REASONS[demo] ? REASONS[demo] : null;
  return (
    <div className="kx-gate">
      <div className="art"><span className="ring" /><span className="ring b" />
        <div className="row" style={{ position: 'relative' }}><span className="kx-avatar navy" style={{ background: 'rgba(255,255,255,.12)' }}>{branding?.logo_url ? <img src={branding.logo_url} alt="" /> : name[0]}</span><b style={{ fontSize: 17 }}>{name}</b></div>
        <h1 style={{ position: 'relative' }}>Pemulihan Anda punya peta.</h1>
        <p style={{ color: '#CFE6F3', position: 'relative', maxWidth: 440 }} className="t-body">Lihat fase pemulihan, target yang sedang dikejar, dan latihan hari ini, langsung dari terapis Anda.</p>
        <ul style={{ margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10, position: 'relative' }}>{POINTS.map((t) => <li key={t}><i><Check size={13} strokeWidth={3} /></i>{t}</li>)}</ul>
      </div>
      <div className="form">
        <div className="panel">
          {!live && <Segmented value={demo === 'sent' ? 'normal' : demo} onChange={(x) => { setDemo(x); setErr(x === 'mismatch' ? 'Tanggal lahir tidak cocok. Sisa percobaan: 2.' : ''); }} label="Contoh status" options={[['normal', 'Normal'], ['mismatch', 'Salah'], ['locked', 'Terkunci'], ['expired', 'Kedaluwarsa']]} />}
          {notice && <Note tone="info" icon={Info}>{notice}</Note>}
          {blocked ? <Card className="stack" style={{ textAlign: 'center', alignItems: 'center' }}><span className="kx-avatar lg" style={{ background: 'var(--err-soft)', color: '#B4444B' }}><Lock size={26} /></span><h2>Tautan tidak bisa dipakai</h2><p className="t-body t-2">{blocked}</p></Card> : (
            <form className="stack" onSubmit={submit} autoComplete="off">
              <div><h2>Masuk ke portal</h2><p className="t-body t-2" style={{ marginTop: 4 }}>Masukkan tanggal lahir Anda untuk membuka data pemulihan.</p></div>
              <div className="kx-dob">
                <label htmlFor="kx-dd">Hari<input className="kx-input" id="kx-dd" ref={refs[0]} inputMode="numeric" placeholder="HH" value={v.d} onChange={set('d', 2, 0)} /></label>
                <label htmlFor="kx-mm">Bulan<input className="kx-input" id="kx-mm" ref={refs[1]} inputMode="numeric" placeholder="BB" value={v.m} onChange={set('m', 2, 1)} /></label>
                <label htmlFor="kx-yy">Tahun<input className="kx-input" id="kx-yy" ref={refs[2]} inputMode="numeric" placeholder="TTTT" value={v.y} onChange={set('y', 4, 2)} /></label>
              </div>
              <p className="t-sm" role="alert" style={{ color: '#B4444B', minHeight: 20 }}>{err}</p>
              {demo === 'sent' && !live && <Note tone="info" icon={Info}>Pratinjau: tanggal lahir tidak dikirim ke server.</Note>}
              <Btn variant="blue" size="lg" block type="submit" disabled={busy}>{busy ? 'Memeriksa…' : 'Masuk ke portal'}</Btn>
              <p className="t-sm t-2 row" style={{ justifyContent: 'center', gap: 6 }}><Lock size={14} />Hanya Anda yang bisa membuka halaman ini</p>
            </form>
          )}
          <p className="t-xs t-2" style={{ textAlign: 'center' }}>Didukung Clinara</p>
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- Profil
export const ProfileScreen = ({ c }) => {
  const h = c.data.home; const ep = (c.data.progress?.history || []).find((x) => x.is_current);
  if (!h) return <Skeleton h={260} r={18} />;
  const missing = ['Nama lengkap', 'Tanggal lahir', 'Nomor telepon', 'Alamat', 'Foto profil', 'Nomor rekam medis'];
  return (
    <>
      <div className="kx-hello"><h1>Profil pasien</h1></div>
      <div className="kx-grid g21">
        <div className="stack">
          <Card>
            <div className="row" style={{ gap: 16 }}><Avatar name={h.first_name} size="lg" navy /><div className="sp"><h2>{h.first_name}</h2><p className="t-body t-2">Pasien {h.clinic?.name}</p></div></div>
            <hr className="kx-divider" />
            <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'minmax(110px,160px) 1fr', gap: '12px 16px' }} className="t-body">
              {[['Keluhan utama', h.complaint], ['Diagnosis berjalan', ep?.label], ['Onset', ep?.onset_date ? fmtDate(ep.onset_date, { day: 'numeric', month: 'long', year: 'numeric' }) : null], ['Fisioterapis', h.therapist && shortName(h.therapist)], ['Sesi selesai', h.sessions_done], ['Latihan beruntun', `${h.streak_days} hari`]].map(([k, val]) => (
                <React.Fragment key={k}><dt className="t-2">{k}</dt><dd style={{ margin: 0, fontWeight: 600 }}>{val ?? <span className="t-2" style={{ fontWeight: 400 }}>Belum tercatat</span>}</dd></React.Fragment>))}
            </dl>
            <div style={{ marginTop: 14 }}><Source fn={`${SOURCES.home.fn} · ${SOURCES.progress.fn}`} /></div>
          </Card>
        </div>
        <Card>
          <CardHead icon={EyeOff} title="Tidak tersedia di portal" sub="Fungsi portal sengaja tidak mengembalikan data ini (privasi)." />
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>{missing.map((m) => <li key={m} className="row t-body"><Lock size={14} className="t-2" /><span className="sp">{m}</span><Pill tone="mute">Tidak ditampilkan</Pill></li>)}</ul>
          <p className="t-xs t-2" style={{ marginTop: 14 }}>Perubahan data pribadi dilakukan lewat klinik.</p>
        </Card>
      </div>
    </>
  );
};

// ---------------------------------------------------------------- Notifikasi (disusun dari data nyata, bukan tabel notifikasi)
const NICON = { chat: MessageCircle, calendar: Calendar, dumbbell: Dumbbell, note: StickyNote, book: BookOpen };
export const NotificationsScreen = ({ c }) => {
  const list = buildNotifications(c.data, c.doneCount);
  const [dismissed, setDismissed] = useState([]);
  if (!c.data.home) return <Skeleton h={200} r={18} />;
  const shown = list.filter((n) => !dismissed.includes(n.id));
  return (
    <>
      <div className="kx-hello"><h1>Notifikasi</h1><p className="t-body t-2">Ringkasan hal yang butuh perhatian Anda.</p></div>
      {shown.length === 0 ? <Empty icon={Bell} title="Tidak ada yang perlu ditindaklanjuti" text="Pesan baru, jadwal, latihan tersisa, dan catatan terapis akan muncul di sini." source={SOURCES.home.fn} /> : (
        <Card className="kx-list" style={{ padding: 0 }}>{shown.map((n) => { const I = NICON[n.icon] || Bell; return (
          <div key={n.id} className="row" style={{ padding: 16, alignItems: 'flex-start' }}>
            <span className="kx-card-head ic" style={{ margin: 0, display: 'contents' }} />
            <span className="kx-avatar" style={{ background: n.tone === 'warm' ? 'var(--warm)' : n.tone === 'teal' ? 'var(--teal-soft)' : 'var(--blue-soft)', color: n.tone === 'warm' ? '#7A5A2B' : n.tone === 'teal' ? '#2C7F70' : 'var(--blue)' }}><I size={18} /></span>
            <button className="sp" style={{ textAlign: 'left' }} onClick={() => c.nav(n.go)}><b className="t-body" style={{ display: 'block' }}>{n.title}</b><span className="t-sm t-2" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{n.text}</span></button>
            <button className="kx-ibtn" style={{ width: 36, height: 36 }} aria-label="Sembunyikan" onClick={() => setDismissed((d) => [...d, n.id])}><Check size={16} /></button>
          </div>); })}</Card>
      )}
      <Note tone="info" icon={Info}>Daftar ini dibentuk dari data portal Anda saat ini (pesan belum dibaca, jadwal, latihan tersisa, catatan terapis). Belum ada tabel riwayat notifikasi atau notifikasi dorong per pasien, sehingga tidak ada notifikasi lama yang ditampilkan.</Note>
    </>
  );
};

// ---------------------------------------------------------------- Pengaturan
export const SettingsScreen = ({ c, token, branding }) => {
  const [dlg, setDlg] = useState(null);
  const clear = () => { ['draft-feedback', 'draft-chat', 'draft-booking-note'].forEach((k) => saveDraft(token, k, null)); setDlg(null); c.flash('Draf di perangkat ini dihapus'); };
  const row = (Icon, title, sub, action) => (<div className="row" style={{ padding: '14px 0' }}><span className="kx-avatar sm"><Icon size={16} /></span><div className="sp"><b className="t-body" style={{ display: 'block' }}>{title}</b><span className="t-sm t-2">{sub}</span></div>{action}</div>);
  return (
    <>
      <div className="kx-hello"><h1>Pengaturan akun</h1></div>
      <div className="kx-grid g2">
        <Card>
          <CardHead icon={Smartphone} title="Perangkat" />
          <InstallApp clinicName={branding?.clinic_name} />
          <div className="kx-list">
            {row(Trash2, 'Hapus draf di perangkat', 'Draf keluhan, chat, dan catatan booking yang belum terkirim', <Btn variant="line" size="sm" onClick={() => setDlg('draft')}>Hapus</Btn>)}
            {row(LogOut, 'Keluar dari perangkat ini', 'Anda perlu memasukkan tanggal lahir lagi', <Btn variant="danger" size="sm" onClick={() => setDlg('logout')}>Keluar</Btn>)}
          </div>
        </Card>
        <div className="stack">
          <Card>
            <CardHead icon={ShieldCheck} title="Privasi & keamanan" />
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 12 }} className="t-body">
              <li className="row" style={{ alignItems: 'flex-start' }}><Lock size={16} className="t-2" style={{ marginTop: 3 }} />Hanya pemilik tanggal lahir yang dapat membuka halaman ini.</li>
              <li className="row" style={{ alignItems: 'flex-start' }}><ShieldCheck size={16} className="t-2" style={{ marginTop: 3 }} />Sesi terikat pada tautan; klinik dapat menonaktifkannya kapan saja.</li>
            </ul>
          </Card>
          <Card>
            <CardHead icon={Bell} title="Preferensi notifikasi" />
            <Empty icon={Bell} title="Belum tersedia" text="Belum ada penyimpanan preferensi notifikasi per pasien, jadi pengaturan ini tidak ditampilkan sebagai saklar yang tidak berfungsi." source="(belum ada sumber data)" />
          </Card>
        </div>
      </div>
      <Sheet open={dlg === 'draft'} onClose={() => setDlg(null)} title="Hapus draf?"><div className="stack"><p className="t-body t-2">Isian yang belum terkirim di perangkat ini akan dihapus. Data yang sudah terkirim tidak terpengaruh.</p><div className="row"><Btn variant="line" block onClick={() => setDlg(null)}>Batal</Btn><Btn variant="danger" block onClick={clear}>Hapus draf</Btn></div></div></Sheet>
      <Sheet open={dlg === 'logout'} onClose={() => setDlg(null)} title="Keluar dari perangkat ini?"><div className="stack"><p className="t-body t-2">Anda perlu memasukkan tanggal lahir lagi untuk masuk. {c.live ? '' : 'Pada pratinjau, keluar disimulasikan dan sesi Anda tetap aktif.'}</p><div className="row"><Btn variant="line" block onClick={() => setDlg(null)}>Batal</Btn><Btn variant="danger" block onClick={() => { setDlg(null); (c.live ? c.logout() : c.flash('Keluar disimulasikan (pratinjau)')); }}>Keluar</Btn></div></div></Sheet>
    </>
  );
};

// ---------------------------------------------------------------- Katalog status
export const StatesScreen = () => (
  <>
    <div className="kx-hello"><h1>Status antarmuka</h1><p className="t-body t-2">Pola memuat, kosong, dan galat yang dipakai di seluruh portal. Berisi contoh bentuk saja, bukan data pasien.</p></div>
    <div className="kx-grid g3">
      <Card><CardHead title="Memuat" /><div className="stack-s"><Skeleton h={20} w="70%" /><Skeleton h={14} /><Skeleton h={14} w="85%" /><Skeleton h={80} r={14} /></div></Card>
      <Card><CardHead title="Kosong" /><Empty icon={Inbox} title="Belum ada data" text="Teks menjelaskan kapan data akan muncul." source="portal_get_…" /></Card>
      <Card><CardHead title="Galat jaringan" /><Empty icon={WifiOff} title="Data belum bisa dimuat" text="Periksa koneksi lalu coba lagi. Data Anda tetap aman tersimpan." action={<Btn variant="soft">Coba lagi</Btn>} /></Card>
    </div>
    <div className="kx-grid g2">
      <Note tone="err" icon={AlertTriangle}>Sesi berakhir: pasien dikembalikan ke layar tanggal lahir.</Note>
      <Note tone="ok" icon={Check}>Berhasil: umpan balik singkat tanpa menutup konteks.</Note>
      <Note icon={AlertTriangle}>Peringatan: informasi yang perlu dibaca sebelum melanjutkan.</Note>
      <Note tone="info" icon={Info}>Info: penjelasan netral.</Note>
    </div>
  </>
);
