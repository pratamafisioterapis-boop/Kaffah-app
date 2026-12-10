import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { applyInboxPwaIdentity } from '@/lib/inboxPwa';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Loader2, Send, Search, ArrowLeft, Check, CheckCheck, AlertCircle, Inbox, FileText,
} from 'lucide-react';

// Dua nomor WhatsApp resmi klinik. `value` sama dengan wa_inbox_messages.channel.
const CHANNELS = {
  waba: { label: 'Watzap', short: 'WZ', cls: 'bg-emerald-100 text-emerald-700' },
  bablast: { label: 'Bablast', short: 'BB', cls: 'bg-violet-100 text-violet-700' },
};

const fmtTime = (iso) => {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay
    ? d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
};
const fmtFull = (iso) => new Date(iso).toLocaleString('id-ID', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});

const hoursLeft = (iso) => {
  const h = (new Date(iso).getTime() - Date.now()) / 36e5;
  if (h <= 0) return null;
  return h >= 1 ? `${Math.floor(h)} jam` : `${Math.max(1, Math.round(h * 60))} menit`;
};

const StatusIcon = ({ status }) => {
  if (status === 'failed') return <AlertCircle className="w-3.5 h-3.5 text-red-500" />;
  if (status === 'read') return <CheckCheck className="w-3.5 h-3.5 text-sky-500" />;
  if (status === 'delivered') return <CheckCheck className="w-3.5 h-3.5 text-slate-400" />;
  return <Check className="w-3.5 h-3.5 text-slate-400" />;
};

// Lampiran dari bucket privat wa-media (tautan bertanda tangan, dibuat saat pesan tampil).
const Media = ({ msg }) => {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let cancelled = false;
    if (!msg.media_path) return undefined;
    supabase.storage.from('wa-media').createSignedUrl(msg.media_path, 3600)
      .then(({ data }) => { if (!cancelled) setUrl(data?.signedUrl || null); });
    return () => { cancelled = true; };
  }, [msg.media_path]);
  if (!msg.media_path || !url) return null;
  const mime = msg.media_mime || '';
  if (mime.startsWith('image/')) {
    return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="" className="rounded-lg max-h-64 mb-1" loading="lazy" /></a>;
  }
  if (mime.startsWith('audio/')) return <audio controls src={url} className="max-w-full mb-1" />;
  if (mime.startsWith('video/')) return <video controls src={url} className="rounded-lg max-h-64 mb-1" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm underline mb-1">
      <FileText className="w-4 h-4" />Buka lampiran
    </a>
  );
};

