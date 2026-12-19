// Pemanggilan Google Business Profile untuk posting (localPosts). Token dibuat dari refresh token yang
// sudah tersimpan di google_business_settings (akun OAuth gbp-oauth, scope business.manage).
// Dipakai social-post-approval; gbp-reviews-sync tetap memiliki salinan sendiri untuk ulasan.

const GBP_API = "https://mybusiness.googleapis.com/v4";

export async function gbpAccessToken(refreshToken: string): Promise<string> {
  const clientId = Deno.env.get("GOOGLE_OAUTH_CLIENT_ID") ?? "";
  const clientSecret = Deno.env.get("GOOGLE_OAUTH_CLIENT_SECRET") ?? "";
  if (!clientId || !clientSecret) throw new Error("Secret GOOGLE_OAUTH_CLIENT_ID/SECRET belum diatur");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error === "invalid_grant"
        ? "Akses Google kedaluwarsa, hubungkan ulang Google Business Profile"
        : `Token Google gagal: ${data.error ?? res.status}`,
    );
  }
  return data.access_token as string;
}

/** Buat satu localPost. `parent` = "accounts/{a}/locations/{l}". Mengembalikan name dan searchUrl. */
export async function gbpCreateLocalPost(
  token: string,
  parent: string,
  body: Record<string, unknown>,
): Promise<{ name: string; searchUrl?: string }> {
  let lastErr = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${GBP_API}/${parent}/localPosts`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    if (res.ok) {
      const j = text ? JSON.parse(text) : {};
      if (!j.name) throw new Error("Google tidak mengembalikan ID posting");
      return { name: String(j.name), searchUrl: j.searchUrl ? String(j.searchUrl) : undefined };
    }
    lastErr = `${res.status} ${text.slice(0, 300)}`;
    // Hanya coba ulang bila kuota (429) atau gangguan sementara (5xx). Posting yang gagal 4xx tidak diulang.
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
  }
  throw new Error(`Google Business gagal memposting: ${lastErr}`);
}
