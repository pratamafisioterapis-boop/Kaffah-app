-- Bot penjawab pesan portal pasien (docs/BOT_PORTAL.md). Hanya klinik Kaffah.
-- Pesan pasien masuk antrean, Edge Function portal-bot menyiapkan jawaban, dan pada mode 'tombol' tidak satu pun terkirim ke portal
-- sebelum owner menekan Kirim di Telegram. Tidak satu pun bagian ini boleh menggagalkan kiriman pasien atau balasan staf.

-- Pesan yang ditulis bot diberi tanda di portal dan di kotak masuk staf.
alter table public.patient_portal_messages add column if not exists otomatis boolean not null default false;

create table if not exists public.portal_bot_setelan (
  clinic_id uuid primary key references public.clinics(id) on delete cascade,
  mode text not null default 'tombol' check (mode in ('tombol', 'otomatis', 'mati')),
  updated_at timestamptz not null default now()
);
insert into public.portal_bot_setelan (clinic_id) select id from public.clinics where id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a' on conflict do nothing;

create table if not exists public.portal_bot_jawaban (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  message_id uuid references public.patient_portal_messages(id) on delete cascade, -- pesan pasien terakhir yang dijawab
  status text not null default 'antre' check (status in ('antre', 'draf', 'terkirim', 'dibalas', 'lewati', 'ganti', 'diam')),
  golongan text check (golongan in ('gawat', 'jiwa', 'mendesak', 'terapis', 'jadwal', 'admin')),
  alasan text,
  jawaban text check (char_length(jawaban) between 1 and 2000),
  sumber text[] not null default '{}',
  tulisan_owner boolean not null default false,
  koreksi boolean not null default false,
  siap_at timestamptz not null default now(),  -- antre: kapan boleh diolah
  percobaan integer not null default 0,
  diteruskan_at timestamptz,                   -- perlu dijawab orang
  dikabari_at timestamptz,                     -- terapis atau admin sudah diberi tahu
  terkirim_at timestamptz,
  dibalas_at timestamptz,                      -- dijawab orang
  diingatkan_at timestamptz,
  kirim_oleh text check (kirim_oleh in ('bot', 'owner')),
  versi integer not null default 0,            -- naik setiap kartunya perlu ditulis ulang
  tampil_versi integer not null default 0,
  kartu_at timestamptz not null default now(),
  kartu_percobaan integer not null default 0,
  chat_id text,
  chat_message_id bigint,
  tanya_message_id bigint,
  created_at timestamptz not null default now()
);
create unique index if not exists portal_bot_antre_uidx on public.portal_bot_jawaban (patient_id) where status = 'antre';
create index if not exists portal_bot_pasien_idx on public.portal_bot_jawaban (patient_id, created_at desc);
create index if not exists portal_bot_klinik_idx on public.portal_bot_jawaban (clinic_id, created_at desc);
create index if not exists portal_bot_pesan_idx on public.portal_bot_jawaban (message_id);
create index if not exists portal_bot_kartu_idx on public.portal_bot_jawaban (kartu_at) where versi > tampil_versi;

alter table public.portal_bot_setelan enable row level security;
alter table public.portal_bot_jawaban enable row level security;
revoke all on public.portal_bot_setelan, public.portal_bot_jawaban from public, anon, authenticated;
grant select, insert, update, delete on public.portal_bot_setelan, public.portal_bot_jawaban to service_role;

-- Membangunkan portal-bot setelah transaksi selesai (pg_net). p_tunggu: beri waktu pasien menyelesaikan kalimatnya.
create or replace function public.portal_bot_bangunkan(p_tunggu integer default 0) returns void
language plpgsql security definer set search_path to 'public' as $function$
begin
  perform net.http_post(
    url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/portal-bot',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-internal-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'telegram_internal_secret' limit 1)),
    body := jsonb_build_object('action', 'tick', 'tunggu', p_tunggu),
    timeout_milliseconds := 120000);
end
$function$;

