// Membuat versi ringan video (720p H.264, mulai main sebelum selesai diunduh), gambar sampul, dan foto latihan (WebP)
// untuk portal pasien. Berkas asli tidak diubah. Aman diulang: hanya mengerjakan yang belum punya versi ringan.
// Video dan foto baru sudah dikecilkan otomatis di browser saat diunggah (videoRingan.js, imageResize.js); alat ini untuk perbaikan massal.
// Kuncinya dibuat lebih dulu, lihat supabase/migrations/20261224171000_media_kecil_kunci.sql.
// Jalankan setelah mengunggah video/foto baru:
//   SUPABASE_URL=... SUPABASE_ANON_KEY=... MEDIA_KECIL_TOKEN=... node tools/kecilkan-media-latihan.mjs [--batas=3] [--sejajar=2]
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const jalan = promisify(execFile);
const { SUPABASE_URL, SUPABASE_ANON_KEY, MEDIA_KECIL_TOKEN } = process.env;
if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !MEDIA_KECIL_TOKEN) throw new Error('SUPABASE_URL, SUPABASE_ANON_KEY, dan MEDIA_KECIL_TOKEN wajib diisi.');
const opsi = (nama, bawaan) => Number(process.argv.find((a) => a.startsWith(`--${nama}=`))?.split('=')[1] ?? bawaan);

const ulangi = async (f, kali = 4) => {
  for (let n = 1; ; n += 1) {
    try { return await f(); } catch (e) { if (n >= kali) throw e; await new Promise((r) => { setTimeout(r, 1000 * 2 ** n); }); }
  }
};
const panggil = (isi) => ulangi(async () => {
  const r = await fetch(`${SUPABASE_URL}/functions/v1/exercise-media-kecil`, {
    method: 'POST', body: JSON.stringify(isi),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${SUPABASE_ANON_KEY}`, apikey: SUPABASE_ANON_KEY, 'x-media-token': MEDIA_KECIL_TOKEN },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${isi.aksi}: ${r.status} ${j.error || ''}`);
  return j;
});
const unggah = (url, isi, tipe, simpan) => ulangi(async () => {
  const r = await fetch(url, { method: 'PUT', body: isi, headers: { 'Content-Type': tipe, 'cache-control': `max-age=${simpan}` } });
  if (!r.ok) throw new Error(`unggah: ${r.status} ${await r.text()}`);
});
const ffmpeg = (...a) => jalan('ffmpeg', ['-v', 'error', '-y', ...a]);
// Sisi terpendek video paling besar 720, tanpa memperbesar yang sudah kecil.
const SKALA = "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'";

const SETAHUN = 31536000;
const kerjakan = async (jenis, path) => {
  const dir = await mkdtemp(join(tmpdir(), 'media-'));
  try {
    const t = await panggil({ aksi: 'buka', jenis, path });
    const asal = join(dir, 'asal');
    await ulangi(async () => {
      const r = await fetch(t.baca); if (!r.ok) throw new Error(`unduh: ${r.status}`);
      await writeFile(asal, Buffer.from(await r.arrayBuffer()));
    });
    const kecil = join(dir, jenis === 'video' ? 'k.mp4' : 'k.webp');
    if (jenis === 'video') {
      await ffmpeg('-i', asal, '-map', '0:v:0', '-map', '0:a:0?', '-vf', `${SKALA},fps=30,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '25',
        '-maxrate', '1800k', '-bufsize', '3600k', '-g', '60', '-c:a', 'aac', '-b:a', '64k', '-ac', '1', '-map_metadata', '-1', '-movflags', '+faststart', kecil);
      // Detik ke-0.5, sama dengan src/lib/videoPoster.js.
      const sampul = join(dir, 's.jpg');
      await ffmpeg('-ss', '0.5', '-i', kecil, '-frames:v', '1', '-vf', 'scale=min(480\\,iw):-2', '-q:v', '4', sampul);
      await unggah(t.sampul, await readFile(sampul), 'image/jpeg', 86400);
    } else {
      await ffmpeg('-i', asal, '-vf', 'scale=min(1080\\,iw):-2', '-c:v', 'libwebp', '-quality', '80', '-compression_level', '6', kecil);
    }
    const [a, b] = [(await stat(asal)).size, (await stat(kecil)).size];
    await unggah(t.tulis, await readFile(kecil), jenis === 'video' ? 'video/mp4' : 'image/webp', SETAHUN);
    await panggil({ aksi: 'selesai', jenis, path, small: t.small });
    return [a, b];
  } finally { await rm(dir, { recursive: true, force: true }); }
};

const d = await panggil({ aksi: 'daftar' });
const belum = (r) => [...new Set(r.filter((x) => !x.small_path).map((x) => x.storage_path))];
const batas = opsi('batas', Infinity);
const antre = [...belum(d.gambar).slice(0, batas).map((p) => ['gambar', p]), ...belum(d.video).slice(0, batas).map((p) => ['video', p])];
const total = antre.length, gagal = []; let selesai = 0, asli = 0, ringan = 0;
await Promise.all(Array.from({ length: opsi('sejajar', 2) }, async () => {
  for (let x = antre.shift(); x; x = antre.shift()) {
    try {
      const [a, b] = await kerjakan(...x); asli += a; ringan += b; selesai += 1;
      console.log(`${selesai}/${total} ${x[1]} ${(a / 1e6).toFixed(2)} -> ${(b / 1e6).toFixed(2)} MB`);
    } catch (e) { gagal.push(x[1]); console.error(`GAGAL ${x[1]}: ${e.message}`); }
  }
}));
console.log(`Selesai ${selesai}/${total}: ${(asli / 1e6).toFixed(0)} MB -> ${(ringan / 1e6).toFixed(0)} MB. Gagal: ${gagal.join(', ') || 'tidak ada'}`);
if (gagal.length) process.exitCode = 1;
