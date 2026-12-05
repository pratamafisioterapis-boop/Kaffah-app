# Laporan suara Telegram (voice note)

Asisten melapor ke owner lewat **voice note Telegram** dengan suara pria. **Tanpa AI Anthropic / tanpa kredit AI.**

| Bagian | Cara kerja | Biaya |
|---|---|---|
| Isi laporan | `tgreport.build_nightly_report` (SQL) lewat pembungkus `public.tg_voice_report_texts` | tidak ada |
| Naskah lisan | aturan teks di `toSpeech()` (nominal jadi "12 juta 400 ribu rupiah", ▲/▼ jadi naik/turun) | tidak ada |
| Suara | Google Cloud Text-to-Speech, `id-ID-Wavenet-B` (pria), format OGG Opus | kuota gratis ±1 juta karakter/bulan |
| Balasan suara | Google Speech-to-Text lalu **kata kunci** (bukan AI generatif) | kuota gratis ±60 menit/bulan |

## File
- `supabase/functions/telegram-voice/index.ts` — pembuat dan pengirim voice note, deteksi kata kunci.
- `supabase/functions/telegram-webhook/index.ts` — meneruskan `/lapor`, teks "laporan ...", dan pesan suara owner.
- `supabase/migrations/20261205000000_telegram_voice_report.sql` — RPC pembungkus + `send_nightly_report` ikut memanggil voice.

## Cara pakai (owner, chat pribadi dengan bot)
- Otomatis: laporan malam (keuangan lalu operasional) juga datang sebagai voice note.
- `/lapor keuangan`, `/lapor operasional`, `/lapor lengkap`, atau ketik "laporan keuangan".
- Kirim pesan suara (maks. 1 menit): "laporan keuangan", "laporan operasional", "laporan lengkap".
- Kata kunci keuangan: keuangan, omzet, pendapatan, kas, cash, pengeluaran, biaya, untung, bep.
  Kata kunci operasional: operasional, terapis, pasien, jadwal, besok, stok, utilisasi, soap.
- Laporan suara selalu ke chat pribadi owner, tidak ke grup.

## Pemasangan
1. Google Cloud: aktifkan **Cloud Text-to-Speech API** dan **Cloud Speech-to-Text API**, buat API key (batasi ke dua API itu).
2. Secret Supabase: `GOOGLE_SPEECH_API_KEY` (opsional `GOOGLE_TTS_VOICE`, default `id-ID-Wavenet-B`; `id-ID-Wavenet-D` juga pria).
3. Terapkan migrasi, lalu deploy: `supabase functions deploy telegram-voice --no-verify-jwt` dan `telegram-webhook --no-verify-jwt`.
4. Panggil webhook `setup` (action `setup`) agar perintah `/lapor` muncul di menu bot.

Selama `GOOGLE_SPEECH_API_KEY` belum dipasang, cron malam diam saja dan permintaan owner dijawab "belum aktif".

## Catatan
- Teks bebas yang bukan perintah di chat owner masih diteruskan ke `wa-ai-reply` (fitur lama, memakai AI). Perintah laporan sengaja dicegat sebelum itu.
- Pertanyaan bebas ("kenapa omzet turun?") belum didukung karena butuh AI.
