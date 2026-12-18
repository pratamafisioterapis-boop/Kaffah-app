import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { LayoutDashboard, Network, Settings2, Loader2, RefreshCw, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import PageHero from '@/components/shared/PageHero';
import { cn } from '@/lib/utils';
import {
  buildFamilies, fetchAutoRules, fetchFamilyData, fetchMonthlyVisits, fetchSuggestions,
} from '@/lib/familyData';
import FamilyDashboard from '@/components/family/FamilyDashboard';
import FamilyTree from '@/components/family/FamilyTree';
import FamilyManage from '@/components/family/FamilyManage';

// Menu "Keluarga Pasien" (Clinic Management, owner dan admin Kaffah).
// Dasbor, pohon keluarga, dan pengelolaan grup (silsilah, saran otomatis, tambah manual).
// Tidak ada pesan yang dikirim ke pasien dari halaman ini.
// Tab Dasbor hanya untuk owner (permintaan owner, 16 Des 2026); admin melihat Pohon dan Kelola.

const TABS = [
  { key: 'dasbor', label: 'Dasbor', short: 'Dasbor', icon: LayoutDashboard, ownerOnly: true },
  { key: 'pohon', label: 'Pohon keluarga', short: 'Pohon', icon: Network },
  { key: 'kelola', label: 'Kelola', short: 'Kelola', icon: Settings2 },
];

const FamilyPatientsPage = () => {
  const { userDetails } = useAuth();
  const clinicId = userDetails?.clinic_id;
  const isOwner = ['owner', 'super_admin'].includes(userDetails?.role);
  const tabs = TABS.filter((t) => !t.ownerOnly || isOwner);
  const { toast } = useToast();
  const [tab, setTab] = useState(isOwner ? 'dasbor' : 'pohon');
  const [data, setData] = useState(null);
  const [monthly, setMonthly] = useState([]);
  const [suggestions, setSuggestions] = useState(undefined);
  const [rules, setRules] = useState(null);
  const [error, setError] = useState(null);
  const [treeId, setTreeId] = useState(null);
  const [manageFocus, setManageFocus] = useState(null);

  const load = useCallback(async () => {
    if (!clinicId) return;
    setError(null);
    try {
      const [fam, mon, sug, rl] = await Promise.all([
        fetchFamilyData(clinicId),
        isOwner ? fetchMonthlyVisits(clinicId) : Promise.resolve([]),
        fetchSuggestions(clinicId),
        fetchAutoRules(clinicId),
      ]);
      setData(fam);
      setMonthly(mon);
      setSuggestions(sug);
      setRules(rl);
    } catch (e) {
      setError(e.message || 'Gagal memuat data keluarga');
      toast({ variant: 'destructive', title: 'Gagal memuat', description: e.message });
    }
  }, [clinicId, isOwner, toast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!isOwner && tab === 'dasbor') setTab('pohon'); }, [isOwner, tab]);

  const families = useMemo(() => (data ? buildFamilies(data.groups, data.stats) : []), [data]);

  const openTree = (id) => { setTreeId(id); setTab('pohon'); };

  return (
    <div className="space-y-6">
      <PageHero
        image="/hero/clinara-patients-hero.webp"
        title="Keluarga"
        highlight="Pasien"
        description={<>Siapa saja yang terapi bersama keluarga, teman, atau koleganya di klinik, lengkap dengan silsilah dan riwayat kunjungannya.</>}
        wide
      />

      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="flex min-w-0 flex-1 rounded-2xl bg-white p-1 ring-1 ring-app-border sm:flex-none">
          {tabs.map((t) => (
            <button
              type="button"
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn('relative flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-[13px] font-semibold transition-colors sm:flex-none sm:gap-2 sm:px-4 sm:text-sm',
                tab === t.key ? 'text-white' : 'text-app-ink hover:text-app-accent')}
            >
              {tab === t.key && (
                <motion.span layoutId="famTab" className="absolute inset-0 rounded-xl bg-app-accent shadow-md shadow-app-accent/30" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />
              )}
              <t.icon className="relative h-4 w-4 shrink-0" />
              <span className="relative sm:hidden">{t.short}</span>
              <span className="relative hidden sm:inline">{t.label}</span>
            </button>
          ))}
        </div>
        <Button size="sm" variant="outline" className="shrink-0" onClick={() => load()} disabled={!data && !error} aria-label="Muat ulang">
          <RefreshCw className="h-4 w-4" /><span className="ml-1 hidden sm:inline">Muat ulang</span>
        </Button>
      </div>

      {data && !data.schemaReady && (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Perubahan database untuk menu ini belum dijalankan. Data dasar tetap tampil, tapi jenis grup, hubungan baru, saran otomatis, dan statistik kunjungan belum tersedia.
        </div>
      )}

      {!data && !error && (
        <div className="flex items-center justify-center gap-2 py-24 text-app-muted"><Loader2 className="h-5 w-5 animate-spin" />Memuat data keluarga</div>
      )}
      {error && !data && <p className="py-16 text-center text-sm text-red-600">{error}</p>}

      {data && (
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
          {tab === 'dasbor' && isOwner && <FamilyDashboard families={families} monthly={monthly} onOpenFamily={openTree} />}
          {tab === 'pohon' && <FamilyTree families={families} selectedId={treeId} onSelect={setTreeId} />}
          {tab === 'kelola' && (
            <FamilyManage
              families={families}
              suggestions={suggestions}
              rules={rules}
              clinicId={clinicId}
              schemaReady={data.schemaReady}
              reload={load}
              focusId={manageFocus}
            />
          )}
        </motion.div>
      )}
    </div>
  );
};

export default FamilyPatientsPage;
