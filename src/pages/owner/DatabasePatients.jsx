import React, { useState } from 'react';
import { Button } from "@/components/ui/button";
import { RefreshCw, Upload, Star } from 'lucide-react';
import { usePatientList } from '@/hooks/usePatientList';
import CenteredPatientTable from '@/components/shared/CenteredPatientTable';
import PatientPreviewModal from '@/components/shared/PatientPreviewModal';
import PatientModal from '@/components/shared/PatientModal';
import ImportPatientExcelModal from '@/components/shared/ImportPatientExcelModal';
import PageHero from '@/components/shared/PageHero';
import GoogleReviewBulkMark from '@/components/admin/GoogleReviewBulkMark';
import { useAuth } from '@/contexts/SupabaseAuthContext';
import { KAFFAH_CLINIC_ID } from '@/lib/clinicIds';

const DatabasePatients = () => {
    const { userDetails } = useAuth();
    const {
        patients, loading, pagination, filters,
        setPagination, handleFilterChange, refresh: handleRefresh
    } = usePatientList();

    // Modal State
    const [modalOpen, setModalOpen] = useState(false);
    const [modalMode, setModalMode] = useState('add');
    const [selectedPatient, setSelectedPatient] = useState(null);
    const [isReviewOpen, setIsReviewOpen] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [previewPatient, setPreviewPatient] = useState(null);

    const handlePaginationChange = (newPagination) => {
        setPagination(newPagination);
    };

    const handleAddClick = () => {
        setModalMode('add');
        setSelectedPatient(null);
        setModalOpen(true);
    };

    const handleRowClick = (patient) => {
        setPreviewPatient(patient);
    };

    const handleEditFromPreview = (patient) => {
        setPreviewPatient(null);
        setModalMode('edit');
        setSelectedPatient(patient);
        setModalOpen(true);
    };

    return (
        <div className="space-y-6">
            {/* Hero Banner */}
            <PageHero image="/hero/clinara-patients-hero.webp" title="Database" highlight="Pasien" description={<>Total {pagination.totalItems} pasien terdaftar dalam sistem.</>} />

            {/* Patient Table Component */}
            <CenteredPatientTable 
                patients={patients}
                loading={loading}
                pagination={pagination}
                filters={filters}
                onPaginationChange={handlePaginationChange}
                onFilterChange={handleFilterChange}
                onRefresh={handleRefresh}
                onRowClick={handleRowClick}
                aksi={[
                    { label: 'Muat ulang', ikon: RefreshCw, onClick: handleRefresh },
                    { label: 'Import Excel', ikon: Upload, onClick: () => setIsImportOpen(true) },
                    userDetails?.clinic_id === KAFFAH_CLINIC_ID && { label: 'Tandai sudah review Google', ikon: Star, onClick: () => setIsReviewOpen(true) },
                ]}
                utama={{ label: 'Tambah', onClick: handleAddClick }}
            />
            
            <GoogleReviewBulkMark open={isReviewOpen} setOpen={setIsReviewOpen} />
            {/* Preview Data Diri */}
            <PatientPreviewModal
                isOpen={!!previewPatient}
                onClose={() => setPreviewPatient(null)}
                patient={previewPatient}
                onEdit={handleEditFromPreview}
            />

            {/* Modal */}
            <PatientModal
                isOpen={modalOpen}
                onClose={() => setModalOpen(false)}
                mode={modalMode}
                patient={selectedPatient}
                onSuccess={handleRefresh}
            />

            {/* Import Excel Modal */}
            <ImportPatientExcelModal
                isOpen={isImportOpen}
                onClose={() => setIsImportOpen(false)}
                onSuccess={handleRefresh}
            />
        </div>
    );
};

export default DatabasePatients;