import React, { useEffect, useRef, useState } from 'react';
import { Download, Loader2, Send } from 'lucide-react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import PdfPreviewModal from '@/components/shared/PdfPreviewModal';
import { supabase } from '@/lib/customSupabaseClient';
import { BUSINESS } from '@/lib/businessInfo';
import { toWhatsAppNumber } from '@/lib/patientPortal';
import { buatPdfPasien } from '@/lib/laporanTerapi/buatPdf';
import { bacaStatusLaporan, catatManual, kirimOtomatis, unduhLaporan, unggahLaporan } from '@/lib/laporanTerapi/kirim';
import { kunciOke, pesanLaporan } from '@/lib/laporanTerapi/statusKirim';
import { sumberStaf } from '@/lib/laporanTerapi/sumberStaf';

/**
 * Pratinjau PDF Laporan Terapi satu recap dan pengirimannya ke pasien, untuk admin (klinik Kaffah).
 * PDF disusun dari SOAP saat ini. Tidak ada yang terkirim sebelum tombolnya ditekan.
 */
const KirimLaporanDialog = ({ recap, onClose, onChanged }) => {
  const { toast } = useToast();
  const [pdf, setPdf] = useState(null); // { recordId, blob, fileName, url, phone, tanggal, status }
  const [berkas, setBerkas] = useState(null); // { fileUrl, shareUrl }
  const [mengirim, setMengirim] = useState(false);
  const aksi = useRef({});
  aksi.current = { onClose, onChanged, toast };
  const recapId = recap?.id;

  useEffect(() => {
    setPdf(null);
    setBerkas(null);
    if (!recapId) return undefined;
    let batal = false;
    (async () => {
      try {
        const status = (await bacaStatusLaporan([recapId]))[recapId];
        if (!status) throw new Error('SOAP belum diisi.');
        const { data: rec, error } = await supabase.from('medical_records').select('*').eq('id', status.record_id).single();
        if (error) throw error;
        const { blob, fileName, pasien, visitDate } = await buatPdfPasien(rec, sumberStaf(rec, null));
        if (batal) return;
        setPdf({
          recordId: rec.id,
          blob,
          fileName,
          url: URL.createObjectURL(blob),
          phone: toWhatsAppNumber(pasien?.phone),
          tanggal: format(new Date(`${visitDate}T00:00:00`), 'd MMMM yyyy', { locale: idLocale }),
          status,
        });
        if (kunciOke({ baris: status })) return;
        // Diunggah lebih dulu supaya WhatsApp terbuka seketika saat diketuk dan tautannya pasti sudah bisa dibuka pasien.
        const hasil = await unggahLaporan(blob);
        if (!batal) setBerkas(hasil);
      } catch (err) {
        if (batal) return;
        console.error('[KirimLaporan]', err);
        aksi.current.toast({ variant: 'destructive', title: 'PDF belum bisa dikirim', description: err?.message || 'Coba buka lagi.' });
        aksi.current.onChanged?.();
        aksi.current.onClose();
      }
    })();
    return () => { batal = true; };
  }, [recapId]);

  const kiriman = pdf && berkas && { recordId: pdf.recordId, fileUrl: berkas.fileUrl, fileName: pdf.fileName };

  const otomatis = async () => {
    setMengirim(true);
    try {
      const { status, detail } = await kirimOtomatis(kiriman);
      if (status === 'gagal') throw new Error(detail || 'WhatsApp menolak pengiriman.');
      toast({
        title: status === 'terkirim' ? 'PDF terkirim'
          : status === 'menunggu_tombol' ? 'Pesan terkirim. PDF menyusul setelah pasien menekan "Kirim Laporan".'
            : 'Belum ada balasan. Cek WhatsApp pasien sebelum kirim ulang.',
      });
      onClose();
    } catch (err) {
      console.error('[KirimLaporan] otomatis', err);
      toast({ variant: 'destructive', title: 'PDF gagal dikirim', description: `${err.message} Pakai Kirim Manual bila tetap gagal.` });
    } finally {
      setMengirim(false);
      onChanged?.();
    }
  };

  // WhatsApp dibuka oleh tautannya sendiri; di sini hanya dicatat.
  const manual = async () => {
    try {
      await catatManual(kiriman);
      onClose();
    } catch (err) {
      console.error('[KirimLaporan] manual', err);
      toast({ variant: 'destructive', title: 'Pengiriman tidak tercatat', description: err.message });
    } finally {
      onChanged?.();
    }
  };

  const tunggu = pdf && kunciOke({ recap, baris: pdf.status }); // sudah pernah dikirim, tetapi belum boleh dikirim lagi
  const jalur = pdf?.phone && !tunggu ? pdf.status.jalur : null;
  const waUrl = pdf && berkas && jalur
    ? `https://api.whatsapp.com/send?phone=${pdf.phone}&text=${encodeURIComponent(pesanLaporan({ tanggal: pdf.tanggal, url: berkas.shareUrl, klinik: BUSINESS.name }))}`
    : null;
  const hanyaManual = jalur === 'manual';
  const manualCls = hanyaManual ? 'rounded-app bg-emerald-600 text-white hover:bg-emerald-700' : 'rounded-app';

  return (
    <PdfPreviewModal
      open={!!recapId}
      onClose={() => { if (!mengirim) onClose(); }}
      url={pdf?.url || null}
      title="Laporan Terapi untuk Pasien"
      footer={pdf && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!jalur && <p className={`mr-auto text-sm ${tunggu ? 'text-slate-600' : 'text-red-600'}`}>{tunggu || 'Nomor HP pasien kosong atau salah.'}</p>}
          {hanyaManual && <p className="mr-auto text-sm text-slate-600">Pasien belum chat dalam 24 jam, jadi kirim manual.</p>}
          <Button type="button" variant="outline" className="rounded-app" onClick={() => unduhLaporan(pdf)}>
            <Download className="mr-1.5 h-4 w-4" /> Unduh
          </Button>
          {jalur && (waUrl && !mengirim ? (
            <Button asChild variant={hanyaManual ? 'default' : 'outline'} className={manualCls} onClick={manual}>
              <a href={waUrl} target="_blank" rel="noopener noreferrer"><Send className="mr-1.5 h-4 w-4" /> Kirim Manual</a>
            </Button>
          ) : (
            <Button type="button" variant={hanyaManual ? 'default' : 'outline'} className={manualCls} disabled>
              <Send className="mr-1.5 h-4 w-4" /> Kirim Manual
            </Button>
          ))}
          {jalur && !hanyaManual && (
            <Button type="button" className="rounded-app bg-emerald-600 text-white hover:bg-emerald-700" onClick={otomatis} disabled={!berkas || mengirim}>
              {mengirim ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Send className="mr-1.5 h-4 w-4" />}
              {mengirim ? 'Mengirim...' : 'Kirim Otomatis'}
            </Button>
          )}
        </div>
      )}
    />
  );
};

export default KirimLaporanDialog;
