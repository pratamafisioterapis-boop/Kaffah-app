-- Fitur portal pasien per klinik. Klinik sport medicine (postop_enabled) tidak memakai booking jadwal mandiri oleh pasien.
create or replace function public.portal_get_features(p_session text)
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $fn$
declare s record; v_post boolean;
begin
  select * into s from public.portal_resolve_session(p_session);
  select coalesce(postop_enabled, false) into v_post from public.clinics where id = s.clinic_id;
  return jsonb_build_object('booking_enabled', not v_post);
end
$fn$;
revoke all on function public.portal_get_features(text) from public;
grant execute on function public.portal_get_features(text) to anon, authenticated;
