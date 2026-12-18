import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  GitBranch, Sparkles, UserPlus, Search, Pencil, Trash2, Loader2, Check, X, Users, Phone, Share2, AlertTriangle, Plus,
} from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';
import {
  BASIC_RELATIONS, GROUP_KINDS, RELATION_CHOICES, relationLabel, relationOf,
} from '@/lib/familyRelations';
import {
  addMember, createGroup, dismissSuggestion, linkPatients, removeMember, saveAutoRules, searchPatients,
  setRelation, updateGroup,
} from '@/lib/familyData';
import {
  Avatar, Card, CardTitle, Chip, KindBadge, num, scrollIntoViewOnMobile,
} from './familyUi';

const TABS = [
  { key: 'silsilah', label: 'Ubah silsilah', icon: GitBranch },
  { key: 'saran', label: 'Saran otomatis', icon: Sparkles },
  { key: 'manual', label: 'Tambah manual', icon: UserPlus },
];

const useChoices = (schemaReady) => (schemaReady
  ? RELATION_CHOICES
  : RELATION_CHOICES.filter((r) => BASIC_RELATIONS.includes(r.value)));

const RelationChips = ({ value, onChange, schemaReady }) => {
  const choices = useChoices(schemaReady);
  return (
    <div className="flex flex-wrap gap-1.5">
      {choices.map((r) => <Chip key={r.value} active={value === r.value} onClick={() => onChange(r.value)}>{r.label}</Chip>)}
    </div>
  );
};

