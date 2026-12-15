import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/use-toast';
import { Users, Loader2, LogIn, ShieldAlert, ShieldCheck, LogOut } from 'lucide-react';
import {
  disconnectGoogleContacts,
  getGoogleContactsStatus,
  setGoogleContactsEnabled,
  startGoogleContactsOAuth,
} from '@/lib/api';

// Sinkron otomatis kontak pasien ke Google Kontak (khusus klinik Kaffah).
// Setiap pasien disimpan / nomor HP berubah, kontak di Google (dan WhatsApp di HP klinik) ikut diperbarui
// dengan format "Px. ..." yang sama dengan impor kontak "Pasien Kaffah Px".
const GoogleContactsSettings = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await getGoogleContactsStatus();
    if (error) toast({ variant: 'destructive', title: 'Gagal memuat Google Kontak', description: error.message });
    setStatus(data || null);
    setLoading(false);
  };

  useEffect(() => {
    load();
    const params = new URLSearchParams(window.location.search);
    const result = params.get('contacts_status');
    if (!result) return;
    if (result === 'success') {
      toast({ title: 'Berhasil', description: 'Google Kontak terhubung. Pasien baru akan otomatis tersimpan di kontak.' });
    } else {
      toast({ variant: 'destructive', title: 'Gagal Menghubungkan', description: params.get('contacts_message') || 'Terjadi kesalahan.' });
    }
    params.delete('contacts_status');
    params.delete('contacts_message');
    window.history.replaceState({}, '', `${window.location.pathname}${params.toString() ? `?${params}` : ''}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const connect = async () => {
    setBusy(true);
    const { data, error } = await startGoogleContactsOAuth();
    if (error || !data?.url) {
      toast({ variant: 'destructive', title: 'Gagal Memulai', description: error?.message || 'Tidak bisa memulai koneksi Google Kontak.' });
      setBusy(false);
      return;
    }
    window.location.href = data.url;
  };

  const toggle = async (enabled) => {
    setBusy(true);
    const { error } = await setGoogleContactsEnabled(enabled);
    if (error) toast({ variant: 'destructive', title: 'Gagal', description: error.message });
    await load();
    setBusy(false);
  };

  const disconnect = async () => {
    if (!window.confirm('Putuskan Google Kontak? Kontak yang sudah tersimpan di Google tidak dihapus.')) return;
    setBusy(true);
    const { error } = await disconnectGoogleContacts();
    if (error) toast({ variant: 'destructive', title: 'Gagal', description: error.message });
    await load();
    setBusy(false);
  };

  const connected = !!status?.connected;

  return (
    <div className="bg-white p-4 rounded-app-sm border border-slate-200 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Label className="text-base flex items-center gap-2">
            <Users className="w-5 h-5 text-app-accent" /> Sinkron Google Kontak Pasien
          </Label>
          <p className="text-xs text-slate-500 mt-1">
            Setiap pasien baru disimpan atau nomor HP-nya berubah, kontaknya otomatis tersimpan di Google Kontak
            (label "Pasien Kaffah Px") dengan format Px. dan ikut muncul di WhatsApp HP klinik.
          </p>
        </div>
        {!loading && (connected ? (
          <span className="shrink-0 flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5" /> Terhubung
          </span>
        ) : (
          <span className="shrink-0 flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-full">
            <ShieldAlert className="w-3.5 h-3.5" /> Belum Terhubung
          </span>
        ))}
      </div>

      {loading ? (
        <div className="p-4 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-slate-300" /></div>
      ) : connected ? (
        <div className="space-y-3">
          <div className="bg-emerald-50 border border-emerald-100 rounded-app-sm p-3 text-sm text-emerald-800">
            Terhubung sebagai <strong>{status.email || 'akun Google'}</strong>.
            {status.last_synced_at && (
              <> Terakhir sinkron {new Date(status.last_synced_at).toLocaleString('id-ID')}.</>
            )}
            {status.pending > 0 && <> {status.pending} nomor menunggu.</>}
            {status.failed > 0 && <span className="text-red-700"> {status.failed} nomor gagal disinkron.</span>}
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-slate-700">
              <Switch checked={!!status.enabled} disabled={busy} onCheckedChange={toggle} />
              Sinkron otomatis {status.enabled ? 'aktif' : 'dijeda'}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={connect} disabled={busy}>Ganti akun</Button>
              <Button variant="outline" size="sm" onClick={disconnect} disabled={busy} className="text-red-600">
                <LogOut className="w-4 h-4 mr-1" /> Putuskan
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-50 border border-slate-200 rounded-app-sm p-3 space-y-3">
          <p className="text-sm text-slate-600">
            Login dengan akun Google yang dipakai WhatsApp klinik, lalu izinkan akses Kontak. Jika muncul
            peringatan "Google hasn't verified this app", pilih Advanced lalu lanjutkan.
          </p>
          <Button onClick={connect} disabled={busy} className="bg-app-accent hover:bg-app-accent-hover">
            {busy ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <LogIn className="w-4 h-4 mr-2" />}
            Hubungkan Google Kontak
          </Button>
        </div>
      )}
    </div>
  );
};

export default GoogleContactsSettings;
