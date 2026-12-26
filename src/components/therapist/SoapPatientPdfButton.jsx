import React, { useState } from 'react';
import { FileDown, Loader2, Download, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import PdfPreviewModal from '@/components/shared/PdfPreviewModal';
import { supabase } from '@/lib/customSupabaseClient';
import { getOperationalOptionsByCategory, getPatientClinicalHistory, getEducationForDiagnoses, getCaseExplanationForDiagnoses, getPlanExercisesByIds } from '@/lib/api';
import { getExerciseImages } from '@/lib/exerciseImages';
import { bacaNyeri } from '@/lib/nyeriSoap';
import { clinicYmd } from '@/lib/clinicTime';
import { labelDenganBagian, labelPencarian } from '@/lib/bagianDiagnosa';
import { BUSINESS } from '@/lib/businessInfo';
import { isValidUUID } from '@/lib/utils';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

const toWaNumber = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  return digits.replace(/^0/, '62');
};

// SOAP dan tanggal kunjungan pasien sampai laporan ini, untuk "kunjungan ke-" dan pembanding awal. Gagal: laporan tetap jadi tanpa pembanding.
const muatRiwayat = async (rec, visitDate, diagnosis) => {
  const ini = { subjective: rec.subjective, objective: rec.objective, soap_continuation: rec.soap_continuation, created_at: rec.created_at, tanggal: visitDate, diagnosis, nyeri: bacaNyeri(rec), ini: true };
  try {
    const [soap, visits] = await Promise.all([
      supabase.from('medical_records').select('id, subjective, objective, soap_continuation, created_at, daily_recap_id, aktivitas:plan_data->aktivitas')
        .eq('patient_id', rec.patient_id).order('created_at', { ascending: false }).limit(200),
      getPatientClinicalHistory(rec.patient_id),
    ]);
    if (soap.error) throw soap.error;
    if (visits.error) throw visits.error;
    // Paket bersama: kunjungan milik yang diterapi, bukan pemilik paketnya.
    const milik = (visits.data || []).filter((v) => (v.actual_patient_id || v.patient_id) === rec.patient_id);
    const kunjungan = new Map((visits.data || []).map((v) => [v.id, v]));
    const lain = (soap.data || []).filter((r) => r.id !== rec.id).map((r) => {
      const v = kunjungan.get(r.daily_recap_id);
      return { ...r, plan_data: { aktivitas: r.aktivitas }, tanggal: v?.recap_date || clinicYmd(r.created_at), diagnosis: [v?.diagnosis || []].flat(), nyeri: bacaNyeri(r) };
    }).filter((r) => r.tanggal < visitDate);
    const sendiri = kunjungan.get(rec.daily_recap_id);
    return { riwayat: [{ ...ini, diagnosis: [sendiri?.diagnosis || diagnosis].flat() }, ...lain], kunjungan: milik.map((v) => v.recap_date).filter((t) => t && t <= visitDate) };
  } catch (err) {
    console.warn('[SoapPatientPdf] riwayat', err);
    return { riwayat: [ini], kunjungan: null };
  }
};

/**
 * Tombol "PDF Pasien" khusus klinik Kaffah: menyusun laporan terapi dari SOAP yang sudah dibuat,
 * menampilkan pratinjau, lalu mengunduh atau membagikannya ke pasien lewat WhatsApp.
 * record: baris medical_records (butuh id, patient_id, daily_recap_id, created_by, ...).
 */
