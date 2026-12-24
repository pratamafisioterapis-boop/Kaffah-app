# Pola tampilan halaman staf

Pelengkap bagian UI/UX di `CLAUDE.md`: contoh untuk disalin. Aturan teks ada di bagian "Teks di UI" pada berkas yang sama.
Bila sebuah pola berubah, perbarui dokumen ini di commit yang sama.

## Kerangka halaman

```jsx
import PageHero from '@/components/shared/PageHero';
import BilahHalaman from '@/components/shared/BilahHalaman';

<div className="space-y-4">
  <PageHero image="/hero/clinara-package-hero.webp" title="Rekap" highlight="Paket" />
  <BilahHalaman
    tab={{ nilai: tab, onUbah: setTab, pilihan: [{ nilai: 'aktif', label: 'Aktif' }, { nilai: 'selesai', label: 'Selesai' }] }}
    cari={{ label: 'Cari pasien', nilai: cari, onUbah: setCari }}
    saring={[{ label: 'Status', nilai: status, awal: 'all', onUbah: setStatus, pilihan: [{ nilai: 'all', label: 'Semua', jumlah: 12 }] }]}
    aksi={[{ label: 'Unduh Excel', ikon: Download, onClick: unduh }]}
    utama={{ label: 'Tambah paket', onClick: buka }}
  />
  {/* isi */}
</div>
```

Semua bagian `BilahHalaman` opsional. Saringan yang aktif muncul sebagai pil yang bisa dihapus; tidak perlu dibuat sendiri.
Gambar sampul ada di `public/hero/`. Sampul bersifat hiasan, jadi jangan menaruh data di dalamnya.

## Kartu dan daftar

```jsx
<div className="rounded-app-lg border border-slate-200 bg-white p-4 shadow-sm">…</div>
```

- Radius: `rounded-app-sm` (tombol, isian), `rounded-app` (kartu kecil), `rounded-app-lg` (kartu utama).
- Kartu di dalam kartu paling banyak satu tingkat; kaca otomatis dibuat rata supaya tidak bertumpuk.
- Urutan isi kartu daftar: nama + status, angka penting, keterangan kecil, lalu aksi.

## Tabel di desktop, kartu di HP

```jsx
<div className="space-y-3 sm:hidden">{rows.map((r) => <Kartu key={r.id} {...r} />)}</div>
<div className="hidden sm:block"><Table>…</Table></div>
```

## Tab, pilihan cepat, dan saringan

| Bentuk | Kapan | Cara |
|---|---|---|
| Tab | mengganti isi halaman | `Tabs`, `tab` pada `BilahHalaman`, atau `data-kseg` |
| Pilihan cepat | menyaring dengan 2-5 pilihan yang harus selalu terlihat | `data-kchips` |
| Saringan | pilihan lebih banyak atau jarang dipakai | `saring` pada `BilahHalaman` |

```jsx
<div data-kseg="" className="inline-flex rounded-app bg-slate-100 p-1">
  <button type="button" aria-pressed={mode === 'hari'} onClick={() => setMode('hari')}>Harian</button>
  <button type="button" aria-pressed={mode === 'minggu'} onClick={() => setMode('minggu')}>Mingguan</button>
</div>
```

Penanda yang meluncur mengikuti `aria-pressed` / `aria-selected`, jadi atribut itu wajib. `data-kseg="full"` mengisi seluruh lebar.

## Tombol

| Jenis | Pakai |
|---|---|
| Aksi utama | `<Button>` (biru), satu per layar atau dialog |
| Aksi kedua | `variant="outline"` |
| Batal | `variant="outline"`, di kiri tombol simpan (di HP di bawahnya) |
| Hapus | `variant="destructive"`, selalu lewat `confirmAction` |
| Tersier | `variant="ghost"` |

Label memakai kata kerja dan objek: "Simpan tarif", bukan "OK" atau "Submit". Saat menyimpan: `disabled` dan "Menyimpan…".

## Status

Pakai `Badge`: `success`, `warning`, `destructive`, `secondary` (netral), `outline`. Paket memakai ungu
(`bg-violet-50 text-violet-700`). Istilah status harus sama di semua halaman.

## Dialog

