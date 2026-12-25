import { getOptionsMap, invalidateOptionsMapCache } from '@/lib/optionsMapCache';
import { sanitizeSearchTerm } from '@/lib/safeFilter';
import { supabase } from '@/lib/customSupabaseClient';
import {
    validatePackageTypeId,
    validateBirthDate,
    validateGender,
    validateUUIDFormatted,
    isValidUUID,
    calculateAttendanceDays,
    getTherapistPeriodRange,
    calculateFullSalary,
    calculateCustomSalary,
    buildPatientTypeRateIndex
} from '@/lib/utils';
import { validatePatientId } from '@/lib/validationHelpers';
import { matchEmployeeNameToTherapist } from '@/utils/therapistNameMatch';
import { resolveAttendanceStatus } from '@/utils/attendanceStatusResolver';
import { prepareImageForUpload } from '@/lib/imageUpload';
import { buildHomecareLookup } from '@/utils/attendanceHomecareLookup';
import { validateSchedulePayload } from '@/lib/therapistScheduleValidation';
import { format, parseISO, isValid, startOfMonth, endOfMonth, eachDayOfInterval, subMonths, addDays, differenceInCalendarDays } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import { safeQuery } from '@/lib/supabaseErrorHandler';
import { markIncentiveFlags } from '@/lib/soapFirst';
import { formatPatientNameForClinic } from '@/utils/patientName';
import { PRAXIS_CLINIC_ID } from '@/lib/clinicIds';
import { DIAGNOSA_DIGANTI, kunciDiagnosa } from '@/lib/bagianDiagnosa';
import { clinicShifted, clinicWallToDate, getClinicTimezone } from '@/lib/clinicTime';

// Supabase/PostgREST caps unbounded selects at a server-side max row count
// (commonly 1000). Queries that can plausibly return more rows than that
// (e.g. multi-month date ranges over dense tables) must paginate explicitly
// with .range(), otherwise older rows are silently dropped with no error.
const PAGE_SIZE = 1000;
const fetchAllRows = async (buildQuery) => {
  let allRows = [];
  let from = 0;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const to = from + PAGE_SIZE - 1;
    // eslint-disable-next-line no-await-in-loop
    const { data, error } = await buildQuery().range(from, to);
    if (error) return { data: null, error };

    allRows = allRows.concat(data || []);
    if (!data || data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return { data: allRows, error: null };
};

// Every data-fetching function below needs the caller's clinic_id, which
// previously meant a fresh `users` table round trip on *every single* call
// (100+ call sites). clinic_id never changes for a signed-in session, so we
// cache it per userId and invalidate on sign-out/user-switch.
let clinicIdCache = { userId: null, clinicId: null, promise: null };

supabase.auth.onAuthStateChange((event) => {
  if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') {
    clinicIdCache = { userId: null, clinicId: null, promise: null };
  }
});

// Looks up clinic_id with retries. A failed lookup (network blip, token
// refresh in flight) must NEVER resolve to null: callers feed the result into
// `.eq('clinic_id', ...)`, and null turns into `uuid: "null"` errors that make
// the clinic's data look empty. Only a successful lookup of a user whose
// clinic_id is genuinely null (e.g. super admin) returns null.
const fetchClinicIdWithRetry = async (userId) => {
  const MAX_ATTEMPTS = 4;
  let lastError = null;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 300 * attempt));
    const { data, error } = await supabase
      .from('users')
      .select('clinic_id')
      .eq('id', userId)
      .maybeSingle();
    if (!error && data) return data.clinic_id ?? null;
    lastError = error || new Error('User profile not found');
  }
  throw new Error(`Gagal menentukan klinik pengguna: ${lastError?.message || 'unknown error'}`);
};

export const getCachedClinicId = async (userId) => {
  if (!userId) return null;
  if (clinicIdCache.userId === userId && (clinicIdCache.clinicId || clinicIdCache.promise)) {
    return clinicIdCache.promise ? clinicIdCache.promise : clinicIdCache.clinicId;
  }

  const promise = fetchClinicIdWithRetry(userId).then(
    (clinicId) => {
      clinicIdCache = { userId, clinicId, promise: null };
      return clinicId;
    },
    (err) => {
      // Do not cache failures; the next call retries from scratch.
      if (clinicIdCache.promise === promise) {
        clinicIdCache = { userId: null, clinicId: null, promise: null };
      }
      throw err;
    }
  );

  clinicIdCache = { userId, clinicId: null, promise };
  return promise;
};

const getTodayWITA = () => {
  const now = new Date();

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: getClinicTimezone(),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(now);
};
// ============================================
// HELPERS
// ============================================
const cleanDailyRecapPayload = (data) => {
  if (!data) return data;

  const cleaned = { ...data };
  const fieldsToRemove = [
    'patient_name',
    'service_type_id',
    'therapist_name',
    'is_auto_filled',
    'package_type_id',
    'payment_splits',
    'payment_proof_path'
  ];

  fieldsToRemove.forEach(field => {
    delete cleaned[field];
  });

  const uuidFields = [
    'patient_id',
    'actual_patient_id',
    'therapist_id',
    'appointment_id',
    'package_tracking_id',
    'bank_account_id'
  ];

  uuidFields.forEach(field => {
    if (cleaned[field] === '') {
      cleaned[field] = null;
    }
  });
  
  return cleaned;
};

const enrichRecapsWithOptions = async (recaps) => {
  if (!recaps || recaps.length === 0) return recaps;

  // Scope by clinic_id: without this filter the query pulls every clinic's
  // operational_options (1000s of rows) and silently gets truncated by
  // Supabase's default row cap, dropping recently-added options (e.g. a
  // diagnosa just created) out of the map and showing "Diagnosa tidak
  // dikenal" even though the option exists.
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData?.session?.user?.id;
  const userRow = { clinic_id: await getCachedClinicId(userId) };

  const neededIds = recaps.flatMap((r) => {
    let d = r.diagnosis;
    try { d = typeof d === 'string' ? JSON.parse(d) : d; } catch { d = []; }
    return [...(Array.isArray(d) ? d.flat() : d ? [d] : []), r.service_type, r.patient_type, r.package_type, r.payment_method];
  });
  const optionsMap = await getOptionsMap(userRow?.clinic_id, async () => {
    const { data } = await supabase
      .from('operational_options')
      .select('id, label, category')
      .eq('clinic_id', userRow?.clinic_id)
      .in('category', ['diagnosa', 'service_type', 'patient_type', 'tipe_paket', 'service', 'payment_method']);
    return data;
  }, neededIds);

  if (!optionsMap) return recaps;

  return recaps.map(recap => {
    let diagArray = [];

try {
  diagArray = typeof recap.diagnosis === 'string'
    ? JSON.parse(recap.diagnosis)
    : recap.diagnosis;
} catch {
  diagArray = [];
}

if (!Array.isArray(diagArray)) {
  diagArray = diagArray ? [diagArray] : [];
}

// 🔥 flatten + mapping aman
diagArray = diagArray.flat();

const enrichedDiagnosis = diagArray.map(d => optionsMap[d] || (isValidUUID(d) ? 'Diagnosa tidak dikenal' : d));

const enrichedServiceType = optionsMap[recap.service_type] || recap.service_type;
const enrichedPatientType = optionsMap[recap.patient_type] || recap.patient_type;
const enrichedPackageType = optionsMap[recap.package_type] || recap.package_type;
const enrichedPaymentMethod = optionsMap[recap.payment_method] || recap.payment_method;

return {
  ...recap,
  diagnosis: enrichedDiagnosis,
  service_type: enrichedServiceType,
  patient_type: enrichedPatientType,
  package_type: enrichedPackageType,
  payment_method: enrichedPaymentMethod,
  raw_diagnosis: diagArray,
  raw_service_type: recap.service_type,
  raw_patient_type: recap.patient_type
};
  });
};
// ============================================
// DAILY RECAP SESSIONS
// ============================================

export const startDailyRecapSession = async (recapId) => {
  return safeQuery(async () => {
    const { startDate, endDate } = filters;
    return await supabase
      .from('daily_recaps')
      .update({ 
        start_time: new Date().toISOString(), 
        status: 'ongoing', 
        updated_at: new Date().toISOString() 
      })
      .eq('id', recapId)
      .select()
      .single();
  }, 'startDailyRecapSession', { retry: true });
};

export const endDailyRecapSession = async (recapId) => {
  return safeQuery(async () => {
    return await supabase
      .from('daily_recaps')
      .update({ 
        end_time: new Date().toISOString(), 
        status: 'completed', 
        updated_at: new Date().toISOString() 
      })
      .eq('id', recapId)
      .select()
      .single();
  }, 'endDailyRecapSession', { retry: true });
};

export const interpolateTemplate = (template, item) => {
  if (!template) return '';

  const isGuest = !item.patient_id;

  const patient = item.patient || item.patients || {};

  let message = template;

  const nama = isGuest
  ? `Ka ${item.guest_name || ''}`.trim()
  : patient.nickname || patient.full_name || 'Pasien';

  message = message.replace(/\[nickname\]/gi, nama);
  message = message.replace(/\[nama_pasien\]/gi, nama);
  message = message.replace(/\[nama\]/gi, nama);

  let sapaan = 'Kak';

  if (isGuest) {
    sapaan = `Ka ${item.guest_name || ''}`.trim();
  } else {
    const gender = patient.gender || '';

    if (patient.nickname) {
      sapaan = patient.nickname;
    } else if (gender) {
      const g = gender.toLowerCase();
      if (g.includes('female') || g.includes('wanita') || g.includes('p')) {
        sapaan = 'Ibu';
      } else if (g.includes('male') || g.includes('pria') || g.includes('l')) {
        sapaan = 'Bapak';
      }
    } else if (patient.full_name) {
      sapaan = `Ka ${patient.full_name}`;
    }
  }

  message = message.replace(/\[sapaan\]/gi, sapaan);

  let usia = '';
  if (!isGuest && patient.birth_date) {
    const birth = new Date(patient.birth_date);
    const today = new Date();
    usia = today.getFullYear() - birth.getFullYear();

    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
      usia--;
    }
  }

  message = message.replace(/\[usia\]/gi, usia);

  const masaDate = new Date();
  masaDate.setMonth(masaDate.getMonth() + 1);

  const masaBerlaku = masaDate.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  message = message.replace(/\[masa_berlaku\]/gi, masaBerlaku);

  let tanggalFormatted = '';
  let hariBooking = '';
  let jamFormatted = '';

  let dateObj = null;

  if (item.scheduled_date) {
    dateObj = parseISO(item.scheduled_date);
  }

  if (!dateObj && item.appointment_data?.appointment_date) {
    dateObj = parseISO(item.appointment_data.appointment_date);
  }

  if (dateObj && isValid(dateObj)) {
    tanggalFormatted = format(dateObj, 'dd MMMM yyyy', { locale: idLocale });
    hariBooking = format(dateObj, 'EEEE', { locale: idLocale });
  }

  if (item.scheduled_time) {
    jamFormatted = item.scheduled_time.substring(0, 5);
  }

  message = message.replace(/\[tanggal\]/gi, tanggalFormatted);
  message = message.replace(/\[hari_booking\]/gi, hariBooking);
  message = message.replace(/\[jam\]/gi, jamFormatted);
  message = message.replace(/\[jam_terapi\]/gi, jamFormatted);

  const terapisName = item.appointment_data?.therapist?.name || item.therapist_name || 'Terapis Kami';
  message = message.replace(/\[terapis\]/gi, terapisName);

  return message;
};

export const generateFollowUps = async (type) => {
    return safeQuery(async () => {
        let rpcName = '';

        if (type === 'therapy_reminder') {
            rpcName = 'generate_appointment_reminders';
        }
        else if (type === 'expiry_package') {
            rpcName = 'generate_package_expiry_reminders';
        }
        else if (type === 'birthday_greeting') {
            rpcName = 'generate_birthday_greetings';
        }
        else if (type === 'follow_up') {
            rpcName = 'generate_post_therapy_followup';
        }

        if (!rpcName) {
            return { error: { message: 'Invalid follow up type' } };
        }

        const { error } = await supabase.rpc(rpcName);
        if (error) return { error };

        return { data: { success: true }, error: null };
    }, `generateFollowUps:${type}`);
};

export const getFollowUpQueue = async (status = null, type = null) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    if (!userRow?.clinic_id) {
      return { data: [], success: true, error: null };
    }

    // Filter langsung pakai follow_up_queue.clinic_id (bukan inner join ke
    // patients.clinic_id) supaya reminder untuk pasien tamu/guest booking
    // (patient_id NULL, mis. dari appointment guest_name/guest_phone) tidak
    // ikut hilang — inner join sebelumnya otomatis membuang baris tanpa
    // pasangan di tabel patients.
    let query = supabase
      .from('follow_up_queue')
      .select(`
        *,
        patient:patients(
          id,
          full_name,
          phone,
          medical_record_number,
          gender,
          nickname,
          birth_date,
          clinic_id
        )
      `)
      .eq('clinic_id', userRow.clinic_id);

    // FILTER STATUS
    if (status) {
      query = query.eq('status', status);
    }

    // FILTER TYPE
    if (type) {
      query = query.eq('follow_up_type', type);
    }

    // Hanya tampilkan data hari ini (WITA, samakan dengan filter "today" di FollowUpManagementPage.jsx)
    const today = getTodayWITA();
    query = query.eq('scheduled_date', today);

    // ORDER
    query = query
      .order('scheduled_time', { ascending: true });

    const { data: queueDataToday, error: queueError } = await query;

    if (queueError) {
      return {
        data: [],
        success: false,
        error: queueError
      };
    }

    let queueData = queueDataToday || [];

    // PRAXIS: konfirmasi booking dijadwalkan pada hari booking dibuat, lalu
    // kedaluwarsa tengah malam. Karena pengiriman otomatis Praxis mati (manual
    // lewat wa.me), pasien yang booking beberapa hari sebelumnya tidak pernah
    // muncul. Sertakan antrian booking yang belum terkirim selama jadwal
    // terapinya belum lewat (disaring di bawah setelah data appointment dimuat).
    let carryOverIds = new Set();
    const bookingTypes = ['booking_appointment', 'booking_appointment_homecare'];
    if (
      userRow.clinic_id === PRAXIS_CLINIC_ID &&
      (!status || status === 'pending') &&
      (!type || bookingTypes.includes(type))
    ) {
      const { data: carryData } = await supabase
        .from('follow_up_queue')
        .select(`*, patient:patients(id, full_name, phone, medical_record_number, gender, nickname, birth_date, clinic_id)`)
        .eq('clinic_id', userRow.clinic_id)
        .in('follow_up_type', type ? [type] : bookingTypes)
        .in('status', ['pending', 'expired'])
        .lt('scheduled_date', today)
        .gte('scheduled_date', format(addDays(new Date(), -60), 'yyyy-MM-dd'))
        .order('scheduled_date', { ascending: true });
      const seen = new Set(queueData.map(i => i.id));
      const extra = (carryData || []).filter(i => !seen.has(i.id));
      carryOverIds = new Set(extra.map(i => i.id));
      queueData = [...queueData, ...extra];
    }

    // ULANG TAHUN: message_content dibekukan saat antrean dibuat (cron pagi),
    // jadi edit template sesudahnya tidak ikut. Untuk item yang belum terkirim,
    // pakai template terbaru; placeholder diisi oleh interpolateTemplate saat
    // preview/kirim. Jika template nonaktif/kosong, teks lama dipertahankan.
    if (queueData.some(i => i.follow_up_type === 'birthday_greeting' && i.status === 'pending')) {
      const { data: bdayTpl } = await supabase
        .from('wa_templates')
        .select('template_text')
        .eq('clinic_id', userRow.clinic_id)
        .eq('category', 'birthday')
        .eq('is_enabled', true)
        .order('updated_at', { ascending: false, nullsFirst: false })
        .limit(1)
        .maybeSingle();
      if (bdayTpl?.template_text) {
        queueData = queueData.map(i =>
          i.follow_up_type === 'birthday_greeting' && i.status === 'pending'
            ? { ...i, message_content: bdayTpl.template_text }
            : i
        );
      }
    }

    // AMBIL APPOINTMENT DATA
    const appointmentIds = queueData
      .filter(item =>
        item.source_table === 'appointments' &&
        item.source_id
      )
      .map(item => item.source_id);

    let appointmentsMap = {};

    if (appointmentIds.length > 0) {
      const { data: appointments, error: appError } = await supabase
        .from('appointments')
        .select(`
          id,
          appointment_date,
          duration_minutes,
          therapist:physiotherapists(name)
        `)
        .in('id', appointmentIds);

      if (!appError && appointments) {
        appointmentsMap = appointments.reduce((acc, app) => {
          acc[app.id] = app;
          return acc;
        }, {});
      }
    }

    // KLASIFIKASI PRIORITAS FOLLOW UP RUTIN — pasien baru (belum pernah
    // terapi sebelumnya) atau pasien lama yang sudah >30 hari tidak terapi
    // wajib diprioritaskan; pasien rutin (kunjungan rutin bulanan) opsional.
    const followUpSourceIds = queueData
      .filter(item =>
        item.follow_up_type === 'follow_up' &&
        item.source_table === 'daily_recaps' &&
        item.source_id
      )
      .map(item => item.source_id);

    let patientCategoryBySourceId = {};

    if (followUpSourceIds.length > 0) {
      const { data: sourceRecaps } = await supabase
        .from('daily_recaps')
        .select('id, patient_id, recap_date')
        .in('id', followUpSourceIds);

      const patientIds = [...new Set((sourceRecaps || []).map(r => r.patient_id).filter(Boolean))];
      let historyByPatient = {};

      if (patientIds.length > 0) {
        const { data: history } = await supabase
          .from('daily_recaps')
          .select('patient_id, recap_date')
          .in('patient_id', patientIds)
          .order('recap_date', { ascending: true });

        historyByPatient = (history || []).reduce((acc, row) => {
          if (!row.patient_id || !row.recap_date) return acc;
          if (!acc[row.patient_id]) acc[row.patient_id] = [];
          acc[row.patient_id].push(row.recap_date);
          return acc;
        }, {});
      }

      patientCategoryBySourceId = (sourceRecaps || []).reduce((acc, recap) => {
        const priorDates = (historyByPatient[recap.patient_id] || []).filter(d => d < recap.recap_date);

        if (priorDates.length === 0) {
          acc[recap.id] = 'new';
        } else {
          const lastPriorDate = priorDates[priorDates.length - 1];
          const gapDays = differenceInCalendarDays(new Date(recap.recap_date), new Date(lastPriorDate));
          acc[recap.id] = gapDays > 30 ? 'lapsed' : 'routine';
        }

        return acc;
      }, {});
    }

    // Buang carry-over yang jadwal terapinya sudah lewat / appointment tidak ada.
    if (carryOverIds.size > 0) {
      const nowMs = Date.now();
      queueData = queueData.filter(item => {
        if (!carryOverIds.has(item.id)) return true;
        const appt = appointmentsMap[item.source_id];
        return !!appt && new Date(appt.appointment_date).getTime() > nowMs;
      });
    }

    // ENRICH DATA
    const enrichedData = (queueData || []).map(item => {
      let appointmentData = null;

      if (
        item.source_table === 'appointments' &&
        item.source_id
      ) {
        appointmentData =
          appointmentsMap[item.source_id] || null;
      }

      return {
        ...item,
        patient: item.patient || item.patients || null,
        appointment_data: appointmentData,
        carried_over: carryOverIds.has(item.id),
        patient_category:
          item.follow_up_type === 'follow_up'
            ? patientCategoryBySourceId[item.source_id] || null
            : null
      };
    });

    return {
      data: enrichedData,
      success: true,
      error: null
    };
  }, 'getFollowUpQueue', { retry: true });
};

export const sendFollowUpWhatsApp = async (id) => {
  return safeQuery(async () => {
    return await supabase
      .from('follow_up_queue')
      .update({ 
        status: 'sent', 
        sent_at: new Date().toISOString()
      })
      .eq('id', id);
  }, 'sendFollowUpWhatsApp', { retry: true });
};

// Kirim reminder terapi lewat template WABA (sama dengan pengiriman otomatis),
// bukan membuka wa.me dengan teks bebas. Hanya berlaku untuk therapy_reminder.
export const sendTherapyReminderNow = async (id) => {
  const { data, error } = await supabase.rpc('send_therapy_reminder_now', { p_queue_id: id });
  if (error) return { data: null, error };
  if (!data?.success) {
    return { data, error: new Error(data?.message || 'Gagal mengirim reminder') };
  }
  return { data, error: null };
};

export const markFollowUpAsCompleted = async (id) => {
  return safeQuery(async () => {
    return await supabase
      .from('follow_up_queue')
      .update({ 
        status: 'completed',
        completed_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', id);
  }, 'markFollowUpAsCompleted', { retry: true });
};

export const deleteFollowUpQueue = async (id) => {
  return safeQuery(async () => {
    return await supabase
      .from('follow_up_queue')
      .delete()
      .eq('id', id);
  }, 'deleteFollowUpQueue');
};

export const generateFollowUpQueue = async (type) => {
    return safeQuery(async () => {
        let rpcName = '';
        if (type === 'recap') rpcName = 'generate_post_therapy_followup';
        if (type === 'expiry_package') rpcName = 'generate_package_expiry';
        if (type === 'therapy_reminder') rpcName = 'generate_appointment_reminder';
        if (type === 'birthday_greeting') rpcName = 'generate_birthday_followup';
        
        if (!rpcName) return { error: { message: 'Invalid generation type' } };

        const { error } = await supabase.rpc(rpcName);
        if (error) return { error };
        
        return { data: { success: true }, error: null };
    }, `generateFollowUpQueue:${type}`);
};

export const checkFollowUpQueueExists = async (patientId, date) => {
  return safeQuery(async () => {
    return await supabase
      .from('follow_up_queue')
      .select('id, status')
      .eq('patient_id', patientId)
      .eq('scheduled_date', date)
      .limit(1)
      .maybeSingle();
  }, 'checkFollowUpQueueExists');
};

export const deleteFollowUpQueueEntry = async (id) => {
  return safeQuery(async () => {
    return await supabase
      .from('follow_up_queue')
      .delete()
      .eq('id', id);
  }, 'deleteFollowUpQueueEntry');
};

export const deleteFollowUpQueueBulk = async (ids) => {
  return safeQuery(async () => {
    return await supabase
      .from('follow_up_queue')
      .delete()
      .in('id', ids);
  }, 'deleteFollowUpQueueBulk');
};

export const markFollowUpAsSent = async (id) => {
  return safeQuery(async () => {
    return await supabase
      .from('follow_up_queue')
      .update({ status: 'sent', sent_at: new Date().toISOString() })
      .eq('id', id);
  }, 'markFollowUpAsSent', { retry: true });
};

export const deleteFollowUp = async (id) => {
    return deleteFollowUpQueueEntry(id);
};

export const sendWhatsAppFollowUp = sendFollowUpWhatsApp;

export const getFollowUpPatients = async (days) => getFollowUpQueue('pending', 'follow_up');
export const getPackageExpiryPatients = async (days) => getFollowUpQueue('pending', 'expiry_package');
export const getTodayTherapyPatients = async () => 
  getFollowUpQueue('pending', 'therapy_reminder');
export const getBirthdayPatients = async () => getFollowUpQueue('pending', 'birthday_greeting');

// ============================================
// APPOINTMENTS & SLOTS
// ============================================

export const getAvailableSlots = async (date, therapistId, clinicIdOverride = null) => {
  return safeQuery(async () => {
    // clinicIdOverride lets unauthenticated callers (e.g. a tenant clinic's
    // own booking page) target a specific clinic instead of falling back to
    // Kaffah's PUBLIC_CLINIC_ID.
    let clinicId = clinicIdOverride || PUBLIC_CLINIC_ID;
    if (!clinicIdOverride) {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;
      if (userId) {
        const userRow = { clinic_id: await getCachedClinicId(userId) };
        clinicId = userRow?.clinic_id || PUBLIC_CLINIC_ID;
      }
    }

    const { data, error } = await supabase.rpc('get_available_slots_with_status_by_date', { 
      p_date: date,
      p_clinic_id: clinicId
    });
    
    if (error) return { error };
    
    let result = data;
    if (therapistId && result) {
      result = result.filter(s => s.therapist_id === therapistId);
    }
    
    return { data: result, error: null };
  }, 'getAvailableSlots', { retry: true });
};

export const getAvailableSlotsToday = async (therapistId) => {
  const today = getTodayWITA();
  return getAvailableSlots(today, therapistId);
};

export const getAppointments = async (filters = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('appointments')
      .select(`
  *,
  patient:patients(
    id,
    full_name,
    phone,
    medical_record_number
  ),
  therapist:physiotherapists(id, name, phone, theme_color)
`)
      .eq('clinic_id', userRow?.clinic_id);

    if (filters.date) query = query.gte('appointment_date', `${filters.date}T00:00:00`).lte('appointment_date', `${filters.date}T23:59:59`);
    if (filters.startDate) query = query.gte('appointment_date', filters.startDate);
    if (filters.endDate) query = query.lte('appointment_date', filters.endDate);
    if (filters.therapistId) query = query.eq('therapist_id', filters.therapistId);
    if (filters.patientId) query = query.eq('patient_id', filters.patientId);

    return await query.order('appointment_date', { ascending: true });
  }, 'getAppointments', { retry: true });
};

export const createAppointment = async (params) => {
  try { 
    console.log("PARAMS MASUK API", params);
    let finalDate =
      params.p_appointment_date ||
      params.appointmentDate    ||
      params.appointment_date   ||
      params.p_start_time       ||
      params.startTime;

    if (finalDate instanceof Date) {
      finalDate = finalDate.toISOString();
    }

    if (!finalDate) {
      throw new Error("Appointment date is required");
    }

    const payload = {
  p_therapist_id:
    params.p_therapist_id ||
    params.therapist_id ||
    params.therapistId,

  p_appointment_date: finalDate,

  p_duration_minutes: parseInt(
    params.p_duration_minutes || params.durationMinutes || 60
  ),

  p_patient_id: params.p_patient_id || params.patientId || null,
  p_status: params.p_status || params.status || "confirmed",
  p_clinic_id: params.p_clinic_id || params.clinicId || null,
  p_notes: params.p_notes || params.notes || null,
  p_service_id: params.p_service_id || params.serviceId || null,
  p_guest_name: params.p_guest_name || params.guestName || null,
  p_guest_phone: params.p_guest_phone || params.guestPhone || null,

  p_is_homecare: params.p_is_homecare ?? false,
  p_allow_overlap: params.p_allow_overlap ?? false,

  p_action_by: params.action_by ?? null,
  p_action_by_name: params.action_by_name ?? null,
  p_action_by_role: params.action_by_role ?? null,

  p_is_manual: params.p_is_manual ?? false,

  p_guest_complaint: params.p_guest_complaint || params.guestComplaint || null,
  p_guest_age: params.p_guest_age ?? params.guestAge ?? null,
  p_guest_gender: params.p_guest_gender || params.guestGender || null
};
console.log("PAYLOAD RPC FINAL", payload);

    const { data, error } = await supabase.rpc(
      "create_appointment_safe",
      payload
    );

    if (error) {
      return { error };
    }

    // SOAP-first: homecare dalam / luar jam kerja menentukan tipe pasien & tarif.
    if ((params.p_is_homecare ?? false) && params.homecareTimeType && data) {      const { error: hcError } = await supabase
        .from('appointments')
        .update({ homecare_time_type: params.homecareTimeType })
        .eq('id', data);
      if (hcError) console.error('Gagal menyimpan jenis homecare', hcError);
    }

    supabase.functions
  .invoke("process-booking-whatsapp-now", {
    body: {
      appointment_id: data,
      is_homecare: params.p_is_homecare ?? false,
      disable_whatsapp: params.p_disable_whatsapp ?? false,
    }
  })
  .then(() => {})
  .catch(() => {});

    return { data: { id: data }, error: null };

  } catch (err) {
    return { error: err };
  }
};

export const updateAppointment = async (id, updates) => {
  return safeQuery(async () => {
    return await supabase.from('appointments').update(updates).eq('id', id).select().single();
  }, 'updateAppointment');
};

export const updateAppointmentStatus = async (
  id,
  status,
  actionBy = null,
  actionByName = null,
  actionByRole = null
) => {
  return updateAppointment(id, {
    status,
    action_by: actionBy,
    action_by_name: actionByName,
    action_by_role: actionByRole
  });
};

export const deleteAppointment = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('appointments').delete().eq('id', id);
    if (error) return { error };
    return { data: true, error: null };
  }, 'deleteAppointment');
};

export const bookAppointmentSafe = createAppointment;

export const checkRecurringSlotConflicts = async (params) => {
  return safeQuery(async () => {
      const { data, error } = await supabase.rpc('check_recurring_slot_conflicts', {
          p_therapist_id: params.therapist_id,
          p_start_date: params.start_date,
          p_end_date: params.end_date,
          p_weekday: params.weekday,
          p_time: params.time,
          p_duration_minutes: params.duration_minutes || 60
      });
      if (error) return { error };
      return { data, error: null };
  }, 'checkRecurringSlotConflicts');
};

export const createRecurringAppointmentSafe = async (params) => {
  return safeQuery(async () => {
      const { data, error } = await supabase.rpc('create_recurring_appointment_safe', {
          p_therapist_id: params.therapist_id,
          p_start_date: params.start_date,
          p_end_date: params.end_date,
          p_weekday: params.weekday,
          p_time: params.time,
          p_duration_minutes: params.duration_minutes || 60,
          p_patient_id: params.patient_id || null,
          p_status: params.status || 'confirmed',
          p_notes: params.notes || null,
          p_guest_name: params.guest_name || null,
          p_guest_phone: params.guest_phone || null
      });
      if (error) return { error };
      return { data, error: null };
  }, 'createRecurringAppointmentSafe');
};

export const getBookingAppointmentPatients = async () => {
  return getPatients();
};

export const getAppointmentSettings = async () => {
  return safeQuery(async () => {
    const { data, error } = await supabase.from('appointment_settings').select('*').single();
    if (error && error.code !== 'PGRST116') return { error };
    return { data: data || {}, error: null };
  }, 'getAppointmentSettings', { retry: true });
};

// ============================================
// PHYSIOTHERAPISTS
// ============================================

export const getPhysiotherapists = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase.from('physiotherapists').select('*').eq('clinic_id', userRow?.clinic_id);
  }, 'getPhysiotherapists', { retry: true });
};

const PUBLIC_CLINIC_ID = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'; // fallback untuk halaman publik tanpa login

export const getActivePhysiotherapists = async (filters = {}) => {
  return safeQuery(async () => {
    // filters.clinicId lets unauthenticated callers (e.g. a tenant clinic's
    // own booking page) target a specific clinic instead of falling back to
    // Kaffah's PUBLIC_CLINIC_ID.
    let clinicId = filters.clinicId || PUBLIC_CLINIC_ID;
    if (!filters.clinicId) {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;
      if (userId) {
        const userRow = { clinic_id: await getCachedClinicId(userId) };
        clinicId = userRow?.clinic_id || PUBLIC_CLINIC_ID;
      }
    }

    let query = supabase.from('physiotherapists').select('*').eq('is_active', true).eq('clinic_id', clinicId);

    if (filters.showOnBooking) {
      query = query.eq('show_on_booking', true);
    }
    if (filters.showOnLanding) {
      query = query.eq('show_on_landing', true);
    }

    const { data, error } = await query;
    if (error) return { error };

    // `badges` is stored as an array of therapist_badges_master IDs — hydrate
    // it into {id, label, color} objects so consumers (e.g. the landing page
    // therapist cards) can render them without a second round-trip.
    const therapistsData = data || [];
    const badgeIds = new Set();
    therapistsData.forEach(t => {
      (Array.isArray(t.badges) ? t.badges : []).forEach(id => badgeIds.add(id));
    });

    let badgeMap = new Map();
    if (badgeIds.size > 0) {
      const { data: badgeRows } = await supabase
        .from('therapist_badges_master')
        .select('id, label, color')
        .in('id', Array.from(badgeIds));
      badgeMap = new Map((badgeRows || []).map(b => [b.id, b]));
    }

    therapistsData.forEach(t => {
      t.badges = (Array.isArray(t.badges) ? t.badges : [])
        .map(id => badgeMap.get(id))
        .filter(Boolean);
    });

    return { data: therapistsData, error: null };
  }, 'getActivePhysiotherapists', { retry: true });
};

export const getTherapistPracticeHoursGrouped = async (therapistId) => {
  return safeQuery(async () => {
    return await supabase.rpc('get_therapist_practice_hours_grouped', { p_therapist_id: therapistId });
  }, 'getTherapistPracticeHoursGrouped', { retry: true });
};

export const fetchPhysiotherapists = getPhysiotherapists;
export const getAllPhysiotherapists = getPhysiotherapists;
export const getTherapists = getPhysiotherapists;
export const fetchAllTherapists = getPhysiotherapists;
export const fetchActiveTherapists = getActivePhysiotherapists;

export const getPhysiotherapistByUserId = async (userId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.from('physiotherapists').select('*').eq('user_id', userId).single();
    if (error && error.code !== 'PGRST116') return { error };
    return { data, error: null };
  }, 'getPhysiotherapistByUserId', { retry: true });
};

// ============================================
// PATIENTS
// ============================================

export const getPatients = async (searchTerm = '') => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('patients')
      .select('id, full_name, medical_record_number, phone')
      .eq('status', 'aktif')
      .eq('clinic_id', userRow?.clinic_id)
      .order('full_name', { ascending: true });

    if (searchTerm && searchTerm.trim()) {
      query = query.or(`full_name.ilike.%${sanitizeSearchTerm(searchTerm)}%,medical_record_number.ilike.%${sanitizeSearchTerm(searchTerm)}%`);
      query = query.limit(50);
    } else {
      query = query.limit(50);
    }

    const { data, error } = await query;
    if (error) return { error };

    const formattedData = (data || []).map(p => ({
      id: p.id,
      value: p.id,
      label: `${p.medical_record_number || 'RM'} - ${p.full_name}`,
      full_name: p.full_name,
      medical_record_number: p.medical_record_number,
      phone: p.phone
    }));

    return { data: formattedData, error: null };
  }, 'getPatients', { retry: true });
};
export const searchPatientByBirthDateAndLastName = async (fullName, birthDate) => {
  return safeQuery(async () => {
    if (!fullName || !birthDate) {
      return { data: null, error: { message: "Nama dan tanggal lahir wajib diisi" } };
    }

    const nameParts = fullName.trim().split(" ");
    const lastName = nameParts.length > 1
      ? nameParts[nameParts.length - 1]
      : nameParts[0];

    const { data, error } = await supabase.rpc('search_patient_for_booking', {
      p_last_name: lastName,
      p_birth_date: birthDate,
      p_clinic_id: PUBLIC_CLINIC_ID
    });

    if (error) return { error };

    return { data: data || [], error: null };
  }, 'searchPatientByBirthDateAndLastName', { retry: false });
};

// Public-safe (no login required) — used by Smart Booking's "Pasien Baru" flow
// to suggest a possible existing-patient match (nama + no HP + tanggal lahir)
// so the patient can confirm instead of unknowingly creating a duplicate
// medical record. Caller must still let the patient confirm/reject the match.
export const matchPatientForNewRegistration = async (fullName, phone, birthDate) => {
  return safeQuery(async () => {
    if (!fullName || !phone || !birthDate) {
      return { data: [], error: null };
    }

    const { data, error } = await supabase.rpc('match_patient_for_new_registration', {
      p_full_name: fullName,
      p_phone: phone,
      p_birth_date: birthDate,
      p_clinic_id: PUBLIC_CLINIC_ID
    });

    if (error) return { error };

    return { data: data || [], error: null };
  }, 'matchPatientForNewRegistration', { retry: false });
};

// Public-safe (no login required) — used by Smart Booking's "Pasien Lama" flow
// to recommend therapists who have treated this patient before.
export const getPatientTherapistHistory = async (patientId) => {
  return safeQuery(async () => {
    if (!patientId) return { data: [], error: null };

    const { data, error } = await supabase.rpc('get_patient_therapist_history_public', {
      p_patient_id: patientId,
      p_clinic_id: PUBLIC_CLINIC_ID
    });

    if (error) return { error };

    const byTherapist = new Map();
    (data || []).forEach(row => {
      if (!row.therapist_id) return;
      const existing = byTherapist.get(row.therapist_id);
      if (existing) {
        existing.count += 1;
      } else {
        byTherapist.set(row.therapist_id, {
          id: row.therapist_id,
          name: row.therapist_name,
          lastAppointmentDate: row.appointment_date,
          count: 1
        });
      }
    });

    return { data: Array.from(byTherapist.values()), error: null };
  }, 'getPatientTherapistHistory', { retry: false });
};

export const getUser = async (id) => {
  return safeQuery(async () => {
    if (id) {
        const { data, error } = await supabase.from('users').select('*').eq('id', id).single();
        if (error) return { error };
        return { data, error: null };
    }
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) return { error };
    return { data: user, error: null };
  }, 'getUser', { retry: true });
};

export const getClinicLogo = async () => {
  return safeQuery(async () => {
    const { data, error } = await supabase.from('clinic_images').select('image_url, file_name').eq('image_type', 'logo').limit(1).single();
    if (error && error.code !== 'PGRST116') return { error };
    return { data: data ? { file_url: data.image_url } : null, error: null };
  }, 'getClinicLogo', { retry: true });
};

export const createOnlinePatient = async (patientData, clinicIdOverride = null) => {
  return safeQuery(async () => {
    // clinic_id wajib (RLS menolak baris tanpa klinik). Tanpa .select(): pengunjung anonim tidak
    // punya izin baca, sehingga RETURNING akan ditolak RLS walau insert-nya sendiri diizinkan.
    const clinic_id = patientData?.clinic_id || clinicIdOverride || PUBLIC_CLINIC_ID;
    const { error } = await supabase.from('patients_booking_online').insert([{ ...patientData, clinic_id }]);
    return { data: null, error };
  }, 'createOnlinePatient');
};

// ============================================
// OPTIONS & CONFIG
// ============================================

