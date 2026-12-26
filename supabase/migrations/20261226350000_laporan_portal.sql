-- Laporan aktivitas pasien di portal ke grup Telegram owner (docs/LAPORAN_PORTAL.md). Hanya klinik Kaffah.
-- Pesan dan keluhan: satu kabar per kejadian. Buka portal dan latihan: satu kartu per pasien per hari yang diperbarui di tempat.
-- Tidak satu pun bagian ini boleh menggagalkan aksi pasien.

-- Kejadian yang belum punya catatan sendiri. Latihan selesai, pesan, dan keluhan dibaca dari tabel aslinya.
create table if not exists public.portal_aktivitas (
  id bigint generated always as identity primary key,
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  jenis text not null check (jenis in ('buka', 'pasang', 'mulai')),
  exercise_id text,
  perangkat text check (perangkat in ('android', 'ios', 'komputer')),
  cara text check (cara in ('aplikasi', 'browser', 'acara', 'ikon')), -- buka: lewat apa; pasang: dari kejadian pasang atau pertama dibuka dari ikon
  created_at timestamptz not null default now()
);
create index if not exists portal_aktivitas_pasien_idx on public.portal_aktivitas (patient_id, created_at);
create index if not exists portal_aktivitas_klinik_idx on public.portal_aktivitas (clinic_id);

-- Yang harus tampil di grup. versi naik setiap ada perubahan; versi > tampil_versi berarti belum dikirim atau kartunya perlu ditulis ulang.
create table if not exists public.portal_kabar (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  jenis text not null check (jenis in ('harian', 'pesan', 'keluhan', 'pasang')),
  sumber text not null, -- harian: tanggalnya; lainnya: id baris aslinya
  versi integer not null default 1,
  tampil_versi integer not null default 0,
  diubah_at timestamptz not null default now(),
  coba_lagi_at timestamptz not null default now(),
  percobaan integer not null default 0,
  chat_id text,
  message_id bigint,
  created_at timestamptz not null default now(),
  unique (patient_id, jenis, sumber)
);
create index if not exists portal_kabar_antre_idx on public.portal_kabar (coba_lagi_at) where versi > tampil_versi;
create index if not exists portal_kabar_klinik_idx on public.portal_kabar (clinic_id);

alter table public.portal_aktivitas enable row level security;
alter table public.portal_kabar enable row level security;
revoke all on public.portal_aktivitas, public.portal_kabar from public, anon, authenticated;

-- Menandai ada yang perlu dikirim. Diam selama grupnya belum disambungkan, jadi kejadian lama tidak pernah menyusul.
create or replace function public.portal_kabar_tandai(p_clinic uuid, p_patient uuid, p_jenis text, p_sumber text) returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  if p_clinic is distinct from 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid
     or not exists (select 1 from telegram_group_routes where route = 'portal_aktivitas') then return; end if;
  -- coba_lagi_at tidak disentuh: kartu yang sedang dikirim tidak boleh diambil panggilan lain, nanti kartunya dua.
  insert into portal_kabar (clinic_id, patient_id, jenis, sumber) values (p_clinic, p_patient, p_jenis, p_sumber)
    on conflict (patient_id, jenis, sumber) do update set versi = portal_kabar.versi + 1, diubah_at = now(), percobaan = 0;
end
$function$;

-- Membangunkan pengirim setelah transaksi selesai (pg_net), jadi pasien tidak menunggu. Cron tiap menit menjadi cadangan.
create or replace function public.portal_kabar_bangunkan() returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  perform net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/portal-laporan',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_internal_secret' limit 1)),
    body := '{"action":"tick"}'::jsonb,
    timeout_milliseconds := 60000);
end
$function$;

create or replace function public.portal_kabar_pemicu() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if new.clinic_id is distinct from 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid then return null; end if;
  begin
    if not exists (select 1 from telegram_group_routes where route = 'portal_aktivitas') then return null; end if;
    if tg_table_name = 'patient_exercise_logs' then
      perform portal_kabar_tandai(new.clinic_id, new.patient_id, 'harian', new.done_on::text);
    else
      if tg_table_name = 'patient_portal_messages' then
        if new.sender <> 'patient' then return null; end if;
        perform portal_kabar_tandai(new.clinic_id, new.patient_id, 'pesan', new.id::text);
      else
        perform portal_kabar_tandai(new.clinic_id, new.patient_id, 'keluhan', new.id::text);
      end if;
      perform portal_kabar_tandai(new.clinic_id, new.patient_id, 'harian', clinic_local(new.created_at, new.clinic_id)::date::text);
      perform portal_kabar_bangunkan();
    end if;
  exception when others then
    raise warning 'portal_kabar_pemicu: %', sqlerrm;
  end;
  return null;
