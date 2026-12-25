// Struktur yang masuk ke tiap model regio (sisi kanan tubuh). Nama = nama struktur Z-Anatomy tanpa akhiran _r.
// pusat/radius dalam cm (koordinat atlas: +Y atas, +Z depan, kanan pasien = X negatif).
// Segitiga di luar radius dibuang. halus = berapa kali segitiga dibelah agar perubahan patologi mulus.
const s = (t) => t.trim().split(/\s+/);

const RUAS_T = Array.from({ length: 12 }, (_, i) => i + 1);
const IGA = s('first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth');

const OTOT_PINGGANG = s(`iliocostalis_lumborum_muscle longissimus_thoracis_muscle spinalis_thoracis_muscle multifidus_lumborum_muscle quadratus_lumborum_muscle
  internal_abdominal_oblique_muscle gluteus_maximus_muscle gluteus_medius_muscle`);
const OTOT_PUNGGUNG_ATAS = s(`ascending_part_of_trapezius_muscle transverse_part_of_trapezius_muscle descending_part_of_trapezius_muscle splenius_capitis_muscle splenius_colli_muscle levator_scapulae sternocleidomastoid_muscle
  rhomboid_major_muscle rhomboid_minor_muscle latissimus_dorsi_muscle infraspinatus_muscle teres_minor_muscle teres_major_muscle long_head_of_triceps_brachii lateral_head_of_triceps_brachii
  scapular_spinal_part_of_deltoid_muscle acromial_part_of_deltoid_muscle scapula clavicle humerus parietal_bone temporal_bone`);

const OTOT_WAJAH = s(`frontalis_muscle orbital_part_of_orbicularis_oculi palpebral_part_of_orbicularis_oculi orbicularis_oris_muscle zygomaticus_major_muscle zygomaticus_minor_muscle
  levator_labii_superioris risorius_muscle bucinator depressor_anguli_oris depressor_labii_inferioris mentalis_muscle nasalis_muscle`);
