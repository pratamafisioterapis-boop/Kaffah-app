-- Saran latihan dilengkapi untuk 20 diagnosa terbanyak (180 hari terakhir, di luar diagnosa umum yang memilih bagian tubuh).
-- Yang sudah tepat dipertahankan; tambahan mengutamakan latihan yang sudah punya video. Resep pasien tidak berubah.
update public.diagnosis_exercise_plans d set
  phase1 = string_to_array(v.f1, ' '), phase2 = string_to_array(v.f2, ' '), phase3 = string_to_array(v.f3, ' ')
from (values
  ('low back pain', 'LB01 LB02 LB03 LB07 BX01 GN01', 'LB05 LB08 LB09 LB15 LB16 LB17', 'LB10 LB11 LB12 LB14 AN01 HP14 GN04'),
  ('piriformis syndrome', 'LB15 DU01 LB02 LB03 LB07', 'HP02 HP03 LB08 HK01 LB16 LB18', 'CW01 HP12 AN01 HP13 KN10'),
  ('ankle sprain', 'AK02 AK08 AK05', 'NR03 AK03 AK09 EA01 IN01 AK06 AK10', 'AK11 KN17 DL01 AK17 AK12 AK16'),
  ('knee osteoarthritis', 'KN01 KN03 HP17 KN20 LB16 GN02', 'KN04 KN05 KN08 HP03 LB08 GN09', 'SX18 HP13 HP14 KN07 AK10 GN01 GN03'),
  ('plantar fasciitis', 'AK04 AK03 FO01 AK05 AK02', 'AK15 AK06 AK05 AK09 AK10', 'AK15 DL01 KN17 AK12 GN01'),
  ('chondromalacia patella', 'KN01 HP17 HP02 LB16 AK03', 'KN04 KN05 HP03 LB08 HP12 KN14', 'SX18 HP13 KN10 KN09 CW01 AK10'),
  ('rotator cuff syndrome', 'SH01 SH07 SH06 CX09 SH17', 'BA01 RT01 SH11 SH12 SH04 CX10', 'SH10 SH13 SH14 SH15 PH01'),
  ('ischialgia', 'PL01 LB04 LB01 LB07 LB18 GN01', 'LB09 LB08 HP02 LB15 LB16 LB18', 'LB10 LB11 LB12 LB14 GN09 GN04'),
  ('meniscus lesion', 'KN01 KN03 HP17 KN20 HP03', 'KN04 KN05 KN08 LB08 AK06 AK10', 'SX18 HP13 KN07 KN10 KN17'),
  ('iliotibial band syndrome', 'HP02 HP03 LB17 LB15 KN14', 'CW01 HP12 LB08 BK01 SX18', 'HP13 DJ01 KN10 LB11 GN11'),
  ('hernia nucleus pulposus', 'PL01 LB04 LB01 LB07 LB18 GN01', 'LB09 LB08 HP02 LB15 LB16 LB18', 'LB10 LB11 LB12 LB14 GN09 GN04'),
  ('shoulder impingement', 'SH01 SH07 SH06 CX09 SH17', 'BA01 RT01 SH11 SH12 SH04 CX10', 'SH10 SH13 SH14 SH15 PH01'),
  ('stroke with hemiparesis', 'NR01 NR25 NR05 LB08 HP01', 'NR03 GN09 NR17 NR07 NR09 NR10', 'NR06 NR11 HP13 GR02 NR12 NR07 GN04'),
  ('tennis elbow', 'EW04 EW01 EW15 EW17 EW11', 'EW03 WR01 EW05 EW06 CX09', 'EW07 EW16 EW05 SH11 BA01'),
  ('facet joint syndrome', 'LB02 LB03 LB01 LB06 GN01', 'LB05 LB16 LB17 LB07 LB08 HP02', 'LB09 LB10 LB11 LB12 LB14 GN03'),
  ('lumbar spondylosis', 'LB02 LB03 LB01 LB06 GN01', 'LB05 LB16 LB17 LB07 LB08 HP02', 'LB09 LB10 LB11 LB12 LB14 GN03'),
  ('strain gastroc', 'AK02 AK08 AK03 AK05', 'EV01 SX11 AK06 AK07 AK10', 'AK07 DL01 KN17 AK16 GN11'),
  ('de quervain disease', 'EW12 EW13 EW17 EW15', 'EW04 EW13 EW07 EW01 EW02', 'EW07 EW06 EW05 EW16'),
  -- Peregangan quadriceps pindah ke fase 2 dan step-down ke fase 3, sesuai kalimat perhatiannya.
  ('quadriceps strain', 'KN01 KN03 LB08 GN02', 'KN20 HP17 KN04 HP08 KN05 HP14', 'SX18 HP13 KN07 KN18 GN11'),
  ('shin splint', 'AK02 AK08 AK03 AK05', 'AK09 IN01 AK06 AK10 AK05 HP03', 'DL01 KN10 AK11 AK12 AK17 GN11')
) v(kunci, f1, f2, f3) where d.diagnosis_key = v.kunci;

update public.diagnosis_exercise_plans set caution = replace(caution, 'LB04 hanya', 'Prone on elbows dan prone press-up hanya')
where diagnosis_key in ('ischialgia', 'hernia nucleus pulposus') and caution like 'LB04 hanya%';
