-- Nomor PEMESAN pada jadwal yang diterapi orang lain (mis. pasien lama mendaftarkan pelatih/temannya lewat
-- "share kontak" WhatsApp). guest_phone tetap nomor tujuan konfirmasi/pengingat (nomor pasien sendiri bila
-- diketahui); booker_phone mencatat siapa yang mendaftarkan, supaya:
--   1. admin melihat "Dipesan oleh" di detail jadwal,
--   2. pemesan tetap bisa mengurus jadwal itu lewat chat (agent WA mencarinya lewat ai_guest_appointment_ids).
-- Diisi oleh wa-ai-reply (create_booking untuk orang lain, attach_contact_phone). Kosong = tidak dicatat.

ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS booker_phone text;
COMMENT ON COLUMN public.appointments.booker_phone IS
  'Nomor WA pemesan bila yang diterapi orang lain (diisi agent WA). guest_phone = nomor tujuan pengingat.';

-- Sama dengan versi yang berjalan, ditambah kecocokan lewat booker_phone.
CREATE OR REPLACE FUNCTION public.ai_guest_appointment_ids(p_clinic_id uuid, p_wa_id text, p_since timestamp with time zone)
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select a.id
  from appointments a
  where a.clinic_id = p_clinic_id
    and (a.guest_phone is not null or a.booker_phone is not null)
    and a.appointment_date >= p_since
    and length(regexp_replace(coalesce(p_wa_id, ''), '\D', '', 'g')) >= 9
    and (
      right(regexp_replace(coalesce(a.guest_phone, ''), '\D', '', 'g'), 9) = right(regexp_replace(p_wa_id, '\D', '', 'g'), 9)
      or right(regexp_replace(coalesce(a.booker_phone, ''), '\D', '', 'g'), 9) = right(regexp_replace(p_wa_id, '\D', '', 'g'), 9)
    )
    and not public.patient_is_inactive(a.patient_id)
  order by a.appointment_date
  limit 20;
$function$;

revoke all on function public.ai_guest_appointment_ids(uuid, text, timestamptz) from public, anon, authenticated;
