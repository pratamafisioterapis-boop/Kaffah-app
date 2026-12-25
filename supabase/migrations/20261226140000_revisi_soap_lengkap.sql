-- Revisi SOAP yang terkunci menyimpan semua isian, bukan hanya teks S/O/A/P: plan_data (tindakan, latihan,
-- target, catatan pasien), edukasi, lokasi nyeri, bagian tubuh, lab dan radiologi, serta diagnosa di rekap.
-- Portal pasien, PDF, dan sesi berikutnya membaca kolom-kolom itu.
-- Invoice tidak pernah diubah di sini. Perubahan yang berpengaruh ke tagihan dicatat di billing_note dan
-- diberitahukan ke admin dan owner. Fungsi lama (soap_first_revise_soap) dibiarkan untuk aplikasi yang belum dimuat ulang.
alter table public.soap_revisions add column if not exists billing_note text;

create or replace function public.soap_first_revise_soap_lengkap(p_record_id uuid, p_isi jsonb, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_role text := get_my_role();
  v_clinic uuid := get_my_clinic_id();
  v_user uuid := auth.uid();
  v_name text;
  m medical_records;
  n medical_records;
  d daily_recaps;
  v_old jsonb;
  v_new jsonb;
  k text;
  v_dx_lama text[];
  v_dx_baru text[];
  v_dx_ubah boolean := false;
  v_hc boolean;
  v_hc_time text;
  v_tipe_lama text;
  v_tipe_baru text;
  v_neb_lama text;
  v_neb_baru text;
  v_catatan text[] := '{}';
  v_billing text;
  v_pasien text;
  adm record;
begin
  if v_role is null or v_role not in ('owner', 'super_admin', 'therapist') then
    raise exception 'Hanya terapis atau owner yang dapat merevisi SOAP.';
  end if;
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Alasan revisi wajib diisi (minimal 5 karakter).';
  end if;
  if jsonb_typeof(p_isi) is distinct from 'object' then
    raise exception 'Isi revisi tidak terbaca.';
  end if;
  select * into m from medical_records where id = p_record_id and clinic_id = v_clinic for update;
  if not found then
    raise exception 'SOAP tidak ditemukan.';
  end if;
  if v_role = 'therapist' and m.created_by is distinct from v_user then
    raise exception 'Anda hanya dapat merevisi SOAP milik Anda sendiri.';
  end if;

  n := m;
  if p_isi ? 'subjective' then n.subjective := p_isi ->> 'subjective'; end if;
  if p_isi ? 'objective' then n.objective := p_isi ->> 'objective'; end if;
  if p_isi ? 'assessment' then n.assessment := p_isi ->> 'assessment'; end if;
  if p_isi ? 'plan' then n.plan := p_isi ->> 'plan'; end if;
  if p_isi ? 'education' then n.education := p_isi ->> 'education'; end if;
  if p_isi ? 'plan_data' then n.plan_data := nullif(p_isi -> 'plan_data', 'null'::jsonb); end if;
  if p_isi ? 'pain_map' then n.pain_map := nullif(p_isi -> 'pain_map', 'null'::jsonb); end if;
  if p_isi ? 'diagnosis_region' then n.diagnosis_region := nullif(p_isi -> 'diagnosis_region', 'null'::jsonb); end if;
  if p_isi ? 'lab_radiology_data' then n.lab_radiology_data := nullif(p_isi -> 'lab_radiology_data', 'null'::jsonb); end if;
  foreach k in array array[n.subjective, n.objective, n.assessment, n.plan] loop
    if nullif(btrim(coalesce(k, '')), '') is null then
      raise exception 'S, O, A, dan P wajib terisi.';
    end if;
  end loop;

  -- Riwayat: teks S/O/A/P selalu dicatat, kolom lain hanya bila berubah.
  v_old := jsonb_build_object('subjective', m.subjective, 'objective', m.objective, 'assessment', m.assessment, 'plan', m.plan);
  v_new := jsonb_build_object('subjective', n.subjective, 'objective', n.objective, 'assessment', n.assessment, 'plan', n.plan);
  foreach k in array array['education', 'plan_data', 'pain_map', 'diagnosis_region', 'lab_radiology_data'] loop
    if coalesce(nullif(to_jsonb(m) -> k, '""'::jsonb), 'null'::jsonb) is distinct from coalesce(nullif(to_jsonb(n) -> k, '""'::jsonb), 'null'::jsonb) then
      v_old := v_old || jsonb_build_object(k, to_jsonb(m) -> k);
      v_new := v_new || jsonb_build_object(k, to_jsonb(n) -> k);
    end if;
  end loop;

  if m.daily_recap_id is not null then
    select * into d from daily_recaps where id = m.daily_recap_id for update;
  end if;
  if d.id is not null then
    v_dx_lama := soap_first_diag_ids(d.diagnosis);
    v_dx_baru := v_dx_lama;
    if p_isi ? 'diagnosis' then
      v_dx_baru := soap_first_diag_ids(p_isi -> 'diagnosis');
      if coalesce(array_length(v_dx_baru, 1), 0) = 0 then
        raise exception 'Pilih minimal satu diagnosa.';
      end if;
      v_dx_ubah := v_dx_baru is distinct from v_dx_lama;
    end if;
    if v_dx_ubah then
      v_old := v_old || jsonb_build_object('diagnosis', to_jsonb(v_dx_lama), 'service_type', d.service_type);
      v_new := v_new || jsonb_build_object('diagnosis', to_jsonb(v_dx_baru), 'service_type', coalesce(nullif(p_isi ->> 'service_type', ''), d.service_type));
    end if;

    select a.is_homecare, a.homecare_time_type into v_hc, v_hc_time from appointments a where a.id = d.appointment_id;
    v_tipe_lama := soap_first_derive_label(d.clinic_id, d.special_type, v_hc, v_hc_time, d.xtratime, to_jsonb(v_dx_lama));
    v_tipe_baru := soap_first_derive_label(d.clinic_id, d.special_type, v_hc, v_hc_time, d.xtratime, to_jsonb(v_dx_baru));
    if v_tipe_lama is distinct from v_tipe_baru then
      v_catatan := v_catatan || ('tipe layanan ' || coalesce(v_tipe_lama, 'belum ada') || ' menjadi ' || coalesce(v_tipe_baru, 'belum ada'));
    end if;
    v_neb_lama := soap_first_nebulizer_label(m.plan_data);
    v_neb_baru := soap_first_nebulizer_label(n.plan_data);
    if v_neb_lama is distinct from v_neb_baru then
      v_catatan := v_catatan || (v_neb_lama || ' menjadi ' || v_neb_baru);
    end if;
    if array_length(v_catatan, 1) > 0 then
      v_billing := upper(left(v_catatan[1], 1)) || substr(array_to_string(v_catatan, '; '), 2);
    end if;
  end if;

  select u.full_name into v_name from users u where u.id = v_user;
  perform set_config('app.soap_first_rpc', 'on', true);

  insert into soap_revisions (clinic_id, medical_record_id, revised_by, revised_by_name, reason, old_values, new_values, billing_note)
  values (v_clinic, m.id, v_user, v_name, btrim(p_reason), v_old, v_new, v_billing);

  update medical_records
  set subjective = n.subjective, objective = n.objective, assessment = n.assessment, plan = n.plan,
      education = n.education, plan_data = n.plan_data, pain_map = n.pain_map,
      diagnosis_region = n.diagnosis_region, lab_radiology_data = n.lab_radiology_data, updated_at = now()
  where id = m.id;

  if v_dx_ubah then
    update daily_recaps
    set diagnosis = to_jsonb(v_dx_baru), service_type = coalesce(nullif(p_isi ->> 'service_type', ''), service_type), updated_at = now()
    where id = d.id;
  end if;

  perform set_config('app.soap_first_rpc', 'off', true);
  perform soap_first_notify_owners(v_clinic, 'SOAP direvisi', coalesce(v_name, 'Terapis') || ' - ' || btrim(p_reason), '/owner/overrides?tab=revisions');

  if v_billing is not null then
    v_pasien := coalesce(nullif(btrim(d.full_name), ''), nullif(btrim(d.guest_name), ''), 'Pasien');
    for adm in select u.id, u.role from users u
      where u.clinic_id = v_clinic and u.role in ('admin', 'clinic_admin', 'owner') and coalesce(u.is_active, true) loop
      perform soap_first_notify(adm.id, 'Cek tagihan pasien',
        'SOAP ' || v_pasien || ' (' || to_char(d.recap_date, 'DD-MM-YYYY') || ') direvisi: ' || v_billing || '. Invoice tidak berubah.',
        case when adm.role = 'owner' then '/owner/overrides?tab=revisions' else '/admin/daily-recaps' end);
    end loop;
  end if;

  return jsonb_build_object('billing_note', v_billing);
end;
$function$;

-- Bagian nebulizer di plan_data yang ikut menentukan harga, sebagai kalimat.
create or replace function public.soap_first_nebulizer_label(p_plan jsonb)
returns text
language sql
immutable
set search_path to 'public'
as $$
  select case when p_plan -> 'epa' @> '["Nebulizer"]'::jsonb then
    'nebulizer' || case when p_plan #>> '{nebulizer,mask}' = 'true' then ' + masker' else '' end
                || case when p_plan #>> '{nebulizer,drug}' = 'true' then ' + obat' else '' end
    else 'tanpa nebulizer' end
$$;

revoke all on function public.soap_first_revise_soap_lengkap(uuid, jsonb, text) from public, anon;
grant execute on function public.soap_first_revise_soap_lengkap(uuid, jsonb, text) to authenticated, service_role;
