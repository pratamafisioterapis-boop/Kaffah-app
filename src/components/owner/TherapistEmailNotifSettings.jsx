import React, { useEffect, useState } from 'react';
import { Loader2, Mail } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import { Switch } from '@/components/ui/switch';

// Owner memilih terapis mana yang menerima email notifikasi booking & jadwal besok.
// Disimpan di physiotherapists.email_notif_enabled (dibaca send-push-notification dan cron jadwal besok).
const TherapistEmailNotifSettings = () => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const clinicId = userDetails?.clinic_id;

  const [therapists, setTherapists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);

  useEffect(() => {
    if (!clinicId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from('physiotherapists')
        .select('id, name, email, is_active, email_notif_enabled')
        .eq('clinic_id', clinicId)
        .order('name', { ascending: true });
      if (cancelled) return;
      if (error) {
        toast({ variant: 'destructive', title: 'Gagal memuat terapis', description: error.message });
      }
      setTherapists(data || []);
      setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [clinicId, toast]);

  const handleToggle = async (therapist, value) => {
    setSavingId(therapist.id);
    setTherapists((prev) => prev.map((t) => (t.id === therapist.id ? { ...t, email_notif_enabled: value } : t)));
    const { error } = await supabase
      .from('physiotherapists')
      .update({ email_notif_enabled: value })
      .eq('id', therapist.id);
    setSavingId(null);
    if (error) {
      setTherapists((prev) => prev.map((t) => (t.id === therapist.id ? { ...t, email_notif_enabled: !value } : t)));
      toast({ variant: 'destructive', title: 'Gagal menyimpan', description: error.message });
    } else {
      toast({ title: `Email ${value ? 'diaktifkan' : 'dimatikan'} untuk ${therapist.name}` });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 animate-spin text-app-accent" />
      </div>
    );
  }

  return (
    <div className="bg-white p-6 rounded-app border border-slate-200 space-y-4 max-w-xl">
      <h3 className="font-semibold text-slate-800 flex items-center gap-2"><Mail className="w-4 h-4" /> Email Notifikasi Terapis</h3>
      <p className="text-sm text-slate-500">
        Aktifkan atau matikan email notifikasi booking dan jadwal besok untuk tiap terapis. Notifikasi push tidak terpengaruh.
      </p>
      {therapists.length === 0 ? (
        <p className="text-sm text-slate-500">Belum ada terapis.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {therapists.map((t) => (
            <li key={t.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-slate-800 truncate">
                  {t.name}{t.is_active === false && <span className="ml-2 text-xs text-slate-400">(nonaktif)</span>}
                </p>
                <p className="text-xs text-slate-500 truncate">{t.email || 'Email belum diisi'}</p>
              </div>
              <Switch
                checked={t.email_notif_enabled !== false}
                disabled={savingId === t.id}
                onCheckedChange={(v) => handleToggle(t, v)}
                aria-label={`Email notifikasi ${t.name}`}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default TherapistEmailNotifSettings;
