// Pemilihan terapis penerima titipan/keluhan/pertanyaan klinis dari WA (wa_therapist_relays).
// Tanpa import Deno: dipakai wa-ai-reply dan diuji scripts/test-wa-relay-therapist.ts.
//
// Urutan (permintaan owner, 23 Des 2026, kasus Bu Yayuk):
//  - Pertanyaan klinis: terapis kunjungan terakhir (yang paling tahu kondisinya), seperti sebelumnya.
//  - Jenis lain: terapis dari jadwal pasien hari itu (atau jadwal aktif terdekat) dulu,
//    lalu pilihan agent bila terhubung dengan pasien, lalu terapis kunjungan terakhir.
// Sebelumnya titipan memakai pilihan agent / terapis sesi terakhir yang sudah selesai, sehingga
// salah terapis bila jadwal hari itu dipegang terapis lain.

export type RelayKindForTherapist = "titipan" | "keluhan_pasca" | "pertanyaan_klinis";

export function relayTherapistChoice(
  kind: RelayKindForTherapist,
  o: { scheduled?: string | null; agent?: string | null; lastVisit?: string | null; linked: Set<string> },
): string {
  const agent = String(o.agent || "");
  const last = o.lastVisit || null;
  if (kind === "pertanyaan_klinis" && last) return last;
  if (kind !== "pertanyaan_klinis" && o.scheduled) return o.scheduled;
  if (agent && o.linked.has(agent)) return agent;
  return last || agent || "";
}
