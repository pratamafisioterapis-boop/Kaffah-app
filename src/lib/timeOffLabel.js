// Label hari libur/cuti untuk kalender booking.
// therapist_time_off.reason disimpan sebagai "<Kategori> - <catatan>" (lihat TherapistTimeOffForm).
// Kategori dibaca dari bagian depan saja: catatan bebas bisa memuat kata apa pun,
// termasuk "cuti" atau "izin", tanpa berarti kategorinya itu.
const splitReason = (reason) => {
  const [category, ...rest] = String(reason || '').split(' - ');
  return { category: category.trim(), note: rest.join(' - ').trim() };
};

const getLiburLabel = (category, note, leaveType) => {
  // "Libur Nasional - Idul Adha" atau bentuk lama "Libur - Tanggal merah (Hari Raya Natal)"
  const oldHoliday = note.match(/^tanggal merah\s*\((.+)\)$/i);
  if (category.toLowerCase().includes('nasional') || oldHoliday) {
    const name = (oldHoliday ? oldHoliday[1] : note).replace(/^libur\s+/i, '').trim();
    return name ? `Libur Nasional: ${name}` : 'Libur Nasional';
  }
  const isPlainNote = !note || /^libur(\s+mingguan)?$/i.test(note);
  if (leaveType === 'weekly_off' && (isPlainNote || /^pengganti jatah libur/i.test(note))) return 'Libur Mingguan';
  return isPlainNote ? 'Libur' : `Libur: ${note}`;
};

export const getTimeOffLabel = ({ reason, leave_type: leaveType } = {}) => {
  const { category, note } = splitReason(reason);
  const key = category.toLowerCase();
  if (key.includes('sakit')) return 'Sakit';
  if (key.includes('training')) return 'Training';
  if (key.includes('cuti')) return 'Cuti';
  if (key.includes('izin')) return 'Izin Pribadi';
  if (key.includes('libur')) return getLiburLabel(category, note, leaveType);
  if (key.includes('organisasi')) return 'Kegiatan Organisasi';
  if (key === 'event') return 'Event';
  return category || 'Lainnya';
};
