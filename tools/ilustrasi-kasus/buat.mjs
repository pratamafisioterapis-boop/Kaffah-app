// Membuat gambar ilustrasi kasus: node tools/ilustrasi-kasus/buat.mjs [id ...]   (tanpa id = semua). Lihat README.md.
import { createServer } from 'vite';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const akar = path.resolve(import.meta.dirname, '../..'), KELUAR = path.join(akar, 'public/ilustrasi-kasus'), TITIK = path.join(akar, 'src/lib/ilustrasiKasus/titik.json');
const require = createRequire(import.meta.url);
const muatPlaywright = () => { try { return require('playwright'); } catch { return require(path.join(execSync('npm root -g').toString().trim(), 'playwright')); } };
const { chromium } = muatPlaywright();

const server = await createServer({ configFile: false, root: import.meta.dirname, publicDir: path.join(akar, 'public'), logLevel: 'error', cacheDir: path.join(akar, 'node_modules/.vite-ilustrasi'), resolve: { alias: { '@': path.join(akar, 'src') } }, server: { port: 5198, fs: { allow: [akar] }, watch: null } });
await server.listen(); const alamat = server.resolvedUrls.local[0];
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
const buka = async () => { const p = await browser.newPage({ viewport: { width: 900, height: 680 }, deviceScaleFactor: 1.6 }); p.on('pageerror', (e) => console.log('galat halaman:', e.message)); await p.goto(alamat); await p.waitForFunction('window.siap'); return p; };

fs.mkdirSync(KELUAR, { recursive: true });
const pertama = await buka(), semua = await pertama.evaluate(() => window.semua), minta = process.argv.slice(2), antre = minta.length ? [...minta] : [...semua];
const titik = fs.existsSync(TITIK) ? JSON.parse(fs.readFileSync(TITIK)) : {};
const simpan = () => fs.writeFileSync(TITIK, `{\n${semua.filter((id) => titik[id]).map((id) => `"${id}":${JSON.stringify(titik[id])}`).join(',\n')}\n}\n`);
await Promise.all([pertama, buka(), buka(), buka()].map(async (tunggu) => {
  const p = await tunggu;
  while (antre.length) {
    const id = antre.shift();
    try {
      const h = await p.evaluate((i) => window.ambil(i), id);
      for (const s of ['normal', 'sakit']) fs.writeFileSync(path.join(KELUAR, `${id}-${s}.jpg`), Buffer.from(h[s].split(',')[1], 'base64'));
      titik[id] = h.titik; simpan(); console.log(id, 'ok', h.hilang.length ? `TIDAK TAMPAK: ${h.hilang}` : '');
    } catch (e) { console.log(id, 'GAGAL', e.message.split('\n')[0]); }
  }
}));
await browser.close(); await server.close();
