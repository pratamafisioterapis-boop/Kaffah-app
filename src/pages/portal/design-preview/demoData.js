// DATA CONTOH untuk mode demo (/p/demo/design-preview). Fiktif sepenuhnya, dibuat hanya agar desain bisa ditinjau
// tanpa tautan pasien. Tidak menyentuh Supabase dan tidak pernah dipakai di portal produksi.
const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const iso = (d) => d.toLocaleDateString('sv-SE');
const svg = (c1, c2) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><circle cx="320" cy="150" r="46" fill="#fff" opacity=".85"/><rect x="270" y="205" width="100" height="120" rx="40" fill="#fff" opacity=".85"/></svg>`)}`;

const THERAPISTS = [
  { id: 't1', name: 'Rina Contoh,S.Fis', specialization: 'Muskuloskeletal', avatar_url: null },
  { id: 't2', name: 'Dimas Contoh,S.Fis', specialization: 'Olahraga & cedera', avatar_url: null },
  { id: 't3', name: 'Sari Contoh,S.Fis', specialization: 'Pasca operasi', avatar_url: null },
];
const slots = [];
for (let i = 0; i < 14; i += 1) {
  if (i % 6 === 5) continue;
  ['09:00', '10:00', '13:00', '15:30', '16:30'].forEach((s, k) => { if ((i + k) % 4 !== 3) slots.push({ therapist_id: 't1', date: iso(day(i)), start: s }); });
  if (i % 2) ['10:00', '11:00', '14:00'].forEach((s) => slots.push({ therapist_id: 't2', date: iso(day(i)), start: s }));
  if (i % 3 === 0) ['08:00', '09:30'].forEach((s) => slots.push({ therapist_id: 't3', date: iso(day(i)), start: s }));
}
const vas = [7, 7, 6, 6, 5, 5, 4, 3];
const updates = ['Nyeri naik tangga, ROM fleksi terbatas.', 'Mulai latihan penguatan paha depan. Nyeri berkurang.', 'Nyeri saat berjalan jauh menurun.', 'ROM membaik, tidak ada bengkak.', 'Latihan keseimbangan ditambahkan.', 'Nyeri hanya muncul sore hari.', 'Tangga 2 lantai tanpa jeda.', 'Siap naik beban latihan.'];
// Lingkar tungkai diukur tiap beberapa sesi: [10 cm atas, tengah patella, 10 cm bawah], kaki kanan dirawat.
const lingkar = (k, s) => ['paha kanan (10 cm di atas tengah patella)', 'lutut kanan (tengah patella)', 'betis kanan (10 cm di bawah tengah patella)'].map((l, i) => `- Lingkar ${l} : ${String(k[i]).replace('.', ',')} cm, kiri ${String(s[i]).replace('.', ',')} cm`).join('\n');
const LINGKAR = { 0: lingkar([45.5, 42.5, 37], [47.5, 39, 37]), 3: lingkar([46, 41, 36.5], [47.5, 39, 37]), 6: lingkar([46.5, 40, 36.5], [47.5, 39, 37]) };
const week = Array.from({ length: 7 }, (_, i) => { const d = day(i - ((new Date().getDay() + 6) % 7)); return { date: iso(d), done: i < ((new Date().getDay() + 6) % 7), today: i === (new Date().getDay() + 6) % 7 }; });

