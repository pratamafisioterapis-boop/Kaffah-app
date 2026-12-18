-- Tambah diagnosa "Joint stiffness" (M25.6) dan "Calcaneal bursitis" (M71.8) beserta template
-- Subjective & Objective SOAP, di layanan "Musculoskeletal Treatment" setiap klinik.
-- Aman dijalankan ulang (dilewati bila diagnosa sudah ada di layanan itu).
with t(label, icd, subj, obj) as (values
($n$Joint stiffness$n$, $n$M25.6$n$,
$t$Pasien datang dengan keluhan kaku pada sendi (.....) sisi (kanan/kiri) yang dirasakan sejak (.....) hari/minggu/bulan yang lalu. Keluhan timbul secara (mendadak/bertahap), dipicu oleh (.....), dan sejak itu (membaik/menetap/memburuk/hilang-timbul). Kekakuan paling terasa (pagi hari/setelah duduk lama/setelah istirahat) dan berlangsung selama (.....) menit. Pasien merasa kesulitan saat (menggerakkan sendi/berjalan/naik tangga/mengangkat tangan/berjongkok). Kekakuan (membaik/tidak membaik) setelah sendi digerakkan. Nyeri (terasa/tidak terasa) pada sendi tersebut, terasa (tajam/tumpul/terbakar/berdenyut), serta (menjalar/tidak menjalar) ke (.....). Keluhan bertambah saat (.....) dan berkurang saat (.....).

(Terdapat/Tidak terdapat) bengkak, kemerahan, hangat, atau demam pada area tersebut. Pasien (pernah/belum pernah) mengalami keluhan serupa dan (memiliki/tidak memiliki) riwayat cedera, patah tulang, imobilisasi/gips, operasi, atau penyakit penyerta (diabetes/rematik/gout/osteoartritis) berupa (.....). Pengobatan atau terapi sebelumnya berupa (.....) dengan hasil (membaik/tidak membaik). Dalam aktivitas sehari-hari pasien bekerja sebagai (.....) dengan aktivitas dominan (.....). Pasien berharap (.....).$t$,
$t$Inspeksi
- (Ditemukan/Tidak ditemukan) pembengkakan, kemerahan, atau deformitas pada sendi (.....) (kanan/kiri).
- (Ditemukan/Tidak ditemukan) atrofi otot di sekitar sendi.
- Postur dan gaya gerak tampak (normal/kompensasi/antalgik).
Palpasi
- (Ditemukan/Tidak ditemukan) peningkatan suhu lokal.
- (Ditemukan/Tidak ditemukan) peningkatan ketegangan otot dan jaringan lunak sekitar sendi.
- Nyeri tekan pada (.....) (Ada/Tidak ada).
Pemeriksaan Gerak
Gerak aktif sendi (.....) : (.....) derajat, nyeri (Ada/Tidak ada)
Gerak pasif sendi (.....) : (.....) derajat, nyeri (Ada/Tidak ada)
Pola kapsuler : (Ada/Tidak ada)
End-feel : (lunak/keras/kosong/spasme)
Joint play / gerak aksesori : (hipomobile/normal/hipermobile)
Kekuatan Otot
Kekuatan otot penggerak sendi (0-5) : (.....)
Tes Fungsional
Kemampuan aktivitas fungsional (.....) : (mandiri/dibantu)
Tes Spesifik
Pemanjangan otot sekitar sendi : (.....)
Pengukuran
NPRS : (.....)/10
Lingkar sendi : (.....) cm
Skor fungsional (sesuai regio sendi) : (.....)$t$),
($n$Calcaneal bursitis$n$, $n$M71.8$n$,
$t$Pasien datang dengan keluhan nyeri pada tumit sisi (belakang/bawah) (kanan/kiri) yang dirasakan sejak (.....) hari/minggu/bulan yang lalu. Keluhan timbul secara (mendadak/bertahap), dipicu oleh (.....), dan sejak itu (membaik/menetap/memburuk/hilang-timbul). Keluhan dirasakan bertambah saat (berjalan/berdiri lama/berlari/berjinjit/menggunakan sepatu tertutup) dan berkurang saat (istirahat/melepas sepatu). Pasien merasa kesulitan saat (berjalan/berdiri lama/berlari/naik tangga). Nyeri terasa (tajam/tumpul/terbakar/berdenyut), serta (menjalar/tidak menjalar) ke (.....). Keluhan terutama terasa pada (pagi/siang/malam) hari.

(Terdapat/Tidak terdapat) bengkak, kemerahan, hangat, atau demam pada area tumit. Pasien (pernah/belum pernah) mengalami keluhan serupa dan (memiliki/tidak memiliki) riwayat cedera, tekanan sepatu berulang, operasi, atau penyakit penyerta (gout/rematik/diabetes) berupa (.....). Dalam aktivitas sehari-hari, pasien berdiri atau berjalan selama (.....) jam per hari dengan alas kaki berupa (.....), serta rutin melakukan olahraga berupa (.....). Pengobatan atau terapi sebelumnya berupa (.....) dengan hasil (membaik/tidak membaik). Pasien berharap (.....).$t$,
$t$Inspeksi
- (Ditemukan/Tidak ditemukan) pembengkakan, kemerahan, atau benjolan pada tumit (kanan/kiri).
- Arkus kaki tampak (normal/flat/cavus).
- Alignment tumit tampak (netral/valgus/varus).
- Gaya jalan tampak (normal/antalgik).
Palpasi
- Nyeri tekan pada (bursa retrokalkaneal/bursa subkutan tumit/perlekatan tendon Achilles/tuberositas kalkaneus) (kanan/kiri).
- (Ditemukan/Tidak ditemukan) peningkatan suhu lokal.
- (Ditemukan/Tidak ditemukan) peningkatan ketegangan otot betis dan tendon Achilles.
Pemeriksaan Gerak
Dorsofleksi pergelangan kaki : (.....) derajat, nyeri (Ada/Tidak ada)
Plantarfleksi pergelangan kaki : (.....) derajat, nyeri (Ada/Tidak ada)
Inversi : (.....) derajat, nyeri (Ada/Tidak ada)
Eversi : (.....) derajat, nyeri (Ada/Tidak ada)
End-feel : (lunak/keras/kosong/spasme)
Kekuatan Otot
Kekuatan dorsofleksi (0-5) : (.....)
Kekuatan plantarfleksi (0-5) : (.....)
Tes Fungsional
Single leg heel raise : (.....) repetisi
Single leg stance : (.....) detik
Tes Spesifik
Squeeze test kalkaneus : (Positif/Negatif)
Nyeri dorsofleksi pasif (kompresi bursa) : (Positif/Negatif)
Thompson test : (Positif/Negatif)
Dorsofleksi ankle lutut ekstensi : (.....) derajat
Pengukuran
NPRS : (.....)/10
FAAM : (.....)%$t$)
)
insert into public.operational_options
  (category, label, is_active, parent_id, clinic_id, icd10_code, icd_verified, subjective_template, objective_template)
select 'diagnosa', t.label, true, p.id, p.clinic_id, t.icd, false, t.subj, t.obj
from public.operational_options p
cross join t
where p.label = 'Musculoskeletal Treatment'
  and p.id in (select distinct parent_id from public.operational_options where category = 'diagnosa' and parent_id is not null)
  and exists (select 1 from public.operational_options x where x.parent_id = p.id and x.category = 'diagnosa' and x.label = 'Plantar fasciitis')
  and not exists (select 1 from public.operational_options d where d.parent_id = p.id and d.category = 'diagnosa' and lower(d.label) = lower(t.label));
