import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, AlertCircle, Clock } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import RecapVitalsDialog from '@/components/shared/RecapVitalsDialog';
import { formatVitalsLine } from '@/lib/recapVitals';
import { fmtClock } from '@/lib/soapReminder';
import { todayWita } from '@/lib/soapFirst';
import { alamatFormSoap } from '@/lib/alamatSoap';

export const alamatSoap = (s, hari) => (s?.id ? alamatFormSoap({ patientId: s.patientId, recapId: s.id, hari }) : '/therapist/records');
// SOAP dan diagnosa sudah ada (TTV boleh menyusul) = tidak perlu diisi lagi.
export const labelSoap = (s) => (s.soapDone || (s.soapWritten && s.hasDiagnosis) ? 'Lihat SOAP' : 'Isi SOAP');

// Isi TTV untuk satu sesi. TTV bisa membuat SOAP tercatat selesai, jadi beri tahu semua tampilan SOAP.
export const IsiTtv = ({ sesi, onTutup }) => (sesi ? (
  <RecapVitalsDialog
    open
    onOpenChange={(o) => !o && onTutup()}
    recap={{ id: sesi.id, patient_id: sesi.patientId, recap_date: todayWita() }}
    patientName={sesi.name}
    onDone={() => window.dispatchEvent(new CustomEvent('medical-record-updated', { detail: { patientId: sesi.patientId } }))}
  />
) : null);

const SESI = { done: ['ya', 'Selesai'], late: ['netral', 'Waktu sudah lewat'], now: ['netral', 'Sedang berjalan'], next: ['netral', 'Belum mulai'] };
const IKON = { ya: Check, belum: AlertCircle, netral: Clock };
const statusSoap = (s) => {
  if (s.soapDone) return ['ya', 'Selesai'];
  const kurang = (s.soapMissingParts || []).filter((x) => x !== 'TTV');
  if (kurang.length) return ['belum', `${new Intl.ListFormat('id').format(kurang)} belum diisi`];
  return s.hasTtv ? ['belum', 'Belum tercatat selesai'] : ['belum', 'Sudah ditulis, menunggu TTV'];
};
const Baris = ({ l, v: [st, teks] }) => { const I = IKON[st]; return (<><dt>{l}</dt><dd data-s={st}><I aria-hidden="true" />{teks}</dd></>); };

// Rincian per pasien dari widget lingkaran di beranda terapis.
export const KelengkapanHariIni = ({ buka, onTutup, rows, hari, soap, ttv }) => {
  const nav = useNavigate(); const [isi, setIsi] = useState(null);
  return (
    <>
      <Dialog open={buka} onOpenChange={(o) => !o && onTutup()}>
        <DialogContent aria-describedby={undefined} className="pw-pop w-[calc(100%-32px)] max-w-[460px] max-h-[82vh] overflow-y-auto p-0 gap-0" onOpenAutoFocus={(e) => e.preventDefault()}>
          <DialogHeader className="pw-pop-judul"><DialogTitle>Rincian hari ini</DialogTitle></DialogHeader>
          <div className="pk-daftar">
            {!rows.length && <p className="py-8 text-center text-sm text-app-muted">Belum ada sesi hari ini</p>}
            {rows.map((s) => (
              <section key={s.id} className="pk-sesi" aria-label={s.name}>
                <header><b>{s.name}</b>{s.slot && <time>{fmtClock(s.slot.start)}</time>}</header>
                <dl>
                  <Baris l="Sesi" v={SESI[s.st]} />
                  {soap && <Baris l="SOAP" v={statusSoap(s)} />}
                  {ttv && <Baris l="TTV" v={s.hasTtv ? ['ya', formatVitalsLine(s.vitals) || 'Sudah diisi'] : ['belum', 'Belum diisi']} />}
                </dl>
                {soap && (
                  <div className="pk-aksi">
                    <Button type="button" variant="outline" onClick={() => { onTutup(); nav(alamatSoap(s, hari)); }}>{labelSoap(s)}</Button>
                    {ttv && <Button type="button" variant="outline" onClick={() => setIsi(s)}>{s.hasTtv ? 'Betulkan TTV' : 'Isi TTV'}</Button>}
                  </div>
                )}
              </section>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <IsiTtv sesi={isi} onTutup={() => setIsi(null)} />
    </>
  );
};
