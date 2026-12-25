import { sanitizeSearchTerm } from '@/lib/safeFilter';
import { InfoTip } from '@/components/ui/info-tip';
import { searchPatientsWith } from '@/lib/patientSearch';
import React, { useState, useEffect } from 'react';
import { 
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription 
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
    Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Loader2, Calendar as CalendarIcon, AlertCircle, Trash2, ChevronsUpDown, Gift, X, Upload } from 'lucide-react';
import DatePicker from '@/components/DatePicker';
import {
    generateNextRM,
    generateNickname,
    isCustomNickname,
    parseBirthDate,
    formatBirthDateDisplay,
    calculateAge
} from '@/lib/patientHelpers';
import {
    getAdditionalInfoOptions,
    createPatient,
    updatePatient,
    deletePatient,
    getCachedClinicId
} from '@/lib/api';
import { useToast } from '@/components/ui/use-toast';
import { supabase } from '@/lib/customSupabaseClient';
import { cn } from '@/lib/utils';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';


const RELIGION_OPTIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu', 'Lainnya'];
const MAX_KTP_SIZE = 5 * 1024 * 1024;

// Pemilik nomor HP pasien. phone_owner_mode: '' = belum dipastikan, 'self' = dipastikan nomor pasien sendiri
// (disimpan phone_owner_relation = 'sendiri'), 'family' = nomor milik keluarga. Hubungan = pemilik nomor terhadap pasien.
const EMPTY_PHONE_OWNER = { phone_owner_mode: '', phone_owner_name: '', phone_owner_relation: '', phone_owner_title: 'Kak' };
const phoneOwnerModeOf = (p) => (p?.phone_owner_name ? 'family' : (p?.phone_owner_relation === 'sendiri' ? 'self' : ''));
const PHONE_OWNER_RELATIONS = [
    { value: 'anak', label: 'Anak pasien' },
    { value: 'menantu', label: 'Menantu pasien' },
    { value: 'suami', label: 'Suami pasien' },
    { value: 'istri', label: 'Istri pasien' },
    { value: 'orang_tua', label: 'Orang tua pasien' },
    { value: 'mertua', label: 'Mertua pasien' },
    { value: 'saudara', label: 'Saudara pasien' },
    { value: 'cucu', label: 'Cucu pasien' },
    { value: 'lainnya', label: 'Lainnya' },
];
const PHONE_OWNER_DEFAULT_TITLE = { anak: 'Kak', saudara: 'Kak', cucu: 'Kak', suami: 'Bapak', istri: 'Ibu' };

// Bagian bawah formulir (di luar layar) dipasang sesudah panel tampil, supaya modal langsung muncul.
const Nanti = ({ children }) => {
    const [ada, setAda] = useState(false);
    useEffect(() => { const t = setTimeout(() => React.startTransition(() => setAda(true)), 120); return () => clearTimeout(t); }, []);
    return ada ? children : <div aria-hidden="true" style={{ height: 900 }} />;
};

