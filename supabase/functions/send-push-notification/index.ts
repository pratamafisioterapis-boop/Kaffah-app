import { createClient } from "npm:@supabase/supabase-js@2";
import { GoogleAuth } from "npm:google-auth-library";

const PROJECT_ID = Deno.env.get("GOOGLE_PROJECT_ID")!;

// Cermin push ke Telegram HANYA untuk owner klinik Kaffah Physiotherapy.
// role dan clinic_id dibaca dari tabel users (bukan dari body request), jadi
// pemanggil tidak bisa memalsukannya. send-telegram juga memeriksa ulang.
const TELEGRAM_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a";

async function getAccessToken() {
  const auth = new GoogleAuth({
    credentials: {
      client_email: Deno.env.get("GOOGLE_CLIENT_EMAIL"),
      private_key: Deno.env
        .get("GOOGLE_PRIVATE_KEY")
        ?.replace(/\\n/g, "\n"),
    },
    scopes: [
      "https://www.googleapis.com/auth/firebase.messaging",
    ],
  });

  const client = await auth.getClient();
  const token = await client.getAccessToken();

  return token.token;
}

// Panggilan dari trigger/cron database membawa header x-internal-secret (nilai di tabel
// internal_secrets, hanya terbaca service role). Tanpa itu, pemanggil WAJIB punya sesi login valid.
async function isInternalCall(req: Request, supabase: any): Promise<boolean> {
  const given = req.headers.get("x-internal-secret") || "";
  if (!given) return false;
  const { data } = await supabase.from("internal_secrets").select("value").eq("name", "edge_internal").maybeSingle();
  const expected: string = data?.value || "";
  if (!expected || given.length !== expected.length) return false;
  let diff = 0; // perbandingan waktu-konstan
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}

// Terapis klinik Kaffah Physiotherapy selalu menerima email untuk notifikasi booking (ada appointment_id), selain push
// (walau sudah punya token push). Klinik lain tidak dikirimi email. Pengirim: send-email (domain kaffahphysio.id
// terverifikasi di Resend).
const KAFFAH_CLINIC_ID = "bfdc3fd8-a052-4753-a5b7-229930b3237a";
const EMAIL_RE = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

// deno-lint-ignore no-explicit-any
async function emailTherapist(supabase: any, userRow: any, body: any, targetUrl: string, testTo: string | null): Promise<boolean> {
  try {
    if (!body?.appointment_id) return false;
    if (!["therapist", "physiotherapist"].includes(userRow?.role)) return false;
    if (userRow?.clinic_id !== KAFFAH_CLINIC_ID) return false;

    let to: string | null = testTo;
    if (!to) {
      const { data: ph } = await supabase.from("physiotherapists").select("email, email_notif_enabled").eq("user_id", body.user_id).maybeSingle();
      // Owner dapat mematikan email per terapis (Pengaturan > Email Terapis).
      if (ph && ph.email_notif_enabled === false) return false;
      to = ph?.email || null;
      if (!to) {
        const { data: u } = await supabase.from("users").select("email").eq("id", body.user_id).maybeSingle();
        to = u?.email || null;
      }
    }
    if (!to || !EMAIL_RE.test(to)) return false;

    const link = String(targetUrl || "").startsWith("/") ? `https://kaffahphysio.id${targetUrl}` : null;

    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
      },
      body: JSON.stringify({
        to,
        subject: String(body.title || "Notifikasi").slice(0, 150),
        text: String(body.body || ""),
        link,
        from_name: "Kaffah Physiotherapy",
      }),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  } catch (_e) {
    return false;
  }
}

