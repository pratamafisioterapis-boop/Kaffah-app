import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Package, Stethoscope, CalendarDays, Wallet, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { GENERATION_STEP, relationLabel, relationOf } from '@/lib/familyRelations';
import {
  Avatar, Card, Chip, KindBadge, STATUS, StatusPill, agoLabel, dateLabel, num, rupiah, scrollIntoViewOnMobile,
} from './familyUi';

// Lebar kotak pohon, supaya pohon kecil diperkecil pas layar HP.
const useWidth = () => {
  const [el, setEl] = useState(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, width];
};

const NW = 150; // lebar kartu anggota
const NH = 96;
const GX = 56;
const GY = 92;

// Susun anggota per generasi dari hubungan yang tercatat.
export function layoutTree(fam) {
  const ids = fam.members.map((m) => m.memberId);
  const rels = fam.relations.filter((r) => ids.includes(r.from_member_id) && ids.includes(r.to_member_id));
  const adj = new Map(ids.map((id) => [id, []]));
  for (const r of rels) {
    adj.get(r.from_member_id).push(r);
    adj.get(r.to_member_id).push(r);
  }
  const gen = new Map();
  const degree = (id) => adj.get(id).length;
  const order = [...ids].sort((a, b) => degree(b) - degree(a));
  for (const start of order) {
    if (gen.has(start) || degree(start) === 0) continue;
    gen.set(start, 0);
    const q = [start];
    while (q.length) {
      const cur = q.shift();
      for (const r of adj.get(cur)) {
        const other = r.from_member_id === cur ? r.to_member_id : r.from_member_id;
        if (gen.has(other)) continue;
        // other adalah <rel> dari cur
        const rel = relationOf(r, other);
        gen.set(other, gen.get(cur) + (GENERATION_STEP[rel] || 0));
        q.push(other);
      }
    }
  }
  const linked = ids.filter((id) => gen.has(id));
  const loose = ids.filter((id) => !gen.has(id));
  const minG = linked.length ? Math.min(...linked.map((id) => gen.get(id))) : 0;

  const rows = new Map();
  for (const id of linked) {
    const g = gen.get(id) - minG;
    if (!rows.has(g)) rows.set(g, []);
    rows.get(g).push(id);
  }
  const levels = [...rows.keys()].sort((a, b) => a - b);
  const xIndex = new Map();
  for (const L of levels) {
    let row = rows.get(L);
    if (L > levels[0]) {
      const parentPos = (id) => {
        const ps = adj.get(id)
          .filter((r) => (GENERATION_STEP[relationOf(r, r.from_member_id === id ? r.to_member_id : r.from_member_id)] || 0) < 0)
          .map((r) => xIndex.get(r.from_member_id === id ? r.to_member_id : r.from_member_id))
          .filter((v) => v !== undefined);
        return ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 99;
      };
      row = [...row].sort((a, b) => parentPos(a) - parentPos(b));
    }
    // pasangan dan sesama generasi berdampingan
    const out = [];
    for (const id of row) {
      if (out.includes(id)) continue;
      out.push(id);
      for (const r of adj.get(id)) {
        const other = r.from_member_id === id ? r.to_member_id : r.from_member_id;
        if (row.includes(other) && !out.includes(other) && !GENERATION_STEP[relationOf(r, other)]) out.push(other);
      }
    }
    rows.set(L, out);
    out.forEach((id, k) => xIndex.set(id, k));
  }
  if (loose.length) rows.set((levels.at(-1) ?? -1) + 1, loose);

  const widest = Math.max(1, ...[...rows.values()].map((r) => r.length));
  const width = widest * NW + (widest - 1) * GX + 40;
  const pos = new Map();
  [...rows.keys()].sort((a, b) => a - b).forEach((L, li) => {
    const row = rows.get(L);
    const w = row.length * NW + (row.length - 1) * GX;
    const x0 = (width - w) / 2;
    row.forEach((id, k) => pos.set(id, { x: x0 + k * (NW + GX), y: 20 + li * (NH + GY) }));
  });
  const height = Math.max(...[...pos.values()].map((p) => p.y)) + NH + 24;

  const lines = rels.map((r) => {
    const a = pos.get(r.from_member_id);
    const b = pos.get(r.to_member_id);
    const step = GENERATION_STEP[r.relation] || 0;
    if (step !== 0 && a.y !== b.y) {
      const [top, bot] = a.y < b.y ? [a, b] : [b, a];
      const x1 = top.x + NW / 2; const y1 = top.y + NH;
      const x2 = bot.x + NW / 2; const y2 = bot.y;
      const my = y1 + (y2 - y1) / 2;
      const childIsFrom = a.y > b.y;
      const label = relationLabel(childIsFrom ? r.relation : relationOf(r, r.to_member_id));
      return { id: r.id, d: `M${x1},${y1} V${my} H${x2} V${y2}`, dashed: false, label, lx: x2 + 6, ly: my - 6 };
    }
    const [l, rr] = a.x <= b.x ? [a, b] : [b, a];
    const y = l.y + NH / 2;
    if (l.y === rr.y) {
      return {
        id: r.id, d: `M${l.x + NW},${y} H${rr.x}`, dashed: !['pasangan', 'saudara'].includes(r.relation),
        label: relationLabel(r.relation), lx: (l.x + NW + rr.x) / 2, ly: y - 8, center: true,
      };
    }
    return {
      id: r.id, d: `M${l.x + NW / 2},${l.y + NH} C${l.x + NW / 2},${rr.y} ${rr.x + NW / 2},${l.y + NH} ${rr.x + NW / 2},${rr.y}`,
      dashed: true, label: relationLabel(r.relation), lx: (l.x + rr.x + NW) / 2, ly: (l.y + rr.y + NH) / 2, center: true,
    };
  });

  return { pos, width, height, lines, loose };
}

