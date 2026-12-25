-- AK01 dulunya "ankle pump", sekarang berisi Straight Leg Raise duduk. Rencana latihan yang masih memakainya
-- (ankle sprain, post op lumbar, patah tulang, dll.; sarannya tetap menyebut ankle pump) diganti AK02 Active ankle ROM.
update public.diagnosis_exercise_plans set
  phase1 = case when 'AK02' = any(phase1) then array_remove(phase1, 'AK01') else array_replace(phase1, 'AK01', 'AK02') end,
  phase2 = case when 'AK02' = any(phase2) then array_remove(phase2, 'AK01') else array_replace(phase2, 'AK01', 'AK02') end,
  phase3 = case when 'AK02' = any(phase3) then array_remove(phase3, 'AK01') else array_replace(phase3, 'AK01', 'AK02') end
where 'AK01' = any(phase1 || phase2 || phase3);