end
$function$;
drop trigger if exists trg_portal_kabar on public.patient_portal_messages;
create trigger trg_portal_kabar after insert on public.patient_portal_messages for each row execute function public.portal_kabar_pemicu();
drop trigger if exists trg_portal_kabar on public.patient_portal_feedback;
create trigger trg_portal_kabar after insert on public.patient_portal_feedback for each row execute function public.portal_kabar_pemicu();
drop trigger if exists trg_portal_kabar on public.patient_exercise_logs;
create trigger trg_portal_kabar after insert or update on public.patient_exercise_logs for each row execute function public.portal_kabar_pemicu();

-- Dipanggil portal pasien (src/lib/portalCatat.js) saat portal dibuka, aplikasi dipasang, atau latihan dimulai.
create or replace function public.portal_catat(p_session text, p_jenis text, p_perangkat text default null, p_cara text default null, p_exercise_id text default null) returns void
language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare s record; v_id bigint; v_mulai timestamptz; v_jeda interval := case p_jenis when 'buka' then interval '15 minutes' else interval '10 minutes' end;
begin
  if p_jenis is null or p_jenis not in ('buka', 'pasang', 'mulai') then return; end if;
  select * into s from portal_resolve_session(p_session);
  if s.clinic_id is distinct from 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid then return; end if;
  if p_jenis = 'mulai' and not exists (select 1 from portal_program_items(s.patient_id) where exercise_id = p_exercise_id) then return; end if;
  -- Dua tab atau dua ketukan yang bersamaan tetap satu catatan.
  perform pg_advisory_xact_lock(hashtextextended('portal_catat:' || s.patient_id, 0));
  if exists (select 1 from portal_aktivitas a where a.patient_id = s.patient_id and a.jenis = p_jenis and a.created_at > now() - v_jeda
      and (p_jenis <> 'mulai' or a.exercise_id = p_exercise_id) and (p_jenis <> 'pasang' or a.perangkat is not distinct from p_perangkat))
    or (select count(*) from portal_aktivitas a where a.patient_id = s.patient_id and a.created_at > now() - interval '1 day') >= 100 then return; end if;
  insert into portal_aktivitas (clinic_id, patient_id, jenis, exercise_id, perangkat, cara)
    values (s.clinic_id, s.patient_id, p_jenis, case when p_jenis = 'mulai' then p_exercise_id end,
      case when p_perangkat in ('android', 'ios', 'komputer') then p_perangkat end,
      case when p_cara = any (case p_jenis when 'buka' then array['aplikasi', 'browser'] when 'pasang' then array['acara', 'ikon'] else '{}' end) then p_cara end)
    returning id into v_id;
  if p_jenis <> 'pasang' then
    perform portal_kabar_tandai(s.clinic_id, s.patient_id, 'harian', clinic_local(now(), s.clinic_id)::date::text);
    return;
  end if;
  -- Aplikasi yang sudah lama terpasang juga baru pertama kali terbaca dari ikonnya. Itu bukan pemasangan baru, jadi tidak dikabarkan.
  select updated_at into v_mulai from telegram_group_routes where route = 'portal_aktivitas';
  if p_cara is distinct from 'acara' and exists (select 1 from patient_portal_sessions x where x.session_hash = portal_hash(p_session) and x.created_at < v_mulai) then return; end if;
  perform portal_kabar_tandai(s.clinic_id, s.patient_id, 'pasang', v_id::text);
end
$function$;

