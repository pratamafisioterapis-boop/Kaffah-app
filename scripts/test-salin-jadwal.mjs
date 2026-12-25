// Uji teks tombol salin jadwal (src/lib/scheduleTemplateService.js).
// Jalankan: npx esbuild scripts/test-salin-jadwal.mjs --bundle --platform=node --format=esm --alias:@=./src --log-level=error | node --input-type=module -
import assert from 'node:assert/strict';
import { teksJadwalRingkas } from '../src/lib/jadwalRingkas.js';
import { formatScheduleList } from '../supabase/functions/_shared/wa_ai_logic.ts';

const date = new Date(2026, 11, 26);
const PRAS = 'Prasetyo Abiyyu D N, S.Kes.,Ftr', ADI = 'Adi Pratama,S.Fis.,Ftr', DILA = 'Nurfadilah, S.Ft.,Ftr', ALI = 'Ali Imran,S.Ftr.,Ftr';

const daftar = [
  { nama: PRAS, jam: ['09:00:00', '10:30:00', '13:30:00'] },
  { nama: ADI, jam: ['10:30:00', '15:00:00'] },
  { nama: DILA, jam: ['12:00:00', '15:00:00'] },
  { nama: ALI, jam: ['16:00:00'] },
];
const teks = teksJadwalRingkas({ date, daftar });
assert.equal(teks, `Jadwal kosong Sabtu, 26 Desember:

*Fisio Prasetyo*
09.00  |  10.30  |  13.30

*Fisio Adi*
10.30  |  15.00

*Fisio Dila*
12.00  |  15.00

*Ali Imran*
16.00`);

// Daftarnya harus sama persis dengan balasan agent WhatsApp.
assert.equal(
  teks.split(':\n\n')[1],
  formatScheduleList(daftar.map((t, rank) => ({ name: t.nama, times: t.jam.map(j => j.slice(0, 5)), rank }))),
);

assert.equal(teksJadwalRingkas({ date, jam: ['09:00:00', '10:30:00'] }), 'Jadwal kosong Sabtu, 26 Desember:\n\n09.00  |  10.30');
assert.doesNotMatch(teks, /🕒|Kaffah Physiotherapy|\b(kak|kakak|bu|ibu|pak|bapak|anda)\b/i);
console.log('teks salin jadwal: lulus');