export const getWhatsAppScheduleConfig = async () => { return { data: [] } };
export const getWhatsAppTemplates = async () => { return { data: [] } };
export const createWhatsAppScheduleLog = async () => { return { data: null } };
export const getServiceOptions = async (term) => {
    return getOperationalOptionsByCategory('service', term);
};
export async function getOperationalOptionsByCategory(category, searchTerm = '') {
  return safeQuery(async () => {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;
      const userRow = { clinic_id: await getCachedClinicId(userId) };

      let query = supabase
        .from('operational_options')
        .select('id, label, category, parent_id, discount_value_type, discount_value, is_referral_reward, session_count')
        .eq('category', category)
        .eq('clinic_id', userRow?.clinic_id)
        .eq('is_active', true);

      if (searchTerm) {
        query = query.ilike('label', `%${searchTerm}%`);
      }

      const { data, error } = await query;

      if (error) return { error };

      return {
        data: (data || []).map(i => ({
          id: i.id,
          value: i.id,
          label: i.label,
          parent_id: i.parent_id || null,
          discount_value_type: i.discount_value_type,
          discount_value: i.discount_value,
          is_referral_reward: !!i.is_referral_reward,
          session_count: Number(i.session_count) || 0
        })),
        error: null
      };

    } catch (err) {
      console.error("NETWORK ERROR:", err);
      return { data: [], error: null };
    }
  }, `getOperationalOptionsByCategory:${category}`, { retry: true });
}
// Frekuensi pemakaian diagnosa dari rekap harian terbaru klinik (di-cache 10 menit),
// dipakai untuk mengurutkan pilihan diagnosa dari yang paling sering dipakai.
let diagnosisUsageCache = { clinicId: null, at: 0, ids: {}, labels: {} };
const DIAGNOSIS_USAGE_TTL_MS = 10 * 60 * 1000;
const DIAGNOSIS_USAGE_PAGE = 1000;

const getDiagnosisUsage = async () => {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const clinicId = await getCachedClinicId(userId);
    if (!clinicId) return { ids: {}, labels: {} };

    if (diagnosisUsageCache.clinicId === clinicId && Date.now() - diagnosisUsageCache.at < DIAGNOSIS_USAGE_TTL_MS) {
      return diagnosisUsageCache;
    }

    const pages = await Promise.all([0, 1].map(page =>
      supabase
        .from('daily_recaps')
        .select('diagnosis')
        .eq('clinic_id', clinicId)
        .order('created_at', { ascending: false })
        .range(page * DIAGNOSIS_USAGE_PAGE, (page + 1) * DIAGNOSIS_USAGE_PAGE - 1)
    ));

    const ids = {};
    const labels = {};
    pages.forEach(({ data }) => {
      (data || []).forEach(row => {
        (Array.isArray(row.diagnosis) ? row.diagnosis : []).forEach(v => {
          if (typeof v !== 'string' || !v.trim()) return;
          ids[v] = (ids[v] || 0) + 1;
          const key = v.trim().toLowerCase();
          labels[key] = (labels[key] || 0) + 1;
        });
      });
    });

    diagnosisUsageCache = { clinicId, at: Date.now(), ids, labels };
    return diagnosisUsageCache;
  } catch (err) {
    console.error('getDiagnosisUsage error:', err);
    return { ids: {}, labels: {} };
  }
};

// Pilihan diagnosa selalu dimuat lengkap (bukan difilter server) agar pencarian
// fuzzy di sisi klien bisa menangani salah ketik; tiap opsi membawa `usage`.
export const getDiagnosisOptions = async () => {
  const [result, usage] = await Promise.all([
    getOperationalOptionsByCategory('diagnosa'),
    getDiagnosisUsage(),
  ]);
  if (!result || result.error || !Array.isArray(result.data)) return result;
  return {
    ...result,
    data: result.data.map(o => ({
      ...o,
      diganti: DIAGNOSA_DIGANTI[kunciDiagnosa(o.label)],
      usage: (usage.ids[o.id] || 0) + (usage.labels[String(o.label || '').trim().toLowerCase()] || 0),
    })),
  };
};
// Template Subjective (SOAP) untuk diagnosa yang dipilih. Hanya diagnosa dari
// daftar klinik (berupa UUID) yang punya template; diagnosa ketikan bebas tidak.
export const getDiagnosisSubjectiveTemplates = async (ids = []) => {
  const validIds = ids.filter(isValidUUID);
  if (validIds.length === 0) return { data: [], error: null };
  const { data, error } = await supabase
    .from('operational_options')
    .select('id, label, subjective_template, objective_template, assessment_template')
    .in('id', validIds)
    .or('subjective_template.not.is.null,objective_template.not.is.null,assessment_template.not.is.null');
  if (error) return { data: [], error };
  return { data: data || [], error: null };
};
// Template edukasi pasien untuk diagnosa terpilih (tabel diagnosis_education + education_lists).
// Hasil: { kunci: { name, advice, what, cause, recovery, do: [], avoid: [], red: [] } }
export const getEducationForDiagnoses = async (labels = []) => {
  const keys = [...new Set(labels.map((l) => String(l).trim().toLowerCase()).filter(Boolean))];
  if (keys.length === 0) return { data: {}, error: null };
  const { data: rows, error } = await supabase
    .from('diagnosis_education')
    .select('diagnosis_key, display_name, what, cause, recovery, advice, do_list, avoid_list, red_list')
    .in('diagnosis_key', keys);
  if (error) return { data: {}, error };
  const ids = [...new Set((rows || []).flatMap((r) => [r.do_list, r.avoid_list, r.red_list]).filter(Boolean))];
  let lists = {};
  if (ids.length) {
    const { data: listRows, error: listError } = await supabase.from('education_lists').select('id, items').in('id', ids);
    if (listError) return { data: {}, error: listError };
    lists = Object.fromEntries((listRows || []).map((l) => [l.id, l.items]));
  }
  return {
    data: Object.fromEntries((rows || []).map((r) => [r.diagnosis_key, {
      name: r.display_name,
      advice: r.advice,
      what: r.what,
      cause: r.cause,
      recovery: r.recovery,
      do: lists[r.do_list] || [],
      avoid: lists[r.avoid_list] || [],
      red: lists[r.red_list] || [],
    }])),
    error: null,
  };
};
// Penjelasan kasus (definisi, penyebab, faktor risiko) per diagnosa dari tabel diagnosis_case_explanation.
// Hanya baris yang sudah direview terapis (status = 'reviewed') yang dikembalikan, supaya draft
// yang belum diverifikasi tidak sampai ke pasien.
// Hasil: { kunci: { overview, mechanism, causes: [], risks: [], refs: [{pmid,title,journal,year}] } }
export const getCaseExplanationForDiagnoses = async (labels = []) => {
  const keys = [...new Set(labels.map((l) => String(l).trim().toLowerCase()).filter(Boolean))];
  if (keys.length === 0) return { data: {}, error: null };
  const { data: rows, error } = await supabase
    .from('diagnosis_case_explanation')
    .select('diagnosis_key, overview, mechanism, causes, risk_factors, references_json')
    .eq('status', 'reviewed')
    .in('diagnosis_key', keys);
  if (error) return { data: {}, error };
  return {
    data: Object.fromEntries((rows || []).map((r) => [r.diagnosis_key, {
      overview: r.overview,
      mechanism: r.mechanism,
      causes: r.causes || [],
      risks: r.risk_factors || [],
      refs: Array.isArray(r.references_json) ? r.references_json : [],
    }])),
    error: null,
  };
};
// Halaman review owner: semua penjelasan kasus + nama/layanan diagnosa.
export const getCaseExplanationsForReview = async () => {
  const [{ data: rows, error }, { data: edu, error: eduError }] = await Promise.all([
    supabase.from('diagnosis_case_explanation').select('*').order('diagnosis_key'),
    supabase.from('diagnosis_education').select('diagnosis_key, display_name, service'),
  ]);
  if (error || eduError) return { data: [], error: error || eduError };
  const meta = Object.fromEntries((edu || []).map((e) => [e.diagnosis_key, e]));
  return {
    data: (rows || []).map((r) => ({
      ...r,
      display_name: meta[r.diagnosis_key]?.display_name || r.diagnosis_key,
      service: meta[r.diagnosis_key]?.service || 'Lainnya',
    })),
    error: null,
  };
};
export const updateCaseExplanation = async (diagnosisKey, patch) => {
  const { data, error } = await supabase
    .from('diagnosis_case_explanation')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('diagnosis_key', diagnosisKey)
    .select()
    .maybeSingle();
  return { data, error };
};
// Pilihan checklist Plan: { epa: [nama], manual: [nama] } dari tabel plan_options.
export const getPlanOptions = async () => {
  const { data, error } = await supabase.from('plan_options').select('category, name, sort_order').order('sort_order', { ascending: true });
  if (error) return { data: { epa: [], manual: [] }, error };
  const pick = (cat) => (data || []).filter((r) => r.category === cat).map((r) => r.name);
  return { data: { epa: pick('epa'), manual: pick('manual') }, error: null };
};
// Daftar exercise Plan SOAP untuk diagnosa terpilih (tabel diagnosis_exercise_plans + plan_exercises).
// Hasil: { byDiagnosis: { kunci: { n, f: [[id fase1],[id fase2],[id fase3],[id fase4]], c } }, exercises: { id: { n, g, h, d, p, c, t, fr } } } (fr = jadwal bawaan, null = setiap hari 1x)
export const getPlanForDiagnoses = async (labels = []) => {
  const keys = [...new Set(labels.map((l) => String(l).trim().toLowerCase()).filter(Boolean))];
  if (keys.length === 0) return { data: { byDiagnosis: {}, exercises: {} }, error: null };
  const { data: plans, error } = await supabase
    .from('diagnosis_exercise_plans')
    .select('diagnosis_key, display_name, phase1, phase2, phase3, phase4, caution')
    .in('diagnosis_key', keys);
  if (error) return { data: { byDiagnosis: {}, exercises: {} }, error };
  const byDiagnosis = Object.fromEntries((plans || []).map((p) => [p.diagnosis_key, { n: p.display_name, f: [p.phase1, p.phase2, p.phase3, p.phase4 || []], c: p.caution }]));
  const ids = [...new Set((plans || []).flatMap((p) => [...p.phase1, ...p.phase2, ...p.phase3, ...(p.phase4 || [])]))];
  let exercises = {};
  if (ids.length) {
    const { data: rows, error: exError } = await supabase
      .from('plan_exercises')
      .select('id, name, grp, how_to, dose, progression, caution, exercise_type, default_freq')
      .in('id', ids);
    if (exError) return { data: { byDiagnosis, exercises }, error: exError };
    exercises = Object.fromEntries((rows || []).map((r) => [r.id, { n: r.name, g: r.grp, h: r.how_to, d: r.dose, p: r.progression, c: r.caution, t: r.exercise_type, fr: r.default_freq }]));
  }
  return { data: { byDiagnosis, exercises }, error: null };
};
// Cari exercise di seluruh katalog (nama atau kelompok), untuk menambah latihan di luar daftar diagnosa.
export const searchPlanExercises = async (query = '') => {
  const q = sanitizeSearchTerm(query);
  if (!q) return { data: {}, error: null };
  const { data: rows, error } = await supabase
    .from('plan_exercises')
    .select('id, name, grp, how_to, dose, progression, caution, exercise_type, default_freq')
    .or(`name.ilike.%${q}%,grp.ilike.%${q}%`)
    .order('name', { ascending: true })
    .limit(20);
  if (error) return { data: {}, error };
  return { data: Object.fromEntries((rows || []).map((r) => [r.id, { n: r.name, g: r.grp, h: r.how_to, d: r.dose, p: r.progression, c: r.caution, t: r.exercise_type, fr: r.default_freq }])), error: null };
};
// Exercise yang melatih satu otot (utama atau pendukung), dari kolom muscles_primary / muscles_secondary.
// Hasil: { id: { n, g, h, d, p, c, mp, ms } }. Bila kolom belum ada (migrasi belum jalan) hasilnya kosong + error.
export const getPlanExercisesByMuscle = async (muscle) => {
  if (!muscle) return { data: {}, error: null };
  const cols = 'id, name, grp, how_to, dose, progression, caution, exercise_type, default_freq, muscles_primary, muscles_secondary';
  const [pri, sec] = await Promise.all([
    supabase.from('plan_exercises').select(cols).contains('muscles_primary', [muscle]).order('name', { ascending: true }).limit(60),
    supabase.from('plan_exercises').select(cols).contains('muscles_secondary', [muscle]).order('name', { ascending: true }).limit(60),
  ]);
  const error = pri.error || sec.error;
  if (error) return { data: {}, error };
  const rows = [...(pri.data || []), ...(sec.data || [])];
  return {
    data: Object.fromEntries(rows.map((r) => [r.id, { n: r.name, g: r.grp, h: r.how_to, d: r.dose, p: r.progression, c: r.caution, t: r.exercise_type, fr: r.default_freq, mp: r.muscles_primary || [], ms: r.muscles_secondary || [] }])),
    error: null,
  };
};
// Data latihan untuk program otomatis: nama, jenis, otot, tangga dosis. Bila kolom baru belum ada, jatuh ke kolom dasar.
export const getPlanExerciseProgramInfo = async (ids = []) => {
  if (!ids.length) return { data: {}, error: null };
  const full = await supabase.from('plan_exercises')
    .select('id, name, grp, dose, progression, muscles_primary, muscles_secondary, progression_ladder').in('id', ids);
  const res = full.error ? await supabase.from('plan_exercises').select('id, name, grp, dose, progression').in('id', ids) : full;
  if (res.error) return { data: {}, error: res.error };
  return {
    data: Object.fromEntries((res.data || []).map((r) => [r.id, {
      n: r.name, g: r.grp, d: r.dose, progression: r.progression,
      mp: r.muscles_primary || [], ms: r.muscles_secondary || [], ladder: r.progression_ladder || null,
    }])),
    error: null,
  };
};
// Jumlah latihan per otot -> { otot: jumlah }. Kosong bila fungsi/kolom belum ada (migrasi belum jalan).
export const getPlanMuscleCounts = async () => {
  const { data, error } = await supabase.rpc('plan_exercise_muscle_counts');
  if (error) return { data: {}, error };
  return { data: Object.fromEntries((data || []).map((r) => [r.muscle, Number(r.n)])), error: null };
};
// Ambil exercise berdasarkan id (untuk latihan tambahan yang tersimpan di rekam medis).
export const getPlanExercisesByIds = async (ids = []) => {
  if (!ids.length) return { data: {}, error: null };
  const { data: rows, error } = await supabase
    .from('plan_exercises')
    .select('id, name, grp, how_to, dose, progression, caution, exercise_type, default_freq')
    .in('id', ids);
  if (error) return { data: {}, error };
  return { data: Object.fromEntries((rows || []).map((r) => [r.id, { n: r.name, g: r.grp, h: r.how_to, d: r.dose, p: r.progression, c: r.caution, t: r.exercise_type, fr: r.default_freq }])), error: null };
};
// Judul resmi kode ICF (WHO) dari tabel icf_codes -> { kode: judul }.
export const getIcfTitles = async (codes = []) => {
  const list = [...new Set(codes)].filter(Boolean);
  if (list.length === 0) return { data: {}, error: null };
  const { data, error } = await supabase.from('icf_codes').select('code, title').in('code', list);
  if (error) return { data: {}, error };
  return { data: Object.fromEntries((data || []).map((r) => [r.code, r.title])), error: null };
};
// Variabel kustom template Subjective (dikelola owner di Setup).
export const getSubjectiveVariables = async () => {
  const { data, error } = await supabase
    .from('subjective_variables')
    .select('id, key, label, kind, options, multi')
    .order('label', { ascending: true });
  if (error) return { data: [], error };
  return { data: data || [], error: null };
};

export const saveSubjectiveVariable = async (variable) => {
  const payload = {
    key: variable.key,
    label: variable.label,
    kind: variable.kind,
    options: variable.kind === 'choice' ? variable.options : [],
    multi: variable.multi !== false,
  };
  const query = variable.id
    ? supabase.from('subjective_variables').update(payload).eq('id', variable.id)
    : supabase.from('subjective_variables').insert(payload);
  const { data, error } = await query.select().single();
  return { data, error };
};

export const deleteSubjectiveVariable = async (id) => {
  const { error } = await supabase.from('subjective_variables').delete().eq('id', id);
  return { error };
};

// Simpan teks template Subjective sebuah diagnosa (null = hapus template).
export const updateDiagnosisSubjectiveTemplate = async (id, template, field = 'subjective_template') => {
  const column = ['objective_template', 'assessment_template'].includes(field) ? field : 'subjective_template';
  const { error } = await supabase
    .from('operational_options')
    .update({ [column]: template && template.trim() ? template : null })
    .eq('id', id);
  return { error };
};

// Jumlah pemakaian tiap diagnosa oleh satu terapis (dari rekap harian miliknya).
// Hasil: { nilaiDiagnosa: jumlah } — nilai bisa berupa id operational_options
// atau label teks bebas, pemetaan ke diagnosa dilakukan pemanggil.
export const getTherapistDiagnosisUsage = async (therapistId) => {
  if (!therapistId) return { data: {}, error: null };
  const PAGE = 1000;
  const MAX_PAGES = 5;
  const counts = {};
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { data, error } = await supabase
      .from('daily_recaps')
      .select('diagnosis')
      .eq('therapist_id', therapistId)
      .order('recap_date', { ascending: false })
      .range(page * PAGE, (page + 1) * PAGE - 1);
    if (error) return { data: counts, error };
    (data || []).forEach((row) => {
      let list = row.diagnosis;
      if (typeof list === 'string') {
        try { list = JSON.parse(list); } catch { list = [list]; }
      }
      if (!Array.isArray(list)) list = list ? [list] : [];
      new Set(list.flat().filter((v) => typeof v === 'string' && v.trim())).forEach((v) => {
        counts[v] = (counts[v] || 0) + 1;
      });
    });
    if (!data || data.length < PAGE) break;
  }
  return { data: counts, error: null };
};

// ── Pengajuan perubahan template SOAP oleh terapis (disetujui owner) ──
const REQUEST_COLUMNS = 'id, diagnosis_id, field, proposed_template, previous_template, status, requested_by, requested_by_name, review_note, created_at, reviewed_at';

// Pengajuan milik terapis yang login (semua status) atau, untuk owner,
// seluruh pengajuan klinik. RLS yang membatasi barisnya.
export const getSoapTemplateRequests = async ({ status } = {}) => {
  let query = supabase
    .from('soap_template_change_requests')
    .select(REQUEST_COLUMNS)
    .order('created_at', { ascending: false });
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) return { data: [], error };
  return { data: data || [], error: null };
};

// Terapis mengajukan template baru. Jika sudah ada pengajuan pending untuk
// diagnosa+bagian yang sama, isinya diperbarui (bukan dobel).
export const submitSoapTemplateRequest = async ({ diagnosisId, field, proposed, previous, requesterName }) => {
  const column = field === 'objective_template' ? 'objective_template' : 'subjective_template';
  const { data: { user } } = await supabase.auth.getUser();
  const { data: existing, error: findError } = await supabase
    .from('soap_template_change_requests')
    .select('id')
    .eq('requested_by', user?.id)
    .eq('diagnosis_id', diagnosisId)
    .eq('field', column)
    .eq('status', 'pending')
    .maybeSingle();
  if (findError) return { error: findError };
  const proposedValue = proposed && proposed.trim() ? proposed : null;
  if (existing) {
    const { error } = await supabase
      .from('soap_template_change_requests')
      .update({ proposed_template: proposedValue, requested_by_name: requesterName || null })
      .eq('id', existing.id);
    return { error };
  }
  const { error } = await supabase.from('soap_template_change_requests').insert({
    diagnosis_id: diagnosisId,
    field: column,
    proposed_template: proposedValue,
    previous_template: previous && previous.trim() ? previous : null,
    requested_by_name: requesterName || null,
  });
  return { error };
};

export const cancelSoapTemplateRequest = async (id) => {
  const { error } = await supabase.from('soap_template_change_requests').delete().eq('id', id).eq('status', 'pending');
  return { error };
};

export const reviewSoapTemplateRequest = async (id, approve, note = null) => {
  const { error } = await supabase.rpc('review_soap_template_request', {
    p_request_id: id, p_approve: approve, p_note: note,
  });
  return { error };
};

// ── Pengajuan izin terapis (disetujui owner / terapis kepala) ──
const LEAVE_REQUEST_COLUMNS = 'id, therapist_id, therapist_name, leave_date, is_partial, start_time, end_time, leave_type, notes, replacement_shifts, status, requested_by, reviewed_by_name, review_note, reviewed_at, created_at, proof_path, revoked_at, revoked_by_name, revoke_note, physiotherapists(work_shift_name, work_start_time, work_end_time)';

