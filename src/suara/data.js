// Data untuk perintah suara. Semua angka dihitung di sini dari database klinik yang sedang login, tanpa AI.
// Uang memakai fungsi yang sama dengan tab Finance, slot memakai RPC yang sama dengan kalender booking.
import { supabase } from '@/lib/customSupabaseClient';
import { slotOf } from '@/lib/soapReminder';
import { clinicHm, clinicToday, clinicWallToDate, clinicYmd } from '@/lib/clinicTime';
import { getOwnerIncome, getAdminIncome, getPatientIncomeFromPackages, getOwnerExpenditures, getAdminExpenses, getBepFinancials, getTherapistTargetProgress, getOwnerReceivables } from '@/lib/api';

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
    semua('physiotherapists', 'id, name, is_active, gender'),
    semua('patients', 'id, full_name, nickname, medical_record_number, status, birth_date'),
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
  const r = await semua('appointments', 'id, patient_id, guest_name, therapist_id, appointment_date, duration_minutes, status, is_homecare, booking_source, created_at', (q) => { const x = q.gte('appointment_date', awalHari(dari)); return sampai ? x.lt('appointment_date', awalHari(geser(sampai, 1))) : x; });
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
export const izinTerapis = async (id, dari) => (await satu(supabase.from('therapist_time_off').select('id, start_date, end_date, start_time, end_time, leave_type, reason').eq('therapist_id', id).gte('end_date', dari).order('start_date').order('start_time'))).map((x) => ({ id: x.id, dari: x.start_date, sampai: x.end_date, jam: x.start_time?.slice(0, 5) || null, akhir: x.end_time?.slice(0, 5) || null, jenis: x.leave_type, alasan: x.reason }));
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

