import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Mic, Plus, RefreshCw, Square, Trash2 } from 'lucide-react';
import { InfoTip } from '@/components/ui/info-tip';
import { Textarea } from '@/components/ui/textarea';
import { useSpeechTranscript } from '@/hooks/useSpeechTranscript';
import { buildAnamnesisStory, buildFollowUpStory, mergeAnamnesis } from '@/lib/anamnesisStory';
import { confirmAction } from '@/lib/confirmAction';
import { clearSoapDraft, loadSoapDraft, saveSoapDraft } from '@/lib/soapDraft';

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const BTN = 'inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-colors disabled:opacity-50';
const BTN_PRIMARY = `${BTN} bg-app-accent text-white hover:bg-app-accent-hover`;
const BTN_PLAIN = `${BTN} border border-slate-200 bg-white text-slate-600 hover:border-app-accent/40 hover:bg-app-soft`;

// Kalimat tambahan masuk ke paragraf Riwayat Sekarang bila ada.
const addSentence = (story, sentence, lanjutan) => {
  if (lanjutan) return [story.trim(), sentence].filter(Boolean).join(' ');
  const re = /^\*\*Riwayat Sekarang:\*\*.*$/m;
  if (re.test(story)) return story.replace(re, (line) => `${line} ${sentence}`);
  return [story.trim(), `**Riwayat Sekarang:** ${sentence}`].filter(Boolean).join('\n');
};

const NRS_LINE = /^\*\*Skala Nyeri \(NRS\):\*\*.*$/m;
const INTENSITAS = /(ntensitas(?: nyeri| keluhan)?) \d+ sampai \d+ dari 10/;
// Angka yang dipilih terapis dari beberapa yang terdengar.
const pasangNrs = (story, n) => {
  const baris = `**Skala Nyeri (NRS):** ${n}/10.`;
  const t = story.replace(INTENSITAS, `$1 ${n} dari 10`);
  return NRS_LINE.test(t) ? t.replace(NRS_LINE, baris) : [t.trim(), baris].filter(Boolean).join('\n');
};
const CEK_NRS = /angka nyeri|^NRS berupa/;
const KONDISI = /Keluhan (?:membaik|memburuk|masih sama)[^.]*sesi lalu/i;

/**
 * Rekam percakapan anamnesis, lalu susun menjadi cerita Subjective. Pengenalan suara memakai
 * bawaan browser dan penyusunan berjalan di perangkat, jadi tidak memakai kredit API.
 * Hasil selalu lewat tinjauan terapis sebelum masuk ke Subjective.
 * lanjutan: sesi lanjutan, ceritanya hanya berisi perubahan sejak sesi lalu.
 * onApply(teks, hasil): hasil = keluaran penyusun cerita (angka nyeri, kondisi, dll).
 * onPending(ada): ada rekaman yang belum dimasukkan, supaya form bisa mengingatkan sebelum disimpan.
 */
