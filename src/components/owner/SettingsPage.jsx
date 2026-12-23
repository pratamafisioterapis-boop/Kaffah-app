import { useLocation } from 'react-router-dom';
import React, { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Plus, Trash2, Save, Loader2, Edit2, AlertCircle,
  Package, MessageCircle, Clock, Gift, CalendarCheck, UserCog,
  Check, ClipboardPaste, BookOpen, Image as ImageIcon,
  FileText, Upload, X, Tag, FolderTree, Building, HardDrive, FileSpreadsheet,
  ChevronRight, Mail, Globe, LayoutTemplate, MapPin, Wand2, ClipboardList
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Switch } from "@/components/ui/switch";
import { getPatientInfoOptions, createPatientInfoOption, updatePatientInfoOption, deletePatientInfoOption, getOperationalOptions, createOperationalOption, updateOperationalOption, deleteOperationalOption, getCachedClinicId, getBankAccountsWithBalance } from '@/lib/api';
import { Palette, Wallet, CreditCard, Share2, Users as UsersIcon, Package as PackageIcon, ChevronLeft as BackIcon, Search as SearchIcon } from 'lucide-react';
import DesignStyleManager from '@/components/owner/DesignStyleManager';
import ServiceRateManager from '@/components/owner/ServiceRateManager';
import SoapFirstSettingsPanel from '@/components/owner/SoapFirstSettingsPanel';
import { useSoapFirstSettings } from '@/hooks/useSoapFirst';
import PriceCatalogManager from '@/components/owner/PriceCatalogManager';
import { supabase } from '@/lib/customSupabaseClient';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";

// Import Managers
import AccountingCategoryManager from '@/components/owner/AccountingCategoryManager';
import MediaAssetManager from '@/components/owner/MediaAssetManager';
import MediaAssetGallery from '@/components/owner/MediaAssetGallery';
import WhatsAppSettings from '@/components/owner/WhatsAppSettings';
import DiagnosisServiceManager from '@/components/owner/DiagnosisServiceManager';
import CaseExplanationReviewManager from '@/components/owner/CaseExplanationReviewManager';
import SubjectiveTemplateManager from '@/components/owner/SubjectiveTemplateManager';
import AccountClinicManager from '@/components/owner/AccountClinicManager';
import DomainSettingsManager from '@/components/owner/DomainSettingsManager';
import ClinicOperatingHoursSettings from '@/components/owner/ClinicOperatingHoursSettings';
import ClinicTimezoneSettings from '@/components/owner/ClinicTimezoneSettings';
import LandingPageManager from '@/components/owner/LandingPageManager';
import OwnerBankAccountManager from '@/components/owner/OwnerBankAccountManager';
import TherapistEmailNotifSettings from '@/components/owner/TherapistEmailNotifSettings';
import GoogleDriveSettings from '@/components/owner/GoogleDriveSettings';
import GoogleContactsSettings from '@/components/owner/GoogleContactsSettings';
import GoogleSheetsSettings from '@/components/owner/GoogleSheetsSettings';
import GoogleReviewSettings from '@/components/owner/GoogleReviewSettings';
import GoogleBusinessSettings from '@/components/owner/GoogleBusinessSettings';
import FeedbackQuestionnaireSettings from '@/components/owner/FeedbackQuestionnaireSettings';
import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';
import TherapistDriveUploadsManager from '@/components/owner/TherapistDriveUploadsManager';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { useTherapistLeaveRequestEnabled } from '@/hooks/useTherapistLeaveRequests';
import PageHero from '@/components/shared/PageHero';

