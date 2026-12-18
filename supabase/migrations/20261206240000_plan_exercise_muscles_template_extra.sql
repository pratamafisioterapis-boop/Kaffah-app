-- Tag otot untuk latihan yang dipakai di template fase pasca-operasi tetapi belum bertag (SX*, BW01, PP01, dll.).
-- Tanpa tag, program latihan otomatis tidak bisa menjaga keseimbangan otot dan filter otot tidak menemukannya.
-- USULAN: tinjau terapis. Latihan pasif (SX01-SX03: heel prop, prone passive flexion, mobilisasi patella) sengaja dikosongkan.
-- Hanya mengisi latihan yang tag utamanya masih kosong; tidak menimpa yang sudah diisi.
update public.plan_exercises p
set muscles_primary = v.pri, muscles_secondary = v.sec
from (values
('AN01','{Gluteus maximus}'::text[],'{Hamstring,Erector spinae}'::text[]),
('BW01','{Peroneal,Tibialis anterior,Betis}'::text[],'{}'::text[]),
('CB01','{Gluteus medius,Hip rotator}'::text[],'{}'::text[]),
('CG01','{Quadriceps,Gluteus maximus}'::text[],'{Adduktor,Gluteus medius}'::text[]),
('CK01','{Quadriceps,Gluteus maximus}'::text[],'{Hamstring,Hip flexor}'::text[]),
('CZ01','{Gluteus medius,Quadriceps}'::text[],'{Hamstring,Peroneal}'::text[]),
('DA01','{Hamstring,Gluteus maximus}'::text[],'{Erector spinae,Gluteus medius}'::text[]),
('DF01','{Quadriceps,Gluteus maximus}'::text[],'{Gluteus medius}'::text[]),
('DG01','{Quadriceps,Gluteus maximus}'::text[],'{Hip flexor,Gluteus medius}'::text[]),
('DH01','{Quadriceps,Gluteus maximus,Betis}'::text[],'{}'::text[]),
('DJ01','{Gluteus medius,Quadriceps}'::text[],'{Gluteus maximus}'::text[]),
('DL01','{Betis}'::text[],'{}'::text[]),
('DM01','{Betis,Tibialis anterior}'::text[],'{}'::text[]),
('GL01','{Gluteus maximus}'::text[],'{Hamstring}'::text[]),
('LE01','{Betis}'::text[],'{}'::text[]),
('LU01','{Quadriceps,Gluteus maximus}'::text[],'{Hamstring}'::text[]),
('PP01','{Gluteus maximus,Hamstring}'::text[],'{Erector spinae}'::text[]),
('SX04','{Adduktor}'::text[],'{}'::text[]),
('SX05','{Gluteus medius}'::text[],'{Hip rotator}'::text[]),
('SX06','{Hip flexor,Quadriceps}'::text[],'{}'::text[]),
('SX07','{Hamstring}'::text[],'{}'::text[]),
('SX08','{Quadriceps}'::text[],'{}'::text[]),
('SX09','{Hip flexor}'::text[],'{Quadriceps}'::text[]),
('SX10','{Hip flexor}'::text[],'{}'::text[]),
('SX11','{Betis}'::text[],'{}'::text[]),
('SX12','{Gluteus medius,Gluteus maximus}'::text[],'{Hip flexor,Adduktor}'::text[]),
('SX13','{Gluteus medius}'::text[],'{Peroneal,Quadriceps}'::text[]),
('SX14','{Quadriceps,Gluteus medius}'::text[],'{Gluteus maximus}'::text[]),
('SX15','{Quadriceps,Gluteus maximus}'::text[],'{Hamstring}'::text[]),
('SX16','{Quadriceps,Gluteus maximus}'::text[],'{Hamstring}'::text[]),
('SX17','{Quadriceps,Gluteus maximus}'::text[],'{Adduktor,Hamstring}'::text[]),
('SX18','{Quadriceps}'::text[],'{Gluteus maximus,Gluteus medius}'::text[]),
('SX19','{Quadriceps}'::text[],'{}'::text[]),
('SX20','{Quadriceps,Gluteus maximus}'::text[],'{Peroneal,Gluteus medius}'::text[]),
('SX21','{Gluteus medius,Gluteus maximus,Quadriceps}'::text[],'{Adduktor}'::text[]),
('SX22','{Quadriceps,Gluteus maximus}'::text[],'{Hamstring,Hip flexor}'::text[]),
('SX23','{Quadriceps,Gluteus maximus}'::text[],'{Obliques,Hip flexor}'::text[]),
('SX24','{Quadriceps,Gluteus maximus,Betis}'::text[],'{Gluteus medius}'::text[]),
('SX25','{Quadriceps,Gluteus medius,Betis}'::text[],'{Hamstring,Gluteus maximus}'::text[]),
('SX26','{Quadriceps,Gluteus maximus,Betis}'::text[],'{Hip flexor}'::text[]),
('SX27','{Quadriceps,Gluteus medius,Betis}'::text[],'{}'::text[]),
('SX28','{Gluteus maximus}'::text[],'{Hamstring}'::text[]),
('VS04','{Gluteus medius,Peroneal}'::text[],'{Otot kaki}'::text[])
) as v(id, pri, sec)
where p.id = v.id and p.clinic_id is null and cardinality(p.muscles_primary) = 0;
