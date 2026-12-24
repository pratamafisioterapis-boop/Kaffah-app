"""Peta dermatom, langkah 2: kode per titik (dermatom.json) menjadi garis batas halus di src/lib/petaTubuh/petaDermatom.js.
   python3 dermatom.py <folder kerja> <repo>      butuh numpy, scipy, contourpy"""
import json, sys
import numpy as np
from scipy import ndimage as nd
from contourpy import contour_generator
KERJA, REPO = sys.argv[1:3]
data = json.load(open(f'{KERJA}/dermatom.json'))

def sederhana(P, tol):
    if len(P) < 3: return P
    a, b = P[0], P[-1]; d = b - a; n = np.hypot(*d)
    j = np.abs(d[0] * (P[:, 1] - a[1]) - d[1] * (P[:, 0] - a[0])) / n if n > 1e-9 else np.hypot(*(P - a).T)
    i = int(j.argmax())
    return np.vstack([sederhana(P[:i + 1], tol)[:-1], sederhana(P[i:], tol)]) if j[i] > tol else np.array([a, b])

def zona(a):
    w, h, sk = a['w'], a['h'], a['sk']; kode = sorted({k for k in a['D'] if k})
    L = np.array([kode.index(k) + 1 if k else 0 for k in a['D']]).reshape(h, w); isi = L > 0
    B = 12; L = np.pad(np.hstack([L[:, B - 1::-1], L]), ((B, B), (0, B)))                       # cermin di garis tengah
    jauh, (jy, jx) = nd.distance_transform_edt(L == 0, return_indices=True); L = L[jy, jx]       # melebar ke luar tubuh; dipotong gambar
    M = np.array([nd.gaussian_filter((L == i + 1).astype(float), 1.6) for i in range(len(kode))]); juara = M.argmax(0)
    hasil = []
    for i, k in enumerate(kode):
        lain = np.delete(M, i, 0).max(0); F = np.where(jauh < 7, M[i] - lain, -np.ones_like(lain) * .02)
        d, bagus = '', False
        for P in contour_generator(z=F).lines(0):
            P = np.asarray(P); luas = abs(np.dot(P[:, 0], np.roll(P[:, 1], 1)) - np.dot(P[:, 1], np.roll(P[:, 0], 1))) / 2 / sk ** 2
            if luas < 1.2 or P[:, 0].max() < B + 2: continue
            P = sederhana(P, .3); X = np.maximum(0, (P[:, 0] - B + .5) / sk); Y = (P[:, 1] - B + .5) / sk - a['y1']
            q = np.round(np.stack([X, Y], 1) * 10).astype(int); g = np.diff(q, axis=0); g = g[(g != 0).any(1)]
            d += f'M{q[0][0]} {q[0][1]}l' + ' '.join(f'{x} {y}' for x, y in g) + 'z'
        z = (juara[B:-B, B:-B] == i) & isi; e = nd.distance_transform_edt(np.pad(z, ((1, 1), (1, 1))))[1:-1, 1:-1]
        gy, gx = np.indices(e.shape); cx = gx[z].mean(); cy = gy[z].mean()                          # paling lega, condong ke tengah zona
        y, x = np.unravel_index((e - .12 * np.hypot(gx - cx, gy - cy) - 99 * ~z).argmax(), e.shape)
        if d: hasil.append([k, d.replace(' -', '-'), round((x + .5) / sk, 1), round(a['y1'] - (y + .5) / sk, 1), round(float(e[y, x]) / sk, 1)])
    return hasil

out = {}
for n, a in data.items():
    s, v = n.split('-'); out.setdefault(s, {})[v] = zona(a); print(n, len(out[s][v]), 'zona', sum(len(z[1]) for z in out[s][v]))
open(f'{REPO}/src/lib/petaTubuh/petaDermatom.js', 'w').write('// Dibuat oleh tools/peta-tubuh/dermatom.py. Jangan diubah dengan tangan.\n// [kode, batas (0,1 cm, x > 0; sisi lain cermin), x dan y label (cm), jari-jari ruang label (cm)]\nexport const DERMATOM = ' + json.dumps(out, separators=(',', ':')) + ';\n')
