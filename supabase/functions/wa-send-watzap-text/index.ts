// Kirim teks lewat Watzap (waba_send_message) untuk pengiriman manual dari aplikasi,
// misalnya follow-up. POST { to, message } dengan JWT staf klinik.
//
// api_key/number_key Watzap dibaca di sini (service role) dan tidak pernah dikirim
// ke browser. Sebelumnya browser membaca api_key dari wa_settings lalu memanggil
// api.watzap.id sendiri.

import {
  adminClient,
  CORS,
  getCaller,
  json,
  normalizePhone,
} from "../_shared/wa.ts";

const STAFF = ["owner", "admin", "super_admin"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ success: false, error: "Method not allowed" }, 405);

  const admin = adminClient();
  try {
    const caller = await getCaller(req, admin);
    if (!caller) return json({ success: false, error: "Tidak terautentikasi" }, 401);
    if (!STAFF.includes(caller.role) || !caller.clinicId) {
      return json({ success: false, error: "Tidak punya akses" }, 403);
    }

    const p = await req.json().catch(() => ({}));
    const message = String(p.message || "").trim();
    const to = normalizePhone(String(p.to || ""));
    if (!message) return json({ success: false, error: "Isi pesan kosong" }, 400);
    if (message.length > 4096) return json({ success: false, error: "Pesan terlalu panjang (maks 4096 karakter)" }, 400);
    if (to.length < 8) return json({ success: false, error: "Nomor tujuan tidak valid" }, 400);

    const { data: wa } = await admin.from("wa_settings")
      .select("api_key, number_key")
      .eq("clinic_id", caller.clinicId)
      .maybeSingle();
    if (!wa?.api_key || !wa.number_key || wa.number_key === "ALL") {
      return json({ success: false, error: "API key Watzap belum diatur untuk klinik ini." }, 412);
    }

    const res = await fetch("https://api.watzap.id/v1/waba_send_message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: wa.api_key,
        number_key: wa.number_key,
        phone_no: to,
        message,
      }),
    });
    const text = await res.text();
    let out: any = {};
    try { out = JSON.parse(text); } catch { /* biarkan kosong */ }

    // Watzap membalas HTTP 200 juga untuk penolakan; yang menentukan adalah ack.
    const ok = res.ok && out?.ack === "successfully";
    if (!ok) {
      const reason = out?.message || `HTTP ${res.status}`;
      return json({ success: false, error: `Watzap menolak: ${reason}` }, 502);
    }
    return json({ success: true, wamid: out?.wamid ?? null });
  } catch (e) {
    return json({ success: false, error: String((e as Error)?.message || e) }, 500);
  }
});