// --- Dedicated Discount Type Manager ---
const DiscountTypeManager = () => {
  const { toast } = useToast();
  // State Initialization as requested
  const [discountTypes, setDiscountTypes] = useState([]);
  const [discountTypeForm, setDiscountTypeForm] = useState({ label: '', discount_value_type: 'nominal', discount_value: '' });
  const [editingDiscountType, setEditingDiscountType] = useState(null);
  const [showDiscountTypeModal, setShowDiscountTypeModal] = useState(false);
  
  const [loading, setLoading] = useState(true);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [togglingId, setTogglingId] = useState(null);

  // Fetch on mount
  useEffect(() => {
    fetchDiscountTypes();
  }, []);

  const fetchDiscountTypes = async () => {
    setLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id;
      const userRow = { clinic_id: await getCachedClinicId(userId) };

      const { data, error } = await supabase
        .from('operational_options')
        .select('id, category, label, is_active, created_at, discount_value_type, discount_value, is_referral_reward')
        .eq('category', 'discount_type')
        .eq('clinic_id', userRow?.clinic_id)
        .order('created_at', { ascending: true });

      if (error) throw error;

      setDiscountTypes(data || []);
    } catch (error) {
      console.error("❌ Error fetching discount types:", error);
      toast({ variant: "destructive", title: "Gagal", description: "Gagal memuat jenis diskon." });
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDiscountType = async () => {
    const labelTrimmed = discountTypeForm.label.trim();
    if (!labelTrimmed) {
      toast({ variant: "destructive", title: "Validasi Gagal", description: "Nama label tidak boleh kosong." });
      return;
    }

    const valueNumber = parseFloat(discountTypeForm.discount_value);
    if (!discountTypeForm.discount_value || isNaN(valueNumber) || valueNumber <= 0) {
      toast({ variant: "destructive", title: "Validasi Gagal", description: "Nilai diskon harus diisi dan lebih besar dari 0." });
      return;
    }
    if (discountTypeForm.discount_value_type === 'percentage' && valueNumber > 100) {
      toast({ variant: "destructive", title: "Validasi Gagal", description: "Persentase diskon tidak boleh lebih dari 100." });
      return;
    }

    setIsProcessing(true);

    const payload = {
      category: 'discount_type',
      label: labelTrimmed,
      discount_value_type: discountTypeForm.discount_value_type,
      discount_value: valueNumber
    };

    try {
      if (editingDiscountType) {
        // UPDATE
        
        const { data, error } = await supabase
          .from('operational_options')
          .update(payload)
          .eq('id', editingDiscountType.id)
          .select()
          .single();

        if (error) throw error;
        
        toast({ title: 'Jenis diskon diperbarui.' });
        setDiscountTypes(prev => prev.map(item => item.id === editingDiscountType.id ? data : item));
      } else {
        // INSERT

        const { data: sessionData } = await supabase.auth.getSession();
        const userId = sessionData?.session?.user?.id;
        const userRow = { clinic_id: await getCachedClinicId(userId) };

        const { data, error } = await supabase
          .from('operational_options')
          .insert({ ...payload, is_active: true, clinic_id: userRow?.clinic_id })
          .select()
          .single();

        if (error) throw error;

        toast({ title: 'Jenis diskon ditambahkan.' });
        setDiscountTypes(prev => [...prev, data]);
      }
      setShowDiscountTypeModal(false);
      setDiscountTypeForm({ label: '', discount_value_type: 'nominal', discount_value: '' });
      setEditingDiscountType(null);
    } catch (error) {
      console.error("❌ Save failed:", error);
      toast({ variant: "destructive", title: "Gagal Menyimpan", description: error.message });
    } finally {
      setIsProcessing(false);
    }
  };

  // Nonaktif = tidak bisa dipilih lagi di rekap harian; rekap lama tidak berubah.
  const handleToggleActive = async (item, isActive) => {
    setTogglingId(item.id);
    try {
      const { data, error } = await supabase
        .from('operational_options')
        .update({ is_active: isActive })
        .eq('id', item.id)
        .select()
        .single();
      if (error) throw error;
      setDiscountTypes(prev => prev.map(d => d.id === item.id ? data : d));
      toast({ title: `${item.label} ${isActive ? 'diaktifkan' : 'dinonaktifkan'}` });
    } catch (error) {
      console.error('Gagal mengubah status jenis diskon:', error);
      toast({ variant: "destructive", title: `Status ${item.label} gagal diubah`, description: error.message });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteDiscountType = async () => {
    if (!editingDiscountType) return;
    
    setIsProcessing(true);

    try {
      const { error } = await supabase
        .from('operational_options')
        .delete()
        .eq('id', editingDiscountType.id);

      if (error) throw error;

      toast({ title: 'Jenis diskon dihapus.' });
      setDiscountTypes(prev => prev.filter(item => item.id !== editingDiscountType.id));
      setIsDeleteOpen(false);
      setEditingDiscountType(null);
    } catch (error) {
      console.error("❌ Delete failed:", error);
      toast({ variant: "destructive", title: "Gagal Menghapus", description: error.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const openAdd = () => {
    setEditingDiscountType(null);
    setDiscountTypeForm({ label: '', discount_value_type: 'nominal', discount_value: '' });
    setShowDiscountTypeModal(true);
  };

  const openEdit = (item) => {
    setEditingDiscountType(item);
    setDiscountTypeForm({
      label: item.label,
      discount_value_type: item.discount_value_type || 'nominal',
      discount_value: item.discount_value ?? ''
    });
    setShowDiscountTypeModal(true);
  };

  const openDelete = (item) => {
    setEditingDiscountType(item);
    setIsDeleteOpen(true);
  };

  return (
    <div className="bg-white rounded-app shadow-sm border border-slate-200 overflow-hidden mt-6">
      <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Jenis Diskon</h2>
          <p className="text-sm text-slate-500">Mis. Promo Merdeka, Diskon Teman.</p>
        </div>
        <Button onClick={openAdd} className="bg-app-accent hover:bg-app-accent-hover">
          <Plus className="w-4 h-4 mr-2" />
          Tambah Baru
        </Button>
      </div>

      <div className="p-6">
        <div className="space-y-2 max-h-[500px] overflow-y-auto pr-2">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-slate-300" /></div>
          ) : discountTypes.length === 0 ? (
            <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-app-sm border border-dashed border-slate-200">
              <p>Belum ada opsi diskon yang tersedia.</p>
              <Button variant="link" onClick={openAdd} className="text-app-accent mt-2">Tambahkan opsi pertama</Button>
            </div>
          ) : (
            discountTypes.map((opt) => {
              const aktif = opt.is_active !== false;
              return (
              <motion.div
                key={opt.id}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="group flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-4 rounded-app-sm border border-slate-100 bg-white hover:border-slate-300 [@media(hover:hover)_and_(pointer:fine)]:hover:shadow-sm transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200"
              >
                <div className="flex flex-col">
                  <span className={`font-medium ml-2 ${aktif ? 'text-slate-700' : 'text-slate-500'}`}>{opt.label}</span>
                  {opt.discount_value != null && (
                    <span className={`text-xs ml-2 tabular-nums ${aktif ? 'text-app-accent' : 'text-slate-500'}`}>
                      {opt.discount_value_type === 'percentage'
                        ? `${opt.discount_value}%`
                        : `Rp${new Intl.NumberFormat('id-ID').format(opt.discount_value)}`}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-4 pl-2 sm:pl-0">
                  {/* Reward referral dibuat otomatis oleh sistem, jadi tidak punya saklar. */}
                  {opt.is_referral_reward ? <span /> : (
                    <label className="flex min-h-[40px] cursor-pointer items-center gap-2 text-sm text-slate-600">
                      <Switch
                        checked={aktif}
                        disabled={togglingId === opt.id}
                        onCheckedChange={(v) => handleToggleActive(opt, v)}
                        aria-label={`Aktifkan ${opt.label}`}
                      />
                      <span className="w-16">{aktif ? 'Aktif' : 'Nonaktif'}</span>
                    </label>
                  )}
                <div className="flex items-center gap-2 opacity-100 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <Button variant="ghost" size="icon" aria-label={`Edit ${opt.label}`} onClick={() => openEdit(opt)} className="h-8 w-8 text-slate-500 hover:text-app-accent hover:bg-app-soft">
                    <Edit2 className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label={`Hapus ${opt.label}`} onClick={() => openDelete(opt)} className="h-8 w-8 text-slate-500 hover:text-red-600 hover:bg-red-50">
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
                </div>
              </motion.div>
              );
            })
          )}
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Dialog open={showDiscountTypeModal} onOpenChange={setShowDiscountTypeModal}>
        <DialogContent aria-describedby={undefined} className="sm:max-w-[425px]">
          <DialogHeader><DialogTitle>{editingDiscountType ? 'Edit' : 'Tambah'} Jenis Diskon</DialogTitle></DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-slate-700">Nama Label Diskon</label>
              <Input
                value={discountTypeForm.label}
                onChange={(e) => setDiscountTypeForm({ ...discountTypeForm, label: e.target.value })}
                placeholder="Contoh: Promo Agustusan"
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-slate-700">Tipe Diskon</label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDiscountTypeForm({ ...discountTypeForm, discount_value_type: 'nominal' })}
                  className={`flex-1 py-2 px-3 rounded-md border text-sm font-medium transition-colors ${
                    discountTypeForm.discount_value_type === 'nominal'
                      ? 'bg-app-accent border-app-accent text-white'
                      : 'bg-white border-slate-300 text-slate-600 hover:border-slate-400'
                  }`}
                >
                  Nominal (Rp)
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountTypeForm({ ...discountTypeForm, discount_value_type: 'percentage' })}
                  className={`flex-1 py-2 px-3 rounded-md border text-sm font-medium transition-colors ${
                    discountTypeForm.discount_value_type === 'percentage'
                      ? 'bg-app-accent border-app-accent text-white'
                      : 'bg-white border-slate-300 text-slate-600 hover:border-slate-400'
                  }`}
                >
                  Persentase (%)
                </button>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-sm font-medium text-slate-700">
                Nilai Diskon {discountTypeForm.discount_value_type === 'percentage' ? '(%)' : '(Rp)'}
              </label>
              <Input
                type="number"
                min="0"
                max={discountTypeForm.discount_value_type === 'percentage' ? 100 : undefined}
                value={discountTypeForm.discount_value}
                onChange={(e) => setDiscountTypeForm({ ...discountTypeForm, discount_value: e.target.value })}
                placeholder={discountTypeForm.discount_value_type === 'percentage' ? 'Contoh: 10' : 'Contoh: 50000'}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDiscountTypeModal(false)}>Batal</Button>
            <Button onClick={handleSaveDiscountType} disabled={isProcessing} className="bg-app-accent hover:bg-app-accent-hover">
              {isProcessing && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Simpan
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Modal */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-5 h-5" />
              Konfirmasi Hapus
            </DialogTitle>
            <DialogDescription>
              Hapus opsi "{editingDiscountType?.label}"?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>Batal</Button>
            <Button onClick={handleDeleteDiscountType} disabled={isProcessing} className="bg-red-600 hover:bg-red-700">
              {isProcessing && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
              Hapus
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

// --- Generic Option Manager for other tabs ---
const OptionManager = ({ title, category, description, isLegacy = false }) => {
  const { toast } = useToast();
  const [options, setOptions] = useState([]);
  const [expandedIds, setExpandedIds] = useState([]);
  const toggleExpand = (id) => {
  setExpandedIds(prev =>
    prev.includes(id)
      ? prev.filter(item => item !== id)
      : [...prev, id]
  );
};
    const [loading, setLoading] = useState(true);
  const [parentOptions, setParentOptions] = useState([]);
  
  // Dialog States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  
  // Selection State
  const [selectedOption, setSelectedOption] = useState(null);
  const [formData, setFormData] = useState({
    label: '',
    session_count: '',
    validity_days: '',
    bank_account_id: '',
    is_homecare: false
  });
  const [pasteContent, setPasteContent] = useState("");
  const [bankAccounts, setBankAccounts] = useState([]);

  const isPackageType = category === 'tipe_paket';
  const isPaymentMethodType = category === 'payment_method';

  useEffect(() => {
    fetchOptions();
  }, [category]);
  useEffect(() => {
  if (category === 'diagnosa') {
    fetchParentServices();
  }
  if (category === 'payment_method') {
    fetchBankAccounts();
  }
}, [category]);

  const fetchBankAccounts = async () => {
    const result = await getBankAccountsWithBalance();
    if (result.data) setBankAccounts(result.data);
  };

  const fetchOptions = async () => {
    setLoading(true);
    let result;
    if (isLegacy) {
      result = await getPatientInfoOptions();
    } else {
      result = await getOperationalOptions(category);
    }
    
    if (result.data) {
      setOptions(result.data);
    } else {
      toast({ variant: "destructive", title: "Gagal memuat data", description: result.error?.message });
    }
    setLoading(false);
  };
  const fetchParentServices = async () => {
  const result = await getOperationalOptions('service');
  
  if (result.data) {
    setParentOptions(result.data);
  } else {
    toast({
      variant: "destructive",
      title: "Gagal",
      description: "Gagal memuat daftar Service."
    });
  }
};

  const openAddDialog = () => {
    setFormData({ label: '', session_count: '', validity_days: '', bank_account_id: '', is_homecare: false });
    setIsAddOpen(true);
  };

  const openEditDialog = (option) => {
    setSelectedOption(option);
    setFormData({
      label: option.label,
      session_count: option.session_count || '',
      validity_days: option.validity_days || '',
      bank_account_id: option.bank_account_id || '',
      is_homecare: !!option.is_homecare
    });
    setIsEditOpen(true);
  };

  const openDeleteDialog = (option) => {
    setSelectedOption(option);
    setIsDeleteOpen(true);
  };

  const handleSave = async (isEdit = false) => {
    if (!formData.label.trim()) {
      toast({
        variant: "destructive",
        title: "Validasi Gagal",
        description: "Nama opsi tidak boleh kosong."
      });
      return;
    }

    if (category === 'diagnosa' && !formData.parent_id) {
      toast({
        variant: "destructive",
        title: "Validasi Gagal",
        description: "Parent Service wajib dipilih."
      });
      return;
    }

    setIsProcessing(true);
    let result;
    const extraData = {
      ...(isPackageType && {
        session_count: parseInt(formData.session_count),
        validity_days: parseInt(formData.validity_days),
        is_homecare: !!formData.is_homecare
      }),

      ...(category === 'diagnosa' && {
        parent_id: formData.parent_id || null
      }),

      ...(isPaymentMethodType && {
        bank_account_id: formData.bank_account_id || null
      })
    };

    try {
      if (isEdit) {
        if (isLegacy) {
          result = await updatePatientInfoOption(selectedOption.id, formData.label.trim());
        } else {
          result = await updateOperationalOption(selectedOption.id, formData.label.trim(), extraData);
        }
      } else {
        if (isLegacy) {
          result = await createPatientInfoOption(formData.label.trim());
        } else {
          result = await createOperationalOption(category, formData.label.trim(), extraData);
        }
      }

      if (result.error) throw result.error;

      toast({ title: isEdit ? "Berhasil Diperbarui" : "Berhasil Ditambahkan" });

      if (isEdit) {
        setOptions(options.map(opt => opt.id === selectedOption.id ? result.data : opt));
        setIsEditOpen(false);
      } else {
        setOptions([...options, result.data]);
        setIsAddOpen(false);
      }
      setFormData({ label: '', session_count: '', validity_days: '', is_homecare: false });

    } catch (error) {
      toast({ variant: "destructive", title: "Gagal Menyimpan", description: error.message || "Terjadi kesalahan sistem." });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedOption) return;
    setIsProcessing(true);
    let result;
    try {
      if (isLegacy) {
        result = await deletePatientInfoOption(selectedOption.id);
      } else {
        result = await deleteOperationalOption(selectedOption.id);
      }

      if (result.error) throw result.error;

      toast({ title: 'Opsi telah dihapus dari sistem.' });
      setOptions(options.filter(opt => opt.id !== selectedOption.id));
      setIsDeleteOpen(false);
    } catch (error) {
      toast({ variant: "destructive", title: "Gagal Menghapus", description: "Mungkin opsi ini sedang digunakan pada data lain." });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleBulkPaste = async () => {
    if (!pasteContent.trim()) {
      toast({ variant: "destructive", title: "Gagal", description: "Konten paste kosong." });
      return;
    }

    setIsProcessing(true);
    try {
      const lines = pasteContent.split(/\r?\n/).map(l => l.trim()).filter(l => l);
      const uniqueLines = [...new Set(lines)];
      const existingLabels = options.map(o => o.label.toLowerCase());
      const newItems = uniqueLines.filter(l => !existingLabels.includes(l.toLowerCase()));

      if (newItems.length === 0) {
        toast({ title: 'Semua item sudah ada atau duplikat.' });
        setIsProcessing(false);
        return;
      }

      const promises = newItems.map(label => {
         if (isLegacy) return createPatientInfoOption(label);
         return createOperationalOption(category, label, {});
      });

      await Promise.all(promises);
      await fetchOptions();
      
      toast({ title: `${newItems.length} item ditambahkan` });
      setPasteContent("");
      setIsPasteOpen(false);

    } catch (err) {
      toast({ variant: "destructive", title: "Gagal", description: "Gagal memproses data." });
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="bg-white rounded-app shadow-sm border border-slate-200 overflow-hidden mt-6">
      <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-800">{title}</h2>
          <p className="text-sm text-slate-500">{description}</p>
        </div>
        <div className="flex gap-2">
          {!isPackageType && (
            <Button variant="outline" onClick={() => setIsPasteOpen(true)} className="text-slate-600 hover:text-app-accent">
              <ClipboardPaste className="w-4 h-4 mr-2" />
              Paste Banyak
            </Button>
          )}
          <Button onClick={openAddDialog} className="bg-app-accent hover:bg-app-accent-hover">
            <Plus className="w-4 h-4 mr-2" />
            Tambah Baru
          </Button>
        </div>
      </div>

      <div className="p-6">
        <div className="space-y-2 max-h-[500px] overflow-y-auto pr-2">
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-slate-300" /></div>
          ) : options.length === 0 ? (
            <div className="text-center py-12 text-slate-500 bg-slate-50 rounded-app-sm border border-dashed border-slate-200">
              <p>Belum ada opsi yang tersedia.</p>
              <Button variant="link" onClick={openAddDialog} className="text-app-accent mt-2">Tambahkan opsi pertama</Button>
            </div>
          ) : category === 'diagnosa' ? (

  parentOptions.map((service) => {
    const diagnosaList = options.filter(
      (opt) => opt.parent_id === service.id
    );

    if (diagnosaList.length === 0) return null;

    const isExpanded = expandedIds.includes(service.id);

    return (
      <div key={service.id} className="border rounded-app-sm overflow-hidden">

        {/* HEADER SERVICE */}
        <div
          onClick={() => toggleExpand(service.id)}
          className="flex justify-between items-center p-4 bg-slate-100 cursor-pointer hover:bg-slate-200 transition"
        >
          <span className="font-semibold text-slate-800">
            {service.label}
          </span>
          <span className="text-sm text-slate-500">
            {isExpanded ? '▲' : '▼'}
          </span>
        </div>

        {/* LIST DIAGNOSA */}
        {isExpanded && (
          <div className="divide-y">
            {diagnosaList.map((opt) => (
              <motion.div
                key={opt.id}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-between p-3 bg-white hover:bg-slate-50"
              >
                <span className="text-slate-700 ml-4">
                  {opt.label}
                </span>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openEditDialog(opt)}
                    className="h-8 w-8 text-slate-500 hover:text-app-accent"
                  >
                    <Edit2 className="w-4 h-4" />
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openDeleteDialog(opt)}
                    className="h-8 w-8 text-slate-500 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    );
  })

) : (

  options.map((opt) => (
    <motion.div
      key={opt.id}
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      className="group flex items-center justify-between p-4 rounded-app-sm border border-slate-100 bg-white hover:border-slate-300 [@media(hover:hover)_and_(pointer:fine)]:hover:shadow-sm transition-[color,background-color,border-color,box-shadow,transform,opacity] duration-200"
    >
      <div className="flex flex-col">
        <span className="font-medium text-slate-700 ml-2">{opt.label}</span>
        {isPackageType && opt.session_count && (
          <span className="text-xs text-slate-500 ml-2 mt-1 flex items-center gap-2">
            <Package className="w-3 h-3" />
            {opt.session_count} Sesi &bull; {opt.validity_days} Hari Aktif{opt.is_homecare && <> &bull; Homecare</>}
          </span>
        )}
        {isPaymentMethodType && (
          <span className="text-xs text-slate-500 ml-2 mt-1 flex items-center gap-2">
            <Building className="w-3 h-3" />
            {(() => {
              const acc = bankAccounts.find((b) => b.id === opt.bank_account_id);
              return acc ? `${acc.bank_name} • ${acc.account_number}` : 'Belum ditautkan ke akun bank';
            })()}
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => openEditDialog(opt)}
          className="h-8 w-8 text-slate-500 hover:text-app-accent hover:bg-app-soft"
        >
          <Edit2 className="w-4 h-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => openDeleteDialog(opt)}
          className="h-8 w-8 text-slate-500 hover:text-red-600 hover:bg-red-50"
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      </div>
    </motion.div>
  ))

          )}
        </div>
      </div>
      
     {/* Add Dialog */}
<Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
  <DialogContent aria-describedby={undefined} className="sm:max-w-[425px]">
    <DialogHeader>
      <DialogTitle>Tambah {title}</DialogTitle>
    </DialogHeader>

    <div className="grid gap-4 py-4">
      {/* Nama Label */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-slate-700">
          Nama Label
        </label>
        <input
          value={formData.label}
          onChange={(e) =>
            setFormData({ ...formData, label: e.target.value })
          }
          className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright"
          autoFocus
        />
      </div>

      {/* Parent Service - HANYA UNTUK DIAGNOSA */}
      {category === 'diagnosa' && (
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-slate-700">
            Parent Service <span className="text-red-500">*</span>
          </label>
          <select
            value={formData.parent_id || ''}
            onChange={(e) =>
              setFormData({ ...formData, parent_id: e.target.value })
            }
            className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright"
          >
            <option value="">Pilih Service</option>
            {parentOptions.map((srv) => (
              <option key={srv.id} value={srv.id}>
                {srv.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Akun Bank - HANYA UNTUK METODE PEMBAYARAN */}
      {isPaymentMethodType && (
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-slate-700">
            Akun Bank Tujuan
          </label>
          <select
            value={formData.bank_account_id || ''}
            onChange={(e) =>
              setFormData({ ...formData, bank_account_id: e.target.value })
            }
            className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright"
          >
            <option value="">Tidak ditautkan</option>
            {bankAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.bank_name} • {acc.account_number}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-500">Pembayaran masuk ke akun bank ini.</p>
        </div>
      )}

      {/* Package Fields */}
      {isPackageType && (
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-700">
              Jumlah Sesi
            </label>
            <input
              type="number"
              min="1"
              value={formData.session_count}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  session_count: e.target.value,
                })
              }
              className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-700">
              Masa Aktif (Hari)
            </label>
            <input
              type="number"
              min="1"
              value={formData.validity_days}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  validity_days: e.target.value,
                })
              }
              className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright w-full"
            />
          </div>
          <label className="col-span-2 flex items-start gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={!!formData.is_homecare}
              onChange={(e) => setFormData({ ...formData, is_homecare: e.target.checked })}
              className="mt-0.5"
            />
            <span>
              Paket homecare
              <span className="block text-xs text-slate-500">(digabung dengan baris di atas)</span>
            </span>
          </label>
        </div>
      )}
    </div>

    <DialogFooter>
      <Button variant="outline" onClick={() => setIsAddOpen(false)}>
        Batal
      </Button>
      <Button
        onClick={() => handleSave(false)}
        disabled={isProcessing}
        className="bg-app-accent hover:bg-app-accent-hover"
      >
        Simpan
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

     {/* Edit Dialog */}
<Dialog open={isEditOpen} onOpenChange={setIsEditOpen}>
  <DialogContent aria-describedby={undefined} className="sm:max-w-[425px]">
    <DialogHeader>
      <DialogTitle>Edit {title}</DialogTitle>
    </DialogHeader>

    <div className="grid gap-4 py-4">
      {/* Nama Label */}
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-slate-700">
          Nama Label
        </label>
        <input
          value={formData.label}
          onChange={(e) =>
            setFormData({ ...formData, label: e.target.value })
          }
          className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright"
        />
      </div>

      {/* Parent Service - HANYA UNTUK DIAGNOSA */}
      {category === 'diagnosa' && (
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-slate-700">
            Parent Service <span className="text-red-500">*</span>
          </label>
          <select
            value={formData.parent_id || ''}
            onChange={(e) =>
              setFormData({ ...formData, parent_id: e.target.value })
            }
            className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright"
          >
            <option value="">Pilih Service</option>
            {parentOptions.map((srv) => (
              <option key={srv.id} value={srv.id}>
                {srv.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Akun Bank - HANYA UNTUK METODE PEMBAYARAN */}
      {isPaymentMethodType && (
        <div className="flex flex-col gap-2">
          <label className="text-sm font-medium text-slate-700">
            Akun Bank Tujuan
          </label>
          <select
            value={formData.bank_account_id || ''}
            onChange={(e) =>
              setFormData({ ...formData, bank_account_id: e.target.value })
            }
            className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright"
          >
            <option value="">Tidak ditautkan</option>
            {bankAccounts.map((acc) => (
              <option key={acc.id} value={acc.id}>
                {acc.bank_name} • {acc.account_number}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-500">Pembayaran masuk ke akun bank ini.</p>
        </div>
      )}

      {/* Package Fields */}
      {isPackageType && (
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-700">
              Jumlah Sesi
            </label>
            <input
              type="number"
              min="1"
              value={formData.session_count}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  session_count: e.target.value,
                })
              }
              className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright"
            />
          </div>

          <div className="flex flex-col gap-2">
            <label className="text-sm font-medium text-slate-700">
              Masa Aktif (Hari)
            </label>
            <input
              type="number"
              min="1"
              value={formData.validity_days}
              onChange={(e) =>
                setFormData({
                  ...formData,
                  validity_days: e.target.value,
                })
              }
              className="px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-app-accent-bright w-full"
            />
          </div>
          <label className="col-span-2 flex items-start gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={!!formData.is_homecare}
              onChange={(e) => setFormData({ ...formData, is_homecare: e.target.checked })}
              className="mt-0.5"
            />
            <span>
              Paket homecare
              <span className="block text-xs text-slate-500">(digabung dengan baris di atas)</span>
            </span>
          </label>
        </div>
      )}
    </div>

    <DialogFooter>
      <Button variant="outline" onClick={() => setIsEditOpen(false)}>
        Batal
      </Button>
      <Button
        onClick={() => handleSave(true)}
        disabled={isProcessing}
        className="bg-app-accent hover:bg-app-accent-hover"
      >
        Perbarui
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>

      {/* Delete Dialog */}
      <Dialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertCircle className="w-5 h-5" />
              Konfirmasi Hapus
            </DialogTitle>
            <DialogDescription>
              Hapus opsi "{selectedOption?.label}"?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDeleteOpen(false)}>Batal</Button>
            <Button onClick={handleDelete} disabled={isProcessing} className="bg-red-600 hover:bg-red-700">Hapus</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Paste Dialog */}
      <Dialog open={isPasteOpen} onOpenChange={setIsPasteOpen}>
        <DialogContent className="sm:max-w-[600px]">
          <DialogHeader>
            <DialogTitle>Paste Banyak Item</DialogTitle>
            <DialogDescription>
              Satu item per baris. Duplikat dilewati.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
             <Textarea 
               value={pasteContent} 
               onChange={(e) => setPasteContent(e.target.value)} 
               rows={10}
               placeholder={`Contoh:\nDiagnosa A\nDiagnosa B\nDiagnosa C`}
               className="font-mono text-sm"
             />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsPasteOpen(false)}>Batal</Button>
            <Button onClick={handleBulkPaste} disabled={isProcessing} className="bg-app-accent hover:bg-app-accent-hover">
              {isProcessing ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Proses Paste
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

const SETTINGS_TAB_GROUPS = [
  {
    label: 'Akun & Tim',
    items: [
      { value: 'account_clinic', icon: UserCog, label: 'Akun & Klinik' },
      { value: 'operating_hours', icon: Clock, label: 'Jam & Zona Waktu' },
      { value: 'domain', icon: Globe, label: 'Domain Klinik' },
      { value: 'landing_page', icon: LayoutTemplate, label: 'Landing Page' },
      { value: 'therapist_email', icon: Mail, label: 'Email Terapis' },
    ],
  },
  {
    label: 'Keuangan',
    items: [
      { value: 'bank_accounts', icon: Building, label: 'Akun Bank' },
      { value: 'accounting_cats', icon: BookOpen, label: 'Akunting' },
      { value: 'service_rates', icon: Wallet, label: 'Tarif Jasa' },
      { value: 'price_catalog', icon: Tag, label: 'Katalog Harga' },
      { value: 'payment', icon: CreditCard, label: 'Pembayaran' },
      { value: 'discount', icon: Tag, label: 'Jenis Diskon' },
      { value: 'soap_first', icon: Wallet, label: 'SOAP & Harga' },
    ],
  },
  {
    label: 'Komunikasi & Integrasi',
    items: [
      { value: 'whatsapp_settings', icon: MessageCircle, label: 'WhatsApp' },
      { value: 'google_drive', icon: HardDrive, label: 'Google Drive' },
      { value: 'google_sheets', icon: FileSpreadsheet, label: 'Backup Google Sheets' },
      { value: 'google_review', icon: MapPin, label: 'Google Review' },
      { value: 'google_business', icon: MapPin, label: 'Google Business Profile' },
      { value: 'feedback_questionnaire', icon: ClipboardList, label: 'Kuesioner Feedback' },
    ],
  },
  {
    label: 'Data Master',
    items: [
      { value: 'diagnosis_service', icon: FolderTree, label: 'Diagnosa & Layanan' },
      { value: 'case_explanation_review', icon: ClipboardList, label: 'Review Penjelasan Kasus' },
      { value: 'subjective_template', icon: Wand2, label: 'Template SOAP' },
      { value: 'source', icon: Share2, label: 'Referensi' },
      { value: 'type', icon: UsersIcon, label: 'Tipe Pasien' },
      { value: 'package', icon: PackageIcon, label: 'Tipe Paket' },
    ],
  },
  {
    label: 'Tampilan & Media',
    items: [
      { value: 'design_style', icon: Palette, label: 'Tampilan' },
      { value: 'media_assets', icon: ImageIcon, label: 'Media' },
    ],
  },
];

const GROUP_TINT = ['#1677d2', '#12946a', '#0e8fa8', '#d07a12', '#5a6b80'];
const kacaOn = () => document.documentElement.dataset.kaca === 'on';
const watchKaca = (cb) => { const o = new MutationObserver(cb); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-kaca'] }); return () => o.disconnect(); };

const SettingsPage = () => {
  const kaca = React.useSyncExternalStore(watchKaca, kacaOn);
  const [picked, setPicked] = useState(null);
  const [showDetail, setShowDetail] = useState(() => !!new URLSearchParams(window.location.search).get('tab'));
  const [menuQuery, setMenuQuery] = useState('');
  const topRef = React.useRef(null);
  const { userDetails } = useAuth();
  const routerLocation = useLocation();
  const [reloadGallery, setReloadGallery] = useState(0);
  const [disabledFeatures, setDisabledFeatures] = useState([]);
  const [openGroups, setOpenGroups] = useState(() => {
    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    const targetTab = requestedTab || SETTINGS_TAB_GROUPS[0]?.items[0]?.value;
    const targetGroup = SETTINGS_TAB_GROUPS.find((g) => g.items.some((i) => i.value === targetTab));
    return new Set([(targetGroup || SETTINGS_TAB_GROUPS[0])?.label]);
  });

  const toggleGroup = (label) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label); else next.add(label);
      return next;
    });
  };

  useEffect(() => {
    let active = true;
    const fetchDisabledFeatures = async () => {
      if (!userDetails?.clinic_id) return;
      const { data } = await supabase
        .from('clinics')
        .select('disabled_features_by_role')
        .eq('id', userDetails.clinic_id)
        .single();
      if (active) setDisabledFeatures(data?.disabled_features_by_role?.owner || []);
    };
    fetchDisabledFeatures();
    return () => { active = false; };
  }, [userDetails?.clinic_id]);

  // Kartu Jam Buka Klinik hanya dipakai form izin terapis, jadi disembunyikan untuk klinik tanpa fitur itu
  // (tab Jam & Zona Waktu tetap tampil karena memuat pengaturan zona waktu).
  const { enabled: leaveEnabled, loaded: leaveLoaded } = useTherapistLeaveRequestEnabled();
  const { settings: soapFirstSettings, loaded: soapFirstLoaded } = useSoapFirstSettings();
  const isKaffahClinic = userDetails?.clinic_id === KAFFAH_CLINIC_ID;
  const hiddenTabs = useMemo(() => {
    const base0 = disabledFeatures;
    // Tab Kuesioner Feedback terpisah hanya untuk Kaffah (klinik lain: tergabung di tab Google Review).
    const base = isKaffahClinic ? base0 : [...base0, 'feedback_questionnaire', 'therapist_email'];
    // Tab SOAP & Harga hanya untuk klinik yang memakai alur SOAP sebelum pembayaran.
    return soapFirstLoaded && !soapFirstSettings ? [...base, 'soap_first'] : (soapFirstLoaded ? base : [...base, 'soap_first']);
  }, [disabledFeatures, soapFirstLoaded, soapFirstSettings, isKaffahClinic]);

  const visibleTabGroups = useMemo(() => (
    SETTINGS_TAB_GROUPS
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => !hiddenTabs.includes(item.value)),
      }))
      .filter((group) => group.items.length > 0)
  ), [hiddenTabs]);

  const firstVisibleTab = visibleTabGroups[0]?.items[0]?.value || 'account_clinic';
  const requestedTab = new URLSearchParams(window.location.search).get('tab');
  const initialTab = requestedTab && !hiddenTabs.includes(requestedTab)
    ? requestedTab
    : firstVisibleTab;

  useEffect(() => { setPicked(null); }, [routerLocation.search]);
  const currentTab = picked && !hiddenTabs.includes(picked) ? picked : initialTab;
  const currentLabel = SETTINGS_TAB_GROUPS.flatMap((g) => g.items).find((i) => i.value === currentTab)?.label;
  const needle = menuQuery.trim().toLowerCase();
  const menuGroups = visibleTabGroups
    .map((g) => ({ ...g, tint: GROUP_TINT[SETTINGS_TAB_GROUPS.findIndex((x) => x.label === g.label)], items: g.items.filter((i) => !needle || `${i.label} ${g.label}`.toLowerCase().includes(needle)) }))
    .filter((g) => g.items.length);
  const go = (detail) => {
    setShowDetail(detail);
    // Setelah berpindah, mulai dari atas menu, bukan dari posisi gulir sebelumnya.
    requestAnimationFrame(() => { const t = topRef.current; if (t && t.getBoundingClientRect().top < 0) t.scrollIntoView({ block: 'start' }); });
  };

  const handleUploadSuccess = () => {
    setReloadGallery(prev => prev + 1);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200 ease-out">

      {/* Hero Banner */}
      <PageHero image="/hero/clinara-setup-hero.webp" title="Pengaturan" highlight="Sistem" />

      <Tabs ref={topRef} value={currentTab} onValueChange={setPicked} orientation={kaca ? "vertical" : "horizontal"} className={kaca ? "kset" : "w-full"} data-detail={showDetail}>
        {kaca ? (
        <TabsList className="kset-menu" aria-label="Menu pengaturan">
          <label className="kset-cari"><SearchIcon aria-hidden="true" /><input value={menuQuery} onChange={(e) => setMenuQuery(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder="Cari pengaturan" aria-label="Cari pengaturan" /></label>
          <div className="kset-groups">
            {menuGroups.map((group) => (
              <section key={group.label} style={{ '--t': group.tint }}>
                <h3>{group.label}</h3>
                <div className="kset-card">
                  {group.items.map(({ value, icon: Icon, label }) => (
                    <TabsTrigger key={value} value={value} className="kset-row" onClick={() => go(true)}>
                      <i aria-hidden="true">{Icon && <Icon />}</i><span>{label}</span><ChevronRight aria-hidden="true" />
                    </TabsTrigger>
                  ))}
                </div>
              </section>
            ))}
            {!menuGroups.length && <p className="kset-kosong">Tidak ada pengaturan bernama "{menuQuery}".</p>}
          </div>
        </TabsList>
        ) : (
        <TabsList className="flex flex-col h-auto gap-3 bg-transparent p-0 border-none items-stretch w-full">
          {visibleTabGroups.map((group) => {
            const isOpen = openGroups.has(group.label);
            return (
              <div key={group.label} className="bg-slate-100/70 rounded-app-lg border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.label)}
                  className="w-full flex items-center justify-between px-4 py-3 text-left"
                >
                  <p className="text-xs font-bold uppercase tracking-widest text-slate-500">{group.label}</p>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">{group.items.length}</span>
                    <ChevronRight className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${isOpen ? 'rotate-90' : ''}`} />
                  </div>
                </button>
                <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                  <div className="overflow-hidden">
                    <div className="flex flex-wrap gap-1.5 px-3 pb-3">
                      {group.items.map(({ value, icon: Icon, label }) => (
                        <TabsTrigger
                          key={value}
                          value={value}
                          className="data-[state=active]:bg-white data-[state=active]:text-indigo-600 data-[state=active]:shadow-sm rounded-app py-2 px-3 flex gap-1.5 items-center text-xs font-medium"
                        >
                          {Icon && <Icon className="w-3.5 h-3.5" />} {label}
                        </TabsTrigger>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </TabsList>
        )}

        <div className={kaca ? "kset-isi" : "mt-6"}>
          {kaca && <div className="kset-judul"><button type="button" onClick={() => go(false)}><BackIcon aria-hidden="true" />Pengaturan</button><h2>{currentLabel}</h2></div>}
          <TabsContent value="account_clinic">
            <AccountClinicManager hideOwnerIdentity={disabledFeatures.includes('owner_identity')} />
          </TabsContent>
          <TabsContent value="operating_hours">
            <div className="space-y-6">
              <ClinicTimezoneSettings />
              {(!leaveLoaded || leaveEnabled) && <ClinicOperatingHoursSettings />}
            </div>
          </TabsContent>
          <TabsContent value="domain">
            <DomainSettingsManager />
          </TabsContent>
          <TabsContent value="landing_page">
            <LandingPageManager />
          </TabsContent>
          <TabsContent value="therapist_email">
            <TherapistEmailNotifSettings />
          </TabsContent>
          <TabsContent value="bank_accounts">
            <OwnerBankAccountManager />
          </TabsContent>
          <TabsContent value="whatsapp_settings">
            <WhatsAppSettings hideApiKey={disabledFeatures.includes('wa_api_key')} />
          </TabsContent>
          <TabsContent value="google_drive" className="space-y-6">
            <GoogleDriveSettings />
            {isKaffahClinic && <GoogleContactsSettings />}
            <TherapistDriveUploadsManager />
          </TabsContent>
          <TabsContent value="google_sheets" className="space-y-6">
            <GoogleSheetsSettings />
          </TabsContent>
          <TabsContent value="google_business" className="space-y-6">
            {['owner', 'super_admin'].includes(userDetails?.role) && <GoogleBusinessSettings />}
          </TabsContent>
          <TabsContent value="google_review" className="space-y-6">
            <GoogleReviewSettings />
            {!isKaffahClinic && <FeedbackQuestionnaireSettings />}
          </TabsContent>
          <TabsContent value="feedback_questionnaire" className="space-y-6">
            <FeedbackQuestionnaireSettings />
            <FeedbackQuestionnaireSettings homecare />
          </TabsContent>
          <TabsContent value="accounting_cats">
            <AccountingCategoryManager />
          </TabsContent>
          <TabsContent value="media_assets" className="space-y-6">
            <MediaAssetManager onUploadSuccess={handleUploadSuccess} />
            <MediaAssetGallery key={reloadGallery} />
          </TabsContent>
          <TabsContent value="diagnosis_service">
            <DiagnosisServiceManager />
          </TabsContent>
          <TabsContent value="case_explanation_review">
            <CaseExplanationReviewManager />
          </TabsContent>
          <TabsContent value="subjective_template">
            <SubjectiveTemplateManager />
          </TabsContent>
          <TabsContent value="source">
            <OptionManager title="Referensi Pasien" isLegacy={true} />
          </TabsContent>
          <TabsContent value="type">
            <OptionManager title="Kategori Tipe Pasien" category="patient_type" />
          </TabsContent>
          <TabsContent value="package">
            <OptionManager title="Tipe Paket" category="tipe_paket" />
          </TabsContent>
          <TabsContent value="payment">
            <OptionManager title="Metode Pembayaran" category="payment_method" />
          </TabsContent>
          <TabsContent value="discount">
            <DiscountTypeManager />
          </TabsContent>
          <TabsContent value="soap_first">
            <SoapFirstSettingsPanel />
          </TabsContent>
          <TabsContent value="design_style">
            <DesignStyleManager />
          </TabsContent>
          <TabsContent value="service_rates">
            <ServiceRateManager />
          </TabsContent>
          <TabsContent value="price_catalog">
            <PriceCatalogManager />
          </TabsContent>
        </div>
      </Tabs>
    </div>
  );
};

export default SettingsPage;