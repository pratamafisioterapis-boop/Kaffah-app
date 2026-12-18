-- Saran latihan per diagnosa: tambah fase 4 (protokol lutut Sport Medicine memakai 4 fase).
-- Diagnosa lain tetap 3 fase (phase4 kosong = grup fase 4 tidak ditampilkan).
alter table public.diagnosis_exercise_plans add column if not exists phase4 text[] not null default '{}';

-- "Rekonstruksi ACL + repair meniskus": isi 4 fase diambil dari template pasca operasi acl_meniscus_repair
-- (urutan template terjaga, tanpa duplikat). Aman diulang.
update public.diagnosis_exercise_plans d set
  phase1 = x.p1, phase2 = x.p2, phase3 = x.p3, phase4 = x.p4
from (
  select
    coalesce((select array_agg(i order by o) from (select e->>'id' i, min(ord) o from jsonb_array_elements(t.phases->0->'exercises') with ordinality a(e,ord) group by 1) s),'{}') p1,
    coalesce((select array_agg(i order by o) from (select e->>'id' i, min(ord) o from jsonb_array_elements(t.phases->1->'exercises') with ordinality a(e,ord) group by 1) s),'{}') p2,
    coalesce((select array_agg(i order by o) from (select e->>'id' i, min(ord) o from jsonb_array_elements(t.phases->2->'exercises') with ordinality a(e,ord) group by 1) s),'{}') p3,
    coalesce((select array_agg(i order by o) from (select e->>'id' i, min(ord) o from jsonb_array_elements(t.phases->3->'exercises') with ordinality a(e,ord) group by 1) s),'{}') p4
  from public.postop_protocol_templates t
  where t.clinic_id is null and t.procedure_code = 'acl_meniscus_repair' and jsonb_array_length(t.phases) = 4
) x
where d.diagnosis_key = 'rekonstruksi acl + repair meniskus';
