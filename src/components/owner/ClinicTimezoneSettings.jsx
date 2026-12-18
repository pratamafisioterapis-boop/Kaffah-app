import React, { useEffect, useState } from 'react';
import { Globe2, Info, Loader2, Save } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import { Button } from '@/components/ui/button';
import { invalidateClinicRow } from '@/lib/clinicRow';
import { CLINIC_TIMEZONES, clinicHm, setClinicTimezone, tzLabel } from '@/lib/clinicTime';

// Zona waktu klinik (clinics.timezone). Semua jam di aplikasi (jadwal pesan WA, booking, rekap harian,
// laporan, label WIB/WITA/WIT) mengikuti zona ini. Angka jam yang sudah diatur (mis. jadwal pesan 07:00)
// tidak digeser: jam itu kini dibaca di zona yang baru.
const ClinicTimezoneSettings = () => {
  const { userDetails } = useAuth();
  const { toast } = useToast();
  const clinicId = userDetails?.clinic_id;

  const [saved, setSaved] = useState(null);
  const [value, setValue] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!clinicId) return undefined;
    let active = true;
    supabase.from('clinics').select('timezone').eq('id', clinicId).single().then(({ data }) => {
      if (!active) return;
      setSaved(data?.timezone || 'Asia/Makassar');
      setValue(data?.timezone || 'Asia/Makassar');
    });
    return () => { active = false; };
  }, [clinicId]);

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase.from('clinics').update({ timezone: value }).eq('id', clinicId);
    setSaving(false);
    if (error) {
      toast({ variant: 'destructive', title: 'Gagal menyimpan zona waktu', description: error.message });
      return;
    }
    setSaved(value);
    invalidateClinicRow(clinicId);
    setClinicTimezone(value);
    toast({ title: `Zona waktu klinik: ${tzLabel(value)}`, className: 'bg-green-50 text-green-800 border-green-200' });
  };

  if (!value) {
    return <div className="flex justify-center p-8"><Loader2 className="animate-spin text-app-accent" /></div>;
  }

  return (
    <div className="bg-white p-6 rounded-app border border-slate-200 space-y-4 max-w-xl">
      <div>
        <h3 className="font-semibold text-slate-800 flex items-center gap-2"><Globe2 className="w-4 h-4" /> Zona Waktu Klinik</h3>
        <p className="text-xs text-slate-500 mt-1">
          Seluruh jam di klinik ini mengikuti zona waktu yang dipilih: jadwal pesan WhatsApp, jam booking, rekap harian, laporan, dan label jam di aplikasi.
        </p>
      </div>

      <div className="grid gap-2">
        {CLINIC_TIMEZONES.map((tz) => (
          <label
            key={tz.value}
            className={`flex items-center justify-between gap-3 rounded-app-sm border p-3 cursor-pointer ${value === tz.value ? 'border-app-accent bg-app-accent/5' : 'border-slate-200'}`}
          >
            <span className="flex items-center gap-3">
              <input type="radio" name="clinic-timezone" checked={value === tz.value} onChange={() => setValue(tz.value)} />
              <span>
                <span className="block text-sm font-medium text-slate-800">{tz.label} <span className="font-normal text-slate-500">· {tz.name} (UTC+{tz.offsetHours})</span></span>
                <span className="block text-xs text-slate-500">Sekarang pukul {clinicHm(new Date(), tz.value)} {tz.label}</span>
              </span>
            </span>
          </label>
        ))}
      </div>

      {value !== saved && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-app-sm p-2.5 flex items-start gap-1.5">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          Angka jam yang sudah diatur (misalnya jadwal pesan 07:00) tidak ikut bergeser; jam itu akan dibaca dalam {tzLabel(value)}. Periksa kembali pengaturan jadwal pesan setelah mengganti zona.
        </p>
      )}

      <Button onClick={handleSave} disabled={saving || value === saved} className="bg-app-accent hover:bg-app-accent-hover">
        {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
        Simpan Zona Waktu
      </Button>
    </div>
  );
};

export default ClinicTimezoneSettings;
