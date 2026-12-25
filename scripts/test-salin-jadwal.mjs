// Uji teks tombol salin jadwal (src/lib/scheduleTemplateService.js).
// Jalankan: npx esbuild scripts/test-salin-jadwal.mjs --bundle --platform=node --format=esm --alias:@=./src --log-level=error | node --input-type=module -
import assert from 'node:assert/strict';
import { blokTerapis, barisJam } from '../src/lib/jadwalRingkas.js';
import { formatScheduleList } from '../supabase/functions/_shared/wa_ai_logic.ts';
import { hasScheduleList, isScheduleOffer } from '../supabase/functions/_shared/wa_followup.ts';

const daftar = [
  ['Prasetyo Abiyyu D N, S.Kes.,Ftr', ['09:00:00', '10:30:00', '13:30:00']],
  ['Adi Pratama,S.Fis.,Ftr', ['10:30:00', '15:00:00']],
  ['Nurfadilah, S.Ft.,Ftr', ['12:00:00', '15:00:00']],
  ['Ali Imran,S.Ftr.,Ftr', ['16:00:00']],
];
const isi = daftar.map(([n, j]) => blokTerapis(n, j)).join('\n\n');
assert.equal(isi, '*Fisio Prasetyo*\n09.00  |  10.30  |  13.30\n\n*Fisio Adi*\n10.30  |  15.00\n\n*Fisio Dila*\n12.00  |  15.00\n\n*Ali Imran*\n16.00');
assert.equal(barisJam(['09:00:00', '10:30:00']), '09.00  |  10.30');

// Daftarnya harus sama persis dengan balasan agent WhatsApp.
assert.equal(isi, formatScheduleList(daftar.map(([name, j], rank) => ({ name, times: j.map(x => x.slice(0, 5)), rank }))));

// Teks yang ditempel staf ke chat tetap dikenali agent dan follow-up sebagai tawaran jadwal.
const pembuka = 'Berikut jadwal yang tersedia untuk hari Sabtu, 26 Desember 2026:\n\n';
assert.equal(hasScheduleList(`${pembuka}${isi}\n\n\nKaffah Physiotherapy`), true);
assert.equal(isScheduleOffer(`${pembuka}${isi}\n\n\nKaffah Physiotherapy`), true);
assert.equal(isScheduleOffer(`${pembuka}09.00\n\nKaffah Physiotherapy`), true);
console.log('teks salin jadwal: lulus');
