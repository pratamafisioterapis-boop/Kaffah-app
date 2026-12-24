import React, { useEffect, useState } from 'react';
import { Signal, Wifi, WifiOff } from 'lucide-react';
import { useKeadaanLayar } from '@/gaya/layarPenuh';

const jamHp = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const jaringan = () => (!navigator.onLine ? 'putus' : navigator.connection?.type === 'cellular' ? 'seluler' : 'wifi');

// Pengganti baris jam HP yang tersembunyi saat layar penuh: jam di kiri, sambungan dan baterai di kanan pulau.
const Isi = () => {
  const [jam, setJam] = useState(jamHp); const [net, setNet] = useState(jaringan); const [bat, setBat] = useState(null);
  useEffect(() => { const t = setInterval(() => setJam(jamHp()), 1000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const f = () => setNet(jaringan()); const c = navigator.connection;
    window.addEventListener('online', f); window.addEventListener('offline', f); c?.addEventListener?.('change', f);
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); c?.removeEventListener?.('change', f); };
  }, []);
  // Peramban tanpa informasi baterai: baterai tidak ditampilkan.
  useEffect(() => {
    let b = null; let aktif = true; const f = () => aktif && b && setBat({ isi: Math.round(b.level * 100), cas: b.charging });
    navigator.getBattery?.().then((x) => { b = x; f(); b.addEventListener('levelchange', f); b.addEventListener('chargingchange', f); }).catch(() => { /* tidak diizinkan */ });
    return () => { aktif = false; b?.removeEventListener('levelchange', f); b?.removeEventListener('chargingchange', f); };
  }, []);
  const Net = { putus: WifiOff, seluler: Signal, wifi: Wifi }[net];
  return (
    <div className="pl-baris">
      <span>{jam}</span>
      <span>
        <Net role="img" aria-label={{ putus: 'Internet terputus', seluler: 'Data seluler', wifi: 'Internet tersambung' }[net]} data-putus={net === 'putus' || undefined} />
        {bat && <b role="img" aria-label={`Baterai ${bat.isi}%${bat.cas ? ', mengisi daya' : ''}`} style={{ '--isi': `${bat.isi}%`, '--w': bat.cas ? '#248a3d' : bat.isi <= 20 ? '#d70015' : '#1d1d1f' }}>{bat.isi}</b>}
      </span>
    </div>);
};

export const BarisHp = () => (useKeadaanLayar().kamera ? <Isi /> : null);
