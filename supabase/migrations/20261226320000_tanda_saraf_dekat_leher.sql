-- Brachial plexus, scalenus, dan thoracic outlet ikut daftar tanda waspada saraf tangan dan lengan (r30), keputusan pemilik klinik 26 Des 2026.
-- Yang hilang untuk ketiganya: "sulit kencing" dan nyeri malam. "Sulit berjalan atau tangan makin kikuk" tetap ada di r30.
-- Diagnosa leher sendiri (r13) tidak berubah. SOAP tersimpan tidak disentuh.
-- Mengembalikan: update diagnosis_education set red_list = 'r20' where diagnosis_key in ('brachial plexus injury', 'scalenus syndrome', 'thoracic outlet syndrome');
update public.diagnosis_education set red_list = 'r30'
where red_list = 'r20' and diagnosis_key in ('brachial plexus injury', 'scalenus syndrome', 'thoracic outlet syndrome');
