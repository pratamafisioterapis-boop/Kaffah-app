import React, { useState, useEffect } from 'react';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Activity, CreditCard, Edit, FileText, Loader2, Lock, MoreHorizontal, Trash2, X } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { formatDateIndonesian, formatTime } from '@/lib/dateFormatHelpers';
import { cn, buildRecapOptionsMap, resolveRecapServiceLabel } from '@/lib/utils';
import { supabase } from '@/lib/customSupabaseClient';
import { useToast } from '@/components/ui/use-toast';
import { fetchRecapVitals, fetchPendingVitalsEdit } from '@/lib/recapVitals';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import RecapVitalsDialog from './RecapVitalsDialog';
import PatientModal from './PatientModal';
import RecapSoapPreviewDialog from './RecapSoapPreviewDialog';
import SoapOverrideDialog from './SoapOverrideDialog';
import HasilSetelah from '@/components/therapist/HasilSetelah';
import { useSoapFirstSettings, useRecapQuote } from '@/hooks/useSoapFirst';
import { confirmAction } from '@/lib/confirmAction';
import { langkahRecap, rincianBayar } from '@/lib/detailRecap';
import { kosongSetelah } from '@/lib/setelahTerapi';
import { isSoapFirstActiveOn, todayWita, ttvRequiredFor } from '@/lib/soapFirst';
import { 
    getAllRecapOptions,
    getDiscountTypeOptions,
    getPackageOptions
} from '@/lib/api';

const BELUM = <span className="font-normal text-slate-500">Belum ada</span>;
const itemMenu = 'min-h-11 cursor-pointer gap-2.5 px-3 text-[15px]';
const ungu = 'border-transparent bg-violet-50 text-violet-700 hover:bg-violet-50';
const rupiah = (val) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Number(val) || 0);

const NADA = { merah: 'border-red-200 bg-red-50 text-red-700', kuning: 'border-amber-200 bg-amber-50 text-amber-800' };
const Kartu = ({ judul, kanan, nada, lebar, children }) => (
    <section className={cn('min-w-0 rounded-app-lg border p-4 shadow-sm', NADA[nada] || 'border-slate-200 bg-white text-slate-600', lebar && 'md:col-span-2')}>
        <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
            <h3 className={cn('text-[15px] font-semibold', !nada && 'text-slate-900')}>{judul}</h3>
            {kanan}
        </div>
        {children}
    </section>
);
const Baris = ({ label, kecil, total, children }) => (
    <div className={cn('flex justify-between gap-4 text-sm', total ? 'items-center border-t border-slate-200 pt-3' : 'items-start')}>
        <dt className={cn('shrink-0', total ? 'font-semibold text-slate-900' : 'text-slate-500')}>{label}</dt>
        <dd className={cn('min-w-0 break-words text-right tabular-nums text-slate-900', total ? 'text-xl font-bold' : 'font-medium')}>
            {children || BELUM}
            {[kecil].flat().filter(Boolean).map((t) => <span key={t} className="block text-[13px] font-normal text-slate-500">{t}</span>)}
        </dd>
    </div>
);

const IsiVital = ({ row }) => {
    const ada = (v) => v !== null && v !== undefined && v !== '';
    const utama = [
        ada(row.systolic) && ada(row.diastolic) && ['Tensi (mmHg)', `${row.systolic}/${row.diastolic}`],
        ada(row.pulse) && ['Nadi', row.pulse],
        ada(row.spo2) && ['SpO2', `${Number(row.spo2)}%`],
    ].filter(Boolean);
    const lain = [
        ada(row.respiration) && `RR ${Number(row.respiration)} x/mnt`,
        ada(row.temperature) && `Suhu ${Number(row.temperature)} °C`,
        ada(row.weight) && `BB ${Number(row.weight)} kg`,
        ada(row.height) && `TB ${Number(row.height)} cm`,
        row.recorded_by_name && `Diisi ${row.recorded_by_name}`,
    ].filter(Boolean);
    return (
        <>
            {utama.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                    {utama.map(([label, nilai]) => (
                        <div key={label} className="flex-1 rounded-app bg-slate-100 px-3 py-2.5">
                            <span className="block whitespace-nowrap text-xs text-slate-500">{label}</span>
                            <span className="whitespace-nowrap text-lg font-semibold tabular-nums text-slate-900">{nilai}</span>
                        </div>
                    ))}
                </div>
            )}
            {lain.length > 0 && <p className="mt-2 text-[13px]">{lain.join(' · ')}</p>}
            {row.notes && <p className="mt-1 break-words text-[13px]">{row.notes}</p>}
        </>
    );
};

