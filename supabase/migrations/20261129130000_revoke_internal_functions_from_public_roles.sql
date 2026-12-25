-- Audit keamanan: fungsi internal tidak boleh dipanggil lewat API publik. Idempoten.
-- Temuan: generate_monthly_receipt_number(p_recap_id) bisa dipanggil anonim dan mengganti receipt_number rekap mana pun
-- (id rekap ada di link /i/:id yang diterima pasien). Fungsi notify_*/recalc_* bisa dipicu anon (push ke owner/terapis).
-- Dipanggil hanya oleh cron (postgres) atau trigger bertipe SECURITY DEFINER (pemilik postgres).
revoke execute on function public.generate_monthly_receipt_number(uuid) from public, anon, authenticated;
revoke execute on function public.notify_owner_soap_hday_checkpoint() from public, anon, authenticated;
revoke execute on function public.notify_owner_soap_period_complete() from public, anon, authenticated;
revoke execute on function public.recalc_prepaid_package_sessions() from public, anon, authenticated;

-- notify_single_therapist_soap_lock dipanggil oleh 4 trigger SECURITY INVOKER (trg_*_soap_lock_notify) yang berjalan
-- atas nama staf yang menyimpan SOAP, jadi role authenticated HARUS tetap bisa menjalankannya. Cabut hanya dari publik/anon.
revoke execute on function public.notify_single_therapist_soap_lock(uuid) from public, anon;
