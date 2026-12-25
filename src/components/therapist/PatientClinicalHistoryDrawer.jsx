import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Loader2, Calendar, ChevronDown, ChevronUp, Stethoscope, Users,
  History, FileText, User, Clock, PlusCircle,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getPatientClinicalHistory, getMedicalRecords, getPatientOnsetInfo } from '@/lib/api';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { colorForLabel } from './TherapistTodayPatientHistory';
import FollowUpProgressCard from '@/components/followup/FollowUpProgressCard';
import { formatOnsetDuration, classifyOnsetPhase } from '@/lib/onsetHelpers';
import { ambilTekananDarah, ringkasDariKunjungan } from '@/lib/ringkasanPasienApi';
import { ambilSaranSesi } from '@/lib/saranSesiApi';
import RingkasanPasien from './RingkasanPasien';
import SaranSesi from './SaranSesi';

const SOAP_FIELDS = [
  { key: 'subjective', short: 'S', label: 'Subjective', color: 'text-app-accent-hover', bg: 'bg-app-soft border-app-accent/15' },
  { key: 'objective', short: 'O', label: 'Objective', color: 'text-teal-700', bg: 'bg-teal-50 border-teal-100' },
  { key: 'assessment', short: 'A', label: 'Assessment', color: 'text-violet-700', bg: 'bg-violet-50 border-violet-100' },
  { key: 'plan', short: 'P', label: 'Plan', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-100' },
];

const getDiagnosisList = (visit) => {
  if (Array.isArray(visit.diagnosis)) return visit.diagnosis.filter(Boolean);
  return visit.diagnosis ? [visit.diagnosis] : [];
};

const formatVisitDate = (dateStr) => {
  if (!dateStr) return '-';
  return format(new Date(`${dateStr}T00:00:00`), 'dd MMMM yyyy', { locale: idLocale });
};

const PatientClinicalHistoryDrawer = ({ isOpen, onClose, patient, currentTherapist, todayISO, basePath = '/therapist/records' }) => {
  const navigate = useNavigate();
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [onsetInfo, setOnsetInfo] = useState(null);
  const [gagal, setGagal] = useState(false);
  const [ringkas, setRingkas] = useState(null);
  const [td, setTd] = useState(null);
  const [tab, setTab] = useState('ringkasan');
  const [saran, setSaran] = useState(null);
  const [pilih, setPilih] = useState(() => new Set());
  const diRingkasan = tab !== 'riwayat';
  const pasienRef = useRef(null);

  useEffect(() => {
    pasienRef.current = isOpen ? patient?.id : null;
    setRingkas(null);
    setTd(null);
    setSaran(null);
    setPilih(new Set());
    setGagal(false);
    setTab('ringkasan');
    if (isOpen && patient?.id) {
      fetchHistory();
      getPatientOnsetInfo(patient.id).then(({ data }) => setOnsetInfo(data || null));
    } else {
      setVisits([]);
      setExpandedId(null);
      setOnsetInfo(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, patient?.id]);

  const fetchHistory = async () => {
    const id = patient.id;
    const lama = () => pasienRef.current !== id; // sudah pindah ke pasien lain
    setLoading(true);
    setGagal(false);
    try {
      const [{ data: clinicalHistory, error: historyError }, { data: soapRecords, error: soapError }] = await Promise.all([
        getPatientClinicalHistory(patient.id),
        getMedicalRecords({ patientId: patient.id, limit: 9999 }),
      ]);

      if (historyError) throw historyError;
      if (soapError) throw soapError;
      if (lama()) return;

      const soapByRecapId = new Map();
      (soapRecords || []).forEach((r) => {
        if (r.daily_recap_id) soapByRecapId.set(r.daily_recap_id, r);
      });

      const merged = (clinicalHistory || []).map((visit) => ({
        ...visit,
        soap: soapByRecapId.get(visit.id) || null,
      }));

      setVisits(merged);
      const hasil = ringkasDariKunjungan(soapRecords, clinicalHistory, todayISO);
      setRingkas(hasil);
      // Saran hanya tambahan: bila gagal dimuat, tabnya tidak muncul dan ringkasan tetap terbaca.
      (async () => {
        const tensi = await ambilTekananDarah(clinicalHistory).catch(() => null);
        if (lama()) return;
        setTd(tensi);
        const kini = merged.find((v) => v.recap_date === todayISO && !v.soap);
        const x = await ambilSaranSesi({ clinicId: currentTherapist?.clinic_id, patientId: id, ringkas: hasil, td: tensi, hariIni: todayISO, diagnosaHariIni: kini ? getDiagnosisList(kini) : [] });
        if (!lama()) setSaran(x);
      })().catch((e) => console.error('Saran latihan', e));
      // Auto-expand today's visit so the therapist sees the freshest context first.
      const todayVisit = merged.find((v) => v.recap_date === todayISO);
      setExpandedId(todayVisit ? todayVisit.id : null);
    } catch (err) {
      console.error('Error fetching patient clinical history', err);
      if (lama()) return;
      setVisits([]);
      setGagal(true);
    } finally {
      if (!lama()) setLoading(false);
    }
  };

  const uniqueTherapists = useMemo(() => {
    const map = new Map();
    visits.forEach((v) => {
      if (!v.therapist?.id) return;
      const existing = map.get(v.therapist.id);
      if (existing) existing.count += 1;
      else map.set(v.therapist.id, { id: v.therapist.id, name: v.therapist.name, count: 1 });
    });
    return Array.from(map.values());
  }, [visits]);

  const firstVisitDate = visits.length > 0 ? visits[visits.length - 1].recap_date : null;

  const toggleExpand = (id) => setExpandedId((prev) => (prev === id ? null : id));

  const handleCreateSoap = (visit, saranPlan) => {
    onClose();
    navigate(`${basePath}/new/${patient.id}?date=${visit.recap_date}&dailyRecapId=${visit.id}`, saranPlan ? { state: { saranPlan } } : undefined);
  };

  const diagnosaTerakhir = visits.map(getDiagnosisList).find((d) => d.length)?.join(', ');
  const kunjunganHariIni = visits.find((v) => v.recap_date === todayISO && !v.soap);
  const ubahPilih = (x) => setPilih((p) => { const n = new Set(p); if (!n.delete(x)) n.add(x); return n; });
  const isiSoap = () => handleCreateSoap(kunjunganHariIni, pilih.size ? {
    tambah: saran.baru.filter((x) => pilih.has(x.id)).map(({ id, dosis }) => ({ id, dosis })), lepas: saran.lama.filter((x) => pilih.has(x.id)).map((x) => x.id),
  } : undefined);

  if (!patient) return null;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined} className="max-w-3xl max-h-[88vh] flex flex-col p-0 gap-0 rounded-app-lg overflow-hidden">

        {/* Header */}
        <div className="p-5 border-b bg-white shrink-0">
          <DialogHeader className="sr-only">
            <DialogTitle>Riwayat Klinis {patient.name}</DialogTitle>
          </DialogHeader>

          <div className={cn('flex items-center gap-3', diRingkasan ? 'mb-3' : 'mb-4')}>
            <div className="w-11 h-11 rounded-app bg-app-accent/15 flex items-center justify-center text-app-accent-hover font-bold text-lg shrink-0">
              {patient.name?.charAt(0).toUpperCase() || '?'}
            </div>
            <div className="min-w-0 pr-8">
              <h2 className="font-bold text-slate-900 text-base leading-tight break-words sm:truncate">{patient.name}</h2>
              <p className="text-slate-500 text-xs">{diRingkasan && diagnosaTerakhir ? diagnosaTerakhir : patient.rm}</p>
            </div>
          </div>

          <div data-kseg="full" role="group" aria-label="Bagian" className={cn('flex rounded-app bg-slate-100 p-1', !diRingkasan && 'mb-3')}>
            {[['ringkasan', 'Ringkasan'], ...(saran ? [['saran', 'Saran']] : []), ['riwayat', 'Riwayat']].map(([k, l]) => (
              <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className="min-h-[40px] flex-1 rounded-app-sm text-sm font-semibold text-slate-700">{l}</button>
            ))}
          </div>

          {!diRingkasan && (<>
          <div className="grid grid-cols-3 gap-2 mb-3">
            <div className="bg-slate-50 border border-slate-100 rounded-app px-3 py-2.5 text-center">
              <p className="text-lg font-bold text-slate-800">{visits.length}</p>
              <p className="text-xs text-slate-500 font-medium mt-0.5">Total Kunjungan</p>
            </div>
            <div className="bg-app-soft border border-app-accent/15 rounded-app px-3 py-2.5 text-center">
              <p className="text-lg font-bold text-app-accent">{uniqueTherapists.length}</p>
              <p className="text-xs text-app-accent-bright font-medium mt-0.5">Terapis Terlibat</p>
            </div>
            <div className="bg-slate-50 border border-slate-100 rounded-app px-3 py-2.5 text-center">
              <p className="text-xs font-bold text-slate-800 mt-1" title={formatVisitDate(firstVisitDate)}>
                {firstVisitDate ? format(new Date(`${firstVisitDate}T00:00:00`), 'dd MMM yyyy', { locale: idLocale }) : '-'}
              </p>
              <p className="text-xs text-slate-500 font-medium mt-0.5">Kunjungan Pertama</p>
            </div>
          </div>

          {onsetInfo?.complaint_onset_date && (() => {
            const duration = formatOnsetDuration(onsetInfo.complaint_onset_date);
            const phase = classifyOnsetPhase(onsetInfo.complaint_onset_date);
            const phaseStyles = {
              amber: 'bg-amber-50 border-amber-200 text-amber-800',
              blue: 'bg-blue-50 border-blue-200 text-blue-800',
              rose: 'bg-rose-50 border-rose-200 text-rose-800',
            };
            return (
              <div className={cn('mb-3 flex items-start gap-2 rounded-app border px-3 py-2.5', phaseStyles[phase?.color] || 'bg-slate-50 border-slate-200 text-slate-700')}>
                <Clock className="w-4 h-4 mt-0.5 shrink-0" />
                <p className="text-xs leading-relaxed">
                  <span className="font-semibold">Pengingat:</span> pasien sudah <strong>{duration}</strong> mengalami keluhan ini
                  {phase && <> (<strong>{phase.label}</strong>)</>}, sejak {format(new Date(`${onsetInfo.complaint_onset_date}T00:00:00`), 'dd MMMM yyyy', { locale: idLocale })}.
                </p>
              </div>
            );
          })()}

          {uniqueTherapists.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="flex items-center gap-1 text-xs text-slate-500 font-medium mr-1">
                <Users className="w-3 h-3" /> Pernah ditangani:
              </span>
              {uniqueTherapists.map((t) => (
                <span
                  key={t.id}
                  className={cn(
                    'inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border',
                    t.id === currentTherapist?.id
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  )}
                >
                  <User className="w-3 h-3" />
                  {t.id === currentTherapist?.id ? 'Anda' : t.name}
                  {t.count > 1 && <span className="opacity-70">×{t.count}</span>}
                </span>
              ))}
            </div>
          )}
          </>)}
        </div>

        {/* Timeline */}
        <div className="flex-1 min-h-0 overflow-y-auto bg-slate-50">
          <div className="px-4 py-3 space-y-2">
            {isOpen && !diRingkasan && <FollowUpProgressCard patientId={patient.id} compact />}
            {loading ? (
              <div className="flex justify-center py-12"><Loader2 className="animate-spin w-6 h-6 text-app-accent" /></div>
            ) : gagal ? (
              <div className="space-y-3 py-12 text-center text-sm text-slate-600">
                <p>Riwayat pasien gagal dimuat.</p>
                <Button variant="outline" onClick={fetchHistory} className="rounded-app">Coba lagi</Button>
              </div>
            ) : diRingkasan ? (
              tab === 'saran' && saran ? <SaranSesi saran={saran} pilih={pilih} onPilih={ubahPilih} bisaPilih={!!kunjunganHariIni} /> : <RingkasanPasien data={ringkas} td={td} />
            ) : visits.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-sm">
                <History className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                Belum ada riwayat kunjungan untuk pasien ini.
              </div>
            ) : visits.map((visit) => {
              const diagnosisList = getDiagnosisList(visit);
              const isToday = visit.recap_date === todayISO;
              const isExpanded = expandedId === visit.id;
              const hasSoap = !!visit.soap;

              return (
                <div
                  key={visit.id}
                  className={cn(
                    'bg-white rounded-app-lg border shadow-sm overflow-hidden transition-[color,background-color,border-color,box-shadow,transform,opacity]',
                    isExpanded ? 'border-app-accent/40 ring-1 ring-app-accent/15' : 'border-slate-100'
                  )}
                >
                  <div
                    className="p-4 flex items-start justify-between gap-3 cursor-pointer hover:bg-slate-50/60"
                    onClick={() => toggleExpand(visit.id)}
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200">
                          <Calendar className="w-3 h-3 text-slate-500" />
                          <span className="text-xs font-semibold text-slate-700">{formatVisitDate(visit.recap_date)}</span>
                        </span>
                        {isToday && (
                          <span className="text-xs font-bold bg-emerald-500 text-white px-2 py-0.5 rounded-full">Hari Ini</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500">
                        <User className="w-3 h-3" />
                        {visit.therapist?.id === currentTherapist?.id ? 'Anda' : (visit.therapist?.name || 'Terapis tidak diketahui')}
                        {visit.patient_type && (
                          <span className={cn('ml-1 text-xs font-semibold px-2 py-0.5 rounded-full border', colorForLabel(visit.patient_type))}>
                            {visit.patient_type}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {diagnosisList.length === 0 ? (
                          <span className="text-xs text-slate-500 italic">Belum ada diagnosa</span>
                        ) : diagnosisList.map((d, idx) => (
                          <span key={idx} className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                            <Stethoscope className="w-3 h-3 text-slate-500" />{d}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {hasSoap ? (
                        <span className="text-xs font-bold bg-blue-50 text-blue-600 border border-blue-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <FileText className="w-3 h-3" /> SOAP
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-slate-500">Belum SOAP</span>
                      )}
                      <div className="p-1 rounded-full hover:bg-slate-200 text-slate-500 transition-colors">
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </div>
                    </div>
                  </div>

                  <AnimatePresence>
                    {isExpanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="border-t border-slate-100"
                      >
                        <div className="p-4 grid gap-3 bg-white text-sm">
                          {hasSoap ? SOAP_FIELDS.map((f) => (
                            <div key={f.key}>
                              <span className={cn('font-bold block mb-1', f.color)}>{f.label} ({f.short})</span>
                              <p className={cn('text-slate-600 p-2.5 rounded-app-sm border whitespace-pre-wrap text-xs', f.bg)}>
                                {visit.soap[f.key] || '-'}
                              </p>
                            </div>
                          )) : (
                            <div className="flex flex-col items-center gap-3 py-2">
                              <p className="text-xs text-slate-500 italic text-center">
                                Belum ada catatan SOAP untuk kunjungan ini.
                              </p>
                              <Button
                                size="sm"
                                onClick={() => handleCreateSoap(visit)}
                                className="rounded-app bg-app-accent hover:bg-app-accent-hover"
                              >
                                <PlusCircle className="w-4 h-4 mr-1.5" /> Buat SOAP
                              </Button>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t bg-white flex justify-end gap-2 shrink-0">
          <Button variant="outline" onClick={onClose} className="rounded-app">Tutup</Button>
          {diRingkasan && kunjunganHariIni && <Button onClick={isiSoap} className="rounded-app">{pilih.size ? `Masukkan ${pilih.size} ke Plan SOAP` : 'Isi SOAP hari ini'}</Button>}
        </div>

      </DialogContent>
    </Dialog>
  );
};

export default PatientClinicalHistoryDrawer;
