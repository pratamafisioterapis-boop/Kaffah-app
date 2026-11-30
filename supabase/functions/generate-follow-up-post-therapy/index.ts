
import { corsHeaders } from "./cors.ts";
import { isInternalCall } from "../_shared/internal_auth.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";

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
      .eq('category', 'follow_up')
      .single();

    const scheduledTime = config?.timing_value?.time || '09:00';
    const today = new Date().toISOString().split('T')[0];

    // 2. Logic: Find patients who had therapy recently (e.g. 3 days ago)
    // and have NO future appointments scheduled
    // For simplicity per prompt: "Query daily_recaps for most recent recap per patient where no future appointments exist"

    // Using RPC or complex query would be better, but doing simplified logic here:
    // Fetch distinct patients from daily_recaps in last 7 days
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const { data: recentRecaps } = await supabaseClient
      .from('daily_recaps')
      .select('id, patient_id, recap_date, patient:patients(full_name, phone)')
      .gte('recap_date', sevenDaysAgo.toISOString().split('T')[0])
      .order('recap_date', { ascending: false });

    // Deduplicate patients (keep most recent)
    const patientMap = new Map();
    recentRecaps?.forEach(recap => {
      if (!patientMap.has(recap.patient_id)) {
        patientMap.set(recap.patient_id, recap);
      }
    });

    const uniquePatients = Array.from(patientMap.values());
    const results = [];

    // 3. Get template
    const { data: template } = await supabaseClient
      .from('wa_templates')
      .select('template_text')
      .eq('category', 'follow_up')
      .single();
    const templateText = template?.template_text || 'Bagaimana kondisi Anda?';

    for (const recap of uniquePatients) {
      if (!recap.patient_id || !recap.patient) continue;

      // Check for future appointments
      const { count } = await supabaseClient
        .from('appointments')
        .select('*', { count: 'exact', head: true })
        .eq('patient_id', recap.patient_id)
        .gte('appointment_date', today);

      if (count === 0) {
        // No future appointment, schedule follow-up
        let message = templateText.replace('{patient_name}', recap.patient.full_name || 'Pasien');

        const { error: insertError } = await supabaseClient
          .from('follow_up_queue')
          .insert({
            patient_id: recap.patient_id,
            phone_number: recap.patient.phone,
            follow_up_type: 'follow_up',
            source_id: recap.id,
            source_table: 'daily_recaps',
            message_content: message,
            scheduled_date: today,
            scheduled_time: scheduledTime,
            status: 'pending'
          });

        if (!insertError) results.push(recap.patient_id);
      }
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
