-- Dosis latihan di klinik boleh berbeda dari home program.
-- Percobaan di klinik: clinic_exercise_doses, hanya berlaku pada hari itu; portal, PDF, dan SOAP tidak berubah.
-- Diterapkan juga ke rumah: SOAP hari ini milik terapis itu sendiri (selama belum terkunci) diperbarui, selain itu
-- menjadi baris home program baru, supaya SOAP kunjungan lalu dan SOAP yang sudah berinvoice tidak ikut berubah.

create table if not exists public.clinic_exercise_doses (
  patient_id uuid not null references public.patients(id) on delete cascade,
  exercise_id text not null references public.plan_exercises(id),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  dose text check (dose is null or char_length(dose) <= 200),
  timer jsonb,
  set_on date not null default current_date,
  set_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (patient_id, exercise_id)
);
create index if not exists clinic_exercise_doses_clinic_idx on public.clinic_exercise_doses (clinic_id);
alter table public.clinic_exercise_doses enable row level security;
-- Tanpa policy: dibaca dan ditulis hanya lewat fungsi definer di bawah.
revoke all on public.clinic_exercise_doses from anon, authenticated;

alter table public.clinic_exercise_sessions
  add column if not exists sets_done smallint,
  add column if not exists sets_target smallint,
  add column if not exists home_dose text,        -- dosis home program saat latihan dicatat; berbeda dari dose = percobaan
  add column if not exists cancelled_at timestamptz; -- salah tandai: catatannya tetap ada, tidak dihitung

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
      order by e.id)
    from public.patient_exercise_items(p_patient_id) p
    join public.plan_exercises e on e.id = p.exercise_id
    left join public.clinic_exercise_doses d on d.patient_id = p_patient_id and d.exercise_id = e.id and d.set_on = current_date), '[]'::jsonb);
end
$$;

-- p_rumah = false: percobaan di klinik hari ini (p_dose kosong = kembali ke dosis rumah). p_rumah = true: berlaku juga di rumah.
-- Mengembalikan tempat simpannya: 'klinik', 'soap', atau 'home'.
create or replace function public.therapist_ubah_dosis_latihan(
  p_patient_id uuid, p_exercise_id text, p_dose text, p_timer jsonb default null, p_rumah boolean default false)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_clinic uuid; x record; e record; v_soap record; v_plan jsonb; v_teks text; k text; v_lama text; v_tempat text := 'home';
  v_dose text := nullif(left(btrim(coalesce(p_dose, '')), 200), '');
  v_timer jsonb := case when jsonb_typeof(p_timer) = 'object' and p_timer <> '{}'::jsonb then p_timer end;
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  select i.dose, l.name, l.dose as bawaan into e
    from public.patient_exercise_items(p_patient_id) i join public.plan_exercises l on l.id = i.exercise_id
    where i.exercise_id = p_exercise_id;
  if not found then raise exception 'Latihan tidak ditemukan' using errcode = 'P0002'; end if;
  if octet_length(v_timer::text) > 500 then raise exception 'Pengaturan timer tidak dikenali' using errcode = '22023'; end if;

  if not coalesce(p_rumah, false) then
    insert into public.clinic_exercise_doses (patient_id, exercise_id, clinic_id, dose, timer, set_on, set_by, updated_at)
      values (p_patient_id, p_exercise_id, v_clinic, v_dose, v_timer, current_date, auth.uid(), now())
      on conflict (patient_id, exercise_id) do update
        set dose = excluded.dose, timer = excluded.timer, set_on = excluded.set_on, set_by = excluded.set_by, updated_at = excluded.updated_at;
    return 'klinik';
  end if;

  select * into x from public.patient_exercise_plan(p_patient_id);
  v_plan := x.plan_data
    || jsonb_build_object('exDose', case when v_dose is null then coalesce(x.plan_data->'exDose', '{}'::jsonb) - p_exercise_id
         else coalesce(x.plan_data->'exDose', '{}'::jsonb) || jsonb_build_object(p_exercise_id, v_dose) end)
    || jsonb_build_object('exTimer', case when v_timer is null then coalesce(x.plan_data->'exTimer', '{}'::jsonb) - p_exercise_id
         else coalesce(x.plan_data->'exTimer', '{}'::jsonb) || jsonb_build_object(p_exercise_id, v_timer) end);

  if x.source = 'soap' then
    -- Terkunci: aturan yang sama dengan trg_soap_first_mr_guard.
    select mr.id, mr.plan into v_soap from public.medical_records mr
      left join public.daily_recaps r on r.id = mr.daily_recap_id
      where mr.id = x.source_id and mr.created_by = auth.uid() and mr.created_at::date = current_date
        and (r.id is null or (r.recap_date = current_date and r.invoice_created_at is null and coalesce(r.special_type, '') <> 'free'
          and not (r.payment_method is not null and r.payment_method <> 'Package' and coalesce(r.amount, 0) > 0)));
    if found then
      -- Teks Plan berisi "Nama latihan (dosis, jadwal)": dosisnya ikut diganti supaya sama dengan yang dibaca pasien.
      v_teks := v_soap.plan; v_lama := coalesce(e.dose, e.bawaan);
      if v_teks is not null and v_lama <> '' then
        foreach k in array array[')', ','] loop
          v_teks := replace(v_teks, e.name || ' (' || btrim(v_lama) || k, e.name || ' (' || coalesce(v_dose, e.bawaan, '') || k);
        end loop;
      end if;
      update public.medical_records set plan_data = v_plan, plan = v_teks where id = v_soap.id;
      v_tempat := 'soap';
    end if;
  end if;
  if v_tempat = 'home' then
    insert into public.patient_home_programs (clinic_id, patient_id, plan_data, end_date, note, created_by)
      select v_clinic, p_patient_id, coalesce(jsonb_object_agg(j.key, j.value), '{}'::jsonb), x.end_date, x.note, auth.uid()
      from jsonb_each(v_plan) j where j.key in ('exercises', 'exDose', 'exTimer', 'exType', 'exFreq');
  end if;
  update public.clinic_exercise_doses set dose = null, timer = null, updated_at = now()
    where patient_id = p_patient_id and exercise_id = p_exercise_id;
  return v_tempat;
