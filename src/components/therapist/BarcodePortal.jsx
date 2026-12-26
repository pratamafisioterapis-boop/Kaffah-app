import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { ambilBarcodePortal, gambarQr, setLinkStatus } from '@/lib/patientPortal';

// Keadaan yang belum bisa dipindai: penjelasannya dan tombol untuk membereskannya.
const TERTAHAN = {
  gagal: { teks: 'Barcode gagal dimuat.', tombol: 'Coba lagi' },
  tanpaLahir: { teks: 'Tanggal lahir pasien belum diisi. Minta admin melengkapinya dulu.' },
  locked: { teks: 'Portal terkunci karena 5 kali salah tanggal lahir.', tombol: 'Buka kunci' },
  disabled: { teks: 'Akses portal pasien ini dinonaktifkan.', tombol: 'Aktifkan lagi' },
  perluBaru: { teks: 'Tautan lama pasien akan diganti dan tidak bisa dibuka lagi.', tombol: 'Buat barcode baru' },
};

/** Barcode portal satu pasien, dipindai langsung dari layar terapis. pasien: { id, name } atau null. */
const BarcodePortal = ({ pasien, onTutup }) => {
  const { toast } = useToast();
  const [isi, setIsi] = useState(null); // null = memuat
  const [sibuk, setSibuk] = useState(false);
  const urut = useRef(0); // jawaban untuk pasien sebelumnya tidak boleh tampil

  const muat = useCallback(async (id, opsi) => {
    urut.current += 1;
    const ke = urut.current;
    setIsi(null);
    let hasil;
    try {
      const x = await ambilBarcodePortal(id, opsi);
      hasil = x.status === 'siap' ? { ...x, gambar: await gambarQr(x.url) } : x;
    } catch (e) {
      console.error('Barcode portal', e);
      hasil = { status: 'gagal' };
    }
    if (ke === urut.current) setIsi(hasil);
  }, []);

  useEffect(() => {
    if (pasien?.id) muat(pasien.id);
    return () => { urut.current += 1; };
  }, [pasien?.id, muat]);

  const bereskan = async () => {
    if (isi.status === 'gagal') { muat(pasien.id); return; }
    if (isi.status === 'perluBaru') { muat(pasien.id, { buatBaru: true }); return; }
    setSibuk(true);
    try {
      await setLinkStatus(isi.linkId, 'active');
      muat(pasien.id);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Portal gagal diaktifkan', description: e.message });
    } finally {
      setSibuk(false);
    }
  };

  const tahan = isi && isi.status !== 'siap' ? TERTAHAN[isi.status] || TERTAHAN.gagal : null;

  return (
    <Dialog open={!!pasien} onOpenChange={(o) => !o && onTutup()}>
      <DialogContent className="max-h-[90vh] w-[calc(100%-32px)] max-w-sm overflow-y-auto rounded-app-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader className="pr-8 text-left">
          <DialogTitle>Portal pasien</DialogTitle>
          <DialogDescription className="break-words text-slate-600">{pasien?.name}</DialogDescription>
        </DialogHeader>
        {!isi ? (
          <div className="flex min-h-[280px] items-center justify-center" role="status" aria-label="Memuat barcode"><Loader2 className="h-8 w-8 animate-spin text-app-accent" /></div>
        ) : tahan ? (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <AlertTriangle className="h-12 w-12 text-amber-500" aria-hidden="true" />
            <p className="text-sm text-slate-700">{tahan.teks}</p>
            {tahan.tombol && <Button className="h-12 w-full" onClick={bereskan} disabled={sibuk}>{tahan.tombol}</Button>}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4">
            <img src={isi.gambar} alt={`Barcode portal ${pasien?.name || 'pasien'}`} className="aspect-square w-full max-w-[280px] rounded-app border border-slate-200 bg-white" />
            <p className="text-center text-sm text-slate-700">Pindai dengan kamera HP pasien, lalu isi tanggal lahir.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default BarcodePortal;
