import React from 'react';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

// Aturan handover AI ke admin per klinik. Disimpan di wa_ai_settings:
// handover_mode, handover_phrase, handover_triggers (kunci preset -> boolean), handover_custom.
// Kunci preset HARUS sama dengan HANDOVER_PRESETS di supabase/functions/wa-ai-reply/index.ts.
export const HANDOVER_PRESET_OPTIONS = [
  { key: 'darurat', label: 'Keadaan darurat (nyeri dada, sesak, pingsan)', locked: true },
  { key: 'home_care', label: 'Home care (apa pun pertanyaannya), termasuk ubah/batal jadwal home care' },
  { key: 'komplain', label: 'Komplain, kecewa, atau minta refund' },
  { key: 'promo', label: 'Klaim reward, kode referral, atau diskon' },
  { key: 'dokumen', label: 'Permintaan kwitansi, invoice, rekam medis, atau surat' },
  { key: 'telepon', label: 'Minta ditelepon atau nomor pribadi terapis' },
  { key: 'barang', label: 'Barang tertinggal' },
  { key: 'keluhan_lanjut', label: 'Keluhan atau reaksi setelah terapi, bila pesan ke terapis gagal' },
  { key: 'tidak_tahu', label: 'Hal yang tidak ada di knowledge dan tidak bisa dicek lewat alat' },
];

export const DEFAULT_HANDOVER_PHRASE = 'Baik Kak, pesan Kakak sudah kami teruskan ke admin ya. Mohon ditunggu, kami balas secepatnya 🙏';

export const EMPTY_HANDOVER = {
  mode: 'silent',
  phrase: '',
  triggers: {},
  custom: '',
};

export const toHandoverForm = (row) => ({
  mode: row?.handover_mode === 'phrase' ? 'phrase' : 'silent',
  phrase: row?.handover_phrase || '',
  triggers: row?.handover_triggers && typeof row.handover_triggers === 'object' ? row.handover_triggers : {},
  custom: row?.handover_custom || '',
});

export default function AiHandoverEditor({ value, onChange, disabled }) {
  const v = { ...EMPTY_HANDOVER, ...(value || {}) };
  const set = (patch) => onChange({ ...v, ...patch });
  const isOn = (key, locked) => (locked ? true : v.triggers[key] !== false);
  const toggle = (key) => set({ triggers: { ...v.triggers, [key]: !isOn(key) } });

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Label className="text-sm">Saat AI menyerahkan chat ke admin</Label>
        <div className="space-y-2">
          <label className="flex items-start gap-2 rounded-md border p-3 cursor-pointer">
            <input
              type="radio"
              name="handover-mode"
              className="mt-1"
              checked={v.mode === 'silent'}
              disabled={disabled}
              onChange={() => set({ mode: 'silent' })}
            />
            <span className="text-sm">
              <span className="font-medium">AI diam</span>
              <span className="block text-xs text-slate-500">AI tidak membalas pasien sama sekali. Admin langsung mengambil alih chat.</span>
            </span>
          </label>
          <label className="flex items-start gap-2 rounded-md border p-3 cursor-pointer">
            <input
              type="radio"
              name="handover-mode"
              className="mt-1"
              checked={v.mode === 'phrase'}
              disabled={disabled}
              onChange={() => set({ mode: 'phrase' })}
            />
            <span className="text-sm">
              <span className="font-medium">AI menyampaikan kalimat, lalu admin dikabari</span>
              <span className="block text-xs text-slate-500">AI mengirim kalimat di bawah ke pasien, lalu chat ditandai "Diserahkan ke admin" di inbox.</span>
            </span>
          </label>
        </div>
      </div>

      {v.mode === 'phrase' && (
        <div className="space-y-2">
          <Label htmlFor="handover-phrase">Kalimat ke pasien</Label>
          <Textarea
            id="handover-phrase"
            rows={2}
            placeholder={DEFAULT_HANDOVER_PHRASE}
            value={v.phrase}
            disabled={disabled}
            onChange={(e) => set({ phrase: e.target.value })}
          />
          <p className="text-xs text-slate-500">Kosongkan untuk memakai kalimat standar: "{DEFAULT_HANDOVER_PHRASE}"</p>
        </div>
      )}

      <div className="space-y-2">
        <Label className="text-sm">Pemicu handover</Label>
        <p className="text-xs text-slate-500">Centang pemicu yang boleh membuat AI menyerahkan chat ke admin. Yang tidak dicentang akan dijawab AI sendiri atau didiamkan sesuai aturan lain.</p>
        <div className="space-y-2">
          {HANDOVER_PRESET_OPTIONS.map((p) => (
            <label key={p.key} className={`flex items-start gap-2 text-sm ${p.locked ? 'opacity-70' : 'cursor-pointer'}`}>
              <input
                type="checkbox"
                className="mt-1"
                checked={isOn(p.key, p.locked)}
                disabled={disabled || p.locked}
                onChange={() => toggle(p.key)}
              />
              <span>
                {p.label}
                {p.locked && <span className="ml-1 text-xs text-slate-500">(selalu aktif, demi keselamatan)</span>}
              </span>
            </label>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label htmlFor="handover-custom">Pemicu tambahan (opsional)</Label>
        <Textarea
          id="handover-custom"
          rows={4}
          placeholder={'Tulis satu pemicu per baris, mis.\nPasien minta diskon untuk paket keluarga\nPasien tanya soal asuransi'}
          value={v.custom}
          disabled={disabled}
          onChange={(e) => set({ custom: e.target.value })}
        />
        <p className="text-xs text-slate-500">Dengan bahasa biasa. AI akan menyerahkan chat bila pesan pasien cocok dengan pemicu ini.</p>
      </div>
    </div>
  );
}