const isUuid = (v) => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

const getDiagnosisIds = (diagnosis) => {
    let list = [];
    try {
        if (typeof diagnosis === 'string') {
            try { list = JSON.parse(diagnosis); } catch { list = [diagnosis]; }
        } else if (Array.isArray(diagnosis)) list = diagnosis;
    } catch (e) { list = []; }
    if (!Array.isArray(list)) list = [list];
    return list.flat().filter(Boolean);
};

const DailyRecapDetailModal = ({ isOpen, onClose, recap, onEdit, onDelete }) => {
    const { toast } = useToast();
    const [isDeleting, setIsDeleting] = useState(false);
    const [discountInfo, setDiscountInfo] = useState(null);

    // Cache for options (diagnosa, service_type, etc.)
    const [optionsMap, setOptionsMap] = useState({});
    const { userDetails } = useAuth();
    const canInputVitals = ['owner', 'super_admin', 'admin'].includes(userDetails?.role);
    const [vitalsRow, setVitalsRow] = useState(undefined); // undefined = sedang dimuat, null = belum diisi
    const [catatan, setCatatan] = useState(undefined); // SOAP yang hasil setelah terapinya terisi; null = belum ada
    const [pendingVitalsEdit, setPendingVitalsEdit] = useState(null);
    const [vitalsDialogOpen, setVitalsDialogOpen] = useState(false);
    const [soapPreviewOpen, setSoapPreviewOpen] = useState(false);
    const [patientModalOpen, setPatientModalOpen] = useState(false);
    // Recap guest = belum tertaut ke database pasien. Tombol Database Pasien hanya untuk kasus ini.
    const isGuestRecap = !!recap && !recap.is_virtual && !recap.patient_id && !!(recap.guest_name || '').trim();
    const canRegisterPatient = isGuestRecap && ['owner', 'super_admin', 'admin'].includes(userDetails?.role);

    // Setelah pasien dibuat: tautkan recap guest ini ke pasien baru lalu muat ulang daftar.
    // Tidak boleh melempar error: pasien sudah tersimpan, jangan tampil "Gagal Menyimpan".
    const handlePatientRegistered = async (created) => {
        try {
            if (!created?.id) throw new Error('Data pasien baru tidak diterima');
            const { error } = await supabase.rpc('link_guest_recap_to_patient', { p_recap_id: recap.id, p_patient_id: created.id });
            if (error) throw error;
            toast({ title: 'Tertaut' });
        } catch (err) {
            console.error('link guest recap failed:', err);
            toast({ variant: 'destructive', title: 'Pasien tersimpan, tautan recap gagal', description: err?.message || 'Buka Edit Data lalu pilih pasien secara manual.' });
        }
        if (onDelete) onDelete(); // memuat ulang daftar recap di halaman induk
        onClose();
    };
    const showSoapButton = !recap?.is_virtual;

    // Pengajuan perubahan ke owner (nominal, diskon, dst) untuk klinik SOAP-first.
    const { settings: sfSettings, loaded: sfLoaded } = useSoapFirstSettings();
    const sfActive = isSoapFirstActiveOn(sfSettings, recap?.date);
    const canRequestChange = isOpen && !recap?.is_virtual && sfActive && ['admin', 'owner', 'super_admin'].includes(userDetails?.role);
    const { quote, error: quoteError, refresh: refreshQuote } = useRecapQuote(recap?.id, null, canRequestChange);
    const [overrideDialog, setOverrideDialog] = useState(null);
    const [discountOptions, setDiscountOptions] = useState([]);
    const [packageOptions, setPackageOptions] = useState([]);
    const openOverride = async (cfg) => {
        if (cfg.withDiscount && discountOptions.length === 0) {
            try {
                const res = await getDiscountTypeOptions('');
                const list = res?.data || res;
                setDiscountOptions(Array.isArray(list) ? list.filter(o => !o.is_referral_reward) : []);
            } catch (e) { console.error('Gagal memuat jenis diskon', e); }
        }
        if (cfg.withPackage && packageOptions.length === 0) {
            try {
                const res = await getPackageOptions('');
                const list = res?.data || res;
                setPackageOptions(Array.isArray(list) ? list.filter(o => Number(o.session_count) > 1) : []);
            } catch (e) { console.error('Gagal memuat paket', e); }
        }
        setOverrideDialog({ recapId: recap.id, ...cfg });
    };
    const invoiceLocked = !!quote?.invoice_locked;
    // Ubah paket (REGULER -> paket) setelah invoice terbit; hanya sesi yang belum tertaut paket.
    const showPackageChange = invoiceLocked && !recap?.package_tracking_id && recap?.special_type !== 'free';
    // Rincian sumber diskon: ultah (milik siapa), welcome reward (direkomendasikan siapa), reward referral (merekomendasikan siapa).
    useEffect(() => {
        setDiscountInfo(null);
        if (!isOpen || !recap?.id) return;
        let cancelled = false;
        (async () => {
            try {
                const info = {};
                if (recap.birthday_reward_year) {
                    const ownerId = recap.birthday_reward_patient_id;
                    if (ownerId && ownerId !== recap.patient_id) {
                        const { data } = await supabase.from('patients').select('full_name').eq('id', ownerId).maybeSingle();
                        info.birthday = `Ultah ${data?.full_name || 'pasien lain'} (voucher pasien lain)`;
                    } else {
                        info.birthday = 'Ultah sendiri';
                    }
                }
                if (recap.welcome_reward_used && recap.patient_id) {
                    const { data } = await supabase.from('patients').select('referrer:patients!referred_by_patient_id(full_name)').eq('id', recap.patient_id).maybeSingle();
                    info.welcome = `Direkomendasikan oleh ${data?.referrer?.full_name || 'pasien lain'}`;
                }
                if (recap.referral_reward_id) {
                    const { data } = await supabase.from('referral_rewards')
                        .select('code, referred:patients!referral_rewards_referred_patient_id_fkey(full_name)')
                        .eq('id', recap.referral_reward_id).maybeSingle();
                    info.referral = `Merekomendasikan ${data?.referred?.full_name || 'pasien lain'}${data?.code ? ` (${data.code})` : ''}`;
                }
                if (!cancelled) setDiscountInfo(info);
            } catch (e) { console.error('Gagal memuat rincian diskon', e); }
        })();
        return () => { cancelled = true; };
    }, [isOpen, recap?.id, recap?.birthday_reward_year, recap?.birthday_reward_patient_id, recap?.welcome_reward_used, recap?.referral_reward_id, recap?.patient_id]);

    const showDiscountRequest = invoiceLocked || !!quote?.homecare;
    // Lepas dari paket: sesi tertaut kuota paket (Rp 0) tapi pasien memutuskan bayar reguler.
    const showPackageRelease = !!recap?.package_tracking_id && !recap?.is_package_purchase && Number(recap?.amount_original ?? recap?.amount ?? 0) === 0 && recap?.special_type !== 'free';

    const loadVitals = React.useCallback(async () => {
        if (!recap?.id) return;
        const [row, pending] = await Promise.all([fetchRecapVitals(recap.id), fetchPendingVitalsEdit(recap.id)]).catch(() => [null, null]);
        setVitalsRow(row);
        setPendingVitalsEdit(pending);
    }, [recap?.id]);

    useEffect(() => {
        setVitalsRow(undefined);
        setPendingVitalsEdit(null);
        if (isOpen) loadVitals();
    }, [isOpen, loadVitals]);

    useEffect(() => {
        setCatatan(undefined);
        if (!isOpen || !recap?.id || recap.is_virtual) return undefined;
        let aktif = true;
        supabase.from('medical_records')
            .select('id, subjective, objective, plan_data, setelah:soap_setelah_terapi(nyeri, utama, sistolik, diastolik, temuan, diisi_oleh_nama)')
            .eq('daily_recap_id', recap.id).order('created_at', { ascending: true })
            .then(({ data, error }) => {
                if (!aktif || error) return; // gagal dimuat: jangan menuduh belum diisi
                setCatatan((data || []).find((m) => [m.setelah].flat()[0]) || null);
            });
        return () => { aktif = false; };
    }, [isOpen, recap?.id, recap?.is_virtual]);

    useEffect(() => {
        if (isOpen) {
            // Fetch options to map UUIDs to Labels
            fetchOptions();
        }
    }, [isOpen, recap?.id]);

    const fetchOptions = async () => {
        try {
            const { data, error } = await getAllRecapOptions();
            const mapping = (data && !error) ? buildRecapOptionsMap(data) : {};

            // Diagnosa yang sudah tersimpan bisa merujuk opsi nonaktif / di luar
            // daftar aktif, jadi ambil langsung berdasarkan ID-nya.
            const missingIds = getDiagnosisIds(recap?.diagnosis)
                .filter(id => isUuid(id) && !mapping[id]);
            if (missingIds.length > 0) {
                const { data: extra } = await supabase
                    .from('operational_options')
                    .select('id, label')
                    .in('id', missingIds);
                (extra || []).forEach(opt => { mapping[opt.id] = opt.label; });
            }
            setOptionsMap(mapping);
        } catch (error) {
            console.error("Error fetching options in detail modal:", error);
        }
    };

    if (!recap) return null;

    const isPackageDeleted = recap.package_deleted_flag;
    const isVirtual = recap.is_virtual;

    const ownerName = recap.patients?.full_name || recap.patient_name || recap.guest_name;
    const samePatient = !recap.actual_patient_id
        || recap.actual_patient_id === recap.patient_id
        || (!!ownerName && ownerName === recap.actual_patients?.full_name);

    // Resolve labels from IDs using optionsMap
    const serviceLabel = resolveRecapServiceLabel(recap, optionsMap);
    const patientTypeLabel = optionsMap[recap.patient_type] || recap.patient_type;
    const packageLabel = recap.package_type;

    // Diagnosa ketikan bebas disimpan sebagai teks, bukan UUID. '' = labelnya belum termuat.
    const namaDiagnosa = getDiagnosisIds(recap.diagnosis).map((d) => String(optionsMap[d] || (isUuid(d) ? '' : d)).trim());

    const nama = (samePatient ? ownerName : recap.actual_patients?.full_name) || ownerName || 'Nama tidak tersedia';
    const terapis = recap.therapist?.name || recap.therapist_name;
    const bayar = rincianBayar(recap, quote);

    const setelah = [catatan?.setelah].flat()[0] || null;
    const kosong = sfActive && catatan !== undefined && !namaDiagnosa.includes('') ? kosongSetelah(recap, namaDiagnosa, setelah) : [];

    const ttvWajib = sfActive && ttvRequiredFor(sfSettings, recap);
    const bisaTtv = canInputVitals && !isVirtual;
    // Tombol utama menunggu semuanya termuat, supaya tidak berganti saat hendak ditekan.
    const siap = vitalsRow !== undefined && sfLoaded && (!canRequestChange || !!quote || !!quoteError);
    const langkah = langkahRecap(recap, quote, ttvWajib && bisaTtv && vitalsRow === null);
    const edit = () => { onEdit(recap); onClose(); };
    const utama = langkah === 'ttv' ? { label: 'Isi TTV', Ikon: Activity, onClick: () => setVitalsDialogOpen(true) }
        : !onEdit ? null
        : langkah === 'bayar' ? { label: 'Isi pembayaran', Ikon: CreditCard, onClick: edit }
        : { label: 'Edit data', Ikon: Edit, onClick: edit };

    const pengajuan = canRequestChange ? [
        { label: 'Ubah nominal', cfg: { kind: 'amount_adjust', withAmount: true, description: 'Berlaku setelah disetujui owner.' } },
        showDiscountRequest && { label: 'Ubah diskon', cfg: invoiceLocked
            ? { kind: 'discount_adjust', withDiscount: true, description: 'Invoice sudah terbit. Nominal dihitung ulang setelah disetujui owner.' }
            : { kind: 'homecare_discount', description: 'Berlaku setelah disetujui owner.' } },
        showPackageChange && { label: 'Ubah paket', cfg: { kind: 'package_change', withPackage: true, description: 'Diskon dilepas dan nominal mengikuti harga paket. Invoice perlu diterbitkan ulang.' } },
        showPackageRelease && { label: 'Lepas dari paket', cfg: { kind: 'package_release', description: 'Untuk pasien yang batal memakai paket. Kuota kembali setelah disetujui owner.' } },
        !quote?.soap_done && quote?.needs_soap && !invoiceLocked && { label: 'Buka kunci pembayaran', cfg: { kind: 'payment_unlock', description: 'Bayar tanpa menunggu SOAP, setelah disetujui owner.' } },
        quote && !quote.homecare && !quote.xtratime && !invoiceLocked && { label: 'Tandai Xtratime', cfg: { kind: 'xtratime', description: 'Pasien di luar jam kerja, bukan homecare. Perlu persetujuan owner.' } },
    ].filter(Boolean) : [];

    const handleDelete = async () => {
        setIsDeleting(true);
        try {
            const { error } = await supabase.from('daily_recaps').delete().eq('id', recap.id);
            if (error) throw error;

            // Recap guest yang pasiennya didaftarkan lewat tombol Database Pasien: pasien itu ikut
            // dihapus karena tidak jadi terapi (dilewati bila sudah punya data lain).
            if (recap.patient_id) {
                const { error: pErr } = await supabase.rpc('delete_patient_of_deleted_guest_recap', { p_recap_id: recap.id });
                if (pErr) console.error('delete linked patient failed:', pErr);
            }

            toast({ title: 'Data recap berhasil dihapus.' });
            if (onDelete) onDelete(); 
            onClose();
        } catch (err) {
            console.error("Delete failed:", err);
            if (String(err?.message || '').includes('sudah memiliki invoice')) {
                // Kaffah: recap ber-invoice hanya bisa dihapus lewat pengecualian owner.
                setOverrideDialog({ recapId: recap.id, kind: 'recap_delete', isDelete: true, description: 'Sudah ada invoice. Recap dan appointment dihapus setelah disetujui owner.' });
            } else {
                toast({ variant: "destructive", title: "Gagal", description: "Gagal menghapus data." });
            }
        } finally {
            setIsDeleting(false);
        }
    };

    const tanyaHapus = async () => {
        const ya = await confirmAction(
            invoiceLocked ? 'Sudah ada invoice. Recap dan appointment dihapus setelah disetujui owner.' : 'Recap terhapus permanen dan tidak bisa dikembalikan.',
            { title: `Hapus recap ${nama}?`, confirmLabel: 'Hapus', destructive: true },
        );
        if (ya) handleDelete();
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent hideClose aria-describedby={undefined} className="flex max-h-[90vh] w-[calc(100vw-1rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-app-lg p-0">
            <header className="shrink-0 border-b border-slate-200 bg-white p-4 sm:px-6">
                <div className="flex items-start justify-between gap-3">
                    <DialogTitle className="min-w-0 break-words pt-1.5 text-xl font-semibold leading-snug text-slate-900">{nama}</DialogTitle>
                    <DialogClose aria-label="Tutup" className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-app-accent-bright">
                        <X className="h-4 w-4" aria-hidden="true" />
                    </DialogClose>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-slate-700">
                    {recap.end_time ? <Badge variant="success">Selesai</Badge>
                        : recap.start_time ? <Badge variant="warning">Berlangsung</Badge>
                        : <Badge variant="secondary">Belum mulai</Badge>}
                    {isVirtual && <Badge variant="outline">Terjadwal</Badge>}
                    {recap.date && <span>{formatDateIndonesian(recap.date)}</span>}
                </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:px-6 sm:py-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                    {canRegisterPatient && (
                        <Kartu lebar judul="Belum ada di database pasien" kanan={<Button size="sm" variant="outline" className="h-10" onClick={() => setPatientModalOpen(true)}>Daftarkan</Button>} />
                    )}

                    {kosong.length > 0 && (
                        <Kartu lebar nada="merah" judul="Hasil setelah terapi belum diisi">
                            <p className="mt-1 text-sm">Yang kosong: {new Intl.ListFormat('id').format(kosong)}. Diisi oleh {terapis || 'terapis'}, dari akun terapis.</p>
                        </Kartu>
                    )}

                    <Kartu
                        lebar
                        nada={vitalsRow === null && ttvWajib ? 'kuning' : undefined}
                        judul={vitalsRow === null && ttvWajib ? 'Tanda vital belum diisi' : 'Tanda vital'}
                        kanan={bisaTtv && vitalsRow !== undefined && langkah !== 'ttv' && (
                            <Button size="sm" variant="outline" className="h-10" disabled={!!pendingVitalsEdit} onClick={() => setVitalsDialogOpen(true)}>
                                {!vitalsRow ? 'Isi TTV' : String(recap.recap_date || '').slice(0, 10) === todayWita() ? 'Betulkan' : 'Ajukan perubahan'}
                            </Button>
                        )}
                    >
                        {vitalsRow === undefined ? <Loader2 className="mx-auto mt-2 h-6 w-6 animate-spin" />
                            : vitalsRow ? <IsiVital row={vitalsRow} />
                            : <p className="mt-1 text-sm">{!ttvWajib ? 'Belum ada' : quote?.homecare ? 'SOAP belum selesai sampai TTV diisi.' : 'SOAP belum selesai dan pembayaran terkunci sampai TTV diisi.'}</p>}
                        {pendingVitalsEdit && (
                            <p className="mt-2 text-sm font-medium text-amber-700">Pengajuan perubahan menunggu persetujuan owner{pendingVitalsEdit.requested_by_name ? ` (diajukan ${pendingVitalsEdit.requested_by_name})` : ''}.</p>
                        )}
                    </Kartu>

                    {setelah && (
                        <Kartu lebar judul="Setelah terapi" kanan={kosong.length === 0 && <Badge variant="success">Sudah diisi</Badge>}>
                            <HasilSetelah record={catatan} vital={vitalsRow} className="mt-2" />
                            {setelah.diisi_oleh_nama && <p className="mt-2 text-[13px]">Diisi {setelah.diisi_oleh_nama}</p>}
                        </Kartu>
                    )}

                    <Kartu judul="Kunjungan">
                        <dl className="mt-3 space-y-2.5">
                            {!samePatient && <Baris label="Pemilik paket">{ownerName}</Baris>}
                            <Baris label="Tipe pasien">{patientTypeLabel}</Baris>
                            <Baris label="No. telepon">{recap.actual_patients?.phone || recap.patients?.phone || recap.guest_phone}</Baris>
                            <Baris label="Fisioterapis">{terapis}</Baris>
                            <Baris label="Mulai" kecil={!recap.start_time && recap.appointment?.appointment_date && `Jadwal ${formatTime(new Date(recap.appointment.appointment_date))}`}>
                                {recap.start_time && formatTime(new Date(recap.start_time))}
                            </Baris>
                            <Baris label="Selesai">{recap.end_time && formatTime(new Date(recap.end_time))}</Baris>
                        </dl>
                    </Kartu>

                    <Kartu judul="Layanan">
                        <dl className="mt-3 space-y-2.5">
                            <Baris label="Jenis layanan">{serviceLabel !== '-' && serviceLabel}</Baris>
                            <Baris label="Paket" kecil={recap.session_number && `Sesi ${recap.session_number} dari ${recap.package_total_sessions}`}>
                                {isPackageDeleted ? <Badge variant="destructive">Paket telah dihapus</Badge>
                                    : recap.package_tracking_id && packageLabel ? <Badge className={ungu}>{packageLabel}</Badge>
                                    : packageLabel}
                            </Baris>
                            <Baris label="Diagnosa">
                                {namaDiagnosa.length > 0 && (
                                    <span className="flex flex-wrap justify-end gap-1.5">
                                        {namaDiagnosa.map((d, i) => <Badge key={`${d}-${i}`} variant="secondary" className="text-left">{d || '…'}</Badge>)}
                                    </span>
                                )}
                            </Baris>
                        </dl>
                    </Kartu>

                    <Kartu lebar judul="Pembayaran" kanan={
                        bayar.status === 'gratis' ? <Badge variant="success">Gratis</Badge>
                            : bayar.status === 'paket' ? <Badge className={ungu}>Pakai {packageLabel || 'paket'}</Badge>
                            : bayar.status === 'dibayar' ? <Badge variant="success">Dibayar</Badge>
                            : bayar.status === 'terkunci' ? <Badge variant="secondary"><Lock className="mr-1 h-3 w-3" aria-hidden="true" />Terkunci</Badge>
                            : <Badge variant="warning">Belum dibayar</Badge>
                    }>
                        <dl className="mt-3 space-y-2.5">
                            <Baris label={bayar.tagihan === null ? 'Nominal' : 'Tagihan'}>{rupiah(bayar.nominal)}</Baris>
                            {recap.discount_value > 0 && (
                                <Baris
                                    label={recap.discount_type === 'percentage' ? `Diskon ${Number(recap.discount_value)}%` : 'Diskon'}
                                    kecil={[recap.discount_label, discountInfo?.birthday, discountInfo?.welcome, discountInfo?.referral]}
                                >
                                    {bayar.potongan > 0 ? `− ${rupiah(bayar.potongan)}` : recap.discount_type === 'percentage' ? `${Number(recap.discount_value)}%` : rupiah(recap.discount_value)}
                                </Baris>
                            )}
                            {bayar.barang > 0 && <Baris label="Barang">{rupiah(bayar.barang)}</Baris>}
                            {bayar.barang > 0 && <Baris label="Metode bayar barang">{optionsMap[recap.goods_payment_method] || recap.goods_payment_method || recap.payment_method}</Baris>}
                            {bayar.tips > 0 && <Baris label="Tips terapis">{rupiah(bayar.tips)}</Baris>}
                            {bayar.bagi.length > 0
                                ? bayar.bagi.map((b, i) => <Baris key={b.id || i} label={`Metode: ${b.payment_method}`}>{rupiah(b.amount)}</Baris>)
                                : <Baris label="Metode pembayaran">{bayar.status === 'paket' ? 'Kuota paket' : recap.payment_method}</Baris>}
                            <Baris total label="Total">{rupiah(bayar.total)}</Baris>
                        </dl>
                        {bayar.status === 'terkunci' && vitalsRow && <p className="mt-2 text-sm">Terbuka setelah terapis selesai mengisi SOAP.</p>}
                    </Kartu>
                </div>
            </div>

            <footer className="flex shrink-0 items-center gap-2 border-t border-slate-200 bg-white p-3 sm:px-6 sm:py-4">
                {(showSoapButton || pengajuan.length > 0 || onDelete) && (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" aria-label="Menu lain" className="h-12 w-12 shrink-0 p-0 sm:mr-auto" disabled={isDeleting}>
                                {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <MoreHorizontal className="h-4 w-4" />}
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent side="top" align="start" className="w-72 max-w-[calc(100vw-2rem)]">
                            {showSoapButton && (
                                <DropdownMenuItem className={itemMenu} onSelect={() => setSoapPreviewOpen(true)}>
                                    <FileText className="h-4 w-4 text-slate-500" /> Lihat SOAP
                                </DropdownMenuItem>
                            )}
                            {pengajuan.length > 0 && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuLabel className="text-xs font-medium text-slate-500">Pengajuan perubahan</DropdownMenuLabel>
                                    {pengajuan.map(({ label, cfg }) => (
                                        <DropdownMenuItem key={label} className={cn(itemMenu, 'pl-9')} onSelect={() => openOverride(cfg)}>{label}</DropdownMenuItem>
                                    ))}
                                </>
                            )}
                            {onDelete && (
                                <>
                                    {showSoapButton && <DropdownMenuSeparator />}
                                    <DropdownMenuItem className={cn(itemMenu, 'text-red-600 focus:bg-red-50 focus:text-red-700')} onSelect={tanyaHapus}>
                                        <Trash2 className="h-4 w-4" /> Hapus recap
                                    </DropdownMenuItem>
                                </>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>
                )}
                {siap && onEdit && langkah !== 'edit' && (
                    <Button variant="outline" onClick={edit} className="h-12 flex-1 whitespace-nowrap text-[15px] sm:min-w-36 sm:flex-none">Edit data</Button>
                )}
                {!siap ? (
                    <Button disabled aria-label="Memuat" className="h-12 flex-[1.5] sm:min-w-36 sm:flex-none"><Loader2 className="h-4 w-4 animate-spin" /></Button>
                ) : utama && (
                    <Button onClick={utama.onClick} className="h-12 flex-[1.5] whitespace-nowrap text-[15px] sm:min-w-36 sm:flex-none">
                        <utama.Ikon className="mr-2 h-4 w-4" aria-hidden="true" /> {utama.label}
                    </Button>
                )}
            </footer>
        </DialogContent>
            <SoapOverrideDialog
                open={!!overrideDialog}
                onOpenChange={(v) => { if (!v) setOverrideDialog(null); }}
                kind={overrideDialog?.kind}
                recapId={overrideDialog?.recapId ?? null}
                description={overrideDialog?.description}
                withAmount={!!overrideDialog?.withAmount}
                withDiscount={!!overrideDialog?.withDiscount}
                discountOptions={discountOptions}
                withPackage={!!overrideDialog?.withPackage}
                packageOptions={packageOptions}
                onDone={() => { if (overrideDialog?.isDelete) { if (onDelete) onDelete(); onClose(); } else { refreshQuote(); } }}
            />
            <RecapSoapPreviewDialog
                open={soapPreviewOpen}
                onOpenChange={setSoapPreviewOpen}
                recapId={recap?.id}
                patientName={recap?.actual_patients?.full_name || recap?.patients?.full_name || recap?.guest_name}
            />
            {canRegisterPatient && (
                <PatientModal
                    isOpen={patientModalOpen}
                    onClose={() => setPatientModalOpen(false)}
                    mode="add"
                    prefill={{ full_name: recap?.guest_name, phone: recap?.guest_phone }}
                    onSuccess={handlePatientRegistered}
                />
            )}
            <RecapVitalsDialog
                open={vitalsDialogOpen}
                onOpenChange={setVitalsDialogOpen}
                recap={recap}
                existing={vitalsRow || null}
                onDone={loadVitals}
            />
        </Dialog>
    );
};

export default DailyRecapDetailModal;