const MemberDetail = ({ member, fam, onClose }) => {
  const rels = fam.relations
    .filter((r) => r.from_member_id === member.memberId || r.to_member_id === member.memberId)
    .map((r) => {
      const otherId = r.from_member_id === member.memberId ? r.to_member_id : r.from_member_id;
      const other = fam.members.find((m) => m.memberId === otherId);
      return other ? `${relationLabel(relationOf(r, member.memberId))} dari ${other.short}` : null;
    }).filter(Boolean);
  const Fact = ({ icon: Icon, label, value }) => (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 flex h-7 w-7 items-center justify-center rounded-xl bg-app-soft text-app-accent"><Icon className="h-3.5 w-3.5" /></span>
      <div><div className="text-[11px] text-app-muted">{label}</div><div className="text-sm font-semibold text-app-ink">{value}</div></div>
    </div>
  );
  return (
    <motion.div
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      className="rounded-[20px] border border-app-border bg-white p-4 shadow-lg sm:p-5"
    >
      <div className="mb-4 flex items-start gap-3">
        <Avatar member={member} size={48} />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-app-ink">{member.name}</div>
          <div className="text-xs text-app-muted">{[member.rm, member.age !== null ? `${member.age} th` : null].filter(Boolean).join(' · ')}</div>
          <div className="mt-1"><StatusPill status={member.status} /></div>
        </div>
        <button type="button" onClick={onClose} className="rounded-full p-1 text-app-muted hover:bg-app-soft" aria-label="Tutup"><X className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Fact icon={CalendarDays} label="Kunjungan" value={`${num(member.visits)} sesi`} />
        <Fact icon={CalendarDays} label="Terakhir datang" value={agoLabel(member.days)} />
        <Fact icon={Wallet} label="Pembayaran" value={rupiah(member.spend)} />
        <Fact icon={Stethoscope} label="Terapis tersering" value={member.therapist || 'belum ada'} />
      </div>
      <div className="mt-3">
        <Fact icon={Package} label="Paket aktif" value={member.pkg ? `${member.pkg.name}, sisa ${member.pkg.remaining ?? 0} dari ${member.pkg.total ?? 0}` : 'tidak ada'} />
      </div>
      <div className="mt-3 text-[11px] text-app-muted">Pertama datang {dateLabel(member.first)}</div>
      {rels.length > 0 && (
        <div className="mt-4 border-t border-app-border pt-3">
          <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-app-muted">Hubungan</div>
          <div className="flex flex-wrap gap-1.5">
            {rels.map((t) => <span key={t} className="rounded-full bg-app-soft px-2.5 py-1 text-[11px] font-medium text-app-accent">{t}</span>)}
          </div>
        </div>
      )}
    </motion.div>
  );
};

