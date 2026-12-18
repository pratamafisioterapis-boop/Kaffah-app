// Canonical sidebar menu lists for the owner and admin dashboards. Several
// pages are routed standalone (outside the main OwnerDashboard/AdminDashboard
// route tree) and render their own DashboardLayout with their own `navItems`
// prop — importing from here instead of hand-copying the list keeps them
// from drifting out of sync and losing menu items over time.

import { KAFFAH_CLINIC_ID, PRAXIS_CLINIC_ID } from '@/lib/clinicIds';

// Menu yang disembunyikan di klinik pemantauan pasca operasi / sport medicine
// (clinics.postop_enabled = true). Hanya disembunyikan dari sidebar/FAB; rute dan
// datanya tetap ada, jadi klinik lain tidak terpengaruh dan bisa dibuka lagi
// dengan menghapus path dari daftar ini. Lihat docs/SPORTMEDICINE_ALUR.md.
export const POSTOP_HIDDEN_PATHS = [
  // Therapist
  '/therapist/records',          // Evaluasi Pasien (daftar SOAP umum); form SOAP tetap dibuka dari kunjungan
  '/therapist/medical-records',
  '/therapist/soap-templates',
  '/therapist/leave',
  '/therapist/anatomi-3d',
  '/therapist/remuneration',
  '/therapist/drive-upload',
  '/therapist/review-latihan',
  '/therapist/ilustrasi-latihan',
  '/therapist/decrees',
  // Owner
  '/owner/presentation',
  '/owner/package-recaps',
  '/owner/follow-up-management',
  '/owner/patient-progress',
  '/owner/family-patients',
  '/owner/waiting-list',
  '/owner/feedback',
  '/owner/inventory',
  // Admin
  '/admin/package-recaps',
  '/admin/follow-up-management',
  '/admin/patient-progress',
  '/admin/family-patients',
  '/admin/waiting-list',
  '/admin/feedback',
  '/admin/inventory-takeout',
];

