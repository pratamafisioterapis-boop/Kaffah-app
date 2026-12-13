-- Pesan reschedule ke pasien sebelumnya memakai SATU template ('reschedule_appointment')
-- yang isinya khusus terapi di klinik ("hadir tepat waktu..."), padahal appointment
-- homecare juga ikut memakainya. Kini ada kategori sendiri
-- 'reschedule_appointment_homecare' (seperti booking_appointment_homecare), dipilih
-- berdasarkan appointments.is_homecare.
--
-- * Homecare memakai template homecare; bila klinik belum punya, jatuh ke template
--   'reschedule_appointment' (perilaku lama) sehingga klinik lain tidak berubah.
-- * Seed template homecare hanya untuk Kaffah Physiotherapy.
-- * follow_up_type di follow_up_queue tetap 'reschedule_appointment' (pipeline pengiriman
--   tidak berubah); yang dibedakan hanya template yang dipilih.

alter table public.wa_templates drop constraint wa_templates_category_check;

alter table public.wa_templates add constraint wa_templates_category_check
  check (category = any (array[
    'birthday'::text,
    'booking_appointment'::text,
    'booking_appointment_homecare'::text,
    'follow_up'::text,
    'package_expiry'::text,
    'therapy_reminder'::text,
    'therapy_reminder_homecare'::text,
    'daily_report'::text,
    'reschedule_appointment'::text,
    'reschedule_appointment_homecare'::text,
    'referral_reward'::text
  ]));

insert into public.wa_templates (category, template_text, placeholders, is_enabled, clinic_id)
values (
  'reschedule_appointment_homecare',
  'Terima kasih. Permintaan perubahan jadwal fisioterapi homecare di Kaffah Physiotherapy telah berhasil diproses.' || E'\n\n' ||
  'Jadwal [nickname] telah diubah menjadi [hari], [tanggal] pukul [jam]. Terapis kami akan datang ke lokasi Kakak pada jadwal tersebut.' || E'\n\n' ||
  'Mohon memastikan alamat dan lokasi dapat diakses dengan baik agar pelayanan berjalan lancar 🙏.' || E'\n\n' ||
  'Apabila masih ada kendala atau perlu mengubah jadwal kembali, silakan hubungi kami.' || E'\n\n' ||
  'Salam sehat,' || E'\n' ||
  'Kaffah Physiotherapy',
  '["sapaan","nickname","nama","tanggal","jam","hari","hari_booking","tanggal_lama","jam_lama","hari_lama","terapis","layanan"]'::jsonb,
  true,
  'bfdc3fd8-a052-4753-a5b7-229930b3237a'
)
on conflict (category, clinic_id) do nothing;

-- Tambal fungsi live (versi terbaru sudah ditambal beberapa migrasi lain), idempoten.
do $patch$
declare
  v_oid oid;
  def text;
  newdef text;
begin
  select p.oid into v_oid
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname = 'handle_reschedule_whatsapp';

  def := pg_get_functiondef(v_oid);
  if def like '%reschedule_appointment_homecare%' then
    return;
  end if;

  newdef := regexp_replace(
    def,
    'WHERE category = ''reschedule_appointment''(\s+AND is_enabled = true\s+AND clinic_id = NEW\.clinic_id\s+)ORDER BY updated_at DESC NULLS LAST',
    'WHERE category = ANY (CASE WHEN COALESCE(NEW.is_homecare, false) THEN ARRAY[''reschedule_appointment_homecare'', ''reschedule_appointment''] ELSE ARRAY[''reschedule_appointment''] END)\1ORDER BY (category = ''reschedule_appointment_homecare'') DESC, updated_at DESC NULLS LAST'
  );

  if newdef = def then
    raise exception 'Tambalan handle_reschedule_whatsapp tidak mengubah apa pun';
  end if;
  execute newdef;
end
$patch$;
