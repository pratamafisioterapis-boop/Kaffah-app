// Data untuk perintah suara. Semua angka dihitung di sini dari database klinik yang sedang login, tanpa AI.
// Uang memakai fungsi yang sama dengan tab Finance, slot memakai RPC yang sama dengan kalender booking.
import { supabase } from '@/lib/customSupabaseClient';
import { clinicHm, clinicToday, clinicWallToDate, clinicYmd } from '@/lib/clinicTime';
import { getOwnerIncome, getAdminIncome, getPatientIncomeFromPackages, getOwnerExpenditures, getAdminExpenses, getBepFinancials } from '@/lib/api';

export const hariIni = () => clinicToday();
export const jamKini = () => clinicHm();
export const geser = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
export const polos = (n) => (n ? String(n).split(',')[0].replace(/\s+(S|M)\.[A-Za-z.]+.*$/, '').trim() : n); // tanpa gelar, enak dibacakan
const num = (x) => Number(x) || 0;
const kel = (rows, k, v = () => 1) => { const m = {}; for (const r of rows) { const x = k(r) || 'Tidak diisi'; m[x] = (m[x] || 0) + v(r); } return Object.fromEntries(Object.entries(m).sort((a, b) => b[1] - a[1]).map(([x, y]) => [x, Math.round(y)])); };

let klinik = null; let simpanan = null;
export const setKlinik = (id) => { if (id !== klinik) { klinik = id; simpanan = null; } };

const satu = async (q) => { const { data, error } = await q; if (error) throw error; return data; };
// Server membatasi 1000 baris per permintaan, jadi diambil per halaman.
const semua = async (tabel, kolom, saring = (q) => q) => {
  if (!klinik) throw new Error('klinik belum dimuat');
  const out = [];
  for (let i = 0; ; i += 1000) {
    const d = await satu(saring(supabase.from(tabel).select(kolom).eq('clinic_id', klinik)).order('id').range(i, i + 999));
    out.push(...d); if (d.length < 1000) return out;
  }
};

// Nama terapis dan pasien dipakai hampir di tiap kalimat, jadi disimpan dua menit.
const UMUR = 120000;
export const muatDasar = () => {
  if (simpanan && Date.now() - simpanan.pada < UMUR) return simpanan.janji;
  const ini = { pada: Date.now() };
  ini.janji = Promise.all([
    semua('physiotherapists', 'id, name, is_active'),
    semua('patients', 'id, full_name, medical_record_number, status, birth_date'),
    satu(supabase.from('daily_recaps').select('recap_date').eq('clinic_id', klinik).order('recap_date').limit(1)),
  ]).then(([t, p, r]) => {
    ini.terapis = t.map((x) => ({ ...x, nama: polos(x.name) })); ini.pasien = p; ini.awal = r[0]?.recap_date || null;
    ini.T = new Map(ini.terapis.map((x) => [x.id, x.nama])); ini.P = new Map(p.map((x) => [x.id, x.full_name])); return ini;
  });
  ini.janji.catch(() => { if (simpanan === ini) simpanan = null; });
  simpanan = ini; return ini.janji;
};
export const lupakan = () => { simpanan = null; };
// Hanya setelah muatDasar() selesai.
export const daftarTerapis = () => simpanan.terapis.filter((t) => t.is_active);
export const daftarPasien = () => simpanan.pasien;
export const namaTerapis = (id) => simpanan.T.get(id) || 'Terapis';
export const awalRekap = () => simpanan.awal;
const namaTamu = (a) => simpanan.P.get(a.patient_id) || a.guest_name || 'Tamu';

const awalHari = (d) => clinicWallToDate(d, '00:00').toISOString();
const rapikan = (a) => ({ ...a, nama: namaTamu(a), terapis: namaTerapis(a.therapist_id), tgl: clinicYmd(a.appointment_date), jam: clinicHm(a.appointment_date) });
export const booking = async (dari, sampai) => {
  const r = await semua('appointments', 'id, patient_id, guest_name, therapist_id, appointment_date, status, is_homecare', (q) => { const x = q.gte('appointment_date', awalHari(dari)); return sampai ? x.lt('appointment_date', awalHari(geser(sampai, 1))) : x; });
  return r.map(rapikan).sort((a, b) => (a.tgl + a.jam < b.tgl + b.jam ? -1 : 1));
};
export const slots = async (tgl) => {
  const d = await satu(supabase.rpc('get_available_slots_with_status_by_date', { p_date: tgl, p_clinic_id: klinik }));
  return (d || []).map((s) => ({ id: s.therapist_id, terapis: namaTerapis(s.therapist_id), jam: String(s.slot_start).slice(0, 5), akhir: String(s.slot_end).slice(0, 5), menit: s.duration_minutes || 60, status: s.status }));
};
// Booking yang sesinya sudah berjalan, dibayar, atau punya invoice: rekapnya ikut terhapus bila diubah.
export const sudahJalan = async (id) => (await satu(supabase.from('daily_recaps').select('status, start_time, invoice_created_at, prepaid_at, soap_completed_at').eq('appointment_id', id)))
  .some((r) => r.start_time || r.invoice_created_at || r.prepaid_at || r.soap_completed_at || ['ongoing', 'completed'].includes(r.status));
