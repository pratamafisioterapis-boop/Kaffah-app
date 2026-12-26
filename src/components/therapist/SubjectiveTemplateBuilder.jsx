import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ClipboardCheck, Minus, Pencil, Plus, RotateCcw, Sparkles, Stethoscope, Wand2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FunctionalFormDialog from '@/components/therapist/FunctionalFormDialog';
import { FUNCTIONAL_FORMS } from '@/data/functionalForms';
import { cn } from '@/lib/utils';
import {
  DURATION_UNITS,
  countProgress,
  isFilled,
  mergeVitalSections,
  normalVitalValues,
  parseTemplate,
  renderMergedTemplates,
  renderTemplate,
  splitVariants,
} from '@/lib/subjectiveTemplate';
import { SISI_KELUHAN, tokenSisi } from '@/lib/sisiKeluhan';
import { groupSections, isRowVisible, sentenceRows } from '@/lib/soapDaftar';
import { batasAngka, pesanAngka } from '@/lib/cekSoap';
import { ARAH_EKSTENSI, bacaIsian, salahEkstensi, susunIsian } from '@/lib/romEkstensi';
import { romNormal, spineRegions } from '@/lib/romNormal';

// Menyala di klinik yang mengecek isi SOAP: isian angka di luar batas langsung diberi tahu.
const SisiKeluhan = createContext(null);
const CekAngka = createContext(false);
import './soapDaftar.css';

// ───────────── Isian (tampilan Daftar) ─────────────

const Pilihan = ({ tok, labels, value, onChange, name }) => {
  const selected = tok.flag ? (value ? [value] : []) : (Array.isArray(value) ? value : []);
  const toggle = (opt) => {
    if (tok.flag) return onChange(value === opt ? undefined : opt);
    if (tok.single) return onChange(selected.includes(opt) ? undefined : [opt]);
    onChange(selected.includes(opt) ? selected.filter((o) => o !== opt) : [...selected, opt]);
  };
  const texts = tok.options.map((o) => labels?.[o] || o);
  const longest = Math.max(...texts.map((t) => t.length));
  const n = texts.length;
  const seg = n === 2 && longest <= 18;
  const cols = seg ? 2 : longest <= 3 ? Math.min(n, 6) : n % 3 === 0 && longest <= 11 ? 3 : n === 4 && longest <= 6 ? 4 : 2;
  return (
    <div role="group" aria-label={name} className={seg ? 'sd-seg' : 'sd-grid'} style={{ '--n': Math.min(cols, n) }}>
      {tok.options.map((opt, i) => (
        <button key={opt} type="button" data-noscale="" aria-pressed={selected.includes(opt)} onClick={() => toggle(opt)} className={cn('sd-opt', !seg && texts[i].length > 20 && 'sd-lebar')}>
          {texts[i]}
        </button>
      ))}
    </div>
  );
};

const Lama = ({ value, onChange, name }) => {
  const n = value?.n ? Number(value.n) : 0;
  const unit = value?.unit || 'hari';
  const set = (patch) => {
    const next = { n, unit, ...patch };
    onChange(next.n > 0 ? next : undefined);
  };
  return (
    <div role="group" aria-label={name} className="sd-lama">
      <div className="sd-step">
        <button type="button" data-noscale="" aria-label="Kurangi" onClick={() => set({ n: Math.max(0, n - 1) })}><Minus className="h-4 w-4" /></button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          value={n || ''}
          placeholder="0"
          aria-label={`${name}, jumlah`}
          onChange={(e) => set({ n: Math.max(0, parseInt(e.target.value, 10) || 0) })}
        />
        <button type="button" data-noscale="" aria-label="Tambah" onClick={() => set({ n: n + 1 })}><Plus className="h-4 w-4" /></button>
      </div>
      <div className="sd-seg" style={{ '--n': DURATION_UNITS.length }}>
        {DURATION_UNITS.map((u) => (
          <button key={u} type="button" data-noscale="" aria-pressed={unit === u && n > 0} onClick={() => set({ unit: u, n: n || 1 })} className="sd-opt">{u}</button>
        ))}
      </div>
    </div>
  );
};

