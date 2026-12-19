import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Loader2, MapPin, ShieldCheck, ShieldAlert, LogIn, RefreshCw } from 'lucide-react';
import { getGoogleBusinessStatus, startGoogleBusinessOAuth, syncGoogleBusinessReviews } from '@/lib/api';

// Hubungkan Google Business Profile klinik untuk sinkron ulasan (khusus owner).
// Status dibaca dari gbp-oauth action "status". Redirect dari Google kembali ke tab ini
// dengan ?gbp_status=success|error (lihat gbp-oauth di supabase/functions).
const GoogleBusinessSettings = () => {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [status, setStatus] = useState(null);
  const [statusError, setStatusError] = useState('');
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    handleOAuthRedirectResult();
    fetchStatus();
  }, []);

  const handleOAuthRedirectResult = () => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('gbp_status');
    if (!result) return;

    if (result === 'success') {
      toast({ title: 'Berhasil', description: 'Google Business Profile berhasil terhubung.' });
    } else if (result === 'error') {
      toast({ variant: 'destructive', title: 'Gagal Menghubungkan', description: params.get('gbp_message') || 'Terjadi kesalahan.' });
    }

    params.delete('gbp_status');
    params.delete('gbp_message');
    params.delete('tab');
    const newUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
    window.history.replaceState({}, '', newUrl);
  };

  const fetchStatus = async () => {
    setLoading(true);
    const { data, error } = await getGoogleBusinessStatus();
    if (error || !data) {
      setStatus(null);
      setStatusError(error?.message || 'Status belum bisa dibaca.');
    } else {
      setStatus(data);
      setStatusError('');
    }
    setLoading(false);
  };

  const handleConnect = async () => {
    setConnecting(true);
    const { data, error } = await startGoogleBusinessOAuth();
    if (error || !data?.url) {
      toast({ variant: 'destructive', title: 'Gagal Memulai', description: error?.message || 'Tidak bisa memulai koneksi Google Business Profile.' });
      setConnecting(false);
      return;
    }
    window.location.href = data.url;
  };

  const handleSync = async () => {
    setSyncing(true);
    const { data, error } = await syncGoogleBusinessReviews();
    setSyncing(false);
    if (error || !data) {
      toast({ variant: 'destructive', title: 'Sinkron Gagal', description: error?.message || 'Sinkron ulasan belum berhasil.' });
    } else {
      toast({
        title: 'Tarik ulasan selesai',
        description: `Ulasan ditarik: ${data.fetched ?? 0}. Draf untuk ${data.drafts_queued ?? 0} ulasan dibuat di latar. Tekan lagi beberapa menit kemudian bila masih ada yang belum berdraf. Balasan tidak dikirim sebelum disetujui.`,
      });
    }
    fetchStatus();
  };

  const connected = !!status?.connected;

  return (
    <div className="bg-white p-6 rounded-app border border-slate-200 space-y-4 max-w-xl">
      <h3 className="font-semibold text-slate-800 flex items-center gap-2">
        <MapPin className="w-4 h-4" /> Google Business Profile
      </h3>
      <p className="text-sm text-slate-500">
        Dipakai untuk menarik ulasan Google klinik. Balasan ulasan hanya tayang setelah disetujui lewat Telegram.
      </p>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" /> Memuat status...
        </div>
      ) : statusError ? (
        <div className="flex items-start gap-2 bg-amber-50 text-amber-800 text-xs p-3 rounded-app-sm">
          <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
          <span>Status belum bisa dibaca: {statusError}</span>
        </div>
      ) : connected ? (
        <div className="flex items-start gap-2 bg-emerald-50 text-emerald-800 text-sm p-3 rounded-app-sm">
          <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="space-y-1">
            <div>
              Terhubung sebagai <strong>{status.connectedEmail || 'akun Google'}</strong>.
            </div>
            {status.lastSyncedAt ? (
              <div className="text-xs">
                Sinkron terakhir: {new Date(status.lastSyncedAt).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' })}
                {status.lastSyncStatus === 'error' && status.lastSyncError ? ` (gagal: ${status.lastSyncError})` : ''}
              </div>
            ) : (
              <div className="text-xs">Belum pernah disinkron.</div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2 bg-app-soft text-app-accent-hover text-sm p-3 rounded-app-sm">
          <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" />
          <span>Belum terhubung. Hubungkan dengan akun Google yang mengelola profil bisnis klinik.</span>
        </div>
      )}

      <div>
        <Button onClick={handleConnect} disabled={connecting || loading} className="gap-2">
          {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
          {connected ? 'Hubungkan ulang' : 'Hubungkan Google Business'}
        </Button>
        {connected && (
          <Button variant="outline" onClick={handleSync} disabled={syncing || loading} className="gap-2 ml-2">
            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            {syncing ? 'Menyinkron...' : 'Sinkron sekarang'}
          </Button>
        )}
      </div>
    </div>
  );
};

export default GoogleBusinessSettings;