// ---- Untuk bank pertanyaan (bank.js) ----
// Pemasukan per tanggal, dari fungsi yang sama dengan uangPeriode.
export const masukHarian = async (dari, sampai) => {
  const q = { startDate: dari, endDate: sampai }; const r = await Promise.all([getOwnerIncome(q), getAdminIncome(q), getPatientIncomeFromPackages(q)]); const m = {};
  for (const x of r) { if (x?.error) throw x.error; for (const b of x?.data || []) { const d = String(b.date || '').slice(0, 10); if (d) m[d] = (m[d] || 0) + num(b.amount); } } return m;
};
export const caraBayar = async (dari, sampai) => { // uang yang benar-benar diterima dari pasien
  const r = await getPatientIncomeFromPackages({ startDate: dari, endDate: sampai }); if (r?.error) throw r.error; return kel((r.data || []).filter((x) => num(x.cash_amount) > 0 && !/^package$/i.test(x.payment_method)), (x) => (x.payment_method === '-' ? 'Tidak diisi' : x.payment_method), (x) => num(x.cash_amount));
};
export const titikImpas = async () => { const f = (await getBepFinancials())?.data; if (!f) throw new Error('titik impas gagal dimuat'); return { masuk: f.revenueThisMonth, biaya: f.totalCost, tanggal: f.breakEvenDate, insentif: f.incentiveBreakdown.map((x) => [polos(x.name), x.amount]), transport: f.transportTotal, tetap: f.totalFixedCost, totalInsentif: f.incentiveTotal }; };
export const sesiRinci = (dari, sampai) => rekap(dari, sampai, 'id, patient_id, guest_name, full_name, therapist_name, recap_date, service_type, status');
export const namaRekap = (r) => simpanan.P.get(r.patient_id) || r.full_name || r.guest_name || 'Tamu';
// Sama dengan kartu "sesi sudah lewat tetapi belum ada invoice" (UnpaidSessionsCard).
const rekapJanji = (dari, sampai) => semua('daily_recaps', 'id, patient_id, full_name, guest_name, recap_date, therapist_name, status, soap_completed_at, payment_method, invoice_created_at, package_tracking_id, amount_original, amount, appointment:appointments!appointment_id(appointment_date, duration_minutes, status, is_homecare)', (q) => q.gte('recap_date', dari).lte('recap_date', sampai));
const sudahLewat = (x) => { const a = x.appointment; if (!a || !['confirmed', 'rescheduled'].includes(a.status)) return false; const s = slotOf(a); return !!s && s.end <= Date.now(); };
const tanpaInvoice = (x) => sudahLewat(x) && !(x.package_tracking_id && !(num(x.amount_original ?? x.amount) > 0)) && !(x.invoice_created_at || (x.payment_method && x.payment_method !== 'Package' && num(x.amount) > 0));
export const belumInvoice = async (dari, sampai) => (await rekapJanji(dari, sampai)).filter(tanpaInvoice);
// Yang masih menggantung dari sesi yang jamnya sudah selesai: invoice dan SOAP.
export const sisaKerja = async (dari, sampai) => {
  const r = (await rekapJanji(dari, sampai)).filter((x) => x.status !== 'cancelled'); const lewat = r.filter(sudahLewat);
  return { selesai: lewat.length, invoice: lewat.filter(tanpaInvoice).map(namaRekap), soap: Object.entries(kel(lewat.filter((x) => !x.soap_completed_at), (x) => polos(x.therapist_name))) };
};
export const piutang = async () => { const r = await getOwnerReceivables(); if (r?.error) throw r.error; const a = (r?.data || []).filter((x) => !/^(paid|cancelled|lunas)$/i.test(x.status || '')); return { jumlah: a.length, total: a.reduce((s, x) => s + num(x.outstanding_amount ?? x.amount), 0) }; };
export const target = async () => {
  const h = hariIni(); const t = await semua('therapist_targets', 'id, therapist_id, start_date, end_date, target_visits', (q) => q.lte('start_date', h).gte('end_date', h)); const aktif = new Set(daftarTerapis().map((x) => x.id));
  return (await Promise.all(t.filter((x) => aktif.has(x.therapist_id)).map(async (x) => { const p = await getTherapistTargetProgress(x.therapist_id, x.start_date, x.end_date); if (p?.error) throw p.error; return { nama: namaTerapis(x.therapist_id), target: x.target_visits, capai: p.data.actual_visits, persen: p.data.achievement_percentage, sampai: x.end_date }; }))).sort((a, b) => b.persen - a.persen);
};
export const paketTerjual = async (dari, sampai) => { const r = await semua('package_tracking', 'id, package_name, nominal', (q) => q.gte('created_at', awalHari(dari)).lt('created_at', awalHari(geser(sampai, 1)))); return { jumlah: r.length, nilai: r.reduce((s, x) => s + num(x.nominal), 0), jenis: Object.entries(kel(r, (x) => x.package_name)) }; };
// Pasien yang terakhir datang 30-90 hari lalu dan belum punya booking lagi, paling baru dulu.
export const lamaTidakDatang = async () => {
  const h = hariIni(); const [r, b] = await Promise.all([rekap(geser(h, -90), h, 'id, patient_id, recap_date'), booking(h)]); const akhir = new Map(); for (const x of r) if (x.patient_id && (akhir.get(x.patient_id) || '') < x.recap_date) akhir.set(x.patient_id, x.recap_date);
  const ada = new Set(b.filter((x) => x.status !== 'cancelled').map((x) => x.patient_id)); return [...akhir].filter(([id, d]) => d <= geser(h, -30) && !ada.has(id) && simpanan.P.has(id)).sort((a, c) => (a[1] < c[1] ? 1 : -1)).map(([id, d]) => ({ nama: simpanan.P.get(id), tgl: d }));
};
// Pasien yang pertama kali terdaftar di rentang itu dan sudah datang lebih dari satu hari.
export const kembali = async (dari, sampai) => {
  const p = await semua('patients', 'id', (q) => q.gte('created_at', awalHari(dari)).lt('created_at', awalHari(geser(sampai, 1)))); const id = new Set(p.map((x) => x.id)); const hari = {}; for (const x of await rekap(dari, hariIni(), 'id, patient_id, recap_date')) if (id.has(x.patient_id)) (hari[x.patient_id] ||= new Set()).add(x.recap_date);
  const datang = Object.values(hari); return { baru: datang.length, balik: datang.filter((s) => s.size > 1).length };
};
export const bookingMasuk = async (dari, sampai) => { const r = await semua('appointments', 'id, booking_source', (q) => q.gte('created_at', awalHari(dari)).lt('created_at', awalHari(geser(sampai, 1)))); return { total: r.length, ai: r.filter((x) => x.booking_source === 'ai_whatsapp').length }; };