const Isian = ({ tok, unit, value, onChange, name }) => {
  const cek = useContext(CekAngka);
  const salah = cek && tok.numeric ? pesanAngka(value, batasAngka(unit, name)) : '';
  return (
  <div className="sd-isi flex-wrap">
    <input
      type="text"
      inputMode={tok.numeric ? 'decimal' : 'text'}
      value={value || ''}
      placeholder={tok.numeric ? '0' : tok.label && tok.label !== name ? tok.label : 'isi...'}
      aria-label={unit ? `${name} (${unit})` : name}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={salah ? true : undefined}
      className={cn('sd-input', salah && '!border-rose-600')}
    />
    {unit && <span className="sd-unit">{unit}</span>}
    {salah && <span role="alert" className="basis-full text-sm font-semibold text-rose-700">{salah}</span>}
  </div>
  );
};

/** Ekstensi lutut dan siku: arah lewat tombol, derajat tanpa tanda minus (romEkstensi.js). */
const Ekstensi = ({ value, onChange, name }) => {
  const { arah, derajat } = bacaIsian(value);
  const salah = salahEkstensi(value);
  return (
    <div className="sd-ekstensi">
      <div role="group" aria-label={name} className="sd-seg" style={{ '--n': ARAH_EKSTENSI.length }}>
        {ARAH_EKSTENSI.map((a) => (
          <button key={a.key} type="button" data-noscale="" aria-pressed={arah === a.key} onClick={() => onChange(arah === a.key ? undefined : susunIsian(a.key, derajat))} className="sd-opt">{a.label}</button>
        ))}
      </div>
      {arah && arah !== 'lurus' && (
        <div className="sd-isi flex-wrap">
          <input type="text" inputMode="decimal" value={derajat.replace('.', ',')} placeholder="0" aria-label={`${name} (derajat)`} aria-invalid={salah ? true : undefined} onChange={(e) => onChange(susunIsian(arah, e.target.value))} className={cn('sd-input', salah && '!border-rose-600')} />
          <span className="sd-unit">derajat</span>
          {salah && <span role="alert" className="basis-full text-sm font-semibold text-rose-700">{salah}</span>}
        </div>
      )}
    </div>
  );
};