// ───────── Ubah silsilah ─────────
const SilsilahTab = ({ families, clinicId, schemaReady, reload, focusId }) => {
  const { toast } = useToast();
  const [kind, setKind] = useState('semua');
  const [query, setQuery] = useState('');
  const [groupId, setGroupId] = useState(focusId || null);
  const [headId, setHeadId] = useState(null);
  const [editing, setEditing] = useState(null); // memberId
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [rename, setRename] = useState(null);
  const editorRef = useRef(null);

  useEffect(() => { if (focusId) setGroupId(focusId); }, [focusId]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return families
      .filter((f) => kind === 'semua' || f.kind === kind)
      .filter((f) => !q || f.name.toLowerCase().includes(q) || f.members.some((m) => m.name.toLowerCase().includes(q)));
  }, [families, kind, query]);
  const fam = families.find((f) => f.id === groupId) || list[0];

  const head = useMemo(() => {
    if (!fam) return null;
    const byId = fam.members.find((m) => m.memberId === headId);
    if (byId) return byId;
    const deg = (m) => fam.relations.filter((r) => r.from_member_id === m.memberId || r.to_member_id === m.memberId).length;
    return [...fam.members].sort((a, b) => deg(b) - deg(a))[0];
  }, [fam, headId]);

  useEffect(() => { setEditing(null); setDraft(null); setRename(null); }, [fam?.id]);

  const relToHead = (m) => {
    if (!head || m.memberId === head.memberId) return null;
    const r = fam.relations.find((x) => (x.from_member_id === m.memberId && x.to_member_id === head.memberId)
      || (x.to_member_id === m.memberId && x.from_member_id === head.memberId));
    return r ? relationOf(r, m.memberId) : null;
  };

  const run = async (fn, ok) => {
    setBusy(true);
    try { await fn(); if (ok) toast({ title: ok }); await reload(); } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal menyimpan', description: e.message });
    } finally { setBusy(false); }
  };

  const save = (m) => run(async () => {
    await setRelation(clinicId, fam.id, m.memberId, draft, head.memberId, schemaReady);
    setEditing(null); setDraft(null);
  }, `${m.short} sekarang ${relationLabel(draft).toLowerCase()} dari ${head.short}`);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px,1fr] [&>*]:min-w-0">
      <Card className="p-4">
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-muted" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari grup atau pasien" className="pl-9" />
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['semua', ...GROUP_KINDS.map((k) => k.value)].map((k) => (
            <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
              {k === 'semua' ? `Semua ${families.length}` : `${GROUP_KINDS.find((g) => g.value === k).label} ${families.filter((f) => f.kind === k).length}`}
            </Chip>
          ))}
        </div>
        <div className="max-h-[300px] space-y-1 overflow-y-auto pr-1 lg:max-h-[560px]">
          {list.map((f) => (
            <button
              type="button"
              key={f.id}
              onClick={() => { setGroupId(f.id); scrollIntoViewOnMobile(editorRef.current); }}
              className={cn('flex w-full items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left text-sm transition-colors',
                fam?.id === f.id ? 'bg-app-soft font-semibold text-app-ink ring-1 ring-app-accent/40' : 'hover:bg-app-soft/60')}
            >
              <span className="min-w-0 truncate">{f.name}</span>
              <span className="flex shrink-0 items-center gap-1.5"><KindBadge kind={f.kind} /><span className="text-[11px] text-app-muted">{f.size}</span></span>
            </button>
          ))}
        </div>
      </Card>

      {fam && (
        <Card ref={editorRef} className="scroll-mt-4">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              {rename !== null ? (
                <div className="flex items-center gap-2">
                  <Input value={rename} onChange={(e) => setRename(e.target.value)} className="h-9 w-64" autoFocus />
                  <Button size="sm" disabled={busy || !rename.trim()} onClick={() => run(async () => { await updateGroup(fam.id, { name: rename.trim() }); setRename(null); }, 'Nama grup disimpan')}><Check className="h-4 w-4" /></Button>
                  <Button size="sm" variant="ghost" onClick={() => setRename(null)}><X className="h-4 w-4" /></Button>
                </div>
              ) : (
                <h3 className="flex items-center gap-2 text-lg font-bold text-app-ink">
                  {fam.name}
                  <button type="button" onClick={() => setRename(fam.name)} className="rounded-full p-1 text-app-muted hover:bg-app-soft" aria-label="Ganti nama"><Pencil className="h-3.5 w-3.5" /></button>
                </h3>
              )}
              <p className="text-xs text-app-muted">{fam.size} anggota · {fam.relations.length} hubungan tercatat</p>
            </div>
            {schemaReady && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-app-muted">Jenis grup</span>
                {GROUP_KINDS.map((k) => (
                  <Chip key={k.value} active={fam.kind === k.value} onClick={() => fam.kind !== k.value && run(() => updateGroup(fam.id, { kind: k.value }), `Jenis grup: ${k.label}`)}>{k.label}</Chip>
                ))}
              </div>
            )}
          </div>

          {fam.kind !== 'keluarga' && (
            <p className="mb-4 rounded-2xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Grup teman dan kolega tidak dibaca agent WA, jadi anggotanya tidak bisa saling mendaftarkan lewat WA.
            </p>
          )}

          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-app-muted">
            Dilihat dari
            {fam.members.map((m) => (
              <Chip key={m.memberId} active={head?.memberId === m.memberId} onClick={() => setHeadId(m.memberId)}>{m.short}</Chip>
            ))}
          </div>

          <div className="divide-y divide-app-border/70">
            {fam.members.map((m) => {
              const isHead = head?.memberId === m.memberId;
              const rel = relToHead(m);
              return (
                <div key={m.memberId} className="py-3">
                  <div className="flex items-center gap-3">
                    <Avatar member={m} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-app-ink">{m.name}</div>
                      <div className="text-xs text-app-muted">
                        {isHead ? 'Pusat silsilah' : rel ? `${relationLabel(rel)} dari ${head.short}` : `Hubungan dengan ${head?.short} belum diisi`}
                      </div>
                    </div>
                    {!isHead && (
                      <Button size="sm" variant={editing === m.memberId ? 'default' : 'outline'} onClick={() => { setEditing(editing === m.memberId ? null : m.memberId); setDraft(rel); }}>
                        <Pencil className="h-3.5 w-3.5" /><span className="ml-1 hidden sm:inline">Ubah</span>
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-500 hover:bg-red-50 hover:text-red-600"
                      disabled={busy}
                      onClick={() => {
                        // eslint-disable-next-line no-alert
                        if (window.confirm(`Keluarkan ${m.name} dari ${fam.name}? Hubungannya di grup ini ikut terhapus.`)) {
                          run(() => removeMember(m.memberId), `${m.short} dikeluarkan dari grup`);
                        }
                      }}
                      aria-label="Keluarkan dari grup"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <AnimatePresence>
                    {editing === m.memberId && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="mt-3 rounded-2xl bg-app-soft/60 p-3">
                          <div className="mb-2 text-xs text-app-ink">{m.short} adalah ... dari {head.short}</div>
                          <RelationChips value={draft} onChange={setDraft} schemaReady={schemaReady} />
                          <div className="mt-3 flex justify-end gap-2">
                            {rel && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(async () => { await setRelation(clinicId, fam.id, m.memberId, null, head.memberId, schemaReady); setEditing(null); }, 'Hubungan dihapus')}>Hapus hubungan</Button>}
                            <Button size="sm" variant="outline" onClick={() => { setEditing(null); setDraft(null); }}>Batalkan</Button>
                            <Button size="sm" disabled={busy || !draft || draft === rel} onClick={() => save(m)}>
                              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Simpan perubahan'}
                            </Button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
};

// ───────── Saran otomatis ─────────
const SOURCES = [
  { key: 'referral', label: 'Direferensi oleh', icon: Share2, hint: 'Masuk grup teman perujuknya' },
  { key: 'same_phone', label: 'Nomor WA sama', icon: Phone, hint: 'Satu nomor dipakai beberapa pasien' },
  { key: 'phone_owner', label: 'Pemilik nomor HP', icon: Users, hint: 'Hubungan dari data pemilik nomor' },
  { key: 'double', label: 'Di dua grup', icon: AlertTriangle, hint: 'Satu pasien tercatat di dua grup keluarga' },
];

const SuggestionRow = ({ s, onAccept, onDismiss, busy, schemaReady }) => {
  const [rel, setRel] = useState(s.relation);
  const [open, setOpen] = useState(false);
  return (
    <motion.div layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} className="rounded-2xl border border-app-border bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 text-sm text-app-ink">
          <span className="font-semibold">{s.patient_name}</span> masuk ke <span className="font-semibold">{s.group_name}</span>
          {s.group_id ? '' : ' (grup baru)'} sebagai <span className="font-semibold text-app-accent">{relationLabel(rel).toLowerCase()}</span> dari <span className="font-semibold">{s.other_name}</span>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button size="sm" variant="ghost" onClick={() => setOpen((v) => !v)}>Ganti hubungan</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => onDismiss(s)}>Abaikan</Button>
          <Button size="sm" disabled={busy} onClick={() => onAccept(s, rel)}>Masukkan</Button>
        </div>
      </div>
      {open && <div className="mt-3"><RelationChips value={rel} onChange={setRel} schemaReady={schemaReady} /></div>}
    </motion.div>
  );
};

const SaranTab = ({ families, suggestions, rules, clinicId, schemaReady, reload, onOpenFamily }) => {
  const { toast } = useToast();
  const [source, setSource] = useState('referral');
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(() => new Set());
  const [shown, setShown] = useState(20);
  const [draftRules, setDraftRules] = useState(rules);
  useEffect(() => { setDraftRules(rules); }, [rules]);

  const doubles = useMemo(() => {
    const by = new Map();
    for (const f of families) for (const m of f.members) {
      if (!by.has(m.patientId)) by.set(m.patientId, { name: m.name, groups: [] });
      by.get(m.patientId).groups.push(f);
    }
    return [...by.values()].filter((x) => x.groups.length > 1);
  }, [families]);

  const rows = (suggestions || []).filter((s) => !hidden.has(`${s.source}:${s.patient_id}:${s.other_patient_id}`));
  const counts = Object.fromEntries(SOURCES.map((x) => [x.key, x.key === 'double' ? doubles.length : rows.filter((s) => s.source === x.key).length]));
  const current = rows.filter((s) => s.source === source);
  const keyOf = (s) => `${s.source}:${s.patient_id}:${s.other_patient_id}`;

  const accept = async (s, rel) => {
    setBusy(true);
    try {
      await linkPatients(clinicId, { a: s.patient_id, rel, b: s.other_patient_id, groupId: s.group_id, newGroupName: s.group_name, kind: s.kind });
      setHidden((h) => new Set(h).add(keyOf(s)));
      toast({ title: `${s.patient_name} masuk ke ${s.group_name}` });
      await reload({ keepSuggestions: true });
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal memasukkan', description: e.message });
    } finally { setBusy(false); }
  };
  const dismiss = async (s) => {
    setBusy(true);
    try {
      await dismissSuggestion(clinicId, s);
      setHidden((h) => new Set(h).add(keyOf(s)));
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal', description: e.message });
    } finally { setBusy(false); }
  };
  const saveRules = async () => {
    setBusy(true);
    try { await saveAutoRules(clinicId, draftRules); toast({ title: 'Aturan otomatis disimpan' }); await reload({ keepSuggestions: true }); } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal menyimpan aturan', description: e.message });
    } finally { setBusy(false); }
  };

  if (suggestions === null) {
    return <Card><p className="text-sm text-app-muted">Saran otomatis muncul setelah perubahan database untuk menu ini dijalankan.</p></Card>;
  }

  const RULES = [
    { key: 'referral_as_friend', label: 'Pasien yang direferensi masuk grup teman perujuknya' },
    { key: 'same_phone', label: 'Pasien baru dengan nomor WA yang sama masuk grup keluarga pemilik nomor' },
    { key: 'phone_owner', label: 'Isi hubungannya dari data pemilik nomor HP' },
  ];
  const rulesChanged = rules && RULES.some((r) => Boolean(rules[r.key]) !== Boolean(draftRules?.[r.key]));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SOURCES.map((x, i) => (
          <motion.button
            type="button"
            key={x.key}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            whileHover={{ y: -2 }}
            onClick={() => { setSource(x.key); setShown(20); }}
            className={cn('min-w-0 rounded-[18px] border p-3 text-left transition-colors sm:p-4',
              source === x.key ? 'border-app-accent bg-app-accent text-white shadow-lg shadow-app-accent/25' : 'border-app-border bg-white hover:bg-app-soft/60')}
          >
            <x.icon className={cn('mb-2 h-5 w-5', source === x.key ? 'text-white' : 'text-app-accent')} />
            <div className="text-xl font-extrabold sm:text-2xl">{num(counts[x.key])}</div>
            <div className="text-xs font-semibold">{x.label}</div>
            <div className={cn('text-[11px]', source === x.key ? 'text-white/80' : 'text-app-muted')}>{x.hint}</div>
          </motion.button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr,340px] [&>*]:min-w-0">
        <div className="space-y-3">
          {source === 'double' ? (
            doubles.length === 0 ? <Card><p className="text-sm text-app-muted">Tidak ada pasien yang tercatat di dua grup.</p></Card> : doubles.map((d) => (
              <Card key={d.name} className="p-4">
                <div className="text-sm text-app-ink"><span className="font-semibold">{d.name}</span> tercatat di {d.groups.length} grup. Pilih grup untuk dirapikan:</div>
                <div className="mt-2 flex flex-wrap gap-1.5">{d.groups.map((g) => <Chip key={g.id} onClick={() => onOpenFamily(g.id)}>{g.name}</Chip>)}</div>
              </Card>
            ))
          ) : current.length === 0 ? (
            <Card><p className="text-sm text-app-muted">Tidak ada saran dari sumber ini.</p></Card>
          ) : (
            <>
              <AnimatePresence initial={false}>
                {current.slice(0, shown).map((s) => (
                  <SuggestionRow key={keyOf(s)} s={s} busy={busy} schemaReady={schemaReady} onAccept={accept} onDismiss={dismiss} />
                ))}
              </AnimatePresence>
              {current.length > shown && (
                <Button variant="outline" className="w-full" onClick={() => setShown((n) => n + 20)}>Tampilkan {Math.min(20, current.length - shown)} lagi dari {current.length - shown}</Button>
              )}
            </>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <CardTitle hint="Berjalan saat pasien dibuat atau datanya diubah, termasuk pasien yang didaftarkan agent WA">Otomatis dari data pasien dan WA</CardTitle>
            <div className="space-y-4">
              {RULES.map((r) => (
                <label key={r.key} className="flex items-start justify-between gap-3 text-sm text-app-ink">
                  <span>{r.label}</span>
                  <Switch checked={Boolean(draftRules?.[r.key])} onCheckedChange={(v) => setDraftRules((d) => ({ ...d, [r.key]: v }))} disabled={!rules} />
                </label>
              ))}
            </div>
            {rulesChanged && (
              <div className="mt-4 flex justify-end gap-2">
                <Button size="sm" variant="outline" onClick={() => setDraftRules(rules)}>Batalkan</Button>
                <Button size="sm" disabled={busy} onClick={saveRules}>Simpan aturan</Button>
              </div>
            )}
          </Card>
          <Card className="bg-gradient-to-br from-app-soft to-white">
            <CardTitle>Cara kerjanya</CardTitle>
            <ol className="space-y-3 text-xs text-app-ink">
              {[
                'Pasien baru masuk dari form admin atau dari chat WA.',
                'Sistem mencocokkan nomor WA, data direferensi oleh, dan pemilik nomor HP.',
                'Bila aturannya menyala, pasien langsung masuk grupnya. Bila tidak, muncul di sini sebagai saran.',
              ].map((t, i) => (
                <li key={t} className="flex gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-app-accent text-[10px] font-bold text-white">{i + 1}</span>
                  <span>{t}</span>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
};

// ───────── Tambah manual ─────────
const PatientPicker = ({ clinicId, value, onChange, exclude = [], placeholder = 'Cari nama atau no. RM' }) => {
  const [q, setQ] = useState('');
  const [res, setRes] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (value || q.trim().length < 2) { setRes([]); return undefined; }
    let cancel = false;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const rows = await searchPatients(clinicId, q);
        if (!cancel) setRes(rows.filter((p) => !exclude.includes(p.id)));
      } catch { if (!cancel) setRes([]); } finally { if (!cancel) setLoading(false); }
    }, 250);
    return () => { cancel = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, value, clinicId, exclude.join(',')]);

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-xl border border-app-accent/40 bg-app-soft px-3 py-2 text-sm">
        <span className="font-semibold text-app-ink">{value.full_name}{value.medical_record_number ? <span className="ml-2 text-xs font-normal text-app-muted">{value.medical_record_number}</span> : null}</span>
        <button type="button" onClick={() => { onChange(null); setQ(''); }} className="text-app-muted hover:text-app-ink" aria-label="Ganti pasien"><X className="h-4 w-4" /></button>
      </div>
    );
  }
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-muted" />
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} className="pl-9" />
      {loading && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-app-muted" />}
      {res.length > 0 && (
        <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-app-border bg-white shadow-lg">
          {res.map((p) => (
            <button type="button" key={p.id} onClick={() => onChange(p)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-app-soft">
              <span className="text-app-ink">{p.full_name}</span>
              <span className="text-xs text-app-muted">{p.medical_record_number}{p.status && p.status !== 'aktif' ? ' · nonaktif' : ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

const ManualTab = ({ families, clinicId, schemaReady, reload, onSaved }) => {
  const { toast } = useToast();
  const [mode, setMode] = useState('anggota');
  const [groupQuery, setGroupQuery] = useState('');
  const [groupId, setGroupId] = useState(null);
  const [patient, setPatient] = useState(null);
  const [withMember, setWithMember] = useState(null);
  const [rel, setRel] = useState(null);
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState('keluarga');
  const [first, setFirst] = useState(null);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState([]);

  const fam = families.find((f) => f.id === groupId);
  const groupMatches = useMemo(() => {
    const q = groupQuery.trim().toLowerCase();
    if (!q || fam) return [];
    return families.filter((f) => f.name.toLowerCase().includes(q) || f.members.some((m) => m.name.toLowerCase().includes(q))).slice(0, 6);
  }, [groupQuery, families, fam]);

  const reset = () => { setPatient(null); setWithMember(null); setRel(null); setFirst(null); setNewName(''); };

  const saveMember = async () => {
    setBusy(true);
    try {
      const memberId = await addMember(clinicId, fam.id, patient.id);
      if (withMember && rel) await setRelation(clinicId, fam.id, memberId, rel, withMember.memberId, schemaReady);
      const text = withMember && rel
        ? `${patient.full_name} masuk ${fam.name} sebagai ${relationLabel(rel).toLowerCase()} dari ${withMember.short}`
        : `${patient.full_name} masuk ${fam.name}`;
      setLog((l) => [text, ...l].slice(0, 6));
      toast({ title: 'Anggota ditambahkan' });
      reset();
      await reload();
      onSaved?.(fam.id);
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal menambah anggota', description: e.code === '23505' ? 'Pasien ini sudah ada di grup itu.' : e.message });
    } finally { setBusy(false); }
  };

  const saveGroup = async () => {
    setBusy(true);
    try {
      const id = await createGroup(clinicId, newName, newKind, schemaReady);
      if (first) await addMember(clinicId, id, first.id);
      setLog((l) => [`Grup ${newName.trim()} dibuat${first ? ` dengan ${first.full_name}` : ''}`, ...l].slice(0, 6));
      toast({ title: 'Grup dibuat' });
      reset();
      await reload();
      setMode('anggota'); setGroupId(id); setGroupQuery('');
    } catch (e) {
      toast({ variant: 'destructive', title: 'Gagal membuat grup', description: e.message });
    } finally { setBusy(false); }
  };

  return (
    <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1fr,320px] [&>*]:min-w-0">
      <Card>
        <div className="mb-5 flex flex-wrap gap-2">
          <Chip active={mode === 'anggota'} onClick={() => setMode('anggota')}>Tambah anggota</Chip>
          <Chip active={mode === 'grup'} onClick={() => setMode('grup')}>Buat keluarga baru</Chip>
        </div>

        {mode === 'anggota' ? (
          <div className="space-y-5">
            <div>
              <div className="mb-1.5 text-xs font-semibold text-app-muted">1. Grup</div>
              {fam ? (
                <div className="flex items-center justify-between rounded-xl border border-app-accent/40 bg-app-soft px-3 py-2 text-sm">
                  <span className="flex items-center gap-2 font-semibold text-app-ink">{fam.name} <KindBadge kind={fam.kind} /></span>
                  <button type="button" onClick={() => { setGroupId(null); setWithMember(null); }} className="text-app-muted hover:text-app-ink" aria-label="Ganti grup"><X className="h-4 w-4" /></button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-muted" />
                  <Input value={groupQuery} onChange={(e) => setGroupQuery(e.target.value)} placeholder="Cari grup atau nama anggotanya" className="pl-9" />
                  {groupMatches.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-app-border bg-white shadow-lg">
                      {groupMatches.map((f) => (
                        <button type="button" key={f.id} onClick={() => setGroupId(f.id)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-app-soft">
                          <span>{f.name}</span><span className="text-xs text-app-muted">{f.size} anggota</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <div>
              <div className="mb-1.5 text-xs font-semibold text-app-muted">2. Pasien yang ditambahkan</div>
              <PatientPicker clinicId={clinicId} value={patient} onChange={setPatient} exclude={fam ? fam.members.map((m) => m.patientId) : []} />
            </div>
            {fam && fam.members.length > 0 && (
              <div>
                <div className="mb-1.5 text-xs font-semibold text-app-muted">3. Hubungan dengan (boleh dilewati)</div>
                <div className="mb-3 flex flex-wrap gap-1.5">
                  {fam.members.map((m) => <Chip key={m.memberId} active={withMember?.memberId === m.memberId} onClick={() => setWithMember(withMember?.memberId === m.memberId ? null : m)}>{m.short}</Chip>)}
                </div>
                {withMember && (
                  <>
                    <div className="mb-1.5 text-xs font-semibold text-app-muted">Sebagai</div>
                    <RelationChips value={rel} onChange={setRel} schemaReady={schemaReady} />
                  </>
                )}
              </div>
            )}
            {fam && patient && (
              <div className="rounded-2xl bg-app-soft/70 px-4 py-3 text-sm text-app-ink">
                {patient.full_name} masuk ke <b>{fam.name}</b>
                {withMember && rel ? <> sebagai <b className="text-app-accent">{relationLabel(rel).toLowerCase()}</b> dari <b>{withMember.short}</b></> : null}.
              </div>
            )}
            <div className="flex justify-end">
              <Button disabled={busy || !fam || !patient || (withMember && !rel)} onClick={saveMember}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}<span className="ml-1">Simpan anggota</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div>
              <div className="mb-1.5 text-xs font-semibold text-app-muted">Nama grup</div>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Mis. Keluarga Ibu Sumayah" />
            </div>
            {schemaReady && (
              <div>
                <div className="mb-1.5 text-xs font-semibold text-app-muted">Jenis</div>
                <div className="flex flex-wrap gap-1.5">{GROUP_KINDS.map((k) => <Chip key={k.value} active={newKind === k.value} onClick={() => setNewKind(k.value)}>{k.label}</Chip>)}</div>
              </div>
            )}
            <div>
              <div className="mb-1.5 text-xs font-semibold text-app-muted">Anggota pertama (boleh dilewati)</div>
              <PatientPicker clinicId={clinicId} value={first} onChange={setFirst} />
            </div>
            <div className="flex justify-end">
              <Button disabled={busy || !newName.trim()} onClick={saveGroup}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}<span className="ml-1">Buat grup</span>
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card>
        <CardTitle hint="Selama halaman ini terbuka">Baru disimpan</CardTitle>
        {log.length === 0 ? <p className="text-sm text-app-muted">Belum ada.</p> : (
          <ul className="space-y-2">
            {log.map((t, i) => (
              <motion.li key={`${t}-${i}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className="flex gap-2 text-xs text-app-ink">
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />{t}
              </motion.li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};

const FamilyManage = (props) => {
  const [tab, setTab] = useState('silsilah');
  const [focusId, setFocusId] = useState(props.focusId || null);
  useEffect(() => { if (props.focusId) { setFocusId(props.focusId); setTab('silsilah'); } }, [props.focusId]);
  const open = (id) => { setFocusId(id); setTab('silsilah'); };
  return (
    <div className="space-y-5">
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]">
        {TABS.map((t) => (
          <button
            type="button"
            key={t.key}
            onClick={() => setTab(t.key)}
            className={cn('flex shrink-0 items-center gap-2 whitespace-nowrap rounded-2xl px-3 py-2 text-sm font-semibold transition-all sm:px-4',
              tab === t.key ? 'bg-app-ink text-white shadow-md' : 'bg-white text-app-ink ring-1 ring-app-border hover:bg-app-soft')}
          >
            <t.icon className="h-4 w-4" />{t.label}
            {t.key === 'saran' && props.suggestions?.length ? <span className="rounded-full bg-app-accent-bright px-1.5 text-[10px] text-white">{props.suggestions.length}</span> : null}
          </button>
        ))}
      </div>
      {tab === 'silsilah' && <SilsilahTab {...props} focusId={focusId} />}
      {tab === 'saran' && <SaranTab {...props} onOpenFamily={open} />}
      {tab === 'manual' && <ManualTab {...props} onSaved={setFocusId} />}
    </div>
  );
};

export default FamilyManage;
