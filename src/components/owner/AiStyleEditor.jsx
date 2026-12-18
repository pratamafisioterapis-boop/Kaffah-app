import React from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Plus, Trash2 } from 'lucide-react';

// Format balasan per klinik. Disimpan sebagai JSON di wa_ai_settings.ai_style_config,
// lalu diubah menjadi aturan prompt oleh compileStyle() di wa-ai-reply.
export const EMPTY_STYLE = {
  sapaan: '',
  nada: 'santai_sopan',
  maks_baris: 4,
  emoji: 'jarang',
  penutup: '',
  larangan: '',
  templates: { salam: '', jadwal_penuh: '', tarif: '', lokasi: '' },
  contoh: [],
};

export const NADA_OPTIONS = [
  { value: 'santai_sopan', label: 'Santai tapi sopan' },
  { value: 'formal', label: 'Formal dan sopan' },
  { value: 'hangat', label: 'Hangat seperti keluarga' },
  { value: 'singkat', label: 'Singkat, langsung ke inti' },
];

export const EMOJI_OPTIONS = [
  { value: 'tidak', label: 'Tidak pakai emoji' },
  { value: 'jarang', label: 'Jarang (maks. satu per balasan)' },
  { value: 'sedang', label: 'Sedang (maks. dua per balasan)' },
];

export const TEMPLATE_FIELDS = [
  { key: 'salam', label: 'Saat pasien menyapa', hint: 'Contoh: Selamat pagi kak, ada yang bisa kami bantu?' },
  { key: 'jadwal_penuh', label: 'Saat jadwal yang diminta penuh', hint: 'Contoh: Untuk jam tersebut sudah penuh kak, adanya jam ...' },
  { key: 'tarif', label: 'Saat pasien bertanya tarif', hint: 'Contoh: Tarif per sesi Rp200.000 sudah termasuk ...' },
  { key: 'lokasi', label: 'Saat pasien bertanya lokasi atau jam buka', hint: 'Contoh: Kami buka Senin-Sabtu pukul 09.00-17.00 di ...' },
];

const MAX_EXAMPLES = 8;
const MAX_TEXT = 500;

const selectCls =
  'flex h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-200 disabled:opacity-60';

const AiStyleEditor = ({ value, onChange, disabled }) => {
  const cfg = { ...EMPTY_STYLE, ...(value || {}), templates: { ...EMPTY_STYLE.templates, ...((value || {}).templates || {}) } };
  const set = (patch) => onChange({ ...cfg, ...patch });
  const setTemplate = (key, text) => set({ templates: { ...cfg.templates, [key]: text.slice(0, MAX_TEXT) } });
  const examples = Array.isArray(cfg.contoh) ? cfg.contoh : [];
  const setExample = (idx, patch) =>
    set({ contoh: examples.map((e, i) => (i === idx ? { ...e, ...patch } : e)) });
  const addExample = () => set({ contoh: [...examples, { tanya: '', jawab: '' }].slice(0, MAX_EXAMPLES) });
  const removeExample = (idx) => set({ contoh: examples.filter((_, i) => i !== idx) });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="style-sapaan">Sapaan untuk pasien</Label>
          <Input
            id="style-sapaan"
            placeholder="Mis. Kak, Bu, Pak"
            value={cfg.sapaan}
            maxLength={40}
            disabled={disabled}
            onChange={(e) => set({ sapaan: e.target.value })}
          />
          <p className="text-xs text-slate-500">Dipakai bila nama panggilan pasien belum diketahui.</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="style-nada">Nada bicara</Label>
          <select id="style-nada" className={selectCls} value={cfg.nada} disabled={disabled} onChange={(e) => set({ nada: e.target.value })}>
            {NADA_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="style-baris">Panjang balasan (maks. baris)</Label>
          <Input
            id="style-baris"
            type="number"
            min={1}
            max={10}
            value={cfg.maks_baris}
            disabled={disabled}
            onChange={(e) => set({ maks_baris: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="style-emoji">Pemakaian emoji</Label>
          <select id="style-emoji" className={selectCls} value={cfg.emoji} disabled={disabled} onChange={(e) => set({ emoji: e.target.value })}>
            {EMOJI_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="style-penutup">Kalimat penutup khas klinik</Label>
          <Input
            id="style-penutup"
            placeholder="Mis. Kami tunggu kedatangannya ya 🙏"
            value={cfg.penutup}
            maxLength={MAX_TEXT}
            disabled={disabled}
            onChange={(e) => set({ penutup: e.target.value })}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="style-larangan">Kata atau frasa yang tidak boleh dipakai</Label>
          <Input
            id="style-larangan"
            placeholder="Mis. mohon maaf, sistem, bot"
            value={cfg.larangan}
            maxLength={MAX_TEXT}
            disabled={disabled}
            onChange={(e) => set({ larangan: e.target.value })}
          />
          <p className="text-xs text-slate-500">Pisahkan dengan koma.</p>
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <Label>Kalimat khas klinik per situasi</Label>
          <p className="text-xs text-slate-500">Tulis seperti admin klinik biasa menulis. AI meniru gayanya, bukan menyalin mentah.</p>
        </div>
        {TEMPLATE_FIELDS.map((t) => (
          <div key={t.key} className="space-y-1.5">
            <Label htmlFor={`tpl-${t.key}`} className="text-xs text-slate-600">{t.label}</Label>
            <Textarea
              id={`tpl-${t.key}`}
              rows={2}
              placeholder={t.hint}
              value={cfg.templates[t.key]}
              disabled={disabled}
              onChange={(e) => setTemplate(t.key, e.target.value)}
            />
          </div>
        ))}
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <Label>Contoh percakapan</Label>
            <p className="text-xs text-slate-500">
              Isi beberapa contoh pertanyaan pasien dan jawaban klinik. Ini cara paling kuat untuk membuat AI menulis seperti klinik Anda (maks. {MAX_EXAMPLES}).
            </p>
          </div>
          {!disabled && examples.length < MAX_EXAMPLES && (
            <Button type="button" variant="outline" size="sm" onClick={addExample}>
              <Plus className="w-4 h-4 mr-1" /> Tambah contoh
            </Button>
          )}
        </div>
        {examples.length === 0 && <p className="text-sm text-slate-500">Belum ada contoh.</p>}
        {examples.map((e, idx) => (
          <div key={idx} className="rounded-md border border-slate-200 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-600">Contoh {idx + 1}</span>
              {!disabled && (
                <button type="button" onClick={() => removeExample(idx)} className="text-slate-400 hover:text-red-600" aria-label="Hapus contoh">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            <Textarea
              rows={2}
              placeholder="Pertanyaan pasien, mis. Besok masih ada jadwal kosong?"
              value={e.tanya}
              maxLength={MAX_TEXT}
              disabled={disabled}
              onChange={(ev) => setExample(idx, { tanya: ev.target.value })}
            />
            <Textarea
              rows={3}
              placeholder="Jawaban klinik, persis seperti yang biasa Anda kirim"
              value={e.jawab}
              maxLength={MAX_TEXT}
              disabled={disabled}
              onChange={(ev) => setExample(idx, { jawab: ev.target.value })}
            />
          </div>
        ))}
      </div>
    </div>
  );
};

export default AiStyleEditor;
