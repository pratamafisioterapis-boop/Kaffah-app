import React from 'react';
import { AlertCircle, AlertTriangle, Check, Clock, Hourglass, Link2, FileText, HeartPulse, Loader2, Lock, Minus, X } from 'lucide-react';
import { cn } from '@/lib/utils';

const fmtSent = (iso) =>
  iso ? new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '';

const MATI = 'cursor-not-allowed border-slate-200 text-slate-400 hover:bg-white';

/**
 * Tombol Portal dengan penanda tautan sudah dikirim (centang hijau) atau belum
 * (jam kuning). kunci: alasan belum boleh dikirim (kunciOke), tombolnya mati. Bentuknya sama dengan InvoiceStatusButton agar sejajar.
 */
export function PortalStatusButton({ sentAt, kunci = null, onClick, className }) {
  const sent = !!sentAt;
  const terkunci = !sent && !!kunci; // yang sudah dikirim tetap bisa dibuka
  const Icon = sent ? Check : terkunci ? Lock : Clock;
  const title = sent ? `Tautan portal terkirim ${fmtSent(sentAt)}` : terkunci ? kunci : 'Tautan portal belum dikirim';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={terkunci}
      title={title}
      className={cn(
        'inline-flex h-7 w-full min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-green-200 bg-white px-1 text-xs font-medium text-green-700 transition-colors hover:bg-green-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-400 min-[1560px]:h-9 min-[1560px]:px-3 min-[1560px]:text-sm',
        terkunci && MATI,
        className
      )}
    >
      <Link2 className="hidden h-3.5 w-3.5 shrink-0 min-[1560px]:block" aria-hidden="true" />
      Portal
      <Icon
        className={cn('h-3.5 w-3.5 shrink-0', sent ? 'text-emerald-600' : terkunci ? 'text-slate-400' : 'text-amber-500')}
        strokeWidth={3}
        aria-hidden="true"
      />
      <span className="sr-only">{sent ? 'Sudah dikirim' : terkunci ? kunci : 'Belum dikirim'}</span>
    </button>
  );
}

const TANDA_LAPORAN = {
  belum: { Icon: Minus, warna: 'text-slate-400', kata: 'Belum siap' },
  siap: { Icon: Clock, warna: 'text-amber-500', kata: 'Belum dikirim' },
  mengirim: { Icon: Loader2, warna: 'text-blue-500 animate-spin', kata: 'Sedang dikirim' },
  menunggu: { Icon: Hourglass, warna: 'text-amber-500', kata: 'Menunggu pasien' },
  terkirim: { Icon: Check, warna: 'text-emerald-600', kata: 'Sudah dikirim' },
  kunci: { Icon: Lock, warna: 'text-slate-400', kata: 'Menunggu Oke Pak Adi' },
  ditahan: { Icon: AlertTriangle, warna: 'text-red-600', kata: 'Perlu diperbaiki', teks: 'PDF ditahan' },
  gagal: { Icon: X, warna: 'text-red-600', kata: 'Gagal dikirim', teks: 'PDF gagal' },
};

/** Tombol PDF Laporan Terapi. keadaan: hasil keadaanLaporan (statusKirim.js). Yang belum siap tetap bisa diketuk untuk melihat alasannya. */
export function LaporanStatusButton({ keadaan, dikirimAt, onClick, className }) {
  const { Icon, warna, kata, teks } = TANDA_LAPORAN[keadaan.kunci];
  const belum = keadaan.kunci === 'belum';
  const terkunci = keadaan.kunci === 'kunci' || keadaan.kunci === 'ditahan';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={terkunci}
      title={[keadaan.judul, !belum && !terkunci && fmtSent(dikirimAt)].filter(Boolean).join(' · ')}
      className={cn(
        'inline-flex h-7 w-full min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border bg-white px-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 min-[1560px]:h-9 min-[1560px]:px-3 min-[1560px]:text-sm',
        teks ? 'border-red-300 text-red-600 hover:bg-red-50 focus-visible:ring-red-400'
          : belum ? 'border-slate-200 text-slate-400 focus-visible:ring-slate-400'
            : 'border-slate-300 text-slate-700 hover:bg-slate-50 focus-visible:ring-slate-400',
        keadaan.kunci === 'kunci' && MATI,
        keadaan.kunci === 'ditahan' && 'cursor-not-allowed hover:bg-white',
        className
      )}
    >
      {teks || 'PDF'}
      <Icon className={cn('h-3.5 w-3.5 shrink-0', warna)} strokeWidth={3} aria-hidden="true" />
      <span className="sr-only">{kata}</span>
    </button>
  );
}

/** Penanda kecil: SOAP sudah diisi terapis (hijau) atau belum (abu-abu). */
export function SoapMark({ done, className }) {
  return (
    <span
      title={done ? 'SOAP sudah diisi' : 'SOAP belum diisi'}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-xs font-medium leading-tight',
        done ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
        className
      )}
    >
      <FileText className="h-3 w-3 shrink-0" aria-hidden="true" />
      SOAP
      {done ? <Check className="h-3 w-3 shrink-0" strokeWidth={3} aria-hidden="true" /> : <Clock className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />}
      <span className="sr-only">{done ? 'sudah diisi' : 'belum diisi'}</span>
    </span>
  );
}

/** Penanda kecil: TTV (tanda vital) sudah diisi (centang hijau) atau belum (abu-abu). */
export function TtvMark({ done, className }) {
  return (
    <span
      title={done ? 'TTV sudah diisi' : 'TTV belum diisi'}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-xs font-medium leading-tight',
        done ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500',
        className
      )}
    >
      <HeartPulse className="h-3 w-3 shrink-0" aria-hidden="true" />
      TTV
      {done ? <Check className="h-3 w-3 shrink-0" strokeWidth={3} aria-hidden="true" /> : <Clock className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />}
      <span className="sr-only">{done ? 'sudah diisi' : 'belum diisi'}</span>
    </span>
  );
}

/** Penanda merah: sesi selesai, ukuran utama setelah terapi belum diisi. kosong: nama ukurannya; [] = tidak tampil. */
export function SetelahMark({ kosong, className }) {
  if (!kosong?.length) return null;
  return (
    <span
      title={`Belum diisi: ${new Intl.ListFormat('id').format(kosong)}`}
      className={cn('inline-flex items-center gap-1 rounded-lg bg-red-100 px-2 py-1 text-xs font-semibold leading-tight text-red-700', className)}
    >
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      Setelah terapi kosong
    </span>
  );
}

/** Garis merah di tepi kiri kartu atau baris. Induknya wajib `relative`. */
export const GarisMerah = () => <span className="absolute inset-y-0 left-0 w-1 bg-red-600" aria-hidden="true" />;
