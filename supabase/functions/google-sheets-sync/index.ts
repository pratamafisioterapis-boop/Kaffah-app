import { createClient } from "jsr:@supabase/supabase-js@2";
import { getClinicTz } from "../_shared/clinic_time.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const CLIENT_ID = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID");
const CLIENT_SECRET = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET");

// Jalur cron (pg_cron via pg_net) diautentikasi dengan header x-internal-secret: nilainya ada di tabel
// internal_secrets (hanya terbaca service role) dan dikirim oleh public.internal_fn_headers().
// Sebelumnya memakai token statis yang tertulis langsung di kode fungsi.
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// deno-lint-ignore no-explicit-any
async function isInternalCall(req: Request, adminClient: any): Promise<boolean> {
  const given = req.headers.get("x-internal-secret") || "";
  if (!given) return false;
  const { data } = await adminClient.from("internal_secrets").select("value").eq("name", "edge_internal").maybeSingle();
  const expected: string = data?.value || "";
  return !!expected && safeEqual(given, expected);
}

const SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";
const MANAGE_ROLES = ["owner", "super_admin"];

type SheetKey =
  | "patients"
  | "appointments"
  | "daily_recaps"
  | "package_tracking"
  | "accounting"
  | "medical_records"
  | "soap";

const SHEET_DEFS: Record<SheetKey, { title: string; headers: string[] }> = {
  patients: {
    title: "Data Pasien",
    headers: [
      "No. RM", "Nama Lengkap", "Nama Panggilan", "Jenis Kelamin", "Tanggal Lahir",
      "NIK", "Alamat", "No. HP", "Status", "Terdaftar Sejak",
    ],
  },
  appointments: {
    title: "Appointment",
    headers: [
      "Tanggal & Jam", "Nama Pasien", "Terapis", "Layanan", "Durasi (menit)",
      "Status", "Sumber Booking", "Homecare", "Catatan",
    ],
  },
  daily_recaps: {
    title: "Daily Recap",
    headers: [
      "Tanggal", "Nama Pasien", "Jenis Pasien", "Terapis", "Jenis Layanan", "Jenis Paket",
      "Sesi Ke", "Tagihan Awal", "Diskon", "Nilai Diskon", "Tagihan Setelah Diskon",
      "Biaya Admin", "Nilai Bersih", "Metode Pembayaran", "Status",
    ],
  },
  package_tracking: {
    title: "Package Recap",
    headers: [
      "Nama Pasien", "Nama Paket", "Total Sesi", "Sesi Terpakai", "Sisa Sesi",
      "Tanggal Mulai", "Tanggal Berakhir", "Status", "Nominal", "Metode Pembayaran", "Dibagikan",
    ],
  },
  accounting: {
    title: "Keuangan",
    headers: [
      "Tanggal", "Sumber", "Jenis", "Kategori", "Sub Kategori", "Deskripsi",
      "Jumlah", "Biaya Admin", "Nilai Bersih", "Metode Pembayaran",
    ],
  },
  medical_records: {
    title: "Rekam Medis",
    headers: [
      "Tanggal", "Nama Pasien", "Jenis Rekam Medis", "Subjective", "Objective",
      "Assessment", "Plan", "Catatan Tindakan",
    ],
  },
  soap: {
    title: "SOAP",
    headers: [
      "Tanggal", "Nama Pasien", "Terapis", "Diagnosis Medis", "Keluhan Utama",
      "Nadi", "Tekanan Darah", "Tinggi Badan", "Berat Badan", "Suhu", "Respirasi", "SpO2",
      "Quick Test", "Inspeksi", "Palpasi", "End Feel", "Auskultasi", "ROM", "Antropometri", "Kekuatan Otot",
      "Nyeri Diam", "Nyeri Gerak", "Nyeri Tekan",
      "Struktur Tubuh", "Keterbatasan Fungsional", "Restriksi Partisipasi",
      "Tes Spesifik", "Radiologi/Lab", "Tujuan Terapi",
    ],
  },
};

