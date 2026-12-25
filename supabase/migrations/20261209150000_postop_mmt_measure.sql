-- Pengukuran kekuatan otot manual (MMT 0-5) untuk SOAP pasca operasi. Tambahan murni (idempotent).
insert into public.postop_measure_defs
 (code,name,category,regions,unit,scale_min,scale_max,higher_is_better,bilateral)
values
 ('mmt','Kekuatan otot manual (MMT 0-5)','strength','{general}','grade 0-5',0,5,true,true)
on conflict (code) do nothing;