const OTOT_KEPALA = s(`temporalis_muscle superficial_part_of_masseter deep_part_of_masseter occipitalis_muscle ascending_part_of_trapezius_muscle splenius_capitis_muscle sternocleidomastoid_muscle`);
const TENGKORAK = s('maxilla parietal_bone temporal_bone zygomatic_bone nasal_bone');
// bagian otak: girus dan sulkus digabung per lobus; arteri = arteri serebri media beserta cabangnya
const OTAK = {
  lobus_frontal: s(`inferior_frontal_sulcus orbital_part_of_inferior_frontal_gyrus lat_fis_ant_horizont lat_fis_ant_vertical middle_frontal_gyrus olfactory_sulcus opercular_part_of_inferior_frontal_gyrus orbital_gyri
    orbital_gyri_frontomarginal_gyrus_and_sulcus orbital_sulci_h_shaped_orbital_sulci orbital_sulci_lateral_orbital_sulcus straight_gyrus_gyrus_rectus superior_frontal_gyrus superior_frontal_sulcus
    transverse_frontopolar_gyrus_and_sulcus triangular_part_of_inferior_frontal_gyrus precentral_sulcus_inferior_part precentral_sulcus_superior_part insula_subcentral_gyrus_and_ant_and_post_sulci
    cingulate_gyrus_and_sulcus_middle_anterior_part cingulate_gyrus_and_sulcus_middle_posterior_part circular_sulcus_of_insula`),
  korteks_motorik: s('precentral_gyrus central_sulcus paracentral_gyrus_and_sulcus paracentral_sulcus'),
  korteks_sensorik: s('postcentral_gyrus postcentral_sulcus'),
  lobus_parietal: s(`angular_gyrus intraparietal_sulcus precuneus superior_parietal_lobule supramarginal_gyrus sulcus_interm_prim_jensen subparietal_sulcus parieto_occipital_sulcus lat_fis_post
    cingulate_gyrus_posteroventral_part cingulate_gyrus_and_sulcus_posterior_dorsal_part cingulate_sulcus_marginal_part`),
  lobus_temporal: s(`inferior_temporal_gyrus inferior_temporal_sulcus lateral_occipitotemporal_gyrus medial_occipitotemporal_gyrus_parahippocampal middle_temporal_gyrus occipitotemporal_sulcus_lateral_part
    superior_temporal_gyrus_lateral_part superior_temporal_sulcus temporal_plane temporal_pole transverse_temporal_gyri collateral_sulcus`),
  lobus_oksipital: s(`anterior_occipital_sulcus posterior_transverse_collateral_sulcus calcarine_sulcus cuneus inferior_occipital_gyrus_and_sulcus lateral_occipital_gyrus_middle_occipital_gyrus lingual_gyrus lunate_sulcus
    occipital_pole superior_occipital_gyri transverse_occipital_sulcus`),
  serebelum: s(`anterior_quadrangular_lobule biventral_lobule central_lobule culmen declive flocculus folium_of_vermis gracile_lobule inferior_semilunar_lobule posterior_quadrangular_lobule pyramis_of_vermis
    superior_semilunar_lobule tonsil_of_cerebellum tuber_of_vermis uvula_of_vermis wing_of_central_lobule`),
  batang_otak: s('midbrain pons medulla_oblongata olive pyramid_of_medulla_oblongata base_of_peduncle'),
  arteri_serebri_media: s(`middle_cerebral_artery_m1_segment insular_branches_of_middle_cerebral_artery_m2 anterior_temporal_branch artery_of_precentral_sulcus middle_cerebral_artery_m3_segment artery_of_central_sulcus
    parietal_branches_of_middle_cerebral_artery postcentral_arterial_branch posterior_parietal_artery posterior_temporal_branch temporal_branches_of_middle_cerebral_artery temporo_occipital_branch branch_to_angular_gyrus
    prefrontal_artery lateral_frontobasal_artery`),
  arteri_karotis_interna: s('internal_carotid_artery'),
};
const JARI_KAKI = ['first', 'second', 'third', 'fourth', 'fifth'].map((n) => `${n}_metatarsal_bone proximal_phalanx_of_${n}_finger_of_foot distal_phalanx_of_${n}_finger_of_foot ${n === 'first' ? '' : `middle_phalanx_of_${n}_finger_of_foot`}`).join(' ');
const TULANG_KAKI = `talus calcaneus navicular_bone cuboid_bone medial_cuneiform_bone intermediate_cuneiform_bone lateral_cuneiform_bone ${JARI_KAKI}`;

