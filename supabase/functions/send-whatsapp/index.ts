import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"
import { getClinicTz } from "../_shared/clinic_time.ts"

// Hanya panggilan internal yang diterima: bearer = service role key (dipakai process-booking-whatsapp-now),
// atau header x-internal-secret (nilai di tabel internal_secrets, hanya terbaca service role).
// Sebelumnya user login mana pun bisa memicu pengiriman WhatsApp lewat kunci API klinik lain
// dengan mengisi clinic_id sembarang.
function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function isInternalCall(req: Request): Promise<boolean> {
  const svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  const bearer = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "")
  if (svc && bearer && safeEqual(bearer, svc)) return true
  const given = req.headers.get("x-internal-secret") || ""
  if (!given || !svc) return false
  const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", svc)
  const { data } = await admin.from("internal_secrets").select("value").eq("name", "edge_internal").maybeSingle()
  const expected: string = data?.value || ""
  return !!expected && safeEqual(given, expected)
}

serve(async (req) => {
  if (!(await isInternalCall(req))) {
    return new Response(
      JSON.stringify({ success: false, error: "Tidak diizinkan" }),
      { status: 401 }
    )
  }

  try {
    const { phone, followup_id, clinic_id } = await req.json()

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    )

    const { data: setting } = await supabase
      .from("wa_settings")
      .select("enabled, api_provider, api_key")
      .eq("clinic_id", clinic_id)
      .maybeSingle()

    if (!setting?.enabled) {
      return new Response(
        JSON.stringify({ skipped: true, reason: "Bablast OFF" }),
        { status: 200 }
      )
    }

    if (!setting.api_key) {
      return new Response(
        JSON.stringify({ success: false, error: "api_key belum diisi untuk klinik ini" }),
        { status: 500 }
      )
    }

    if (!followup_id) {
      return new Response(
        JSON.stringify({ success: false, error: "followup_id wajib untuk kirim template booking" }),
        { status: 400 }
      )
    }

    const { data: followup } = await supabase
      .from("follow_up_queue")
      .select("*, patient:patients(full_name)")
      .eq("id", followup_id)
      .single()

    if (!followup) {
      return new Response(
        JSON.stringify({ success: false, error: "Antrian tidak ditemukan" }),
        { status: 404 }
      )
    }

    const { data: appointment } = await supabase
      .from("appointments")
      .select("appointment_date, guest_name")
      .eq("id", followup.source_id)
      .maybeSingle()

    const tz = await getClinicTz(supabase, clinic_id) // jam & tanggal pesan mengikuti zona waktu klinik
    const apptDate = appointment?.appointment_date ? new Date(appointment.appointment_date) : null

    const fullName = followup.patient?.full_name || appointment?.guest_name || followup.guest_name || "-"
    const tanggal = apptDate
      ? apptDate.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: tz })
      : "-"
    const jam = apptDate
      ? apptDate.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: tz })
      : "-"

    if (!phone) {
      return new Response(
        JSON.stringify({ success: false, error: "Missing phone" }),
        { status: 400 }
      )
    }

    let waPhone = phone.replace(/\D/g, "")
    if (waPhone.startsWith("0")) waPhone = "62" + waPhone.substring(1)

    // ===============================
    // WATZAP CONFIG — WABA Template (booking_appointment)
    // ===============================
    const response = await fetch("https://api.watzap.id/v1/waba_send_message_template", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        api_key: setting.api_key,
        phone_no: waPhone,
        template_name: "booking_appointment",
        template_language: "id",
        parameter: [
          {
            full_name: fullName,
            tanggal: tanggal,
            jam: jam
          }
        ]
      })
    })

    const result = await response.text()

    if (!response.ok) {
      return new Response(JSON.stringify({ success: false, error: result }), { status: 400 })
    }

    return new Response(JSON.stringify({ success: true, data: result }), { status: 200 })

  } catch (error) {
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      { status: 500 }
    )
  }
})
