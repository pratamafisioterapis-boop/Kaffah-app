// Dipasang sebagai pengganti 'lucide-react' di vite.config.js: semua ikon sama, hanya Loader2 yang
// diganti tetesan Merkuri di halaman staf. Berkas lain tetap menulis `import { … } from 'lucide-react'`.
/* eslint-disable import/export -- ekspor bernama memang sengaja menimpa isi `export *` */
export * from 'lucide-react/dist/esm/lucide-react.js';
export { Loader2, Loader2 as Loader2Icon } from './merkuri/Tetes';
