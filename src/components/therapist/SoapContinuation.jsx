import React, { useState } from 'react';
import { cn } from '@/lib/utils';

// Alur "terapi lanjutan": pasien yang sudah punya SOAP ditanya apakah diagnosanya masih sama.
// Bila sama, S/O/P disalin dari kunjungan lalu dan terapis cukup mengisi perkembangan + menyesuaikan tindakan.

export const PROGRESS_NOTE_RE = /(^|\n)Update Perkembangan:[^\n]*/i;

export const STATUS = [
  { key: 'Membaik', active: 'border-emerald-600 bg-emerald-600 text-white' },
  { key: 'Tetap', active: 'border-slate-600 bg-slate-600 text-white' },
  { key: 'Memburuk', active: 'border-rose-600 bg-rose-600 text-white' },
];

// Sisipkan / ganti / hapus baris "Update Perkembangan" di Subjective.
export const applyProgressNote = (text, line) => {
  const base = (text || '').trim();
  if (!line) return base.replace(PROGRESS_NOTE_RE, '').trim();
  return PROGRESS_NOTE_RE.test(base)
    ? base.replace(PROGRESS_NOTE_RE, (_, lead) => `${lead}${line}`)
    : [base, line].filter(Boolean).join('\n\n');
};

// Baris "Update Perkembangan" harus satu baris: PROGRESS_NOTE_RE hanya mengganti baris pertama,
// jadi Enter di kolom catatan dijadikan spasi agar sisa baris tidak menumpuk tiap ketikan.
export const buildNoteLine = (status, note) => {
  const parts = [status, note.replace(/\s*\n+\s*/g, ' ').trim()].filter(Boolean);
  return parts.length ? `Update Perkembangan: ${parts.join('. ')}` : '';
};

/**
 * Isian perkembangan singkat di atas Subjective saat melanjutkan terapi (diagnosa sama).
 * Hasilnya satu baris "Update Perkembangan: ..." di Subjective.
 */
export const SubjectiveProgressNote = ({ subjective, onChange }) => {
  const existing = PROGRESS_NOTE_RE.exec(subjective || '')?.[0]?.replace(/^\n/, '').replace(/^Update Perkembangan:\s*/i, '') || '';
  const initialStatus = STATUS.find((s) => existing.startsWith(s.key))?.key || '';
  const [status, setStatus] = useState(initialStatus);
  const [note, setNote] = useState(initialStatus ? existing.slice(initialStatus.length).replace(/^\.\s*/, '') : existing);

  const emit = (nextStatus, nextNote) => onChange(applyProgressNote(subjective, buildNoteLine(nextStatus, nextNote)));

  return (
    <div className="mb-3 rounded-app-lg border border-app-accent/20 bg-white p-3.5">
      <h4 className="text-sm font-semibold text-slate-800">Perkembangan sejak kunjungan lalu</h4>
      <div role="group" aria-label="Kondisi keseluruhan" className="mt-2.5 grid grid-cols-3 gap-1.5">
        {STATUS.map((s) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={status === s.key}
            onClick={() => { const next = status === s.key ? '' : s.key; setStatus(next); emit(next, note); }}
            className={cn(
              'h-11 rounded-full border text-sm transition-colors active:scale-[0.97]',
              status === s.key ? cn(s.active, 'font-semibold') : 'border-slate-200 bg-white text-slate-600 hover:border-app-accent/40 hover:bg-app-soft'
            )}
          >
            {s.key}
          </button>
        ))}
      </div>
      <label htmlFor="soap-progress-note" className="sr-only">Catatan perkembangan</label>
      <textarea
        id="soap-progress-note"
        value={note}
        onChange={(e) => { setNote(e.target.value); emit(status, e.target.value); }}
        rows={2}
        placeholder="Mis. nyeri lutut berkurang, sudah bisa berjalan 10 menit tanpa tongkat"
        className="mt-2.5 block w-full resize-none rounded-app border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-base leading-relaxed text-slate-800 outline-none placeholder:text-slate-500 focus:border-app-accent-bright focus:bg-white focus:ring-2 focus:ring-app-accent/15"
      />
    </div>
  );
};
