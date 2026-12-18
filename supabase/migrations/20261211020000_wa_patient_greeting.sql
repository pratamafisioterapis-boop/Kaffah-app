-- Sapaan nama kontak inbox: pakai sapaan klinik (patients.nickname: Pak/Bapak/Ibu/Mas/Mba/Ka),
-- bila kosong tebak dari jenis kelamin + umur (perempuan >= 35 th = Ibu, laki-laki >= 40 th = Bapak).
CREATE OR REPLACE FUNCTION public.wa_patient_display(p_name text, p_gender text, p_birth date, p_nick text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  nm text := nullif(btrim(coalesce(p_name, '')), '');
  fw text := lower(split_part(btrim(coalesce(p_nick, '')), ' ', 1));
  g  text := lower(coalesce(p_gender, ''));
  hon text;
  yrs int;
BEGIN
  IF nm IS NULL THEN RETURN NULL; END IF;
  IF nm ~* '^\s*(mas|mbak|mba|bapak|pak|ibu|bu|kak|ka|adik|dik)\s' THEN RETURN nm; END IF;
  hon := CASE fw
    WHEN 'pak' THEN 'Bapak' WHEN 'bapak' THEN 'Bapak'
    WHEN 'ibu' THEN 'Ibu' WHEN 'bu' THEN 'Ibu'
    WHEN 'mas' THEN 'Mas'
    WHEN 'mba' THEN 'Mbak' WHEN 'mbak' THEN 'Mbak'
    WHEN 'ka' THEN 'Kak' WHEN 'kak' THEN 'Kak' WHEN 'kakak' THEN 'Kak'
    WHEN 'an' THEN 'Adik' WHEN 'an.' THEN 'Adik' WHEN 'adik' THEN 'Adik' WHEN 'dik' THEN 'Adik'
    ELSE NULL END;
  yrs := CASE WHEN p_birth IS NULL THEN NULL ELSE extract(year FROM age(p_birth))::int END;
  IF hon IS NULL AND yrs IS NOT NULL AND yrs < 13 THEN hon := 'Adik'; END IF;
  IF hon IS NULL THEN
    IF g IN ('perempuan', 'female', 'p', 'wanita') THEN
      hon := CASE WHEN yrs IS NOT NULL AND yrs >= 35 THEN 'Ibu' ELSE 'Mbak' END;
    ELSIF g IN ('laki-laki', 'male', 'l', 'pria') THEN
      hon := CASE WHEN yrs IS NOT NULL AND yrs >= 40 THEN 'Bapak' ELSE 'Mas' END;
    END IF;
  END IF;
  RETURN CASE WHEN hon IS NULL THEN nm ELSE hon || ' ' || nm END;
END;
$$;

-- Ganti blok CASE sapaan lama di wa_inbox_threads dengan helper.
DO $do$
DECLARE
  d text := pg_get_functiondef('public.wa_inbox_threads(uuid,integer)'::regprocedure);
  a int := position('CASE WHEN pt.full_name IS NOT NULL THEN' IN d);
  b int;
BEGIN
  IF a = 0 THEN RAISE EXCEPTION 'blok sapaan tidak ditemukan'; END IF;
  b := position('ELSE btrim(pt.full_name)' IN d);
  b := b + position('END' IN substr(d, b)) - 1;           -- END inner CASE
  b := b + 3 + position('END' IN substr(d, b + 3)) - 1;   -- END outer CASE
  d := substr(d, 1, a - 1)
    || 'public.wa_patient_display(pt.full_name, pt.gender::text, pt.birth_date, pt.nickname)'
    || substr(d, b + 3);
  EXECUTE d;
END
$do$;
