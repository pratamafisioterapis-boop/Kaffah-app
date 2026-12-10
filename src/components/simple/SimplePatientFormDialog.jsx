import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/customSupabaseClient';
import { generateMedicalRecordNumber, autoFillNickname, formatDateToDisplay } from '@/lib/patientFormHelpers';
import { cleanPhone } from '@/lib/simpleMode';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import { Loader2 } from 'lucide-react';

const COLS = 'id, full_name, birth_date, phone, medical_record_number, gender, nickname, height_cm, weight_kg';
const GENDERS = ['Laki-laki', 'Perempuan'];

// Form pasien sederhana: nama, tanggal lahir, jenis kelamin, nomor HP, dan sapaan otomatis. `patient` kosong = pasien baru.
const SimplePatientFormDialog = ({ open, onClose, patient, clinicId, onSaved }) => {
  const { toast } = useToast();
  const [form, setForm] = useState({ full_name: '', birth_date: '', phone: '', gender: '', nickname: '', height_cm: '', weight_kg: '' });
  // Sapaan terisi otomatis dari nama + umur + jenis kelamin, sampai terapis mengubahnya sendiri.
  const [nickTouched, setNickTouched] = useState(false);

  const update = (patch) => setForm((prev) => {
    const next = { ...prev, ...patch };
    if (!nickTouched && !('nickname' in patch)) {
      next.nickname = autoFillNickname(next.full_name, formatDateToDisplay(next.birth_date), next.gender);
    }
    return next;
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm({
        full_name: patient?.full_name || '',
        birth_date: patient?.birth_date || '',
        phone: patient?.phone || '',
        gender: patient?.gender || '',
        nickname: patient?.nickname || '',
        height_cm: patient?.height_cm ?? '',
        weight_kg: patient?.weight_kg ?? '',
      });
      setNickTouched(!!patient?.nickname);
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
        gender: form.gender || null,
        nickname: form.nickname.trim() || null,
        height_cm: form.height_cm === '' ? null : Number(form.height_cm),
        weight_kg: form.weight_kg === '' ? null : Number(form.weight_kg),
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
          <DialogDescription>Nama, tanggal lahir, dan jenis kelamin dipakai untuk sapaan otomatis.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Nama lengkap</Label>
            <Input value={form.full_name} onChange={(e) => update({ full_name: e.target.value })} autoFocus />
          </div>
          <div className="space-y-1">
            <Label>Tanggal lahir</Label>
            <Input type="date" value={form.birth_date} onChange={(e) => update({ birth_date: e.target.value })} />
          </div>
          <div className="space-y-1">
            <Label>Jenis kelamin</Label>
            <div className="grid grid-cols-2 gap-2">
              {GENDERS.map((g) => (
                <button key={g} type="button" aria-pressed={form.gender === g} onClick={() => update({ gender: form.gender === g ? '' : g })}
                  className={`h-11 rounded-[14px] border text-sm font-bold transition-colors ${form.gender === g ? 'border-app-accent bg-app-soft text-app-accent' : 'border-app-border bg-white text-app-muted'}`}>{g}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label>Tinggi (cm)</Label>
              <Input type="number" inputMode="decimal" min="40" max="250" step="0.1" value={form.height_cm} onChange={(e) => setForm({ ...form, height_cm: e.target.value })} placeholder="170" />
            </div>
            <div className="space-y-1">
              <Label>Berat (kg)</Label>
              <Input type="number" inputMode="decimal" min="3" max="300" step="0.1" value={form.weight_kg} onChange={(e) => setForm({ ...form, weight_kg: e.target.value })} placeholder="65" />
            </div>
            <p className="col-span-2 text-xs text-app-muted">Dipakai Analisis Gerak untuk menyesuaikan siluet panduan kamera.</p>
          </div>
          <div className="space-y-1">
            <Label>No. HP</Label>
            <Input inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="08xxxxxxxxxx" />
          </div>
          <div className="space-y-1">
            <Label>Sapaan</Label>
            <Input value={form.nickname} onChange={(e) => { setNickTouched(true); setForm({ ...form, nickname: e.target.value }); }} placeholder="Contoh: Bapak Budi" />
            <p className="text-xs text-app-muted">Dipakai di pesan ke pasien. Terisi otomatis; boleh diubah.</p>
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
