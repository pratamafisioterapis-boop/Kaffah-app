import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

Deno.serve(async (req) => {

  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  )

  // 🔥 AMBIL 1 DATA TERBARU SAJA
  const { data: queue } = await supabase
    .from('follow_up_queue')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: false })
    .limit(1)

  if (!queue || queue.length === 0) {
    return new Response(JSON.stringify({ skipped: true }), { status: 200 })
  }

  const item = queue[0]

  // 🔥 CEK TOGGLE + PROVIDER KHUSUS KLINIK PEMILIK ANTRIAN INI
  const { data: setting } = await supabase
    .from('wa_settings')
    .select('enabled, api_provider')
    .eq('clinic_id', item.clinic_id)
    .maybeSingle()

  if (!setting?.enabled) {
    return new Response(JSON.stringify({ skipped: true }), { status: 200 })
  }

  if (setting.api_provider !== 'wablas') {
    return new Response(JSON.stringify({ skipped: true }), { status: 200 })
  }

  const res = await fetch(
    `${Deno.env.get('SUPABASE_URL')}/functions/v1/send-whatsapp`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`
      },
      body: JSON.stringify({
        phone: item.phone_number,
        message: item.message_content,
        followup_id: item.id,
        clinic_id: item.clinic_id
      })
    }
  )

  if (res.ok) {
    await supabase
      .from('follow_up_queue')
      .update({
        status: 'completed',
        sent_at: new Date().toISOString()
      })
      .eq('id', item.id)
  } else {
    await supabase
      .from('follow_up_queue')
      .update({
        status: 'failed'
      })
      .eq('id', item.id)
  }

  return new Response(JSON.stringify({ success: true }), { status: 200 })

})
