// Pengganti react-remove-scroll-bar: versi asli menyisipkan <style> tiap modal dibuka/ditutup,
// sehingga browser menghitung ulang gaya seluruh halaman tepat saat animasi berjalan.
// Penguncian gulir sendiri tetap dikerjakan react-remove-scroll (menahan sentuhan dan roda mouse).
export const RemoveScrollBar = () => null;
export const zeroRightClassName = 'right-scroll-bar-position';
export const fullWidthClassName = 'width-before-scroll-bar';
export const noScrollbarsClassName = 'with-scroll-bars-hidden';
export const removedBarSizeVariable = '--removed-body-scroll-bar-size';
export const getGapWidth = () => ({ left: 0, top: 0, right: 0, gap: 0 });