```jsx
<Dialog open={open} onOpenChange={setOpen}>
  <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto" aria-describedby={undefined}>
    <DialogHeader><DialogTitle>Tambah paket</DialogTitle></DialogHeader>
    <div className="space-y-4">…isian, masing-masing dengan Label…</div>
    <DialogFooter>
      <Button variant="outline" onClick={tutup}>Batal</Button>
      <Button onClick={simpan} disabled={menyimpan}>{menyimpan ? 'Menyimpan…' : 'Simpan paket'}</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

- Tombol tutup sudah ada di `DialogContent`. Bila kepala dialog punya tombol tutup sendiri, beri `hideClose` supaya tidak dobel.
- Tombol + dan bar bawah menyingkir otomatis saat dialog terbuka.
- Hindari dialog di dalam dialog, kecuali konfirmasi dan pemilih tanggal.

## Pesan

```jsx
toast({ title: 'Tarif disimpan' });
toast({ variant: 'destructive', title: 'Tarif gagal disimpan', description: error.message });
beriTahu('Gagal menyimpan: ' + error.message);                       // singkatan untuk pesan gagal
toast({ variant: 'destructive', title: 'Nama pasien wajib diisi' }); // ditandai di kolom "Nama pasien"
if (!(await confirmAction('Hapus paket ini?'))) return;
```

`src/lib/pesanError.js` mengubah pesan teknis menjadi bahasa pengguna dan menambah tombol "Coba lagi" bila sebabnya
jaringan. Supaya isian salah ditandai di kolomnya, tulis nama label yang sama persis di pesannya.

## Empat keadaan

| Keadaan | Pola |
|---|---|
| Memuat | selalu gaya Merkuri (logam cair), lihat di bawah |
| Kosong | ikon 48px `text-slate-300` dan satu kalimat ("Belum ada paket") |
| Gagal | `toast` merah; data lama jangan dikosongkan |
| Berisi | isi biasa |

**Memuat: Merkuri** (`src/gaya/merkuri/`). Jangan membuat pemutar atau kerangka abu sendiri.

| Tempat | Tulis | Hasil |
|---|---|---|
| Satu layar (cek login, buka aplikasi) | `<LayarMuat />` dari `@/gaya/merkuri/Merkuri` | logam cair besar, latar abu muda |
| Pindah menu (`Suspense`) | `<PageSkeleton />` | logam cair 136px dan "Memuat" |
| Kartu, tabel, isi dialog | `<Loader2 className="w-8 h-8 animate-spin" />` | logam cair 64px |
| Tombol dan baris tulisan | `<Loader2 className="w-4 h-4 mr-2 animate-spin" />` | dua tetes sewarna tulisan |

- Logam cair baru muncul setelah menunggu 1 detik (`JEDA` di `tunggu.js`). Yang lebih cepat hanya berganti dengan lembut, jadi jangan menampilkan pemuatan sendiri sebelum itu. Tetes di tombol langsung tampil.
- `Loader2` tetap diimpor dari `lucide-react`; `src/gaya/lucide.js` yang menggantinya, hanya di halaman staf. Halaman publik memakai ikon asli.
- Semua logam cair di layar memakai satu gambar yang dihitung di luar halaman utama, jadi menambah tempat tidak menambah beban.
- HP tanpa WebGL atau yang tersendat, dan `prefers-reduced-motion`, otomatis memakai gambar diam `public/merkuri.webp`.

**Sapaan pembuka** (`src/components/SplashScreen.jsx`, hanya aplikasi yang dipasang di layar utama). Logam cair membuka jadi cincin di sekeliling foto, lalu fotonya terbang ke tempatnya di aplikasi.

| Peran | Cincin (`METAL`) | Foto mendarat di (`findLanding`) |
|---|---|---|
| Owner | `platinum` | tombol berlabel "Pindah akun" |
| Admin | `biru` | tombol berlabel "Pindah ke akun terapis" |
| Fisioterapis | `titanium` | pulau sesi (`.pl`), lalu melebar |
| Lainnya | `biru` | tidak ada, cukup memudar |

- Tempat mendarat dicari dari `aria-label` atau kelas itu. Bila diganti, ubah juga `findLanding`; bila tidak ketemu, sapaan hanya memudar.
- `prefers-reduced-motion`: sapaan dilewati.

## Layar penuh akun terapis (HP Android)

Baris jam disembunyikan supaya pulau sesi menutupi lubang kamera depan seperti Dynamic Island. Kode: `src/gaya/layarPenuh.js`, gaya: blok `data-kamera` di `kaca.css`.

- Hanya `/therapist/...` di Android (terapis dan owner yang pindah ke akun terapis). iPhone, desktop, admin, dan Super Admin tidak ikut.
- Browser tidak bisa menggambar di baris jam asli, jadi `BarisHp.jsx` menampilkan penggantinya di kiri dan kanan pulau: jam, sambungan, baterai. Ikon notifikasi dan kekuatan sinyal tidak tersedia untuk halaman web.
- Browser mewajibkan satu sentuhan sebelum layar penuh. Sentuhan pada isian, dialog, tautan luar, dan tombol isi halaman (selain beranda) sengaja dilewati: tombol berkas, kamera, dan WhatsApp membutuhkan "izin sentuhan" yang sama.
- Saklar "Layar penuh" ada di menu terapis, disimpan per HP (`kaffah_layar_penuh`). HP tanpa lubang kamera otomatis dimatikan.
- `html[data-kamera]` = layar penuh aktif dan HP punya lubang kamera. Elemen baru yang menempel di tepi atas wajib memberi jarak `var(--lubang)`, dan tulisan tidak boleh berada di tengah atas.

## Tulisan dan angka

- Ukuran: judul bagian `text-lg font-semibold`, isi `text-sm`, keterangan `text-xs text-slate-500`. Tidak lebih kecil dari 11px.
- Rupiah `Rp 1.500.000`, jam `14:30` (sama dengan kalender booking), tanggal dalam bahasa Indonesia. Tanggal dan jam selalu dari zona klinik (`src/lib/clinicTime.js`).

## Atribut `data-k…`

Boleh ditulis sendiri: `data-kseg`, `data-kchips`, `data-noscale` (tombol tidak mengecil saat ditekan).
Dipasang otomatis oleh `kaca.js` / `gerak.js`, jangan ditulis manual: `data-kt`, `data-kpanel`, `data-krow`, `data-kbar`,
`data-kdock`, `data-ksheet`, `data-kd`.

## Yang membuat aplikasi patah-patah

- `backdrop-filter` di isi halaman (hanya untuk menu, dok, dan dialog), latar `fixed` besar, animasi `height`, `top`, atau `box-shadow`.
- Memuat pustaka berat di halaman awal: pakai `lazy()` dan `LazyOnVisible`.
