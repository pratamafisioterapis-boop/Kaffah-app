-- Sesi yang tindakannya hanya dry needling (khusus Kaffah): di luar paket, harga dan jasa terapis sendiri.
-- Dikenali dari Plan SOAP: manual therapy hanya "Dry needling" dan tanpa modalitas (epa kosong). Latihan tidak mengubahnya.
-- Tipe pasiennya menjadi DRY NEEDLING, sehingga harga (clinic_service_prices) dan jasa (service_rates) mengikuti tipe itu
-- dan bisa diubah owner di Pengaturan. Klinik tanpa tipe DRY NEEDLING tidak terpengaruh.
-- Mematikan: update operational_options set is_active = false where category = 'patient_type' and label = 'DRY NEEDLING';

-- ── Tipe, harga, dan jasa ──
insert into public.operational_options (clinic_id, category, label, is_active)
select 'bfdc3fd8-a052-4753-a5b7-229930b3237a', 'patient_type', 'DRY NEEDLING', true
where exists (select 1 from public.clinics where id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a')
  and not exists (select 1 from public.operational_options where clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a' and category = 'patient_type' and label = 'DRY NEEDLING');

insert into public.clinic_service_prices (clinic_id, patient_type_id, price)
select o.clinic_id, o.id, 80000 from public.operational_options o
where o.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a' and o.category = 'patient_type' and o.label = 'DRY NEEDLING'
on conflict (clinic_id, patient_type_id) do nothing;

insert into public.service_rates (clinic_id, service_name, rate, patient_type_ids)
select o.clinic_id, o.label, 15000, array[o.id] from public.operational_options o
where o.clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a' and o.category = 'patient_type' and o.label = 'DRY NEEDLING'
  and not exists (select 1 from public.service_rates r where r.clinic_id = o.clinic_id and r.therapist_id is null and o.id = any (r.patient_type_ids));

-- ── Pengenal ──
create or replace function public.soap_first_hanya_dry_needling(p_plan jsonb)
returns boolean
language sql
immutable
set search_path to 'public'
as $function$
  select coalesce(
    case when jsonb_typeof(p_plan -> 'manual') = 'array' then
      jsonb_array_length(p_plan -> 'manual') > 0
      and not exists (select 1 from jsonb_array_elements_text(p_plan -> 'manual') v where lower(btrim(v)) <> 'dry needling')
    end
    and case when jsonb_typeof(p_plan -> 'epa') = 'array' then jsonb_array_length(p_plan -> 'epa') = 0
      else coalesce(jsonb_typeof(p_plan -> 'epa'), 'null') = 'null' end, false)
$function$;

-- Tipe pasien akhir. Dry needling saja hanya berlaku untuk sesi tunggal di klinik: bukan sesi atau pembelian paket,
-- homecare, Free, Konsultasi, Xtratime, atau kunjungan yang sudah dibayar di muka.
-- p_dry: diisi bila Plan yang dinilai bukan yang tersimpan (revisi SOAP).
create or replace function public.soap_first_type_label(d public.daily_recaps, p_is_homecare boolean, p_hc_time text, p_package_label text, p_dry boolean default null)
returns text
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  v_label text := soap_first_derive_label(d.clinic_id, d.special_type, p_is_homecare, p_hc_time, d.xtratime, d.diagnosis);
  v_pkg text := lower(btrim(coalesce(p_package_label, '')));
begin
  if v_label is null or coalesce(p_is_homecare, false) or d.special_type is not null or coalesce(d.xtratime, false)
     or d.prepaid_at is not null or d.package_tracking_id is not null then
    return v_label;
  end if;
  if not exists (select 1 from operational_options o
    where o.clinic_id = d.clinic_id and o.category = 'patient_type' and o.label = 'DRY NEEDLING' and coalesce(o.is_active, true)) then
    return v_label;
  end if;
  if v_pkg not in ('', 'reguler') and exists (select 1 from operational_options o
    where o.clinic_id = d.clinic_id and o.category = 'tipe_paket' and lower(btrim(o.label)) = v_pkg and coalesce(o.session_count, 0) > 1) then
    return v_label;
  end if;
  if coalesce(p_dry, (select bool_and(soap_first_hanya_dry_needling(m.plan_data)) from medical_records m where m.daily_recap_id = d.id), false) then
    return 'DRY NEEDLING';
  end if;
  return v_label;
end;
$function$;

revoke all on function public.soap_first_hanya_dry_needling(jsonb),
  public.soap_first_type_label(public.daily_recaps, boolean, text, text, boolean) from public, anon, authenticated;
grant execute on function public.soap_first_hanya_dry_needling(jsonb),
  public.soap_first_type_label(public.daily_recaps, boolean, text, text, boolean) to service_role;

-- ── Dipakai saat menyimpan rekap, menghitung nominal, dan revisi SOAP ──
do $do$
declare
  v text := pg_get_functiondef('public.trg_ab_soap_first_prepare()'::regprocedure);
  a constant text := 'soap_first_derive_label(NEW.clinic_id, NEW.special_type, v_is_hc, v_hc_time, NEW.xtratime, NEW.diagnosis)';
begin
  if position('soap_first_type_label(' in v) > 0 then return; end if;
  if position(a in v) = 0 then raise exception 'trg_ab_soap_first_prepare berubah: penentuan tipe pasien tidak ditemukan'; end if;
  execute replace(v, a, 'soap_first_type_label(NEW, v_is_hc, v_hc_time, NEW.package_type)');
end
$do$;

do $do$
declare
  v text := pg_get_functiondef('public.soap_first_compute(public.daily_recaps, numeric, text)'::regprocedure);
  a constant text := 'soap_first_derive_label(d.clinic_id, d.special_type, v_hc, v_hc_time, d.xtratime, d.diagnosis)';
  b constant text := '''type_id'', v_type_id,';
  c constant text := 'COALESCE(v_label IN (''NORMAL'', ''DUA KELUHAN''), false)';
begin
  if position('soap_first_type_label(' in v) > 0 then return; end if;
  if position(a in v) = 0 or position(b in v) = 0 or position(c in v) = 0 then
    raise exception 'soap_first_compute berubah: bagian yang diganti tidak ditemukan';
  end if;
  v := replace(v, a, 'soap_first_type_label(d, v_hc, v_hc_time, p_package_label)');
  -- dry_needling_only: SOAP-nya hanya dry needling, juga saat admin masih memilih paket (untuk pengingat di form).
  v := replace(v, b, b || '
    ''dry_needling_only'', COALESCE(soap_first_type_label(d, v_hc, v_hc_time, NULL) = ''DRY NEEDLING'', false),');
  execute replace(v, c, 'COALESCE(v_label IN (''NORMAL'', ''DUA KELUHAN'', ''DRY NEEDLING''), false)');
end
$do$;

do $do$
declare
  v text := pg_get_functiondef('public.soap_first_revise_soap_lengkap(uuid, jsonb, text)'::regprocedure);
  a constant text := 'soap_first_derive_label(d.clinic_id, d.special_type, v_hc, v_hc_time, d.xtratime, to_jsonb(v_dx_lama))';
  b constant text := 'soap_first_derive_label(d.clinic_id, d.special_type, v_hc, v_hc_time, d.xtratime, to_jsonb(v_dx_baru))';
begin
  if position('soap_first_type_label(' in v) > 0 then return; end if;
  if position(a in v) = 0 or position(b in v) = 0 then raise exception 'soap_first_revise_soap_lengkap berubah: tipe layanan tidak ditemukan'; end if;
  v := replace(v, a, 'soap_first_type_label(d, v_hc, v_hc_time, d.package_type, soap_first_hanya_dry_needling(m.plan_data))');
  execute replace(v, b, 'soap_first_type_label(jsonb_populate_record(d, jsonb_build_object(''diagnosis'', to_jsonb(v_dx_baru))), v_hc, v_hc_time, d.package_type, soap_first_hanya_dry_needling(n.plan_data))');
end
$do$;