export const REGIO = {
  lumbal: {
    pusat: [0, 100.5, 2.5], radius: 11,
    struktur: s(`vertebra_l2 vertebra_l3 vertebra_l4 vertebra_l5 sacrum
      intervertebral_disc_l2_l3 intervertebral_disc_l3_l4 intervertebral_disc_l4_l5 intervertebral_disc_l5_s1
      nucleus_pulposus_l2_l3 nucleus_pulposus_l3_l4 nucleus_pulposus_l4_l5 nucleus_pulposus_l5_s1
      cauda_equina anterior_longitudinal_ligament posterior_longitudinal_ligament ligamenta_flava
      supraspinous_ligament interspinous_ligaments
      `),
    halus: { intervertebral_disc_l3_l4: 1, intervertebral_disc_l4_l5: 1, intervertebral_disc_l5_s1: 1 },
  },
  servikal: {
    pusat: [0, 147, 2.5], radius: 9,
    struktur: s(`vertebra_c3 vertebra_c4 vertebra_c5 vertebra_c6 vertebra_c7 vertebra_t1
      intervertebral_disc_c3_c4 intervertebral_disc_c4_c5 intervertebral_disc_c5_c6 intervertebral_disc_c6_c7 intervertebral_disc_c7_t1
      nucleus_pulposus_c3_c4 nucleus_pulposus_c4_c5 nucleus_pulposus_c5_c6 nucleus_pulposus_c6_c7 nucleus_pulposus_c7_t1
      white_matter_of_spinal_cord_2 spinal_ganglion anterior_root_of_spinal_nerve posterior_root_of_spinal_nerve
      roots_of_brachial_plexus superior_trunk_of_brachial_plexus middle_trunk_of_brachial_plexus inferior_trunk_of_brachial_plexus
      anterior_longitudinal_ligament posterior_longitudinal_ligament ligamenta_flava interspinous_ligaments nuchal_ligament
      multifidus_colli_muscle semispinalis_colli_muscle`),
    halus: { intervertebral_disc_c5_c6: 1, intervertebral_disc_c6_c7: 1 },
  },
  bahu: {
    pusat: [-15, 138, 1], radius: 14,
    struktur: s(`humerus scapula clavicle glenoid_labrum articular_capsule_of_glenohumeral_joint
      coraco_acromial_ligament coracohumeral_ligament acromioclavicular_ligament conoid_ligament trapezoid_ligament
      supraspinatus_muscle infraspinatus_muscle teres_minor_muscle subscapularis_muscle long_head_of_biceps_brachii
      acromial_part_of_deltoid_muscle clavicular_part_of_deltoid_muscle scapular_spinal_part_of_deltoid_muscle
      subacromial_bursa subdeltoid_bursa suprascapular_nerve axillary_nerve
      short_head_of_biceps_brachii intertubercular_tendon_sheath articular_capsule_of_acromioclavicular_joint`),
    halus: { supraspinatus_muscle: 1, subacromial_bursa: 1 },
  },
  siku: {
    pusat: [-23, 109, 2], radius: 12,
    struktur: s(`humerus radius ulna annular_ligament_of_radius radial_collateral_ligament ulnar_collateral_ligament
      articular_capsule_of_elbow_joint
      extensor_carpi_radialis_brevis extensor_carpi_radialis_longus extensor_digitorum extensor_digiti_minimi
      humeral_head_of_extensor_carpi_ulnaris ulnar_head_of_extensor_carpi_ulnaris anconeus_muscle supinator
      superficial_head_of_pronator_teres deep_head_of_pronator_teres flexor_carpi_radialis palmaris_longus_muscle humero_ulnar_head_of_flexor_digitorum_superficialis
      humeral_head_of_flexor_carpi_ulnaris ulnar_head_of_flexor_carpi_ulnaris
      ulnar_nerve median_nerve radial_nerve deep_branch_of_radial_nerve superficial_branch_of_radial_nerve
      brachioradialis_muscle`),
    halus: { extensor_carpi_radialis_brevis: 1, superficial_head_of_pronator_teres: 1, flexor_carpi_radialis: 1 },
  },
  tangan: {
    pusat: [-27, 82.5, 8.5], radius: 15,
    struktur: s(`radius ulna scaphoid_bone lunate_bone triquetrum_bone pisiform_bone trapezium_bone trapezoid_bone capitate_bone hamate_bone
      first_metacarpal_bone second_metacarpal_bone third_metacarpal_bone fourth_metacarpal_bone fifth_metacarpal_bone
      proximal_phalanx_of_first_finger_of_hand proximal_phalanx_of_second_finger_of_hand proximal_phalanx_of_third_finger_of_hand proximal_phalanx_of_fourth_finger_of_hand proximal_phalanx_of_fifth_finger_of_hand
      middle_phalanx_of_second_finger_of_hand middle_phalanx_of_third_finger_of_hand middle_phalanx_of_fourth_finger_of_hand middle_phalanx_of_fifth_finger_of_hand
      distal_phalanx_of_first_finger_of_hand distal_phalanx_of_second_finger_of_hand distal_phalanx_of_third_finger_of_hand distal_phalanx_of_fourth_finger_of_hand distal_phalanx_of_fifth_finger_of_hand
      flexor_retinaculum_of_wrist extensor_retinaculum_of_wrist
      median_nerve common_palmar_digital_branches_of_median_nerve proper_palmar_digital_branches_of_median_nerve palmar_branch_of_median_nerve
      flexor_digitorum_profundus humero_ulnar_head_of_flexor_digitorum_superficialis flexor_pollicis_longus flexor_carpi_radialis
      abductor_pollicis_longus extensor_pollicis_brevis extensor_pollicis_longus tendon_sheath_abd_pollicis_longus_ext_pollicis_brevis
      abductor_pollicis_brevis opponens_pollicis_muscle superficial_head_of_flexor_pollicis_brevis
      superficial_branch_of_radial_nerve
      articular_disc_of_distal_radio_ulnar_joint palmar_radio_ulnar_ligament dorsal_radio_ulnar_ligament
      ulnar_collateral_ligament_of_wrist_joint tendon_sheath_of_extensor_carpi_ulnaris synovial_sheaths_of_digits_of_hand
      scapholunate_interosseous_ligament dorsal_radiocarpal_ligament radial_collateral_ligament_of_wrist_joint`),
    halus: { articular_disc_of_distal_radio_ulnar_joint: 3, dorsal_radiocarpal_ligament: 1, flexor_retinaculum_of_wrist: 1, tendon_sheath_abd_pollicis_longus_ext_pollicis_brevis: 1 },
  },
  panggul: {
    pusat: [-8, 87.5, 1.5], radius: 15,
    struktur: s(`hip_bone femur sacrum acetabular_labrum articular_capsule_of_hip_joint ligament_of_head_of_femur
      piriformis_muscle superior_gemellus_muscle inferior_gemellus_muscle obturator_internus quadratus_femoris_muscle
      gluteus_medius_muscle gluteus_minimus_muscle gluteus_maximus_muscle
      sciatic_nerve sacrotuberous_ligament sacrospinous_ligament
      trochanteric_bursa_of_gluteus_maximus_muscle trochanteric_bursa_of_gluteus_medius_muscle subcutaneous_trochanteric_bursa
      anterior_sacro_iliac_ligament interosseous_sacro_iliac_ligament posterior_sacro_iliac_ligament`),
    halus: { trochanteric_bursa_of_gluteus_maximus_muscle: 1 },
  },
  lutut: {
    pusat: [-7.7, 43.5, 2.5], radius: 12,
    struktur: s(`femur tibia fibula patella medial_meniscus lateral_meniscus anterior_cruciate_ligament posterior_cruciate_ligament
      superficial_part_of_tibial_collateral_ligament deep_part_of_tibial_collateral_ligament fibular_collateral_ligament transverse_ligament_of_knee
      medial_patellar_retinaculum lateral_patellar_retinaculum articular_capsule_of_knee_joint infrapatellar_fat_pad
      rectus_femoris_muscle vastus_medialis_muscle vastus_lateralis_muscle iliotibial_tract
      suprapatellar_bursa deep_infrapatellar_bursa subcutaneous_prepatellar_bursa anserine_bursa
      gracilis_muscle sartorius_muscle semitendinosus_muscle`),
    halus: { patella: 2, medial_meniscus: 2, lateral_meniscus: 1, superficial_part_of_tibial_collateral_ligament: 1, rectus_femoris_muscle: 0 },
  },
  kaki: {
    pusat: [-8.5, 7, 4], radius: 17,
    struktur: s(`tibia fibula talus calcaneus navicular_bone cuboid_bone medial_cuneiform_bone intermediate_cuneiform_bone lateral_cuneiform_bone
      first_metatarsal_bone second_metatarsal_bone third_metatarsal_bone fourth_metatarsal_bone fifth_metatarsal_bone
      proximal_phalanx_of_first_finger_of_foot proximal_phalanx_of_second_finger_of_foot proximal_phalanx_of_third_finger_of_foot proximal_phalanx_of_fourth_finger_of_foot proximal_phalanx_of_fifth_finger_of_foot
      middle_phalanx_of_second_finger_of_foot middle_phalanx_of_third_finger_of_foot middle_phalanx_of_fourth_finger_of_foot middle_phalanx_of_fifth_finger_of_foot
      distal_phalanx_of_first_finger_of_foot distal_phalanx_of_second_finger_of_foot distal_phalanx_of_third_finger_of_foot distal_phalanx_of_fourth_finger_of_foot distal_phalanx_of_fifth_finger_of_foot
      anterior_talofibular_ligament calcaneofibular_ligament posterior_talofibular_ligament anterior_tibiofibular_ligament
      tibionavicular_ligament tibiocalcaneal_ligament posterior_tibiotalar_ligament interosseous_membrane_of_leg
      calcaneal_tendon soleus_muscle lateral_head_of_gastrocnemius medial_head_of_gastrocnemius
      plantar_aponeurosis flexor_digitorum_brevis abductor_hallucis abductor_digiti_minimi_of_foot
      fibularis_longus_muscle fibularis_brevis_muscle subtendinous_calcaneal_bursa tibial_nerve
      posterior_tibiofibular_ligament tibialis_posterior_muscle flexor_digitorum_longus sesamoid_bones_of_foot`),
    halus: { anterior_tibiofibular_ligament: 1, anterior_talofibular_ligament: 3, calcaneofibular_ligament: 2, posterior_talofibular_ligament: 1, plantar_aponeurosis: 2 },
  },
  // cermin: struktur sisi kanan disalin ke kiri (akhiran _kiri) karena atlas hanya dipakai sisi kanannya
  punggung: {
    pusat: [0, 117, 4], radius: 38,
    struktur: s(`vertebra_c7 ${RUAS_T.map((n) => `vertebra_t${n}`).join(' ')} vertebra_l1 vertebra_l2 vertebra_l3 vertebra_l4 vertebra_l5 sacrum
      ${RUAS_T.slice(0, -1).map((n) => `intervertebral_disc_t${n}_t${n + 1}`).join(' ')} intervertebral_disc_t12_l1
      intervertebral_disc_l1_l2 intervertebral_disc_l2_l3 intervertebral_disc_l3_l4 intervertebral_disc_l4_l5 intervertebral_disc_l5_s1
      body_of_sternum manubrium_of_sternum white_matter_of_spinal_cord_2 cauda_equina hip_bone ${IGA.map((n) => `${n}_rib`).join(' ')}
      ${IGA.slice(0, 10).map((n) => `costal_cartilage_of_${n}_rib`).join(' ')}`),
    cermin: ['hip_bone', ...IGA.map((n) => `${n}_rib`), ...IGA.slice(0, 10).map((n) => `costal_cartilage_of_${n}_rib`)],
    halus: { vertebra_l1: 1 },
  },
  // otot punggung bawah dilihat dari belakang, untuk portal pasien (nyeri pinggang tanpa kelainan diskus atau saraf)
  pinggang: {
    pusat: [0, 104, -1], radius: 19,
    struktur: s(`vertebra_t10 vertebra_t11 vertebra_t12 vertebra_l1 vertebra_l2 vertebra_l3 vertebra_l4 vertebra_l5 sacrum
      hip_bone tenth_rib eleventh_rib twelfth_rib ${OTOT_PINGGANG.join(' ')}`),
    cermin: ['hip_bone', 'tenth_rib', 'eleventh_rib', 'twelfth_rib', ...OTOT_PINGGANG],
  },
  // leher belakang, bahu, dan punggung atas dari belakang, untuk portal pasien
  punggungatas: {
    pusat: [0, 136, -2], radius: 29,
    struktur: s(`occipital_bone ${OTOT_PUNGGUNG_ATAS.join(' ')}`),
    cermin: OTOT_PUNGGUNG_ATAS,
  },
  // dinding dada samping dengan serratus anterior, untuk portal pasien; lengan dan latissimus tidak disertakan karena menutupi
  dadasamping: {
    pusat: [-9, 128, 3], radius: 20,
    struktur: s(`serratus_anterior_muscle external_intercostal_muscles infraspinatus_muscle teres_minor_muscle subscapularis_muscle supraspinatus_muscle
      scapula clavicle body_of_sternum manubrium_of_sternum ${IGA.map((n) => `${n}_rib`).join(' ')} ${IGA.slice(0, 10).map((n) => `costal_cartilage_of_${n}_rib`).join(' ')}`),
  },
  // Bagian lengan, dada, dan jari untuk ilustrasi kasus di PDF pasien (tools/ilustrasi-kasus)
  lenganatas: {
    pusat: [-19.5, 124, 3], radius: 23,
    gabung: { biseps_luar: ['long_head_of_biceps_brachii'], biseps_dalam: ['short_head_of_biceps_brachii'] }, // nama sendiri: di regio bahu keduanya digambar sebagai tendon
    struktur: s(`humerus scapula clavicle radius ulna biseps_luar biseps_dalam brachialis_muscle coracobrachialis_muscle
      acromial_part_of_deltoid_muscle clavicular_part_of_deltoid_muscle scapular_spinal_part_of_deltoid_muscle teres_minor_muscle teres_major_muscle axillary_nerve radial_nerve`),
    halus: { biseps_luar: 1, biseps_dalam: 1 },
  },
  dadadepan: {
    pusat: [-9, 132, 7], radius: 20,
    struktur: s(`clavicular_head_of_pectoralis_major_muscle sternocostal_head_of_pectoralis_major_muscle abdominal_part_of_pectoralis_major_muscle pectoralis_minor_muscle
      clavicle scapula humerus body_of_sternum manubrium_of_sternum ${IGA.slice(0, 8).map((n) => `${n}_rib`).join(' ')} ${IGA.slice(0, 7).map((n) => `costal_cartilage_of_${n}_rib`).join(' ')}`),
    halus: { clavicular_head_of_pectoralis_major_muscle: 1, sternocostal_head_of_pectoralis_major_muscle: 1 },
  },
  lenganbawah: {
    pusat: [-25, 96, 4], radius: 21,
    struktur: s(`humerus radius ulna scaphoid_bone lunate_bone triquetrum_bone pisiform_bone trapezium_bone trapezoid_bone capitate_bone hamate_bone
      ${IGA.slice(0, 5).map((n) => `${n}_metacarpal_bone proximal_phalanx_of_${n}_finger_of_hand`).join(' ')}
      extensor_carpi_radialis_brevis extensor_carpi_radialis_longus extensor_digitorum humeral_head_of_extensor_carpi_ulnaris ulnar_head_of_extensor_carpi_ulnaris extensor_retinaculum_of_wrist`),
  },
  jaritangan: {
    pusat: [-28, 77, 10], radius: 13,
    struktur: s(`scaphoid_bone lunate_bone triquetrum_bone pisiform_bone trapezium_bone trapezoid_bone capitate_bone hamate_bone
      ${IGA.slice(0, 5).map((n) => `${n}_metacarpal_bone ${['proximal', 'middle', 'distal'].filter((r) => n !== 'first' || r !== 'middle').map((r) => `${r}_phalanx_of_${n}_finger_of_hand`).join(' ')}`).join(' ')}
      collateral_metacarpophalangeal_ligaments collateral_interphalangeal_ligaments_of_hand ligamen_ruas_ujung_jari_tengah ligamen_ruas_ibu_jari`),
    pisah: { ligamen_ruas_ujung_jari_tengah: ['collateral_interphalangeal_ligaments_of_hand', [-28.5, 71.05, 13.35, 0.8]], ligamen_ruas_ibu_jari: ['collateral_interphalangeal_ligaments_of_hand', [-32.5, 79, 11.35, 0.8]] },
    halus: { collateral_metacarpophalangeal_ligaments: 1, collateral_interphalangeal_ligaments_of_hand: 1 },
  },
  jarikaki: {
    pusat: [-9, 3, 11], radius: 13,
    struktur: s(`navicular_bone cuboid_bone medial_cuneiform_bone intermediate_cuneiform_bone lateral_cuneiform_bone sesamoid_bones_of_foot
      ${IGA.slice(0, 5).map((n) => `${n}_metatarsal_bone ${['proximal', 'middle', 'distal'].filter((r) => n !== 'first' || r !== 'middle').map((r) => `${r}_phalanx_of_${n}_finger_of_foot`).join(' ')}`).join(' ')}
      collateral_metatarsophalangeal_ligaments collateral_interphalangeal_ligaments_of_foot articular_capsules_of_metatarsophalangeal_joints ligamen_ruas_ujung_jari_kaki ligamen_plantar_ibu_jari_kaki`),
    pisah: { ligamen_ruas_ujung_jari_kaki: ['collateral_interphalangeal_ligaments_of_foot', [-10.25, 1.45, 17.75, 0.7]], ligamen_plantar_ibu_jari_kaki: ['plantar_metatarsophalangeal_ligaments', [-7.3, 1.6, 12.8, 0.8]] },
    halus: { ligamen_plantar_ibu_jari_kaki: 1, collateral_metatarsophalangeal_ligaments: 1, collateral_interphalangeal_ligaments_of_foot: 1, articular_capsules_of_metatarsophalangeal_joints: 1 },
  },
  paha: {
    pusat: [-8, 63, 2], radius: 30,
    struktur: s(`hip_bone femur tibia fibula patella long_head_of_biceps_femoris short_head_of_biceps_femoris semitendinosus_muscle semimembranosus_muscle
      rectus_femoris_muscle vastus_medialis_muscle vastus_lateralis_muscle vastus_intermedius_muscle adductor_longus adductor_magnus gracilis_muscle sciatic_nerve`),
    halus: { long_head_of_biceps_femoris: 1, rectus_femoris_muscle: 1 },
  },
  // tungkai utuh untuk portal pasien (sendi lutut dan panggul yang benar-benar menekuk, lihat src/components/portal/sendi3d)
  tungkai: {
    pusat: [-8, 50, 3], radius: 62,
    struktur: s(`hip_bone femur tibia fibula patella talus calcaneus navicular_bone cuboid_bone medial_cuneiform_bone intermediate_cuneiform_bone lateral_cuneiform_bone
      ${['first', 'second', 'third', 'fourth', 'fifth'].map((n) => `${n}_metatarsal_bone proximal_phalanx_of_${n}_finger_of_foot distal_phalanx_of_${n}_finger_of_foot ${n === 'first' ? '' : `middle_phalanx_of_${n}_finger_of_foot`}`).join(' ')}
      medial_meniscus lateral_meniscus anterior_cruciate_ligament posterior_cruciate_ligament superficial_part_of_tibial_collateral_ligament fibular_collateral_ligament
      rectus_femoris_muscle vastus_medialis_muscle vastus_lateralis_muscle vastus_intermedius_muscle sartorius_muscle tensor_fasciae_latae iliotibial_tract
      adductor_longus adductor_magnus gracilis_muscle long_head_of_biceps_femoris short_head_of_biceps_femoris semitendinosus_muscle semimembranosus_muscle
      gluteus_maximus_muscle gluteus_medius_muscle
      medial_head_of_gastrocnemius lateral_head_of_gastrocnemius soleus_muscle calcaneal_tendon tibialis_anterior_muscle extensor_digitorum_longus extensor_hallucis_longus
      fibularis_longus_muscle fibularis_brevis_muscle flexor_digitorum_longus`),
    halus: { patella: 1 },
  },
  // tengkorak, otot kepala, otot wajah, N. fasialis, dan sendi rahang (dibelah agar perubahan mulus)
  kepala: {
    pusat: [0, 156, 4], radius: 19,
    struktur: s(`frontal_bone occipital_bone sphenoid_bone mandible ${TENGKORAK.join(' ')} ${OTOT_WAJAH.join(' ')} ${OTOT_KEPALA.join(' ')}
      superior_head_of_lateral_pterygoid_muscle inferior_head_of_lateral_pterygoid_muscle atlas_c1 axis_c2 vertebra_c3 vertebra_c4 vertebra_c5 vertebra_c6 vertebra_c7
      articular_disc_of_temporomandibular_joint articular_capsule_of_temporomandibular_joint facial_nerve_vii`),
    cermin: [...TENGKORAK, ...OTOT_WAJAH, ...OTOT_KEPALA],
    halus: { articular_disc_of_temporomandibular_joint: 2 },
  },
  otak: { pusat: [0, 161, 3], radius: 16, gabung: OTAK, struktur: Object.keys(OTAK), cermin: Object.keys(OTAK) },
  // celah antara otot skalenus, iga I, dan klavikula (thoracic outlet)
  leherdepan: {
    pusat: [-6, 142.5, 4], radius: 13,
    gabung: {
      pleksus_brakialis: s(`superior_trunk_of_brachial_plexus middle_trunk_of_brachial_plexus inferior_trunk_of_brachial_plexus anterior_division_of_superior_trunk_of_brachial_plexus posterior_division_of_superior_trunk_of_brachial_plexus
        anterior_division_of_middle_trunk_of_brachial_plexus posterior_division_of_middle_trunk_of_brachial_plexus anterior_division_of_inferior_trunk_of_brachial_plexus posterior_division_of_inferior_trunk_of_brachial_plexus
        posterior_cord_of_brachial_plexus`),
      arteri_subklavia: s('right_subclavian_artery axillary_artery'), vena_subklavia: s('right_subclavian_vein axillary_vein'),
    },
    struktur: s(`vertebra_c3 vertebra_c4 vertebra_c5 vertebra_c6 vertebra_c7 vertebra_t1 vertebra_t2 intervertebral_disc_c3_c4 intervertebral_disc_c4_c5 intervertebral_disc_c5_c6 intervertebral_disc_c6_c7 intervertebral_disc_c7_t1
      first_rib second_rib third_rib costal_cartilage_of_first_rib manubrium_of_sternum clavicle scapula scalenus_anterior_muscle scalenus_medius_muscle scalenus_posterior_muscle pectoralis_minor_muscle
      roots_of_brachial_plexus pleksus_brakialis arteri_subklavia vena_subklavia`),
  },
  // punggung atas lengkap dengan tulang belakang dan iga (berkas punggungatas milik portal pasien tidak memuatnya)
  belikat: {
    pusat: [0, 136, -2], radius: 25,
    struktur: s(`vertebra_c3 vertebra_c4 vertebra_c5 vertebra_c6 vertebra_c7 ${RUAS_T.slice(0, 10).map((n) => `vertebra_t${n}`).join(' ')} ${IGA.slice(0, 10).map((n) => `${n}_rib`).join(' ')}
      occipital_bone parietal_bone temporal_bone scapula clavicle humerus serratus_anterior_muscle ascending_part_of_trapezius_muscle transverse_part_of_trapezius_muscle descending_part_of_trapezius_muscle
      splenius_capitis_muscle levator_scapulae rhomboid_major_muscle rhomboid_minor_muscle latissimus_dorsi_muscle infraspinatus_muscle teres_minor_muscle teres_major_muscle`),
    cermin: s(`${IGA.slice(0, 10).map((n) => `${n}_rib`).join(' ')} parietal_bone temporal_bone scapula clavicle humerus ascending_part_of_trapezius_muscle transverse_part_of_trapezius_muscle descending_part_of_trapezius_muscle
      splenius_capitis_muscle levator_scapulae rhomboid_major_muscle rhomboid_minor_muscle latissimus_dorsi_muscle infraspinatus_muscle teres_minor_muscle teres_major_muscle`),
  },
  ekor: {
    pusat: [0, 88, -1], radius: 13,
    struktur: s('sacrum coccyx hip_bone sacrotuberous_ligament sacrospinous_ligament gluteus_maximus_muscle'),
    cermin: s('hip_bone sacrotuberous_ligament sacrospinous_ligament gluteus_maximus_muscle'),
  },
  // lutut sampai kaki
  betis: {
    pusat: [-8.5, 25, 3], radius: 30,
    struktur: s(`femur tibia fibula patella ${TULANG_KAKI} medial_head_of_gastrocnemius lateral_head_of_gastrocnemius soleus_muscle calcaneal_tendon popliteus_muscle
      tibialis_anterior_muscle extensor_digitorum_longus extensor_hallucis_longus fibularis_longus_muscle common_fibular_nerve deep_fibular_nerve superficial_fibular_nerve tibial_nerve`),
    halus: { popliteus_muscle: 1, tibialis_anterior_muscle: 1 },
  },
  sarafkaki: {
    pusat: [-9, 10, 6], radius: 22,
    gabung: {
      saraf_plantaris: s(`lateral_plantar_nerve common_plantar_digital_branches_of_lateral_plantar_nerve proper_plantar_digital_branches_of_lateral_plantar_nerve
        medial_plantar_nerve common_plantar_digital_branches_of_medial_plantar_nerve proper_plantar_digital_branches_of_medial_plantar_nerve`),
      saraf_peroneus_profundus: s('deep_fibular_nerve dorsal_digital_branches_of_deep_fibular_nerve'),
      saraf_peroneus_superfisialis: s('superficial_fibular_nerve dorsal_digital_branches_of_superficial_fibular_nerve'),
    },
    struktur: s(`tibia fibula ${TULANG_KAKI} tibial_nerve sural_nerve saphenous_nerve saraf_plantaris saraf_peroneus_profundus saraf_peroneus_superfisialis`),
  },
};