// RLS yang membatasi baris: terapis hanya melihat miliknya, owner / terapis kepala
// melihat seluruh pengajuan klinik.
export const getLeaveRequests = async ({ status } = {}) => {
  let query = supabase
    .from('therapist_leave_requests')
    .select(LEAVE_REQUEST_COLUMNS)
    .order('leave_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) return { data: [], error };
  return { data: data || [], error: null };
};

export const submitLeaveRequest = async ({ therapistId, therapistName, leaveDate, isPartial, startTime, endTime, leaveType, notes, replacementShifts, proofPath }) => {
  if (leaveType === 'annual') {
    const { data: balance } = await getTherapistAnnualLeaveBalance(therapistId, leaveDate);
    if (balance?.isFirstYear) {
      return { error: { message: 'Terapis di tahun pertama bergabung belum mendapat jatah cuti tahunan.' } };
    }
  }
  const { error } = await supabase.from('therapist_leave_requests').insert({
    therapist_id: therapistId,
    therapist_name: therapistName || null,
    leave_date: leaveDate,
    is_partial: !!isPartial,
    start_time: isPartial ? startTime : null,
    end_time: isPartial ? endTime : null,
    leave_type: leaveType || 'personal',
    notes: notes && notes.trim() ? notes.trim() : null,
    replacement_shifts: replacementShifts,
    proof_path: proofPath || null,
  });
  return { error };
};

export const cancelLeaveRequest = async (id) => {
  const { error } = await supabase.from('therapist_leave_requests').delete().eq('id', id).eq('status', 'pending');
  return { error };
};

export const reviewLeaveRequest = async (id, approve, note = null) => {
  const { error } = await supabase.rpc('review_therapist_leave_request', {
    p_request_id: id, p_approve: approve, p_note: note,
  });
  return { error };
};

// Batalkan izin yang sudah disetujui: libur dan jadwal masuk pengganti dikembalikan.
// data = jumlah booking aktif yang masih ada di tanggal pengganti.
export const revokeLeaveRequest = async (id, note = null) => {
  const { data, error } = await supabase.rpc('revoke_therapist_leave_request', {
    p_request_id: id, p_note: note,
  });
  return { data: data ?? 0, error };
};

// Libur mingguan (Senin / Selasa) yang tercatat setelah satu hari Minggu; dipakai untuk memeriksa
// apakah libur kembali setelah izin Minggu dibatalkan. data = daftar tanggal 'yyyy-MM-dd'.
export const getWeeklyOffAfterSunday = async (therapistId, sundayDate) => {
  const from = new Date(`${sundayDate}T00:00:00`);
  const fmt = (offset) => {
    const d = new Date(from);
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const { data, error } = await supabase
    .from('therapist_time_off')
    .select('start_date')
    .eq('therapist_id', therapistId)
    .eq('leave_type', 'weekly_off')
    .is('start_time', null)
    .gte('start_date', fmt(1))
    .lte('start_date', fmt(2))
    .order('start_date');
  return { data: (data || []).map((r) => r.start_date), error };
};

// ── Tukar shift terapis (tanggal yang sama; disetujui owner / terapis kepala) ──
const SHIFT_SWAP_COLUMNS = 'id, therapist_id, therapist_name, swap_date, from_shift_name, from_start_time, from_end_time, to_shift_name, to_start_time, to_end_time, notes, status, requested_by, reviewed_by_name, review_note, reviewed_at, created_at, revoked_at, revoked_by_name, revoke_note';

export const getShiftSwapRequests = async ({ status } = {}) => {
  let query = supabase
    .from('therapist_shift_swap_requests')
    .select(SHIFT_SWAP_COLUMNS)
    .order('swap_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (status) query = query.eq('status', status);
  const { data, error } = await query;
  if (error) return { data: [], error };
  return { data: data || [], error: null };
};

export const submitShiftSwapRequest = async ({ therapistId, therapistName, swapDate, from, to, notes }) => {
  const { error } = await supabase.from('therapist_shift_swap_requests').insert({
    therapist_id: therapistId,
    therapist_name: therapistName || null,
    swap_date: swapDate,
    from_shift_name: from?.name || null,
    from_start_time: from?.start || null,
    from_end_time: from?.end || null,
    to_shift_name: to.name || null,
    to_start_time: to.start,
    to_end_time: to.end,
    notes: notes && notes.trim() ? notes.trim() : null,
  });
  return { error };
};

export const cancelShiftSwapRequest = async (id) => {
  const { error } = await supabase.from('therapist_shift_swap_requests').delete().eq('id', id).eq('status', 'pending');
  return { error };
};

export const reviewShiftSwapRequest = async (id, approve, note = null) => {
  const { error } = await supabase.rpc('review_therapist_shift_swap_request', {
    p_request_id: id, p_approve: approve, p_note: note,
  });
  return { error };
};

// ── Tukar jadwal hari Minggu (A -> B wajib acc -> owner acc) ──
const SUNDAY_SWAP_COLUMNS = 'id, therapist_id, therapist_name, substitute_id, substitute_name, substitute_user_id, swap_date, start_time, end_time, notes, status, rejected_by, requested_by, substitute_responded_at, substitute_note, reviewed_by_name, review_note, reviewed_at, created_at, revoked_at, revoked_by_name, revoke_note';

export const getSundaySwapRequests = async () => {
  const { data, error } = await supabase
    .from('therapist_sunday_swap_requests')
    .select(SUNDAY_SWAP_COLUMNS)
    .order('swap_date', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) return { data: [], error };
  return { data: data || [], error: null };
};

// Batalkan tukar shift / tukar Minggu yang sudah disetujui (owner).
export const revokeShiftSwapRequest = async (id, note = null) => {
  const { error } = await supabase.rpc('revoke_therapist_shift_swap_request', { p_request_id: id, p_note: note });
  return { error };
};

// data = jumlah booking aktif yang masih ada di jam masuk pengganti.
export const revokeSundaySwapRequest = async (id, note = null) => {
  const { data, error } = await supabase.rpc('revoke_sunday_swap_request', { p_request_id: id, p_note: note });
  return { data: data ?? 0, error };
};

export const getSundaySwapCandidates = async (date) => {
  const { data, error } = await supabase.rpc('sunday_swap_candidates', { p_date: date });
  return { data: data || [], error };
};

export const createSundaySwapRequest = async ({ substituteId, date, notes }) => {
  const { error } = await supabase.rpc('create_sunday_swap_request', {
    p_substitute_id: substituteId, p_date: date, p_notes: notes && notes.trim() ? notes.trim() : null,
  });
  return { error };
};

export const respondSundaySwapRequest = async (id, accept, note = null) => {
  const { error } = await supabase.rpc('respond_sunday_swap_request', {
    p_request_id: id, p_accept: accept, p_note: note,
  });
  return { error };
};

export const reviewSundaySwapRequest = async (id, approve, note = null) => {
  const { error } = await supabase.rpc('review_sunday_swap_request', {
    p_request_id: id, p_approve: approve, p_note: note,
  });
  return { error };
};

export const cancelSundaySwapRequest = async (id) => {
  const { error } = await supabase.from('therapist_sunday_swap_requests').delete().eq('id', id);
  return { error };
};

// Jumlah booking aktif terapis di tanggal itu yang berada di luar jam shift tujuan (> 0 = tukar shift diblokir).
export const getShiftSwapBookingConflicts = async (therapistId, date, start, end) => {
  const { data, error } = await supabase.rpc('shift_swap_booking_conflicts', {
    p_therapist_id: therapistId, p_date: date, p_start: start, p_end: end,
  });
  return { count: typeof data === 'number' ? data : 0, error };
};

// Shift yang dipakai terapis di klinik ini (untuk pilihan tukar shift).
export const getClinicWorkShifts = async (clinicId) => {
  const { data, error } = await supabase
    .from('physiotherapists')
    .select('work_shift_name, work_start_time, work_end_time')
    .eq('clinic_id', clinicId)
    .not('work_start_time', 'is', null);
  return { data: data || [], error };
};

export const getPatientTypeOptions = async (term) => getOperationalOptionsByCategory('patient_type', term);
export const getPackageOptions = async (term) => getOperationalOptionsByCategory('tipe_paket', term);
export const getPaymentMethodOptions = async (term) => getOperationalOptionsByCategory('payment_method', term);
export const getDiscountTypeOptions = async (term) => getOperationalOptionsByCategory('discount_type', term);

export const getAllRecapOptions = async () => {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData?.session?.user?.id;
  const userRow = { clinic_id: await getCachedClinicId(userId) };

  const { data, error } = await supabase
    .from('operational_options')
    .select('id, label, parent_id')
    .eq('clinic_id', userRow?.clinic_id)
    .eq('is_active', true);

  return { data, error };
};

// ============================================
// PACKAGES & RECAPS
// ============================================

export const getPatientActivePackage = async (patientId) => {
  return safeQuery(async () => {

    const { data, error } = await supabase
      .from('package_tracking')
      .select('*')
      .eq('patient_id', patientId)
      .in('status', ['aktif', 'diperpanjang'])
      .gt('sessions_remaining', 0)
      .order('start_date', { ascending: false }) // 🔥 FIX DI SINI
      .limit(1)
      .maybeSingle();

    if (error) return { error };

    return { data: data || null, error: null };

  }, 'getPatientActivePackage', { retry: true });
};
export const getPatientLatestPackage = async (patientId) => {
  return safeQuery(async () => {

    const { data, error } = await supabase
      .from('package_tracking')
      .select('*')
      .eq('patient_id', patientId)
      .order('start_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) return { error };

    return { data: data || null, error: null };

  }, 'getPatientLatestPackage', { retry: true });
};
export const getActivePackage = async (patientId) => {
    return getPatientActivePackage(patientId);
};

export const extendPackage = async (id, days) => {
  return safeQuery(async () => {

    // 1️⃣ Ambil data package dulu
    const { data: pkg, error: errPkg } = await supabase
      .from('package_tracking')
      .select('end_date, extended_until')
      .eq('id', id)
      .single();

    if (errPkg) throw errPkg;

    // 2️⃣ Tentukan base date (kalau sudah pernah extend pakai extended_until)
    const today = new Date();

const baseDate = pkg.extended_until
  ? new Date(pkg.extended_until)
  : new Date(pkg.end_date);

// 🔥 kalau sudah expired → pakai hari ini
if (baseDate < today) {
  baseDate.setTime(today.getTime());
}

    const newDate = new Date(baseDate);
    newDate.setDate(newDate.getDate() + days);

    // 3️⃣ Update
    const { data, error } = await supabase
      .from('package_tracking')
      .update({
        end_date: newDate.toISOString(),
        extended_until: newDate.toISOString(),
        status: 'aktif', // 🔥 WAJIB aktif lagi
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    return { data };

  }, 'extendPackage');
};

// Simpan rincian split pembayaran (mis. QRIS 200rb + Cash 50rb) untuk satu
// recap. Mengganti seluruh baris lama recap tsb dengan `splits` yang baru.
// `splits` diabaikan jika kosong/tidak berupa array (mis. recap dgn 1 metode
// pembayaran biasa, tidak perlu baris di tabel anak ini).
const saveDailyRecapPaymentSplits = async (recapId, splits) => {
  const { error: deleteError } = await supabase
    .from('daily_recap_payment_splits')
    .delete()
    .eq('recap_id', recapId);

  if (deleteError) throw deleteError;

  const rows = (Array.isArray(splits) ? splits : [])
    .filter(s => s && s.payment_method && parseFloat(s.amount) > 0)
    .map(s => ({
      recap_id: recapId,
      payment_method: s.payment_method,
      amount: parseFloat(s.amount),
      proof_path: s.proof_path || null
    }));

  if (rows.length === 0) return;

  const { error: insertError } = await supabase
    .from('daily_recap_payment_splits')
    .insert(rows);

  if (insertError) throw insertError;
};

// --- Referral reward codes ---
// Validasi kode reward untuk pasien tertentu (RPC memberi alasan jika tidak bisa dipakai).
export const lookupReferralReward = async (code, patientId, recapId = null) => {
  const { data, error } = await supabase.rpc('lookup_referral_reward', {
    p_code: code,
    p_patient_id: patientId,
    p_recap_id: recapId
  });
  if (error) return { data: null, error };
  return { data, error: null };
};

// Reward aktif (belum dipakai & belum kedaluwarsa) milik pasien, untuk petunjuk di form rekap.
export const getActiveReferralRewards = async (patientId) => {
  if (!patientId) return { data: [], error: null };
  const today = new Date().toLocaleDateString('en-CA', { timeZone: getClinicTimezone() });
  const { data, error } = await supabase
    .from('referral_rewards')
    .select('id, code, expires_at, discount_value_type, discount_value, discount_label, referred:patients!referral_rewards_referred_patient_id_fkey(full_name)')
    .eq('referrer_patient_id', patientId)
    .eq('status', 'active')
    .gte('expires_at', today)
    .order('expires_at');
  return { data: (data || []).map(r => ({ ...r, referred_name: r.referred?.full_name || null })), error };
};

// Diskon ultah (Kaffah): status kelayakan + nilai diskon untuk tanggal rekap tertentu.
// ownerId = pemilik voucher (pasien yang berulang tahun); kosong = pasien itu sendiri.
export const getBirthdayRewardStatus = async (patientId, recapIsoDate, recapId = null, ownerId = null) => {
  if (!patientId || !recapIsoDate) return { data: null, error: null };
  const { data, error } = await supabase.rpc('birthday_reward_status', {
    p_patient_id: patientId,
    p_recap_date: recapIsoDate,
    p_recap_id: recapId,
    p_owner_id: ownerId
  });
  return { data: error ? null : data, error };
};

// Cari pasien untuk memilih pemilik voucher ultah yang dipakai pasien lain.
export const searchBirthdayVoucherOwners = async (term) => {
  const q = String(term || '').trim();
  if (q.length < 2) return { data: [], error: null };
  const { data, error } = await supabase
    .from('patients')
    .select('id, full_name, medical_record_number')
    .ilike('full_name', `%${q}%`)
    .not('birth_date', 'is', null)
    .order('full_name')
    .limit(15);
  return {
    data: (data || []).map(p => ({ value: p.id, label: `${p.full_name}${p.medical_record_number ? ` (${p.medical_record_number})` : ''}` })),
    error
  };
};

// Referral welcome reward (Kaffah): pasien yang direkomendasikan, 1x pakai.
export const getWelcomeRewardStatus = async (patientId, recapId = null) => {
  if (!patientId) return { data: null, error: null };
  const { data, error } = await supabase.rpc('welcome_reward_status', {
    p_patient_id: patientId,
    p_recap_id: recapId
  });
  return { data: error ? null : data, error };
};

export const getReferralRewardById = async (id) => {
  if (!id) return { data: null, error: null };
  const { data, error } = await supabase
    .from('referral_rewards')
    .select('id, code, expires_at, discount_value_type, discount_value, discount_label, status, referred:patients!referral_rewards_referred_patient_id_fkey(full_name)')
    .eq('id', id)
    .maybeSingle();
  return { data: data ? { ...data, referred_name: data.referred?.full_name || null } : data, error };
};

export const createDailyRecap = async (payload) => {
  return safeQuery(async () => {
    const paymentSplits = payload.payment_splits;
    const cleanedPayload = cleanDailyRecapPayload(payload);

    if (cleanedPayload.package_type && typeof cleanedPayload.package_type !== 'string') {
      cleanedPayload.package_type = String(cleanedPayload.package_type);
    }

    const { data, error } = await supabase.rpc(
      'create_daily_recap_with_package',
      { p_payload: cleanedPayload }
    );

    if (error) return { error };

    if (!data || !data.recap_id) {
        return { error: { message: "Gagal membuat recap: ID tidak dikembalikan oleh server." } };
    }

    if (Array.isArray(paymentSplits) && paymentSplits.length > 0) {
      await saveDailyRecapPaymentSplits(data.recap_id, paymentSplits);
    }

    // RPC pembuatan recap tidak dijamin menyimpan kolom tips_amount, jadi
    // disimpan lewat update terpisah.
    if (Number(payload.tips_amount) > 0) {
      const { error: tipsError } = await supabase
        .from('daily_recaps')
        .update({ tips_amount: Number(payload.tips_amount) })
        .eq('id', data.recap_id);
      if (tipsError) return { error: tipsError };
    }

    // Bukti pembayaran (debit/transfer) juga lewat update terpisah.
    if (payload.payment_proof_path) {
      const { error: proofError } = await supabase
        .from('daily_recaps')
        .update({ payment_proof_path: payload.payment_proof_path })
        .eq('id', data.recap_id);
      if (proofError) return { error: proofError };
    }

    // Barang dijual (goods_items) juga disimpan lewat update terpisah; total & stok dihitung trigger DB.
    if (Array.isArray(payload.goods_items) && payload.goods_items.length > 0) {
      const { error: goodsError } = await supabase
        .from('daily_recaps')
        .update({
          goods_items: payload.goods_items,
          ...(payload.goods_payment_method ? { goods_payment_method: payload.goods_payment_method } : {}),
          ...(payload.goods_payment_proof_path ? { goods_payment_proof_path: payload.goods_payment_proof_path } : {})
        })
        .eq('id', data.recap_id);
      if (goodsError) return { error: goodsError };
    }

    return { data, error: null };

  }, 'createDailyRecap');
};

export const updateDailyRecap = async (id, payload) => {
  return safeQuery(async () => {

    const paymentSplits = payload.payment_splits;
    const cleanedPayload = cleanDailyRecapPayload(payload);

cleanedPayload.amount_original = payload.amount_original;

    // Never let an ordinary edit silently unlink an already-assigned package.
    // Callers build package_tracking_id from local form state that can be
    // stale by the time the user saves; writing that stale null for real wipes
    // a valid link (the session then stops counting against the package, and
    // a later recap silently gets auto-assigned into the "freed" slot instead).
    // Omitting the key leaves the column untouched — only an explicit non-null
    // value can (re)point it, matching how the DB-side package triggers expect
    // to receive updates.
    if (cleanedPayload.package_tracking_id === null || cleanedPayload.package_tracking_id === undefined) {
      delete cleanedPayload.package_tracking_id;
    }

    const { data, error } = await supabase
      .from('daily_recaps')
      .update({
        ...cleanedPayload,
        amount_original: payload.amount_original,
        ...(payload.payment_proof_path !== undefined ? { payment_proof_path: payload.payment_proof_path || null } : {}),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) return { error };

    if (Array.isArray(paymentSplits)) {
      await saveDailyRecapPaymentSplits(id, paymentSplits);
    }

    return { data, error: null };

  }, 'updateDailyRecap');
};

// Nomor sesi dalam paket (hanya paket > 1 sesi). Dihitung dari seluruh
// recap yang terhubung ke paket, bukan hanya yang ada di halaman ini.
export const attachPackageSessionNumbers = async (rows) => {
  const trackingIds = [...new Set((rows || []).map(r => r.package_tracking_id).filter(Boolean))];
  if (trackingIds.length === 0) return rows;
  const [{ data: linked }, { data: trackings }] = await Promise.all([
    supabase
      .from('daily_recaps')
      .select('id, recap_date, package_tracking_id')
      .in('package_tracking_id', trackingIds)
      .order('recap_date', { ascending: true })
      .order('id', { ascending: true }),
    supabase.from('package_tracking').select('id, total_sessions').in('id', trackingIds),
  ]);
  const totalMap = Object.fromEntries((trackings || []).map(t => [t.id, Number(t.total_sessions) || 0]));
  const counters = {};
  const numberMap = {};
  (linked || []).forEach(row => {
    counters[row.package_tracking_id] = (counters[row.package_tracking_id] || 0) + 1;
    numberMap[row.id] = counters[row.package_tracking_id];
  });
  rows.forEach(r => {
    if (r.package_tracking_id && totalMap[r.package_tracking_id] > 1) {
      r.session_number = numberMap[r.id] || null;
      r.package_total_sessions = totalMap[r.package_tracking_id];
    }
  });
  return rows;
};

export const getDailyRecaps = async ({ 
  startDate, 
  endDate, 
  search = '', 
  therapistId = null, // 🔥 TAMBAH INI
  paymentMethod = null,
  limit = 20, 
  offset = 0, 
  sort = { key: 'recap_date', direction: 'desc' } 
}) => {
  return safeQuery(async () => {
    let query = supabase
  .from('daily_recaps')
  .select(`
  id,
  receipt_number,
  guest_name,
  guest_phone,
  patient_id,
  actual_patient_id,
  recap_date,
  diagnosis,
  service_type,
  patient_type,
  patient_type_ids,
  package_type,
  package_tracking_id,
  bypass_package_id,
  bypass_reason,
  therapist_id,
  amount,
  amount_original,
  tips_amount,
  goods_amount,
  goods_payment_method,
  payment_method,
  payment_proof_path,
  discount_type,
  discount_value,
  discount_label,
  referral_reward_id,
  birthday_reward_year,
  birthday_reward_patient_id,
  welcome_reward_used,
  created_at,
  invoice_created_at,
  revenue_date,
  special_type,
  appointment:appointments!appointment_id(appointment_date),
  payment_splits:daily_recap_payment_splits(id, payment_method, amount, proof_path),
  start_time,
  end_time,
  status,
  invoice_wa_status,
  invoice_wa_sent_at,
  invoice_url,
  soap_completed_at,

  patients!patient_id(
    id,
    full_name,
    nickname,
    medical_record_number,
    birth_date,
    address,
    phone
  ),
  actual_patients:patients!actual_patient_id(
    id,
    full_name,
    nickname,
    medical_record_number,
    birth_date,
    address,
    phone
  ),
  therapist:physiotherapists!therapist_id(
  id,
  name,
  signature_url,
  stamp_url,
  license_number
)
`, { count: 'exact' });
 
    if (startDate) {
        query = query.gte('recap_date', startDate);
    }
    if (endDate) {
        query = query.lte('recap_date', endDate);
    }
    if (therapistId) {
  query = query.eq('therapist_id', therapistId);
}

    if (paymentMethod) {
  query = query.eq('payment_method', paymentMethod);
}
 
    if (search && search.trim()) {
      const q = sanitizeSearchTerm(search);
      const { data: foundPatients } = await supabase.from('patients').select('id').ilike('full_name', `%${q}%`);
      const foundIds = foundPatients?.map(p => p.id) || [];
      
      if (foundIds.length > 0) {
           query = query.or(`patient_id.in.(${foundIds.join(',')}),actual_patient_id.in.(${foundIds.join(',')}),guest_name.ilike.%${q}%`);
      } else {
           query = query.ilike('guest_name', `%${q}%`);
      }
    }
 
    if (sort.key) {
        query = query.order(sort.key, { ascending: sort.direction === 'asc' });
    } else {
        query = query.order('recap_date', { ascending: false });
    }
 
    if (limit && limit !== 'all') {
      const from = offset;
      const to = offset + limit - 1;
      query = query.range(from, to);
    }
 
    const { data, count, error } = await query;
    
    if (error) return { error };
    
    const enrichedData = await enrichRecapsWithOptions(data);

    await attachPackageSessionNumbers(enrichedData);

    return { data: enrichedData, count, error: null };
  }, 'getDailyRecaps', { retry: true });
};

// Pembayaran paket di awal (Praxis, tabel package_payments): uang masuk pada tanggal bayar (WITA),
// tanpa rekap kunjungan. Klinik lain tidak punya baris sehingga hasilnya kosong.
const nextDayYmd = (ymd) => new Date(new Date(`${ymd}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
const witaYmd = (iso) => clinicShifted(iso).toISOString().slice(0, 10);

export const getPackagePaymentsInRange = async ({ startDate, endDate, paymentMethod = null } = {}) => {
  return safeQuery(async () => {
    let query = supabase
      .from('package_payments')
      .select('id, paid_at, amount, payment_method, bank_account_id, package_name, receipt_number, patient:patients!patient_id(full_name)')
      .eq('status', 'paid')
      .order('paid_at', { ascending: false });
    if (startDate) query = query.gte('paid_at', clinicWallToDate(startDate, '00:00').toISOString());
    if (endDate) query = query.lt('paid_at', clinicWallToDate(nextDayYmd(endDate), '00:00').toISOString());
    if (paymentMethod) query = query.eq('payment_method', paymentMethod);
    const { data, error } = await query;
    if (error) return { error };
    return { data: data || [], error: null };
  }, 'getPackagePaymentsInRange', { retry: true });
};

export const getPackagePaymentsTotal = async (params = {}) => {
  const { data } = await getPackagePaymentsInRange(params);
  return (data || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);
};

export const getDailyRecapsTotalAmount = async ({ startDate, endDate, search = '', therapistId = null, paymentMethod = null }) => {
  return safeQuery(async () => {
    
    // Total uang masuk: berdasarkan tanggal pembayaran (revenue_date), bukan tanggal terapi.
    let query = supabase.from('daily_recaps').select('amount');

    if (startDate) query = query.gte('revenue_date', startDate);
    if (endDate) query = query.lte('revenue_date', endDate);
    if (therapistId) query = query.eq('therapist_id', therapistId);
    if (paymentMethod) query = query.eq('payment_method', paymentMethod);

    if (search && search.trim()) {
      const q = sanitizeSearchTerm(search);
      const { data: foundPatients } = await supabase.from('patients').select('id').ilike('full_name', `%${q}%`);
      const foundIds = foundPatients?.map(p => p.id) || [];
      if (foundIds.length > 0) {
        query = query.or(`patient_id.in.(${foundIds.join(',')}),actual_patient_id.in.(${foundIds.join(',')}),guest_name.ilike.%${q}%`);
      } else {
        query = query.ilike('guest_name', `%${q}%`);
      }
    }

    const { data, error } = await query;
    if (error) return { error };
    const total = (data || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);
    return { data: total, error: null };
  }, 'getDailyRecapsTotalAmount', { retry: true });
};

// ============================================
// BANK ACCOUNTS
// ============================================

export const getBankAccounts = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('bank_accounts')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .order('created_at', { ascending: false });
  }, 'getBankAccounts', { retry: true });
};

// Same as getBankAccounts but joins in the real, computed balance
// (opening balance + linked income - linked expenses across every
// income/expense source, so the card actually "has a value").
export const getBankAccountsWithBalance = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('bank_account_balances')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .order('bank_name', { ascending: true });
  }, 'getBankAccountsWithBalance', { retry: true });
};

export const createBankAccount = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('bank_accounts')
      .insert([{ ...payload, clinic_id: userRow?.clinic_id }])
      .select()
      .single();
  }, 'createBankAccount');
};

export const updateBankAccount = async (id, payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('bank_accounts')
      .update(payload)
      .eq('id', id)
      .eq('clinic_id', userRow?.clinic_id)
      .select()
      .single();
  }, 'updateBankAccount');
};

export const deleteBankAccount = async (id) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { error } = await supabase
      .from('bank_accounts')
      .delete()
      .eq('id', id)
      .eq('clinic_id', userRow?.clinic_id);
    if (error) return { error };
    return { data: true, error: null };
  }, 'deleteBankAccount');
};

// ============================================
// BANK ACCOUNT PAYMENT-METHOD FEES
// (e.g. patient pays via QRIS -> bank takes a % or flat Rp cut)
// ============================================

export const getBankAccountFees = async (bankAccountId = null) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('bank_account_fees')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .order('created_at', { ascending: true });

    if (bankAccountId) query = query.eq('bank_account_id', bankAccountId);

    return await query;
  }, 'getBankAccountFees', { retry: true });
};

export const createBankAccountFee = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('bank_account_fees')
      .insert({
        clinic_id: userRow?.clinic_id,
        bank_account_id: payload.bank_account_id,
        payment_method: payload.payment_method,
        fee_type: payload.fee_type,
        fee_value: payload.fee_value,
        is_active: payload.is_active ?? true,
        created_by: userId || null
      })
      .select()
      .single();
  }, 'createBankAccountFee');
};

export const updateBankAccountFee = async (id, payload) => {
  return safeQuery(async () => {
    return await supabase
      .from('bank_account_fees')
      .update({
        payment_method: payload.payment_method,
        fee_type: payload.fee_type,
        fee_value: payload.fee_value,
        is_active: payload.is_active ?? true
      })
      .eq('id', id)
      .select()
      .single();
  }, 'updateBankAccountFee');
};

export const deleteBankAccountFee = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('bank_account_fees').delete().eq('id', id);
    if (error) return { error };
    return { data: true, error: null };
  }, 'deleteBankAccountFee');
};

// ============================================
// BANK ACCOUNT BALANCE ADJUSTMENTS
// (manual correction, e.g. owner withdraws cash / fixes a stale balance)
// ============================================

export const getBankAccountAdjustments = async (bankAccountId = null) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('bank_account_adjustments')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false });

    if (bankAccountId) query = query.eq('bank_account_id', bankAccountId);

    return await query;
  }, 'getBankAccountAdjustments', { retry: true });
};

export const createBankAccountAdjustment = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('bank_account_adjustments')
      .insert({
        clinic_id: userRow?.clinic_id,
        bank_account_id: payload.bank_account_id,
        date: payload.date,
        amount: payload.amount,
        description: payload.description || null,
        created_by: userId || null
      })
      .select()
      .single();
  }, 'createBankAccountAdjustment');
};

export const deleteBankAccountAdjustment = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('bank_account_adjustments').delete().eq('id', id);
    if (error) return { error };
    return { data: true, error: null };
  }, 'deleteBankAccountAdjustment');
};

// ============================================
// BANK TRANSFERS (antar akun bank/kas milik klinik sendiri)
// ============================================

export const getBankTransfers = async (bankAccountId = null) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('bank_transfers')
      .select(`
        *,
        from_account:from_account_id ( id, bank_name, account_number ),
        to_account:to_account_id ( id, bank_name, account_number )
      `)
      .eq('clinic_id', userRow?.clinic_id)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false });

    if (bankAccountId) query = query.or(`from_account_id.eq.${bankAccountId},to_account_id.eq.${bankAccountId}`);

    return await query;
  }, 'getBankTransfers', { retry: true });
};

export const createBankTransfer = async (payload) => {
  return safeQuery(async () => {
    if (payload.from_account_id === payload.to_account_id) {
      return { error: { message: "Akun asal dan akun tujuan tidak boleh sama." } };
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('bank_transfers')
      .insert({
        clinic_id: userRow?.clinic_id,
        date: payload.date,
        from_account_id: payload.from_account_id,
        to_account_id: payload.to_account_id,
        amount: payload.amount,
        description: payload.description || null,
        created_by: userId || null
      })
      .select()
      .single();
  }, 'createBankTransfer');
};

export const deleteBankTransfer = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('bank_transfers').delete().eq('id', id);
    if (error) return { error };
    return { data: true, error: null };
  }, 'deleteBankTransfer');
};

// ============================================
// STUBS FOR OTHER FUNCTIONS
// ============================================
export const getAdminAccountingReport = async ({ startDate, endDate }) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    // 🔥 EXPENSE
    let expenseQuery = supabase
      .from('admin_expenses')
      .select(`
        *,
        bank_accounts (
          id,
          bank_name,
          account_number,
          holder_name
        )
      `)
      .eq('clinic_id', userRow?.clinic_id)
      .order('transaction_date', { ascending: false });

    if (startDate) expenseQuery = expenseQuery.gte('transaction_date', startDate);
    if (endDate) expenseQuery = expenseQuery.lte('transaction_date', endDate);

    const { data: expenses, error: expenseError } = await expenseQuery;
    if (expenseError) throw expenseError;

    // 🔥 INCOME
    let incomeQuery = supabase
      .from('admin_income')
      .select(`
        *,
        bank_accounts (
          id,
          bank_name,
          account_number,
          holder_name
        )
      `)
      .eq('clinic_id', userRow?.clinic_id)
      .order('date', { ascending: false });

    if (startDate) incomeQuery = incomeQuery.gte('date', startDate);
    if (endDate) incomeQuery = incomeQuery.lte('date', endDate);

    const { data: income, error: incomeError } = await incomeQuery;
    if (incomeError) throw incomeError;

    // PRAXIS: pemasukan juga berasal dari Daily Recap (uang masuk per revenue_date)
    // dan pembayaran paket di awal (package_payments), selain pemasukan manual admin.
    // Disimpan terpisah (recap_income_breakdown) supaya daftar Pemasukan (edit/hapus) tidak berubah.
    let recapIncome = [];

    // Metode pembayaran & bank untuk PDF: label metode (bisa tersimpan sebagai id/label),
    // bank dari baris itu sendiri, atau dari bank yang tertaut ke metode pembayarannya.
    const [{ data: pmOptions }, { data: bankRows }] = await Promise.all([
      supabase.from('operational_options').select('id, label, bank_account_id')
        .eq('clinic_id', userRow?.clinic_id).eq('category', 'payment_method'),
      supabase.from('bank_accounts').select('id, bank_name, account_number')
        .eq('clinic_id', userRow?.clinic_id),
    ]);
    const pmByKey = {};
    (pmOptions || []).forEach(o => { pmByKey[String(o.id)] = o; pmByKey[String(o.label || '').toLowerCase()] = o; });
    const bankById = Object.fromEntries((bankRows || []).map(b => [String(b.id), b]));
    const payInfo = (method, bankId) => {
      const opt = method ? pmByKey[String(method)] || pmByKey[String(method).toLowerCase()] : null;
      const bank = bankById[String(bankId || opt?.bank_account_id || '')];
      return {
        payment_label: opt?.label || method || '-',
        bank_label: bank ? `${bank.bank_name}${bank.account_number ? ` (${bank.account_number})` : ''}` : '-'
      };
    };

    if (userRow?.clinic_id === PRAXIS_CLINIC_ID) {
      let recapQuery = supabase
        .from('daily_recaps')
        .select('id, revenue_date, amount, payment_method, bank_account_id, full_name, guest_name, package_type, service_type, invoice_items, goods_items, goods_amount, goods_payment_method, tips_amount')
        .eq('clinic_id', userRow.clinic_id)
        .or('amount.gt.0,goods_amount.gt.0')
        .order('revenue_date', { ascending: true })
        .limit(5000);
      if (startDate) recapQuery = recapQuery.gte('revenue_date', startDate);
      if (endDate) recapQuery = recapQuery.lte('revenue_date', endDate);
      const { data: recaps, error: recapError } = await recapQuery;
      if (recapError) throw recapError;

      // Item = rincian invoice (nama, qty, nominal bersih setelah diskon); fallback ke paket/layanan.
      const toItems = (r) => {
        const inv = Array.isArray(r.invoice_items) ? r.invoice_items : [];
        const items = inv
          .filter(it => it && it.name)
          .map(it => ({
            name: it.name,
            qty: Number(it.qty) || 1,
            amount: Math.max(0, (Number(it.price) || 0) * (Number(it.qty) || 1) - (Number(it.discount) || 0))
          }));
        if (items.length === 0) {
          const fallback = r.package_type || r.service_type || 'Terapi';
          items.push({ name: fallback, qty: 1, amount: Number(r.amount) || 0 });
        }
        return items;
      };

      // Barang dijual (goods_items) dicatat terpisah dari nominal terapi dan dibayar dengan metodenya
      // sendiri (sesi paket) atau metode recap. Dihitung sebagai baris pemasukan tersendiri.
      const toGoodsItems = (r) => (Array.isArray(r.goods_items) ? r.goods_items : [])
        .filter(it => it && it.name)
        .map(it => ({
          name: it.name,
          qty: Number(it.qty) || 1,
          amount: Math.max(0, (Number(it.price) || 0) * (Number(it.qty) || 1) - (Number(it.discount) || 0))
        }));

      recapIncome = [];
      (recaps || []).forEach(r => {
        const patientName = r.full_name || r.guest_name || 'Tanpa Nama';
        if ((Number(r.amount) || 0) > 0) {
          const items = toItems(r);
          recapIncome.push({
            id: `recap-${r.id}`,
            date: r.revenue_date,
            category: 'Daily Recap',
            patient_name: patientName,
            items,
            description: `${patientName} - ${items.map(i => i.name).join(', ')}`,
            ...payInfo(r.payment_method, r.bank_account_id),
            amount: Number(r.amount) || 0
          });
        }
        const goodsAmount = Number(r.goods_amount) || 0;
        if (goodsAmount > 0) {
          const gItems = toGoodsItems(r);
          const goodsMethod = r.goods_payment_method || r.payment_method;
          recapIncome.push({
            id: `recap-goods-${r.id}`,
            date: r.revenue_date,
            category: 'Daily Recap (Barang)',
            patient_name: patientName,
            items: gItems.length > 0 ? gItems : [{ name: 'Barang', qty: 1, amount: goodsAmount }],
            description: `${patientName} - ${gItems.map(i => i.name).join(', ') || 'Barang'}`,
            ...payInfo(goodsMethod, r.goods_payment_method ? null : r.bank_account_id),
            amount: goodsAmount
          });
        }
      });

      const { data: pays, error: paysError } = await getPackagePaymentsInRange({ startDate, endDate });
      if (paysError) throw paysError;
      (pays || []).forEach(p => {
        recapIncome.push({
          id: `pkgpay-${p.id}`,
          date: witaYmd(p.paid_at),
          category: 'Pembayaran Paket (di awal)',
          patient_name: p.patient?.full_name || 'Tanpa Nama',
          items: [{ name: p.package_name || 'Paket', qty: 1, amount: Number(p.amount) || 0 }],
          description: `${p.patient?.full_name || 'Tanpa Nama'} - ${p.package_name || 'Paket'}`,
          ...payInfo(p.payment_method, p.bank_account_id),
          amount: Number(p.amount) || 0
        });
      });
    }

    const manualIncomeTotal = income?.reduce((acc, curr) => acc + Number(curr.amount || 0), 0) || 0;
    const recapIncomeTotal = recapIncome.reduce((acc, curr) => acc + curr.amount, 0);

    return {
      data: {
        total_income: manualIncomeTotal + recapIncomeTotal,
        total_expenses: expenses?.reduce((acc, curr) => acc + Number(curr.amount || 0), 0) || 0,
        expenses_breakdown: expenses || [],
        income_breakdown: (income || []).map(i => ({
          ...i,
          ...payInfo(i.payment_method, i.bank_account_id)
        })),
        recap_income_breakdown: recapIncome
      },
      error: null
    };

  }, 'getAdminAccountingReport');
};
export const getAccountingCategories = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('accounting_categories')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .order('created_at', { ascending: true });
  }, 'getAccountingCategories', { retry: true });
};
export const getAccountingSubcategories = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('accounting_subcategories')
      .select(`
        *,
        parent_category:accounting_categories (
          id,
          category_name,
          type
        )
      `)
      .eq('clinic_id', userRow?.clinic_id)
      .order('created_at', { ascending: true });
  }, 'getAccountingSubcategories', { retry: true });
};
export const createAccountingCategory = async (category_name, type = 'expense') => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('accounting_categories')
      .insert({ category_name, type, clinic_id: userRow?.clinic_id })
      .select()
      .single();
  }, 'createAccountingCategory');
};
export const createAccountingSubcategory = async (subcategory_name, category_id) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    return await supabase
      .from('accounting_subcategories')
      .insert({
        subcategory_name,
        category_id,
        clinic_id: userRow?.clinic_id
      })
      .select()
      .single();
  }, 'createAccountingSubcategory');
};
export const updateAccountingCategory = async (id, category_name, type) => {
  return safeQuery(async () => {
    return await supabase
      .from('accounting_categories')
      .update({ category_name, type })
      .eq('id', id)
      .select()
      .single();
  }, 'updateAccountingCategory');
};
export const updateAccountingSubcategory = async (id, subcategory_name, category_id) => {
  return safeQuery(async () => {
    return await supabase
      .from('accounting_subcategories')
      .update({
        subcategory_name,
        category_id,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
  }, 'updateAccountingSubcategory');
};
export const deleteAccountingCategory = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('accounting_categories')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteAccountingCategory');
};
export const moveAccountingSubcategory = async (id, subcategory_name, category_id) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('move_accounting_subcategory', {
      p_id: id,
      p_name: subcategory_name,
      p_category_id: category_id
    });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'moveAccountingSubcategory');
};
export const mergeAccountingSubcategory = async (sourceId, targetId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('merge_accounting_subcategory', {
      p_source_id: sourceId,
      p_target_id: targetId
    });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'mergeAccountingSubcategory');
};
export const deleteAccountingSubcategory = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('accounting_subcategories')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteAccountingSubcategory');
};
// Recurring monthly items are meant to auto-post as an owner expenditure
// once their `post_day` has passed each month. There's no cron/edge-function
// in this project to do that on a schedule, so this runs opportunistically
// whenever the owner opens a page that needs the total (Fixed Cost manager,
// BEP widget, Owner Accounting) — idempotent via `last_posted_month` so it
// only posts once per item per calendar month no matter how many times it
// runs. It also catches up any months that were missed entirely — e.g. an
// item whose post_day fell on a day nobody opened one of those pages, so it
// never got a chance to run for that month — by walking forward from
// `last_posted_month` (or the item's creation month, if it never posted)
// up through the current month, posting each month that's due.
// Items with `auto_post = false` (salary/"gaji" items by default) are
// skipped here on purpose: they post to accounting once their payroll
// record is marked paid instead, so they aren't double-counted.
export const autoPostFixedCosts = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return { data: [], error: null };
    const userRow = { clinic_id: await getCachedClinicId(userId) };
    const clinicId = userRow?.clinic_id;
    if (!clinicId) return { data: [], error: null };

    const { data: items, error: fetchError } = await supabase
      .from('clinic_fixed_costs')
      .select(`
        id, item_name, amount, post_day, last_posted_month, auto_post, created_at,
        subcategory:subcategory_id ( id, subcategory_name, parent_category:accounting_categories ( category_name ) )
      `)
      .eq('clinic_id', clinicId);
    if (fetchError) return { error: fetchError };

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIdx = now.getMonth(); // 0-indexed
    const today = now.getDate();
    const monthKey = (y, mIdx) => `${y}-${String(mIdx + 1).padStart(2, '0')}`;
    const MAX_MONTHS_BACK = 24; // safety cap so a bad row can't loop forever

    const posted = [];
    for (const item of (items || [])) {
      if (item.auto_post === false) continue;

      let y, mIdx;
      if (item.last_posted_month) {
        const [ly, lm] = item.last_posted_month.split('-').map(Number);
        mIdx = lm; // next month after last_posted_month, 0-indexed
        y = ly;
        if (mIdx > 11) { mIdx = 0; y += 1; }
      } else if (item.created_at) {
        const created = new Date(item.created_at);
        y = created.getFullYear();
        mIdx = created.getMonth();
      } else {
        y = currentYear;
        mIdx = currentMonthIdx;
      }

      let guard = 0;
      while (
        guard < MAX_MONTHS_BACK &&
        (y < currentYear || (y === currentYear && mIdx <= currentMonthIdx))
      ) {
        guard += 1;
        const isCurrentMonth = y === currentYear && mIdx === currentMonthIdx;
        const daysInThisMonth = new Date(y, mIdx + 1, 0).getDate();
        const effectiveDay = Math.min(item.post_day || 1, daysInThisMonth);
        const due = isCurrentMonth ? effectiveDay <= today : true;
        if (!due) break;

        const thisMonthKey = monthKey(y, mIdx);
        const postDate = `${thisMonthKey}-${String(effectiveDay).padStart(2, '0')}`;
        // eslint-disable-next-line no-await-in-loop
        const { error: insertError } = await supabase.from('owner_expenditures').insert({
          clinic_id: clinicId,
          date: postDate,
          amount: item.amount,
          category: item.subcategory?.parent_category?.category_name || 'FIXED COST',
          sub_category: item.subcategory?.id || null,
          description: item.item_name,
          is_auto_fixed_cost: true,
          created_by: userId,
          created_at: new Date().toISOString()
        });
        if (insertError) break;
        // eslint-disable-next-line no-await-in-loop
        await supabase.from('clinic_fixed_costs').update({ last_posted_month: thisMonthKey }).eq('id', item.id);
        posted.push(item.item_name);

        mIdx += 1;
        if (mIdx > 11) { mIdx = 0; y += 1; }
      }
    }

    return { data: posted, error: null };
  }, 'autoPostFixedCosts', { retry: false });
};

export const getOwnerExpenditures = async ({ startDate, endDate } = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const buildQuery = () => {
      let query = supabase
        .from('owner_expenditures')
        .select(`
  *,
  subcategory:sub_category (
    id,
    subcategory_name
  ),
  bank_accounts (
    id,
    bank_name,
    account_number,
    holder_name
  )
`)
        .eq('clinic_id', userRow?.clinic_id)
        .order('date', { ascending: false });

      if (startDate) query = query.gte('date', startDate);
      if (endDate) query = query.lte('date', endDate);

      return query;
    };

    const { data, error } = await fetchAllRows(buildQuery);

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'getOwnerExpenditures', { retry: true });
};
export const getOwnerIncome = async ({ startDate, endDate } = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const buildQuery = () => {
      let query = supabase
        .from('owner_income')
        .select(`
  *,
  subcategory:sub_category (
    id,
    subcategory_name
  ),
  bank_accounts (
    id,
    bank_name,
    account_number,
    holder_name
  )
`)
        .eq('clinic_id', userRow?.clinic_id)
        .order('date', { ascending: false });

      if (startDate) query = query.gte('date', startDate);
      if (endDate) query = query.lte('date', endDate);

      return query;
    };

    const { data, error } = await fetchAllRows(buildQuery);

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'getOwnerIncome', { retry: true });
};
export const getAdminExpenses = async ({ startDate, endDate } = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const buildQuery = () => {
      let query = supabase
        .from('admin_expenses')
        .select(`
        *,
        bank_accounts (
          id,
          bank_name,
          account_number,
          holder_name
        ),
        subcategory:sub_category_id (
          id,
          subcategory_name
        )
      `)
        .eq('clinic_id', userRow?.clinic_id)
        .order('transaction_date', { ascending: false });

      if (startDate) {
        query = query.gte('transaction_date', startDate);
      }

      if (endDate) {
        query = query.lte('transaction_date', endDate);
      }

      return query;
    };

    const { data, error } = await fetchAllRows(buildQuery);

    if (error) return { error };

    // sub_category_id gives a live-joined subcategory (renames cascade automatically);
    // rows written before sub_category_id existed only have the plain text sub_category.
    const enriched = (data || []).map(item => ({
      ...item,
      subcategory: item.subcategory || (item.sub_category ? { id: null, subcategory_name: item.sub_category } : null)
    }));

    return {
      data: enriched,
      success: true,
      error: null
    };

  }, 'getAdminExpenses', { retry: true });
};
export const getAdminIncome = async ({ startDate, endDate } = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const buildQuery = () => {
      let query = supabase
        .from('admin_income')
        .select(`
        *,
        bank_accounts (
          id,
          bank_name,
          account_number,
          holder_name
        )
      `)
        .eq('clinic_id', userRow?.clinic_id)
        .order('date', { ascending: false });

      if (startDate) {
        query = query.gte('date', startDate);
      }

      if (endDate) {
        query = query.lte('date', endDate);
      }

      return query;
    };

    const { data, error } = await fetchAllRows(buildQuery);

    if (error) return { error };

    // 🔥 ambil semua subcategory manual
    const { data: subcategories } = await supabase
      .from('accounting_subcategories')
      .select('id, subcategory_name');

    const subMap = (subcategories || []).reduce((acc, item) => {
      acc[item.id] = item;
      return acc;
    }, {});

    const enriched = (data || []).map(item => ({
      ...item,
      subcategory: item.sub_category
        ? subMap[item.sub_category] || null
        : null
    }));

    return {
      data: enriched,
      success: true,
      error: null
    };

  }, 'getAdminIncome', { retry: true });
};
export const getPatientIncomeFromPackages = async ({ startDate, endDate, includePackagePayments = false } = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    // PRAXIS: pendapatan dihitung berbasis KAS (bukan akrual per sesi).
    // - Beli paket (mis. Rp1,5jt tgl 25): seluruh nominal jadi pendapatan di tanggal bayar;
    //   sesi ke-2 dst sampai selesai = 0 (di rekap tercatat amount 0 / metode 'Package').
    // - Bayar di muka lewat Package Recap (Tambah Paket): masuk saat dibayar (package_payments),
    //   walau pasien belum terapi.
    const isPraxis = userRow?.clinic_id === PRAXIS_CLINIC_ID;
    const dateCol = isPraxis ? 'revenue_date' : 'recap_date';

    const buildQuery = () => {
      let query = supabase
        .from('daily_recaps')
        .select(`
        id,
        recap_date,
        revenue_date,
        amount,
        amount_package,
        tips_amount,
        goods_amount,
        goods_payment_method,
        package_type,
        package_tracking_id,
        patient_type,
        payment_method,
        guest_name,

        patient:patients!patient_id (
          id,
          full_name
        ),

        actual_patient:patients!actual_patient_id (
          id,
          full_name
        )
      `)
        .eq('clinic_id', userRow?.clinic_id)
        .or('amount.not.is.null,amount_package.not.is.null')
        .order('recap_date', { ascending: false });

      if (startDate) {
        query = query.gte(dateCol, startDate);
      }

      if (endDate) {
        query = query.lte(dateCol, endDate);
      }

      return query;
    };

    const { data, error } = await fetchAllRows(buildQuery);

    if (error) return { error };

    // 🔥 ambil label operational options
    const { data: options } = await supabase
      .from('operational_options')
      .select('id, label')
      .eq('is_active', true);

    const optionsMap = (options || []).reduce((acc, item) => {
      acc[item.id] = item.label;
      return acc;
    }, {});

    // Nomor urut sesi di dalam paket (1 = sesi pertama pembelian, 2 = sesi
    // ke-2, dst). Dihitung dari SELURUH recap yang terhubung ke paket
    // tersebut (bukan hanya yang ada di rentang tanggal laporan), supaya
    // nomornya tetap benar walau periode laporan mulai di tengah paket.
    const trackingIds = [...new Set((data || []).map(i => i.package_tracking_id).filter(Boolean))];
    const sessionNumberMap = {};

    if (trackingIds.length > 0) {
      const { data: allLinkedRecaps } = await supabase
        .from('daily_recaps')
        .select('id, recap_date, package_tracking_id')
        .in('package_tracking_id', trackingIds)
        .order('recap_date', { ascending: true })
        .order('id', { ascending: true });

      const groupedByPackage = {};
      (allLinkedRecaps || []).forEach(row => {
        if (!groupedByPackage[row.package_tracking_id]) groupedByPackage[row.package_tracking_id] = [];
        groupedByPackage[row.package_tracking_id].push(row.id);
      });

      Object.values(groupedByPackage).forEach(ids => {
        ids.forEach((id, idx) => {
          sessionNumberMap[id] = idx + 1;
        });
      });
    }

    const toIncomeRow = item => ({
      id: item.id,

      date: isPraxis ? (item.revenue_date || item.recap_date) : item.recap_date,

      patient_name:
        item.actual_patient?.full_name ||
        item.patient?.full_name ||
        item.guest_name ||
        'Tanpa Nama',

      patient_type:
        optionsMap[item.patient_type] ||
        item.patient_type ||
        '-',

      package_name:
        optionsMap[item.package_type] ||
        item.package_type ||
        'Visit',

      // Nomor urut sesi dalam paket ini (null jika bukan bagian dari
      // paket bertahap / package_tracking_id kosong).
      session_number: item.package_tracking_id
        ? (sessionNumberMap[item.id] || null)
        : null,

      payment_method:
        optionsMap[item.payment_method] ||
        item.payment_method ||
        '-',

      amount: isPraxis
        ? Number(item.amount || 0)
        : (item.amount_package &&
          Number(item.amount_package) > 0
            ? Number(item.amount_package)
            : Number(item.amount || 0)),

      // Nominal riil yang benar-benar diterima pada tanggal recap ini
      // (0 untuk sesi lanjutan paket yang tidak ada pembayaran baru).
      // Dipakai untuk laporan Excel mode "Real-time" (kas masuk),
      // berbeda dari `amount` di atas yang bersifat akrual per sesi.
      cash_amount: Number(item.amount || 0)
    });

    // Tips terapis tidak ada di invoice/kwitansi, tapi tetap pemasukan klinik:
    // dicatat sebagai baris tersendiri dengan metode pembayaran yang sama
    // dengan nominal terapi recap tsb.
    const formatted = (data || []).flatMap(item => {
      const row = toIncomeRow(item);
      const tips = Number(item.tips_amount) || 0;
      // Penjualan barang gudang: pemasukan terpisah dari pendapatan terapi.
      const goods = Number(item.goods_amount) || 0;
      const goodsRows = goods > 0 ? [{
        ...row,
        id: `${item.id}-goods`,
        patient_type: 'Penjualan Barang',
        package_name: 'Barang',
        session_number: null,
        amount: goods,
        cash_amount: goods,
        // Sesi paket: barang dibayar dengan metode sendiri, bukan 'Package'.
        payment_method: item.goods_payment_method
          ? (optionsMap[item.goods_payment_method] || item.goods_payment_method)
          : row.payment_method,
        is_goods: true
      }] : [];
      if (tips <= 0) return [row, ...goodsRows];
      return [row, ...goodsRows, {
        ...row,
        id: `${item.id}-tips`,
        patient_type: 'Tips Terapis',
        package_name: 'Tips',
        session_number: null,
        amount: tips,
        cash_amount: tips,
        is_tips: true
      }];
    });

    // Pembayaran paket di awal sebagai uang masuk pada tanggal bayar.
    // Klinik lain (opt-in, laporan akuntansi): amount = 0 karena akrual tetap per sesi lewat
    // nominal paket, jadi tidak dihitung dua kali; cash_amount = nominal yang diterima.
    // Praxis (berbasis kas): selalu disertakan dan amount = nominal yang dibayar.
    if (includePackagePayments || isPraxis) {
      const { data: pays } = await getPackagePaymentsInRange({ startDate, endDate });
      (pays || []).forEach(p => {
        formatted.push({
          id: `pkgpay-${p.id}`,
          date: witaYmd(p.paid_at),
          patient_name: p.patient?.full_name || 'Tanpa Nama',
          patient_type: 'Pembayaran Paket (di awal)',
          package_name: `Bayar di awal: ${p.package_name}`,
          session_number: null,
          payment_method: p.payment_method || '-',
          amount: isPraxis ? (Number(p.amount) || 0) : 0,
          cash_amount: Number(p.amount) || 0,
          is_package_payment: true
        });
      });
    }

    return {
      data: formatted,
      success: true,
      error: null
    };

  }, 'getPatientIncomeFromPackages', { retry: true });
};
export const getOwnerReceivables = async ({ startDate, endDate } = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('owner_receivables')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .order('date', { ascending: true });

    // Piutang yang belum lunas tetap harus ikut kebawa berapapun tanggal
    // dibuatnya (masih utang aktif, dipakai getTotalOutstandingReceivables).
    // Kalau dikasih rentang tanggal, piutang yang SUDAH lunas dibatasi ke
    // periode itu saja supaya query nggak menarik seluruh riwayat piutang
    // klinik sejak awal berdiri setiap kali dashboard dibuka.
    if (startDate && endDate) {
      query = query.or(`status.neq.Paid,and(date.gte.${startDate},date.lte.${endDate})`);
    }

    const { data, error } = await query;
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'getOwnerReceivables', { retry: true });
};
export const deleteOwnerExpenditure = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('owner_expenditures')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteOwnerExpenditure');
};
export const deleteOwnerIncome = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('owner_income')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteOwnerIncome');
};
export const deleteOwnerReceivable = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('owner_receivables')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteOwnerReceivable');
};
export const createOwnerExpenditure = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_expenditures')
      .insert({
        clinic_id: userRow?.clinic_id,
        date: payload.date,
        amount: payload.amount,
        category: payload.category,
        sub_category: payload.sub_category || null,
        description: payload.description || null,
        bank_account_id: payload.bank_account_id || null,
        created_by: payload.created_by || null,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'createOwnerExpenditure');
};
export const updateOwnerExpenditure = async (id, payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('owner_expenditures')
      .update({
        date: payload.date,
        amount: payload.amount,
        category: payload.category,
        sub_category: payload.sub_category || null,
        description: payload.description || null,
        bank_account_id: payload.bank_account_id || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateOwnerExpenditure');
};
export const createOwnerIncome = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_income')
      .insert({
        clinic_id: userRow?.clinic_id,
        date: payload.date,
        amount: payload.amount,
        category: payload.category,
        sub_category: payload.sub_category || null,
        description: payload.description || null,
        bank_account_id: payload.bank_account_id || null,
        payment_method: payload.payment_method || null,
        created_by: payload.created_by || null,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'createOwnerIncome');
};
export const updateOwnerIncome = async (id, payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('owner_income')
      .update({
        date: payload.date,
        amount: payload.amount,
        category: payload.category,
        sub_category: payload.sub_category || null,
        description: payload.description || null,
        bank_account_id: payload.bank_account_id || null,
        payment_method: payload.payment_method || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateOwnerIncome');
};
// ============================================
// OWNER MODAL AWAL (INITIAL CAPITAL)
// ============================================
export const getOwnerInitialCapital = async ({ startDate, endDate } = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('owner_initial_capital')
      .select(`
        *,
        bank_account:bank_account_id (
          id,
          bank_name,
          account_number,
          holder_name
        )
      `)
      .eq('clinic_id', userRow?.clinic_id)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false });

    if (startDate) query = query.gte('date', startDate);
    if (endDate) query = query.lte('date', endDate);

    const { data, error } = await query;
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'getOwnerInitialCapital', { retry: true });
};

export const createOwnerInitialCapital = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_initial_capital')
      .insert({
        clinic_id: userRow?.clinic_id,
        date: payload.date,
        amount: payload.amount,
        source: payload.source,
        description: payload.description || null,
        bank_account_id: payload.bank_account_id || null,
        quantity: payload.quantity ?? 1,
        is_fixed_asset: payload.is_fixed_asset || false,
        estimated_resale_value: payload.is_fixed_asset ? (payload.estimated_resale_value ?? null) : null,
        created_by: userId || null,
        created_at: new Date().toISOString()
      })
      .select(`
        *,
        bank_account:bank_account_id (
          id,
          bank_name,
          account_number,
          holder_name
        )
      `)
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'createOwnerInitialCapital');
};

export const updateOwnerInitialCapital = async (id, payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_initial_capital')
      .update({
        date: payload.date,
        amount: payload.amount,
        source: payload.source,
        description: payload.description || null,
        bank_account_id: payload.bank_account_id || null,
        quantity: payload.quantity ?? 1,
        is_fixed_asset: payload.is_fixed_asset || false,
        estimated_resale_value: payload.is_fixed_asset ? (payload.estimated_resale_value ?? null) : null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('clinic_id', userRow?.clinic_id)
      .select(`
        *,
        bank_account:bank_account_id (
          id,
          bank_name,
          account_number,
          holder_name
        )
      `)
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateOwnerInitialCapital');
};

export const deleteOwnerInitialCapital = async (id) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { error } = await supabase
      .from('owner_initial_capital')
      .delete()
      .eq('id', id)
      .eq('clinic_id', userRow?.clinic_id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteOwnerInitialCapital');
};

export const createOwnerReceivable = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_receivables')
      .insert({
        clinic_id: userRow?.clinic_id,
        custom_name: payload.custom_name,
        date: payload.date,
        amount: payload.amount,
        description: payload.description || null,
        status: 'pending',
        created_by: payload.created_by || userId || null,
        created_at: new Date().toISOString()
      })
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'createOwnerReceivable');
};

// Mark a receivable as settled (status -> 'paid') and, when a bank account is
// given, count the amount as an inflow to that account's computed balance.
// Can also be used for a plain edit (amount/description/custom_name) or to
// cancel it (status -> 'cancelled').
export const updateOwnerReceivable = async (id, payload) => {
  return safeQuery(async () => {
    const updatePayload = {
      updated_at: new Date().toISOString()
    };
    if (payload.custom_name !== undefined) updatePayload.custom_name = payload.custom_name;
    if (payload.date !== undefined) updatePayload.date = payload.date;
    if (payload.amount !== undefined) updatePayload.amount = payload.amount;
    if (payload.description !== undefined) updatePayload.description = payload.description || null;
    if (payload.status !== undefined) updatePayload.status = payload.status;
    if (payload.bank_account_id !== undefined) updatePayload.bank_account_id = payload.bank_account_id || null;
    if (payload.paid_date !== undefined) updatePayload.paid_date = payload.paid_date || null;

    const { data, error } = await supabase
      .from('owner_receivables')
      .update(updatePayload)
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateOwnerReceivable');
};
// ============================================
// OWNER ACCOUNTING (FIXED - NO MORE DUMMY)
// ============================================

// 🔹 GET OWNER EXPENSES
export const getExpenses = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_expenditures')
      .select(`
  *,
  subcategory:sub_category (
    id,
    subcategory_name
  )
`)
      .eq('clinic_id', userRow?.clinic_id)
      .order('date', { ascending: false });

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'getExpenses', { retry: true });
};


// 🔹 CREATE OWNER EXPENSE
export const createExpense = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_expenditures')
      .insert({
        clinic_id: userRow?.clinic_id,
        date: payload.date,
        amount: payload.amount,
        category: payload.category,
        sub_category: payload.sub_category || null,
        description: payload.description || null,
        created_by: payload.created_by || null,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'createExpense');
};


// 🔹 GET OWNER INCOME
export const getAdditionalIncome = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_income')
      .select(`
  *,
  subcategory:sub_category (
    id,
    subcategory_name
  )
`)
      .eq('clinic_id', userRow?.clinic_id)
      .order('date', { ascending: false });

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'getAdditionalIncome', { retry: true });
};


// 🔹 CREATE OWNER INCOME
export const createAdditionalIncome = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_income')
      .insert({
        clinic_id: userRow?.clinic_id,
        date: payload.date,
        amount: payload.amount,
        category: payload.category,
        sub_category: payload.sub_category || null,
        description: payload.description || null,
        created_by: payload.created_by || null,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'createAdditionalIncome');
};


// 🔹 GET RECEIVABLES (PIUTANG)
export const getReceivables = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_receivables')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .order('due_date', { ascending: true });

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'getReceivables', { retry: true });
};


// 🔹 CREATE RECEIVABLE
export const createReceivable = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('owner_receivables')
      .insert({
        clinic_id: userRow?.clinic_id,
        due_date: payload.due_date,
        amount: payload.amount,
        description: payload.description || null,
        status: 'unpaid',
        created_by: payload.created_by || null,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'createReceivable');
};



// 🔹 UPDATE RECEIVABLE
export const updateReceivable = async (id, payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('owner_receivables')
      .update({
        due_date: payload.due_date,
        amount: payload.amount,
        description: payload.description || null,
        status: payload.status || 'unpaid',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'updateReceivable');
};
export const deleteAdminExpense = async (id) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const { data: existing } = await supabase
      .from('admin_expenses')
      .select('clinic_id, amount, category')
      .eq('id', id)
      .single();

    const { error } = await supabase
      .from('admin_expenses')
      .delete()
      .eq('id', id);
    if (error) return { error };

    notifyClinicOwnersAboutTransaction({
      clinicId: existing?.clinic_id,
      actorId: userId,
      action: 'delete',
      kind: 'expense',
      amount: existing?.amount,
      category: existing?.category
    });

    return { success: true, error: null };
  }, 'deleteAdminExpense');
};
export const updateAdminExpense = async (id, payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const { data, error } = await supabase
      .from('admin_expenses')
      .update({
        transaction_date: payload.transaction_date,
        input_time: payload.input_time || null,
        amount: payload.amount,
        category: payload.category,
        sub_category: payload.sub_category || null,
        sub_category_id: payload.sub_category_id || null,
        description: payload.description || null,
        bank_account_id: payload.bank_account_id || null,
        ...(payload.paid_from_petty !== undefined ? { paid_from_petty: !!payload.paid_from_petty } : {}),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };

    notifyClinicOwnersAboutTransaction({
      clinicId: data?.clinic_id,
      actorId: userId,
      action: 'update',
      kind: 'expense',
      amount: data?.amount,
      category: data?.category
    });

    return { data, success: true, error: null };
  }, 'updateAdminExpense');
};
export const createAdminExpense = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('admin_expenses')
      .insert({
        clinic_id: userRow?.clinic_id,
        transaction_date: payload.transaction_date,
        input_time: payload.input_time || null,
        amount: payload.amount,
        category: payload.category,
        sub_category: payload.sub_category || null,
        sub_category_id: payload.sub_category_id || null,
        description: payload.description || null,
        bank_account_id: payload.bank_account_id || null,
        paid_from_petty: !!payload.paid_from_petty,
        created_by: payload.created_by || null,
        created_at: new Date().toISOString()
      })
      .select()
      .single();
    if (error) return { error };

    notifyClinicOwnersAboutTransaction({
      clinicId: userRow?.clinic_id,
      actorId: userId,
      action: 'create',
      kind: 'expense',
      amount: data?.amount,
      category: data?.category
    });

    return { data, success: true, error: null };
  }, 'createAdminExpense');
};
// ==================== INVENTORY / STOK GUDANG ====================

export const getInventoryItems = async ({ activeOnly = true } = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('inventory_items')
      .select(`
        *,
        category:category_id ( id, category_name ),
        subcategory:subcategory_id ( id, subcategory_name )
      `)
      .eq('clinic_id', userRow?.clinic_id);
    if (activeOnly) query = query.eq('is_active', true);
    const { data, error } = await query;
    if (error) return { error };

    // Urutkan alfabetis, tapi barang dengan stok habis (0 atau kurang) ditaruh paling bawah
    const sorted = (data || []).slice().sort((a, b) => {
      const aEmpty = Number(a.current_stock) <= 0;
      const bEmpty = Number(b.current_stock) <= 0;
      if (aEmpty !== bEmpty) return aEmpty ? 1 : -1;
      return a.item_name.localeCompare(b.item_name, 'id-ID');
    });

    return { data: sorted, success: true, error: null };
  }, 'getInventoryItems');
};

export const createInventoryItem = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const quantity = Number(payload.quantity) || 0;
    const totalPrice = Number(payload.total_price) || 0;
    const pricePerUnit = quantity > 0 ? totalPrice / quantity : 0;

    const { data: item, error } = await supabase
      .from('inventory_items')
      .insert({
        item_name: payload.item_name,
        unit: payload.unit,
        current_stock: quantity,
        price_per_unit: pricePerUnit,
        minimum_stock: payload.minimum_stock || 0,
        category_id: payload.category_id || null,
        subcategory_id: payload.subcategory_id || null,
        is_sellable: !!payload.is_sellable,
        sell_category: payload.sell_category === 'drug' ? 'drug' : 'consumable',
        created_by: payload.created_by || null,
        clinic_id: userRow?.clinic_id
      })
      .select()
      .single();
    if (error) return { error };

    if (quantity > 0) {
      await supabase.from('inventory_stock_ins').insert({
        item_id: item.id,
        quantity,
        total_price: totalPrice,
        unit_price: pricePerUnit,
        purchase_date: payload.purchase_date || new Date().toISOString().slice(0, 10),
        notes: 'Stok awal',
        created_by: payload.created_by || null
      });
    }
    return { data: item, success: true, error: null };
  }, 'createInventoryItem');
};

export const updateInventoryItem = async (id, payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('inventory_items')
      .update({
        item_name: payload.item_name,
        unit: payload.unit,
        minimum_stock: payload.minimum_stock,
        is_active: payload.is_active,
        category_id: payload.category_id || null,
        subcategory_id: payload.subcategory_id || null,
        is_sellable: !!payload.is_sellable,
        sell_category: payload.sell_category === 'drug' ? 'drug' : 'consumable',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('clinic_id', userRow?.clinic_id)
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateInventoryItem');
};

export const deleteInventoryItem = async (id) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { error } = await supabase.from('inventory_items').delete().eq('id', id).eq('clinic_id', userRow?.clinic_id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteInventoryItem');
};

export const restockInventoryItem = async ({ item_id, quantity, total_price, purchase_date, notes }) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('restock_inventory_item', {
      p_item_id: item_id,
      p_quantity: Number(quantity),
      p_total_price: Number(total_price),
      p_purchase_date: purchase_date || new Date().toISOString().slice(0, 10),
      p_notes: notes || null
    });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'restockInventoryItem');
};

export const createPendingInventoryOrder = async ({ item_id, quantity, total_price, paid_date, expected_date, supplier, notes }) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('create_pending_inventory_order', {
      p_item_id: item_id,
      p_quantity: Number(quantity),
      p_total_price: Number(total_price),
      p_paid_date: paid_date || new Date().toISOString().slice(0, 10),
      p_expected_date: expected_date || null,
      p_supplier: supplier || null,
      p_notes: notes || null
    });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'createPendingInventoryOrder');
};

export const getPendingInventoryOrders = async ({ status = 'pending' } = {}) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('inventory_pending_orders')
      .select('*, inventory_items ( item_name, unit )')
      .eq('status', status)
      .order('paid_date', { ascending: true });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'getPendingInventoryOrders');
};

export const receivePendingInventoryOrder = async (id, { received_quantity, received_date } = {}) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('receive_pending_inventory_order', {
      p_id: id,
      p_received_quantity: received_quantity ? Number(received_quantity) : null,
      p_received_date: received_date || new Date().toISOString().slice(0, 10)
    });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'receivePendingInventoryOrder');
};

export const cancelPendingInventoryOrder = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.rpc('cancel_pending_inventory_order', { p_id: id });
    if (error) return { error };
    return { success: true, error: null };
  }, 'cancelPendingInventoryOrder');
};

export const takeInventoryStock = async ({ item_id, quantity, taken_date, notes }) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('take_inventory_stock', {
      p_item_id: item_id,
      p_quantity: Number(quantity),
      p_taken_date: taken_date || new Date().toISOString().slice(0, 10),
      p_notes: notes || null
    });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'takeInventoryStock');
};

export const getInventoryStockIns = async ({ itemId } = {}) => {
  return safeQuery(async () => {
    let query = supabase
      .from('inventory_stock_ins')
      .select('*, inventory_items ( item_name, unit )')
      .order('purchase_date', { ascending: false });
    if (itemId) query = query.eq('item_id', itemId);
    const { data, error } = await query;
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'getInventoryStockIns');
};

export const getInventorySaleLogs = async ({ itemId } = {}) => {
  return safeQuery(async () => {
    let query = supabase
      .from('inventory_sale_logs')
      .select('*')
      .order('created_at', { ascending: false });
    if (itemId) query = query.eq('item_id', itemId);
    const { data, error } = await query;
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'getInventorySaleLogs');
};

export const updateInventoryStockIn = async (id, { quantity, total_price, purchase_date, notes }) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('update_inventory_stock_in', {
      p_id: id,
      p_quantity: Number(quantity),
      p_total_price: Number(total_price),
      p_purchase_date: purchase_date || new Date().toISOString().slice(0, 10),
      p_notes: notes || null
    });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateInventoryStockIn');
};

export const deleteInventoryStockIn = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.rpc('delete_inventory_stock_in', { p_id: id });
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteInventoryStockIn');
};

export const getInventoryStockOuts = async ({ startDate, endDate, itemId } = {}) => {
  return safeQuery(async () => {
    let query = supabase
      .from('inventory_stock_outs')
      .select('*, inventory_items ( item_name, unit )')
      .order('taken_date', { ascending: false });
    if (startDate) query = query.gte('taken_date', startDate);
    if (endDate) query = query.lte('taken_date', endDate);
    if (itemId) query = query.eq('item_id', itemId);
    const { data, error } = await query;
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'getInventoryStockOuts');
};

export const updateInventoryStockOut = async (id, { quantity, taken_date, notes }) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('update_inventory_stock_out', {
      p_id: id,
      p_quantity: Number(quantity),
      p_taken_date: taken_date || new Date().toISOString().slice(0, 10),
      p_notes: notes || null
    });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateInventoryStockOut');
};

export const deleteInventoryStockOut = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.rpc('delete_inventory_stock_out', { p_id: id });
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteInventoryStockOut');
};
export const deleteAdminIncome = async (id) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const { data: existing } = await supabase
      .from('admin_income')
      .select('clinic_id, amount, category')
      .eq('id', id)
      .single();

    const { error } = await supabase
      .from('admin_income')
      .delete()
      .eq('id', id);
    if (error) return { error };

    notifyClinicOwnersAboutTransaction({
      clinicId: existing?.clinic_id,
      actorId: userId,
      action: 'delete',
      kind: 'income',
      amount: existing?.amount,
      category: existing?.category
    });

    return { success: true, error: null };
  }, 'deleteAdminIncome');
};
export const updateAdminIncome = async (id, payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const { data, error } = await supabase
      .from('admin_income')
      .update({
  date: payload.date || payload.transaction_date,
  amount: payload.amount,
  category: payload.category,
  sub_category: payload.sub_category || null,
  description: payload.description || null,
  bank_account_id: payload.bank_account_id || null,
  payment_method: payload.payment_method || null,
  updated_at: new Date().toISOString()
})
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };

    notifyClinicOwnersAboutTransaction({
      clinicId: data?.clinic_id,
      actorId: userId,
      action: 'update',
      kind: 'income',
      amount: data?.amount,
      category: data?.category
    });

    return { data, success: true, error: null };
  }, 'updateAdminIncome');
};
export const createAdminIncome = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('admin_income')
      .insert({
        clinic_id: userRow?.clinic_id,
        date: payload.date || payload.transaction_date || null,
        amount: payload.amount,
        category: payload.category,
        sub_category: payload.sub_category || null,
        description: payload.description || null,
        bank_account_id: payload.bank_account_id || null,
        payment_method: payload.payment_method || null,
        created_by: payload.created_by || null,
        created_at: new Date().toISOString()
      })
      .select()
      .single();
    if (error) return { error };

    notifyClinicOwnersAboutTransaction({
      clinicId: userRow?.clinic_id,
      actorId: userId,
      action: 'create',
      kind: 'income',
      amount: data?.amount,
      category: data?.category
    });

    return { data, success: true, error: null };
  }, 'createAdminIncome');
};
export const updatePackageTracking = async (id, updates) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('package_tracking')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updatePackageTracking');
};
export const deletePackageTracking = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('package_tracking')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { data: true, error: null };
  }, 'deletePackageTracking');
};
export const deleteDailyRecapsByPackageType = async (patientId, packageName) => {
  return safeQuery(async () => {
    const { error, count } = await supabase
      .from('daily_recaps')
      .delete({ count: 'exact' })
      .eq('patient_id', patientId)
      .eq('package_type', packageName);
    if (error) return { error };
    return { data: true, count, error: null };
  }, 'deleteDailyRecapsByPackageType');
};
export const updatePackageSessionsUsed = async (id, sessionsUsed, sessionsRemaining) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('package_tracking')
      .update({
        sessions_used: sessionsUsed,
        sessions_remaining: sessionsRemaining,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'updatePackageSessionsUsed');
};
export const updatePackageTrackingStatus = async (id, status, extendedUntil = null) => {
  return safeQuery(async () => {
    const updates = { status, updated_at: new Date().toISOString() };
    if (extendedUntil !== null) updates.extended_until = extendedUntil;
    const { data, error } = await supabase
      .from('package_tracking')
      .update(updates)
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'updatePackageTrackingStatus');
};
export const getAllPackageTrackings = async () => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('package_tracking')
      .select(`*, patient:patients(id, full_name, medical_record_number, phone)`)
      .order('created_at', { ascending: false });
    if (error) return { error };
    return { data, error: null };
  }, 'getAllPackageTrackings', { retry: true });
};
export const getPackageUsageHistory = async (packageId) => {
  return safeQuery(async () => {

    const { data: history, error } = await supabase
      .from('daily_recaps')
      .select(`
        id,
        recap_date,
        session_info,
        patient:patients!patient_id (
          id,
          full_name
        ),
        actual_patient:patients!actual_patient_id (
          id,
          full_name
        ),
        therapist:physiotherapists!therapist_id (
          id,
          name
        )
      `)
      .eq('package_tracking_id', packageId)
      .order('recap_date', { ascending: true });

    if (error) return { error };

    const { data: packageInfo, error: pkgError } = await supabase
      .from('package_tracking')
      .select(`
        id,
        package_name,
        sessions_used,
        total_sessions,
        patient:patients (
          id,
          full_name
        )
      `)
      .eq('id', packageId)
      .single();

    if (pkgError) return { error: pkgError };

    return {
      data: history || [],
      packageInfo,
      error: null
    };

  }, 'getPackageUsageHistory', { retry: true });
};
export const createPackageTracking = async (payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('package_tracking')
      .insert({
        ...payload,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'createPackageTracking');
};
export const updatePackageStatusAutomatically = async (packageId) => {
  return safeQuery(async () => {
    const { error: rpcError } = await supabase.rpc('recalculate_package_sessions', { p_package_id: packageId });
    if (rpcError) return { error: rpcError };
    const { data, error } = await supabase
      .from('package_tracking')
      .select('*')
      .eq('id', packageId)
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'updatePackageStatusAutomatically');
};
export const getPackageByPatientAndDate = async (patientId, date) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('package_tracking')
      .select('*')
      .eq('patient_id', patientId)
      .eq('status', 'aktif')
      .gt('sessions_remaining', 0)
      .lte('start_date', date)
      .or(`extended_until.gte.${date},and(extended_until.is.null,end_date.gte.${date})`)
      .order('start_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return { error };
    return { data, error: null };
  }, 'getPackageByPatientAndDate');
};
export const getFirstSessionNominalInPackage = async (packageId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('package_tracking')
      .select('nominal, total_sessions')
      .eq('id', packageId)
      .single();
    if (error) return { error };
    const perSession = data?.total_sessions > 0 ? Math.floor((data.nominal || 0) / data.total_sessions) : 0;
    return { data: perSession, error: null };
  }, 'getFirstSessionNominalInPackage');
};
export const getPackageSessionCount = async (packageId) => {
  return safeQuery(async () => {
    const { count, error } = await supabase
      .from('daily_recaps')
      .select('id', { count: 'exact', head: true })
      .eq('package_tracking_id', packageId);
    if (error) return { error };
    return { data: count || 0, error: null };
  }, 'getPackageSessionCount');
};
export const fetchTotalPackages = async (startDate, endDate) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('daily_recaps')
      .select('package_tracking_id')
      .not('package_tracking_id', 'is', null)
      .eq('clinic_id', userRow?.clinic_id);

    if (startDate) {
      query = query.gte('recap_date', startDate);
    }

    if (endDate) {
      query = query.lte('recap_date', endDate);
    }

    const { data, error } = await query;

    if (error) return { error };

    // 🔥 UNIQUE package_tracking_id
    const uniquePackages = new Set(
      (data || []).map(d => d.package_tracking_id)
    );

    return { data: uniquePackages.size || 0 };
  }, 'fetchTotalPackages');
};
export const createBulkMedicalRecords = async (payloads) => {
  return safeQuery(async () => {
    if (!Array.isArray(payloads) || payloads.length === 0) {
      return { data: [], success: true, error: null };
    }

    const insertPayload = payloads.map(p => ({
      ...p,
      created_at: p.created_at || new Date().toISOString()
    }));

    const { data, error } = await supabase
      .from('medical_records')
      .insert(insertPayload)
      .select();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'createBulkMedicalRecords');
};
// Pastikan token auth masih fresh sebelum menulis; kalau gagal karena
// 0 baris (RLS menolak akibat sesi lama), refresh sesi lalu coba sekali lagi.
const ensureFreshSessionThenWrite = async (writeFn) => {
  const { data: sessionData } = await supabase.auth.getSession();
  const session = sessionData?.session;

  if (!session || (session.expires_at && session.expires_at * 1000 < Date.now() + 60000)) {
    await supabase.auth.refreshSession();
  }

  let result = await writeFn();

  if (result.error?.code === 'PGRST116') {
    await supabase.auth.refreshSession();
    result = await writeFn();
  }

  return result;
};

export const setDailyRecapStartTime = async (recapId) => {
  return safeQuery(async () => {
    return await ensureFreshSessionThenWrite(() =>
      supabase
        .from('daily_recaps')
        .update({
          start_time: new Date().toISOString(),
          status: 'ongoing', // 🔥 TAMBAHAN PENTING
          updated_at: new Date().toISOString()
        })
        .eq('id', recapId)
        .select()
        .single()
    );
  }, 'setDailyRecapStartTime', { retry: true });
};
export const setDailyRecapEndTime = async (recapId) => {
  return safeQuery(async () => {
    return await ensureFreshSessionThenWrite(() =>
      supabase
        .from('daily_recaps')
        .update({
          end_time: new Date().toISOString(),
          status: 'completed', // 🔥 TAMBAHAN
          updated_at: new Date().toISOString()
        })
        .eq('id', recapId)
        .select()
        .single()
    );
  }, 'setDailyRecapEndTime', { retry: true });
};
// ============================================
// MEDICAL RECORDS (FIXED - NO MORE DUMMY)
// ============================================


// 🔹 GET MEDICAL RECORDS + PATIENT
export const getMedicalRecordsWithPatients = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    if (!userRow?.clinic_id) {
      return { data: [], success: true, error: null };
    }

    // Filter langsung via inner join ke patients.clinic_id di database,
    // bukan .in(patient_id, [...ribuan id]) yang bisa melebihi batas panjang URL
    // dan membuat query gagal diam-diam untuk klinik dengan banyak pasien (mis. >1500).
    const { data, error } = await supabase
      .from('medical_records_detailed')
      .select(`
        id,
        created_at,
        record_date,
        patient_id,
        medical_diagnosis,
        history_main_problem,
        complaint_onset_date,
        vital_nadi,
        vital_blood_pressure,
        vital_height,
        vital_weight,
        vital_temperature,
        vital_respiration,
        vital_spo2,
        phy_quick_test,
        phy_inspection,
        phy_palpation,
        phy_endfeel,
        phy_auscultation,
        phy_rom,
        phy_anthropometry,
        phy_muscle_strength,
        phy_pain_rest,
        phy_pain_motion,
        phy_pain_pressure,
        physio_body_structure,
        physio_functional_limitation,
        physio_participation_restriction,
        specific_test,
        radiology_lab,
        treatment_goal,
        therapist_name,

        patient:patients!patient_id!inner (
          id,
          full_name,
          medical_record_number,
          phone,
          clinic_id
        )
      `)
      .eq('patient.clinic_id', userRow.clinic_id)
      .order('created_at', { ascending: false });

    console.log('MEDICAL RECORDS FETCH:', data);

    if (error) return { error };

    return {
      data,
      success: true,
      error: null
    };

  }, 'getMedicalRecordsWithPatients', { retry: true });
};


// 🔹 SMART ONSET REMINDER — ambil tanggal mulai keluhan (onset) terbaru milik
// seorang pasien, supaya terapis diingatkan sudah berapa lama keluhan itu
// dialami saat membuat/mengisi SOAP.
export const getPatientOnsetInfo = async (patientId) => {
  return safeQuery(async () => {
    if (!patientId) return { data: null, error: null };

    const { data, error } = await supabase
      .from('medical_records_detailed')
      .select('id, record_date, complaint_onset_date, history_main_problem, medical_diagnosis')
      .eq('patient_id', patientId)
      .not('complaint_onset_date', 'is', null)
      .order('record_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) return { error };
    return { data: data || null, success: true, error: null };
  }, 'getPatientOnsetInfo', { retry: true });
};

// 🔹 CREATE BULK MEDICAL RECORDS
export const createBulkMedicalRecordsDetailed = async (payloads) => {
  return safeQuery(async () => {
    if (!Array.isArray(payloads) || payloads.length === 0) {
      return { error: { message: "Payload harus berupa array dan tidak boleh kosong" } };
    }

    const insertPayload = payloads.map(p => ({
      ...p,
      created_at: new Date().toISOString()
    }));

    const { data, error } = await supabase
      .from('medical_records_detailed')
      .insert(insertPayload)
      .select();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'createBulkMedicalRecordsDetailed');
};


// 🔹 CREATE SINGLE MEDICAL RECORD
export const createMedicalRecordDetailed = async (payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('medical_records_detailed')
      .insert({
        ...payload,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'createMedicalRecordDetailed');
};


// 🔹 UPDATE MEDICAL RECORD
export const updateMedicalRecordDetailed = async (id, payload) => {
  return safeQuery(async () => {

    const cleanedPayload = Object.fromEntries(
      Object.entries(payload)
        .filter(([_, value]) => value !== undefined)
        .map(([key, value]) => {

          if (value === '') {

            // 🔥 foreign key jangan dijadikan null
            if (
              key === 'daily_recap_id' ||
              key === 'patient_id'
            ) {
              return [key, value];
            }

            return [key, null];
          }

          return [key, value];
        })
    );

    // 🔥 WAJIB HAPUS
    delete cleanedPayload.daily_recap_id;

    cleanedPayload.updated_at = new Date().toISOString();

    console.log('FINAL UPDATE PAYLOAD:', cleanedPayload);

    const { data, error } = await supabase
      .from('medical_records_detailed')
      .update(cleanedPayload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('UPDATE ERROR:', error);
      return { error };
    }

    return {
      data,
      success: true,
      error: null
    };

  }, 'updateMedicalRecordDetailed');
};
export const getDetailedDailyRecapsWithPatients = async () => {
  try {
    const { data, error } = await supabase
      .from('daily_recaps')
      .select(`
        id,
        receipt_number,
        recap_date,
        patient_id,
        amount,
        diagnosis,
        service_type,
        therapist_name,
        package_type,
        patient_type,
        patients!actual_patient_id (
          id,
          full_name,
          created_at
        )
      `)
      .not('patient_id', 'is', null)
      .order('recap_date', { ascending: true });

    if (error) throw error;

    return { data, error: null };
  } catch (err) {
    return { data: [], error: err };
  }
};

// ============================================
// MEDICAL RECORDS & RECAP HELPERS (FIXED)
// ============================================


// 🔹 GET MISSING RECAPS (appointment ada tapi recap belum)
export const getMissingRecaps = async ({
  startDate,
  endDate,
  therapistId
} = {}) => {
  return safeQuery(async () => {

    const resolvedStart =
      typeof startDate === 'string'
        ? startDate
        : getTodayWITA();

    const resolvedEnd =
      typeof endDate === 'string'
        ? endDate
        : resolvedStart;

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('appointments')
      .select(`
        id,
        patient_id,
        therapist_id,
        appointment_date,
        status,

        patient:patients(
          id,
          full_name
        ),

        therapist:physiotherapists(
          id,
          name
        )
      `)
      .eq('clinic_id', userRow?.clinic_id)
      .gte(
        'appointment_date',
        `${resolvedStart}T00:00:00`
      )
      .lte(
        'appointment_date',
        `${resolvedEnd}T23:59:59`
      )
      .in('status', [
        'confirmed',
        'rescheduled',
        'completed'
      ]);

    if (therapistId) {
      query = query.eq('therapist_id', therapistId);
    }

    const { data: appointments, error: err1 } = await query;

    if (err1) return { error: err1 };

    if (!appointments || appointments.length === 0) {
      return { data: [], error: null };
    }

    const appointmentIds = appointments.map(a => a.id);
    const { data: recaps, error: err2 } = await supabase
      .from('daily_recaps')
      .select('appointment_id')
      .in('appointment_id', appointmentIds);

    if (err2) return { error: err2 };

    const recapIds = new Set(
      (recaps || []).map(r => r.appointment_id)
    );

    const missing = appointments.filter(
      a => !recapIds.has(a.id)
    );

    return {
      data: missing,
      error: null
    };

  }, 'getMissingRecaps');
};

// 🔹 CREATE MEDICAL RECORD (simple)
export const createMedicalRecord = async (payload) => {
  return safeQuery(async () => {

    // =================================
    // EDIT MODE
    // =================================
    if (payload.id) {

      const updatePayload = {
        subjective: payload.subjective,
        objective: payload.objective,
        assessment: payload.assessment,
        plan: payload.plan,
        treatment_notes: payload.treatment_notes || null,
        updated_at: new Date().toISOString()
      };

      const { data, error } = await supabase
        .from('medical_records')
        .update(updatePayload)
        .eq('id', payload.id)
        .select()
        .single();

      if (error) return { error };

      return {
        data,
        success: true,
        error: null
      };
    }

    // =================================
    // CREATE MODE
    // =================================

    if (!payload.daily_recap_id) {
      return {
        error: {
          message: 'daily_recap_id wajib diisi'
        }
      };
    }

    // cek duplicate
    const { data: existing } = await supabase
      .from('medical_records')
      .select('id')
      .eq('daily_recap_id', payload.daily_recap_id)
      .maybeSingle();

    if (existing) {
      return {
        error: {
          message: 'SOAP sudah ada untuk recap ini'
        }
      };
    }

    const insertPayload = {
      ...payload,
      created_at: new Date().toISOString()
    };

    const { data, error } = await supabase
      .from('medical_records')
      .insert(insertPayload)
      .select()
      .single();

    if (error) return { error };

    return {
      data,
      success: true,
      error: null
    };

  }, 'createMedicalRecord');
};

// 🔹 GET MEDICAL RECORDS
export const getMedicalRecords = async ({
  patientId = null,
  patientIds = null,
  therapistId = null,
  startDate = null,
  endDate = null,
  page = 1,
  limit = 20
} = {}) => {
  return safeQuery(async () => {

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from('medical_records')
      .select(`
  *,
  patient:patients (
    id,
    full_name,
    medical_record_number
  ),
  daily_recap:daily_recaps (
    id,
    recap_date
  ),
  setelah:soap_setelah_terapi (nyeri, utama, sistolik, diastolik, temuan)
`, { count: 'exact' });

    // 🔥 FILTER PASIEN
    if (patientId) {
      query = query.eq('patient_id', patientId);
    }

    if (patientIds) {
      if (patientIds.length === 0) {
        return { data: [], total: 0, success: true, error: null };
      }
      query = query.in('patient_id', patientIds);
    }

    // 🔥 FILTER TERAPIS
    if (therapistId) {
      query = query.eq('created_by', therapistId);
    }

    // 🔥 FILTER TANGGAL
    if (startDate) {
      query = query.gte('created_at', startDate);
    }

    if (endDate) {
      query = query.lte('created_at', endDate);
    }

    query = query
      .order('created_at', { ascending: false })
      .range(from, to);

    const { data, error, count } = await query;

    if (error) return { error };

    const therapistIds = [...new Set((data || []).map(row => row.created_by).filter(Boolean))];
    let namesByUserId = {};
    if (therapistIds.length > 0) {
      const { data: therapists } = await supabase
        .from('physiotherapists')
        .select('user_id, name')
        .in('user_id', therapistIds);
      namesByUserId = Object.fromEntries((therapists || []).map(t => [t.user_id, t.name]));
    }

    const enriched = (data || []).map(row => ({
      ...row,
      therapist_name: namesByUserId[row.created_by] || null,
    }));

    return {
      data: enriched,
      total: count || 0,
      success: true,
      error: null
    };

  }, 'getMedicalRecords', { retry: true });
};

// 🔹 UPDATE MEDICAL RECORD
export const updateMedicalRecord = async (id, payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('medical_records')
      .update({
        ...payload,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) return { error };

    return { data, success: true, error: null };

  }, 'updateMedicalRecord');
};

export const deleteMedicalRecord = async (id) => {
  return safeQuery(async () => {

    const { error } = await supabase
      .from('medical_records_detailed')
      .delete()
      .eq('id', id);

    if (error) return { error };

    return {
      data: true,
      success: true,
      error: null
    };

  }, 'deleteMedicalRecord');
};
// 🔹 GET THERAPIST RECAPS
export const getTherapistRecaps = async (
  therapistId,
  filters = {}
) => {
  return safeQuery(async () => {

    const { startDate, endDate } = filters;

    let query = supabase
      .from('daily_recaps')
      .select(`
  id,
  recap_date,
  patient_id,
  amount,
  diagnosis,
  service_type,
  patient_type,
  patients!daily_recap_patient_id_fkey (
    full_name,
    medical_record_number
  )
`)
      .eq('therapist_id', therapistId)
      .order('recap_date', { ascending: false });

    if (startDate) query = query.gte('recap_date', startDate);
    if (endDate) query = query.lte('recap_date', endDate);

    const { data, error } = await query;

    if (error) return { error };

    const enrichedData = await enrichRecapsWithOptions(data);

    return { data: enrichedData, success: true, error: null };

  }, 'getTherapistRecaps', { retry: true });
};

// 🔹 Full cross-therapist visit/diagnosis history for one patient — used by
// the therapist dashboard's "Riwayat Diagnosa Pasien" panel so a therapist
// can see every past diagnosis and which colleagues have treated this
// patient before, regardless of who is logged in.
export const getPatientClinicalHistory = async (patientId) => {
  return safeQuery(async () => {
    if (!patientId) return { data: [], error: null };

    const { data, error } = await supabase
      .from('daily_recaps')
      .select(`
  id,
  recap_date,
  diagnosis,
  service_type,
  patient_type,
  patient_id,
  actual_patient_id,
  therapist_id,
  therapist:physiotherapists!therapist_id(id, name),
  patients!patient_id(id, full_name, medical_record_number),
  actual_patients:patients!actual_patient_id(id, full_name, medical_record_number)
`)
      .or(`patient_id.eq.${patientId},actual_patient_id.eq.${patientId}`)
      .order('recap_date', { ascending: false });

    if (error) return { error };

    const enriched = await enrichRecapsWithOptions(data);
    return { data: enriched, error: null };

  }, 'getPatientClinicalHistory', { retry: true });
};

export const getPatientById = async (id) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase.from('patients').select('*').eq('id', id).eq('clinic_id', userRow?.clinic_id).single();
    if (error) return { error };
    return { data, error: null };
  }, 'getPatientById', { retry: true });
};

export const getPatientByPhone = async (phone) => {
  return safeQuery(async () => {
    if (!phone) return { data: null, error: null };
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('patients')
      .select('id, full_name, phone')
      .eq('phone', phone)
      .eq('clinic_id', userRow?.clinic_id)
      .limit(1)
      .maybeSingle();
    if (error) return { error };
    return { data: data || null, error: null };
  }, 'getPatientByPhone', { retry: true });
};
export const importPatientsFromCSV = async () => ({ data: { success: true, count: 0 } });
export const parseCSVForPreview = async () => ({ data: [] });
const withFormattedPatientName = async (payload) => {
  if (!payload?.full_name) return payload;
  const { data: sessionData } = await supabase.auth.getSession();
  const clinicId = payload.clinic_id || await getCachedClinicId(sessionData?.session?.user?.id);
  return { ...payload, full_name: formatPatientNameForClinic(payload.full_name, clinicId) };
};

export const createPatient = async (payload) => {
  return safeQuery(async () => {
    const formatted = await withFormattedPatientName(payload);
    const { data, error } = await supabase
      .from('patients')
      .insert([formatted])
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'createPatient');
};

// Bulk-insert patients (Excel/CSV import). medical_record_number is
// auto-generated per row by the DB trigger when omitted, and clinic_id is
// auto-filled from the session, same as a single createPatient.
export const bulkCreatePatients = async (rows) => {
  return safeQuery(async () => {
    if (!rows || rows.length === 0) return { data: [], success: true, error: null };
    const formattedRows = await Promise.all(rows.map(withFormattedPatientName));
    const { data, error } = await supabase
      .from('patients')
      .insert(formattedRows)
      .select('id, full_name, medical_record_number');
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'bulkCreatePatients');
};

export const updatePatient = async (id, payload) => {
  return safeQuery(async () => {
    const formatted = await withFormattedPatientName(payload);
    const { data, error } = await supabase
      .from('patients')
      .update(formatted)
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updatePatient');
};
export const deletePatient = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('patients')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deletePatient');
};
export const getTherapistPatients = async (therapistId) => {
  return safeQuery(async () => {
    let query = supabase
      .from('daily_recaps')
      .select(`
        patient_id,
        patients:patients (
          id,
          full_name,
          phone
        )
      `)
      .eq('therapist_id', therapistId)
      .not('patient_id', 'is', null);

    const { data, error } = await query;

    if (error) return { error };

    // 🔥 unique patient
    const uniqueMap = new Map();

    (data || []).forEach(item => {
      if (item.patient_id && item.patients) {
        uniqueMap.set(item.patient_id, item.patients);
      }
    });

    return {
      data: Array.from(uniqueMap.values())
    };
  }, 'getTherapistPatients');
};
export const fetchTotalPatients = async (startDate, endDate) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('daily_recaps')
      .select('patient_id', { count: 'exact' })
      .not('patient_id', 'is', null)
      .eq('clinic_id', userRow?.clinic_id);

    if (startDate) {
      query = query.gte('recap_date', startDate);
    }

    if (endDate) {
      query = query.lte('recap_date', endDate);
    }

    const { data, error } = await query;

    if (error) return { error };

    // 🔥 ambil unique patient
    const uniquePatients = new Set(
      (data || []).map(d => d.patient_id)
    );

    return { data: uniquePatients.size || 0 };
  }, 'fetchTotalPatients');
};
export const getRecentFollowUpLogs = async () => {
  return safeQuery(async () => {

    const { data, error } = await supabase
      .from('follow_up_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) return { error };

    return {
      data: data || [],
      success: true,
      error: null
    };

  }, 'getRecentFollowUpLogs', { retry: true });
};

export const sendPushNotification = async (payload) => {
  return safeQuery(async () => {

    const { data, error } = await supabase.functions.invoke('send-push-notification', {
      body: payload
    });

    if (error) return { error };

    return {
      data,
      success: true,
      error: null
    };

  }, 'sendPushNotification');
};

// Kirim push notification ke semua owner sebuah klinik saat admin melakukan
// input/edit/hapus data pengeluaran atau pemasukan. Non-blocking: kegagalan
// notifikasi tidak boleh menggagalkan operasi accounting itu sendiri.
const notifyClinicOwnersAboutTransaction = async ({ clinicId, actorId, action, kind, amount, category }) => {
  try {
    if (!clinicId) return;

    const { data: owners } = await supabase
      .from('users')
      .select('id')
      .eq('clinic_id', clinicId)
      .eq('role', 'owner');

    if (!owners || owners.length === 0) return;

    let actorName = 'Admin';
    if (actorId) {
      const { data: actorRow } = await supabase.from('users').select('full_name').eq('id', actorId).single();
      if (actorRow?.full_name) actorName = actorRow.full_name;
    }

    const kindLabel = kind === 'expense' ? 'Pengeluaran' : 'Pemasukan';
    const actionVerb = { create: 'menambahkan', update: 'mengubah', delete: 'menghapus' }[action] || action;
    const actionTitle = { create: 'Baru', update: 'Diperbarui', delete: 'Dihapus' }[action] || '';
    const actionEmoji = { create: '✅', update: '✏️', delete: '🗑️' }[action] || '💰';
    const formattedAmount = `Rp ${Number(amount || 0).toLocaleString('id-ID')}`;

    const title = `${actionEmoji} ${kindLabel} ${actionTitle}`.trim();
    const body = `${actorName} ${actionVerb} ${kindLabel.toLowerCase()} ${formattedAmount}${category ? ` (${category})` : ''}`;

    await Promise.all(owners.map(owner => sendPushNotification({
      user_id: owner.id,
      title,
      body,
      url: '/owner/accounting'
    })));
  } catch (err) {
    console.warn('[notifyClinicOwnersAboutTransaction] failed:', err);
  }
};

export const sendWhatsAppMessageManual = async (payload) => {
  return safeQuery(async () => {

    console.log('WHATSAPP MANUAL:', payload);

    return {
      data: true,
      success: true,
      error: null
    };

  }, 'sendWhatsAppMessageManual');
};

// ============================================
// WHATSAPP API KEY SETTINGS (per clinic)
// ============================================
const getCurrentClinicId = async () => {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData?.session?.user?.id;
  if (!userId) return null;
  const userRow = { clinic_id: await getCachedClinicId(userId) };
  return userRow?.clinic_id || null;
};

// Status pengaturan WA klinik TANPA kunci rahasia. Kunci hanya diwakili boolean
// (has_api_key, has_bablast_key) dan, untuk owner, 4 karakter terakhir (api_key_hint).
export const getWaApiSettings = async () => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { data: null };

    const { data, error } = await supabase.rpc('wa_settings_status');

    if (error) return { error };

    return {
      data: data || null,
      success: true,
      error: null
    };
  }, 'getWaApiSettings', { retry: true });
};

// apiKey / bablastApiKey: kosong atau undefined = biarkan kunci yang sudah tersimpan.
// Kunci tidak pernah dibaca balik ke browser, jadi ganti kunci = isi lalu simpan.
export const upsertWaApiSettings = async ({ apiKey, numberKey, phoneNumber, enabled, bablastApiKey }) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { error: { message: 'Klinik tidak ditemukan.' } };

    const payload = {
      clinic_id: clinicId,
      api_provider: 'watzap',
      number_key: numberKey,
      phone_number: phoneNumber,
      enabled: enabled !== undefined ? enabled : true,
      ...(apiKey ? { api_key: apiKey } : {}),
      // undefined = biarkan kunci Bablast yang sudah tersimpan; string kosong = hapus.
      ...(bablastApiKey !== undefined ? { bablast_api_key: bablastApiKey || null } : {}),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('wa_settings')
      .upsert(payload, { onConflict: 'clinic_id' })
      .select('id, clinic_id, enabled, api_provider, number_key, phone_number, inbox_enabled')
      .maybeSingle();

    if (error) return { error };

    return {
      data,
      success: true,
      error: null
    };
  }, 'upsertWaApiSettings');
};

// ============================================
// GOOGLE DRIVE (Owner-configured upload folder)
// ============================================

export const getGoogleDriveSettings = async () => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { data: null };

    const { data, error } = await supabase
      .from('google_drive_settings')
      .select('id, clinic_id, folder_id, folder_name, updated_at')
      .eq('clinic_id', clinicId)
      .maybeSingle();

    if (error) return { error };

    return { data: data || null, success: true, error: null };
  }, 'getGoogleDriveSettings', { retry: true });
};

export const upsertGoogleDriveSettings = async ({ folderId, folderName }) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { error: { message: 'Klinik tidak ditemukan.' } };

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const payload = {
      clinic_id: clinicId,
      folder_id: folderId,
      folder_name: folderName || null,
      updated_by: userId || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('google_drive_settings')
      .upsert(payload, { onConflict: 'clinic_id' })
      .select('id, clinic_id, folder_id, folder_name, updated_at')
      .maybeSingle();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'upsertGoogleDriveSettings');
};

export const getGoogleDriveConnectionStatus = async () => {
  return safeQuery(async () => {
    const { data, error } = await supabase.functions.invoke('therapist-drive-upload?action=info', {
      method: 'GET',
    });
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'getGoogleDriveConnectionStatus');
};

export const startGoogleDriveOAuth = async () => {
  return safeQuery(async () => {
    const { data, error } = await supabase.functions.invoke('google-drive-oauth-start', {
      method: 'POST',
    });
    if (error) return { error };
    if (data?.error) return { error: { message: data.error } };
    return { data, success: true, error: null };
  }, 'startGoogleDriveOAuth');
};

// ---------- Google Business Profile (ulasan GBP, khusus owner) ----------
const invokeGoogleBusiness = async (action, label) => safeQuery(async () => {
  const { data, error } = await supabase.functions.invoke('gbp-oauth', { method: 'POST', body: { action } });
  if (error) return { error };
  if (data?.error) return { error: { message: data.error } };
  return { data, success: true, error: null };
}, label);

export const startGoogleBusinessOAuth = () => invokeGoogleBusiness('start', 'startGoogleBusinessOAuth');
export const getGoogleBusinessStatus = () => invokeGoogleBusiness('status', 'getGoogleBusinessStatus');
// Sinkron ulasan manual dari panel owner. Menarik ulasan, membuat draf di latar, dan mengirim draf pending ke Telegram owner. Tidak mengirim balasan ke Google.
export const syncGoogleBusinessReviews = () => safeQuery(async () => {
  const { data, error } = await supabase.functions.invoke('gbp-reviews-sync', {
    method: 'POST',
    body: { action: 'sync', notify: true },
  });
  if (error) return { error };
  if (data?.ok === false) return { error: { message: data.error || 'Sinkron gagal.' } };
  return { data, success: true, error: null };
}, 'syncGoogleBusinessReviews');

// ---------- Google Kontak (sinkron kontak pasien, khusus klinik Kaffah) ----------
const invokeGoogleContacts = async (fn, body, label) => safeQuery(async () => {
  const { data, error } = await supabase.functions.invoke(fn, { method: 'POST', body });
  if (error) return { error };
  if (data?.error) return { error: { message: data.error } };
  return { data, success: true, error: null };
}, label);

export const getGoogleContactsStatus = () =>
  invokeGoogleContacts('google-contacts-oauth-start', { action: 'status' }, 'getGoogleContactsStatus');

export const startGoogleContactsOAuth = () =>
  invokeGoogleContacts('google-contacts-oauth-start', { action: 'start' }, 'startGoogleContactsOAuth');

export const setGoogleContactsEnabled = (enabled) =>
  invokeGoogleContacts('google-contacts-oauth-start', { action: 'set_enabled', enabled }, 'setGoogleContactsEnabled');

export const disconnectGoogleContacts = () =>
  invokeGoogleContacts('google-contacts-oauth-start', { action: 'disconnect' }, 'disconnectGoogleContacts');

// action: 'preview' (tanpa menulis ke Google) atau 'sync_patient'
export const syncPatientGoogleContact = (patientId, action = 'preview') =>
  invokeGoogleContacts('google-contacts-sync', { action, patient_id: patientId }, 'syncPatientGoogleContact');

export const uploadFileToClinicDrive = async ({ file, label }) => {
  return safeQuery(async () => {
    const formData = new FormData();
    formData.append('file', file);
    if (label) formData.append('label', label);

    const { data, error } = await supabase.functions.invoke('therapist-drive-upload', {
      body: formData,
    });

    if (error) return { error };
    if (data?.error) return { error: { message: data.error } };

    return { data, success: true, error: null };
  }, 'uploadFileToClinicDrive', { timeout: 300000 });
};

export const getMyDriveUploads = async (limit = 20) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return { data: [] };

    const { data, error } = await supabase
      .from('therapist_drive_uploads')
      .select('id, file_name, label, web_view_link, created_at')
      .eq('therapist_id', userId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return { error };

    return { data: data || [], success: true, error: null };
  }, 'getMyDriveUploads', { retry: true });
};

// Owner/Admin: lihat seluruh konten yang diunggah terapis ke Drive klinik
// (lintas terapis), dipakai untuk moderasi + hapus dari sisi Owner.
export const getClinicDriveUploads = async (limit = 100) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { data: [] };

    const { data, error } = await supabase
      .from('therapist_drive_uploads')
      .select('id, therapist_id, file_name, label, web_view_link, created_at')
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) return { error };

    const therapistIds = [...new Set((data || []).map(row => row.therapist_id).filter(Boolean))];
    let namesByUserId = {};
    if (therapistIds.length > 0) {
      const { data: therapists } = await supabase
        .from('physiotherapists')
        .select('user_id, name, avatar_url')
        .in('user_id', therapistIds);
      namesByUserId = Object.fromEntries((therapists || []).map(t => [t.user_id, t]));
    }

    const enriched = (data || []).map(row => ({
      ...row,
      therapist_name: namesByUserId[row.therapist_id]?.name || 'Tidak diketahui',
      therapist_avatar: namesByUserId[row.therapist_id]?.avatar_url || null,
    }));

    return { data: enriched, success: true, error: null };
  }, 'getClinicDriveUploads', { retry: true });
};

// Owner/Admin: hapus konten terapis dari Drive + riwayat DB melalui edge function
// (harus lewat server karena butuh refresh token akun Google Owner).
export const deleteDriveUpload = async (uploadId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.functions.invoke('therapist-drive-upload', {
      method: 'DELETE',
      body: { action: 'delete', id: uploadId },
    });
    if (error) return { error };
    if (data?.error) return { error: { message: data.error } };
    return { data, success: true, error: null };
  }, 'deleteDriveUpload');
};

// Owner/Admin: upload aset Media klinik (logo/header/footer/promo/dll) ke
// Google Drive klinik, menggantikan penyimpanan Supabase Storage sebelumnya.
export const uploadMediaAssetToDrive = async (file, category) => {
  return safeQuery(async () => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('category', category);

    const { data, error } = await supabase.functions.invoke('clinic-media-drive-upload', {
      body: formData,
    });

    if (error) return { error };
    if (data?.error) return { error: { message: data.error } };

    return { data: data.data, success: true, error: null };
  }, 'uploadMediaAssetToDrive', { timeout: 300000 });
};

// Owner/Admin: hapus aset Media yang tersimpan di Google Drive (beserta file-nya).
export const deleteMediaAssetDrive = async (assetId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.functions.invoke('clinic-media-drive-upload', {
      method: 'DELETE',
      body: { action: 'delete', id: assetId },
    });
    if (error) return { error };
    if (data?.error) return { error: { message: data.error } };
    return { data, success: true, error: null };
  }, 'deleteMediaAssetDrive');
};

// ============================================
// GOOGLE SHEETS BACKUP (Owner-configured, per clinic)
// Backup data klinik yang rapi & terpilih ke 1 Google Spreadsheet,
// supaya data tidak hilang meski terjadi masalah pada web.
// ============================================

export const GOOGLE_SHEETS_DOMAINS = [
  { key: 'patients', label: 'Data Pasien', description: 'No. RM, nama, kontak, NIK, status pasien.' },
  { key: 'appointments', label: 'Appointment', description: 'Jadwal kunjungan: pasien, terapis, layanan, status.' },
  { key: 'daily_recaps', label: 'Daily Recap', description: 'Rekap transaksi harian per kunjungan.' },
  { key: 'package_tracking', label: 'Package Recap', description: 'Riwayat & sisa sesi paket terapi pasien.' },
  { key: 'accounting', label: 'Keuangan', description: 'Pemasukan & pengeluaran Owner dan Admin.' },
  { key: 'medical_records', label: 'Rekam Medis', description: 'Ringkasan SOAP per kunjungan.' },
  { key: 'soap', label: 'SOAP (Pemeriksaan Fisioterapi)', description: 'Detail pemeriksaan fisioterapi lengkap.' },
];

export const getGoogleSheetsSettings = async () => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { data: null };

    const { data, error } = await supabase
      .from('google_sheets_settings')
      .select('clinic_id, spreadsheet_id, spreadsheet_url, enabled_sheets, auto_sync_enabled, last_synced_at, last_sync_status, last_sync_error, updated_at')
      .eq('clinic_id', clinicId)
      .maybeSingle();

    if (error) return { error };
    return { data: data || null, success: true, error: null };
  }, 'getGoogleSheetsSettings', { retry: true });
};

export const updateGoogleSheetsSettings = async ({ enabledSheets, autoSyncEnabled }) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { error: { message: 'Klinik tidak ditemukan.' } };

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const payload = {
      clinic_id: clinicId,
      enabled_sheets: enabledSheets,
      auto_sync_enabled: autoSyncEnabled,
      updated_by: userId || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('google_sheets_settings')
      .upsert(payload, { onConflict: 'clinic_id' })
      .select()
      .maybeSingle();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateGoogleSheetsSettings');
};

// supabase-js melempar FunctionsHttpError generik ("Edge Function returned a
// non-2xx status code") saat status bukan 2xx, tanpa membaca body respons.
// Pesan error asli dari edge function tersimpan di error.context (Response),
// jadi harus dibaca manual di sini supaya pesan yang ditampilkan ke user jelas.
const extractFunctionErrorMessage = async (error) => {
  if (!error) return 'Terjadi kesalahan tidak diketahui.';
  try {
    if (error.context && typeof error.context.json === 'function') {
      const body = await error.context.clone().json();
      if (body?.error) return body.error;
    }
  } catch (_e) {
    // body bukan JSON atau sudah terbaca, pakai fallback di bawah
  }
  return error.message || 'Terjadi kesalahan tidak diketahui.';
};

export const createGoogleSheetsBackup = async () => {
  return safeQuery(async () => {
    const { data, error } = await supabase.functions.invoke('google-sheets-sync', {
      body: { action: 'create' },
    });
    if (error) return { error: { message: await extractFunctionErrorMessage(error) } };
    if (data?.error) return { error: { message: data.error } };
    return { data, success: true, error: null };
  }, 'createGoogleSheetsBackup', { timeout: 120000 });
};

export const syncGoogleSheetsNow = async () => {
  return safeQuery(async () => {
    const { data, error } = await supabase.functions.invoke('google-sheets-sync', {
      body: { action: 'sync' },
    });
    if (error) return { error: { message: await extractFunctionErrorMessage(error) } };
    if (data?.error) return { error: { message: data.error } };
    return { data, success: true, error: null };
  }, 'syncGoogleSheetsNow', { timeout: 120000 });
};

// Owner: set which physiotherapists are BLOCKED from seeing a media asset in Sharing Media.
// NULL/empty = visible to all; array of physiotherapist UUIDs = hidden from those therapists.
export const updateMediaAssetAccess = async (assetId, blockedTherapistIds) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { error: { message: 'Klinik tidak ditemukan.' } };
    const { data, error } = await supabase
      .from('media_assets')
      .update({ blocked_therapist_ids: blockedTherapistIds?.length ? blockedTherapistIds : null })
      .eq('id', assetId)
      .eq('clinic_id', clinicId)
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateMediaAssetAccess');
};

// ============================================
// PAYROLL (Slip Gaji Terapis)
// ============================================

export const getPayrollRecordsForTherapist = async (physiotherapistId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('payroll_records')
      .select('*')
      .eq('physiotherapist_id', physiotherapistId)
      .order('payroll_period_start', { ascending: false });

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getPayrollRecordsForTherapist', { retry: true });
};

export const getMyPayrollRecords = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return { data: [] };

    const { data: therapistRow } = await supabase
      .from('physiotherapists')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (!therapistRow?.id) return { data: [] };

    const { data, error } = await supabase
      .from('payroll_records')
      .select('*')
      .eq('physiotherapist_id', therapistRow.id)
      .order('payroll_period_start', { ascending: false });

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getMyPayrollRecords', { retry: true });
};

// Setiap item slip gaji dicatat sebagai satu baris owner_expenditures terpisah
// (bukan digabung jadi satu total) supaya breakdown per komponen tetap terlihat
// di pembukuan owner. `date` dipakai dari `payroll_period_end` (akhir periode
// payroll), bukan `created_at`/tanggal posting, supaya pengeluaran tercatat di
// bulan periode gajinya walau slip baru dibuat/dibayar belakangan (mis. gaji
// Juli yang baru diproses di Agustus tetap tercatat 31 Juli).
//
// subcategoryNames dicocokkan (case-insensitive) ke accounting_subcategories
// milik klinik yang sama, supaya Sub Kategori & Kategori Utama-nya konsisten
// dengan skema yang owner sudah buat sendiri di Manajemen Kategori Akuntansi
// (bukan di-hardcode 'HR & PAYROLL' begitu saja). Kalau klinik belum punya
// sub kategori yang cocok, fallback ke kategori teks 'HR & PAYROLL' tanpa
// sub kategori (lebih baik daripada gagal insert sama sekali).
const PAYROLL_EXPENSE_ITEMS = [
  { field: 'base_salary', label: 'Gaji Karyawan Tetap', subcategoryNames: ['gaji karyawan tetap'] },
  { field: 'transport_per_day', label: 'Uang Transport Harian', subcategoryNames: ['uang transport harian'] },
  { field: 'incentive_amount', label: 'Jasa Insentif per Terapis', subcategoryNames: ['jasa/fee fisioterapis (per sesi/insentif)'] },
  { field: 'custom_commission', label: 'Komisi', subcategoryNames: ['komisi'] },
  { field: 'tips', label: 'Tips Non-Cash Pasien', subcategoryNames: ['tips', 'tips non-cash'] },
  { field: 'prev_month_shortfall', label: 'Kekurangan Gaji Bulan Lalu', subcategoryNames: ['kekurangan gaji bulan lalu'] },
  { field: 'bonus_amount', label: 'Bonus / Tunjangan Lain', subcategoryNames: ['bonus', 'bonus / tunjangan lain', 'tunjangan'] },
  { field: 'annual_leave_payout', label: 'Uang Cuti Tahunan', subcategoryNames: ['uang cuti tahunan', 'cuti tahunan', 'tunjangan'] },
];

const postPayrollToOwnerExpenditures = async (record, actingUserId) => {
  const { data: therapist } = await supabase
    .from('physiotherapists')
    .select('name, clinic_id')
    .eq('id', record.physiotherapist_id)
    .single();

  const clinicId = therapist?.clinic_id;
  if (!clinicId) return;

  const therapistName = therapist?.name || 'Terapis';
  // Periode yang berakhir di akhir bulan (1-31) diposting di tanggal itu.
  // Periode tengah bulan (mis. 28 -> 27) berakhir H-1 dari hari gajian, jadi
  // diposting H+1 dari period_end (tgl 28), bukan tgl 27.
  const postDate = (() => {
    const end = record.payroll_period_end;
    if (!end) return (record.created_at || new Date().toISOString()).slice(0, 10);
    const [y, m, d] = end.slice(0, 10).split('-').map(Number);
    if (d === new Date(y, m, 0).getDate()) return end.slice(0, 10);
    const next = new Date(Date.UTC(y, m - 1, d + 1));
    return next.toISOString().slice(0, 10);
  })();

  const items = PAYROLL_EXPENSE_ITEMS
    .map(({ field, label, subcategoryNames }) => ({ amount: parseFloat(record[field]) || 0, label, subcategoryNames }))
    .filter((item) => item.amount > 0);

  if (!items.length) return;

  const { data: subcategories } = await supabase
    .from('accounting_subcategories')
    .select('id, subcategory_name, parent_category:accounting_categories(category_name)')
    .eq('clinic_id', clinicId);

  const findSubcategory = (names) => (subcategories || []).find(
    (sub) => names.includes((sub.subcategory_name || '').trim().toLowerCase())
  );

  const { error: insertError } = await supabase.from('owner_expenditures').insert(
    items.map((item) => {
      const match = findSubcategory(item.subcategoryNames);
      return {
        clinic_id: clinicId,
        date: postDate,
        amount: item.amount,
        category: match?.parent_category?.category_name || 'HR & PAYROLL',
        sub_category: match?.id || null,
        description: `${item.label} - ${therapistName}`,
        // Ditandai supaya getBepFinancials() bisa mengenali baris ini sebagai
        // hasil posting payroll: di BEP komponen gaji dihitung dari
        // payroll_records / fixed cost, bukan dari baris pengeluaran ini.
        payroll_record_id: record.id,
        created_by: actingUserId || null,
        created_at: new Date().toISOString(),
      };
    })
  );
  if (insertError) return;

  await supabase.from('payroll_records').update({ posted_to_accounting: true }).eq('id', record.id);
};

export const upsertPayrollRecord = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const record = {
      physiotherapist_id: payload.physiotherapist_id,
      payroll_period_start: payload.payroll_period_start,
      payroll_period_end: payload.payroll_period_end,
      salary_scheme: payload.salary_scheme,
      base_salary: parseFloat(payload.base_salary) || 0,
      transport_per_day: parseFloat(payload.transport_per_day) || 0,
      incentive_amount: parseFloat(payload.incentive_amount) || 0,
      custom_commission: parseFloat(payload.custom_commission) || 0,
      tips: parseFloat(payload.tips) || 0,
      prev_month_shortfall: parseFloat(payload.prev_month_shortfall) || 0,
      bonus_amount: parseFloat(payload.bonus_amount) || 0,
      annual_leave_payout: parseFloat(payload.annual_leave_payout) || 0,
      notes: payload.notes?.trim() || null,
      total_salary: parseFloat(payload.total_salary) || 0,
      status: payload.status || 'paid',
    };

    let previousStatus = null;
    let alreadyPosted = false;
    let result;
    if (payload.id) {
      const { data: existing } = await supabase
        .from('payroll_records')
        .select('status, posted_to_accounting')
        .eq('id', payload.id)
        .single();
      previousStatus = existing?.status || null;
      alreadyPosted = existing?.posted_to_accounting || false;
      result = await supabase
        .from('payroll_records')
        .update(record)
        .eq('id', payload.id)
        .select()
        .single();
    } else {
      result = await supabase
        .from('payroll_records')
        .insert({ ...record, created_by: userId || null })
        .select()
        .single();
    }

    if (result.error) return { error: result.error };

    const justBecamePaid = result.data.status === 'paid' && previousStatus !== 'paid' && !alreadyPosted;
    if (justBecamePaid) {
      await postPayrollToOwnerExpenditures(result.data, userId);
    }

    return { data: result.data, success: true, error: null };
  }, 'upsertPayrollRecord');
};

export const deletePayrollRecord = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('payroll_records').delete().eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deletePayrollRecord');
};

// ============================================
// MOU KEMITRAAN (Perjanjian Kerjasama Tahunan)
// ============================================
export const getMouDocumentsForTherapist = async (physiotherapistId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('therapist_mou_documents')
      .select('*')
      .eq('physiotherapist_id', physiotherapistId)
      .order('period_start', { ascending: false });

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getMouDocumentsForTherapist', { retry: true });
};

export const getMyMouDocuments = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return { data: [] };

    const { data: therapistRow } = await supabase
      .from('physiotherapists')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (!therapistRow?.id) return { data: [] };

    const { data, error } = await supabase
      .from('therapist_mou_documents')
      .select('*')
      .eq('physiotherapist_id', therapistRow.id)
      .eq('status', 'signed')
      .order('period_start', { ascending: false });

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getMyMouDocuments', { retry: true });
};

export const upsertMouDocument = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const record = {
      clinic_id: payload.clinic_id,
      physiotherapist_id: payload.physiotherapist_id,
      period_number: payload.period_number,
      period_start: payload.period_start,
      period_end: payload.period_end,
      agreement_date: payload.agreement_date,
      agreement_city: payload.agreement_city,
      first_party: payload.first_party || {},
      second_party: payload.second_party || {},
      compensation: payload.compensation || {},
      document_theme: payload.document_theme || 'professional',
      updated_at: new Date().toISOString(),
    };

    let result;
    if (payload.id) {
      result = await supabase
        .from('therapist_mou_documents')
        .update(record)
        .eq('id', payload.id)
        .select()
        .single();
    } else {
      result = await supabase
        .from('therapist_mou_documents')
        .insert({ ...record, created_by: userId || null })
        .select()
        .single();
    }

    if (result.error) return { error: result.error };
    return { data: result.data, success: true, error: null };
  }, 'upsertMouDocument');
};

export const deleteMouDocument = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('therapist_mou_documents').delete().eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteMouDocument');
};

// Bucket privat (data gaji + identitas pribadi) — mengikuti pola pemilih-ktp,
// dibaca lewat signed URL, bukan public URL seperti bucket lainnya.
export const uploadSignedMouFile = async (file, physiotherapistId, mouId) => {
  return safeQuery(async () => {
    if (!file) return { error: { message: 'File tidak ditemukan' } };
    const ext = file.name.split('.').pop();
    const path = `${physiotherapistId}/${mouId}-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('mou-documents')
      .upload(path, file, { upsert: true, contentType: file.type || 'application/pdf' });

    if (uploadError) return { error: uploadError };
    return { data: { path, name: file.name }, success: true, error: null };
  }, 'uploadSignedMouFile');
};

export const markMouAsSigned = async (mouId, { path, name }) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const { data, error } = await supabase
      .from('therapist_mou_documents')
      .update({
        status: 'signed',
        signed_file_path: path,
        signed_file_name: name,
        signed_file_uploaded_at: new Date().toISOString(),
        signed_file_uploaded_by: userId || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', mouId)
      .select()
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'markMouAsSigned');
};

export const getMouSignedFileUrl = async (path) => {
  return safeQuery(async () => {
    if (!path) return { error: { message: 'Path file tidak ditemukan' } };
    const { data, error } = await supabase.storage
      .from('mou-documents')
      .createSignedUrl(path, 60 * 10);

    if (error) return { error };
    return { data: data?.signedUrl, success: true, error: null };
  }, 'getMouSignedFileUrl');
};

// ============================================
// SURAT PERINGATAN (SP) - Pelanggaran Terapis
// ============================================
export const getWarningLettersForTherapist = async (physiotherapistId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('therapist_warning_letters')
      .select('*')
      .eq('physiotherapist_id', physiotherapistId)
      .order('letter_date', { ascending: false });

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getWarningLettersForTherapist', { retry: true });
};

// Dipakai untuk menghitung nomor surat berikutnya secara sekaligus di seluruh
// klinik (bukan per-terapis) supaya tidak ada nomor surat yang bentrok antar
// terapis berbeda.
export const getWarningLettersForClinic = async (clinicId) => {
  return safeQuery(async () => {
    if (!clinicId) return { data: [] };
    const { data, error } = await supabase
      .from('therapist_warning_letters')
      .select('id, level, letter_number, letter_date')
      .eq('clinic_id', clinicId);

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getWarningLettersForClinic', { retry: true });
};

export const getMyWarningLetters = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return { data: [] };

    const { data: therapistRow } = await supabase
      .from('physiotherapists')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();

    if (!therapistRow?.id) return { data: [] };

    const { data, error } = await supabase
      .from('therapist_warning_letters')
      .select('*')
      .eq('physiotherapist_id', therapistRow.id)
      .order('letter_date', { ascending: false });

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getMyWarningLetters', { retry: true });
};

export const upsertWarningLetter = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    // Satu SP bisa memuat lebih dari satu tanggal pelanggaran (jenis
    // pelanggaran boleh beda-beda tiap tanggal), dan tanggalnya sendiri
    // opsional (kadang owner cuma mau jelaskan pelanggarannya tanpa tanggal
    // pasti). violation_date/violation_description tetap disimpan sebagai
    // ringkasan (tanggal paling awal yang ada & gabungan uraian) supaya kode
    // lama (laporan bulanan, dsb) yang membaca kedua kolom itu tetap jalan.
    const violations = (payload.violations || []).filter((v) => v?.date || v?.description?.trim());
    const sortedDates = violations.map((v) => v.date).filter(Boolean).sort();
    const violationDate = sortedDates[0] || payload.violation_date || null;
    const violationDescription = violations.length > 0
      ? violations
        .map((v) => `${v.date ? new Date(v.date).toLocaleDateString('id-ID') : 'Tanpa tanggal'} - ${v.description || '-'}`)
        .join('\n')
      : payload.violation_description;

    const record = {
      clinic_id: payload.clinic_id,
      physiotherapist_id: payload.physiotherapist_id,
      letter_number: payload.letter_number,
      level: payload.level,
      letter_date: payload.letter_date,
      letter_city: payload.letter_city,
      violation_date: violationDate,
      violation_description: violationDescription,
      violations,
      consequence_note: payload.consequence_note || null,
      updated_at: new Date().toISOString(),
    };

    let result;
    if (payload.id) {
      result = await supabase
        .from('therapist_warning_letters')
        .update(record)
        .eq('id', payload.id)
        .select()
        .single();
    } else {
      result = await supabase
        .from('therapist_warning_letters')
        .insert({ ...record, created_by: userId || null })
        .select()
        .single();
    }

    if (result.error) return { error: result.error };
    return { data: result.data, success: true, error: null };
  }, 'upsertWarningLetter');
};

export const markWarningLetterIssued = async (id) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('therapist_warning_letters')
      .update({ status: 'issued', updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('status', 'draft')
      .select()
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'markWarningLetterIssued');
};

export const deleteWarningLetter = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('therapist_warning_letters').delete().eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteWarningLetter');
};

// Bucket privat (dokumen kepegawaian) — dibaca lewat signed URL, mengikuti
// pola mou-documents.
export const uploadSignedWarningLetterFile = async (file, physiotherapistId, letterId) => {
  return safeQuery(async () => {
    if (!file) return { error: { message: 'File tidak ditemukan' } };
    const ext = file.name.split('.').pop();
    const path = `${physiotherapistId}/${letterId}-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('warning-letters')
      .upload(path, file, { upsert: true, contentType: file.type || 'application/pdf' });

    if (uploadError) return { error: uploadError };
    return { data: { path, name: file.name }, success: true, error: null };
  }, 'uploadSignedWarningLetterFile');
};

export const markWarningLetterAcknowledged = async (letterId, { path, name }) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const { data, error } = await supabase
      .from('therapist_warning_letters')
      .update({
        status: 'acknowledged',
        signed_file_path: path,
        signed_file_name: name,
        signed_file_uploaded_at: new Date().toISOString(),
        signed_file_uploaded_by: userId || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', letterId)
      .select()
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'markWarningLetterAcknowledged');
};

export const getWarningLetterSignedFileUrl = async (path) => {
  return safeQuery(async () => {
    if (!path) return { error: { message: 'Path file tidak ditemukan' } };
    const { data, error } = await supabase.storage
      .from('warning-letters')
      .createSignedUrl(path, 60 * 10);

    if (error) return { error };
    return { data: data?.signedUrl, success: true, error: null };
  }, 'getWarningLetterSignedFileUrl');
};

// ============================================
// JOURNAL KNOWLEDGE BASE - Saran Assessment & Klinis AI (RAG)
// ============================================
// Owner menempel isi jurnal/ebook fisioterapi sebagai basis referensi,
// ditandai peruntukannya (document_scope: 'assessment' | 'tindakan' |
// 'both'). Dicari lewat full-text search Postgres oleh
// `soap-assessment-advice` (bantu diagnosa/pemeriksaan, sebelum Assessment
// diisi) dan `soap-clinical-advice` (saran tindakan/latihan, setelah
// Assessment diisi). Lihat supabase/functions/ untuk detail server-side.
export const getJournalDocuments = async () => {
  return safeQuery(async () => {
    const { data: clinicData } = await getCurrentClinic();
    if (!clinicData?.id) return { data: [] };

    const { data, error } = await supabase
      .from('journal_documents')
      .select('*')
      .eq('clinic_id', clinicData.id)
      .order('created_at', { ascending: false });

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getJournalDocuments', { retry: true });
};

// Dipecah per paragraf (baris kosong) supaya potongan tetap koheren, lalu
// paragraf yang kepanjangan dipotong lagi dengan overlap kecil. Tidak ada
// PDF/embedding API lagi di sini — full-text search Postgres yang mencari
// potongan mana yang relevan (lihat match_journal_chunks_fts), jadi
// chunking ini hanya perlu cukup granular untuk sitasi yang berguna.
const CHUNK_TARGET_CHARS = 1500;
const CHUNK_OVERLAP_CHARS = 150;

const chunkJournalText = (rawText) => {
  const paragraphs = rawText.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  const chunks = [];
  for (const paragraph of paragraphs) {
    if (paragraph.length <= CHUNK_TARGET_CHARS) {
      chunks.push(paragraph);
      continue;
    }
    let start = 0;
    while (start < paragraph.length) {
      const end = Math.min(start + CHUNK_TARGET_CHARS, paragraph.length);
      chunks.push(paragraph.slice(start, end));
      if (end >= paragraph.length) break;
      start = end - CHUNK_OVERLAP_CHARS;
    }
  }
  return chunks;
};

export const createJournalDocument = async (content, metadata) => {
  return safeQuery(async () => {
    const trimmedContent = (content || '').trim();
    if (!trimmedContent) return { error: { message: 'Isi jurnal tidak boleh kosong' } };

    const { data: clinicData } = await getCurrentClinic();
    if (!clinicData?.id) return { error: { message: 'Klinik tidak ditemukan' } };

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const chunks = chunkJournalText(trimmedContent);
    if (chunks.length === 0) return { error: { message: 'Tidak ada teks yang bisa diproses dari isi yang ditempel.' } };

    const { data: docRow, error: insertError } = await supabase
      .from('journal_documents')
      .insert({
        clinic_id: clinicData.id,
        title: metadata.title,
        author: metadata.author || null,
        publication_year: metadata.publication_year || null,
        source_language: metadata.source_language || 'en',
        topic_tags: metadata.topic_tags || [],
        document_scope: metadata.document_scope || 'both',
        status: 'ready',
        progress_percent: 100,
        uploaded_by: userId || null,
      })
      .select()
      .single();

    if (insertError) return { error: insertError };

    const chunkRows = chunks.map((chunkContent, idx) => ({
      document_id: docRow.id,
      clinic_id: clinicData.id,
      chunk_index: idx,
      content: chunkContent,
    }));

    const INSERT_BATCH = 100;
    for (let i = 0; i < chunkRows.length; i += INSERT_BATCH) {
      const { error: chunkError } = await supabase.from('journal_chunks').insert(chunkRows.slice(i, i + INSERT_BATCH));
      if (chunkError) {
        // Bersihkan dokumen yang sudah terlanjur dibuat supaya tidak ada
        // entri "ready" tanpa potongan (match_journal_chunks_fts tidak
        // akan pernah menemukannya, tapi lebih baik tidak setengah jadi).
        await supabase.from('journal_documents').delete().eq('id', docRow.id);
        return { error: chunkError };
      }
    }

    return { data: docRow, success: true, error: null };
  }, 'createJournalDocument');
};

export const deleteJournalDocument = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('journal_documents').delete().eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteJournalDocument');
};

// Ubah peruntukan dokumen yang sudah tersimpan (mis. owner salah pilih
// scope saat upload) tanpa perlu menghapus dan menempel ulang isinya.
export const updateJournalDocumentScope = async (id, document_scope) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('journal_documents')
      .update({ document_scope })
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateJournalDocumentScope');
};

export const getSoapClinicalAdvice = async ({ diagnosis, subjective, objective, assessment, plan, is_progress_stalled }) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.functions.invoke('soap-clinical-advice', {
      body: { diagnosis, subjective, objective, assessment, plan, is_progress_stalled },
    });
    if (error) return { error };
    if (data?.error) return { error: { message: data.error } };
    return { data, success: true, error: null };
  }, 'getSoapClinicalAdvice', { timeout: 60000 });
};

// Kebalikan dari getSoapClinicalAdvice: dipanggil SEBELUM Assessment diisi
// (cukup modal Subjective + Objective) untuk bantu terapis merumuskan
// kemungkinan diagnosa, pemeriksaan spesifik, dan hal yang perlu
// dievaluasi — pakai basis jurnal yang ditandai document_scope
// 'assessment' atau 'both'. Lihat supabase/functions/soap-assessment-advice.
export const getSoapAssessmentAdvice = async ({ diagnosis, subjective, objective }) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.functions.invoke('soap-assessment-advice', {
      body: { diagnosis, subjective, objective },
    });
    if (error) return { error };
    if (data?.error) return { error: { message: data.error } };
    return { data, success: true, error: null };
  }, 'getSoapAssessmentAdvice', { timeout: 60000 });
};

export const getFollowUpQueueFiltered = async ({
  status = null,
  follow_up_type = null,
  startDate = null,
  endDate = null
} = {}) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    if (!userRow?.clinic_id) {
      return { data: [], success: true, error: null };
    }

    // Filter langsung pakai follow_up_queue.clinic_id (bukan inner join ke
    // patients.clinic_id) supaya reminder untuk pasien tamu/guest booking
    // (patient_id NULL) tidak ikut hilang — lihat catatan di getFollowUpQueue.
    let query = supabase
      .from('follow_up_queue')
      .select(`
        *,
        patient:patients (
          id,
          full_name,
          phone,
          medical_record_number,
          clinic_id
        )
      `)
      .eq('clinic_id', userRow.clinic_id)
      .order('scheduled_date', { ascending: true });

    if (status) {
      query = query.eq('status', status);
    }

    if (follow_up_type) {
      query = query.eq('follow_up_type', follow_up_type);
    }

    if (startDate) {
      query = query.gte('scheduled_date', startDate);
    }

    if (endDate) {
      query = query.lte('scheduled_date', endDate);
    }

    const { data, error } = await query;

    if (error) return { error };

    return {
      data: data || [],
      success: true,
      error: null
    };

  }, 'getFollowUpQueueFiltered', { retry: true });
};

export const getJadwalQueueFiltered = async ({
  startDate = null,
  endDate = null,
  therapistId = null
} = {}) => {
  return safeQuery(async () => {

    let query = supabase
      .from('appointments')
      .select(`
        *,
        patient:patients (
          id,
          full_name,
          phone,
          medical_record_number
        ),
        therapist:physiotherapists (
          id,
          name,
          phone
        )
      `)
      .order('appointment_date', { ascending: true });

    if (startDate) {
      query = query.gte('appointment_date', `${startDate}T00:00:00`);
    }

    if (endDate) {
      query = query.lte('appointment_date', `${endDate}T23:59:59`);
    }

    if (therapistId) {
      query = query.eq('therapist_id', therapistId);
    }

    const { data, error } = await query;

    if (error) return { error };

    return {
      data: data || [],
      success: true,
      error: null
    };

  }, 'getJadwalQueueFiltered', { retry: true });
};

export const getGeneralSettings = async () => {
  return safeQuery(async () => {

    const { data, error } = await supabase
      .from('general_settings')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) return { error };

    return {
      data: data || {},
      success: true,
      error: null
    };

  }, 'getGeneralSettings', { retry: true });
};

export const getInvoiceSettings = async () => {
  return safeQuery(async () => {

    const { data, error } = await supabase
      .from('invoice_settings')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) return { error };

    return {
      data: data || {},
      success: true,
      error: null
    };

  }, 'getInvoiceSettings', { retry: true });
};
export const getOperationalOptions = async (category) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('operational_options')
      .select('*')
      .eq('category', category)
      .eq('clinic_id', userRow?.clinic_id)
      .order('created_at', { ascending: true });
    if (error) return { error };
    return { data, error: null };
  }, 'getOperationalOptions', { retry: true });
};
export const getAdditionalInfoOptions = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('patient_info_options')
      .select('id, label')
      .eq('is_active', true)
      .eq('clinic_id', userRow?.clinic_id)
      .order('label', { ascending: true });
    if (error) return { error };
    return { data, error: null };
  }, 'getAdditionalInfoOptions', { retry: true });
};
export const generateNickname = async () => ({ data: '' });
export const getPatientInfoOptions = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('patient_info_options')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .order('created_at', { ascending: true });
    if (error) return { error };
    return { data, error: null };
  }, 'getPatientInfoOptions', { retry: true });
};

export const createPatientInfoOption = async (label) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('patient_info_options')
      .insert({
        label: label.trim(),
        is_active: true,
        clinic_id: userRow?.clinic_id
      })
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'createPatientInfoOption');
};

export const updatePatientInfoOption = async (id, label) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('patient_info_options')
      .update({
        label: label.trim(),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'updatePatientInfoOption');
};

export const deletePatientInfoOption = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('patient_info_options')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deletePatientInfoOption');
};
export const createOperationalOption = async (category, label, extra = {}) => {
  invalidateOptionsMapCache(); // label berubah -> buang cache peta opsi
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const payload = {
      category,
      label,
      is_active: true,
      clinic_id: userRow?.clinic_id,
      ...extra
    };
    const { data, error } = await supabase
      .from('operational_options')
      .insert(payload)
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'createOperationalOption');
};
export const updateOperationalOption = async (id, label, extra = {}) => {
  invalidateOptionsMapCache(); // label berubah -> buang cache peta opsi
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('operational_options')
      .update({
        label,
        ...extra
      })
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'updateOperationalOption');
};
export const deleteOperationalOption = async (id) => {
  invalidateOptionsMapCache(); // label berubah -> buang cache peta opsi
  return safeQuery(async () => {
    const { error } = await supabase
      .from('operational_options')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteOperationalOption');
};

// Hapus permanen semua diagnosa NONAKTIF (hasil penggabungan duplikat) milik klinik
// pengguna. Diagnosa nonaktif yang masih dipakai rekap pasien (via ID) dilewati agar
// tidak ada tautan yang putus.
export const purgeInactiveDiagnoses = async () => {
  invalidateOptionsMapCache(); // label berubah -> buang cache peta opsi
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const clinicId = await getCachedClinicId(userId);
    if (!clinicId) return { error: new Error('Klinik tidak ditemukan') };

    const { data: inactive, error: listError } = await supabase
      .from('operational_options')
      .select('id')
      .eq('category', 'diagnosa')
      .eq('clinic_id', clinicId)
      .eq('is_active', false);
    if (listError) return { error: listError };

    const inactiveIds = (inactive || []).map(r => r.id);
    if (inactiveIds.length === 0) return { data: { deleted: 0, skipped: 0 }, error: null };

    const chunk = (arr, size) =>
      Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

    // Cari ID nonaktif yang masih direferensikan oleh rekap harian
    const referenced = new Set();
    for (const ids of chunk(inactiveIds, 20)) {
      const { data: recaps, error: recapError } = await supabase
        .from('daily_recaps')
        .select('diagnosis')
        .eq('clinic_id', clinicId)
        .or(ids.map(id => `diagnosis.cs.["${id}"]`).join(','));
      if (recapError) return { error: recapError };
      (recaps || []).forEach(r => {
        (Array.isArray(r.diagnosis) ? r.diagnosis : []).forEach(v => {
          if (ids.includes(v)) referenced.add(v);
        });
      });
    }

    const deletable = inactiveIds.filter(id => !referenced.has(id));
    let deleted = 0;
    for (const ids of chunk(deletable, 10)) {
      const { data: removed, error: delError } = await supabase
        .from('operational_options')
        .delete()
        .in('id', ids)
        .eq('category', 'diagnosa')
        .eq('clinic_id', clinicId)
        .eq('is_active', false)
        .select('id');
      if (delError) return { error: delError };
      deleted += (removed || []).length;
    }

    return { data: { deleted, skipped: referenced.size }, error: null };
  }, 'purgeInactiveDiagnoses');
};
export const getCurrentClinic = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return { data: null };

    const { data: userRow, error: userErr } = await supabase
      .from('users')
      .select('clinic_id')
      .eq('id', userId)
      .single();
    if (userErr || !userRow?.clinic_id) return { data: null };

    const { data, error } = await supabase
      .from('clinics')
      .select('*')
      .eq('id', userRow.clinic_id)
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'getCurrentClinic');
};

export const getAdmins = async ({ includeInactive = true } = {}) => {
  return safeQuery(async () => {
    const { data: clinicData } = await getCurrentClinic();
    if (!clinicData?.id) return { data: [] };

    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('role', 'admin')
      .eq('clinic_id', clinicData.id)
      .order('created_at', { ascending: false });
    if (error) return { error };
    const rows = includeInactive ? (data || []) : (data || []).filter(u => u.is_active !== false);
    return { data: rows, error: null };
  }, 'getAdmins');
};

export const getOwners = async () => {
  return safeQuery(async () => {
    const { data: clinicData } = await getCurrentClinic();
    if (!clinicData?.id) return { data: [] };

    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('role', 'owner')
      .eq('clinic_id', clinicData.id)
      .order('created_at', { ascending: false });
    if (error) return { error };
    return { data: data || [], error: null };
  }, 'getOwners');
};

export const createAdminAccount = async (payload, password) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const res = await fetch('https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/admin-create-user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionData?.session?.access_token}` },
      body: JSON.stringify({
        email: payload.email,
        password,
        full_name: payload.full_name,
        phone: payload.phone,
        role: payload.role,
        clinic_id: payload.clinic_id,
      }),
    });
    const result = await res.json();
    if (!res.ok) return { error: { message: result.error || 'Gagal membuat akun' } };
    return { data: result, error: null };
  }, 'createAdminAccount');
};
export const getBadgesByOwner = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();

    if (!sessionData?.session?.user) {
      return { data: [], error: { message: "User not authenticated" } };
    }

    const userId = sessionData.session.user.id;

    const { data, error } = await supabase
      .from('therapist_badges_master')
      .select('*')
      .or(`owner_id.eq.${userId},owner_id.is.null`)
      .eq('is_active', true)
      .order('created_at', { ascending: true });

    if (error) return { error };

    return { data: data || [], error: null };
  }, 'getBadgesByOwner', { retry: true });
};
// ============================================
// BADGES
// ============================================