const SoapPatientPdfButton = ({ record, patient = null, label = 'PDF Pasien', size = 'sm', className = '', variant = 'outline' }) => {
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const [pdf, setPdf] = useState(null); // { blob, fileName, url, phone, patientName, visitLabel }

  const build = async () => {
    setBusy(true);
    try {
      // Selalu pakai SOAP yang sudah tersimpan; bila baris yang diberikan belum lengkap, muat ulang dari database.
      let rec = record;
      if (rec.subjective === undefined && rec.id) {
        const { data, error } = await supabase.from('medical_records').select('*').eq('id', rec.id).single();
        if (error) throw error;
        rec = { ...rec, ...data };
      }
      const patientRow = patient?.phone !== undefined && patient?.full_name
        ? patient
        : (await supabase.from('patients').select('id, full_name, phone').eq('id', rec.patient_id).maybeSingle()).data;

      const recapRes = rec.daily_recap_id && isValidUUID(rec.daily_recap_id)
        ? await supabase.from('daily_recaps').select('recap_date, diagnosis').eq('id', rec.daily_recap_id).maybeSingle()
        : { data: null };
      const recap = recapRes.data || rec.daily_recap || null;
      const visitDate = recap?.recap_date || String(rec.created_at || '').slice(0, 10);

      const { data: options } = await getOperationalOptionsByCategory('diagnosa');
      const diagnoses = (recap?.diagnosis || [])
        .map((d) => {
          const opt = (options || []).find((o) => o.id === d || o.value === d);
          if (opt) return opt.label;
          return isValidUUID(d) ? null : d;
        })
        .filter(Boolean);

      let therapistName = rec.therapist_name || '';
      if (!therapistName && rec.created_by) {
        const { data } = await supabase.from('physiotherapists').select('name').eq('user_id', rec.created_by).maybeSingle();
        therapistName = data?.name || '';
      }

      const exerciseIds = Object.keys(rec.plan_data?.exercises || {}).filter((k) => rec.plan_data.exercises[k]);
      const [{ data: education }, { data: caseExplanation }, { data: exercises }, exerciseImages, illustrations, { riwayat, kunjungan }, { data: setelah }, { data: vital }, { generateSoapPatientPDF, aset }] = await Promise.all([
        getEducationForDiagnoses(labelPencarian(diagnoses, rec.diagnosis_region)),
        getCaseExplanationForDiagnoses(diagnoses),
        getPlanExercisesByIds(exerciseIds),
        getExerciseImages(exerciseIds),
        import('@/lib/ilustrasiKasus').then((m) => m.muatIlustrasiKasus([...diagnoses, ...labelPencarian(diagnoses, rec.diagnosis_region)])).catch(() => ({})),
        muatRiwayat(rec, visitDate, diagnoses),
        supabase.from('soap_setelah_terapi').select('nyeri, utama, sistolik, diastolik, temuan').eq('medical_record_id', rec.id).maybeSingle(),
        rec.daily_recap_id && isValidUUID(rec.daily_recap_id)
          ? supabase.from('recap_vital_signs').select('systolic, diastolic').eq('recap_id', rec.daily_recap_id).maybeSingle() : { data: null },
        import('@/lib/soapPatientPdf').then(async (m) => ({ ...m, aset: await m.muatAsetLaporan() })),
      ]);

      // Kunci gambar mengikuti nama diagnosa di PDF, yang bisa menyebut bagian tubuh.
      const gambar = Object.fromEntries(diagnoses.map((d) => [
        labelDenganBagian(d, rec.diagnosis_region).trim().toLowerCase(),
        [...labelPencarian([d], rec.diagnosis_region), d].map((k) => illustrations[k.trim().toLowerCase()]).find(Boolean),
      ]));

      const { blob, fileName } = generateSoapPatientPDF({
        patient: patientRow || { full_name: 'Pasien' },
        visitDate,
        therapistName,
        diagnoses: diagnoses.map((d) => labelDenganBagian(d, rec.diagnosis_region)),
        record: rec,
        exercises: exercises || {},
        exerciseImages,
        education: education || {},
        // Penjelasannya umum untuk semua bagian tubuh; kuncinya mengikuti nama diagnosa yang menyebut bagiannya.
        caseExplanation: Object.fromEntries(Object.entries(caseExplanation || {}).map(([k, v]) => [labelDenganBagian(k, rec.diagnosis_region).toLowerCase(), v])),
        illustrations: gambar,
        riwayat,
        kunjungan,
        setelah,
        vital,
        aset,
      });

      let visitLabel = '';
      try {
        visitLabel = format(new Date(`${visitDate}T00:00:00`), 'd MMMM yyyy', { locale: idLocale });
      } catch (_e) {
        visitLabel = '';
      }
      setPdf({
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

  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(pdf.blob);
    a.download = pdf.fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const message = pdf
    ? `Halo ${pdf.patientName}, berikut laporan terapi Anda${pdf.visitLabel ? ` tanggal ${pdf.visitLabel}` : ''} dari ${BUSINESS.name}. ` +
      'Mohon dibaca saran dan latihan di dalamnya. Semoga lekas pulih.'
    : '';

  // Alamat blob: hanya berlaku di perangkat pembuatnya; jangan pernah dikirim ke pasien.
  // Untuk tautan yang bisa dibuka siapa pun, PDF diunggah lalu dibagikan lewat alamat /r/<kode>.
  const uploadForLink = async () => {
    const shortId = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
    const path = `resume-medis/${shortId}.pdf`;
    const { error } = await supabase.storage
      .from('invoices')
      .upload(path, pdf.blob, { contentType: 'application/pdf', upsert: true });
    if (error) throw new Error(`Upload gagal: ${error.message}`);
    const fileUrl = supabase.storage.from('invoices').getPublicUrl(path).data.publicUrl;
    const { origin, hostname } = window.location;
    return hostname === 'localhost' || hostname === '127.0.0.1' ? fileUrl : `${origin}/r/${shortId}`;
  };

  // Langsung ke WhatsApp pasien (wa.me/<nomor>) berisi pesan + tautan unduh laporan.
  // Tab dibuka lebih dulu secara sinkron agar tidak diblokir popup-blocker setelah proses unggah.
  const share = async () => {
    if (!pdf.phone) {
      toast({ variant: 'destructive', title: 'Nomor HP pasien kosong', description: 'Lengkapi nomor HP pasien, atau unduh PDF lalu kirim manual.' });
      return;
    }
    const tab = window.open('', '_blank');
    try {
      const shareUrl = await uploadForLink();
      const text = `${message}\n\nUnduh laporan terapi:\n${shareUrl}`;
      const waUrl = `https://wa.me/${pdf.phone}?text=${encodeURIComponent(text)}`;
      if (tab) tab.location.href = waUrl;
      else window.location.href = waUrl;
    } catch (err) {
      tab?.close();
      console.error('[SoapPatientPdf] share', err);
      download();
      toast({ variant: 'destructive', title: 'Gagal membuat tautan', description: 'PDF diunduh. Kirim file secara manual lewat WhatsApp.' });
    }
  };

  return (
    <>
      <Button type="button" variant={variant} size={size} className={className} onClick={(e) => { e.stopPropagation(); build(); }} disabled={busy}>
        {busy ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <FileDown className="mr-1 h-3 w-3" />}
        {label}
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
