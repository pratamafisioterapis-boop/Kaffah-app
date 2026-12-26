// Alamat form SOAP satu kunjungan. Pasien guest (belum terdaftar) memakai 'guest' di tempat id pasien; SOAP-nya terikat ke recap.
export const alamatFormSoap = ({ patientId, recapId, hari }) => `/therapist/records/new/${patientId || 'guest'}?date=${hari}&dailyRecapId=${recapId}`;
