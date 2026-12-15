import React, { useState, useEffect, useCallback } from 'react';
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/components/ui/use-toast";
import { Users, Plus, X, Search, Trash2, Link2, Phone } from 'lucide-react';
import { supabase } from '@/lib/customSupabaseClient';

// Hubungan yang dipilih staf. 'anak' tidak disimpan sendiri: disimpan sebagai
// 'orang_tua' dengan arah dibalik (lihat saveRelation).
const RELATION_OPTIONS = [
    { value: 'pasangan', label: 'pasangan' },
    { value: 'orang_tua', label: 'orang tua' },
    { value: 'anak', label: 'anak' },
    { value: 'saudara', label: 'saudara' },
    { value: 'kerabat', label: 'kerabat' },
];

const relationText = (rel, fromName, toName) => {
    const label = {
        pasangan: 'pasangan dari',
        orang_tua: 'orang tua dari',
        saudara: 'saudara dari',
        kerabat: 'kerabat dari',
    }[rel.relation] || rel.relation;
    return `${fromName} adalah ${label} ${toName}`;
};

const SELECT_GROUPS = `
    id, name,
    family_members (
        id, patient_id,
        patients ( id, full_name, phone, medical_record_number )
    ),
    family_relations ( id, from_member_id, to_member_id, relation ),
    family_aliases ( id, speaker_member_id, target_member_id, alias )
`;