const AnamnesisRecorder = ({ disabled = false, storageKey = null, lanjutan = false, onApply, onPending }) => {
  const tujuan = lanjutan ? 'catatan' : 'Subjective';
  const [awal] = useState(() => loadSoapDraft(storageKey));
  const [transcript, setTranscript] = useState(awal?.transcript || '');
  const [result, setResult] = useState(null);
  const [story, setStory] = useState('');
  const [error, setError] = useState('');
  const [applied, setApplied] = useState(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const textRef = useRef(transcript);
  const liveRef = useRef(null);
  // Cerita yang sudah disunting terapis beserta panjang rekaman saat itu. Rekaman tambahan disambung, tidak menimpanya.
  const edited = useRef(awal?.edited || null);

  const persist = () => {
    if (textRef.current.trim()) saveSoapDraft(storageKey, { transcript: textRef.current, edited: edited.current });
    else clearSoapDraft(storageKey);
  };
  const update = (text) => {
    textRef.current = text;
    setTranscript(text);
    persist();
  };
  const editStory = (text, res = result) => {
    setStory(text);
    edited.current = { story: text, at: textRef.current.length, nrs: res?.nrs ?? null };
    persist();
  };

  const build = lanjutan ? buildFollowUpStory : buildAnamnesisStory;
  const compose = ({ fresh = false } = {}) => {
    if (fresh) edited.current = null;
    const text = textRef.current;
    if (!text.trim()) { setResult(null); setStory(''); return; }
    const all = build(text);
    const kept = edited.current;
    if (!kept) {
      setResult(all);
      setStory(all.text);
      setShowTranscript(!all.text);
      persist();
      return;
    }
    // Suntingan dipertahankan; hanya ucapan sesudahnya yang ditambahkan.
    const more = text.length > kept.at ? build(text.slice(kept.at)) : null;
    const next = !more?.text ? kept.story : lanjutan ? [kept.story.trim(), more.text].filter(Boolean).join(' ') : mergeAnamnesis(kept.story, more.text);
    const res = {
      ...all,
      ...(lanjutan ? { nrs: more?.nrs ?? kept.nrs ?? all.nrs } : {}),
      leftovers: all.leftovers.filter((l) => !next.includes(l)),
    };
    setResult(res);
    editStory(next, res);
  };

  const speech = useSpeechTranscript({
    onUtterance: (t) => update(textRef.current ? `${textRef.current}\n${t}` : t),
    onError: setError,
    onStopped: () => compose(),
  });
  const { listening, interim, seconds, screenAwake, stop } = speech;

  useEffect(() => { if (disabled) stop(); }, [disabled, stop]);
  const pending = listening || !!transcript.trim();
  const pendingRef = useRef(onPending);
  pendingRef.current = onPending;
  useEffect(() => { pendingRef.current?.(pending); }, [pending]);
  useEffect(() => () => pendingRef.current?.(false), []);
  // Selama merekam: topik yang belum terdengar, supaya terapis bisa langsung menanyakannya.
  const belum = useMemo(() => (listening ? build(transcript).missing : []), [listening, transcript, build]);
  useEffect(() => { if (liveRef.current) liveRef.current.scrollTop = liveRef.current.scrollHeight; }, [transcript, interim]);

  const start = () => { setError(''); setApplied(null); setResult(null); speech.start(); };
  const clear = () => { edited.current = null; update(''); setResult(null); setStory(''); setError(''); };
  const discard = async () => {
    if (await confirmAction('Hapus rekaman anamnesis ini? Teksnya tidak bisa dikembalikan.')) clear();
  };
  const apply = () => {
    // Kalimat kondisi yang dihapus terapis dari cerita tidak ikut mengisi pilihan Kondisi umum.
    const status = result.status && KONDISI.test(result.text) && !KONDISI.test(story) ? null : result.status;
    onApply(story.trim(), { ...result, status });
    setApplied({ redFlags: result.redFlags });
    clear();
  };
  const pilihNrs = (n) => {
    const res = { ...result, nrs: n, nrsOptions: [], check: result.check.filter((c) => !CEK_NRS.test(c)) };
    setResult(res);
    editStory(lanjutan ? story : pasangNrs(story, n), res);
  };

  const hasText = !!transcript.trim();
  // Angka nyeri yang ganda sudah ditanyakan lewat tombol pilihan.
  const perluCek = (result?.check || []).filter((c) => !(result.nrsOptions?.length > 0 && CEK_NRS.test(c)));
  // Belum ada rekaman: cukup satu tombol, tanpa kartu dan judul.
  const idle = speech.supported && !listening && !result && !hasText;

  return (
    <section aria-label="Rekam anamnesis" className={idle ? 'mb-3' : 'mb-3 rounded-xl border border-app-accent/20 bg-white p-3'}>
      {idle ? (
        <div className="flex items-center gap-3">
          <button type="button" onClick={start} disabled={disabled} className={BTN_PRIMARY}>
            <Mic className="h-4 w-4" aria-hidden="true" /> Rekam anamnesis
          </button>
          <InfoTip label="Info rekam anamnesis">
            Minta izin pasien dulu. Suara diubah menjadi teks oleh layanan browser (Google atau Apple), tidak disimpan aplikasi ini. Beri jeda sebentar antara pertanyaan dan jawaban.
          </InfoTip>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <Mic className="h-4 w-4 shrink-0 text-app-accent" aria-hidden="true" />
          <h4 className="text-sm font-bold text-slate-800">Rekam anamnesis</h4>
          {listening && (
            <span className="ml-auto inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums text-red-700">
              <span className="h-2 w-2 rounded-full bg-red-600 motion-safe:animate-pulse" aria-hidden="true" />
              {clock(seconds)}
            </span>
          )}
        </div>
      )}

      {!speech.supported && !result && (
        <p className="mt-0.5 text-xs text-slate-500">Browser ini belum bisa merekam. Buka lewat Chrome, Edge, atau Safari di iPhone.</p>
      )}

      {speech.supported && !listening && !result && hasText && (
        <>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button type="button" onClick={start} disabled={disabled} className={BTN_PLAIN}><Mic className="h-4 w-4" /> Lanjut merekam</button>
            <button type="button" onClick={() => compose()} disabled={disabled} className={BTN_PRIMARY}>Susun cerita</button>
            <button type="button" onClick={discard} className={BTN_PLAIN}><Trash2 className="h-4 w-4" /> Hapus</button>
          </div>
          <p className="mt-2 text-xs text-slate-500">Ada rekaman yang belum dimasukkan ke {tujuan}.</p>
        </>
      )}

      {listening && (
        <>
          <div ref={liveRef} aria-live="off" className="mt-2 max-h-48 min-h-[88px] space-y-1 overflow-y-auto rounded-lg bg-slate-50 px-3 py-2 text-sm leading-relaxed text-slate-700">
            {transcript.split('\n').filter(Boolean).map((line, i) => <p key={i}>{line}</p>)}
            {interim ? <p className="text-slate-500">{interim}</p> : !hasText && <p className="text-slate-500">Mendengarkan…</p>}
          </div>
          <button type="button" onClick={stop} className={`${BTN} mt-2 border border-red-300 bg-red-50 text-red-700 hover:bg-red-100`}>
            <Square className="h-4 w-4 fill-current" /> Selesai dan susun
          </button>
          {belum.length > 0 && <p className="mt-2 text-sm text-slate-700"><span className="font-semibold">Belum terdengar:</span> {belum.join(', ')}.</p>}
          {screenAwake === false ? (
            <p role="alert" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Layar bisa mati sendiri dan menghentikan rekaman. Matikan mode hemat baterai, atau sentuh layar sesekali.
            </p>
          ) : (
            <p className="mt-2 text-xs text-slate-500">Layar tetap menyala selama merekam. Jangan tekan tombol daya atau pindah aplikasi.</p>
          )}
        </>
      )}

      {error && <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}

      {!listening && result && (
        <div className="mt-2 space-y-3">
          {result.redFlags.length > 0 && (
            <p className="flex gap-2 rounded-lg bg-[#FBE6E3] px-3 py-2 text-[13px] text-[#B03226]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span><strong>Terdengar kemungkinan red flag:</strong> {result.redFlags.join(', ')}. Pastikan ke pasien dan isi skrining red flag.</span>
            </p>
          )}

          <div>
            <label htmlFor="anamnesis-story" className="mb-1 block text-xs font-bold text-slate-600">Cerita, bisa diedit</label>
            <Textarea
              id="anamnesis-story"
              value={story}
              onChange={(e) => editStory(e.target.value)}
              rows={lanjutan ? 5 : 12}
              placeholder="Belum ada yang bisa disusun. Periksa teks rekaman di bawah."
              className={`${lanjutan ? 'min-h-[132px]' : 'min-h-[280px]'} rounded-lg border-slate-200 bg-slate-50/80 text-base leading-relaxed focus:bg-white md:text-sm`}
            />
          </div>

          {lanjutan && (result.nrs != null || result.home) && (
            <p className="text-sm text-slate-700"><span className="font-semibold">Ikut terisi bila masih kosong:</span> {[result.nrs != null && `nyeri ${result.nrs}/10`, result.home && `home program ${result.home}`].filter(Boolean).join(', ')}.</p>
          )}

          {result.nrsOptions?.length > 0 && (
            <div role="group" aria-label="Pilih angka nyeri hari ini">
              <p className="text-xs font-bold text-slate-600">Terdengar lebih dari satu angka nyeri, pilih yang dicatat</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {result.nrsOptions.map((n) => (
                  <button key={n} type="button" onClick={() => pilihNrs(n)} aria-label={`Nyeri ${n} dari 10`} className="min-h-[44px] min-w-[52px] rounded-lg border border-slate-300 bg-white px-3 font-mono text-sm font-semibold tabular-nums text-slate-800 hover:border-app-accent/40 hover:bg-app-soft">{n}/10</button>
                ))}
              </div>
            </div>
          )}

          {perluCek.length > 0 && (
            <div className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <p className="font-bold">Pastikan dulu, belum ditulis di cerita</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">{perluCek.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
          )}

          {result.leftovers.length > 0 && (
            <div>
              <p className="text-xs font-bold text-slate-600">Ucapan lain, ketuk untuk menambahkan</p>
              <div className="mt-1.5 flex flex-col items-start gap-1.5">
                {result.leftovers.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => {
                      editStory(addSentence(story, l, lanjutan));
                      setResult((r) => ({ ...r, leftovers: r.leftovers.filter((x) => x !== l) }));
                    }}
                    className="inline-flex min-h-[40px] items-start gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-[13px] leading-snug text-slate-700 hover:border-app-accent/40 hover:bg-app-soft"
                  >
                    <Plus className="mt-0.5 h-3.5 w-3.5 shrink-0 text-app-accent" aria-hidden="true" /> {l}
                  </button>
                ))}
              </div>
            </div>
          )}

          {result.missing.length > 0 && <p className="text-xs text-slate-500">Belum terdengar: {result.missing.join(', ')}.</p>}

          <div>
            <button
              type="button"
              aria-expanded={showTranscript}
              onClick={() => setShowTranscript((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1 text-xs font-semibold text-app-accent"
            >
              Teks rekaman <ChevronDown className={`h-4 w-4 transition-transform ${showTranscript ? 'rotate-180' : ''}`} />
            </button>
            {showTranscript && (
              <>
                <Textarea
                  aria-label="Teks rekaman, satu ucapan per baris"
                  value={transcript}
                  onChange={(e) => { if (edited.current) edited.current.at = e.target.value.length; update(e.target.value); }}
                  rows={6}
                  className="rounded-lg border-slate-200 text-base leading-relaxed md:text-sm"
                />
                <button type="button" onClick={() => compose({ fresh: true })} className={`${BTN_PLAIN} mt-2`}><RefreshCw className="h-4 w-4" /> Susun ulang</button>
                <p className="mt-1 text-xs text-slate-500">Betulkan kata yang salah dengar, lalu susun ulang. Suntingan di cerita akan diganti.</p>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={apply} disabled={disabled || !(story.trim() || (lanjutan && (result.nrs != null || result.home)))} className={BTN_PRIMARY}>
              <Check className="h-4 w-4" /> Masukkan ke {tujuan}
            </button>
            {speech.supported && (
              <button type="button" onClick={start} disabled={disabled} className={BTN_PLAIN}><Mic className="h-4 w-4" /> Lanjut merekam</button>
            )}
            <button type="button" onClick={discard} className={BTN_PLAIN}><Trash2 className="h-4 w-4" /> Hapus</button>
          </div>
        </div>
      )}

      {applied && !listening && !result && (
        <div role="status" className="mt-2 space-y-2">
          <p className="text-xs text-emerald-700">Cerita sudah masuk ke {tujuan}. Baca ulang sebelum menyimpan.</p>
          {applied.redFlags.length > 0 && (
            <p className="flex gap-2 rounded-lg bg-[#FBE6E3] px-3 py-2 text-[13px] text-[#B03226]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Isi skrining red flag: {applied.redFlags.join(', ')}.</span>
            </p>
          )}
        </div>
      )}
    </section>
  );
};

export default AnamnesisRecorder;