const ALL_SHEET_KEYS = Object.keys(SHEET_DEFS) as SheetKey[];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function numOrEmpty(v: unknown) {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  return Number.isNaN(n) ? "" : n;
}

function boolLabel(v: unknown) {
  return v === true ? "Ya" : v === false ? "Tidak" : "";
}

function fmtDateTime(iso: string | null | undefined, tz: string) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("id-ID", {
      timeZone: tz,
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch (_e) {
    return iso;
  }
}

async function getAccessTokenFromRefreshToken(refreshToken: string) {
  if (!CLIENT_ID || !CLIENT_SECRET) {
    throw new Error("Kredensial OAuth (GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET) belum diset di secrets Supabase");
  }
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json();
  if (data.error) {
    throw new Error(`Gagal refresh token Google: ${data.error_description || data.error}`);
  }
  return data.access_token as string;
}

// ---------- Google Sheets API helpers ----------

async function sheetsFetch(path: string, accessToken: string, init: RequestInit = {}) {
  const res = await fetch(`${SHEETS_API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  const data = await res.json();
  if (data.error) {
    throw new Error(data.error.message || JSON.stringify(data.error));
  }
  return data;
}

async function createSpreadsheet(accessToken: string, title: string, tabTitles: string[]) {
  const body = {
    properties: { title },
    sheets: tabTitles.map((t) => ({
      properties: { title: t, gridProperties: { frozenRowCount: 1 } },
    })),
  };
  return sheetsFetch("", accessToken, { method: "POST", body: JSON.stringify(body) });
}

async function getSheetTitleIdMap(accessToken: string, spreadsheetId: string): Promise<Record<string, number>> {
  const data = await sheetsFetch(`/${spreadsheetId}?fields=sheets.properties`, accessToken, { method: "GET" });
  const map: Record<string, number> = {};
  for (const s of data.sheets || []) {
    map[s.properties.title] = s.properties.sheetId;
  }
  return map;
}

async function ensureSheetsExist(accessToken: string, spreadsheetId: string, neededTitles: string[]) {
  const existing = await getSheetTitleIdMap(accessToken, spreadsheetId);
  const missing = neededTitles.filter((t) => !(t in existing));
  if (missing.length === 0) return existing;

  const requests = missing.map((t) => ({
    addSheet: { properties: { title: t, gridProperties: { frozenRowCount: 1 } } },
  }));
  const res = await sheetsFetch(`/${spreadsheetId}:batchUpdate`, accessToken, {
    method: "POST",
    body: JSON.stringify({ requests }),
  });
  for (const reply of res.replies || []) {
    const props = reply.addSheet?.properties;
    if (props) existing[props.title] = props.sheetId;
  }
  return existing;
}

async function formatHeaderRows(accessToken: string, spreadsheetId: string, sheetIdMap: Record<string, number>, titles: string[]) {
  const requests = titles
    .filter((t) => t in sheetIdMap)
    .map((t) => ({
      repeatCell: {
        range: { sheetId: sheetIdMap[t], startRowIndex: 0, endRowIndex: 1 },
        cell: {
          userEnteredFormat: {
            textFormat: { bold: true },
            backgroundColor: { red: 0.9, green: 0.93, blue: 0.98 },
          },
        },
        fields: "userEnteredFormat(textFormat,backgroundColor)",
      },
    }));
  if (requests.length === 0) return;
  await sheetsFetch(`/${spreadsheetId}:batchUpdate`, accessToken, {
    method: "POST",
    body: JSON.stringify({ requests }),
  });
}

async function clearAndWriteSheet(accessToken: string, spreadsheetId: string, title: string, headers: string[], rows: unknown[][]) {
  const sheetRange = encodeURIComponent(`'${title}'`);
  const clearRes = await fetch(`${SHEETS_API}/${spreadsheetId}/values/${sheetRange}:clear`, {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  await clearRes.json().catch(() => null);

  const updateRange = encodeURIComponent(`'${title}'!A1`);
  await sheetsFetch(`/${spreadsheetId}/values/${updateRange}?valueInputOption=USER_ENTERED`, accessToken, {
    method: "PUT",
    body: JSON.stringify({ values: [headers, ...rows] }),
  });
}

async function moveFileToFolder(accessToken: string, fileId: string, folderId: string) {
  try {
    await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?addParents=${folderId}&supportsAllDrives=true`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } catch (_e) {
    // non-fatal, spreadsheet tetap valid meski gagal dipindah ke folder
  }
}

// ---------- Data fetchers (kolom bersih & relevan per domain, bukan raw dump) ----------

// deno-lint-ignore no-explicit-any
async function fetchAllRows(buildQuery: (from: number, to: number) => any) {
  const pageSize = 1000;
  let offset = 0;
  // deno-lint-ignore no-explicit-any
  let all: any[] = [];
  while (true) {
    const { data, error } = await buildQuery(offset, offset + pageSize - 1);
    if (error) throw new Error(error.message);
    all = all.concat(data || []);
    if (!data || data.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

// deno-lint-ignore no-explicit-any
async function fetchPatientsRows(adminClient: any, clinicId: string) {
  const tz = await getClinicTz(adminClient, clinicId); // zona waktu klinik untuk kolom tanggal/jam
  const rows = await fetchAllRows((from, to) =>
    adminClient
      .from("patients")
      .select("medical_record_number, full_name, nickname, gender, birth_date, nik, address, phone, status, created_at")
      .eq("clinic_id", clinicId)
      .order("created_at")
      .order("id")
      .range(from, to)
  );
  return rows.map((r) => [
    r.medical_record_number || "", r.full_name || "", r.nickname || "", r.gender || "",
    r.birth_date || "", r.nik || "", r.address || "", r.phone || "", r.status || "", fmtDateTime(r.created_at, tz),
  ]);
}

// deno-lint-ignore no-explicit-any
async function fetchAppointmentsRows(adminClient: any, clinicId: string) {
  const tz = await getClinicTz(adminClient, clinicId); // zona waktu klinik untuk kolom tanggal/jam
  const rows = await fetchAllRows((from, to) =>
    adminClient
      .from("appointments")
      .select("appointment_date, duration_minutes, status, notes, booking_source, is_homecare, guest_name, patients(full_name), physiotherapists(name), services(name)")
      .eq("clinic_id", clinicId)
      .order("appointment_date")
      .order("id")
      .range(from, to)
  );
  return rows.map((r) => [
    fmtDateTime(r.appointment_date, tz),
    r.patients?.full_name || r.guest_name || "",
    r.physiotherapists?.name || "",
    r.services?.name || "",
    numOrEmpty(r.duration_minutes),
    r.status || "",
    r.booking_source || "",
    boolLabel(r.is_homecare),
    r.notes || "",
  ]);
}

// deno-lint-ignore no-explicit-any
async function fetchDailyRecapRows(adminClient: any, clinicId: string) {
  const rows = await fetchAllRows((from, to) =>
    adminClient
      .from("daily_recaps")
      .select("recap_date, full_name, guest_name, patient_type, therapist_name, service_type, package_type, urutan_session, amount_original, discount_label, discount_value, amount, fee_amount, net_amount, payment_method, status")
      .eq("clinic_id", clinicId)
      .order("recap_date")
      .order("id")
      .range(from, to)
  );
  return rows.map((r) => [
    r.recap_date || "",
    r.full_name || r.guest_name || "",
    r.patient_type || "",
    r.therapist_name || "",
    r.service_type || "",
    r.package_type || "",
    numOrEmpty(r.urutan_session),
    numOrEmpty(r.amount_original),
    r.discount_label || "",
    numOrEmpty(r.discount_value),
    numOrEmpty(r.amount),
    numOrEmpty(r.fee_amount),
    numOrEmpty(r.net_amount),
    r.payment_method || "",
    r.status || "",
  ]);
}

// deno-lint-ignore no-explicit-any
async function fetchPackageRows(adminClient: any, clinicId: string) {
  const rows = await fetchAllRows((from, to) =>
    adminClient
      .from("package_tracking")
      .select("full_name, package_name, total_sessions, sessions_used, sessions_remaining, start_date, end_date, status, nominal, payment_method, is_shared, patients(full_name)")
      .eq("clinic_id", clinicId)
      .order("start_date")
      .order("id")
      .range(from, to)
  );
  return rows.map((r) => [
    r.full_name || r.patients?.full_name || "", r.package_name || "", numOrEmpty(r.total_sessions), numOrEmpty(r.sessions_used),
    numOrEmpty(r.sessions_remaining), r.start_date || "", r.end_date || "", r.status || "",
    numOrEmpty(r.nominal), r.payment_method || "", boolLabel(r.is_shared),
  ]);
}

// deno-lint-ignore no-explicit-any
async function fetchAccountingRows(adminClient: any, clinicId: string) {
  const ownerIncome = await fetchAllRows((from, to) =>
    adminClient
      .from("owner_income")
      .select("date, category, description, amount, fee_amount, net_amount, payment_method, created_at")
      .eq("clinic_id", clinicId).order("date").order("created_at").range(from, to)
  );
  const ownerExpenditures = await fetchAllRows((from, to) =>
    adminClient
      .from("owner_expenditures")
      .select("date, category, description, amount, created_at")
      .eq("clinic_id", clinicId).order("date").order("created_at").range(from, to)
  );
  const adminIncome = await fetchAllRows((from, to) =>
    adminClient
      .from("admin_income")
      .select("date, category, sub_category, description, amount, fee_amount, net_amount, payment_method, created_at")
      .eq("clinic_id", clinicId).order("date").order("created_at").range(from, to)
  );
  const adminExpenses = await fetchAllRows((from, to) =>
    adminClient
      .from("admin_expenses")
      .select("transaction_date, category, sub_category, description, amount, created_at")
      .eq("clinic_id", clinicId).order("transaction_date").order("created_at").range(from, to)
  );

  // deno-lint-ignore no-explicit-any
  const combined: any[] = [
    ...ownerIncome.map((r) => ({ date: r.date, sumber: "Owner", jenis: "Pemasukan", category: r.category, sub: "", desc: r.description, amount: r.amount, fee: r.fee_amount, net: r.net_amount, method: r.payment_method })),
    ...ownerExpenditures.map((r) => ({ date: r.date, sumber: "Owner", jenis: "Pengeluaran", category: r.category, sub: "", desc: r.description, amount: r.amount, fee: "", net: "", method: "" })),
    ...adminIncome.map((r) => ({ date: r.date, sumber: "Admin", jenis: "Pemasukan", category: r.category, sub: r.sub_category, desc: r.description, amount: r.amount, fee: r.fee_amount, net: r.net_amount, method: r.payment_method })),
    ...adminExpenses.map((r) => ({ date: r.transaction_date, sumber: "Admin", jenis: "Pengeluaran", category: r.category, sub: r.sub_category, desc: r.description, amount: r.amount, fee: "", net: "", method: "" })),
  ];
  combined.sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));

  return combined.map((r) => [
    r.date || "", r.sumber, r.jenis, r.category || "", r.sub || "", r.desc || "",
    numOrEmpty(r.amount), numOrEmpty(r.fee), numOrEmpty(r.net), r.method || "",
  ]);
}

// deno-lint-ignore no-explicit-any
async function fetchMedicalRecordsRows(adminClient: any, clinicId: string) {
  const tz = await getClinicTz(adminClient, clinicId); // zona waktu klinik untuk kolom tanggal/jam
  const rows = await fetchAllRows((from, to) =>
    adminClient
      .from("medical_records")
      .select("created_at, record_type, subjective, objective, assessment, plan, treatment_notes, patients(full_name)")
      .eq("clinic_id", clinicId)
      .order("created_at")
      .order("id")
      .range(from, to)
  );
  return rows.map((r) => [
    fmtDateTime(r.created_at, tz), r.patients?.full_name || "", r.record_type || "",
    r.subjective || "", r.objective || "", r.assessment || "", r.plan || "", r.treatment_notes || "",
  ]);
}

// medical_diagnosis di medical_records_detailed disimpan sebagai teks berisi
// array JSON id operational_options (kategori "diagnosa"), bukan label yang
// bisa dibaca. Perlu di-resolve dulu, meniru resolveDiagnosis() di
// MedicalRecordViewSheet.jsx, supaya kolom di spreadsheet berisi nama
// diagnosis, bukan UUID mentah.
// deno-lint-ignore no-explicit-any
async function fetchDiagnosisLabelMap(adminClient: any, clinicId: string) {
  const rows = await fetchAllRows((from, to) =>
    adminClient
      .from("operational_options")
      .select("id, label")
      .eq("clinic_id", clinicId)
      .eq("category", "diagnosa")
      .range(from, to)
  );
  const map: Record<string, string> = {};
  for (const r of rows) map[r.id] = r.label;
  return map;
}

function resolveDiagnosisLabels(raw: unknown, labelMap: Record<string, string>) {
  if (!raw) return "";
  let ids: unknown = raw;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      ids = Array.isArray(parsed) ? parsed : raw;
    } catch (_e) {
      ids = raw;
    }
  }
  const resolveOne = (id: unknown) => (typeof id === "string" && labelMap[id]) || String(id);
  if (Array.isArray(ids)) return ids.map(resolveOne).join(", ");
  return resolveOne(ids);
}

