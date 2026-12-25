-- Pemantauan pasien pasca operasi ortopedi (lintas regio). Lihat docs/POSTOP_MONITOR.md.
-- Desain: tenant/klinik terpisah (clinic_id sendiri), memakai role 'therapist' yang sudah ada.
-- Definisi protokol & pengukuran berbasis DATA (bukan hard-code), supaya regio/prosedur baru
-- cukup menambah baris. Nilai ambang/MCID hanya diisi bila ada sitasi; sisanya NULL.

-- 1) Pustaka definisi pengukuran (global, dikelola super_admin) ------------------------------
create table if not exists public.postop_measure_defs (
  code          text primary key,
  name          text not null,
  category      text not null check (category in
                  ('prom','pain','rom','strength','performance','swelling','psychological','laxity','other')),
  regions       text[] not null default '{}',   -- {knee,hip,shoulder,ankle_foot,spine,elbow_hand,general}
  unit          text,
  scale_min     numeric,
  scale_max     numeric,
  higher_is_better boolean,
  bilateral     boolean not null default false, -- true: ukur kedua sisi, hitung LSI
  mcid          numeric,                        -- hanya bila bersitasi
  threshold_note text,                          -- contoh: "PASS ~85 (studi X)"
  source_url    text,
  verified      boolean not null default false, -- true setelah dicek ke makalah primer
  created_at    timestamptz not null default now()
);

-- 2) Template protokol (fase & kriteria naik fase dalam jsonb, bisa diedit) -----------------
create table if not exists public.postop_protocol_templates (
  id            uuid primary key default gen_random_uuid(),
  clinic_id     uuid references public.clinics(id) on delete cascade, -- NULL = template global
  region        text not null,
  procedure_code text not null,                 -- mis. 'acl_recon','meniscus_repair','rcr','tha','tka','lumbar_fusion'
  name          text not null,
  -- phases: [{key,label,start_week,end_week,goals,restrictions,exercise_ids:[],
  --           advance_criteria:[{measure,op,value,unit,side_rule}]}]
  phases        jsonb not null default '[]'::jsonb,
  source_refs   jsonb not null default '[]'::jsonb,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- 3) Episode pasca operasi ---------------------------------------------------------------------
create table if not exists public.postop_episodes (
  id            uuid primary key default gen_random_uuid(),
  clinic_id     uuid not null references public.clinics(id) on delete cascade,
  patient_id    uuid not null references public.patients(id) on delete cascade,
  therapist_id  uuid references public.physiotherapists(id) on delete set null,
  region        text not null,
  procedure_code text not null,
  procedure_name text not null,
  laterality    text check (laterality in ('left','right','bilateral','midline')),
  surgery_date  date not null,
  surgeon       text,
  template_id   uuid references public.postop_protocol_templates(id) on delete set null,
  surgeon_restrictions text,                    -- larangan/batas dari operator (override template)
  status        text not null default 'active' check (status in ('active','discharged','lost_to_followup')),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists postop_episodes_clinic_idx  on public.postop_episodes(clinic_id, status);
create index if not exists postop_episodes_patient_idx on public.postop_episodes(patient_id);

-- 4) Hasil pengukuran per episode ----------------------------------------------------------------
create table if not exists public.postop_measurements (
  id            uuid primary key default gen_random_uuid(),
  clinic_id     uuid not null references public.clinics(id) on delete cascade,
  episode_id    uuid not null references public.postop_episodes(id) on delete cascade,
  measure_code  text not null references public.postop_measure_defs(code),
  measured_at   date not null default current_date,
  side          text not null default 'na' check (side in ('operated','contralateral','na')),
  value         numeric,
  value_json    jsonb,                          -- subskala (mis. KOOS) atau pengulangan trial
  notes         text,
  recorded_by   uuid references auth.users(id),
  created_at    timestamptz not null default now()
);
create index if not exists postop_meas_episode_idx on public.postop_measurements(episode_id, measure_code, measured_at);

-- RLS ---------------------------------------------------------------------------------------------
alter table public.postop_measure_defs       enable row level security;
alter table public.postop_protocol_templates enable row level security;
alter table public.postop_episodes           enable row level security;
alter table public.postop_measurements       enable row level security;

create policy "postop_defs_read" on public.postop_measure_defs
  for select to authenticated using (true);
