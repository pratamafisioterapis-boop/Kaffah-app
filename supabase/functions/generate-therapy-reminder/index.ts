
import { corsHeaders } from "./cors.ts";
import { isInternalCall } from "../_shared/internal_auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

const HARI_INDONESIA = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', "Jumat", 'Sabtu'];

const DEFAULT_TEMPLATE = 'Mengingatkan jadwal terapi Anda hari ini jam [jam].';
const DEFAULT_HOMECARE_TEMPLATE = 'Selamat Pagi [nickname] 👋\nMengingatkan jadwal terapi homecare Anda *hari ini* ([hari_booking]) pukul *[jam]*.\nTerapis kami *[terapis]* akan datang ke lokasi Anda sesuai alamat yang telah disepakati.\n\nSalam sehat,\nKaffah Physiotherapy';

// Case-insensitive placeholder fill: Owner-edited templates (typed on mobile,
// pasted from formatted docs, etc.) can end up with inconsistent casing like
// [Hari_Booking] instead of [hari_booking] — a case-sensitive match would
// silently leave those literal in the sent message.
function fillPlaceholders(template: string, data: Record<string, string>) {
  let message = template;
  for (const key of Object.keys(data)) {
    const regex = new RegExp(`\\[${key}\\]`, 'gi');
    message = message.replace(regex, data[key] ?? '');
  }
  return message;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  {
    const authClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );
    if (!(await isInternalCall(req, authClient))) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // 1. Get schedule config
    const { data: config } = await supabaseClient
      .from('wa_schedule_config')
      .select('timing_value')
      .eq('category', 'therapy_reminder')
      .single();

    const scheduledTime = config?.timing_value?.time || '08:00';

    // 2. Get today's confirmed appointments (with patient, therapist, clinic scoping)
    const today = new Date().toISOString().split('T')[0];
    const { data: appointments, error: fetchError } = await supabaseClient
      .from('appointments')
      .select('*, patient:patients(full_name, nickname, phone), therapist:physiotherapists(name)')
      .eq('status', 'confirmed')
      .gte('appointment_date', `${today}T00:00:00`)
      .lte('appointment_date', `${today}T23:59:59`);

    if (fetchError) throw fetchError;

    // Cache templates per clinic_id + category so we don't refetch per appointment
    const templateCache = new Map<string, string | null>();

    const getTemplate = async (clinicId: string | null, category: string) => {
      const cacheKey = `${clinicId ?? 'none'}::${category}`;
      if (templateCache.has(cacheKey)) return templateCache.get(cacheKey);

      let templateText: string | null = null;
      if (clinicId) {
        const { data } = await supabaseClient
          .from('wa_templates')
          .select('template_text')
          .eq('category', category)
          .eq('clinic_id', clinicId)
          .eq('is_enabled', true)
          .maybeSingle();
        templateText = data?.template_text ?? null;
      }
      templateCache.set(cacheKey, templateText);
      return templateText;
    };

    // 4. Process each appointment
    const results = [];
    for (const apt of appointments ?? []) {
      if (!apt.patient || !apt.patient.phone) continue;

      const isHomecare = apt.is_homecare === true;
      const category = isHomecare ? 'therapy_reminder_homecare' : 'therapy_reminder';

      const timeStr = new Date(apt.appointment_date).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
      const hariBooking = HARI_INDONESIA[new Date(apt.appointment_date).getDay()];
      const nickname = apt.patient.nickname || apt.patient.full_name || 'Kak';
      const terapisName = apt.therapist?.name || 'Terapis Kami';

      let templateText = await getTemplate(apt.clinic_id, category);
      if (!templateText) {
        templateText = isHomecare ? DEFAULT_HOMECARE_TEMPLATE : DEFAULT_TEMPLATE;
      }

      const message = fillPlaceholders(templateText, {
        sapaan: '',
        nickname,
        nama: apt.patient.full_name || nickname,
        jam: timeStr,
        jam_terapi: timeStr,
        hari_booking: hariBooking,
        terapis: terapisName,
        lokasi: 'Klinik Kaffah Care',
      });

      const { error: insertError } = await supabaseClient
        .from('follow_up_queue')
        .insert({
          patient_id: apt.patient_id,
          phone_number: apt.patient.phone,
          follow_up_type: category,
          source_id: apt.id,
          source_table: 'appointments',
          message_content: message,
          scheduled_date: today,
          scheduled_time: scheduledTime,
          status: 'pending',
          clinic_id: apt.clinic_id,
        })
        .select()
        .single();

      if (!insertError) results.push(apt.id);
    }

    return new Response(JSON.stringify({ success: true, processed: results.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    });
  }
});
