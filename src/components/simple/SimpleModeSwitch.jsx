import React from 'react';
import { Loader2 } from 'lucide-react';
import { useSimpleMode } from '@/hooks/useSimpleMode';

// Menampilkan halaman sederhana untuk klinik pasca operasi, halaman penuh untuk klinik lain.
const SimpleModeSwitch = ({ simple, full }) => {
  const { loading, simple: isSimple } = useSimpleMode();
  if (loading) {
    return <div className="flex justify-center p-10"><Loader2 className="h-6 w-6 animate-spin text-app-accent" /></div>;
  }
  return isSimple ? simple : full;
};

export default SimpleModeSwitch;
