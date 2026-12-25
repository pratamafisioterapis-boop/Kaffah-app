-- Batas SOAP minimal 90 menit walau durasi booking 60 menit (mis. slot 14.30-15.30).
-- Pengingat kedua ("sesi telah berakhir") sebelumnya memakai duration_minutes apa adanya.
DO $do$
DECLARE
  v_def text;
BEGIN
  v_def := pg_get_functiondef('public.soap_first_send_reminders'::regproc);
  v_def := replace(
    v_def,
    'make_interval(mins => COALESCE(a.duration_minutes, 0))',
    'make_interval(mins => GREATEST(COALESCE(a.duration_minutes, 0), 90))'
  );
  EXECUTE v_def;
END
$do$;
