import { buatPanggung } from './panggung';

const panggung = typeof OffscreenCanvas === 'undefined' ? null
  : buatPanggung(new OffscreenCanvas(64, 64), {
    tampil: (id) => self.postMessage({ tampil: id }),
    gagal: () => self.postMessage({ gagal: true }),
  });
self.onmessage = ({ data }) => {
  if (data.tambah) panggung?.tambah(data.tambah, data.kanvas, data.cincin);
  if (data.buka) panggung?.buka(data.buka);
  if (data.hapus) panggung?.hapus(data.hapus);
};
self.postMessage({ siap: !!panggung });
