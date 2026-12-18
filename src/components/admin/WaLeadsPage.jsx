import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { isOnInboxDomain } from '@/lib/domainRouting';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import PageHero from '@/components/shared/PageHero';
import { confirmAction } from '@/lib/confirmAction';
import {
  Loader2, MessageCircle, Clock, Copy, CheckCircle2, XCircle, History, AlertTriangle,
} from 'lucide-react';

// Dua nomor WhatsApp resmi klinik. `channel` sama dengan wa_inbox_messages.channel.
const CHANNELS = [
  { value: 'waba', label: 'Watzap', hint: '0812-3333-9435' },
  { value: 'bablast', label: 'Bablast (Kimmy)', hint: '0852-4596-5745' },
];

const MAX_TOUCHES = 3;

const firstName = (lead) => {
  const raw = (lead.patient_name || lead.contact_name || '').trim();
  const w = raw.split(/\s+/)[0] || '';
  return w.replace(/[^\p{L}\p{N}'-]/gu, '');
};

// Draf pesan per segmen dan urutan sentuhan. Tidak memuat info kesehatan.
function buildDraft(lead, clinicName) {
  const nama = firstName(lead);
  const sapa = nama ? `Halo Kak ${nama}` : 'Halo Kak';
  const klinik = clinicName ? ` di ${clinicName}` : '';
  const n = lead.next_touch_no;
  if (lead.segment === 'lama') {
    const terapis = lead.last_therapist ? ` dengan ${lead.last_therapist}` : '';
    if (n === 1) return `${sapa} 😊 Tadi sempat menanyakan jadwal terapi ya? Kalau Kakak mau lanjut sesi${terapis}, kabari hari dan jam yang Kakak inginkan, nanti kami bantu cek slot kosongnya 🙏`;
    if (n === 2) return `${sapa}, semoga kondisinya makin membaik 🙏 Kalau berkenan lanjut terapi${klinik}, tinggal balas hari dan jam yang diinginkan, kami bantu booking-kan.`;
    return `${sapa}, ini pesan terakhir dari kami ya 🙏 Kapan pun Kakak siap lanjut terapi, chat kami saja, nanti kami bantu atur jadwalnya. Sehat selalu 🤍`;
  }
  if (n === 1) return `${sapa} 😊 Tadi sempat menanyakan layanan kami${klinik} ya. Kalau Kakak berkenan, kami bisa bantu pilihkan jadwal terapi yang paling cocok. Boleh info hari dan jam yang diinginkan? 🙏`;
  if (n === 2) return `${sapa}, kami menyapa lagi 🙏 Jadwal terapi minggu ini masih ada beberapa slot. Kalau tertarik, tinggal balas hari dan jam yang Kakak inginkan, kami bantu booking-kan.`;
  return `${sapa}, ini pesan terakhir dari kami ya 🙏 Kapan pun Kakak siap mulai terapi, chat kami saja, nanti kami bantu atur jadwalnya. Semoga sehat selalu 🤍`;
}

const fmtDateTime = (iso) => new Date(iso).toLocaleString('id-ID', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
});
const fmtDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric',
});

const hoursLeft = (iso) => {
  const h = (new Date(iso).getTime() - Date.now()) / 36e5;
  if (h <= 0) return null;
  return h >= 1 ? `${Math.floor(h)} jam` : `${Math.max(1, Math.round(h * 60))} menit`;
};

