-- Samakan template latihan per fase diagnosa "Post op ACL and meniscus" dengan template lengkap
-- "Rekonstruksi ACL + repair meniskus" (Sport Medicine): fase 1-4 beserta peringatannya.
-- Sebelumnya hanya 4 latihan per fase dan tanpa fase 4, sehingga modal "Tambah exercise" kosong-melompong.
update public.diagnosis_exercise_plans t
set phase1 = s.phase1, phase2 = s.phase2, phase3 = s.phase3, phase4 = s.phase4,
    caution = coalesce(s.caution, t.caution)
from public.diagnosis_exercise_plans s
where s.diagnosis_key = 'rekonstruksi acl + repair meniskus'
  and t.diagnosis_key = 'post op acl and meniscus';
