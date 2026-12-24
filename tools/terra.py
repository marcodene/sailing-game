#!/usr/bin/env python3
"""Paesaggio vero dell'Alto Garda per il gioco: da dati aperti ad atlante, maglia, alberi e case.
Fonti: quote TINITALY 1.1 (INGV, CC BY 4.0), Ortofoto Digitale 2015 - PAT, Ufficio Sistemi Informativi - Servizio Geologico, Provincia Autonoma di Trento (CC BY 2.5 IT), ombreggiature LiDAR PAT 2014/2018 (CC BY 4.0 secondo le note del portale), Sentinel-2 cloudless 2016 di EOX (CC BY 4.0).
Le immagini di partenza (schermate PNG dei servizi WMS, vedi `scatti`) stanno in $TERRA; uso: python3 tools/terra.py tappa ...
Coordinate di gioco: x est, y nord, origine nel lago; UTM 32N ruotato di TH gradi (il nord del gioco e' l'asse del lago)."""
import os, sys, json, time
import numpy as np, numba as nb
from scipy import ndimage as ndi
DIR = os.environ.get('TERRA', '/tmp/monti/geo'); OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'data')
OX, OY, TH = 643650., 5080675., 14.; LAGO = 65.0  # origine UTM, rotazione, livello del lago
CT, ST = np.cos(np.radians(TH)), np.sin(np.radians(TH)); SOLE = (238., 31.)  # azimut di gioco e altezza
RT = (-790., 900., -2600., 1180.)  # rettangolo navigabile
SX, SYS, SYN = 55., -1900., 480.  # segmento centrale: i raggi escono dai suoi fianchi e a ventaglio dagli estremi
NS, CW, CH = 8, 4096, 1024  # settori, colonne e righe dell'atlante per settore
KT = .87 / (2 * 6371000.)  # curvatura terrestre con rifrazione
F = lambda n: os.path.join(DIR, n)
def utm(x, y): return OX + x * CT + y * ST, OY - x * ST + y * CT
def gioco(e, n): e = e - OX; n = n - OY; return e * CT - n * ST, e * ST + n * CT

# ---------- quote ----------
@nb.njit(fastmath=True)
def bil(M, r, c):
    H, W = M.shape
    if r < 0 or c < 0 or r >= H - 1 or c >= W - 1: return -1e9
    i = int(r); j = int(c); f = r - i; g = c - j
    return (M[i, j] * (1 - g) + M[i, j + 1] * g) * (1 - f) + (M[i + 1, j] * (1 - g) + M[i + 1, j + 1] * g) * f
@nb.njit(fastmath=True)
def quota(Q, x, y):  # gioco -> quota sul lago, senza curvatura; Q = (2 m, 10 m, 40 m)
    e = 643650. + x * .9702957262759965 + y * .24192189559966773; n = 5080675. - x * .24192189559966773 + y * .9702957262759965
    h = bil(Q[0], (5085499. - n) / 2, (e - 640001.) / 2)
    if h > -1e8: return h
    h = bil(Q[1], (5091995. - n) / 10, (e - 634005.) / 10)
    if h < -1e8: h = bil(Q[2], (5125980. - n) / 40, (e - 613020.) / 40)
    return h - 65. if h > -1e8 else -2.
