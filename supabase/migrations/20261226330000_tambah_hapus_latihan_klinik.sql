-- Latihan di klinik: tambah dan hapus latihan dari layarnya, dan dosis klinik terakhir diingat untuk sesi berikutnya.
-- "Klinik saja" (bawaan): clinic_exercise_changes, hanya hari itu; portal, PDF, dan SOAP tidak berubah.
-- "Klinik dan rumah": SOAP hari ini milik terapis itu selama belum terkunci, selain itu baris home program baru.
-- Hanya menambah; aplikasi versi lama tetap jalan.

alter table public.clinic_exercise_doses
  add column if not exists home_dose text,    -- dosis rumah saat dosis klinik ini diatur; berubah = rumah diatur lebih baru
  add column if not exists home_timer jsonb;

create table if not exists public.clinic_exercise_changes (
  patient_id uuid not null references public.patients(id) on delete cascade,
  exercise_id text not null references public.plan_exercises(id),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  jenis text not null check (jenis in ('tambah', 'hapus', 'hapus_rumah')), -- hapus_rumah: hanya untuk mengurungkan
  set_on date not null default current_date,
  set_by uuid references auth.users(id) on delete set null,
  sebelum jsonb, -- keadaan sebelum dihapus; hanya hapus terakhir yang bisa diurungkan
  updated_at timestamptz not null default now(),
  primary key (patient_id, exercise_id)
);
create index if not exists clinic_exercise_changes_clinic_idx on public.clinic_exercise_changes (clinic_id);
create index if not exists clinic_exercise_changes_exercise_idx on public.clinic_exercise_changes (exercise_id);
alter table public.clinic_exercise_changes enable row level security;
-- Tanpa policy: dibaca dan ditulis hanya lewat fungsi definer di bawah.
revoke all on public.clinic_exercise_changes from anon, authenticated;

-- Daftar latihan di klinik hari ini: program pasien, dikurangi yang dihapus, ditambah yang hanya di klinik.
create or replace function public.clinic_exercise_items(p_patient_id uuid)
returns table(exercise_id text, dose text, freq jsonb, timer jsonb, ex_type text, hanya_klinik boolean)
language sql stable security definer set search_path to 'public' as $$
  with p as (select * from public.patient_exercise_items(p_patient_id)),
       c as (select * from public.clinic_exercise_changes where patient_id = p_patient_id and set_on = current_date)
  select p.exercise_id, p.dose, p.freq, p.timer, p.ex_type, false from p
    where not exists (select 1 from c where c.exercise_id = p.exercise_id and c.jenis = 'hapus')
  union all
  select c.exercise_id, null, null, null, null, true from c
    where c.jenis = 'tambah' and not exists (select 1 from p where p.exercise_id = c.exercise_id)
$$;

create or replace function public.rapikan_dosis(p_dosis text)
returns text language sql immutable set search_path to 'public' as $$
  select lower(regexp_replace(replace(coalesce(p_dosis, ''), '×', 'x'), '\s', '', 'g'))
$$;

-- Sama dengan freqLabel di src/lib/exerciseFreq.js.
create or replace function public.teks_jadwal_latihan(p_freq jsonb)
returns text language plpgsql immutable set search_path to 'public' as $$
declare v_hari int[]; v_minggu int; v_sehari int; v text;
begin
  if jsonb_typeof(p_freq) is distinct from 'object' then return ''; end if;
  if jsonb_typeof(p_freq->'days') = 'array' then
    select array_agg(distinct d::int order by d::int) into v_hari from jsonb_array_elements_text(p_freq->'days') d where d ~ '^[1-7]$';
  end if;
  v_minggu := coalesce(cardinality(v_hari), case when p_freq->>'week' ~ '^\d{1,3}$' and (p_freq->>'week')::int > 0 then least(7, (p_freq->>'week')::int) end, 7);
  v_sehari := case when p_freq->>'day' ~ '^\d{1,3}$' then least(6, greatest(1, (p_freq->>'day')::int)) else 1 end;
  v := case when v_minggu = 7 then 'Setiap hari'
    when v_hari is not null then (select string_agg((array['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'])[h], ', ' order by h) from unnest(v_hari) h)
    else v_minggu || '× seminggu' end;
  return v || case when v_sehari > 1 then ' · ' || v_sehari || '× sehari' else '' end;