export const satuBooking = async (id) => satu(supabase.from('appointments').select('id, status, appointment_date, therapist_id').eq('id', id).maybeSingle());

const jumlah = (r) => { if (r?.error) throw r.error; return (r?.data || []).reduce((s, x) => s + num(x.amount), 0); };
// Bulan berjalan memakai angka BEP (biaya tetap, transport, dan insentif ikut dihitung), sama dengan dashboard.
export const uangPeriode = async (dari, sampai) => {
  const h = hariIni(); const b = `${h.slice(0, 8)}01`; const akhir = geser(`${geser(b, 32).slice(0, 8)}01`, -1);
  if (dari === b && (sampai === h || sampai === akhir)) { const f = (await getBepFinancials())?.data; if (f) return { masuk: f.revenueThisMonth, keluar: f.totalCost }; }
  const q = { startDate: dari, endDate: sampai }; const r = await Promise.all([getOwnerIncome(q), getAdminIncome(q), getPatientIncomeFromPackages(q), getOwnerExpenditures(q), getAdminExpenses(q)]);
  return { masuk: jumlah(r[0]) + jumlah(r[1]) + jumlah(r[2]), keluar: jumlah(r[3]) + jumlah(r[4]) };
};
export const pengeluaranKategori = async (dari, sampai) => { const q = { startDate: dari, endDate: sampai }; const r = await Promise.all([getOwnerExpenditures(q), getAdminExpenses(q)]); return kel(r.flatMap((x) => x?.data || []), (x) => x.category, (x) => num(x.amount)); };
const rekap = (dari, sampai, kolom) => semua('daily_recaps', kolom, (q) => q.gte('recap_date', dari).lte('recap_date', sampai).or('status.is.null,status.neq.cancelled'));
export const sesiPeriode = async (dari, sampai) => {
  const s = await rekap(dari, sampai, 'id, patient_id, guest_name, therapist_name, status, soap_completed_at');
  return { sesi: s.length, pasien: new Set(s.map((r) => r.patient_id || r.guest_name)).size, perTerapis: kel(s, (r) => polos(r.therapist_name)), soapKosong: kel(s.filter((r) => !r.soap_completed_at && r.status === 'completed'), (r) => polos(r.therapist_name)) };
};
// Nilai tiap sesi diambil dari laporan pemasukan supaya aturan paket tiap klinik (akrual atau kas) tetap sama.
export const pendapatanPerTerapis = async (dari, sampai) => {
  const r = await getPatientIncomeFromPackages({ startDate: dari, endDate: sampai }); if (r?.error) throw r.error; const nilai = (r.data || []).filter((x) => num(x.amount) && !x.is_goods && !x.is_tips && !x.is_package_payment);
  const siapa = new Map(); const id = nilai.map((x) => x.id); for (let i = 0; i < id.length; i += 200) for (const x of await satu(supabase.from('daily_recaps').select('id, therapist_name').in('id', id.slice(i, i + 200)))) siapa.set(x.id, polos(x.therapist_name));
  return kel(nilai, (x) => siapa.get(x.id), (x) => num(x.amount));
};
export const pasienBaru = async (dari, sampai) => { const { count, error } = await supabase.from('patients').select('id', { count: 'exact', head: true }).eq('clinic_id', klinik).gte('created_at', awalHari(dari)).lt('created_at', awalHari(geser(sampai, 1))); if (error) throw error; return count || 0; };