Deno.serve(async (req) => {
  try {
    const body = await req.json();
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    if (!body?.user_id) {
      return Response.json({ success: false, error: "user_id wajib diisi." }, { status: 400 });
    }

const { data: userData } = await supabase
  .from("users")
  .select("role, clinic_id")
  .eq("id", body.user_id)
  .single();

// Endpoint ini juga dipanggil langsung dari browser (lihat sendPushNotification
// di src/lib/api.js). Tanpa cek ini, pengguna yang login bisa memalsukan
// notifikasi push (judul/isi bebas) ke user_id siapa pun di sistem, bukan
// cuma dirinya sendiri — celah spoofing/phishing lintas klinik. Panggilan
// dari trigger Postgres (net.http_post) tidak membawa header Authorization
// sama sekali; sekarang trigger DB mengirim x-internal-secret (lihat isInternalCall).
const authHeader = req.headers.get("Authorization") || "";
const internalCall = await isInternalCall(req, supabase);
if (!internalCall) {
  if (!authHeader) {
    return Response.json({ success: false, error: "Tidak terautentikasi" }, { status: 401 });
  }
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const callerClient = createClient(Deno.env.get("SUPABASE_URL")!, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: callerAuth, error: callerAuthErr } = await callerClient.auth.getUser();
  if (callerAuthErr || !callerAuth?.user) {
    return Response.json({ success: false, error: "Tidak terautentikasi" }, { status: 401 });
  }

  const isSelf = callerAuth.user.id === body.user_id;
  let isSameClinicManager = false;
  if (!isSelf) {
    const { data: callerRow } = await supabase
      .from("users")
      .select("role, clinic_id")
      .eq("id", callerAuth.user.id)
      .single();
    isSameClinicManager = !!callerRow &&
      ["owner", "admin", "super_admin"].includes(callerRow.role) &&
      (callerRow.role === "super_admin" || (userData?.clinic_id && callerRow.clinic_id === userData.clinic_id));
  }

  if (!isSelf && !isSameClinicManager) {
    return Response.json({ success: false, error: "Anda tidak punya akses untuk mengirim notifikasi ke pengguna ini." }, { status: 403 });
  }
}

// Cermin ke Telegram (hanya owner Kaffah). Dijalankan sebelum pencarian token
// FCM supaya tetap terkirim walau owner belum punya token push. Kegagalan
// Telegram tidak boleh mengganggu push FCM di bawah.
if (userData?.role === "owner" && userData?.clinic_id === TELEGRAM_CLINIC_ID) {
  try {
    const telegramSecret = Deno.env.get("TELEGRAM_INTERNAL_SECRET");
    if (telegramSecret) {
      await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/send-telegram`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-internal-secret": telegramSecret },
        body: JSON.stringify({
          event: "push_owner",
          clinic_id: userData.clinic_id,
          text: `🔔 ${body.title || ""}\n${body.body || ""}`.trim(),
        }),
        signal: AbortSignal.timeout(5000),
      });
    }
  } catch (_) { /* abaikan */ }
}

// Logo klinik dipakai sebagai icon notifikasi supaya tiap klinik lihat
// logonya sendiri, bukan logo Kaffah Tech generik.
let clinicLogoUrl = null;
if (userData?.clinic_id) {
  const { data: clinicData } = await supabase
    .from("clinics")
    .select("logo_url")
    .eq("id", userData.clinic_id)
    .single();
  clinicLogoUrl = clinicData?.logo_url || null;
}

// Kalau caller sudah kirim url tujuan sendiri (mis. notifikasi accounting),
// pakai itu. Kalau tidak, fallback ke default lama berbasis appointment.
let targetUrl = body.url || "/";

// Khusus owner: push yang berisi permintaan persetujuan harus selalu membuka
// halaman persetujuan terkait, walau pengirim lupa/menimpa url dengan halaman
// umum (mis. "/owner" atau kosong). Url spesifik dari pengirim tetap dipakai.
if (userData?.role === "owner") {
  const text = `${body.title || ""} ${body.body || ""}`.toLowerCase();
  const isApprovalRequest =
    /menunggu persetujuan|pengajuan|permintaan persetujuan/.test(text);
  const isGenericUrl = !body.url || body.url === "/" || body.url === "/owner" || body.url === "/owner/dashboard";
  if (isApprovalRequest && isGenericUrl) {
    if (/template/.test(text)) targetUrl = "/owner/settings?tab=subjective_template";
    else if (/izin|cuti|tukar|shift|jadwal/.test(text)) targetUrl = "/owner/physiotherapist-management?tab=timeoff";
    else targetUrl = "/owner/overrides";
  }
}

// Notifikasi informasi (bukan permintaan persetujuan) dari trigger SOAP-first
// punya url yang salah/tidak relevan: "SOAP direvisi" bukan pengajuan sehingga
// halaman Pengajuan selalu kosong, dan "Pasien FREE dicatat" menunjuk rute yang
// tidak ada. Arahkan ke halaman yang benar-benar menampilkan datanya.
if (userData?.role === "owner") {
  const t = String(body.title || "").toLowerCase();
  if (t.startsWith("soap direvisi")) targetUrl = "/owner/overrides?tab=revisions";
  else if (t.startsWith("pasien free dicatat")) targetUrl = "/owner/daily-recap";
}

if (!body.url && targetUrl === "/") {
  if (userData?.role === "owner") {
    targetUrl = `/owner/appointments?date=${body.appointment_date}`;
  }
  else if (userData?.role === "admin") {
    targetUrl = `/admin/appointments?date=${body.appointment_date}`;
  }
  else if (userData?.role === "therapist") {
    targetUrl = `/therapist/booking?date=${body.appointment_date}`;
  }
}

    // Email (khusus terapis Kaffah, notifikasi booking) dikirim lebih dulu dan tidak bergantung pada ada/tidaknya token push.
    // email_test_to / skip_push hanya dihormati untuk panggilan internal dan tidak pernah dipakai di produksi (hanya uji).
    const testTo = internalCall && typeof body.email_test_to === "string" ? body.email_test_to : null;
    const skipPush = internalCall && body.skip_push === true;
    const emailed = await emailTherapist(supabase, userData, body, targetUrl, testTo);

    const { data: tokens, error } = await supabase
      .from("fcm_tokens")
      .select("token")
      .eq("user_id", body.user_id);

    if (error) throw error;

    if (skipPush) return Response.json({ success: true, sent: 0, emailed, skipped_push: true });

    if (!tokens || tokens.length === 0) {
      if (emailed) return Response.json({ success: true, sent: 0, emailed: true });
      throw new Error("FCM token tidak ditemukan");
    }
    const accessToken = await getAccessToken();

    const results = [];

    for (const row of tokens) {
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${PROJECT_ID}/messages:send`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message: {
              token: row.token,
              data: {
                title: body.title,
                body: body.body,
                appointment_date: body.appointment_date,
                appointment_id: body.appointment_id,
                url: targetUrl,
                icon_url: clinicLogoUrl || ""
              },
              // Tanpa ini, FCM mengirim pesan dengan prioritas normal.
              // Saat browser/PWA benar-benar ditutup (bukan cuma minimize),
              // Android menahan pesan prioritas normal karena Doze/App Standby,
              // sehingga notifikasi baru muncul kalau app dibuka lagi (atau tidak
              // muncul sama sekali). Urgency "high" membuat FCM/Android
              // memperlakukan pesan ini sebagai high-priority sehingga tetap
              // dikirim walau app dalam keadaan killed.
              webpush: {
                headers: {
                  Urgency: "high"
                }
              }
            },
          }),
        }
      );

      const responseText = await response.text();

      // Kalau Firebase bilang token sudah tidak terdaftar, hapus dari DB
      // supaya tidak terus-terusan gagal kirim ke token mati
      if (responseText.includes("UNREGISTERED") || responseText.includes("NotRegistered")) {
        await supabase.from("fcm_tokens").delete().eq("token", row.token);
      }

      results.push({
        status: response.status,
        response: responseText,
      });
    }

    return Response.json({
      success: true,
      sent: results.length,
      emailed,
      results,
    });

  } catch (err) {
    return Response.json({
      success: false,
      error: String(err),
    }, {
      status: 500,
    });
  }
});
