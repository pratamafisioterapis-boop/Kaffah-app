-- Template booking dikirim ke pemesan bila pasien tidak memegang HP sendiri.
--
-- Sebelumnya trg_booking_insert_whatsapp selalu mengirim template booking ke
-- patients.phone (guest_phone hanya bila pasien tidak punya nomor). Akibatnya,
-- bila Pak Moyo memesankan anaknya Ezhar yang nomornya tercatat milik ibunya,
-- template terkirim ke ibunya, bukan ke Pak Moyo yang memesan.
--
-- Aturan baru (booking_confirmation_phone):
--   1. Pasien anak (di bawah 13 tahun) atau nomornya milik orang lain
--      (phone_owner_relation terisi dan bukan 'sendiri'), dan ada nomor pemesan
--      yang berbeda: template ke nomor pemesan saja.
--   2. Pasien dewasa dengan nomor sendiri (atau pemilik belum diketahui):
--      template tetap ke nomor pasien. Pemesan mendapat kabar di chat
--      (agent WA sudah menulisnya bila confirmation_to = nomor_pasien).
--   3. Tidak ada nomor pemesan, atau sama dengan nomor pasien: seperti dulu.
-- Nomor pemesan = appointments.guest_phone pada pasien terdaftar. Agent WA
-- mengisinya dengan nomor yang chat; form booking admin bisa mengisinya
-- lewat kolom "No. WA pemesan".

