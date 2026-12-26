// Pesan error untuk pengguna: bahasa manusia, ada jalan keluar, muncul di dekat kolomnya.
// Dipanggil dari toast(), jadi berlaku untuk semua halaman tanpa mengubah pemanggilnya.

const SEBAB = [
  [/failed to fetch|networkerror|network request|load failed|err_internet|fetch failed|timeout|timed out|aborted|offline/i, 'jaringan', 'Internet terputus', 'Isian Anda masih ada. Cek koneksi, lalu coba lagi.'],
  [/jwt|refresh token|session.*(expired|missing|not found)|not authenticated|unauthorized|\b401\b/i, 'sesi', 'Sesi Anda sudah habis', 'Masuk lagi untuk melanjutkan.'],
  [/row-level security|permission denied|insufficient|forbidden|\b403\b|42501/i, 'izin', 'Akun ini belum punya akses', 'Minta owner atau admin membukakan aksesnya.'],
  [/duplicate key|already exists|23505|unique constraint/i, 'ganda', 'Data ini sudah ada', 'Cari dulu data yang sama, atau ganti nama/nomornya.'],
  [/foreign key|still referenced|23503/i, 'terpakai', 'Data ini masih dipakai', 'Lepaskan dulu dari data lain, baru dihapus.'],
  [/null value in column|not-null|23502/i, 'kosong', 'Ada isian wajib yang kosong', 'Lengkapi kolom bertanda *, lalu simpan lagi.'],
  [/value too long|22001/i, 'panjang', 'Isian terlalu panjang', 'Persingkat tulisannya, lalu simpan lagi.'],
  [/invalid input syntax|22p02|22007|out of range|22003/i, 'format', 'Ada isian yang formatnya belum pas', 'Cek lagi angka dan tanggalnya, lalu simpan lagi.'],
  [/check constraint|23514/i, 'aturan', 'Ada isian yang belum sesuai aturan', 'Cek lagi pilihan dan angkanya, lalu simpan lagi.'],
  [/payload too large|\b413\b|exceeded the maximum/i, 'besar', 'Berkasnya terlalu besar', 'Pilih berkas yang lebih kecil, lalu unggah lagi.'],
  [/rate limit|too many requests|\b429\b/i, 'sibuk', 'Terlalu banyak percobaan', 'Tunggu sebentar, lalu coba lagi.'],
  [/\b50[0-4]\b|internal server|bad gateway|unavailable|non-2xx|connection.*(closed|refused)/i, 'sibuk', 'Server sedang sibuk', 'Tunggu sebentar, lalu coba lagi.'],
  [/invalid login credentials/i, 'masuk', 'Email atau password belum cocok', 'Cek lagi penulisannya, atau pakai Lupa Password.'],
  [/PGRST\d+|\brelation\b|\bcolumn\b.*does not exist|schema cache|is not a function|cannot read|undefined|unexpected token|\bRPC\b|syntax error|violates/i, 'teknis', '', 'Ada gangguan di sistem. Coba lagi, dan hubungi admin bila berulang.'],
];
const UMUM = /^(gagal|error|kesalahan|terjadi kesalahan|validasi( gagal)?|error validasi|validasi error|oops|ups)\W*$/i;
const VALIDASI = /wajib|harus (di)?(isi|pilih|lebih)|belum (di)?(isi|pilih|lengkap|valid)|lengkapi|tidak valid|mohon (isi|pilih|lengkapi)|(silakan|harap) (isi|pilih|lengkapi)|^(isi|pilih|tulis) |minimal \d+/i;
const teks = (v) => (typeof v === 'string' ? v : v == null ? '' : typeof v === 'number' ? String(v) : null);

