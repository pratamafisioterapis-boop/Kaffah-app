-- Halaman publik /i/:id perlu logo klinik pemilik kwitansi (sebelumnya selalu logo Kaffah).
DROP FUNCTION IF EXISTS public.get_public_invoice_url(uuid);

CREATE FUNCTION public.get_public_invoice_url(p_recap_id uuid)
RETURNS TABLE(invoice_url text, clinic_name text, clinic_logo_url text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  RETURN QUERY
  SELECT dr.invoice_url, c.name, c.logo_url
  FROM daily_recaps dr
  LEFT JOIN physiotherapists p ON p.id = dr.therapist_id
  LEFT JOIN clinics c ON c.id = p.clinic_id
  WHERE dr.id = p_recap_id
    AND dr.invoice_url IS NOT NULL;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_public_invoice_url(uuid) TO anon, authenticated;
