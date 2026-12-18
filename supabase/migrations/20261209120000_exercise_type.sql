-- Tipe latihan: 'isotonic' (repetisi saja, tanpa timer) atau 'isometric' (ada posisi tahan / durasi, memakai timer).
-- Portal pasien memakai kolom ini untuk menampilkan tombol timer (sebelumnya semua latihan memakai timer).

alter table public.plan_exercises
  add column if not exists exercise_type text not null default 'isotonic'
  check (exercise_type in ('isotonic', 'isometric'));

-- 1) Isi awal dari teks dosis: memuat "tahan", detik, atau menit = isometrik (timer); selain itu isotonik.
update public.plan_exercises
   set exercise_type = 'isometric'
 where dose ~* '(\y(tahan|detik|dtk|menit|mnt|min)\y|\d\s*s\y)';

-- 2) Koreksi manual dari klinik.
-- Seharusnya isometrik (dosis ikut dilengkapi dengan waktu tahan agar timernya terisi).
update public.plan_exercises set exercise_type = 'isometric', dose = '10 kali x tahan 5 detik, 3 set' where id = 'IL01';
update public.plan_exercises set exercise_type = 'isometric', dose = '10 kali x tahan 5 detik, 2 set' where id = 'RH02';
update public.plan_exercises set exercise_type = 'isometric', dose = '3 x tahan 20 detik per sisi'    where id = 'SX14';
update public.plan_exercises set exercise_type = 'isometric', dose = '10 kali x tahan 5 detik, 2 set' where name in ('Ham setting', 'hams setting', 'glut setting') and id like 'x-%';

-- Dinamis (gerak sendi/tubuh), bukan isometrik.
update public.plan_exercises set exercise_type = 'isotonic'
 where id in ('SH16', 'AK11', 'KN19', 'SX27', 'CQ01', 'CZ01', 'SH01', 'PB01', 'PN01', 'NR12');

-- 3) "leg extension with sand bag" (klinik) dipisah jadi dua latihan: isotonik (gerak) dan isometrik (tahan).
update public.plan_exercises
   set name = 'Leg extension with sand bag (isotonik)',
       exercise_type = 'isotonic',
       dose = '3 x 12',
       how_to = E'Duduk tegak di kursi, pasang kantong pasir di pergelangan kaki.\n1. Luruskan lutut perlahan sampai tungkai lurus.\n2. Turunkan perlahan selama 3 detik sampai lutut kembali menekuk.\n3. Ulangi sesuai jumlah repetisi, lalu ganti sisi.'
 where id = 'x-38d0cb7e-aadf-45bf-870b-a2244a84ae7b';

insert into public.plan_exercises (id, name, grp, how_to, dose, clinic_id, exercise_type)
select 'x-' || gen_random_uuid()::text,
       'Leg extension with sand bag (isometrik, tahan)',
       grp,
       E'Duduk tegak di kursi, pasang kantong pasir di pergelangan kaki.\n1. Luruskan lutut sampai tungkai lurus.\n2. Tahan posisi lurus selama 10 detik tanpa menggoyangkan paha.\n3. Turunkan perlahan, istirahat sebentar, lalu ulangi.',
       '10 kali x tahan 10 detik, 3 set',
       clinic_id,
       'isometric'
  from public.plan_exercises
 where id = 'x-38d0cb7e-aadf-45bf-870b-a2244a84ae7b'
   and not exists (select 1 from public.plan_exercises where name = 'Leg extension with sand bag (isometrik, tahan)');

-- 4) Program pasien di portal ikut mengirim exercise_type.
create or replace function public.portal_get_program(p_session text)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'extensions'
as $function$
declare s record; v_timer jsonb;
begin
  select * into s from public.portal_resolve_session(p_session);
  select mr.plan_data->'exTimer' into v_timer from public.medical_records mr
    where mr.patient_id = s.patient_id and jsonb_typeof(mr.plan_data->'exercises') = 'object'
      and mr.plan_data->'exercises' <> '{}'::jsonb
    order by mr.created_at desc limit 1;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'exercise_id', e.id, 'title', e.name, 'group', e.grp, 'how_to', e.how_to,
      'dose', coalesce(p.soap_dose, e.dose), 'progression', e.progression, 'caution', e.caution,
      'exercise_type', e.exercise_type,
      'timer', case when jsonb_typeof(v_timer) = 'object' and jsonb_typeof(v_timer->e.id) = 'object' then v_timer->e.id else null end,
      'has_video', exists (select 1 from public.exercise_video_assets v where v.exercise_id = e.id)
                   or exists (select 1 from public.clinic_exercise_videos cv where cv.exercise_id = e.id and cv.clinic_id = s.clinic_id),
      'has_illustration', exists (select 1 from public.exercise_illustrations i where i.exercise_id = e.id),
      'done_today', exists (select 1 from public.patient_exercise_logs l
                            where l.patient_id = s.patient_id and l.exercise_id = e.id and l.done_on = current_date and l.is_done))
      order by e.id)
    from public.portal_program_items(s.patient_id) p
    join public.plan_exercises e on e.id = p.exercise_id), '[]'::jsonb);
end
$function$;
