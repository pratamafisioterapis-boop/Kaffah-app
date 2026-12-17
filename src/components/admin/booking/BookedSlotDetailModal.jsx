import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { format, parseISO, isValid } from 'date-fns';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { id } from 'date-fns/locale';
import { 
  Dialog, 
  DialogContent, 
  DialogHeader, 
  DialogTitle, 
  DialogDescription, 
  DialogFooter 
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { User, Clock, FileText, CheckCircle2, Trash2, Loader2, Pencil, Check, X } from 'lucide-react';
import { deleteAppointment, updateAppointment } from '@/lib/api';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useToast } from '@/components/ui/use-toast';
import { formatTimeIndonesia } from '@/lib/utils';
import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';
import PrepayPackagePanel from '@/components/admin/PrepayPackagePanel';
import OwnerDiscountPanel from '@/components/admin/booking/OwnerDiscountPanel';

const BookedSlotDetailModal = ({ 
  appointment, 
  onClose, 
  onSuccess,
  onViewHistory
}) => {
  const { toast } = useToast();
const { user, userDetails } = useAuth();
  // Kaffah Physio: terapis tidak boleh membatalkan/menghapus booking pasien (hanya booking & reschedule)
  const hideCancel = userDetails?.clinic_id === KAFFAH_CLINIC_ID &&
    ['therapist', 'physiotherapist'].includes(userDetails?.role);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [shownName, setShownName] = useState(null); // tampil langsung setelah disimpan
  const [patientMatches, setPatientMatches] = useState([]);
  const displayName = shownName ?? (appointment?.patient?.full_name || appointment?.guest_name);

  // Cari pasien terdaftar saat admin mengetik nama baru.
  useEffect(() => {
    if (!isEditingName) return;
    const q = nameDraft.trim().replace(/[%,()]/g, ' ');
    if (q.length < 2) { setPatientMatches([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      const { data } = await supabase
        .from('patients')
        .select('id, full_name, nickname, phone')
        .eq('clinic_id', userDetails?.clinic_id)
        .or(`full_name.ilike.%${q}%,nickname.ilike.%${q}%`)
        .limit(6);
      if (!cancelled) setPatientMatches(data || []);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [nameDraft, isEditingName, userDetails?.clinic_id]);

  // Ganti pasien pada jadwal: pilih pasien terdaftar (patient_id ikut berpindah) atau nama tamu.
  // Pengaman (rekap terisi, invoice, paket, transaksi) ada di fungsi database change_appointment_patient.
  const saveNameChange = async ({ patient = null, guestName = null }) => {
    setIsSavingName(true);
    try {
      const { error } = await supabase.rpc('change_appointment_patient', {
        p_appointment_id: appointment.id,
        p_clinic_id: appointment.clinic_id || userDetails?.clinic_id,
        p_new_patient_id: patient ? patient.id : null,
        p_guest_name: patient ? null : guestName,
        p_guest_phone: appointment.guest_phone || appointment.patient?.phone || null,
        p_action_by_name: userDetails?.full_name || null,
        p_action_by_role: userDetails?.role || null,
      });
      if (error) throw error;
      setShownName(patient ? patient.full_name : guestName);
      setIsEditingName(false);
      toast({ title: patient ? 'Jadwal dipindah ke pasien terpilih' : 'Nama pasien diperbarui' });
      if (onSuccess) onSuccess();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal mengganti pasien', description: err?.message || undefined });
    } finally {
      setIsSavingName(false);
    }
  };
  const handleSaveGuestName = () => {
    const name = nameDraft.replace(/\s+/g, ' ').trim();
    if (name.length < 2) { toast({ variant: 'destructive', title: 'Nama terlalu pendek' }); return; }
    if (name === (displayName || '')) { setIsEditingName(false); return; }
    saveNameChange({ guestName: name });
  };
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
const [isRescheduleMode, setIsRescheduleMode] = useState(false);
const [newDate, setNewDate] = useState("");
const [availableSlots, setAvailableSlots] = useState([]);
const [selectedTime, setSelectedTime] = useState("");
const [selectedTherapist, setSelectedTherapist] = useState("");
const [therapists, setTherapists] = useState([]);
const fetchAvailableSlots = async (date) => {
  if (!date) return;
  if (!selectedTherapist) return;

  const { data, error } = await supabase.rpc(
    'get_available_slots_with_status_by_date',
    { p_date: date }
  );

  if (error) {
    toast({ variant: "destructive", title: "Gagal ambil slot" });
    return;
  }

  const slots = data
    .filter(s => 
      s.therapist_id === selectedTherapist && 
      s.status === 'aktif'
    )
    .map(s => ({
      time: s.slot_start.slice(0,5),
      end: s.slot_end.slice(0,5)
    }));

  setAvailableSlots(slots);
};
// 🔥 1. AUTO LOAD SAAT PILIH TANGGAL
useEffect(() => {
  if (newDate) {
    fetchAvailableSlots(newDate);
  }
}, [newDate, selectedTherapist]);
useEffect(() => {
  if (!isRescheduleMode || !newDate) return;
  if (!selectedTherapist) return;

  fetchAvailableSlots(newDate);
  const channel = supabase
    .channel('appointments-realtime')
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'appointments'
      },
      () => {
        fetchAvailableSlots(newDate);
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}, [isRescheduleMode, newDate]);

useEffect(() => {
  const fetchTherapists = async () => {
    const { data, error } = await supabase
      .from('physiotherapists')
      .select('id, name')
      .eq('is_active', true)
      .order('name');

    if (error) {
      toast({
        variant: "destructive",
        title: "Gagal ambil therapist"
      });
      return;
    }

    setTherapists(data || []);
  };

  fetchTherapists();
}, []);

// 1. Safety Check: If appointment is null/undefined, don't render anything
  if (!appointment) return null;

  // 2. Safe Data Access with Fallbacks
  const appointmentDateStr = appointment.appointment_date;
  const isValidDate = appointmentDateStr && isValid(parseISO(appointmentDateStr));
  
  const startTime = isValidDate ? formatTimeIndonesia(appointmentDateStr) : "--:--";
  const duration = appointment.duration_minutes || 60;
  
  // Calculate end time safely
  let endTime = "--:--";
  if (isValidDate) {
    try {
      const [startH, startM] = startTime.split(':').map(Number);
      const endDate = new Date();
      endDate.setHours(startH, startM + duration, 0, 0);
      endTime = format(endDate, 'HH:mm');
    } catch (e) {
      console.error("Error calculating end time:", e);
    }
  }
  
  // Date display - standard format
  const dateDisplay = isValidDate 
    ? format(parseISO(appointmentDateStr), 'eeee, dd MMMM yyyy') 
    : "Tanggal tidak valid";

  const status = appointment.status ? appointment.status.toUpperCase() : "UNKNOWN";

  const handleDelete = async () => {
    if (!appointment?.id) {
        toast({ variant: "destructive", title: "Error", description: "ID Appointment tidak ditemukan." });
        return;
    }

    setIsDeleting(true);
    try {
        const { error } = await deleteAppointment(appointment.id, true); // true = cascade delete
        
        if (error) {
            console.error('[BookedSlotDetail] Delete failed:', error);
            // Check for foreign key violation code
            if (error.code === '23503') {
                throw new Error("Tidak dapat menghapus: Data appointment masih digunakan oleh data lain.");
            }
            throw error;
        }

        toast({ title: "Jadwal berhasil dihapus", className: "bg-green-50 border-green-200" });
        if (onSuccess) onSuccess();
        onClose();
    } catch (error) {
        toast({ 
            variant: "destructive", 
            title: "Gagal menghapus jadwal", 
            description: error.message || "Terjadi kesalahan saat menghapus data." 
        });
    } finally {
        setIsDeleting(false);
        setShowDeleteConfirm(false);
    }
  };

    return (
  <div className="space-y-5">
      {isRescheduleMode && (
  <div className="bg-orange-50 border border-orange-200 text-orange-800 px-3 py-2 rounded-md flex justify-between items-center text-sm">
    <span>⚠️ Reschedule Mode</span>
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setIsRescheduleMode(false)}
    >
      Batal
    </Button>
  </div>
)}
      <div className="text-center space-y-2 border-b pb-4 animate-in fade-in zoom-in-95 duration-300">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-br from-app-accent-bright/10 to-app-accent-bright/5 text-app-accent shadow-sm mb-2">
  <CheckCircle2 className="w-7 h-7" />
</div>

<h3 className="text-4xl font-bold text-slate-900 tracking-tight">
  {startTime}
</h3>

<p className="text-sm text-slate-500 font-medium">
  {format(parseISO(appointmentDateStr), 'EEEE, dd MMMM yyyy', { locale: id })}
</p>
        <Badge className="mt-2 bg-green-100 text-green-700 border-none px-3 py-1 rounded-full text-xs font-semibold">
  {status}
</Badge>
      </div>
{isRescheduleMode && (
  <div className="bg-white p-4 sm:p-5 rounded-app-lg border border-slate-200 shadow-sm space-y-4">

    {/* TERAPIS */}
    <div className="space-y-1">
      <label className="text-[11px] tracking-wide font-semibold text-slate-500">TERAPIS</label>
      <select
  value={selectedTherapist}
  onChange={(e) => {
  setSelectedTherapist(e.target.value);
  setSelectedTime("");
}}
  className="w-full border rounded-app px-3 py-2 text-sm bg-white"
>
  <option value="">Pilih Terapis</option>

  {therapists.map((t) => (
    <option key={t.id} value={t.id}>
      {t.name}
    </option>
  ))}
</select>
    </div>

    {/* TANGGAL */}
    <div className="space-y-1">
      <label className="text-[11px] tracking-wide font-semibold text-slate-500">TANGGAL</label>
      <Input
        type="date"
        value={newDate}
        onChange={(e) => {
  setNewDate(e.target.value);
  setSelectedTime("");
}}
        className="rounded-app border-slate-200 focus:ring-2 focus:ring-app-accent-bright"
      />
    </div>

    {/* JAM BEBAS */}
    <div className="space-y-1">
      <label className="text-[11px] tracking-wide font-semibold text-slate-500">JAM (BEBAS)</label>
      <Input
        type="time"
        value={selectedTime}
        onChange={(e) => setSelectedTime(e.target.value)}
        className="rounded-app border-slate-200 focus:ring-2 focus:ring-app-accent-bright"
      />
    </div>

    {/* SLOT */}
    {availableSlots.length > 0 && selectedTherapist && newDate ? (
  <div className="space-y-2">
    <label className="text-[11px] tracking-wide font-semibold text-slate-500">JAM TERSEDIA</label>

    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-1">
      {availableSlots.map((slot, i) => (
        <Button
          key={i}
          variant="outline"
          onClick={() => setSelectedTime(slot.time)}
          className={`
  text-xs sm:text-sm px-4 py-2 rounded-app border transition-[color,background-color,border-color,box-shadow,transform,opacity]
  min-w-[70px] text-center font-medium
  ${selectedTime === slot.time
    ? "bg-app-accent text-white shadow-md scale-105"
    : "bg-white text-slate-700 hover:bg-app-soft hover:border-app-accent/40 active:scale-[0.97]"}
`}
        >
          {slot.time}
        </Button>
      ))}
    </div>
  </div>
) : (
  <div className="text-sm text-slate-500 italic">
    Tidak ada slot tersedia di tanggal ini, pilih jam bebas di atas
  </div>
)}
  </div>
)}
      <div className="space-y-4">
        
<div className="flex items-start gap-3">
  <User className="w-5 h-5 text-slate-500 mt-0.5" />
  <div>
    <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Pasien</p>
    {isEditingName ? (
      <div className="mt-1 space-y-1">
        <div className="flex items-center gap-1">
          <Input
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSaveGuestName(); if (e.key === 'Escape') setIsEditingName(false); }}
            autoFocus
            maxLength={80}
            className="h-8 text-sm"
            placeholder="Ketik nama pasien"
          />
          <Button size="icon" variant="outline" className="h-8 w-8 shrink-0" disabled={isSavingName} onClick={() => setIsEditingName(false)} aria-label="Batal">
            <X className="w-4 h-4" />
          </Button>
        </div>
        {patientMatches.length > 0 && (
          <div className="rounded-md border border-slate-200 bg-white divide-y text-sm">
            {patientMatches.filter((m) => m.id !== appointment.patient_id).map((m) => (
              <button
                key={m.id}
                type="button"
                disabled={isSavingName}
                className="w-full text-left px-2 py-1.5 hover:bg-blue-50"
                onClick={() => saveNameChange({ patient: m })}
              >
                <span className="font-medium text-slate-800">{m.full_name}</span>
                {m.nickname ? <span className="text-slate-500"> ({m.nickname})</span> : null}
                {m.phone ? <span className="text-slate-400"> · {m.phone}</span> : null}
                <span className="block text-xs text-blue-600">Pindahkan jadwal ke pasien terdaftar ini</span>
              </button>
            ))}
          </div>
        )}
        <Button size="sm" className="w-full h-8" disabled={isSavingName || nameDraft.trim().length < 2} onClick={handleSaveGuestName}>
          {isSavingName ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4 mr-1" />}
          Pakai sebagai nama tamu: {nameDraft.trim() || '…'}
        </Button>
      </div>
    ) : (
      <p className="font-medium text-slate-800 flex items-center gap-1.5">
        {displayName || 'Tidak diketahui'}
        {appointment.id && (
          <button
            type="button"
            className="text-slate-400 hover:text-blue-600"
            aria-label="Ganti nama pasien"
            onClick={() => { setNameDraft(''); setIsEditingName(true); }}
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        )}
      </p>
    )}
    {(appointment.patient?.phone || appointment.guest_phone) && (
      <p className="text-sm text-slate-500 mt-0.5">
        {appointment.patient?.phone || appointment.guest_phone}
        {!appointment.patient?.phone && appointment.guest_phone_is_booker && (
          <span className="ml-1.5 text-xs text-amber-700">(nomor pemesan, bukan nomor pasien)</span>
        )}
      </p>
    )}
    {appointment.booker_phone && appointment.booker_phone !== (appointment.patient?.phone || appointment.guest_phone) && (
      <p className="text-xs text-amber-700 mt-0.5">Dipesan oleh {appointment.booker_phone}</p>
    )}
  </div>
</div>
        <div className="flex items-start gap-3">
          <User className="w-5 h-5 text-slate-500 mt-0.5" />
          <div>
            <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Terapis</p>
            <p className="font-medium text-slate-800">{appointment.therapist?.name || 'Tidak diketahui'}</p>
            {appointment.therapist?.phone && (
              <p className="text-sm text-slate-500 mt-0.5">{appointment.therapist.phone}</p>
            )}
          </div>
        </div>

        

        <div className="flex items-start gap-3">
          <FileText className="w-5 h-5 text-slate-500 mt-0.5" />
          <div className="w-full">
            <p className="text-xs text-slate-500 uppercase tracking-wider font-semibold">Catatan</p>
            <div className="mt-1 p-3 bg-slate-50 rounded-app-sm text-sm text-slate-700 border border-slate-100">
              {appointment.notes || <span className="text-slate-500 italic">Tidak ada catatan</span>}
            </div>
          </div>
        </div>

        <PrepayPackagePanel appointment={appointment} onChanged={onSuccess} />
        <OwnerDiscountPanel appointment={appointment} onChanged={onSuccess} />
      </div>


<DialogFooter className="bg-white pt-3 pb-3 border-t flex flex-col gap-3 mt-4">

  {/* ACTION ROW */}
  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 w-full">

    {!hideCancel && (
    <Button
      variant="outline"
      size="sm"
      className="w-full border-red-200 text-red-600 hover:bg-red-50"
      onClick={() => setShowDeleteConfirm(true)}
    >
      Hapus
    </Button>
    )}

    {!hideCancel && (
    <Button
      variant="outline"
      size="sm"
      className="w-full border-orange-200 text-orange-600 hover:bg-orange-50"
      onClick={async () => {
        try {
          const { error } = await updateAppointment(appointment.id, {
  status: 'cancelled',

  action_by: user?.id,
  action_by_name: userDetails?.full_name,
  action_by_role: userDetails?.role
});

          if (error) throw error;

          toast({ title: "Appointment dibatalkan" });
          if (onSuccess) onSuccess();
          onClose();
        } catch (err) {
          toast({ variant: "destructive", title: "Gagal cancel" });
        }
      }}
    >
      Cancel
    </Button>
    )}

    <Button
      variant="outline"
      size="sm"
      className="w-full border-blue-200 text-blue-600 hover:bg-blue-50"
      onClick={() => onViewHistory?.(appointment.patient?.id || appointment.patient_id, appointment.guest_name, appointment.guest_phone_is_booker ? null : appointment.guest_phone)}
    >
      Riwayat
    </Button>

    <Button
      variant="secondary"
      size="sm"
      className="w-full"
      onClick={() => setIsRescheduleMode(true)}
    >
      Reschedule
    </Button>

    <Button
      onClick={onClose}
      variant="outline"
      size="sm"
      className="w-full col-span-2 sm:col-span-1"
    >
      Tutup
    </Button>

  </div>

  {/* SAVE BUTTON (SEPARATE ROW) */}
  {isRescheduleMode && (
    <Button
      className="w-full sm:w-auto self-end"
      onClick={async () => {
        if (!newDate) {
          toast({ variant: "destructive", title: "Tanggal belum dipilih" });
          return;
        }
        if (!selectedTime) {
          toast({ variant: "destructive", title: "Pilih jam terlebih dahulu" });
          return;
        }
        if (!selectedTherapist) {
          toast({ variant: "destructive", title: "Pilih terapis terlebih dahulu" });
          return;
        }

        try {
          const newDateTime = new Date(newDate + "T" + selectedTime).toISOString();

          const { error } = await updateAppointment(appointment.id, {
  appointment_date: newDateTime,
  therapist_id: selectedTherapist,
  status: 'rescheduled',

  action_by: user?.id,
  action_by_name: userDetails?.full_name,
  action_by_role: userDetails?.role
});

          if (error) throw error;

          toast({ title: "Berhasil reschedule" });
          if (onSuccess) onSuccess();
          onClose();
        } catch (err) {
          console.error('Gagal reschedule:', err);
          toast({
            variant: "destructive",
            title: "Gagal reschedule",
            description: err?.message || err?.details || "Terjadi kesalahan saat menyimpan jadwal."
          });
        }
      }}
    >
      Save Reschedule
    </Button>
  )}

</DialogFooter>
      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <DialogContent className="w-[95vw] max-w-lg">
            <DialogHeader>
                <DialogTitle>Hapus Jadwal Appointment?</DialogTitle>
                <DialogDescription>
                    Tindakan ini akan menghapus appointment dan data rekap harian yang terkait. Slot waktu akan kembali tersedia.
                </DialogDescription>
            </DialogHeader>
            <DialogFooter className="flex flex-col sm:flex-row gap-2">
                <Button variant="outline" onClick={() => setShowDeleteConfirm(false)}>Batal</Button>
                <Button 
                    variant="destructive" 
                    onClick={handleDelete} 
                    className="bg-red-600 hover:bg-red-700"
                    disabled={isDeleting}
                >
                    {isDeleting ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                    Ya, Hapus
                </Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BookedSlotDetailModal;