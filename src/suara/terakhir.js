// Perubahan terakhir yang dibuat lewat suara, supaya "batalkan yang barusan" dan "Adi juga" bisa dimengerti.
let akhir = null; const UMUR = 15 * 60000;
export const catatUbah = (x) => { akhir = { ...x, pada: Date.now() }; };
export const ubahAkhir = () => (akhir && Date.now() - akhir.pada < UMUR ? akhir : null);
export const lupaUbah = () => { akhir = null; };
