-- Sapaan pasien (nickname) ikut usia.
-- Form pasien mengisi awalan sapaan otomatis dari usia saat disimpan (An. / Ka / Mas-Mba / Bapak-Ibu),
-- lalu tersimpan sebagai teks tetap. Migrasi ini menandai sapaan yang awalannya hasil otomatis
-- (nickname_auto) dan menaikkan awalannya saat pasien masuk rentang usia berikutnya.
-- Sapaan yang sengaja diubah (awalan lain, mis. "Pak", "Kak", atau tidak sesuai usia) tidak disentuh.
-- Bagian nama di belakang awalan selalu dipertahankan.

alter table public.patients
  add column if not exists nickname_auto boolean not null default false;

comment on column public.patients.nickname_auto is
  'TRUE bila awalan sapaan (An./Ka/Mas/Mba/Bapak/Ibu) mengikuti usia dan diperbarui otomatis. FALSE = sapaan diatur manual.';

-- Awalan sapaan menurut usia, sama dengan generateNickname() di src/lib/patientHelpers.js.
create or replace function public.nickname_age_prefix(p_birth_date date, p_gender text, p_on date)
returns text
language sql
immutable
as $$
  with a as (
    select extract(year from age(p_on, p_birth_date))::int as age,
           case
             when lower(trim(coalesce(p_gender, ''))) in ('l', 'laki-laki', 'laki', 'male') then 'L'
             when lower(trim(coalesce(p_gender, ''))) in ('p', 'perempuan', 'wanita', 'female') then 'P'
           end as g
  )
  select case
    when p_birth_date is null or p_on is null or p_birth_date > p_on then null
    when age <= 12 then 'An.'
    when age <= 26 then 'Ka'
    when g is null then null
    when age <= 39 then case when g = 'L' then 'Mas' else 'Mba' end
    else case when g = 'L' then 'Bapak' else 'Ibu' end
  end
  from a;
$$;

-- Awalan sapaan yang dibuat form (bukan variasi manual seperti Pak/Bu/Kak/Dek).
create or replace function public.nickname_prefix_of(p_nickname text)
returns text
language sql
immutable
as $$
  select case
    when p_nickname ~ '^(An\.|Ka|Mas|Mba|Bapak|Ibu) ' then substring(p_nickname from '^(An\.|Ka|Mas|Mba|Bapak|Ibu) ')
  end;
$$;

create or replace function public.patient_today(p_clinic_id uuid)
returns date
language sql
stable
as $$
  select (now() at time zone coalesce(
    (select nullif(c.timezone, '') from public.clinics c where c.id = p_clinic_id),
    'Asia/Jakarta'))::date;
$$;

-- Trigger: tentukan nickname_auto saat sapaan disimpan/diubah, dan naikkan awalannya bila perlu.
create or replace function public.trg_patients_nickname_by_age()
returns trigger
language plpgsql
as $$
declare
  v_today date := public.patient_today(new.clinic_id);
  v_band text := public.nickname_age_prefix(new.birth_date, new.gender, v_today);
  v_prefix text := public.nickname_prefix_of(new.nickname);
begin
  if tg_op = 'INSERT' then
    new.nickname_auto := coalesce(v_prefix = v_band, false);
  elsif new.nickname is distinct from old.nickname then
    -- Sapaan diubah: otomatis bila awalannya persis awalan usia hari ini.
    new.nickname_auto := coalesce(v_prefix = v_band, false);
  elsif new.nickname_auto and v_band is not null and v_prefix is not null and v_prefix <> v_band then
    -- Sapaan tidak diubah tapi tanggal lahir/jenis kelamin berubah: ikutkan awalannya.
    new.nickname := v_band || substring(new.nickname from length(v_prefix) + 1);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_patients_nickname_by_age on public.patients;
create trigger trg_patients_nickname_by_age
  before insert or update of nickname, birth_date, gender on public.patients
  for each row execute function public.trg_patients_nickname_by_age();

-- Tandai sapaan lama yang awalannya hasil otomatis: sesuai usia saat didaftarkan atau usia hari ini.
update public.patients p
set nickname_auto = true
where not p.nickname_auto
  and public.nickname_prefix_of(p.nickname) is not null
  and public.nickname_prefix_of(p.nickname) in (
    public.nickname_age_prefix(p.birth_date, p.gender, (p.created_at at time zone 'Asia/Jakarta')::date),
    public.nickname_age_prefix(p.birth_date, p.gender, public.patient_today(p.clinic_id))
  );

-- Naikkan awalan sapaan otomatis yang sudah lewat rentang usianya. Mengembalikan jumlah baris.
create or replace function public.refresh_nicknames_by_age()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  with due as (
    select p.id,
           public.nickname_prefix_of(p.nickname) as cur,
           public.nickname_age_prefix(p.birth_date, p.gender, public.patient_today(p.clinic_id)) as band
    from public.patients p
    where p.nickname_auto
  )
  update public.patients p
  set nickname = d.band || substring(p.nickname from length(d.cur) + 1)
  from due d
  where p.id = d.id
    and d.cur is not null
    and d.band is not null
    and d.cur <> d.band;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.refresh_nicknames_by_age() from public, anon, authenticated;

-- Sekali saat migrasi, lalu tiap hari 00:10 WITA (16:10 UTC).
select public.refresh_nicknames_by_age();

select cron.unschedule('refresh-nicknames-by-age-daily')
where exists (select 1 from cron.job where jobname = 'refresh-nicknames-by-age-daily');
select cron.schedule('refresh-nicknames-by-age-daily', '10 16 * * *', $$select public.refresh_nicknames_by_age();$$);
