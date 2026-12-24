// Gelar, sapaan, dan singkatan nama depan yang tidak dipakai sebagai panggilan (dicocokkan tanpa titik, huruf kecil).
const LEWATI = new Set([
    'dr', 'drg', 'drs', 'dra', 'ir', 'prof', 'apt', 'ns', 'h', 'hj', 'kh', 'ust', 'ustadz', 'ustadzah',
    'tn', 'ny', 'an', 'by', 'sdr', 'sdri', 'bpk', 'mr', 'mrs', 'ms',
    'moh', 'mohd', 'muh', 'muhd', 'much', 'moch', 'mochd', 'abd', 'st', 'kgs', 'kms', 'ngr', 'rr', 'al', 'ni',
]);

/**
 * Nama untuk panggilan: kata pertama yang bukan gelar atau singkatan.
 * "Drg. Contoh Nama" -> "Contoh", "H.Contoh, S.H" -> "Contoh". Bila semuanya gelar/singkatan, pakai kata pertama.
 */
export const callNameOf = (fullName) => {
    const words = String(fullName || '').split(',')[0].split(/[\s.]+/).filter(Boolean);
    const isName = (w) => w.replace(/[^\p{L}]/gu, '').length > 1 && !LEWATI.has(w.toLowerCase());
    return words.find(isName) || words[0] || '';
};