create or replace function public.portal_bot_pemicu() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
declare v_ada integer;
begin
  if new.clinic_id is distinct from 'bfdc3fd8-a052-4753-a5b7-229930b3237a'::uuid then return null; end if;
  begin
    if new.sender = 'patient' then
      if not exists (select 1 from portal_bot_setelan where clinic_id = new.clinic_id and mode <> 'mati') then return null; end if;
      -- Pesan beruntun digabung: antrean pasien ini hanya satu dan waktunya mundur setiap ada pesan baru.
      insert into portal_bot_jawaban (clinic_id, patient_id, message_id, siap_at) values (new.clinic_id, new.patient_id, new.id, now() + interval '25 seconds')
        on conflict (patient_id) where status = 'antre' do update set message_id = excluded.message_id, siap_at = excluded.siap_at, percobaan = 0;
      perform portal_bot_bangunkan(26);
    elsif not new.otomatis then
      -- Orang sudah membalas: draf yang belum dikirim ditutup, dan yang diteruskan dianggap terjawab.
      delete from portal_bot_jawaban where patient_id = new.patient_id and status = 'antre';
      update portal_bot_jawaban set status = case when status = 'draf' then 'dibalas' else status end, dibalas_at = now(), versi = versi + 1, kartu_at = now(), kartu_percobaan = 0
        where patient_id = new.patient_id and dibalas_at is null and (status = 'draf' or (status = 'terkirim' and diteruskan_at is not null));
      get diagnostics v_ada = row_count;
      if v_ada > 0 then perform portal_bot_bangunkan(); end if;
    end if;
  exception when others then
    raise warning 'portal_bot_pemicu: %', sqlerrm;
  end;
  return null;
end
$function$;
drop trigger if exists trg_portal_bot on public.patient_portal_messages;
create trigger trg_portal_bot after insert on public.patient_portal_messages for each row execute function public.portal_bot_pemicu();

-- Antrean yang siap diolah. Yang diambil ditahan 3 menit; bila gagal atau terputus, dicoba lagi.
create or replace function public.portal_bot_ambil(p_batas integer default 4) returns jsonb
language sql security definer set search_path to 'public' as $function$
  with x as (select id from portal_bot_jawaban where status = 'antre' and siap_at <= now() and percobaan < 6 order by siap_at limit p_batas for update skip locked),
  y as (update portal_bot_jawaban b set percobaan = b.percobaan + 1, siap_at = now() + interval '3 minutes' from x where b.id = x.id returning b.id, b.message_id, b.percobaan)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'message_id', message_id, 'percobaan', percobaan)), '[]'::jsonb) from y
$function$;

-- Terapis yang menangani: yang tercatat di kunjungan terakhir (sama dengan tujuan notifikasi pesan portal).
create or replace function public.portal_bot_terapis(p_patient uuid, out nama text, out user_id uuid)
language sql stable security definer set search_path to 'public' as $function$
  select nullif(btrim(split_part(coalesce(nullif(d.therapist_name, ''), f.name, ''), ',', 1)), ''), f.user_id
    from daily_recaps d left join physiotherapists f on f.id = d.therapist_id
    where d.patient_id = p_patient and (nullif(btrim(d.therapist_name), '') is not null or d.therapist_id is not null) order by d.recap_date desc, d.created_at desc limit 1
$function$;

