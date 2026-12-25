import { format } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';

// Teks salin jadwal klinik Kaffah, susunannya sama dengan balasan agent WhatsApp
// (formatScheduleList di supabase/functions/_shared/wa_ai_logic.ts). Ubah salah satu, samakan yang lain.
// Tanpa sapaan: teks ini disalin tanpa tahu siapa pasiennya.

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

const barisJam = (jam) => jam.map(j => j.slice(0, 5).replace(':', '.')).join('  |  ');

/** @param {{ date: Date|string, daftar?: { nama: string, jam: string[] }[], jam?: string[] }} p
 *  daftar = per terapis (sudah urut); jam = tanpa nama terapis. */
export const teksJadwalRingkas = ({ date, daftar, jam }) => {
  const pembuka = `Jadwal kosong ${format(new Date(date), 'EEEE, d MMMM', { locale: idLocale })}:`;
  const isi = daftar
    ? daftar.map(t => `*${namaTerapis(t.nama)}*\n${barisJam(t.jam)}`).join('\n\n')
    : barisJam(jam);
  return `${pembuka}\n\n${isi}`;
};
