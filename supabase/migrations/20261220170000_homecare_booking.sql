-- Booking home care yang dibuat AI setelah pasien membalas YA (tahap 4).
alter table public.wa_homecare_requests
  add column if not exists appointment_id uuid references public.appointments(id) on delete set null;
