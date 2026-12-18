import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { applyInboxPwaIdentity } from '@/lib/inboxPwa';
import { isOnInboxDomain } from '@/lib/domainRouting';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  Loader2, Send, Search, ChevronLeft, Check, CheckCheck, AlertCircle, MessageCircle, FileText,
  Pencil, MoreHorizontal, LogOut, UserPlus, Bot, Smartphone,
} from 'lucide-react';

// Dua nomor WhatsApp resmi klinik + DM Instagram. Kunci sama dengan wa_inbox_messages.channel.
const CHANNELS = {
  waba: { label: 'Watzap', short: 'WZ', cls: 'bg-neutral-900/10 text-neutral-800' },
  bablast: { label: 'Bablast', short: 'BB', cls: 'bg-orange-500/15 text-orange-700' },
  instagram: { label: 'Instagram', short: 'IG', cls: 'bg-pink-500/15 text-pink-700' },
};
const channelOf = (ch) => CHANNELS[ch] || { label: ch || '-', short: '?', cls: 'bg-slate-200 text-slate-700' };
// Percakapan Instagram memakai wa_id "ig:<ID>" (bukan nomor HP).
const contactIdOf = (t) => (String(t?.wa_id || '').startsWith('ig:') ? 'DM Instagram' : `+${t?.wa_id}`);

const initialsOf = (name) => {
  const parts = String(name || '').replace(/^\+/, '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (/^\d+$/.test(parts[0])) return '#';
  return (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
};

// Warna avatar menurut jenis kontak: terapis=biru, admin/owner=ungu, pasien lama=hijau, pasien baru=oranye
const avatarGradient = (t) => {
  if (t.staff_role === 'terapis') return 'from-sky-400 to-blue-600'
  if (t.staff_role) return 'from-violet-400 to-purple-600'
  if (t.is_registered) return 'from-emerald-400 to-green-600'
  return 'from-orange-400 to-orange-600'
}
const Avatar = ({ name, t, size = 'w-12 h-12 text-base' }) => (
  <div className={`${size} shrink-0 rounded-full bg-gradient-to-br ${avatarGradient(t)} text-white font-semibold flex items-center justify-center shadow-inner ring-1 ring-white/60`}>
    {initialsOf(name)}
  </div>
);

const fmtTime = (iso) => {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Kemarin';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
};
const fmtClock = (iso) => new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
const dayLabel = (iso) => {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Hari ini';
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Kemarin';
  return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};

// Pesan otomatis klinik (template Watzap) disimpan di follow_up_queue, bukan di wa_inbox_messages.
const AUTO_LABELS = {
  therapy_reminder: 'Pengingat terapi',
  therapy_reminder_homecare: 'Pengingat homecare',
  booking_appointment: 'Konfirmasi booking',
  booking_appointment_homecare: 'Konfirmasi homecare',
  booking_appointment_therapist: 'Info ke terapis',
  reschedule_appointment: 'Ubah jadwal',
  birthday_greeting: 'Ucapan ulang tahun',
  package_expiry: 'Pengingat paket',
  follow_up: 'Follow up',
  referral_reward: 'Reward referral',
  invoice: 'Kwitansi',
  clinical_doc: 'Dokumen klinis',
};
const autoLabel = (t) => AUTO_LABELS[t] || String(t || 'Pesan otomatis').replace(/_/g, ' ');
// "[waktu]" diisi "Selamat Pagi/Siang/Sore/Malam" saat kirim; di antrean masih berupa placeholder.
const fillWaktu = (text, iso) => {
  const h = new Date(iso).getHours();
  const w = h < 11 ? 'Selamat Pagi' : h < 15 ? 'Selamat Siang' : h < 18 ? 'Selamat Sore' : 'Selamat Malam';
  return String(text || '').replace(/\[waktu\]/gi, w);
};

const hoursLeft = (iso) => {
  const h = (new Date(iso).getTime() - Date.now()) / 36e5;
  if (h <= 0) return null;
  return h >= 1 ? `${Math.floor(h)} jam` : `${Math.max(1, Math.round(h * 60))} menit`;
};

// Centang: 1 abu = pending/terkirim ke server, 2 abu = sampai di HP pasien, 2 biru = sudah dibaca.
const StatusIcon = ({ status, onBubble }) => {
  if (status === 'failed') return <AlertCircle className="w-3.5 h-3.5 text-red-400" aria-label="Gagal" />;
  if (status === 'read') return <CheckCheck className={`w-3.5 h-3.5 ${onBubble ? 'text-sky-400' : 'text-sky-500'}`} aria-label="Dibaca" />;
  if (status === 'delivered') return <CheckCheck className={`w-3.5 h-3.5 ${onBubble ? 'text-white/70' : 'text-slate-400'}`} aria-label="Sampai" />;
  return <Check className={`w-3.5 h-3.5 ${onBubble ? 'text-white/70' : 'text-slate-400'}`} aria-label="Terkirim" />;
};

// Placeholder yang dicatat webhook untuk balasan yang diketik admin dari HP/dashboard Bablast (isi tidak dikirim provider).
const isPhoneEcho = (m) => m.direction === 'out' && String(m.body || '').startsWith('(balasan admin dari HP');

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
    return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="" className="rounded-xl max-h-64 mb-1" loading="lazy" /></a>;
  }
  if (mime.startsWith('audio/')) return <audio controls src={url} className="max-w-full mb-1" />;
  if (mime.startsWith('video/')) return <video controls src={url} className="rounded-xl max-h-64 mb-1" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm underline mb-1">
      <FileText className="w-4 h-4" />Buka lampiran
    </a>
  );
};