// deno-lint-ignore no-explicit-any
async function fetchSoapRows(adminClient: any, clinicId: string) {
  const [rows, diagnosisLabelMap] = await Promise.all([
    fetchAllRows((from, to) =>
      adminClient
        .from("medical_records_detailed")
        .select(
          `record_date, therapist_name, medical_diagnosis, history_main_problem,
        vital_nadi, vital_blood_pressure, vital_height, vital_weight, vital_temperature, vital_respiration, vital_spo2,
        phy_quick_test, phy_inspection, phy_palpation, phy_endfeel, phy_auscultation, phy_rom, phy_anthropometry, phy_muscle_strength,
        phy_pain_rest, phy_pain_motion, phy_pain_pressure,
        physio_body_structure, physio_functional_limitation, physio_participation_restriction,
        specific_test, radiology_lab, treatment_goal, patients(full_name)`
        )
        .eq("clinic_id", clinicId)
        .order("record_date")
        .order("id")
        .range(from, to)
    ),
    fetchDiagnosisLabelMap(adminClient, clinicId),
  ]);
  return rows.map((r) => [
    r.record_date || "", r.patients?.full_name || "", r.therapist_name || "",
    resolveDiagnosisLabels(r.medical_diagnosis, diagnosisLabelMap), r.history_main_problem || "",
    r.vital_nadi || "", r.vital_blood_pressure || "", r.vital_height || "", r.vital_weight || "",
    r.vital_temperature || "", r.vital_respiration || "", r.vital_spo2 || "",
    r.phy_quick_test || "", r.phy_inspection || "", r.phy_palpation || "", r.phy_endfeel || "",
    r.phy_auscultation || "", r.phy_rom || "", r.phy_anthropometry || "", r.phy_muscle_strength || "",
    r.phy_pain_rest || "", r.phy_pain_motion || "", r.phy_pain_pressure || "",
    r.physio_body_structure || "", r.physio_functional_limitation || "", r.physio_participation_restriction || "",
    r.specific_test || "", r.radiology_lab || "", r.treatment_goal || "",
  ]);
}