-- Bahan satu jawaban: pesan yang belum dibalas, percakapan sebelumnya, dan data yang memang tampil di portal pasien itu
-- (dibaca tinjau_sebagai_pasien lewat fungsi portal yang sama, lalu digulung balik).
create or replace function public.portal_bot_bahan(p_id uuid, p_data boolean default true) returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare b portal_bot_jawaban; v_batas timestamptz; v jsonb;
begin
  select * into b from portal_bot_jawaban where id = p_id;
  if not found then return null; end if;
  select coalesce(max(created_at), '-infinity') into v_batas from patient_portal_messages where patient_id = b.patient_id and sender = 'therapist';
  v_batas := greatest(v_batas, now() - interval '48 hours');
  select jsonb_build_object(
    'panggilan', coalesce(nullif(btrim(p.nickname), ''), p.full_name), 'terapis', (select nama from portal_bot_terapis(b.patient_id)),
    'mode', (select mode from portal_bot_setelan where clinic_id = b.clinic_id),
    'kini', to_char(clinic_local(now(), b.clinic_id), 'YYYY-MM-DD HH24.MI'),
    'pesan', (select coalesce(jsonb_agg(body order by created_at), '[]'::jsonb) from (select body, created_at from patient_portal_messages
      where patient_id = b.patient_id and sender = 'patient' and created_at > v_batas order by created_at desc limit 10) x),
    'riwayat', (select coalesce(jsonb_agg(jsonb_build_object('siapa', case when sender = 'patient' then 'pasien' when otomatis then 'bot' else 'klinik' end, 'teks', body) order by created_at), '[]'::jsonb)
      from (select * from patient_portal_messages where patient_id = b.patient_id and created_at <= v_batas and created_at > now() - interval '30 days' order by created_at desc limit 8) y),
    'genting_terbuka', exists (select 1 from portal_bot_jawaban j where j.patient_id = b.patient_id and j.golongan in ('gawat', 'jiwa', 'mendesak') and j.dibalas_at is null
      and j.status in ('draf', 'terkirim') and j.created_at > now() - interval '24 hours'),
    'kebanyakan', (select count(*) from portal_bot_jawaban j where j.patient_id = b.patient_id and j.created_at > now() - interval '1 day') > 12
      or (select count(*) from portal_bot_jawaban j where j.clinic_id = b.clinic_id and j.created_at > now() - interval '1 hour') > 60)
    into v from patients p where p.id = b.patient_id;
  if p_data then v := v || jsonb_build_object('data', tinjau_sebagai_pasien(b.patient_id, b.clinic_id, 'portal', '{}'::jsonb) - 'messages' - 'feedback'); end if;
  return v;
end
$function$;

-- Menyimpan putusan bot. false = basi: ada pesan baru, atau orang sudah membalas lebih dulu.
create or replace function public.portal_bot_simpan(p_id uuid, p_message uuid, p_diam boolean, p_golongan text, p_alasan text, p_jawaban text, p_sumber text[]) returns boolean
language plpgsql security definer set search_path to 'public' as $function$
declare b portal_bot_jawaban;
begin
  select * into b from portal_bot_jawaban where id = p_id and status = 'antre' and message_id = p_message for update;
  if not found then return false; end if;
  if p_diam then update portal_bot_jawaban set status = 'diam', alasan = p_alasan where id = p_id; return false; end if;
  -- Draf lama untuk pasien ini sudah tercakup di draf baru.
  update portal_bot_jawaban set status = 'ganti', versi = versi + 1, kartu_at = now(), kartu_percobaan = 0 where patient_id = b.patient_id and status = 'draf' and not tulisan_owner;
  update portal_bot_jawaban set status = 'draf', golongan = p_golongan, alasan = left(p_alasan, 200), jawaban = left(p_jawaban, 2000), sumber = coalesce(p_sumber, '{}'),
    diteruskan_at = case when p_golongan is not null then now() end, versi = versi + 1, kartu_at = now() where id = p_id;
  return true;
end
$function$;

