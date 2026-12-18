import React, { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';
import { getCachedClinicId } from '@/lib/api';

// Antrean publikasi Instagram. Konten dibuat sebagai draft, disetujui admin, lalu diterbitkan
// oleh fungsi ig-publish (terjadwal). Aturan transisi ada di supabase/functions/_shared/ig_publish.ts.
const STATUS_LABEL = {
  draft: 'Draft',
  approved: 'Disetujui (menunggu terbit)',
  publishing: 'Sedang diterbitkan',
  published: 'Terbit',
  failed: 'Gagal',
  rejected: 'Ditolak',
};

const ACTIONS_BY_STATUS = {
  draft: [['approve', 'Setujui'], ['reject', 'Tolak']],
  approved: [['cancel', 'Batalkan persetujuan'], ['reject', 'Tolak']],
  failed: [['resubmit', 'Kirim ulang ke draft']],
};

async function callAdmin(body) {
  const { data, error } = await supabase.functions.invoke('ig-publish-admin', { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* abaikan */ }
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

const EMPTY = { media_type: 'FEED', media_url: '', caption: '', scheduled_at: '' };

export default function IgPublishQueue() {
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadName, setUploadName] = useState('');

  // Unggah file dari perangkat ke bucket ig-media (publik), lalu isi URL-nya.
  // Jenis disarankan dari format file: video → REELS, gambar → FEED.
  const onPickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const isVideo = file.type.startsWith('video/');
    const isImage = file.type.startsWith('image/');
    if (!isVideo && !isImage) {
      toast({ variant: 'destructive', title: 'Format tidak didukung', description: 'Pilih foto (JPG/PNG) atau video (MP4/MOV).' });
      return;
    }
    setUploading(true);
    setUploadName(file.name);
    try {
      const { data: auth } = await supabase.auth.getUser();
      const clinicId = await getCachedClinicId(auth?.user?.id);
      if (!clinicId) throw new Error('Klinik tidak ditemukan untuk akun ini');
      const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, '_');
      const path = `${clinicId}/${Date.now()}-${safe}`;
      const { error: upErr } = await supabase.storage.from('ig-media').upload(path, file, { contentType: file.type, upsert: false });
      if (upErr) throw upErr;
      const { data: pub } = supabase.storage.from('ig-media').getPublicUrl(path);
      setForm((f) => ({
        ...f,
        media_url: pub.publicUrl,
        media_type: isVideo ? 'REELS' : 'FEED',
      }));
      toast({ title: 'File terunggah', description: 'URL media sudah terisi. Periksa jenis media lalu simpan sebagai draft.' });
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal mengunggah', description: err.message });
      setUploadName('');
    } finally {
      setUploading(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await callAdmin({ action: 'list' });
      setItems(data.items || []);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal memuat antrean', description: e.message });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const create = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await callAdmin({
        action: 'create',
        media_type: form.media_type,
        media_url: form.media_url,
        caption: form.caption,
        scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
      });
      setForm(EMPTY);
      toast({ title: 'Draft ditambahkan', description: 'Setujui dulu agar bisa diterbitkan.' });
      await load();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Gagal menambah draft', description: err.message });
    } finally {
      setSaving(false);
    }
  };

  const act = async (id, action) => {
    setBusyId(id);
    try {
      await callAdmin({ action, id });
      await load();
    } catch (err) {
      toast({ variant: 'destructive', title: 'Aksi gagal', description: err.message });
      await load();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="space-y-3 rounded-app border border-slate-200 bg-white p-4">
        <h3 className="font-semibold text-slate-800">Tambah konten baru (draft)</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-sm">Jenis</Label>
            <select
              className="h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm"
              value={form.media_type}
              onChange={(e) => setForm({ ...form, media_type: e.target.value })}
            >
              <option value="FEED">Feed (gambar)</option>
              <option value="REELS">Reels (video)</option>
              <option value="STORIES">Story (gambar atau video)</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label className="text-sm">Jadwal terbit (opsional)</Label>
            <Input type="datetime-local" value={form.scheduled_at} onChange={(e) => setForm({ ...form, scheduled_at: e.target.value })} />
          </div>
        </div>
        <div className="space-y-1">
          <Label className="text-sm">File dari perangkat (foto atau video)</Label>
          <Input type="file" accept="image/jpeg,image/png,video/mp4,video/quicktime" disabled={uploading} onChange={onPickFile} />
          {uploading && <p className="text-xs text-slate-500">Mengunggah {uploadName}...</p>}
          {!uploading && uploadName && <p className="text-xs text-green-700">Terunggah: {uploadName}</p>}
        </div>
        <div className="space-y-1">
          <Label className="text-sm">URL media (https, publik)</Label>
          <Input type="url" required placeholder="https://..." value={form.media_url} onChange={(e) => setForm({ ...form, media_url: e.target.value })} />
        </div>
        <div className="space-y-1">
          <Label className="text-sm">Caption {form.media_type === 'STORIES' && <span className="text-xs text-slate-500">(tidak dipakai untuk Story)</span>}</Label>
          <Textarea rows={3} maxLength={2200} value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} />
        </div>
        <Button type="submit" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan sebagai draft'}</Button>
      </form>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-slate-800">Antrean</h3>
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>{loading ? 'Memuat...' : 'Muat ulang'}</Button>
        </div>
        {items.length === 0 && <p className="text-sm text-slate-500">Belum ada konten.</p>}
        {items.map((it) => (
          <div key={it.id} className="rounded-app border border-slate-200 bg-white p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-medium">{it.media_type}</span>
              <span className="font-medium">{STATUS_LABEL[it.status] || it.status}</span>
              {it.scheduled_at && <span className="text-slate-500">· jadwal {new Date(it.scheduled_at).toLocaleString('id-ID')}</span>}
              {it.approved_by && <span className="text-slate-500">· disetujui {it.approved_by}</span>}
            </div>
            <a href={it.media_url} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-blue-600 hover:underline">{it.media_url}</a>
            {it.caption && <p className="text-sm text-slate-600 line-clamp-2">{it.caption}</p>}
            {it.last_error && <p className="text-xs text-red-600">{it.last_error}</p>}
            <div className="flex flex-wrap gap-2">
              {(ACTIONS_BY_STATUS[it.status] || []).map(([action, label]) => (
                <Button key={action} size="sm" variant={action === 'reject' ? 'outline' : 'default'} disabled={busyId === it.id} onClick={() => act(it.id, action)}>
                  {label}
                </Button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
