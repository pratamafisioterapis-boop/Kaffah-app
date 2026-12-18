-- Bucket media untuk publikasi Instagram. Publik (dibaca lewat URL) karena Meta harus mengambil
-- file dari URL https. Hanya Owner/Admin klinik yang boleh mengunggah atau menghapus, dan hanya ke
-- folder klinik sendiri: <clinic_id>/<nama-file>.

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('ig-media', 'ig-media', true, 524288000)
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 524288000;

CREATE POLICY ig_media_clinic_manage ON storage.objects
  FOR ALL
  USING (
    bucket_id = 'ig-media'
    AND get_my_role() = ANY (ARRAY['owner', 'admin', 'clinic_admin', 'super_admin'])
    AND (storage.foldername(name))[1] = get_my_clinic_id()::text
  )
  WITH CHECK (
    bucket_id = 'ig-media'
    AND get_my_role() = ANY (ARRAY['owner', 'admin', 'clinic_admin', 'super_admin'])
    AND (storage.foldername(name))[1] = get_my_clinic_id()::text
  );