end
$$;

-- Aplikasi versi lama yang masih terbuka di HP: "Simpan" di sana memang mengubah program di portal.
create or replace function public.therapist_set_exercise_dose(p_patient_id uuid, p_exercise_id text, p_dose text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.therapist_ubah_dosis_latihan(p_patient_id, p_exercise_id, p_dose, null, true);
end
$$;

-- Catat hasil latihan di klinik. p_hasil: id (dibuat aplikasi, supaya kirim ulang tidak tercatat dua kali), dose, duration, pain, note,
-- quality, sets_done, sets_target. Yang tidak diisi tetap kosong, bukan 0.
create or replace function public.therapist_catat_latihan_klinik(p_patient_id uuid, p_exercise_id text, p_hasil jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_clinic uuid; v_rumah text; h jsonb := coalesce(p_hasil, '{}'::jsonb);
begin
  v_clinic := public.therapist_patient_clinic(p_patient_id);
  select coalesce(i.dose, l.dose) into v_rumah
    from public.patient_exercise_items(p_patient_id) i join public.plan_exercises l on l.id = i.exercise_id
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

-- Salah tandai: catatan hari ini untuk latihan itu dibatalkan.
create or replace function public.therapist_batalkan_latihan_klinik(p_patient_id uuid, p_exercise_id text)
returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.therapist_patient_clinic(p_patient_id);
  update public.clinic_exercise_sessions set cancelled_at = now()
    where patient_id = p_patient_id and exercise_id = p_exercise_id and done_on = current_date and cancelled_at is null;
end
$$;

revoke all on function public.therapist_ubah_dosis_latihan(uuid, text, text, jsonb, boolean) from public, anon;
grant execute on function public.therapist_ubah_dosis_latihan(uuid, text, text, jsonb, boolean) to authenticated;
revoke all on function public.therapist_catat_latihan_klinik(uuid, text, jsonb) from public, anon;
grant execute on function public.therapist_catat_latihan_klinik(uuid, text, jsonb) to authenticated;
revoke all on function public.therapist_batalkan_latihan_klinik(uuid, text) from public, anon;
grant execute on function public.therapist_batalkan_latihan_klinik(uuid, text) to authenticated;