const WaInboxPage = () => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const clinicId = userDetails?.clinic_id;

  const [threads, setThreads] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [filter, setFilter] = useState('all'); // all | waba | bablast
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  const activeConv = params.get('c');
  const activeCh = params.get('ch');
  const active = useMemo(
    () => threads.find((t) => t.conversation_id === activeConv && t.channel === activeCh) || null,
    [threads, activeConv, activeCh],
  );

  const fetchThreads = useCallback(async () => {
    const { data, error } = await supabase.rpc('wa_inbox_threads');
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal memuat inbox', description: error.message });
    } else {
      setThreads(data || []);
    }
    setLoadingList(false);
  }, [toast]);

  const fetchMessages = useCallback(async () => {
    if (!activeConv || !activeCh) return;
    const { data, error } = await supabase
      .from('wa_inbox_messages')
      .select('id, direction, msg_type, body, status, error_message, media_path, media_mime, created_at, sent_by, template_name')
      .eq('conversation_id', activeConv)
      .eq('channel', activeCh)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal memuat chat', description: error.message });
    } else {
      setMessages((data || []).reverse());
    }
    setLoadingMsgs(false);
  }, [activeConv, activeCh, toast]);

  useEffect(() => { fetchThreads(); }, [fetchThreads]);

  // Identitas aplikasi "Inbox Kaffah" selama halaman ini terbuka (lihat src/lib/inboxPwa.js).
  useEffect(() => applyInboxPwaIdentity(), []);

  // Buka thread: muat pesan, lalu tandai percakapan sudah dibaca.
  useEffect(() => {
    if (!activeConv || !activeCh) { setMessages([]); return; }
    setLoadingMsgs(true);
    setText('');
    fetchMessages();
    supabase.from('wa_inbox_conversations').update({ unread_count: 0 }).eq('id', activeConv)
      .then(() => setThreads((prev) => prev.map((t) => (t.conversation_id === activeConv ? { ...t, unread_count: 0 } : t))));
  }, [activeConv, activeCh, fetchMessages]);

  // Pesan baru muncul tanpa refresh.
  useEffect(() => {
    if (!clinicId) return undefined;
    const ch = supabase.channel(`wa-inbox-${clinicId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_inbox_messages', filter: `clinic_id=eq.${clinicId}` }, () => {
        fetchThreads();
        fetchMessages();
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [clinicId, fetchThreads, fetchMessages]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ block: 'end' }); }, [messages]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads.filter((t) => {
      if (filter !== 'all' && t.channel !== filter) return false;
      if (!q) return true;
      return [t.patient_name, t.contact_name, t.wa_id].some((v) => (v || '').toLowerCase().includes(q));
    });
  }, [threads, filter, query]);

  const openThread = (t) => setParams({ c: t.conversation_id, ch: t.channel }, { replace: true });
  const closeThread = () => setParams({}, { replace: true });

  const send = async () => {
    const body = text.trim();
    if (!body || !active || sending) return;
    setSending(true);
    try {
      const { data, error } = await supabase.functions.invoke('wa-inbox-send', {
        body: { conversation_id: active.conversation_id, channel: active.channel, body },
      });
      if (error || !data?.success) throw new Error(data?.error || error?.message || 'Pengiriman gagal');
      setText('');
      await Promise.all([fetchMessages(), fetchThreads()]);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal mengirim', description: e.message });
    } finally {
      setSending(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
  };

  const nameOf = (t) => t.patient_name || t.contact_name || `+${t.wa_id}`;
  const left = active?.window_open ? hoursLeft(active.window_closes_at) : null;
  const canReply = !!active && active.window_open && !!left;

  const List = (
    <div className={`flex-col border-r border-slate-200 min-h-0 ${active ? 'hidden md:flex' : 'flex'}`}>
      <div className="p-3 space-y-2 border-b border-slate-200">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-2.5 top-2.5 text-slate-400" />
          <Input className="pl-8" placeholder="Cari nama atau nomor" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="flex gap-1.5">
          {[['all', 'Semua'], ['waba', 'Watzap'], ['bablast', 'Bablast']].map(([v, l]) => (
            <Button key={v} size="sm" variant={filter === v ? 'default' : 'outline'} onClick={() => setFilter(v)} className="h-8 text-xs">{l}</Button>
          ))}
        </div>
      </div>
      <div className="flex-1 overflow-y-auto">
        {loadingList ? (
          <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
        ) : visible.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-10">Tidak ada percakapan.</p>
        ) : visible.map((t) => {
          const sel = t.conversation_id === activeConv && t.channel === activeCh;
          return (
            <button
              key={`${t.conversation_id}-${t.channel}`}
              type="button"
              onClick={() => openThread(t)}
              className={`w-full text-left px-3 py-2.5 border-b border-slate-100 hover:bg-slate-50 ${sel ? 'bg-slate-100' : ''}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-sm text-slate-900 truncate">{nameOf(t)}</span>
                <span className="text-[11px] text-slate-500 shrink-0">{fmtTime(t.last_at)}</span>
              </div>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className={`text-[10px] font-semibold px-1.5 rounded ${CHANNELS[t.channel].cls}`}>{CHANNELS[t.channel].short}</span>
                <span className="text-xs text-slate-500 truncate flex-1">
                  {t.last_direction === 'out' ? 'Anda: ' : ''}{t.last_preview || '(lampiran)'}
                </span>
                {t.unread_count > 0 && <Badge className="h-5 px-1.5 text-[10px]">{t.unread_count}</Badge>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const Thread = (
    <div className={`flex-col min-h-0 ${active ? 'flex' : 'hidden md:flex'}`}>
      {!active ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-2">
          <Inbox className="w-10 h-10" />
          <p className="text-sm">Pilih percakapan untuk membaca dan membalas.</p>
        </div>
      ) : (
        <>
          <div className="p-3 border-b border-slate-200 flex items-center gap-2">
            <Button size="icon" variant="ghost" className="md:hidden" onClick={closeThread}><ArrowLeft className="w-5 h-5" /></Button>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-900 truncate">{nameOf(active)}</p>
              <p className="text-xs text-slate-500">+{active.wa_id} • lewat {CHANNELS[active.channel].label}</p>
            </div>
            <div className="flex flex-wrap gap-1 justify-end">
              {active.ai_handoff && <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100">Diserahkan AI ke admin</Badge>}
              {active.ai_paused && <Badge variant="secondary">AI dijeda</Badge>}
              {canReply
                ? <Badge variant="outline" className="text-emerald-700 border-emerald-200">Jendela 24 jam: sisa {left}</Badge>
                : <Badge variant="outline" className="text-slate-500">Jendela 24 jam tertutup</Badge>}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-slate-50">
            {loadingMsgs ? (
              <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
            ) : messages.map((m) => {
              const out = m.direction === 'out';
              return (
                <div key={m.id} className={`flex ${out ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm ${out ? 'bg-emerald-600 text-white' : 'bg-white text-slate-900 border border-slate-200'}`}>
                    <Media msg={m} />
                    {m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                    <div className={`flex items-center justify-end gap-1 mt-0.5 text-[10px] ${out ? 'text-emerald-100' : 'text-slate-400'}`}>
                      {out && m.template_name && <span>template</span>}
                      {out && !m.sent_by && <span>otomatis</span>}
                      <span>{fmtFull(m.created_at)}</span>
                      {out && <StatusIcon status={m.status} />}
                    </div>
                    {m.status === 'failed' && m.error_message && (
                      <p className="text-[11px] text-red-200 mt-0.5">Gagal: {m.error_message}</p>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <div className="p-3 border-t border-slate-200 space-y-2">
            {!canReply && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-app p-2">
                Jendela 24 jam di nomor {CHANNELS[active.channel].label} sudah tertutup. WhatsApp hanya mengizinkan template
                yang disetujui Meta, dan balasan baru bisa dikirim setelah pasien menulis lagi di nomor ini.
              </p>
            )}
            <div className="flex gap-2 items-end">
              <Textarea
                rows={2}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKeyDown}
                disabled={!canReply || sending}
                placeholder={canReply ? `Balas lewat ${CHANNELS[active.channel].label}… (Enter kirim, Shift+Enter baris baru)` : 'Tidak bisa membalas'}
                className="resize-none"
              />
              <Button onClick={send} disabled={!canReply || sending || !text.trim()} className="h-10 gap-1.5">
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}Kirim
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Inbox WhatsApp</h1>
        <p className="text-sm text-slate-600">
          Chat pasien dari kedua nomor. Balasan dikirim lewat nomor tempat pasien menghubungi.
        </p>
      </div>
      <div className="bg-white rounded-app-lg shadow-sm border border-slate-200 overflow-hidden grid md:grid-cols-[340px_1fr] h-[calc(100dvh-14rem)] min-h-[420px]">
        {List}
        {Thread}
      </div>
    </div>
  );
};

export default WaInboxPage;
