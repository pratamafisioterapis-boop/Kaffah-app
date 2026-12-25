// Nama struktur untuk menu "Anatomi 3D": id (nama di berkas glb) -> [nama tampil, jenis jaringan, [x, y, z, radius] zona tendon].
// Jenis jaringan menentukan warna dan lapisan (lihat JARINGAN di mesin.js). Koordinat dalam cm, sama dengan berkas glb.

const S = {};
const isi = (jenis, daftar) => Object.entries(daftar).forEach(([id, v]) => { S[id] = Array.isArray(v) ? [v[0], jenis, v[1]] : [v, jenis]; });

for (let n = 1; n <= 12; n++) { S[`vertebra_t${n}`] = [`Vertebra T${n}`, 'tulang']; const b = n < 12 ? `t${n + 1}` : 'l1'; S[`intervertebral_disc_t${n}_${b}`] = [`Diskus intervertebralis T${n}–${b.toUpperCase()}`, 'diskus']; }
['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'].forEach((n, i) => {
  for (const [akhir, sisi] of [['', 'kanan'], ['_kiri', 'kiri']]) { S[`${n}_rib${akhir}`] = [`Iga ${i + 1} ${sisi}`, 'tulang']; if (i < 10) S[`costal_cartilage_of_${n}_rib${akhir}`] = [`Kartilago iga ${i + 1} ${sisi}`, 'ligamen']; }
});
for (const n of ['l1', 'l2', 'l3', 'l4', 'l5', 'c3', 'c4', 'c5', 'c6', 'c7', 't1']) S[`vertebra_${n}`] = [`Vertebra ${n.toUpperCase()}`, 'tulang'];
for (const [a, b] of [['l1', 'l2'], ['l2', 'l3'], ['l3', 'l4'], ['l4', 'l5'], ['l5', 's1'], ['c3', 'c4'], ['c4', 'c5'], ['c5', 'c6'], ['c6', 'c7'], ['c7', 't1']]) {
  const r = `${a.toUpperCase()}–${b.toUpperCase()}`;
  S[`intervertebral_disc_${a}_${b}`] = [`Diskus intervertebralis ${r}`, 'diskus'];
  S[`nucleus_pulposus_${a}_${b}`] = [`Nukleus pulposus ${r}`, 'nukleus'];
}
const JARI = { first: 'I', second: 'II', third: 'III', fourth: 'IV', fifth: 'V' };
for (const [en, no] of Object.entries(JARI)) {
  S[`${en}_metacarpal_bone`] = [`Metakarpal ${no}`, 'tulang'];
  S[`${en}_metatarsal_bone`] = [`Metatarsal ${no}`, 'tulang'];
  for (const [ruas, nama] of [['proximal', 'proksimal'], ['middle', 'media'], ['distal', 'distal']]) {
    S[`${ruas}_phalanx_of_${en}_finger_of_hand`] = [`Falang ${nama} jari tangan ${no}`, 'tulang'];
    S[`${ruas}_phalanx_of_${en}_finger_of_foot`] = [`Falang ${nama} jari kaki ${no}`, 'tulang'];
  }
}
isi('tulang', {
  sacrum: 'Sakrum', humerus: 'Humerus', scapula: 'Skapula', clavicle: 'Klavikula', radius: 'Radius', ulna: 'Ulna',
  scaphoid_bone: 'Skafoid', lunate_bone: 'Lunatum', triquetrum_bone: 'Triquetrum', pisiform_bone: 'Pisiform', trapezium_bone: 'Trapezium',
  trapezoid_bone: 'Trapezoid', capitate_bone: 'Kapitatum', hamate_bone: 'Hamatum',
  hip_bone: 'Tulang panggul (os coxae)', femur: 'Femur', tibia: 'Tibia', fibula: 'Fibula', patella: 'Patela', talus: 'Talus', calcaneus: 'Kalkaneus',
  navicular_bone: 'Navikular', cuboid_bone: 'Kuboid', medial_cuneiform_bone: 'Kuneiform medial', intermediate_cuneiform_bone: 'Kuneiform intermedia', lateral_cuneiform_bone: 'Kuneiform lateral',
});
isi('tulang', { hip_bone_kiri: 'Tulang panggul kiri', body_of_sternum: 'Korpus sternum', manubrium_of_sternum: 'Manubrium sternum', sesamoid_bones_of_foot: 'Sesamoid hallux' });
isi('diskus', { fragmen_diskus: 'Fragmen diskus lepas', articular_disc_of_distal_radio_ulnar_joint: 'Diskus artikularis TFCC', medial_meniscus: 'Meniskus medial', lateral_meniscus: 'Meniskus lateral', glenoid_labrum: 'Labrum glenoid', acetabular_labrum: 'Labrum asetabulum' });
isi('ligamen', {
  palmar_radio_ulnar_ligament: 'Lig. radioulnar palmar', dorsal_radio_ulnar_ligament: 'Lig. radioulnar dorsal', ulnar_collateral_ligament_of_wrist_joint: 'Lig. kolateral ulnar pergelangan',
  anterior_sacro_iliac_ligament: 'Lig. sakroiliaka anterior', interosseous_sacro_iliac_ligament: 'Lig. sakroiliaka interosea', posterior_sacro_iliac_ligament: 'Lig. sakroiliaka posterior', posterior_tibiofibular_ligament: 'Lig. tibiofibular posterior',
  anterior_longitudinal_ligament: 'Lig. longitudinal anterior', posterior_longitudinal_ligament: 'Lig. longitudinal posterior', ligamenta_flava: 'Ligamentum flavum',
  supraspinous_ligament: 'Lig. supraspinosum', interspinous_ligaments: 'Lig. interspinosum', nuchal_ligament: 'Lig. nuchae',
  coraco_acromial_ligament: 'Lig. korakoakromial', coracohumeral_ligament: 'Lig. korakohumeral', acromioclavicular_ligament: 'Lig. akromioklavikular', conoid_ligament: 'Lig. konoid', trapezoid_ligament: 'Lig. trapezoid',
  annular_ligament_of_radius: 'Lig. anulare radii', radial_collateral_ligament: 'Lig. kolateral radial', ulnar_collateral_ligament: 'Lig. kolateral ulnar',
  flexor_retinaculum_of_wrist: 'Retinakulum fleksor', extensor_retinaculum_of_wrist: 'Retinakulum ekstensor',
  ligament_of_head_of_femur: 'Lig. kapitis femoris', sacrotuberous_ligament: 'Lig. sakrotuberosum', sacrospinous_ligament: 'Lig. sakrospinosum',
  anterior_cruciate_ligament: 'Lig. krusiatum anterior (ACL)', posterior_cruciate_ligament: 'Lig. krusiatum posterior (PCL)',
  superficial_part_of_tibial_collateral_ligament: 'Lig. kolateral medial (MCL)', deep_part_of_tibial_collateral_ligament: 'MCL bagian dalam', fibular_collateral_ligament: 'Lig. kolateral lateral (LCL)',
  transverse_ligament_of_knee: 'Lig. transversum genu', medial_patellar_retinaculum: 'Retinakulum patela medial', lateral_patellar_retinaculum: 'Retinakulum patela lateral',
  anterior_talofibular_ligament: 'Lig. talofibular anterior (ATFL)', calcaneofibular_ligament: 'Lig. kalkaneofibular (CFL)', posterior_talofibular_ligament: 'Lig. talofibular posterior (PTFL)',
  anterior_tibiofibular_ligament: 'Lig. tibiofibular anterior', tibionavicular_ligament: 'Lig. deltoid (tibionavikular)', tibiocalcaneal_ligament: 'Lig. deltoid (tibiokalkaneal)', posterior_tibiotalar_ligament: 'Lig. deltoid (tibiotalar posterior)',
  interosseous_membrane_of_leg: 'Membran interosea kruris', plantar_aponeurosis: 'Fasia plantaris',
});
isi('kapsul', { articular_capsule_of_acromioclavicular_joint: 'Kapsul sendi akromioklavikular', articular_capsule_of_glenohumeral_joint: 'Kapsul sendi glenohumeral', articular_capsule_of_elbow_joint: 'Kapsul sendi siku', articular_capsule_of_hip_joint: 'Kapsul sendi panggul', articular_capsule_of_knee_joint: 'Kapsul sendi lutut' });
isi('tendon', {
  long_head_of_biceps_brachii: 'Biseps brakii kaput longum', calcaneal_tendon: 'Tendon Achilles', iliotibial_tract: 'Traktus iliotibialis',
  flexor_digitorum_profundus: 'M. fleksor digitorum profundus', humero_ulnar_head_of_flexor_digitorum_superficialis: 'M. fleksor digitorum superfisialis', flexor_pollicis_longus: 'M. fleksor polisis longus',
  abductor_pollicis_longus: 'M. abduktor polisis longus (APL)', extensor_pollicis_brevis: 'M. ekstensor polisis brevis (EPB)', extensor_pollicis_longus: 'M. ekstensor polisis longus',
});
isi('otot', {
  multifidus_colli_muscle: 'M. multifidus servikal', semispinalis_colli_muscle: 'M. semispinalis servisis', short_head_of_biceps_brachii: 'Biseps brakii kaput breve',
  long_head_of_biceps_femoris: 'M. biseps femoris kaput longum', short_head_of_biceps_femoris: 'M. biseps femoris kaput breve', semitendinosus_muscle: 'M. semitendinosus', semimembranosus_muscle: 'M. semimembranosus',
  vastus_intermedius_muscle: 'M. vastus intermedius', adductor_longus: 'M. adduktor longus', adductor_magnus: 'M. adduktor magnus', gracilis_muscle: 'M. grasilis', sartorius_muscle: 'M. sartorius',
  tibialis_posterior_muscle: ['M. tibialis posterior', [-6, 6.5, 2.4, 7]], flexor_digitorum_longus: 'M. fleksor digitorum longus',
  supraspinatus_muscle: ['M. supraspinatus', [-18.8, 139.4, 2.6, 3.6]], infraspinatus_muscle: ['M. infraspinatus', [-19.3, 138.6, 1.6, 3.2]], teres_minor_muscle: ['M. teres minor', [-19, 136.5, 0.8, 2.4]], subscapularis_muscle: ['M. subskapularis', [-17, 137.5, 4.5, 2.6]],
  acromial_part_of_deltoid_muscle: 'M. deltoid (akromial)', clavicular_part_of_deltoid_muscle: 'M. deltoid (klavikular)', scapular_spinal_part_of_deltoid_muscle: 'M. deltoid (spinal)',
  extensor_carpi_radialis_brevis: ['M. ekstensor karpi radialis brevis (ECRB)', [-24.6, 111.2, 0.6, 5]], extensor_carpi_radialis_longus: 'M. ekstensor karpi radialis longus', extensor_digitorum: ['M. ekstensor digitorum', [-24, 111.4, 0.3, 3]], extensor_digiti_minimi: 'M. ekstensor digiti minimi',
  humeral_head_of_extensor_carpi_ulnaris: 'M. ekstensor karpi ulnaris', ulnar_head_of_extensor_carpi_ulnaris: 'M. ekstensor karpi ulnaris (kaput ulnare)', anconeus_muscle: 'M. ankoneus', supinator: 'M. supinator',
  superficial_head_of_pronator_teres: ['M. pronator teres', [-19.6, 111.8, 2.3, 3]], deep_head_of_pronator_teres: 'M. pronator teres (kaput ulnare)', flexor_carpi_radialis: ['M. fleksor karpi radialis', [-19.2, 111.4, 2.4, 3.4]], palmaris_longus_muscle: ['M. palmaris longus', [-19, 111, 2.2, 3]],
  humeral_head_of_flexor_carpi_ulnaris: 'M. fleksor karpi ulnaris', ulnar_head_of_flexor_carpi_ulnaris: 'M. fleksor karpi ulnaris (kaput ulnare)',
  abductor_pollicis_brevis: 'M. abduktor polisis brevis', opponens_pollicis_muscle: 'M. opponens polisis', superficial_head_of_flexor_pollicis_brevis: 'M. fleksor polisis brevis',
  piriformis_muscle: 'M. piriformis', superior_gemellus_muscle: 'M. gemelus superior', inferior_gemellus_muscle: 'M. gemelus inferior', obturator_internus: 'M. obturator internus', quadratus_femoris_muscle: 'M. kuadratus femoris',
  gluteus_medius_muscle: ['M. gluteus medius', [-14.2, 84.6, 2.4, 3.6]], gluteus_minimus_muscle: ['M. gluteus minimus', [-14.3, 84.8, 3.8, 3]], gluteus_maximus_muscle: 'M. gluteus maksimus',
  rectus_femoris_muscle: ['M. rektus femoris dan tendon patela', [-8.5, 42.5, 6.5, 8.5]], vastus_medialis_muscle: 'M. vastus medialis', vastus_lateralis_muscle: 'M. vastus lateralis',
  soleus_muscle: 'M. soleus', lateral_head_of_gastrocnemius: 'M. gastroknemius lateral', medial_head_of_gastrocnemius: 'M. gastroknemius medial', flexor_digitorum_brevis: 'M. fleksor digitorum brevis', abductor_hallucis: 'M. abduktor halusis', abductor_digiti_minimi_of_foot: 'M. abduktor digiti minimi pedis',
  fibularis_longus_muscle: ['M. peroneus longus', [-10, 4, 1, 9]], fibularis_brevis_muscle: ['M. peroneus brevis', [-10.5, 4, 1, 7]],
});
isi('otot', {
  tensor_fasciae_latae: 'M. tensor fasia lata', tibialis_anterior_muscle: ['M. tibialis anterior', [-7, 5, 5, 11]], extensor_digitorum_longus: 'M. ekstensor digitorum longus', extensor_hallucis_longus: ['M. ekstensor halusis longus', [-8, 6, 9, 11]],
});
for (const [id, nama] of Object.entries({
  iliocostalis_lumborum_muscle: 'M. iliokostalis lumborum', longissimus_thoracis_muscle: 'M. longisimus torasis', spinalis_thoracis_muscle: 'M. spinalis torasis', multifidus_lumborum_muscle: 'M. multifidus lumbal',
  ascending_part_of_trapezius_muscle: 'M. trapezius atas', transverse_part_of_trapezius_muscle: 'M. trapezius tengah', descending_part_of_trapezius_muscle: 'M. trapezius bawah', splenius_capitis_muscle: 'M. splenius kapitis', splenius_colli_muscle: 'M. splenius servisis',
  levator_scapulae: 'M. levator skapula', sternocleidomastoid_muscle: 'M. sternokleidomastoideus', rhomboid_major_muscle: 'M. rhomboid mayor', rhomboid_minor_muscle: 'M. rhomboid minor', latissimus_dorsi_muscle: 'M. latisimus dorsi',
  teres_major_muscle: 'M. teres mayor', long_head_of_triceps_brachii: 'M. triseps kaput longum', lateral_head_of_triceps_brachii: 'M. triseps kaput laterale',
  quadratus_lumborum_muscle: 'M. kuadratus lumborum', internal_abdominal_oblique_muscle: 'M. oblikus internus abdominis',
})) isi('otot', { [id]: `${nama} kanan`, [`${id}_kiri`]: `${nama} kiri` });
isi('otot', {
  serratus_anterior_muscle: 'M. seratus anterior', external_intercostal_muscles: 'M. interkostalis eksternus',
  gluteus_maximus_muscle_kiri: 'M. gluteus maksimus kiri', gluteus_medius_muscle_kiri: 'M. gluteus medius kiri', infraspinatus_muscle_kiri: 'M. infraspinatus kiri', teres_minor_muscle_kiri: 'M. teres minor kiri',
  scapular_spinal_part_of_deltoid_muscle_kiri: 'M. deltoid (spinal) kiri', acromial_part_of_deltoid_muscle_kiri: 'M. deltoid (akromial) kiri',
});
isi('tulang', {
  occipital_bone: 'Tulang oksipital', parietal_bone: 'Tulang parietal kanan', parietal_bone_kiri: 'Tulang parietal kiri', temporal_bone: 'Tulang temporal kanan', temporal_bone_kiri: 'Tulang temporal kiri',
  scapula_kiri: 'Skapula kiri', clavicle_kiri: 'Klavikula kiri', humerus_kiri: 'Humerus kiri',
});
// kepala, wajah, dan rahang
isi('tulang', { frontal_bone: 'Tulang frontal', sphenoid_bone: 'Tulang sfenoid', mandible: 'Rahang bawah (mandibula)', atlas_c1: 'Atlas (C1)', axis_c2: 'Aksis (C2)', coccyx: 'Tulang ekor (koksigis)' });
for (const [jenis, daftar] of Object.entries({
  tulang: { maxilla: 'Rahang atas (maksila)', zygomatic_bone: 'Tulang pipi (zigomatikum)', nasal_bone: 'Tulang hidung' },
  otot: {
    frontalis_muscle: 'M. frontalis', orbital_part_of_orbicularis_oculi: 'M. orbikularis okuli', palpebral_part_of_orbicularis_oculi: 'M. orbikularis okuli (kelopak)', orbicularis_oris_muscle: 'M. orbikularis oris',
    zygomaticus_major_muscle: 'M. zigomatikus mayor', zygomaticus_minor_muscle: 'M. zigomatikus minor', levator_labii_superioris: 'M. levator labii superioris', risorius_muscle: 'M. risorius', bucinator: 'M. businator',
    depressor_anguli_oris: 'M. depresor anguli oris', depressor_labii_inferioris: 'M. depresor labii inferioris', mentalis_muscle: 'M. mentalis', nasalis_muscle: 'M. nasalis',
    temporalis_muscle: 'M. temporalis', superficial_part_of_masseter: 'M. maseter', deep_part_of_masseter: 'M. maseter bagian dalam', occipitalis_muscle: 'M. oksipitalis',
  },
  otak: { lobus_frontal: 'Lobus frontal', korteks_sensorik: 'Korteks sensorik', lobus_parietal: 'Lobus parietal', lobus_temporal: 'Lobus temporal', lobus_oksipital: 'Lobus oksipital', serebelum: 'Serebelum', batang_otak: 'Batang otak' },
  motorik: { korteks_motorik: 'Korteks motorik' },
  arteri: { arteri_serebri_media: 'Arteri serebri media', arteri_karotis_interna: 'Arteri karotis interna' },
})) for (const [id, nama] of Object.entries(daftar)) isi(jenis, { [id]: `${nama} kanan`, [`${id}_kiri`]: `${nama} kiri` });
isi('otot', {
  superior_head_of_lateral_pterygoid_muscle: 'M. pterigoid lateral (kaput superior)', inferior_head_of_lateral_pterygoid_muscle: 'M. pterigoid lateral (kaput inferior)',
  scalenus_anterior_muscle: 'M. skalenus anterior', scalenus_medius_muscle: 'M. skalenus medius', scalenus_posterior_muscle: 'M. skalenus posterior', pectoralis_minor_muscle: 'M. pektoralis minor',
  brachioradialis_muscle: 'M. brakioradialis', popliteus_muscle: 'M. popliteus',
});
isi('diskus', { articular_disc_of_temporomandibular_joint: 'Diskus sendi rahang' });
isi('kapsul', { articular_capsule_of_temporomandibular_joint: 'Kapsul sendi rahang' });
isi('ligamen', { scapholunate_interosseous_ligament: 'Lig. skafolunatum', dorsal_radiocarpal_ligament: 'Lig. radiokarpal dorsal', radial_collateral_ligament_of_wrist_joint: 'Lig. kolateral radial pergelangan', sacrotuberous_ligament_kiri: 'Lig. sakrotuberosum kiri', sacrospinous_ligament_kiri: 'Lig. sakrospinosum kiri' });
isi('arteri', { arteri_subklavia: 'Arteri subklavia dan aksilaris' });
isi('vena', { vena_subklavia: 'Vena subklavia dan aksilaris' });
isi('saraf', {
  facial_nerve_vii: 'N. fasialis (VII)', pleksus_brakialis: 'Pleksus brakialis', common_fibular_nerve: 'N. peroneus komunis', deep_fibular_nerve: 'N. peroneus profundus', superficial_fibular_nerve: 'N. peroneus superfisialis',
  sural_nerve: 'N. suralis', saphenous_nerve: 'N. safenus', saraf_plantaris: 'N. plantaris medial dan lateral', saraf_peroneus_profundus: 'N. peroneus profundus', saraf_peroneus_superfisialis: 'N. peroneus superfisialis',
});
isi('otot', {
  biseps_luar: ['Biseps brakii kaput longum', [-17.6, 138, 4, 9]], biseps_dalam: ['Biseps brakii kaput breve', [-16, 138, 4.4, 6]],
  brachialis_muscle: 'M. brakialis', coracobrachialis_muscle: 'M. korakobrakialis', clavicular_head_of_pectoralis_major_muscle: 'M. pektoralis mayor (klavikular)',
  sternocostal_head_of_pectoralis_major_muscle: 'M. pektoralis mayor (sternokostal)', abdominal_part_of_pectoralis_major_muscle: 'M. pektoralis mayor (abdominal)',
});
isi('ligamen', {
  collateral_metacarpophalangeal_ligaments: 'Lig. kolateral pangkal jari tangan', collateral_interphalangeal_ligaments_of_hand: 'Lig. kolateral ruas jari tangan',
  collateral_metatarsophalangeal_ligaments: 'Lig. kolateral pangkal jari kaki', collateral_interphalangeal_ligaments_of_foot: 'Lig. kolateral ruas jari kaki', 
  ligamen_ruas_ujung_jari_tengah: 'Lig. kolateral ruas ujung jari tengah', ligamen_ruas_ibu_jari: 'Lig. kolateral ruas ibu jari', ligamen_ruas_ujung_jari_kaki: 'Lig. kolateral ruas ujung jari kaki', ligamen_plantar_ibu_jari_kaki: 'Lig. plantar pangkal ibu jari kaki',
});
isi('kapsul', { articular_capsules_of_metatarsophalangeal_joints: 'Kapsul sendi pangkal jari kaki' });
// benda dari efek `tanam`
isi('logam', { implan_pelat: 'Pelat logam', ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`implan_sekrup_${n}`, 'Sekrup tulang'])) });
isi('benang', Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`jahitan_ligamen_${n}`, 'Jahitan ligamen'])));
isi('logam', { implan_femur: 'Komponen femur', implan_tibia: 'Komponen tibia', implan_batang: 'Batang femur (stem)', implan_kepala: 'Kepala femur buatan', implan_mangkuk: 'Mangkuk asetabulum', implan_sekrup_femur: 'Kancing femur', implan_sekrup_tibia: 'Sekrup tibia' });
isi('polietilen', { implan_bantalan: 'Bantalan polietilen' });
isi('cangkok', { cangkok_acl: 'Cangkok ACL', jahitan_meniskus: 'Jahitan meniskus', jahitan_meniskus_2: 'Jahitan meniskus' });
isi('trombus', { trombus: 'Sumbatan (trombus)' });
isi('kista', { kista_baker: 'Kista Baker' });
isi('saraf', {
  cauda_equina: 'Kauda ekuina dan akar saraf', white_matter_of_spinal_cord_2: 'Medula spinalis', spinal_ganglion: 'Ganglion radiks dorsalis', anterior_root_of_spinal_nerve: 'Radiks anterior', posterior_root_of_spinal_nerve: 'Radiks posterior',
  roots_of_brachial_plexus: 'Akar pleksus brakialis (C5–T1)', superior_trunk_of_brachial_plexus: 'Trunkus superior pleksus brakialis', middle_trunk_of_brachial_plexus: 'Trunkus medius pleksus brakialis', inferior_trunk_of_brachial_plexus: 'Trunkus inferior pleksus brakialis',
  suprascapular_nerve: 'N. supraskapularis', axillary_nerve: 'N. aksilaris', ulnar_nerve: 'N. ulnaris', median_nerve: 'N. medianus', radial_nerve: 'N. radialis', deep_branch_of_radial_nerve: 'N. radialis cabang dalam', superficial_branch_of_radial_nerve: 'N. radialis cabang superfisial',
  common_palmar_digital_branches_of_median_nerve: 'N. medianus cabang digital palmar komunis', proper_palmar_digital_branches_of_median_nerve: 'N. medianus cabang digital palmar propria', palmar_branch_of_median_nerve: 'N. medianus cabang palmar',
  sciatic_nerve: 'N. iskiadikus', tibial_nerve: 'N. tibialis',
});
isi('bursa', {
  intertubercular_tendon_sheath: 'Selubung tendon biseps', tendon_sheath_of_extensor_carpi_ulnaris: 'Selubung tendon ECU', synovial_sheaths_of_digits_of_hand: 'Selubung tendon fleksor jari',
  subacromial_bursa: 'Bursa subakromial', subdeltoid_bursa: 'Bursa subdeltoid', tendon_sheath_abd_pollicis_longus_ext_pollicis_brevis: 'Selubung tendon APL dan EPB',
  trochanteric_bursa_of_gluteus_maximus_muscle: 'Bursa trokanterika', trochanteric_bursa_of_gluteus_medius_muscle: 'Bursa gluteus medius', subcutaneous_trochanteric_bursa: 'Bursa trokanterika subkutan',
  suprapatellar_bursa: 'Bursa suprapatelar', deep_infrapatellar_bursa: 'Bursa infrapatelar profunda', subcutaneous_prepatellar_bursa: 'Bursa prepatelar', anserine_bursa: 'Bursa pes anserinus', infrapatellar_fat_pad: 'Bantalan lemak infrapatelar', subtendinous_calcaneal_bursa: 'Bursa retrokalkaneal',
});

export const STRUKTUR = S;

// Ada di berkas glb tetapi hanya tampil bila kasusnya menyebutnya di `tampil`, supaya kasus lain tidak penuh.
export const EKSTRA = new Set(`multifidus_colli_muscle semispinalis_colli_muscle short_head_of_biceps_brachii intertubercular_tendon_sheath articular_capsule_of_acromioclavicular_joint
  articular_disc_of_distal_radio_ulnar_joint palmar_radio_ulnar_ligament dorsal_radio_ulnar_ligament ulnar_collateral_ligament_of_wrist_joint tendon_sheath_of_extensor_carpi_ulnaris synovial_sheaths_of_digits_of_hand
  anterior_sacro_iliac_ligament interosseous_sacro_iliac_ligament posterior_sacro_iliac_ligament gracilis_muscle sartorius_muscle semitendinosus_muscle
  posterior_tibiofibular_ligament tibialis_posterior_muscle flexor_digitorum_longus sesamoid_bones_of_foot
  brachioradialis_muscle scapholunate_interosseous_ligament dorsal_radiocarpal_ligament radial_collateral_ligament_of_wrist_joint atlas_c1 axis_c2`.split(/\s+/));