const todayIso = () => {
  const d = new Date();
  const pad = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const Tanggal = ({ value, onChange, name }) => (
  <div className="sd-isi">
    <input type="date" value={value || ''} max="2100-12-31" aria-label={name} onChange={(e) => onChange(e.target.value)} className="sd-input" />
    {!value && <button type="button" onClick={() => onChange(todayIso())} className="sd-opt shrink-0">Hari ini</button>}
  </div>
);

const Centang = ({ tok, value, onChange }) => (
  <button type="button" data-noscale="" aria-pressed={!!value} onClick={() => onChange(value ? undefined : true)} className="sd-centang">
    <span aria-hidden="true">{value && <Check className="h-3.5 w-3.5" />}</span>
    {tok.text}
  </button>
);

const Skala = ({ tok, value, onChange, name }) => {
  const nums = Array.from({ length: tok.max - tok.min + 1 }, (_, i) => String(tok.min + i));
  return (
    <div role="group" aria-label={name} className="sd-grid sd-angka" style={{ '--n': nums.length <= 6 ? nums.length : 6 }}>
      {nums.map((n) => (
        <button key={n} type="button" data-noscale="" aria-pressed={value === n} onClick={() => onChange(value === n ? undefined : n)} className="sd-opt">{n}</button>
      ))}
    </div>
  );
};

const Formulir = ({ tok, value, onOpen, onClear }) => (
  <div className="flex flex-wrap items-center gap-2">
    {value?.text ? (
      <span className="inline-flex items-center gap-1 rounded-app border border-app-accent/40 bg-app-soft pl-3 pr-1 text-sm font-medium text-app-accent-hover">
        {value.text}
        <button type="button" aria-label="Ubah" onClick={() => onOpen(value.form)} className="flex h-10 w-10 items-center justify-center"><Pencil className="h-4 w-4" /></button>
        <button type="button" aria-label="Hapus" onClick={onClear} className="flex h-10 w-10 items-center justify-center text-slate-500"><X className="h-4 w-4" /></button>
      </span>
    ) : (
      tok.forms.map((f) => (
        <button key={f} type="button" onClick={() => onOpen(f)} className="sd-opt gap-1.5">
          <ClipboardCheck className="h-4 w-4 shrink-0" /> Isi {FUNCTIONAL_FORMS[f]?.name || f}
        </button>
      ))
    )}
  </div>
);

const Kontrol = ({ item, name, store, setter, openForm }) => {
  const { tok, unit, labels } = item;
  const props = { tok, name, value: store[tok.id], onChange: (v) => setter(tok.id, v) };
  switch (tok.t) {
    case 'choice': return <Pilihan {...props} labels={labels} />;
    case 'duration': return <Lama {...props} />;
    case 'date': return <Tanggal {...props} />;
    case 'toggle': return <Centang {...props} />;
    case 'scale': return <Skala {...props} />;
    case 'form': return <Formulir tok={tok} value={props.value} onOpen={(f) => openForm(tok.id, f)} onClear={() => props.onChange(undefined)} />;
    default: return tok.ekstensi ? <Ekstensi {...props} /> : <Isian {...props} unit={unit} />;
  }
};

// Label di kiri dan jawaban di kanan bila muat; selain itu jawaban di bawah label.
const susunan = (row) => {
  if (row.items.some((it) => it.tok?.ekstensi)) return 'ekstensi';
  if (row.pain) return 'nyeri';
  const [first] = row.items;
  if (row.items.length > 1 || !row.label || row.label.length + (row.hint || '').length > 58) return 'tumpuk';
  if (first.tok.t === 'free') return 'sebaris';
  const texts = first.tok.t === 'choice' && first.tok.options.length === 2 ? first.tok.options.map((o) => first.labels?.[o] || o) : null;
  return texts && Math.max(...texts.map((t) => t.length)) <= 10 ? 'sebaris' : 'tumpuk';
};

const Baris = ({ row, head, normal, store, setter, openForm }) => {
  const name = [head, row.label].filter(Boolean).join(', ') || row.items.find((it) => it.tok)?.tok.text;
  return (
    <div className="sd-row" data-susun={susunan(row)}>
      {(row.label || normal) && (
        <div className="sd-label">
          {row.label && <span>{row.label}</span>}
          {row.hint && <small>{row.hint}</small>}
          {normal && <small>{normal}</small>}
        </div>
      )}
      {row.items.some((it) => it.tok) && (
        <div className="sd-jawab">
          {row.items.map((item, i) => (item.tok
            ? <Kontrol key={item.tok.id} item={item} name={i > 0 && row.pain ? `${name}, nyeri` : name} store={store} setter={setter} openForm={openForm} />
            : <span key={`t${i}`} className="sd-teks">{item.text}</span>))}
        </div>
      )}
    </div>
  );
};

/** Satu bagian template: judul, jumlah terisi, lalu baris label dan jawaban. */
const Bagian = ({ title, note, action, sentences, store, setter, openForm }) => {
  const list = useMemo(() => sentences.map(sentenceRows), [sentences]);
  const shown = list.map((s) => ({ ...s, rows: s.rows.filter((r) => isRowVisible(r, store, isFilled)) }));
  const regions = useMemo(() => spineRegions(list.flatMap((s) => s.rows.map((r) => r.label))), [list]);
  const rows = shown.flatMap((s) => s.rows);
  const done = rows.filter((r) => r.items.some((it) => it.tok && isFilled(it.tok, store[it.tok.id]))).length;
  // Jawaban lanjutan ("menjalar ke ...") ikut dikosongkan bila jawaban utamanya diganti.
  const sisi = useContext(SisiKeluhan);
  const set = (id, v) => {
    setter(id, v);
    // Sisi keluhan sudah dijawab di awal: ikut terpilih begitu kalimatnya diisi, dan tetap bisa diganti.
    const kalimat = SISI_KELUHAN[sisi] && v !== undefined && sentences.find((s) => s.tokens.some((tk) => tk.id === id));
    if (kalimat) tokenSisi(kalimat.tokens).forEach((x) => { if (x !== id && !store[x]?.length) setter(x, SISI_KELUHAN[sisi]); });
    list.forEach((s) => s.rows.forEach((r) => {
      if (r.when?.id !== id) return;
      if (v === r.when.value || (Array.isArray(v) && v.includes(r.when.value))) return;
      r.items.forEach((it) => it.tok && setter(it.tok.id, undefined));
    }));
  };
  return (
    <section className="soap-daftar">
      {title && (
        <div className="sd-judul">
          <h4>{title}{note && <small>{note}</small>}</h4>
          {action}
          {rows.length > 0 && <span className="tabular-nums">{done} dari {rows.length}</span>}
        </div>
      )}
      {shown.map((s, i) => (
        <React.Fragment key={i}>
          {s.note && <p className="sd-catatan">{s.note}</p>}
          {s.head && <p className="sd-head">{s.head}</p>}
          {s.rows.map((row, ri) => (
            <Baris key={row.items.find((it) => it.tok)?.tok.id || ri} row={row} head={s.head} normal={romNormal(row.label, s.head, regions)} store={store} setter={set} openForm={openForm} />
          ))}
        </React.Fragment>
      ))}
    </section>
  );
};

// ───────────── Komponen utama ─────────────

const VITAL_RE = /vital/i;
const VITAL_LINE_RE = /(^|\n)(Vital Sign:|Tanda Vital)/i;
// Pengukuran khas per diagnosa tidak digabung; sisanya (Inspeksi, Palpasi, Gerak, Kekuatan, Tes Khusus, ...)
// cukup diisi satu kali bila muncul di lebih dari satu diagnosa.
const NOT_SHARED_RE = /^pengukuran/i;

const tokenSignature = (sentence) => JSON.stringify([sentence.kind, sentence.tokens.map(({ id, ...rest }) => rest)]);

/**
 * Template Subjective klik-pilih.
 *
 * @param templates   [{ key, label, template }] — satu per diagnosa yang punya template
 * @param currentText isi Subjective saat ini (untuk menentukan ganti / tambahkan)
 * @param replaceableText awal teks yang boleh diganti template (salinan kunjungan lalu, isi SOAP yang
 *                    sedang diedit, atau hasil template sebelumnya); teks di belakangnya tetap dipertahankan
 * @param onApply     (text, { replace }) => void
 */
const SubjectiveTemplateBuilder = ({ templates: rawTemplates, currentText, replaceableText = '', onApply, compact = false, variables, previewOnly = false, defaultOpen = true, mode = 'subjective', embedded = false, stickyActions = false, variantSel, onVariantSel, rapikan, sisi = null }) => {
  const [activeKey, setActiveKey] = useState(rawTemplates[0]?.key);
  const [valuesByKey, setValuesByKey] = useState({});
  // Diagnosa dengan beberapa varian template: terapis memilih varian, template yang dipakai = varian itu.
  // Bisa dikendalikan induk (variantSel/onVariantSel) agar Subjective & Objective memakai varian yang sama.
  const [localVariantSel, setLocalVariantSel] = useState({});
  const variantByKey = variantSel || localVariantSel;
  const variantsOf = useMemo(
    () => Object.fromEntries(rawTemplates.map((t) => [t.key, splitVariants(t.template)])),
    [rawTemplates]
  );
  const templates = useMemo(
    () => rawTemplates.map((t) => {
      const list = variantsOf[t.key];
      return { ...t, template: (list.find((v) => v.name === variantByKey[t.key]) || list[0])?.text };
    }),
    [rawTemplates, variantsOf, variantByKey]
  );
  const [open, setOpenState] = useState(defaultOpen);
  const setOpen = embedded ? () => {} : setOpenState;
  const [lastApplied, setLastApplied] = useState('');
  const [formDialog, setFormDialog] = useState(null);
  const isObjective = mode === 'objective';
  const noun = isObjective ? 'Objective' : 'Subjective';

  // Beberapa diagnosa: hasil otomatis digabung dari semua template yang terisi.
  const merged = templates.length > 1;

  useEffect(() => {
    if (!templates.some((t) => t.key === activeKey)) setActiveKey(templates[0]?.key);
  }, [templates, activeKey]);

  const active = templates.find((t) => t.key === activeKey) || templates[0];
  const activeVariants = variantsOf[active?.key] || [];
  const activeVariantName = (activeVariants.find((v) => v.name === variantByKey[active?.key]) || activeVariants[0])?.name;
  const chooseVariant = (name) => {
    if (name === activeVariantName) return;
    if (onVariantSel) onVariantSel(active.key, name);
    else setLocalVariantSel((prev) => ({ ...prev, [active.key]: name }));
  };
  // Id isian berbeda tiap varian, jadi isian lama dikosongkan setiap varian berganti
  // (termasuk saat berganti dari Subjective lewat induk).
  const seenVariants = useRef({});
  const variantSig = templates.map((t) => `${t.key}=${(variantsOf[t.key].find((v) => v.name === variantByKey[t.key]) || variantsOf[t.key][0])?.name}`).join('|');
  useEffect(() => {
    const changed = [];
    templates.forEach((t) => {
      const name = (variantsOf[t.key].find((v) => v.name === variantByKey[t.key]) || variantsOf[t.key][0])?.name;
      if (t.key in seenVariants.current && seenVariants.current[t.key] !== name) changed.push(t.key);
      seenVariants.current[t.key] = name;
    });
    if (changed.length) setValuesByKey((prev) => Object.fromEntries(Object.entries(prev).filter(([k]) => !changed.includes(k))));
  }, [variantSig]); // eslint-disable-line react-hooks/exhaustive-deps
  const fullParsed = useMemo(() => parseTemplate(active?.template, variables), [active?.template, variables]);
  const values = valuesByKey[active?.key] || {};

  // Vital sign milik pasien, bukan diagnosa: satu isian dipakai bersama semua tab diagnosa.
  const sharedVital = useMemo(() => {
    if (!isObjective) return null;
    return mergeVitalSections(
      templates.map((t) => parseTemplate(t.template, variables)?.sections.find((s) => VITAL_RE.test(s.title)))
    );
  }, [isObjective, templates, variables]);
  const [vitalValues, setVitalValues] = useState({});
  const setVitalValue = (id, v) =>
    setVitalValues((prev) => {
      const cur = { ...prev };
      if (v === undefined) delete cur[id];
      else cur[id] = v;
      return cur;
    });

  // Bagian bernama sama di lebih dari satu diagnosa (mis. Inspeksi, Palpasi, Kekuatan) disatukan:
  // kalimat kembar dibuang, sisanya diisi satu kali untuk semua diagnosa.
  const sharedSections = useMemo(() => {
    if (!isObjective || templates.length < 2) return [];
    const byTitle = new Map();
    templates.forEach((t) => {
      const seen = new Set();
      (parseTemplate(t.template, variables)?.sections || []).forEach((sec) => {
        const k = sec.title.toLowerCase();
        if (VITAL_RE.test(sec.title) || NOT_SHARED_RE.test(sec.title) || seen.has(k)) return;
        seen.add(k);
        if (!byTitle.has(k)) byTitle.set(k, { title: sec.title, layout: sec.layout, count: 0, sentences: [], sigs: new Set() });
        const entry = byTitle.get(k);
        entry.count += 1;
        sec.sentences.forEach((sentence) => {
          const sig = tokenSignature(sentence);
          if (entry.sigs.has(sig)) return;
          entry.sigs.add(sig);
          const n = entry.sentences.length;
          entry.sentences.push({
            ...sentence,
            tokens: sentence.tokens.map((tok) => (tok.id ? { ...tok, id: `sh${byTitle.size}_${n}_${tok.id}` } : tok)),
          });
        });
      });
    });
    return [...byTitle.values()].filter((e) => e.count > 1).map(({ title, layout, sentences }) => ({ title, layout, sentences }));
  }, [isObjective, templates, variables]);
  const sharedTitles = useMemo(() => new Set(sharedSections.map((sec) => sec.title.toLowerCase())), [sharedSections]);
  const sharedParsed = useMemo(() => (sharedSections.length ? { sections: sharedSections } : null), [sharedSections]);
  const [sharedValues, setSharedValues] = useState({});
  const setSharedValue = (id, v) =>
    setSharedValues((prev) => {
      const cur = { ...prev };
      if (v === undefined) delete cur[id];
      else cur[id] = v;
      return cur;
    });

  const stripShared = (full) => {
    if (!full) return full;
    const sections = full.sections.filter((sec) => !(sharedVital && VITAL_RE.test(sec.title)) && !sharedTitles.has(sec.title.toLowerCase()));
    return sections.length ? { ...full, sections } : null;
  };

  const parsed = useMemo(() => stripShared(fullParsed), [fullParsed, sharedVital, sharedTitles]); // eslint-disable-line react-hooks/exhaustive-deps
  const ownSections = useMemo(() => groupSections(parsed?.sections || []), [parsed]);
  const vitalParsed = useMemo(() => (sharedVital ? { sections: [sharedVital] } : null), [sharedVital]);

  const setValue = (id, v) =>
    setValuesByKey((prev) => {
      const cur = { ...(prev[active.key] || {}) };
      if (v === undefined) delete cur[id];
      else cur[id] = v;
      return { ...prev, [active.key]: cur };
    });

  const parsedAll = useMemo(
    () => templates.map((t) => ({ key: t.key, label: t.label, parsed: stripShared(parseTemplate(t.template, variables)) })),
    [templates, variables, sharedVital, sharedTitles] // eslint-disable-line react-hooks/exhaustive-deps
  );
  const progressAll = useMemo(
    () => parsedAll.map((p) => ({ ...p, ...countProgress(p.parsed, valuesByKey[p.key] || {}) })),
    [parsedAll, valuesByKey]
  );
  const existing = (currentText || '').trim();
  const replaceable = (replaceableText || '').trim();
  const willReplace = !existing || existing === lastApplied.trim() || (!!replaceable && existing.startsWith(replaceable));

  const output = useMemo(() => {
    const body = merged
      ? renderMergedTemplates(
        [
          ...(sharedParsed ? [{ parsed: sharedParsed, values: sharedValues }] : []),
          ...parsedAll.map((p) => ({ parsed: p.parsed, values: valuesByKey[p.key] || {} })),
        ],
        { inline: isObjective }
      )
      : renderTemplate(parsed, values, { inline: isObjective });
    // Saat menambahkan diagnosa lain ke teks yang sudah memuat Vital Sign, jangan tulis ulang.
    const vital = vitalParsed && (willReplace || !VITAL_LINE_RE.test(existing))
      ? renderTemplate(vitalParsed, vitalValues, { inline: true })
      : '';
    const teks = [vital, body].filter(Boolean).join('\n');
    return rapikan ? rapikan(teks) : teks;
  }, [rapikan, parsed, values, merged, parsedAll, valuesByKey, isObjective, vitalParsed, vitalValues, willReplace, existing, sharedParsed, sharedValues]);
  // Hasil bisa diedit bebas (free text); perubahan pilihan/isian membangun ulang teks dari template.
  const [edited, setEdited] = useState(null);
  useEffect(() => { setEdited(null); }, [output]);
  const finalText = edited ?? output;
  const { filled, total } = useMemo(() => {
    const a = countProgress(parsed, values);
    const b = countProgress(vitalParsed, vitalValues);
    const c = countProgress(sharedParsed, sharedValues);
    return { filled: a.filled + b.filled + c.filled, total: a.total + b.total + c.total };
  }, [parsed, values, vitalParsed, vitalValues, sharedParsed, sharedValues]);

  if (!active || (!parsed && !vitalParsed && !sharedParsed)) return null;

  const reset = () => {
    setValuesByKey((prev) => ({ ...prev, [active.key]: {} }));
    setVitalValues({});
    setSharedValues({});
  };

  const apply = () => {
    if (!finalText.trim()) return;
    onApply(finalText, { replace: willReplace });
    setLastApplied(willReplace ? finalText : `${existing}\n\n${finalText}`);
    setOpen(false);
  };

  return (
    <CekAngka.Provider value={!!rapikan}>
    <SisiKeluhan.Provider value={sisi}>
    <div className={cn('soap-root', embedded ? '' : 'border-b bg-gradient-to-b from-app-soft/70 to-white')}>
      {!embedded && (
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn('flex w-full items-center justify-between gap-3 text-left', compact ? 'px-4 py-3' : 'px-6 py-4')}
        aria-expanded={open}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-app bg-app-accent text-white shadow-sm">
            {isObjective ? <Stethoscope className="h-4 w-4" /> : <Wand2 className="h-4 w-4" />}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-slate-800">Isi {noun} Cepat</span>
            {!open && <span className="block break-words sm:truncate text-xs text-slate-500">Template {active.label}</span>}
          </span>
        </span>
        <ChevronDown className={cn('h-5 w-5 shrink-0 text-slate-500 transition-transform', open && 'rotate-180')} />
      </button>
      )}

      {(open || embedded) && (
        <div className={cn('space-y-4 pb-4', embedded ? '' : compact ? 'px-4' : 'px-6')}>
          {templates.length > 1 && (
            <div className="-mx-1 flex snap-x gap-1.5 overflow-x-auto px-1 pb-1 pr-8">
              {templates.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveKey(t.key)}
                  className={cn(
                    'shrink-0 snap-start rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-colors sm:px-3 sm:text-xs',
                    t.key === active.key
                      ? 'border-app-accent bg-app-accent text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-app-accent/40'
                  )}
                >
                  {t.label}
                  {progressAll.find((p) => p.key === t.key)?.filled > 0 && (
                    <span className="ml-1.5 opacity-80">✓</span>
                  )}
                </button>
              ))}
            </div>
          )}

          {activeVariants.length > 1 && (
            <div role="group" aria-label="Varian template" className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Varian:</span>
              {activeVariants.map((v) => (
                <button
                  key={v.name}
                  type="button"
                  aria-pressed={v.name === activeVariantName}
                  onClick={() => chooseVariant(v.name)}
                  className={cn(
                    'rounded-full border px-4 py-2 text-sm font-medium transition-colors sm:px-3 sm:py-1.5 sm:text-xs',
                    v.name === activeVariantName
                      ? 'border-app-accent bg-app-accent text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-app-accent/40'
                  )}
                >
                  {v.name}
                </button>
              ))}
            </div>
          )}

          <div className="soap-split space-y-4">
          <div className="soap-main min-w-0">
          <div className="space-y-4 sm:space-y-5">
            {[
              ...(vitalParsed ? [{ section: sharedVital, shared: 'vital' }] : []),
              ...sharedSections.map((section) => ({ section, shared: 'common' })),
              ...ownSections.map((section) => ({ section, shared: false })),
            ].map(({ section, shared }, sIdx) => (
              <Bagian
                key={`${sIdx}-${section.title}`}
                title={section.title}
                note={shared && templates.length > 1 ? 'untuk semua diagnosa' : ''}
                action={shared === 'vital' && (
                  <button
                    type="button"
                    onClick={() => setVitalValues((prev) => ({ ...prev, ...normalVitalValues(sharedVital) }))}
                    className="tap-target rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    Normal
                  </button>
                )}
                sentences={section.sentences}
                store={shared === 'vital' ? vitalValues : shared === 'common' ? sharedValues : values}
                setter={shared === 'vital' ? setVitalValue : shared === 'common' ? setSharedValue : setValue}
                openForm={(id, f) => setFormDialog({ id, form: f, shared })}
              />
            ))}
          </div>

          </div>

          <div className="soap-aside min-w-0">
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Sparkles className="h-3 w-3" /> {merged ? 'Hasil gabungan semua diagnosa' : 'Hasil'}
            </div>
            <textarea
              value={finalText}
              onChange={(e) => setEdited(e.target.value)}
              placeholder="Teks akan muncul di sini setelah Anda memilih atau mengisi. Bisa diedit langsung."
              rows={Math.min(14, Math.max(4, finalText.split('\n').length + 1))}
              className={cn(
                'block w-full resize-y rounded-app border px-3 py-2.5 text-sm leading-relaxed outline-none focus:ring-2 focus:ring-app-accent/25',
                finalText ? 'border-app-accent/15 bg-white text-slate-800' : 'border-dashed border-slate-200 bg-slate-50 text-slate-500'
              )}
            />
          </div>
          </div>

          <div className={cn('soap-actions z-10 -mx-1 flex items-center gap-2 border-t border-slate-200 bg-white px-1 pt-2.5 sm:gap-3 sm:pt-3', stickyActions ? 'sticky bottom-0 pb-[max(0.5rem,env(safe-area-inset-bottom))]' : 'pb-1')}>
            <div className="min-w-0 flex-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-app-accent-bright transition-[width] duration-300 ease-out motion-reduce:transition-none"
                  style={{ width: total ? `${Math.round((filled / total) * 100)}%` : '0%' }}
                />
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="tabular-nums">{filled}/{total}<span className="max-sm:hidden"> terisi</span></span>
                <button
                  type="button"
                  onClick={reset}
                  disabled={filled === 0}
                  aria-label="Reset isian"
                  className="tap-target flex items-center gap-1 hover:text-rose-600 disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
            </div>
            {!previewOnly && (
              <Button
                type="button"
                onClick={apply}
                disabled={!finalText.trim()}
                aria-label={willReplace ? `Masukkan ke ${noun}` : `Tambahkan ke ${noun}`}
                className="h-11 shrink-0 gap-2 whitespace-nowrap rounded-app bg-app-accent px-4 text-sm font-semibold hover:bg-app-accent-hover sm:px-6"
              >
                <Check className="h-4 w-4" />
                {willReplace ? 'Masukkan' : 'Tambahkan'}<span className="max-sm:hidden"> ke {noun}</span>
              </Button>
            )}
          </div>
        </div>
      )}

      <FunctionalFormDialog
        formId={formDialog?.form}
        open={!!formDialog}
        initial={(() => {
          if (!formDialog) return null;
          const store = formDialog.shared === 'vital' ? vitalValues : formDialog.shared === 'common' ? sharedValues : values;
          return store[formDialog.id]?.form === formDialog.form ? store[formDialog.id] : null;
        })()}
        onClose={() => setFormDialog(null)}
        onApply={(result) => (formDialog.shared === 'vital' ? setVitalValue : formDialog.shared === 'common' ? setSharedValue : setValue)(formDialog.id, result)}
      />
    </div>
    </SisiKeluhan.Provider>
    </CekAngka.Provider>
  );
};

export default SubjectiveTemplateBuilder;
