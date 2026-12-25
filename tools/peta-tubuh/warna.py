"""Tahap 2: beri cahaya dan celana, lalu tulis gambar webp dan peta area. Pakai: python3 warna.py <folder kerja> <repo>"""
import json, os, sys
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as G, binary_dilation, binary_closing, binary_erosion, distance_transform_edt

KERJA, REPO = sys.argv[1:3]
SIAPA = ('pria', 'wanita')
info = json.load(open(f'{KERJA}/info.json'))
NAMA = info['nama']
SK_PETA = 5      # piksel per cm peta area
CELANA = {'pria': (98.5, 58.0, 71.5), 'wanita': (101.5, 56.0, 72.4)}  # tinggi pinggang, kelim, dan selangkangan dalam cm
MATA = {'pria': (159.5, 8), 'wanita': (151.3, 5.2)}  # tinggi mata; yang lebih dalam dari angka kedua adalah rongga
CELAH_W = [(140, 13.4), (117, 13.4), (104, 15), (95, 17), (85, 21), (-2, 21)]  # batas lengan dan badan wanita: (tinggi, jarak dari garis tengah)
# kaus tanpa lengan, separuh kanan: (jarak dari garis tengah, tinggi)
KAUS = {'depan': [(0, 126.6), (2.6, 127.2), (4.6, 129.4), (5.7, 133), (6, 140), (10.9, 140), (10.7, 133), (10.8, 127), (11.9, 121.5), (13.7, 117.6), (16, 116)],
        'belakang': [(0, 130.4), (2.8, 130.8), (4.8, 132.6), (5.8, 135.4), (6, 140), (10.9, 140), (10.7, 133), (10.6, 127), (11.5, 121.5), (13.7, 117.6), (16, 116)]}


def no(*awal):
    return [i for i, n in enumerate(NAMA) if n and any(n.startswith(a) for a in awal)]


def mulus(d, m, s):  # kabur hanya di dalam mask
    w = G(m.astype('f8'), s)
    return G(np.where(m, d, 0), s) / np.maximum(w, 1e-6)


def arah(z, sk):
    gy, gx = np.gradient(z * sk)
    n = np.dstack([-gx, gy, np.ones_like(z)])
    return n / np.linalg.norm(n, axis=2, keepdims=True)


def cahaya(n, z, m, sk, warna, gelap):
    kunci = np.clip(n @ (np.array([-.42, .55, .72]) / np.linalg.norm([-.42, .55, .72])), 0, 1)
    isi = np.clip(n @ (np.array([.75, .1, .55]) / np.linalg.norm([.75, .1, .55])), 0, 1)
    tepi = (1 - np.clip(n[..., 2], 0, 1)) ** 2.2
    lekuk = np.ones_like(z)
    for r, k in ((.5, .22), (1.6, .12), (4, .05)):  # bagian yang lebih dalam dari sekitarnya jadi lebih gelap
        lekuk *= 1 - np.clip((mulus(z, m, r * sk) - z) / r, -.35, 1) * k * 2
    t = np.clip((.30 + .62 * kunci + .16 * isi) * lekuk - .16 * tepi, 0, 1.06)[..., None]
    return np.array(gelap) + (np.array(warna) - np.array(gelap)) * t




def kurva(P, n=24):  # garis halus lewat titik-titik (Catmull-Rom)
    P = np.array([P[0]] + P + [P[-1]], 'f8'); t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return np.vstack([.5 * (2 * P[i] + (P[i + 1] - P[i - 1]) * t + (2 * P[i - 1] - 5 * P[i] + 4 * P[i + 1] - P[i + 2]) * t ** 2 + (3 * P[i] - P[i - 1] - 3 * P[i + 1] + P[i + 2]) * t ** 3) for i in range(1, len(P) - 2)])


def isi_poligon(P, W, H, x0, y1, sk):
    im = Image.new('L', (W, H)); ImageDraw.Draw(im).polygon([((x - x0) * sk, (y1 - y) * sk) for x, y in P], fill=1)
    return np.array(im) > 0


def pakaikan(rgb, z, m, badan, c, lebar, tahu, sk, halus, warna, gelap):
    """Bentangkan kain di atas badan: permukaan dihaluskan supaya lekuk tubuh di bawahnya tidak tergambar."""
    _, (iy, ix) = distance_transform_edt(~tahu, return_indices=True)
    zc = np.where(tahu, z, z[iy, ix]); beku = zc.copy()
    for _ in range(60): zc = np.where(tahu, beku, G(zc, 6))
    zc = mulus(zc, lebar, halus * sk)
    kain = cahaya(arah(zc, sk), zc, lebar, sk, warna, gelap)
    bayang = G(lebar.astype('f8'), .5 * sk)[..., None] * (m & ~lebar & badan)[..., None]
    return np.where(lebar[..., None], kain, rgb * (1 - .45 * bayang)), m | lebar