-- Satu-satunya jalan jawaban bot masuk ke portal. Hasil: terkirim, sudah, dibalas, berubah, atau tidak_ada.
create or replace function public.portal_bot_kirim(p_id uuid, p_versi integer, p_oleh text) returns text
language plpgsql security definer set search_path to 'public' as $function$
declare b portal_bot_jawaban;
begin
  select * into b from portal_bot_jawaban where id = p_id for update;
  if not found then return 'tidak_ada'; end if;
  if b.status = 'terkirim' then return 'sudah'; end if;
  if b.status = 'dibalas' then return 'dibalas'; end if;
  if b.status <> 'draf' or b.jawaban is null or (p_versi is not null and p_versi <> b.versi) then return 'berubah'; end if;
  if p_oleh = 'bot' and not exists (select 1 from portal_bot_setelan where clinic_id = b.clinic_id and mode = 'otomatis') then return 'berubah'; end if;
  -- Ditandai terkirim dulu, supaya pemicu balasan staf tidak menganggap draf ini belum dikirim.
  update portal_bot_jawaban set status = 'terkirim', terkirim_at = now(), kirim_oleh = p_oleh, versi = versi + 1, kartu_at = now(), kartu_percobaan = 0,
    dibalas_at = case when tulisan_owner then now() end where id = p_id;
  -- Kalimat yang ditulis owner sendiri tampil sebagai balasan orang.
  insert into patient_portal_messages (clinic_id, patient_id, sender, body, otomatis) values (b.clinic_id, b.patient_id, 'therapist', b.jawaban, not b.tulisan_owner);
  return 'terkirim';
end
$function$;

-- Kalimat pengganti dari owner. Draf: diganti di tempat. Sudah terkirim: menjadi draf koreksi baru. Mengembalikan id drafnya.
create or replace function public.portal_bot_ubah(p_id uuid, p_teks text) returns uuid
language plpgsql security definer set search_path to 'public' as $function$
declare b portal_bot_jawaban; v uuid; t text := left(btrim(p_teks), 2000);
begin
  select * into b from portal_bot_jawaban where id = p_id for update;
  if not found or char_length(t) < 1 then return null; end if;
  if b.status = 'draf' then
    -- Kartunya dikirim baru di bawah balasan owner; yang lama ditutup.
    update portal_bot_jawaban set status = 'ganti', versi = versi + 1, kartu_at = now(), kartu_percobaan = 0, tanya_message_id = null where id = p_id;
  elsif b.status not in ('terkirim', 'dibalas', 'lewati') then return null;
  end if;
  insert into portal_bot_jawaban (clinic_id, patient_id, message_id, status, golongan, alasan, jawaban, tulisan_owner, koreksi, diteruskan_at, dikabari_at, versi, kartu_at)
    values (b.clinic_id, b.patient_id, b.message_id, 'draf', b.golongan, b.alasan, t, true, b.status in ('terkirim', 'dibalas') and b.diteruskan_at is null, b.diteruskan_at, b.dikabari_at, 1, now() + interval '1 minute') returning id into v; -- kartunya langsung dikirim portal-bot; cron hanya cadangan
  return v;
end
$function$;

create or replace function public.portal_bot_teruskan(p_id uuid, p_versi integer, p_kalimat text) returns text
language plpgsql security definer set search_path to 'public' as $function$
begin
  update portal_bot_jawaban set diteruskan_at = now(), golongan = 'terapis', alasan = 'diteruskan Bapak', jawaban = p_kalimat, tulisan_owner = false, sumber = '{}', versi = versi + 1, kartu_at = now(), kartu_percobaan = 0
    where id = p_id and status = 'draf' and versi = p_versi and diteruskan_at is null;
  return case when found then 'diteruskan' else 'berubah' end;
end
$function$;

create or replace function public.portal_bot_lewati(p_id uuid, p_versi integer) returns text
language plpgsql security definer set search_path to 'public' as $function$
begin
  update portal_bot_jawaban set status = 'lewati', versi = versi + 1, kartu_at = now(), kartu_percobaan = 0 where id = p_id and status = 'draf' and versi = p_versi;
  return case when found then 'dilewati' else 'berubah' end;
end
$function$;

