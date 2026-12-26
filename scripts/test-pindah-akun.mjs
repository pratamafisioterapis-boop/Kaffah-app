// Menyiapkan halaman lebih dulu tidak boleh memuat ulang halaman yang sedang dipakai (pindah akun jadi dua kali klik).
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { siapkanHalaman, sedangMenyiapkan } from '../src/lib/staleChunk.js';

let saatGagal = null;
const gagal = () => Promise.resolve().then(() => { saatGagal = sedangMenyiapkan(); throw new Error('Failed to fetch dynamically imported module'); });
assert.equal(sedangMenyiapkan(), false);
await siapkanHalaman(gagal);
assert.equal(saatGagal, true, 'listener di main.jsx harus tahu ini unduhan awal');
assert.equal(sedangMenyiapkan(), false);
await Promise.all([siapkanHalaman(gagal), siapkanHalaman(async () => 1)]);
assert.equal(sedangMenyiapkan(), false);

const sumber = readdirSync('src', { recursive: true }).filter((f) => /\.jsx?$/.test(f));
const langsung = sumber.filter((f) => /import\(['"]@\/pages\/[^)]*\)\s*\)?\.catch\(\(\) => \{\}\)/.test(readFileSync(`src/${f}`, 'utf8')));
assert.deepEqual(langsung, [], 'pakai siapkanHalaman()');
console.log('Lolos: unduhan awal tidak memuat ulang halaman');