// ---- Kolom yang dimaksud -------------------------------------------------
const BUANG = new Set('wajib diisi isi harus belum dipilih pilih tidak valid lengkap lengkapi data dan atau dulu terlebih dahulu silakan mohon harap minimal satu untuk yang ini di ke dengan benar sebelum menyimpan simpan karakter lebih dari nilai kolom gagal validasi salah tulis cukup semua field nya baru anda yg pakai masukkan'.split(' '));
const kata = (s) => (s || '').toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/no\.|nomor/g, 'nomor').replace(/hp|whatsapp|\bwa\b|telepon/g, 'hp').replace(/jumlah|nominal|harga/g, 'nominal').match(/[a-z]+/g)?.filter((w) => !BUANG.has(w)) || [];
const KONTROL = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea, select, button[role=combobox], button[aria-haspopup=dialog]';
const tampak = (e) => e.getClientRects().length > 0;
const kosong = (c) => (c.tagName === 'BUTTON' ? c.hasAttribute('data-placeholder') || !!c.querySelector('[data-placeholder], .text-muted-foreground') || /^(pilih|cari|semua|-+)/i.test(c.innerText.trim()) : !String(c.value || '').trim());
const wadah = () => { const d = [...document.querySelectorAll('[role=dialog][data-state=open], [role=alertdialog][data-state=open]')].filter((x) => tampak(x) && !x.closest('[data-radix-popper-content-wrapper]')); return d.at(-1) || document.querySelector('main') || document.body; };
const kolom = (box) => {
  const pakai = new Set(); const r = [];
  for (const l of box.querySelectorAll('label')) {
    if (!tampak(l)) continue; let c = l.control?.matches(KONTROL) ? l.control : l.htmlFor && document.getElementById(l.htmlFor);
    if (c && !c.matches(KONTROL)) c = null;
    if (!c) { // kontrol pertama setelah label ini, sebelum label berikutnya
      const urut = [...box.querySelectorAll(`label, ${KONTROL}`)]; const n = urut.slice(urut.indexOf(l) + 1).find((x) => tampak(x) && !l.contains(x)); if (n && n.tagName !== 'LABEL') c = n;
    }
    if (c && !pakai.has(c) && tampak(c) && !c.disabled) { pakai.add(c); r.push({ c, nama: (l.innerText || '').split('\n')[0].replace(/[*:]|\(.*?\)/g, '').trim(), wajib: /\*/.test(l.innerText) || c.required }); }
  }
  for (const c of box.querySelectorAll(KONTROL)) { if (pakai.has(c) || !tampak(c) || c.disabled || c.closest('[data-kbar]')) continue; const n = c.getAttribute('aria-label') || c.placeholder || ''; if (n && !/^cari\b.*(\.{3}|…)$/i.test(n)) r.push({ c, nama: n.replace(/\.{3}|…/g, ''), wajib: c.required }); }
  return r;
};
const cocok = (f, bagian) => { const a = kata(f.nama); return a.length > 0 && bagian.some((b) => b.length > 0 && (b.every((w) => a.includes(w)) || a.every((w) => b.includes(w)))); };

