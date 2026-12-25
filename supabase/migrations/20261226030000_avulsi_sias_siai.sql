-- Avulsi panggul depan dipisah menjadi SIAS dan SIAI (src/lib/bagianDiagnosa.js) supaya gambar dan peringatannya sesuai tempatnya.
-- Isinya menyalin baris 'panggul-depan'; baris lama dibiarkan, tidak ditawarkan lagi.
create temp table avulsi_panggul on commit drop as
select * from (values
  ('sias', 'tulang panggul depan atas', 'Tunda peregangan panggul dan paha depan, mengangkat paha melawan beban, lari cepat, dan menendang sampai dokter mengizinkan. Baal di paha sisi luar: periksa saraf kutaneus femoris lateralis.'),
  ('siai', 'tulang panggul depan bawah', 'Tunda peregangan paha depan, angkat kaki lurus, lari cepat, dan menendang sampai dokter mengizinkan.')
) as t(id, nama, caution);

insert into public.diagnosis_education (diagnosis_key, display_name, service, icd10, what, cause, recovery, do_list, avoid_list, red_list, advice)
select 'avulsion fracture ' || t.id, 'Avulsion Fracture ' || t.nama, e.service, e.icd10,
  'Sebagian ' || t.nama || ' terlepas karena tarikan kuat otot, tendon, atau ligamen.', e.cause, e.recovery, e.do_list, e.avoid_list, e.red_list, e.advice
from public.diagnosis_education e cross join avulsi_panggul t
where e.diagnosis_key = 'avulsion fracture panggul-depan'
on conflict (diagnosis_key) do nothing;

insert into public.diagnosis_exercise_plans (diagnosis_key, display_name, service, icd10, phase1, phase2, phase3, caution)
select 'avulsion fracture ' || t.id, 'Avulsion Fracture ' || t.nama, p.service, p.icd10, p.phase1, p.phase2, p.phase3,
  t.caution || ' Fase 2 setelah dokter mengizinkan gerak, Fase 3 setelah tulang menyatu.'
from public.diagnosis_exercise_plans p cross join avulsi_panggul t
where p.diagnosis_key = 'avulsion fracture panggul-depan'
on conflict (diagnosis_key) do nothing;