-- Yang perlu dijawab orang dikabarkan ke terapisnya di aplikasi; soal jadwal dan biaya ke admin. Tidak menunggu tombol owner, karena
-- tidak ada yang sampai ke pasien. Malam (21.00 sampai 07.00) hanya yang mendesak; sisanya menunggu pagi.
create or replace function public.portal_bot_kabari() returns integer
language plpgsql security definer set search_path to 'public' as $function$
declare b record; v_user uuid; v_n integer := 0; v_nama text; v_isi text;
begin
  for b in
    select j.*, coalesce(nullif(btrim(p.nickname), ''), p.full_name) as panggilan, m.body from portal_bot_jawaban j join patients p on p.id = j.patient_id left join patient_portal_messages m on m.id = j.message_id
      where j.diteruskan_at is not null and j.dikabari_at is null and j.dibalas_at is null and j.status in ('draf', 'terkirim')
        and (j.golongan in ('gawat', 'jiwa', 'mendesak') or extract(hour from clinic_local(now(), j.clinic_id)) between 7 and 20) for update of j skip locked
  loop
    update portal_bot_jawaban set dikabari_at = now() where id = b.id;
    v_nama := case when b.golongan in ('gawat', 'jiwa', 'mendesak') then '🔴 Mendesak, pesan portal ' else 'Perlu dijawab, pesan portal ' end || b.panggilan;
    v_isi := left(coalesce(b.body, 'Buka kotak masuk portal'), 200);
    if b.golongan in ('jadwal', 'admin') then
      for v_user in select u.id from users u where u.clinic_id = b.clinic_id and u.role = 'admin' loop perform soap_first_notify(v_user, v_nama, v_isi, '/admin/clinara-pasien'); end loop;
    else
      select t.user_id into v_user from portal_bot_terapis(b.patient_id) t;
      perform soap_first_notify(v_user, v_nama, v_isi, '/therapist/clinara-pasien');
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end
$function$;

-- Pengingat satu kali: 3 jam belum dijawab, hanya jam 09.00 sampai 21.00 dan paling lama sehari.
create or replace function public.portal_bot_ingatkan() returns jsonb
language sql security definer set search_path to 'public' as $function$
  with x as (update portal_bot_jawaban j set diingatkan_at = now()
    where j.diingatkan_at is null and j.dibalas_at is null and (j.status = 'draf' or (j.status = 'terkirim' and j.diteruskan_at is not null)) and j.chat_message_id is not null
      and j.created_at < now() - interval '3 hours' and j.created_at > now() - interval '24 hours' and extract(hour from clinic_local(now(), j.clinic_id)) between 9 and 20 returning j.*)
  select coalesce(jsonb_agg(jsonb_build_object('chat_id', x.chat_id, 'message_id', x.chat_message_id, 'terkirim', x.status = 'terkirim',
    'panggilan', coalesce(nullif(btrim(p.nickname), ''), p.full_name), 'golongan', x.golongan, 'terapis', (select nama from portal_bot_terapis(x.patient_id)))), '[]'::jsonb)
  from x join patients p on p.id = x.patient_id
$function$;

