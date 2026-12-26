import React, { useEffect, useState } from 'react';
import { Routes, Route, useLocation, useParams } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import DashboardLayout from '@/components/DashboardLayout';
const TherapistPatients = React.lazy(lazyRetry(() => import('@/components/therapist/TherapistPatients'), 'TherapistPatients'));
const TherapistPatientHistory = React.lazy(lazyRetry(() => import('@/components/therapist/TherapistPatientHistory'), 'TherapistPatientHistory'));
const TherapistMedicalRecords = React.lazy(lazyRetry(() => import('@/components/therapist/TherapistMedicalRecords'), 'TherapistMedicalRecords'));
const MedicalRecordsManagement = React.lazy(lazyRetry(() => import('@/components/admin/MedicalRecordsManagement'), 'MedicalRecordsManagement'));
import { useMedicalRecordsFilledBy } from '@/hooks/useMedicalRecordsFilledBy';
import { useTherapistSoapTemplateEdit } from '@/hooks/useTherapistSoapTemplateEdit';
const SubjectiveTemplateManager = React.lazy(lazyRetry(() => import('@/components/owner/SubjectiveTemplateManager'), 'SubjectiveTemplateManager'));
const TherapistLeaveRequests = React.lazy(lazyRetry(() => import('@/components/therapist/TherapistLeaveRequests'), 'TherapistLeaveRequests'));
import { useTherapistLeaveRequestEnabled } from '@/hooks/useTherapistLeaveRequests';
const MedicalRecordForm = React.lazy(lazyRetry(() => import('@/components/therapist/MedicalRecordForm'), 'MedicalRecordForm'));
const TherapistAppointmentScheduler = React.lazy(lazyRetry(() => import('@/components/therapist/TherapistAppointmentScheduler'), 'TherapistAppointmentScheduler'));
const TherapistBookingCalendar = React.lazy(lazyRetry(() => import('@/components/therapist/TherapistBookingCalendar'), 'TherapistBookingCalendar'));
import TherapistDashboardWidget from '@/components/therapist/TherapistDashboardWidget';
const TherapistRemuneration = React.lazy(lazyRetry(() => import('@/components/therapist/TherapistRemuneration'), 'TherapistRemuneration'));
const PatientPortalInbox = React.lazy(lazyRetry(() => import('@/components/shared/PatientPortalInbox'), 'PatientPortalInbox'));
const ExerciseReview = React.lazy(lazyRetry(() => import('@/components/therapist/ExerciseReview'), 'ExerciseReview'));
const ExerciseIllustrations = React.lazy(lazyRetry(() => import('@/components/therapist/ExerciseIllustrations'), 'ExerciseIllustrations'));
const SimpleModeSwitch = React.lazy(lazyRetry(() => import('@/components/simple/SimpleModeSwitch'), 'SimpleModeSwitch'));
const SimpleSchedule = React.lazy(lazyRetry(() => import('@/components/simple/SimpleSchedule'), 'SimpleSchedule'));
const SimplePatientProfile = React.lazy(lazyRetry(() => import('@/components/simple/SimplePatientProfile'), 'SimplePatientProfile'));
const SimplePatients = React.lazy(lazyRetry(() => import('@/components/simple/SimplePatients'), 'SimplePatients'));
const MovementAnalysisPage = React.lazy(lazyRetry(() => import('@/components/therapist/movement/MovementAnalysisPage'), 'MovementAnalysisPage'));
const HomeProgramPage = React.lazy(lazyRetry(() => import('@/components/therapist/HomeProgramPage'), 'HomeProgramPage'));
const HomeProgramEditor = React.lazy(lazyRetry(() => import('@/components/therapist/HomeProgramEditor'), 'HomeProgramEditor'));
const PostopMonitor = React.lazy(lazyRetry(() => import('@/components/therapist/PostopMonitor'), 'PostopMonitor'));
const PostopSession = React.lazy(lazyRetry(() => import('@/components/therapist/PostopSession'), 'PostopSession'));
const Anatomy3DExplorer = React.lazy(lazyRetry(() => import('@/components/therapist/Anatomy3DExplorer'), 'Anatomy3DExplorer'));
const TherapistDocuments = React.lazy(lazyRetry(() => import('@/components/therapist/TherapistDocuments'), 'TherapistDocuments'));
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { supabase } from '@/lib/customSupabaseClient';
import { getPhysiotherapistByUserId } from '@/lib/api';
import { toast } from '@/components/ui/use-toast';
import { Settings } from 'lucide-react';
import { LayarMuat } from '@/gaya/merkuri/Merkuri';
import TherapistSettingsDrawer from '@/components/therapist/TherapistSettingsDrawer';
import { isReviewExempt } from '@/lib/exerciseReviewExempt';
import { lazyRetry } from '@/lib/lazyRetry';
import PageSkeleton from '@/components/shared/PageSkeleton';
import NewDecreeBanner from '@/components/shared/NewDecreeBanner';
import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';
import { useTherapistToday } from '@/hooks/useTherapistToday';
import { useSimpleMode } from '@/hooks/useSimpleMode';
import { Pulau } from '@/gaya/Pulau';
const ClinicDecreesViewer = React.lazy(lazyRetry(() => import('@/pages/shared/ClinicDecreesViewer'), 'ClinicDecreesViewer'));

