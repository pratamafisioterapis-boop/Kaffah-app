import React from 'react';
import { Check, X, Clock, AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const TONES = {
  sent: {
    label: 'Terkirim',
    Icon: Check,
    icon: 'text-emerald-600',
    title:
      'Terkirim. Status berdasarkan respons API — bukan konfirmasi pasien menerima. Dikirim hanya saat pasien membalas WA klinik dalam 24 jam; catatan lama (sebelum pengecekan 24 jam) bisa saja tidak sampai.',
  },
  sending: {
    label: 'Sedang dikirim',
    Icon: Loader2,
    icon: 'text-blue-500 animate-spin',
    title: 'Sedang dikirim ke Watzap. Status akan diperbarui otomatis dalam beberapa detik.',
  },
  manual: {
    label: 'Perlu kirim manual',
    Icon: AlertTriangle,
    icon: 'text-orange-500',
    title:
      'Tidak dikirim otomatis: pasien belum membalas WA klinik dalam 24 jam, sehingga PDF tidak akan sampai. Kirim manual lewat link.',
    warn: 'Kirim manual',
  },
  failed: {
    label: 'Gagal dikirim, kirim WA manual',
    Icon: X,
    icon: 'text-red-600',
    title:
      'Kwitansi GAGAL sampai ke pasien (ditolak WhatsApp/Meta). Buka Invoice lalu kirim manual lewat WhatsApp.',
    warn: 'Kirim manual',
  },
  pending: {
    label: 'Belum dikirim',
    Icon: Clock,
    icon: 'text-amber-500',
    title: 'Invoice belum pernah dikirim ke WhatsApp pasien',
  },
};

const getTone = (status) =>
  status === 'gagal' ? TONES.failed
    : status === 'perlu_manual' ? TONES.manual
    : status === 'mengirim' ? TONES.sending
    : status ? TONES.sent : TONES.pending;

/**
 * Tombol Invoice dengan penanda status pengiriman WhatsApp (ikon kecil
 * di dalam tombol, tanpa teks agar hemat tempat).
 */
export default function InvoiceStatusButton({ recap, onClick, className }) {
  const total = parseFloat(recap?.amount || 0) + parseFloat(recap?.goods_amount || 0);
  const disabled = total === 0;
  // Sesi paket yang sudah dibayar (bukan sesi pertama / nominal 0) dan tanpa
  // pembelian barang tidak perlu invoice sama sekali.
  if (disabled && recap?.package_tracking_id) return null;
  const tone = getTone(recap?.invoice_wa_status);
  const { Icon, warn } = tone;
  const showWarn = !!warn && !disabled;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'inline-flex h-7 w-full min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border border-blue-200 bg-white px-1 text-xs font-medium text-blue-600 transition-colors hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white min-[1560px]:h-9 min-[1560px]:px-3 min-[1560px]:text-sm',
        showWarn && 'border-red-300 text-red-600 hover:bg-red-50 focus-visible:ring-red-400',
        className
      )}
    >
      {showWarn ? warn : 'Invoice'}
      {!disabled && (
        <span title={tone.title} className="inline-flex">
          <Icon className={cn('h-3.5 w-3.5 shrink-0', tone.icon)} strokeWidth={3} aria-hidden="true" />
          <span className="sr-only">{tone.label}</span>
        </span>
      )}
    </button>
  );
}
