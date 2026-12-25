// Uji pencarian diagnosa lewat nama lain (src/lib/diagnosisSearch.js, src/lib/namaLainDiagnosa.js).
// Jalankan: node scripts/test-cari-diagnosa.mjs
import assert from 'node:assert/strict';
import { rankDiagnosisAktif } from '../src/lib/diagnosisSearch.js';
import { NAMA_LAIN } from '../src/lib/namaLainDiagnosa.js';
import { DIAGNOSA_DIGANTI, istilahDari, kunciDiagnosa, labelDenganBagian, pasangIstilah, regionDisimpan } from '../src/lib/bagianDiagnosa.js';

// Daftar diagnosa Kaffah per 26 Des 2026, ditambah tiga diagnosa baru.
const DAFTAR = `Abdominal Pain|Achilles tendinitis|Achilles tendon rupture|ACL injury|Acquired absence of arm below elbow|Acquired absence of both legs|Acquired absence of leg below knee|Acromioclavicular Sprain|Adductor strain|Ankle Dislocation|Ankle instability, chronic|Ankle sprain|Ankylosing spondylitis|Anterior Lateral Ligament|Anterior pelvic tilt|Anterior shoulder dislocation|Anterior tibialis tendinitis|Ataxia|Autoimun|Avulsion Fracture|Axillary nerve lesion|Baker's cyst|Bell's palsy|Biceps Strain|Bicipital instability|Bicipital tendinitis|Bipartite patella|Brachial plexus injury|Bronchiectasis|Bronchitis|Broncho Pneumonia|Bronchospasm|Bunion|Burn of lower limb|Burn of trunk|Burn of upper limb|Calcaneal apophysitis (Sever's disease)|Calcaneal bursitis|Calcaneus spur|Calcific tendinitis of shoulder|Calf muscle tightness|Carpal tunnel syndrome|Cervical disc displacement|Cervical radiculopathy|Cervical Spondylosis|Cervicalgia|Cervicogenic headache|Chondromalacia patella|Chronic fatigue syndrome|Chronic obstructive pulmonary disease|Chronic pain syndrome|Clavicle malunion|Cluneal nerve entrapment|Complex regional pain syndrome I|Congenital musculoskeletal deformities|Contracture of muscle|contusion|Contusion adductor|Contusion brachioradialis|Contusion Hamstring|contusion pectoralis|Costovertebral joint dysfunction|Coxytis|Craniotomy|Critical illness polyneuropathy|CRPS II|Cubital tunnel syndrome|Cuboid Syndrome|De Quervain disease|Deep gluteal syndrome|Degenerative disc disease cervical|Degenerative disc disease lumbar|Diabetic Neuropathy|Diastasis recti|Dizziness and giddiness|DOMS|Dorsal Wrist impingement|Dupuytren's contracture|Ehlers-Danlos syndrome|Encounter for balance training|Encounter for gait training|Encounter for orthopedic aftercare|Encounter for training in use of prosthetic device|Facet joint syndrome|Facial asymmetry|Fibromyalgia|First rib dysfunction|Flat Foot|Foot drop (peroneal nerve palsy)|Fracture|Fracture metatarsal|Fracture of neck of femur|Fracture patella|Fracture Radius Collest|Fracture Wrist|Frailty|Fraktur Ulna|Frozen shoulder|Functional kyphosis|Functional leg length discrepancy|Functional lordosis|Functional quadriplegia|Functional scoliosis|Gait abnormality|Genitofemoral neuralgia|Genu valgum|Genu varum|Gluteal tendinopathy|Golfer's elbow|Gout Arthritis|Greater trochanteric pain syndrome|Groin Strain|Hallux Valgus|Hamstring strain|Hamstring Tightness|Hemifacial spasm|Hemiplegia unspecified|Hernia Nucleus Pulposus|Hip impingement syndrome|Hip pain|History of fall|Hypermobility spectrum disorder|Hypotonia|Iliopsoas tendinitis|Iliotibial band syndrome|Infraspinatus Strain|Intercostal neuralgia|Ischialgia|Ischiofemoral impingement|Joint stiffness|Jumper's knee|Juvenile arthritis|Kelemahan Umum|Knee instability|Knee osteoarthritis|Knee Pain|Konsultasi|Kyphosis|Labral tear of hip|Labyrinthitis|Late effect of burn|Lateral pelvic tilt|Levator scapulae syndrome|Ligament sprain (general)|Ligamentous laxity|Long thoracic nerve palsy|Lordosis|Low back pain|Lower cross syndrome|Lumbal Disc Bulging|Lumbar fracture|Lumbar spondylosis|Lumbosacral strain|Malaise dan Fatigue|Malignant neoplasm of breast|Malunion of fracture|MCL/LCL sprain|Mechanical thoracic pain|Medial plica syndrome|Meniere's disease|Meniscus lesion|Metatarsalgia|Morton's neuroma|Multiple sclerosis|Muscle imbalance|muscle tightness|Muscle weakness|Myalgia|Myofascial pain syndrome|Nerve root compression|Nonunion of fracture|Obturator nerve entrapment|Osgood-Schlatter disease|Osteitis pubis|Osteoarthritis of hip|Osteoporosis dengan Fraktur|Pain in foot|Paraparesis Leg|Paraplegia|Parkinson's disease|Patella alta/baja|Patellar instability|Patellar tendinitis|Patellofemoral pain syndrome|Pathological fracture|PCL injury|Pectoralis Strain|Pectus Excavatum|Pelvic girdle pain|Pelvic organ prolapse|Penurunan Keseimbangan|Peripheral neuropathy|Peroneal tendinitis|pes anserinus bursitis|Pes cavus|Piriformis Syndrome|Plantar fasciitis|Plantar plate injury|Pneumonia|Polyosteoarthritis|Post Amputation|Post Arthroscopy|Post joint replacement (hip)|Post joint replacement (knee)|Post op ACL and meniscus|Post op ACL reconstruction|Post op ATFL repair|Post op debridement|Post op fracture|Post Op Fracture Femur|Post Op Fracture Humerus|Post Op Fracture Ulna|Post op lumbar|Post op meniscus repair|Post Op Tendon Repair|Post-COVID condition|Post-traumatic osteoarthritis|Posterior pelvic tilt|Posterior shoulder dislocation|Posterior shoulder instability|Posterior tibial tendon dysfunction|Postpartum muscle strain|Postural abnormality|Postural kyphosis|Postural orthostatic tachycardia syndrome (POTS)|Postural strain|Psoriatic arthritis|Pubic symphysis dysfunction|Pudendal neuralgia|Pulmonary fibrosis|Quadriceps muscle tightness|Quadriceps strain|Quadriplegia|Radial nerve lesion|Radial tunnel syndrome|Reactive arthritis|Reduced Mobility|Rehabilitation for activities of daily living|Repeated Falls|Repetitive strain injury|Respiratory failure|Rheumatoid arthritis|rhomboid strain|Risiko Jatuh|Rotator cuff syndrome|Sacral stress fracture|Sacroiliac joint sprain|Sarcopenia|Scalenus syndrome|Scapular dyskinesis|Scapular winging|Scheuermann's disease|Sciatic neuropathy|Scoliosis|Senility|Sesamoiditis|Shin splint|Shoulder girdle weakness|Shoulder Impingement|Shoulder instability|shoulder pain|Shoulder subluxation|SI joint dysfunction|Sinding-Larsen-Johansson syndrome|Sinus tarsi syndrome|SLAP Tear Shoulder|Snapping hip syndrome|Snapping scapula syndrome|Spasticity|Spinal stenosis cervical region|Spinal stenosis lumbar region|Spondyloarthrosis|Spondylolisthesis|Spondylolysis|Sprain Finger|Sprain Ligament Genu Dextra PFPS|Sprain of foot|Sprain Thumb|Sprain Toe|Stiffness Ankle|stiffness elbow|Stiffness Lumbal|Strain|Strain Achilles|Strain Brachioradialis|Strain Deltoid|Strain Digiti Minimi|strain flexor pollicis longus|Strain Gastroc|Strain Latissimus Dorsi|Strain Popliteal|Strain Serratus Anterior|Strain Sternocleidomastoideus|Strain tendon digitorum|Strain Teres Major|Strain Teres Minor|Stress incontinence|Stroke with hemiparesis|Subacromial bursitis|Suboccipital strain|Suprascapular nerve entrapment|Tailbone pain|Temporomandibular joint disorder|Tendinitis Fibula Longus|Tendinitis Supraspinatus|Tendinitis Triceps|Tendinitis, foot and ankle|Tennis elbow|Tension-type headache|TFCC injury|Thoracic hypomobility|Thoracic outlet syndrome|Thoracic spondylosis|Thoracolumbar junction syndrome|Thumb Tendonitis|Toe walking|Torticollis|Trapezius strain|Trigeminal neuralgia|Trigger finger|Tumor Tulang|Turf toe|Ulnar nerve lesion|Upper cervical dysfunction|Upper cross syndrome|Urinary incontinence|Vertebrogenic low back pain|Vertigo|Vestibular dysfunction, unspecified|Vestibular neuritis|Whiplash injury|wrist pain|wrist sprain|Wrist Strain|Hamstring tendinopathy|Elbow Dislocation|Finger Dislocation`;
const OPSI = DAFTAR.split('|').map((label) => ({ value: label, label, usage: 0, diganti: DIAGNOSA_DIGANTI[kunciDiagnosa(label)] }));
const ada = new Set(OPSI.map((o) => kunciDiagnosa(o.label)));
const cari = (q) => rankDiagnosisAktif(OPSI, q);

