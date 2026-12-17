-- Adaptive knowledge: AI belajar dari balasan admin klinik lewat inbox.
-- Pasangan pesan pasien + balasan admin disimpan per klinik. Dipakai AI hanya bila
-- wa_ai_settings.adaptive_enabled = true, dan hanya balasan dalam adaptive_window_days hari terakhir.

ALTER TABLE public.wa_ai_settings
  ADD COLUMN IF NOT EXISTS adaptive_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS adaptive_window_days integer NOT NULL DEFAULT 30;

ALTER TABLE public.wa_ai_settings
  DROP CONSTRAINT IF EXISTS wa_ai_settings_adaptive_window_check;
ALTER TABLE public.wa_ai_settings
  ADD CONSTRAINT wa_ai_settings_adaptive_window_check CHECK (adaptive_window_days BETWEEN 1 AND 365);

CREATE TABLE IF NOT EXISTS public.wa_ai_learned_replies (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id         uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  conversation_id   uuid REFERENCES public.wa_inbox_conversations(id) ON DELETE SET NULL,
  reply_message_id  uuid UNIQUE REFERENCES public.wa_inbox_messages(id) ON DELETE CASCADE,
  channel           text,
  patient_message   text NOT NULL,
  admin_reply       text NOT NULL,
  admin_user_id     uuid,
  active            boolean NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS wa_ai_learned_replies_clinic_created
  ON public.wa_ai_learned_replies (clinic_id, active, created_at DESC);

ALTER TABLE public.wa_ai_learned_replies ENABLE ROW LEVEL SECURITY;

-- Owner/admin klinik yang sama boleh melihat, menonaktifkan, dan menghapus contoh belajar.
-- Penulisan dilakukan Edge Function (service role), jadi tidak ada policy INSERT untuk authenticated.
CREATE POLICY wa_ai_learned_replies_staff ON public.wa_ai_learned_replies FOR ALL TO authenticated
  USING (
    (SELECT get_my_role()) = 'super_admin'
    OR ((SELECT get_my_role()) IN ('owner', 'admin') AND clinic_id = (SELECT get_my_clinic_id()))
  )
  WITH CHECK (
    (SELECT get_my_role()) = 'super_admin'
    OR ((SELECT get_my_role()) IN ('owner', 'admin') AND clinic_id = (SELECT get_my_clinic_id()))
  );

-- Pencatatan balasan admin dari sumber mana pun (inbox, HP admin Bablast, riwayat Watzap yang disalin):
-- setiap pesan keluar teks yang dikirim staf (sent_by terisi) atau dari HP admin (origin = 'admin_device')
-- dipasangkan dengan pesan pasien teks terakhir sebelumnya. Balasan AI tidak punya sent_by maupun origin,
-- jadi tidak ikut tercatat. Hanya aktif bila wa_ai_settings.adaptive_enabled = true.
CREATE OR REPLACE FUNCTION public.wa_learn_from_admin_reply()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  s record;
  inb record;
  pat text;
  rep text;
BEGIN
  BEGIN
    IF NEW.direction <> 'out' OR NEW.msg_type <> 'text' OR NEW.body IS NULL THEN RETURN NEW; END IF;
    IF NOT (NEW.sent_by IS NOT NULL OR NEW.origin = 'admin_device') THEN RETURN NEW; END IF;
    -- Placeholder dari status Bablast: isi aslinya datang belakangan dan akan memicu trigger lagi.
    IF NEW.body LIKE '(balasan admin dari HP%' THEN RETURN NEW; END IF;
    IF TG_OP = 'UPDATE' AND OLD.body IS NOT DISTINCT FROM NEW.body THEN RETURN NEW; END IF;

    SELECT adaptive_enabled INTO s FROM public.wa_ai_settings WHERE clinic_id = NEW.clinic_id;
    IF NOT FOUND OR NOT s.adaptive_enabled THEN RETURN NEW; END IF;

    SELECT body, created_at INTO inb
      FROM public.wa_inbox_messages
      WHERE conversation_id = NEW.conversation_id AND direction = 'in' AND msg_type = 'text'
        AND created_at <= NEW.created_at
      ORDER BY created_at DESC LIMIT 1;
    IF NOT FOUND THEN RETURN NEW; END IF;
    IF NEW.created_at - inb.created_at > interval '48 hours' THEN RETURN NEW; END IF;

    pat := btrim(inb.body);
    rep := btrim(NEW.body);
    IF length(pat) < 4 OR length(rep) < 3 THEN RETURN NEW; END IF;
    IF pat ~ '\d{8,}' OR rep ~ '\d{8,}' THEN RETURN NEW; END IF;

    INSERT INTO public.wa_ai_learned_replies
      (clinic_id, conversation_id, reply_message_id, channel, patient_message, admin_reply, admin_user_id)
    VALUES
      (NEW.clinic_id, NEW.conversation_id, NEW.id, NEW.channel, left(pat, 400), left(rep, 600), NEW.sent_by)
    ON CONFLICT (reply_message_id) DO UPDATE
      SET patient_message = EXCLUDED.patient_message, admin_reply = EXCLUDED.admin_reply;
  EXCEPTION WHEN OTHERS THEN
    -- Pencatatan contoh tidak boleh menggagalkan pesan yang sedang disimpan.
    RAISE WARNING 'wa_learn_from_admin_reply: %', SQLERRM;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS wa_learn_from_admin_reply_trg ON public.wa_inbox_messages;
CREATE TRIGGER wa_learn_from_admin_reply_trg
  AFTER INSERT OR UPDATE OF body ON public.wa_inbox_messages
  FOR EACH ROW EXECUTE FUNCTION public.wa_learn_from_admin_reply();
