import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import KonversiDokterLayout from './KonversiDokterLayout';
import KonversiDokterConverter from './KonversiDokterConverter';
import JasaBulananPage from './jasa/JasaBulananPage';

const KonversiDokterApp = () => {
  return (
    <KonversiDokterLayout>
      <Routes>
        <Route path="/jasa-bulanan" element={<JasaBulananPage />} />
        <Route path="/pdf" element={<KonversiDokterConverter />} />
        <Route path="*" element={<Navigate to="/konversi-dokter/jasa-bulanan" replace />} />
      </Routes>
    </KonversiDokterLayout>
  );
};

export default KonversiDokterApp;