def dem(): return np.load(F('fine2.npy')), np.load(F('dem10.npy')), np.load(F('far40.npy'))
def quote():
    import cv2
    land = np.load(F('terra1.npy')); d = cv2.distanceTransform(land.astype(np.uint8), cv2.DIST_L2, 5) - cv2.distanceTransform((~land).astype(np.uint8), cv2.DIST_L2, 5); d = cv2.resize(d, (NW // 2, NH // 2), interpolation=cv2.INTER_AREA)
    D = np.load(F('dem10.npy')).astype(np.float64) - LAGO; c = (NE0 + 2 * (np.arange(NW // 2) + .5) - 634000) / 10 - .5; r = (5092000 - (NN1 - 2 * (np.arange(NH // 2) + .5))) / 10 - .5
    H = np.zeros((NH // 2, NW // 2), np.float32); co = ndi.spline_filter(D, 3)
    for i in range(0, NH // 2, 500): R, C = np.meshgrid(r[i:i + 500], c, indexing='ij'); H[i:i + 500] = ndi.map_coordinates(co, [R, C], order=3, prefilter=False)
    # rilievo LiDAR della Rocchetta e del Ponale (forma dalle ombreggiature): solo lo scarto fine
    z = np.load(F('t_zt.npy')); z = cv2.resize(z, (750, 400), interpolation=cv2.INTER_AREA) - LAGO; r0, c0 = (NN1 - 5081200) // 2, (641500 - NE0) // 2; w = np.minimum(np.minimum(np.arange(400), 399 - np.arange(400))[:, None], np.minimum(np.arange(750), 749 - np.arange(750))[None])
    w = np.clip(w / 45., 0, 1); w = w * w * (3 - 2 * w); S = (slice(r0, r0 + 400), slice(c0, c0 + 750)); H[S] = H[S] * (1 - w) + z * w
    # riva: la quota parte dal bordo vero e raggiunge quella del rilievo in pochi metri
    k = np.clip(d / 11., 0, 1); k = k * k * (3 - 2 * k); up = np.maximum(H, .7 + .10 * np.clip(d, 0, 25)); H = np.where(d > 0, .5 + (up - .5) * k, np.maximum(-4., -.35 + .30 * d)); np.save(F('fine2.npy'), H.astype(np.float32)); np.save(F('riva2.npy'), d.astype(np.float32)); print('quote fini', H.min(), H.max())

# ---------- raggi ----------
LW = SYN - SYS; PERIM = 2 * LW + 2 * np.pi * 1000.  # i ventagli valgono come archi di raggio 1000 m
def raggio(q):  # q in metri lungo il perimetro: 0 = inizio lato ovest (sud), poi nord, est, sud. Ritorna base e direzione
    q = np.asarray(q, float) % PERIM; a = np.pi * 1000.; bx = np.full(q.shape, SX); by = np.zeros(q.shape); th = np.zeros(q.shape)
    k = q < LW; by[k] = SYS + q[k]; th[k] = -np.pi / 2
    k = (q >= LW) & (q < LW + a); by[k] = SYN; th[k] = -np.pi / 2 + (q[k] - LW) / 1000.
    k = (q >= LW + a) & (q < 2 * LW + a); by[k] = SYN - (q[k] - LW - a); th[k] = np.pi / 2
    k = q >= 2 * LW + a; by[k] = SYS; th[k] = np.pi / 2 + (q[k] - 2 * LW - a) / 1000.
    return bx, by, np.sin(th), np.cos(th)
def vedute():  # punti d'osservazione in barca, piu' pesanti verso il centro
    p = []
    for x in (-700, -330, 55, 440, 810):
        for y in (1080, 620, 200, -220, -700, -1300, -2000, -2500): p.append((x, y, 2.2, np.exp(-((x - 55) / 650) ** 2 - ((y + 150) / 1100) ** 2) + .06))
    p = np.array(p); p[:, 3] /= p[:, 3].sum(); return p
@nb.njit(parallel=True, fastmath=True)
def profili(Qz, bx, by, dx, dy, D, V):
    Q, N, K = len(bx), len(D), len(V); Z = np.zeros((Q, N), np.float32); rho = np.zeros((Q, N), np.float32); lat = np.zeros((Q, N), np.float32); vis = np.zeros((Q, N), np.float32)
    for q in nb.prange(Q):
        for i in range(N): x = bx[q] + dx[q] * D[i]; y = by[q] + dy[q] * D[i]; Z[q, i] = quota(Qz, x, y) - .87 / (2 * 6371000.) * (x * x + y * y)
        for i in range(1, N - 1):
            x = bx[q] + dx[q] * D[i]; y = by[q] + dy[q] * D[i]; z = Z[q, i]
            if z < .3: continue
            s = (Z[q, i + 1] - Z[q, i - 1]) / (D[i + 1] - D[i - 1]); a = 0.; b = 0.; vv = 0.; L = np.sqrt(1 + s * s)
            for k in range(K):
                ex = V[k, 0] - x; ey = V[k, 1] - y; ez = V[k, 2] - z; R = np.sqrt(ex * ex + ey * ey + ez * ez); H = np.sqrt(ex * ex + ey * ey); ok = True; t = 14.
                while t < H - 10:  # vista libera, con 7 m di chioma
                    px = x + ex * t / H; py = y + ey * t / H
                    if quota(Qz, px, py) - .87 / (2 * 6371000.) * (px * px + py * py) > z + 7 + (ez - 7) * t / H: ok = False; break
                    t += max(9., min(t * .035, 70.))
                if ok:
                    # componente del passo lungo il raggio perpendicolare allo sguardo
                    c = (dx[q] * ex + dy[q] * ey + s * ez) / (L * R); w = V[k, 3]; m = max(R, 260.); a += w * (1 - c * c) * L * L / (m * m); vv += w; e = (-dy[q] * ex + dx[q] * ey) / R; b += w * (1 - e * e) / (m * m)
            rho[q, i] = np.sqrt(a); lat[q, i] = np.sqrt(b); vis[q, i] = vv
    return Z, rho, lat, vis
@nb.njit(parallel=True, fastmath=True)
def _riva(Qz, bx, by, dx, dy):  # prima terra larga almeno 12 m lungo il raggio
    o = np.full(len(bx), 34000.)
    for q in nb.prange(len(bx)):
        t = 560.; run = 0.; st = 0.
        while t < 34000:
            h = quota(Qz, bx[q] + dx[q] * t, by[q] + dy[q] * t); s = 1.5 if t < 6000 else 10.
            if h > .25:
                if run == 0: st = t
                run += s
                if run >= 12: o[q] = st; break
            else: run = 0.
            t += s
    return o
def rive(q): return _riva(dem(), *raggio(q))
def griglia_d(): # distanze dal segmento: 8 m vicino, poi in proporzione
    d = [600.]
    while d[-1] < 34000: d.append(d[-1] + max(8., (d[-1] - 900) * .0042))
    return np.array(d)
def mappa():
    Qz = dem(); D = griglia_d(); Q = 2400; q = (np.arange(Q) + .5) * PERIM / Q; bx, by, dx, dy = raggio(q); t = time.time()
    Z, rho, lat, vis = profili(Qz, bx, by, dx, dy, D, vedute()); print('profili', Z.shape, round(time.time() - t, 1), 's')
    fan = np.where((np.abs(dx) > .999999), 0, 1) # nei ventagli la larghezza della colonna cresce con la distanza
    wid = np.where(fan[:, None] > 0, D[None] / 1000., 1.); dd = np.gradient(D); lat = lat * wid
    # colonne: quanto serve in media pesata sull'area vista
    A = rho * dd * lat; need = (A * lat).sum(1) / (A.sum(1) + 1e-9); need = np.maximum(need, .12e-3); s = 2400 / PERIM * 90; need = ndi.gaussian_filter1d(need, s, mode='wrap'); C = np.concatenate([[0], np.cumsum(need)]); tot = C[-1] * PERIM / Q; print('colonne a un pixel da .75 mrad:', tot / .75e-3); C /= C[-1]
    # righe: densita' lungo il raggio, lisciata fra colonne vicine
    land = Z > .3; eps = np.where(land, .06, .0) * np.gradient(D) * 0; r = rho.copy(); r += .10 * ndi.maximum_filter(rho, (25, 9)); r = ndi.gaussian_filter(r, (14, 1.6), mode=('wrap', 'nearest'))
    dr = rive(q); r[D[None] < dr[:, None] + 2] = 0; r += 1e-9; R = np.cumsum(r * dd, 1); tr = R[:, -1].copy(); print('righe a un pixel da .75 mrad: mediana %.0f, 90%% %.0f, max %.0f' % tuple(np.percentile(tr / .75e-3, [50, 90, 100]))); R /= R[:, -1:]; vv = np.linspace(0, 1, 257); Dv = np.stack([np.interp(vv, R[i], D) for i in range(Q)])
    # colonne dell'atlante: nodi u regolari
    un = np.linspace(0, 1, 513); qn = np.interp(un, C, np.linspace(0, PERIM, Q + 1)); G = np.zeros((len(un), 257)); qq = np.concatenate([[q[-1] - PERIM], q, [q[0] + PERIM]]); Dw = np.vstack([Dv[-1:], Dv, Dv[:1]])
    for j in range(257): G[:, j] = np.interp(qn, qq, Dw[:, j])
    np.savez(F('mappa.npz'), un=un, qn=qn, G=G, D=D, q=q, Z=Z, rho=rho, lat=lat, vis=vis, dr=dr); print('q ai bordi dei settori', qn[::512 // NS])
    for k in range(NS): a = raggio(qn[k * 512 // NS:k * 512 // NS + 1]); print('settore', k, 'comincia da', np.degrees(np.arctan2(a[2], a[3]))[0].round(1), 'gradi, y', a[1][0].round())

# ---------- mosaici di colore ----------
NE0, NN1, NW, NH = 640000, 5085500, 8000, 10000  # vicino, 1 m: colonna 0 = E 640000, riga 0 = N 5085500
WE0, WN1, WW, WH = 628000, 5106000, 4000, 6750   # largo, 8 m
def _img(f):
    from PIL import Image
    return np.array(Image.open(f).convert('RGB'))
def mosaico():
    import cv2, glob, re
    from pyproj import Transformer
    near = np.zeros((NH, NW, 3), np.uint8); q = np.zeros((NH, NW), np.uint8); wide = np.zeros((WH, WW, 3), np.float32); wq = np.zeros((WH, WW), np.uint8)
    T = Transformer.from_crs(32632, 3857, always_xy=True); X = np.zeros((WH, WW)); Y = np.zeros((WH, WW))
    for i in range(WH): X[i], Y[i] = T.transform(WE0 + 8 * (np.arange(WW) + .5), np.full(WW, WN1 - 8 * (i + .5)))
    L = sorted(glob.glob(F('raw/s2_*.png')), key=lambda f: -(float(f.split('_')[3]) - float(f.split('_')[1])))
    for f in L:  # dal piu' grossolano al piu' fine
        x0, y0, x1, y1 = [float(v) for v in os.path.basename(f)[3:-4].split('_')]; a = _img(f); mx = ((X - x0) / (x1 - x0) * a.shape[1] - .5).astype(np.float32); my = ((y1 - Y) / (y1 - y0) * a.shape[0] - .5).astype(np.float32); r = cv2.remap(a, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE); m = (mx > 1) & (my > 1) & (mx < a.shape[1] - 2) & (my < a.shape[0] - 2); wide[m] = r[m]; wq[m] = 1
    sat = wide.copy(); orto = np.zeros_like(wide); oq = np.zeros((WH, WW), bool)
    for lev in (4, 2, 1):
        for f in sorted(glob.glob(F('raw/o%d_*.png' % lev))):
            x0, y0 = map(int, re.findall(r'_(\d+)_(\d+)', os.path.basename(f))[0]); a = _img(f); h, w = a.shape[:2]; bad = (a.min(2) > 247).astype(np.uint8); nl, lb, st, _ = cv2.connectedComponentsWithStats(bad, connectivity=4); big = np.zeros(nl, bool); big[1:] = st[1:, 4] > 60000 // lev ** 2; bad = cv2.dilate(big[lb].astype(np.uint8), np.ones((2 * (10 // lev) + 5,) * 2, np.uint8)) > 0
            k = 8 // lev  # largo
            c0 = int(np.ceil((x0 - WE0) / 8)); r0 = int(np.ceil((WN1 - (y0 + h * lev)) / 8)); sx = int((WE0 + 8 * c0 - x0) / lev); sy = int(((y0 + h * lev) - (WN1 - 8 * r0)) / lev); hh, ww = (h - sy) // k, (w - sx) // k; A = a[sy:sy + hh * k, sx:sx + ww * k].reshape(hh, k, ww, k, 3).mean((1, 3)); B = bad[sy:sy + hh * k, sx:sx + ww * k].reshape(hh, k, ww, k).max((1, 3)); r1, c1 = min(WH, r0 + hh), min(WW, c0 + ww); m = ~B[:r1 - r0, :c1 - c0]; orto[r0:r1, c0:c1][m] = A[:r1 - r0, :c1 - c0][m]; oq[r0:r1, c0:c1] |= m
            u = a if lev == 1 else cv2.resize(a, (w * lev, h * lev), interpolation=cv2.INTER_CUBIC); b = bad if lev == 1 else cv2.resize(bad.astype(np.uint8), (w * lev, h * lev), interpolation=cv2.INTER_NEAREST) > 0; c0 = x0 - NE0; r0 = NN1 - (y0 + h * lev); a0, b0 = max(0, -r0), max(0, -c0); r1, c1 = min(NH, r0 + h * lev), min(NW, c0 + w * lev)
            if r1 <= max(0, r0) or c1 <= max(0, c0): continue
            S = (slice(max(0, r0), r1), slice(max(0, c0), c1)); U = (slice(a0, a0 + r1 - max(0, r0)), slice(b0, b0 + c1 - max(0, c0))); m = ~b[U]; near[S][m] = u[U][m]; q[S][m] = {4: 1, 2: 2, 1: 3}[lev]
    # satellite portato ai colori dell'ortofoto: regressione dove ci sono tutti e due, sui colori lisciati
    g = lambda a, s: cv2.GaussianBlur(a, (0, 0), s); m = cv2.erode(oq.astype(np.uint8), np.ones((15, 15))) > 0; m &= wq > 0; S = g(sat, 3)[m][::37].astype(float); O = g(orto, 3)[m][::37].astype(float); ok = (S.sum(1) > 60); M = np.c_[S, S ** 2 / 255, np.ones(len(S))]; C, *_ = np.linalg.lstsq(M[ok], O[ok], rcond=None); print('residuo colore sat->orto', np.abs(M[ok] @ C - O[ok]).mean(0).round(1))
    s2 = np.clip(np.concatenate([sat, sat ** 2 / 255, np.ones(sat.shape[:2] + (1,), np.float32)], 2) @ C.astype(np.float32), 0, 255); w = np.clip(cv2.distanceTransform(oq.astype(np.uint8), cv2.DIST_L2, 5) / 12, 0, 1)[..., None]; W = np.where(oq[..., None], orto, s2) * w + s2 * (1 - w); np.save(F('largo8.npy'), np.clip(W, 0, 255).astype(np.uint8)); np.save(F('orto_ok8.npy'), oq)
    miss = q == 0; print('vicino senza orto %.3f' % miss.mean()); up = np.zeros_like(near); r = np.clip((WN1 - (NN1 - np.arange(NH) - .5)) / 8 - .5, 0, WH - 1).astype(np.float32); c = np.clip((NE0 + np.arange(NW) + .5 - WE0) / 8 - .5, 0, WW - 1).astype(np.float32)
    for i in range(0, NH, 1000): mx, my = np.meshgrid(c, r[i:i + 1000]); up[i:i + 1000] = cv2.remap(np.clip(W, 0, 255).astype(np.uint8), mx, my, cv2.INTER_CUBIC)
    near[miss] = up[miss]; np.save(F('vicino1.npy'), near); np.save(F('vicino_q.npy'), q)
    from PIL import Image
    Image.fromarray(near[::10, ::10]).save(F('m_vicino.jpg'), quality=85); Image.fromarray(np.clip(W, 0, 255).astype(np.uint8)[::6, ::6]).save(F('m_largo.jpg'), quality=85)

# ---------- riva e quote fini ----------
def riva():
    import cv2
    near = np.load(F('vicino1.npy'), mmap_mode='r'); q = np.load(F('vicino_q.npy')); d10 = np.load(F('dem10.npy')); lk = np.load(F('lake10.npy')).astype(np.float32)
    mx, my = np.meshgrid((NE0 + np.arange(NW) + .5 - 634000) / 10 - .5, (5092000 - (NN1 - np.arange(NH) - .5)) / 10 - .5); L = cv2.remap(cv2.GaussianBlur(lk, (0, 0), .8), mx.astype(np.float32), my.astype(np.float32), cv2.INTER_LINEAR) > .5; del mx, my
    acqua = L.copy(); di = cv2.distanceTransform(L.astype(np.uint8), cv2.DIST_L2, 5); do = cv2.distanceTransform((~L).astype(np.uint8), cv2.DIST_L2, 5); band = ((di < 38) & L) | ((do < 30) & ~L); t = 0
    for r in range(0, NH - 511, 400):
        for c in range(0, NW - 511, 400):
            S = (slice(r, r + 512), slice(c, c + 512)); b = band[S]
            if b.sum() < 400 or (q[S] < 2).mean() > .5 or not L[S].any() or L[S].all(): continue
            tri = np.where(L[S], cv2.GC_BGD, cv2.GC_FGD).astype(np.uint8); tri[b & L[S]] = cv2.GC_PR_BGD; tri[b & ~L[S]] = cv2.GC_PR_FGD; im = cv2.bilateralFilter(np.ascontiguousarray(near[S]), 7, 30, 5)
            try: cv2.grabCut(im, tri, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
            except cv2.error: continue
            w = (tri == cv2.GC_BGD) | (tri == cv2.GC_PR_BGD); I = (slice(r + 56, r + 456), slice(c + 56, c + 456)); acqua[I] = w[56:456, 56:456]; t += 1
    acqua[q < 2] = L[q < 2]; k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)); a = cv2.morphologyEx(acqua.astype(np.uint8), cv2.MORPH_OPEN, k); a = cv2.morphologyEx(a, cv2.MORPH_CLOSE, k); n, lb, st, _ = cv2.connectedComponentsWithStats(a, connectivity=4); a = lb == 1 + st[1:, 4].argmax()
    n, lb, st, _ = cv2.connectedComponentsWithStats((~a).astype(np.uint8), connectivity=4); keep = st[:, 4] > 150; keep[0] = False; land = keep[lb]; np.save(F('terra1.npy'), land); print('riquadri', t, 'spostamento medio riva %.1f m' % np.where(land ^ ~L, np.minimum(di + do, 60), 0)[band].mean())
    from PIL import Image
    v = np.ascontiguousarray(near).copy(); e = cv2.morphologyEx(land.astype(np.uint8), cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0; v[e] = (255, 40, 0); Z = [v[2150:2950, 2350:3950], v[2900:3700, 4700:6300], v[5150:5950, 1700:3300]]; Image.fromarray(np.vstack([cv2.resize(z, (1200, 600), interpolation=cv2.INTER_AREA) for z in Z])).save(F('m_riva.jpg'), quality=82)

# ---------- luce e vegetazione ----------
SAZ, SEL = np.radians(SOLE[0] + TH), np.radians(SOLE[1]); SU = np.array([np.sin(SAZ) * np.cos(SEL), np.cos(SAZ) * np.cos(SEL), np.sin(SEL)])  # sole del gioco in UTM
@nb.njit(fastmath=True)
def qutm(Q, e, n):
    h = bil(Q[0], (5085499. - n) / 2, (e - 640001.) / 2)
    if h > -1e8: return h
    h = bil(Q[1], (5091995. - n) / 10, (e - 634005.) / 10)
    if h < -1e8: h = bil(Q[2], (5125980. - n) / 40, (e - 613020.) / 40)
    return h - 65. if h > -1e8 else -2.
@nb.njit(parallel=True, fastmath=True)
def ombra(Q, e0, n1, res, W, H, S, smax, z0):  # quota sotto la quale si e' in ombra
    o = np.empty((H, W), np.float32); k = S[2] / np.sqrt(S[0] ** 2 + S[1] ** 2); a = S[0] / np.sqrt(S[0] ** 2 + S[1] ** 2); b = S[1] / np.sqrt(S[0] ** 2 + S[1] ** 2)
    for i in nb.prange(H):
        for j in range(W):
            e = e0 + res * (j + .5); n = n1 - res * (i + .5); m = -1e3; s = z0
            while s < smax: m = max(m, qutm(Q, e + a * s, n + b * s) - k * s); s += max(6., s * .025)
            o[i, j] = m
    return o
NAZ = 12
@nb.njit(parallel=True, fastmath=True)
def orizzonti(Q, e0, n1, res, W, H, smax):  # seno dell'altezza dell'orizzonte in NAZ direzioni (utm, da nord verso est)
    o = np.empty((H, W, 12), np.float32)
    for i in nb.prange(H):
        for j in range(W):
            e = e0 + res * (j + .5); n = n1 - res * (i + .5); z = qutm(Q, e, n) + 2.
            for k in range(12):
                a = 2 * np.pi * k / 12; sa = np.sin(a); ca = np.cos(a); m = 0.; s = 25.
                while s < smax: m = max(m, (qutm(Q, e + sa * s, n + ca * s) - z) / s); s *= 1.13
                o[i, j, k] = m / np.sqrt(1 + m * m)
    return o
LIN = np.array([v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in np.arange(256) / 255.], np.float32)
def pendenza(M, r): gy, gx = np.gradient(M, r); return gx, -gy  # est, nord
def luce():
    import cv2
    Q = dem(); np.save(F('ombra10.npy'), ombra(Q, 634000., 5092000., 10., 1800, 2400, SU, 9000., 14.)); np.save(F('ombra40.npy'), ombra(Q, 613000., 5126000., 40., 1500, 2400, SU, 12000., 60.)); print('ombre')
    np.save(F('oriz20.npy'), (orizzonti(Q, 634000., 5092000., 20., 900, 1200, 12000.) * 255).astype(np.uint8)); np.save(F('oriz80.npy'), (orizzonti(Q, 613000., 5126000., 80., 750, 1200, 16000.) * 255).astype(np.uint8)); print('orizzonti')
    # sole dell'ortofoto: la direzione che meglio spiega la luminosita' del bosco
    W = np.load(F('largo8.npy')); D = np.load(F('dem10.npy')) - 65; e = 634000 + 10 * (np.arange(1800) + .5); n = 5092000 - 10 * (np.arange(2400) + .5); mx, my = np.meshgrid((e - WE0) / 8 - .5, (WN1 - n) / 8 - .5); C = LIN[cv2.remap(cv2.GaussianBlur(W, (0, 0), 1.2), mx.astype(np.float32), my.astype(np.float32), cv2.INTER_LINEAR)]; Y = C @ np.array([.25, .65, .1], np.float32); ge = (2 * C[..., 1] - C[..., 0] - C[..., 2]) / (C.sum(2) + 1e-4)
    Ds = cv2.GaussianBlur(D, (0, 0), 1.5); gx, gy = pendenza(Ds, 10.); w = 1 / np.sqrt(1 + gx * gx + gy * gy); ok = np.load(F('orto_ok8.npy')); ok = cv2.remap(ok.astype(np.uint8), mx.astype(np.float32), my.astype(np.float32), cv2.INTER_NEAREST) > 0; m = ok & (ge > .18) & (Y < .09) & (D > 20); best = (0,)
    for az in range(90, 271, 10):
        for el in range(35, 71, 5):
            a, b = np.radians(az), np.radians(el); L = np.clip((-gx * np.sin(a) * np.cos(b) - gy * np.cos(a) * np.cos(b) + np.sin(b)) * w, 0, 1); c = np.corrcoef(L[m], Y[m])[0, 1]
            if c > best[0]: best = (c, az, el)
    print('sole orto: correlazione, azimut, altezza', best); _, az, el = best; a, b = np.radians(az), np.radians(el); so = np.array([np.sin(a) * np.cos(b), np.cos(a) * np.cos(b), np.sin(b)]); L = np.clip((-gx * so[0] - gy * so[1] + so[2]) * w, 0, 1); sh = ombra(Q, 634000., 5092000., 10., 1800, 2400, so, 4000., 14.); L *= np.clip((D + 8 - sh) / 12 + .5, 0, 1); A = np.c_[L[m], np.ones(m.sum())]; k, _, _, _ = np.linalg.lstsq(A, Y[m], rcond=None); r = k[1] / (k[0] * so[2] + k[1]); print('quota di luce diffusa', r); r = np.clip(r, .30, .6)
    f = (r + (1 - r) * L / so[2]); f = cv2.GaussianBlur(f, (0, 0), 1.0); np.save(F('luceorto10.npy'), np.clip(f, .32, 1.6).astype(np.float32))

# ---------- chiome: una per cella dove l'orto dice bosco ----------
CG, CE0, CN1, CWW, CHH = 6.0, 636000., 5092000., 2667, 3667
@nb.njit(inline='always')
def hsh(i, j, k):
    n = (i * 374761393 + j * 668265263 + k * 1442695041) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return (n ^ (n >> 16)) / 4294967296.
@nb.njit(fastmath=True)
def vn(x, y, k):
    i = int(np.floor(x)); j = int(np.floor(y)); u = x - i; v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    return (hsh(i, j, k) * (1 - u) + hsh(i + 1, j, k) * u) * (1 - v) + (hsh(i, j + 1, k) * (1 - u) + hsh(i + 1, j + 1, k) * u) * v
@nb.njit(parallel=True, fastmath=True)
def _chiome(V4, W8, Lo, Q, lin):  # altezza (dm) e albedo (radice) della chioma di ogni cella
    o = np.zeros((3667, 2667, 4), np.uint8)
    for i in nb.prange(3667):
        for j in range(2667):
            e = 636000. + 6. * (j + .15 + .7 * hsh(i, j, 1)); n = 5092000. - 6. * (i + .15 + .7 * hsh(i, j, 2)); r = int((5085500 - n) / 4); c = int((e - 640000) / 4)
            if r >= 0 and c >= 0 and r < 2500 and c < 2000: R = max(.004, lin[V4[r, c, 0]] - .014); G = max(.005, lin[V4[r, c, 1]] - .013); B = max(.003, lin[V4[r, c, 2]] - .014)
            else: r = int((5106000 - n) / 8); c = int((e - 628000) / 8); R = max(.004, lin[W8[r, c, 0]] - .014); G = max(.005, lin[W8[r, c, 1]] - .013); B = max(.003, lin[W8[r, c, 2]] - .014)
            Y = .25 * R + .65 * G + .1 * B; ge = (2 * G - R - B) / (R + G + B + 1e-4); z = qutm(Q, e, n)
            if z < 1.2: continue
            f = min(1., max(0., (ge - .10) / .09)) * min(1., max(0., (.104 - Y) / .040))
            if Y < .012: f = max(f, .7 * min(1., max(0., (ge + .02) / .08)))
            if f < .30 + .32 * hsh(i, j, 3): continue
            gx = (qutm(Q, e + 12, n) - qutm(Q, e - 12, n)) / 24; gy = (qutm(Q, e, n + 12) - qutm(Q, e, n - 12)) / 24; sl = np.sqrt(gx * gx + gy * gy)
            H = (6.5 + 6.5 * hsh(i, j, 4)) * (.42 + .58 * min(1., f * 1.15)) * (1 - .52 * min(1., max(0., (sl - .75) / .85)))
            if z > 1350: H *= max(.28, 1 - (z - 1350) / 420)
            if Y > .046 and z < 330: H = min(H, 5.5)  # ulivi e frutteti
            k = max(.42, min(1.25, bil(Lo, (5091995. - n) / 10, (e - 634005.) / 10) if e > 634010 and e < 651980 else 1.)); o[i, j, 0] = int(min(250., H * 10)); o[i, j, 1] = int(255 * np.sqrt(min(.25, R / k) / .25)); o[i, j, 2] = int(255 * np.sqrt(min(.25, G / k) / .25)); o[i, j, 3] = int(255 * np.sqrt(min(.25, B / k) / .25))
    return o
def chiome():
    import cv2
    v = np.load(F('vicino1.npy')); V4 = cv2.resize(cv2.GaussianBlur(v, (0, 0), 1.2), (NW // 4, NH // 4), interpolation=cv2.INTER_AREA); np.save(F('vicino4.npy'), V4); o = _chiome(V4, np.load(F('largo8.npy')), np.load(F('luceorto10.npy')), dem(), LIN); np.save(F('chiome.npy'), o); print('chiome', (o[..., 0] > 0).sum(), 'altezza media', o[..., 0][o[..., 0] > 0].mean() / 10)

# ---------- maglia ----------
MU, MV = 1024, 128; SU_ = MU // NS  # quadri; colonne di maglia per settore
@nb.njit(parallel=True, fastmath=True)
def _creste(Q, bx, by, dx, dy, d):  # una riga di vertici cade esattamente su ogni crinale: profilo del monte senza denti
    o = d.copy(); B = d.shape[1]
    for a in nb.prange(len(bx)):
        n = 1500; h = np.empty(n); D = np.empty(n); t = d[a, 1] + 12
        for i in range(n): D[i] = t; h[i] = quota(Q, bx[a] + dx[a] * t, by[a] + dy[a] * t) - .87 / 12742000. * t * t; t += max(3., (t - 1500) * .0022)
        i = 8
        while i < n - 14:
            top = h[i] > 18
            for k in range(1, 8):
                if h[i - k] > h[i] or h[i + k] >= h[i]: top = False; break
            if top and h[i] - h[min(n - 1, i + 14)] > 4:
                b = 2
                while b < B - 2 and d[a, b] < D[i]: b += 1
                if b > 2 and D[i] - d[a, b - 1] < d[a, b] - D[i]: b -= 1
                lo = o[a, b - 1] + .5; hi = d[a, b + 1] - .5
                if lo < D[i] < hi and o[a, b] == d[a, b]: o[a, b] = D[i]
                i += 7
            i += 1
    return o
def nodi():
    M = np.load(F('mappa.npz')); u = np.linspace(0, 1, MU + 1); q = np.interp(u, M['un'], M['qn']); dr = rive(np.where(q >= PERIM, q - PERIM, q)); G = M['G']; g = np.stack([np.interp(u, M['un'], G[:, j]) for j in range(257)], 1); g[:, 0] = np.minimum(np.interp(q, M['q'], M['dr'], period=PERIM), g[:, 1] - .5); v = np.clip((np.arange(MV + 1) - 1) / (MV - 1), 0, 1); d = np.stack([np.interp(v, np.linspace(0, 1, 257), g[i]) for i in range(MU + 1)])
    dr = np.minimum(dr, 33000); d0 = d[:, :1]; d = d + (dr[:, None] - d0) * np.exp(-(d - d0) / np.maximum(180., .6 * np.abs(dr[:, None] - d0))); d = np.maximum.accumulate(np.maximum(d, dr[:, None] + np.maximum(0, np.arange(MV + 1) - 1)[None] * .6), 1); d[:, 0] = dr - 3; return q, _creste(dem(), *raggio(np.where(q >= PERIM, q - PERIM, q)), d)
@nb.njit(parallel=True, fastmath=True)
def cima(Q, Ch, E, N, dE, dN):  # quota della superficie da disegnare: terreno piu' quasi tutta la chioma
    o = np.empty(E.shape, np.float32)
    for a in nb.prange(E.shape[0]):
        t = np.empty(9)
        for b in range(E.shape[1]):
            k = 0
            for i in range(-1, 2):
                for j in range(-1, 2):
                    e = E[a, b] + i * dE[a, b, 0] * .33 + j * dN[a, b, 0] * .33; n = N[a, b] + i * dE[a, b, 1] * .33 + j * dN[a, b, 1] * .33; g = qutm(Q, e, n); t[k] = max(g, sopra(Ch, e, n)[0]) - g; k += 1
            t.sort(); o[a, b] = qutm(Q, E[a, b], N[a, b]) + (.5 * t[6] + .5 * t[4]) * .92
    return o
@nb.njit(fastmath=True)
def sopra(Ch, e, n):  # (altezza sul suolo in cima alla chioma, i, j, rho2) nel punto: massimo fra le celle vicine
    x = (e - 636000.) / 6.; y = (5092000. - n) / 6.; j0 = int(x); i0 = int(y); m = -1e3; bi = -1; bj = -1; br = 0.
    if x < 1 or y < 1 or j0 > 2664 or i0 > 3664: return -1e3, -1, -1, 0.
    for i in range(i0 - 1, i0 + 2):
        for j in range(j0 - 1, j0 + 2):
            H = Ch[i, j, 0]
            if H == 0: continue
            H = H * .1; r = min(1.02, .20 + .078 * H) * (.86 + .30 * hsh(i, j, 5)); dx = x - (j + .15 + .7 * hsh(i, j, 1)); dy = y - (i + .15 + .7 * hsh(i, j, 2)); q = (dx * dx + dy * dy) / (r * r)
            if q >= 1: continue
            c = hsh(i, j, 6); t = np.sqrt(1 - q); h = H * (.34 + .66 * (t if c < .8 else 1 - .92 * np.sqrt(q)))
            if h > m: m = h; bi = i; bj = j; br = q
    return m, bi, bj, br

def maglia():
    q, d = nodi(); bx, by, dx, dy = raggio(np.where(q >= PERIM, q - PERIM, q)); x = bx[:, None] + dx[:, None] * d; y = by[:, None] + dy[:, None] * d; E, N = utm(x, y); Q = dem(); Ch = np.load(F('chiome_b.npy'))
    dE = np.stack([np.gradient(E, axis=0), np.gradient(N, axis=0)], -1); dN = np.stack([np.gradient(E, axis=1), np.gradient(N, axis=1)], -1); z = cima(Q, Ch, E, N, dE, dN); g = np.array([[qutm(Q, a, b) for a, b in zip(r, t)] for r, t in zip(E, N)], np.float32); c = np.zeros(z.shape, bool); c[:, 2:-1] = (g[:, 2:-1] >= g[:, 1:-2] - .5) & (g[:, 2:-1] > g[:, 3:] + 1.5); z = g + ndi.gaussian_filter(z - g, (1.1, .5), mode=('wrap', 'nearest')) * np.where(c, .42, 1); z[:, 0] = -1.6; z[:, 1] = np.minimum(z[:, 1], .55); z -= (KT * (x * x + y * y)).astype(np.float32); z[:, 0] = np.minimum(z[:, 0], -1.6); np.savez(F('maglia.npz'), q=q, d=d, x=x, y=y, z=z); print('maglia', x.shape, z.max()); sguardi()

# ---------- cottura: per ogni texel si marcia lo sguardo dal lago dentro chiome e roccia ----------
@nb.njit(fastmath=True)
def fbm(x, y, k, o):
    a = .5; r = 0.
    for i in range(o): r += a * (vn(x, y, k + i) - .5); x, y = 1.62 * x + 1.18 * y + 7.3, 1.62 * y - 1.18 * x + 3.1; a *= .5
    return r
@nb.njit(fastmath=True)
def grad(u):  # strati: alzata ripida, poi cengia
    t = u - np.floor(u); return (t * 3.6 if t < .19 else .684 + (t - .19) * .3901) - t
@nb.njit(fastmath=True)
def cresta(x, y, z, k):  # rumore a spigoli vivi: spaccature e lame di roccia
    return .5 - abs(2 * vn(x + .8 * z, y - .6 * z, k) - 1) ** .8
@nb.njit(fastmath=True)
def strato(e, n):  # piano degli strati: a est e sul Brione immergono verso ovest
    if e > 643300 and n > 5081500: return -.24 * (e - 644700) + .05 * (n - 5082700)
    return .30 * (e - 642000) + .16 * (n - 5080000) if e < 643300 else -.34 * (e - 645500) + .06 * (n - 5079000)
@nb.njit(fastmath=True)
def suolo(Q, Rk, e, n, fine):  # terreno con costoloni e strati dove c'e' roccia. fine 0..1: ampiezza dei dettagli
    h = qutm(Q, e, n); a = bil(Rk, (5091995. - n) / 10, (e - 634005.) / 10)
    if a < .02 or h < .3: return h
    a *= fine * min(1., h / 14.); w = fbm(e / 190., n / 190., 40, 2); r = fbm(e / 34., n / 34., 50, 4); st = h + strato(e, n) + 22 * w + 6 * r
    p = max(0., min(1., .55 + 3.2 * fbm(e / 120., n / 120., 60, 2))); u = st / 16. + 2.6 * (vn(st / 41., 3.7, 61) - .5) + .9 * (vn(st / 13., 9.1, 62) - .5); q = max(0., min(1., 2.4 * vn(st / 17. + 5, 2 * r + 4, 63) - .7 + 1.6 * r)); return h + a * (11. * r + (14. * p + 2) * .55 * grad(u) + 2.4 * q * grad(st / 5.1 + 2.2 * vn(st / 9.7, 1.3, 64) + 1.4 * r) + (fine - .4) * (2.1 * cresta(e / 7.5, n / 7.5, h / 11., 65) + 1.0 * cresta(e / 2.9, n / 2.9, h / 4.1, 66) + .42 * cresta(e / 1.25, n / 1.25, h / 1.5, 67)))
@nb.njit(fastmath=True)
def cielo(sx, sy, sz, S):  # luminanza del cielo, come SKY nel gioco (senza sole)
    h = max(sz, 0.); q = max(0., sx * S[0] + sy * S[1] + sz * S[2]); k = np.exp(-h * 3.1); g = q * q * q; f = np.exp(-h * 9.) * (.25 + .55 * g); r = .095 + (.58 - .095) * k; gg = .27 + (.73 - .27) * k; b = .60 + (.84 - .60) * k; g6 = g * g * .22
    return r + (.80 - r) * f + g6, gg + (.80 - gg) * f + g6 * .74, b + (.76 - b) * f + g6 * .45
@nb.njit(fastmath=True)
def diffusa(Oz, e, n, res, e0, n1, nx, ny, nz, S):  # luce del cielo e rimbalzo dei versanti, con l'orizzonte vero
    H, W, K = Oz.shape; c = min(W - 1, max(0, int((e - e0) / res))); r = min(H - 1, max(0, int((n1 - n) / res))); R = G = B = 0.; w = 0.
    for k in range(12):
        a = 2 * np.pi * k / 12; sa = np.sin(a); ca = np.cos(a); hz = Oz[r, c, k] / 255.
        for m in range(3):
            z0 = hz + (1 - hz) * (m + .5) / 3; cz = np.sqrt(1 - z0 * z0); d = nx * sa * cz + ny * ca * cz + nz * z0
            if d > 0: cr, cg, cb = cielo(sa * cz, ca * cz, z0, S); v = (1 - hz) / 36.; R += cr * d * v; G += cg * d * v; B += cb * d * v
        z0 = hz * .5 - .12; cz = np.sqrt(1 - z0 * z0); d = nx * sa * cz + ny * ca * cz + nz * z0
        if d > 0: v = (hz + .30) / 12.; lit = .5 - .5 * (sa * S[0] + ca * S[1]) / .857; R += d * v * (.05 + .13 * lit); G += d * v * (.075 + .125 * lit); B += d * v * (.085 + .075 * lit)
    return R * 2, G * 2, B * 2
@nb.njit(fastmath=True)
def lato(V1, V4, W8, lin, e, n, lev):  # albedo grezzo dall'orto alla risoluzione giusta
    if e > 640008 and e < 647992 and n > 5075508 and n < 5085492:
        if lev < 1.6: x = e - 640000 - .5; y = 5085500 - n - .5; A = V1
        else: x = (e - 640000) / 4 - .5; y = (5085500 - n) / 4 - .5; A = V4
    else: x = min(3997., max(1., (e - 628000) / 8 - .5)); y = min(6747., max(1., (5106000 - n) / 8 - .5)); A = W8
    j = int(x); i = int(y); u = x - j; v = y - i; o0 = o1 = o2 = 0.
    for a in range(2):
        for b in range(2): w = (v if a else 1 - v) * (u if b else 1 - u); q = A[i + a, j + b]; o0 += w * lin[q[0]]; o1 += w * lin[q[1]]; o2 += w * lin[q[2]]
    return max(.004, o0 - .014), max(.005, o1 - .013), max(.003, o2 - .014)

@nb.njit(fastmath=True)
def chioma(Ch, Q, e, n, z):  # (distanza libera in verticale, i, j, quota al piede): <0 dentro una chioma, che e' un uovo appoggiato al pendio
    x = (e - 636000.) / 6.; y = (5092000. - n) / 6.; j0 = int(x); i0 = int(y); c = 1e3; bi = bj = -1; bz = 0.; bt = -1e9
    if x < 1 or y < 1 or j0 > 2664 or i0 > 3664: return 1e3, -1, -1, 0.
    for i in range(i0 - 1, i0 + 2):
        for j in range(j0 - 1, j0 + 2):
            H = Ch[i, j, 0]
            if H == 0: continue
            H = H * .1; r = min(1.02, .20 + .078 * H) * (.86 + .30 * hsh(i, j, 5)); cx = j + .15 + .7 * hsh(i, j, 1); cy = i + .15 + .7 * hsh(i, j, 2); dx = x - cx; dy = y - cy; q = (dx * dx + dy * dy) / (r * r)
            if q >= 1: continue
            zc = qutm(Q, 636000. + 6 * cx, 5092000. - 6 * cy); t = np.sqrt(1 - q)
            if hsh(i, j, 6) < .82: top = zc + H * (.32 + .68 * t); bot = zc + H * (.32 - .36 * t)
            else: top = zc + H * (1 - .92 * np.sqrt(q)); bot = zc + H * .05
            if z <= top and z >= bot:
                if top > bt: bt = top; c = -1.; bi = i; bj = j; bz = zc
            elif c > 0: c = min(c, z - top if z > top else bot - z)
    return c, bi, bj, bz
@nb.njit(parallel=True, fastmath=True)
def _sguardi(Q, x, y, z, V, dx, dy):  # direzione media da cui ogni vertice e' davvero visto navigando
    A, B = x.shape; o = np.zeros((A, B, 4), np.float32)
    for a in nb.prange(A):
        for b in range(B):
            px = x[a, b]; py = y[a, b]; pz = z[a, b]; k0 = .87 / 12742000.; e = 14.; gx = (quota(Q, px + e, py) - quota(Q, px - e, py)) / (2 * e); gy = (quota(Q, px, py + e) - quota(Q, px, py - e)) / (2 * e); n = 1 / np.sqrt(1 + gx * gx + gy * gy); nx = -gx * n; ny = -gy * n; nz = n; sx = sy = sz = sw = 0.
            for k in range(len(V)):
                ex = V[k, 0] - px; ey = V[k, 1] - py; ez = V[k, 2] - pz; H = np.sqrt(ex * ex + ey * ey); R = np.sqrt(H * H + ez * ez); c = (ex * nx + ey * ny + ez * nz) / R
                if c <= .01: continue
                t = 20.; ok = True
                while t < H - 10:
                    qx = px + ex * t / H; qy = py + ey * t / H
                    if quota(Q, qx, qy) - k0 * (qx * qx + qy * qy) > pz + 5 + (ez - 5) * t / H: ok = False; break
                    t += max(10., min(t * .05, 90.))
                if ok: w = V[k, 3] * c / max(R, 300.) ** 2 * 1e6; sx -= w * ex / R; sy -= w * ey / R; sz -= w * ez / R; sw += w
            o[a, b, 0] = sx; o[a, b, 1] = sy; o[a, b, 2] = sz; o[a, b, 3] = sw
    return o
def sguardi():
    M = dict(np.load(F('maglia.npz'))); Q = dem(); q = M['q']; bx, by, dx, dy = raggio(np.where(q >= PERIM, q - PERIM, q)); o = _sguardi(Q, M['x'], M['y'], M['z'].astype(np.float64), vedute(), dx, dy); print('visti', (o[..., 3] > 0).mean())
    o = np.stack([ndi.gaussian_filter(o[..., k].astype(np.float64), (2.5, 1.6), mode=('wrap', 'nearest')) for k in range(4)], -1); d = np.maximum(M['d'], 1); base = np.stack([np.broadcast_to(dx[:, None], d.shape), np.broadcast_to(dy[:, None], d.shape), (M['z'] - 2.5) / d], -1); base /= np.linalg.norm(base, axis=2, keepdims=True); w = o[..., 3:]; k = np.percentile(w[w > 1e-6], 12); v = o[..., :3] + base * k * .35; v /= np.linalg.norm(v, axis=2, keepdims=True); M['v'] = v.astype(np.float32); np.savez(F('maglia.npz'), **M); print('scarto medio dallo sguardo centrale, gradi', np.degrees(np.arccos(np.clip((v * base).sum(2), -1, 1))).mean().round(1))

@nb.njit(fastmath=True)
def sm(x): x = min(1., max(0., x)); return x * x * (3 - 2 * x)
@nb.njit(parallel=True, fastmath=True)
def _cuoci(out, i0, Q, Rk, Ch, V1, V4, W8, Lo, O10, O40, Z20, Z80, lin, mx, my, mz, mv, W, H, spp, S, seme):
    nw = out.shape[1]; sg = np.sqrt(S[0] ** 2 + S[1] ** 2)
    for ii in nb.prange(nw):
        i = i0 + ii
        for j in range(H):
            a0 = a1 = a2 = 0.
            for s in range(spp):
                fu = (i + ((s & 1) + hsh(i, j, 90 + s)) * .5) / W * SU_; fv = (j + ((s >> 1) + hsh(i, j, 95 + s)) * (.5 if spp > 2 else 1.)) / H * 128; a = min(SU_ - 1, int(fu)); b = min(127, int(fv)); fu -= a; fv -= b
                if fu > fv: k0 = 1 - fu; k1 = fu - fv; k2 = fv; q1x = mx[a + 1, b]; q1y = my[a + 1, b]; q1z = mz[a + 1, b]
                else: k0 = 1 - fv; k1 = fv - fu; k2 = fu; q1x = mx[a, b + 1]; q1y = my[a, b + 1]; q1z = mz[a, b + 1]
                x = k0 * mx[a, b] + k1 * q1x + k2 * mx[a + 1, b + 1]; y = k0 * my[a, b] + k1 * q1y + k2 * my[a + 1, b + 1]; z = k0 * mz[a, b] + k1 * q1z + k2 * mz[a + 1, b + 1]
                lat = np.hypot(mx[a + 1, b] - mx[a, b], my[a + 1, b] - my[a, b]) / (W / SU_); rad = np.hypot(mx[a, b + 1] - mx[a, b], my[a, b + 1] - my[a, b]) / (H / 128); D = np.hypot(x - 55., y)
                j1 = (a + 1, b) if fu > fv else (a, b + 1); ux = k0 * mv[a, b, 0] + k1 * mv[j1[0], j1[1], 0] + k2 * mv[a + 1, b + 1, 0]; uy = k0 * mv[a, b, 1] + k1 * mv[j1[0], j1[1], 1] + k2 * mv[a + 1, b + 1, 1]; uz = k0 * mv[a, b, 2] + k1 * mv[j1[0], j1[1], 2] + k2 * mv[a + 1, b + 1, 2]
                m1 = (quota(Q, x + 12, y) - quota(Q, x - 12, y)) / 24; m2 = (quota(Q, x, y + 12) - quota(Q, x, y - 12)) / 24; w = 1 / np.sqrt(1 + m1 * m1 + m2 * m2); c = -(ux * -m1 + uy * -m2 + uz) * w
                if c < .30: ux += m1 * w * (.30 - c); uy += m2 * w * (.30 - c); uz -= w * (.30 - c)
                w = 1 / np.sqrt(ux * ux + uy * uy + uz * uz); ux *= w; uy *= w; uz *= w; ex = ux * .9702957262759965 + uy * .24192189559966773; ny = -ux * .24192189559966773 + uy * .9702957262759965; dz = uz + D * .87 / 6371000.; e = 643650. + x * .9702957262759965 + y * .24192189559966773; n = 5080675. - x * .24192189559966773 + y * .9702957262759965; z += .87 / 12742000. * (x * x + y * y); fp = max(lat, .35); fine = 1 - .75 * sm((lat - 3) / 9); alberi = lat < 7
                # indietro verso il lago finche' lo sguardo e' sopra le chiome, poi avanti fino al primo ostacolo
                t = 0.; ts = 0.; best = -1e9
                while t > -95:
                    c = z + dz * t - qutm(Q, e + ex * t, n + ny * t)
                    if c > best: best = c; ts = t
                    if c > 14 or c < best - 9: break
                    t -= 3.
                t = ts; pt = t; hit = 0; g = 0.; top = 0.; ci = cj = -1; cq = 0.
                while t < 260:
                    pe = e + ex * t; pn = n + ny * t; pz = z + dz * t; g = suolo(Q, Rk, pe, pn, fine); top, ci, cj, cq = chioma(Ch, Q, pe, pn, pz) if alberi and pz - g < 19 else (1e3, -1, -1, 0.); c = min(pz - g, top)
                    if c <= 0: hit = 1; break
                    pt = t; t += max(.30 + .12 * fp, min(3. + .5 * fp, c * .55))
                if hit:
                    for _ in range(4):
                        m = .5 * (pt + t); pe = e + ex * m; pn = n + ny * m; pz = z + dz * m; g2 = suolo(Q, Rk, pe, pn, fine); t2, i2, j2, q2 = chioma(Ch, Q, pe, pn, pz) if alberi else (1e3, -1, -1, 0.)
                        if pz <= g2 or t2 <= 0: t = m; g = g2; top = t2; ci = i2; cj = j2; cq = q2
                        else: pt = m
                else: t = 0.; g = suolo(Q, Rk, e, n, fine); top = 1e3
                pe = e + ex * t; pn = n + ny * t; pz = z + dz * t; k = bil(Lo, (5091995. - pn) / 10, (pe - 634005.) / 10); k = 1. if k < -1e8 else max(.42, min(1.25, k)); trans = 0.; foglia = top <= 0
                if foglia:
                    Hc = Ch[ci, cj, 0] * .1; r = min(1.02, .20 + .078 * Hc) * (.86 + .30 * hsh(ci, cj, 5)) * 6; gx = pe - (636000. + 6 * (cj + .15 + .7 * hsh(ci, cj, 1))); gy = pn - (5092000. - 6 * (ci + .15 + .7 * hsh(ci, cj, 2))); c = pz - cq - .32 * Hc; vr = (.68 if c > 0 else .38) * Hc; nx = gx / (r * r); nyy = gy / (r * r); nz = c / (vr * vr) if hsh(ci, cj, 6) < .82 else .5 / r; w = 1 / np.sqrt(nx * nx + nyy * nyy + nz * nz + 1e-9); nx *= w; nyy *= w; nz *= w
                    q = .95 * (1 - .6 * sm((lat - 1.5) / 4)); vx = pe + .7 * pz; vy = pn - .6 * pz; nx += q * (vn(vx / 1.5, vy / 1.5, 11) - .5) + .7 * q * (vn(vx / .7, vy / .7, 14) - .5); nyy += q * (vn(vx / 1.5, vy / 1.5, 12) - .5) + .7 * q * (vn(vx / .7, vy / .7, 15) - .5); nz += .6 * q * (vn(vx / 1.5, vy / 1.5, 13) - .4)
                    f = (.74 + .52 * hsh(ci, cj, 7)) * (.80 + .40 * vn(vx / 1.1, vy / 1.1, 16)); c0 = (Ch[ci, cj, 1] / 255.) ** 2 * .25; c1 = (Ch[ci, cj, 2] / 255.) ** 2 * .25; c2 = (Ch[ci, cj, 3] / 255.) ** 2 * .25; hu = (hsh(ci, cj, 8) - .45) * .30; f *= 1.10 * (.80 + .40 * vn(pe / 95., pn / 95., 17)) * (.86 + .28 * vn(pe / 31., pn / 31., 18)); al0 = c0 * f * (1 + hu); al1 = c1 * f; al2 = c2 * f * (1 - .5 * abs(hu)) * .9; p = max(0., min(1., (pz - cq) / Hc + .06)); ao = .24 + .76 * p ** .8; trans = min(1., (gx * gx + gy * gy) / (r * r))
                else:
                    ep = max(.6, min(12., lat * .7)); gx = (suolo(Q, Rk, pe + ep, pn, fine) - suolo(Q, Rk, pe - ep, pn, fine)) / (2 * ep); gy = (suolo(Q, Rk, pe, pn + ep, fine) - suolo(Q, Rk, pe, pn - ep, fine)) / (2 * ep); w = 1 / np.sqrt(1 + gx * gx + gy * gy); nx = -gx * w; nyy = -gy * w; nz = w
                    lv = max(lat, min(rad, 4.)); r0, r1, r2 = lato(V1, V4, W8, lin, pe, pn, lv); al0 = r0 / k; al1 = r1 / k; al2 = r2 / k; rk = max(0., bil(Rk, (5091995. - pn) / 10, (pe - 634005.) / 10)); ao = 1.
                    m1 = (qutm(Q, pe + 7, pn) - qutm(Q, pe - 7, pn)) / 14; m2 = (qutm(Q, pe, pn + 7) - qutm(Q, pe, pn - 7)) / 14; slm = np.sqrt(m1 * m1 + m2 * m2); rip = sm((slm - .50) / .45)
                    if rk > .02 or rip > .02:
                        # tinta della roccia: il piu' chiaro fra i punti vicini, cosi' gli alberi della foto non colano sulla parete
                        Yb = -1.; c0 = c1 = c2 = 0.; W0 = 0.
                        for h1 in range(7):
                            h2 = 6.283 * h1 / 6 + .5; h3 = 0. if h1 == 6 else 6.5; q0, q1, q2 = lato(V1, V4, W8, lin, pe + h3 * np.cos(h2), pn + h3 * np.sin(h2), 9.); Y = .25 * q0 + .65 * q1 + .1 * q2; w = (Y + .004) ** 3; c0 += w * q0; c1 += w * q1; c2 += w * q2; W0 += w
                        c0 /= W0 * k; c1 /= W0 * k; c2 /= W0 * k; verde = sm(((2 * c1 - c0 - c2) / (c0 + c1 + c2) - .16) / .14); Y = .25 * c0 + .65 * c1 + .1 * c2; Yl = min(.44, max(.17, Y * 1.25)) * (1 - verde) + verde * min(.13, max(.055, Y)); m = .45 * (1 - verde); c0 = (c0 / Y * (1 - m) + 1.06 * m) * Yl; c1 = (c1 / Y * (1 - m) + 1.0 * m) * Yl; c2 = (c2 / Y * (1 - m) + .88 * m) * Yl
                        sl = np.sqrt(gx * gx + gy * gy); st = max(rip, sm((sl - .9) / 1.3)); det = (.25 * al0 + .65 * al1 + .1 * al2) / (Y + 1e-3); det = max(.45, min(1.7, det)); det = det * (1 - st) + st; w = fbm(pe / 190., pn / 190., 40, 2); ss = pz + strato(pe, pn) + 22 * w; vv = fbm(pe / 5., pn / 5., 70, 3); big = fbm(pe / 70. + pz / 60., pn / 70., 75, 2)
                        det *= 1 - .50 * st * sm((vv + .01) / .13) * sm(.5 + big * 3); det *= (1 + .55 * (vn(ss / 1.5 + 2 * vv, w * 30, 77) - .5) + .75 * fbm(pe / 1.6 + pz / 2.3, pn / 1.6 - pz / 2.9, 78, 3)) * (1 - .55 * sm(1 - abs(fbm(pe / 6.5 + pz / 40., pn / 6.5, 84, 3)) / .018)) * (1 - .40 * sm(1 - abs(vn(ss / 6.2 + .8 * vv, pe / 60., 85) - .5) / .035)); oc = .55 * sm((big - .06) / .12) * (.3 + .7 * st); c0 *= 1 + .26 * oc; c2 *= 1 - .34 * oc
                        vg = sm((vn(ss / 7.5, big * 9., 81) - .60) / .10) * sm((vn(pe / 9., pn / 9., 82) + .5 * vn(pe / 3., pn / 3., 83) - .62) / .15) * sm(2.4 - sl)
                        fo = max(.25, 1 + 1.9 * (vn(pe / 1.7 + pz / 2.6, pn / 1.7 - pz / 2.1, 86) - .5) + 1.3 * (vn(pe / .8 + pz, pn / .8 - pz, 87) - .5)); c0 = c0 * det * (1 - vg) + .034 * vg * fo; c1 = c1 * det * (1 - vg) + .050 * vg * fo; c2 = c2 * det * (1 - vg) + .018 * vg * fo; det = 1.; f = max(sm(rk * 1.6), rip); al0 = al0 * (1 - f) + f * c0 * det; al1 = al1 * (1 - f) + f * c1 * det; al2 = al2 * (1 - f) + f * c2 * det; av = .25 * (suolo(Q, Rk, pe + 5, pn, fine) + suolo(Q, Rk, pe - 5, pn, fine) + suolo(Q, Rk, pe, pn + 5, fine) + suolo(Q, Rk, pe, pn - 5, fine)); ao = max(.22, min(1.2, .82 + .27 * (g - av)))
                    if al1 > al0 * 1.04 and rk < .3 and .25 * al0 + .65 * al1 < .07: ao = .6
                w = 1 / np.sqrt(nx * nx + nyy * nyy + nz * nz); nx *= w; nyy *= w; nz *= w; d = nx * S[0] + nyy * S[1] + nz * S[2]
                # ombre: versante lontano, poi vicini
                zs = bil(O10, (5091995. - pn) / 10, (pe - 634005.) / 10)
                if zs < -1e8: zs = bil(O40, (5125980. - pn) / 40, (pe - 613020.) / 40)
                sh = sm((pz - zs + 2) / 5.); ts = 1.2 + fp
                if sh > .01 and d > -.4:
                    for _ in range(9):
                        qe = pe + S[0] * ts; qn = pn + S[1] * ts; qz = pz + S[2] * ts; g2 = suolo(Q, Rk, qe, qn, fine) if ts < 26 else qutm(Q, qe, qn)
                        if alberi and qz - g2 < 17 and chioma(Ch, Q, qe, qn, qz)[0] < 0: sh *= .30 if ts > 3 else .62
                        sh = min(sh, sm((qz - g2) / (.08 * ts + .3) + .6))
                        if sh < .01: break
                        ts *= 1.52
                if foglia: L = max(0., (d + .22) / 1.22) ** 1.25 * sh; T = trans * max(0., -d + .25) * sh * .36
                else: L = max(0., d) * sh; T = 0.
                if pe > 634000 and pe < 652000 and pn > 5068000 and pn < 5092000: r0, r1, r2 = diffusa(Z20, pe, pn, 20., 634000., 5092000., nx, nyy, nz, S)
                else: r0, r1, r2 = diffusa(Z80, pe, pn, 80., 613000., 5126000., nx, nyy, nz, S)
                a0 += al0 * (3.15 * (L + T * 1.5) + 1.50 * r0 * ao); a1 += al1 * (2.62 * (L + T * 1.7) + 1.42 * r1 * ao); a2 += al2 * (1.95 * (L + T * .7) + 1.28 * r2 * ao)
            out[j, ii, 0] = a0 / spp; out[j, ii, 1] = a1 / spp; out[j, ii, 2] = a2 / spp
def roccia10():  # quanta roccia nuda c'e' in ogni maglia da 10 m
    import cv2
    W = np.load(F('largo8.npy')); D = np.load(F('dem10.npy')); e = 634000 + 10 * (np.arange(1800) + .5); n = 5092000 - 10 * (np.arange(2400) + .5); mx, my = np.meshgrid((e - WE0) / 8 - .5, (WN1 - n) / 8 - .5); C = LIN[cv2.remap(W, mx.astype(np.float32), my.astype(np.float32), cv2.INTER_LINEAR)] / np.load(F('luceorto10.npy'))[..., None]; Y = C @ np.array([.25, .65, .1], np.float32); ge = (2 * C[..., 1] - C[..., 0] - C[..., 2]) / (C.sum(2) + 1e-4)
    gx, gy = pendenza(cv2.GaussianBlur(D, (0, 0), .7), 10.); sl = np.hypot(gx, gy); S = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); g = np.clip((ge - .08) / .12, 0, 1) * np.clip((.12 - Y) / .05, 0, 1); r = S(.55, 1.15, sl) * (1 - .55 * g) + .8 * S(.40, .8, sl) * (1 - g) * S(.06, .14, Y); r += S(1.3, 1.9, sl) * .5; r = np.clip(cv2.GaussianBlur(r.astype(np.float32), (0, 0), .9), 0, 1); np.save(F('roccia10.npy'), r); return r
def codifica(c): c = np.clip(c / 1.6, 0, 1); return (np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055) * 255 + .5).astype(np.uint8)
def prova(k='3', i0='1000', nw='1400', spp='4'):  # ritaglio a piena misura
    from PIL import Image
    M = np.load(F('maglia.npz')); K = dati(); k = int(k); T = slice(k * SU_, k * SU_ + SU_ + 1); o = np.zeros((CH, int(nw), 3), np.float32); _cuoci(o, int(i0), K['Q'], K['Rk'], K['Ch'], K['V1'], K['V4'], K['W8'], K['Lo'], K['O10'], K['O40'], K['Z20'], K['Z80'], K['lin'], M['x'][T], M['y'][T], M['z'][T].astype(np.float64), M['v'][T].astype(np.float64), CW, CH, int(spp), SU, k); Image.fromarray(codifica(o)[::-1]).save(F('prova.png'))
def dati():
    return dict(Q=dem(), Rk=np.load(F('roccia10.npy')) if os.path.exists(F('roccia10.npy')) else roccia10(), Ch=np.load(F('chiome_b.npy')), V1=np.load(F('vicino1.npy')), V4=np.load(F('vicino4.npy')), W8=np.load(F('largo8.npy')), Lo=np.load(F('luceorto10.npy')), O10=np.load(F('ombra10.npy')), O40=np.load(F('ombra40.npy')), Z20=np.load(F('oriz20.npy')), Z80=np.load(F('oriz80.npy')), lin=LIN)
def cuoci(settori='01234567', spp='4', scala='1'):
    from PIL import Image
    M = np.load(F('maglia.npz')); K = dati(); f = int(scala); W, H = CW // f, CH // f
    for k in map(int, settori):
        t = time.time(); T = slice(k * SU_, k * SU_ + SU_ + 1); o = np.zeros((H, W, 3), np.float32); _cuoci(o, 0, K['Q'], K['Rk'], K['Ch'], K['V1'], K['V4'], K['W8'], K['Lo'], K['O10'], K['O40'], K['Z20'], K['Z80'], K['lin'], M['x'][T], M['y'][T], M['z'][T].astype(np.float64), M['v'][T].astype(np.float64), W, H, int(spp), SU, k); Image.fromarray(codifica(o)).save(F('atl%d%s.png' % (k, '' if f == 1 else '_p'))); print('settore', k, W, H, round(time.time() - t, 1), 's; media', o.mean((0, 1)).round(3), flush=True)

# ---------- file per il gioco ----------
def curv(x, y): return KT * (x * x + y * y)
DA, DB, ZA, ZB = 900., np.log(34100 / 900.) / 65535, 200., .06  # codici a 16 bit: distanza logaritmica, quota
def scrivi(scala='1', qual='66', qualc='80'):
    import base64, cv2
    from PIL import Image
    M = np.load(F('maglia.npz')); q, d, z = M['q'], M['d'], M['z']; f = int(scala); b64 = lambda a: base64.b64encode(np.diff(a.astype(np.int64), axis=0, prepend=0).astype(np.uint16).tobytes()).decode()  # scarti fra colonne vicine
    cd = np.round(np.log(np.maximum(d, 901) / DA) / DB).astype(np.int64); cz = np.round((z + ZA) / ZB).astype(np.int64)
    dl = np.minimum(d[:-1, 1], 12000.); bx, by, dx, dy = raggio(q[:-1]); riva = [[round(float(v)) for v in p[0]] for p in cv2.approxPolyDP(np.stack([bx + dx * dl, by + dy * dl], 1).astype(np.float32)[:, None], 7., True)]  # poligono chiuso dell'acqua, tagliato a 12 km a sud
    J = dict(origine=dict(lat=45.8608, lon=10.8498, utm32=[OX, OY], rotazione=TH, livello=LAGO), seg=[SX, SYS, SYN], nu=MU, nv=MV, ns=NS, da=DA, db=DB, za=ZA, zb=ZB, luce=1.6, q=[round(float(v), 2) for v in q], d=b64(cd), z=b64(cz), riva=riva); b16 = lambda a: base64.b64encode(np.round(a).astype(np.int64).astype(np.uint16).tobytes()).decode()
    B = np.load(F('case.npy')); kc = np.array([curv(x, y) for x, y in zip(B[:, 11], B[:, 12])]); J['case'] = b16(np.c_[(B[:, 11] + 3500) * 9, (B[:, 12] + 4500) * 7, (B[:, 5] - kc + 100) * 10, B[:, 6] * 100, B[:, 2] * 100, B[:, 3] * 100, np.mod(B[:, 4] + np.radians(TH), np.pi) * 1e4, B[:, 7], np.sqrt(np.clip(B[:, 8:11], 0, .5) / .5) * 255])
    A = np.load(F('barche.npy')); J['barche'] = [[round(float(v), 1) for v in r[:3]] + [round(float(r[3]) % 6.283, 2)] for r in A]
    A = np.load(F('alberi.npy')); kc = np.array([curv(x, y) for x, y in zip(A[:, 0], A[:, 1])]); col = np.round(np.sqrt(np.clip(A[:, 5:8], 0, .25) / .25) * 255); J['alberi'] = b16(np.c_[(A[:, 0] + 3500) * 9, (A[:, 1] + 4500) * 7, (A[:, 2] - kc + 100) * 10, A[:, 3] * 100, np.floor(A[:, 4] * 255.9) * 256 + col[:, 0], col[:, 1] * 256 + col[:, 2], A[:, 8] * 256 + np.round(A[:, 9] * 255)])
    from pyproj import Transformer
    lo, la = Transformer.from_crs(32632, 4326, always_xy=True).transform(OX, OY); J['origine']['lat'] = round(la, 5); J['origine']['lon'] = round(lo, 5); json.dump(J, open(os.path.join(OUT, 'terra.json'), 'w'), separators=(',', ':')); tot = os.path.getsize(os.path.join(OUT, 'terra.json'))
    for k in range(NS):
        im = Image.open(F('atl%d%s.png' % (k, '' if f == 1 else '_p'))); a = np.asarray(im).astype(np.float32); Y = a @ np.array([.299, .587, .114], np.float32); o = os.path.join(OUT, 'terra%d.webp' % k); Image.fromarray(np.clip(Y + .5, 0, 255).astype(np.uint8)).convert('RGB').save(o, quality=int(qual), method=6); oc = os.path.join(OUT, 'terra%dc.webp' % k); im.resize((im.width // 4, im.height // 2), Image.BOX).save(oc, quality=int(qualc), method=6); tot += os.path.getsize(o) + os.path.getsize(oc); print(os.path.basename(o), im.size, os.path.getsize(o), os.path.getsize(oc))
    print('punti riva', len(riva), 'totale', tot, J['origine'])

# ---------- case: tetti riconosciuti nell'ortofoto ----------
KE0, KN1, KW, KH = 641300, 5084700, 5900, 4500
def case():
    import cv2
    v = np.load(F('vicino1.npy'), mmap_mode='r'); r0, c0 = NN1 - KN1, KE0 - NE0; im = np.array(v[r0:r0 + KH, c0:c0 + KW]); land = np.load(F('terra1.npy'))[r0:r0 + KH, c0:c0 + KW]; q = np.load(F('vicino_q.npy'))[r0:r0 + KH, c0:c0 + KW]; b = cv2.bilateralFilter(im, 7, 28, 4); C = LIN[b]; S = C.sum(2) + 1e-4; Y = C @ np.array([.25, .65, .1], np.float32); rg = C[..., 0] / (C[..., 1] + 1e-4); rb = C[..., 0] / (C[..., 2] + 1e-4)
    red = (rg > 1.16) & (rb > 1.45) & (Y > .045) & (Y < .42) & land & (q == 3); red = cv2.morphologyEx(red.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); red = cv2.morphologyEx(red, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8)); Q = dem(); out = []
    e, n = np.meshgrid(KE0 + 40 * (np.arange(KW // 40 + 1)), KN1 - 40 * np.arange(KH // 40 + 1)); sl = np.zeros(e.shape, np.float32)
    for a in range(e.shape[0]):
        for c in range(e.shape[1]): sl[a, c] = np.hypot(qutm(Q, e[a, c] + 25., float(n[a, c])) - qutm(Q, e[a, c] - 25., float(n[a, c])), qutm(Q, float(e[a, c]), n[a, c] + 25.) - qutm(Q, float(e[a, c]), n[a, c] - 25.)) / 50
    def taglia(P, liv=0):
        if len(P) < 28: return
        (cx, cy), (w, h), a = cv2.minAreaRect(P.astype(np.float32)); w += 1; h += 1; A = w * h; fill = len(P) / A; M, m = max(w, h), min(w, h)
        if (M < 25 and fill > .62) or M < 13 or liv > 15:
            if m >= 5 and fill > .45 and M < 34: out.append((cx, cy, w, h, a, len(P)))
            return
        t = np.radians(a if w >= h else a + 90); s = (P[:, 0] - cx) * np.cos(t) + (P[:, 1] - cy) * np.sin(t); hs, ed = np.histogram(s, bins=max(4, int(M / 2))); k = np.arange(len(hs)); f = hs + 1e-3 + (np.abs(k - len(hs) / 2 + .5) / len(hs)) * hs.max() * .9; f[0] = f[-1] = 1e9; c = (ed[f.argmin()] + ed[f.argmin() + 1]) / 2; taglia(P[s < c], liv + 1); taglia(P[s >= c], liv + 1)
    nl, lb, st, _ = cv2.connectedComponentsWithStats(red, connectivity=4)
    for k in range(1, nl):
        x, y, w, h, a = st[k]
        if a < 32 or max(w, h) > 900 or sl[min(sl.shape[0] - 1, (y + h // 2) // 40), min(sl.shape[1] - 1, (x + w // 2) // 40)] > .62: continue
        yy, xx = np.nonzero(lb[y:y + h, x:x + w] == k); taglia(np.stack([xx + x, yy + y], 1))
    R = np.random.default_rng(7); B = []; col = C / 1.0
    for cx, cy, w, h, a, npx in out:
        E, N = KE0 + cx + .5, KN1 - cy - .5; t = np.radians(a); xs, ys = np.meshgrid(np.linspace(-.4, .4, 5) * w, np.linspace(-.4, .4, 5) * h); px = np.clip(cx + xs * np.cos(t) - ys * np.sin(t), 0, KW - 1).astype(int); py = np.clip(cy + xs * np.sin(t) + ys * np.cos(t), 0, KH - 1).astype(int); z = min(qutm(Q, float(KE0 + i), float(KN1 - j)) for i, j in zip(px.ravel()[::3], py.ravel()[::3]))
        if z < .4 or (643600 < E < 645050 and 5081900 < N < 5084300 and z > 85): continue
        gx, gy = gioco(E, N); vecchia = np.hypot(E - 642680, N - 5083020) < 300; pi = (3 + R.integers(0, 3) if vecchia else 3 + (R.random() < .35) if w * h > 330 else 2 + (R.random() < .45)); H = 3.05 * pi + .8 + R.random() * .8; c = np.median(col[py, px].reshape(-1, 3), 0); B.append((E, N, w / 2 + .3, h / 2 + .3, t, z - .6, H, R.integers(0, 12), c[0], c[1], c[2], gx, gy))
    for E, N, hw, H, k in ((642748., 5082912., 3.6, 34., 4), (645622., 5081330., 2.6, 27., 6), (646830., 5081935., 2.6, 26., 7)): gx, gy = gioco(E, N); B.append((E, N, hw, hw, .25, qutm(Q, E, N) - .5, H, k, .20, .10, .07, gx, gy))
    B = np.array(B); np.save(F('case.npy'), B); I = np.zeros((KH, KW), np.uint16)
    for i, b in enumerate(B): pts = cv2.boxPoints(((float(b[0] - KE0 - .5), float(KN1 - b[1] - .5)), (float(2 * b[2]), float(2 * b[3])), float(np.degrees(b[4])))); cv2.fillPoly(I, [np.round(pts * 16).astype(np.int32)], i + 1, shift=4)
    np.save(F('case_id.npy'), I); print('case', len(B), 'lati medi', (2 * B[:, 2:4]).mean(0)); s = 3; vis = im.copy(); vis[cv2.morphologyEx(I, cv2.MORPH_GRADIENT, np.ones((3, 3), np.uint8)) > 0] = (0, 255, 255)
    from PIL import Image
    Image.fromarray(np.vstack([vis[1300:2000, 500:1700], vis[2750:3450, 3500:4700]])).save(F('m_case.jpg'), quality=85)

def dove(x, y):  # inverso di raggio(): (q, distanza)
    x = np.asarray(x, float); y = np.asarray(y, float); a = np.pi * 1000.; q = np.zeros(x.shape); r = np.zeros(x.shape); m = (y >= SYS) & (y <= SYN); w = x < SX
    q = np.where(m & w, y - SYS, np.where(m, LW + a + SYN - y, 0)); r = np.where(m, np.abs(x - SX), 0); N = y > SYN; t = np.arctan2(x - SX, y - np.where(N, SYN, SYS)); q = np.where(~m & N, LW + (t + np.pi / 2) * 1000, q); t2 = np.where(t < 0, t + 2 * np.pi, t); q = np.where(~m & ~N, 2 * LW + a + (t2 - np.pi / 2) * 1000, q); return q, np.where(m, r, np.hypot(x - SX, y - np.where(N, SYN, SYS)))
def alberi():  # alberi veri (istanze) lungo la riva e nelle piane; tolti dalle chiome da cuocere
    Ch = np.load(F('chiome.npy')); Q = dem(); i, j = np.nonzero(Ch[..., 0]); H = np.array([[hsh(int(a), int(b), k) for k in (1, 2, 9)] for a, b in zip(i[:1], j[:1])]); E = CE0 + 6 * (j + .5); N = CN1 - 6 * (i + .5); x, y = gioco(E, N); m = (np.abs(x) < 3300) & (y > -3900) & (y < 3600); i, j, x, y = i[m], j[m], x[m], y[m]
    q, r = dove(x, y); qq = np.linspace(0, PERIM, 6001); dr = rive(np.where(qq >= PERIM, 0, qq)); s = r - np.interp(q, qq, dr); m = (s > -8) & (s < 700); i, j, x, y, s = i[m], j[m], x[m], y[m], s[m]
    hs = np.array([[hsh(int(a), int(b), k) for k in (1, 2, 9, 10)] for a, b in zip(i, j)]); E = CE0 + 6 * (j + .15 + .7 * hs[:, 0]); N = CN1 - 6 * (i + .15 + .7 * hs[:, 1]); z = np.array([qutm(Q, a, b) for a, b in zip(E, N)]); sl = np.array([np.hypot(qutm(Q, a + 10, b) - qutm(Q, a - 10, b), qutm(Q, a, b + 10) - qutm(Q, a, b - 10)) / 20 for a, b in zip(E, N)])
    piana = (sl < .20) & (z < 40); m = (piana & (s < 420)) | (s < 26) | (piana & (hs[:, 2] < .5)); print('candidati', m.sum(), 'in piana', (m & piana).sum()); B = Ch.copy(); B[i[m], j[m]] = 0; np.save(F('chiome_b.npy'), B)
    c = (Ch[i[m], j[m], 1:4] / 255.) ** 2 * .25; x, y = gioco(E[m], N[m]); O = np.load(F('ombra10.npy')); A = Ch[i[m], j[m], 0] / 10.; par = piana[m] & (s[m] < 170); A = np.where(par, 6.5 + 9.5 * hs[m, 3] ** 1.5, A); A = np.where(piana[m] & ~par, A * (.9 + .8 * hs[m, 3]), A)
    L = np.load(F('mappa.npz')); Zq, vs, Dq = L['Z'], L['vis'], L['D']; k = np.searchsorted(Dq, 5200); g = []; st = np.gradient(Dq)
    for a in range(0, len(Zq)):
        Z = Zq[a, :k]; v = vs[a, :k]; i = 6
        while i < k - 8:
            if v[i] > .015 and Z[i] > 25 and Z[i] >= Z[i - 5:i + 1].max() - .01 and Z[i] > Z[i + 1:i + 5].max() - .4 and Z[i] - Z[min(k - 1, i + 7)] > max(4., .05 * 7 * st[i]): g.append((L['q'][a], Dq[i], st[i])); i += 9
            else: i += 1
    g = np.array(g); bx, by, dx, dy = raggio(g[:, 0]); gx, gy = bx + dx * g[:, 1], by + dy * g[:, 1]; ge, gn = utm(gx, gy); ci, cj = ((CN1 - gn) / 6).astype(int), ((ge - CE0) / 6).astype(int); V = set()
    for a, b, D in zip(ci, cj, g[:, 1]):
        for u in range(-1, 2):
            for w in range(-1, 2):
                if (D < 2450 or u == w == 0) and 0 < a + u < CHH and 0 < b + w < CWW and B[a + u, b + w, 0] > 38: V.add((a + u, b + w, D > 2600))
    V = [t for t in V if (not t[2] or hsh(t[0], t[1], 12) < .8) and (lambda p: abs(p[0]) < 3700 and -4400 < p[1] < 4800)(gioco(CE0 + 6. * t[1], CN1 - 6. * t[0]))]; ci = np.array([t[0] for t in V]); cj = np.array([t[1] for t in V]); print('alberi di crinale', len(ci), 'da', len(g), 'punti'); ce = CE0 + 6 * (cj + .15 + .7 * np.array([hsh(int(a), int(b), 1) for a, b in zip(ci, cj)])); cn = CN1 - 6 * (ci + .15 + .7 * np.array([hsh(int(a), int(b), 2) for a, b in zip(ci, cj)])); cx, cy = gioco(ce, cn); cz = np.array([qutm(Q, a, b) for a, b in zip(ce, cn)])
    m = np.nonzero(m)[0]; E = np.r_[E[m], ce]; N = np.r_[N[m], cn]; x = np.r_[x, cx]; y = np.r_[y, cy]; z = np.r_[z[m], cz]; A = np.r_[A, Ch[ci, cj, 0] / 10. * 1.12]; c = np.vstack([c, (Ch[ci, cj, 1:4] / 255.) ** 2 * .25]); hs = np.vstack([hs[m], np.array([[0, 0, 0, hsh(int(a), int(b), 10)] for a, b in zip(ci, cj)])]); piana = np.r_[piana[m], np.zeros(len(ci), bool)]; m = slice(None)
    lit = np.array([np.clip((zz + .6 * h - bil(O, (5091995. - b) / 10, (a - 634005.) / 10)) / 6 + .5, 0, 1) for a, b, zz, h in zip(E[m], N[m], z[m], A)]); np.save(F('alberi.npy'), np.c_[x, y, z[m], A, hs[m, 3], c, piana[m], lit]); print('al sole', lit.mean()); print('altezze', np.percentile(A, [5, 50, 95]))

def fronde():  # otto alberi visti di lato: normale (rg), luce ambiente (b) sopra; sagoma (r) sotto
    from PIL import Image
    n = 256; R = np.random.default_rng(11); T = np.zeros((4 * n, 4 * n, 3), np.float32); T[..., :2] = .5; yy, xx = np.mgrid[0:n, 0:n]; X = (xx + .5) / n * 2 - 1; Y = 1 - (yy + .5) / n  # x -1..1, y 0..1
    def blob(kind):
        P = []
        def pal(cx, cy, cz, rx, ry, k, r0, r1):  # foglie sparse sulla buccia di un ellissoide
            for _ in range(k): d = R.normal(size=3); d /= np.linalg.norm(d); u = R.random() ** .33 * .97; P.append((cx + d[0] * rx * u, cy + d[1] * ry * u, cz + d[2] * rx * u, r0 + (r1 - r0) * R.random()))
        if kind in (0, 1, 7):
            w, h0 = (.56, .10) if kind == 0 else (.40, .08) if kind == 1 else (.66, .13); lob = 24 if kind != 7 else 30
            for _ in range(lob): a = R.random() * 6.283; u = R.random() ** .8; cy = h0 + (1 - h0) * (.16 + .70 * R.random()); sq = np.sqrt(max(.05, 1 - ((cy - (h0 + 1) / 2) / ((1 - h0) / 2 * 1.02)) ** 2)); pal(np.cos(a) * u * w * .72 * sq, cy, np.sin(a) * u * w * .72 * sq, .27 * w / .56, .125, 80, .016, .042)
        if kind == 2:
            for _ in range(20): a = R.random() * 6.283; u = R.random() ** .75; pal(np.cos(a) * u * .56, .17 + .62 * R.random() * (1 - .4 * u), np.sin(a) * u * .56, .27, .17, 85, .016, .040)
        if kind == 3:  # pino: palchi larghi e tronco nudo
            for _ in range(26): a = R.random() * 6.283; u = R.random() ** .8; cy = .40 + .54 * R.random(); pal(np.cos(a) * u * .46 * (1.35 - .6 * cy), cy - .08 * u, np.sin(a) * u * .46, .20, .060, 62, .014, .032)
        if kind == 4:  # cipresso
            for _ in range(1500): cy = R.random(); w = .175 * np.sin(np.pi * min(1, (cy * .93 + .07)) ** .62) ** .8 + .012; a = R.random() * 6.283; u = R.random() ** .5; P.append((np.cos(a) * u * w, cy * .97 + .01, np.sin(a) * u * w, .013 + .016 * R.random()))
        if kind == 5:  # ulivo: chioma ariosa a pi\u00f9 lobi
            for _ in range(20): a = R.random() * 6.283; u = R.random() ** .85; pal(np.cos(a) * u * .56, .30 + .54 * R.random() * (1 - .35 * u), np.sin(a) * u * .56, .21, .13, 52, .012, .030)
        if kind == 6:  # abete o cedro
            for _ in range(1700): cy = R.random() ** 1.35; k = (cy * 13) % 1; w = (.46 * (1 - cy) + .02) * (.62 + .38 * (1 - k)); a = R.random() * 6.283; u = R.random() ** .45; P.append((np.cos(a) * u * w, .07 + cy * .92 - .05 * u, np.sin(a) * u * w, .014 + .020 * R.random()))
        return np.array(P)
    for k in range(8):
        P = blob(k); Zb = np.full((n, n), -9., np.float32); N = np.zeros((n, n, 3), np.float32); A = np.zeros((n, n), np.float32); C = np.array([0, P[:, 1].mean(), 0]); th = {0: .030, 1: .026, 2: .016, 3: .030, 5: .036, 7: .034}.get(k)
        if th: m = (np.abs(X + .03 * np.sin(Y * 9 + k)) < th * (1.3 - Y)) & (Y < .62); Zb[m] = 0; A[m] = 1; N[m] = np.stack([X[m] / th * .8, 0 * X[m], np.full(m.sum(), .6)], 1)
        for x, y, z, r in P[np.argsort(P[:, 2])]:
            i0, i1 = int((1 - y - r) * n), int((1 - y + r) * n) + 2; j0, j1 = int((x - r + 1) / 2 * n), int((x + r + 1) / 2 * n) + 2; i0, j0 = max(0, i0), max(0, j0); S = (slice(i0, min(n, i1)), slice(j0, min(n, j1)))
            if i0 >= n or j0 >= n: continue
            dx, dy = X[S] - x, Y[S] - y; q = (dx * dx + dy * dy) / (r * r) * (1 + .7 * np.sin(dx * 310 + x * 90) * np.sin(dy * 290 + y * 70)); m = q < 1; zz = z + r * np.sqrt(np.clip(1 - q, 0, 1)); m &= zz > Zb[S]; g = np.array([x - C[0], (y - C[1]) * 1.1, z * .9 + .10]); g /= np.linalg.norm(g) + 1e-6; nn = np.stack([.55 * dx / r + g[0], .55 * dy / r + g[1], .45 * np.sqrt(np.clip(1 - q, 0, 1)) + g[2]], -1); N[S][m] = nn[m]; Zb[S][m] = zz[m]; A[S][m] = 1
        L = np.linalg.norm(N, axis=2, keepdims=True); N = np.where(L > 0, N / np.maximum(L, 1e-6), 0); blur = lambda a, s: ndi.gaussian_filter(a, s); Zf = np.where(A > 0, Zb, 0); mz = blur(Zf, 7) / np.maximum(blur(A, 7), .05); ao = np.clip(.62 + 2.6 * (Zb - mz), .25, 1) * np.clip(.55 + .55 * Y, 0, 1); ao = np.where(A > 0, ao, .6)
        # sotto la sagoma si allargano i colori, cosi' le mip non sporcano i bordi
        for s in (2, 5, 12): w = blur(A, s); fill = np.stack([blur(N[..., c] * A, s) for c in range(3)] + [blur(ao * A, s)], -1) / np.maximum(w, 1e-3)[..., None]; m = (A == 0) & (w > .02) & (np.abs(N).sum(2) == 0); N[m] = fill[m][:, :3]; ao[m] = fill[m][:, 3]
        r, c = (k // 4) * n, (k % 4) * n; T[r:r + n, c:c + n] = np.dstack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, ao]); T[2 * n + r:2 * n + r + n, c:c + n] = A[..., None]
    im = Image.fromarray((np.clip(T, 0, 1) * 255 + .5).astype(np.uint8)); im.save(F('fronde.png')); im.save(os.path.join(OUT, 'terra_alberi.webp'), quality=82, method=6); print('fronde', os.path.getsize(os.path.join(OUT, 'terra_alberi.webp')))

# ---------- nuvole: cumuli di bel tempo sopra i monti, resi in volume una volta sola ----------
@nb.njit(fastmath=True)
def vn3(x, y, z, k):
    i = int(np.floor(x)); j = int(np.floor(y)); l = int(np.floor(z)); u = x - i; v = y - j; w = z - l; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); r = 0.
    for a in range(2):
        m = l + a; q = (hsh(i, j, k + 131 * m) * (1 - u) + hsh(i + 1, j, k + 131 * m) * u) * (1 - v) + (hsh(i, j + 1, k + 131 * m) * (1 - u) + hsh(i + 1, j + 1, k + 131 * m) * u) * v; r += q * (w if a else 1 - w)
    return r
@nb.njit(fastmath=True)
def nube(x, y, z, B, dett):  # densita'; x est, y nord di gioco; z quota
    if z < 1750 or z > 3000: return 0.
    t = (z - 1750) / 1250.; b = bil(B, (30000 - y) / 250., (x + 30000) / 250.)
    if b < -1e8: b = 0.
    a = vn(x / 2100., y / 2100., 201) * .52 + vn(x / 880., y / 880., 202) * .48; c = a + b * .30 - .83 - .12 * sm((5200 - np.sqrt(x * x + y * y)) / 3000) - .46 * t * t - .10 * sm((.10 - t) / .10)
    if c < -.10: return 0.
    f = .5; r = 0.; s = 430.
    for o in range(5 if dett else 3): r += f * (1 - abs(2 * vn3(x / s, y / s, z / s * 1.15, 210 + o) - 1)); f *= .52; s *= .47
    return max(0., min(1., (c * 2.3 + (r - .55) * .62) * 3.2)) * sm(t / .05)
@nb.njit(parallel=True, fastmath=True)
def _nubi(o, B, S, EL):
    H, W, _ = o.shape
    for i in nb.prange(H):
        el = np.radians(EL * ((H - i - .5) / H) ** 1.5); se = np.sin(el); ce = np.cos(el)
        for j in range(W):
            az = 2 * np.pi * (j + .5) / W; dx = np.sin(az) * ce; dy = np.cos(az) * ce; tr = 1.; L = 0.; A = 0.; dm = 0.; mu = dx * S[0] + dy * S[1] + se * S[2]; ph = .92 + 1.7 * max(0., mu) ** 10 + .5 * max(0., mu) ** 3
            t = 1750 / max(se, .02); t = t if se > .02 else 40000.; t -= 60 * hsh(i, j, 5)
            while t < 46000 and tr > .02:
                z = se * t + t * t * .87 / 12742000.
                if z > 3000: break
                d = nube(dx * t, dy * t, z, B, 1); st = max(45., min(170., t * .009))
                if d > .01:
                    q = 0.; sl = 45.
                    for k in range(5): q += nube(dx * t + S[0] * sl, dy * t + S[1] * sl, z + S[2] * sl, B, 0) * sl * .8; sl *= 1.75
                    li = (.72 * np.exp(-q * .0060) + .28 * np.exp(-q * .0014)) * ph * (1 - .45 * np.exp(-d * 5)); am = .22 + .78 * sm((z - 1740) / 620.); a = 1 - np.exp(-d * st * .011); L += tr * a * li; A += tr * a * am; dm += tr * a * t; tr *= 1 - a
                    t += st
                else: t += st * 1.6
            al = 1 - tr; o[i, j, 0] = al; o[i, j, 1] = L / max(al, 1e-3); o[i, j, 2] = A / max(al, 1e-3); o[i, j, 3] = dm / max(al, 1e-3)
def nubi():  # terra_cielo.webp: opacita', sole, distanza
    from PIL import Image
    import cv2
    Q = dem(); y, x = np.mgrid[30000:-30001:-250, -30000:30001:250]; B = np.array([[quota(Q, float(a), float(b)) for a, b in zip(r, t)] for r, t in zip(x, y)]); B = np.clip(cv2.GaussianBlur(np.maximum(B, 0).astype(np.float32), (0, 0), 5) / 1500., 0, 1.15).astype(np.float64); az, el = np.radians(SOLE); S = np.array([np.sin(az) * np.cos(el), np.cos(az) * np.cos(el), np.sin(el)])
    o = np.zeros((1024, 4096, 4), np.float32); _nubi(o, B, S, 62.); o = cv2.resize(o, (2048, 512), interpolation=cv2.INTER_AREA); np.save(F('nubi.npy'), o); al = o[..., 0]; w = cv2.GaussianBlur(al, (0, 0), 6) + 1e-4; f = lambda a: np.where(al > .02, a, cv2.GaussianBlur(a * al, (0, 0), 6) / w)  # colori allargati oltre i bordi
    T = np.dstack([al, np.clip(f(o[..., 1]) / 1.6, 0, 1), np.clip(f(o[..., 2]), 0, 1)]); im = Image.fromarray((T * 255 + .5).astype(np.uint8)); im.save(os.path.join(OUT, 'terra_cielo.webp'), quality=80, method=6); print('nubi: copertura %.2f' % (al > .3).mean(), 'per fascia', (al > .3)[::-1][::64].mean(1).round(2), os.path.getsize(os.path.join(OUT, 'terra_cielo.webp')))

def barche():  # barche ormeggiate: macchie chiare e piccole sull'acqua vicino a riva
    import cv2
    v = np.load(F('vicino1.npy'), mmap_mode='r'); land = np.load(F('terra1.npy')); q = np.load(F('vicino_q.npy')); r0, r1, c0, c1 = 2000, 4400, 2300, 6300; im = np.array(v[r0:r1, c0:c1]); L = land[r0:r1, c0:c1]; do = cv2.distanceTransform((~L).astype(np.uint8), cv2.DIST_L2, 5); lk = np.load(F('riva2.npy')); C = LIN[im]; Y = C @ np.array([.25, .65, .1], np.float32); sat = im.max(2).astype(int) - im.min(2)
    m = (~L) & (do < 170) & (Y > .22) & (sat < 60) & (q[r0:r1, c0:c1] == 3); m2 = L & (cv2.distanceTransform(L.astype(np.uint8), cv2.DIST_L2, 5) < 16) & (Y > .42) & (sat < 34); m = cv2.morphologyEx((m | m2).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((2, 2), np.uint8)); n, lb, st, ce = cv2.connectedComponentsWithStats(m, connectivity=4); out = []
    for k in range(1, n):
        x, y, w, h, a = st[k]
        if a < 7 or a > 120 or max(w, h) > 22: continue
        yy, xx = np.nonzero(lb[y:y + h, x:x + w] == k); (cx, cy), (bw, bh), an = cv2.minAreaRect(np.stack([xx + x, yy + y], 1).astype(np.float32)); M, mi = max(bw, bh) + 1, min(bw, bh) + 1
        if M < 4 or M > 17 or mi > 6.5: continue
        gx, gy = gioco(NE0 + c0 + cx + .5, NN1 - r0 - cy - .5); an = np.radians(an if bw >= bh else an + 90); out.append((gx, gy, min(M, 13), -an - np.radians(-TH)))
    out = np.array(out); np.save(F('barche.npy'), out); print('barche', len(out)); H, _, _ = np.histogram2d(out[:, 0], out[:, 1], bins=[np.arange(-1500, 2600, 400), np.arange(900, 2900, 400)]); print(H.astype(int).T[::-1])

if __name__ == '__main__':
    t0 = time.time(); globals()[sys.argv[1]](*sys.argv[2:]); print('%.1f s' % (time.time() - t0))