def rambut(rgb, z, m, X, Y, sk, belakang):
    """Rambut wanita disisir ke belakang dan digelung; telinga dan leher tetap terlihat."""
    aX = np.abs(X)
    if belakang: akar = (Y > 145.2 + .012 * aX ** 2.2) & ~((aX > 6.3) & (Y < 152.2))
    else: akar = Y > np.interp(aX, [0, 2, 3.6, 4.9, 5.8, 6.4, 7], [158.4, 158.2, 157.2, 155, 152.6, 150.4, 149.6])
    akar &= m & (Y > 144) & (aX < 7.6) & ~((aX > 6.9) & (Y < 152))
    k = binary_dilation(akar, iterations=int(.45 * sk)) & (akar | ~m)
    k = G(k.astype('f8'), .12 * sk) > .5
    _, (iy, ix) = distance_transform_edt(~(m & k), return_indices=True)
    zc = mulus(z[iy, ix], k, .8 * sk); px, py = (0, 153.6) if belakang else (0, 147)
    sudut = np.arctan2(X - px, Y - py); rng = np.random.RandomState(4)
    helai = np.interp((sudut + np.pi) / (2 * np.pi) * 1400, np.arange(1401), G(rng.rand(1401), 1.1)) - .5
    if belakang:
        r = np.hypot(X, (Y - 153.6) * 1.08); g = r < 3.7; zc = np.where(g, zc + 3.2 * np.sqrt(np.clip(1 - (r / 3.7) ** 2, 0, 1)), zc)
        helai = np.where(g, -.1 * np.sin(r * 5.2 + sudut * 1.0) + .4 * helai, helai)
    n = arah(zc, sk); w = cahaya(n, zc, k, sk, (112, 88, 78), (34, 26, 28)) * (1 + .75 * helai[..., None])
    halo = G(k.astype('f8'), .25 * sk)[..., None] * (m & ~k)[..., None]
    return np.where(k[..., None], w, rgb * (1 - .3 * halo)), m | k


