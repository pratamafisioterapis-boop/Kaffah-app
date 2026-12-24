import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import Bola from './Bola';
import { punyaTelinga, dengar, ucapkan, diam, bukaMulut } from './indera';
import { lupakan, muatDasar, setKlinik } from './data';
import { jawabLokal, belumPaham, lupaTopik, setPemilik, sapa, panggilan } from './lokal';
import { CONTOH_UTAMA, CONTOH_TANYA } from './bank';
import { intiTanya, mauSelesai } from './aksi';
import { tanggapi } from './obrol';
import './suara.css';

const LABEL = { diam: 'Bicara', dengar: 'Selesai bicara', pikir: 'Hentikan', bicara: 'Potong dan bicara' };
const pecah = (t) => t.split(/\*([^*]+)\*/).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x.replace(/\*/g, '')));
const TANPA_MIK = 'Mikrofon tidak didukung di sini. Buka lewat *Chrome*, atau ketuk pertanyaan.';
const jeda = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

// Percakapan suara di tengah bawah layar owner. Satu ketukan untuk memulai, sesudahnya semua lewat suara:
// bertanya, memberi perintah, memilih. Setuju, ubah, atau batal bisa diucapkan atau diketuk.
const Asisten = () => {
  const [hadir, setHadir] = useState(false); const nav = useNavigate(); const { user, userDetails } = useAuth(); const [k, setK] = useState('diam'); const [p, setP] = useState(null);
  const r = useRef({ kerja: 0, rencana: null, sepi: 0, bingung: 0, giliran: 0 }).current; r.siapa = { id: user?.id, nama: userDetails?.full_name, peran: userDetails?.role, klinik: userDetails?.clinic_id }; r.nav = nav;

  const lepas = useCallback(() => { clearTimeout(r.jeda); clearTimeout(r.hilang); const h = r.henti; r.henti = null; r.kerja += 1; h?.(); diam(); return r.kerja; }, [r]);
  const tutup = useCallback(() => { lepas(); r.rencana = null; r.sepi = 0; setP(null); setK('diam'); }, [lepas, r]);
  const redup = (ms) => { clearTimeout(r.hilang); const no = r.kerja; r.hilang = setTimeout(() => { if (no === r.kerja) tutup(); }, ms); };

  // Tampilkan + bacakan, lalu mendengar lagi. Pilihan bernomor ikut dibacakan supaya cukup dijawab nomornya.
  const bacakan = useCallback(async (h, no) => {
    r.rencana = h.rencana ? { ...h.rencana, pilihan: h.pilihan } : null; r.ucap = h; if (!h.takPaham && !h.galat) r.jawab = h; const ucap = sapa(h.ucap); setP({ teks: ucap, daftar: h.nomor ? h.pilihan : null, rinci: h.rinci, contoh: h.contoh, galat: h.galat, tombol: h.tombol, bahaya: h.bahaya }); setK('bicara'); let bunyi = true;
    const kata = h.nomor ? `${ucap} ${h.pilihan.map((c, i) => `Nomor ${i + 1}, ${c.label}.`).join(' ')}` : ucap;
    try { await ucapkan(kata); } catch (e) { bunyi = false; if (e?.code !== 'viewer_stopped') await jeda(Math.min(1200 + kata.length * 45, 7000)); }
    if (no !== r.kerja) return; if (h.nav) r.nav(h.nav);
    // Daftar pertanyaan dibiarkan terbuka untuk dibaca dan diketuk. Tanpa mikrofon, jawaban juga tetap terbuka.
    if (h.contoh && !h.takPaham || !punyaTelinga() && !h.galat) { setK('diam'); redup(60000); return; }
    if (h.galat || h.akhir) { setK('diam'); redup(bunyi ? 1800 : 2600); return; }
    await jeda(200); if (no === r.kerja) mulai(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Kabar selama menunggu data, supaya pemilik tahu pertanyaannya sudah diterima. Jawaban yang langsung ada tidak didahului kabar.
  const kabari = (no, simpan) => {
    const n = panggilan(); const a = n ? `, ${n}` : ''; let ke = 0; let bunyi = Promise.resolve(); let jam;
    const lapor = () => {
      if (no !== r.kerja) return; const t = ke ? [`Masih saya cek${a}.`, 'Datanya belum masuk. Masih saya tunggu.'][Math.min(ke, 2) - 1] : simpan ? `Sebentar${a}.` : [`Sebentar${a}. Saya cek.`, `Saya cek dulu${a}.`][r.giliran % 2];
      if (!ke) r.giliran += 1; ke += 1; setP((x) => ({ ...x, cek: t })); bunyi = ucapkan(t).catch(() => {}); jam = setTimeout(lapor, 7000);
    };
    jam = setTimeout(lapor, 400); return async () => { clearTimeout(jam); await Promise.race([bunyi, jeda(2500)]); }; // kabarnya diselesaikan dulu, baru jawaban
  };

  const kirim = useCallback(async (q, lain = []) => {
    if (r.menyimpan) return; const t = String(q || '').trim(); if (!t) { tutup(); return; } const n = r.rencana; r.rencana = null; /* satu persetujuan hanya dijalankan sekali */ const no = lepas(); r.sepi = 0; setP({ teks: t, tanya: true }); setK('pikir'); r.menyimpan = n?.tahap === 'yakin'; const kini = () => no === r.kerja; const usai = kabari(no, r.menyimpan); let batas;
    try {
      if (!n && mauSelesai(t)) { bacakan({ ucap: 'Sama-sama.', akhir: true }, no); return; }
      setKlinik(r.siapa.klinik); setPemilik(r.siapa.nama);
      const cari = async () => { let h = await tanggapi(t, n, r.siapa, r.jawab); for (const x of lain) { if (h || !kini()) break; h = await jawabLokal(x); } return h; };
      const h = await Promise.race([cari(), new Promise((_, gagal) => { batas = setTimeout(() => gagal(new Error('terlalu lama')), 25000); })]); await usai(); if (!kini()) return; // dugaan lain hanya untuk pertanyaan, tidak untuk mengubah jadwal
      // Tiga kali berturut-turut tidak paham biasanya suara sekitar, jadi berhenti mendengar.
      r.bingung = h ? 0 : r.bingung + 1; const berhenti = r.bingung > 2; if (berhenti) r.bingung = 0;
      bacakan(h || { ...belumPaham(t), akhir: berhenti }, no);
    } catch (e) { await usai(); if (!kini()) return; console.warn('suara', e); bacakan({ ucap: r.menyimpan ? 'Koneksi terputus. Cek dulu apakah sudah tersimpan.' : 'Data gagal dimuat. Coba lagi.', galat: true }, no); }
    finally { clearTimeout(batas); usai(); if (kini()) r.menyimpan = false; }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Diam 1,4 detik = selesai bicara. Bila ditanya lalu tidak dijawab dua kali, dianggap tidak jadi.
  const mulai = useCallback((lanjut) => {
    const no = lepas(); if (!punyaTelinga()) { bacakan({ ucap: TANPA_MIK, contoh: CONTOH_TANYA }, no); return; }
    if (!lanjut && !r.rencana) setP({ teks: panggilan() ? `Silakan, ${panggilan()}` : 'Silakan bicara', tanya: true, awal: true }); setK('dengar'); let akhir = ''; let dugaan = [];
    const selesai = () => { clearTimeout(r.jeda); r.henti?.(); }; const tunggu = (ms) => { clearTimeout(r.jeda); r.jeda = setTimeout(selesai, ms); }; r.selesai = selesai; tunggu(lanjut && !r.rencana && !r.ucap?.contoh ? 5000 : 9000);
    r.henti = dengar({
      onTeks: (t, tetap, lain) => { if (no !== r.kerja) return; akhir = t; dugaan = lain || []; setP((x) => (r.rencana ? { ...x, ucap: t } : { teks: t, tanya: true })); tunggu(tetap ? 1400 : 2600); },
      onHenti: (a) => { if (no !== r.kerja) return; clearTimeout(r.jeda); r.henti = null; if (akhir) { kirim(akhir, dugaan); return; }
        if (/service-not|audio-capture|language-not/.test(a)) { bacakan({ ucap: TANPA_MIK, contoh: CONTOH_TANYA }, no); return; }
        if (/not-allowed/.test(a)) { bacakan({ ucap: 'Mikrofon belum diizinkan. Izinkan di pengaturan browser, lalu ketuk lagi.', akhir: true }, no); return; }
        if (a === 'network') { bacakan({ ucap: 'Pengenal suara butuh internet. Coba lagi.', galat: true }, no); return; }
        if (!r.rencana && lanjut && r.ucap?.rinci) { setK('diam'); redup(45000); return; } // rinciannya dibiarkan terbuka untuk dibaca
        if (!r.rencana) { tutup(); return; } r.sepi += 1; if (r.sepi > 1) { r.sepi = 0; bacakan({ ucap: 'Baik, tidak jadi.', akhir: true }, no); return; }
        bacakan({ ...r.ucap, ucap: intiTanya(r.ucap.ucap) }, no); },
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ketuk = () => { bukaMulut(); if (k === 'dengar') r.selesai?.(); else if (k === 'pikir') { if (!r.menyimpan) tutup(); /* perubahan jadwal yang sedang disimpan tidak bisa dihentikan */ } else mulai(); };
  const tanya = (t) => { bukaMulut(); kirim(t); };
  const lihatDaftar = () => { lepas(); setP({ teks: 'Ketuk pertanyaan, atau ucapkan.', contoh: punyaTelinga() ? CONTOH_UTAMA : CONTOH_TANYA }); setK('diam'); redup(60000); };
  const ketukRef = useRef(ketuk); ketukRef.current = ketuk;
  useEffect(() => () => { lepas(); }, [lepas]);
  useEffect(() => { const f = () => { setKlinik(r.siapa.klinik); setPemilik(r.siapa.nama); if (!document.querySelector('.ts')) { lupakan(); lupaTopik(); r.bingung = 0; r.jawab = null; } muatDasar().catch(() => {}); ketukRef.current(); }; window.addEventListener('k-suara', f); return () => window.removeEventListener('k-suara', f); }, [r]);
  // Bola hanya ada selama percakapan; saat pergi diberi waktu untuk mengecil dulu.
  const aktif = k !== 'diam' || !!p;
  useEffect(() => { if (aktif) { setHadir(true); document.documentElement.dataset.ksuara = ''; return undefined; } delete document.documentElement.dataset.ksuara; const t = setTimeout(() => setHadir(false), 320); return () => clearTimeout(t); }, [aktif]);
  useEffect(() => () => { delete document.documentElement.dataset.ksuara; }, []);
  useEffect(() => { if (!aktif) return undefined; const f = (e) => { if (e.key === 'Escape' && !r.menyimpan && !document.querySelector('[role=dialog][data-state=open]')) tutup(); }; document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f); }, [aktif, tutup, r]);

  return (
    (aktif || hadir) && <div className="ts" data-k={k} data-pergi={!aktif || undefined}>
      {p && (
        <div className="ts-awan" role="status" aria-live="polite">
          <p data-tanya={p.tanya} data-galat={p.galat}>{pecah(p.teks)}</p>
          {p.cek && <p>{p.cek}</p>}
          {p.daftar && <ol>{p.daftar.map((c) => <li key={c.label}>{c.label}</li>)}</ol>}
          {p.rinci && <ul>{p.rinci.map((x, i) => <li key={`${i}${x}`}>{pecah(x)}</li>)}</ul>}
          {p.awal && <button type="button" className="ts-daftar" onClick={lihatDaftar}>Lihat daftar pertanyaan</button>}
          {p.contoh?.map((g) => <section key={g.grup || 'acak'}>{g.grup && <h3>{g.grup}</h3>}{g.isi.map((t) => <button type="button" key={t} onClick={() => tanya(t)}>{t}</button>)}</section>)}
          {p.ucap && <p data-tanya>{p.ucap}</p>}
          {p.tombol && <div className="ts-pilih" data-bahaya={p.bahaya || undefined}>{p.tombol.map((t) => <button type="button" key={t} onClick={() => tanya(t)}>{t}</button>)}</div>}
        </div>)}
      <button type="button" className="ts-bola" onClick={ketuk} aria-label={LABEL[k]}><i aria-hidden="true" /><i aria-hidden="true" /><Bola keadaan={k} /></button>
    </div>);
};

export default Asisten;
