-- Sport medicine: (1) template ATFL/Broström yang belum ada, (2) perkiraan waktu fase untuk labrum panggul dan meniskus
-- (sebelumnya kosong), (3) latihan per fase dari pustaka plan_exercises. Semua tetap 'draft': usulan, bukan protokol operator.
-- Bentuk baru phase.exercises = [{id (plan_exercises.id), dose}]; id yang tidak ada di pustaka dibuang otomatis.

insert into public.postop_protocol_templates (clinic_id, region, procedure_code, name, note, phases, source_refs)
select null,'ankle_foot','ankle_ligament','Repair / rekonstruksi ligamen ATFL (Broström)',
 'Ringkasan protokol institusi (Mass General Brigham, Sanford, DHA William Beaumont) dan satu review sistematik yang menyatakan protokol rehabilitasi optimal belum diketahui. Angka ambang hanya referensi satu protokol. Ikuti instruksi operator (beban, boot, brace).',
 $j$[
 {"key":"protect","label":"Fase 1: Proteksi","weeks":[0,6],
  "goals":["Lindungi repair, kendalikan bengkak dan nyeri","Jaga otot proksimal (paha, panggul)","Mulai gerak sesuai izin operator"],
  "restrictions":["Beban dan boot/splint sesuai operator (beberapa protokol non-weight-bearing sampai 6 minggu, protokol lain mulai beban 2 minggu)","Hindari inversi dan plantarfleksi paksa","Tanpa peregangan agresif"],
  "criteria":[{"t":"Luka sembuh, tanpa tanda infeksi","m":"swelling_girth"},{"t":"Nyeri terkontrol (NPRS)","m":"nprs"}]},
 {"key":"motion","label":"Fase 2: Gerak dan jalan normal","weeks":[6,12],
  "goals":["Lepas boot sesuai operator dan jalan tanpa alat bantu","ROM dorsofleksi dan plantarfleksi bertahap","Mulai keseimbangan satu kaki"],
  "restrictions":["Inversi dan gerak paksa tetap dihindari sampai diizinkan operator","Gunakan brace/taping sesuai operator"],
  "criteria":[{"t":"Jalan normal tanpa alat bantu"},{"t":"ROM dorsofleksi dibanding sisi sehat","m":"rom_other"},{"t":"Y-Balance sekitar 90% sisi sehat (target satu protokol institusi)","m":"ybalance","ref":true}]},
 {"key":"strength","label":"Fase 3: Penguatan dan propriosepsi","weeks":[12,16],
  "goals":["Penguatan peroneal dan betis","Propriosepsi dan keseimbangan dinamis","Mulai lari ringan bila kriteria terpenuhi"],
  "restrictions":["Lari dan lompat hanya setelah kekuatan dan keseimbangan memadai"],
  "criteria":[{"t":"Kekuatan sekitar 85% sisi sehat (kriteria satu protokol institusi)","m":"hhd_generic","ref":true},{"t":"Heel-rise repetisi dibanding sisi sehat","m":"heel_rise"}]},
 {"key":"return","label":"Fase 4: Kembali ke olahraga","weeks":[16,26],
  "goals":["Lari, agility, plyometric bertahap","Latihan spesifik olahraga","Kepercayaan diri"],
  "restrictions":["Jangan putuskan kembali ke olahraga hanya berdasarkan waktu"],
  "criteria":[{"t":"Hop dan Y-Balance LSI >90% (target satu protokol institusi)","m":"hop_single","ref":true},{"t":"FAAM sport tinggi (target satu protokol: >95%)","m":"faam","ref":true},{"t":"Keputusan bersama operator dan pasien"}]}
 ]$j$::jsonb,
 $j$[{"t":"Mass General Brigham: protokol repair Broström","u":"https://www.massgeneralbrigham.org/content/dam/unified-xwalk/pdf/patient-education/english/rehabilitation-protocol-for-brostrom-repair.pdf"},{"t":"Sanford Health: Modified Broström","u":"https://www.sanfordhealth.org/-/media/org/files/medical-professionals/resources-and-education/modified-brostrom-procedure-rehabilitation-guideline.pdf"},{"t":"DHA William Beaumont: Modified Broström rehab","u":"https://william-beaumont.tricare.mil/Portals/149/DHA%20Ankle%20Reconstruction%20-%20Modified%20Brostrom%20Rehab.pdf"},{"t":"Review sistematik rehabilitasi pasca repair ligamen lateral ankle","u":"https://pmc.ncbi.nlm.nih.gov/articles/PMC7309402"}]$j$::jsonb
