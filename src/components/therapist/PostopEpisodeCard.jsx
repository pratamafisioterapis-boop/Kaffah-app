import React, { useEffect, useState, useCallback } from 'react';
import { Bone, Pencil } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { todayWita } from '@/lib/soapFirst';
import { formatSinceSurgery, REGIONS, LATERALITY_OPTIONS } from '@/lib/postop';
import { SIDE_CHOICES } from '@/lib/postopSoap';
import { getActiveEpisode } from '@/lib/postopSoapApi';
import { shortDate } from '@/lib/simpleMode';
import PostopEpisodeEditDialog from '@/components/therapist/PostopEpisodeEditDialog';

const addDaysIso = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
};

/**
 * Data operasi di form SOAP untuk diagnosa pasca operasi.
 * - Pasien sudah punya episode aktif: tampil ringkas (lama sejak operasi) + tombol ubah tanggal.
 * - Belum punya: isi sisi dan tanggal operasi sekali; episode dibuat saat SOAP disimpan.
 * onChange({ episode, draft }) memberi tahu form induk.
 */
const PostopEpisodeCard = ({ patientId, disabled = false, onChange }) => {
  const today = todayWita();
  const [loading, setLoading] = useState(true);
  const [episode, setEpisode] = useState(null);
  const [draft, setDraft] = useState({ laterality: '', surgery_date: '' });
  const [editOpen, setEditOpen] = useState(false);

  const load = useCallback(async () => {
    if (!patientId) { setLoading(false); return; }
    setLoading(true);
    const { data } = await getActiveEpisode(patientId);
    setEpisode(data);
    setLoading(false);
  }, [patientId]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { onChange?.({ episode, draft, loading }); }, [episode, draft, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className="border-b bg-white px-4 py-4 text-sm text-slate-500 sm:px-6">Memuat data operasi…</div>;

  if (episode) {
    const since = formatSinceSurgery(episode.surgery_date, today);
    const side = LATERALITY_OPTIONS.find((o) => o.value === episode.laterality)?.label;
    const region = REGIONS.find((r) => r.key === episode.region)?.label;
    return (
      <div className="border-b bg-white px-4 py-4 sm:px-6">
        <div className="flex items-start gap-3 rounded-app-lg bg-gradient-to-br from-teal-700 to-teal-800 p-4 text-white">
          <Bone className="mt-1 h-5 w-5 shrink-0 opacity-80" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="text-xs opacity-80">Pasca operasi</div>
            <div className="text-2xl font-bold leading-tight">{since.text}</div>
            <div className="mt-0.5 text-xs opacity-90">
              Operasi {shortDate(episode.surgery_date)}
              {(side || region) && <> · {[region, side].filter(Boolean).join(', ')}</>}
            </div>
            <div className="mt-1 text-xs opacity-80">Data operasi sudah tersimpan, tidak perlu diisi lagi.</div>
          </div>
          {!disabled && (
            <button type="button" onClick={() => setEditOpen(true)} className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs font-semibold hover:bg-white/25">
              <Pencil className="h-3.5 w-3.5" /> Ubah tanggal
            </button>
          )}
        </div>
        <PostopEpisodeEditDialog open={editOpen} onClose={() => setEditOpen(false)} episode={episode} onSaved={() => { setEditOpen(false); load(); }} />
      </div>
    );
  }

  const since = draft.surgery_date ? formatSinceSurgery(draft.surgery_date, today) : null;
  const future = since && since.days < 0;
  return (
    <div className="border-b bg-white px-4 py-4 sm:px-6">
      <div className="mb-3 flex items-center gap-2">
        <Bone className="h-4 w-4 text-teal-700" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-slate-900">Data operasi</h3>
        <span className="text-xs text-slate-500">Cukup diisi sekali, sesi berikutnya otomatis.</span>
      </div>
      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Sisi operasi</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {SIDE_CHOICES.map((s) => (
          <button
            key={s.value}
            type="button"
            disabled={disabled}
            aria-pressed={draft.laterality === s.value}
            onClick={() => setDraft((d) => ({ ...d, laterality: s.value }))}
            className={cn('h-11 rounded-full border px-4 text-sm transition-colors active:scale-[0.97]', draft.laterality === s.value ? 'border-app-accent bg-app-accent font-semibold text-white' : 'border-slate-200 bg-white text-slate-700 hover:bg-app-soft')}
          >{s.label}</button>
        ))}
      </div>
      <label htmlFor="postop-surgery-date" className="mt-3 block text-xs font-semibold uppercase tracking-wider text-slate-500">Tanggal operasi</label>
      <Input
        id="postop-surgery-date"
        type="date"
        max={today}
        disabled={disabled}
        value={draft.surgery_date}
        onChange={(e) => setDraft((d) => ({ ...d, surgery_date: e.target.value }))}
        className="mt-1.5 h-12 text-base"
      />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-slate-500">Pintasan:</span>
        {[1, 2, 4, 6, 8, 12].map((w) => (
          <button key={w} type="button" disabled={disabled} onClick={() => setDraft((d) => ({ ...d, surgery_date: addDaysIso(today, -7 * w) }))} className="h-9 rounded-full bg-app-soft px-3 text-xs font-medium text-app-accent hover:bg-app-soft/70">{w} mgg lalu</button>
        ))}
      </div>
      {since && (
        <p className={cn('mt-3 rounded-app px-3 py-2 text-sm font-semibold', future ? 'bg-amber-50 text-amber-800' : 'bg-app-soft text-app-accent')}>
          {future ? 'Tanggal operasi di masa depan, periksa kembali.' : `Sekarang pasca operasi ${since.text}.`}
        </p>
      )}
    </div>
  );
};

export default PostopEpisodeCard;
