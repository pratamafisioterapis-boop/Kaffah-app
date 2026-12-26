import React, { useState } from 'react';
import { FileDown, Loader2, Download, Lock, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import PdfPreviewModal from '@/components/shared/PdfPreviewModal';
import { supabase } from '@/lib/customSupabaseClient';
import { buatPdfPasien } from '@/lib/laporanTerapi/buatPdf';
import { sumberStaf } from '@/lib/laporanTerapi/sumberStaf';
import { bacaKunciPdf, catatManual, unduhLaporan, unggahLaporan } from '@/lib/laporanTerapi/kirim';
import { useKunciPdf } from '@/hooks/useKunciPdf';
import { BUSINESS } from '@/lib/businessInfo';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

const toWaNumber = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  return digits.replace(/^0/, '62');
};

/**
 * Tombol "PDF Pasien" khusus klinik Kaffah: menyusun laporan terapi dari SOAP yang sudah dibuat,
 * menampilkan pratinjau, lalu mengunduh atau membagikannya ke pasien lewat WhatsApp.
 * Terkunci sampai owner menekan Oke di grup Telegram (docs/LAPORAN_TERAPI.md).
 * record: baris medical_records (butuh id, patient_id, daily_recap_id, created_by, ...).
 * petaKunci: hasil useKunciPdf untuk daftar berisi banyak SOAP; tanpa itu tombol membacanya sendiri.
 */
const SoapPatientPdfButton = ({ record, patient = null, petaKunci = null, label = 'PDF Pasien', size = 'sm', className = '', variant = 'outline' }) => {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [pdf, setPdf] = useState(null); // { recordId, blob, fileName, url, phone, patientName, visitLabel }

  const sendiri = useKunciPdf(petaKunci ? [] : [record.id]);
  const kunci = (petaKunci || sendiri)[record.id]; // undefined = belum termuat

  // Dicek lagi saat ditekan: SOAP bisa saja baru diubah sejak layar terakhir dibaca.
  const masihTerkunci = async () => {
    const alasan = (await bacaKunciPdf([record.id]))[record.id];
    if (alasan === null) return false;
    setPdf(null);
    toast({ title: 'PDF terkunci', description: alasan || 'Status review belum terbaca. Coba lagi.' });
    return true;
  };

  const build = async () => {
    setBusy(true);
    try {
      if (await masihTerkunci()) return;
      // Selalu pakai SOAP yang sudah tersimpan; bila baris yang diberikan belum lengkap, muat ulang dari database.
      let rec = record;
      if (rec.subjective === undefined && rec.id) {
        const { data, error } = await supabase.from('medical_records').select('*').eq('id', rec.id).single();
        if (error) throw error;
        rec = { ...rec, ...data };
      }
      const { blob, fileName, pasien: patientRow, visitDate } = await buatPdfPasien(rec, sumberStaf(rec, patient));

      let visitLabel = '';
      try {
        visitLabel = format(new Date(`${visitDate}T00:00:00`), 'd MMMM yyyy', { locale: idLocale });
      } catch (_e) {
        visitLabel = '';
      }
      setPdf({
        recordId: rec.id,
        blob,
        fileName,
        url: URL.createObjectURL(blob),
        phone: toWaNumber(patientRow?.phone),
        patientName: patientRow?.full_name || 'Pasien',
        visitLabel,
      });
    } catch (err) {
      console.error('[SoapPatientPdf]', err);
      toast({ variant: 'destructive', title: 'Gagal membuat PDF', description: err?.message || 'Terjadi kesalahan saat menyusun laporan.' });
    } finally {
      setBusy(false);
    }
  };

  const download = () => unduhLaporan(pdf);

  const message = pdf
    ? `Halo ${pdf.patientName}, berikut laporan terapi Anda${pdf.visitLabel ? ` tanggal ${pdf.visitLabel}` : ''} dari ${BUSINESS.name}. ` +
      'Mohon dibaca saran dan latihan di dalamnya. Semoga lekas pulih.'
    : '';

  // Langsung ke WhatsApp pasien (wa.me/<nomor>) berisi pesan + tautan unduh laporan.
  // Tab dibuka lebih dulu secara sinkron agar tidak diblokir popup-blocker setelah proses unggah.
  const share = async () => {
    if (!pdf.phone) {
      toast({ variant: 'destructive', title: 'Nomor HP pasien kosong', description: 'Lengkapi nomor HP pasien, atau unduh PDF lalu kirim manual.' });
      return;
    }
    const tab = window.open('', '_blank');
    try {
      if (await masihTerkunci()) { tab?.close(); return; }
      const { fileUrl, shareUrl } = await unggahLaporan(pdf.blob);
      const text = `${message}\n\nUnduh laporan terapi:\n${shareUrl}`;
      const waUrl = `https://wa.me/${pdf.phone}?text=${encodeURIComponent(text)}`;
      if (tab) tab.location.href = waUrl;
      else window.location.href = waUrl;
      // Tanda "sudah dikirim" di Daily Recaps; gagal mencatat tidak mengganggu pengiriman.
      catatManual({ recordId: pdf.recordId, fileUrl, fileName: pdf.fileName }).catch((err) => console.warn('[SoapPatientPdf] catat', err));
    } catch (err) {
      tab?.close();
      console.error('[SoapPatientPdf] share', err);
      download();
      toast({ variant: 'destructive', title: 'Gagal membuat tautan', description: 'PDF diunduh. Kirim file secara manual lewat WhatsApp.' });
    }
  };

  return (
    <>
      <Button type="button" variant={variant} size={size} className={className} onClick={(e) => { e.stopPropagation(); build(); }} disabled={busy || kunci !== null} title={kunci || undefined}>
        {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : kunci ? <Lock className="mr-1 h-3 w-3" /> : <FileDown className="mr-1 h-3 w-3" />}
        {!kunci ? label : kunci.startsWith('Perlu diperbaiki') ? 'Perlu diperbaiki' : 'Menunggu Oke'}
      </Button>
      <PdfPreviewModal
        open={!!pdf}
        onClose={() => setPdf(null)}
        url={pdf?.url || null}
        title="Laporan Terapi untuk Pasien"
        footer={pdf && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="outline" className="rounded-app" onClick={download}>
              <Download className="mr-1.5 h-4 w-4" /> Unduh
            </Button>
            <Button type="button" className="rounded-app bg-emerald-600 text-white hover:bg-emerald-700" onClick={share}>
              <Send className="mr-1.5 h-4 w-4" /> Kirim ke Pasien
            </Button>
          </div>
        )}
      />
    </>
  );
};

export default SoapPatientPdfButton;