// ---- Uang tunai (sama dengan halaman Uang Tunai di Admin) ----
export const tunaiAdmin = async () => (await satu(supabase.rpc('get_cash_holdings')) || []).map((x) => ({ id: x.user_id, nama: x.full_name || 'Tanpa kasir', saldo: num(x.balance), titipan: num(x.handover_in) })).filter((x) => x.saldo > 0).sort((a, b) => b.saldo - a.saldo);
// Asal uang yang masih dipegang: penerimaan terbaru yang jumlahnya mencapai saldo. Selebihnya titipan admin lain.
export const asalTunai = async (a) => {
  const o = []; let t = 0; for (const x of await satu(supabase.rpc('get_cash_received_detail', { p_user: a.id })) || []) { if (t >= a.saldo) break; o.push({ nama: simpanan.P.get(x.patient_id) || 'Tamu', tgl: x.cash_date, jumlah: num(x.cash_amount) }); t += num(x.cash_amount); }
  return { rinci: o, lain: Math.max(0, a.saldo - t) };
};
export const setoranMenunggu = async () => { const r = await semua('cash_handovers', 'id, amount', (q) => q.eq('status', 'pending')); return { jumlah: r.length, total: r.reduce((s, x) => s + num(x.amount), 0) }; };
export const kasKecil = async () => { const x = (await satu(supabase.rpc('get_petty_cash')) || [])[0]; return x ? { sisa: num(x.balance), plafon: num(x.plafon) } : null; };

// ---- Chat WhatsApp (sama dengan halaman Inbox) ----
let obrolan = null; // daftar chat berat, jadi disimpan sebentar
const utas = async () => { if (!obrolan || Date.now() - obrolan.pada > 30000 || obrolan.klinik !== klinik) obrolan = { pada: Date.now(), klinik, isi: await satu(supabase.rpc('wa_inbox_threads', { p_clinic_id: klinik, p_limit: 300 })) || [] }; return obrolan.isi; };
export const chatBelumDibalas = async (hari = 2) => (await utas()).filter((x) => x.last_direction === 'in' && !x.staff_role && Date.parse(x.last_at) > Date.now() - hari * 864e5).map((x) => ({ nama: x.display_name, tgl: clinicYmd(x.last_at), jam: clinicHm(x.last_at), isi: x.last_preview, admin: x.ai_handoff || x.ai_paused }));
const pembalas = (m) => (m.sent_by || m.origin === 'admin_device' ? 'admin' : 'AI');
export const chatPasien = async (id) => {
  const u = (await utas()).filter((x) => x.patient_id === id); if (!u.length) return [];
  return (await satu(supabase.from('wa_inbox_messages').select('direction, body, sent_by, origin, created_at').in('conversation_id', [...new Set(u.map((x) => x.conversation_id))]).order('created_at', { ascending: false }).limit(12))).map((m) => ({ dari: m.direction === 'in' ? 'pasien' : pembalas(m), isi: String(m.body || '').replace(/\s+/g, ' ').slice(0, 140), tgl: clinicYmd(m.created_at), jam: clinicHm(m.created_at) }));
};
export const balasanChat = async (dari, sampai) => {
  const r = await semua('wa_inbox_messages', 'id, sent_by, origin, created_at', (q) => q.eq('direction', 'out').gte('created_at', awalHari(dari)).lt('created_at', awalHari(geser(sampai, 1)))); const a = r.filter((x) => pembalas(x) === 'admin').length;
  const z = r.reduce((x, y) => (!x || y.created_at > x.created_at ? y : x), null); return { admin: a, ai: r.length - a, akhir: z && { oleh: pembalas(z), jam: clinicHm(z.created_at) } };
};

