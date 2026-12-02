-- Perbaiki public.create_daily_recap_with_package(jsonb).
--
-- Bug: di dalam fungsi ada blok DECLARE ... BEGIN ... END; bersarang yang
-- mendeklarasikan v_patient_type & v_diag_count dan sudah memvalidasi diagnosa
-- untuk keluhan "dua"/"tiga". Setelah END; blok itu ada dua IF duplikat yang
-- memakai variabel tersebut di luar cakupannya, sehingga setiap panggilan gagal:
--   42703: column "v_patient_type" does not exist
--
-- Perbaikan: hapus dua IF duplikat di luar blok. Validasi di dalam blok
-- bersarang tetap ada; INSERT lewat jsonb_populate_record dan perhitungan
-- amount_original tidak diubah.

CREATE OR REPLACE FUNCTION public.create_daily_recap_with_package(p_payload jsonb)
 RETURNS json
 LANGUAGE plpgsql
AS $function$DECLARE
    v_recap_id uuid;
BEGIN

    v_recap_id := gen_random_uuid();
        -- VALIDASI DIAGNOSA VS PATIENT TYPE
    DECLARE
        v_patient_type text := LOWER(p_payload->>'patient_type');
        v_diagnosis jsonb := p_payload->'diagnosis';
        v_diag_count int;
    BEGIN
        IF v_diagnosis IS NULL OR jsonb_typeof(v_diagnosis) <> 'array' THEN
            v_diag_count := 0;
        ELSE
            v_diag_count := jsonb_array_length(v_diagnosis);
        END IF;

        IF v_patient_type LIKE '%dua%' AND v_diag_count < 2 THEN
            RAISE EXCEPTION 'Diagnosa minimal 2 untuk dua keluhan';
        END IF;

        IF v_patient_type LIKE '%tiga%' AND v_diag_count < 3 THEN
            RAISE EXCEPTION 'Diagnosa minimal 3 untuk tiga keluhan';
        END IF;
    END;

    INSERT INTO daily_recaps
    SELECT *
    FROM jsonb_populate_record(
        NULL::daily_recaps,
        jsonb_set(
            jsonb_set(
                p_payload,
                '{id}', to_jsonb(v_recap_id)
            ),
            '{amount_original}',
            to_jsonb(
                COALESCE(
                    (p_payload->>'amount_original')::numeric,
                    (p_payload->>'amount')::numeric
                )
            )
        )
    );

    RETURN json_build_object(
        'success', true,
        'recap_id', v_recap_id
    );

END;$function$;
