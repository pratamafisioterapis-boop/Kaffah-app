-- Toggle email notifikasi per terapis (diatur owner di Pengaturan > Email Terapis).
-- Default aktif supaya perilaku yang sudah berjalan tidak berubah.
alter table public.physiotherapists
  add column if not exists email_notif_enabled boolean not null default true;

-- Email jadwal besok: lewati terapis yang email notifikasinya dimatikan.
create or replace function public.email_therapist_tomorrow_schedule(p_include_empty boolean default false)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_kaffah constant uuid := 'bfdc3fd8-a052-4753-a5b7-229930b3237a';
  v_tomorrow date := ((now() at time zone 'Asia/Makassar')::date + 1);
  v_hari text[] := array['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
  v_bulan text[] := array['Januari','Februari','Maret','April','Mei','Juni','Juli','Agustus','September','Oktober','November','Desember'];
  v_label text;
  r record;
  v_list text;
  v_n int;
  v_sent int := 0;
begin
  v_label := v_hari[extract(dow from v_tomorrow)::int + 1] || ', ' || extract(day from v_tomorrow)::int || ' '
             || v_bulan[extract(month from v_tomorrow)::int] || ' ' || extract(year from v_tomorrow)::int;

  for r in
    select ph.id, ph.name, coalesce(nullif(ph.email,''), u.email) as email
    from physiotherapists ph
    join users u on u.id = ph.user_id
    where u.clinic_id = v_kaffah
      and u.role in ('therapist','physiotherapist')
      and coalesce(u.is_active, true)
      and ph.email_notif_enabled
  loop
    select count(*),
           string_agg(
             to_char(a.appointment_date at time zone 'Asia/Makassar', 'HH24:MI') || ' - ' ||
             coalesce(p.full_name, a.guest_name, 'Pasien') ||
             case when a.is_homecare then ' (Homecare)' else '' end,
             E'\n' order by a.appointment_date)
      into v_n, v_list
    from appointments a
    left join patients p on p.id = a.patient_id
    where a.therapist_id = r.id
      and a.status <> 'cancelled'
      and (a.appointment_date at time zone 'Asia/Makassar')::date = v_tomorrow;

    if r.email is null or r.email !~ '^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$' then continue; end if;
    if v_n = 0 and not p_include_empty then continue; end if;

    perform net.http_post(
      url := 'https://dqkejdamagvlhqvxaqej.supabase.co/functions/v1/send-email',
      headers := public.internal_fn_headers(),
      body := jsonb_build_object(
        'to', r.email,
        'subject', 'Jadwal booking besok - ' || v_label,
        'text', case when v_n = 0
                  then 'Halo ' || r.name || E',\n\nTidak ada booking untuk besok (' || v_label || ').'
                  else 'Halo ' || r.name || E',\n\nBerikut ' || v_n || ' booking Anda untuk besok (' || v_label || E'):\n\n' || v_list
                end,
        'link', 'https://kaffahphysio.id/therapist/booking?date=' || v_tomorrow,
        'from_name', 'Kaffah Physiotherapy'
      )
    );
    v_sent := v_sent + 1;
  end loop;
  return v_sent;
end;
$$;

revoke execute on function public.email_therapist_tomorrow_schedule(boolean) from public, anon, authenticated;
