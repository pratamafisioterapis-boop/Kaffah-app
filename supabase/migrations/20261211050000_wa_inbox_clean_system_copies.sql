-- Pesan sistem (kuesioner, konfirmasi jadwal, kwitansi, pengingat) yang ikut tersalin dari riwayat Watzap
-- sebagai "admin": hapus yang punya padanan di antrean pesan otomatis (sudah tampil ganda), sisanya kembali "otomatis".
WITH w AS (
  SELECT m.id, m.body, m.created_at, c.wa_id, c.clinic_id
  FROM public.wa_inbox_messages m JOIN public.wa_inbox_conversations c ON c.id = m.conversation_id
  WHERE m.origin = 'admin_device' AND m.wa_message_id LIKE 'wz-%'
    AND m.body ~* 'kuesioner kepuasan|permintaan perubahan jadwal|terima kasih sudah melakukan booking|ingin mengingatkan bahwa sesi|kwitansi terapi|terima kasih atas konfirmasinya ya'
), dup AS (
  SELECT w.id FROM w WHERE EXISTS (
    SELECT 1 FROM public.follow_up_queue q
    WHERE q.clinic_id = w.clinic_id AND q.status IN ('sent', 'completed')
      AND public.wa_digits9(coalesce(nullif(q.phone_number, ''), q.guest_phone)) = public.wa_digits9(w.wa_id)
      AND abs(extract(epoch FROM q.sent_at - w.created_at)) < 900
      AND left(regexp_replace(lower(q.message_content), '\s+', ' ', 'g'), 30) = left(regexp_replace(lower(w.body), '\s+', ' ', 'g'), 30))
), del AS (
  DELETE FROM public.wa_inbox_messages WHERE id IN (SELECT id FROM dup) RETURNING id
)
UPDATE public.wa_inbox_messages SET origin = NULL
WHERE id IN (SELECT id FROM w) AND id NOT IN (SELECT id FROM dup);
