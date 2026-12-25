import React from 'react';
import MiniChart from './MiniChart';
import RepChart from './RepChart';

const STATUS = {
  ok: { label: 'Dalam batas', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  warn: { label: 'Perhatian', cls: 'bg-amber-50 text-amber-800 border-amber-300' },
  high: { label: 'Perlu dicek', cls: 'bg-red-50 text-red-700 border-red-300' },
  info: { label: 'Info', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
};

const fmt = (v) => (v == null || v === '' ? '-' : typeof v === 'number' ? String(v).replace('.', ',') : v);

export const Metric = ({ m }) => {
  const s = STATUS[m.status] || STATUS.info;
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-app-ink">{m.label}</div>
        {m.hint ? <div className="mt-0.5 text-xs leading-snug text-app-muted">{m.hint}</div> : null}
      </div>
      <div className="shrink-0 text-right">
        <div className="text-base font-extrabold text-app-ink">{fmt(m.value)}<span className="ml-1 text-xs font-semibold text-app-muted">{m.unit}</span></div>
        <span className={`mt-0.5 inline-block rounded-full border px-2 py-px text-[11px] font-bold ${s.cls}`}>{s.label}</span>
      </div>
    </li>
  );
};

// Hasil satu analisis: ringkasan dan grafik di kiri, daftar ukuran di kanan bila layarnya lebar, lalu catatan.
const ResultView = ({ result }) => {
  const { metrics = [], series, notes = [], quality } = result;
  const flagged = metrics.filter((m) => m.status === 'warn' || m.status === 'high');
  return (
    <div className="space-y-3">
      {metrics.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-app-border bg-white p-5 text-sm text-app-muted">{notes[0] || 'Tidak ada hasil.'}</div>
      ) : (
        <div className="space-y-3 md:grid md:grid-cols-2 md:items-start md:gap-3 md:space-y-0 lg:block lg:space-y-3 xl:grid xl:space-y-0">
          <div className="min-w-0 space-y-3">
            <div className="rounded-[24px] border border-app-border bg-white p-4">
              <div className="text-sm font-extrabold text-app-ink">
                {flagged.length === 0 ? 'Semua ukuran utama dalam batas' : `${flagged.length} ukuran perlu perhatian`}
              </div>
              {flagged.length > 0 && (
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {flagged.map((m) => (
                    <li key={m.key} className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS[m.status].cls}`}>{m.label}: {fmt(m.value)}{m.unit ? ` ${m.unit}` : ''}</li>
                  ))}
                </ul>
              )}
            </div>
            {series?.signal && (
              <div className="rounded-[24px] border border-app-border bg-white p-4">
                <div className="mb-2 text-sm font-extrabold text-app-ink">Gerakan sepanjang rekaman</div>
                <RepChart series={series} />
              </div>
            )}
            {series && !series.signal && (
              <div className="rounded-[24px] border border-app-border bg-white p-4">
                <div className="mb-2 text-sm font-extrabold text-app-ink">Sudut lutut sepanjang rekaman</div>
                <MiniChart series={series} />
              </div>
            )}
            {series?.reps?.length > 0 && (
              <div className="rounded-[24px] border border-app-border bg-white p-4">
                <div className="mb-2 text-sm font-extrabold text-app-ink">Per repetisi</div>
                <ul className="divide-y divide-app-border">
                  {series.reps.map((r) => (
                    <li key={r.n} className="flex items-start gap-3 py-2">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-app-soft text-xs font-extrabold text-app-accent">{r.n}</span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-app-ink">{String(r.depth).replace('.', ',')}{series.unit === '°' ? '°' : ''} · turun {String(r.down).replace('.', ',')} dtk · naik {String(r.up).replace('.', ',')} dtk</div>
                        {r.flags?.length > 0
                          ? <div className="text-xs font-semibold text-amber-800">{r.flags.join(', ')}</div>
                          : <div className="text-xs text-emerald-700">Baik</div>}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="rounded-[24px] border border-app-border bg-white px-4 py-1">
            <ul className="divide-y divide-app-border">{metrics.map((m) => <Metric key={m.key} m={m} />)}</ul>
          </div>
        </div>
      )}
      {(notes.length > 0 || quality) && (
        <div className="space-y-1 rounded-[24px] bg-app-soft/60 p-4 text-xs leading-relaxed text-app-muted">
          {quality?.fps ? <p>Rekaman {quality.duration} dtk, {quality.fps} frame/dtk, {Math.round((quality.used / quality.total) * 100)}% frame terbaca.</p> : null}
          {notes.slice(metrics.length === 0 ? 1 : 0).map((n) => <p key={n}>{n}</p>)}
          <p>Alat skrining, bukan diagnosis. Pengukuran dua dimensi.</p>
        </div>
      )}
    </div>
  );
};

export default ResultView;