export const OWNER_NAV_ITEMS = [
  { label: 'Dashboard', path: '/owner/dashboard', icon: 'Home' },
  { label: 'Pasien Pasca Operasi', path: '/owner/pasca-operasi', icon: 'Bone', requiresPostop: true },
  { label: 'Chat Pasien', path: '/owner/clinara-pasien', icon: 'MessageSquare', requiresPortal: true, requiresPostop: true },
  { label: 'Presentasi Direksi', path: '/owner/presentation', icon: 'MonitorPlay' },
  {
    label: 'Clinic Management',
    icon: 'Calendar',
    submenu: [
      { label: 'Appointments', path: '/owner/appointments', icon: 'Calendar' },
      { label: 'Daily Recaps', path: '/owner/daily-recap', icon: 'FileText' },
      { label: 'Package Recaps', path: '/owner/package-recaps', icon: 'Package' },
      { label: 'Database Patients', path: '/owner/database-patients', icon: 'Database' },
      { label: 'Keluarga Pasien', path: '/owner/family-patients', icon: 'Users', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Medical Records', path: '/owner/medical-records', icon: 'Activity' },
      { label: 'Clinical Documents', path: '/owner/clinical-documents', icon: 'UploadCloud' },
      { label: 'Follow Up Management', path: '/owner/follow-up-management', icon: 'MessageSquare' },
      { label: 'Progres Pasien', path: '/owner/patient-progress', icon: 'Activity', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Waiting List', path: '/owner/waiting-list', icon: 'ClipboardList' },
      { label: 'Inbox WhatsApp', path: '/owner/inbox', icon: 'MessageSquare', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Lead Belum Booking', path: '/owner/lead-booking', icon: 'MessageSquare', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Pengajuan & Audit SOAP', path: '/owner/overrides', icon: 'ShieldCheck', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Patients Feedback', path: '/owner/feedback', icon: 'Star' },
      { label: 'Stok Barang', path: '/owner/inventory', icon: 'Boxes' },
    ],
  },
  {
    label: 'Teams & Staffs',
    icon: 'Users',
    submenu: [
      { label: 'Physiotherapist Management', path: '/owner/physiotherapist-management', icon: 'UserCog' },
      { label: 'Admin Management', path: '/owner/admin-management', icon: 'ShieldCheck' },
      { label: 'Owner Management', path: '/owner/owner-management', icon: 'Crown' },
      { label: 'Absensi Karyawan', path: '/owner/attendance', icon: 'Clock' },
      { label: 'SK Pimpinan', path: '/owner/decrees', icon: 'FileText', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Review Video Latihan', path: '/owner/review-latihan', icon: 'MonitorPlay', clinicOnly: KAFFAH_CLINIC_ID },
    ],
  },
  {
    label: 'Accounting System',
    icon: 'BriefcaseMedical',
    submenu: [
      { label: 'Accounting System', path: '/owner/accounting', icon: 'BriefcaseMedical' },
      { label: 'Rekonsiliasi BSI', path: '/owner/bsi-reconciliation', icon: 'FileSearch' },
      { label: 'Cash Dipegang Admin', path: '/owner/cash-holding', icon: 'Wallet', clinicOnly: KAFFAH_CLINIC_ID },
    ],
  },
  { label: 'Modal Awal', path: '/owner/modal-awal', icon: 'Wallet' },
  { label: 'Hubungi CS Clinara', path: '/owner/cs-clinara', icon: 'MessageSquare', clinicOnly: PRAXIS_CLINIC_ID },
  { label: 'Setup', path: '/owner/settings', icon: 'Settings' },
];

export const ADMIN_NAV_ITEMS = [
  { label: 'Dashboard', path: '/admin', icon: 'Home' },
  {
    label: 'Clinic Management',
    icon: 'Calendar',
    submenu: [
      { label: 'Appointments', path: '/admin/appointments', icon: 'Calendar' },
      { label: 'Daily Recaps', path: '/admin/daily-recap', icon: 'FileText' },
      { label: 'Package Recaps', path: '/admin/package-recaps', icon: 'Package' },
      { label: 'Database Patients', path: '/admin/database-patients', icon: 'Database' },
      { label: 'Keluarga Pasien', path: '/admin/family-patients', icon: 'Users', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Medical Records', path: '/admin/medical-records', icon: 'Activity' },
      { label: 'Clinical Documents', path: '/admin/clinical-documents', icon: 'FileText' },
      { label: 'Follow Up Management', path: '/admin/follow-up-management', icon: 'ClipboardList' },
      { label: 'Progres Pasien', path: '/admin/patient-progress', icon: 'Activity', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Waiting List', path: '/admin/waiting-list', icon: 'Clock' },
      { label: 'Inbox WhatsApp', path: '/admin/inbox', icon: 'MessageSquare', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Lead Belum Booking', path: '/admin/lead-booking', icon: 'MessageSquare', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Feedback Pasien', path: '/admin/feedback', icon: 'Star' },
      { label: 'Ambil Barang Gudang', path: '/admin/inventory-takeout', icon: 'Boxes' },
      { label: 'SK Pimpinan', path: '/admin/decrees', icon: 'FileText', clinicOnly: KAFFAH_CLINIC_ID },
    ],
  },
  {
    label: 'Teams & Staffs',
    icon: 'Users',
    submenu: [
      { label: 'Physiotherapist Management', path: '/admin/physiotherapist-management', icon: 'Users' },
      { label: 'Absensi Karyawan', path: '/admin/attendance', icon: 'Clock' },
    ],
  },
  {
    label: 'Accounting System',
    icon: 'DollarSign',
    submenu: [
      { label: 'Accounting System', path: '/admin/accounting', icon: 'DollarSign' },
      { label: 'Check Transaksi', path: '/admin/check-transaksi', icon: 'FileSearch' },
      { label: 'Rekonsiliasi QRIS', path: '/admin/qris-reconciliation', icon: 'QrCode', clinicOnly: KAFFAH_CLINIC_ID },
      { label: 'Cash Dipegang', path: '/admin/cash-holding', icon: 'Wallet', clinicOnly: KAFFAH_CLINIC_ID },
    ],
  },
  { label: 'Hubungi CS Clinara', path: '/admin/cs-clinara', icon: 'MessageSquare', clinicOnly: PRAXIS_CLINIC_ID },
  { label: 'Setup Akun', path: '/admin/settings', icon: 'Settings' },
];
