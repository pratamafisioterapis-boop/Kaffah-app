# Kaffah App — catatan untuk Claude

## WhatsApp (WAJIB baca sebelum menyentuh apa pun yang berhubungan dengan WA)

Klinik memakai **dua nomor WhatsApp resmi (WABA)** dari dua provider berbeda:

- **Watzap** — 0812-3333-9435 — jalur utama (pesan otomatis, inbox, AI). Kredensial di tabel `wa_settings`.
- **Bablast** — 0852-4596-5745 ("nomor Kimmy") — jalur tambahan untuk chat masuk + balasan AI. API key di secret `BABLAST_WABA_API_KEY`.

Peta lengkap (file mana untuk perubahan apa, jebakan penamaan, saklar per jalur) ada di
**`docs/WA_PROVIDERS.md`**. Baca itu dulu, lalu `docs/WA_AI_ASSISTANT.md` bila menyangkut AI.

Peringatan cepat:
- Tombol / toast berlabel "Bablast" di kalender booking (label sengaja dipertahankan) sebenarnya saklar **Watzap** = `wa_settings.enabled`; saklar Bablast asli hanya di `AiChannelToggles.jsx`.
- Pesan otomatis terjadwal (reminder, invoice, follow-up, feedback) hanya lewat Watzap; Bablast tidak punya template.
- Jangan menulis API key/token ke repo.
- Ubah nomor/provider/alur WA → perbarui `docs/WA_PROVIDERS.md` di commit yang sama.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
