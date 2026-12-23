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

## Teks di UI (WAJIB dibaca sebelum menambah atau mengubah teks)

**Jangan tambahkan teks penjelasan di UI kecuali tanpa teks itu user bisa salah mengisi atau salah bertindak.**

- **Hapus** deskripsi yang hanya mengulang judul, label, atau tombol (halaman, kartu, dialog, toast).
- **Ringkas** yang masih perlu: satu kalimat, sekitar 10 kata.
- **Pindahkan** penjelasan yang jarang dibutuhkan ke ikon "i": `<InfoTip>…</InfoTip>` dari `@/components/ui/info-tip` (diketuk di HP).
- **Pertahankan** peringatan yang tidak bisa dibatalkan, syarat isian, dan keterangan yang mencegah salah bayar, salah kirim, atau salah pasien.
- Setiap isian punya label. Placeholder hanya contoh isi, bukan pengganti label. Jangan hapus `aria-label`.
- Toast sukses cukup judul yang menyebut hasilnya ("Tarif disimpan"), tanpa "Berhasil" ditambah kalimat yang sama. Toast gagal menyebut apa yang gagal.
- Bahasa Indonesia, istilah sama untuk hal yang sama. Jangan sebut detail teknis (nama tabel, cron, API) kepada user.
- Dialog tanpa `DialogDescription`: beri `aria-describedby={undefined}` pada `DialogContent`.

## Gaya tampilan halaman staf ("kaca")

- Semua gaya ada di `src/gaya/`. `Gaya.jsx` menyalakannya (`html[data-kaca='on']`) hanya di halaman staf; landing, booking pasien, login, dan portal pasien tidak ikut. Selektor baru di `kaca.css` wajib diawali `html[data-kaca='on']`.
- Warna Tailwind (`blue`, `green`, dst.) dan jarak `5`/`7` adalah variabel di `tailwind.config.js`: di halaman staf memakai palet kaca, di halaman publik memakai nilai bawaan. Jangan menulis warna hex baru.
- Halaman berdaftar memakai `BilahHalaman` (cari, saring, menu lain, satu tombol utama). Tab memakai `data-kseg`.
- Konfirmasi pakai `confirmAction`, pesan gagal pakai `toast` atau `beriTahu`; jangan `window.alert` / `window.confirm`.
- Halaman appointment owner dan admin adalah komponen yang sama (`AdminAppointmentBooking.jsx`).

## Perintah suara (akun owner)

- Semua di `src/suara/`; hanya dimuat di `/owner/...` saat login sebagai owner. Tanpa AI: maksud dikenali dari kata kunci (`lokal.js` pertanyaan, `aksi.js` booking), suara memakai kemampuan browser.
- `data.js` satu-satunya tempat query: selalu saring `clinic_id`, pakai zona klinik (`clinicTime.js`), dan pakai fungsi yang sama dengan tab Finance. Aturan keuangan berubah di `api.js` ikut dengan sendirinya.
- Booking lewat suara memakai fungsi yang sama dengan kalender, jadi pasien menerima WhatsApp yang sama. Aturan baru di `SlotBookingForm.jsx` / `confirmMove` harus ditiru di `aksi.js`.
- Tidak paham = bilang tidak paham. Jangan menebak. Semua perubahan jadwal wajib disetujui dengan ucapan, dan sesi yang sudah berjalan, dibayar, atau punya invoice ditolak.

## Deploy edge function (WAJIB: selalu dari `main`)

Beberapa sesi Claude bekerja paralel di branch masing-masing. Deploy dari branch sesi **menimpa** perubahan sesi lain
yang sudah aktif di server (pernah terjadi 20 Des 2026: fix wa-ai-reply hilang dua kali dalam satu jam).

Alurnya:
1. Commit di branch sesi → buat PR → merge ke `main` (minta izin pengguna untuk merge).
2. Baru deploy, **dari `main`**: workflow "Deploy WA functions" dengan `ref=main`
   (`gh api -X POST repos/pratamafisioterapis-boop/Kaffah-app/actions/workflows/deploy-wa-functions.yml/dispatches -f ref=main -f 'inputs[functions]=wa-ai-reply'`).
3. Jangan deploy dari branch `claude/...`. Kalau perbaikan darurat harus aktif sebelum merge, gabungkan dulu `origin/main`
   terbaru ke branch, deploy, lalu segera merge PR-nya dan deploy ulang dari `main`.
4. Sebelum deploy, cek run terakhir workflow (`.../deploy-wa-functions.yml/runs?per_page=3`); laporkan bila ada deploy dari branch lain.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- When graphify-out/graph.json exists, run `graphify query "<question>"` before your first grep, search or source-file read for a codebase question, and put this rule in every subagent prompt that explores code. Read raw files only for lines the graph or an earlier read already located. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. When the answer is under a Markdown heading, `graphify section "<heading>"` prints that section's text, so the .md need not be opened. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
- A committed graphify-out/graph.json is rewritten whole on every build, so a large diff to it in a pull request is expected. Do not flag it as churn or suggest skipping the graph rebuild or its hooks.