export const createBadge = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();

    if (!sessionData?.session?.user) {
      return { error: { message: "User not authenticated" } };
    }

    const userId = sessionData.session.user.id;

    const { data, error } = await supabase
      .from('therapist_badges_master')
      .insert({
        label: payload.label,
        color: payload.color,
        owner_id: userId,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { error };

    return { data, error: null };
  }, 'createBadge', { retry: true });
};


export const updateBadge = async (id, payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('therapist_badges_master')
      .update({
        label: payload.label,
        color: payload.color,
        is_active: payload.is_active ?? true,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) return { error };

    return { data, error: null };
  }, 'updateBadge', { retry: true });
};


export const deleteBadge = async (id) => {
  return safeQuery(async () => {

    // 1️⃣ Soft delete badge
    const { error } = await supabase
      .from('therapist_badges_master')
      .update({
        is_active: false,
        updated_at: new Date().toISOString()
      })
      .eq('id', id);

    if (error) return { error };

    // 2️⃣ Optional: remove badge from all therapists (cleanup)
    const { data: therapists } = await supabase
      .from('physiotherapists')
      .select('id, badges');

    if (therapists) {
      for (const therapist of therapists) {
        if (Array.isArray(therapist.badges) && therapist.badges.includes(id)) {
          const updatedBadges = therapist.badges.filter(b => b !== id);

          await supabase
            .from('physiotherapists')
            .update({ badges: updatedBadges })
            .eq('id', therapist.id);
        }
      }
    }

    return { data: true, error: null };
  }, 'deleteBadge', { retry: true });
};
export const getTherapistSchedules = async (therapistId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('therapist_schedules')
      .select(`
        *,
        therapist_slots (*)
      `)
      .eq('therapist_id', therapistId)
      .eq('is_active', true);
    if (error) return { error };
    return { data, error: null };
  }, 'getTherapistSchedules', { retry: true });
};
// Jadwal pengganti izin (therapist_extra_shifts) yang sudah disetujui; dipakai untuk menandai
// hari libur mingguan yang diganti kerja.
// Tukar jadwal Minggu yang disetujui milik terapis (sebagai yang izin maupun pengganti), untuk nama rekan.
export const getTherapistApprovedSundaySwaps = async (therapistId) => {
  const { data, error } = await supabase
    .from('therapist_sunday_swap_requests')
    .select('id, therapist_id, therapist_name, substitute_id, substitute_name, time_off_id')
    .eq('status', 'approved')
    .or(`therapist_id.eq.${therapistId},substitute_id.eq.${therapistId}`);
  return { data: data || [], error };
};

