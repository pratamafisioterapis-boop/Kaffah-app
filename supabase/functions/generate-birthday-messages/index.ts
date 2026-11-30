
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
      .eq('category', 'birthday')
      .single();

    const scheduledTime = config?.timing_value?.time || '07:00';

    // Supabase doesn't support EXTRACT in simple queries easily via JS client for filtering
    // But we can use a raw SQL query via RPC or filter in code for small datasets.
    // For reliability, let's use RPC if possible, but since we can't create RPC here easily,
    // we'll fetch patients and filter in JS (assuming patient count < 10000 for now, otherwise needs RPC)

    // BETTER APPROACH: Use RPC we created in migration earlier or a direct SQL query via Postgrest?
    // Supabase client doesn't support raw SQL string directly.
    // We will select all patients with birth_date NOT NULL and filter in memory (not ideal for huge scale but works)

    const { data: patients } = await supabaseClient
      .from('patients')
      .select('id, full_name, phone, birth_date')
      .not('birth_date', 'is', null)
      .eq('status', 'aktif');

    const today = new Date();
    const currentMonth = today.getMonth() + 1; // 0-indexed
    const currentDay = today.getDate();

    const birthdayPatients = patients?.filter(p => {
      const dob = new Date(p.birth_date);
      return (dob.getMonth() + 1) === currentMonth && dob.getDate() === currentDay;
    }) || [];

    const { data: template } = await supabaseClient
      .from('wa_templates')
      .select('template_text')
      .eq('category', 'birthday')
      .single();
    const templateText = template?.template_text || 'Selamat Ulang Tahun!';

    const results = [];
    for (const p of birthdayPatients) {
      let message = templateText.replace('{patient_name}', p.full_name || 'Pasien');

      const { error: insertError } = await supabaseClient
        .from('follow_up_queue')
        .insert({
          patient_id: p.id,
          phone_number: p.phone,
          follow_up_type: 'birthday',
          source_id: p.id,
          source_table: 'patients',
          message_content: message,
          scheduled_date: today.toISOString().split('T')[0],
          scheduled_time: scheduledTime,
          status: 'pending'
        });

      if (!insertError) results.push(p.id);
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