-- Isi satu kabar, dibaca saat akan dikirim. null = barisnya sudah tidak ada.
create or replace function public.portal_kabar_isi(p_jenis text, p_sumber text, p_patient uuid, p_clinic uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare v jsonb; v_hari date;
begin
  if p_jenis = 'pesan' then
    select jsonb_build_object('jam', to_char(clinic_local(created_at, p_clinic), 'HH24.MI'), 'pesan', body) into v
      from patient_portal_messages where id = p_sumber::uuid;
  elsif p_jenis = 'keluhan' then
    select jsonb_build_object('jam', to_char(clinic_local(created_at, p_clinic), 'HH24.MI'), 'nyeri', vas, 'ukuran', case when ukuran is not null then ukuran_teks(ukuran) end,
      'keluhan', to_jsonb(tags), 'cerita', nullif(btrim(message), '')) into v from patient_portal_feedback where id = p_sumber::uuid;
  elsif p_jenis = 'pasang' then
    select jsonb_build_object('jam', to_char(clinic_local(created_at, p_clinic), 'HH24.MI'), 'perangkat', perangkat, 'cara', cara) into v
      from portal_aktivitas where id = p_sumber::bigint;
  else
    v_hari := p_sumber::date;
    select jsonb_build_object('tanggal', p_sumber,
      'buka', (select coalesce(jsonb_agg(jsonb_build_object('jam', to_char(clinic_local(a.created_at, p_clinic), 'HH24.MI'), 'cara', a.cara) order by a.created_at), '[]')
        from portal_aktivitas a where a.patient_id = p_patient and a.jenis = 'buka' and clinic_local(a.created_at, p_clinic)::date = v_hari),
      -- jumlah latihan yang dijadwalkan hanya bisa dihitung untuk hari ini
      'total', case when v_hari = current_date then (select count(*) from portal_program_today(p_patient)) end,
      'selesai', (select coalesce(jsonb_agg(jsonb_build_object('nama', e.name, 'detik', l.duration_seconds, 'set', l.sets_done, 'target', l.sets_target,
          'nyeri', l.pain_nrs, 'catatan', nullif(btrim(l.pain_note), '')) order by l.created_at, e.name), '[]')
        from patient_exercise_logs l join plan_exercises e on e.id = l.exercise_id where l.patient_id = p_patient and l.done_on = v_hari and l.is_done),
      'mulai', (select coalesce(jsonb_agg(jsonb_build_object('nama', e.name, 'jam', to_char(clinic_local(m.at, p_clinic), 'HH24.MI')) order by m.at), '[]')
        from (select a.exercise_id, max(a.created_at) at from portal_aktivitas a where a.patient_id = p_patient and a.jenis = 'mulai'
              and clinic_local(a.created_at, p_clinic)::date = v_hari group by 1) m join plan_exercises e on e.id = m.exercise_id
        where not exists (select 1 from patient_exercise_logs l where l.patient_id = p_patient and l.exercise_id = m.exercise_id and l.done_on = v_hari and l.is_done)),
      'pesan', (select count(*) from patient_portal_messages x where x.patient_id = p_patient and x.sender = 'patient' and clinic_local(x.created_at, p_clinic)::date = v_hari),
      'keluhan', (select count(*) from patient_portal_feedback x where x.patient_id = p_patient and clinic_local(x.created_at, p_clinic)::date = v_hari)) into v;
  end if;
  return v;
end
$function$;

-- Mengambil yang belum dikirim. Yang diambil ditahan dulu; bila pengirimannya gagal atau terputus, dicoba lagi 3, 6, 9 menit kemudian dan seterusnya.
create or replace function public.portal_kabar_ambil(p_batas integer default 6) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare v_mulai timestamptz; v jsonb;
begin
  select updated_at into v_mulai from telegram_group_routes where route = 'portal_aktivitas';
  if not found then return '[]'::jsonb; end if;
  with x as (
    select id from portal_kabar where versi > tampil_versi and percobaan < 8 and coba_lagi_at <= now() and diubah_at >= v_mulai
      order by (jenis = 'harian'), diubah_at limit p_batas for update skip locked
  ), y as (
    update portal_kabar k set percobaan = k.percobaan + 1, coba_lagi_at = now() + (k.percobaan + 1) * interval '3 minutes' from x where k.id = x.id returning k.*
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', y.id, 'jenis', y.jenis, 'versi', y.versi, 'chat_id', y.chat_id, 'message_id', y.message_id, 'nama', p.full_name,
      'terapis', (select nullif(btrim(split_part(d.therapist_name, ',', 1)), '') from daily_recaps d where d.patient_id = y.patient_id and nullif(btrim(d.therapist_name), '') is not null
        order by d.recap_date desc, d.created_at desc limit 1),
      'isi', portal_kabar_isi(y.jenis, y.sumber, y.patient_id, y.clinic_id)) order by (y.jenis = 'harian'), y.diubah_at), '[]'::jsonb) into v
    from y join patients p on p.id = y.patient_id;
  return v;
end
$function$;

create or replace function public.portal_kabar_selesai(p_id uuid, p_versi integer, p_chat text default null, p_message bigint default null) returns void
language sql security definer set search_path to 'public' as $function$
  update portal_kabar set tampil_versi = greatest(tampil_versi, p_versi), percobaan = 0, coba_lagi_at = now(),
    chat_id = coalesce(p_chat, chat_id), message_id = coalesce(p_message, message_id) where id = p_id
$function$;

revoke all on function public.portal_kabar_tandai(uuid, uuid, text, text), public.portal_kabar_bangunkan(), public.portal_kabar_pemicu(),
  public.portal_kabar_isi(text, text, uuid, uuid), public.portal_kabar_ambil(integer), public.portal_kabar_selesai(uuid, integer, text, bigint),
  public.portal_catat(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.portal_kabar_ambil(integer), public.portal_kabar_selesai(uuid, integer, text, bigint) to service_role;
grant execute on function public.portal_catat(text, text, text, text, text) to anon;
