import React, { useState, useMemo } from 'react';
import PageHero from '@/components/shared/PageHero';
import { Helmet } from 'react-helmet';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { MonitorPlay, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DateRangePicker from '@/components/ui/date-range-picker';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { usePresentationData } from '@/hooks/usePresentationData';
import PresentationFullscreen from '@/components/owner/presentation/PresentationFullscreen';
import CoverSlide from '@/components/owner/presentation/slides/CoverSlide';
import OperationalSlide from '@/components/owner/presentation/slides/OperationalSlide';
import FinanceSlide from '@/components/owner/presentation/slides/FinanceSlide';
import RevenueBreakdownSlide from '@/components/owner/presentation/slides/RevenueBreakdownSlide';
import AppointmentSlide from '@/components/owner/presentation/slides/AppointmentSlide';
import GrowthRetentionSlide from '@/components/owner/presentation/slides/GrowthRetentionSlide';
import StaffFinanceHealthSlide from '@/components/owner/presentation/slides/StaffFinanceHealthSlide';

const SLIDE_PREVIEWS = [
  { title: 'Cover', desc: 'Sesi, pendapatan, dan pertumbuhan.' },
  { title: 'Operational', desc: 'Sesi, pasien, paket, dan kapasitas.' },
  { title: 'Finance', desc: 'Pendapatan, pengeluaran, laba, dan BEP.' },
  { title: 'Revenue Detail', desc: 'Metode bayar, kategori, terapis, dan diagnosa.' },
  { title: 'Appointment', desc: 'Hari, jam ramai, dan no-show.' },
  { title: 'Growth & Retention', desc: 'Pertumbuhan, pasien baru, dan perpanjangan paket.' },
  { title: 'Staff & Financial Health', desc: 'Kehadiran, SOAP, piutang, dan ranking terapis.' },
];

const OwnerPresentationPage = () => {
  const { clinicName } = useAuth();
  const [dateRange, setDateRange] = useState(() => {
    const now = new Date();
    return {
      startDate: format(startOfMonth(now), 'yyyy-MM-dd'),
      endDate: format(endOfMonth(now), 'yyyy-MM-dd'),
    };
  });
  const [isPresenting, setIsPresenting] = useState(false);
  const { data, loading, error, refetch } = usePresentationData(dateRange);

  const slides = useMemo(() => {
    if (!data) return [];
    return [
      <CoverSlide key="cover" clinicName={clinicName} data={data} dateRange={dateRange} />,
      <OperationalSlide key="operational" data={data} dateRange={dateRange} />,
      <FinanceSlide key="finance" data={data} dateRange={dateRange} />,
      <RevenueBreakdownSlide key="revenue-breakdown" data={data} dateRange={dateRange} />,
      <AppointmentSlide key="appointment" data={data} dateRange={dateRange} />,
      <GrowthRetentionSlide key="growth" data={data} dateRange={dateRange} />,
      <StaffFinanceHealthSlide key="staff" data={data} dateRange={dateRange} />,
    ];
  }, [data, clinicName, dateRange]);

  return (
    <>
      <Helmet>
        <title>Presentasi Direksi - Kaffah System Care</title>
        <meta name="description" content="Slideshow presentasi kinerja klinik untuk jajaran direksi" />
      </Helmet>

      <div className="space-y-5 animate-in fade-in duration-200 ease-out pb-24 md:pb-12">
        <PageHero image="/hero/clinara-owner-hero.webp" title="Presentasi" highlight="Direksi" />

        <div className="flex flex-wrap items-center gap-2">
          <DateRangePicker className="flex-1 sm:flex-none" value={dateRange} onChange={setDateRange} />
          <Button variant="outline" size="icon" aria-label="Muat ulang" className="shrink-0" onClick={refetch} title="Muat ulang data">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <Button
            className="w-full sm:w-auto"
            disabled={loading || !!error || !data}
            onClick={() => setIsPresenting(true)}
          >
            {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <MonitorPlay className="h-4 w-4 mr-2" />}
            Mulai Presentasi
          </Button>
        </div>

        {error && (
          <div className="rounded-app border border-red-200 bg-red-50 text-red-600 p-4 text-sm">
            Gagal memuat presentasi. Muat ulang.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SLIDE_PREVIEWS.map((slide, idx) => (
            <div key={slide.title} className="rounded-app-lg border border-slate-100 shadow-sm p-5 bg-white">
              <p className="text-xs font-bold text-amber-600 uppercase tracking-wider mb-1">Slide {idx + 1}</p>
              <p className="text-base font-bold text-slate-800 mb-1">{slide.title}</p>
              <p className="text-sm text-slate-500">{slide.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {isPresenting && slides.length > 0 && (
        <PresentationFullscreen slides={slides} onClose={() => setIsPresenting(false)} />
      )}
    </>
  );
};

export default OwnerPresentationPage;
