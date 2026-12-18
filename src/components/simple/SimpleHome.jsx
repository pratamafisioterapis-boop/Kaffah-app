import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Loader2, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { attentionFlags, formatPostopAge, cleanProcedureName } from '@/lib/postop';
import PatientQuickSearch from '@/components/simple/PatientQuickSearch';

const AVATAR_TONES = ['#DAEBE2', '#F6E7C8', '#DCE6F2', '#EAD9E6', '#E3E8D3'];
const initials = (n) => String(n || '?').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
const toneOf = (n) => AVATAR_TONES[[...String(n || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length];
const clock = (ms) => new Date(ms).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Makassar' }).replace('.', ':');
const greeting = (h) => (h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam');

export const Avatar = ({ name, size = 44 }) => (
  <span
    className="flex shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-app-ink"
    style={{ width: size, height: size, background: toneOf(name) }}
    aria-hidden="true"
  >
    {initials(name)}
  </span>
);

// Beranda mode sport medicine ("Satu Tangan"): sapaan, cari pasien, sesi berikutnya,
// pasien yang perlu perhatian, dan daftar sesi hari ini. Semua tombol besar, cukup satu tangan.
const SimpleHome = ({ therapist, today, overview, todayStr }) => {
  const navigate = useNavigate();
  const [attOpen, setAttOpen] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches);
  const sessions = today?.sessions || [];
  const now = today?.now || Date.now();
  const shortName = String(therapist?.name || 'Terapis').split(',')[0].trim().split(/\s+/)[0];

  const doneCount = sessions.filter((s) => s.endedAt).length;
  const nextUp = sessions.find((s) => !s.endedAt && s.startedAt) || sessions.find((s) => !s.endedAt);
  const openSession = (s) => navigate(`/therapist/sesi/${s.id}`);

  const attention = useMemo(() => {
    const { episodes = [], lastMeasured = {}, activity = {}, nextVisit = {} } = overview || {};
    return episodes
      .filter((e) => e.status === 'active')
      .map((e) => ({ e, flags: attentionFlags(e, { lastMeasured: lastMeasured[e.id], activity: activity[e.patient_id], nextVisit: nextVisit[e.patient_id], today: todayStr }) }))
      .filter((r) => r.flags.length > 0)
      .sort((a, b) => Math.max(...b.flags.map((f) => f.level)) - Math.max(...a.flags.map((f) => f.level)));
  }, [overview, todayStr]);

  return (
    <div className="mx-auto grid w-full max-w-2xl grid-cols-1 gap-4 pb-6 animate-in fade-in duration-200 ease-out lg:max-w-6xl lg:grid-cols-12 lg:gap-x-6 lg:gap-y-5">
      <header className="px-1 pt-1 lg:col-span-7 lg:self-end">
        <p className="text-sm font-semibold text-app-muted">
          {new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(now))}
        </p>
        <h1 className="text-[28px] font-extrabold leading-tight text-app-ink">{greeting(new Date(now).getHours())}, {shortName}</h1>
      </header>

      <div className="lg:col-span-5 lg:self-end"><PatientQuickSearch clinicId={therapist?.clinic_id} /></div>

      <div className="space-y-4 lg:col-span-7 lg:space-y-5">
      {nextUp ? (
        <section className="relative overflow-hidden rounded-[28px] bg-app-accent p-5 text-white shadow-[0_18px_40px_-18px_rgba(11,111,164,0.8)]" aria-label="Sesi berikutnya">
          <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-white/10" aria-hidden="true" />
          <p className="relative text-xs font-bold uppercase tracking-[0.14em] text-white/75">
            {nextUp.startedAt ? 'Sedang berlangsung' : 'Berikutnya'}{nextUp.slot ? ` · ${clock(nextUp.slot.start)}` : ''}
          </p>
          <h2 className="relative mt-1 text-2xl font-extrabold leading-tight">{nextUp.name}</h2>
          {nextUp.diagnosis && <p className="relative mt-0.5 text-sm text-white/80">{nextUp.diagnosis}</p>}
          <button
            type="button"
            onClick={() => openSession(nextUp)}
            className="relative mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#F4B63F] text-base font-extrabold text-[#2B2108] transition-transform active:scale-[0.98]"
          >
            <Play className="h-5 w-5 fill-current" /> {nextUp.startedAt ? 'Lanjutkan sesi' : 'Mulai sesi'}
          </button>
        </section>
      ) : (
        <section className="rounded-[28px] border border-app-border bg-white p-5">
          <p className="text-base font-bold text-app-ink">{sessions.length ? 'Semua sesi hari ini selesai 🎉' : 'Belum ada sesi hari ini'}</p>
          <p className="mt-1 text-sm text-app-muted">Cari pasien di atas untuk memulai sesi baru.</p>
        </section>
      )}

      <section aria-label="Sesi hari ini">
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 className="text-lg font-extrabold text-app-ink">Hari ini</h2>
          {sessions.length > 0 && <span className="text-sm font-semibold text-app-muted">{doneCount} dari {sessions.length} selesai</span>}
        </div>
        {sessions.length === 0 ? (
          <p className="rounded-[24px] border border-dashed border-app-border bg-white/60 p-5 text-center text-sm text-app-muted">Belum ada pasien terjadwal.</p>
        ) : (
          <ul className="space-y-2">
            {sessions.map((s) => {
              const done = !!s.endedAt;
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => openSession(s)}
                    className="flex min-h-[68px] w-full items-center gap-3 rounded-[22px] border border-app-border bg-white p-3 text-left shadow-sm transition-transform active:scale-[0.99]"
                  >
                    <Avatar name={s.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold text-app-ink">{s.name}</span>
                      <span className="block truncate text-xs text-app-muted">{s.slot ? clock(s.slot.start) : 'Tanpa jam'}{s.diagnosis ? ` · ${s.diagnosis}` : ''}</span>
                    </span>
                    <span className={cn('shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold', done ? 'bg-app-soft text-app-accent' : s.startedAt ? 'bg-[#F4B63F] text-[#2B2108]' : 'bg-app-accent text-white')}>
                      {done ? 'Selesai' : s.startedAt ? 'Lanjut' : 'Mulai'}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </div>
      <aside className="space-y-4 lg:col-span-5 lg:sticky lg:top-24 lg:self-start">
      {overview?.loading ? (
        <div className="flex justify-center p-3"><Loader2 className="h-5 w-5 animate-spin text-app-accent" /></div>
      ) : (overview?.episodes || []).some((e) => e.status === 'active') && (
        <section className="overflow-hidden rounded-[24px] bg-[#FBEFD2] text-[#3A2C08]" aria-label="Perlu perhatian">
          <button
            type="button"
            onClick={() => attention.length > 0 && setAttOpen((v) => !v)}
            className="flex min-h-[56px] w-full items-center gap-3 px-4 py-3 text-left"
            aria-expanded={attOpen}
          >
            {attention.length > 0
              ? <AlertTriangle className="h-5 w-5 shrink-0 text-[#B7791F]" />
              : <CheckCircle2 className="h-5 w-5 shrink-0 text-app-accent" />}
            <span className="flex-1 text-sm font-bold">
              {attention.length > 0 ? `${attention.length} pasien perlu perhatian` : 'Semua pasien aktif terpantau'}
            </span>
            {attention.length > 0 && <ChevronDown className={cn('h-5 w-5 transition-transform', attOpen && 'rotate-180')} />}
          </button>
          {attOpen && (
            <ul className="space-y-1 px-2 pb-2">
              {attention.slice(0, 8).map(({ e, flags }) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => navigate(`/therapist/patients/${e.patient_id}`)}
                    className="flex w-full items-center gap-3 rounded-2xl bg-white/70 p-3 text-left active:scale-[0.99]"
                  >
                    <Avatar name={e.patients?.full_name} size={40} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{e.patients?.full_name || '-'}</span>
                      <span className="block truncate text-xs opacity-75">
                        {cleanProcedureName(e.procedure_name)} · {formatPostopAge(e.surgery_date, todayStr)}
                      </span>
                      <span className="mt-1 flex flex-wrap gap-1">
                        {flags.map((f) => (
                          <span key={f.key} className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', f.level >= 2 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800')}>{f.label}</span>
                        ))}
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 opacity-50" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      </aside>
    </div>
  );
};

export default SimpleHome;
