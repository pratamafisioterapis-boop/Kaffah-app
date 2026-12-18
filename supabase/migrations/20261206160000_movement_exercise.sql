-- Analisis Gerak: mode Latihan (hitung repetisi + kualitas tiap repetisi)
alter table public.movement_analyses add column if not exists exercise text;
alter table public.movement_analyses drop constraint if exists movement_analyses_kind_check;
alter table public.movement_analyses add constraint movement_analyses_kind_check check (kind in ('posture','walk','run','exercise'));
