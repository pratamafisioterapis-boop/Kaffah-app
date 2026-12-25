-- Alur SOAP Kaffah dipakai semua klinik. Diagnosa klinik lain yang namanya sama tetapi belum punya template
-- (Sport Medicine 332, Avicenna 4) diisi dari template Kaffah. Template yang sudah ada tidak disentuh.
update public.operational_options o
set subjective_template = k.subjective_template, objective_template = k.objective_template
from (
  select distinct on (lower(trim(label))) lower(trim(label)) as nama, subjective_template, objective_template
  from public.operational_options
  where category = 'diagnosa' and is_active and clinic_id = 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
    and subjective_template is not null and objective_template is not null
  order by lower(trim(label)), created_at
) k
where o.category = 'diagnosa' and o.is_active
  and o.clinic_id <> 'bfdc3fd8-a052-4753-a5b7-229930b3237a'
  and lower(trim(o.label)) = k.nama
  and o.subjective_template is null and o.objective_template is null;