const WaLeadsPage = () => {
  const { user, userDetails } = useAuth();
  const { toast } = useToast();
  const [leads, setLeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [channel, setChannel] = useState('waba');
  const [segment, setSegment] = useState('lama');
  const [onlyDue, setOnlyDue] = useState(true);
  const [clinicName, setClinicName] = useState('');
  const [active, setActive] = useState(null); // lead yang sedang di-follow-up
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  const fetchLeads = useCallback(async () => {
    const { data, error } = await supabase.rpc('wa_leads_belum_booking');
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal memuat lead', description: error.message });
    } else {
      setLeads(data || []);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => { fetchLeads(); }, [fetchLeads]);

  useEffect(() => {
    if (!userDetails?.clinic_id) return;
    supabase.from('clinics').select('name').eq('id', userDetails.clinic_id).maybeSingle()
      .then(({ data }) => setClinicName(data?.name || ''));
  }, [userDetails?.clinic_id]);

  const counts = useMemo(() => {
    const c = {};
    leads.forEach((l) => {
      const k = `${l.channel}:${l.segment}`;
      c[k] = c[k] || { all: 0, due: 0 };
      c[k].all += 1;
      if (l.is_due) c[k].due += 1;
    });
    return c;
  }, [leads]);

  const list = useMemo(
    () => leads.filter((l) => l.channel === channel && l.segment === segment && (!onlyDue || l.is_due)),
    [leads, channel, segment, onlyDue],
  );

  const channelInfo = CHANNELS.find((c) => c.value === channel);

  const openLead = (lead) => {
    setActive(lead);
    setDraft(buildDraft(lead, clinicName));
  };

  const recordTouch = async (lead, kind, message) => {
    const { error } = await supabase.from('wa_lead_touches').insert({
      clinic_id: userDetails.clinic_id,
      conversation_id: lead.conversation_id,
      channel: lead.channel,
      kind,
      touch_no: kind === 'sent' ? lead.next_touch_no : null,
      message: message || null,
      sent_by: user.id,
    });
    if (error) throw error;
  };

  const sendViaApp = async () => {
    if (!draft.trim()) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('wa-inbox-send', {
        body: { conversation_id: active.conversation_id, channel: active.channel, body: draft.trim() },
      });
      if (error || !data?.success) {
        throw new Error(data?.error || error?.message || 'Pengiriman gagal');
      }
      await recordTouch(active, 'sent', draft.trim());
      toast({ title: 'Pesan terkirim', description: `Sentuhan ke-${active.next_touch_no} dicatat.` });
      setActive(null);
      fetchLeads();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal mengirim', description: e.message });
    } finally {
      setBusy(false);
    }
  };

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      toast({ title: 'Pesan disalin' });
    } catch {
      toast({ variant: 'destructive', title: 'Tidak bisa menyalin otomatis', description: 'Salin teks secara manual.' });
    }
  };

  const markContacted = async () => {
    setBusy(true);
    try {
      await recordTouch(active, 'sent', draft.trim());
      toast({ title: 'Ditandai sudah dihubungi', description: `Sentuhan ke-${active.next_touch_no} dicatat.` });
      setActive(null);
      fetchLeads();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal menyimpan', description: e.message });
    } finally {
      setBusy(false);
    }
  };

  const closeLead = async (lead) => {
    const ok = await confirmAction('Tutup lead ini? Lead tidak akan muncul lagi sampai pasien mengirim pesan baru.');
    if (!ok) return;
    try {
      await recordTouch(lead, 'closed', null);
      toast({ title: 'Lead ditutup' });
      setActive(null);
      fetchLeads();
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal menutup lead', description: e.message });
    }
  };

  const Card = ({ lead }) => {
    const title = lead.patient_name || lead.contact_name || `+${lead.wa_id}`;
    const left = lead.window_open ? hoursLeft(lead.window_closes_at) : null;
    return (
      <div className="border border-slate-200 rounded-app p-3 sm:p-4 bg-white flex flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-semibold text-slate-900 truncate">{title}</p>
            <p className="text-xs text-slate-500">+{lead.wa_id}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 justify-end">
            <Badge variant="outline">Sentuhan {lead.next_touch_no}/{MAX_TOUCHES}</Badge>
            {lead.is_due
              ? <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Siap di-follow-up</Badge>
              : <Badge variant="secondary">Menunggu {fmtDateTime(lead.due_at)}</Badge>}
          </div>
        </div>

        <p className="text-sm text-slate-700 line-clamp-3 whitespace-pre-line">
          “{lead.last_in_preview || '(tanpa teks)'}”
        </p>
        <p className="text-xs text-slate-500 flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" />Chat terakhir {fmtDateTime(lead.last_in_at)}
        </p>
        {lead.segment === 'lama' && lead.last_session_date && (
          <p className="text-xs text-slate-500 flex items-center gap-1">
            <History className="w-3.5 h-3.5" />Terapi terakhir {fmtDate(lead.last_session_date)}
            {lead.last_therapist ? ` • ${lead.last_therapist}` : ''}
          </p>
        )}

        <div className="flex flex-wrap gap-1.5">
          {lead.answered
            ? <Badge variant="outline" className="text-slate-600">Sudah dibalas</Badge>
            : <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 gap-1"><AlertTriangle className="w-3 h-3" />Belum dibalas</Badge>}
          {lead.ai_handoff && <Badge className="bg-rose-100 text-rose-700 hover:bg-rose-100">Diserahkan AI ke admin</Badge>}
          {lead.window_open
            ? <Badge variant="outline" className="text-emerald-700 border-emerald-200">Jendela 24 jam: sisa {left}</Badge>
            : <Badge variant="outline" className="text-slate-500">Jendela 24 jam tertutup</Badge>}
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" onClick={() => openLead(lead)} className="gap-1.5">
            <MessageCircle className="w-4 h-4" />Follow-up
          </Button>
          <Button size="sm" variant="ghost" onClick={() => closeLead(lead)} className="gap-1.5 text-slate-600">
            <XCircle className="w-4 h-4" />Tutup
          </Button>
        </div>
      </div>
    );
  };

  const canSendFromApp = active && active.window_open;
  let sendBlockedReason = '';
  if (active && !canSendFromApp) {
    sendBlockedReason = 'Jendela 24 jam di nomor ini sudah tertutup, jadi WhatsApp hanya mengizinkan template yang disetujui Meta (belum ada template untuk follow-up lead). Salin pesan dan kirim manual, lalu tandai sudah dihubungi.';
  }

  return (
    <div className="space-y-4 sm:space-y-6 p-3 sm:p-0 pt-[max(env(safe-area-inset-top),0.75rem)] sm:pt-0">
      {isOnInboxDomain() && (
        <Link to={`${userDetails?.role === 'owner' ? '/owner' : '/admin'}/inbox`} className="inline-flex items-center gap-1 text-sm font-medium text-orange-600">
          ← Kembali ke chat
        </Link>
      )}
      <PageHero
        image="/hero/clinara-followup-hero.webp"
        title="Lead Belum"
        highlight="Booking"
        description="Pasien yang sudah bertanya lewat WhatsApp tetapi belum membuat appointment."
      />

      <div className="bg-white rounded-app-lg shadow-sm border border-slate-200 p-3 sm:p-6 space-y-4">
        <Tabs value={channel} onValueChange={setChannel}>
          <TabsList className="w-full h-auto justify-start gap-1.5 bg-slate-50 border border-slate-200 rounded-app p-1.5">
            {CHANNELS.map((c) => {
              const total = ['lama', 'baru'].reduce((s, seg) => s + (counts[`${c.value}:${seg}`]?.all || 0), 0);
              return (
                <TabsTrigger key={c.value} value={c.value} className="gap-1.5 text-xs sm:text-sm font-semibold">
                  {c.label} <span className="opacity-60">({total})</span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-600">
            Nomor {channelInfo.label} ({channelInfo.hint}). Pesan hanya dikirim bila Anda menekan tombol kirim.
          </p>
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" checked={onlyDue} onChange={(e) => setOnlyDue(e.target.checked)} />
            Hanya yang sudah waktunya
          </label>
        </div>

        <Tabs value={segment} onValueChange={setSegment}>
          <TabsList className="w-full h-auto justify-start gap-1.5 bg-slate-50 border border-slate-200 rounded-app p-1.5">
            <TabsTrigger value="lama" className="gap-1.5 text-xs sm:text-sm font-semibold">
              Pasien lama <span className="opacity-60">({counts[`${channel}:lama`]?.due || 0}/{counts[`${channel}:lama`]?.all || 0})</span>
            </TabsTrigger>
            <TabsTrigger value="baru" className="gap-1.5 text-xs sm:text-sm font-semibold">
              Pasien baru <span className="opacity-60">({counts[`${channel}:baru`]?.due || 0}/{counts[`${channel}:baru`]?.all || 0})</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value={segment} className="mt-4 sm:mt-6">
            {loading ? (
              <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-slate-400" /></div>
            ) : list.length === 0 ? (
              <div className="text-center py-16 text-slate-500 text-sm">Tidak ada lead di daftar ini.</div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((l) => <Card key={`${l.conversation_id}-${l.channel}`} lead={l} />)}
              </div>
            )}
          </TabsContent>
        </Tabs>
        <p className="text-xs text-slate-500">
          Angka di tab: siap di-follow-up / total. Lead keluar otomatis setelah pasien membuat appointment,
          masuk waiting list, atau sudah 3 kali dihubungi. Jeda sentuhan: 3 jam, 1 hari, 3 hari.
        </p>
      </div>

      <Dialog open={!!active} onOpenChange={(o) => { if (!o && !busy) setActive(null); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Follow-up sentuhan ke-{active?.next_touch_no}</DialogTitle>
            <DialogDescription>
              {active && `${active.patient_name || active.contact_name || `+${active.wa_id}`} • ${channelInfo.label} • pasien ${active.segment}`}
            </DialogDescription>
          </DialogHeader>
          <Textarea rows={7} value={draft} onChange={(e) => setDraft(e.target.value)} />
          {sendBlockedReason && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-app p-2">{sendBlockedReason}</p>
          )}
          <DialogFooter className="gap-2 sm:gap-2 flex-wrap">
            <Button variant="outline" onClick={copyDraft} className="gap-1.5"><Copy className="w-4 h-4" />Salin</Button>
            {!canSendFromApp && (
              <Button variant="outline" onClick={markContacted} disabled={busy} className="gap-1.5">
                <CheckCircle2 className="w-4 h-4" />Tandai sudah dihubungi
              </Button>
            )}
            {canSendFromApp && (
              <Button onClick={sendViaApp} disabled={busy || !draft.trim()} className="gap-1.5">
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />}Kirim via {channelInfo.label}
              </Button>
            )}
          </DialogFooter>
          {active && (
            <Link to={`${userDetails?.role === 'owner' ? '/owner' : '/admin'}/inbox?c=${active.conversation_id}&ch=${active.channel}`} className="text-xs text-slate-500 underline">
              Buka percakapan di Inbox
            </Link>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default WaLeadsPage;