const FamilyTree = ({ families, selectedId, onSelect }) => {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('semua');
  const [onlyLinked, setOnlyLinked] = useState(false);
  const [picked, setPicked] = useState(null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return families
      .filter((f) => kind === 'semua' || f.kind === kind)
      .filter((f) => !onlyLinked || f.relations.length > 0)
      .filter((f) => !q || f.name.toLowerCase().includes(q) || f.members.some((m) => m.name.toLowerCase().includes(q)))
      .sort((a, b) => (b.relations.length > 0) - (a.relations.length > 0) || b.visits - a.visits);
  }, [families, query, kind, onlyLinked]);

  const fam = families.find((f) => f.id === selectedId) || list[0];
  useEffect(() => { setPicked(null); }, [fam?.id]);
  const tree = useMemo(() => (fam ? layoutTree(fam) : null), [fam]);
  const member = fam?.members.find((m) => m.memberId === picked);
  const heroRef = useRef(null);
  const detailRef = useRef(null);
  const [boxRef, boxWidth] = useWidth();
  const scale = tree && boxWidth ? Math.min(1, Math.max(0.7, boxWidth / tree.width)) : 1;
  const scrolls = tree && boxWidth && tree.width * scale > boxWidth + 1;
  const choose = (id) => { onSelect(id); scrollIntoViewOnMobile(heroRef.current); };
  const pick = (id) => { setPicked(id); scrollIntoViewOnMobile(detailRef.current); };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[300px,1fr] [&>*]:min-w-0">
      <Card className="p-4">
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-muted" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Cari keluarga atau pasien" className="pl-9" />
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          {['semua', 'keluarga', 'teman', 'kolega'].map((k) => (
            <Chip key={k} active={kind === k} onClick={() => setKind(k)}>{k === 'semua' ? 'Semua' : k[0].toUpperCase() + k.slice(1)}</Chip>
          ))}
          <Chip active={onlyLinked} onClick={() => setOnlyLinked((v) => !v)}>Ada silsilah</Chip>
        </div>
        <div className="max-h-[300px] space-y-1 overflow-y-auto pr-1 lg:max-h-[560px]">
          {list.map((f) => (
            <button
              type="button"
              key={f.id}
              onClick={() => choose(f.id)}
              className={cn(
                'flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-all hover:translate-x-0.5',
                fam?.id === f.id ? 'bg-app-accent text-white shadow-md shadow-app-accent/25' : 'hover:bg-app-soft',
              )}
            >
              <span className={cn('h-2 w-2 shrink-0 rounded-full', STATUS[f.status].dot)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{f.name}</span>
                <span className={cn('text-[11px]', fam?.id === f.id ? 'text-white/80' : 'text-app-muted')}>
                  {f.size} anggota · {num(f.visits)} sesi{f.relations.length ? '' : ' · silsilah belum diisi'}
                </span>
              </span>
            </button>
          ))}
          {list.length === 0 && <p className="px-2 py-6 text-center text-sm text-app-muted">Tidak ada yang cocok.</p>}
        </div>
      </Card>

      {fam && tree && (
        <div ref={heroRef} className="min-w-0 scroll-mt-4 space-y-4">
          <Card className="relative overflow-hidden bg-gradient-to-br from-app-ink via-app-accent to-app-accent-bright p-5 text-white sm:p-6">
            <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
            <div className="relative flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2"><KindBadge kind={fam.kind} /></div>
                <h2 className="break-words text-xl font-extrabold tracking-tight sm:text-2xl">{fam.name}</h2>
                <p className="text-sm text-white/80">{fam.size} anggota, {fam.active} masih terapi, terakhir datang {dateLabel(fam.last)}</p>
              </div>
              <div className="flex gap-6">
                <div><div className="text-xl font-extrabold sm:text-2xl">{num(fam.visits)}</div><div className="text-[11px] text-white/75">sesi</div></div>
                <div><div className="text-xl font-extrabold sm:text-2xl">{rupiah(fam.spend)}</div><div className="text-[11px] text-white/75">pembayaran</div></div>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr,300px] [&>*]:min-w-0">
            <Card className="p-2 sm:p-3">
              <div ref={boxRef} className="overflow-x-auto">
              <div className="relative mx-auto" style={{ width: tree.width * scale, height: tree.height * scale }}>
              <div className="absolute left-0 top-0 origin-top-left" style={{ width: tree.width, height: tree.height, transform: scale < 1 ? `scale(${scale})` : undefined }}>
                <svg className="absolute inset-0" width={tree.width} height={tree.height}>
                  {tree.lines.map((l, i) => (
                    <motion.path
                      key={l.id}
                      d={l.d}
                      fill="none"
                      stroke="rgb(var(--app-accent-rgb))"
                      strokeOpacity={l.dashed ? 0.45 : 0.7}
                      strokeWidth={2}
                      strokeDasharray={l.dashed ? '5 5' : undefined}
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.9, delay: 0.25 + i * 0.08 }}
                    />
                  ))}
                </svg>
                {tree.lines.map((l) => (
                  <span
                    key={`lb-${l.id}`}
                    className="absolute whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-app-accent shadow-sm ring-1 ring-app-border"
                    style={{ left: l.lx, top: l.ly, transform: l.center ? 'translate(-50%, -50%)' : 'translateY(-50%)' }}
                  >
                    {l.label}
                  </span>
                ))}
                {fam.members.map((m, i) => {
                  const p = tree.pos.get(m.memberId);
                  if (!p) return null;
                  return (
                    <motion.button
                      type="button"
                      key={m.memberId}
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 20, delay: i * 0.06 }}
                      whileHover={{ y: -3 }}
                      onClick={() => pick(m.memberId)}
                      className={cn(
                        'absolute flex flex-col items-center rounded-2xl border bg-white px-2 py-2.5 text-center shadow-sm transition-shadow hover:shadow-lg',
                        picked === m.memberId ? 'border-app-accent ring-2 ring-app-accent/30' : 'border-app-border',
                        tree.loose.includes(m.memberId) && 'border-dashed',
                      )}
                      style={{ left: p.x, top: p.y, width: NW, height: NH }}
                    >
                      <Avatar member={m} size={34} />
                      <span className="mt-1.5 w-full truncate text-xs font-bold text-app-ink">{m.short}</span>
                      <span className="text-[10px] text-app-muted">{num(m.visits)} sesi · {m.age !== null ? `${m.age} th` : 'usia ?'}</span>
                    </motion.button>
                  );
                })}
              </div>
              </div>
              </div>
              {scrolls && <p className="mt-2 px-2 text-[11px] text-app-muted lg:hidden">Geser ke samping untuk melihat semua anggota.</p>}
              {tree.loose.length > 0 && (
                <p className="mt-2 px-2 text-[11px] text-app-muted">Kartu bergaris putus belum punya hubungan. Isi di tab Kelola.</p>
              )}
            </Card>
            <div ref={detailRef} className="scroll-mt-4">
            <AnimatePresence mode="wait">
              {member ? (
                <MemberDetail key={member.memberId} member={member} fam={fam} onClose={() => setPicked(null)} />
              ) : (
                <motion.div key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-[20px] border border-dashed border-app-border p-5 text-sm text-app-muted">
                  Ketuk salah satu anggota untuk melihat kunjungan, paket, dan terapisnya.
                </motion.div>
              )}
            </AnimatePresence>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FamilyTree;
