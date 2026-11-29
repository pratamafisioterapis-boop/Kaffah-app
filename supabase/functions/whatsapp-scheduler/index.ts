
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { corsHeaders } from './cors.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // 1. Fetch pending logs that are due
    const now = new Date().toISOString()
    const { data: logs, error: logsError } = await supabaseClient
      .from('wa_schedule_logs')
      .select('*')
      .eq('status', 'pending')
      .lte('scheduled_for', now)
      .limit(50) // Batch size

    if (logsError) throw logsError

    console.log(`Found ${logs.length} pending messages.`)

    const results = []

    for (const log of logs) {
      try {
        // In a real scenario, this would call Twilio/Meta API
        // For now, we simulate success or use a placeholder API call

        // Mock Sending
        const isSuccess = true;

        if (isSuccess) {
          await supabaseClient
            .from('wa_schedule_logs')
            .update({
              status: 'sent',
              sent_at: new Date().toISOString()
            })
            .eq('id', log.id)

          results.push({ id: log.id, status: 'sent' })
        } else {
             throw new Error("Failed to send to provider")
        }

      } catch (sendError) {
        console.error(`Failed to send log ${log.id}:`, sendError)
        await supabaseClient
            .from('wa_schedule_logs')
            .update({
              status: 'failed',
              error_message: sendError.message
            })
            .eq('id', log.id)
        results.push({ id: log.id, status: 'failed', error: sendError.message })
      }
    }

    return new Response(
      JSON.stringify({ success: true, processed: results.length, details: results }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
