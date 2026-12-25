import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { LogOut, FileSpreadsheet, Wallet, Menu, X } from 'lucide-react';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/konversi-dokter/jasa-bulanan', label: 'Jasa fisioterapi', icon: Wallet },
  { to: '/konversi-dokter/pdf', label: 'Konversi PDF', icon: FileSpreadsheet },
];

// Kerangka sama dengan dashboard klinik (sidebar putih, foto di kepala, warna
// tema app-*), tanpa bagian yang butuh data klinik.
const Sidebar = ({ akun, onKeluar, onPilih }) => (
  <div className="flex h-full flex-col border-r border-app-border bg-white text-app-ink">
    <div className="relative overflow-hidden border-b border-app-border">
      <img src="/sidebar-header-bg.jpg" alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-white/70" />
      <div className="relative flex items-center gap-3 px-5 py-8">
        <div className="flex h-14 w-14 items-center justify-center rounded-app border border-app-border bg-white text-app-accent">
          <Wallet className="h-7 w-7" />
        </div>
        <div className="min-w-0">
          <p className="text-lg font-bold leading-tight tracking-tight">Insentif Jasa</p>
          <p className="mt-0.5 text-sm text-app-muted">Dokter dan terapis</p>
        </div>
      </div>
    </div>
    <nav className="flex-1 space-y-1 overflow-y-auto px-4 py-6">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to} to={to} onClick={onPilih}
          className={({ isActive }) => cn(
            'flex items-center gap-3 rounded-app px-3 py-2.5 text-sm font-medium transition-colors',
            isActive ? 'bg-app-accent text-white shadow-sm' : 'text-app-muted hover:bg-[#F5F9FC] hover:text-app-accent'
          )}
        >
          <Icon className="h-5 w-5" />{label}
        </NavLink>
      ))}
    </nav>
    <div className="border-t border-app-border bg-[#F5F9FC] p-4">
      <p className="mb-2 break-words rounded-app border border-app-border bg-white p-3 text-sm font-semibold">{akun}</p>
      <button type="button" onClick={onKeluar} className="flex h-10 w-full items-center gap-3 rounded-app px-3 text-sm font-medium text-[#D5393D] hover:bg-[#F16063]/10">
        <LogOut className="h-4 w-4" />Keluar Aplikasi
      </button>
    </div>
  </div>
);

const KonversiDokterLayout = ({ children }) => {
  const navigate = useNavigate();
  const { signOut, userDetails, user } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const akun = userDetails?.full_name || user?.email || '';
  const keluar = async () => { await signOut(); navigate('/login'); };

  return (
    <div className="flex min-h-screen bg-[#F5F9FC]" style={{ fontFamily: 'var(--app-font, inherit)' }}>
      <aside className="fixed z-30 hidden h-full w-[260px] lg:block"><Sidebar akun={akun} onKeluar={keluar} /></aside>

      <div className="fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between border-b border-app-border bg-white px-4 lg:hidden">
        <p className="font-bold text-app-ink">Insentif Jasa</p>
        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Buka menu" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-app text-app-ink hover:bg-app-soft">
          <Menu className="h-5 w-5" />
        </button>
      </div>
      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setMenuOpen(false)} />
          <div className="relative h-full w-[280px] max-w-[85vw] shadow-2xl">
            <Sidebar akun={akun} onKeluar={keluar} onPilih={() => setMenuOpen(false)} />
            <button type="button" onClick={() => setMenuOpen(false)} aria-label="Tutup menu" className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-app text-app-ink">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 pb-12 pt-[72px] sm:px-8 lg:ml-[260px] lg:pt-8">
        <div className="mx-auto max-w-[1200px]">{children}</div>
      </main>
    </div>
  );
};

export default KonversiDokterLayout;
