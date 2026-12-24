// Versi ringan video latihan (sisi pendek maks. 720, H.264, sekitar 1-2 MB) dibuat di browser saat video diunggah, supaya
// portal pasien langsung memutarnya. Batasnya sama dengan tools/kecilkan-media-latihan.mjs.
// Mengembalikan null bila browser tidak sanggup atau hasilnya tidak lebih kecil: berkas asli tetap dipakai.
const SISI_PENDEK = 720;
const BITRATE = 1_200_000;
const BATAS_WAKTU = 4 * 60000;

export const buatVideoRingan = async (berkas) => {
  let konversi, jam;
  try {
    if (typeof window.VideoEncoder === 'undefined') return null;
    const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output } = await import('mediabunny');
    const input = new Input({ source: new BlobSource(berkas), formats: ALL_FORMATS });
    const trek = await input.getPrimaryVideoTrack();
    if (!trek) return null;
    const [w, h] = [await trek.getDisplayWidth(), await trek.getDisplayHeight()];
    const skala = Math.min(1, SISI_PENDEK / Math.min(w, h)), genap = (n) => Math.max(2, Math.round((n * skala) / 2) * 2);
    // Indeks di awal berkas (fastStart): video mulai main sebelum selesai diunduh.
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    konversi = await Conversion.init({
      input, output, showWarnings: false,
      video: { codec: 'avc', width: genap(w), height: genap(h), fit: 'fill', frameRate: 30, bitrate: BITRATE, keyFrameInterval: 2, forceTranscode: true },
      audio: { codec: 'aac' }, // sudah AAC = disalin apa adanya
    });
    // Ada gambar atau suara yang tidak bisa ikut: lebih baik memakai yang asli.
    if (!konversi.isValid || konversi.discardedTracks.some((t) => ['video', 'audio'].includes(t.track.type))) return null;
    jam = setTimeout(() => konversi.cancel().catch(() => {}), BATAS_WAKTU);
    await konversi.execute();
    const hasil = new Blob([output.target.buffer], { type: 'video/mp4' });
    return hasil.size > 0 && hasil.size < berkas.size * 0.8 ? hasil : null;
  } catch (e) {
    console.warn('Versi ringan video tidak dibuat', e);
    return null;
  } finally { clearTimeout(jam); }
};

export const TANPA_RINGAN = 'Browser ini tidak bisa mengecilkan video, jadi di HP pasien bisa lambat. Coba unggah ulang lewat Chrome terbaru.';
export const jalurRingan = (exerciseId) => `kecil/${exerciseId}-${Date.now().toString(36)}.mp4`;
