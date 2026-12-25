// Percakapan terapis dan pasien (karangan, bukan pasien asli) untuk menguji "Rekam anamnesis".
// Dipakai oleh test-percakapan-anamnesis.mjs.
// BARU: [nama, percakapan, yang wajib tertulis, yang tidak boleh tertulis]
export const BARU = [
['LBP kantor',`Selamat siang Bu, saya fisioterapisnya, keluhannya apa hari ini
ini Pak, punggung bawah saya nyeri
sudah berapa lama Bu
kurang lebih tiga bulan
awalnya kenapa
nggak tahu ya Pak, pelan-pelan aja muncul
nyerinya seperti apa
pegal gitu Pak kadang kayak ditusuk
menjalar ke kaki nggak Bu
nggak sih, di situ aja
kalau skala nol sampai sepuluh berapa Bu
enam lah
apa yang bikin tambah sakit
kalau duduk lama di kantor sama nunduk
yang bikin enakan
kalau tiduran sama dikompres hangat
ada riwayat darah tinggi atau gula
nggak ada dua-duanya
sudah pernah ke dokter
belum pernah Pak
kerjanya apa Bu
saya karyawan swasta`,
[/punggung bawah/,/3 bulan/,/bertahap/,/pegal/,/ditusuk/,/6 dari 10/,/duduk lama/,/membungkuk/,/berbaring/,/kompres hangat/,/[Tt]idak ada riwayat hipertensi/,/tidak ada riwayat diabetes/i,/karyawan swasta/],
[/memiliki riwayat[^.]*(hipertensi|diabetes)/,/hingga ke kaki/,/dijalani:[^.]*dokter/,/secara mendadak/]],
['lutut OA',`Ibu sakitnya di sebelah mana
lutut Mas, dua-duanya
mana yang lebih sakit
yang kanan lebih sakit
sudah lama Bu
udah setahun lebih
kalau pagi kaku nggak
iya kaku kalau bangun tidur
lutunya bengkak nggak
kadang bengkak
naik tangga gimana
naik tangga sakit, turun lebih sakit
bisa jongkok Bu
nggak bisa
sholatnya
sholat duduk di kursi
berapa nilai sakitnya sepuluh paling sakit
tujuh
sudah minum obat apa
minum obat dari dokter
ada penyakit lain
kolesterol sama asam urat
pernah jatuh
nggak pernah`,
[/lutut kanan dan kiri/,/sisi kanan/,/1 tahun/,/kaku/,/bengkak/,/naik tangga/,/jongkok/,/7 dari 10/,/konsumsi obat/,/kolesterol/,/asam urat/,/[Tt]idak ada riwayat jatuh/],
[/memiliki riwayat[^.]*jatuh/,/(?:^|[^a-z])tidak ada bengkak/i]],
['ankle sprain',`kenapa Mas kakinya
keseleo Mas main futsal
kapan
tadi malam
yang mana kanan atau kiri
kanan
pergelangannya ya
iya pergelangan kaki
bengkak nggak
bengkak
bisa jalan
bisa tapi pincang
bunyi nggak waktu keseleo
nggak ada bunyi
sakitnya berapa
delapan
kalau diinjak
sakit banget
sudah dipijat
belum, cuma dikompres es
pernah keseleo sebelumnya
pernah tahun lalu`,
[/pergelangan kaki/,/kanan/,/terkilir/,/bengkak/,/pincang/,/8 dari 10/,/tadi malam/],
[/mengeluhkan[^.]*bunyi/,/dijalani:[^.]*pijat/,/(?:^|[^a-z])tidak ada bengkak/i]],
['frozen shoulder',`Bapak keluhannya
bahu kiri saya kaku nggak bisa diangkat
sejak kapan Pak
lima bulan yang lalu
ada jatuh sebelumnya
nggak ada
malam sakit nggak
sakit kalau miring kiri
jadi tidurnya terganggu
iya susah tidur
pakai baju bisa
susah pakai baju
diabetes ada Pak
ada, sudah sepuluh tahun
rutin minum obat
rutin
skala nyerinya Pak
malam delapan, siang empat`,
[/bahu kiri/,/kaku/,/5 bulan/,/miring ke kiri/,/tidur/,/berpakaian/,/memiliki riwayat[^.]*diabetes/,/8/],
[/memiliki riwayat[^.]*jatuh/,/setelah jatuh/,/NRS\):\*\* 4/,/bulan[^.]*10 tahun/]],
['HNP menjalar',`gimana Bu ceritanya
pinggang saya sakit terus kaki kiri kesemutan
sampai mana kesemutannya
sampai telapak kaki
kakinya lemas nggak
nggak lemas
BAB BAK lancar Bu
lancar
demam nggak
nggak
ini sejak kapan
sejak bulan Oktober
habis ngapain
habis angkat ember
sudah MRI
sudah, katanya saraf kejepit
operasi nggak disarankan
disarankan tapi saya takut
nilai nyerinya
lima
batuk sakit nggak
iya batuk sakit`,
[/pinggang/,/kesemutan/,/Oktober/,/mengangkat ember/,/MRI/,/5 dari 10/,/batuk/,/[Tt]idak ada[^.]*demam/,/tidak ada gangguan BAB\/BAK/i],
[/mengeluhkan[^.]*kelemahan/,/dijalani:[^.]*operasi/,/mengeluhkan[^.]*demam/]],
['leher laptop',`keluhan utamanya apa Mbak
leher sama pundak kanan pegal
berapa lama
dua minggu
kerjanya di depan komputer ya
iya admin
pusing nggak
sering pusing
kesemutan ke tangan
nggak
nengok sakit
nengok kanan sakit
kalau dipijat gimana
enakan
nyerinya angka berapa
empat
target Mbak apa
bisa kerja lagi tanpa sakit`,
[/leher/,/bahu/,/pegal/,/2 minggu/,/pusing/,/menoleh/,/pijat/,/4 dari 10/,/[Tt]idak ada kesemutan/,/admin/],
[/mengeluhkan[^.]*kesemutan/]],
['pasca stroke',`yang sakit bapaknya ya Bu
iya suami saya, habis stroke
kapan strokenya
enam bulan lalu
lemahnya sebelah mana
tangan kiri sama kaki kiri lemah
sudah bisa jalan
belum bisa jalan sendiri
bicara lancar
bicaranya pelo
ada darah tinggi
ada darah tinggi
jantung
jantung nggak ada
pernah fisioterapi
pernah di rumah sakit`,
[/kelemahan/,/tangan kiri/,/kaki kiri/,/pelo/,/berjalan/,/hipertensi/,/stroke/i],
[/memiliki riwayat[^.]*jantung/,/tidak ada riwayat hipertensi/i]],
['plantar',`sakit apa Pak
tumit kiri
kapan paling sakit
pagi pas bangun tidur langkah pertama
terus kalau dibawa jalan
agak mendingan
berdiri lama gimana
berdiri lama sakit lagi
sudah berapa bulan
dua bulan
nyerinya berapa
enam
olahraga apa Pak
lari tiap minggu
gula darah tinggi nggak
nggak normal kok
pernah suntik
belum pernah suntik`,
[/tumit kiri/,/2 bulan/,/bangun tidur/,/berdiri lama/,/6 dari 10/,/[Tt]idak ada riwayat diabetes/],
[/memiliki riwayat[^.]*diabetes/,/dijalani:[^.]*suntik/]],
['CTS',`tangannya kenapa Bu
tangan kanan kebas Mas jari-jarinya
malam hari lebih terasa
iya malam sering kebangun
sudah lama
setengah tahun
kerjaannya
penjahit
menggenggam susah
iya susah genggam
sakit nggak
sakit sedikit, tiga lah
lehernya sakit
leher nggak sakit
hamil Bu
nggak`,
[/tangan kanan/,/kebas/,/6 bulan/,/penjahit/,/menggenggam/,/malam/],
[/nyeri pada leher/,/hamil/]],
['pasca ACL',`operasinya kapan Mas
tiga minggu lalu operasi ACL lutut kanan
sekarang keluhannya
bengkak sama kaku
nyerinya berapa
kalau ditekuk lima, diam satu
demam atau lukanya bernanah
nggak ada demam nggak ada nanah
jalan pakai apa
pakai kruk dua
targetnya
main bola lagi`,
[/lutut kanan/,/operasi/,/3 minggu/,/bengkak/,/kaku/,/[Tt]idak ada demam/,/sepak bola/,/5/],
[/mengeluhkan[^.]*demam/,/NRS\):\*\* 1/]],
['red flag kanker',`sakitnya di mana Pak
pinggang tengah
sudah berapa lama
sebulan ini
kalau istirahat hilang
nggak hilang, malam malah tambah sakit
berat badannya turun
turun tujuh kilo
nafsu makan
berkurang
pernah sakit kanker
pernah kanker prostat
kakinya lemas
dua-duanya lemas
kencing gimana Pak
susah kencing`,
[/pinggang/,/1 bulan/,/malam/,/penurunan berat badan/,/kanker/,/kelemahan/,/BAB\/BAK/],
[/berkurang dengan istirahat/,/[Tt]idak ada[^.]*(penurunan berat|BAB)/,/Tidak ada riwayat kanker/]],
['trigger ragu',`ada kesemutan nggak Bu
hmm kayaknya nggak deh
kalau kebas
kadang-kadang
lokasinya
di jari manis sama kelingking kiri
siku sakit nggak
siku kiri kalau ditekan sakit
dari kapan
baru semingguan
pernah kebentur
iya pernah kebentur meja`,
[/kebas/,/siku kiri/,/1 minggu/,/ditekan/,/terbentur/],
[/mengeluhkan[^.]*kesemutan/,/keluhan kesemutan/]],
['olahraga hamstring',`ceritain Mas gimana kejadiannya
lagi sprint tiba-tiba paha belakang kanan ketarik
kapan itu
tiga hari lalu
sempat bunyi pop
nggak
memar nggak
ada memar
jalan sakit
jalan masih sakit
skala
tujuh
pernah cedera di situ
belum pernah
sudah diapain
dikompres es aja`,
[/paha/,/kanan/,/mendadak/,/3 hari/,/memar/,/berjalan/,/7 dari 10/,/[Tt]idak ada riwayat cedera/],
[/memiliki riwayat[^.]*cedera/,/mengeluhkan[^.]*bunyi/]],
['ortu anak',`anaknya kenapa Bu
anak saya umur 3 tahun belum bisa bicara jelas, jalannya jinjit
lahirnya normal
normal
pernah kejang
pernah sekali waktu demam
sudah ke dokter anak
sudah`,
[/dokter/,/jinjit/],
[/sejak 3 tahun/]],
['bahu badminton',`apa yang dirasakan
bahu kanan nyeri kalau smash
main badminton ya
iya seminggu tiga kali
mulai kapan sakitnya
sejak sebulan lalu
angkat tangan ke atas sakit
sakit
malam ganggu tidur nggak
nggak ganggu
kesemutan
nggak ada
berapa dari sepuluh
lima dari sepuluh
sudah diobati
dipijat sekali malah tambah sakit`,
[/bahu kanan/,/1 bulan/,/mengangkat/,/5 dari 10/,/[Tt]idak ada kesemutan/,/tambah sakit|bertambah setelahnya/],
[/sejak 1 minggu/,/berkurang dengan pijat/,/mengeluhkan[^.]*kesemutan/]],
['ibu pinggang angkat jemuran',`permisi Bu silakan duduk dulu
makasih Mas
jadi apa yang bisa dibantu Bu
ini lho Mas pinggang kiri saya nyeri
dari kapan Bu nyerinya
sudah empat harian
sebelumnya ngapain Bu
habis ngangkat jemuran basah
langsung sakit atau pelan-pelan
langsung sakit
kalau dibuat nunduk
aduh sakit
rebahan enakan nggak
enakan
kakinya ada kesemutan
nggak ada Mas
nyerinya kalau dinilai satu sampai sepuluh
delapan kayaknya
sudah minum apa
minum obat warung aja
ada darah tinggi Bu
ada tapi terkontrol
operasi pernah
pernah operasi caesar`,
[/pinggang kiri/,/4 hari/,/mengangkat jemuran/,/mendadak/,/membungkuk/,/berbaring/,/[Tt]idak ada kesemutan/,/8 dari 10/,/konsumsi obat/,/hipertensi/,/operasi/],
[/mengeluhkan[^.]*kesemutan/,/tidak ada riwayat hipertensi/i,/secara bertahap/]],
['bapak lutut banjar',`kenapa Pak lututnya
lutut kanan ulun sakit
sudah lawas kah
sudah setengah tahun
bila naik tangga sakit lah
inggih sakit
kalau duduk
kalau duduk kada sakit
bangun dari duduk
nah itu sakit
bunyi krek krek kah
ada bunyi
bengkak
kada bengkak
sudah periksa ke dokter
sudah difoto rontgen katanya pengapuran
obatnya
diberi obat sama dokter
nilai sakitnya berapa pian
lima atau enam`,
[/lutut kanan/,/6 bulan/,/naik tangga/,/bangkit dari duduk/,/bunyi/,/[Tt]idak ada bengkak/,/rontgen/,/pengapuran/,/5/],
[/mengeluhkan[^.]*bengkak/,/bertambah saat[^.]*(?<!dari )\bduduk(?:,| dan|\.)/]],
['leher salah bantal',`apa keluhannya Mbak
leher saya nggak bisa nengok
ke arah mana
ke kiri
sejak kapan
tadi pagi bangun tidur
salah bantal ya
kayaknya iya salah bantal
sakitnya sampai mana
sampai bahu kiri
tangan kebas nggak
nggak sama sekali
pusing atau mual
nggak ada
skala sakitnya
tujuh lah Mas
sudah dikasih apa
dikasih koyo aja`,
[/leher/,/menoleh/,/tadi pagi/,/salah posisi tidur/,/bahu kiri/,/[Tt]idak ada kebas/,/tidak ada pusing/i,/tidak ada mual/i,/7 dari 10/],
[/mengeluhkan[^.]*(pusing|mual|kebas)/]],
['siku tenis',`selamat sore Pak ada yang bisa saya bantu
siku kanan luar sakit Pak
aktivitasnya apa Pak
saya main tenis seminggu dua kali
kapan mulai sakit
kurang lebih enam minggu
memeras handuk sakit
sakit banget
buka tutup botol
sakit juga
angkat gelas
itu juga sakit
istirahat hilang nggak
berkurang kalau istirahat
kesemutan ke jari
tidak
pernah disuntik
pernah disuntik sekali dua bulan lalu
hasilnya
enakan sebentar terus kambuh
nyerinya nol sampai sepuluh
enam`,
[/siku kanan/,/6 minggu/,/memeras/,/botol/,/mengangkat gelas/,/istirahat/,/[Tt]idak ada kesemutan/,/suntikan/,/6 dari 10/],
[/sejak 2 bulan/,/mengeluhkan[^.]*kesemutan/,/sejak 1 minggu/]],
['pasca operasi lutut',`gimana Pak setelah operasi
masih kaku lututnya
yang kiri ya Pak
iya kiri
operasi apa Pak waktu itu
operasi ganti sendi lutut
sudah berapa lama operasinya
lima minggu
bisa jalan
bisa pakai walker
naik tangga
belum bisa
lukanya kering
sudah kering
ada demam
nggak ada
bengkak
masih bengkak sedikit
malam bisa tidur
kadang kebangun karena nyeri
nyerinya berapa
empat
ada penyakit gula
ada gula sama darah tinggi`,
[/lutut kiri/,/kaku/,/operasi/,/5 minggu/,/naik tangga/,/[Tt]idak ada demam/,/bengkak/,/4 dari 10/,/diabetes/,/hipertensi/],
[/tidak ada bengkak/i,/tidak ada riwayat (diabetes|hipertensi)/i,/mengeluhkan[^.]*demam/]],
['saraf wajah',`kenapa Bu mukanya
muka saya mencong sebelah kanan
kapan kejadiannya
tiga hari yang lalu bangun tidur
ada nyeri
nggak nyeri
mata bisa nutup
nggak bisa nutup rapat
minum bocor
iya bocor
tangan kaki lemah nggak
nggak lemah
darah tinggi
nggak punya
sebelumnya kena angin
iya semalaman kena kipas
sudah ke dokter saraf
sudah dikasih obat`,
[/3 hari/,/wajah|muka/,/[Tt]idak ada kelemahan/,/dokter saraf/,/[Tt]idak ada riwayat hipertensi/],
[/keluhan nyeri/,/mengeluhkan[^.]*kelemahan/,/memiliki riwayat[^.]*hipertensi/]],
['pinggang hamil',`berapa bulan hamilnya Bu
tujuh bulan
keluhannya di mana
pinggang bawah sama bokong kanan
sejak kapan
sejak hamil enam bulan
kapan paling terasa
kalau balik badan di kasur sama berdiri lama
yang mengurangi
kalau miring kiri
kakinya bengkak
iya kaki bengkak
nyeri menjalar
sampai paha
skalanya
enam`,
[/punggung bawah|pinggang bawah/,/bokong kanan/,/berdiri lama/,/miring ke kiri/,/bengkak/,/menjalar/,/6 dari 10/],
[/sejak 7 bulan/]],
['bahu jatuh motor',`ceritanya gimana Mas
saya jatuh dari motor bahu kiri kebentur
kapan jatuhnya
seminggu yang lalu
langsung nggak bisa gerak
masih bisa tapi sakit
sudah rontgen
sudah nggak ada patah
sekarang ngangkat tangan
cuma sampai sedada sakit
tidur gimana
nggak bisa miring kiri
memar
masih memar
pingsan nggak waktu itu
nggak pingsan
nilainya
gerak tujuh diam tiga`,
[/bahu kiri/,/jatuh dari motor/,/1 minggu/,/rontgen/,/mengangkat tangan/,/miring ke kiri/,/memar/,/7/],
[/memiliki riwayat[^.]*patah tulang/,/tidak ada memar/i,/NRS\):\*\* 3/]],
['tumit guru',`sakit di mana Bu
telapak kaki kanan dekat tumit
sejak
sejak tiga bulan
Ibu kerjanya
guru SD berdiri terus
waktu bangun pagi gimana
sakit sekali pas nginjak lantai
habis itu
berkurang kalau sudah dibuat jalan
pakai sandal apa di rumah
nggak pakai sandal
berat badan naik ya Bu
iya naik
pernah fisioterapi
belum
kencing manis
nggak ada
angkanya
lima`,
[/telapak kaki kanan|tumit/,/3 bulan/,/guru/,/bangun tidur|pagi/,/menapak/,/5 dari 10/,/[Tt]idak ada riwayat diabetes/,/belum pernah menjalani fisioterapi/],
[/penurunan berat badan/,/dijalani:[^.]*fisioterapi/]],
['punggung mahasiswa',`apa kabar Kak
baik Kak
keluhannya
punggung atas pegal terus sama leher
sudah lama ya
hmm dua bulanan ada
kuliah atau kerja
mahasiswa Kak nugas depan laptop
kerasa banget kapan
kalau ngetik lama
kalau stretching
lumayan enakan
sesak napas nggak
nggak ada
demam batuk
nggak
skala nyeri
tiga
pernah kecelakaan
pernah dulu kecelakaan motor waktu SMA
targetnya apa
biar bisa nugas nyaman`,
[/punggung atas/,/leher/,/pegal/,/2 bulan/,/mahasiswa/,/komputer/,/peregangan/,/tidak ada sesak napas/i,/3 dari 10/,/kecelakaan/],
[/mengeluhkan[^.]*(sesak|demam)/,/setelah kecelakaan/]],
['ralat',`sakitnya di mana Pak
pinggang kanan eh kiri maksudnya
kiri ya
iya kiri
berapa lama
dua eh tiga minggu
penyebabnya
nyangkul di sawah
menjalar
nggak menjalar
kencing lancar
lancar
kerjanya petani
iya petani
sudah diurut
sudah dua kali
hasilnya
nggak ada perubahan
nilai nyeri
enam`,
[/pinggang/,/3 minggu/,/tidak menjalar/,/petani/,/pijat/,/6 dari 10/,/[Tt]idak ada gangguan BAB\/BAK/],
[/pinggang kanan/,/sejak 2 minggu/,/hingga ke/]],
['vertigo rujukan',`dirujuk dokter siapa Bu
dokter THT katanya vertigo
pusingnya berputar
iya berputar
kapan munculnya
kalau noleh sama bangun dari tidur
berapa lama tiap serangan
semenit
mual
mual tapi nggak muntah
telinga berdenging
nggak
sejak kapan Bu
minggu lalu
pernah jatuh
hampir jatuh
kolesterol
tinggi kolesterolnya`,
[/pusing/,/menoleh/,/bangun dari tempat tidur/,/mual/,/1 minggu/,/kolesterol/,/dokter/],
[/memiliki riwayat[^.]*jatuh/,/keluhan nyeri/,/sejak 1 menit/]],
['pinggang sopir',`silakan Pak keluhannya apa ya
pinggang saya Bu sakit kalau nyetir lama
sebelah mana
tengah agak ke kanan
udah berapa lama
udah lama Bu ada setahunan
tiap hari sakitnya
nggak tiap hari kumat-kumatan
kalau lagi kumat skalanya berapa
delapan kalau kumat
sampai ke kaki nggak
kadang sampai bokong
kesemutan kebas ada
kesemutan ada kebas nggak
terus kalau kumat biasanya diapain
dipijat sama minum obat
enakan nggak
enakan sebentar
riwayat jatuh ada nggak
dulu pernah jatuh dari motor
punya penyakit gula
nggak punya
kerjanya sopir truk ya
iya sopir`,
[/pinggang/,/1 tahun/,/menyetir/,/hilang timbul/,/8 dari 10/,/bokong/,/kesemutan/,/pijat/,/konsumsi obat/,/jatuh dari motor/,/[Tt]idak ada riwayat diabetes/,/sopir/],
[/mengeluhkan[^.]*kebas/,/memiliki riwayat[^.]*diabetes/,/setelah jatuh/]],
['jempol menyusui',`tangan mana yang sakit Bu
pergelangan tangan kanan dekat jempol
mulai kapan
sejak gendong bayi dua bulan ini
jadi sakitnya kalau gendong
iya kalau gendong sama ngangkat anak
kalau diam
kalau diam nggak sakit
bengkak nggak di situ
bengkak dikit
pernah diobati
cuma dikompres aja
buka botol susah
susah banget
nyerinya angka
enam
ada alergi obat
alergi amoxicillin`,
[/pergelangan tangan kanan/,/2 bulan/,/menggendong/,/bengkak/,/6 dari 10/,/botol/,/alergi/],
[/tidak ada bengkak/i,/tidak ada riwayat alergi/i]],
['lansia lemah',`ini Ibunya ya Mbak
iya ibu saya nggak bisa jalan sudah sebulan
awalnya kenapa
jatuh di kamar mandi
yang sakit sebelah mana
panggul kiri
sudah dirontgen
sudah katanya patah
dioperasi
sudah dipasang pen
kapan operasinya
dua minggu lalu
sekarang bisa duduk
bisa duduk tapi nggak bisa berdiri
sakit nggak Bu
sakit kalau digerakkan
berapa kira-kira
empat
ada darah tinggi
darah tinggi ada jantung juga ada
demam
nggak`,
[/panggul kiri/,/1 bulan/,/jatuh di kamar mandi/,/rontgen/,/operasi[^.]*2 minggu/,/berdiri/,/digerakkan/,/4 dari 10/,/hipertensi/,/jantung/,/[Tt]idak ada demam/],
[/sejak 2 minggu/,/mengeluhkan[^.]*demam/,/tidak ada riwayat/i]],
['atlet lari betis',`apa yang dikeluhin Kak
betis kanan kram terus kalau lari
dari kapan tuh
dari minggu kemarin
lari berapa kilo
sepuluh kilo
pemanasan nggak sebelumnya
jarang pemanasan
habis lari bengkak
nggak bengkak
ditekan sakit
sakit pas ditekan
skalanya
lima sih
istirahat membaik
membaik kalau istirahat
sebelumnya pernah cedera
pernah keseleo ankle kanan
target
ikut maraton`,
[/betis kanan/,/kram/,/berlari/,/ditekan/,/5 dari 10/,/istirahat/,/[Tt]idak ada bengkak/,/terkilir/],
[/10 dari 10/,/mengeluhkan[^.]*bengkak/]],
['rahang',`keluhan utamanya
rahang kiri bunyi kalau buka mulut
sakit juga
sakit kalau ngunyah
udah lama
tiga bulan
sakit kepala ada
kadang sakit kepala
suka gemeretak gigi
kata suami iya
stres nggak
lagi banyak kerjaan
pernah cabut gigi
pernah bulan lalu
dari nol sampai sepuluh
empat
leher kaku
leher juga kaku`,
[/rahang kiri/,/bunyi/,/mengunyah/,/3 bulan/,/sakit kepala/,/4 dari 10/,/kaku/],
[/sejak 1 bulan/,/tidak ada sakit kepala/i]],
['pasca covid sesak',`kenapa Pak
cepat capek Mas sama sesak
sesaknya kapan
kalau jalan jauh sama naik tangga
sejak kapan
sejak keluar rumah sakit bulan lalu
dirawat berapa hari
sepuluh hari
batuk masih
batuk nggak ada
demam
sudah nggak
nyeri dada
nggak ada nyeri dada
merokok
dulu merokok
ada asma
nggak ada asma`,
[/sesak napas/,/berjalan jauh/,/naik tangga/,/1 bulan/,/demam/,/[Tt]idak ada riwayat asma/],
[/keluhan nyeri/,/sejak 10 hari/,/memiliki riwayat[^.]*asma/,/mengeluhkan[^.]*demam/]],
['lutut remaja',`adiknya kenapa Bu
anak saya lututnya sakit habis main basket
umur berapa
lima belas tahun
lutut yang mana
yang kiri
kapan
kemarin sore
jatuh atau mendarat salah
mendarat salah terus kepelintir
bengkak langsung
langsung bengkak
bisa napak
bisa tapi sakit
goyang nggak rasanya
kayak goyang gitu
sudah dibawa ke mana
belum ke mana-mana
nyerinya
tujuh`,
[/lutut kiri/,/basket/,/kemarin sore/,/terpuntir/,/bengkak/,/goyah/,/7 dari 10/],
[/sejak 15 tahun/,/tidak ada bengkak/i]],
['punggung penyangkalan panjang',`sakitnya di punggung ya Bu
iya punggung tengah
ada demam batuk lama atau berat badan turun
nggak ada semua
kencing sama BAB normal
normal
kakinya kuat
kuat
pernah kanker
nggak pernah
sudah berapa hari
sepuluh harian
gara-gara apa
gara-gara angkat kasur
kalau batuk sakit
nggak
kalau nunduk
sakit
kalau tidur telentang
enak
angka nyerinya
delapan turun jadi lima`,
[/punggung tengah/,/10 hari/,/mengangkat kasur/,/membungkuk/,/telentang/,/[Tt]idak ada demam/,/tidak ada penurunan berat badan/i,/tidak ada gangguan BAB\/BAK/i,/[Tt]idak ada riwayat kanker/,/5 dari 10/],
[/bertambah saat[^.]*batuk/,/mengeluhkan[^.]*(demam|berat)/,/memiliki riwayat kanker/]],
['pns pinggul',`assalamualaikum Pak masuk
waalaikumsalam
apa yang bisa kami bantu Pak
pinggul kanan saya nyeri Mbak
nyerinya kayak apa Pak
nyut-nyutan
muncul sejak kapan
sejak bulan puasa kemarin
lupa ya pastinya
kira-kira tiga bulan lah
pencetusnya
nggak ada pencetus tiba-tiba aja
duduk bersila bisa Pak
susah bersila
naik motor
sakit kalau naik motor lama
tidur miring kanan
nggak bisa sakit
enaknya kalau ngapain
kalau jalan pelan malah enakan
kesemutan sampai kaki ada
nggak ada
skala nyerinya nol sampai sepuluh berapa
enam mungkin
udah pernah ke mana aja
ke dokter ortopedi dirontgen
hasil rontgennya
katanya normal
ada riwayat asam urat
ada asam urat
kerjanya apa Pak
PNS di kantor camat`,
[/pinggul kanan/,/berdenyut/,/3 bulan/,/mendadak/,/bersila/,/mengendarai motor/,/miring ke kanan/,/berjalan/,/[Tt]idak ada kesemutan/,/6 dari 10/,/ortopedi/,/rontgen/,/asam urat/,/PNS/],
[/mengeluhkan[^.]*kesemutan/,/tidak ada riwayat asam urat/i]],
['irt tangan kebas',`Bu ceritanya gimana
tangan kiri saya sering kebas Mas
semua jari atau sebagian
jempol sama telunjuk aja
seringnya kapan Bu
malam sama pas naik motor
udah berapa bulan
hampir setahun
makin lama makin sering nggak
makin sering
nyeri nggak
nyeri juga kadang
skala nyerinya
empat
pegang barang suka jatuh nggak
suka jatuh
ada kencing manis Bu
ibu saya yang kencing manis saya nggak
lehernya ada keluhan
leher nggak ada masalah
kegiatan sehari-hari
ibu rumah tangga nyuci nyetrika
pernah minum vitamin
pernah minum vitamin B`,
[/tangan kiri/,/kebas/,/1 tahun/,/malam/,/mengendarai motor/,/4 dari 10/,/ibu rumah tangga/],
[/memiliki riwayat[^.]*(diabetes|jatuh)/,/nyeri pada leher/]],
['anak sekolah punggung',`kenapa Dek
punggungnya sakit habis angkat galon di sekolah
kapan itu
Senin kemarin
sebelah mana
kiri bawah
bisa bungkuk
bisa tapi sakit
batuk bersin sakit nggak
bersin sakit
nyerinya nyebar
nggak nyebar
angkanya berapa Dek
delapan waktu awal sekarang lima
sudah dikerokin ya
iya dikerokin sama dikasih minyak
sudah minum obat
belum
ada cedera sebelumnya
belum pernah
harapannya
bisa ikut lomba voli`,
[/punggung/,/mengangkat galon/,/membungkuk/,/bersin/,/tidak menjalar/,/5 dari 10/,/voli/,/[Tt]idak ada riwayat cedera/],
[/8 dari 10/,/dijalani:[^.]*konsumsi obat/]],
['pasca kecelakaan',`Mas ini rujukan dari rumah sakit ya
iya dari RSUD
diagnosanya apa
patah tulang paha kanan
kejadiannya kapan
dua bulan yang lalu kecelakaan motor
dipasang pen
iya dipasang pen
sekarang jalannya gimana
pakai tongkat dua
sudah boleh napak
belum boleh napak penuh
lututnya kaku
kaku nggak bisa ditekuk
nyerinya berapa kalau ditekuk
tujuh
kalau istirahat
dua
ada demam atau luka basah
nggak ada demam lukanya sudah kering
tidurnya nyenyak
nyenyak`,
[/2 bulan/,/kecelakaan/,/patah tulang/,/pen/,/lutut/,/kaku/,/ditekuk|menekuk/,/7/,/[Tt]idak ada demam/],
[/mengeluhkan[^.]*demam/,/tidak ada riwayat patah/i,/kesulitan[^.]*tidur/]],
['leher kepala',`keluhannya apa Mbak
sakit kepala belakang sama leher tegang
sering
hampir tiap hari
sejak kapan
sejak kerja dari rumah enam bulan
matanya kabur nggak
nggak
muntah
nggak pernah
enaknya diapain
dipijat enakan
kopi
nggak ngaruh
tensi tinggi
tensi saya rendah
nyerinya kasih angka
lima
bahunya ikut sakit
bahu kanan ikut pegal
kerja di mana
di bank teller`,
[/sakit kepala/,/leher/,/tegang/,/6 bulan/,/pijat/,/5 dari 10/],
[/memiliki riwayat[^.]*hipertensi/]],
['lansia lutut keluarga',`Nenek sakit apa
lututnya sakit dua-duanya
anaknya ya Bu yang nemenin
iya saya anaknya
sudah berapa tahun Nek
lima tahun lebih
kalau berdiri dari kursi sakit
sakit harus pegangan
sholatnya duduk
iya duduk
bengkak nggak lututnya Bu
kadang bengkak kalau kecapekan
pernah disuntik lutut
pernah dua kali
sakit jantung ada
nggak ada jantung
darah tinggi
ada rutin minum obat
nilai sakitnya
bingung Mas pokoknya sakit sekali
kalau jalan sepuluh menit kuat
nggak kuat paling lima menit`,
[/lutut kanan dan kiri|lutut/,/5 tahun/,/bangkit dari duduk/,/bengkak/,/suntikan/,/[Tt]idak ada riwayat penyakit jantung/,/hipertensi/],
[/\d dari 10/,/NRS/,/memiliki riwayat[^.]*jantung/,/tidak ada bengkak/i]],
['tenis padel siku',`halo Kak olahraga apa biasanya
padel
sakitnya di
siku kiri
kidal ya
iya kidal
dari kapan
sepuluh hari yang lalu
awalnya
habis main tiga jam
gerakan apa yang paling sakit
backhand sama angkat botol
pagi kaku
nggak kaku
ada bengkak kemerahan
nggak ada
udah istirahat
belum masih main terus
nyerinya
empat kalau main
kalau nggak main
nol
mau kejar turnamen kapan
bulan depan`,
[/siku kiri/,/10 hari/,/4/,/[Tt]idak ada bengkak/,/tidak ada kemerahan/i],
[/sejak 3 jam/,/disertai[^.]*kaku/,/sejak 1 bulan/]],
['ibu nifas',`habis melahirkan ya Bu
iya empat puluh hari yang lalu
normal atau sesar
sesar
keluhannya
punggung bawah pegal kalau nyusuin
kaki kesemutan nggak
nggak
ngompol kalau batuk
kadang ngompol
nyerinya
tiga
gendong bayi sakit
iya sakit gendong bayi
tidurnya cukup
kurang tidur
jahitannya nyeri
udah nggak nyeri
ada demam
nggak ada demam`,
[/punggung bawah/,/pegal/,/3 dari 10/,/BAB\/BAK/,/menggendong/,/[Tt]idak ada kesemutan/,/tidak ada demam/i],
[/mengeluhkan[^.]*(kesemutan|demam)/]],
['kuli bahu',`pagi Pak silakan duduk
iya makasih Mas
langsung aja ya Pak yang dikeluhkan apa
bahu kiri saya ini kalau dipakai kerja nyeri
kerjaannya angkat-angkat ya
iya kuli bangunan angkat semen
itu mulai terasa kapan
kira-kira dua minggu yang lalu
habis ngapain waktu itu
habis angkat semen lima puluh kilo
nyerinya tajam atau tumpul
kayak ditusuk
menjalar ke lengan
iya menjalar sampai siku
ngangkat tangan bisa full
nggak bisa full mentok
malam mengganggu tidur
nggak sih
sudah pakai koyo atau dipijat
dipijat tetangga
sudah enakan setelah pijat
nggak malah bengkak
ada sakit gula kolesterol
nggak ada semua
dikasih nilai berapa Pak
tujuh lah`,
[/bahu kiri/,/kuli bangunan/,/2 minggu/,/mengangkat/,/ditusuk/,/menjalar hingga ke siku/,/pijat/,/[Tt]idak ada riwayat diabetes/,/7 dari 10/],
[/kesulitan[^.]*tidur/,/sejak 5/,/memiliki riwayat[^.]*(diabetes|kolesterol)/,/kompres|koyo/]],
['ibu varises kram',`mau konsultasi apa Bu
betis saya sering kram malam-malam
dua-duanya
yang kiri aja
seberapa sering
hampir tiap malam
udah berapa lama kayak gitu
sebulan terakhir
sakitnya berapa kalau pas kram
delapan
biasanya diapain biar hilang
ditarik jarinya terus dipijat
minum airnya cukup
kurang kayaknya
berdiri lama ya kerjanya
iya kasir berdiri delapan jam
ada bengkak atau merah di betis
nggak ada
pernah ada penyumbatan darah
nggak pernah
kaki terasa berat
kalau sore terasa berat`,
[/betis kiri/,/kram/,/1 bulan/,/8 dari 10/,/kasir/,/malam/,/[Tt]idak ada bengkak/],
[/sejak 8/,/mengeluhkan[^.]*(bengkak|kemerahan)/]],
['skoliosis remaja',`yang diperiksa anaknya ya Bu
iya anak saya katanya skoliosis
tahu dari mana
dari sekolah terus dirontgen
anaknya ada keluhan nyeri
kadang nyeri punggung kalau duduk lama
umur berapa sekarang
tiga belas
olahraganya apa
renang seminggu sekali
nyerinya paling berapa
tiga
ada sesak
nggak ada sesak
kesemutan
nggak
di keluarga ada yang skoliosis
tantenya ada`,
[/punggung/,/duduk lama/,/rontgen/,/3 dari 10/,/[Tt]idak ada sesak napas/,/tidak ada kesemutan/i],
[/sejak 13/,/mengeluhkan[^.]*(sesak|kesemutan)/]],
['pinggang kencing batu',`sakitnya sebelah mana Mbak
pinggang kanan tembus ke perut
dari kemarin malam
iya dari kemarin malam
nyerinya hilang timbul atau terus
hilang timbul
demam
semalam demam
kencingnya gimana
kencing sakit sama agak merah
mual muntah
mual iya muntah nggak
gerak ngaruh nggak
nggak ngaruh sama gerakan
nilainya
sembilan
pernah batu ginjal
pernah dulu batu ginjal
sudah ke IGD
belum`,
[/pinggang kanan/,/kemarin malam/,/hilang timbul/,/demam/,/mual/,/9 dari 10/],
[/[Tt]idak ada demam/,/[Tt]idak ada mual/,/bertambah saat digerakkan/,/dijalani:[^.]*dokter/]],
['engkel kontrol dokter',`gimana kakinya Mas
masih sakit kalau lompat
kapan cederanya
sebulan lalu pas basket
engkel kanan ya
iya engkel kanan
sudah MRI belum
sudah hasilnya robek ligamen
sempat digips
sempat dua minggu
sekarang bengkak
udah kempes
jalan normal
jalan normal nggak sakit
lari
belum berani lari
nilai nyeri kalau lompat
empat
ada alergi
alergi seafood
targetnya kapan main lagi
dua bulan lagi pengen main basket`,
[/pergelangan kaki kanan/,/1 bulan/,/melompat/,/MRI/,/4 dari 10/,/alergi/,/basket/],
[/sejak 2/,/bertambah saat[^.]*berjalan/,/tidak ada riwayat alergi/i]],
['lansia jatuh takut',`Bapak apa kabar
kurang baik sering oleng
olengnya pas apa
pas jalan sama berdiri dari duduk
sejak kapan Pak
sejak stroke setahun lalu
stroke yang kena sebelah mana
sebelah kanan
tangannya bisa genggam
lemah genggamnya
pernah jatuh Pak
pernah jatuh dua kali di kamar mandi
minum obat rutin
rutin obat darah tinggi
gula
gula normal
bicara jelas ya
jelas
tinggal sama siapa
sama anak
nyeri ada
nggak ada nyeri
maunya apa Pak
pengen bisa jalan ke masjid`,
[/1 tahun/,/stroke/,/berjalan/,/kelemahan|lemah/,/jatuh/,/konsumsi obat/,/[Tt]idak ada riwayat diabetes/],
[/keluhan nyeri/,/memiliki riwayat[^.]*diabetes/,/tidak ada riwayat jatuh/i]],
['guru suara tumit',`selamat sore Bu dengan siapa
sore saya Bu Rina
ada keluhan apa Bu Rina
tumit kanan saya sakit Mas kalau bangun tidur
langkah pertama ya yang paling sakit
iya betul langkah pertama
habis itu
habis jalan sebentar enakan
sejak kapan Bu
udah empat bulan
sepatunya biasanya pakai apa
sepatu pantofel
kerjanya berdiri ya
iya guru SD berdiri terus
bengkak ada
nggak ada bengkak
pernah periksa
pernah ke dokter umum dikasih obat
membaik setelah minum obat
sebentar aja terus kambuh
gula darahnya
normal kemarin cek
angka sakitnya
enam
harapannya apa Bu
bisa ngajar nggak sakit`,
[/tumit kanan/,/bangun tidur|langkah pertama/,/4 bulan/,/guru/,/[Tt]idak ada bengkak/,/dokter/,/obat/,/6 dari 10/],
[/memiliki riwayat diabetes/,/kesulitan[^.]*tidur/]],
['pemain bola hamstring',`Mas cederanya yang mana
paha belakang kiri
kejadiannya
pas sprint tiba-tiba kayak ketarik
bunyi nggak waktu itu
nggak ada bunyi
langsung berhenti
langsung berhenti nggak bisa lanjut
kapan
Minggu lalu
ada memar
ada memar dikit
lebam di belakang lutut
nggak cuma di paha
sekarang jalan sakit nggak
jalan biasa nggak sakit
kalau lari
lari sakit
skor nyeri
lima kalau lari
udah diapain
dikompres es sama istirahat
pernah cedera di situ
pernah tahun lalu di tempat yang sama
kapan tandingnya
tiga minggu lagi`,
[/paha belakang kiri/,/tertarik/,/1 minggu|minggu lalu/,/memar/,/berlari|sprint/,/5 dari 10/,/kompres/],
[/bertambah saat[^.]*berjalan/,/sejak 3 minggu/,/tidak ada riwayat cedera/i,/mengeluhkan[^.]*bunyi/]],
['parkinson',`yang sakit Bapaknya Bu
iya suami saya Parkinson sudah lima tahun
sekarang keluhannya
badannya kaku susah mulai jalan
sering jatuh
belum pernah jatuh sih tapi hampir
tangan gemetar
iya gemetar sebelah kanan
obatnya rutin
rutin dari saraf
makan masih bisa sendiri
masih bisa sendiri tapi lambat
buang air besar lancar
sembelit
nyeri ada nggak
nggak ada nyeri
tidurnya gimana
sering kebangun`,
[/[Pp]arkinson/,/kaku/,/berjalan/,/gemetar|tremor/,/konsumsi obat/,/terbangun|tidur/],
[/keluhan nyeri/,/memiliki riwayat[^.]*jatuh/]],
['leher tentara',`apa yang dirasakan Pak
leher sebelah kanan sakit nggak bisa nengok
bangun tidur langsung gitu
iya bangun tidur tadi pagi
salah bantal kayaknya
mungkin salah bantal
ada kesemutan ke tangan
nggak
pusing
sedikit pusing
muntah nggak
nggak muntah
pernah begini sebelumnya
pernah dua kali
dulu diapain
diurut sembuh
sakitnya dari nol sampai sepuluh
delapan
kerjaannya apa
tentara
nunduk bisa
nunduk bisa yang nggak bisa nengok kanan`,
[/leher kanan|leher/,/menengok|menoleh/,/tadi pagi|hari ini/,/[Tt]idak ada kesemutan/,/pusing/,/8 dari 10/,/tentara/],
[/kesulitan[^.]*menunduk/,/mengeluhkan[^.]*(kesemutan|muntah)/]],
['anak flat foot',`adik umurnya berapa Bu
enam tahun
apa yang dikhawatirkan
kakinya rata sering jatuh kalau lari
ada nyeri
kadang bilang capek kakinya
capeknya di mana
di betis dua-duanya
sejak kapan kelihatan
sejak umur tiga tahun
lahirnya normal
normal cukup bulan
jalan umur berapa
satu tahun
pernah pakai sepatu khusus
belum pernah
ada kejang
nggak ada`,
[/betis/,/berlari/,/[Tt]idak ada (riwayat )?kejang/],
[/riwayat kejang\b(?<!Tidak ada riwayat kejang)/,/sejak 6 tahun/,/sejak 1 tahun/,/dari 10/]],
['tulang belakang keganasan',`Ibu keluhannya apa
punggung atas sakit terus-terusan
malam juga
malam malah tambah sakit
istirahat berkurang nggak
nggak berkurang
udah berapa lama
dua bulan
berat badan
turun enam kilo
ada riwayat kanker
kanker payudara tiga tahun lalu sudah operasi
kemo juga
kemo juga
kaki lemah
agak lemah yang kiri
pipisnya
masih bisa ditahan
nyerinya
tujuh
batuk
nggak batuk`,
[/punggung atas/,/terus-menerus/,/malam/,/2 bulan/,/penurunan berat badan/,/kanker/,/kemoterapi|operasi/,/7 dari 10/],
[/berkurang dengan istirahat/,/gangguan BAB\/BAK/,/sejak 3 tahun/,/mengeluhkan[^.]*batuk/]],
['jari trigger',`Mbak jarinya kenapa
jari manis kanan kalau ditekuk macet
bunyi klek
iya bunyi klek
sakit
lumayan sakit pas pagi
dari kapan
tiga mingguan
kerjanya ngetik ya
bukan saya penjahit
kesemutan
nggak ada
diabetes
ada diabetes
minum obat gula
metformin tiap hari
nilai nyerinya
empat
udah disuntik belum
belum`,
[/jari/,/bunyi/,/3 minggu/,/penjahit/,/[Tt]idak ada kesemutan/,/riwayat diabetes/,/4 dari 10/,/belum pernah/],
[/tidak ada riwayat diabetes/i,/dijalani:[^.]*suntik/]],
];

