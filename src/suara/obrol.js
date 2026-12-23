// Obrolan dengan Claude lewat edge function owner-voice. Mengembalikan null bila AI tidak tersedia, supaya pemanggil
// kembali ke jawaban tanpa AI (lokal.js dan aksi.js).
import { supabase } from '@/lib/customSupabaseClient';
import { hariIni, jamKini } from './data';
import { hariUcap } from './lokal';
import { jalankanAlat } from './alat';

const BATAS = 28000; const LANGKAH = 6;
// pesan hanya boleh ditambah di belakang: isi balasan Claude harus dikirim ulang persis seperti diterima.
export const obrolanBaru = () => ({ pesan: [], kejadian: [], mati: false });
// Percakapan yang dijawab aplikasi sendiri (persetujuan booking), supaya Claude tahu kelanjutannya.
export const catat = (o, tanya, jawab) => { o.kejadian.push(`Owner berkata "${tanya}", aplikasi menjawab "${jawab.replace(/\*/g, '')}"`); if (o.kejadian.length > 12) o.kejadian.shift(); };

const minta = async (messages) => {
  let t; const lama = new Promise((ok) => { t = setTimeout(() => ok({ error: { message: 'terlalu lama' } }), BATAS); });
  const { data, error } = await Promise.race([supabase.functions.invoke('owner-voice', { body: { messages } }), lama]); clearTimeout(t); if (!error) return data;
  const st = error.context?.status; const b = await error.context?.json?.().catch(() => null); return { galat: true, mati: !!b?.mati || st === 404, ulang: !!b?.ulang };
};

export const obrol = async (o, teks, { petunjuk, dugaan = [], kini }) => {
  if (o.mati) return null; if (o.pesan.length > 90) o.pesan = [];
  const isi = [`[${hariUcap(hariIni())} ${hariIni()}, jam ${jamKini()}]`, o.kejadian.length && `Sebelum ini di aplikasi:\n${o.kejadian.join('\n')}`, petunjuk && `Data aplikasi: ${petunjuk.replace(/\*/g, '')}`, dugaan.length && `Kemungkinan lain yang terdengar: ${dugaan.map((x) => `"${x}"`).join(', ')}`, `Owner: ${teks}`].filter(Boolean).join('\n\n');
  // Bekerja di salinan dan baru disimpan bila selesai, supaya giliran yang dipotong atau gagal tidak merusak riwayat.
  let pesan = [...o.pesan, { role: 'user', content: isi }]; const simpan = () => { o.pesan = pesan; o.kejadian = []; }; let nav = null; let diulang = false;
  for (let i = 0; i < LANGKAH; i++) {
    const r = await minta(pesan); if (!kini()) return null;
    if (r?.galat) { if (r.mati) o.mati = true; if (r.ulang && !diulang) { diulang = true; o.pesan = []; pesan = [{ role: 'user', content: isi }]; i = -1; continue; } return null; }
    if (!r?.content?.length) return r?.stop === 'refusal' ? { ucap: 'Itu tidak bisa saya jawab.' } : null;
    pesan.push({ role: 'assistant', content: r.content }); const alat = r.stop === 'tool_use' ? r.content.filter((b) => b.type === 'tool_use') : [];
    if (!alat.length) { const ucap = r.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').replace(/\*\*/g, '*').replace(/^\s*[-#]+\s+/gm, '').replace(/\s+/g, ' ').trim(); simpan(); if (ucap === '-') return { sepi: true }; return ucap ? { ucap, nav } : null; }
    const hasil = await Promise.all(alat.map((b) => jalankanAlat(b.name, b.input))); if (!kini()) return null;
    pesan.push({ role: 'user', content: alat.map((b, n) => ({ type: 'tool_result', tool_use_id: b.id, content: hasil[n].hasil, ...(hasil[n].gagal && { is_error: true }) })) });
    nav = hasil.find((h) => h.nav)?.nav || nav; const rencana = hasil.find((h) => h.rencana)?.rencana; if (rencana) { simpan(); return { ...rencana, nav }; }
  }
  return null;
};