// Penanda status di daftar chat & header: pasien baru (belum terdaftar) dan status lead.
const StatusTags = ({ t }) => (
  <>
    {t.staff_role && (
      <span className="text-[10px] font-semibold px-1.5 py-px rounded-md bg-neutral-900 text-orange-400">
        {t.staff_role === 'terapis' ? 'Terapis' : t.staff_role === 'owner' ? 'Owner' : 'Admin'}
      </span>
    )}
    {!t.staff_role && !t.is_registered && (
      <span className="text-[10px] font-semibold px-1.5 py-px rounded-md ring-1 ring-neutral-900/30 text-neutral-900">Pasien baru</span>
    )}
    {t.lead_status === 'followup' && (
      <span className="text-[10px] font-semibold px-1.5 py-px rounded-md bg-orange-500 text-white">Perlu follow up</span>
    )}
    {t.lead_status === 'belum_booking' && (
      <span className="text-[10px] font-semibold px-1.5 py-px rounded-md bg-orange-500/15 text-orange-700">Belum booking</span>
    )}
  </>
);

const QUICK = [
  ['all', 'Semua', () => true],
  ['followup', 'Perlu follow up', (t) => t.lead_status === 'followup'],
  ['belum_booking', 'Belum booking', (t) => !!t.lead_status],
  ['baru', 'Pasien baru', (t) => !t.is_registered && !t.staff_role],
  ['unread', 'Belum dibaca', (t) => t.unread_count > 0],
];

