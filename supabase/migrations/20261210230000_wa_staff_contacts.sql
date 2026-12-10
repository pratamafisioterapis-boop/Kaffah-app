-- Kontak staf WhatsApp tambahan (admin/terapis/owner) yang tidak punya akun login / data terapis.
CREATE TABLE IF NOT EXISTS public.wa_staff_contacts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id  uuid NOT NULL REFERENCES public.clinics(id) ON DELETE CASCADE,
  phone      text NOT NULL,
  name       text,
  role       text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'terapis', 'owner')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS wa_staff_contacts_clinic_phone ON public.wa_staff_contacts (clinic_id, phone);
ALTER TABLE public.wa_staff_contacts ENABLE ROW LEVEL SECURITY;
-- Tanpa policy: hanya dibaca lewat fungsi SECURITY DEFINER (wa_staff_phones) / service role.

DROP TRIGGER IF EXISTS wa_staff_phone_sync ON public.wa_staff_contacts;
CREATE TRIGGER wa_staff_phone_sync AFTER INSERT OR UPDATE OF phone ON public.wa_staff_contacts
  FOR EACH ROW EXECUTE FUNCTION public.wa_staff_phone_trigger();

CREATE OR REPLACE FUNCTION public.wa_staff_phones(p_clinic_id uuid)
RETURNS TABLE (phone text, role text, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH raw AS (
    SELECT regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') AS d, 'terapis'::text AS role, p.name::text AS name
    FROM public.physiotherapists p
    WHERE p.clinic_id = p_clinic_id AND coalesce(p.is_active, true)
    UNION ALL
    SELECT regexp_replace(coalesce(u.phone, ''), '\D', '', 'g'),
           CASE WHEN u.role = 'owner' THEN 'owner' ELSE 'admin' END,
           u.full_name::text
    FROM public.users u
    WHERE u.clinic_id = p_clinic_id AND coalesce(u.is_active, true)
      AND u.role IN ('owner', 'admin', 'clinic_admin')
    UNION ALL
    SELECT regexp_replace(coalesce(c.phone, ''), '\D', '', 'g'), c.role, c.name
    FROM public.wa_staff_contacts c
    WHERE c.clinic_id = p_clinic_id
  )
  SELECT CASE WHEN d LIKE '0%' THEN '62' || substr(d, 2)
              WHEN d LIKE '8%' THEN '62' || d
              ELSE d END AS phone, role, name
  FROM raw WHERE length(d) >= 9;
$$;
REVOKE ALL ON FUNCTION public.wa_staff_phones(uuid) FROM PUBLIC, anon, authenticated;

INSERT INTO public.wa_staff_contacts (clinic_id, phone, name, role)
SELECT c.clinic_id, c.wa_id, 'morel', 'admin'
FROM public.wa_inbox_conversations c
WHERE c.wa_id = '6282159018652'
LIMIT 1
ON CONFLICT (clinic_id, phone) DO NOTHING;
