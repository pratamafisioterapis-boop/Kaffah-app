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

## Isian template S dan O (Daftar)

`SubjectiveTemplateBuilder.jsx` menampilkan template sebagai baris label dan jawaban, bukan kalimat dengan tombol di tengahnya.
`src/lib/soapDaftar.js` memecah kalimat menjadi baris (label dirapikan lewat `NICE`), gayanya di `soapDaftar.css`.
Teks hasil tetap dibuat dari kalimat asli oleh `subjectiveTemplate.js`, jadi mengubah label tidak mengubah isi SOAP.
Nilai normal ROM (AAOS) di samping nama gerakan ada di `src/lib/romNormal.js`; hanya tampil di layar.

## Isian Plan (`PlanDaftar.jsx`)

Memakai kelas `sd-*` yang sama dengan S dan O. Pilihan yang sering dipakai tampil langsung (`Pilihan`), sisanya di
tombol garis putus-putus `TombolLain` ("Modalitas lain"): lembar bawah di HP, terbuka di tempat di desktop.
Pilihan angka yang berulang memakai satu baris segmen (`BarisDurasi`: 5, 10, 15, 20, Lain). Rincian yang jarang
diubah (dosis, jadwal, timer, video) ada di balik panah pada `BarisLatihan`. Isian wajib diberi `<Wajib />`, dan yang
kosong baru ditandai merah setelah simpan ditekan.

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

### Dialog rincian

Contohnya Detail Recap Harian (`DailyRecapDetailModal.jsx`). Kepala dan kaki tetap, hanya isinya yang bergulir.

- Judul memakai nama pasien, bukan nama layar. Status dan tanggal di bawahnya.
- Hal yang perlu ditindak paling atas (kotak kuning atau merah), lalu kartu berisi baris label dan nilai. Baris kosong tetap tampil sebagai "Belum ada".
- Kaki: menu "…" untuk aksi jarang dan hapus, lalu satu tombol utama yang mengikuti langkah berikutnya (`langkahRecap` di `src/lib/detailRecap.js`). Tombolnya baru aktif setelah data termuat, supaya tidak berganti saat hendak ditekan.
- Baris daftar yang perlu perhatian: `GarisMerah` di tepi kiri ditambah penanda bertulisan (`RecapRowMarks.jsx`).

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

Di akun terapis, hasil simpan dan kabar jadwal tampil di pulau sesi, bukan toast: `if (!kabari({...})) toast({...})`
(`src/lib/kabarPulau.js`, aturannya di CLAUDE.md "Kabar di pulau sesi").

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

## Tulisan dan angka

- Ukuran: judul bagian `text-lg font-semibold`, isi `text-sm`, keterangan `text-xs text-slate-500`. Tidak lebih kecil dari 11px.
- Rupiah `Rp 1.500.000`, jam `14:30` (sama dengan kalender booking), tanggal dalam bahasa Indonesia. Tanggal dan jam selalu dari zona klinik (`src/lib/clinicTime.js`).

## Submenu di menu HP

Menu HP owner, admin, dan super admin: grup yang diketuk meluncur ke tepat di atas tombol tutup dan isinya terbuka di sana (`src/components/SubmenuHP.jsx`).
Posisi dan bentuknya dipilih pemilik: rapat kanan, ikon sejajar tombol X, garis dan titik. Jangan diketengahkan dan jangan diganti panel.
Geraknya hanya `transform` dan `opacity` (280 ms), bisa ditekan sejak awal dan bisa disela. Tiap baris minimal 44 px, "Menu lain" di kiri tombol tutup.

## Atribut `data-k…`

Boleh ditulis sendiri: `data-kseg`, `data-kchips`, `data-noscale` (tombol tidak mengecil saat ditekan),
`data-kikon` (kisi ikon menu HP di dalam lembar bawah; hanya untuk menu, bukan daftar pilihan).
Dipasang otomatis oleh `kaca.js` / `gerak.js`, jangan ditulis manual: `data-kt`, `data-kpanel`, `data-krow`, `data-kbar`,
`data-kdock`, `data-ksheet`, `data-kd`.

## Yang membuat aplikasi patah-patah

- `backdrop-filter` di isi halaman (hanya untuk menu, dok, dan dialog), latar `fixed` besar, animasi `height`, `top`, atau `box-shadow`.
- Memuat pustaka berat di halaman awal: pakai `lazy()` dan `LazyOnVisible`.