// Pindah ke SOAP pasien lain (mis. lewat pulau sesi) selalu membuka form baru, supaya isian pasien sebelumnya tidak ikut.
const FormSoap = (props) => {
  const { patientId } = useParams(); const { search } = useLocation();
  return <MedicalRecordForm key={`${patientId}:${new URLSearchParams(search).get('dailyRecapId') || ''}`} {...props} />;
};

const TherapistDashboard = () => {
  const { user, signOut } = useAuth();
  const [therapistProfile, setTherapistProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState('profil');
  const { filledBy: medicalRecordsFilledBy } = useMedicalRecordsFilledBy();
  const therapistFillsMedicalRecords = medicalRecordsFilledBy === 'therapist';
  const { enabled: canRequestSoapTemplates } = useTherapistSoapTemplateEdit();
  const { enabled: canRequestLeave } = useTherapistLeaveRequestEnabled();
  const today = useTherapistToday(therapistProfile?.id);
  const { simple: simpleMode } = useSimpleMode();

  useEffect(() => {
    const requestedTab = new URLSearchParams(location.search).get('settings');
    if (!requestedTab) return;

    setSettingsTab(requestedTab);
    setSettingsOpen(true);

    if (requestedTab !== 'akun') return;

    // Balik dari link konfirmasi ganti email — cek apakah linknya gagal
    // (misalnya kadaluarsa), kalau tidak, tunggu event USER_UPDATED dari
    // supabase-js setelah token di URL selesai diproses.
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const hashErrorDescription = hashParams.get('error_description');

    if (hashErrorDescription) {
      toast({
        variant: 'destructive',
        title: 'Konfirmasi email gagal',
        description: decodeURIComponent(hashErrorDescription.replace(/\+/g, ' ')),
      });
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      return;
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'USER_UPDATED') {
        toast({ title: 'Email berhasil diubah' });
        // Kolom email di tabel physiotherapists cuma dipakai untuk tampilan
        // (mis. daftar terapis di panel owner) — sinkronkan supaya tidak basi
        // dibanding email login yang baru saja dikonfirmasi di auth.users.
        const newEmail = session?.user?.email;
        setTherapistProfile((prev) => {
          if (!prev || !newEmail || prev.email === newEmail) return prev;
          supabase.from('physiotherapists').update({ email: newEmail }).eq('id', prev.id).then(({ error }) => {
            if (error) console.error('Gagal sinkron email physiotherapists:', error);
          });
          return { ...prev, email: newEmail };
        });
      }
    });
    return () => subscription.unsubscribe();
  }, [location.search]);

  useEffect(() => {
    const fetchProfile = async () => {
      if (!user?.id) return;
      try {
        setLoading(true);
        const { data, error } = await getPhysiotherapistByUserId(user.id);
        
        if (error) {
          console.error("❌ [TherapistDashboard] Failed to fetch therapist profile:", error);
          toast({ variant: "destructive", title: "Profil terapis gagal dimuat" });
        } else {
          setTherapistProfile(data);
        }
      } catch (err) {
        console.error("❌ [TherapistDashboard] Unexpected error in dashboard data fetch:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
    // Pakai user.id, bukan objek user: tiap token login diperbarui (mis. HP dibuka lagi setelah layar
    // mati) objek user berganti, dan memuat ulang di sini membuat seluruh halaman jadi spinner lalu
    // menutup timer latihan / dialog yang sedang terbuka.
  }, [user?.id]);
  // Klinik sport medicine / pasca operasi: terapis satu-satunya role kerja, jadi menunya hanya
  // yang dipakai sehari-hari. Lihat docs/SPORTMEDICINE_ALUR.md.
  const simpleNavItems = [
    { label: 'Beranda', path: '/therapist', icon: 'Home' },
    { label: 'Pasien', path: '/therapist/patients', icon: 'Users' },
    { label: 'Jadwal', path: '/therapist/booking', icon: 'Calendar' },
    { label: 'Chat Pasien', path: '/therapist/clinara-pasien', icon: 'MessageSquare', requiresPortal: true },
    { label: 'Analisis Gerak', path: '/therapist/analisis-gerak', icon: 'Activity' },
    { label: 'Settings', path: '#settings', icon: 'Settings', onClick: () => setSettingsOpen(true) },
  ];

  const fullNavItems = [
    { label: 'Dashboard', path: '/therapist', icon: 'Home' },
    { label: 'Booking Calendar', path: '/therapist/booking', icon: 'Calendar' }, 
    { label: 'Pasien Pasca Operasi', path: '/therapist/pasca-operasi', icon: 'Bone', requiresPostop: true },
    { label: 'Riwayat Pasien', path: '/therapist/appointments', icon: 'ClipboardList' },
    { label: 'Evaluasi Pasien', path: '/therapist/records', icon: 'BriefcaseMedical' },
    { label: 'Home Program', path: '/therapist/home-program', icon: 'Dumbbell', requiresPortal: true },
    ...(therapistFillsMedicalRecords ? [{ label: 'Rekam Medis', path: '/therapist/medical-records', icon: 'FileText' }] : []),
    ...(canRequestSoapTemplates ? [{ label: 'Template SOAP', path: '/therapist/soap-templates', icon: 'FileText' }] : []),
    ...(canRequestLeave ? [{ label: 'Izin', path: '/therapist/leave', icon: 'Calendar' }] : []),
    { label: 'Anatomi 3D', path: '/therapist/anatomi-3d', icon: 'Bone' },
    { label: 'Analisis Gerak', path: '/therapist/analisis-gerak', icon: 'Activity' },
    { label: 'Remunerasi', path: '/therapist/remuneration', icon: 'Award' },
    { label: 'Dokumen', path: '/therapist/drive-upload', icon: 'UploadCloud' },
    ...(isReviewExempt(therapistProfile?.name) ? [] : [{ label: 'Review Video Latihan', path: '/therapist/review-latihan', icon: 'MonitorPlay', clinicOnly: KAFFAH_CLINIC_ID }]),
    { label: 'Ilustrasi Latihan', path: '/therapist/ilustrasi-latihan', icon: 'ImagePlus', clinicOnly: KAFFAH_CLINIC_ID },
    { label: 'Chat Pasien', path: '/therapist/clinara-pasien', icon: 'MessageSquare', requiresPortal: true },
    { label: 'SK Pimpinan', path: '/therapist/decrees', icon: 'FileText', clinicOnly: KAFFAH_CLINIC_ID },
    { label: 'Settings', path: '#settings', icon: 'Settings', onClick: () => setSettingsOpen(true) },
  ];
  const navItems = simpleMode ? simpleNavItems : fullNavItems;

  // Elemen biasa (bukan komponen yang didefinisikan di dalam render) supaya widget
  // tidak di-remount dan refetch setiap kali state halaman ini berubah.
  const dashboardHome = (
    <TherapistDashboardWidget initialProfile={therapistProfile} today={today} />
  );

  if (loading && !therapistProfile) return <LayarMuat />;

  if (!therapistProfile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-4 text-center bg-gray-50">
         <h2 className="text-2xl font-bold text-red-600">Profil Terapis Tidak Ditemukan</h2>
         <p className="text-slate-700 mt-2 text-lg">Akun Anda ({user?.email}) belum terhubung ke profil terapis.</p>
         <button onClick={signOut} className="mt-6 px-6 py-3 bg-red-500 text-white rounded-app-sm hover:bg-red-600 transition-colors shadow-md">Logout</button>
      </div>
    );
  }

  return (
    <>
      <Helmet>
        <title>Therapist Dashboard - Kaffah System Care</title>
        <meta name="description" content="Therapist dashboard" />
      </Helmet>
      <DashboardLayout navItems={navItems} role="therapist" userName={therapistProfile.name} topSlot={<Pulau today={today} therapistId={therapistProfile.id} />}>
        <NewDecreeBanner to="/therapist/decrees" />
        <React.Suspense fallback={<PageSkeleton />}>
        <Routes>
          {/* Grid Layout for Home */}
          <Route path="/" element={dashboardHome} />
          
          {/* Other Routes */}
          <Route path="/booking" element={<SimpleModeSwitch simple={<SimpleSchedule therapist={therapistProfile} />} full={<TherapistBookingCalendar therapist={therapistProfile} />} />} />
          <Route path="/schedule-appointment" element={<TherapistAppointmentScheduler therapist={therapistProfile} />} />
          <Route path="/analisis-gerak" element={<MovementAnalysisPage />} />
          <Route path="/pasca-operasi" element={<PostopMonitor therapist={therapistProfile} />} />
          <Route path="/sesi/:recapId" element={<PostopSession therapist={therapistProfile} />} />
          <Route path="/home-program" element={<HomeProgramPage therapist={therapistProfile} />} />
          <Route path="/home-program/:patientId" element={<HomeProgramEditor therapist={therapistProfile} />} />
          <Route path="/appointments" element={<TherapistPatientHistory therapist={therapistProfile} />} />
          <Route path="/records" element={<TherapistMedicalRecords therapist={therapistProfile} />} />
          <Route path="/records/new/:patientId" element={<FormSoap therapist={therapistProfile} />} />
          {therapistFillsMedicalRecords && <Route path="/medical-records" element={<MedicalRecordsManagement />} />}
          {canRequestLeave && <Route path="/leave" element={<TherapistLeaveRequests therapist={therapistProfile} />} />}
          {canRequestSoapTemplates && <Route path="/soap-templates" element={<SubjectiveTemplateManager requestMode requesterName={therapistProfile.name} therapistId={therapistProfile.id} />} />}
          <Route path="/patients" element={<SimpleModeSwitch simple={<SimplePatients />} full={<TherapistPatients therapist={therapistProfile} />} />} />
          <Route path="/patients/:patientId" element={<SimpleModeSwitch simple={<SimplePatientProfile therapist={therapistProfile} />} full={<TherapistPatients therapist={therapistProfile} />} />} />
          <Route path="/anatomi-3d" element={<Anatomy3DExplorer />} />
          <Route path="/remuneration" element={<TherapistRemuneration therapist={therapistProfile} />} />
          <Route path="/drive-upload" element={<TherapistDocuments therapist={therapistProfile} />} />
          {therapistProfile.clinic_id === KAFFAH_CLINIC_ID && !isReviewExempt(therapistProfile.name) && <Route path="/review-latihan" element={<ExerciseReview therapist={therapistProfile} />} />}
          {therapistProfile.clinic_id === KAFFAH_CLINIC_ID && <Route path="/ilustrasi-latihan" element={<ExerciseIllustrations therapist={therapistProfile} />} />}
          <Route path="/clinara-pasien" element={<PatientPortalInbox therapistId={therapistProfile.id} />} />
          <Route path="/decrees" element={<ClinicDecreesViewer />} />
        </Routes>
        </React.Suspense>
      </DashboardLayout>
    <TherapistSettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        therapist={therapistProfile}
        onTherapistUpdated={(updated) => setTherapistProfile(updated)}
        initialTab={settingsTab}
      />
    </>
  );
};

export default TherapistDashboard;