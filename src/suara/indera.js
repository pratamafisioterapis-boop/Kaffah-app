// Telinga (suara -> teks) dan mulut (teks -> suara), memakai kemampuan bawaan browser. Gratis dan tanpa kunci.
const Web = () => window.SpeechRecognition || window.webkitSpeechRecognition;
export const punyaTelinga = () => !!Web();

// Chrome Android kadang mengulang kalimat dari awal di tiap hasil, jadi hasil yang memuat hasil sebelumnya menggantikannya.
export const sambung = (a) => a.reduce((s, x) => { const t = x.trim(); if (!t) return s; if (!s) return t; const k = s.toLowerCase(), l = t.toLowerCase(); return l.startsWith(k) ? t : k.endsWith(l) ? s : `${s} ${t}`; }, '');

// cb: onTeks(teks, selesai, dugaanLain), onHenti(alasan). Mengembalikan fungsi berhenti.
export const dengar = (cb) => {
  const C = Web(); let r, teks = '', tutup = false, diminta = false, ulang = 0;
  const usai = (a) => { if (!tutup) { tutup = true; cb.onHenti(a); } };
  const buat = () => {
    r = new C(); r.lang = 'id-ID'; r.interimResults = true; r.maxAlternatives = 4; r.continuous = !/Android/i.test(navigator.userAgent);
    r.onresult = (e) => { if (tutup) return; const h = [...e.results]; teks = sambung(h.map((x) => x[0].transcript)); const tetap = h.every((x) => x.isFinal);
      // Dugaan lain dari pengenal suara, dipakai bila dugaan pertamanya tidak dipahami.
      cb.onTeks(teks, tetap, tetap && h.length === 1 ? [...h[0]].slice(1).map((x) => x.transcript.trim()).filter(Boolean) : []); };
    r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') usai(e.error); };
    r.onend = () => { if (!tutup && !diminta && !teks && ulang < 2) { ulang += 1; setTimeout(() => { if (!tutup && !diminta) buat(); }, 120); return; } usai('stopped'); };
    try { r.start(); } catch { queueMicrotask(() => usai('gagal')); }
  };
  buat(); return () => { diminta = true; try { r.stop(); setTimeout(() => usai('stopped'), 900); } catch { usai('stopped'); } };
};

// Suara Indonesia paling natural yang ada di perangkat: neural (Edge) dulu, lalu Google, lalu bawaan.
const suaraTerbaik = (s) => { const n = (x) => (/natural|neural/i.test(x.name) ? 0 : /google/i.test(x.name) ? 1 : x.localService ? 3 : 2); return s.getVoices().filter((x) => /^(id|in)([-_]|$)/i.test(x.lang)).sort((a, b) => n(a) - n(b))[0]; };
export const ucapkan = (teks) => new Promise((ok, no) => {
  const t = teks.replace(/\*/g, '').slice(0, 1900); const s = window.speechSynthesis; if (!s) { no({ code: 'tidak_ada' }); return; } s.cancel();
  const u = new SpeechSynthesisUtterance(t); u.lang = 'id-ID'; const v = suaraTerbaik(s); if (v) u.voice = v;
  const jaga = setTimeout(() => no({ code: 'macet' }), 4000 + t.length * 120); u.onend = () => { clearTimeout(jaga); ok(); }; u.onerror = (e) => { clearTimeout(jaga); no({ code: e.error }); }; s.speak(u);
});
export const diam = () => { try { window.speechSynthesis?.cancel(); } catch { /* tidak ada */ } };
// iPhone hanya mau bicara bila suara pertama dipicu langsung oleh ketukan.
let dibuka = false;
export const bukaMulut = () => { if (dibuka || !window.speechSynthesis) return; dibuka = true; try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; window.speechSynthesis.speak(u); } catch { /* tidak apa-apa */ } };
