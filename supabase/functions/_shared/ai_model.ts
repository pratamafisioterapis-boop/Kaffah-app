// Satu-satunya sumber nama model AI untuk fungsi Kaffah (arahan owner 26 Des 2026: semua AI memakai Haiku).
// Secret lama yang masih berisi model lain (mis. Sonnet) diabaikan, supaya tidak ada jalur yang diam-diam memakai model mahal.

export const MODEL_HAIKU = "claude-haiku-5-5";

/** Nama model dari secret hanya dipakai bila keluarga Haiku; selain itu Haiku bawaan. */
export function hanyaHaiku(nama?: string | null): string {
  const m = String(nama ?? "").trim();
  if (!m) return MODEL_HAIKU;
  if (/^claude-haiku-/.test(m)) return m;
  console.warn(`[ai_model] secret berisi model bukan Haiku (${m}), diabaikan`);
  return MODEL_HAIKU;
}

export type Usaha = "low" | "medium" | "high";

/**
 * Tingkat berpikir. Haiku 5.5 berpikir dulu sebelum menjawab dan token berpikir ikut dihitung di max_tokens;
 * "low" untuk klasifikasi singkat, "high" untuk percobaan ulang. Model Haiku lama tidak mengenal parameter ini.
 */
export function aturUsaha(model: string, usaha: Usaha): Record<string, unknown> {
  return model.startsWith("claude-haiku-5") ? { output_config: { effort: usaha } } : {};
}

/** Batas token untuk jawaban singkat, dengan ruang berpikir. Batas 10-120 token bisa habis sebelum ada teks. */
export function batasSingkat(maxTokens: number): number {
  return Math.max(1024, maxTokens + 800);
}