export const getTherapistExtraShifts = async (therapistId) => {
  const { data, error } = await supabase
    .from('therapist_extra_shifts')
    .select('shift_date, start_time, end_time, leave_request_id, sunday_swap_id, therapist_leave_requests(is_partial)')
    .eq('therapist_id', therapistId)
    .order('shift_date', { ascending: true });
  // `replaces_partial_leave`: pengganti dari izin parsial. Hari pengganti itu tidak dihitung hari masuk
  // (hari izin parsialnya yang dihitung masuk); pengganti izin seharian dihitung masuk.
  const rows = (data || []).map(({ therapist_leave_requests: req, ...e }) => ({ ...e, replaces_partial_leave: req?.is_partial === true }));
  return { data: rows, error };
};

// Jatah libur mingguan (hari Senin) yang diabaikan karena izin / libur nasional di hari Minggu sebelumnya.
export const getWeeklyOffWaivers = async (therapistId) => {
  const { data, error } = await supabase
    .from('therapist_weekly_off_waivers')
    .select('id, sunday_date, off_date, reason, original_reason')
    .eq('therapist_id', therapistId)
    .order('off_date', { ascending: false });
  return { data: data || [], error };
};

// Hari libur nasional klinik (dikelola owner). Yang jatuh di hari Minggu membatalkan libur mingguan hari Senin.
export const getNationalHolidays = async () => {
  const { data, error } = await supabase
    .from('national_holidays')
    .select('id, holiday_date, name')
    .order('holiday_date', { ascending: true });
  return { data: data || [], error };
};

