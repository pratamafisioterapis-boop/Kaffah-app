-- Tambahkan Short arc quadriceps (KN20) ke Fase 2 template lutut, tepat setelah Quad set (KN01), dosis naik ke anak tangga ke-2.
-- Template lutut: ACL, ACL+meniskus, PCL, PCL+meniskus, repair meniskus (2), meniscectomy parsial.
-- Aman dijalankan ulang (dilewati bila KN20 sudah ada di fase itu).
update public.postop_protocol_templates t
set phases = (
  select jsonb_agg(
    case
      when p.ord = 2
       and exists (select 1 from jsonb_array_elements(p.ph->'exercises') e where e->>'id' = 'KN01')
       and not exists (select 1 from jsonb_array_elements(p.ph->'exercises') e where e->>'id' = 'KN20')
      then jsonb_set(p.ph, '{exercises}', (
        select jsonb_agg(x.v order by x.o)
        from (
          select e as v, o * 2 as o from jsonb_array_elements(p.ph->'exercises') with ordinality q(e, o)
          union all
          select jsonb_build_object('id', 'KN20', 'dose', '10×tahan 8 dtk'), o * 2 + 1
          from jsonb_array_elements(p.ph->'exercises') with ordinality q(e, o)
          where e->>'id' = 'KN01'
        ) x
      ))
      else p.ph
    end order by p.ord)
  from jsonb_array_elements(t.phases) with ordinality p(ph, ord)
)
where t.id in (
  '248d2954-6b22-4726-bed9-ccfc378db08f',
  '4e3b7eac-55b5-4c8e-90b2-829a45c7b314',
  '5337c6f7-4263-4add-9021-2e5e69fa4b3a',
  '71809fa7-d41b-4f86-8289-a6676b373e22',
  '785e7b0c-b09a-4534-af27-9193c897ad4a',
  'a7d73100-8b2c-4df4-9d5e-a8e32137f121',
  'a86e2425-ed92-4d3a-b62e-01e328718a92'
);