end
$$;

-- Satu latihan di teks Plan, "Nama (dosis, jadwal)". Sama dengan buildPlanText di src/data/planModalities.js.
create or replace function public.teks_latihan_plan(p_nama text, p_dosis text, p_freq jsonb)
returns text language sql immutable set search_path to 'public' as $$
  select p_nama || coalesce(' (' || nullif(concat_ws(', ', nullif(p_dosis, ''), nullif(public.teks_jadwal_latihan(p_freq), '')), '') || ')', '')
$$;

create or replace function public.plan_tambah_latihan(p_teks text, p_latihan text)
returns text language plpgsql immutable set search_path to 'public' as $$
declare b text[] := string_to_array(coalesce(p_teks, ''), E'\n'); i int; k int;
begin
  if btrim(coalesce(p_teks, '')) = '' then return E'Exercise:\nTambahan: ' || p_latihan; end if;
  i := array_position(b, 'Exercise:');
  if i is null then
    select min(n) into k from unnest(b) with ordinality u(t, n) where t ~ '^Latihan: belum diberi \(';
    if k is not null then b := b[:k - 1] || b[k + 1:];
    else select coalesce(min(n), cardinality(b) + 1) into k from unnest(b) with ordinality u(t, n) where t like 'Catatan untuk pasien:%'; end if;
    return array_to_string(b[:k - 1] || array['Exercise:', 'Tambahan: ' || p_latihan] || b[k:], E'\n');
  end if;
  while coalesce(b[i + 1], '') ~ '^(Fase [1-4] - [^:]*|Tambahan): ' loop i := i + 1; end loop;
  if b[i] like 'Tambahan: %' then b[i] := b[i] || '; ' || p_latihan;
  else b := b[:i] || ('Tambahan: ' || p_latihan) || b[i + 1:]; end if;
  return array_to_string(b, E'\n');
end
$$;

create or replace function public.plan_hapus_latihan(p_teks text, p_latihan text)
returns text language plpgsql immutable set search_path to 'public' as $$
declare b text[] := string_to_array(p_teks, E'\n'); i int; j int; v_judul text; v_isi text; v_baru text;
begin
  i := array_position(b, 'Exercise:');
  if i is null then return p_teks; end if;
  j := i + 1;
  while coalesce(b[j], '') ~ '^(Fase [1-4] - [^:]*|Tambahan): ' loop
    v_judul := split_part(b[j], ': ', 1); v_isi := '; ' || substr(b[j], length(v_judul) + 3) || '; ';
    if position('; ' || p_latihan || '; ' in v_isi) > 0 then
      v_baru := overlay(v_isi placing '; ' from position('; ' || p_latihan || '; ' in v_isi) for length(p_latihan) + 4);
      if v_baru = '; ' then b := b[:j - 1] || b[j + 1:]; else b[j] := v_judul || ': ' || substr(v_baru, 3, length(v_baru) - 4); end if;
      if coalesce(b[i + 1], '') !~ '^(Fase [1-4] - [^:]*|Tambahan): ' then b := b[:i - 1] || b[i + 1:]; end if;
      return array_to_string(b, E'\n');
    end if;
    j := j + 1;
  end loop;
  return p_teks;
end
$$;

-- Program yang berlaku sekarang (selalu satu baris). soap_id terisi hanya bila SOAP hari ini masih boleh diubah terapis itu:
-- aturan kuncinya sama dengan trg_soap_first_mr_guard. Program yang sudah lewat masanya dianggap kosong.
create or replace function public.program_latihan_kini(p_patient_id uuid)
returns table(plan_data jsonb, end_date date, note text, soap_id uuid, soap_plan text)
language sql stable security definer set search_path to 'public' as $$
  select coalesce(x.plan_data, '{}'::jsonb), x.end_date, x.note, s.id, s.plan
  from (select 1) a
  left join public.patient_exercise_plan(p_patient_id) x on x.end_date is null or x.end_date >= current_date
  left join lateral (
    select mr.id, mr.plan from public.medical_records mr left join public.daily_recaps r on r.id = mr.daily_recap_id
    where x.source = 'soap' and mr.id = x.source_id and mr.created_by = auth.uid() and mr.created_at::date = current_date
      and (r.id is null or (r.recap_date = current_date and r.invoice_created_at is null and coalesce(r.special_type, '') <> 'free'
        and not (r.payment_method is not null and r.payment_method <> 'Package' and coalesce(r.amount, 0) > 0)))
  ) s on true
