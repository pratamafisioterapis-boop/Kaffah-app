import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { generateMedicalRecordNumber } from '@/lib/patientFormHelpers';
import { cleanPhone } from '@/lib/simpleMode';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Loader2 } from 'lucide-react';

const COLS = 'id, full_name, birth_date, phone, medical_record_number';

// Form pasien sederhana: hanya nama, tanggal lahir, dan nomor HP. `patient` kosong = pasien baru.
const SimplePatientFormDialog = ({ open, onClose, patient, clinicId, onSaved }) => {
  const { toast } = useToast();
  const [form, setForm] = useState({ full_name: '', birth_date: '', phone: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({
        full_name: patient?.full_name || '',
        birth_date: patient?.birth_date || '',
        phone: patient?.phone || '',
      });
    }
  }, [open, patient]);

  const save = async () => {
    const full_name = form.full_name.trim();
    if (!full_name) { toast({ variant: 'destructive', title: 'Nama pasien wajib diisi' }); return; }
    setSaving(true);
    try {
      const values = {
        full_name,
        birth_date: form.birth_date || null,
        phone: cleanPhone(form.phone) || null,
      };
      let result;
      if (patient?.id) {
        const { data, error } = await supabase.from('patients').update(values).eq('id', patient.id).select(COLS).single();
        if (error) throw error;
        result = data;
      } else {
        const rm = await generateMedicalRecordNumber();
        const { data, error } = await supabase.from('patients')
          .insert({ ...values, clinic_id: clinicId, medical_record_number: rm, status: 'aktif' })
          .select(COLS).single();
        if (error) throw error;
        result = data;
      }
      toast({ title: patient?.id ? 'Data pasien diperbarui' : 'Pasien ditambahkan' });
      onSaved(result);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal menyimpan', description: e.message || String(e) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="dlg-sport rounded-[28px] sm:rounded-[28px] max-h-[92vh] overflow-y-auto max-w-md">
        <DialogHeader>
          <DialogTitle>{patient?.id ? 'Ubah data pasien' : 'Pasien baru'}</DialogTitle>
          <DialogDescription>Cukup nama, tanggal lahir, dan nomor HP.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Nama lengkap</Label>
            <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} autoFocus />
          </div>
          <div className="space-y-1">
            <Label>Tanggal lahir</Label>
            <Input type="date" value={form.birth_date} onChange={(e) => setForm({ ...form, birth_date: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>No. HP</Label>
            <Input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="08xxxxxxxxxx" />
          </div>
        </div>
        <DialogFooter className="dlg-foot">
          <Button variant="outline" onClick={onClose} disabled={saving}>Batal</Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Simpan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default SimplePatientFormDialog;