create or replace function public.portal_bot_kartu(p_id uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $function$
  select jsonb_build_object('id', b.id, 'versi', b.versi, 'status', b.status, 'golongan', b.golongan, 'alasan', b.alasan, 'diteruskan', b.diteruskan_at is not null, 'dikabari', b.dikabari_at is not null, 'tulisan_owner', b.tulisan_owner,
    'koreksi', b.koreksi, 'otomatis', b.kirim_oleh = 'bot', 'jawaban', b.jawaban, 'sumber', to_jsonb(b.sumber), 'nama', p.full_name, 'panggilan', coalesce(nullif(btrim(p.nickname), ''), p.full_name),
    'terapis', (select nama from portal_bot_terapis(b.patient_id)), 'pesan', m.body,
    'jumlah', (select count(*) from patient_portal_messages x where x.patient_id = b.patient_id and x.sender = 'patient' and x.created_at <= m.created_at and x.created_at > m.created_at - interval '48 hours'
      and x.created_at > coalesce((select max(y.created_at) from patient_portal_messages y where y.patient_id = b.patient_id and y.sender = 'therapist' and y.created_at < m.created_at), '-infinity')),
    'jam', to_char(clinic_local(b.created_at, b.clinic_id), 'HH24.MI'), 'terkirim', to_char(clinic_local(b.terkirim_at, b.clinic_id), 'HH24.MI'), 'dibalas', to_char(clinic_local(b.dibalas_at, b.clinic_id), 'HH24.MI'),
    'chat_id', b.chat_id, 'message_id', b.chat_message_id, 'kabar_chat', k.chat_id, 'kabar_message', k.message_id)
  from portal_bot_jawaban b join patients p on p.id = b.patient_id left join patient_portal_messages m on m.id = b.message_id
  left join portal_kabar k on k.patient_id = b.patient_id and k.jenis = 'pesan' and k.sumber = b.message_id::text
  where b.id = p_id
$function$;

-- Kartu yang belum dikirim atau perlu ditulis ulang. Ditahan sebentar supaya dua panggilan bersamaan tidak membuat dua kartu.
create or replace function public.portal_bot_kartu_ambil(p_batas integer default 8) returns jsonb
language sql security definer set search_path to 'public' as $function$
  with x as (select id from portal_bot_jawaban where versi > tampil_versi and kartu_percobaan < 8 and kartu_at <= now() order by kartu_at limit p_batas for update skip locked),
  y as (update portal_bot_jawaban b set kartu_percobaan = b.kartu_percobaan + 1, kartu_at = now() + (b.kartu_percobaan + 1) * interval '1 minute' from x where b.id = x.id returning b.id, b.created_at)
  select coalesce(jsonb_agg(portal_bot_kartu(id) order by created_at), '[]'::jsonb) from y
$function$;

create or replace function public.portal_bot_kartu_selesai(p_id uuid, p_versi integer, p_chat text default null, p_message bigint default null) returns void
language sql security definer set search_path to 'public' as $function$
  update portal_bot_jawaban set tampil_versi = greatest(tampil_versi, p_versi), kartu_percobaan = 0, kartu_at = now(), chat_id = coalesce(p_chat, chat_id), chat_message_id = coalesce(p_message, chat_message_id) where id = p_id
$function$;

-- Daftar pesan untuk portal pasien, kini dengan tanda jawaban otomatis.
create or replace function public.portal_list_messages(p_session text) returns jsonb
language plpgsql security definer set search_path to 'public', 'extensions' as $function$
declare s record;
begin
  select * into s from public.portal_resolve_session(p_session);
  update public.patient_portal_messages set read_at = now()
    where patient_id = s.patient_id and sender = 'therapist' and read_at is null;
  return coalesce((select jsonb_agg(jsonb_build_object('sender', sender, 'body', body, 'at', created_at, 'otomatis', otomatis)
                                    order by created_at)
    from (select * from public.patient_portal_messages where patient_id = s.patient_id
          order by created_at desc limit 200) m), '[]'::jsonb);
end
$function$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'portal\_bot\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- Cadangan tiap menit. Tidak memanggil apa pun bila tidak ada yang menunggu.
select cron.schedule('portal-bot-tick', '* * * * *', $$
  select public.portal_bot_bangunkan() where exists (
    select 1 from public.portal_bot_jawaban b where b.created_at > now() - interval '48 hours' and (
      (b.status = 'antre' and b.siap_at <= now() and b.percobaan < 6)
      or (b.versi > b.tampil_versi and b.kartu_percobaan < 8 and b.kartu_at <= now())
      or (b.diteruskan_at is not null and b.dikabari_at is null and b.dibalas_at is null and b.status in ('draf', 'terkirim')
          and extract(hour from public.clinic_local(now(), b.clinic_id)) between 7 and 20)
      or (b.diingatkan_at is null and b.dibalas_at is null and (b.status = 'draf' or (b.status = 'terkirim' and b.diteruskan_at is not null)) and b.chat_message_id is not null
          and b.created_at < now() - interval '3 hours' and b.created_at > now() - interval '24 hours' and extract(hour from public.clinic_local(now(), b.clinic_id)) between 9 and 20)));
$$);
