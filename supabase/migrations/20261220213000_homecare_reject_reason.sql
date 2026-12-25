-- Alasan owner menolak permintaan home care (dipilih lewat tombol Telegram): lokasi atau keluhan.
alter table public.wa_homecare_requests
  add column if not exists reject_reason text
    check (reject_reason in ('lokasi', 'keluhan'));
