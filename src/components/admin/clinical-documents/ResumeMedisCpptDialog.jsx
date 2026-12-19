import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { Loader2, FileText } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { normalizeGender } from '@/lib/utils';
import { getLatestClinicalDocumentForPatient, getWaApiSettings } from '@/lib/api';
import ClinicalDocumentPreviewModal from './ClinicalDocumentPreviewModal';
import ResumeMedisTemplate from './ResumeMedisTemplate';
import { getPatientAdmissionNumber } from '@/lib/admission';

// 'YYYY-MM-DD' (tanggal sesi) bila ada, selain itu tanggal input SOAP.
// Tanggal sesi: dari query terpisah (recapDates) atau daily_recaps yang ikut ter-join di catatan.
const sessionDateOf = (r, recapDates) => recapDates[r.daily_recap_id] || r.recap?.recap_date || null;
const getSessionDay = (r, recapDates) => sessionDateOf(r, recapDates) || format(new Date(r.created_at), 'yyyy-MM-dd');
const makeByVisit = (recapDates) => (a, b) => {
  const d = getSessionDay(a, recapDates).localeCompare(getSessionDay(b, recapDates));
  return d !== 0 ? d : new Date(a.created_at) - new Date(b.created_at);
};

const isBlank = (v) => !v || v === '-';

// Join users!created_by sering kosong (RLS) dan pembuat SOAP belum tentu punya
// baris physiotherapists dengan user_id yang sama (mis. pemilik/admin yang
// menginput). Cari fisioterapis tiap catatan lewat: pembuat SOAP, lalu terapis
// pada rekap harian yang ditautkan SOAP. Hasil: { [recordId]: {name, signature_url, license_number} }.
const resolveTherapists = async (records) => {
  const result = {};
  try {
    const userIds = [...new Set(records.map((r) => r.created_by).filter(Boolean))];
    const recapIds = [...new Set(records.map((r) => r.daily_recap_id).filter(Boolean))];
    const [{ data: byUser }, { data: recaps }] = await Promise.all([
      userIds.length
        ? supabase.from('physiotherapists').select('id, user_id, name, signature_url, license_number').in('user_id', userIds)
        : Promise.resolve({ data: [] }),
      recapIds.length
        ? supabase.from('daily_recaps').select('id, therapist_id').in('id', recapIds)
        : Promise.resolve({ data: [] }),
    ]);
    const recapTherapist = new Map((recaps || []).map((r) => [r.id, r.therapist_id]));
    const physioIds = [...new Set([...recapTherapist.values()].filter(Boolean))];
    const { data: byRecap } = physioIds.length
      ? await supabase.from('physiotherapists').select('id, name, signature_url, license_number').in('id', physioIds)
      : { data: [] };
    const userMap = new Map((byUser || []).map((p) => [p.user_id, p]));
    const idMap = new Map((byRecap || []).map((p) => [p.id, p]));
    records.forEach((r) => {
      const p = userMap.get(r.created_by) || idMap.get(recapTherapist.get(r.daily_recap_id));
      if (p) result[r.id] = { name: p.name, signature_url: p.signature_url, license_number: p.license_number };
    });
  } catch (err) {
    console.error('Gagal memuat data terapis untuk resume:', err);
  }
  return result;
};