export const addNationalHoliday = async ({ holidayDate, name }) => {
  const { error } = await supabase.from('national_holidays').insert({ holiday_date: holidayDate, name: name.trim() });
  return { error };
};

export const deleteNationalHoliday = async (id) => {
  const { error } = await supabase.from('national_holidays').delete().eq('id', id);
  return { error };
};

export const getTherapistTimeOff = async (therapistId) => {
  return safeQuery(async () => {

    const { data, error } = await supabase
      .from('therapist_time_off')
      .select('*')
      .eq('therapist_id', therapistId)
      .order('start_date', { ascending: false });

    if (error) return { error };

    return { data, error: null };

  }, 'getTherapistTimeOff');
};

// Jatah cuti tahunan per terapis (hari kerja per periode), berlaku sama untuk semua terapis
export const ANNUAL_LEAVE_QUOTA_DAYS = 12;
const MS_PER_DAY = 1000 * 60 * 60 * 24;

// Hitung periode cuti berjalan berbasis tanggal masuk kerja (anniversary date), bukan tahun kalender.
// Periode pertama (dari join_date sampai anniversary berikutnya) diberi kuota pro-rata jika kurang dari 1 tahun penuh.
export const getTherapistAnnualLeaveBalance = async (therapistId, referenceDate = new Date()) => {
  return safeQuery(async () => {
    const { data: therapist, error: therapistError } = await supabase
      .from('physiotherapists')
      .select('join_date')
      .eq('id', therapistId)
      .single();

    if (therapistError) return { error: therapistError };

    const ref = new Date(referenceDate);
    const joinDate = therapist?.join_date ? new Date(therapist.join_date) : null;

    let periodStart;
    if (joinDate && !isNaN(joinDate.getTime())) {
      periodStart = new Date(joinDate);
      periodStart.setFullYear(ref.getFullYear());
      if (periodStart > ref) periodStart.setFullYear(periodStart.getFullYear() - 1);
      if (periodStart < joinDate) periodStart = new Date(joinDate);
    } else {
      // Fallback ke tahun kalender jika join_date tidak tersedia
      periodStart = new Date(ref.getFullYear(), 0, 1);
    }

    const periodEnd = new Date(periodStart);
    periodEnd.setFullYear(periodEnd.getFullYear() + 1);
    periodEnd.setDate(periodEnd.getDate() - 1);

    const toISO = (d) => d.toISOString().slice(0, 10);
    const periodStartISO = toISO(periodStart);
    const periodEndISO = toISO(periodEnd);

    // Terapis baru (tahun pertama di Kaffah, belum genap 1 tahun sejak join_date atau
    // MOU yang berlaku masih periode ke-1) belum mendapat jatah cuti tahunan.
    const isFirstPeriodByJoinDate = !!joinDate && !isNaN(joinDate.getTime()) && periodStart.getTime() === joinDate.getTime();

    const refISO = toISO(ref);
    const { data: activeMou } = await supabase
      .from('therapist_mou_documents')
      .select('period_number')
      .eq('physiotherapist_id', therapistId)
      .lte('period_start', refISO)
      .gte('period_end', refISO)
      .order('period_start', { ascending: false })
      .limit(1)
      .maybeSingle();
    const isFirstPeriodByMou = (activeMou?.period_number ?? 0) === 1;

    const quota = (isFirstPeriodByJoinDate || isFirstPeriodByMou) ? 0 : ANNUAL_LEAVE_QUOTA_DAYS;

    const { data, error } = await supabase
      .from('therapist_time_off')
      .select('id, start_date, end_date, start_time, end_time, reason')
      .eq('therapist_id', therapistId)
      .eq('leave_type', 'annual')
      .lte('start_date', periodEndISO)
      .gte('end_date', periodStartISO)
      .order('start_date', { ascending: true });

    if (error) return { error };

    const usedDays = (data || []).reduce((total, row) => {
      // Cuti parsial (dengan jam mulai/selesai) dihitung setengah hari
      if (row.start_time && row.end_time) return total + 0.5;

      const start = new Date(Math.max(new Date(row.start_date), periodStart));
      const end = new Date(Math.min(new Date(row.end_date), periodEnd));
      const days = Math.round((end - start) / MS_PER_DAY) + 1;
      return total + Math.max(days, 0);
    }, 0);

    const remaining = Math.max(quota - usedDays, 0);

    return {
      data: { quota, isFirstYear: quota === 0, used: usedDays, remaining, periodStart: periodStartISO, periodEnd: periodEndISO, entries: data || [] },
      error: null
    };
  }, 'getTherapistAnnualLeaveBalance');
};
// Uang cuti tahunan: sisa cuti x tarif ini, dibayarkan di slip gaji bulan
// terakhir MOU bagi terapis yang sudah masuk tahun ke-2 (MOU ke-2 dst).
export const ANNUAL_LEAVE_PAYOUT_PER_DAY = 100000;

// Cari MOU (tahun ke-2 ke atas) yang berakhir di bulan slip gaji ini. Siklus
// gaji 28-27, sedangkan MOU lama ada yang berakhir di akhir bulan (mis. 31 Okt),
// jadi dicocokkan per bulan-tahun dari periode selesai payroll — slip yang
// ditutup tgl 27 Okt adalah slip terakhir untuk MOU yang berakhir 31 Okt.
export const getAnnualLeavePayoutInfo = async (therapistId, payrollPeriodStart, payrollPeriodEnd) => {
  return safeQuery(async () => {
    if (!therapistId || !payrollPeriodStart || !payrollPeriodEnd) return { data: null };
    const monthStart = `${payrollPeriodEnd.slice(0, 7)}-01`;
    const [y, m] = payrollPeriodEnd.slice(0, 7).split('-').map(Number);
    const monthEnd = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);

    const { data: mou, error } = await supabase
      .from('therapist_mou_documents')
      .select('period_number, period_start, period_end, status')
      .eq('physiotherapist_id', therapistId)
      .gte('period_number', 2)
      .gte('period_end', monthStart > payrollPeriodStart ? monthStart : payrollPeriodStart)
      .lte('period_end', monthEnd)
      .order('period_end', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) return { error };
    if (!mou) return { data: null };

    const { data: balance, error: balanceError } = await getTherapistAnnualLeaveBalance(therapistId, payrollPeriodEnd);
    if (balanceError) return { error: balanceError };

    const remaining = balance?.remaining || 0;
    return {
      data: {
        mou,
        quota: balance?.quota || 0,
        used: balance?.used || 0,
        remaining,
        ratePerDay: ANNUAL_LEAVE_PAYOUT_PER_DAY,
        amount: remaining * ANNUAL_LEAVE_PAYOUT_PER_DAY,
      },
      error: null,
    };
  }, 'getAnnualLeavePayoutInfo');
};
export const savePhysiotherapist = async (payload) => {
  return safeQuery(async () => {
    if (!payload?.id) {
      return { error: { message: "Therapist ID is required" } };
    }

    const { data, error } = await supabase
      .from('physiotherapists')
      .update({
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        bio: payload.bio,
        specialization: payload.specialization,
        avatar_url: payload.avatar_url,
        is_active: payload.is_active,
        services: payload.services || [],
        salary_scheme: payload.salary_scheme,
        base_salary: payload.base_salary,
        transport_per_day: payload.transport_per_day,
        period_start_day: payload.period_start_day,
        period_end_day: payload.period_end_day,
        complaint_tags: payload.complaint_tags || [],
        show_on_landing: payload.show_on_landing,
        show_on_booking: payload.show_on_booking,
        remuneration_enabled: payload.remuneration_enabled,
        badges: payload.badges || [],
        theme_color: payload.theme_color || null,
        signature_url: payload.signature_url || null,
        join_date: payload.join_date || null,
        birth_place: payload.birth_place || null,
        birth_date: payload.birth_date || null,
        license_number: payload.license_number || null,
        gender: payload.gender || null,
        updated_at: new Date().toISOString()
      })
      .eq('id', payload.id)
      .select()
      .single();

    if (error) return { error };

    return { data, error: null };
  }, 'savePhysiotherapist', { retry: true });
};

// Identitas SATUSEHAT nakes (NIK + IHS Practitioner). Disimpan di tabel terpisah
// karena physiotherapists dibaca halaman publik; RLS hanya untuk owner/admin.
export const getTherapistSatusehat = async (therapistId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('physiotherapist_satusehat')
      .select('nik, ihs_number')
      .eq('physiotherapist_id', therapistId)
      .maybeSingle();
    if (error) return { error };
    return { data: data || { nik: '', ihs_number: '' }, error: null };
  }, 'getTherapistSatusehat');
};

export const saveTherapistSatusehat = async (therapistId, clinicId, { nik, ihs_number }) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('physiotherapist_satusehat')
      .upsert({
        physiotherapist_id: therapistId,
        clinic_id: clinicId,
        nik: nik || null,
        ihs_number: ihs_number || null,
        updated_at: new Date().toISOString()
      }, { onConflict: 'physiotherapist_id' })
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'saveTherapistSatusehat');
};

// ============================================
// SOAP LOCK (physiotherapist appointment lock based on unfilled SOAP)
// ============================================

export const getSoapLockSettings = async () => {
  return safeQuery(async () => {
    const { data: clinic } = await getCurrentClinic();
    if (!clinic?.id) return { data: null, error: null };

    const { data, error } = await supabase
      .from('soap_lock_settings')
      .select('*')
      .eq('clinic_id', clinic.id)
      .maybeSingle();

    if (error) return { error };

    if (data) return { data, error: null };

    // No row yet for this clinic (e.g. brand new clinic) — create a
    // disabled-by-default row so it never activates unexpectedly.
    const { data: created, error: createError } = await supabase
      .from('soap_lock_settings')
      .insert({ clinic_id: clinic.id, enabled: false, threshold_count: 5, period_days: 7 })
      .select()
      .single();

    if (createError) return { error: createError };
    return { data: created, error: null };
  }, 'getSoapLockSettings');
};

export const saveSoapLockSettings = async ({ enabled, threshold_count }) => {
  return safeQuery(async () => {
    const { data: clinic } = await getCurrentClinic();
    if (!clinic?.id) return { error: { message: 'Clinic tidak ditemukan' } };

    const { data, error } = await supabase
      .from('soap_lock_settings')
      .upsert(
        {
          clinic_id: clinic.id,
          enabled,
          threshold_count,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'clinic_id' }
      )
      .select()
      .single();

    if (error) return { error };
    return { data, error: null };
  }, 'saveSoapLockSettings');
};

export const getClinicTherapistsSoapLockStatus = async () => {
  return safeQuery(async () => {
    const { data: clinic } = await getCurrentClinic();
    if (!clinic?.id) return { data: [], error: null };

    const { data, error } = await supabase.rpc('get_clinic_therapists_soap_lock_status', {
      p_clinic_id: clinic.id
    });

    if (error) return { error };
    return { data: data || [], error: null };
  }, 'getClinicTherapistsSoapLockStatus');
};

export const getTherapistSoapLockStatus = async (therapistId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('get_therapist_soap_lock_status', {
      p_therapist_id: therapistId
    });

    if (error) return { error };
    return { data: Array.isArray(data) ? data[0] : data, error: null };
  }, 'getTherapistSoapLockStatus');
};

export const updateTherapistSoapLockOverride = async (therapistId, {
  soap_lock_exempt,
  soap_lock_custom_enabled,
  soap_lock_threshold_count,
  soap_lock_age_rule_enabled,
  soap_lock_max_age_days
}) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('physiotherapists')
      .update({
        soap_lock_exempt,
        soap_lock_custom_enabled,
        soap_lock_threshold_count,
        soap_lock_age_rule_enabled,
        soap_lock_max_age_days
      })
      .eq('id', therapistId)
      .select()
      .single();

    if (error) return { error };
    return { data, error: null };
  }, 'updateTherapistSoapLockOverride');
};

export const setTherapistManualUnlock = async (therapistId, unlock, { note, byName } = {}) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('physiotherapists')
      .update({
        soap_lock_manual_unlock: unlock,
        soap_lock_manual_unlock_note: unlock ? (note || null) : null,
        soap_lock_manual_unlock_by_name: unlock ? (byName || null) : null,
        soap_lock_manual_unlock_at: unlock ? new Date().toISOString() : null
      })
      .eq('id', therapistId)
      .select()
      .single();

    if (error) return { error };
    return { data, error: null };
  }, 'setTherapistManualUnlock');
};

export const createTherapistAccount = async (payload, password) => {
  return safeQuery(async () => {

    if (!payload?.email || !password) {
      return { error: { message: "Email dan password wajib diisi" } };
    }

    // 1️⃣ Insert ke physiotherapists DULU (sesi owner masih aktif)
    const { data, error } = await supabase
      .from('physiotherapists')
      .insert({
        clinic_id: payload.clinic_id,
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        bio: payload.bio,
        specialization: payload.specialization,
        avatar_url: payload.avatar_url,
        is_active: payload.is_active ?? true,
        services: payload.services || [],
        salary_scheme: payload.salary_scheme,
        base_salary: payload.base_salary,
        transport_per_day: payload.transport_per_day,
        period_start_day: payload.period_start_day,
        period_end_day: payload.period_end_day,
        complaint_tags: payload.complaint_tags || [],
        show_on_landing: payload.show_on_landing,
        show_on_booking: payload.show_on_booking,
        remuneration_enabled: payload.remuneration_enabled ?? true,
        badges: payload.badges || [],
        theme_color: payload.theme_color || null,
        signature_url: payload.signature_url || null,
        join_date: payload.join_date || null,
        birth_place: payload.birth_place || null,
        birth_date: payload.birth_date || null,
        license_number: payload.license_number || null,
        gender: payload.gender || null,
        created_at: new Date().toISOString()
      })
      .select()
      .single();

    if (error) return { error };

    // 2️⃣ Buat auth user via RPC (tidak mengganti sesi aktif).
    // RPC ini juga mengisi role/clinic_id/phone di public.users sendiri
    // (SECURITY DEFINER, jadi tidak terhalang RLS).
    const { error: authError } = await supabase.rpc('create_auth_user_for_therapist', {
      p_email: payload.email,
      p_password: password,
      p_therapist_id: data.id
    });

    if (authError) {
      // Data terapis sudah tersimpan, tapi akun login gagal dibuat — laporkan ke caller.
      return { data, error: authError };
    }

    return { data, error: null };

  }, 'createTherapistAccount', { retry: false });
};
// Menggabungkan akun owner & terapis: dipakai saat owner sebuah klinik adalah
// terapis itu sendiri, supaya tidak perlu akun login terpisah. Insert
// langsung ke physiotherapists dengan user_id = id akun owner (bukan
// membuat auth user baru seperti createTherapistAccount) — RLS
// (owner_admin_manage_physiotherapists) sudah mengizinkan super_admin dan
// owner/admin klinik yang sama untuk insert baris physiotherapists ini.
export const linkOwnerAsTherapist = async (payload) => {
  return safeQuery(async () => {
    if (!payload?.user_id || !payload?.clinic_id || !payload?.name) {
      return { error: { message: "Data owner tidak lengkap" } };
    }
    const { data, error } = await supabase
      .from('physiotherapists')
      .insert({
        clinic_id: payload.clinic_id,
        user_id: payload.user_id,
        name: payload.name,
        email: payload.email || null,
        phone: payload.phone || null,
        specialization: payload.specialization || null,
        is_active: true,
        remuneration_enabled: true,
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) return { error };
    return { data, error: null };
  }, 'linkOwnerAsTherapist', { retry: false });
};

// Untuk klinik yang sebelumnya sudah punya baris physiotherapists +
// login terpisah (dibuat lewat createTherapistAccount), tapi ternyata
// terapis itu adalah owner sendiri: pindahkan baris physiotherapists yang
// SUDAH ADA (beserta seluruh riwayat SOAP/appointment/payroll-nya) ke akun
// owner, alih-alih membuat profil kosong baru. Login lama otomatis
// dinonaktifkan (is_active=false, bukan dihapus) supaya tidak ada dua
// akun aktif untuk orang yang sama; get_my_role()/get_my_clinic_id()
// sudah menganggap is_active=false sebagai "tanpa role", dan LoginPage
// menolak login akun yang is_active-nya false.
export const reassignTherapistToOwner = async (physiotherapistId, ownerUserId) => {
  return safeQuery(async () => {
    const { data: physio, error: fetchError } = await supabase
      .from('physiotherapists')
      .select('id, user_id')
      .eq('id', physiotherapistId)
      .single();
    if (fetchError) return { error: fetchError };

    const previousUserId = physio.user_id;

    const { data, error } = await supabase
      .from('physiotherapists')
      .update({ user_id: ownerUserId })
      .eq('id', physiotherapistId)
      .select()
      .single();
    if (error) return { error };

    if (previousUserId && previousUserId !== ownerUserId) {
      const { error: deactivateError } = await supabase
        .from('users')
        .update({ is_active: false })
        .eq('id', previousUserId);
      if (deactivateError) {
        return {
          data,
          error: { message: `Profil terapis berhasil dipindah ke owner, tapi gagal menonaktifkan login lamanya: ${deactivateError.message}` },
        };
      }
    }

    return { data, error: null };
  }, 'reassignTherapistToOwner', { retry: false });
};

// Kebalikan reassignTherapistToOwner: pisahkan profil terapis dari akun owner
// dan kembalikan ke akun login terapis (role 'therapist') yang dipilih.
// Profil (beserta riwayat SOAP/appointment/payroll) dipindah, profil diaktifkan,
// dan login terapisnya diaktifkan kembali. Akun owner tetap utuh tanpa profil terapis.
export const separateTherapistFromOwner = async (physiotherapistId, therapistUserId) => {
  return safeQuery(async () => {
    const { data: target, error: targetError } = await supabase
      .from('users')
      .select('id, role')
      .eq('id', therapistUserId)
      .single();
    if (targetError) return { error: targetError };
    if (target.role?.toLowerCase() !== 'therapist') {
      return { error: { message: 'Akun tujuan harus berperan terapis.' } };
    }

    const { data, error } = await supabase
      .from('physiotherapists')
      .update({ user_id: therapistUserId, is_active: true })
      .eq('id', physiotherapistId)
      .select()
      .single();
    if (error) return { error };

    const { error: activateError } = await supabase
      .from('users')
      .update({ is_active: true })
      .eq('id', therapistUserId);
    if (activateError) {
      return {
        data,
        error: { message: `Profil terapis berhasil dipisahkan, tapi gagal mengaktifkan login terapis: ${activateError.message}` },
      };
    }

    return { data, error: null };
  }, 'separateTherapistFromOwner', { retry: false });
};

// Aktif/nonaktifkan kembali profil terapis milik owner (soal seperti soft
// delete terapis biasa) tanpa menghapus baris physiotherapists-nya, supaya
// riwayat SOAP/appointment/payroll yang sudah terhubung tetap aman.
export const setOwnerTherapistActive = async (physiotherapistId, isActive) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('physiotherapists')
      .update({ is_active: isActive })
      .eq('id', physiotherapistId);
    if (error) return { error };
    return { data: true, error: null };
  }, 'setOwnerTherapistActive');
};

export const deletePhysiotherapist = async (id) => {
  return safeQuery(async () => {

    // Soft delete saja
    const { error } = await supabase
      .from('physiotherapists')
      .update({ is_active: false })
      .eq('id', id);

    if (error) return { error };

    return { data: true, error: null };

  }, 'deletePhysiotherapist');
};
export const uploadTherapistPhoto = async (file) => {
  return safeQuery(async () => {

    if (!file) {
      return { error: { message: "File tidak ditemukan" } };
    }

    const uploadFile = await prepareImageForUpload(file);
    const fileExt = uploadFile.name.split('.').pop();
    const fileName = `${Date.now()}-${Math.random().toString(36).substring(2)}.${fileExt}`;
    const filePath = `avatars/${fileName}`;

    // 1️⃣ Upload ke bucket therapist-photos
    const { error: uploadError } = await supabase.storage
      .from('therapist-photos')
      .upload(filePath, uploadFile, {
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) return { error: uploadError };

    // 2️⃣ Ambil public URL
    const { data: publicUrlData } = supabase.storage
      .from('therapist-photos')
      .getPublicUrl(filePath);

    return {
      url: publicUrlData.publicUrl,
      error: null
    };

  }, 'uploadTherapistPhoto', { retry: false });
};

export const addTherapistTimeOff = async (payload) => {
  return safeQuery(async () => {
    console.log("Preparing to add Therapist Time Off with original payload:", payload);

    // Get current user for tracking
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    // Construct the database payload specifically to avoid array wrap issues
    const dbPayload = {
      therapist_id: payload.therapist_id,
      start_date: payload.start_date,
      end_date: payload.end_date,
      reason: payload.reason || null,
      leave_type: payload.leave_type || 'other',
      start_time: payload.start_time || null,
      end_time: payload.end_time || null,
      created_by: userId || null
    };

    console.log("Database Insert Payload (Object):", dbPayload);

    // Using object syntax (not array) for single insertion
    const { data, error } = await supabase
      .from('therapist_time_off')
      .insert(dbPayload)
      .select()
      .single();

    if (error) {
      console.error("Supabase insert error in addTherapistTimeOff:", error);
      throw new Error(`Gagal menyimpan data cuti: ${error.message || error.details || 'Terjadi kesalahan tidak diketahui.'}`);
    }

    console.log("Successfully inserted time off:", data);
    return { data, error: null };
  }, 'addTherapistTimeOff');
};

export const updateTherapistTimeOff = async (id, { reason, leave_type }) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('therapist_time_off')
      .update({ reason: reason || null, leave_type: leave_type || 'other' })
      .eq('id', id)
      .select()
      .single();

    if (error) return { error };

    return { data, error: null };
  }, 'updateTherapistTimeOff');
};

export const deleteTherapistTimeOff = async (id) => {
  return safeQuery(async () => {

    const { error } = await supabase
      .from('therapist_time_off')
      .delete()
      .eq('id', id);

    if (error) return { error };

    return { data: true, error: null };

  }, 'deleteTherapistTimeOff');
};

// ============================================
// THERAPIST SCHEDULE OVERRIDES (one-off date-specific shift changes,
// separate from the recurring weekly template in therapist_schedules)
// ============================================

export const getTherapistScheduleOverrides = async (therapistId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('therapist_schedule_overrides')
      .select('*')
      .eq('therapist_id', therapistId)
      .order('override_date', { ascending: false });
    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getTherapistScheduleOverrides');
};

export const upsertTherapistScheduleOverride = async ({ therapist_id, override_date, start_time, end_time, capacity, slot_duration_minutes, gap_minutes, note }) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const { data, error } = await supabase
      .from('therapist_schedule_overrides')
      .upsert(
        {
          therapist_id,
          override_date,
          start_time,
          end_time: end_time || null,
          capacity: capacity || 1,
          slot_duration_minutes: slot_duration_minutes || 60,
          gap_minutes: gap_minutes ?? 0,
          note: note || null,
          created_by: userId || null,
        },
        { onConflict: 'therapist_id,override_date' }
      )
      .select()
      .single();
    if (error) return { error };

    // Bring any already-saved attendance row for this exact therapist+date
    // in sync with the new override, instead of leaving it on the stale
    // status/expected time it was imported with.
    await recalculateAttendanceForTherapistDate(therapist_id, override_date);

    return { data, success: true, error: null };
  }, 'upsertTherapistScheduleOverride');
};

export const deleteTherapistScheduleOverride = async (id) => {
  return safeQuery(async () => {
    const { data: existing } = await supabase
      .from('therapist_schedule_overrides')
      .select('therapist_id, override_date')
      .eq('id', id)
      .maybeSingle();

    const { error } = await supabase.from('therapist_schedule_overrides').delete().eq('id', id);
    if (error) return { error };

    // Removing the override means that date reverts to the weekly
    // schedule — recompute so any saved attendance row reflects that too.
    if (existing) await recalculateAttendanceForTherapistDate(existing.therapist_id, existing.override_date);

    return { data: true, success: true, error: null };
  }, 'deleteTherapistScheduleOverride');
};

