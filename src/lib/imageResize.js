// Kecilkan foto dari kamera/galeri ke JPEG maksimal `maxSize` px di sisi terpanjangnya,
// supaya unggahan ringan dan orientasi EXIF ikut dibenarkan oleh browser.
export const resizeImageToJpeg = async (file, maxSize = 1280, quality = 0.85, type = 'image/jpeg') => {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error('Gagal memproses foto');
  return blob;
};

// Versi ringan foto latihan untuk portal pasien: WebP, atau JPEG di browser yang belum bisa membuat WebP (Safari).
// null = tidak terbuat atau tidak lebih kecil, foto aslinya yang dipakai.
export const buatFotoRingan = async (file) => {
  try {
    let kecil = await resizeImageToJpeg(file, 1080, 0.8, 'image/webp');
    if (kecil.type !== 'image/webp') kecil = await resizeImageToJpeg(file, 1080, 0.8);
    return kecil.size < file.size * 0.8 ? kecil : null;
  } catch { return null; }
};
