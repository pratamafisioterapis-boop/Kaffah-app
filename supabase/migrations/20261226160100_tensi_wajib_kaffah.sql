-- Tensi wajib di setiap TTV baru, sekarang juga di Kaffah. NOT VALID: catatan lama tidak diperiksa ulang.
alter table public.recap_vital_signs drop constraint if exists recap_vital_signs_required_check;
alter table public.recap_vital_signs add constraint recap_vital_signs_required_check
  check (pulse is not null and spo2 is not null and systolic is not null and diastolic is not null) not valid;
