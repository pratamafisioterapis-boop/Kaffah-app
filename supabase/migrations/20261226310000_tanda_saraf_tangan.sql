-- Saraf tangan dan lengan punya daftar tanda waspada sendiri. Sebelumnya memakai r20 bersama saraf kaki,
-- sehingga pasien carpal tunnel ikut membaca "sulit kencing" dan nyeri malam (padahal itu keluhan khas carpal tunnel).
-- Kalimatnya diambil dari daftar yang sudah ada: saraf (r20), tangan (r19), dan leher (r13).
-- Yang dekat leher (brachial plexus, scalenus, thoracic outlet) sengaja tetap r20. SOAP tersimpan tidak disentuh.
-- Mengembalikan: update diagnosis_education set red_list = 'r20' where red_list = 'r30'; delete from education_lists where id = 'r30';
insert into public.education_lists (id, kind, items) values
('r30','red',array['Kelemahan yang cepat memburuk atau kedua sisi terkena.','Jari atau tangan pucat, biru, dingin, atau kesemutan menetap.','Sulit berjalan atau tangan makin kikuk.','Luka yang tidak terasa atau sulit sembuh pada area yang baal.'])
on conflict (id) do update set kind = excluded.kind, items = excluded.items;

update public.diagnosis_education set red_list = 'r30'
where red_list = 'r20' and diagnosis_key in ('carpal tunnel syndrome', 'cubital tunnel syndrome', 'ulnar nerve lesion', 'radial nerve lesion',
  'radial tunnel syndrome', 'axillary nerve lesion', 'suprascapular nerve entrapment', 'long thoracic nerve palsy');
