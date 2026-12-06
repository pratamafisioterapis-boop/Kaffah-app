-- Jumlah latihan per otot (utama + pendukung), untuk angka di chip filter otot. Hormati RLS pemanggil.
create or replace function public.plan_exercise_muscle_counts()
returns table(muscle text, n bigint)
language sql stable security invoker
as $$
  select m as muscle, count(*) as n
  from (
    select distinct id, unnest(muscles_primary || muscles_secondary) as m
    from public.plan_exercises
  ) t
  group by m;
$$;
grant execute on function public.plan_exercise_muscle_counts() to authenticated;