export const createTherapistSchedule = async (payload) => {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user) {
        return { 
            success: false, 
            error: { 
                code: 'UNAUTHORIZED', 
                message: 'User is not authenticated. Please log in.' 
            } 
        };
    }

    const validation = validateSchedulePayload(payload);
    if (!validation.valid) {
        return { 
            success: false, 
            error: { 
                code: 'VALIDATION_ERROR', 
                message: 'Validation failed: ' + validation.errorString 
            } 
        };
    }

    const { data, error } = await supabase
      .from('therapist_schedules')
      .insert([payload])
      .select()
      .single();

    if (error) {
      let customMessage = error.message;
      let code = error.code || 'DB_ERROR';

      if (error.code === '42501' || error.message?.toLowerCase().includes('policy')) {
         customMessage = "Anda tidak memiliki izin untuk menyimpan jadwal. Hubungi administrator.";
         code = 'RLS_ERROR';
      } else if (error.code === '23503') { 
         customMessage = "Terapis atau klinik tidak ditemukan dalam database.";
         code = 'FK_ERROR';
      } else if (error.code === '23505') { 
         customMessage = "Jadwal serupa sudah ada.";
         code = 'UNIQUE_CONSTRAINT_ERROR';
      } else if (error.code === '23502') { 
         customMessage = "Data tidak lengkap. Mohon isi semua field wajib.";
         code = 'NOT_NULL_ERROR';
      }

      return { 
        success: false, 
        error: { 
          code: code,
          message: customMessage,
          details: error.details || error.hint || null,
          originalError: error
        }
      };
    }

    return { success: true, data: data || null, error: null };

  } catch (err) {
    return { 
      success: false, 
      error: { 
        code: 'UNEXPECTED_ERROR',
        message: err.message || "Terjadi kesalahan yang tidak terduga.",
        details: err.stack
      }
    };
  }
};

export const deleteTherapistSchedule = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('therapist_schedules')
      .delete()
      .eq('id', id);

    if (error) return { error };

    return { data: true, error: null };
  }, 'deleteTherapistSchedule');
};
// ============================================
// THERAPIST TARGET (FIXED - NO MORE DUMMY)
// ============================================


// 🔹 GET ALL TARGETS
export const getAllTherapistTargets = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('therapist_targets')
      .select(`
        *,
        therapist:physiotherapists (
          id,
          name
        )
      `)
      .eq('clinic_id', userRow?.clinic_id)
      .order('created_at', { ascending: false });

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'getAllTherapistTargets', { retry: true });
};


// 🔹 CREATE TARGET (DIRECT INSERT)
export const createTherapistTarget = async (payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('therapist_targets')
      .insert({
        clinic_id: payload.clinic_id || null,
        therapist_id: payload.therapist_id,
        start_date: payload.start_date,
        end_date: payload.end_date,
        target_visits: payload.target_visits,
        excluded_patient_types: payload.excluded_patient_types || []
      })
      .select()
      .single();

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'createTherapistTarget');
};


// 🔹 UPDATE TARGET (RPC)
export const updateTherapistTarget = async (id, payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase.rpc('update_therapist_target', {
      p_target_id: id,
      p_target_visits: payload.target_visits,
      p_start_date: payload.start_date,
      p_end_date: payload.end_date,
      p_excluded_patient_types: payload.excluded_patient_types || []
    });

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'updateTherapistTarget');
};


// 🔹 DELETE TARGET (RPC)
export const deleteTherapistTarget = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.rpc('delete_therapist_target', {
      p_target_id: id
    });

    if (error) return { error };

    return { data: true, success: true, error: null };
  }, 'deleteTherapistTarget');
};


// 🔹 GET TARGET PROGRESS (RPC)
export const getTherapistTargetProgress = async (therapistId, startDate, endDate) => {
  return safeQuery(async () => {

    // 1. Ambil data target dari DB
    const { data: targetData, error: targetError } = await supabase
      .from('therapist_targets')
      .select('*')
      .eq('therapist_id', therapistId)
      .eq('start_date', startDate)
      .eq('end_date', endDate)
      .maybeSingle();

    if (targetError) return { error: targetError };

    const targetVisits = targetData?.target_visits || 0;
    const excludedTypes = targetData?.excluded_patient_types || [];

    // 2. Ambil recaps dalam periode, filter excluded types
    let query = supabase
      .from('daily_recaps')
      .select('id, patient_type')
      .eq('therapist_id', therapistId)
      .gte('recap_date', startDate)
      .lte('recap_date', endDate);

    const { data: recaps, error: recapsError } = await query;
    if (recapsError) return { error: recapsError };

    // 3. Filter recap yang bukan excluded type
    const filteredRecaps = (recaps || []).filter(r => {
      if (excludedTypes.length === 0) return true;
      return !excludedTypes.includes(r.patient_type);
    });

    const actualVisits = filteredRecaps.length;
    const achievement = targetVisits > 0 
      ? Math.round((actualVisits / targetVisits) * 100) 
      : 0;

    const status = achievement >= 100 ? 'TERCAPAI' 
      : achievement >= 50 ? 'BELUM TERCAPAI' 
      : 'PERLU EVALUASI';

    return {
      data: {
        target_visits: targetVisits,
        actual_visits: actualVisits,
        achievement_percentage: achievement,
        start_date: startDate,
        end_date: endDate,
        excluded_patient_types: excludedTypes,
        status
      },
      success: true,
      error: null
    };

  }, 'getTherapistTargetProgress');
};


// 🔹 GET ACTIVE TARGET (RPC)
export const getActiveTherapistTarget = async (therapistId) => {
  return safeQuery(async () => {

    const today = getTodayWITA();

    const { data, error } = await supabase
      .from('therapist_targets')
      .select('*')
      .eq('therapist_id', therapistId)
      .lte('start_date', today)
      .gte('end_date', today)
      .maybeSingle();

    if (error) return { error };

    return {
      data: data || null,
      success: true,
      error: null
    };

  }, 'getActiveTherapistTarget');
};
export const getTherapistLeaveStatus = async (therapistId, date) => {
  return safeQuery(async () => {
    const dateStr = format(date, 'yyyy-MM-dd');
    const { data, error } = await supabase
      .from('therapist_time_off')
      .select('*')
      .eq('therapist_id', therapistId)
      .lte('start_date', dateStr)
      .gte('end_date', dateStr)
      // Izin parsial (jam tertentu) tidak menutup seluruh hari; slotnya sudah
      // ditandai tertutup per jam oleh RPC slot.
      .is('start_time', null)
      .limit(1)
      .maybeSingle();

    if (error) return { error };

    if (data) {
        return { isOnLeave: true, reason: data.reason, endDate: data.end_date };
    }
    return { isOnLeave: false };
  }, 'getTherapistLeaveStatus');
};
export const getClinicTherapistTargets = async (clinicId) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('therapist_targets')
      .select(`
        *,
        therapist:physiotherapists (
          id,
          name
        )
      `)
      .order('created_at', { ascending: false });

    if (error) return { error };

    return { data, success: true, error: null };
  }, 'getClinicTherapistTargets', { retry: true });
};
export const fetchTotalSessions = async (startDate, endDate) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('daily_recaps')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', userRow?.clinic_id);

    if (startDate) {
      query = query.gte('recap_date', startDate);
    }

    if (endDate) {
      query = query.lte('recap_date', endDate);
    }

    const { count, error } = await query;

    if (error) return { error };

    return { data: count || 0 };
  }, 'fetchTotalSessions');
};
// Jumlah sesi periode yang terkait paket (punya package_tracking_id).
// Sesi non paket = total sesi - sesi paket.
export const fetchPackageSessionsCount = async (startDate, endDate) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const clinicId = await getCachedClinicId(userId);

    let query = supabase
      .from('daily_recaps')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)
      .not('package_tracking_id', 'is', null);

    if (startDate) query = query.gte('recap_date', startDate);
    if (endDate) query = query.lte('recap_date', endDate);

    const { count, error } = await query;
    if (error) return { error };
    return { data: count || 0 };
  }, 'fetchPackageSessionsCount');
};
// ============================
// TODAY SESSIONS
// ============================
export const fetchTodaySessions = async () => {
  return safeQuery(async () => {
    const today = getTodayWITA();

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { count, error } = await supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', userRow?.clinic_id)
      .gte('appointment_date', `${today}T00:00:00`)
      .lte('appointment_date', `${today}T23:59:59`)
      .in('status', ['confirmed', 'rescheduled', 'ongoing', 'completed']);

    if (error) return { error };

    return { data: count || 0 };
  }, 'fetchTodaySessions');
};

// ============================
// ONGOING SESSIONS
// ============================
export const fetchOngoingSessions = async () => {
  return safeQuery(async () => {
    const today = getTodayWITA();

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { count, error } = await supabase
      .from('daily_recaps')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', userRow?.clinic_id)
      .eq('status', 'ongoing')
      .eq('recap_date', today); // 🔥 FILTER HARI INI

    if (error) return { error };

    return { data: count || 0 };
  }, 'fetchOngoingSessions');
};

// ============================
// COMPLETED SESSIONS
// ============================
export const fetchCompletedSessions = async () => {
  return safeQuery(async () => {
    const today = getTodayWITA();

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { count, error } = await supabase
      .from('daily_recaps')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', userRow?.clinic_id)
      .eq('status', 'completed')
      .eq('recap_date', today); // 🔥 WAJIB FILTER HARI INI

    if (error) return { error };

    return { data: count || 0 };
  }, 'fetchCompletedSessions');
};

// ============================
// CANCELLED APPOINTMENTS
// ============================
export const fetchCancelledAppointments = async () => {
  return safeQuery(async () => {
    const today = getTodayWITA();

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { count, error } = await supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', userRow?.clinic_id)
      .gte('appointment_date', `${today}T00:00:00`)
      .lte('appointment_date', `${today}T23:59:59`)
      .eq('status', 'cancelled'); // 🔥 hanya cancelled hari ini

    if (error) return { error };

    return { data: count || 0 };
  }, 'fetchCancelledAppointments');
};

// ============================
// NEW PATIENTS TODAY (guest booking, not yet linked to a patient record)
// ============================
export const fetchTodayNewPatients = async () => {
  return safeQuery(async () => {
    const today = getTodayWITA();

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { count, error } = await supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', userRow?.clinic_id)
      .gte('appointment_date', `${today}T00:00:00`)
      .lte('appointment_date', `${today}T23:59:59`)
      .in('status', ['confirmed', 'rescheduled', 'ongoing', 'completed'])
      .is('patient_id', null); // 🔥 belum punya rekam medis = pasien baru

    if (error) return { error };

    return { data: count || 0 };
  }, 'fetchTodayNewPatients');
};

// ============================
// RETURNING PATIENTS TODAY (already has a patient record)
// ============================
export const fetchTodayReturningPatients = async () => {
  return safeQuery(async () => {
    const today = getTodayWITA();

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { count, error } = await supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', userRow?.clinic_id)
      .gte('appointment_date', `${today}T00:00:00`)
      .lte('appointment_date', `${today}T23:59:59`)
      .in('status', ['confirmed', 'rescheduled', 'ongoing', 'completed'])
      .not('patient_id', 'is', null); // 🔥 sudah punya rekam medis = pasien lama

    if (error) return { error };

    return { data: count || 0 };
  }, 'fetchTodayReturningPatients');
};

// ============================
// EMPTY SLOTS (SIMPLE VERSION)
// ============================
export const fetchEmptySlots = async () => {
  return safeQuery(async () => {
    const today = getTodayWITA();

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase.rpc(
      'get_available_slots_with_status_by_date',
      { p_date: today, p_clinic_id: userRow?.clinic_id }
    );

    if (error) return { error };

    // 🔥 status di DB: 'aktif' = kosong
    const emptyCount = (data || []).filter(
      slot => slot.status === 'aktif'
    ).length;

    return { data: emptyCount };
  }, 'fetchEmptySlots');
};

// ============================
// TODAY SESSIONS PER THERAPIST
// ============================
// Jumlah sesi hari ini utk SEMUA terapis klinik dalam satu query (dikelompokkan
// di JS), dipakai OwnerDashboard supaya tidak query per-terapis satu-satu.
export const fetchTodaySessionsByTherapist = async () => {
  return safeQuery(async () => {
    const today = getTodayWITA();

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('appointments')
      .select('therapist_id')
      .eq('clinic_id', userRow?.clinic_id)
      .gte('appointment_date', `${today}T00:00:00`)
      .lte('appointment_date', `${today}T23:59:59`)
      .in('status', ['confirmed', 'rescheduled', 'ongoing', 'completed']);

    if (error) return { error };

    const counts = {};
    (data || []).forEach(r => { counts[r.therapist_id] = (counts[r.therapist_id] || 0) + 1; });
    return { data: counts };
  }, 'fetchTodaySessionsByTherapist');
};
// ============================================
// SERVICE RATES
// ============================================

export const getServiceRates = async () => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('service_rates')
      .select('*');

    if (error) return { error };

    return { data, error: null };
  }, 'getServiceRates');
};

export const createServiceRate = async (payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('service_rates')
      .insert([payload])
      .select()
      .single();

    if (error) return { error };

    return { data, error: null };
  }, 'createServiceRate');
};

export const updateServiceRate = async (id, rate) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('service_rates')
      .update({ rate })
      .eq('id', id)
      .select()
      .single();

    if (error) return { error };

    return { data, error: null };
  }, 'updateServiceRate');
};
// ============================================
// ADMIN DAILY CHECKLIST
// ============================================

// --- OWNER SETUP: kelola master list checklist ---
export const getAdminChecklistItemsSetup = async (assignedAdminId = null) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let query = supabase
      .from('admin_checklist_items')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id);
    query = assignedAdminId ? query.eq('assigned_admin_id', assignedAdminId) : query.is('assigned_admin_id', null);

    const { data, error } = await query
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });
    if (error) return { error };
    return { data: data || [], error: null };
  }, 'getAdminChecklistItemsSetup', { retry: true });
};

export const createAdminChecklistItem = async (title, description = '', assignedAdminId = null) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let existingQuery = supabase
      .from('admin_checklist_items')
      .select('sort_order')
      .eq('clinic_id', userRow?.clinic_id);
    existingQuery = assignedAdminId ? existingQuery.eq('assigned_admin_id', assignedAdminId) : existingQuery.is('assigned_admin_id', null);
    const { data: existing } = await existingQuery
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextOrder = (existing?.sort_order ?? -1) + 1;

    const { data, error } = await supabase
      .from('admin_checklist_items')
      .insert({
        clinic_id: userRow?.clinic_id,
        title: title.trim(),
        description: description?.trim() || null,
        sort_order: nextOrder,
        is_active: true,
        assigned_admin_id: assignedAdminId || null
      })
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'createAdminChecklistItem');
};

export const updateAdminChecklistItem = async (id, payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('admin_checklist_items')
      .update({
        ...payload,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'updateAdminChecklistItem');
};

export const deleteAdminChecklistItem = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('admin_checklist_items')
      .delete()
      .eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteAdminChecklistItem');
};

export const reorderAdminChecklistItem = async (id, direction, currentList) => {
  return safeQuery(async () => {
    const idx = currentList.findIndex(i => i.id === id);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx === -1 || targetIdx < 0 || targetIdx >= currentList.length) {
      return { data: null, error: null };
    }
    const current = currentList[idx];
    const target = currentList[targetIdx];

    await supabase.from('admin_checklist_items').update({ sort_order: target.sort_order }).eq('id', current.id);
    await supabase.from('admin_checklist_items').update({ sort_order: current.sort_order }).eq('id', target.id);

    return { data: true, error: null };
  }, 'reorderAdminChecklistItem');
};

// --- ADMIN DASHBOARD: checklist harian ---
export const getTodayAdminChecklist = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: getClinicTimezone() }).format(new Date());

    const { data: items, error: itemsError } = await supabase
      .from('admin_checklist_items')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .eq('is_active', true)
      .or(`assigned_admin_id.is.null,assigned_admin_id.eq.${userId}`)
      .order('sort_order', { ascending: true });
    if (itemsError) return { error: itemsError };

    const { data: completions, error: compError } = await supabase
      .from('admin_checklist_completions')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .eq('checklist_date', todayStr);
    if (compError) return { error: compError };

    const compMap = (completions || []).reduce((acc, c) => {
      acc[c.item_id] = c;
      return acc;
    }, {});

    const merged = (items || []).map(item => ({
      ...item,
      is_done: compMap[item.id]?.is_done || false,
      completed_at: compMap[item.id]?.completed_at || null,
      note: compMap[item.id]?.note || ''
    }));

    return { data: merged, error: null };
  }, 'getTodayAdminChecklist', { retry: true });
};

export const toggleAdminChecklistItem = async (itemId, isDone) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: getClinicTimezone() }).format(new Date());

    const { data, error } = await supabase
      .from('admin_checklist_completions')
      .upsert({
        clinic_id: userRow?.clinic_id,
        item_id: itemId,
        checklist_date: todayStr,
        is_done: isDone,
        completed_by: isDone ? userId : null,
        completed_at: isDone ? new Date().toISOString() : null
      }, { onConflict: 'item_id,checklist_date' })
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'toggleAdminChecklistItem');
};
export const updateAdminChecklistNote = async (itemId, note) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: getClinicTimezone() }).format(new Date());

    const { data, error } = await supabase
      .from('admin_checklist_completions')
      .upsert({
        clinic_id: userRow?.clinic_id,
        item_id: itemId,
        checklist_date: todayStr,
        note: note?.trim() || null
      }, { onConflict: 'item_id,checklist_date' })
      .select()
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'updateAdminChecklistNote');
};
// --- OWNER: riwayat & catatan checklist harian ---
export const getAdminChecklistHistory = async (startDate, endDate, assignedAdminId = null) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    let itemsQuery = supabase
      .from('admin_checklist_items')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id);
    if (assignedAdminId) {
      itemsQuery = itemsQuery.or(`assigned_admin_id.is.null,assigned_admin_id.eq.${assignedAdminId}`);
    }
    const { data: items, error: itemsError } = await itemsQuery.order('sort_order', { ascending: true });
    if (itemsError) return { error: itemsError };

    const itemIds = (items || []).map(i => i.id);
    if (itemIds.length === 0) return { data: [], error: null };

    const { data: completions, error: compError } = await supabase
      .from('admin_checklist_completions')
      .select('*')
      .eq('clinic_id', userRow?.clinic_id)
      .in('item_id', itemIds)
      .gte('checklist_date', startDate)
      .lte('checklist_date', endDate)
      .order('checklist_date', { ascending: false });
    if (compError) return { error: compError };

    const involvedUserIds = new Set();
    (completions || []).forEach(c => { if (c.completed_by) involvedUserIds.add(c.completed_by); });
    (items || []).forEach(i => { if (i.assigned_admin_id) involvedUserIds.add(i.assigned_admin_id); });

    let usersMap = {};
    if (involvedUserIds.size > 0) {
      const { data: usersData } = await supabase
        .from('users')
        .select('id, full_name')
        .in('id', [...involvedUserIds]);
      usersMap = (usersData || []).reduce((acc, u) => {
        acc[u.id] = u.full_name;
        return acc;
      }, {});
    }

    const itemsMap = (items || []).reduce((acc, i) => {
      acc[i.id] = i;
      return acc;
    }, {});

    const groupedByDate = (completions || []).reduce((acc, c) => {
      const date = c.checklist_date;
      if (!acc[date]) acc[date] = [];
      const item = itemsMap[c.item_id];
      acc[date].push({
        ...c,
        item_title: item?.title || 'Task terhapus',
        item_description: item?.description || null,
        completed_by_name: c.completed_by ? (usersMap[c.completed_by] || 'Admin') : null,
        assigned_admin_id: item?.assigned_admin_id || null,
        assigned_admin_name: item?.assigned_admin_id ? (usersMap[item.assigned_admin_id] || 'Admin') : null
      });
      return acc;
    }, {});

    const result = Object.keys(groupedByDate)
      .sort((a, b) => new Date(b) - new Date(a))
      .map(date => ({ date, entries: groupedByDate[date] }));

    return { data: result, error: null };
  }, 'getAdminChecklistHistory', { retry: true });
};

// ── Clinical Documents (Resume Medis / Surat Keterangan Fisioterapi) ────────

export const getClinicDetails = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };
    if (!userRow?.clinic_id) return { data: null, error: null };

    const { data, error } = await supabase
      .from('clinics')
      .select('id, name, address, phone, email, logo_url, stamp_url')
      .eq('id', userRow.clinic_id)
      .single();
    if (error) return { error };
    return { data, error: null };
  }, 'getClinicDetails', { retry: true });
};

export const createClinicalDocument = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const userRow = { clinic_id: await getCachedClinicId(userId) };

    const { data, error } = await supabase
      .from('clinical_documents')
      .insert([{ ...payload, clinic_id: userRow?.clinic_id, created_by: userId }])
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'createClinicalDocument');
};

export const getClinicalDocuments = async (documentType) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    const { data, error } = await supabase
      .from('clinical_documents')
      .select(`
        *,
        patients:patient_id ( full_name, medical_record_number ),
        physiotherapists:therapist_id ( name )
      `)
      .eq('document_type', documentType)
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) return { error };
    return { data, error: null };
  }, 'getClinicalDocuments', { retry: true });
};

export const deleteClinicalDocument = async (id) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    const { error } = await supabase.from('clinical_documents').delete().eq('id', id).eq('clinic_id', clinicId);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteClinicalDocument');
};

export const getLatestClinicalDocumentForPatient = async (documentType, patientId) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    const { data, error } = await supabase
      .from('clinical_documents')
      .select('*')
      .eq('document_type', documentType)
      .eq('patient_id', patientId)
      .eq('clinic_id', clinicId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) return { error };
    return { data, error: null };
  }, 'getLatestClinicalDocumentForPatient', { retry: true });
};

export const getNextClinicalDocumentNumber = async (documentType, prefix) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    const year = new Date().getFullYear();
    const { count, error } = await supabase
      .from('clinical_documents')
      .select('id', { count: 'exact', head: true })
      .eq('document_type', documentType)
      .eq('clinic_id', clinicId)
      .gte('document_date', `${year}-01-01`)
      .lte('document_date', `${year}-12-31`);
    if (error) return { error };

    const seq = String((count || 0) + 1).padStart(4, '0');
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    return { data: `${seq}/${prefix}/${month}/${year}`, error: null };
  }, 'getNextClinicalDocumentNumber', { retry: true });
};

// ============================================
// REMUNERATION (Penilaian Performa & Remunerasi Terapis)
// ============================================

export const getRemunerationCriteria = async () => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { data: [] };

    const { data, error } = await supabase
      .from('remuneration_criteria')
      .select('*')
      .eq('clinic_id', clinicId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getRemunerationCriteria', { retry: true });
};

export const createRemunerationCriteria = async (payload) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { error: { message: 'Klinik tidak ditemukan.' } };

    const { data, error } = await supabase
      .from('remuneration_criteria')
      .insert([{
        clinic_id: clinicId,
        name: payload.name,
        metric_key: payload.metricKey || 'custom',
        target_mode: payload.targetMode || 'fixed_percent',
        target_value: payload.targetValue,
        weight_percent: payload.weightPercent,
        unit: payload.unit || '%',
        is_auto: !!payload.isAuto,
        sort_order: payload.sortOrder || 0,
      }])
      .select()
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'createRemunerationCriteria');
};

export const updateRemunerationCriteria = async (id, payload) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('remuneration_criteria')
      .update({
        name: payload.name,
        target_mode: payload.targetMode,
        target_value: payload.targetValue,
        weight_percent: payload.weightPercent,
        unit: payload.unit,
        is_active: payload.isActive,
        sort_order: payload.sortOrder,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'updateRemunerationCriteria');
};

export const deleteRemunerationCriteria = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase
      .from('remuneration_criteria')
      .delete()
      .eq('id', id);

    if (error) return { error };
    return { data: true, success: true, error: null };
  }, 'deleteRemunerationCriteria');
};

export const getRemunerationRealizations = async (therapistId, periodStart, periodEnd) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('remuneration_realizations')
      .select('*')
      .eq('therapist_id', therapistId)
      .eq('period_start', periodStart)
      .eq('period_end', periodEnd);

    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getRemunerationRealizations', { retry: true });
};