def buat(tugas):
    siapa, nm = tugas; p = info['pandang'][nm]; PINGGANG, KELIM, SELANGKANG = CELANA[siapa]
    x0, x1, y0, y1 = p['kotak']; sk = p['sk']; W, H = (x1 - x0) * sk, (y1 - y0) * sk
    baca = lambda e, t, *u: np.fromfile(f'{KERJA}/{siapa}-{nm}.{e}', t).reshape(H, W, *u)
    z, n, a = baca('z', 'f4').astype('f8'), baca('n', 'f4', 3).astype('f8'), baca('a', 'u1')
    m = a > 0; z[~m] = 0; Y = (y1 - (np.arange(H) + .5) / sk)[:, None] * np.ones((1, W)); X = (x0 + (np.arange(W) + .5) / sk)[None] * np.ones((H, 1))
    kelopak = np.zeros_like(z)
    if nm == 'depan':  # rongga mata ditutup kelopak, dengan garis tipis di tepi bawahnya
        ym, dalam = MATA[siapa]; lubang = m & (z < dalam) & (np.abs(X) < 5) & (np.abs(Y - ym) < 1.6)
        lubang = binary_dilation(lubang, iterations=3)
        _, (iy, ix) = distance_transform_edt(lubang, return_indices=True)
        z, n, a = z[iy, ix], n[iy, ix], a[iy, ix]
        bawah = lubang & ~np.roll(lubang, -4, axis=0); kelopak = G(bawah.astype('f8'), 1.6)
        n[lubang] = [0, .25, .97]
    n = np.dstack([mulus(n[..., k], m, .22 * sk) for k in range(3)]); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
    rgb = cahaya(n, z, m, sk, (238, 226, 216), (118, 98, 96)) * (1 - .5 * np.clip(kelopak * 1.4, 0, 1))[..., None]
    if nm != 'telapak':
        if siapa == 'pria':
            lengan = np.isin(a, [i for i, s in enumerate(NAMA) if any(k in s for k in ('hand', 'palm', 'nail_plate', 'perionyx', 'wrist', 'forearm', 'radial_foveola', 'elbow', 'cubital')) and 'foot' not in s])
            tutup = np.isin(a, no('urogenital', 'anal'))
        else:
            lengan = m & (np.abs(X) > np.interp(Y, *zip(*CELAH_W[::-1]))) & (Y < 117); tutup = m & (np.abs(X) < 2.6) & (Y > 72) & (Y < 80)
        badan = m & ~lengan
        c = badan & (Y < PINGGANG + .25 * np.cos(X / 6)) & (Y > KELIM)
        for y in np.where((Y[:, 0] > SELANGKANG) & (Y[:, 0] < PINGGANG))[0]:
            q = np.where(c[y])[0]
            if len(q): c[y, q[0]:q[-1] + 1] = True
        if siapa == 'pria': c &= ~(tutup & (Y < SELANGKANG))
        c = binary_closing(c, iterations=8)
        lebar = binary_dilation(c, iterations=int(.35 * sk)) & (Y > KELIM) & (Y < PINGGANG + .2) & ~lengan
        tahu = badan & c & ~binary_dilation(tutup, iterations=int(.5 * sk))
        rgb, m = pakaikan(rgb, z, m, badan, c, lebar, tahu, sk, 3.2 if (siapa, nm) == ('wanita', 'depan') else 1.2, (150, 172, 196), (48, 66, 92))
        rgb = rgb * (1 - lebar * (.16 * ((Y > PINGGANG - 2.2) & (Y < PINGGANG - 1.95)) + .16 * ((Y < KELIM + 1.3) & (Y > KELIM + 1.1))))[..., None]
        if siapa == 'pria': m &= ~(tutup & ~lebar)
        else:
            K = kurva(KAUS[nm]); sisi = np.vstack([K, [(17, 98.4), (0, 98.0)]])
            pola = isi_poligon(np.vstack([sisi, sisi[::-1] * [-1, 1]]), W, H, x0, y1, sk)
            c = badan & pola; lebar = binary_dilation(c, iterations=int(.4 * sk)) & pola & ~lengan & (badan | (Y > 131))
            lebar &= Y > 98.2 + .3 * np.cos(X / 5)
            rgb, m = pakaikan(rgb, z, m, badan, c, lebar, c, sk, 2.8, (172, 191, 212), (66, 86, 114))
            tepi = lebar & ~binary_erosion(lebar, iterations=int(.75 * sk)); dalam_ = lebar & ~binary_erosion(lebar, iterations=int(.62 * sk))
            rgb = rgb * (1 - .13 * G((tepi & ~dalam_).astype('f8'), .8))[..., None]
            rgb, m = rambut(rgb, z, m, X, Y, sk, nm == 'belakang')
    al = (m * 255.)[..., None]; kali = 2
    pre = np.dstack([rgb * (al / 255), al]).reshape(H // kali, kali, W // kali, kali, 4).mean((1, 3))
    keluar = np.dstack([pre[..., :3] / np.maximum(pre[..., 3:] / 255, 1e-3), pre[..., 3]])
    os.makedirs(f'{REPO}/public/peta-tubuh/{siapa}', exist_ok=True)
    Image.fromarray(np.clip(keluar, 0, 255).astype('u1'), 'RGBA').save(f'{REPO}/public/peta-tubuh/{siapa}/{nm}.webp', quality=86, method=6)

    # peta area: contoh tiap 1/SK_PETA cm. Pria berisi nomor area atlas; wanita hanya siluet, dipadankan ke pria di area.js.
    f = sk // SK_PETA; s = a[f // 2::f, f // 2::f]; ada = m[f // 2::f, f // 2::f]
    _, (iy, ix) = distance_transform_edt(s == 0, return_indices=True); s = np.where(ada, s[iy, ix], 0).ravel()
    if siapa == 'wanita': s = (s > 0).astype(int)
    ubah = np.flatnonzero(np.diff(s)) + 1; mulai = np.r_[0, ubah]; pjg = np.diff(np.r_[mulai, len(s)])
    return siapa, nm, dict(w=W // f, h=H // f, x0=x0, y1=y1, sk=SK_PETA, isi=[(int(l), int(s[i])) for i, l in zip(mulai, pjg)])


hasil = {s: {v: None for v in info['pandang']} for s in SIAPA}
with Pool(min(6, os.cpu_count() or 1)) as kolam:
    for siapa, nm, h in kolam.map(buat, [(s, v) for s in SIAPA for v in info['pandang']], chunksize=1): hasil[siapa][nm] = h
pakai = sorted({v for h in hasil['pria'].values() for _, v in h['isi'] if v}); baru = {0: 0, **{v: i + 1 for i, v in enumerate(pakai)}}
b36 = lambda v: np.base_repr(v, 36).lower()
teks = ['// Dibuat oleh tools/peta-tubuh/warna.py, jangan diubah tangan. Area tubuh per 0,2 cm: "jumlah.nomor" beruntun (basis 36).',
        '// Sumber: Z-Anatomy, CC BY-SA 4.0 (lihat public/peta-tubuh/LISENSI.txt). Peta wanita hanya siluet (0 / 1).',
        f"export const AREA = {json.dumps([''] + [NAMA[v] for v in pakai])};", 'export const PETA = {']
for siapa, daftar in hasil.items():
    teks.append(f'  {siapa}: {{')
    for nm, h in daftar.items():
        isi = ' '.join(f"{b36(l)}.{b36(baru[v] if siapa == 'pria' else v)}" for l, v in h['isi'])
        teks.append(f"    {nm}: {{ w: {h['w']}, h: {h['h']}, x0: {h['x0']}, y1: {h['y1']}, sk: {h['sk']}, isi: '{isi}' }},")
    teks.append('  },')
os.makedirs(f'{REPO}/src/lib/petaTubuh', exist_ok=True)
open(f'{REPO}/src/lib/petaTubuh/peta.js', 'w').write('\n'.join(teks) + '\n};\n')
