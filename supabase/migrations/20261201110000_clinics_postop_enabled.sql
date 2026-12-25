-- Saklar per klinik untuk modul pemantauan pasca operasi (docs/POSTOP_MONITOR.md).
-- Default mati: hanya klinik yang diaktifkan (update clinics set postop_enabled = true) yang melihat menunya.
alter table public.clinics add column if not exists postop_enabled boolean not null default false;
