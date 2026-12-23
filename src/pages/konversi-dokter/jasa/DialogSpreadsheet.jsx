import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { rupiah } from '@/utils/jasaFisio/hitung';
import { idSpreadsheet, panggilSpreadsheet } from '@/utils/jasaFisio/api';
import { bulanLabel } from './bulan';

const TEMPLATE = '2026-12';

const DialogSpreadsheet = ({ onClose, bulan, h, data, angka, onData }) => {
  const [link, setLink] = useState(data.spreadsheetId ? `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}` : '');
  const [akun, setAkun] = useState(null);
  const [sibuk, setSibuk] = useState(false);
  const [tanya, setTanya] = useState('');
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState(null);
  const id = idSpreadsheet(link);
  const label = bulanLabel(bulan);

  useEffect(() => {
    let aktif = true;
    panggilSpreadsheet({ aksi: 'akun' }).then((r) => { if (aktif) setAkun(r); })
      .catch((e) => { if (aktif) { setAkun({ tersambung: false }); setGalat(e.message); } });
    return () => { aktif = false; };
  }, []);

  const sambung = async () => {
    setSibuk(true); setGalat('');
    try {
      const r = await panggilSpreadsheet({ aksi: 'sambung', asal: window.location.origin });
      window.location.href = r.url;
    } catch (e) { setGalat(e.message); setSibuk(false); }
  };
  const putus = async () => {
    setSibuk(true); setGalat('');
    try { setAkun(await panggilSpreadsheet({ aksi: 'putus' })); } catch (e) { setGalat(e.message); }
    setSibuk(false);
  };

  const kirim = async (timpa) => {
    setSibuk(true); setGalat(''); setTanya('');
    try {
      const r = await panggilSpreadsheet({
        bulan, spreadsheetId: id, timpa, angka,
        penerima: data.penerima, aturan: data.aturan, tabungan: data.tabungan, diTf: data.diTf,
      });
      if (id !== data.spreadsheetId) onData({ spreadsheetId: id });
      if (r.perluSetuju) setTanya(r.tab); else setHasil(r);
    } catch (e) {
      setGalat(e.message);
      if (e.kode === 'belum_tersambung') setAkun({ tersambung: false });
    } finally {
      setSibuk(false);
    }
  };

  const sama = hasil && Math.abs((Number(hasil.totalTf) || 0) - h.totalTf) < 1;

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !sibuk) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Kirim {label} ke spreadsheet</DialogTitle>
          <DialogDescription>Dibuatkan tab baru dengan format yang sama seperti Desember 2026, lengkap dengan rumusnya.</DialogDescription>
        </DialogHeader>

        {!akun ? <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div> : !akun.tersambung ? (
          <div className="space-y-3 text-sm text-slate-600">
            <p>Sambungkan dulu akun Google pemilik spreadsheet-nya. Cukup sekali. Akun ini hanya dipakai di halaman ini.</p>
            {galat && <Galat>{galat}</Galat>}
            <Button disabled={sibuk} onClick={sambung}>{sibuk && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Sambungkan akun Google</Button>
          </div>
        ) : bulan <= TEMPLATE ? (
          <p className="text-sm text-slate-600">Tab Desember 2026 dan sebelumnya tidak diubah dari aplikasi. Pilih Januari 2027 atau sesudahnya.</p>
        ) : hasil ? (
          <div className="space-y-3 text-sm">
            <p className="flex gap-2 font-semibold text-app-ink"><CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />Tab {hasil.tab} sudah {hasil.baru ? 'dibuat' : 'diperbarui'}.</p>
            <p className={sama ? 'text-slate-600' : 'flex gap-2 text-rose-700'}>
              {!sama && <AlertTriangle className="h-4 w-4 shrink-0" />}
              Total TF di spreadsheet {rupiah(hasil.totalTf)}, di aplikasi {rupiah(h.totalTf)}{sama ? ', sama.' : '. Ada yang beda, cek tabnya dulu.'}
            </p>
            <Button asChild><a href={hasil.url} target="_blank" rel="noreferrer">Buka spreadsheet<ExternalLink className="ml-1.5 h-4 w-4" /></a></Button>
          </div>
        ) : (
          <div className="space-y-4">
            <label className="block text-sm font-medium text-app-ink">Link spreadsheet
              <Input className="mt-1.5" placeholder="https://docs.google.com/spreadsheets/d/..." value={link} onChange={(e) => { setLink(e.target.value); setGalat(''); setTanya(''); }} />
            </label>
            <p className="text-sm text-app-muted">
              Memakai <b className="break-all text-app-ink">{akun.email || 'akun Google yang tersambung'}</b>.{' '}
              <button type="button" disabled={sibuk} onClick={putus} className="font-semibold text-app-accent underline-offset-2 hover:underline">Ganti akun</button>
            </p>
            {galat && <Galat>{galat}</Galat>}
            {tanya ? (
              <div className="rounded-app bg-amber-50 p-3 text-sm text-amber-900">
                <p>Tab {tanya} sudah ada. Angka isiannya akan diganti dengan yang di aplikasi.</p>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" disabled={sibuk} onClick={() => kirim(true)}>{sibuk && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Ganti angkanya</Button>
                  <Button size="sm" variant="outline" disabled={sibuk} onClick={() => setTanya('')}>Batal</Button>
                </div>
              </div>
            ) : (
              <Button disabled={!id || sibuk} onClick={() => kirim(false)}>{sibuk && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}{sibuk ? 'Mengirim' : `Buat tab ${label}`}</Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

const Galat = ({ children }) => (
  <p role="alert" className="flex gap-2 rounded-app bg-rose-50 p-3 text-sm text-rose-800"><AlertTriangle className="h-4 w-4 shrink-0" />{children}</p>
);

export default DialogSpreadsheet;
