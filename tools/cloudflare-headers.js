#!/usr/bin/env node
// Menulis dist/_headers (header file statis di Cloudflare) dari vercel.json, supaya aturannya satu sumber.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const akar = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(akar, 'dist');
const { headers } = JSON.parse(fs.readFileSync(path.join(akar, 'vercel.json'), 'utf8'));
const baris = (src) => headers.find((h) => h.source === src).headers.map(({ key, value }) => `  ${key}: ${value}`);
// Di Cloudflare aturan yang sama-sama cocok digabung, jadi Cache-Control umum dilepas dulu ("!") sebelum diganti.
const khusus = ['/pose/(.*)', '/anatomi3d/(.*)', '/assets/(.*)'].flatMap((src) => [src.replace('(.*)', '*'), '  ! Cache-Control', ...baris(src)]);
const isi = ['/*', ...baris('/(.*)'), ...baris('/((?!assets/).*)'), ...khusus].join('\n');
fs.writeFileSync(path.join(dist, '_headers'), `${isi}\n`);
fs.writeFileSync(path.join(dist, '.assetsignore'), '.htaccess\n');
console.log('[cloudflare-headers] dist/_headers ditulis');
