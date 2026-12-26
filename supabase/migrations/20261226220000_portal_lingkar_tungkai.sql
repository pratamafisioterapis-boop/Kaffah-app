-- Lingkar tungkai kasus lutut (src/lib/lingkarTungkai.js) boleh dibaca pasien di portal. Yang dikirim hanya label dan angkanya;
-- tujuan ukur dan nilai sebelumnya tidak ikut. Isi lain fungsi ini sama dengan 20261226190000_portal_ukur_kekuatan.sql.
create or replace function public.portal_ukur(p_objective text)
returns text
language sql
immutable
set search_path to 'public'
as $function$
  with t as (
    select b, n, case when b !~ '^\s*[-•*]' and btrim(b) <> '' then n end as jn
    from regexp_split_to_table(coalesce(p_objective, ''), E'\n') with ordinality x(b, n)
  ), k as (select b, n, max(jn) over (order by n) as j from t)
  select nullif(concat_ws(E'\n',
    (select string_agg(left(btrim(k.b), 90), E'\n' order by k.n)
     from k left join t judul on judul.n = k.j
     where k.b ~* '^\s*([-•]\s*)?((meng)?angkat alis|mengerutkan dahi|menutup mata|tersenyum|mengemb[au]ngkan pipi|mencucu|bersiul)\s*:'
        or k.b ~* '^\s*\*\*(Sesak|Pusing|Kesemutan|Kedutan|Lelah):\*\*\s*\d{1,2}/10'
        or (k.b ~* '^\s*([-•]\s*)?(MMT\s+)?(lengan|tungkai)\s+(kanan|kiri)\s*:\s*[0-5][+-]?(\s*/\s*5)?\s*$'
            and (k.b ~* 'MMT' or judul.b ~* '\mMMT\M|kekuatan otot'))),
    (select string_agg('- ' || x.l, E'\n' order by x.n)
     from (select n, substring(b from '(?i)^\s*(?:[-•]\s*)?(Lingkar (?:paha|lutut|betis) (?:kanan|kiri) \((?:\d{1,2} cm di (?:atas|bawah) )?tengah patella(?:, kaki sehat)?\)\s*:\s*\d{1,3}(?:[.,]\d{1,2})? cm(?:, (?:kanan|kiri) \d{1,3}(?:[.,]\d{1,2})? cm)?)') as l from t) x
     where x.l is not null),
    substring(p_objective from '(?i)Borg(?: dyspnea)?\s*:\s*\(?\d{1,2}\)?\s*/\s*10'),
    substring(p_objective from '(?i)SpO2\s*:?\s*\d{2,3}\s*%')), '')
$function$;
revoke all on function public.portal_ukur(text) from public, anon, authenticated;
