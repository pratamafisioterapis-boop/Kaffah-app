-- Kekuatan quadriceps tanpa dinamometer: leg extension satu kaki, lutut 90 sampai 45 derajat, beban terberat yang
-- sanggup diangkat 10 kali. Dipakai syarat Fase 3 ke 4 (src/lib/buktiFase.js). Tambahan murni (idempotent).
-- Mengembalikan: delete from postop_measure_defs where code = 'leg_extension' (hanya bila belum ada hasil ukur yang memakainya).
insert into public.postop_measure_defs
 (code,name,category,regions,unit,scale_min,scale_max,higher_is_better,bilateral,threshold_note,source_url)
values
 ('leg_extension','Leg extension 90-45° (beban terberat 10 kali)','strength','{knee}','kg',null,null,true,true,
  'Cenderung melebihkan kekuatan sisi operasi dibanding dinamometer','https://pubmed.ncbi.nlm.nih.gov/28142362/')
on conflict (code) do nothing;
