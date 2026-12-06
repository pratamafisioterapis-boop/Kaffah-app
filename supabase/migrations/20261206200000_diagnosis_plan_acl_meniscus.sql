-- Saran latihan per diagnosa untuk "Rekonstruksi ACL + repair meniskus" (sebelumnya kosong, sehingga
-- panel Exercise menampilkan "Belum ada saran latihan"). Isi memakai id plan_exercises yang sama dengan
-- template fase acl_meniscus_repair; hanya id yang ada di pustaka yang dimasukkan.
insert into public.diagnosis_exercise_plans(diagnosis_key, display_name, service, icd10, phase1, phase2, phase3, caution)
select 'rekonstruksi acl + repair meniskus', 'Rekonstruksi ACL + repair meniskus', 'Sport Medicine', null,
  array(select id from public.plan_exercises where id = any('{KN01,HP17,KN03,KN04,AK02,HP24}')),
  array(select id from public.plan_exercises where id = any('{KN07,HP14,KN06,GL01,AK10,GN02,LE01}')),
  array(select id from public.plan_exercises where id = any('{GN11,KN09,KN18,KN19,AK17,AK16,HP18}')),
  'Ikuti instruksi operator (graft, repair meniskus, brace, batas beban dan fleksi). Progresi mengikuti kriteria fase, bukan hanya waktu; lari dan lompat hanya bila tanpa bengkak atau gejala mekanis.'
on conflict (diagnosis_key) do update
  set phase1 = excluded.phase1, phase2 = excluded.phase2, phase3 = excluded.phase3, caution = excluded.caution;