CREATE OR REPLACE FUNCTION public.booking_confirmation_phone(p_patient_id uuid, p_booker_phone text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN p.id IS NULL OR coalesce(p.phone, '') = '' THEN nullif(p_booker_phone, '')
    WHEN coalesce(p_booker_phone, '') = '' THEN p.phone
    WHEN public.normalize_wa_phone(p_booker_phone) = public.normalize_wa_phone(p.phone) THEN p.phone
    WHEN (p.phone_owner_relation IS NOT NULL AND p.phone_owner_relation <> 'sendiri')
      OR (p.birth_date IS NOT NULL AND p.birth_date > (CURRENT_DATE - interval '13 years')::date)
      THEN p_booker_phone
    ELSE p.phone
  END
  FROM (SELECT 1) one
  LEFT JOIN public.patients p ON p.id = p_patient_id
$function$;

COMMENT ON FUNCTION public.booking_confirmation_phone(uuid, text) IS
  'Nomor tujuan template booking: pemesan bila pasien anak atau nomornya milik orang lain; selain itu nomor pasien.';

-- Pasien terdaftar dengan guest_phone berbeda dari nomornya = nomor pemesan.
CREATE OR REPLACE FUNCTION public.trg_appointments_mark_booker_phone()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_phone text;
BEGIN
  IF NEW.patient_id IS NOT NULL
     AND coalesce(NEW.guest_phone, '') <> ''
     AND NOT coalesce(NEW.guest_phone_is_booker, false) THEN
    SELECT phone INTO v_phone FROM public.patients WHERE id = NEW.patient_id;
    IF public.normalize_wa_phone(NEW.guest_phone) IS DISTINCT FROM public.normalize_wa_phone(v_phone) THEN
      NEW.guest_phone_is_booker := true;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_appointments_mark_booker_phone ON public.appointments;
CREATE TRIGGER trg_appointments_mark_booker_phone
  BEFORE INSERT ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.trg_appointments_mark_booker_phone();

-- Sama dengan versi yang berjalan, hanya pemilihan nomor tujuan yang berubah.
CREATE OR REPLACE FUNCTION public.trg_booking_insert_whatsapp()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$DECLARE
    c_praxis constant uuid := 'b25e8c29-6977-4e1b-b500-7629ec3aeb8a';
    v_wa_enabled boolean;
    v_patient_full_name text;
    v_patient_phone text;
    v_patient_name text;
    v_patient_gender text;
    v_patient_birth date;
    v_hari text;
    v_tanggal text;
    v_jam text;
    v_template text;
    v_message text;
    v_clinic_id uuid;
    v_clinic_name text;
    v_local timestamp;
BEGIN

    SELECT clinic_id INTO v_clinic_id
    FROM physiotherapists WHERE id = NEW.therapist_id;

    SELECT name INTO v_clinic_name
    FROM clinics WHERE id = v_clinic_id;

    IF NEW.patient_id IS NOT NULL THEN
        SELECT
            COALESCE(NULLIF(nickname, ''), full_name),
            full_name,
            gender,
            birth_date
        INTO v_patient_name, v_patient_full_name, v_patient_gender, v_patient_birth
        FROM patients
        WHERE id = NEW.patient_id;
    ELSE
        v_patient_name := NEW.guest_name;
        v_patient_full_name := NEW.guest_name;
    END IF;

    IF v_clinic_id = c_praxis
       AND NEW.patient_id IS NOT NULL
       AND v_patient_birth IS NOT NULL
       AND v_patient_gender IS NOT NULL
       AND upper(trim(COALESCE(v_patient_name, ''))) = upper(trim(COALESCE(v_patient_full_name, '')))
    THEN
        DECLARE
            v_age int := EXTRACT(YEAR FROM age(CURRENT_DATE, v_patient_birth));
            v_male boolean := v_patient_gender ILIKE 'L%';
            v_words text[] := regexp_split_to_array(trim(v_patient_full_name), '\s+');
            v_first text;
            v_prefix text;
        BEGIN
            v_first := v_words[1];
            IF upper(v_first) IN ('MUHAMMAD', 'MUHAMAD', 'MOHAMMAD', 'MOHAMAD', 'MOH', 'MOH.', 'MUHAMMED', 'MUHD', 'MUHD.', 'M', 'M.')
               AND array_length(v_words, 1) > 1 THEN
                v_first := v_words[2];
            END IF;

            v_prefix := CASE
                WHEN v_age <= 12 THEN 'An.'
                WHEN v_age <= 26 THEN 'Ka'
                WHEN v_age <= 39 THEN CASE WHEN v_male THEN 'Mas' ELSE 'Mba' END
                ELSE CASE WHEN v_male THEN 'Bapak' ELSE 'Ibu' END
            END;

            v_patient_name := v_prefix || ' ' || v_first;
        END;
    END IF;

    -- Pasien anak / nomor milik orang lain: ke pemesan (guest_phone). Lihat booking_confirmation_phone.
    IF NEW.patient_id IS NOT NULL THEN
        v_patient_phone := public.booking_confirmation_phone(NEW.patient_id, NEW.guest_phone);
    ELSE
        v_patient_phone := NEW.guest_phone;
    END IF;

    v_local := public.clinic_local(NEW.appointment_date, v_clinic_id);

    v_hari := CASE EXTRACT(DOW FROM v_local)
        WHEN 0 THEN 'Minggu'
        WHEN 1 THEN 'Senin'
        WHEN 2 THEN 'Selasa'
        WHEN 3 THEN 'Rabu'
        WHEN 4 THEN 'Kamis'
        WHEN 5 THEN 'Jumat'
        WHEN 6 THEN 'Sabtu'
    END;

    v_tanggal := to_char(v_local, 'DD Mon YYYY');
    v_jam := to_char(v_local, 'HH24:MI');

    IF NEW.appointment_date < NOW() THEN
        v_patient_phone := NULL;
    END IF;

    IF NEW.is_homecare = true THEN

        IF v_patient_phone IS NOT NULL AND v_patient_phone <> '' THEN

            SELECT template_text
            INTO v_template
            FROM wa_templates
            WHERE category = 'booking_appointment_homecare'
            AND is_enabled = true
            AND clinic_id = v_clinic_id
            ORDER BY updated_at DESC NULLS LAST
            LIMIT 1;

            IF v_template IS NULL THEN
                v_template :=
                'Terima kasih sudah melakukan booking layanan fisioterapi *homecare* di ' || COALESCE(v_clinic_name, 'klinik kami') || '.' || E'\n' ||
                'Kami konfirmasi bahwa terapis akan datang ke lokasi Anda pada:' || E'\n' ||
                '[hari_booking], [tanggal] pukul [jam]' || E'\n' ||
                'Mohon memastikan alamat dan lokasi dapat diakses dengan baik agar pelayanan berjalan lancar 🙏.' || E'\n\n' ||
                'Salam sehat,' || E'\n' ||
                COALESCE(v_clinic_name, '');
            END IF;

            v_message := v_template;
            v_message := replace(v_message, '[nickname]', v_patient_name);
            v_message := replace(v_message, '[nama]', v_patient_name);
            v_message := replace(v_message, '[tanggal]', v_tanggal);
            v_message := replace(v_message, '[jam]', v_jam);
            v_message := replace(v_message, '[hari_booking]', v_hari);
            v_message := replace(v_message, '[sapaan]', '');
            v_message := replace(v_message, '[terapis]', '');
            v_message := replace(v_message, '[layanan]', '');

            INSERT INTO follow_up_queue (
                patient_id, phone_number, follow_up_type, source_id, source_table,
                message_content, scheduled_date, scheduled_time, status, clinic_id,
                guest_name, guest_phone
            ) VALUES (
                NEW.patient_id, v_patient_phone, 'booking_appointment_homecare', NEW.id, 'appointments',
                v_message, CURRENT_DATE, CURRENT_TIME, 'pending', v_clinic_id,
                NEW.guest_name, NEW.guest_phone
            );
        END IF;

        PERFORM process_booking_whatsapp_auto();
        RETURN NEW;
    END IF;

    SELECT template_text
    INTO v_template
    FROM wa_templates
    WHERE category = 'booking_appointment'
    AND is_enabled = true
    AND clinic_id = v_clinic_id
    ORDER BY updated_at DESC NULLS LAST
    LIMIT 1;

    IF v_template IS NULL THEN
        v_template := 'Jadwal [nickname] pada [tanggal] jam [jam]';
    END IF;

    v_message := v_template;
    v_message := replace(v_message, '[nickname]', v_patient_name);
    v_message := replace(v_message, '[nama]', v_patient_name);
    v_message := replace(v_message, '[tanggal]', v_tanggal);
    v_message := replace(v_message, '[jam]', v_jam);
    v_message := replace(v_message, '[hari_booking]', v_hari);
    v_message := replace(v_message, '[sapaan]', '');
    v_message := replace(v_message, '[terapis]', '');
    v_message := replace(v_message, '[layanan]', '');

    SELECT enabled
    INTO v_wa_enabled
    FROM wa_settings
    WHERE clinic_id = v_clinic_id
    LIMIT 1;

    IF v_patient_phone IS NOT NULL
       AND v_patient_phone <> '' THEN

        INSERT INTO follow_up_queue (
            patient_id, phone_number, follow_up_type, source_id, source_table,
            message_content, scheduled_date, scheduled_time, status, clinic_id,
            guest_name, guest_phone
        ) VALUES (
            NEW.patient_id, v_patient_phone, 'booking_appointment', NEW.id, 'appointments',
            v_message, CURRENT_DATE, CURRENT_TIME, 'pending', v_clinic_id,
            NEW.guest_name, NEW.guest_phone
        );

    END IF;

    PERFORM process_booking_whatsapp_auto();

    RETURN NEW;
END;$function$;