const FamilyManagerDialog = ({ patient, open, onClose }) => {
    const { toast } = useToast();
    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState(false);
    const [newGroupName, setNewGroupName] = useState('');

    const fail = (error) => toast({ variant: 'destructive', title: 'Gagal', description: error.message });

    const load = useCallback(async () => {
        if (!patient?.id) return;
        setLoading(true);
        try {
            const { data: mine, error: e1 } = await supabase
                .from('family_members')
                .select('group_id')
                .eq('patient_id', patient.id);
            if (e1) throw e1;
            const ids = [...new Set((mine || []).map(m => m.group_id))];
            if (!ids.length) { setGroups([]); return; }
            const { data, error: e2 } = await supabase
                .from('family_groups')
                .select(SELECT_GROUPS)
                .in('id', ids)
                .order('created_at', { ascending: true });
            if (e2) throw e2;
            setGroups(data || []);
        } catch (error) {
            fail(error);
        } finally {
            setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [patient?.id]);

    useEffect(() => {
        if (open) {
            setNewGroupName(patient?.full_name ? `Keluarga ${patient.full_name}` : '');
            load();
        }
    }, [open, load, patient?.full_name]);

    // Jalankan satu aksi tulis lalu muat ulang.
    const run = async (fn) => {
        setBusy(true);
        try {
            await fn();
            await load();
        } catch (error) {
            fail(error);
        } finally {
            setBusy(false);
        }
    };

    const createGroup = () => run(async () => {
        const name = newGroupName.trim();
        if (!name) throw new Error('Nama grup wajib diisi');
        const { data: g, error } = await supabase
            .from('family_groups')
            .insert({ clinic_id: patient.clinic_id, name })
            .select('id')
            .single();
        if (error) throw error;
        const { error: e2 } = await supabase
            .from('family_members')
            .insert({ clinic_id: patient.clinic_id, group_id: g.id, patient_id: patient.id });
        if (e2) throw e2;
    });

    const deleteGroup = (group) => {
        if (!window.confirm(`Hapus grup "${group.name}"? Data pasien tidak ikut terhapus.`)) return;
        run(async () => {
            const { error } = await supabase.from('family_groups').delete().eq('id', group.id);
            if (error) throw error;
        });
    };

    const addMember = (group, p) => run(async () => {
        const { error } = await supabase
            .from('family_members')
            .insert({ clinic_id: patient.clinic_id, group_id: group.id, patient_id: p.id });
        if (error) throw error;
    });

    const removeMember = (member, name) => {
        if (!window.confirm(`Keluarkan ${name} dari grup ini?`)) return;
        run(async () => {
            const { error } = await supabase.from('family_members').delete().eq('id', member.id);
            if (error) throw error;
        });
    };

    const saveRelation = (group, aId, relation, bId) => run(async () => {
        if (!aId || !bId || aId === bId) throw new Error('Pilih dua anggota yang berbeda');
        // "A adalah anak dari B" == "B adalah orang tua dari A"
        const swap = relation === 'anak';
        const { error } = await supabase.from('family_relations').insert({
            clinic_id: patient.clinic_id,
            group_id: group.id,
            from_member_id: swap ? bId : aId,
            to_member_id: swap ? aId : bId,
            relation: swap ? 'orang_tua' : relation,
        });
        if (error) throw error;
    });

    const removeRelation = (id) => run(async () => {
        const { error } = await supabase.from('family_relations').delete().eq('id', id);
        if (error) throw error;
    });

    const saveAlias = (group, targetId, alias, speakerId) => run(async () => {
        const word = alias.trim();
        if (!targetId || !word) throw new Error('Pilih anggota dan isi panggilannya');
        const { error } = await supabase.from('family_aliases').insert({
            clinic_id: patient.clinic_id,
            group_id: group.id,
            target_member_id: targetId,
            speaker_member_id: speakerId || null,
            alias: word,
        });
        if (error) {
            if (error.code === '23505') throw new Error('Panggilan itu sudah ada');
            throw error;
        }
    });

    const removeAlias = (id) => run(async () => {
        const { error } = await supabase.from('family_aliases').delete().eq('id', id);
        if (error) throw error;
    });

    return (
        <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
            <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Users className="w-5 h-5 text-indigo-600" />
                        Keluarga — {patient?.full_name}
                    </DialogTitle>
                    <DialogDescription>
                        Sesama anggota grup bisa saling mendaftarkan lewat WhatsApp. Isi hubungan
                        dan panggilan supaya agent paham siapa yang dimaksud ("Mama", "istri saya").
                    </DialogDescription>
                </DialogHeader>

                {loading ? (
                    <p className="text-sm text-slate-500 py-6 text-center">Memuat...</p>
                ) : (
                    <div className="space-y-6">
                        {groups.map(group => (
                            <GroupCard
                                key={group.id}
                                group={group}
                                currentPatientId={patient.id}
                                clinicId={patient.clinic_id}
                                busy={busy}
                                onDelete={() => deleteGroup(group)}
                                onAddMember={(p) => addMember(group, p)}
                                onRemoveMember={removeMember}
                                onSaveRelation={(a, r, b) => saveRelation(group, a, r, b)}
                                onRemoveRelation={removeRelation}
                                onSaveAlias={(t, w, s) => saveAlias(group, t, w, s)}
                                onRemoveAlias={removeAlias}
                            />
                        ))}

                        {groups.length === 0 && (
                            <div className="rounded-lg border border-dashed p-4 space-y-3">
                                <p className="text-sm text-slate-600">
                                    Pasien ini belum masuk grup keluarga mana pun.
                                </p>
                                <div className="flex gap-2">
                                    <Input
                                        value={newGroupName}
                                        onChange={e => setNewGroupName(e.target.value)}
                                        placeholder="Nama grup, mis. Keluarga Bu Ani"
                                    />
                                    <Button onClick={createGroup} disabled={busy}>
                                        <Plus className="w-4 h-4 mr-1" /> Buat Grup
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </DialogContent>
        </Dialog>
    );
};

const GroupCard = ({
    group, currentPatientId, clinicId, busy,
    onDelete, onAddMember, onRemoveMember,
    onSaveRelation, onRemoveRelation, onSaveAlias, onRemoveAlias,
}) => {
    const members = group.family_members || [];
    const relations = group.family_relations || [];
    const aliases = group.family_aliases || [];
    const nameOf = (memberId) => members.find(m => m.id === memberId)?.patients?.full_name || '?';

    const [rel, setRel] = useState({ a: '', relation: 'pasangan', b: '' });
    const [al, setAl] = useState({ target: '', word: '', speaker: 'all' });

    return (
        <section className="rounded-lg border p-4 space-y-5">
            <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-900">{group.name}</h3>
                <Button variant="ghost" size="sm" className="text-red-600" onClick={onDelete} disabled={busy}>
                    <Trash2 className="w-4 h-4 mr-1" /> Hapus grup
                </Button>
            </div>

            {/* Anggota */}
            <div className="space-y-2">
                <h4 className="text-xs uppercase tracking-wider text-slate-500">Anggota</h4>
                <ul className="divide-y rounded border">
                    {members.map(m => (
                        <li key={m.id} className="flex items-center justify-between px-3 py-2 text-sm">
                            <div>
                                <span className="font-medium">{m.patients?.full_name}</span>
                                {m.patient_id === currentPatientId && (
                                    <Badge variant="secondary" className="ml-2">pasien ini</Badge>
                                )}
                                <div className="text-xs text-slate-500 flex items-center gap-1">
                                    <Phone className="w-3 h-3" />
                                    {m.patients?.phone || 'Tanpa nomor — dikonfirmasi lewat pemesan'}
                                </div>
                            </div>
                            <Button
                                variant="ghost" size="icon" disabled={busy}
                                aria-label={`Keluarkan ${m.patients?.full_name}`}
                                onClick={() => onRemoveMember(m, m.patients?.full_name)}
                            >
                                <X className="w-4 h-4" />
                            </Button>
                        </li>
                    ))}
                </ul>
                <PatientPicker
                    clinicId={clinicId}
                    excludeIds={members.map(m => m.patient_id)}
                    disabled={busy}
                    onPick={onAddMember}
                />
            </div>

            {/* Hubungan */}
            <div className="space-y-2">
                <h4 className="text-xs uppercase tracking-wider text-slate-500">Hubungan</h4>
                {relations.length === 0 && (
                    <p className="text-sm text-slate-500">Belum ada hubungan diisi.</p>
                )}
                <ul className="space-y-1">
                    {relations.map(r => (
                        <li key={r.id} className="flex items-center justify-between text-sm">
                            <span>{relationText(r, nameOf(r.from_member_id), nameOf(r.to_member_id))}</span>
                            <Button
                                variant="ghost" size="icon" disabled={busy}
                                aria-label="Hapus hubungan"
                                onClick={() => onRemoveRelation(r.id)}
                            >
                                <X className="w-4 h-4" />
                            </Button>
                        </li>
                    ))}
                </ul>
                {members.length >= 2 && (
                    <div className="flex flex-wrap items-center gap-2">
                        <MemberSelect members={members} value={rel.a} onChange={v => setRel({ ...rel, a: v })} placeholder="Anggota" />
                        <span className="text-sm text-slate-500">adalah</span>
                        <Select value={rel.relation} onValueChange={v => setRel({ ...rel, relation: v })}>
                            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {RELATION_OPTIONS.map(o => (
                                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <span className="text-sm text-slate-500">dari</span>
                        <MemberSelect members={members} value={rel.b} onChange={v => setRel({ ...rel, b: v })} placeholder="Anggota" />
                        <Button
                            size="sm" disabled={busy || !rel.a || !rel.b}
                            onClick={() => { onSaveRelation(rel.a, rel.relation, rel.b); setRel({ ...rel, a: '', b: '' }); }}
                        >
                            <Link2 className="w-4 h-4 mr-1" /> Simpan
                        </Button>
                    </div>
                )}
            </div>

            {/* Panggilan */}
            <div className="space-y-2">
                <h4 className="text-xs uppercase tracking-wider text-slate-500">Panggilan</h4>
                <p className="text-xs text-slate-500">
                    Opsional. Panggilan umum berlaku untuk semua pembicara. Pilih pembicara bila
                    kata itu hanya dipakai orang tertentu (mis. "Mama" dari Pak Budi = Ibu Siti).
                </p>
                <ul className="flex flex-wrap gap-2">
                    {aliases.map(a => (
                        <li key={a.id}>
                            <Badge variant="outline" className="gap-1 pr-1">
                                “{a.alias}” → {nameOf(a.target_member_id)}
                                {a.speaker_member_id && <span className="text-slate-500"> (oleh {nameOf(a.speaker_member_id)})</span>}
                                <button
                                    type="button" disabled={busy}
                                    aria-label={`Hapus panggilan ${a.alias}`}
                                    className="ml-1 rounded hover:bg-slate-200"
                                    onClick={() => onRemoveAlias(a.id)}
                                >
                                    <X className="w-3 h-3" />
                                </button>
                            </Badge>
                        </li>
                    ))}
                </ul>
                <div className="flex flex-wrap items-center gap-2">
                    <Input
                        className="w-36" placeholder="Mama, Dik Rafi…"
                        value={al.word} onChange={e => setAl({ ...al, word: e.target.value })}
                    />
                    <span className="text-sm text-slate-500">=</span>
                    <MemberSelect members={members} value={al.target} onChange={v => setAl({ ...al, target: v })} placeholder="Siapa" />
                    <Select value={al.speaker} onValueChange={v => setAl({ ...al, speaker: v })}>
                        <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Dipakai semua orang</SelectItem>
                            {members.map(m => (
                                <SelectItem key={m.id} value={m.id}>Hanya oleh {m.patients?.full_name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                    <Button
                        size="sm" disabled={busy || !al.word.trim() || !al.target}
                        onClick={() => { onSaveAlias(al.target, al.word, al.speaker === 'all' ? null : al.speaker); setAl({ ...al, word: '' }); }}
                    >
                        <Plus className="w-4 h-4 mr-1" /> Tambah
                    </Button>
                </div>
            </div>
        </section>
    );
};

const MemberSelect = ({ members, value, onChange, placeholder }) => (
    <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-40"><SelectValue placeholder={placeholder} /></SelectTrigger>
        <SelectContent>
            {members.map(m => (
                <SelectItem key={m.id} value={m.id}>{m.patients?.full_name}</SelectItem>
            ))}
        </SelectContent>
    </Select>
);

// Cari pasien klinik (nama / No RM / No HP) lalu pilih untuk ditambahkan.
const PatientPicker = ({ clinicId, excludeIds, disabled, onPick }) => {
    const [term, setTerm] = useState('');
    const [results, setResults] = useState([]);
    const [searching, setSearching] = useState(false);
    // Kunci string supaya efek tidak terpicu ulang tiap render (array baru terus).
    const excludeKey = excludeIds.join(',');

    useEffect(() => {
        const q = term.trim();
        if (q.length < 2) { setResults([]); return undefined; }
        // Hindari karakter yang memecah sintaks filter PostgREST.
        const safe = q.replace(/[,()%*\\]/g, ' ');
        let cancelled = false;
        const t = setTimeout(async () => {
            setSearching(true);
            const { data } = await supabase
                .from('patients')
                .select('id, full_name, phone, medical_record_number')
                .eq('clinic_id', clinicId)
                .or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%,medical_record_number.ilike.%${safe}%`)
                .limit(8);
            if (!cancelled) {
                setResults((data || []).filter(p => !excludeKey.split(',').includes(p.id)));
                setSearching(false);
            }
        }, 300);
        return () => { cancelled = true; clearTimeout(t); };
    }, [term, clinicId, excludeKey]);

    return (
        <div className="space-y-2">
            <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input
                    className="pl-9" disabled={disabled}
                    placeholder="Cari pasien untuk ditambahkan (nama / No RM / No HP)"
                    value={term} onChange={e => setTerm(e.target.value)}
                />
            </div>
            {term.trim().length >= 2 && (
                <ul className="rounded border divide-y max-h-48 overflow-y-auto">
                    {searching && <li className="px-3 py-2 text-sm text-slate-500">Mencari...</li>}
                    {!searching && results.length === 0 && (
                        <li className="px-3 py-2 text-sm text-slate-500">Tidak ada pasien yang cocok.</li>
                    )}
                    {results.map(p => (
                        <li key={p.id}>
                            <button
                                type="button" disabled={disabled}
                                className="w-full text-left px-3 py-2 text-sm hover:bg-slate-50"
                                onClick={() => { onPick(p); setTerm(''); setResults([]); }}
                            >
                                <span className="font-medium">{p.full_name}</span>
                                <span className="text-xs text-slate-500 ml-2">
                                    {p.medical_record_number} · {p.phone || 'tanpa nomor'}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export default FamilyManagerDialog;