create policy "postop_defs_write" on public.postop_measure_defs
  for all to authenticated
  using ((select public.get_my_role()) = 'super_admin')
  with check ((select public.get_my_role()) = 'super_admin');

create policy "postop_tpl_read" on public.postop_protocol_templates
  for select to authenticated
  using (clinic_id is null or clinic_id = (select public.get_my_clinic_id())
         or (select public.get_my_role()) = 'super_admin');
create policy "postop_tpl_write" on public.postop_protocol_templates
  for all to authenticated
  using ((select public.get_my_role()) = 'super_admin'
         or (clinic_id = (select public.get_my_clinic_id())
             and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist')))
  with check ((select public.get_my_role()) = 'super_admin'
         or (clinic_id = (select public.get_my_clinic_id())
             and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist')));

create policy "postop_episodes_rw" on public.postop_episodes
  for all to authenticated
  using ((select public.get_my_role()) = 'super_admin'
         or (clinic_id = (select public.get_my_clinic_id())
             and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist')))
  with check ((select public.get_my_role()) = 'super_admin'
         or (clinic_id = (select public.get_my_clinic_id())
             and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist')));

create policy "postop_meas_rw" on public.postop_measurements
  for all to authenticated
  using ((select public.get_my_role()) = 'super_admin'
         or (clinic_id = (select public.get_my_clinic_id())
             and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist')))
  with check ((select public.get_my_role()) = 'super_admin'
         or (clinic_id = (select public.get_my_clinic_id())
             and (select public.get_my_role()) in ('owner','admin','therapist','physiotherapist')));

-- Seed definisi pengukuran. mcid/threshold hanya bila ada sitasi; semua verified=false sampai dicek.
insert into public.postop_measure_defs
 (code,name,category,regions,unit,scale_min,scale_max,higher_is_better,bilateral,threshold_note,source_url) values
 ('nprs','Nyeri (NPRS 0-10)','pain','{general}','poin',0,10,false,false,null,null),
 ('rom_flex','ROM fleksi (goniometer)','rom','{knee,hip,shoulder,elbow_hand,ankle_foot}','derajat',null,null,true,true,null,null),
 ('rom_ext','ROM ekstensi / extension deficit','rom','{knee,elbow_hand}','derajat',null,null,false,true,null,null),
 ('rom_other','ROM lain (rotasi, abduksi, dorsofleksi, dll)','rom','{shoulder,hip,ankle_foot}','derajat',null,null,true,true,null,null),
 ('swelling_girth','Lingkar sendi/segmen (bengkak)','swelling','{knee,ankle_foot,elbow_hand}','cm',null,null,false,true,null,null),
 ('thigh_girth','Lingkar paha/segmen otot','swelling','{knee,hip}','cm',null,null,true,true,null,null),
 ('quad_strength','Kekuatan quadriceps (dinamometer)','strength','{knee,hip}','N atau Nm/kg',null,null,true,true,'Bandingkan LSI dan nilai absolut/BB; LSI bisa melebihkan fungsi','https://pubmed.ncbi.nlm.nih.gov/28355978/'),
 ('hamstring_strength','Kekuatan hamstring (dinamometer)','strength','{knee,hip}','N atau Nm/kg',null,null,true,true,null,null),
 ('hhd_generic','Kekuatan otot (HHD) umum','strength','{shoulder,hip,ankle_foot,elbow_hand,general}','N',null,null,true,true,null,null),
 ('hop_single','Single hop for distance','performance','{knee,ankle_foot}','cm',null,null,true,true,'LSI >=90% umum dipakai, bukti prediktif beragam','https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7018781/'),
 ('hop_triple','Triple hop for distance','performance','{knee,ankle_foot}','cm',null,null,true,true,null,'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7018781/'),
 ('hop_crossover','Crossover hop for distance','performance','{knee,ankle_foot}','cm',null,null,true,true,null,'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7018781/'),
 ('hop_timed6m','6 m timed hop','performance','{knee,ankle_foot}','detik',null,null,false,true,null,'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7018781/'),
 ('less','Landing Error Scoring System (LESS)','performance','{knee,ankle_foot}','poin',null,null,false,false,'Contoh ambang baterai Kyritsis: <5','https://pubmed.ncbi.nlm.nih.gov/27423208/'),
 ('ybalance','Y-Balance Test','performance','{knee,ankle_foot,hip}','cm / %',null,null,true,true,null,null),
 ('chair_stand_30s','30-s chair stand (OARSI core)','performance','{knee,hip}','repetisi',null,null,true,false,'OARSI core set','https://ourarchive.otago.ac.nz/esploro/outputs/journalArticle/OARSI-recommended-performance-based-tests-to-assess/9926516874901891'),
 ('walk_4x10m','40 m fast-paced walk (OARSI core)','performance','{knee,hip}','detik',null,null,false,false,'OARSI core set','https://ourarchive.otago.ac.nz/esploro/outputs/journalArticle/OARSI-recommended-performance-based-tests-to-assess/9926516874901891'),
 ('stair_climb','Stair climb test (OARSI core)','performance','{knee,hip}','detik',null,null,false,false,'OARSI core set','https://ourarchive.otago.ac.nz/esploro/outputs/journalArticle/OARSI-recommended-performance-based-tests-to-assess/9926516874901891'),
 ('tug','Timed Up and Go','performance','{knee,hip,spine,ankle_foot}','detik',null,null,false,false,null,null),
 ('sixmwt','6-minute walk test','performance','{knee,hip,spine}','meter',null,null,true,false,null,null),
 ('koos','KOOS','prom','{knee}','skor 0-100',0,100,true,false,null,null),
 ('ikdc','IKDC subjektif','prom','{knee}','skor 0-100',0,100,true,false,'SCB 12 bln ~85 (satu studi, populasi ACLR)','https://pmc.ncbi.nlm.nih.gov/articles/PMC9083051'),
 ('lysholm','Lysholm','prom','{knee}','skor 0-100',0,100,true,false,'PASS ~85; SCB 12 bln ~88 (satu studi)','https://pmc.ncbi.nlm.nih.gov/articles/PMC9083051'),
 ('tegner','Tegner (level aktivitas)','prom','{knee}','skor 0-10',0,10,true,false,'SCB 12 bln ~6,5 (satu studi)','https://pmc.ncbi.nlm.nih.gov/articles/PMC9083051'),
 ('acl_rsi','ACL-RSI (kesiapan psikologis)','psychological','{knee}','skor 0-100',0,100,true,false,'Baterai Kyritsis >56; SCB 12 bln ~64 (satu studi)','https://pmc.ncbi.nlm.nih.gov/articles/PMC9083051'),
 ('hoos','HOOS','prom','{hip}','skor 0-100',0,100,true,false,null,null),
 ('harris_hip','Harris Hip Score','prom','{hip}','skor 0-100',0,100,true,false,'Pita umum: >=90 baik sekali; skema bisa berbeda','https://pmc.ncbi.nlm.nih.gov/articles/PMC10293490'),
 ('ases','ASES shoulder','prom','{shoulder}','skor 0-100',0,100,true,false,null,null),
 ('constant','Constant-Murley','prom','{shoulder}','skor 0-100',0,100,true,false,null,null),
 ('sst','Simple Shoulder Test','prom','{shoulder}','skor 0-12',0,12,true,false,null,null),
 ('odi','Oswestry Disability Index','prom','{spine}','%',0,100,false,false,'Pasca bedah lumbar: ODI <25 ~PASS; MCID fusi ~12,8 (studi tunggal)','https://pubmed.ncbi.nlm.nih.gov/36122296/'),
 ('atrs','Achilles tendon Total Rupture Score','prom','{ankle_foot}','skor 0-100',0,100,true,false,null,'https://pubmed.ncbi.nlm.nih.gov/24013347/'),
 ('faam','Foot and Ankle Ability Measure','prom','{ankle_foot}','%',0,100,true,false,null,null),
 ('heel_rise','Heel-rise test (repetisi)','performance','{ankle_foot}','repetisi',null,null,true,true,null,'https://pmc.ncbi.nlm.nih.gov/articles/7076581'),
 ('dash','QuickDASH','prom','{shoulder,elbow_hand}','skor 0-100',0,100,false,false,null,null),
 ('tsk11','Tampa Scale of Kinesiophobia (TSK-11)','psychological','{general}','skor 11-44',11,44,false,false,null,null)
on conflict (code) do nothing;
