// Uji format daftar jadwal kosong untuk balasan WhatsApp (supabase/functions/_shared/wa_ai_logic.ts).
// Jalankan: node --experimental-strip-types scripts/test-wa-schedule-format.ts
import assert from "node:assert/strict";
import { formatMultiDayScheduleList, formatScheduleList, isToolCallText } from "../supabase/functions/_shared/wa_ai_logic.ts";

let n = 0;
const t = (name: string, fn: () => void) => { fn(); n++; console.log("ok -", name); };
const PRAS = "Prasetyo Abiyyu D N, S.Kes.,Ftr", ADI = "Adi Pratama,S.Fis.,Ftr", DILA = "Nurfadilah, S.Ft.,Ftr";

t("satu hari: per terapis, jam sebaris, urut jam paling awal, tanpa pembuka dan tanda tangan", () => {
  assert.equal(
    formatScheduleList([
      { name: DILA, times: ["15:00", "12:00"], rank: 0 },
      { name: ADI, times: ["10:30", "15:00"], rank: 1 },
      { name: PRAS, times: ["09:00", "10:30", "13:30"], rank: 2 },
      { name: "Alma Ramadhanty E P, S.Tr.Kes,Ftr", times: [] },
    ]),
    "*Fisio Prasetyo*\n09.00  |  10.30  |  13.30\n\n*Fisio Adi*\n10.30  |  15.00\n\n*Fisio Dila*\n12.00  |  15.00",
  );
});
t("terapis di luar Kaffah: nama tanpa gelar", () => {
  assert.equal(formatScheduleList([{ name: "Budi Santoso, S.Ft", times: ["08:00"] }]), "*Budi Santoso*\n08.00");
});
t("beberapa hari: tanggal di atas tiap kelompok, urut kronologis", () => {
  assert.equal(
    formatMultiDayScheduleList([
      { date: "2026-12-27", blocks: [{ name: ADI, times: ["12:00", "10:30"] }] },
      { date: "2026-12-26", blocks: [{ name: ADI, times: ["15:00"] }, { name: PRAS, times: ["09:00"] }] },
    ]),
    "*SABTU, 26 DESEMBER*\n\n*Fisio Prasetyo*\n09.00\n\n*Fisio Adi*\n15.00\n\n*MINGGU, 27 DESEMBER*\n\n*Fisio Adi*\n10.30  |  12.00",
  );
});
t("beberapa hari, satu terapis: nama tidak diulang", () => {
  assert.equal(
    formatMultiDayScheduleList([
      { date: "2026-12-26", blocks: [{ name: ADI, times: ["15:00"] }] },
      { date: "2026-12-27", blocks: [{ name: ADI, times: ["10:30"] }] },
    ]),
    "*SABTU, 26 DESEMBER*\n15.00\n\n*MINGGU, 27 DESEMBER*\n10.30",
  );
});
t("satu hari saja di gabungan = daftar satu hari", () => {
  const blocks = [{ name: ADI, times: ["15:00"] }];
  assert.equal(formatMultiDayScheduleList([{ date: "2026-12-26", blocks }]), formatScheduleList(blocks));
});
t("panggilan alat yang tertulis sebagai teks dikenali", () => {
  assert.equal(isToolCallText('<invoke name="get_available_slots">\n<parameter name="date">2026-12-26</parameter>\n</invoke>'), true);
  assert.equal(isToolCallText("<balasan>Besok masih ada jam 10.30 Bu</balasan>"), false);
  assert.equal(isToolCallText(""), false);
});
console.log(`${n} uji lulus`);
