import React, { useEffect, useState, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, ClipboardList, Eye, FileText } from 'lucide-react';
import SearchableSelect from '@/components/ui/searchable-select';
import { useToast } from '@/components/ui/use-toast';
import { getPatientAdmissionNumber } from '@/lib/admission';
import { normalizeGender } from '@/lib/utils';
import {
  getPatients, getPatientById, getPhysiotherapists, getClinicDetails,
  createClinicalDocument, getLatestClinicalDocumentForPatient,
} from '@/lib/api';
import ClinicalDocumentPreviewModal from './ClinicalDocumentPreviewModal';
import ResumeMedisTemplate from './ResumeMedisTemplate';
import DiagnosisServiceField from './DiagnosisServiceField';
import { PRAXIS_CLINIC_ID } from '@/lib/clinicIds';
import { isKaffahClinic, sendClinicalDocViaWa } from '@/lib/clinicalDocWhatsApp';
import { ambilResumeDariSoap } from '@/lib/resumeDariSoapApi';
import { confirmAction } from '@/lib/confirmAction';

// Field tambahan khusus format resume medis Praxis.
const PRAXIS_FIELDS = {
  admission_number: '', tindakan: '',
  pain_activity: '', pain_rest: '',
  blood_pressure: '', pulse: '', respiration: '', spo2: '', temperature: '', weight: '', height: '',
};
const PRAXIS_VITAL_INPUTS = [
  ['pain_activity', 'Nyeri Aktivitas (0-10)'], ['pain_rest', 'Nyeri Istirahat (0-10)'],
  ['blood_pressure', 'Tekanan Darah (mmHg)'], ['pulse', 'Nadi (x/mnt)'],
  ['respiration', 'Pernapasan (x/mnt)'], ['spo2', 'SpO2 (%)'],
  ['temperature', 'Suhu (°C)'], ['weight', 'Berat Badan (Kg)'], ['height', 'Tinggi Badan (cm)'],
];

const PROGRAM_TERAPI_OPTIONS = [
  { key: 'tens', label: 'TENS' },
  { key: 'usd', label: 'USD (Ultrasound Diathermy)' },
  { key: 'infrared', label: 'Infrared' },
  { key: 'stretching_exercise', label: 'Stretching Exercise' },
  { key: 'strengthening_exercise', label: 'Strengthening Exercise' },
  { key: 'manual_therapy', label: 'Manual Therapy' },
];

const emptyForm = {
  patient_id: '',
  therapist_id: '',
  document_date: new Date().toISOString().slice(0, 10),
  anamnesa: '',
  pemeriksaan_fisik: '',
  diagnosa_id: [],
  diagnosa: '',
  program_terapi: [],
  program_terapi_lainnya: '',
  rekomendasi: '',
  tempat: 'Balikpapan',
  ...PRAXIS_FIELDS,
};

