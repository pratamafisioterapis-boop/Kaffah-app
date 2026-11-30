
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

    const { data: config } = await supabaseClient
      .from('wa_schedule_config')
      .select('timing_value')
      .eq('category', 'package_expiry')
      .single();

    const scheduledTime = config?.timing_value?.time || '10:00';
    const today = new Date();

    // Calculate dates for 7, 3, 1 days from now
    const targetDates = [1, 3, 7].map(days => {
      const d = new Date(today);
      d.setDate(d.getDate() + days);
      return d.toISOString().split('T')[0];
    });

    const { data: expiringPackages } = await supabaseClient
      .from('package_tracking')
      .select('*, patient:patients(full_name, phone)')
      .eq('status', 'aktif') // or 'active' depending on your data
      .in('end_date', targetDates);

    const { data: template } = await supabaseClient
      .from('wa_templates')
      .select('template_text')
      .eq('category', 'package_expiry')
      .single();
    const templateText = template?.template_text || 'Paket Anda akan segera berakhir.';

    const results = [];
    if (expiringPackages) {
      for (const pkg of expiringPackages) {
        if (!pkg.patient) continue;

        // Calculate days remaining
        const endDate = new Date(pkg.end_date);
        const diffTime = Math.abs(endDate - today);
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        let message = templateText
          .replace('{patient_name}', pkg.patient.full_name || 'Pasien')
          .replace('{days}', diffDays.toString());

        const { error: insertError } = await supabaseClient
          .from('follow_up_queue')
          .insert({
            patient_id: pkg.patient_id,
            phone_number: pkg.patient.phone,
            follow_up_type: 'package_expiry',
            source_id: pkg.id,
            source_table: 'package_tracking',
            message_content: message,
            scheduled_date: new Date().toISOString().split('T')[0], // Alert created today
            scheduled_time: scheduledTime,
            status: 'pending'
          });

        if (!insertError) results.push(pkg.id);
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
