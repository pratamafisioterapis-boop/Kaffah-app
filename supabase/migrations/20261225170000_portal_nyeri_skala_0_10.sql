-- Grafik nyeri portal pasien: baris pasca operasi "Nyeri (NPRS 0-10): 4/10" terbaca 0, karena angka
-- pertama setelah "NPRS" adalah bagian dari nama skalanya. Nama skala sekarang dilewati dulu.
-- Hanya cara membaca yang berubah; isi SOAP tidak disentuh.
CREATE OR REPLACE FUNCTION public.portal_extract_nprs(p_text text)
 RETURNS smallint
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  select case when v between 0 and 10 then v::smallint end
  from (select coalesce(
      (regexp_match(p_text, 'nyeri[^.\n]*?sekarang\D{0,3}(\d{1,2})(?!\d)', 'i'))[1],
      (regexp_match(p_text, 'NPRS *\(?0 *[-–] *10\)?[^\d\n]{0,20}(\d{1,2})(?!\d)', 'i'))[1],
      (regexp_match(p_text, 'NPRS[^\d\n]{0,20}(\d{1,2})(?!\d)', 'i'))[1])::int as v) t
$function$;