const bersih = (c) => { c.removeAttribute('aria-invalid'); const n = c.dataset.kSalah && document.getElementById(c.dataset.kSalah); n?.remove(); if (c.getAttribute('aria-describedby') === c.dataset.kSalah) c.removeAttribute('aria-describedby'); delete c.dataset.kSalah; };
let no = 0;
const tandai = ({ c }, isi) => {
  if (c.dataset.kSalah) bersih(c);
  const p = document.createElement('p'); p.id = `k-salah-${++no}`; p.className = 'k-salah'; p.setAttribute('role', 'alert'); p.textContent = isi;
  // Taruh tepat di bawah kolom; bila kolomnya sebaris dengan ikon/tombol, di bawah barisnya.
  let e = c; for (let i = 0; i < 4 && e.parentElement; i++) { const q = e.parentElement; const s = getComputedStyle(q); const baris = s.display.includes('flex') && !s.flexDirection.startsWith('column'); if (baris || (s.position === 'relative' && q.querySelectorAll(KONTROL).length === 1 && !q.querySelector('label'))) e = q; else break; }
  e.insertAdjacentElement('afterend', p); c.setAttribute('aria-invalid', 'true'); c.setAttribute('aria-describedby', p.id); c.dataset.kSalah = p.id;
  // Form yang sudah menulis pesannya sendiri di bawah kolom: jangan dobel.
  setTimeout(() => { let q = p.parentElement; for (let i = 0; i < 3 && q && q.querySelectorAll(KONTROL).length <= 1; i++, q = q.parentElement) if ([...q.querySelectorAll('[class*="text-red-"], [class*="text-rose-"], .text-destructive')].some((x) => /^(P|SPAN|DIV)$/.test(x.tagName) && x.textContent.trim().length > 6)) { p.remove(); return; } }, 60);
  const lepas = () => bersih(c); c.addEventListener('input', lepas, { once: true }); c.addEventListener('click', lepas, { once: true });
};
// true bila pesan sudah ditaruh di kolomnya, sehingga toast tidak perlu muncul.
const keKolom = (pesan) => {
  if (!VALIDASI.test(pesan)) return false;
  const semua = kolom(wadah()); const isiKosong = /wajib|belum (di)?(isi|pilih|lengkap)|lengkapi|mohon|silakan|harap|^(isi|pilih|tulis) /i.test(pesan);
  const bagian = pesan.split(/[,.;/]|\bdan\b|\batau\b|&/i).map(kata).filter((x) => x.length);
  let kena = semua.filter((f) => cocok(f, bagian)); const ada = kena.length;
  if (isiKosong) kena = kena.filter((f) => kosong(f.c));
  if (!ada && isiKosong && !bagian.length) kena = semua.filter((f) => f.wajib && kosong(f.c));
  if (!kena.length || kena.length > 12) return false;
  const pendek = pesan.replace(/\s+/g, ' ').trim();
  kena.forEach((f) => tandai(f, isiKosong && (kena.length > 1 || pendek.length > 70) ? `${f.nama} belum ${f.c.tagName === 'BUTTON' || f.c.tagName === 'SELECT' ? 'dipilih' : 'diisi'}` : pendek));
  const c = kena[0].c; const halus = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  c.scrollIntoView({ block: 'center', behavior: halus ? 'smooth' : 'auto' }); c.focus({ preventScroll: true });
  return true;
};

// ---- Jalan keluar ---------------------------------------------------------
let tombol = null, kapan = 0;
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const b = e.target.closest?.('button, [role=menuitem], [role=switch]'); if (b && !b.closest('[data-k-toast]')) { tombol = b; kapan = Date.now(); } }, true);

/** Jenis sebab sebuah pesan gagal ('jaringan', 'sibuk', 'izin', ...), atau null bila tidak dikenal. */
export const jenisGalat = (pesan) => SEBAB.find(([re]) => re.test(String(pesan || '')))?.[1] || null;

/** Mengembalikan props toast yang sudah dirapikan, atau null bila pesannya sudah tampil di kolom. */
export const rapikanPesan = (p) => {
  if (document.documentElement.dataset.kaca !== 'on') return p; // halaman publik: pesan asli
  const judul = teks(p.title), isi = teks(p.description); if (judul == null || isi == null) return p;
  const gabung = `${judul} ${isi}`; const merah = p.variant === 'destructive' || /gagal|error/i.test(judul);
  const s = merah && SEBAB.find(([re]) => re.test(gabung));
  if (s) {
    const [, jenis, t, saran] = s; const memuat = /memuat|muat|load/i.test(judul); const asal = UMUM.test(judul.trim()) || !judul ? '' : judul;
    let action = p.action;
    if (!action && jenis === 'sesi') action = { label: 'Masuk lagi', onClick: () => window.location.assign('/login') };
    else if (!action && ['jaringan', 'sibuk', 'teknis'].includes(jenis)) { const b = tombol; if (memuat) action = { label: 'Muat ulang', onClick: () => window.location.reload() }; else if (b && Date.now() - kapan < 30000) action = { label: 'Coba lagi', onClick: () => { if (b.isConnected && !b.disabled) b.click(); } }; }
    return { ...p, variant: 'destructive', title: jenis === 'jaringan' && asal ? `${asal}, internet terputus` : t || asal || 'Belum berhasil', description: saran, action, duration: p.duration || (action ? 9000 : 7000) };
  }
  const pesan = UMUM.test(judul.trim()) ? isi : VALIDASI.test(judul) ? judul : isi && VALIDASI.test(isi) ? isi : judul;
  if (p.action == null && keKolom(pesan)) return null;
  if (UMUM.test(judul.trim()) && isi) return { ...p, title: VALIDASI.test(isi) ? 'Periksa lagi isiannya' : 'Belum berhasil' };
  return p;
};