export const riwayat = async (p) => {
  const [k, pk, b] = await Promise.all([
    semua('daily_recaps', 'id, recap_date, therapist_name', (q) => q.eq('patient_id', p.id).lte('recap_date', hariIni()).or('status.is.null,status.neq.cancelled')),
    semua('package_tracking', 'id, sessions_remaining', (q) => q.eq('patient_id', p.id).eq('status', 'aktif')),
    satu(supabase.from('appointments').select('appointment_date, therapist_id').eq('clinic_id', klinik).eq('patient_id', p.id).neq('status', 'cancelled').gt('appointment_date', new Date().toISOString()).order('appointment_date').limit(1)),
  ]);
  const akhir = k.sort((a, c) => (a.recap_date < c.recap_date ? 1 : -1))[0]; const n = b[0];
  return { jumlah: k.length, akhir: akhir && { tgl: akhir.recap_date, terapis: polos(akhir.therapist_name) }, sisa: pk[0]?.sessions_remaining, berikut: n && { tgl: clinicYmd(n.appointment_date), jam: clinicHm(n.appointment_date), terapis: namaTerapis(n.therapist_id) } };
};
export const paket = async () => (await semua('package_tracking', 'id, patient_id, full_name, sessions_remaining, end_date, extended_until', (q) => q.eq('status', 'aktif'))).map((x) => ({ pasien: simpanan.P.get(x.patient_id) || x.full_name || 'Tanpa nama', sisa: num(x.sessions_remaining), berakhir: x.extended_until || x.end_date || '9999' })).sort((a, b) => a.sisa - b.sisa || (a.berakhir < b.berakhir ? -1 : 1));
export const stokTipis = async () => (await semua('inventory_items', 'id, item_name, current_stock, minimum_stock', (q) => q.eq('is_active', true))).filter((i) => num(i.current_stock) <= num(i.minimum_stock)).map((i) => ({ nama: i.item_name, stok: num(i.current_stock) })).sort((a, b) => a.stok - b.stok);
export const cuti = async (dari, sampai) => { const id = daftarTerapis().map((t) => t.id); if (!id.length) return []; return [...new Set((await satu(supabase.from('therapist_time_off').select('therapist_id').in('therapist_id', id).lte('start_date', sampai).gte('end_date', dari))).map((o) => namaTerapis(o.therapist_id)))]; };
export const ulasan = async (dari, sampai) => { const r = await semua('patient_feedback_responses', 'id, rating', (q) => q.gte('created_at', awalHari(dari)).lt('created_at', awalHari(geser(sampai, 1)))); return { jumlah: r.length, rata: r.length ? r.reduce((s, x) => s + num(x.rating), 0) / r.length : 0, rendah: r.filter((x) => num(x.rating) <= 3).length }; };
export const antre = async () => (await semua('waiting_list', 'id, patient_name', (q) => q.in('status', ['waiting', 'notified']))).map((w) => w.patient_name || 'Tanpa nama');
export const ulangTahun = (tgl) => daftarPasien().filter((p) => p.status !== 'nonaktif' && p.birth_date && String(p.birth_date).slice(5, 10) === tgl.slice(5)).map((p) => p.full_name);

// Sama dengan grafik utilisasi di dashboard: terisi / (terisi + kosong); slot cuti tidak dihitung.
const hitung = (a) => { const i = a.filter((x) => x.status === 'terisi').length, k = a.filter((x) => x.status === 'aktif').length; return { terisi: i, kosong: k, persen: i + k ? Math.round((i / (i + k)) * 100) : null }; };
export const utilisasi = async (tgl) => { const s = await slots(tgl); const per = {}; for (const x of s) (per[x.terapis] ||= []).push(x); return { ...hitung(s), per: Object.entries(per).map(([nama, a]) => ({ nama, ...hitung(a) })).filter((x) => x.persen != null).sort((a, b) => b.persen - a.persen) }; };
// Slot hari ini yang jamnya sudah lewat tidak dianggap kosong.
export const slotKosong = async (tgl) => { const lewat = tgl < hariIni(); const k = tgl === hariIni() ? clinicHm() : ''; return lewat ? [] : (await slots(tgl)).filter((s) => s.status === 'aktif' && s.jam > k); };
export const kosongPada = async (tgl, jam) => [...new Set((await slots(tgl)).filter((s) => s.status === 'aktif' && s.jam <= jam && s.akhir > jam).map((s) => s.terapis))];
export const bertugas = async (tgl) => [...new Set((await slots(tgl)).filter((s) => s.status !== 'cuti').map((s) => s.terapis))];
export const jamRamai = async (dari, sampai) => { const m = {}; for (const a of await booking(dari, sampai)) if (a.status !== 'cancelled') { const j = a.jam.slice(0, 2); m[j] = (m[j] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]); };
export const dibatalkan = async (dari, sampai) => { const a = await booking(dari, sampai); return { total: a.length, batal: a.filter((x) => x.status === 'cancelled').map((x) => x.nama), pindah: a.filter((x) => x.status === 'rescheduled').length }; };
