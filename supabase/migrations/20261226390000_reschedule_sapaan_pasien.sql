-- Template reschedule home care menulis "lokasi Kakak" untuk semua pasien.
-- [sapaan] di pesan reschedule sekarang diisi sapaan pasien (Bapak/Ibu/Mas/Mba/Ka),
-- diambil dari panggilannya; tanpa sapaan yang dikenal ditulis "Anda".

create or replace function public.wa_sapaan_pasien(p_panggilan text)
returns text
language sql
immutable
as $$
  select case lower(split_part(btrim(coalesce(p_panggilan, '')), ' ', 1))
    when 'bapak' then 'Bapak' when 'pak' then 'Bapak'
    when 'ibu' then 'Ibu' when 'bu' then 'Ibu'
    when 'mas' then 'Mas'
    when 'mba' then 'Mba' when 'mbak' then 'Mbak'
    when 'ka' then 'Ka' when 'kak' then 'Kak' when 'kakak' then 'Kak'
    when 'an' then 'Adik' when 'an.' then 'Adik' when 'adik' then 'Adik' when 'dik' then 'Adik'
    else 'Anda' end
$$;

do $patch$
declare
  v_oid oid := 'public.handle_reschedule_whatsapp()'::regprocedure;
  def text := pg_get_functiondef(v_oid);
  lama text := $s$replace(v_message, '[sapaan]', '')$s$;
begin
  if def like '%wa_sapaan_pasien%' then
    return;
  end if;
  if position(lama in def) = 0 then
    raise exception 'Baris [sapaan] di handle_reschedule_whatsapp tidak ditemukan';
  end if;
  execute replace(def, lama, $s$replace(v_message, '[sapaan]', public.wa_sapaan_pasien(v_patient_nickname))$s$);
end
$patch$;

update public.wa_templates
set template_text = replace(template_text, 'ke lokasi Kakak', 'ke lokasi [sapaan]'),
    updated_at = now()
where category = 'reschedule_appointment_homecare'
  and template_text like '%ke lokasi Kakak%';
