import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import VitalSignsFields from '@/components/admin/VitalSignsFields';
import { betulkanTtv, EMPTY_VITALS, fetchRecapVitals, insertRecapVitals, validateVitals, vitalsFromRow, vitalsToRow } from '@/lib/recapVitals';
import { requestOverride, todayWita } from '@/lib/soapFirst';

/**
 * Pop up pengisian TTV untuk satu recap. Satu catatan dipakai bersama admin dan terapis.
 * - Belum pernah diisi: simpan langsung.
 * - Sudah diisi, hari kunjungan: dibetulkan langsung di catatan yang sama.
 * - Sudah diisi, hari lain: ajukan perubahan + alasan -> disetujui owner.
 */
const RecapVitalsDialog = ({ open, onOpenChange, recap, patientName = '', existing = null, onDone }) => {
  const { toast } = useToast();
  const { userDetails, user } = useAuth();
  const [terisi, setTerisi] = useState(null); // diisi orang lain sejak halaman dibuka
  const ada = existing || terisi;
  const ajukan = !!ada && String(recap?.recap_date || '').slice(0, 10) !== todayWita();
  const isOwner = ['owner', 'super_admin'].includes(userDetails?.role);
  const [vitals, setVitals] = useState({ ...EMPTY_VITALS });
  const [reason, setReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setTerisi(null);
    setVitals(vitalsFromRow(existing));
    setReason('');
    setConfirmOpen(false);
    if (existing || !recap?.id) return undefined;
    let aktif = true;
    fetchRecapVitals(recap.id).then((row) => { if (aktif && row) { setTerisi(row); setVitals(vitalsFromRow(row)); } });
    return () => { aktif = false; };
  }, [open, existing, recap?.id]);

  const periksa = () => {
    const err = validateVitals(vitals) || (ajukan && reason.trim().length < 5 ? 'Alasan perubahan wajib diisi (minimal 5 karakter).' : null);
    if (err) {
      toast({ variant: 'destructive', title: 'Data belum lengkap', description: err });
      return;
    }
    if (ajukan) setConfirmOpen(true); else save();
  };

  const save = async () => {
    setSaving(true);
    try {
      if (ajukan) {
        await requestOverride({ kind: 'vitals_edit', recapId: recap.id, reason: reason.trim(), payload: { vitals: vitalsToRow(vitals) } });
        toast({ title: isOwner ? 'TTV diperbarui' : 'Pengajuan terkirim' });
      } else if (ada) {
        const { error } = await betulkanTtv(recap.id, vitals);
        if (error) throw new Error(error.message);
        toast({ title: 'TTV dibetulkan' });
      } else {
        const { error } = await insertRecapVitals(recap.id, recap.actual_patient_id || recap.patient_id, vitals, { id: user?.id, name: userDetails?.name || userDetails?.full_name });
        if (error?.code === '23505') {
          const row = await fetchRecapVitals(recap.id);
          if (row) { setTerisi(row); setVitals(vitalsFromRow(row)); }
          toast({ title: `TTV sudah diisi${row?.recorded_by_name ? ` ${row.recorded_by_name}` : ''}`, description: 'Betulkan bila ada yang salah.' });
          return;
        }
        if (error) {
          const friendly = {
            '23514': 'Tensi, nadi, dan SpO2 wajib diisi, dan nilainya harus wajar (mis. RR 4-80, nadi 20-250, SpO2 50-100).',
            '22P02': 'Ada nilai TTV yang formatnya tidak valid. Pastikan hanya angka (tensi, nadi, dan RR bilangan bulat).',
          };
          throw new Error(friendly[error.code] || error.message);
        }
        toast({ title: 'TTV tersimpan' });
      }
      setConfirmOpen(false);
      onOpenChange(false);
      if (onDone) onDone();
    } catch (err) {
      setConfirmOpen(false);
      toast({ variant: 'destructive', title: 'Gagal menyimpan TTV', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
        <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto" aria-describedby={undefined}>
          <DialogHeader>
            <DialogTitle>{ajukan ? 'Ajukan perubahan TTV' : ada ? 'Betulkan TTV' : 'Isi TTV'}</DialogTitle>
            {(patientName || ada?.recorded_by_name) && (
              <DialogDescription>
                {patientName && <span className="block text-base font-semibold text-slate-900">{patientName}</span>}
                {ada?.recorded_by_name && <span className="block">Diisi {ada.recorded_by_name}</span>}
              </DialogDescription>
            )}
          </DialogHeader>

          <VitalSignsFields value={vitals} onChange={setVitals} />

          {ajukan && (
            <div className="space-y-2">
              <Label htmlFor="alasan-ttv">Alasan perubahan <span className="text-red-500">*</span></Label>
              <Textarea id="alasan-ttv" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>Batal</Button>
            <Button onClick={periksa} disabled={saving} className="bg-app-accent hover:bg-app-accent-hover text-white">
              {saving && !confirmOpen && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {ajukan ? (isOwner ? 'Terapkan' : 'Kirim pengajuan') : 'Simpan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmOpen} onOpenChange={(v) => !saving && setConfirmOpen(v)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Pastikan data sudah benar</AlertDialogTitle>
            <AlertDialogDescription>Periksa nilai TTV sebelum dikirim ke owner.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={saving}>Periksa lagi</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); save(); }} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Ya, kirim
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default RecapVitalsDialog;
