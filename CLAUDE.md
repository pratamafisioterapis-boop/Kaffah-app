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
