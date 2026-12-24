"""Tahap 2: beri cahaya dan celana, lalu tulis gambar webp dan peta area. Pakai: python3 warna.py <folder kerja> <repo>"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, binary_dilation, binary_closing, distance_transform_edt

KERJA, REPO = sys.argv[1:3]
info = json.load(open(f'{KERJA}/info.json'))
NAMA = info['nama']
SK_PETA = 5      # piksel per cm peta area
PINGGANG, KELIM, SELANGKANG = 98.5, 58.0, 71.5  # tinggi celana dalam cm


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


hasil = {}
for nm, p in info['pandang'].items():
    x0, x1, y0, y1 = p['kotak']; sk = p['sk']; W, H = (x1 - x0) * sk, (y1 - y0) * sk
    z = np.fromfile(f'{KERJA}/{nm}.z', 'f4').reshape(H, W).astype('f8')
    n = np.fromfile(f'{KERJA}/{nm}.n', 'f4').reshape(H, W, 3).astype('f8')
    a = np.fromfile(f'{KERJA}/{nm}.a', 'u1').reshape(H, W)
    m = a > 0; z[~m] = 0
    kelopak = np.zeros_like(z)
    if nm == 'depan':  # rongga mata ditutup kelopak, dengan garis tipis di tepi bawahnya
        yy, xx = np.mgrid[0:H, 0:W]; lubang = m & (z < 8) & (np.abs(x0 + xx / sk) < 5.5) & (np.abs(y1 - yy / sk - 159.5) < 2.5)
        lubang = binary_dilation(lubang, iterations=3)
        _, (iy, ix) = distance_transform_edt(lubang, return_indices=True)
        z, n, a = z[iy, ix], n[iy, ix], a[iy, ix]
        bawah = lubang & ~np.roll(lubang, -4, axis=0); kelopak = G(bawah.astype('f8'), 1.6)
        n[lubang] = [0, .25, .97]
    n = np.dstack([mulus(n[..., k], m, .22 * sk) for k in range(3)]); n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
    rgb = cahaya(n, z, m, sk, (238, 226, 216), (118, 98, 96)) * (1 - .5 * np.clip(kelopak * 1.4, 0, 1))[..., None]
    if nm != 'telapak':
        Y = (y1 - (np.arange(H) + .5) / sk)[:, None] * np.ones((1, W)); X = x0 + (np.arange(W) + .5) / sk
        lengan = np.isin(a, [i for i, s in enumerate(NAMA) if any(k in s for k in ('hand', 'palm', 'nail_plate', 'perionyx', 'wrist', 'forearm', 'radial_foveola', 'elbow', 'cubital')) and 'foot' not in s])
        badan = m & ~lengan
        c = badan & (Y < PINGGANG + .25 * np.cos(X / 6)) & (Y > KELIM)
        for y in np.where((Y[:, 0] > SELANGKANG) & (Y[:, 0] < PINGGANG))[0]:
            q = np.where(c[y])[0]
            if len(q): c[y, q[0]:q[-1] + 1] = True
        c &= ~(np.isin(a, no('urogenital', 'anal')) & (Y < SELANGKANG))
        c = binary_closing(c, iterations=8)
        lebar = binary_dilation(c, iterations=int(.35 * sk)) & (Y > KELIM) & (Y < PINGGANG + .2) & ~lengan
        tahu = badan & c & ~binary_dilation(np.isin(a, no('urogenital', 'anal')), iterations=int(.5 * sk))
        jarak, (iy, ix) = distance_transform_edt(~tahu, return_indices=True)
        zc = np.where(tahu, z, z[iy, ix]); beku = zc.copy()
        for _ in range(60): zc = np.where(tahu, beku, G(zc, 6))  # permukaan kain terbentang di atas selangkangan
        zc = mulus(zc, lebar, 1.2 * sk)
        kain = cahaya(arah(zc, sk), zc, lebar, sk, (150, 172, 196), (48, 66, 92))
        kain *= (1 - .16 * ((Y > PINGGANG - 2.2) & (Y < PINGGANG - 1.95)) - .16 * ((Y < KELIM + 1.3) & (Y > KELIM + 1.1)))[..., None]
        bayang = G(lebar.astype('f8'), .5 * sk)[..., None] * (m & ~lebar & ~lengan)[..., None]
        rgb = np.where(lebar[..., None], kain, rgb * (1 - .45 * bayang)); m = m | lebar
        kosong = np.isin(a, no('urogenital', 'anal')) & ~lebar; m &= ~kosong
    al = (m * 255.)[..., None]
    kali = 2
    pre = np.dstack([rgb * (al / 255), al]).reshape(H // kali, kali, W // kali, kali, 4).mean((1, 3))
    keluar = np.dstack([pre[..., :3] / np.maximum(pre[..., 3:] / 255, 1e-3), pre[..., 3]])
    os.makedirs(f'{REPO}/public/peta-tubuh', exist_ok=True)
    Image.fromarray(np.clip(keluar, 0, 255).astype('u1'), 'RGBA').save(f'{REPO}/public/peta-tubuh/{nm}.webp', quality=86, method=6)

    # peta area: contoh tiap 1/SK_PETA cm; ditulis sebagai [jumlah, nomor] beruntun basis 36
    f = sk // SK_PETA; s = a[f // 2::f, f // 2::f]; ada = m[f // 2::f, f // 2::f]
    _, (iy, ix) = distance_transform_edt(s == 0, return_indices=True); s = np.where(ada, s[iy, ix], 0).ravel()
    ubah = np.flatnonzero(np.diff(s)) + 1; mulai = np.r_[0, ubah]; pjg = np.diff(np.r_[mulai, len(s)])
    hasil[nm] = dict(w=W // f, h=H // f, x0=x0, y1=y1, sk=SK_PETA, isi=[(int(l), int(s[i])) for i, l in zip(mulai, pjg)])

pakai = sorted({v for h in hasil.values() for _, v in h['isi'] if v}); baru = {0: 0, **{v: i + 1 for i, v in enumerate(pakai)}}
b36 = lambda v: np.base_repr(v, 36).lower()
teks = ['// Dibuat oleh tools/peta-tubuh/warna.py, jangan diubah tangan. Area tubuh per 0,2 cm: "jumlah.nomor" beruntun (basis 36).',
        '// Sumber: Z-Anatomy, CC BY-SA 4.0 (lihat public/peta-tubuh/LISENSI.txt).',
        f"export const AREA = {json.dumps([''] + [NAMA[v] for v in pakai])};", 'export const PETA = {']
for nm, h in hasil.items():
    isi = ' '.join(f'{b36(l)}.{b36(baru[v])}' for l, v in h['isi'])
    teks.append(f"  {nm}: {{ w: {h['w']}, h: {h['h']}, x0: {h['x0']}, y1: {h['y1']}, sk: {h['sk']}, isi: '{isi}' }},")
os.makedirs(f'{REPO}/src/lib/petaTubuh', exist_ok=True)
open(f'{REPO}/src/lib/petaTubuh/peta.js', 'w').write('\n'.join(teks) + '\n};\n')
