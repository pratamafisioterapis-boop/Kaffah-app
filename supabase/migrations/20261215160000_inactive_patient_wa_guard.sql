-- Pasien nonaktif (mis. meninggal) tidak boleh menerima WhatsApp otomatis, tidak bisa dibuatkan jadwal baru,
-- dan tidak dikenali agen WA sebagai pasien pada nomornya.
--
-- 1. Antrian WA (follow_up_queue, feedback_wa_queue): setiap baris yang masuk/kembali ke 'pending' untuk pasien
--    nonaktif langsung dibatalkan, apa pun pengirimnya (cron, fungsi edge, halaman follow-up).
-- 2. Saat pasien dinonaktifkan: antrian WA yang masih menunggu untuknya dibatalkan.
-- 3. Jadwal baru untuk pasien nonaktif ditolak.
-- 4. Fungsi pencarian agen WA hanya mengembalikan pasien aktif; pasien nonaktif dibaca lewat fungsi tersendiri agar
--    agen tidak pernah menyebut namanya.

-- Pesan ke terapis/owner (bukan ke pasien) tetap jalan.
create or replace function public.wa_queue_is_patient_facing(p_type text)
returns boolean
language sql
immutable
as $$
  select coalesce(p_type, '') not like '%therapist%' and coalesce(p_type, '') <> 'daily_report';
$$;

