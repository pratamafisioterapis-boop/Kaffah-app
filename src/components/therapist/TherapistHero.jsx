import React, { useMemo } from 'react';
import { PulauBeranda } from '@/gaya/Pulau';

const MOTIVATIONS = [
  'Setiap sentuhan menyembuhkan, setiap kata memberi harapan. Semangat!',
  'Your dedication moves mountains, one patient at a time. 🌟',
  'Jalan kesembuhan pasien dimulai dari senyum tulus Anda.',
  'Berakit-rakit ke hulu, berenang ke tepian. Lelah Anda hari ini, senyum pasien kemudian.',
  'Healing is a journey, and you are the trusted guide.',
  'Keikhlasan Anda adalah obat paling mujarab bagi mereka yang sakit.',
  'Make today amazing! Your skills transform lives.',
  'Satu pasien sembuh, seribu kebahagiaan tumbuh di keluarganya.',
  'Pagi-pagi minum jamu, pasien semangat karena melihat kamu! 🌿',
  'Fokus pada proses, hasil yang baik akan mengikuti.',
  "Great things never came from comfort zones. You're doing great!",
  'Buah mangga buah kedondong, terapis kita memang kece dong! 😎',
  'Keahlian tangan Anda adalah harapan bagi pemulihan mereka.',
  'Every session counts. Make this one the best yet.',
  'Lelah boleh, menyerah jangan. Pasien menunggu sentuhan ajaibmu.',
];

const greetingFor = (hour) => {
  if (hour >= 5 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
};

// Motivasi sama untuk semua terapis pada hari yang sama (diputar per hari dalam setahun).
const motivationToday = () => {
  const now = new Date();
  const dayOfYear = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
  return MOTIVATIONS[dayOfYear % MOTIVATIONS.length];
};

const statusOf = (s, now) => {
  if (s.endedAt) return 'done';
  if (s.slot && now >= s.slot.end) return 'late';
  if (s.startedAt || (s.slot && now >= s.slot.start)) return 'now';
  return 'next';
};

// Banner dashboard terapis: sapaan, angka kunci hari ini, dan strip agenda sesi (slot asli).
const TherapistHero = ({ therapistName, today, therapist }) => {
  const greeting = useMemo(() => greetingFor(new Date().getHours()), []);
  const motivation = useMemo(motivationToday, []);
  const sessions = today?.sessions || [];
  const now = today?.now || Date.now();
  // Alur SOAP-sebelum-pembayaran hanya ada di klinik tertentu. Di klinik lain status SOAP tidak
  // tercatat, jadi semua penanda dan tautan SOAP disembunyikan.
  const soapActive = !!today?.soapActive;
  const soapLoaded = !!today?.soapLoaded;
  const shortName = String(therapistName || 'Terapis').split(',')[0].trim();

  const rows = sessions.map((s) => ({ ...s, st: statusOf(s, now) }));
  const done = rows.filter((s) => s.st === 'done').length;
  const soapPending = rows.filter((s) => !s.soapDone).length;

  return <PulauBeranda therapist={therapist} sapa={greeting} nama={shortName.split(' ').slice(0, 2).join(' ')} motivasi={motivation} now={now} rows={rows} done={done} soapActive={soapActive} soapLoaded={soapLoaded} soapPending={soapPending} ttvActive={!!today?.ttvActive} hari={today?.today} />;
};

export default TherapistHero;