let n = 0;
const t = (nama, fn) => { fn(); n += 1; console.log('ok -', nama); };

t('setiap diagnosa di kamus dan setiap pengganti ada di daftar klinik', () => {
  NAMA_LAIN.forEach((d) => { assert.ok(ada.has(kunciDiagnosa(d.diagnosa)), d.diagnosa); assert.ok(!DIAGNOSA_DIGANTI[kunciDiagnosa(d.diagnosa)], d.diagnosa); });
  Object.entries(DIAGNOSA_DIGANTI).forEach(([k, p]) => assert.ok(p === '-' || ada.has(p), k));
});
t('setiap nama lain menemukan diagnosanya di urutan teratas', () => {
  const pemilik = {};
  NAMA_LAIN.forEach((d) => [...d.sama, ...d.rinci].forEach((x) => (pemilik[x.toLowerCase()] ??= new Set()).add(d.diagnosa.toLowerCase())));
  const salah = [];
  Object.entries(pemilik).forEach(([istilah, milik]) => {
    const atas = cari(istilah).slice(0, milik.size).map((o) => kunciDiagnosa(o.label));
    if (![...milik].every((d) => atas.includes(d))) salah.push(`${istilah} -> ${atas.join(', ')} (mestinya ${[...milik].join(', ')})`);
  });
  assert.deepEqual(salah, []);
});
t('nama diagnosa sendiri tetap teratas dan tanpa keterangan', () => {
  const salah = OPSI.filter((o) => !o.diganti).filter((o) => { const h = cari(o.label)[0]; return h?.label !== o.label || h.cocok; }).map((o) => o.label);
  assert.deepEqual(salah, []);
});
t('variasi ejaan, urutan kata, sisi tubuh, dan ketikan yang belum selesai', () => {
  [['tendinopati patella kanan', "Jumper's knee"], ['ruptur supraspinatus', 'Rotator cuff syndrome'], ['robekan meniskus kiri', 'Meniscus lesion'], ['hamstring robek', 'Hamstring strain'],
    ['nyeri lut', 'Knee Pain'], ['bahu bek', 'Frozen shoulder'], ['oa lutut', 'Knee osteoarthritis'], ['epikondilitis lateral', 'Tennis elbow'], ['patah tulang', 'Fracture'], ['lbp', 'Low back pain']]
    .forEach(([q, d]) => assert.equal(cari(q)[0]?.label, d, q));
});
t('diagnosa dobel mengarah ke penggantinya dan tidak muncul lagi', () => {
  [['patellar tendinitis', "Jumper's knee"], ['bunion', 'Hallux Valgus'], ['adductor strain', 'Groin Strain'], ['tendinitis fibula longus', 'Peroneal tendinitis'], ['stiffness elbow', 'Joint stiffness'], ['fracture patella', 'Fracture']]
    .forEach(([q, d]) => assert.equal(cari(q)[0]?.label, d, q));
  ['', 'pfps', 'sprain', 'stiffness', 'tendinitis'].forEach((q) => assert.ok(cari(q).every((o) => !o.diganti), q));
});
t('hanya istilah yang lebih spesifik yang dicatat', () => {
  const catatan = (q, d) => { const c = cari(q).find((o) => o.label === d)?.cocok; return c?.catat ? c.istilah : ''; };
  [['supraspinatus tear', 'Rotator cuff syndrome', 'supraspinatus tear'], ['supraspinatus te', 'Rotator cuff syndrome', 'supraspinatus tear'], ['ruptur supraspinatus kanan', 'Rotator cuff syndrome', 'supraspinatus tear'],
    ['bankart', 'Shoulder instability', 'Bankart lesion'], ['meniscectomy', 'Post Arthroscopy', 'meniscectomy'], ['bppv', 'Vertigo', 'BPPV'],
    // Belum cukup spesifik, atau hanya beda nama.
    ['supraspinatus', 'Rotator cuff syndrome', ''], ['dislokasi', 'Finger Dislocation', ''], ['tear', 'Meniscus lesion', ''], ['saraf kejepit', 'Hernia Nucleus Pulposus', ''], ['OA genu', 'Knee osteoarthritis', '']]
    .forEach(([q, d, hasil]) => assert.equal(catatan(q, d), hasil, q));
  // Setiap istilah spesifik yang diketik lengkap tercatat.
  NAMA_LAIN.forEach((d) => d.rinci.forEach((x) => assert.equal(catatan(x, d.diagnosa).toLowerCase(), x.toLowerCase(), x)));
});
t('kata tanpa arti tidak menemukan apa pun', () => ['xyz', 'qwerty', 'zzzz'].forEach((q) => assert.deepEqual(cari(q), [], q)));
t('istilah tersimpan bersama bagian tubuh dan hilang bersama diagnosanya', () => {
  let r = pasangIstilah({ strain: [{ bagian: 'paha-depan', sisi: 'kanan' }] }, 'Strain', 'hip flexor strain');
  r = pasangIstilah(r, 'Rotator cuff syndrome', 'supraspinatus tear');
  assert.equal(labelDenganBagian('Rotator cuff syndrome', r), 'Rotator cuff syndrome (supraspinatus tear)');
  assert.equal(labelDenganBagian('Strain', r), 'Strain (hip flexor strain, paha depan kanan)');
  assert.deepEqual(regionDisimpan(r, ['Rotator cuff syndrome']), { istilah: { 'rotator cuff syndrome': 'supraspinatus tear' } });
  assert.deepEqual(regionDisimpan({ strain: [{ bagian: 'betis', sisi: 'kiri' }] }, ['Strain']), { strain: [{ bagian: 'betis', sisi: 'kiri' }] });
  assert.equal(regionDisimpan(r, ['Low back pain']), null);
  assert.equal(regionDisimpan(null, ['Low back pain']), null);
  assert.equal(istilahDari(pasangIstilah(r, 'Strain', ''), 'Strain'), '');
  assert.deepEqual(pasangIstilah(null, 'Strain', ''), {});
});
console.log(`${n} uji lulus`);