where not exists (select 1 from public.postop_protocol_templates where clinic_id is null and procedure_code='ankle_ligament');

with ex(code, pkey, items, wk) as (values
('acl_recon','impairment',$j$[{"id": "KN01", "dose": "10×tahan 5 dtk"}, {"id": "KN03", "dose": "3×10"}, {"id": "KN04", "dose": "3×15"}, {"id": "AK01", "dose": "3×10"}, {"id": "GL01", "dose": "3×12"}, {"id": "AK10", "dose": "3×30 dtk"}, {"id": "GN02", "dose": "10 mnt"}, {"id": "NR06", "dose": "5 mnt"}]$j$::jsonb,null::jsonb),
('acl_recon','running_strength',$j$[{"id": "KN07", "dose": "3×10"}, {"id": "HP14", "dose": "3×12"}, {"id": "KN09", "dose": "3×10"}, {"id": "HP13", "dose": "3×10"}, {"id": "AN01", "dose": "3×10"}, {"id": "LE01", "dose": "3×15"}, {"id": "AK17", "dose": "3×5"}, {"id": "GN11", "dose": "10 mnt"}]$j$::jsonb,null::jsonb),
('acl_recon','sport_specific',$j$[{"id": "KN10", "dose": "3×8"}, {"id": "CG01", "dose": "3×10"}, {"id": "HP18", "dose": "3×8"}, {"id": "KN19", "dose": "3×30 dtk"}, {"id": "KN18", "dose": "3×8"}, {"id": "AK16", "dose": "3×6"}]$j$::jsonb,null::jsonb),
('acl_recon','return_to_play',$j$[{"id": "HP18", "dose": "3×8"}, {"id": "KN18", "dose": "3×8"}, {"id": "AK16", "dose": "3×6"}, {"id": "KN19", "dose": "3×30 dtk"}, {"id": "GN11", "dose": "20 mnt"}]$j$::jsonb,null::jsonb),
('pcl_recon','protect',$j$[{"id": "KN01", "dose": "10×tahan 5 dtk"}, {"id": "HP17", "dose": "3×10"}, {"id": "KN03", "dose": "3×10"}, {"id": "AK02", "dose": "3×15"}, {"id": "HP24", "dose": "10×tahan 5 dtk"}]$j$::jsonb,null::jsonb),
('pcl_recon','strengthen',$j$[{"id": "KN07", "dose": "3×10"}, {"id": "KN05", "dose": "3×30 dtk"}, {"id": "HP14", "dose": "3×12"}, {"id": "KN06", "dose": "3×10"}, {"id": "GL01", "dose": "3×12"}, {"id": "LE01", "dose": "3×15"}, {"id": "AK10", "dose": "3×30 dtk"}]$j$::jsonb,null::jsonb),
('pcl_recon','sport',$j$[{"id": "KN09", "dose": "3×10"}, {"id": "HP13", "dose": "3×10"}, {"id": "KN10", "dose": "3×8"}, {"id": "KN18", "dose": "3×8"}, {"id": "GN11", "dose": "10 mnt"}, {"id": "KN19", "dose": "3×30 dtk"}]$j$::jsonb,null::jsonb),
('meniscus_repair','protect',$j$[{"id": "KN01", "dose": "10×tahan 5 dtk"}, {"id": "HP17", "dose": "3×10"}, {"id": "AK02", "dose": "3×15"}, {"id": "KN03", "dose": "3×10"}, {"id": "HP24", "dose": "10×tahan 5 dtk"}, {"id": "HP09", "dose": "10×tahan 5 dtk"}]$j$::jsonb,$j$[0, 6]$j$::jsonb),
('meniscus_repair','restorative',$j$[{"id": "HP14", "dose": "3×12"}, {"id": "KN07", "dose": "3×10"}, {"id": "GL01", "dose": "3×12"}, {"id": "HP12", "dose": "3×10"}, {"id": "KN06", "dose": "3×10"}, {"id": "AK10", "dose": "3×30 dtk"}, {"id": "GN02", "dose": "10 mnt"}, {"id": "LE01", "dose": "3×15"}]$j$::jsonb,$j$[6, 16]$j$::jsonb),
('meniscus_repair','return_activity',$j$[{"id": "KN09", "dose": "3×10"}, {"id": "DJ01", "dose": "3×10"}, {"id": "GN11", "dose": "10 mnt"}, {"id": "KN19", "dose": "3×30 dtk"}, {"id": "AK16", "dose": "3×6"}]$j$::jsonb,$j$[16, 26]$j$::jsonb),
('achilles_repair','protect',$j$[{"id": "AK02", "dose": "3×15"}, {"id": "HP17", "dose": "3×10"}, {"id": "HP02", "dose": "3×12"}, {"id": "HP24", "dose": "10×tahan 5 dtk"}, {"id": "LB07", "dose": "10×tahan 5 dtk"}]$j$::jsonb,null::jsonb),
('achilles_repair','boot',$j$[{"id": "HP02", "dose": "3×12"}, {"id": "HP03", "dose": "3×12"}, {"id": "KN01", "dose": "10×tahan 5 dtk"}, {"id": "GL01", "dose": "3×12"}, {"id": "HP12", "dose": "3×10"}, {"id": "AK08", "dose": "10×tahan 5 dtk"}]$j$::jsonb,null::jsonb),
('achilles_repair','strength',$j$[{"id": "LE01", "dose": "3×15"}, {"id": "DL01", "dose": "3×10"}, {"id": "AK07", "dose": "3×15"}, {"id": "AK10", "dose": "3×30 dtk"}, {"id": "AK11", "dose": "3×30 dtk"}]$j$::jsonb,null::jsonb),
('achilles_repair','return',$j$[{"id": "DL01", "dose": "3×10"}, {"id": "GN11", "dose": "10 mnt"}, {"id": "KN18", "dose": "3×8"}, {"id": "AK16", "dose": "3×6"}, {"id": "KN19", "dose": "3×30 dtk"}]$j$::jsonb,null::jsonb),
('hip_arthroscopy','protect',$j$[{"id": "LB07", "dose": "10×tahan 5 dtk"}, {"id": "KN01", "dose": "10×tahan 5 dtk"}, {"id": "AK02", "dose": "3×15"}, {"id": "HP24", "dose": "10×tahan 5 dtk"}, {"id": "LB08", "dose": "3×10"}, {"id": "GN02", "dose": "10 mnt"}]$j$::jsonb,$j$[0, 4]$j$::jsonb),
('hip_arthroscopy','strength',$j$[{"id": "GL01", "dose": "3×12"}, {"id": "HP02", "dose": "3×12"}, {"id": "HP03", "dose": "3×12"}, {"id": "HP12", "dose": "3×10"}, {"id": "KN07", "dose": "3×10"}, {"id": "HP14", "dose": "3×12"}, {"id": "AK10", "dose": "3×30 dtk"}, {"id": "LB09", "dose": "3×8"}]$j$::jsonb,$j$[4, 12]$j$::jsonb),
('hip_arthroscopy','functional',$j$[{"id": "KN09", "dose": "3×10"}, {"id": "HP13", "dose": "3×10"}, {"id": "DJ01", "dose": "3×10"}, {"id": "AN01", "dose": "3×10"}, {"id": "KN18", "dose": "3×8"}, {"id": "GN11", "dose": "10 mnt"}]$j$::jsonb,$j$[12, 16]$j$::jsonb),
('hip_arthroscopy','return',$j$[{"id": "KN19", "dose": "3×30 dtk"}, {"id": "AK16", "dose": "3×6"}, {"id": "KN18", "dose": "3×8"}, {"id": "GN11", "dose": "20 mnt"}]$j$::jsonb,$j$[16, 26]$j$::jsonb),
('acl_meniscus_repair','protect',$j$[{"id": "KN01", "dose": "10×tahan 5 dtk"}, {"id": "HP17", "dose": "3×10"}, {"id": "KN03", "dose": "3×10"}, {"id": "KN04", "dose": "3×15"}, {"id": "AK02", "dose": "3×15"}, {"id": "HP24", "dose": "10×tahan 5 dtk"}]$j$::jsonb,null::jsonb),
('acl_meniscus_repair','strength',$j$[{"id": "KN07", "dose": "3×10"}, {"id": "HP14", "dose": "3×12"}, {"id": "KN06", "dose": "3×10"}, {"id": "GL01", "dose": "3×12"}, {"id": "AK10", "dose": "3×30 dtk"}, {"id": "GN02", "dose": "10 mnt"}, {"id": "LE01", "dose": "3×15"}]$j$::jsonb,null::jsonb),
('acl_meniscus_repair','running_sport',$j$[{"id": "GN11", "dose": "10 mnt"}, {"id": "KN09", "dose": "3×10"}, {"id": "KN18", "dose": "3×8"}, {"id": "KN19", "dose": "3×30 dtk"}, {"id": "AK17", "dose": "3×5"}]$j$::jsonb,null::jsonb),
('acl_meniscus_repair','return_to_play',$j$[{"id": "AK16", "dose": "3×6"}, {"id": "KN19", "dose": "3×30 dtk"}, {"id": "KN18", "dose": "3×8"}, {"id": "HP18", "dose": "3×8"}]$j$::jsonb,null::jsonb),
('ankle_ligament','protect',$j$[{"id": "HP17", "dose": "3×10"}, {"id": "HP02", "dose": "3×12"}, {"id": "HP24", "dose": "10×tahan 5 dtk"}, {"id": "LB07", "dose": "10×tahan 5 dtk"}, {"id": "KN01", "dose": "10×tahan 5 dtk"}, {"id": "LB08", "dose": "3×10"}]$j$::jsonb,null::jsonb),
('ankle_ligament','motion',$j$[{"id": "AK02", "dose": "3×15"}, {"id": "DM01", "dose": "3×15"}, {"id": "AK08", "dose": "10×tahan 5 dtk"}, {"id": "AK10", "dose": "3×30 dtk"}, {"id": "GN02", "dose": "10 mnt"}, {"id": "AK20", "dose": "3×10"}]$j$::jsonb,null::jsonb),
('ankle_ligament','strength',$j$[{"id": "AK09", "dose": "3×12"}, {"id": "AK06", "dose": "3×15"}, {"id": "DL01", "dose": "3×10"}, {"id": "AK11", "dose": "3×30 dtk"}, {"id": "AK17", "dose": "3×5"}, {"id": "KN17", "dose": "3×30 dtk"}]$j$::jsonb,null::jsonb),
('ankle_ligament','return',$j$[{"id": "GN11", "dose": "10 mnt"}, {"id": "KN19", "dose": "3×30 dtk"}, {"id": "AK16", "dose": "3×6"}, {"id": "KN18", "dose": "3×8"}, {"id": "CZ01", "dose": "3×8"}]$j$::jsonb,null::jsonb)
), upd as (
  select t.id, jsonb_agg(
    case when e.items is not null then
      x.p || jsonb_build_object('exercises', coalesce((
        select jsonb_agg(jsonb_build_object('id', i->>'id', 'dose', i->>'dose') order by o)
        from jsonb_array_elements(e.items) with ordinality as q(i, o)
        where exists (select 1 from public.plan_exercises pe where pe.id = i->>'id')), '[]'::jsonb))
        || case when e.wk is not null and (x.p->'weeks' is null or x.p->'weeks' = 'null'::jsonb) then jsonb_build_object('weeks', e.wk) else '{}'::jsonb end
    else x.p end order by x.ord) np
  from public.postop_protocol_templates t
  cross join lateral jsonb_array_elements(t.phases) with ordinality as x(p, ord)
  left join ex e on e.code = t.procedure_code and e.pkey = x.p->>'key'
  where t.clinic_id is null and t.procedure_code in (select distinct code from ex)
  group by t.id
)
update public.postop_protocol_templates t set phases = upd.np, updated_at = now() from upd where upd.id = t.id;

update public.postop_protocol_templates set note = note || ' Waktu per fase (minggu) adalah perkiraan dari protokol institusi (MGH, Sanford, UVA, CHOP); ikuti operator.'
where clinic_id is null and procedure_code in ('hip_arthroscopy','meniscus_repair') and note not like '%perkiraan dari protokol institusi%';