// ---- Riwayat kunjungan semua pasien ----
// Diambil beberapa halaman sekaligus karena ribuan baris, lalu disimpan bersama data dasar.
const kunjungan = async () => {
  const s = simpanan; if (s.kunjungan) return s.kunjungan; const f = (q) => q.eq('clinic_id', klinik).lte('recap_date', hariIni()).or('status.is.null,status.neq.cancelled').not('patient_id', 'is', null);
  s.kunjungan = (async () => {
    const { count, error } = await f(supabase.from('daily_recaps').select('id', { count: 'exact', head: true })); if (error) throw error;
    const h = await Promise.all(Array.from({ length: Math.ceil((count || 0) / 1000) }, (_, i) => satu(f(supabase.from('daily_recaps').select('patient_id, recap_date')).order('id').range(i * 1000, i * 1000 + 999)))); const m = new Map();
    for (const x of h.flat()) { if (!m.has(x.patient_id)) m.set(x.patient_id, new Set()); m.get(x.patient_id).add(x.recap_date); } return new Map([...m].map(([id, d]) => [id, [...d].sort()]));
  })(); s.kunjungan.catch(() => { s.kunjungan = null; }); return s.kunjungan;
};
const punyaBooking = async () => new Set((await booking(hariIni())).filter((x) => x.status !== 'cancelled').map((x) => x.patient_id));
const orang = (a) => a.filter((x) => simpanan.P.has(x.id)).map((x) => ({ nama: simpanan.P.get(x.id), tgl: x.tgl })).sort((a1, b1) => (a1.tgl < b1.tgl ? 1 : -1));
// Terakhir datang antara `lama` hari dan setahun lalu, dan belum booking lagi.
export const absen = async (lama) => { const h = hariIni(); const [k, b] = await Promise.all([kunjungan(), punyaBooking()]); return orang([...k].map(([id, d]) => ({ id, tgl: d.at(-1) })).filter((x) => x.tgl <= geser(h, -lama) && x.tgl > geser(h, -365) && !b.has(x.id))); };
// Datang satu hari saja, 7 sampai 90 hari lalu, dan belum booking lagi.
export const sekaliDatang = async () => { const h = hariIni(); const [k, b] = await Promise.all([kunjungan(), punyaBooking()]); return orang([...k].filter(([id, d]) => d.length === 1 && d[0] <= geser(h, -7) && d[0] >= geser(h, -90) && !b.has(id)).map(([id, d]) => ({ id, tgl: d[0] }))); };
// Datang di rentang itu setelah absen 60 hari atau lebih.
export const kembaliLagi = async (dari, sampai) => orang([...(await kunjungan())].flatMap(([id, d]) => { const i = d.findIndex((x, n) => n && x >= dari && x <= sampai && geser(d[n - 1], 60) <= x); return i > 0 ? [{ id, tgl: d[i] }] : []; }));
const USIA = [[0, 12, 'anak sampai 12 tahun'], [13, 17, 'remaja 13 sampai 17 tahun'], [18, 25, '18 sampai 25 tahun'], [26, 35, '26 sampai 35 tahun'], [36, 45, '36 sampai 45 tahun'], [46, 55, '46 sampai 55 tahun'], [56, 65, '56 sampai 65 tahun'], [66, 130, 'di atas 65 tahun']];
export const kelompokUsia = async (dari, sampai) => {
  const siapa = dari && new Set([...(await kunjungan())].filter(([, d]) => d.some((x) => x >= dari && x <= sampai)).map(([id]) => id)); const h = hariIni();
  return Object.entries(kel(daftarPasien().filter((p) => p.birth_date && (!siapa || siapa.has(p.id))), (p) => { const l = String(p.birth_date); const u = +h.slice(0, 4) - +l.slice(0, 4) - (h.slice(5) < l.slice(5, 10) ? 1 : 0); return USIA.find(([a, b]) => u >= a && u <= b)?.[2]; })).filter(([k]) => k !== 'Tidak diisi');
};
export const pasienBaruNama = async (dari, sampai) => (await semua('patients', 'id, full_name, created_at', (q) => q.gte('created_at', awalHari(dari)).lt('created_at', awalHari(geser(sampai, 1))))).sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map((x) => x.full_name);
export const paketHangus = async () => (await semua('package_tracking', 'id, patient_id, full_name, sessions_remaining, end_date, extended_until, status', (q) => q.in('status', ['expired', 'aktif']))).map((x) => ({ pasien: simpanan.P.get(x.patient_id) || x.full_name || 'Tanpa nama', sisa: num(x.sessions_remaining), berakhir: x.extended_until || x.end_date || '9999' })).filter((x) => x.sisa > 0 && x.berakhir < hariIni()).sort((a, b) => (a.berakhir < b.berakhir ? 1 : -1));

// ---- Untuk perintah yang mengubah data (ubah.js) ----
export const liburPenuh = async (id, tgl) => (await izinTerapis(id, tgl)).some((x) => x.dari <= tgl && !x.jam);
export const jamGanti = async (id, tgl) => satu(supabase.from('therapist_schedule_overrides').select('*').eq('therapist_id', id).eq('override_date', tgl).maybeSingle());
export const followMenunggu = async (id) => semua('follow_up_queue', 'id, follow_up_type, scheduled_date', (q) => q.eq('patient_id', id).eq('status', 'pending').in('follow_up_type', ['follow_up', 'package_manual', 'package_expiry']));
