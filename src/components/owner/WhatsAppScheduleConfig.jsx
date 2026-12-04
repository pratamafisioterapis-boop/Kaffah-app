import React, { useState, useEffect } from 'react';
import { Switch } from '@/components/ui/switch';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, Save, Trash2 } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { PRAXIS_CLINIC_ID } from '@/lib/clinicIds';

// Server membandingkan jam jadwal dengan WITA. Praxis memakai WIB (WITA - 1 jam),
// jadi untuk Praxis nilai tersimpan (WITA) ditampilkan/diinput sebagai WIB.
const shiftHHMM = (value, hours) => {
  if (typeof value !== 'string' || !/^\d{2}:\d{2}/.test(value)) return value;
  const [h, m] = value.split(':').map(Number);
  const total = (((h * 60 + m) + hours * 60) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};
const shiftTiming = (tv, hours) => {
  if (!tv || typeof tv !== 'object') return tv;
  const out = { ...tv };
  if (out.time) out.time = shiftHHMM(out.time, hours);
  if (out.send_time) out.send_time = shiftHHMM(out.send_time, hours);
  return out;
};

const WhatsAppScheduleConfig = ({ category, onSave }) => {
  const { toast } = useToast();
  const { userDetails } = useAuth();
  const isPraxis = userDetails?.clinic_id === PRAXIS_CLINIC_ID;
  const tzLabel = isPraxis ? 'WIB' : 'WITA';
  const [config, setConfig] = useState({
    is_enabled: false,
    timing_type: 'immediate',
    timing_value: {}
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchConfig();
  }, [category, isPraxis]);

  const fetchConfig = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('wa_schedule_config')
      .select('*')
      .eq('category', category)
      .order('updated_at', { ascending: false })
      .limit(1);
    
    if (data && data.length > 0) {
        setConfig(isPraxis ? { ...data[0], timing_value: shiftTiming(data[0].timing_value, -1) } : data[0]);
    } else {
        // Defaults based on category
        const defaults = {
            category,
            is_enabled: false,
            timing_type: category === 'booking_appointment' ? 'immediate' : 
                         category === 'follow_up' ? 'custom_days' :
                         category === 'package_expiry' ? 'multiple' : 'custom_time',
            timing_value: category === 'package_expiry' ? { days_before: [3] } : 
                          category === 'follow_up' ? { days: 3 } : 
                          category === 'booking_appointment' ? {} : { time: "09:00" }
        };
        setConfig(defaults);
    }
    setLoading(false);
  };

  const persistConfig = async (nextConfig, successMessage) => {
    setSaving(true);
    const payload = {
        category,
        is_enabled: nextConfig.is_enabled,
        timing_type: nextConfig.timing_type,
        timing_value: isPraxis ? shiftTiming(nextConfig.timing_value, 1) : nextConfig.timing_value
    };

    // Check if exists
    const { data: existing } = await supabase.from('wa_schedule_config').select('id').eq('category', category).maybeSingle();

    let result;
    if (existing) {
        result = await supabase.from('wa_schedule_config').update(payload).eq('id', existing.id);
    } else {
        result = await supabase.from('wa_schedule_config').insert([payload]);
    }

    if (result.error) {
        toast({ variant: "destructive", title: "Error", description: result.error.message });
    } else {
        setConfig(nextConfig);
        toast({ title: "Tersimpan", description: successMessage || "Konfigurasi jadwal berhasil disimpan." });
        if (onSave) onSave();
    }
    setSaving(false);
  };

  const handleSave = () => persistConfig(config);

  const handleDeleteGenerateTime = () => {
    const { time, ...restTimingValue } = config.timing_value || {};
    persistConfig(
        { ...config, timing_value: restTimingValue },
        "Jadwal generate antrian dihapus, kembali ke jam default 07:05."
    );
  };

  if (loading) return <div className="py-4"><Loader2 className="w-6 h-6 animate-spin text-slate-500" /></div>;

  return (
    <div className="bg-slate-50 p-4 rounded-app-sm border border-slate-200 space-y-4">
       <div className="flex items-center justify-between">
          <Label className="text-base font-semibold text-slate-800">Pengaturan Jadwal Pengiriman</Label>
          <div className="flex items-center gap-2">
             <span className="text-sm text-slate-600">{config.is_enabled ? 'Aktif' : 'Non-aktif'}</span>
             <Switch checked={config.is_enabled} onCheckedChange={(c) => setConfig({...config, is_enabled: c})} />
          </div>
       </div>

       <div className="pt-2 border-t border-slate-200">
           {category === 'booking_appointment' && (
               <p className="text-sm text-slate-500 italic">Pesan akan dikirim segera setelah booking dibuat.</p>
           )}

           {category === 'follow_up' && (
               <div className="space-y-3">
                   <div className="flex items-center gap-3">
                       <Label>Kirim setelah</Label>
                       <Input
                          type="number"
                          className="w-20"
                          min="1" max="30"
                          value={config.timing_value?.days || 3}
                          onChange={(e) => setConfig({...config, timing_value: { ...config.timing_value, days: parseInt(e.target.value) }})}
                       />
                       <Label>hari sejak kunjungan terakhir.</Label>
                   </div>
                   <div className="flex items-center gap-3 flex-wrap">
                       <Label>Jam Generate Antrian ({tzLabel})</Label>
                       <Input
                          type="time"
                          className="w-32"
                          value={config.timing_value?.time || "07:05"}
                          onChange={(e) => setConfig({...config, timing_value: { ...config.timing_value, time: e.target.value }})}
                       />
                       <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={saving || !config.timing_value?.time}
                          onClick={handleDeleteGenerateTime}
                          title="Hapus jadwal, kembali ke default 07:05"
                       >
                          <Trash2 className="w-3 h-3 mr-1" />
                          Hapus Jadwal
                       </Button>
                       <span className="text-xs text-slate-500 w-full">Pesan follow up dibuat & masuk antrian pada jam ini setiap hari</span>
                   </div>
                   <div className="flex items-center gap-3">
                       <Label>Jam Kirim ke Watzpad ({tzLabel})</Label>
                       <Input
                          type="time"
                          className="w-32"
                          value={config.timing_value?.send_time || "07:00"}
                          onChange={(e) => setConfig({...config, timing_value: { ...config.timing_value, send_time: e.target.value }})}
                       />
                       <span className="text-xs text-slate-500">Pesan follow up dikirim otomatis pada jam ini</span>
                   </div>
               </div>
           )}

           {category === 'package_expiry' && (
               <div className="space-y-3">
                   <Label>Generate peringatan pada:</Label>
                   <div className="flex flex-wrap gap-4">
                       {[7, 3, 1].map(day => (
                           <div key={day} className="flex items-center space-x-2">
                               <Checkbox 
                                  id={`h-${day}`} 
                                  checked={(config.timing_value?.days_before || []).includes(day)}
                                  onCheckedChange={(checked) => {
                                      const current = config.timing_value?.days_before || [];
                                      const updated = checked 
                                        ? [...current, day] 
                                        : current.filter(d => d !== day);
                                      setConfig({...config, timing_value: { ...config.timing_value, days_before: updated }});
                                  }}
                               />
                               <label htmlFor={`h-${day}`} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                                   H-{day} Expiry
                               </label>
                           </div>
                       ))}
                   </div>
                   <div className="flex items-center gap-3">
                       <Label>Jam Generate ({tzLabel})</Label>
                       <Input 
                          type="time" 
                          className="w-32"
                          value={config.timing_value?.time || "08:00"}
                          onChange={(e) => setConfig({...config, timing_value: { ...config.timing_value, time: e.target.value }})}
                       />
                       <span className="text-xs text-slate-500">Pesan masuk antrian pada jam ini, kirim manual</span>
                   </div>
               </div>
           )}

           {(category === 'therapy_reminder' || category === 'therapy_reminder_homecare' || category === 'birthday') && (
               <div className="space-y-3">
                   <div className="flex items-center gap-3">
                       <Label>Jam Generate Pesan ({tzLabel})</Label>
                       <Input 
                          type="time" 
                          className="w-32"
                          value={config.timing_value?.time || "06:00"}
                          onChange={(e) => setConfig({...config, timing_value: { ...config.timing_value, time: e.target.value }})}
                       />
                       <span className="text-xs text-slate-500">Pesan dibuat & masuk antrian pada jam ini</span>
                   </div>
                   <div className="flex items-center gap-3">
                       <Label>Jam Kirim ke Watzpad ({tzLabel})</Label>
                       <Input 
                          type="time" 
                          className="w-32"
                          value={config.timing_value?.send_time || "07:00"}
                          onChange={(e) => setConfig({...config, timing_value: { ...config.timing_value, send_time: e.target.value }})}
                       />
                       <span className="text-xs text-slate-500">Pesan dikirim otomatis via WhatsApp pada jam ini</span>
                   </div>
               </div>
           )}

           
       </div>

       <div className="pt-2">
           <Button onClick={handleSave} disabled={saving} size="sm" className="bg-app-accent hover:bg-app-accent-hover">
               {saving ? <Loader2 className="w-3 h-3 animate-spin mr-2" /> : <Save className="w-3 h-3 mr-2" />}
               Simpan Jadwal
           </Button>
       </div>
    </div>
  );
};

export default WhatsAppScheduleConfig;