// Resume medis (format Praxis) dari halaman CPPT. Pengguna memilih catatan SOAP
// mana yang dijadikan resume (satu, beberapa, atau semua); tiap catatan menjadi
// satu halaman resume di PDF yang sama. Resume tersimpan terakhir milik pasien
// hanya dipakai untuk catatan terbaru, dan untuk data tetap (tanda tangan, SIPF).
const ResumeMedisCpptDialog = ({ isOpen, onClose, group, clinic }) => {
  const { toast } = useToast();
  const [ctx, setCtx] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [previewing, setPreviewing] = useState(false);

  // Tanggal sesi (daily_recaps.recap_date) tiap catatan, sama seperti di Daily Recaps.
  // created_at hanya waktu SOAP diinput, bisa beda hari dengan sesinya.
  const [recapDates, setRecapDates] = useState({});

  useEffect(() => {
    if (!isOpen) return undefined;
    const recapIds = [...new Set((group?.records || []).map((r) => r.daily_recap_id).filter(Boolean))];
    if (!recapIds.length) { setRecapDates({}); return undefined; }
    let cancelled = false;
    (async () => {
      const map = {};
      for (let i = 0; i < recapIds.length; i += 100) {
        const { data, error } = await supabase.from('daily_recaps').select('id, recap_date').in('id', recapIds.slice(i, i + 100));
        if (error) console.error('Gagal memuat tanggal sesi untuk resume:', error);
        (data || []).forEach((d) => { if (d.recap_date) map[d.id] = d.recap_date; });
      }
      if (!cancelled) setRecapDates(map);
    })();
    return () => { cancelled = true; };
  }, [isOpen, group]);

  const records = useMemo(
    () => [...(group?.records || [])].sort((a, b) => makeByVisit(recapDates)(b, a)),
    [group, recapDates]
  );

  useEffect(() => {
    setPreviewing(false);
    if (!isOpen || !group?.patient?.id) { setCtx(null); setSelectedIds([]); return undefined; }
    // Default: catatan terbaru saja, sama seperti perilaku sebelumnya.
    setSelectedIds(records[0] ? [records[0].id] : []);
    let cancelled = false;
    (async () => {
      const [{ data: p, error: patientErr }, { data: lastDoc }, admissionNumber] = await Promise.all([
        supabase.from('patients').select('*').eq('id', group.patient.id).maybeSingle(),
        getLatestClinicalDocumentForPatient('resume_medis', group.patient.id),
        getPatientAdmissionNumber(group.patient.id),
      ]);
      if (patientErr) console.error('Gagal memuat data pasien untuk resume:', patientErr);
      const therapistByRecord = await resolveTherapists(records);
      if (cancelled) return;
      // group.patient (dari daftar CPPT) sudah memuat tgl lahir & jenis kelamin sebagai cadangan.
      setCtx({ patient: { ...group.patient, ...(p || {}) }, lastDoc: lastDoc?.data || null, admissionNumber, therapistByRecord });
    })();
    return () => { cancelled = true; };
  }, [isOpen, group, records]);

  const selectedRecords = records.filter((r) => selectedIds.includes(r.id));
  const allSelected = records.length > 0 && selectedIds.length === records.length;

  const toggle = (recordId) => setSelectedIds((prev) => (
    prev.includes(recordId) ? prev.filter((x) => x !== recordId) : [...prev, recordId]
  ));

  const docs = useMemo(() => {
    if (!previewing || !ctx) return [];
    const { patient: pt, lastDoc, admissionNumber, therapistByRecord = {} } = ctx;
    const nameOf = (r) => r?.therapist?.full_name || therapistByRecord[r?.id]?.name;
    const soapTherapist = records.map(nameOf).find((n) => !isBlank(n));
    return records
      .filter((r) => selectedIds.includes(r.id))
      // Urut dari kunjungan terlama ke terbaru supaya PDF terbaca kronologis.
      .sort(makeByVisit(recapDates))
      .map((soap) => {
        const isLatest = soap.id === records[0]?.id;
        const th = therapistByRecord[soap.id];
        const fromSoap = {
          anamnesa: soap.subjective || '',
          pemeriksaan_fisik: soap.objective || '',
          diagnosa: soap.assessment || '',
          tindakan: soap.plan || '',
          therapist_name: nameOf(soap) || '-',
          therapist_signature_url: th?.signature_url || null,
          therapist_license: th?.license_number || null,
        };
        // Catatan terbaru memakai resume tersimpan (bila ada); catatan lain
        // memakai isi SOAP-nya sendiri plus data tetap dari resume tersimpan.
        const base = lastDoc
          ? (isLatest
            ? lastDoc
            : {
              ...fromSoap,
              therapist_signature_url: fromSoap.therapist_signature_url || lastDoc.therapist_signature_url,
              therapist_license: fromSoap.therapist_license || lastDoc.therapist_license,
              tempat: lastDoc.tempat,
            })
          : fromSoap;
        return {
          key: soap.id,
          data: {
            ...base,
            therapist_name: !isBlank(base.therapist_name) ? base.therapist_name : (soapTherapist || '-'),
            therapist_signature_url: base.therapist_signature_url || fromSoap.therapist_signature_url,
            therapist_license: base.therapist_license || fromSoap.therapist_license,
            patient_name: pt.full_name || '-',
            medical_record_number: pt.medical_record_number || '-',
            birth_date: pt.birth_date || null,
            gender: normalizeGender(pt.gender),
            // No Admission per sesi (daily recap) lebih tepat; cadangan: nomor admisi aktif pasien.
            admission_number: soap.recap?.admission_number || admissionNumber || base.admission_number || '',
            // Tanggal dokumen = tanggal sesi (daily recap), bukan waktu SOAP/resume diisi.
            document_date: getSessionDay(soap, recapDates),
          },
        };
      });
  }, [previewing, ctx, records, selectedIds, recapDates]);

  const slug = (ctx?.patient?.full_name || group?.patient?.full_name || 'Pasien').trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
  const fileName = docs.length > 1 ? `Resume_Medis_${slug}_${docs.length}_Catatan` : `Resume_Medis_${slug}`;

  // Upload PDF lalu kirim lewat WhatsApp: otomatis bila API WA klinik aktif,
  // selain itu membuka WhatsApp dengan tautan berkas.
  const handleSend = async (pdf) => {
    const phone = ctx?.patient?.phone;
    if (!phone) throw new Error('Nomor telepon pasien tidak tersedia.');

    // Nama berkas acak & pendek supaya tautan WhatsApp ringkas (/r/<kode>).
    const shortId = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => (b % 36).toString(36)).join('');
    const path = `resume-medis/${shortId}.pdf`;
    const { error: upErr } = await supabase.storage
      .from('invoices')
      .upload(path, pdf.output('blob'), { contentType: 'application/pdf', upsert: true });
    if (upErr) throw new Error(`Upload gagal: ${upErr.message}`);
    const fileUrl = supabase.storage.from('invoices').getPublicUrl(path).data.publicUrl;
    // Tautan pendek (di-rewrite oleh vercel.json); localhost tidak punya rewrite.
    const { origin, hostname } = window.location;
    const shareUrl = hostname === 'localhost' || hostname === '127.0.0.1' ? fileUrl : `${origin}/r/${shortId}`;

    const clinicName = clinic?.name || '';
    const caption =
      `Berikut *Resume Medis* Anda.\n\n` +
      `Terima kasih telah mempercayakan pemulihan di *${clinicName}*.\n` +
      `Semoga lekas membaik dan sehat selalu.\n\n` +
      `*Salam Sehat,*\n${clinicName}`;

    const { data: wa } = await getWaApiSettings();
    // Resume medis tetap dikirim otomatis walau WaAuto mati (WaAuto hanya untuk template booking).
    if (wa?.has_api_key) {
      const { data: res, error } = await supabase.rpc('send_invoice_whatsapp', {
        p_phone: phone, p_message: caption, p_file_base64: fileUrl, p_filename: `${fileName}.pdf`,
      });
      if (error) throw new Error(error.message);
      if (!(res?.status === 200 || res?.status === '200' || res?.request_id)) {
        throw new Error(res?.error || res?.content || 'Gagal mengirim resume medis');
      }
      toast({ title: 'Resume Medis Terkirim', description: `Dikirim via WhatsApp ke ${phone}.` });
      return;
    }
    window.open(
      `https://wa.me/${phone.replace(/^0/, '62')}?text=${encodeURIComponent(`${caption}\n\nLihat/unduh resume medis:\n${shareUrl}`)}`,
      '_blank'
    );
  };

  return (
    <>
      <Dialog open={isOpen && !previewing} onOpenChange={(open) => { if (!open) onClose(); }}>
        <DialogContent className="max-w-lg max-h-[85vh] flex flex-col gap-3">
          <DialogHeader>
            <DialogTitle>Pilih Catatan untuk Resume Medis</DialogTitle>
            <DialogDescription>
              {group?.patient?.full_name}. Tiap catatan yang dipilih menjadi satu halaman resume.
            </DialogDescription>
          </DialogHeader>

          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer px-1">
            <Checkbox
              checked={allSelected}
              onCheckedChange={(v) => setSelectedIds(v ? records.map((r) => r.id) : [])}
            />
            Pilih semua ({records.length} catatan)
          </label>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {records.map((r) => (
              <label
                key={r.id}
                className="flex items-start gap-3 rounded-lg border border-slate-200 p-3 cursor-pointer hover:bg-slate-50"
              >
                <Checkbox className="mt-0.5" checked={selectedIds.includes(r.id)} onCheckedChange={() => toggle(r.id)} />
                <div className="min-w-0 text-sm">
                  <p className="font-semibold text-slate-900">
                    {sessionDateOf(r, recapDates)
                      ? format(new Date(`${sessionDateOf(r, recapDates)}T00:00:00`), 'EEEE, dd MMM yyyy', { locale: idLocale })
                      : format(new Date(r.created_at), 'EEEE, dd MMM yyyy · HH:mm', { locale: idLocale })}
                  </p>
                  <p className="text-xs text-slate-500">Oleh: {r.therapist?.full_name || 'Terapis'}</p>
                  {(r.assessment || r.subjective) && (
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">{r.assessment || r.subjective}</p>
                  )}
                </div>
              </label>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={onClose}>Batal</Button>
            <Button
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
              disabled={!ctx || selectedRecords.length === 0}
              onClick={() => setPreviewing(true)}
            >
              {ctx ? <FileText className="w-4 h-4 mr-2" /> : <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Lihat Resume ({selectedRecords.length})
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <ClinicalDocumentPreviewModal
        isOpen={isOpen && previewing && docs.length > 0}
        onClose={() => setPreviewing(false)}
        title={docs.length > 1 ? `Resume Medis (${docs.length} catatan)` : 'Resume Medis'}
        fileName={fileName}
        onSend={handleSend}
      >
        {docs.map(({ key, data }) => (
          <div key={key} data-doc-page style={{ marginBottom: docs.length > 1 ? 16 : 0 }}>
            <ResumeMedisTemplate data={data} clinic={clinic} />
          </div>
        ))}
      </ClinicalDocumentPreviewModal>
    </>
  );
};

export default ResumeMedisCpptDialog;
