// Halaman staf = halaman yang memakai gaya "kaca". Rute staf baru di luar awalan ini ditambahkan di sini.
const STAF = /^\/(owner|admin|therapist|super-admin|rotasi|pemilih|pemilih-dpc|konversi-dokter|relawan|inbox|follow-up)(\/|$)/;
export const diStaf = (alamat = window.location.pathname) => STAF.test(alamat);
