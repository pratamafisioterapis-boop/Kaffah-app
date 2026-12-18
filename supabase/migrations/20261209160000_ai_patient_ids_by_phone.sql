-- Cari pasien berdasarkan nomor WhatsApp dengan mengabaikan tanda baca di patients.phone
-- (mis. "0878-1907-2614"). Pencocokan persis lama membuat AI tidak mengenali pasien dan jadwalnya.
-- Dipakai fungsi edge AI WhatsApp; hanya service_role.
create or replace function public.ai_patient_ids_by_phone(p_clinic_id uuid, p_wa_id text)
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.id
  from patients p
  where p.clinic_id = p_clinic_id
    and p.phone is not null
    and length(regexp_replace(coalesce(p_wa_id, ''), '\D', '', 'g')) >= 9
    and right(regexp_replace(p.phone, '\D', '', 'g'), 9) = right(regexp_replace(p_wa_id, '\D', '', 'g'), 9)
  limit 20;
$$;
revoke all on function public.ai_patient_ids_by_phone(uuid, text) from public, anon, authenticated;
grant execute on function public.ai_patient_ids_by_phone(uuid, text) to service_role;