// LANJUT: [nama, percakapan, { status, nrs, home }, yang wajib tertulis, yang tidak boleh tertulis]
export const LANJUT = [
['membaik',`gimana Bu pinggangnya setelah kemarin diterapi
alhamdulillah lumayan enakan
nyerinya sekarang berapa
empat, kemarin tujuh
duduk lama gimana
masih agak sakit kalau duduk lama
kesemutannya
sudah nggak ada
latihannya dikerjain
iya tiap pagi`,{status:'Membaik',nrs:4,home:'Rutin'},[/duduk lama/,/[Kk]esemutan/],[/Ada kesemutan/]],
['tetap',`ada perubahan Pak
masih sama aja
skalanya
masih enam
latihan di rumah
jarang Mas nggak sempat
naik tangga
masih sakit`,{status:'Tetap',nrs:6,home:'Kadang'},[/naik tangga/],[]],
['memburuk',`gimana lututnya
tambah sakit Mas
kenapa
kemarin kebanyakan jalan
bengkak
iya bengkak
nyeri berapa
delapan
latihannya
belum dikerjakan`,{status:'Memburuk',nrs:8,home:'Belum'},[/bengkak/i,/berjalan|jalan/],[/[Tt]idak ada bengkak/]],
['bisa lagi',`gimana bahunya
sudah bisa angkat tangan
sakitnya masih
tinggal dikit, dua
sisiran bisa
sudah bisa
tidur miring
tidur miring masih sakit
latihan gimana
rutin`,{status:null,nrs:2,home:'Rutin'},[/Sudah bisa[^.]*mengangkat tangan/,/miring/],[/kesulitan[^.]*menyisir/]],
['lutut naik',`selamat pagi Bu gimana lututnya
sudah lebih enak Mas
kemarin habis terapi pegal nggak
pegal sehari terus hilang
sekarang nyerinya
dua
naik tangga sudah bisa
sudah bisa pelan-pelan
jongkok
belum bisa
latihannya jalan
kadang-kadang aja`,{status:'Membaik',nrs:2,home:'Kadang'},[/Sudah bisa[^.]*naik tangga/,/kesulitan[^.]*jongkok/],[/Masih ada rasa pegal/]],
['kambuh jatuh',`gimana bahunya Pak
kemarin sempat enak terus kambuh lagi
kenapa
habis angkat galon
malam sakit
sakit kalau miring
skala nyerinya sekarang
enam
olesan atau obat
minum obat
latihannya
nggak sempat Mas`,{status:'Memburuk',nrs:6,home:'Belum'},[/mengangkat galon/,/miring/],[]],
['bagus',`ada keluhan lagi Kak
udah nggak sakit sama sekali
skalanya nol
nol
kesemutan
nggak ada
olahraga sudah mulai
sudah mulai lari
latihan rutin
rutin setiap hari`,{status:'Membaik',nrs:0,home:'Rutin'},[/[Tt]idak ada kesemutan/],[/Ada kesemutan/]],
['sama',`gimana perkembangannya
ya masih gitu-gitu aja Mas
masih sakit di mana
masih di pinggang
berdiri lama
masih sakit
nyerinya tujuh ya kemarin
sekarang juga tujuh
menjalar
masih ke betis
latihannya dikerjakan
jarang`,{status:'Tetap',nrs:7,home:'Kadang'},[/berdiri lama/,/menjalar/],[/tidak menjalar/]],
['a',`halo Bu gimana hari ini
lumayan Mbak udah berkurang
berkurangnya jadi berapa
jadi tiga
yang masih sakit apa
kalau sujud masih sakit
duduk bersila
sudah bisa
kebasnya masih
masih sedikit
latihannya rutin
rutin pagi sore`,{status:'Membaik',nrs:3,home:'Rutin'},[/sujud/,/Sudah bisa[^.]*bersila/,/kebas/],[/[Kk]ebas sudah hilang/,/[Tt]idak ada kebas/]],
['b',`Pak ada kemajuan
belum ada perubahan
masih sakit pas apa
naik tangga sama jongkok
skala
enam masih
PR latihannya
lupa Mas`,{status:'Tetap',nrs:6,home:'Belum'},[/naik tangga/,/jongkok/],[]],
['c',`gimana setelah terapi kemarin
malamnya nyeri terus besoknya enak
sekarang
sekarang enak
nilainya
satu
kerja sudah bisa
sudah kerja normal
latihan di rumah
kalau ingat aja`,{status:'Membaik',nrs:1,home:'Kadang'},[],[/memburuk/]],
['s1',`Bu apa kabar gimana sakitnya
sudah jauh berkurang Mas
dari delapan sekarang berapa
sekarang tiga
kesemutannya masih ada
masih tapi jarang
duduk lama
duduk lama masih pegal
naik motor
sudah berani naik motor
latihannya dikerjakan nggak
dikerjakan tiap hari`,{status:'Membaik',nrs:3,home:'Rutin'},[/kesemutan/,/duduk lama/],[/[Kk]esemutan sudah hilang/]],
['s2',`gimana Mas
aduh malah tambah parah Pak
kok bisa kenapa
kemarin main futsal
bengkak lagi
bengkak lagi
berapa nyerinya
tujuh
kan sudah saya bilang jangan olahraga dulu
iya maaf Pak
latihan yang saya kasih
belum saya kerjain`,{status:'Memburuk',nrs:7,home:'Belum'},[/futsal/,/bengkak/i],[]],
['s3',`setelah sesi kemarin ada keluhan
nggak ada keluhan
nyerinya berapa hari ini
satu Bu
angkat tangan ke atas
sudah bisa penuh
nyisir
bisa
tidur miring
sudah nggak sakit
latihan rumahnya
kadang lupa`,{nrs:1,home:'Kadang'},[/[Ss]udah bisa[^.]*mengangkat tangan/],[/kesulitan/]],
['x1',`gimana Pak leher sekarang
udah enteng
nyeri dari lima sekarang tinggal
dua
nengok kanan
masih kaku dikit
tidur udah enak
udah enak tidurnya
latihan lehernya
dikerjain pagi aja`,{status:'Membaik',nrs:2},[/kaku/],[/memburuk/]],
['x2',`Bu setelah kemarin gimana rasanya
badan pegel semua Mas dua hari
terus sekarang
sekarang udah nggak pegel
lututnya sendiri
sama aja masih sakit naik tangga
nilainya masih enam
iya masih enam
latihannya bisa
nggak sempat ada acara`,{nrs:6,home:'Belum'},[/naik tangga/],[/Masih ada rasa pegal/]],
['x3',`kontrol ya Mas
iya lututnya bengkak lagi
habis apa
habis jongkok lama benerin motor
nyeri
nyeri tujuh
kemarin padahal
kemarin tiga
dikompres
udah dikompres es
latihannya lanjut
saya stop dulu`,{nrs:7},[/bengkak/,/jongkok/],[/[Tt]idak ada bengkak/]],
['y1',`Bu Rina gimana tumitnya
alhamdulillah enakan Mas
tadi pagi langkah pertama
masih sakit tapi nggak kayak kemarin
berapa nilainya
tiga
stretchingnya
tiap pagi saya lakuin
berdiri lama
berdiri lama masih nyut-nyutan`,{status:'Membaik',nrs:3,home:'Rutin'},[/berdiri lama/],[]],
['y2',`Mas hamstringnya
sudah bisa jogging Pak
sprint
sprint belum berani
nyerinya kalau jogging
satu
memarnya
udah hilang
latihannya jalan
jalan terus Pak`,{nrs:1},[/[Ss]udah bisa/],[/Ada[^.]*memar/]],
['y3',`Pak lehernya
masih sama aja
nengok kanan
masih susah nengok kanan
pusingnya
udah nggak pusing
nyerinya
masih delapan
latihannya
belum sempat`,{status:'Tetap',nrs:8,home:'Belum'},[/menengok|menoleh/],[/Ada pusing/]],
];