const GLASS = 'bg-white/80 backdrop-blur-2xl backdrop-saturate-150 ring-1 ring-white/60 shadow-[0_8px_32px_rgba(31,41,80,0.10)]';
const FONT = { fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, Helvetica, Arial, sans-serif' };

const WaInboxPage = () => {
  const { userDetails, signOut } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const clinicId = userDetails?.clinic_id;
  const standalone = isOnInboxDomain(); // aplikasi Inbox sendiri (layar penuh), bukan di dalam dashboard
  const base = userDetails?.role === 'owner' ? '/owner' : '/admin';

  const [threads, setThreads] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [filter, setFilter] = useState('all'); // all | waba | bablast
  const [query, setQuery] = useState('');
  const [quick, setQuick] = useState('all');
  const [messages, setMessages] = useState([]);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState('');
  const [renaming, setRenaming] = useState(false);
  const bottomRef = useRef(null);
  const taRef = useRef(null);

  const activeConv = params.get('c');
  const activeCh = params.get('ch');
  const active = useMemo(
    () => threads.find((t) => t.conversation_id === activeConv && t.channel === activeCh) || null,
    [threads, activeConv, activeCh],
  );

  const fetchThreads = useCallback(async (silent = false) => {
    const { data, error } = await supabase.rpc('wa_inbox_threads');
    if (error) {
      if (!silent) toast({ variant: 'destructive', title: 'Gagal memuat inbox', description: error.message });
    } else {
      setThreads(data || []);
    }
    setLoadingList(false);
  }, [toast]);

  const fetchMessages = useCallback(async (silent = false) => {
    if (!activeConv || !activeCh) return;
    const { data, error } = await supabase
      .from('wa_inbox_messages')
      .select('id, direction, msg_type, body, status, error_message, media_path, media_mime, created_at, sent_by, template_name, origin')
      .eq('conversation_id', activeConv)
      .eq('channel', activeCh)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) {
      if (!silent) toast({ variant: 'destructive', title: 'Gagal memuat chat', description: error.message });
    } else {
      let list = (data || []).reverse();
      // Template/pesan otomatis lewat nomor Watzap ikut tampil di thread, urut waktu.
      if (activeCh === 'waba') {
        const { data: autos } = await supabase.rpc('wa_inbox_automated_messages', { p_conversation_id: activeConv, p_limit: 100 });
        const oldest = list.length ? new Date(list[0].created_at).getTime() : 0;
        const extra = (autos || [])
          .filter((a) => new Date(a.sent_at).getTime() >= oldest)
          .map((a) => ({
            id: `auto-${a.id}`, direction: 'out', msg_type: 'text', status: ['sent', 'delivered', 'read'].includes(a.delivery_status) ? a.delivery_status : 'sent', auto: true,
            auto_label: autoLabel(a.follow_up_type), body: fillWaktu(a.body, a.sent_at),
            created_at: a.sent_at, sent_by: null,
          }));
        list = [...list, ...extra].sort((x, y) => new Date(x.created_at) - new Date(y.created_at));
      }
      setMessages(list);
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

  // Pesan baru muncul tanpa refresh. Callback lewat ref supaya kanal realtime tidak putus-sambung
  // setiap kali chat berganti; refresh digabung (debounce) agar rentetan pesan tidak membanjiri RPC.
  const fetchThreadsRef = useRef(fetchThreads);
  const fetchMessagesRef = useRef(fetchMessages);
  useEffect(() => { fetchThreadsRef.current = fetchThreads; fetchMessagesRef.current = fetchMessages; });
  const refreshTimer = useRef(null);
  const refreshSoon = useCallback((delay = 300) => {
    clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => { fetchThreadsRef.current(true); fetchMessagesRef.current(true); }, delay);
  }, []);
  useEffect(() => () => clearTimeout(refreshTimer.current), []);

  useEffect(() => {
    if (!clinicId) return undefined;
    const ch = supabase.channel(`wa-inbox-${clinicId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_inbox_messages', filter: `clinic_id=eq.${clinicId}` }, () => refreshSoon(250))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wa_inbox_conversations', filter: `clinic_id=eq.${clinicId}` }, () => refreshSoon(500))
      // Tersambung / tersambung ulang (mis. setelah HP aktif lagi): kejar pesan yang terlewat.
      .subscribe((status) => { if (status === 'SUBSCRIBED') refreshSoon(0); });
    return () => { supabase.removeChannel(ch); };
  }, [clinicId, refreshSoon]);

  // Aplikasi dibuka lagi / jaringan kembali: langsung segarkan (koneksi realtime HP sering tertidur di latar belakang).
  useEffect(() => {
    const wake = () => { if (!document.hidden) refreshSoon(0); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    window.addEventListener('pageshow', wake);
    return () => {
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
      window.removeEventListener('pageshow', wake);
    };
  }, [refreshSoon]);

  // Cadangan bila realtime tidak sampai, dan untuk pesan otomatis (template/kwitansi) yang tidak memicu realtime.
  useEffect(() => {
    if (!clinicId) return undefined;
    const id = setInterval(() => { if (!document.hidden) refreshSoon(0); }, 12000);
    return () => clearInterval(id);
  }, [clinicId, refreshSoon]);

  // Nomor Watzap tidak mengirim callback status: tarik status centang pesan keluar saat chat dibuka
  // dan berkala selama chat terbuka. Bablast memperbarui status lewat webhook (realtime di atas).
  useEffect(() => {
    if (!activeConv || activeCh !== 'waba') return undefined;
    let stop = false;
    const pull = async (limit) => {
      try {
        const { data } = await supabase.functions.invoke('wa-watzap-status', { body: { conversation_id: activeConv, limit } });
        if (!stop && data?.data?.updated > 0) { fetchMessages(); fetchThreads(); }
      } catch { /* status hanya pelengkap */ }
    };
    // Balasan admin yang diketik dari HP/dasbor Watzap tidak punya webhook: salin dari riwayat Watzap.
    const pullAdmin = async () => {
      try {
        const { data } = await supabase.functions.invoke('wa-watzap-pull', { body: { conversation_id: activeConv } });
        if (!stop && data?.inserted > 0) { fetchMessages(true); fetchThreads(true); }
      } catch { /* pelengkap */ }
    };
    pull(15);
    pullAdmin();
    const id = setInterval(() => { if (!document.hidden) { pull(3); pullAdmin(); } }, 20000);
    return () => { stop = true; clearInterval(id); };
  }, [activeConv, activeCh, fetchMessages, fetchThreads]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ block: 'end' }); }, [messages]);

  // Kolom ketik tumbuh mengikuti isi (maks ±5 baris).
  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text, activeConv]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const qf = QUICK.find((x) => x[0] === quick)[2];
    return threads.filter((t) => {
      if (filter !== 'all' && t.channel !== filter) return false;
      if (!qf(t)) return false;
      if (!q) return true;
      return [t.display_name, t.patient_name, t.contact_name, t.wa_id].some((v) => (v || '').toLowerCase().includes(q));
    });
  }, [threads, filter, query, quick]);

  // Hitungan tiap quick action (mengikuti filter nomor).
  const quickCounts = useMemo(() => {
    const inCh = threads.filter((t) => filter === 'all' || t.channel === filter);
    return Object.fromEntries(QUICK.map(([k, , fn]) => [k, inCh.filter(fn).length]));
  }, [threads, filter]);

  const openThread = (t) => setParams({ c: t.conversation_id, ch: t.channel });
  // Kembali ke daftar: pakai riwayat bila thread dibuka dari daftar, supaya tombol back HP terasa wajar.
  const closeThread = () => {
    if (window.history.state?.idx > 0) navigate(-1);
    else setParams({}, { replace: true });
  };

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
    // Di HP Enter = baris baru (tombol kirim yang mengirim); di desktop Enter = kirim.
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    if (e.key === 'Enter' && !e.shiftKey && !touch) { e.preventDefault(); send(); }
  };

  const openRename = () => {
    if (!active) return;
    setRenameValue(active.custom_name || active.display_name || '');
    setRenameOpen(true);
  };
  const saveRename = async () => {
    if (!active || renaming) return;
    const v = renameValue.trim().slice(0, 80);
    setRenaming(true);
    // Kosong = kembali ke nama otomatis (pasien / nama kontak / nomor).
    const { error } = await supabase.from('wa_inbox_conversations')
      .update({ custom_name: v || null }).eq('id', active.conversation_id);
    setRenaming(false);
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal menyimpan nama', description: error.message });
      return;
    }
    setRenameOpen(false);
    await fetchThreads();
  };

  const nameOf = (t) => t.display_name || t.patient_name || t.contact_name || contactIdOf(t);
  const left = active?.window_open ? hoursLeft(active.window_closes_at) : null;
  const canReply = !!active && active.window_open && !!left;

  // Sisipkan pemisah tanggal di antara pesan.
  const rows = useMemo(() => {
    const out = [];
    let lastDay = '';
    messages.forEach((m, i) => {
      const day = new Date(m.created_at).toDateString();
      if (day !== lastDay) { out.push({ type: 'day', key: `d-${day}`, label: dayLabel(m.created_at) }); lastDay = day; }
      const prev = messages[i - 1];
      out.push({ type: 'msg', key: m.id, m, first: !prev || prev.direction !== m.direction || new Date(prev.created_at).toDateString() !== day });
    });
    return out;
  }, [messages]);

  const List = (
    <div className={`flex-col min-h-0 md:border-r md:border-white/50 ${active ? 'hidden md:flex' : 'flex'}`}>
      <div className={`px-4 pt-[max(env(safe-area-inset-top),0.9rem)] pb-3 space-y-3 ${GLASS} rounded-none border-0 ring-0 border-b border-white/50`}>
        <div className="flex items-center justify-between">
          <h1 className="text-[28px] leading-8 font-bold tracking-tight text-slate-900">Chat</h1>
          {standalone && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="Menu" className="w-9 h-9 rounded-full bg-white/60 ring-1 ring-white/70 flex items-center justify-center text-slate-700 active:scale-95 transition">
                  <MoreHorizontal className="w-5 h-5" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-2xl bg-white/80 backdrop-blur-2xl border-white/60">
                <DropdownMenuItem asChild>
                  <Link to={`${base}/lead-booking`}><UserPlus className="w-4 h-4 mr-2" />Lead belum booking</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => signOut?.()} className="text-red-600 focus:text-red-600">
                  <LogOut className="w-4 h-4 mr-2" />Keluar
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="w-full h-9 rounded-xl bg-slate-900/[0.06] pl-9 pr-3 text-[15px] placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-orange-500/40"
            placeholder="Cari"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="flex p-0.5 rounded-xl bg-slate-900/[0.06]">
          {[['all', 'Semua'], ['waba', 'Watzap'], ['bablast', 'Bablast'], ['instagram', 'IG']].map(([v, l]) => (
            <button
              key={v}
              type="button"
              onClick={() => setFilter(v)}
              className={`flex-1 h-7 rounded-[10px] text-[13px] font-medium transition ${filter === v ? 'bg-white shadow text-slate-900' : 'text-slate-500'}`}
            >{l}</button>
          ))}
        </div>
        <div className="flex gap-1.5 overflow-x-auto -mx-4 px-4 pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {QUICK.map(([k, label]) => {
            const on = quick === k;
            const hot = k === 'followup' && quickCounts[k] > 0;
            return (
              <button
                key={k}
                type="button"
                onClick={() => setQuick(k)}
                className={`shrink-0 h-8 px-3 rounded-full text-[13px] font-medium flex items-center gap-1.5 transition ${on
                  ? 'bg-neutral-900 text-white'
                  : hot ? 'bg-orange-500/15 text-orange-700 ring-1 ring-orange-500/30' : 'bg-white/80 text-neutral-700 ring-1 ring-black/5'}`}
              >
                {label}
                {k !== 'all' && (
                  <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[11px] flex items-center justify-center ${on ? 'bg-white/25' : hot ? 'bg-orange-500 text-white' : 'bg-neutral-900/10'}`}>{quickCounts[k]}</span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">
        {loadingList ? (
          <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
        ) : visible.length === 0 ? (
          <p className="text-center text-sm text-slate-500 py-10">Tidak ada percakapan.</p>
        ) : visible.map((t) => {
          const sel = t.conversation_id === activeConv && t.channel === activeCh;
          const unread = t.unread_count > 0;
          return (
            <button
              key={`${t.conversation_id}-${t.channel}`}
              type="button"
              onClick={() => openThread(t)}
              className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition active:bg-white/70 ${sel ? 'bg-orange-500/10' : 'hover:bg-white/40'}`}
            >
              <Avatar name={nameOf(t)} t={t} />
              <div className="min-w-0 flex-1 border-b border-slate-900/[0.06] pb-2.5 -mb-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-[16px] truncate ${unread ? 'font-semibold' : 'font-medium'} text-slate-900`}>{nameOf(t)}</span>
                  <span className={`text-[12px] shrink-0 ${unread ? 'text-orange-600 font-medium' : 'text-slate-500'}`}>{fmtTime(t.last_at)}</span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  {t.last_direction === 'out' && <StatusIcon status={t.last_status} />}
                  <span className={`text-[14px] truncate flex-1 ${unread ? 'text-slate-800' : 'text-slate-500'}`}>
                    {String(t.last_preview || '').startsWith('(balasan admin dari HP') ? 'Dibalas admin' : (t.last_preview || '📎 Lampiran')}
                  </span>
                  <span className={`text-[10px] font-semibold px-1.5 py-px rounded-md ${channelOf(t.channel).cls}`}>{channelOf(t.channel).short}</span>
                  {unread && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-orange-500 text-white text-[11px] font-semibold flex items-center justify-center">{t.unread_count}</span>
                  )}
                </div>
                {(t.staff_role || !t.is_registered || t.lead_status) && (
                  <div className="flex flex-wrap gap-1 mt-1"><StatusTags t={t} /></div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const Thread = (
    <div className={`flex-col min-h-0 min-w-0 ${active ? 'flex' : 'hidden md:flex'}`}>
      {!active ? (
        <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-2">
          <MessageCircle className="w-12 h-12" strokeWidth={1.5} />
          <p className="text-sm">Pilih percakapan untuk membaca dan membalas.</p>
        </div>
      ) : (
        <>
          <div className={`px-2 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 flex items-center gap-1 ${GLASS} rounded-none ring-0 border-b border-white/50`}>
            <button type="button" onClick={closeThread} aria-label="Kembali" className="md:hidden h-10 pl-1 pr-2 flex items-center text-orange-600 active:opacity-60">
              <ChevronLeft className="w-7 h-7" />
            </button>
            <Avatar name={nameOf(active)} t={active} size="w-10 h-10 text-sm" />
            <button type="button" onClick={openRename} className="min-w-0 flex-1 text-left ml-1.5 group" aria-label="Ubah nama">
              <span className="flex items-center gap-1.5">
                <span className="font-semibold text-[16px] text-slate-900 truncate">{nameOf(active)}</span>
                <Pencil className="w-3.5 h-3.5 text-slate-400 shrink-0 group-hover:text-orange-600" />
              </span>
              <span className="block text-[12px] text-slate-500 truncate">
                {contactIdOf(active)} • {channelOf(active.channel).label}
                {canReply ? ` • sisa ${left}` : ' • jendela 24 jam tertutup'}
              </span>
              {(active.staff_role || !active.is_registered || active.lead_status) && (
                <span className="flex flex-wrap gap-1 mt-0.5"><StatusTags t={active} /></span>
              )}
            </button>
            {(active.ai_handoff || active.ai_paused) && (
              <span className={`mr-2 shrink-0 inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-full ${active.ai_handoff ? 'bg-rose-500/15 text-rose-700' : 'bg-slate-500/15 text-slate-600'}`}>
                <Bot className="w-3 h-3" />{active.ai_handoff ? 'Admin' : 'AI dijeda'}
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3">
            {loadingMsgs ? (
              <div className="flex justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-slate-400" /></div>
            ) : rows.map((r) => {
              if (r.type === 'day') {
                return (
                  <div key={r.key} className="flex justify-center my-3">
                    <span className="text-[11px] font-medium text-slate-600 bg-white/60 backdrop-blur-xl ring-1 ring-white/60 rounded-full px-3 py-1">{r.label}</span>
                  </div>
                );
              }
              const { m, first } = r;
              const out = m.direction === 'out';
              return (
                <div key={r.key} className={`flex ${out ? 'justify-end' : 'justify-start'} ${first ? 'mt-2' : 'mt-0.5'}`}>
                  <div className={`max-w-[82%] md:max-w-[65%] rounded-[20px] px-3.5 py-2 text-[15px] leading-snug shadow-sm ${out
                    ? 'bg-gradient-to-b from-neutral-800 to-black text-white rounded-br-md'
                    : 'bg-white/80 backdrop-blur-xl ring-1 ring-white/70 text-slate-900 rounded-bl-md'}`}
                  >
                    <Media msg={m} />
                    {isPhoneEcho(m)
                      ? <p className="italic text-white/80 flex items-center gap-1.5"><Smartphone className="w-4 h-4 shrink-0" />Dibalas admin</p>
                      : m.body && <p className="whitespace-pre-wrap break-words">{m.body}</p>}
                    <div className={`flex items-center justify-end gap-1 mt-0.5 text-[10.5px] ${out ? 'text-white/70' : 'text-slate-400'}`}>
                      {out && m.template_name && <span>template •</span>}
                      {out && m.auto && <span>otomatis • {m.auto_label} •</span>}
                      {out && !m.auto && !m.sent_by && !isPhoneEcho(m) && <span>{m.origin === 'admin_device' ? 'admin •' : 'otomatis •'}</span>}
                      <span>{fmtClock(m.created_at)}</span>
                      {out && <StatusIcon status={m.status} onBubble />}
                    </div>
                    {m.status === 'failed' && m.error_message && (
                      <p className="text-[11px] text-red-100 mt-0.5">Gagal: {m.error_message}</p>
                    )}
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>

          <div className={`px-3 pt-2 pb-[max(env(safe-area-inset-bottom),0.6rem)] ${GLASS} rounded-none ring-0 border-t border-white/50`}>
            {!canReply && (
              <p className="text-xs text-amber-800 bg-amber-100/70 rounded-xl p-2.5 mb-2">
                {active.channel === 'instagram'
                  ? 'Jendela 24 jam DM Instagram sudah tertutup. Balasan baru bisa dikirim setelah pasien menulis lagi di Instagram.'
                  : `Jendela 24 jam di nomor ${channelOf(active.channel).label} sudah tertutup. WhatsApp hanya mengizinkan template yang disetujui Meta; balasan baru bisa dikirim setelah pasien menulis lagi di nomor ini.`}
              </p>
            )}
            <div className="flex gap-2 items-end">
              <textarea
                ref={taRef}
                rows={1}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKeyDown}
                disabled={!canReply || sending}
                placeholder={canReply ? `Pesan lewat ${channelOf(active.channel).label}` : 'Tidak bisa membalas'}
                className="flex-1 resize-none rounded-[22px] bg-white/80 ring-1 ring-white/70 px-4 py-2 text-[16px] leading-6 outline-none focus:ring-2 focus:ring-orange-500/40 disabled:opacity-50 max-h-[132px]"
              />
              <button
                type="button"
                onClick={send}
                disabled={!canReply || sending || !text.trim()}
                aria-label="Kirim"
                className="w-10 h-10 shrink-0 rounded-full bg-orange-500 text-white flex items-center justify-center shadow-md disabled:opacity-40 active:scale-95 transition"
              >
                {sending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5 -ml-0.5" />}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );

  const shell = (
    <div
      style={FONT}
      className={`overflow-hidden grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] md:grid-cols-[360px_1fr] bg-neutral-100 ${standalone
        ? 'fixed inset-0'
        : 'relative rounded-app-lg border border-white/60 shadow-sm h-[calc(100dvh-14rem)] min-h-[420px]'}`}
    >
      <div className="relative contents">
        {List}
        {Thread}
      </div>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="rounded-3xl bg-white/80 backdrop-blur-2xl border-white/60 max-w-sm">
          <DialogHeader>
            <DialogTitle>Ubah nama chat</DialogTitle>
            <DialogDescription>Nama ini hanya tampil di inbox. Kosongkan untuk kembali ke nama otomatis.</DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            maxLength={80}
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') saveRename(); }}
            placeholder={active?.patient_name || active?.contact_name || (active ? contactIdOf(active) : '')}
          />
          <DialogFooter className="gap-2">
            <Button variant="ghost" onClick={() => setRenameOpen(false)}>Batal</Button>
            <Button onClick={saveRename} disabled={renaming} className="bg-neutral-900 hover:bg-black text-white">
              {renaming && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );

  if (standalone) return shell;
  return (
    <div className="space-y-3">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Inbox WhatsApp</h1>
        <p className="text-sm text-slate-600">
          Chat pasien dari kedua nomor. Balasan dikirim lewat nomor tempat pasien menghubungi.
        </p>
      </div>
      {shell}
    </div>
  );
};

export default WaInboxPage;