const PatientModal = ({ isOpen, onClose, patient = null, mode = 'add', onSuccess, prefill = null }) => {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [fetchingRM, setFetchingRM] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [additionalInfoOptions, setAdditionalInfoOptions] = useState([]);

    // Form State
    const [formData, setFormData] = useState({
        medical_record_number: '',
        full_name: '',
        nickname: '',
        birth_date_display: '', // dd/mm/yyyy
        birth_date_iso: '', // yyyy-MM-dd
        gender: '', // L or P
        phone: '',
        nik: '',
        address: '',
        occupation: '',
        religion: '',
        additional_info_option_id: '',
        status: 'aktif',
        referred_by_patient_id: null,
        ...EMPTY_PHONE_OWNER
    });

    // KTP: file baru yang dipilih, path KTP tersimpan, dan URL preview-nya
    const [ktpFile, setKtpFile] = useState(null);
    const [ktpPath, setKtpPath] = useState(null);
    const [ktpPreview, setKtpPreview] = useState(null);

    useEffect(() => {
        if (ktpFile) {
            const url = URL.createObjectURL(ktpFile);
            setKtpPreview(url);
            return () => URL.revokeObjectURL(url);
        }
        if (!ktpPath) { setKtpPreview(null); return; }
        let cancelled = false;
        supabase.storage.from('patient-ktp').createSignedUrl(ktpPath, 3600)
            .then(({ data }) => { if (!cancelled) setKtpPreview(data?.signedUrl || null); });
        return () => { cancelled = true; };
    }, [ktpFile, ktpPath]);

    const handleKtpChange = (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            toast({ variant: "destructive", title: "File tidak valid", description: "KTP harus berupa gambar (JPG/PNG)." });
            return;
        }
        if (file.size > MAX_KTP_SIZE) {
            toast({ variant: "destructive", title: "File terlalu besar", description: "Ukuran maksimal 5 MB." });
            return;
        }
        setKtpFile(file);
    };

    // Validation Errors
    const [errors, setErrors] = useState({});
    const [nicknameManuallyEdited, setNicknameManuallyEdited] = useState(false);

    // Referral picker state ("Direferensikan oleh Pasien")
    const [selectedReferrer, setSelectedReferrer] = useState(null);
    const [referrerPopoverOpen, setReferrerPopoverOpen] = useState(false);
    const [referrerQuery, setReferrerQuery] = useState('');
    const [referrerResults, setReferrerResults] = useState([]);
    const [referrerSearching, setReferrerSearching] = useState(false);

    useEffect(() => {
        if (!referrerPopoverOpen) return;
        const q = sanitizeSearchTerm(referrerQuery);
        if (q.length < 2) {
            setReferrerResults([]);
            return;
        }
        const handle = setTimeout(async () => {
            setReferrerSearching(true);
            try {
                const { data, error } = await searchPatientsWith(referrerQuery, (orFilter) => {
                    let query = supabase
                        .from('patients')
                        .select('id, full_name, nickname, phone, medical_record_number')
                        .or(orFilter)
                        .eq('status', 'aktif')
                        .limit(8);
                    if (mode === 'edit' && patient?.id) query = query.neq('id', patient.id);
                    return query;
                });
                if (!error) setReferrerResults(data || []);
            } catch (err) {
                console.error('Referrer search failed:', err);
            } finally {
                setReferrerSearching(false);
            }
        }, 300);
        return () => clearTimeout(handle);
    }, [referrerQuery, referrerPopoverOpen, mode, patient]);

    const handleSelectReferrer = (p) => {
        setSelectedReferrer(p);
        setFormData(prev => ({ ...prev, referred_by_patient_id: p.id }));
        setReferrerPopoverOpen(false);
        setReferrerQuery('');
    };

    const handleClearReferrer = () => {
        setSelectedReferrer(null);
        setFormData(prev => ({ ...prev, referred_by_patient_id: null }));
    };

    // Reset form when modal opens
    useEffect(() => {
        if (isOpen) {
            setErrors({});
            setShowDeleteConfirm(false);
            // Panggilan yang bukan hasil otomatis dianggap diisi admin: jangan disusun ulang saat form dibuka.
            setNicknameManuallyEdited(mode === 'edit' && isCustomNickname(patient));
            setKtpFile(null);
            setKtpPath(mode === 'edit' && patient ? (patient.ktp_photo_path || null) : null);
            fetchOptions();

            if (mode === 'edit' && patient) {
                // Populate form for edit
                const isoDate = patient.birth_date || '';
                setFormData({
                    medical_record_number: patient.medical_record_number || '',
                    full_name: patient.full_name || '',
                    nickname: patient.nickname || '',
                    birth_date_iso: isoDate,
                    birth_date_display: formatBirthDateDisplay(isoDate),
                    gender: patient.gender === 'Laki-laki' ? 'L' : (patient.gender === 'Perempuan' ? 'P' : patient.gender),
                    phone: patient.phone || '',
                    nik: patient.nik || '',
                    address: patient.address || '',
                    occupation: patient.occupation || '',
                    religion: patient.religion || '',
                    additional_info_option_id: patient.additional_info_option_id || '',
                    status: patient.status || 'aktif',
                    referred_by_patient_id: patient.referred_by_patient_id || null,
                    phone_owner_mode: phoneOwnerModeOf(patient),
                    phone_owner_name: patient.phone_owner_name || '',
                    phone_owner_relation: patient.phone_owner_name ? (patient.phone_owner_relation || '') : '',
                    phone_owner_title: patient.phone_owner_title || 'Kak'
                });

                if (patient.referred_by_patient_id) {
                    supabase
                        .from('patients')
                        .select('id, full_name, nickname, phone, medical_record_number')
                        .eq('id', patient.referred_by_patient_id)
                        .maybeSingle()
                        .then(({ data }) => setSelectedReferrer(data || null));
                } else {
                    setSelectedReferrer(null);
                }
            } else {
                // Initialize for add
                setFormData({
                    medical_record_number: 'Loading...',
                    full_name: prefill?.full_name || '',
                    nickname: '',
                    birth_date_display: '',
                    birth_date_iso: '',
                    gender: '',
                    phone: prefill?.phone || '',
                    nik: '',
                    address: '',
                    occupation: '',
                    religion: '',
                    additional_info_option_id: '',
                    status: 'aktif',
                    referred_by_patient_id: null,
                    ...EMPTY_PHONE_OWNER
                });
                setSelectedReferrer(null);
                setReferrerQuery('');
                setReferrerResults([]);
                fetchNextRM();
            }
        }
    }, [isOpen, mode, patient]);

    // Auto-generate Nickname effect
    useEffect(() => {
        if (
            !nicknameManuallyEdited &&
            formData.full_name &&
            formData.birth_date_iso &&
            formData.gender
        ) {
            const generated = generateNickname(
                formData.full_name,
                formData.birth_date_iso,
                formData.gender
            );

            setFormData(prev => ({
                ...prev,
                nickname: generated
            }));
        }
    }, [formData.full_name, formData.birth_date_iso, formData.gender]);

    const fetchOptions = async () => {
        try {
            const { data } = await getAdditionalInfoOptions();
            if (data) setAdditionalInfoOptions(data);
        } catch (error) {
            console.error("Failed to fetch options", error);
        }
    };

    const fetchNextRM = async () => {
        setFetchingRM(true);
        const nextRM = await generateNextRM();
        if (nextRM) {
            setFormData(prev => ({ ...prev, medical_record_number: nextRM }));
        } else {
            setFormData(prev => ({ ...prev, medical_record_number: '' }));
            toast({
                variant: "destructive",
                title: "Gagal membuat No. Rekam Medis",
                description: "Silakan coba lagi. Data pasien tidak dapat disimpan tanpa No. RM yang valid."
            });
        }
        setFetchingRM(false);
    };

    const handleInputChange = (e) => {
    const { name, value } = e.target;

    if (name === "nickname") {
        setNicknameManuallyEdited(true);
    }

    setFormData(prev => ({ ...prev, [name]: value }));

    if (errors[name]) {
        setErrors(prev => ({ ...prev, [name]: null }));
    }

    if (name === 'birth_date_display') {
        const iso = parseBirthDate(value);
        setFormData(prev => ({ 
            ...prev, 
            birth_date_display: value, 
            birth_date_iso: iso 
        }));

        if (iso) {
            const dateObj = new Date(iso);
            if (dateObj > new Date()) {
                setErrors(prev => ({ ...prev, birth_date: 'Tanggal lahir tidak boleh di masa depan' }));
            } else {
                setErrors(prev => ({ ...prev, birth_date: null }));
            }
        }
    }
};
    const handleDateSelect = (isoDate) => {
        const display = formatBirthDateDisplay(isoDate);
        setFormData(prev => ({ 
            ...prev, 
            birth_date_iso: isoDate, 
            birth_date_display: display 
        }));
        
        if (isoDate) {
             const dateObj = new Date(isoDate);
             if (dateObj > new Date()) {
                 setErrors(prev => ({ ...prev, birth_date: 'Tanggal lahir tidak boleh di masa depan' }));
             } else {
                 setErrors(prev => ({ ...prev, birth_date: null }));
             }
        }
        setShowDatePicker(false);
    };

    const handleValueChange = (name, value) => {
        setFormData(prev => ({ ...prev, [name]: value }));
        if (errors[name]) {
            setErrors(prev => ({ ...prev, [name]: null }));
        }
    };

    const validateForm = () => {
        const newErrors = {};
        
        if (!formData.full_name.trim()) newErrors.full_name = "Nama pasien wajib diisi";
        if (!formData.nickname.trim()) newErrors.nickname = "Nama panggilan wajib diisi";
        
        if (!formData.birth_date_iso) {
            newErrors.birth_date = "Format tanggal tidak valid (dd/mm/yyyy)";
        } else {
            const dateObj = new Date(formData.birth_date_iso);
            if (dateObj > new Date()) newErrors.birth_date = "Tanggal lahir tidak boleh di masa depan";
        }

        if (!formData.gender) newErrors.gender = "Jenis kelamin wajib dipilih";
        if (!formData.phone.trim()) newErrors.phone = "Nomor HP wajib diisi";
        if (formData.phone_owner_mode === 'family') {
            if (!formData.phone_owner_name.trim()) newErrors.phone_owner_name = "Nama pemilik nomor wajib diisi";
            if (!formData.phone_owner_relation) newErrors.phone_owner_relation = "Hubungan wajib dipilih";
        }

        if (mode === 'add') {
            if (fetchingRM) {
                newErrors.medical_record_number = "No. Rekam Medis masih dimuat, mohon tunggu";
            } else if (!formData.medical_record_number || formData.medical_record_number === 'Loading...') {
                newErrors.medical_record_number = "No. Rekam Medis gagal dibuat, klik \"Coba lagi\"";
            }
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = async () => {
        if (!validateForm()) {
            toast({
                variant: "destructive",
                title: "Validasi Gagal",
                description: "Mohon lengkapi semua field yang wajib diisi."
            });
            return;
        }

        setLoading(true);
        let uploadedPath = null;
        let createdPatient = null;
        try {
            // Upload KTP baru (bucket privat, folder per klinik)
            if (ktpFile) {
                const { data: sessionData } = await supabase.auth.getSession();
                const clinicId = await getCachedClinicId(sessionData?.session?.user?.id);
                const ext = (ktpFile.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
                uploadedPath = `${clinicId}/${crypto.randomUUID()}.${ext}`;
                const { error: uploadError } = await supabase.storage
                    .from('patient-ktp')
                    .upload(uploadedPath, ktpFile, { contentType: ktpFile.type });
                if (uploadError) {
                    uploadedPath = null;
                    throw new Error(`Gagal upload KTP: ${uploadError.message}`);
                }
            }

            const payload = {
                medical_record_number: formData.medical_record_number,
                full_name: formData.full_name,
                nickname: formData.nickname,
                birth_date: formData.birth_date_iso,
                gender: formData.gender === 'L' ? 'Laki-laki' : 'Perempuan',
                phone: formData.phone,
                nik: formData.nik,
                address: formData.address,
                occupation: formData.occupation.trim() || null,
                religion: formData.religion || null,
                additional_info_option_id: (formData.additional_info_option_id && formData.additional_info_option_id !== 'none') ? formData.additional_info_option_id : null,
                status: formData.status,
                nickname_custom: true,
                referred_by_patient_id: formData.referred_by_patient_id || null
            };

            // Pemilik nomor HP: dikirim bila dipastikan (pasien sendiri / keluarga), atau bila sebelumnya pernah diisi
            // (supaya bisa dikosongkan lagi).
            if (formData.phone_owner_mode === 'family') {
                payload.phone_owner_name = formData.phone_owner_name.trim();
                payload.phone_owner_relation = formData.phone_owner_relation;
                payload.phone_owner_title = formData.phone_owner_title || 'Kak';
            } else if (formData.phone_owner_mode === 'self') {
                payload.phone_owner_name = null;
                payload.phone_owner_relation = 'sendiri';
                payload.phone_owner_title = null;
            } else if (mode === 'edit' && (patient?.phone_owner_name || patient?.phone_owner_relation)) {
                payload.phone_owner_name = null;
                payload.phone_owner_relation = null;
                payload.phone_owner_title = null;
            }

            // Kolom KTP hanya dikirim bila berubah, supaya data lama tidak tertimpa
            const originalKtpPath = mode === 'edit' ? (patient?.ktp_photo_path || null) : null;
            const finalKtpPath = ktpFile ? uploadedPath : ktpPath;
            if (mode === 'add' || finalKtpPath !== originalKtpPath) {
                payload.ktp_photo_path = finalKtpPath;
            }

            if (mode === 'add') {
                const { data: created, error } = await createPatient(payload);
                if (error) throw error;
                createdPatient = created;
                toast({ title: 'Data pasien baru berhasil disimpan.' });
            } else {
                // Panggilan hanya dikirim bila diubah di form ini, supaya form dengan data lama
                // tidak menimpa panggilan yang baru saja diisi di tempat lain.
                if (payload.nickname === (patient.nickname || '')) {
                    delete payload.nickname;
                    delete payload.nickname_custom;
                }
                const { error } = await updatePatient(patient.id, payload);
                if (error) throw error;
                toast({ title: 'Data pasien berhasil diperbarui.' });
            }
            // Hapus file KTP lama yang sudah diganti/dihapus
            if (originalKtpPath && originalKtpPath !== finalKtpPath) {
                await supabase.storage.from('patient-ktp').remove([originalKtpPath]);
            }
            await onSuccess(createdPatient);
            onClose();
        } catch (error) {
            console.error("Save error:", error);
            if (uploadedPath) {
                await supabase.storage.from('patient-ktp').remove([uploadedPath]);
            }
            toast({
                variant: "destructive",
                title: "Gagal Menyimpan",
                description: error.message || "Terjadi kesalahan saat menyimpan data."
            });
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async () => {
        setLoading(true);
        try {
            const { error } = await deletePatient(patient.id);
            if (error) throw error;
            toast({ title: 'Data pasien berhasil dihapus.' });
            onSuccess();
            onClose();
        } catch (error) {
             console.error("Delete error:", error);
             toast({
                variant: "destructive",
                title: "Gagal Menghapus",
                description: "Gagal menghapus pasien. Pastikan tidak ada data kritis terkait."
            });
        } finally {
            setLoading(false);
        }
    };

    const getDayName = () => {
        if (!formData.birth_date_iso) return '';
        try {
            const date = new Date(formData.birth_date_iso);
            return format(date, 'EEEE', { locale: id });
        } catch {
            return '';
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !loading && onClose()}>
            <DialogContent className="w-full h-full sm:h-auto max-w-full sm:max-w-2xl max-h-full sm:max-h-[90vh] overflow-hidden rounded-none sm:rounded-app shadow-lg p-0 gap-0 flex flex-col">
                <div className="sticky top-0 z-10 bg-white px-4 sm:px-6 py-4 sm:py-6 border-b border-slate-100 shrink-0">
                    <DialogHeader>
                        <DialogTitle className="text-lg sm:text-xl font-bold text-slate-900 pr-6">{mode === 'add' ? 'Tambah Pasien Baru' : 'Edit Data Pasien'}</DialogTitle>
                        <DialogDescription className="text-xs sm:text-sm text-slate-500">
                            Tanda * wajib diisi.
                        </DialogDescription>
                    </DialogHeader>
                </div>

                <div className="px-4 sm:px-6 py-4 space-y-5 overflow-y-auto flex-1">
                    {/* Row 1: RM & Status */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label className="text-sm font-medium text-slate-700">No. Rekam Medis</Label>
                            <div className="flex gap-2">
                                <Input
                                    value={fetchingRM ? 'Loading...' : (formData.medical_record_number || 'Gagal dibuat')}
                                    disabled
                                    className={cn(
                                        "bg-slate-50 font-mono text-slate-600 border-slate-200",
                                        !fetchingRM && mode === 'add' && !formData.medical_record_number && "text-red-500 border-red-200"
                                    )}
                                />
                                {mode === 'add' && !fetchingRM && !formData.medical_record_number && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="shrink-0"
                                        onClick={fetchNextRM}
                                    >
                                        Coba lagi
                                    </Button>
                                )}
                            </div>
                            {errors.medical_record_number && (
                                <p className="text-xs text-red-500 flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3" /> {errors.medical_record_number}
                                </p>
                            )}
                        </div>
                        <div className="space-y-2">
                             <Label className="text-sm font-medium text-slate-700">Status Pasien</Label>
                             <RadioGroup 
                                value={formData.status} 
                                onValueChange={(val) => handleValueChange('status', val)}
                                className="flex gap-4 pt-2.5"
                             >
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="aktif" id="st-aktif" className="text-app-accent border-slate-300" />
                                    <Label htmlFor="st-aktif" className="font-normal cursor-pointer text-sm text-slate-700">Aktif</Label>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="nonaktif" id="st-nonaktif" className="text-app-accent border-slate-300" />
                                    <Label htmlFor="st-nonaktif" className="font-normal cursor-pointer text-sm text-slate-500">Nonaktif</Label>
                                </div>
                             </RadioGroup>
                        </div>
                    </div>

                    {/* Row 2: Names */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="full_name" className="text-sm font-medium text-slate-700">Nama Lengkap <span className="text-red-500">*</span></Label>
                            <Input 
                                id="full_name" 
                                name="full_name"
                                value={formData.full_name}
                                onChange={handleInputChange}
                                placeholder="Contoh: Budi Santoso"
                                className={cn("px-3 py-2 border border-slate-300 rounded-app-sm focus:ring-2 focus:ring-app-accent-bright", errors.full_name ? "border-red-500 focus:ring-red-200" : "")}
                            />
                            {errors.full_name && <span className="text-xs text-red-500 font-medium">{errors.full_name}</span>}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="nickname" className="text-sm font-medium text-slate-700">Nama Panggilan <span className="text-red-500">*</span></Label>
                            <Input 
                                id="nickname" 
                                name="nickname"
                                value={formData.nickname}
                                onChange={handleInputChange}
                                placeholder="Contoh: Bapak Budi"
                                className={cn("px-3 py-2 border border-slate-300 rounded-app-sm focus:ring-2 focus:ring-app-accent-bright", errors.nickname ? "border-red-500 focus:ring-red-200" : "")}
                            />
                             {errors.nickname && <span className="text-xs text-red-500 font-medium">{errors.nickname}</span>}
                        </div>
                    </div>

                    {/* Row 3: Gender & DOB */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                             <Label className="text-sm font-medium text-slate-700">Jenis Kelamin <span className="text-red-500">*</span></Label>
                             <RadioGroup 
                                value={formData.gender} 
                                onValueChange={(val) => handleValueChange('gender', val)}
                                className="flex gap-6 pt-3"
                             >
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="L" id="g-l" className="text-app-accent border-slate-300" />
                                    <Label htmlFor="g-l" className="font-normal cursor-pointer text-sm text-slate-700">Laki-laki</Label>
                                </div>
                                <div className="flex items-center space-x-2">
                                    <RadioGroupItem value="P" id="g-p" className="text-app-accent border-slate-300" />
                                    <Label htmlFor="g-p" className="font-normal cursor-pointer text-sm text-slate-700">Perempuan</Label>
                                </div>
                             </RadioGroup>
                             {errors.gender && <span className="text-xs text-red-500 font-medium">{errors.gender}</span>}
                        </div>

                        <div className="space-y-2 relative">
                            <Label className="text-sm font-medium text-slate-700">Tanggal Lahir <span className="text-red-500">*</span></Label>
                            <div className="flex gap-2">
                                <Input 
                                    name="birth_date_display"
                                    value={formData.birth_date_display}
                                    onChange={handleInputChange}
                                    placeholder="dd/mm/yyyy"
                                    className={cn("flex-1", errors.birth_date ? "border-red-500 focus:ring-red-200" : "")}
                                />
                                <Button 
                                    type="button" 
                                    variant="outline" 
                                    className="px-3 border-slate-300 text-slate-500"
                                    onClick={() => setShowDatePicker(!showDatePicker)}
                                >
                                    <CalendarIcon className="w-4 h-4" />
                                </Button>
                            </div>
                            {formData.birth_date_iso && !errors.birth_date && (
                                <div className="text-xs text-slate-500 mt-1 font-medium bg-slate-50 px-2 py-1 rounded w-fit">
                                    {getDayName()}, {formData.birth_date_display} ({calculateAge(formData.birth_date_iso)} tahun)
                                </div>
                            )}
                            {errors.birth_date && <span className="text-xs text-red-500 font-medium">{errors.birth_date}</span>}

                            {showDatePicker && (
                                <div className="fixed inset-0 z-[100] flex items-center justify-center">
                                    <div
                                        className="absolute inset-0 bg-black/20"
                                        onClick={() => setShowDatePicker(false)}
                                    />

                                    <div className="relative bg-white shadow-2xl rounded-app border border-slate-200 p-2">
                                        <DatePicker
                                            value={formData.birth_date_iso}
                                            onChange={handleDateSelect}
                                            onClose={() => setShowDatePicker(false)}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <Nanti><div className="space-y-5">
                    {/* Row 4: Phone & NIK */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="phone" className="text-sm font-medium text-slate-700">Nomor HP / WhatsApp <span className="text-red-500">*</span></Label>
                            <Input 
                                id="phone" 
                                name="phone"
                                value={formData.phone}
                                onChange={handleInputChange}
                                placeholder="08xxxxxxxxxx"
                                className={cn(errors.phone ? "border-red-500 focus:ring-red-200" : "")}
                            />
                            {errors.phone && <span className="text-xs text-red-500 font-medium">{errors.phone}</span>}
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="nik" className="text-sm font-medium text-slate-700">NIK (Opsional)</Label>
                            <Input 
                                id="nik" 
                                name="nik"
                                value={formData.nik}
                                onChange={handleInputChange}
                                placeholder="16 digit NIK"
                            />
                        </div>
                    </div>

                    {/* Row 4b: Pemilik nomor HP (nomor milik keluarga yang mendaftarkan, bukan pasien sendiri) */}
                    <div className="space-y-3 rounded-app border border-slate-200 p-3">
                        <div className="flex items-center gap-1.5">
                            <Label className="text-sm font-medium text-slate-700">Pemilik Nomor HP</Label>
                            <InfoTip>Pilih "Keluarga" bila nomor milik keluarga, agar agent menyapa pemilik nomor. Tekan lagi untuk mengosongkan.</InfoTip>
                        </div>
                        <div className="flex gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant={formData.phone_owner_mode === 'self' ? 'default' : 'outline'}
                                onClick={() => handleValueChange('phone_owner_mode', formData.phone_owner_mode === 'self' ? '' : 'self')}
                            >
                                Pasien sendiri
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant={formData.phone_owner_mode === 'family' ? 'default' : 'outline'}
                                onClick={() => handleValueChange('phone_owner_mode', formData.phone_owner_mode === 'family' ? '' : 'family')}
                            >
                                Keluarga
                            </Button>
                        </div>
                        {formData.phone_owner_mode === '' && (
                            <p className="text-xs text-amber-600">Agent akan bertanya sekali siapa yang chat.</p>
                        )}
                        {formData.phone_owner_mode === 'family' && (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="space-y-2">
                                    <Label htmlFor="phone_owner_name" className="text-sm font-medium text-slate-700">Nama Pemilik Nomor <span className="text-red-500">*</span></Label>
                                    <Input
                                        id="phone_owner_name"
                                        name="phone_owner_name"
                                        value={formData.phone_owner_name}
                                        onChange={handleInputChange}
                                        placeholder="mis. Dewi"
                                        className={cn(errors.phone_owner_name ? "border-red-500 focus:ring-red-200" : "")}
                                    />
                                    {errors.phone_owner_name && <span className="text-xs text-red-500 font-medium">{errors.phone_owner_name}</span>}
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-sm font-medium text-slate-700">Hubungan dengan Pasien <span className="text-red-500">*</span></Label>
                                    <Select
                                        value={formData.phone_owner_relation}
                                        onValueChange={(val) => {
                                            handleValueChange('phone_owner_relation', val);
                                            const title = PHONE_OWNER_DEFAULT_TITLE[val];
                                            if (title) handleValueChange('phone_owner_title', title);
                                        }}
                                    >
                                        <SelectTrigger className={cn("border-slate-300", errors.phone_owner_relation ? "border-red-500" : "")}>
                                            <SelectValue placeholder="Pilih hubungan..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {PHONE_OWNER_RELATIONS.map(r => (
                                                <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {errors.phone_owner_relation && <span className="text-xs text-red-500 font-medium">{errors.phone_owner_relation}</span>}
                                </div>
                                <div className="space-y-2">
                                    <Label className="text-sm font-medium text-slate-700">Sapaan di WhatsApp</Label>
                                    <Select
                                        value={formData.phone_owner_title}
                                        onValueChange={(val) => handleValueChange('phone_owner_title', val)}
                                    >
                                        <SelectTrigger className="border-slate-300">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {['Kak', 'Ibu', 'Bapak'].map(t => (
                                                <SelectItem key={t} value={t}>{t}</SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Row 5: Info Tambahan */}
                    <div className="space-y-2">
                        <Label className="text-sm font-medium text-slate-700">Info Tambahan (Opsional)</Label>
                        <Select 
                            value={formData.additional_info_option_id} 
                            onValueChange={(val) => handleValueChange('additional_info_option_id', val)}
                        >
                            <SelectTrigger className="border-slate-300">
                                <SelectValue placeholder="Pilih info tambahan..." />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="none">- Tidak Ada -</SelectItem>
                                {additionalInfoOptions.map(opt => (
                                    <SelectItem key={opt.id} value={opt.id}>{opt.label}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    {/* Row 5b: Referral */}
                    <div className="space-y-2">
                        <Label className="text-sm font-medium text-slate-700 flex items-center gap-1">
                            <Gift className="w-3.5 h-3.5 text-amber-500" />
                            Direferensikan oleh Pasien (Opsional)
                        </Label>
                        <Popover open={referrerPopoverOpen} onOpenChange={setReferrerPopoverOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    type="button"
                                    variant="outline"
                                    role="combobox"
                                    className="w-full justify-between font-normal border-slate-300"
                                >
                                    {selectedReferrer ? (
                                        <span className="break-words sm:truncate">
                                            {selectedReferrer.full_name}
                                            {selectedReferrer.medical_record_number ? ` · ${selectedReferrer.medical_record_number}` : ''}
                                        </span>
                                    ) : (
                                        <span className="text-slate-500">Cari nama / no. HP pasien lama...</span>
                                    )}
                                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                <Command shouldFilter={false}>
                                    <CommandInput
                                        placeholder="Ketik nama atau no. HP..."
                                        value={referrerQuery}
                                        onValueChange={setReferrerQuery}
                                    />
                                    <CommandList>
                                        {referrerSearching && (
                                            <div className="py-4 flex justify-center">
                                                <Loader2 className="w-4 h-4 animate-spin text-slate-500" />
                                            </div>
                                        )}
                                        {!referrerSearching && referrerQuery.trim().length < 2 && (
                                            <div className="py-4 px-3 text-xs text-slate-500 text-center">
                                                Ketik minimal 2 huruf untuk mencari
                                            </div>
                                        )}
                                        {!referrerSearching && referrerQuery.trim().length >= 2 && referrerResults.length === 0 && (
                                            <CommandEmpty>Pasien tidak ditemukan.</CommandEmpty>
                                        )}
                                        <CommandGroup>
                                            {referrerResults.map(p => (
                                                <CommandItem key={p.id} value={p.id} onSelect={() => handleSelectReferrer(p)}>
                                                    <div className="flex flex-col">
                                                        <span className="text-sm">{p.full_name}</span>
                                                        <span className="text-xs text-slate-500">
                                                            {p.phone || '-'}{p.medical_record_number ? ` · ${p.medical_record_number}` : ''}
                                                        </span>
                                                    </div>
                                                </CommandItem>
                                            ))}
                                        </CommandGroup>
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
                        {selectedReferrer && (
                            <button
                                type="button"
                                onClick={handleClearReferrer}
                                className="text-xs text-red-500 hover:underline flex items-center gap-0.5"
                            >
                                <X className="w-3 h-3" /> Hapus pilihan referral
                            </button>
                        )}
                        <p className="text-xs text-slate-500">
                            Pasien lama mendapat reward setelah terapi pertama selesai.
                        </p>
                    </div>

                    {/* Pekerjaan & Agama */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="occupation" className="text-sm font-medium text-slate-700">Pekerjaan (Opsional)</Label>
                            <Input
                                id="occupation"
                                name="occupation"
                                value={formData.occupation}
                                onChange={handleInputChange}
                                placeholder="Contoh: Karyawan swasta"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-sm font-medium text-slate-700">Agama (Opsional)</Label>
                            <Select
                                value={formData.religion}
                                onValueChange={(val) => handleValueChange('religion', val)}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Pilih Agama" />
                                </SelectTrigger>
                                <SelectContent>
                                    {RELIGION_OPTIONS.map(r => (
                                        <SelectItem key={r} value={r}>{r}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Row 6: Address */}
                    <div className="space-y-2">
                        <Label htmlFor="address" className="text-sm font-medium text-slate-700">Alamat Lengkap</Label>
                        <Textarea 
                            id="address" 
                            name="address"
                            value={formData.address}
                            onChange={handleInputChange}
                            placeholder="Jalan, No Rumah, RT/RW, Kelurahan, Kecamatan..."
                            className="h-20 border-slate-300 focus:ring-2 focus:ring-app-accent-bright rounded-app-sm resize-none"
                        />
                    </div>

                    {/* Foto KTP */}
                    <div className="space-y-2">
                        <Label htmlFor="ktp" className="text-sm font-medium text-slate-700">Foto KTP (Opsional)</Label>
                        {(ktpFile || ktpPath) ? (
                            <div className="flex items-start gap-3">
                                <div className="relative w-full max-w-xs">
                                    {ktpPreview ? (
                                        <img src={ktpPreview} alt="Foto KTP" className="rounded-md border max-h-48 object-contain" loading="lazy" decoding="async" />
                                    ) : (
                                        <div className="flex items-center justify-center h-24 rounded-md border text-slate-500">
                                            <Loader2 className="h-4 w-4 animate-spin" />
                                        </div>
                                    )}
                                    <Button
                                        type="button"
                                        size="icon"
                                        variant="destructive"
                                        className="absolute top-1 right-1 h-6 w-6"
                                        onClick={() => { setKtpFile(null); setKtpPath(null); }}
                                    >
                                        <X className="h-3 w-3" />
                                    </Button>
                                </div>
                                <label htmlFor="ktp" className="text-xs text-app-accent cursor-pointer hover:underline pt-1">Ganti</label>
                            </div>
                        ) : (
                            <label
                                htmlFor="ktp"
                                className="flex items-center justify-center gap-2 border-2 border-dashed rounded-md p-4 text-sm text-slate-500 cursor-pointer hover:bg-slate-50"
                            >
                                <Upload className="h-4 w-4" /> Pilih gambar KTP (maks. 5 MB)
                            </label>
                        )}
                        <input id="ktp" type="file" accept="image/*" className="hidden" onChange={handleKtpChange} />
                    </div>
                    </div></Nanti>
                </div>

                <div className="sticky bottom-0 shrink-0 px-4 sm:px-6 py-3 sm:py-4 border-t border-slate-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 bg-white sm:bg-slate-50/50">
                    {mode === 'edit' ? (
                        <div className="flex justify-start">
                             {!showDeleteConfirm ? (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    className="text-red-600 hover:text-red-700 hover:bg-red-50 w-full sm:w-auto justify-center sm:justify-start"
                                    onClick={() => setShowDeleteConfirm(true)}
                                    disabled={loading}
                                >
                                    <Trash2 className="w-4 h-4 mr-2" /> Hapus Pasien
                                </Button>
                             ) : (
                                 <div className="flex items-center gap-2 bg-red-50 p-1 rounded-app-sm border border-red-100 animate-in fade-in zoom-in duration-200 w-full sm:w-auto">
                                     <span className="text-xs text-red-700 font-medium px-2">Yakin hapus?</span>
                                     <Button size="sm" variant="destructive" onClick={handleDelete} disabled={loading}>{loading ? '...' : 'Ya, Hapus'}</Button>
                                     <Button size="sm" variant="ghost" onClick={() => setShowDeleteConfirm(false)} disabled={loading} className="text-slate-600 hover:text-slate-800">Batal</Button>
                                 </div>
                             )}
                        </div>
                    ) : (
                        <div className="hidden sm:block"></div>
                    )}

                    <div className="flex gap-3">
                        <Button type="button" variant="outline" onClick={onClose} disabled={loading} className="flex-1 sm:flex-none px-6">Batal</Button>
                        <Button type="button" onClick={handleSubmit} disabled={loading || fetchingRM} className="flex-1 sm:flex-none bg-app-accent hover:bg-app-accent-hover text-white px-6">
                            {loading && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                            {mode === 'add' ? 'Simpan Pasien' : 'Simpan Perubahan'}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default PatientModal;