// deno-lint-ignore no-explicit-any
async function fetchRowsForKey(adminClient: any, clinicId: string, key: SheetKey) {
  switch (key) {
    case "patients": return fetchPatientsRows(adminClient, clinicId);
    case "appointments": return fetchAppointmentsRows(adminClient, clinicId);
    case "daily_recaps": return fetchDailyRecapRows(adminClient, clinicId);
    case "package_tracking": return fetchPackageRows(adminClient, clinicId);
    case "accounting": return fetchAccountingRows(adminClient, clinicId);
    case "medical_records": return fetchMedicalRecordsRows(adminClient, clinicId);
    case "soap": return fetchSoapRows(adminClient, clinicId);
    default: return [];
  }
}

// ---------- Core sync ----------

// deno-lint-ignore no-explicit-any
async function syncClinicData(adminClient: any, clinicId: string) {
  const { data: settings, error: settingsErr } = await adminClient
    .from("google_sheets_settings")
    .select("spreadsheet_id, enabled_sheets")
    .eq("clinic_id", clinicId)
    .maybeSingle();

  if (settingsErr) throw new Error(settingsErr.message);
  if (!settings?.spreadsheet_id) {
    throw new Error("Spreadsheet backup belum dibuat untuk klinik ini");
  }

  const { data: driveSettings } = await adminClient
    .from("google_drive_settings")
    .select("refresh_token")
    .eq("clinic_id", clinicId)
    .maybeSingle();

  if (!driveSettings?.refresh_token) {
    throw new Error("Akun Google belum terhubung. Hubungkan Google Drive terlebih dahulu di menu Pengaturan.");
  }

  const enabledKeys: SheetKey[] = (settings.enabled_sheets || ALL_SHEET_KEYS).filter((k: string) =>
    ALL_SHEET_KEYS.includes(k as SheetKey)
  );

  const accessToken = await getAccessTokenFromRefreshToken(driveSettings.refresh_token);
  const titles = enabledKeys.map((k) => SHEET_DEFS[k].title);
  await ensureSheetsExist(accessToken, settings.spreadsheet_id, titles);

  for (const key of enabledKeys) {
    const def = SHEET_DEFS[key];
    const rows = await fetchRowsForKey(adminClient, clinicId, key);
    await clearAndWriteSheet(accessToken, settings.spreadsheet_id, def.title, def.headers, rows);
  }

  await adminClient
    .from("google_sheets_settings")
    .update({
      last_synced_at: new Date().toISOString(),
      last_sync_status: "success",
      last_sync_error: null,
    })
    .eq("clinic_id", clinicId);
}

