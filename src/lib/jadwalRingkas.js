// Daftar jam di teks salin jadwal klinik Kaffah, susunannya sama dengan balasan agent WhatsApp
// (formatScheduleList di supabase/functions/_shared/wa_ai_logic.ts). Ubah salah satu, samakan yang lain.
// Pembuka "Berikut jadwal yang tersedia ..." dan penutup nama klinik tetap dari scheduleTemplateService.js (permintaan owner 25 Des 2026).

const NAMA_PENDEK = [
  [/nurfadilah|\bdila\b/, 'Dila'],
  [/prasetyo|abiyyu/, 'Prasetyo'],
  [/annisa/, 'Annisa'],
  [/alma/, 'Alma'],
  [/\badi\b/, 'Adi'],
];

const namaTerapis = (nama = '') => {
  const cocok = NAMA_PENDEK.find(([re]) => re.test(nama.toLowerCase()));
  return cocok ? `Fisio ${cocok[1]}` : nama.split(',')[0].trim();
};

/** ['09:00:00', '10:30:00'] -> "09.00  |  10.30" */
export const barisJam = (jam) => jam.map(j => j.slice(0, 5).replace(':', '.')).join('  |  ');

/** Satu terapis: nama pendek tebal, jamnya sebaris. */
export const blokTerapis = (nama, jam) => `*${namaTerapis(nama)}*\n${barisJam(jam)}`;
