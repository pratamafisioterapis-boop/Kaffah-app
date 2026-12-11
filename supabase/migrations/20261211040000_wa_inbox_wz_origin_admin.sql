-- Balasan admin yang disalin dari riwayat Watzap (wa_message_id "wz-...") = ketikan admin dari HP/dasbor,
-- bukan "otomatis". Tandai origin='admin_device' (label "admin •" di inbox).
CREATE OR REPLACE FUNCTION public.wa_inbox_mark_wz_admin()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.direction = 'out' AND NEW.origin IS NULL AND NEW.sent_by IS NULL AND NEW.wa_message_id LIKE 'wz-%' THEN
    NEW.origin := 'admin_device';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS wa_inbox_mark_wz_admin ON public.wa_inbox_messages;
CREATE TRIGGER wa_inbox_mark_wz_admin BEFORE INSERT ON public.wa_inbox_messages
  FOR EACH ROW EXECUTE FUNCTION public.wa_inbox_mark_wz_admin();

UPDATE public.wa_inbox_messages
SET origin = 'admin_device'
WHERE direction = 'out' AND origin IS NULL AND sent_by IS NULL AND wa_message_id LIKE 'wz-%';