// ---------- HTTP handler ----------

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  try {
    let body: Record<string, unknown> = {};
    try {
      body = await req.json();
    } catch (_e) {
      body = {};
    }
    const action = body.action as string | undefined;

    // ----- Jalur cron: dipanggil pg_cron via pg_net, tanpa sesi user -----
    if (action === "cron_sync_all") {
      if (!(await isInternalCall(req, adminClient))) {
        return json({ error: "Unauthorized" }, 401);
      }

      const { data: rows, error } = await adminClient
        .from("google_sheets_settings")
        .select("clinic_id")
        .not("spreadsheet_id", "is", null)
        .eq("auto_sync_enabled", true);

      if (error) return json({ error: error.message }, 500);

      const results: Record<string, string> = {};
      for (const row of rows || []) {
        try {
          await syncClinicData(adminClient, row.clinic_id);
          results[row.clinic_id] = "success";
        } catch (err) {
          results[row.clinic_id] = err instanceof Error ? err.message : "Unknown error";
          await adminClient
            .from("google_sheets_settings")
            .update({ last_sync_status: "error", last_sync_error: results[row.clinic_id] })
            .eq("clinic_id", row.clinic_id);
        }
      }

      return json({ success: true, results });
    }

    // ----- Jalur user (Owner/Super Admin) -----
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "Missing Authorization header" }, 401);
    }

    const callerClient = createClient(supabaseUrl, serviceRoleKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const jwt = authHeader.replace("Bearer ", "");
    const { data: callerData, error: callerErr } = await callerClient.auth.getUser(jwt);
    if (callerErr || !callerData?.user) {
      return json({ error: "Invalid session" }, 401);
    }

    const { data: profile, error: profileErr } = await adminClient
      .from("users")
      .select("role, clinic_id")
      .eq("id", callerData.user.id)
      .single();

    if (profileErr || !profile) {
      return json({ error: "Profil pengguna tidak ditemukan" }, 403);
    }
    if (!MANAGE_ROLES.includes(profile.role)) {
      return json({ error: "Forbidden: hanya Owner yang bisa mengatur backup Google Sheets" }, 403);
    }
    if (!profile.clinic_id) {
      return json({ error: "Klinik tidak ditemukan untuk akun ini" }, 400);
    }

    const clinicId = profile.clinic_id as string;

    if (action === "create") {
      const { data: existing } = await adminClient
        .from("google_sheets_settings")
        .select("spreadsheet_id, spreadsheet_url")
        .eq("clinic_id", clinicId)
        .maybeSingle();

      if (existing?.spreadsheet_id) {
        return json({ success: true, spreadsheetId: existing.spreadsheet_id, spreadsheetUrl: existing.spreadsheet_url, alreadyExists: true });
      }

      const { data: driveSettings } = await adminClient
        .from("google_drive_settings")
        .select("refresh_token, folder_id")
        .eq("clinic_id", clinicId)
        .maybeSingle();

      if (!driveSettings?.refresh_token) {
        return json({ error: "Hubungkan akun Google Drive terlebih dahulu sebelum membuat spreadsheet backup." }, 400);
      }

      const { data: clinic } = await adminClient
        .from("clinics")
        .select("name")
        .eq("id", clinicId)
        .maybeSingle();

      const accessToken = await getAccessTokenFromRefreshToken(driveSettings.refresh_token);
      const title = `Backup Data - ${clinic?.name || "Klinik"}`;
      const tabTitles = ALL_SHEET_KEYS.map((k) => SHEET_DEFS[k].title);

      const created = await createSpreadsheet(accessToken, title, tabTitles);
      const spreadsheetId = created.spreadsheetId as string;
      const spreadsheetUrl = created.spreadsheetUrl as string;

      const sheetIdMap = await getSheetTitleIdMap(accessToken, spreadsheetId);
      await formatHeaderRows(accessToken, spreadsheetId, sheetIdMap, tabTitles);

      if (driveSettings.folder_id) {
        await moveFileToFolder(accessToken, spreadsheetId, driveSettings.folder_id);
      }

      await adminClient.from("google_sheets_settings").upsert(
        {
          clinic_id: clinicId,
          spreadsheet_id: spreadsheetId,
          spreadsheet_url: spreadsheetUrl,
          enabled_sheets: ALL_SHEET_KEYS,
          auto_sync_enabled: true,
          updated_by: callerData.user.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "clinic_id" }
      );

      try {
        await syncClinicData(adminClient, clinicId);
      } catch (syncErr) {
        console.error("Initial sync setelah create gagal:", syncErr);
      }

      return json({ success: true, spreadsheetId, spreadsheetUrl });
    }

    if (action === "sync") {
      await syncClinicData(adminClient, clinicId);
      return json({ success: true, syncedAt: new Date().toISOString() });
    }

    return json({ error: `Unknown action: ${action}` }, 400);
  } catch (error) {
    console.error("google-sheets-sync error:", error);
    return json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});
