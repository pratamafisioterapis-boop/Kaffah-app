import React from 'react';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import PostopMonitor from '@/components/therapist/PostopMonitor';

// Pemantauan pasien pasca operasi untuk akun owner. Halaman yang sama dengan tampilan terapis;
// owner tidak punya profil terapis, jadi hanya clinic_id yang diteruskan.
const PostopMonitorOwner = () => {
  const { userDetails } = useAuth();
  if (!userDetails?.clinic_id) return null;
  return <PostopMonitor therapist={{ id: null, clinic_id: userDetails.clinic_id }} />;
};

export default PostopMonitorOwner;
