import "jsr:@supabase/functions-js/edge-runtime.d.ts";

// Edge Function: pemilih-ocr-ktp
// Menerima gambar KTP (base64) lalu mengekstrak field menggunakan Claude Vision.
// Wajib set secret ANTHROPIC_API_KEY di Supabase (Project Settings > Edge Functions > Secrets).

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const { image_base64, media_type } = await req.json();

    if (!image_base64) {
      return new Response(JSON.stringify({ error: "image_base64 wajib diisi" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "ANTHROPIC_API_KEY belum diset di secrets Supabase" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const systemPrompt = `Kamu adalah OCR khusus KTP Indonesia. Baca gambar KTP yang diberikan dan kembalikan HANYA JSON valid (tanpa markdown, tanpa teks lain) dengan struktur persis berikut:
{
  "nik": string atau null,
  "nama": string atau null,
  "tempat_lahir": string atau null,
  "tanggal_lahir": string format YYYY-MM-DD atau null,
  "jenis_kelamin": "L" atau "P" atau null,
  "alamat": string atau null,
  "rt": string atau null,
  "rw": string atau null,
  "kelurahan": string atau null,
  "kecamatan": string atau null,
  "agama": string atau null,
  "status_perkawinan": string atau null,
  "pekerjaan": string atau null
}
Jika ada field yang tidak terbaca jelas, isi null. Jangan mengarang data.`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-5",
        max_tokens: 1024,
        system: systemPrompt,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "image",
                source: {
                  type: "base64",
                  media_type: media_type || "image/jpeg",
                  data: image_base64,
                },
              },
              { type: "text", text: "Ekstrak data KTP ini menjadi JSON sesuai format yang ditentukan." },
            ],
          },
        ],
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      console.error("Anthropic API error:", JSON.stringify(data));
      const message = data?.error?.message || "Anthropic API menolak permintaan";
      return new Response(JSON.stringify({ error: `Anthropic API error: ${message}`, detail: data }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const textBlock = (data.content || []).find((b: any) => b.type === "text");
    let parsed = null;
    try {
      const clean = (textBlock?.text || "").replace(/```json|```/g, "").trim();
      parsed = JSON.parse(clean);
    } catch (_e) {
      return new Response(JSON.stringify({ error: "Gagal parsing hasil OCR", raw: textBlock?.text }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ data: parsed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
