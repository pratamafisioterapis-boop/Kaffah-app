import { supabase } from '@/lib/customSupabaseClient';
import { fetchClinicRow } from '@/lib/clinicRow';

// Klinik sport medicine / pasca operasi memakai satu role kerja: terapis. Owner atau admin yang
// punya profil terapis aktif di klinik seperti itu bekerja lewat dashboard terapis
// (docs/SPORTMEDICINE_ALUR.md). Tanpa profil terapis mereka tetap memakai dashboard lamanya,
// supaya tidak terkunci dari klinik.
export const canActAsPostopTherapist = async ({ userId, clinicId, role }) => {
  if (!userId || !clinicId || !['owner', 'admin'].includes(role)) return false;
  try {
    const [{ data: clinic }, { data: physio }] = await Promise.all([
      fetchClinicRow(clinicId),
      supabase.from('physiotherapists').select('id').eq('user_id', userId).eq('is_active', true).limit(1).maybeSingle(),
    ]);
    return clinic?.postop_enabled === true && !!physio?.id;
  } catch {
    return false;
  }
};