export const upsertRemunerationRealization = async ({ therapistId, criteriaId, periodStart, periodEnd, value, proofUrls, note }) => {
  return safeQuery(async () => {
    const clinicId = await getCurrentClinicId();
    if (!clinicId) return { error: { message: 'Klinik tidak ditemukan.' } };

    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;

    const urls = Array.isArray(proofUrls) ? proofUrls.filter(Boolean) : [];

    const payload = {
      clinic_id: clinicId,
      therapist_id: therapistId,
      criteria_id: criteriaId,
      period_start: periodStart,
      period_end: periodEnd,
      realization_value: value,
      proof_urls: urls,
      // Kolom lama dipertahankan (diisi url pertama) supaya laporan/kode lain
      // yang belum dimigrasi ke proof_urls tetap dapat pratinjau bukti.
      proof_url: urls[0] || null,
      note: note || null,
      input_by: userId || null,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from('remuneration_realizations')
      .upsert(payload, { onConflict: 'criteria_id,therapist_id,period_start,period_end' })
      .select()
      .maybeSingle();

    if (error) return { error };
    return { data, success: true, error: null };
  }, 'upsertRemunerationRealization');
};

export const uploadRemunerationProof = async (file, therapistId) => {
  return safeQuery(async () => {
    const ext = file.name.split('.').pop();
    const fileName = `${therapistId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

    const { error: uploadError } = await supabase
      .storage
      .from('remuneration-proofs')
      .upload(fileName, file, { upsert: true });

    if (uploadError) return { error: uploadError };

    const { data: publicUrlData } = supabase
      .storage
      .from('remuneration-proofs')
      .getPublicUrl(fileName);

    return { data: publicUrlData.publicUrl, success: true, error: null };
  }, 'uploadRemunerationProof');
};

// Unggah beberapa bukti sekaligus untuk satu kriteria remunerasi. Mengembalikan
// url yang berhasil diunggah; jika sebagian gagal, error dari upload pertama
// yang gagal ikut dikembalikan supaya UI bisa memberi tahu user.
export const uploadRemunerationProofs = async (files, therapistId) => {
  const urls = [];
  for (const file of files) {
    const { data, error } = await uploadRemunerationProof(file, therapistId);
    if (error) return { data: urls, error };
    urls.push(data);
  }
  return { data: urls, success: true, error: null };
};

// Kedisiplinan kehadiran: proporsi appointment yang benar-benar direalisasikan
// (ada daily_recap dengan start_time) dari seluruh appointment yang dijadwalkan
// (tidak termasuk yang dibatalkan) pada periode tsb.
// Kedisiplinan Kehadiran: berbasis kalender (bukan appointment/rekap kunjungan).
// "Libur" (jatah libur mingguan) tidak dihitung sebagai hari kerja sama sekali.
// Reason lain (Sakit, Training, Izin Pribadi, Lainnya) dihitung sebagai tidak masuk.
// Izin parsial (jam tertentu, start_time terisi) tidak menghilangkan satu hari penuh.
export const getTherapistAttendanceRate = async (therapistId, startDate, endDate) => {
  return safeQuery(async () => {
    const { data: timeOffs, error: timeOffError } = await supabase
      .from('therapist_time_off')
      .select('start_date, end_date, reason, start_time, leave_type')
      .eq('therapist_id', therapistId)
      .lte('start_date', endDate)
      .gte('end_date', startDate);

    if (timeOffError) return { error: timeOffError };

    const periodDays = eachDayOfInterval({ start: parseISO(startDate), end: parseISO(endDate) })
      .map(d => format(d, 'yyyy-MM-dd'));
    const periodDaySet = new Set(periodDays);

    const liburDates = new Set();
    const absentDates = new Set();

    (timeOffs || []).forEach(t => {
      if (t.start_time) return;
      const reasonText = (t.reason || '').trim();
      // Patokan utama: jenis catatan (leave_type 'weekly_off' = libur). Teks keterangan
      // hanya cadangan untuk data lama / jenis 'other'. Tukar jadwal Minggu = libur
      // (gantinya ada shift tambahan), bukan izin.
      const isLibur = t.leave_type === 'weekly_off'
        || reasonText.startsWith('Libur')
        || reasonText.startsWith('Tukar jadwal Minggu');
      eachDayOfInterval({ start: parseISO(t.start_date), end: parseISO(t.end_date) }).forEach(d => {
        const key = format(d, 'yyyy-MM-dd');
        if (periodDaySet.has(key)) {
          (isLibur ? liburDates : absentDates).add(key);
        }
      });
    });

    // Kalau satu tanggal tercatat baik libur maupun cuti/izin, anggap tidak masuk (lebih spesifik).
    liburDates.forEach(key => { if (absentDates.has(key)) liburDates.delete(key); });

    const totalScheduled = periodDays.length - liburDates.size;
    const totalAttended = Math.max(totalScheduled - absentDates.size, 0);
    const rate = totalScheduled > 0 ? Math.round((totalAttended / totalScheduled) * 100) : 100;

    return {
      data: { totalScheduled, totalAttended, rate },
      success: true,
      error: null
    };
  }, 'getTherapistAttendanceRate', { retry: true });
};

// Kelengkapan SOAP: proporsi kunjungan (daily_recaps) pada periode yang sudah
// memiliki medical record (SOAP) terisi.
export const getTherapistSoapCompleteness = async (therapistId, startDate, endDate) => {
  return safeQuery(async () => {
    const { data: recaps, error: recapError } = await supabase
      .from('daily_recaps')
      .select('id')
      .eq('therapist_id', therapistId)
      .gte('recap_date', startDate)
      .lte('recap_date', endDate);

    if (recapError) return { error: recapError };

    const totalRecaps = (recaps || []).length;
    if (totalRecaps === 0) {
      return { data: { totalRecaps, totalFilled: 0, rate: 100 }, success: true, error: null };
    }

    const recapIds = recaps.map(r => r.id);
    const { data: medicalRecords, error: mrError } = await supabase
      .from('medical_records')
      .select('daily_recap_id')
      .in('daily_recap_id', recapIds);

    if (mrError) return { error: mrError };

    const filledIds = new Set((medicalRecords || []).map(r => r.daily_recap_id).filter(Boolean));
    const totalFilled = filledIds.size;
    const rate = Math.round((totalFilled / totalRecaps) * 100);

    return {
      data: { totalRecaps, totalFilled, rate },
      success: true,
      error: null
    };
  }, 'getTherapistSoapCompleteness', { retry: true });
};

// Daftar daily_recap_id yang sudah punya SOAP (medical_records) terisi,
// untuk satu terapis pada satu periode. Dipakai UI yang perlu menampilkan
// status SOAP per kunjungan (bukan cuma persentase agregat).
export const getTherapistFilledRecapIds = async (therapistId, startDate, endDate) => {
  return safeQuery(async () => {
    const { data: recaps, error: recapError } = await supabase
      .from('daily_recaps')
      .select('id')
      .eq('therapist_id', therapistId)
      .gte('recap_date', startDate)
      .lte('recap_date', endDate);

    if (recapError) return { error: recapError };

    const recapIds = (recaps || []).map(r => r.id);
    if (recapIds.length === 0) {
      return { data: [], success: true, error: null };
    }

    const { data: medicalRecords, error: mrError } = await supabase
      .from('medical_records')
      .select('daily_recap_id')
      .in('daily_recap_id', recapIds);

    if (mrError) return { error: mrError };

    const filledIds = [...new Set((medicalRecords || []).map(r => r.daily_recap_id).filter(Boolean))];

    return { data: filledIds, success: true, error: null };
  }, 'getTherapistFilledRecapIds', { retry: true });
};

// Laporan remunerasi lengkap untuk satu terapis pada satu periode: gabungan
// kriteria (dari owner), realisasi manual, dan metrik otomatis dari DB.
export const getRemunerationReport = async (therapistId, startDate, endDate) => {
  return safeQuery(async () => {
    const { data: criteria, error: criteriaError } = await getRemunerationCriteria();
    if (criteriaError) return { error: criteriaError };

    const { data: targetProgress } = await getTherapistTargetProgress(therapistId, startDate, endDate);
    const { data: attendance } = await getTherapistAttendanceRate(therapistId, startDate, endDate);
    const { data: soapCompleteness } = await getTherapistSoapCompleteness(therapistId, startDate, endDate);
    const { data: realizations } = await getRemunerationRealizations(therapistId, startDate, endDate);

    const realizationMap = {};
    (realizations || []).forEach(r => { realizationMap[r.criteria_id] = r; });

    const patientTargetVisits = targetProgress?.target_visits || 0;

    const rows = (criteria || []).map(c => {
      let targetValue = c.target_value;
      let realizationValue = 0;
      let unit = c.unit;
      let proofUrl = null;
      let proofUrls = [];

      if (c.target_mode === 'percent_of_patient_target') {
        targetValue = Math.round(patientTargetVisits * (c.target_value / 100));
      }

      if (c.metric_key === 'target_pasien') {
        realizationValue = targetProgress?.actual_visits || 0;
        targetValue = patientTargetVisits;
        unit = 'pasien';
      } else if (c.metric_key === 'kehadiran') {
        realizationValue = attendance?.rate || 0;
      } else if (c.metric_key === 'kelengkapan_soap') {
        realizationValue = soapCompleteness?.rate || 0;
      } else {
        const r = realizationMap[c.id];
        realizationValue = r?.realization_value || 0;
        proofUrls = Array.isArray(r?.proof_urls) && r.proof_urls.length > 0
          ? r.proof_urls
          : (r?.proof_url ? [r.proof_url] : []);
        proofUrl = proofUrls[0] || null;
      }

      const achievementPercent = targetValue > 0
        ? Math.round((realizationValue / targetValue) * 100)
        : (realizationValue > 0 ? 100 : 0);

      // Cap contribution at 100% achievement so over-performing one metric
      // can't offset an under-performing one beyond its own weight.
      const cappedAchievement = Math.min(achievementPercent, 100);
      const weightedScore = (cappedAchievement / 100) * c.weight_percent;

      return {
        ...c,
        targetValue,
        realizationValue,
        unit,
        proofUrl,
        proofUrls,
        achievementPercent,
        weightedScore,
      };
    });

    const overallScore = Math.round(rows.reduce((sum, r) => sum + r.weightedScore, 0));
    const patientTargetRow = rows.find(r => r.metric_key === 'target_pasien');
    const isActive = patientTargetRow ? patientTargetRow.realizationValue >= patientTargetRow.targetValue && patientTargetRow.targetValue > 0 : false;

    return {
      data: {
        rows,
        overallScore,
        isActive,
        periodStart: startDate,
        periodEnd: endDate,
      },
      success: true,
      error: null
    };
  }, 'getRemunerationReport');
};

// Total biaya & pemasukan bulan berjalan — satu-satunya sumber untuk logika
// Break Even Point, dipakai baik oleh widget BEP maupun ringkasan Financial
// Health, supaya keduanya selalu menampilkan angka yang konsisten.
//
// Aturan pokoknya: satu rupiah biaya hanya boleh masuk SEKALI, walaupun
// komponen yang sama bisa nyangkut di beberapa tempat (fixed cost, auto post,
// payroll, pengeluaran manual). Rinciannya:
//
// - Fixed cost: total bulanan penuh (item ini memang berulang tiap bulan),
//   termasuk gaji pokok karyawan tetap (terapis maupun admin). Fixed cost
//   adalah SUMBER KEBENARAN untuk gaji pokok.
// - Pengeluaran owner & admin: tercatat dari tgl 1 s/d hari ini, KECUALI
//   dua jenis baris yang sudah terhitung di komponen lain — kalau ikut
//   dijumlah, nilainya kehitung dua kali:
//     1. entri fixed cost yang otomatis terpost oleh autoPostFixedCosts()
//        (is_auto_fixed_cost = true) → sudah masuk di totalFixedCost
//     2. entri hasil posting payroll (payroll_record_id != null) → gaji
//        pokoknya sudah masuk di totalFixedCost, sedangkan transport &
//        insentifnya dihitung ulang di bawah dari payroll_records
// - Transport & insentif terapis punya dua fase dalam satu bulan kalender:
//     1. SEBELUM payroll periode berjalan dibuat → diakrual harian dari awal
//        periode gaji terapis s/d hari ini (dinamis, naik tiap hari kerja),
//        mengikuti skema gaji masing-masing (probation = tanpa transport &
//        insentif, sama seperti Salary Calculator)
//     2. SESUDAH payroll dibuat bulan ini → angkanya langsung ikut payroll
//        yang tersimpan dan akrual harian BERHENTI sampai akhir bulan. Akrual
//        periode baru (mis. tgl 28 s/d akhir bulan) baru muncul lagi tgl 1
//        bulan berikutnya, karena periode itu memang baru akan dibayar di
//        payroll bulan depan.
//   Pengecualian akrual: kalau periode sebelumnya sudah tutup tapi payroll-nya
//   belum dibuat sama sekali (payroll telat), akrual tetap dimulai dari awal
//   periode yang belum dibayar itu supaya biayanya tidak hilang dari BEP.
// - Pemasukan: total bulan berjalan (tgl 1 s/d akhir bulan)
export const getBepFinancials = async () => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    if (!userId) return { data: null, error: null };
    const userRow = { clinic_id: await getCachedClinicId(userId) };
    const clinicId = userRow?.clinic_id;
    if (!clinicId) return { data: null, error: null };

    await autoPostFixedCosts();

    const today = new Date();
    const todayStr = format(today, 'yyyy-MM-dd');
    const monthStart = startOfMonth(today);
    const monthStartStr = format(monthStart, 'yyyy-MM-dd');
    const monthEndStr = format(endOfMonth(today), 'yyyy-MM-dd');

    const sumAmount = (rows) => (rows || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);
    // Baris pengeluaran owner yang komponennya sudah dihitung di tempat lain
    // (fixed cost bulanan & posting payroll) harus dibuang dari "pengeluaran"
    // supaya tidak dobel.
    const excludeAlreadyCountedRows = (rows) =>
      (rows || []).filter(r => !r.is_auto_fixed_cost && !r.payroll_record_id);

    const [
      fixedCostItemsRes, ownerExpRes, adminExpRes, ownerIncRes, adminIncRes,
      patientIncRes, therapistsRes, serviceRatesRes, clinicTherapistsRes
    ] = await Promise.all([
      supabase.from('clinic_fixed_costs').select('id, item_name, amount').eq('clinic_id', clinicId).order('created_at', { ascending: true }),
      getOwnerExpenditures({ startDate: monthStartStr, endDate: todayStr }),
      getAdminExpenses({ startDate: monthStartStr, endDate: todayStr }),
      getOwnerIncome({ startDate: monthStartStr, endDate: monthEndStr }),
      getAdminIncome({ startDate: monthStartStr, endDate: monthEndStr }),
      getPatientIncomeFromPackages({ startDate: monthStartStr, endDate: monthEndStr }),
      getActivePhysiotherapists(),
      getServiceRates(),
      // Semua terapis klinik ini (termasuk yang sudah non-aktif) — dipakai untuk
      // membatasi query payroll ke klinik yang benar; terapis yang resign di
      // tengah bulan tetap punya biaya payroll yang harus masuk BEP. Nama
      // dibawa sekalian supaya breakdown transport/insentif per terapis bisa
      // ditampilkan tanpa query tambahan.
      supabase.from('physiotherapists').select('id, name').eq('clinic_id', clinicId)
    ]);

    // Payroll beberapa periode terakhir: dipakai untuk tahu terapis mana yang
    // transport & insentifnya sudah dibayar (jadi akrual hariannya berhenti)
    // dan mana yang periodenya masih menggantung.
    const clinicTherapistIds = (clinicTherapistsRes?.data || []).map(t => t.id);
    const therapistNameMap = {};
    (clinicTherapistsRes?.data || []).forEach(t => { therapistNameMap[t.id] = t.name; });
    const payrollRes = clinicTherapistIds.length
      ? await supabase
        .from('payroll_records')
        .select('id, physiotherapist_id, payroll_period_start, payroll_period_end, transport_per_day, incentive_amount, custom_commission, created_at')
        .in('physiotherapist_id', clinicTherapistIds)
        .gte('payroll_period_end', format(subMonths(monthStart, 2), 'yyyy-MM-dd'))
      : { data: [] };

    const fixedCostItems = fixedCostItemsRes?.data || [];
    const totalFixedCost = fixedCostItems.reduce((s, i) => s + (Number(i.amount) || 0), 0);
    const ownerExpense = sumAmount(excludeAlreadyCountedRows(ownerExpRes.data));
    const adminExpense = sumAmount(adminExpRes.data);
    const revenueThisMonth = sumAmount(ownerIncRes.data) + sumAmount(adminIncRes.data) + sumAmount(patientIncRes.data);

    // Rincian baris pengeluaran (owner + admin) supaya widget BEP bisa
    // menampilkan detail per transaksi saat "Pengeluaran" diklik.
    const expenseItems = [
      ...excludeAlreadyCountedRows(ownerExpRes.data).map(r => ({
        id: r.id, description: r.description || r.category || 'Pengeluaran',
        category: r.category, date: r.date, amount: Number(r.amount) || 0, source: 'owner'
      })),
      ...(adminExpRes.data || []).map(r => ({
        id: r.id, description: r.description || r.category || 'Pengeluaran',
        category: r.category, date: r.transaction_date, amount: Number(r.amount) || 0, source: 'admin'
      }))
    ].sort((a, b) => (b.date || '').localeCompare(a.date || ''));

    const therapists = therapistsRes.data || [];
    const serviceRateRows = serviceRatesRes.data || [];

    // ── Fase 2: transport & insentif yang sudah terkunci di payroll ──
    // Payroll yang PERIODENYA menyentuh bulan kalender berjalan menggantikan
    // akrual harian terapis yang bersangkutan sampai akhir bulan. Dicek dari
    // payroll_period_start/end, BUKAN created_at — slip yang telat dibuat
    // (mis. periode Juli baru diinput awal Agustus) tetap milik periode Juli
    // dan tidak boleh nyasar jadi biaya Agustus. Angkanya diambil dari
    // payroll_records (bukan dari baris owner_expenditures hasil posting)
    // supaya tetap benar walau slip gaji belum sempat terpost ke accounting.
    const payrollRecords = payrollRes?.data || [];
    const payrollThisMonth = payrollRecords.filter(r => {
      return r.payroll_period_start && r.payroll_period_end
        && r.payroll_period_start <= monthEndStr && r.payroll_period_end >= monthStartStr;
    });
    const paidTherapistIds = new Set(payrollThisMonth.map(r => r.physiotherapist_id));

    let transportFromPayroll = 0;
    let incentiveFromPayroll = 0;
    // Rincian per terapis supaya widget BEP bisa menampilkan detail saat
    // "Transport Terapis" / "Insentif Terapis" diklik.
    const transportBreakdown = [];
    const incentiveBreakdown = [];
    payrollThisMonth.forEach(r => {
      const transportAmt = Number(r.transport_per_day) || 0;
      const incentiveAmt = (Number(r.incentive_amount) || 0) + (Number(r.custom_commission) || 0);
      transportFromPayroll += transportAmt;
      incentiveFromPayroll += incentiveAmt;
      const name = therapistNameMap[r.physiotherapist_id] || 'Terapis';
      const detail = `Payroll ${format(parseISO(r.payroll_period_start), 'd MMM', { locale: idLocale })} – ${format(parseISO(r.payroll_period_end), 'd MMM yyyy', { locale: idLocale })}`;
      if (transportAmt > 0) transportBreakdown.push({ therapistId: r.physiotherapist_id, name, amount: transportAmt, source: 'payroll', detail });
      if (incentiveAmt > 0) incentiveBreakdown.push({ therapistId: r.physiotherapist_id, name, amount: incentiveAmt, source: 'payroll', detail });
    });

    // ── Fase 1: akrual harian untuk terapis yang periodenya belum dibayar ──
    let transportLive = 0;
    let incentiveLive = 0;

    await Promise.all(therapists.map(async (t) => {
      // Sudah ada payroll bulan ini → pakai angka payroll, tidak ada akrual lagi.
      if (paidTherapistIds.has(t.id)) return;

      const salaryScheme = t.salary_scheme || 'full_salary';
      if (salaryScheme === 'probation') return;

      const { startDate: currentPeriodStart } = getTherapistPeriodRange(t, today);
      const { startDate: previousPeriodStart } = getTherapistPeriodRange(t, addDays(currentPeriodStart, -1));
      const previousPeriodStartStr = format(previousPeriodStart, 'yyyy-MM-dd');
      const therapistPayrolls = payrollRecords.filter(r => r.physiotherapist_id === t.id);
      // Kalau terapis ini memang dibayar lewat payroll tapi periode sebelumnya
      // belum ada slipnya (payroll telat dibuat), akrual dimulai dari periode
      // itu supaya biaya yang belum dibayar tidak hilang dari BEP bulan ini.
      const previousPeriodUnpaid = therapistPayrolls.length > 0
        && !therapistPayrolls.some(r => r.payroll_period_start === previousPeriodStartStr);
      const accrualStart = previousPeriodUnpaid ? previousPeriodStart : currentPeriodStart;
      const accrualStartStr = format(accrualStart, 'yyyy-MM-dd');
      // Period start could be after today right after a cycle rollover — clamp.
      const effectiveEnd = accrualStart > today ? accrualStart : today;
      const effectiveEndStr = format(effectiveEnd, 'yyyy-MM-dd');

      const [schedRes, timeOffRes, extraShiftRes, recapsRes] = await Promise.all([
        getTherapistSchedules(t.id),
        getTherapistTimeOff(t.id),
        getTherapistExtraShifts(t.id),
        supabase.from('daily_recaps')
          .select('id, amount, amount_package, package_tracking_id, patient_type, patient_type_ids')
          .eq('therapist_id', t.id)
          .gte('recap_date', accrualStartStr)
          .lte('recap_date', effectiveEndStr)
      ]);

      const attendanceDays = calculateAttendanceDays(schedRes.data || [], timeOffRes.data || [], accrualStart, effectiveEnd, extraShiftRes.data || []);
      const therapistTransport = (parseFloat(t.transport_per_day) || 0) * attendanceDays;
      transportLive += therapistTransport;

      const recaps = salaryScheme === 'full_salary'
        ? (recapsRes.data || [])
        : await markIncentiveFlags(recapsRes.data || [], { strict: false });
      const therapistIncentive = salaryScheme === 'full_salary'
        ? calculateFullSalary(recaps)
        : calculateCustomSalary(recaps, buildPatientTypeRateIndex(serviceRateRows, t.id));
      incentiveLive += therapistIncentive;

      const detail = `Akrual harian ${format(accrualStart, 'd MMM', { locale: idLocale })} – ${format(effectiveEnd, 'd MMM yyyy', { locale: idLocale })}`;
      if (therapistTransport > 0) transportBreakdown.push({ therapistId: t.id, name: t.name, amount: therapistTransport, source: 'akrual', detail });
      if (therapistIncentive > 0) incentiveBreakdown.push({ therapistId: t.id, name: t.name, amount: therapistIncentive, source: 'akrual', detail });
    }));

    transportBreakdown.sort((a, b) => b.amount - a.amount);
    incentiveBreakdown.sort((a, b) => b.amount - a.amount);

    const transportTotal = transportFromPayroll + transportLive;
    const incentiveTotal = incentiveFromPayroll + incentiveLive;

    const totalCost = totalFixedCost + ownerExpense + adminExpense + transportTotal + incentiveTotal;

    // ── Tanggal tercapainya titik impas ──
    // Fixed cost & akrual harian transport/insentif tidak bertanggal per
    // transaksi (dihitung sebagai akumulasi bulanan/attendance), jadi
    // diperlakukan sebagai beban yang sudah ada sejak tgl 1 (baseline).
    // Transport & insentif yang sudah terkunci di payroll punya tanggal nyata
    // (tanggal slip gaji dibuat), jadi dibebankan di tanggal itu. Pengeluaran &
    // pemasukan yang bertanggal diakumulasikan harian; tanggal pertama saat
    // pemasukan kumulatif menyamai/melebihi baseline + pengeluaran kumulatif
    // adalah tanggal impas.
    const baselineCost = totalFixedCost + transportLive + incentiveLive;
    const sumByDay = (rows, dateKey = 'date') => {
      const map = {};
      (rows || []).forEach(r => {
        const d = r[dateKey];
        if (!d) return;
        const key = String(d).slice(0, 10);
        map[key] = (map[key] || 0) + (Number(r.amount) || 0);
      });
      return map;
    };
    const expenseByDay = sumByDay(excludeAlreadyCountedRows(ownerExpRes.data));
    Object.entries(sumByDay(adminExpRes.data, 'transaction_date')).forEach(([key, amt]) => {
      expenseByDay[key] = (expenseByDay[key] || 0) + amt;
    });
    payrollThisMonth.forEach(r => {
      const key = format(new Date(r.created_at), 'yyyy-MM-dd');
      const amount = (Number(r.transport_per_day) || 0)
        + (Number(r.incentive_amount) || 0)
        + (Number(r.custom_commission) || 0);
      expenseByDay[key] = (expenseByDay[key] || 0) + amount;
    });
    const revenueByDay = sumByDay(ownerIncRes.data);
    [adminIncRes.data, patientIncRes.data].forEach(rows => {
      Object.entries(sumByDay(rows)).forEach(([key, amt]) => {
        revenueByDay[key] = (revenueByDay[key] || 0) + amt;
      });
    });

    let breakEvenDate = null;
    let cumRevenue = 0;
    let cumExpense = 0;
    for (const day of eachDayOfInterval({ start: monthStart, end: today })) {
      const key = format(day, 'yyyy-MM-dd');
      cumRevenue += revenueByDay[key] || 0;
      cumExpense += expenseByDay[key] || 0;
      if (cumRevenue >= baselineCost + cumExpense) {
        breakEvenDate = key;
        break;
      }
    }

    return {
      data: {
        fixedCostItems,
        totalFixedCost,
        ownerExpense,
        adminExpense,
        transportTotal,
        incentiveTotal,
        // Rincian sumber transport & insentif supaya widget bisa menjelaskan
        // mana yang sudah terkunci di payroll dan mana yang masih akrual harian.
        transportFromPayroll,
        incentiveFromPayroll,
        transportLive,
        incentiveLive,
        payrollTherapistCount: paidTherapistIds.size,
        totalCost,
        revenueThisMonth,
        isBreakEven: revenueThisMonth >= totalCost,
        breakEvenDate,
        // Rincian per item supaya widget BEP bisa menampilkan detail saat
        // salah satu baris (Pengeluaran/Transport/Insentif) diklik.
        expenseItems,
        transportBreakdown,
        incentiveBreakdown,
      },
      error: null
    };
  }, 'getBepFinancials', { retry: true });
};

// ============================================
// BOARD PRESENTATION / SLIDESHOW METRICS
// Metrik agregat untuk fitur "Presentasi Direksi" (Owner Presentation
// Slideshow). Semua fungsi di bawah menerima { startDate, endDate } mengikuti
// konvensi `dateRange` yang sudah dipakai RevenueOverview/operational charts,
// supaya konsisten dengan angka yang tampil di dashboard biasa.
// ============================================

const resolveCurrentClinicId = async () => {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData?.session?.user?.id;
  if (!userId) return null;
  const userRow = { clinic_id: await getCachedClinicId(userId) };
  return userRow?.clinic_id || null;
};

// New vs returning patient untuk sebuah rentang tanggal (generalisasi dari
// fetchTodayNewPatients/fetchTodayReturningPatients yang hanya untuk hari ini).
export const fetchPatientMixForRange = async ({ startDate, endDate }) => {
  return safeQuery(async () => {
    const clinicId = await resolveCurrentClinicId();

    const { count: newCount, error: newError } = await supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)
      .gte('appointment_date', `${startDate}T00:00:00`)
      .lte('appointment_date', `${endDate}T23:59:59`)
      .in('status', ['confirmed', 'rescheduled', 'ongoing', 'completed'])
      .is('patient_id', null);
    if (newError) return { error: newError };

    const { count: returningCount, error: returningError } = await supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)
      .gte('appointment_date', `${startDate}T00:00:00`)
      .lte('appointment_date', `${endDate}T23:59:59`)
      .in('status', ['confirmed', 'rescheduled', 'ongoing', 'completed'])
      .not('patient_id', 'is', null);
    if (returningError) return { error: returningError };

    const total = (newCount || 0) + (returningCount || 0);
    return {
      data: {
        newPatients: newCount || 0,
        returningPatients: returningCount || 0,
        returningRate: total > 0 ? Math.round(((returningCount || 0) / total) * 100) : 0,
      },
      error: null,
    };
  }, 'fetchPatientMixForRange', { retry: true });
};

// Persentase pembatalan appointment dalam rentang tanggal (bukan cuma count
// hari ini seperti fetchCancelledAppointments).
export const fetchCancellationRate = async ({ startDate, endDate }) => {
  return safeQuery(async () => {
    const clinicId = await resolveCurrentClinicId();

    const { count: totalAppointments, error: totalError } = await supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)
      .gte('appointment_date', `${startDate}T00:00:00`)
      .lte('appointment_date', `${endDate}T23:59:59`);
    if (totalError) return { error: totalError };

    const { count: cancelled, error: cancelledError } = await supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('clinic_id', clinicId)
      .gte('appointment_date', `${startDate}T00:00:00`)
      .lte('appointment_date', `${endDate}T23:59:59`)
      .eq('status', 'cancelled');
    if (cancelledError) return { error: cancelledError };

    return {
      data: {
        totalAppointments: totalAppointments || 0,
        cancelled: cancelled || 0,
        rate: totalAppointments > 0 ? Math.round(((cancelled || 0) / totalAppointments) * 100) : 0,
      },
      error: null,
    };
  }, 'fetchCancellationRate', { retry: true });
};

// Tingkat perpanjangan paket: dari paket yang sudah habis/expired dalam
// rentang tanggal, berapa persen pasiennya membeli paket baru lagi setelahnya.
export const getPackageRenewalRate = async ({ startDate, endDate }) => {
  return safeQuery(async () => {
    const clinicId = await resolveCurrentClinicId();

    // package_tracking tidak punya kolom clinic_id (lihat pola query yang sama
    // di RevenueOverview.jsx) — cakupan klinik ditentukan lewat daftar
    // patient_id milik klinik ini.
    const { data: clinicPatients, error: patientsError } = await supabase
      .from('patients')
      .select('id')
      .eq('clinic_id', clinicId);
    if (patientsError) return { error: patientsError };
    const clinicPatientIds = (clinicPatients || []).map(p => p.id);
    if (clinicPatientIds.length === 0) {
      return { data: { totalExpired: 0, renewed: 0, rate: 0 }, error: null };
    }

    const { data: expiredPackages, error: expiredError } = await supabase
      .from('package_tracking')
      .select('id, patient_id, updated_at, status')
      .in('patient_id', clinicPatientIds)
      .in('status', ['expired', 'selesai', 'habis', 'completed', 'done'])
      .gte('updated_at', `${startDate}T00:00:00`)
      .lte('updated_at', `${endDate}T23:59:59`);
    if (expiredError) return { error: expiredError };

    const expiredList = (expiredPackages || []).filter(p => p.patient_id);
    if (expiredList.length === 0) {
      return { data: { totalExpired: 0, renewed: 0, rate: 0 }, error: null };
    }

    const patientIds = [...new Set(expiredList.map(p => p.patient_id))];
    const { data: allPackagesForPatients, error: allError } = await supabase
      .from('package_tracking')
      .select('id, patient_id, created_at')
      .in('patient_id', patientIds);
    if (allError) return { error: allError };

    let renewedCount = 0;
    expiredList.forEach(expired => {
      const hasNewerPackage = (allPackagesForPatients || []).some(
        p => p.patient_id === expired.patient_id &&
          p.id !== expired.id &&
          new Date(p.created_at) > new Date(expired.updated_at)
      );
      if (hasNewerPackage) renewedCount += 1;
    });

    return {
      data: {
        totalExpired: expiredList.length,
        renewed: renewedCount,
        rate: Math.round((renewedCount / expiredList.length) * 100),
      },
      error: null,
    };
  }, 'getPackageRenewalRate', { retry: true });
};

// Total piutang (receivables) outstanding — getOwnerReceivables() sudah ada
// tapi cuma mengembalikan daftar baris, di sini dijumlahkan jadi satu angka.
export const getTotalOutstandingReceivables = async () => {
  return safeQuery(async () => {
    const { data: receivables, error } = await getOwnerReceivables();
    if (error) return { error };

    // Kolom nominal piutang yang belum lunas adalah `outstanding_amount`
    // (lihat FinanceInput.jsx) — piutang berstatus 'Paid' sudah lunas, tidak dihitung.
    const rows = (receivables || []).filter(r => r.status !== 'Paid');
    const total = rows.reduce((s, r) => s + (Number(r.outstanding_amount) || 0), 0);
    return {
      data: {
        total,
        count: rows.length,
      },
      error: null,
    };
  }, 'getTotalOutstandingReceivables', { retry: true });
};

// Kedisiplinan kehadiran & kelengkapan SOAP di level klinik (agregat dari
// getTherapistAttendanceRate/getTherapistSoapCompleteness per terapis, yang
// selama ini hanya dipakai untuk remunerasi per-terapis).
export const getClinicStaffQualitySummary = async ({ startDate, endDate }) => {
  return safeQuery(async () => {
    const { data: therapists, error: therapistsError } = await getActivePhysiotherapists();
    if (therapistsError) return { error: therapistsError };

    const therapistList = therapists || [];
    if (therapistList.length === 0) {
      return {
        data: { attendanceRate: 100, soapCompletenessRate: 100, therapistCount: 0 },
        error: null,
      };
    }

    const results = await Promise.all(
      therapistList.map(async (t) => {
        const [attendanceRes, soapRes] = await Promise.all([
          getTherapistAttendanceRate(t.id, startDate, endDate),
          getTherapistSoapCompleteness(t.id, startDate, endDate),
        ]);
        return { attendance: attendanceRes?.data, soap: soapRes?.data };
      })
    );

    let totalScheduled = 0, totalAttended = 0, totalRecaps = 0, totalFilled = 0;
    results.forEach(({ attendance, soap }) => {
      if (attendance) {
        totalScheduled += attendance.totalScheduled || 0;
        totalAttended += attendance.totalAttended || 0;
      }
      if (soap) {
        totalRecaps += soap.totalRecaps || 0;
        totalFilled += soap.totalFilled || 0;
      }
    });

    return {
      data: {
        attendanceRate: totalScheduled > 0 ? Math.round((totalAttended / totalScheduled) * 100) : 100,
        soapCompletenessRate: totalRecaps > 0 ? Math.round((totalFilled / totalRecaps) * 100) : 100,
        therapistCount: therapistList.length,
      },
      error: null,
    };
  }, 'getClinicStaffQualitySummary', { retry: true });
};

// Pertumbuhan sesi/pasien/revenue: periode terpilih dibandingkan dengan
// periode sebelumnya yang panjangnya sama (mis. 1-15 Agu vs 16-31 Jul).
export const getPeriodGrowth = async ({ startDate, endDate }) => {
  return safeQuery(async () => {
    const start = parseISO(startDate);
    const end = parseISO(endDate);
    const rangeDays = Math.max(differenceInCalendarDays(end, start) + 1, 1);
    const prevEnd = addDays(start, -1);
    const prevStart = addDays(prevEnd, -(rangeDays - 1));
    const prevStartStr = format(prevStart, 'yyyy-MM-dd');
    const prevEndStr = format(prevEnd, 'yyyy-MM-dd');

    const sumRevenue = (rows) => (rows || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);

    const [
      sessionsNow, sessionsPrev,
      patientsNow, patientsPrev,
      ownerIncNow, adminIncNow, patientIncNow,
      ownerIncPrev, adminIncPrev, patientIncPrev,
    ] = await Promise.all([
      fetchTotalSessions(startDate, endDate),
      fetchTotalSessions(prevStartStr, prevEndStr),
      fetchTotalPatients(startDate, endDate),
      fetchTotalPatients(prevStartStr, prevEndStr),
      getOwnerIncome({ startDate, endDate }),
      getAdminIncome({ startDate, endDate }),
      getPatientIncomeFromPackages({ startDate, endDate }),
      getOwnerIncome({ startDate: prevStartStr, endDate: prevEndStr }),
      getAdminIncome({ startDate: prevStartStr, endDate: prevEndStr }),
      getPatientIncomeFromPackages({ startDate: prevStartStr, endDate: prevEndStr }),
    ]);

    const sessionsNowVal = sessionsNow?.data || 0;
    const sessionsPrevVal = sessionsPrev?.data || 0;
    const patientsNowVal = patientsNow?.data || 0;
    const patientsPrevVal = patientsPrev?.data || 0;
    const revenueNowVal = sumRevenue(ownerIncNow?.data) + sumRevenue(adminIncNow?.data) + sumRevenue(patientIncNow?.data);
    const revenuePrevVal = sumRevenue(ownerIncPrev?.data) + sumRevenue(adminIncPrev?.data) + sumRevenue(patientIncPrev?.data);

    const pctChange = (now, prev) => {
      if (prev === 0) return now > 0 ? 100 : 0;
      return Math.round(((now - prev) / prev) * 100);
    };

    return {
      data: {
        previousPeriod: { startDate: prevStartStr, endDate: prevEndStr },
        sessions: { now: sessionsNowVal, previous: sessionsPrevVal, growth: pctChange(sessionsNowVal, sessionsPrevVal) },
        patients: { now: patientsNowVal, previous: patientsPrevVal, growth: pctChange(patientsNowVal, patientsPrevVal) },
        revenue: { now: revenueNowVal, previous: revenuePrevVal, growth: pctChange(revenueNowVal, revenuePrevVal) },
      },
      error: null,
    };
  }, 'getPeriodGrowth', { retry: true });
};

// ===================== Employee Attendance (Absensi Karyawan) =====================

const getMyClinicIdForAttendance = async () => {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData?.session?.user?.id;
  if (!userId) return { clinicId: null, userId: null };
  const userRow = { clinic_id: await getCachedClinicId(userId) };
  return { clinicId: userRow?.clinic_id || null, userId };
};

export const getAttendanceShiftSettings = async () => {
  return safeQuery(async () => {
    const { clinicId } = await getMyClinicIdForAttendance();
    if (!clinicId) return { data: [], success: true, error: null };
    const { data, error } = await supabase
      .from('employee_attendance_shift_settings')
      .select('*')
      .eq('clinic_id', clinicId)
      .order('department', { ascending: true });
    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getAttendanceShiftSettings');
};

export const upsertAttendanceShiftSetting = async ({ department, expected_check_in, grace_minutes }) => {
  return safeQuery(async () => {
    const { clinicId } = await getMyClinicIdForAttendance();
    if (!clinicId) return { error: { message: 'Clinic tidak ditemukan untuk akun ini.' } };
    const { data, error } = await supabase
      .from('employee_attendance_shift_settings')
      .upsert({ clinic_id: clinicId, department, expected_check_in, grace_minutes }, { onConflict: 'clinic_id,department' })
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'upsertAttendanceShiftSetting');
};

export const deleteAttendanceShiftSetting = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('employee_attendance_shift_settings').delete().eq('id', id);
    if (error) return { error };
    return { data: true, success: true, error: null };
  }, 'deleteAttendanceShiftSetting');
};

/**
 * Manual employee-name -> physiotherapist mappings, for attendance-machine
 * nicknames the automatic word/prefix matcher can't safely resolve on its
 * own (e.g. "dilla" for "Nurfadilah" — spelling doesn't share a common word
 * or prefix). Checked before matchEmployeeNameToTherapist on every import.
 */
export const getAttendanceEmployeeAliases = async () => {
  return safeQuery(async () => {
    const { clinicId } = await getMyClinicIdForAttendance();
    if (!clinicId) return { data: [], success: true, error: null };
    const { data, error } = await supabase
      .from('attendance_employee_aliases')
      .select('id, employee_name, physiotherapist_id, physiotherapists(name)')
      .eq('clinic_id', clinicId);
    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getAttendanceEmployeeAliases');
};

export const upsertAttendanceEmployeeAlias = async ({ employee_name, physiotherapist_id }) => {
  return safeQuery(async () => {
    const { clinicId, userId } = await getMyClinicIdForAttendance();
    if (!clinicId) return { error: { message: 'Clinic tidak ditemukan untuk akun ini.' } };
    const { data, error } = await supabase
      .from('attendance_employee_aliases')
      .upsert(
        { clinic_id: clinicId, employee_name, physiotherapist_id, created_by: userId || null },
        { onConflict: 'clinic_id,employee_name' }
      )
      .select()
      .single();
    if (error) return { error };

    // Retroactively link + recompute any attendance rows already saved for
    // this employee name under the old (missing) match, so confirming an
    // alias fixes past uploads too, not just future ones.
    const { data: existingRows } = await supabase
      .from('employee_attendance_records')
      .select('id')
      .eq('clinic_id', clinicId)
      .eq('employee_name', employee_name);
    const rowIds = (existingRows || []).map((r) => r.id);
    if (rowIds.length > 0) {
      await supabase.from('employee_attendance_records').update({ physiotherapist_id }).in('id', rowIds);
      await recalculateAttendanceRecordsByIds(rowIds);
    }

    return { data, success: true, error: null };
  }, 'upsertAttendanceEmployeeAlias');
};

export const deleteAttendanceEmployeeAlias = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('attendance_employee_aliases').delete().eq('id', id);
    if (error) return { error };
    return { data: true, success: true, error: null };
  }, 'deleteAttendanceEmployeeAlias');
};

/**
 * Bulk-imports parsed attendance day-records (see attendanceExcelParser.js).
 * Rows are matched to an existing physiotherapist by exact (case-insensitive)
 * name when possible, and upserted keyed by (clinic, employee name, date) so
 * re-uploading the same period safely overwrites previous punches.
 */
export const bulkUpsertAttendanceRecords = async (rows, sourceFileName) => {
  return safeQuery(async () => {
    if (!rows || rows.length === 0) return { data: [], success: true, error: null };
    const { clinicId, userId } = await getMyClinicIdForAttendance();
    if (!clinicId) return { error: { message: 'Clinic tidak ditemukan untuk akun ini.' } };

    const { data: therapists } = await supabase
      .from('physiotherapists')
      .select('id, name')
      .eq('clinic_id', clinicId);
    const { data: aliases } = await supabase
      .from('attendance_employee_aliases')
      .select('employee_name, physiotherapist_id')
      .eq('clinic_id', clinicId);
    const aliasMap = new Map((aliases || []).map((a) => [a.employee_name.trim().toLowerCase(), a.physiotherapist_id]));

    const payload = rows.map((r) => ({
      clinic_id: clinicId,
      physiotherapist_id: matchEmployeeNameToTherapist(r.employee_name, therapists || [], aliasMap)?.id || null,
      employee_external_id: r.employee_external_id || null,
      employee_name: r.employee_name,
      department: r.department || null,
      attendance_date: r.attendance_date,
      check_in: r.check_in || null,
      check_out: r.check_out || null,
      raw_punches: r.raw_punches || [],
      status: r.status,
      late_minutes: r.late_minutes || 0,
      expected_check_in: r.expected_check_in || null,
      expected_source: r.expected_source || null,
      source_file_name: sourceFileName || null,
      uploaded_by: userId || null,
    }));

    const CHUNK_SIZE = 500;
    let imported = 0;
    for (let i = 0; i < payload.length; i += CHUNK_SIZE) {
      const chunk = payload.slice(i, i + CHUNK_SIZE);
      const { error } = await supabase
        .from('employee_attendance_records')
        .upsert(chunk, { onConflict: 'clinic_id,employee_name,attendance_date' });
      if (error) return { error };
      imported += chunk.length;
    }

    return { data: { imported }, success: true, error: null };
  }, 'bulkUpsertAttendanceRecords');
};

/**
 * Re-evaluates status/late_minutes/expected_check_in for already-saved
 * attendance rows using each row's CURRENT physiotherapist schedule,
 * date-specific override, and department shift setting — so a schedule
 * change made after the fact is reflected without re-uploading the file.
 */
export const recalculateAttendanceRecordsByIds = async (ids) => {
  return safeQuery(async () => {
    if (!ids || ids.length === 0) return { data: { updated: 0 }, success: true, error: null };
    const { clinicId } = await getMyClinicIdForAttendance();
    if (!clinicId) return { error: { message: 'Clinic tidak ditemukan untuk akun ini.' } };

    const { data: records, error: recordsError } = await supabase
      .from('employee_attendance_records')
      .select('id, physiotherapist_id, department, attendance_date, check_in, check_out')
      .in('id', ids);
    if (recordsError) return { error: recordsError };
    if (!records || records.length === 0) return { data: { updated: 0 }, success: true, error: null };

    const { data: therapistRows } = await supabase
      .from('physiotherapists')
      .select('id, therapist_schedules(day_of_week, start_time, is_active), therapist_schedule_overrides(override_date, start_time)')
      .eq('clinic_id', clinicId);

    const therapistById = {};
    (therapistRows || []).forEach((t) => {
      const schedule = {};
      (t.therapist_schedules || []).forEach((s) => {
        if (!s.is_active || !s.start_time) return;
        if (!schedule[s.day_of_week] || s.start_time < schedule[s.day_of_week]) schedule[s.day_of_week] = s.start_time;
      });
      const overrides = {};
      (t.therapist_schedule_overrides || []).forEach((o) => {
        if (o.override_date && o.start_time) overrides[o.override_date] = o.start_time;
      });
      therapistById[t.id] = { schedule, overrides };
    });

    const { data: shiftSettings } = await supabase
      .from('employee_attendance_shift_settings')
      .select('department, expected_check_in, grace_minutes')
      .eq('clinic_id', clinicId);
    const shiftSettingsByDept = {};
    (shiftSettings || []).forEach((s) => {
      shiftSettingsByDept[s.department] = { expected_check_in: s.expected_check_in, grace_minutes: s.grace_minutes };
    });

    const recordDates = records.map((r) => r.attendance_date).sort();
    const { data: appointments } = await getAppointments({
      startDate: `${recordDates[0]}T00:00:00`,
      endDate: `${recordDates[recordDates.length - 1]}T23:59:59`,
    });
    const homecareLookup = buildHomecareLookup(appointments || []);

    let updated = 0;
    for (const r of records) {
      const t = r.physiotherapist_id ? therapistById[r.physiotherapist_id] : null;
      const resolved = resolveAttendanceStatus({
        checkIn: r.check_in?.slice(0, 5),
        checkOut: r.check_out ? r.check_out.slice(0, 5) : null,
        date: r.attendance_date,
        department: r.department,
        therapistSchedule: t?.schedule,
        therapistOverrides: t?.overrides,
        shiftSettingsByDept,
        homecare: r.physiotherapist_id ? homecareLookup?.[r.physiotherapist_id]?.[r.attendance_date] : null,
      });

      const { error: updateError } = await supabase
        .from('employee_attendance_records')
        .update({
          status: resolved.status,
          late_minutes: resolved.late_minutes,
          expected_check_in: resolved.expected_check_in,
          expected_source: resolved.expected_source,
        })
        .eq('id', r.id);
      if (!updateError) updated += 1;
    }

    return { data: { updated }, success: true, error: null };
  }, 'recalculateAttendanceRecordsByIds');
};

/** Recalculates every already-saved attendance row for one therapist on one date (see recalculateAttendanceRecordsByIds). */
export const recalculateAttendanceForTherapistDate = async (physiotherapistId, date) => {
  return safeQuery(async () => {
    if (!physiotherapistId || !date) return { data: { updated: 0 }, success: true, error: null };
    const { data: rows, error } = await supabase
      .from('employee_attendance_records')
      .select('id')
      .eq('physiotherapist_id', physiotherapistId)
      .eq('attendance_date', date);
    if (error) return { error };
    return recalculateAttendanceRecordsByIds((rows || []).map((r) => r.id));
  }, 'recalculateAttendanceForTherapistDate');
};

/** Recalculates every already-saved attendance row for a clinic within an optional date range — useful after a bulk schedule/alias fix. */
export const recalculateAllAttendanceRecords = async ({ startDate, endDate } = {}) => {
  return safeQuery(async () => {
    const { clinicId } = await getMyClinicIdForAttendance();
    if (!clinicId) return { data: { updated: 0 }, success: true, error: null };
    let query = supabase.from('employee_attendance_records').select('id').eq('clinic_id', clinicId);
    if (startDate) query = query.gte('attendance_date', startDate);
    if (endDate) query = query.lte('attendance_date', endDate);
    const { data: rows, error } = await query;
    if (error) return { error };
    return recalculateAttendanceRecordsByIds((rows || []).map((r) => r.id));
  }, 'recalculateAllAttendanceRecords');
};

export const getAttendanceRecords = async ({ startDate, endDate, department, employeeName, status } = {}) => {
  return safeQuery(async () => {
    const { clinicId } = await getMyClinicIdForAttendance();
    if (!clinicId) return { data: [], success: true, error: null };

    let query = supabase
      .from('employee_attendance_records')
      .select('*')
      .eq('clinic_id', clinicId)
      .order('attendance_date', { ascending: false });

    if (startDate) query = query.gte('attendance_date', startDate);
    if (endDate) query = query.lte('attendance_date', endDate);
    if (department) query = query.eq('department', department);
    if (employeeName) query = query.eq('employee_name', employeeName);
    if (status) query = query.eq('status', status);

    const { data, error } = await query;
    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getAttendanceRecords');
};

/**
 * Returns every active physiotherapist with their weekly practice-hour
 * schedule (the same schedule that drives the booking calendar), as
 * { id, name, schedule: { [dayOfWeek 0-6]: 'HH:MM:SS' } }[]. Attendance
 * employee names (short/nicknames from the machine export) are matched to
 * these full formal names with matchEmployeeNameToTherapist — see
 * src/utils/therapistNameMatch.js for why an exact match doesn't work.
 */
export const getAttendanceScheduleLookup = async () => {
  return safeQuery(async () => {
    const { clinicId } = await getMyClinicIdForAttendance();
    if (!clinicId) return { data: [], success: true, error: null };

    const { data, error } = await supabase
      .from('physiotherapists')
      .select('id, name, therapist_schedules(day_of_week, start_time, is_active), therapist_schedule_overrides(override_date, start_time)')
      .eq('clinic_id', clinicId);
    if (error) return { error };

    const therapists = (data || [])
      .filter((t) => t.name)
      .map((t) => {
        // Each work day is stored as several ~90min bookable-slot rows
        // sharing the same day_of_week (e.g. Monday: 09:00, 10:30, 12:00,
        // 13:30, 15:00), not one row per day — the expected check-in is the
        // EARLIEST slot's start_time for that day, not just any of them.
        const schedule = {};
        (t.therapist_schedules || []).forEach((s) => {
          if (!s.is_active || !s.start_time) return;
          if (!schedule[s.day_of_week] || s.start_time < schedule[s.day_of_week]) {
            schedule[s.day_of_week] = s.start_time;
          }
        });

        // One-off date-specific overrides take priority over the weekly
        // template — see therapist_schedule_overrides.
        const overrides = {};
        (t.therapist_schedule_overrides || []).forEach((o) => {
          if (o.override_date && o.start_time) overrides[o.override_date] = o.start_time;
        });

        return { id: t.id, name: t.name, schedule, overrides };
      });

    return { data: therapists, success: true, error: null };
  }, 'getAttendanceScheduleLookup');
};
// ============================================
// SURAT KEPUTUSAN (SK) PIMPINAN
// ============================================
export const getClinicDecrees = async () => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('clinic_leadership_decrees')
      .select('*')
      .order('decree_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) return { error };
    return { data: data || [], success: true, error: null };
  }, 'getClinicDecrees', { retry: true });
};

export const upsertClinicDecree = async (payload) => {
  return safeQuery(async () => {
    const { data: sessionData } = await supabase.auth.getSession();
    const userId = sessionData?.session?.user?.id;
    const record = {
      clinic_id: payload.clinic_id,
      decree_number: payload.decree_number,
      title: payload.title,
      decree_date: payload.decree_date,
      letter_city: payload.letter_city,
      considerations: payload.considerations || [],
      decisions: payload.decisions || [],
      closing: payload.closing || null,
      signer_name: payload.signer_name || null,
      signer_position: payload.signer_position || null,
      updated_at: new Date().toISOString(),
    };
    const result = payload.id
      ? await supabase.from('clinic_leadership_decrees').update(record).eq('id', payload.id).select().single()
      : await supabase.from('clinic_leadership_decrees').insert({ ...record, created_by: userId || null }).select().single();
    if (result.error) return { error: result.error };
    return { data: result.data, success: true, error: null };
  }, 'upsertClinicDecree');
};

export const setClinicDecreeStatus = async (id, status) => {
  return safeQuery(async () => {
    const { data, error } = await supabase
      .from('clinic_leadership_decrees')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) return { error };
    return { data, success: true, error: null };
  }, 'setClinicDecreeStatus');
};

export const deleteClinicDecree = async (id) => {
  return safeQuery(async () => {
    const { error } = await supabase.from('clinic_leadership_decrees').delete().eq('id', id);
    if (error) return { error };
    return { success: true, error: null };
  }, 'deleteClinicDecree');
};