$$;

-- Simpan program baru di SOAP itu, atau sebagai baris home program baru (mengembalikan id barisnya).
create or replace function public.simpan_program_latihan(p_patient_id uuid, p_clinic_id uuid, p_plan jsonb, p_end_date date, p_note text, p_soap_id uuid, p_soap_plan text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid;
begin
  if p_soap_id is not null then
    update public.medical_records set plan_data = p_plan, plan = p_soap_plan where id = p_soap_id;
    return null;
  end if;
  insert into public.patient_home_programs (clinic_id, patient_id, plan_data, end_date, note, created_by)
    select p_clinic_id, p_patient_id, coalesce(jsonb_object_agg(j.key, j.value), '{}'::jsonb), p_end_date, p_note, auth.uid()
    from jsonb_each(p_plan) j where j.key in ('exercises', 'exDose', 'exTimer', 'exType', 'exFreq')
    returning id into v_id;
  return v_id;
end
$$;

-- Satu latihan dimasukkan ke plan_data; jadwal bawaannya ikut, seperti saat dipilih di Plan SOAP.
create or replace function public.plan_data_tambah(p_plan jsonb, p_exercise_id text, p_freq jsonb)
returns jsonb language sql immutable set search_path to 'public' as $$
  select p_plan
    || jsonb_build_object('exercises', case when jsonb_typeof(p_plan->'exercises') = 'object' then p_plan->'exercises' else '{}'::jsonb end || jsonb_build_object(p_exercise_id, true))
    || case when jsonb_typeof(p_freq) = 'object'
         then jsonb_build_object('exFreq', jsonb_build_object(p_exercise_id, p_freq) || coalesce(p_plan->'exFreq', '{}'::jsonb)) else '{}'::jsonb end
$$;

-- clinic_dose: dosis klinik terakhir, juga dari sesi sebelumnya. Tidak dipakai lagi bila dosis rumah diatur berbeda sesudahnya.
create or replace function public.therapist_get_exercise_program(p_patient_id uuid)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_clinic uuid;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  return coalesce((select jsonb_agg(jsonb_build_object(
      'exercise_id', e.id, 'title', e.name, 'group', e.grp, 'how_to', e.how_to,
      'dose', coalesce(p.dose, e.dose), 'progression', e.progression, 'caution', e.caution,
      'exercise_type', coalesce(p.ex_type, e.exercise_type),
      'timer', p.timer,
      'freq', p.freq,
      'hanya_klinik', p.hanya_klinik,
      'clinic_dose', d.dose, 'clinic_timer', case when d.dose is not null then d.timer end,
      'last_clinic', (select jsonb_build_object('on', l.done_on, 'dose', l.dose, 'pain', l.pain_nrs, 'quality', l.movement_quality,
                        'note', l.pain_note, 'sets_done', l.sets_done, 'sets_target', l.sets_target)
                      from public.clinic_exercise_sessions l
                      where l.patient_id = p_patient_id and l.exercise_id = e.id and l.cancelled_at is null and l.done_on < current_date
                      order by l.created_at desc limit 1),
      'has_video', exists (select 1 from public.exercise_video_assets v where v.exercise_id = e.id)
                   or exists (select 1 from public.clinic_exercise_videos cv where cv.exercise_id = e.id and cv.clinic_id = v_clinic),
      'has_illustration', exists (select 1 from public.exercise_illustrations i where i.exercise_id = e.id),
      'done_today', exists (select 1 from public.clinic_exercise_sessions l
                            where l.patient_id = p_patient_id and l.exercise_id = e.id and l.done_on = current_date and l.cancelled_at is null))
      order by p.hanya_klinik, e.id)
    from public.clinic_exercise_items(p_patient_id) p
    join public.plan_exercises e on e.id = p.exercise_id
    left join public.clinic_exercise_doses d on d.patient_id = p_patient_id and d.exercise_id = e.id and d.dose is not null
      and public.rapikan_dosis(coalesce(p.dose, e.dose)) in (public.rapikan_dosis(d.home_dose), public.rapikan_dosis(d.dose))
      and (p.timer is null or p.timer is not distinct from d.home_timer)), '[]'::jsonb);
end
$$;

-- Media untuk latihan yang hanya ditambahkan di klinik ikut terbuka. Jalur portal (exercise_media_paths) tidak berubah.
create or replace function public.therapist_media_paths(p_patient_id uuid, p_exercise_ids text[])
returns table(exercise_id text, video_path text, original_path text, image_path text, steps jsonb)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_clinic uuid;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  return query
  select * from public.exercise_media_paths(p_patient_id, v_clinic, p_exercise_ids)
  union all
  select p.exercise_id, coalesce(c.storage_path, v.small_path, v.storage_path), coalesce(c.storage_path, v.storage_path), coalesce(i.small_path, i.storage_path),
    case when i.exercise_id is null then '[]'::jsonb else coalesce(
      (select jsonb_agg(jsonb_build_object('step_number', s.step_number, 'path', coalesce(s.small_path, s.storage_path)) order by s.step_number)
       from public.exercise_illustration_steps s where s.exercise_id = p.exercise_id), '[]'::jsonb) end
  from public.clinic_exercise_items(p_patient_id) p
  left join public.clinic_exercise_videos c on c.clinic_id = v_clinic and c.exercise_id = p.exercise_id
  left join public.exercise_video_assets v on v.exercise_id = p.exercise_id
  left join public.exercise_illustrations i on i.exercise_id = p.exercise_id
  where p.hanya_klinik and p.exercise_id = any (p_exercise_ids) and coalesce(c.storage_path, v.storage_path, i.storage_path) is not null;
end
$$;

-- p_rumah = false: dosis klinik, berlaku sampai diubah lagi (p_dose kosong = kembali ke dosis rumah). p_rumah = true: berlaku juga di rumah.
-- Mengembalikan tempat simpannya: 'klinik', 'soap', atau 'home'.
create or replace function public.therapist_ubah_dosis_latihan(
  p_patient_id uuid, p_exercise_id text, p_dose text, p_timer jsonb default null, p_rumah boolean default false)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_clinic uuid; x record; e record; v_plan jsonb; v_teks text; k text; v_lama text;
  v_dose text := nullif(left(btrim(coalesce(p_dose, '')), 200), '');
  v_timer jsonb := case when jsonb_typeof(p_timer) = 'object' and p_timer <> '{}'::jsonb then p_timer end;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  select i.dose, i.timer, i.hanya_klinik, l.name, l.dose as bawaan, l.default_freq into e
    from public.clinic_exercise_items(p_patient_id) i join public.plan_exercises l on l.id = i.exercise_id
    where i.exercise_id = p_exercise_id;
  if not found then raise exception 'Latihan tidak ditemukan' using errcode = 'P0002'; end if;
  if octet_length(v_timer::text) > 500 then raise exception 'Pengaturan timer tidak dikenali' using errcode = '22023'; end if;
  v_lama := coalesce(e.dose, e.bawaan);

  if not coalesce(p_rumah, false) then
    insert into public.clinic_exercise_doses (patient_id, exercise_id, clinic_id, dose, timer, home_dose, home_timer, set_on, set_by, updated_at)
      values (p_patient_id, p_exercise_id, v_clinic, v_dose, v_timer, v_lama, e.timer, current_date, auth.uid(), now())
      on conflict (patient_id, exercise_id) do update
        set dose = excluded.dose, timer = excluded.timer, home_dose = excluded.home_dose, home_timer = excluded.home_timer,
          set_on = excluded.set_on, set_by = excluded.set_by, updated_at = excluded.updated_at;
    return 'klinik';
  end if;

  select * into x from public.program_latihan_kini(p_patient_id);
  v_plan := case when e.hanya_klinik then public.plan_data_tambah(x.plan_data, p_exercise_id, e.default_freq) else x.plan_data end;
  v_plan := v_plan
    || jsonb_build_object('exDose', case when v_dose is null then coalesce(v_plan->'exDose', '{}'::jsonb) - p_exercise_id
         else coalesce(v_plan->'exDose', '{}'::jsonb) || jsonb_build_object(p_exercise_id, v_dose) end)
    || jsonb_build_object('exTimer', case when v_timer is null then coalesce(v_plan->'exTimer', '{}'::jsonb) - p_exercise_id
         else coalesce(v_plan->'exTimer', '{}'::jsonb) || jsonb_build_object(p_exercise_id, v_timer) end);

  -- Teks Plan berisi "Nama latihan (dosis, jadwal)": ikut diganti supaya sama dengan yang dibaca pasien.
  v_teks := x.soap_plan;
  if e.hanya_klinik then
    v_teks := public.plan_tambah_latihan(v_teks, public.teks_latihan_plan(e.name, coalesce(v_dose, e.bawaan), v_plan->'exFreq'->p_exercise_id));
  elsif v_teks is not null and v_lama <> '' then
    foreach k in array array[')', ','] loop
      v_teks := replace(v_teks, e.name || ' (' || btrim(v_lama) || k, e.name || ' (' || coalesce(v_dose, e.bawaan, '') || k);
    end loop;
  end if;
  perform public.simpan_program_latihan(p_patient_id, v_clinic, v_plan, x.end_date, x.note, x.soap_id, v_teks);

  update public.clinic_exercise_doses set dose = null, timer = null, updated_at = now()
    where patient_id = p_patient_id and exercise_id = p_exercise_id;
  delete from public.clinic_exercise_changes where patient_id = p_patient_id and exercise_id = p_exercise_id;
  return case when x.soap_id is null then 'home' else 'soap' end;
end
$$;

-- Tambah latihan. p_rumah = false: hanya hari ini di klinik; yang tadi dihapus dari sesi ini muncul lagi.
create or replace function public.therapist_tambah_latihan_klinik(p_patient_id uuid, p_exercise_ids text[], p_rumah boolean default false)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_clinic uuid; v_ids text[]; x record; l record; v_plan jsonb; v_teks text;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  if coalesce(cardinality(p_exercise_ids), 0) > 30 then raise exception 'Maksimal 30 latihan sekaligus' using errcode = '22023'; end if;
  -- Hanya latihan yang ada di perpustakaan umum atau milik klinik ini.
  select array_agg(e.id) into v_ids from public.plan_exercises e
    where e.id = any (p_exercise_ids) and (e.clinic_id is null or e.clinic_id = v_clinic);
  if v_ids is null then raise exception 'Latihan tidak ditemukan' using errcode = 'P0002'; end if;

  if not coalesce(p_rumah, false) then
    delete from public.clinic_exercise_changes c where c.patient_id = p_patient_id and c.exercise_id = any (v_ids);
    insert into public.clinic_exercise_changes (patient_id, exercise_id, clinic_id, jenis, set_by)
      select p_patient_id, u.id, v_clinic, 'tambah', auth.uid() from unnest(v_ids) u(id)
      where not exists (select 1 from public.patient_exercise_items(p_patient_id) i where i.exercise_id = u.id);
    return 'klinik';
  end if;

  select * into x from public.program_latihan_kini(p_patient_id);
  v_plan := x.plan_data; v_teks := x.soap_plan;
  for l in select e.id, e.name, e.dose, e.default_freq from public.plan_exercises e
    where e.id = any (v_ids) and coalesce(x.plan_data->'exercises'->e.id, 'false'::jsonb) <> 'true'::jsonb
    order by array_position(p_exercise_ids, e.id) loop
    v_plan := public.plan_data_tambah(v_plan, l.id, l.default_freq);
    v_teks := public.plan_tambah_latihan(v_teks, public.teks_latihan_plan(l.name, coalesce(nullif(btrim(v_plan->'exDose'->>l.id), ''), l.dose), v_plan->'exFreq'->l.id));
  end loop;
  if v_plan is distinct from x.plan_data then
    perform public.simpan_program_latihan(p_patient_id, v_clinic, v_plan, x.end_date, x.note, x.soap_id, v_teks);
  end if;
  delete from public.clinic_exercise_changes c where c.patient_id = p_patient_id and c.exercise_id = any (v_ids);
  return case when x.soap_id is null then 'home' else 'soap' end;
end
$$;

-- Hapus satu latihan. Catatan latihan yang sudah dikerjakan tidak dihapus.
create or replace function public.therapist_hapus_latihan_klinik(p_patient_id uuid, p_exercise_id text, p_rumah boolean default false)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_clinic uuid; e record; x record; v_plan jsonb; k text; v_home uuid; v_sebelum jsonb; v_jenis text := 'hapus'; v_tempat text := 'klinik';
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  select i.dose, i.freq, i.hanya_klinik, l.name, l.dose as bawaan into e
    from public.clinic_exercise_items(p_patient_id) i join public.plan_exercises l on l.id = i.exercise_id
    where i.exercise_id = p_exercise_id;
  if not found then raise exception 'Latihan tidak ditemukan' using errcode = 'P0002'; end if;

  v_sebelum := jsonb_build_object('jenis', case when e.hanya_klinik then 'tambah' end);
  if coalesce(p_rumah, false) and not e.hanya_klinik then
    -- SOAP dengan latihan kosong tidak dihitung sebagai program: latihan dari SOAP lama akan muncul lagi di portal.
    if (select count(*) from public.patient_exercise_items(p_patient_id)) < 2 then
      raise exception 'Ini satu-satunya latihan di rumah. Tambahkan latihan lain dulu.' using errcode = '22023';
    end if;
    select * into x from public.program_latihan_kini(p_patient_id);
    v_plan := x.plan_data;
    foreach k in array array['exercises', 'exDose', 'exTimer', 'exType', 'exFreq'] loop
      if jsonb_typeof(v_plan->k) = 'object' then v_plan := v_plan || jsonb_build_object(k, (v_plan->k) - p_exercise_id); end if;
    end loop;
    v_home := public.simpan_program_latihan(p_patient_id, v_clinic, v_plan, x.end_date, x.note, x.soap_id,
      public.plan_hapus_latihan(x.soap_plan, public.teks_latihan_plan(e.name, coalesce(e.dose, e.bawaan), e.freq)));
    v_jenis := 'hapus_rumah'; v_tempat := case when x.soap_id is null then 'home' else 'soap' end;
    v_sebelum := v_sebelum || case when x.soap_id is null then jsonb_build_object('home', v_home)
      else (select jsonb_build_object('soap', mr.id, 'plan', x.soap_plan, 'plan_data', x.plan_data, 'sidik', md5(coalesce(mr.plan, '') || mr.plan_data::text))
            from public.medical_records mr where mr.id = x.soap_id) end;
  end if;

  update public.clinic_exercise_changes set sebelum = null where patient_id = p_patient_id and sebelum is not null;
  insert into public.clinic_exercise_changes (patient_id, exercise_id, clinic_id, jenis, set_on, set_by, sebelum, updated_at)
    values (p_patient_id, p_exercise_id, v_clinic, v_jenis, current_date, auth.uid(), v_sebelum, now())
    on conflict (patient_id, exercise_id) do update
      set jenis = excluded.jenis, set_on = excluded.set_on, set_by = excluded.set_by, sebelum = excluded.sebelum, updated_at = excluded.updated_at;
  return v_tempat;
end
$$;

-- Urungkan hapus terakhir: dosis, jadwal, dan letaknya di Plan kembali persis. Ditolak bila programnya sudah berubah sesudah itu.
create or replace function public.therapist_urungkan_hapus_latihan(p_patient_id uuid, p_exercise_id text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare c record; x record;
begin
  perform public.therapist_patient_clinic(p_patient_id);
  select * into c from public.clinic_exercise_changes h
    where h.patient_id = p_patient_id and h.exercise_id = p_exercise_id and h.set_on = current_date and h.set_by = auth.uid() and h.sebelum is not null
    for update;
  if found and c.sebelum ? 'soap' then
    select k.soap_id into x from public.program_latihan_kini(p_patient_id) k
      join public.medical_records mr on mr.id = k.soap_id and md5(coalesce(mr.plan, '') || mr.plan_data::text) = c.sebelum->>'sidik'
      where k.soap_id = (c.sebelum->>'soap')::uuid;
    if found then
      update public.medical_records set plan = c.sebelum->>'plan', plan_data = c.sebelum->'plan_data' where id = x.soap_id;
    end if;
  elsif found and c.sebelum ? 'home' then
    delete from public.patient_home_programs h where h.id = (c.sebelum->>'home')::uuid and h.patient_id = p_patient_id
      and (select k.source_id from public.patient_exercise_plan(p_patient_id) k) = h.id;
  end if;
  if not found then raise exception 'Tidak bisa diurungkan lagi. Tambahkan latihannya dari Tambah.' using errcode = 'P0002'; end if;
  if c.sebelum->>'jenis' is null then
    delete from public.clinic_exercise_changes where patient_id = p_patient_id and exercise_id = p_exercise_id;
  else
    update public.clinic_exercise_changes set jenis = c.sebelum->>'jenis', sebelum = null where patient_id = p_patient_id and exercise_id = p_exercise_id;
  end if;
end
$$;

-- Sama seperti sebelumnya, sekarang juga untuk latihan yang hanya ada di klinik (home_dose kosong).
create or replace function public.therapist_catat_latihan_klinik(p_patient_id uuid, p_exercise_id text, p_hasil jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_clinic uuid; v_rumah text; h jsonb := coalesce(p_hasil, '{}'::jsonb);
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  select case when not i.hanya_klinik then coalesce(i.dose, l.dose) end into v_rumah
    from public.clinic_exercise_items(p_patient_id) i join public.plan_exercises l on l.id = i.exercise_id
    where i.exercise_id = p_exercise_id;
  if not found then raise exception 'Latihan tidak ditemukan' using errcode = 'P0002'; end if;
  insert into public.clinic_exercise_sessions
    (id, clinic_id, patient_id, therapist_id, exercise_id, dose, home_dose, duration_seconds, pain_nrs, pain_note, movement_quality, sets_done, sets_target)
  values (coalesce((h->>'id')::uuid, gen_random_uuid()), v_clinic, p_patient_id, auth.uid(), p_exercise_id,
    nullif(left(btrim(coalesce(h->>'dose', '')), 200), ''), v_rumah,
    case when h->>'duration' is not null then least(greatest((h->>'duration')::integer, 0), 7200) end,
    case when h->>'pain' is not null then least(greatest((h->>'pain')::integer, 0), 10)::smallint end,
    nullif(left(btrim(coalesce(h->>'note', '')), 500), ''),
    case when h->>'quality' in ('good', 'needs_correction') then h->>'quality' end,
    case when h->>'sets_done' is not null then least(greatest((h->>'sets_done')::integer, 0), 99)::smallint end,
    case when h->>'sets_target' is not null then least(greatest((h->>'sets_target')::integer, 1), 99)::smallint end)
  on conflict (id) do nothing;
end
$$;

-- Dosis klinik yang sudah tersimpan hari ini ikut diingat.
update public.clinic_exercise_doses d set home_dose = coalesce(i.dose, l.dose), home_timer = i.timer
  from public.clinic_exercise_doses z join public.plan_exercises l on l.id = z.exercise_id
    cross join lateral public.patient_exercise_items(z.patient_id) i
  where z.patient_id = d.patient_id and z.exercise_id = d.exercise_id and i.exercise_id = d.exercise_id and d.dose is not null and d.home_dose is null;

do $$
declare f text;
begin
  -- Pembantu tanpa pemeriksaan wewenang: hanya dipanggil fungsi definer.
  foreach f in array array['clinic_exercise_items(uuid)', 'program_latihan_kini(uuid)', 'simpan_program_latihan(uuid, uuid, jsonb, date, text, uuid, text)',
    'plan_data_tambah(jsonb, text, jsonb)', 'rapikan_dosis(text)', 'teks_jadwal_latihan(jsonb)', 'teks_latihan_plan(text, text, jsonb)',
    'plan_tambah_latihan(text, text)', 'plan_hapus_latihan(text, text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['therapist_tambah_latihan_klinik(uuid, text[], boolean)', 'therapist_hapus_latihan_klinik(uuid, text, boolean)', 'therapist_urungkan_hapus_latihan(uuid, text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end
$$;