const ResumeMedisForm = ({ onSaved }) => {
  const { toast } = useToast();
  const [form, setForm] = useState(emptyForm);
  const [patients, setPatients] = useState([]);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [therapists, setTherapists] = useState([]);
  const [clinic, setClinic] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [previewData, setPreviewData] = useState(null);
  const isPraxis = clinic?.id === PRAXIS_CLINIC_ID;

  useEffect(() => {
    (async () => {
      const [{ data: p }, { data: t }, { data: c }] = await Promise.all([
        getPatients(), getPhysiotherapists(), getClinicDetails(),
      ]);
      setPatients(p || []);
      setTherapists(t || []);
      setClinic(c || null);
    })();
  }, []);

  const handleSearchPatient = useCallback(async (term) => {
    setIsSearching(true);
    const { data } = await getPatients(term);
    setPatients(data || []);
    setIsSearching(false);
  }, []);

  const handleSelectPatient = async (patientId) => {
    setForm((f) => ({ ...f, patient_id: patientId }));
    const { data } = await getPatientById(patientId);
    setSelectedPatient(data || null);

    // Praxis: No Admission diisi otomatis dari nomor registrasi kunjungan terakhir.
    const admissionNumber = await getPatientAdmissionNumber(patientId);
    if (admissionNumber) {
      setForm((f) => ({ ...f, admission_number: admissionNumber }));
    }

    const { data: lastDoc } = await getLatestClinicalDocumentForPatient('resume_medis', patientId);
    if (lastDoc?.data) {
      setForm((f) => ({
        ...f,
        anamnesa: lastDoc.data.anamnesa || '',
        pemeriksaan_fisik: lastDoc.data.pemeriksaan_fisik || '',
        diagnosa_id: Array.isArray(lastDoc.data.diagnosa_id)
          ? lastDoc.data.diagnosa_id
          : (lastDoc.data.diagnosa_id ? [lastDoc.data.diagnosa_id] : []),
        diagnosa: lastDoc.data.diagnosa || '',
        program_terapi: lastDoc.data.program_terapi || [],
        program_terapi_lainnya: lastDoc.data.program_terapi_lainnya || '',
        rekomendasi: lastDoc.data.rekomendasi || '',
        tindakan: lastDoc.data.tindakan || '',
      }));
      toast({
        title: 'Riwayat resume medis ditemukan',
        description: `Diisi dari resume ${lastDoc.document_date}. Periksa lagi.`,
      });
    }
  };

  // Isian dari SOAP boleh diubah; mengisi manual tetap bisa.
  const [mengambil, setMengambil] = useState(false);
  const ambilDariSoap = async () => {
    const terisi = [form.anamnesa, form.pemeriksaan_fisik, form.diagnosa, form.program_terapi_lainnya, form.tindakan].some((x) => String(x || '').trim()) || form.program_terapi.length > 0;
    if (terisi && !(await confirmAction('Isian sekarang akan diganti dengan isi SOAP. Lanjutkan?', { confirmLabel: 'Ganti', cancelLabel: 'Batal' }))) return;
    const pasien = form.patient_id;
    setMengambil(true);
    try {
      const hasil = await ambilResumeDariSoap(pasien, form.document_date);
      if (!hasil) { toast({ variant: 'destructive', title: 'Pasien ini belum punya SOAP' }); return; }
      // Pasien bisa sudah diganti selagi SOAP dimuat.
      setForm((f) => (f.patient_id !== pasien ? f : { ...f, ...hasil.isi, therapist_id: f.therapist_id || (therapists.some((t) => t.id === hasil.terapis) ? hasil.terapis : '') }));
      toast({ title: `Diisi dari SOAP ${hasil.tanggal.split('-').reverse().join('-')}`, description: 'Periksa lagi sebelum disimpan.' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'SOAP gagal dimuat', description: err.message });
    } finally {
      setMengambil(false);
    }
  };

  const toggleProgram = (key) => {
    setForm((f) => ({
      ...f,
      program_terapi: f.program_terapi.includes(key)
        ? f.program_terapi.filter((k) => k !== key)
        : [...f.program_terapi, key],
    }));
  };

  // Kirim WhatsApp (khusus Kaffah): PDF langsung bila jendela 24 jam terbuka, selain itu template + tombol.
  const handleSendWhatsApp = async (pdf) => {
    await sendClinicalDocViaWa({
      docType: 'resume_medis',
      patientId: form.patient_id,
      phone: selectedPatient?.phone,
      pdf,
      fileName: `Resume_Medis_${(previewData?.patient_name || 'Pasien').replace(/[^a-zA-Z0-9]+/g, '_')}`,
      docDate: previewData?.document_date || form.document_date,
      toast,
    });
  };

  const buildDocumentData = () => {
    const therapist = therapists.find((t) => t.id === form.therapist_id);
    return {
      patient_name: selectedPatient?.full_name || '-',
      medical_record_number: selectedPatient?.medical_record_number || '-',
      birth_date: selectedPatient?.birth_date || null,
      gender: normalizeGender(selectedPatient?.gender),
      therapist_name: therapist?.name || '-',
      therapist_signature_url: therapist?.signature_url || null,
      therapist_license: therapist?.license_number || null,
      document_date: form.document_date,
      anamnesa: form.anamnesa,
      pemeriksaan_fisik: form.pemeriksaan_fisik,
      diagnosa_id: form.diagnosa_id,
      diagnosa: form.diagnosa,
      program_terapi: form.program_terapi,
      program_terapi_lainnya: form.program_terapi_lainnya,
      rekomendasi: form.rekomendasi,
      tempat: form.tempat,
      ...(isPraxis ? Object.fromEntries(Object.keys(PRAXIS_FIELDS).map((k) => [k, form[k]])) : {}),
    };
  };

  const resetForm = () => {
    setForm(emptyForm);
    setSelectedPatient(null);
  };

  const validate = () => {
    if (!form.patient_id) return 'Pilih pasien terlebih dahulu.';
    if (!form.therapist_id) return 'Pilih fisioterapis.';
    if (!form.diagnosa.trim()) return 'Diagnosa wajib diisi.';
    return null;
  };

  const handlePreview = () => {
    const err = validate();
    if (err) { toast({ variant: 'destructive', title: 'Data belum lengkap', description: err }); return; }
    setPreviewData(buildDocumentData());
  };

  const handleSaveAndPreview = async () => {
    const err = validate();
    if (err) { toast({ variant: 'destructive', title: 'Data belum lengkap', description: err }); return; }

    setIsSaving(true);
    try {
      const documentData = buildDocumentData();
      const { error } = await createClinicalDocument({
        patient_id: form.patient_id,
        therapist_id: form.therapist_id,
        document_type: 'resume_medis',
        document_date: form.document_date,
        data: documentData,
      });
      if (error) throw error;

      toast({ title: 'Resume medis berhasil disimpan.' });
      setPreviewData(documentData);
      onSaved?.();
      resetForm();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal Menyimpan', description: err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const patientOptions = patients.map((p) => ({ value: p.id, label: p.label || `${p.medical_record_number || 'RM'} - ${p.full_name}` }));
  const therapistOptions = therapists.map((t) => ({ value: t.id, label: t.name }));

  return (
    <>
      <Card className="border-slate-200 shadow-sm rounded-app-lg">
        <CardContent className="p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Nama Pasien</Label>
              <SearchableSelect
                options={patientOptions}
                value={form.patient_id}
                onChange={handleSelectPatient}
                onSearch={handleSearchPatient}
                isLoading={isSearching}
                placeholder="Cari nama / no. rekam medis..."
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Fisioterapis</Label>
              <SearchableSelect
                options={therapistOptions}
                value={form.therapist_id}
                onChange={(val) => setForm((f) => ({ ...f, therapist_id: val }))}
                placeholder="Pilih fisioterapis..."
              />
            </div>
          </div>

          {selectedPatient && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-app bg-slate-50 border border-slate-200 p-3 text-xs">
              <div><p className="text-slate-500 uppercase tracking-wide text-xs">No. RM</p><p className="font-semibold text-slate-800">{selectedPatient.medical_record_number || '-'}</p></div>
              <div><p className="text-slate-500 uppercase tracking-wide text-xs">Tgl Lahir</p><p className="font-semibold text-slate-800">{selectedPatient.birth_date || '-'}</p></div>
              <div><p className="text-slate-500 uppercase tracking-wide text-xs">JK</p><p className="font-semibold text-slate-800">{normalizeGender(selectedPatient.gender)}</p></div>
              <div><p className="text-slate-500 uppercase tracking-wide text-xs">Telepon</p><p className="font-semibold text-slate-800">{selectedPatient.phone || '-'}</p></div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Tanggal Resume</Label>
              <Input type="date" value={form.document_date} onChange={(e) => setForm((f) => ({ ...f, document_date: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Tempat</Label>
              <Input placeholder="Balikpapan" value={form.tempat} onChange={(e) => setForm((f) => ({ ...f, tempat: e.target.value }))} />
            </div>
          </div>

          {form.patient_id && (
            <Button type="button" variant="outline" className="h-11 w-full gap-2 sm:w-auto" onClick={ambilDariSoap} disabled={mengambil}>
              {mengambil ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />} Ambil dari SOAP
            </Button>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Anamnesa</Label>
            <Textarea rows={form.anamnesa.length > 120 ? 5 : 2} placeholder="Keluhan pasien..." value={form.anamnesa} onChange={(e) => setForm((f) => ({ ...f, anamnesa: e.target.value }))} />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Pemeriksaan Fisik</Label>
            <Textarea rows={Math.min(12, Math.max(2, form.pemeriksaan_fisik.split('\n').length + 1))} placeholder="Hasil pemeriksaan fisik..." value={form.pemeriksaan_fisik} onChange={(e) => setForm((f) => ({ ...f, pemeriksaan_fisik: e.target.value }))} />
          </div>

          <DiagnosisServiceField
            diagnosaId={form.diagnosa_id}
            multiple
            onChange={({ diagnosaId, diagnosaLabel }) => setForm((f) => ({ ...f, diagnosa_id: diagnosaId, diagnosa: diagnosaLabel }))}
          />

          {isPraxis && (
            <div className="space-y-4 rounded-app border border-slate-200 p-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">No Admission</Label>
                <Input placeholder="PA00000" value={form.admission_number} onChange={(e) => setForm((f) => ({ ...f, admission_number: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {PRAXIS_VITAL_INPUTS.map(([key, label]) => (
                  <div key={key} className="space-y-1.5">
                    <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">{label}</Label>
                    <Input value={form[key]} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} />
                  </div>
                ))}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Tindakan</Label>
                <Textarea rows={5} placeholder="Edukasi, kompres, ROM, strengthening, evaluasi..." value={form.tindakan} onChange={(e) => setForm((f) => ({ ...f, tindakan: e.target.value }))} />
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Program Terapi</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PROGRAM_TERAPI_OPTIONS.map((opt) => (
                <label key={opt.key} className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                  <Checkbox checked={form.program_terapi.includes(opt.key)} onCheckedChange={() => toggleProgram(opt.key)} />
                  {opt.label}
                </label>
              ))}
            </div>
            <Input placeholder="Program lainnya (opsional)" value={form.program_terapi_lainnya} onChange={(e) => setForm((f) => ({ ...f, program_terapi_lainnya: e.target.value }))} />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Rekomendasi Fisioterapi</Label>
            <Input placeholder="Contoh: 5x (1-2x seminggu)" value={form.rekomendasi} onChange={(e) => setForm((f) => ({ ...f, rekomendasi: e.target.value }))} />
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            <Button type="button" variant="outline" className="gap-2" onClick={handlePreview}>
              <Eye className="w-4 h-4" /> Pratinjau
            </Button>
            <Button type="button" className="gap-2 bg-indigo-600 hover:bg-indigo-700" onClick={handleSaveAndPreview} disabled={isSaving}>
              {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardList className="w-4 h-4" />}
              Simpan &amp; Buat Dokumen
            </Button>
          </div>
        </CardContent>
      </Card>

      <ClinicalDocumentPreviewModal
        isOpen={!!previewData}
        onClose={() => setPreviewData(null)}
        title="Resume Medis"
        fileName={`Resume_Medis_${(previewData?.patient_name || 'Pasien').replace(/\s+/g, '_')}`}
        onSend={isKaffahClinic(clinic) ? handleSendWhatsApp : undefined}
      >
        {previewData && <ResumeMedisTemplate data={previewData} clinic={clinic} />}
      </ClinicalDocumentPreviewModal>
    </>
  );
};

export default ResumeMedisForm;