const D = {
  branding: { status: 'active', clinic_name: 'Klinik Contoh (Demo)', logo_url: null, brand_color: '#2586B8' },
  home: {
    first_name: 'Bapak Contoh', clinic: { name: 'Klinik Contoh (Demo)', logo_url: null }, complaint: 'Nyeri lutut kanan', therapist: THERAPISTS[0].name, therapist_id: 't1',
    sessions_done: 8, next_appointment: { appointment_date: new Date(day(3).setHours(15, 30, 0, 0)).toISOString(), therapist: THERAPISTS[0].name },
    latest_note: 'Kemajuan baik. Teruskan latihan penguatan paha depan dan kurangi naik-turun tangga berulang minggu ini.',
    latest_education: '- Lakukan latihan ringan setiap pagi\n- Gunakan alas kaki yang nyaman saat berjalan\n- Hindari jongkok lama dan duduk bersila\n- Kompres hangat bila terasa kaku, dan kompres dingin bila nyeri naik\n- Segera hubungi terapis bila muncul kesemutan atau lutut terasa lemah',
    vas_first: 7, vas_latest: 3, streak_days: 4, unread_messages: 1, program_total: 4, program_done_today: 2, week,
  },
  features: { booking_enabled: true },
  progress: {
    entries: vas.map((v, i) => ({ no: i + 1, date: iso(day(-49 + i * 7)), vas: v, update: updates[i], ukur: LINGKAR[i] || null })),
    history: [
      { no: 1, label: 'Osteoartritis lutut kanan', started_on: iso(day(-120)), ended_on: iso(day(-60)), sessions: 5, vas_first: 8, vas_last: 6, is_current: false },
      { no: 2, label: 'Tendinopati patella kanan', started_on: iso(day(-49)), ended_on: iso(day(-1)), sessions: 8, vas_first: 7, vas_last: 3, is_current: true, onset_date: iso(day(-84)), onset_exact: false },
    ],
  },
  goals: [
    { id: 'g1', text: 'Berjalan 30 menit tanpa nyeri', progress: 70, history: [{ date: 'a', progress: 15 }, { date: 'b', progress: 35 }, { date: 'c', progress: 55 }, { date: 'd', progress: 70 }] },
    { id: 'g2', text: 'Naik tangga 2 lantai tanpa berhenti', progress: 45, history: [{ date: 'a', progress: 10 }, { date: 'b', progress: 25 }, { date: 'c', progress: 45 }] },
    { id: 'g3', text: 'Jongkok 90° tanpa nyeri', progress: 20, history: [{ date: 'a', progress: 5 }, { date: 'b', progress: 20 }] },
  ],
  postop: {
    procedure_name: 'Rekonstruksi ligamen (kombinasi)', laterality: 'right', surgery_date: iso(day(-62)), episode_type: 'surgery', phase_label: 'Penguatan',
    restrictions: 'Hindari lompat dan beban penuh pada tungkai kanan sampai ada izin dokter.',
    measures: [
      { code: 'rom_flex', name: 'ROM fleksi lutut', unit: '°', higher_is_better: true, bilateral: true, points: [{ d: iso(day(-56)), op: 70, contra: 135 }, { d: iso(day(-42)), op: 88, contra: 135 }, { d: iso(day(-28)), op: 102, contra: 135 }, { d: iso(day(-14)), op: 115, contra: 135 }, { d: iso(day(-3)), op: 124, contra: 135 }] },
      { code: 'rom_ext', name: 'ROM ekstensi lutut', unit: '°', higher_is_better: false, bilateral: true, points: [{ d: iso(day(-56)), op: 12, contra: 0 }, { d: iso(day(-28)), op: 6, contra: 0 }, { d: iso(day(-3)), op: 2, contra: 0 }] },
      { code: 'mmt_quad', name: 'Kekuatan quadriceps (MMT)', unit: '', higher_is_better: true, bilateral: false, scale_max: 5, points: [{ d: iso(day(-56)), op: 3 }, { d: iso(day(-28)), op: 4 }, { d: iso(day(-3)), op: 4 }] },
      { code: 'grip_leg', name: 'Kekuatan tungkai (dinamometer)', unit: 'kg', higher_is_better: true, bilateral: true, points: [{ d: iso(day(-42)), op: 14, contra: 32 }, { d: iso(day(-21)), op: 20, contra: 32 }, { d: iso(day(-3)), op: 26, contra: 33 }] },
    ],
    phase_info: { no: 3, total: 5, label: 'Penguatan' },
  },
  program: [
    { exercise_id: 'e1', title: 'Quad set', group: 'Penguatan', how_to: 'Duduk dengan lutut lurus.\nKencangkan otot paha depan.\nTahan lima detik lalu lepaskan perlahan.', dose: '10×tahan 5 dtk', progression: 'Tambahkan bantal gulung di bawah lutut.', caution: 'Berhenti jika nyeri lebih dari 5/10.', exercise_type: 'isometric', timer: null, has_video: false, has_illustration: true, done_today: true, freq: { week: 7, day: 2 }, program_note: 'Kompres dingin 10 menit setelah latihan.' },
    { exercise_id: 'e2', title: 'Straight leg raise', group: 'Penguatan', how_to: 'Berbaring telentang dengan satu lutut ditekuk.\nAngkat tungkai yang lurus setinggi lutut lawan.\nTurunkan perlahan tanpa menghentak.', dose: '3×10', progression: 'Tambah beban pergelangan 0,5 kg.', caution: 'Jaga punggung bawah tetap menempel.', exercise_type: 'isotonic', has_video: false, has_illustration: true, done_today: true, freq: { week: 3, day: 2 } },
    { exercise_id: 'e3', title: 'Heel slide', group: 'Mobilitas', how_to: 'Berbaring telentang.\nGeser tumit ke arah bokong sampai terasa tarikan ringan.\nKembali perlahan.', dose: '2×15', exercise_type: 'isotonic', has_video: false, has_illustration: true, done_today: false },
    { exercise_id: 'e4', title: 'Wall sit', group: 'Penguatan', how_to: 'Sandarkan punggung ke dinding.\nTurunkan badan hingga lutut sekitar 45°.\nTahan sesuai hitungan.', dose: '3×30 dtk', progression: 'Tambah kedalaman 10° bila tanpa nyeri.', caution: 'Lutut jangan melewati ujung jari kaki.', exercise_type: 'isometric', has_video: false, has_illustration: true, done_today: false },
    { exercise_id: 'e5', title: 'Berdiri satu kaki', group: 'Keseimbangan', how_to: 'Berdiri dekat dinding sebagai pegangan.\nAngkat satu kaki dan tahan.\nUlangi di sisi lain.', dose: '3×30 dtk', exercise_type: 'isometric', has_video: false, has_illustration: true, done_today: false, freq: { week: 3, days: [1, 3, 5], day: 1 }, due_today: false },
  ],
  feedback: [
    { at: day(-9).toISOString(), vas: 6, tags: ['Nyeri naik tangga', 'Area: Lutut'], message: 'Nyeri terasa setelah naik tangga kantor.' },
    { at: day(-5).toISOString(), vas: 5, tags: ['Kaku pagi hari'], message: 'Kaku 10 menit setelah bangun.' },
    { at: day(-2).toISOString(), vas: 3, tags: ['Area: Lutut'], message: '' },
  ],
  messages: [
    { sender: 'patient', body: 'Selamat pagi, apakah saya boleh bersepeda santai?', at: day(-2).toISOString() },
    { sender: 'therapist', body: 'Selamat pagi Pak. Boleh, tanpa tanjakan dan maksimal 20 menit ya.', at: day(-2).toISOString() },
    { sender: 'patient', body: 'Baik, terima kasih.', at: day(-2).toISOString() },
    { sender: 'therapist', body: 'Jangan lupa lanjutkan wall sit setiap pagi.', at: day(-1).toISOString() },
  ],
  bookingOptions: { last_therapist_id: 't1', therapists: THERAPISTS },
  bookingSlots: slots,
};
const media = {
  e1: { url: null, images: [{ step_number: 1, url: svg('#8BD5F2', '#2586B8') }, { step_number: 2, url: svg('#69C7B5', '#2586B8') }] },
  e2: { url: null, images: [{ step_number: 1, url: svg('#8BD5F2', '#69C7B5') }] },
  e3: { url: null, images: [{ step_number: 1, url: svg('#F3E5D0', '#8BD5F2') }] },
  e4: { url: null, images: [{ step_number: 1, url: svg('#69C7B5', '#153653') }] },
  e5: { url: null, images: [{ step_number: 1, url: svg('#8BD5F2', '#153653') }] },
};
const ok = (v) => () => Promise.resolve(JSON.parse(JSON.stringify(v)));
export const DEMO_TOKEN = 'demo';
// Bentuk sama dengan portalApi; aksi tulis hanya menjawab sukses tanpa menyimpan apa pun.
export const demoApi = {
  branding: ok(D.branding), home: ok(D.home), features: ok(D.features), progress: ok(D.progress), goals: ok(D.goals), postop: ok(D.postop),
  phase: ok(D.postop.phase_info), program: ok(D.program), listFeedback: ok(D.feedback), listMessages: ok(D.messages),
  bookingOptions: ok(D.bookingOptions), bookingSlots: ok(D.bookingSlots),
  videoUrls: (s, ids) => Promise.resolve(Object.fromEntries(ids.map((id) => [id, media[id] || { url: null, images: [] }]))),
  logExercise: ok(null), submitFeedback: ok(null), sendMessage: ok(null),
};
export const demoBranding = D.branding;