create or replace function public.patient_is_inactive(p_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select p_patient_id is not null
     and exists (select 1 from patients where id = p_patient_id and status is distinct from 'aktif');
$$;

-- 1a. follow_up_queue
create or replace function public.trg_follow_up_queue_skip_inactive()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.status = 'pending'
     and public.wa_queue_is_patient_facing(new.follow_up_type)
     and public.patient_is_inactive(new.patient_id) then
    new.status := 'cancelled';
    new.failed_reason := 'Pasien nonaktif';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_follow_up_queue_skip_inactive on public.follow_up_queue;
create trigger trg_follow_up_queue_skip_inactive
  before insert or update of status, patient_id on public.follow_up_queue
  for each row execute function public.trg_follow_up_queue_skip_inactive();

-- 1b. feedback_wa_queue (kuesioner pasca terapi)
create or replace function public.trg_feedback_wa_queue_skip_inactive()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.status = 'pending' and public.patient_is_inactive(new.patient_id) then
    new.status := 'skipped';
    new.reason := 'pasien nonaktif';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_feedback_wa_queue_skip_inactive on public.feedback_wa_queue;
create trigger trg_feedback_wa_queue_skip_inactive
  before insert or update of status, patient_id on public.feedback_wa_queue
  for each row execute function public.trg_feedback_wa_queue_skip_inactive();

-- 2. Pasien dinonaktifkan -> batalkan antrian WA yang masih menunggu.
create or replace function public.trg_patient_deactivated_cancel_wa()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if new.status is distinct from 'aktif' and old.status is not distinct from 'aktif' then
    update follow_up_queue
       set status = 'cancelled', failed_reason = 'Pasien nonaktif', updated_at = now()
     where patient_id = new.id
       and status = 'pending'
       and public.wa_queue_is_patient_facing(follow_up_type);
    update feedback_wa_queue
       set status = 'skipped', reason = 'pasien nonaktif'
     where patient_id = new.id
       and status = 'pending';
  end if;
  return null;
end;
$$;

drop trigger if exists trg_patient_deactivated_cancel_wa on public.patients;
create trigger trg_patient_deactivated_cancel_wa
  after update of status on public.patients
  for each row execute function public.trg_patient_deactivated_cancel_wa();

-- 3. Jadwal baru untuk pasien nonaktif ditolak (jadwal lama tetap bisa diubah/dibatalkan).
create or replace function public.trg_appointments_block_inactive_patient()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  if coalesce(new.status, '') <> 'cancelled'
     and (tg_op = 'INSERT' or new.patient_id is distinct from old.patient_id)
     and public.patient_is_inactive(new.patient_id) then
    raise exception 'Pasien ini sudah nonaktif, jadi tidak bisa dibuatkan jadwal baru. Aktifkan kembali datanya bila memang perlu.';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_appointments_block_inactive_patient on public.appointments;
create trigger trg_appointments_block_inactive_patient
  before insert or update of patient_id on public.appointments
  for each row execute function public.trg_appointments_block_inactive_patient();

-- 4. Agen WA: hanya pasien aktif.
create or replace function public.ai_patient_ids_by_phone(p_clinic_id uuid, p_wa_id text)
returns setof uuid
language sql
stable security definer
set search_path to 'public'
as $function$
  select p.id
  from patients p
  where p.clinic_id = p_clinic_id
    and p.status = 'aktif'
    and p.phone is not null
    and length(regexp_replace(coalesce(p_wa_id, ''), '\D', '', 'g')) >= 9
    and right(regexp_replace(p.phone, '\D', '', 'g'), 9) = right(regexp_replace(p_wa_id, '\D', '', 'g'), 9)
  limit 20;
$function$;

-- Pasien nonaktif di nomor ini: hanya supaya agen tahu nama yang TIDAK boleh disebut.
create or replace function public.ai_inactive_patients_by_phone(p_clinic_id uuid, p_wa_id text)
returns table(id uuid, full_name text, nickname text)
language sql
stable security definer
set search_path to 'public'
as $function$
  select p.id, p.full_name, p.nickname
  from patients p
  where p.clinic_id = p_clinic_id
    and p.status is distinct from 'aktif'
    and p.phone is not null
    and length(regexp_replace(coalesce(p_wa_id, ''), '\D', '', 'g')) >= 9
    and right(regexp_replace(p.phone, '\D', '', 'g'), 9) = right(regexp_replace(p_wa_id, '\D', '', 'g'), 9)
  limit 20;
$function$;

revoke all on function public.ai_inactive_patients_by_phone(uuid, text) from public, anon, authenticated;
grant execute on function public.ai_inactive_patients_by_phone(uuid, text) to service_role;

create or replace function public.ai_guest_appointment_ids(p_clinic_id uuid, p_wa_id text, p_since timestamp with time zone)
returns setof uuid
language sql
stable security definer
set search_path to 'public'
as $function$
  select a.id
  from appointments a
  where a.clinic_id = p_clinic_id
    and a.guest_phone is not null
    and a.appointment_date >= p_since
    and length(regexp_replace(coalesce(p_wa_id, ''), '\D', '', 'g')) >= 9
    and right(regexp_replace(a.guest_phone, '\D', '', 'g'), 9) = right(regexp_replace(p_wa_id, '\D', '', 'g'), 9)
    and not public.patient_is_inactive(a.patient_id)
  order by a.appointment_date
  limit 20;
$function$;

create or replace function public.family_lookup_by_sender(p_clinic_id uuid, p_wa_id text)
returns table(group_id uuid, group_name text, sender_member_id uuid, member_id uuid, patient_id uuid, full_name text, phone text, is_sender boolean, relation_to_sender text, aliases text[])
language sql
stable
set search_path to 'public'
as $function$
  WITH senders AS (
    SELECT fm.id AS member_id, fm.group_id
    FROM public.family_members fm
    JOIN public.patients p ON p.id = fm.patient_id
    WHERE fm.clinic_id = p_clinic_id
      AND p.status = 'aktif'
      AND public.normalize_wa_phone(p.phone) = p_wa_id
  )
  SELECT
    g.id, g.name, s.member_id, m.id, m.patient_id, p.full_name, p.phone,
    (m.id = s.member_id),
    (
      SELECT CASE
        WHEN r.relation = 'orang_tua' AND r.from_member_id = m.id THEN 'orang_tua'
        WHEN r.relation = 'orang_tua' THEN 'anak'
        ELSE r.relation
      END
      FROM public.family_relations r
      WHERE r.group_id = g.id
        AND ((r.from_member_id = m.id AND r.to_member_id = s.member_id)
          OR (r.to_member_id = m.id AND r.from_member_id = s.member_id))
      LIMIT 1
    ),
    coalesce((
      SELECT array_agg(DISTINCT a.alias_norm)
      FROM public.family_aliases a
      WHERE a.group_id = g.id
        AND a.target_member_id = m.id
        AND (a.speaker_member_id IS NULL OR a.speaker_member_id = s.member_id)
    ), '{}')
  FROM senders s
  JOIN public.family_groups g ON g.id = s.group_id
  JOIN public.family_members m ON m.group_id = g.id
  JOIN public.patients p ON p.id = m.patient_id
  WHERE p.status = 'aktif'
$function$;

-- 5. Antrian yang masih menunggu untuk pasien yang sudah nonaktif.
update public.follow_up_queue q
   set status = 'cancelled', failed_reason = 'Pasien nonaktif', updated_at = now()
 where q.status = 'pending'
   and public.wa_queue_is_patient_facing(q.follow_up_type)
   and public.patient_is_inactive(q.patient_id);

update public.feedback_wa_queue q
   set status = 'skipped', reason = 'pasien nonaktif'
 where q.status = 'pending'
   and public.patient_is_inactive(q.patient_id);
