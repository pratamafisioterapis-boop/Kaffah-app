-- Rapikan latihan klinik yang kembar dengan katalog bawaan:
--  * "Ham setting" dan "hams setting" -> SX07 Hamstring set (isometric)
--  * "glut setting" -> SX05, yang namanya diganti menjadi "Glute setting 90/90"
-- Kode lama di rencana SOAP (medical_records.plan_data: exercises, exDose, exTimer) diganti ke kode baru, lalu latihan klinik dihapus.

update public.plan_exercises set name = 'Glute setting 90/90' where id = 'SX05';

do $$
declare
  m record; r record; v_old text; v_new text; k text; new_plan jsonb; sect text;
begin
  for r in select * from (values
      ('x-75c1d536-53f1-462e-b8db-aeb8914c967a', 'SX07'),
      ('x-e8dedc7d-6036-42f4-855a-ebbd32ad277e', 'SX07'),
      ('x-e223ca37-5b1e-4254-b3b7-e7eed2f01c78', 'SX05')) as t(old_id, new_id)
  loop
    for m in select id, plan_data from public.medical_records where plan_data::text like '%' || r.old_id || '%' loop
      new_plan := m.plan_data;
      foreach sect in array array['exercises', 'exDose', 'exTimer'] loop
        if jsonb_typeof(new_plan -> sect) = 'object' and (new_plan -> sect) ? r.old_id then
          if not ((new_plan -> sect) ? r.new_id) then   -- jangan menimpa bila kode baru sudah ada
            new_plan := jsonb_set(new_plan, array[sect], ((new_plan -> sect) - r.old_id) || jsonb_build_object(r.new_id, (new_plan -> sect) -> r.old_id));
          else
            new_plan := jsonb_set(new_plan, array[sect], (new_plan -> sect) - r.old_id);
          end if;
        end if;
      end loop;
      update public.medical_records set plan_data = new_plan where id = m.id;
    end loop;
  end loop;
end $$;

delete from public.plan_exercises
 where id in ('x-75c1d536-53f1-462e-b8db-aeb8914c967a', 'x-e8dedc7d-6036-42f4-855a-ebbd32ad277e', 'x-e223ca37-5b1e-4254-b3b7-e7eed2f01c78')
   and not exists (select 1 from public.medical_records where plan_data::text like '%' || plan_exercises.id || '%');
