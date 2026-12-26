// Menyusun PDF Laporan Terapi dari satu SOAP. Datanya diambil lewat `sumber`, jadi PDF yang dibuat staf
// (SoapPatientPdfButton) dan yang dibuka owner dari grup review (/tinjau) memakai susunan yang sama persis.
import { bacaNyeri } from '@/lib/nyeriSoap';
import { clinicYmd } from '@/lib/clinicTime';
import { labelDenganBagian, labelPencarian } from '@/lib/bagianDiagnosa';
import { isValidUUID } from '@/lib/utils';

// SOAP dan tanggal kunjungan pasien sampai laporan ini, untuk "kunjungan ke-" dan pembanding awal. Gagal: laporan tetap jadi tanpa pembanding.
const muatRiwayat = async (rec, visitDate, diagnosis, sumber) => {
  const ini = { subjective: rec.subjective, objective: rec.objective, soap_continuation: rec.soap_continuation, created_at: rec.created_at, tanggal: visitDate, diagnosis, nyeri: bacaNyeri(rec), ini: true };
  try {
    const { soap, kunjungan: visits } = await sumber.riwayat();
    // Paket bersama: kunjungan milik yang diterapi, bukan pemilik paketnya.
    const milik = (visits || []).filter((v) => (v.actual_patient_id || v.patient_id) === rec.patient_id);
    const kunjungan = new Map((visits || []).map((v) => [v.id, v]));
    const lain = (soap || []).filter((r) => r.id !== rec.id).map((r) => {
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
 * rec: baris medical_records lengkap.
 * sumber: { pasien(), recap(), opsiDiagnosa(), terapis(), edukasi(kunci), penjelasan(diagnosa), latihan(ids), gambarLatihan(ids),
 *   riwayat() -> { soap, kunjungan }, setelah(), vital() }; semuanya async.
 * Hasil: { blob, fileName, pasien, visitDate }
 */
export const buatPdfPasien = async (rec, sumber) => {
  const [pasien, recap, options, therapistName] = await Promise.all([sumber.pasien(), sumber.recap(), sumber.opsiDiagnosa(), sumber.terapis()]);
  const visitDate = recap?.recap_date || String(rec.created_at || '').slice(0, 10);
  const diagnoses = (recap?.diagnosis || [])
    .map((d) => {
      const opt = (options || []).find((o) => o.id === d || o.value === d);
      if (opt) return opt.label;
      return isValidUUID(d) ? null : d;
    })
    .filter(Boolean);

  const exerciseIds = Object.keys(rec.plan_data?.exercises || {}).filter((k) => rec.plan_data.exercises[k]);
  const kunci = labelPencarian(diagnoses, rec.diagnosis_region);
  const [education, caseExplanation, exercises, exerciseImages, illustrations, { riwayat, kunjungan }, setelah, vital, { generateSoapPatientPDF, aset }] = await Promise.all([
    sumber.edukasi(kunci),
    sumber.penjelasan(diagnoses),
    sumber.latihan(exerciseIds),
    sumber.gambarLatihan(exerciseIds),
    import('@/lib/ilustrasiKasus').then((m) => m.muatIlustrasiKasus([...diagnoses, ...kunci])).catch(() => ({})),
    muatRiwayat(rec, visitDate, diagnoses, sumber),
    sumber.setelah(),
    sumber.vital(),
    import('@/lib/soapPatientPdf').then(async (m) => ({ ...m, aset: await m.muatAsetLaporan() })),
  ]);

  // Kunci gambar mengikuti nama diagnosa di PDF, yang bisa menyebut bagian tubuh.
  const gambar = Object.fromEntries(diagnoses.map((d) => [
    labelDenganBagian(d, rec.diagnosis_region).trim().toLowerCase(),
    [...labelPencarian([d], rec.diagnosis_region), d].map((k) => illustrations[k.trim().toLowerCase()]).find(Boolean),
  ]));

  const { blob, fileName } = generateSoapPatientPDF({
    patient: pasien || { full_name: 'Pasien' },
    visitDate,
    therapistName: therapistName || '',
    diagnoses: diagnoses.map((d) => labelDenganBagian(d, rec.diagnosis_region)),
    record: rec,
    exercises: exercises || {},
    exerciseImages: exerciseImages || {},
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
  return { blob, fileName, pasien, visitDate };
};
