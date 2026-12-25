-- Samakan latihan per fase diagnosa "Post op ACL reconstruction" dan "Post op meniscus repair"
-- dengan template protokol post-op (acl_recon / meniscus_repair) yang sudah dilengkapi di Sport Medicine.
-- Urutan dipertahankan, duplikat dibuang, dan hanya id yang ada di plan_exercises yang dimasukkan.
with src as (
  select d.dkey, p.ord as ph, array_agg(e.id order by e.ord) filter (where x.id is not null) as ids
  from (values ('post op acl reconstruction','acl_recon'), ('post op meniscus repair','meniscus_repair')) d(dkey, code)
  join public.postop_protocol_templates t on t.procedure_code = d.code and t.clinic_id is null
  cross join lateral jsonb_array_elements(t.phases) with ordinality p(ph, ord)
  cross join lateral (
    select ex->>'id' as id, min(o) as ord
    from jsonb_array_elements(p.ph->'exercises') with ordinality q(ex, o)
    group by ex->>'id'
  ) e
  left join public.plan_exercises x on x.id = e.id
  group by d.dkey, p.ord
)
update public.diagnosis_exercise_plans t
set phase1 = coalesce((select ids from src where dkey = t.diagnosis_key and ph = 1), '{}'),
    phase2 = coalesce((select ids from src where dkey = t.diagnosis_key and ph = 2), '{}'),
    phase3 = coalesce((select ids from src where dkey = t.diagnosis_key and ph = 3), '{}'),
    phase4 = coalesce((select ids from src where dkey = t.diagnosis_key and ph = 4), '{}')
where t.diagnosis_key in ('post op acl reconstruction','post op meniscus repair');
