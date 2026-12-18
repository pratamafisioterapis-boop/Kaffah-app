-- Cuti (annual) tidak wajib punya jadwal pengganti, sama seperti Kegiatan Organisasi / Event.
-- File ini hanya berisi perubahan constraint (mengandung DROP CONSTRAINT). Jika apply_migration
-- membatalkannya karena dianggap destruktif, jalankan lewat SQL Editor dashboard Supabase.

ALTER TABLE public.therapist_leave_requests
  DROP CONSTRAINT IF EXISTS leave_request_needs_replacement;
ALTER TABLE public.therapist_leave_requests
  ADD CONSTRAINT leave_request_needs_replacement CHECK (
    jsonb_typeof(replacement_shifts) = 'array'
    AND (leave_type IN ('organization', 'event', 'annual') OR jsonb_array_length(replacement_shifts) >= 1)
  );
