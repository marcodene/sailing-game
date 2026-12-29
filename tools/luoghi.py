#!/usr/bin/env python3
"""Paesaggi veri dei luoghi nuovi (San Francisco, Nazaré): dalle immagini aperte ai file di data/luoghi/<id>/.
Uso: python3 tools/luoghi.py <id> <tappa> [...]. Le immagini di partenza (schermate PNG dei servizi, vedi docs/PAESAGGI.md) stanno in $LUOGHI/raw, i conti in $LUOGHI/<id>.
Il Garda resta com'e', con tools/terra.py. Qui tutto si porta subito in coordinate di gioco: x est, y nord, metri, origine e giro della scheda (js/luoghi.js)."""
import os, sys, json, time, glob, re
import numpy as np, numba as nb, cv2
from scipy import ndimage as ndi
BASE = os.environ.get('LUOGHI', '/tmp/b4paesaggi'); RAW = os.path.join(BASE, 'raw'); QUI = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
D2 = np.pi / 180
# origine e giro: gli stessi di js/luoghi.js. epsg: la carta delle immagini. mare: quota del livello medio del mare nella carta. seg: segmento da cui partono i raggi. sole: rotta vera e altezza
SCHEDE = {
    'sanfrancisco': dict(origine=(37.8170, -122.4480), giro=75., epsg=26910, mare=.95, seg=(-60., -2350., 1250.), sole=(232., 42.), campo=(430., -150.), limiti=(-1900., 1500., -2760., 1950.), pre='sf'),
    'nazare': dict(origine=(39.6020, -9.1000), giro=160., epsg=3763, mare=0., seg=(-150., -1700., 1200.), sole=(238., 38.), campo=(-350., 100.), limiti=(-1650., 1500., -2200., 1500.), pre='nz'),
}
ID = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] in SCHEDE else 'sanfrancisco'; L = SCHEDE[ID]; DIR = os.path.join(BASE, ID); OUT = os.path.join(QUI, 'data', 'luoghi', ID); os.makedirs(DIR, exist_ok=True); os.makedirs(OUT, exist_ok=True)
F = lambda n: os.path.join(DIR, n)
def metri_grado(la): f = la * D2; return 111132.954 - 559.822 * np.cos(2 * f) + 1.175 * np.cos(4 * f), 111412.84 * np.cos(f) - 93.5 * np.cos(3 * f) + .118 * np.cos(5 * f)
MA, MO = metri_grado(L['origine'][0]); CG, SG = np.cos(L['giro'] * D2), np.sin(L['giro'] * D2)
def gioco(la, lo): n = (np.asarray(la) - L['origine'][0]) * MA; e = (np.asarray(lo) - L['origine'][1]) * MO; return e * CG - n * SG, e * SG + n * CG
def mondo(x, y): return L['origine'][0] + (y * CG - x * SG) / MA, L['origine'][1] + (x * CG + y * SG) / MO
def carta(x, y):  # gioco -> coordinate della carta (epsg). Passo per i gradi: giusto ovunque
    from pyproj import Transformer
    T = carta.__dict__.setdefault('T', Transformer.from_crs(4326, L['epsg'], always_xy=True)); la, lo = mondo(np.asarray(x, float), np.asarray(y, float)); return T.transform(lo, la)
# griglie di gioco: passo, x0 (bordo ovest), y1 (bordo nord), colonne, righe. Riga 0 a nord
GR = {'fine': (2., -5200., 5600., 5200, 5600), 'medio': (10., -16000., 16000., 3200, 3200), 'largo': (40., -46000., 46000., 2300, 2300)}
def xy(g, passo=1): r, x0, y1, w, h = GR[g]; return np.meshgrid(x0 + r * (np.arange(0, w, passo) + .5), y1 - r * (np.arange(0, h, passo) + .5))
def img(f):
    from PIL import Image
    return np.asarray(Image.open(f).convert('RGB'))

# ---------- quote ----------
def tessere(pre, larg=1500, alt=800):  # [(risoluzione, x0, y0, file)] dal piu' largo al piu' fine
    o = []
    for f in glob.glob(os.path.join(RAW, L['pre'] + '_' + pre + '*.png')):
        m = re.match(r'%s_%s(\d+)_(-?\d+)_(-?\d+)\.png$' % (L['pre'], pre), os.path.basename(f))
        if m: s = m.group(1); r = float('0.' + s[1:]) if s.startswith('0') else float(s); o.append((r, float(m.group(2)), float(m.group(3)), f))
    return sorted(o, key=lambda t: -t[0])
def prendi(a, r, x0, y0, E, N, inter=cv2.INTER_CUBIC, bordo=1):  # immagine a passo r con angolo basso x0,y0 -> valori nei punti E,N; maschera
    h, w = a.shape[:2]; mx = ((E - x0) / r - .5).astype(np.float32); my = ((y0 + h * r - N) / r - .5).astype(np.float32); v = cv2.remap(a, mx, my, inter, borderMode=cv2.BORDER_REPLICATE); return v, (mx > bordo) & (my > bordo) & (mx < w - 1 - bordo) & (my < h - 1 - bordo)
def quote_sf(E, N):  # 3DEP: tre bande, 0-51, 51-102, 102-357 m (o 0-255, 255-510, 510-1275 per il largo)
    H = np.full(E.shape, -99., np.float32); passo = np.full(E.shape, 999., np.float32)
    for r, x0, y0, f in tessere('f') + tessere('q'):
        if E.max() < x0 or E.min() > x0 + 1500 * r or N.max() < y0 or N.min() > y0 + 800 * r: continue
        a = img(f).astype(np.float32); R, G, B = a[..., 0], a[..., 1], a[..., 2]; h = R + np.where(R > 254, G, 0) + 3 * np.where(G > 254, B, 0) if '_f' in os.path.basename(f) else R / 5 + np.where(R > 254, G / 5, 0) + np.where(G > 254, B, 0)
        q = np.where(h < 51.5, .2, 1.); h = cv2.GaussianBlur(h, (0, 0), .8) if r > 1 else h  # il gradino di un metro oltre i 102 si scioglie
        v, m = prendi(h, r, x0, y0, E, N, cv2.INTER_LINEAR); H[m] = v[m]; passo[m] = r
    return H, passo
def terrarium(z, E3, N3):  # E3, N3 in EPSG:3857
    n = 2 ** z; K = 20037508.342789244; X = (E3 + K) / (2 * K) * n; Y = (K - N3) / (2 * K) * n; H = np.full(X.shape, np.nan, np.float32); x0, x1, y0, y1 = int(X.min()), int(X.max()), int(Y.min()), int(Y.max()); M = np.full(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.nan, np.float32)
    for f in glob.glob(os.path.join(RAW, '%s_t%d_*.png' % (L['pre'], z))):
        a, b = map(int, os.path.basename(f)[:-4].split('_')[2:]); 
        if x0 <= a <= x1 and y0 <= b <= y1: q = img(f)[172:428, 122:378].astype(np.float32); M[(b - y0) * 256:(b - y0 + 1) * 256, (a - x0) * 256:(a - x0 + 1) * 256] = q[..., 0] * 256 + q[..., 1] + q[..., 2] / 256 - 32768
    mx = ((X - x0) * 256 - .5).astype(np.float32); my = ((Y - y0) * 256 - .5).astype(np.float32); return cv2.remap(M, mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=np.nan)
def quote_nz(X, Y, E, N, g):  # Terrain Tiles (AWS), z13 vicino e z10 lontano; le quote negative sono fondale
    la, lo = mondo(X, Y); K = 20037508.342789244; E3 = lo * K / 180; N3 = np.log(np.tan(np.pi / 4 + la * D2 / 2)) * 6378137.; H = terrarium(10, E3, N3); p = np.full(H.shape, 117., np.float32)
    if g != 'largo': h = terrarium(13, E3, N3); m = np.isfinite(h); H[m] = h[m]; p[m] = 14.7
    else: h = terrarium(13, E3, N3); m = np.isfinite(h); w = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 6); H = np.where(m, H + (np.where(m, h, 0) - H) * np.clip(w * 2 - 1, 0, 1), H)
    return np.where(np.isfinite(H), H, -99.), p
def quote():
    for g in ('fine', 'medio', 'largo'):
        X, Y = xy(g); E, N = carta(X, Y); H, p = quote_sf(E, N) if L['pre'] == 'sf' else quote_nz(X, Y, E, N, g); np.save(F('q_' + g + '_grezze.npy'), H); np.save(F('q_' + g + '_passo.npy'), p); print(g, H.shape, 'senza dati %.3f' % (H < -90).mean(), 'max', H.max())
def rilievo(H, r, az=315., el=45.):  # ombreggiatura, per guardare
    gy, gx = np.gradient(H.astype(np.float32), r); a, e = az * D2, el * D2; n = 1 / np.sqrt(1 + gx * gx + gy * gy); return np.clip((-gx * np.sin(a) * np.cos(e) + gy * np.cos(a) * np.cos(e) + np.sin(e)) * n, 0, 1)


# ---------- colori ----------
CO = {'c1': (1., -2400., 4600., 6400, 8800), 'c4': (4., -9000., 9000., 4500, 4500), 'c20': (20., -46000., 46000., 4600, 4600)} if L['pre'] == 'sf' else {'c1': (1., -4200., 3200., 5000, 6000), 'c4': (4., -9000., 9000., 4500, 4500), 'c20': (20., -46000., 46000., 4600, 4600)}
def xyc(g, r0=0, r1=None, passo=1): r, x0, y1, w, h = CO[g]; return np.meshgrid(x0 + r * (np.arange(0, w, passo) + .5), y1 - r * (np.arange(r0, h if r1 is None else r1, passo) + .5))
LIN = np.array([v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in np.arange(256) / 255.], np.float32)
def srgb8(c): c = np.clip(c, 0, 1); return (np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055) * 255 + .5).astype(np.uint8)
def pulita(f, R, tx, ty):  # toglie il velo d'aria: il piu' scuro che c'e' sulla terra di quella tessera deve tornare quasi nero
    a = img(f); h, w = a.shape[:2]; N, E = np.mgrid[0:h:9, 0:w:9]; from_ = (tx + (E + .5) * R, ty + (h - N - .5) * R); H = np.load(F('q_medio_grezze.npy'), mmap_mode='r') if not hasattr(pulita, 'H') else pulita.H; pulita.H = H
    from pyproj import Transformer
    T = pulita.__dict__.setdefault('T', Transformer.from_crs(L['epsg'], 4326, always_xy=True)); lo, la = T.transform(*from_); x, y = gioco(la, lo); r, x0, y1, W, HH = GR['medio']; i = np.clip(((y1 - y) / r).astype(int), 0, HH - 1); j = np.clip(((x - x0) / r).astype(int), 0, W - 1); t = H[i, j] > 3; q = LIN[a[::9, ::9][t]]
    if len(q) < 300: return a
    p = np.percentile(q, .6, 0); off = np.clip(p - np.array([.008, .011, .008]), 0, [.050, .078, .085]); return srgb8((LIN[a] - off) / (1 - off))
def sentinel(X, Y):  # il lontano di Nazaré: Sentinel-2 cloudless (EOX), 30 m in EPSG:3857
    f = glob.glob(os.path.join(RAW, 'nz_s2_*.png'))[0]; x0, y0, x1, y1 = map(float, os.path.basename(f)[:-4].split('_')[2:]); a = img(f); h, w = a.shape[:2]; la, lo = mondo(X, Y); K = 20037508.342789244; E3 = lo * K / 180; N3 = np.log(np.tan(np.pi / 4 + la * D2 / 2)) * 6378137.; mx = ((E3 - x0) / (x1 - x0) * w - .5).astype(np.float32); my = ((y1 - N3) / (y1 - y0) * h - .5).astype(np.float32); return cv2.remap(a, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), (mx > 1) & (my > 1) & (mx < w - 2) & (my < h - 2)
def colori():
    for g in ('c20', 'c4', 'c1'):
        r, x0, y1, w, h = CO[g]; C = np.zeros((h, w, 3), np.uint8); P = np.full((h, w), 255, np.uint8); T = tessere('c')
        for a0 in range(0, h, 1100):
            X, Y = xyc(g, a0, min(h, a0 + 1100)); E, N = carta(X, Y); S = slice(a0, a0 + X.shape[0])
            if L['pre'] == 'nz' and g != 'c1': c, m = sentinel(X, Y); C[S][m] = c[m]; P[S][m] = 60
            for R, tx, ty, f in T:
                if g == 'c20' and R < 4 and L['pre'] == 'sf': continue
                if E.max() < tx or E.min() > tx + 1500 * R or N.max() < ty or N.min() > ty + 800 * R: continue
                a = pulita(f, R, tx, ty); a = a if R >= r else cv2.GaussianBlur(a, (0, 0), .5 * r / R); v, m = prendi(a, R, tx, ty, E, N, cv2.INTER_CUBIC if R > r else cv2.INTER_LINEAR); m &= (v.max(2) > 6) & (v.min(2) < 254); C[S][m] = v[m]; P[S][m] = min(254, int(R * 2))
        m = cv2.morphologyEx((P < 255).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0; m &= P == 255  # le giunte: una riga vuota fra tessera e tessera
        q = cv2.dilate(C, np.ones((5, 5), np.uint8)); C[m] = q[m]; P[m] = 254
        np.save(F(g + '_grezzo.npy'), C); np.save(F(g + '_passo.npy'), P); print(g, C.shape, 'coperto %.3f' % (P < 255).mean())
        cv2.imwrite(F('m_' + g + '.jpg'), C[::max(1, h // 1000), ::max(1, h // 1000), ::-1])


# ---------- quote finite: metri sul mare, riva netta ----------
def terreno():
    m0 = L['mare']; H = np.load(F('q_fine_grezze.npy')); P = np.load(F('q_fine_passo.npy')); r = GR['fine'][0]
    if L['pre'] == 'sf': H = np.where(H < -90, 0, H); terra = H > 1.05
    else: terra = np.load(F('terra_fine.npy'))
    n, lb, st, _ = cv2.connectedComponentsWithStats(terra.astype(np.uint8), connectivity=4); terra = (st[lb, 4] > 60) & terra; n, lb, st, _ = cv2.connectedComponentsWithStats((~terra).astype(np.uint8), connectivity=4); terra |= st[lb, 4] < 200
    h = (H - m0).astype(np.float32); d = cv2.distanceTransform(terra.astype(np.uint8), cv2.DIST_L2, 5) * r; do = cv2.distanceTransform((~terra).astype(np.uint8), cv2.DIST_L2, 5) * r
    h = np.where(terra, np.maximum(h, .35 + .06 * np.minimum(d, 20)), np.maximum(-5., -1.2 - .10 * do)); np.save(F('q_isole.npy'), h.astype(np.float32))
    if L['pre'] == 'sf': X, Y = xy('fine'); m = (np.abs(X + 470) < 330) & (np.abs(Y - 2410) < 290); h = np.where(m, -5., h); terra &= ~m  # Alcatraz e' una maglia per conto suo
    np.save(F('q_fine.npy'), h.astype(np.float32)); np.save(F('terra2.npy'), terra)
    for g in ('medio', 'largo'):
        q = np.load(F('q_' + g + '_grezze.npy')); q = np.where(q < -90, 0, q)
        if L['pre'] == 'sf': X, Y = xy(g); q = np.where((np.abs(X + 470) < 330) & (np.abs(Y - 2410) < 290), 0, q)
        t = q > (1.05 if L['pre'] == 'sf' else .6); np.save(F('q_' + g + '.npy'), np.where(t, q - m0, -5.).astype(np.float32))
    print('terra fine', terra.mean().round(3), 'max', h.max())

# ---------- edifici (DataSF): piante, quote, altezze ----------
def leggi_edifici(f, x0=50, y0=60, W=1400):  # pixel scritti da una scheda Vega: 4 numeri di testa e i vertici come scarti in milionesimi di grado (docs/PAESAGGI.md)
    a = img(f).astype(np.int64)[y0:y0 + 720, x0:x0 + W]; v = (a[..., 0] * 65536 + a[..., 1] * 256 + a[..., 2]).ravel(); o = []; i = 0
    while i < len(v) - 4:
        n = v[i + 3] >> 16; X, Y = v[i], v[i + 1]
        if n < 3 or X == 0 or X == 0xffffff: break
        q = v[i + 4:i + 4 + n]; o.append(((v[i + 2] >> 12) / 10, (v[i + 2] & 4095) / 10, ((v[i + 3] & 65535) - 100) / 10, X * 1e-8 - 122.5 + ((q >> 12) - 2048) * 1e-6, Y * 1e-8 + 37.7 + ((q & 4095) - 2048) * 1e-6)); i += 4 + n
    return o
def edifici():
    E = leggi_edifici(os.path.join(RAW, 'sf_edif1.png')) + leggi_edifici(os.path.join(RAW, 'sf_edif2.png')); visti = set(); o = []; H = np.load(F('q_fine.npy')); r, x0, y1, w, h = GR['fine']
    for hm, hx, g, lo, la in E:
        x, y = gioco(la, lo); k = (round(float(x.mean())), round(float(y.mean())), len(x))
        if k in visti: continue
        visti.add(k); P = np.stack([x, y], 1); c = P.mean(0); i, j = int((y1 - c[1]) / r), int((c[0] - x0) / r)
        if hm < 2.2 or not (0 <= i < h and 0 <= j < w): continue
        o.append((P, float(np.clip(H[i, j], 0, 400)), hm, max(hx, hm)))
    import pickle; pickle.dump(o, open(F('edifici.pkl'), 'wb')); print('edifici', len(o), 'alti piu di 40 m', sum(e[3] > 40 for e in o), 'piu di 100', sum(e[3] > 100 for e in o))
def scatole():  # ogni pianta diventa uno o piu' rettangoli girati: x y, mezze misure, giro, quota, altezza, colmo, area
    import pickle; E = pickle.load(open(F('edifici.pkl'), 'rb')); o = []
    def taglia(P, z, hm, hx, liv=0):
        Q = np.round((P - P.mean(0)) * 4).astype(np.int32); lo = Q.min(0) - 2; M = np.zeros((Q[:, 1].max() - lo[1] + 3, Q[:, 0].max() - lo[0] + 3), np.uint8); cv2.fillPoly(M, [Q - lo], 1); off = P.mean(0) + lo / 4.; parti(M, off, z, hm, hx, liv)
    def parti(M, off, z, hm, hx, liv):
        ys, xs = np.nonzero(M)
        if len(xs) < 16 * 9: return
        (cx, cy), (w, h), a = cv2.minAreaRect(np.stack([xs, ys], 1).astype(np.float32)); w += 1; h += 1; pieno = len(xs) / (w * h)
        if pieno > .80 or liv >= 3 or min(w, h) < 26: o.append((off[0] + (cx + .5) / 4, off[1] + (cy + .5) / 4, w / 8 * (pieno if pieno < .7 and w < h else 1), h / 8 * (pieno if pieno < .7 and h <= w else 1), np.radians(a), z, hm, hx, len(xs) / 16)); return
        best = None  # taglio che riempie meglio i due pezzi, lungo i due assi del rettangolo
        for t in (np.radians(a), np.radians(a + 90)):
            s = (xs - cx) * np.cos(t) + (ys - cy) * np.sin(t); L0, L1 = s.min(), s.max()
            for u in np.linspace(.15, .85, 15):
                c = L0 + (L1 - L0) * u; A = 0
                for m in (s < c, s >= c):
                    if m.sum() < 30: A = 1e18; break
                    (_, _), (w1, h1), _ = cv2.minAreaRect(np.stack([xs[m], ys[m]], 1).astype(np.float32)); A += (w1 + 1) * (h1 + 1)
                if best is None or A < best[0]: best = (A, s < c)
        for m in (best[1], ~best[1]): N = np.zeros_like(M); N[ys[m], xs[m]] = 1; parti(N, off, z, hm, hx, liv + 1)
    for P, z, hm, hx in E: taglia(P, z, hm, hx)
    B = np.array(o); np.save(F('scatole.npy'), B); print('scatole', len(B), 'da', len(E), 'lati medi', (2 * B[:, 2:4]).mean(0).round(1))

# ---------- chi si vede dall'acqua ----------
KT = .87 / 12742000.  # curvatura terrestre con rifrazione
@nb.njit(fastmath=True)
def bil(M, r, c):
    H, W = M.shape
    if r < 0 or c < 0 or r >= H - 1 or c >= W - 1: return -1e9
    i = int(r); j = int(c); f = r - i; g = c - j
    return (M[i, j] * (1 - g) + M[i, j + 1] * g) * (1 - f) + (M[i + 1, j] * (1 - g) + M[i + 1, j + 1] * g) * f
@nb.njit(fastmath=True)
def quota(Q, G, x, y):  # Q: tre griglie, G: passo, x0, y1 di ognuna. Metri sul mare, senza curvatura; -5 in acqua
    for k in range(3):
        h = bil(Q[k], (G[k, 1 + 1] - y) / G[k, 0] - .5, (x - G[k, 1]) / G[k, 0] - .5)
        if h > -1e8: return h
    return -5.
def dem(sup=False): return (np.load(F('superficie.npy' if sup else 'q_fine.npy')), np.load(F('q_medio.npy')), np.load(F('q_largo.npy')))
GG = np.array([GR[g][:3] for g in ('fine', 'medio', 'largo')])
def superficie():  # terreno piu' edifici (e boschi, se ci sono): quello che copre la vista
    H = np.load(F('q_fine.npy')); r, x0, y1, w, h = GR['fine']; S = np.maximum(H, np.load(F('q_isole.npy'))) if os.path.exists(F('q_isole.npy')) else H.copy()
    if os.path.exists(F('scatole.npy')):
        for b in np.load(F('scatole.npy')):
            P = cv2.boxPoints(((float((b[0] - x0) / r - .5), float((y1 - b[1]) / r - .5)), (float(2 * b[2] / r), float(2 * b[3] / r)), float(-np.degrees(b[4])))); lo = np.floor(P.min(0)).astype(int); hi = np.ceil(P.max(0)).astype(int) + 1
            if lo.min() < 0 or hi[0] >= w or hi[1] >= h: continue
            M = np.zeros((hi[1] - lo[1], hi[0] - lo[0]), np.uint8); cv2.fillPoly(M, [np.round((P - lo) * 16).astype(np.int32)], 1, shift=4); T = S[lo[1]:hi[1], lo[0]:hi[0]]; m = M > 0; T[m] = np.maximum(T[m], b[5] + b[6])
    if os.path.exists(F('bosco_fine.npy')): B = np.load(F('bosco_fine.npy')); S = np.maximum(S, np.where(B > 0, H + .8 * B, S))
    np.save(F('superficie.npy'), S)
def vedute(alte=(2.2,), passo=560):  # punti d'osservazione in barca, dove si naviga davvero
    H = np.load(F('q_fine.npy')); r, x0, y1, w, h = GR['fine']; do = cv2.distanceTransform((H < 0).astype(np.uint8), cv2.DIST_L2, 5) * r; a, b, c, d = L['limiti']; p = []; cx, cy = L['campo']
    for x in np.arange(a + 60, b, passo):
        for y in np.arange(c + 60, d, passo):
            if do[int((y1 - y) / r), int((x - x0) / r)] > (45 if L['pre'] == 'sf' else 160):
                for z in alte: p.append((x, y, z, np.exp(-((x - cx) / 1100) ** 2 - ((y - cy) / 1500) ** 2) + .10))
    p = np.array(p); p[:, 3] /= p[:, 3].sum(); return p
@nb.njit(parallel=True, fastmath=True)
def _visti(Q, G, S, V):  # per ogni scatola: angolo piu' grande sotto cui se ne vede la cima, distanza, peso di chi la vede
    o = np.zeros((len(S), 3), np.float32)
    for a in nb.prange(len(S)):
        x, y, hx, hy, t, z, hm, top = S[a, 0], S[a, 1], S[a, 2], S[a, 3], S[a, 4], S[a, 5], S[a, 6], S[a, 7]; c = np.cos(t); s = np.sin(t); best = 0.; bd = 1e9; pw = 0.
        for k in range(len(V)):
            vis = 0
            for u in range(5):
                a1 = (-1. if u in (0, 3) else 1.) * .92 if u < 4 else 0.; b1 = (-1. if u < 2 else 1.) * .92 if u < 4 else 0.; px = x + a1 * hx * c - b1 * hy * s; py = y + a1 * hx * s + b1 * hy * c; ex = V[k, 0] - px; ey = V[k, 1] - py; d = np.sqrt(ex * ex + ey * ey); pz = z + hm - .3; ok = True; q = 3.
                while d - q > 60:
                    gx = px + ex * q / d; gy = py + ey * q / d; g = d - q
                    if quota(Q, G, gx, gy) - KT * g * g > pz - KT * d * d + (V[k, 2] - pz + KT * d * d) * q / d + .2 and q > 2.2 * max(hx, hy) * (1. if u == 4 else .15) + 3: ok = False; break
                    q += max(2., min(10., q * .02))
                if ok: vis += 1
            if vis: d = np.sqrt((V[k, 0] - x) ** 2 + (V[k, 1] - y) ** 2); w = vis / 5 * min(hx, hy) * 2 / d; best = max(best, w); bd = min(bd, d); pw += V[k, 3]
        o[a, 0] = best; o[a, 1] = bd if best > 0 else 0; o[a, 2] = pw
    return o
def visti():
    S = np.load(F('scatole.npy')); V = np.concatenate([vedute((2.2,), 480), vedute((14.,), 1100)]); o = _visti(dem(True), GG, S, V); np.save(F('visti.npy'), o); m = o[:, 0] > 0; print('punti', len(V), 'scatole viste', m.sum(), 'di', len(S), 'oltre mezzo milliradiante', (o[:, 0] > .5e-3).sum())

# ---------- raggi: i fianchi del segmento e due ventagli, come sul Garda ----------
SX, SYS, SYN = L['seg']; LW = SYN - SYS; PERIM = 2 * LW + 2 * np.pi * 1000.; DMIN, DMAX = (150., 45000.) if L['pre'] == 'sf' else (300., 45000.)
def raggio(q):
    q = np.asarray(q, float) % PERIM; a = np.pi * 1000.; bx = np.full(q.shape, SX); by = np.zeros(q.shape); th = np.zeros(q.shape)
    k = q < LW; by[k] = SYS + q[k]; th[k] = -np.pi / 2
    k = (q >= LW) & (q < LW + a); by[k] = SYN; th[k] = -np.pi / 2 + (q[k] - LW) / 1000.
    k = (q >= LW + a) & (q < 2 * LW + a); by[k] = SYN - (q[k] - LW - a); th[k] = np.pi / 2
    k = q >= 2 * LW + a; by[k] = SYS; th[k] = np.pi / 2 + (q[k] - 2 * LW - a) / 1000.
    return bx, by, np.sin(th), np.cos(th)
@nb.njit(parallel=True, fastmath=True)
def profili(Q, S, G, bx, by, dx, dy, D, V):  # quanto dettaglio serve lungo ogni raggio: Q terreno, S terreno con case e boschi (copre la vista)
    N, M, K = len(bx), len(D), len(V); Z = np.zeros((N, M), np.float32); rho = np.zeros((N, M), np.float32); lat = np.zeros((N, M), np.float32); vis = np.zeros((N, M), np.float32)
    for q in nb.prange(N):
        for i in range(M): Z[q, i] = quota(Q, G, bx[q] + dx[q] * D[i], by[q] + dy[q] * D[i])
        for i in range(1, M - 1):
            x = bx[q] + dx[q] * D[i]; y = by[q] + dy[q] * D[i]; z = Z[q, i]
            if z < .3: continue
            s = (Z[q, i + 1] - Z[q, i - 1]) / (D[i + 1] - D[i - 1]); a = 0.; b = 0.; vv = 0.; W = np.sqrt(1 + s * s)
            for k in range(K):
                ex = V[k, 0] - x; ey = V[k, 1] - y; H = np.sqrt(ex * ex + ey * ey); ez = V[k, 2] - z + KT * H * H; R = np.sqrt(H * H + ez * ez); ok = True; t = 12.
                while t < H - 20:
                    g = H - t
                    if quota(S, G, x + ex * t / H, y + ey * t / H) - KT * g * g > z - KT * H * H + 5 + (V[k, 2] - z + KT * H * H - 5) * t / H: ok = False; break
                    t += max(6., min(t * .03, 60.))
                if ok: c = (dx[q] * ex + dy[q] * ey + s * ez) / (W * R); w = V[k, 3]; m = max(R, 260.); a += w * (1 - c * c) * W * W / (m * m); vv += w; e = (-dy[q] * ex + dx[q] * ey) / R; b += w * (1 - e * e) / (m * m)
            rho[q, i] = np.sqrt(a); lat[q, i] = np.sqrt(b); vis[q, i] = vv
    return Z, rho, lat, vis
@nb.njit(parallel=True, fastmath=True)
def _riva(Q, G, bx, by, dx, dy, d0, d1):  # prima terra larga almeno 6 m lungo il raggio
    o = np.full(len(bx), d1)
    for q in nb.prange(len(bx)):
        t = d0; run = 0.; st = 0.
        while t < d1:
            h = quota(Q, G, bx[q] + dx[q] * t, by[q] + dy[q] * t); s = 1. if t < 5000 else 8.
            if h > .2:
                if run == 0: st = t
                run += s
                if run >= 6: o[q] = st; break
            else: run = 0.
            t += s
    return o
def rive(q): return _riva(dem(), GG, *raggio(q), DMIN, DMAX)
def griglia_d():
    d = [DMIN]
    while d[-1] < DMAX: d.append(d[-1] + max(7., (d[-1] - 700) * .0042))
    return np.array(d)
NS, CW, CH, MU, MV = 8, 2048, 1024, 1024, 128  # settori, atlante per settore, maglia
def mappa(peso_isole='1'):
    Q, S = dem(), dem(True); D = griglia_d(); N = 2400; q = (np.arange(N) + .5) * PERIM / N; bx, by, dx, dy = raggio(q); t = time.time(); Z, rho, lat, vis = profili(Q, S, GG, bx, by, dx, dy, D, vedute((2.2, 6.), 700)); print('profili', Z.shape, round(time.time() - t, 1), 's')
    fan = np.abs(dx) < .999999; wid = np.where(fan[:, None], D[None] / 1000., 1.); dd = np.gradient(D); lat = lat * wid; A = rho * dd * lat; need = (A * lat).sum(1) / (A.sum(1) + 1e-9); need = np.maximum(need, .10e-3) * np.clip(A.sum(1) / np.percentile(A.sum(1), 60), .22, 1.) ** .35; need = ndi.gaussian_filter1d(need, N / PERIM * 90, mode='wrap'); C = np.concatenate([[0], np.cumsum(need)]); tot = C[-1] * PERIM / N; print('colonne a un pixel da .75 mrad:', tot / .75e-3); C /= C[-1]
    r = rho.copy(); r += .10 * ndi.maximum_filter(rho, (21, 7)); r = ndi.gaussian_filter(r, (10, 1.5), mode=('wrap', 'nearest')); dr = rive(q); r[D[None] < dr[:, None] + 2] = 0; r += 1e-9; R = np.cumsum(r * dd, 1); print('righe a un pixel da .75 mrad: mediana %.0f, 90%% %.0f, max %.0f' % tuple(np.percentile(R[:, -1] / .75e-3, [50, 90, 100]))); R /= R[:, -1:]; vv = np.linspace(0, 1, 257); Dv = np.stack([np.interp(vv, R[i], D) for i in range(N)])
    un = np.linspace(0, 1, 513); qn = np.interp(un, C, np.linspace(0, PERIM, N + 1)); G = np.zeros((513, 257)); qq = np.concatenate([[q[-1] - PERIM], q, [q[0] + PERIM]]); Dw = np.vstack([Dv[-1:], Dv, Dv[:1]])
    for j in range(257): G[:, j] = np.interp(qn, qq, Dw[:, j])
    np.savez(F('mappa.npz'), un=un, qn=qn, G=G, D=D, q=q, Z=Z, rho=rho, lat=lat, vis=vis, dr=dr)
    for k in range(NS): a = raggio(qn[k * 512 // NS:k * 512 // NS + 1]); print('settore', k, 'da', np.degrees(np.arctan2(a[2], a[3]))[0].round(1), 'gradi, y', a[1][0].round())
@nb.njit(parallel=True, fastmath=True)
def _creste(Q, G, bx, by, dx, dy, d):  # una riga di vertici cade su ogni crinale e su ogni riva: profilo del monte senza denti, isole che finiscono dove finiscono
    o = d.copy(); B = d.shape[1]
    for a in nb.prange(len(bx)):
        n = 2600; h = np.empty(n); D = np.empty(n); t = d[a, 1] + 5
        for i in range(n): D[i] = t; h[i] = quota(Q, G, bx[a] + dx[a] * t, by[a] + dy[a] * t); h[i] -= KT * t * t if h[i] > 0 else 0; t += max(2.5, (t - 900) * .0021)
        i = 8
        while i < n - 14:
            top = h[i] > 14
            for k in range(1, 8):
                if h[i - k] > h[i] or h[i + k] >= h[i]: top = False; break
            riva = (h[i] > .2) != (h[i - 1] > .2)
            if (top and h[i] - h[min(n - 1, i + 14)] > 4) or riva:
                b = 2
                while b < B - 2 and d[a, b] < D[i]: b += 1
                if b > 2 and D[i] - d[a, b - 1] < d[a, b] - D[i]: b -= 1
                lo = o[a, b - 1] + .5; hi = d[a, b + 1] - .5; x = D[i] if not riva else (D[i] if h[i] > .2 else D[i - 1])
                if lo < x < hi and o[a, b] == d[a, b]: o[a, b] = x
                if top: i += 6
            i += 1
    return o
def nodi():
    M = np.load(F('mappa.npz')); u = np.linspace(0, 1, MU + 1); q = np.interp(u, M['un'], M['qn']); dr = rive(np.where(q >= PERIM, q - PERIM, q)); G = M['G']; g = np.stack([np.interp(u, M['un'], G[:, j]) for j in range(257)], 1); g[:, 0] = np.minimum(np.interp(q, M['q'], M['dr'], period=PERIM), g[:, 1] - .5); v = np.clip((np.arange(MV + 1) - 1) / (MV - 1), 0, 1); d = np.stack([np.interp(v, np.linspace(0, 1, 257), g[i]) for i in range(MU + 1)])
    dr = np.minimum(dr, DMAX - 1500); d0 = d[:, :1]; d = d + (dr[:, None] - d0) * np.exp(-(d - d0) / np.maximum(180., .6 * np.abs(dr[:, None] - d0))); d = np.maximum.accumulate(np.maximum(d, dr[:, None] + np.maximum(0, np.arange(MV + 1) - 1)[None] * .6), 1); d[:, 0] = dr - 3; return q, _creste(dem(), GG, *raggio(np.where(q >= PERIM, q - PERIM, q)), d)

# ---------- rumori e luce ----------
@nb.njit(inline='always')
def hsh(i, j, k):
    n = (i * 374761393 + j * 668265263 + k * 1442695041) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return (n ^ (n >> 16)) / 4294967296.
@nb.njit(fastmath=True)
def vn(x, y, k):
    i = int(np.floor(x)); j = int(np.floor(y)); u = x - i; v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
    return (hsh(i, j, k) * (1 - u) + hsh(i + 1, j, k) * u) * (1 - v) + (hsh(i, j + 1, k) * (1 - u) + hsh(i + 1, j + 1, k) * u) * v
@nb.njit(fastmath=True)
def fbm(x, y, k, o):
    a = .5; r = 0.
    for i in range(o): r += a * (vn(x, y, k + i) - .5); x, y = 1.62 * x + 1.18 * y + 7.3, 1.62 * y - 1.18 * x + 3.1; a *= .5
    return r
@nb.njit(fastmath=True)
def cresta(x, y, z, k): return .5 - abs(2 * vn(x + .8 * z, y - .6 * z, k) - 1) ** .8
@nb.njit(fastmath=True)
def sm(x): x = min(1., max(0., x)); return x * x * (3 - 2 * x)
_a, _e = (L['sole'][0] - L['giro']) * D2, L['sole'][1] * D2; SOLE = np.array([np.sin(_a) * np.cos(_e), np.cos(_a) * np.cos(_e), np.sin(_e)])  # est, nord, alto: di gioco
# radianze: le stesse di js/paesaggi/luce.js (sole, su, lato, giu)
LUCI = {'sf': ((1.36, 1.21, .98), (.31, .42, .57), (.265, .32, .385), (.12, .155, .155)), 'nz': ((1.38, 1.18, .91), (.30, .41, .57), (.26, .315, .38), (.13, .165, .18))}[L['pre']]
RS, RU, RL, RG = (np.array(v) for v in LUCI)
@nb.njit(parallel=True, fastmath=True)
def _ombra(Q, G, x0, y1, r, W, H, S, smax, passo):  # quota sotto la quale si e' in ombra
    o = np.empty((H, W), np.float32); c = np.sqrt(S[0] ** 2 + S[1] ** 2); k = S[2] / c; a = S[0] / c; b = S[1] / c
    for i in nb.prange(H):
        for j in range(W):
            x = x0 + r * (j + .5); y = y1 - r * (i + .5); m = -1e3; s = passo
            while s < smax: m = max(m, quota(Q, G, x + a * s, y + b * s) - k * s); s += max(passo * .5, s * .025)
            o[i, j] = m
    return o
@nb.njit(parallel=True, fastmath=True)
def _cielo(Q, G, x0, y1, r, W, H, smax):  # quanta parte di cielo si vede, 0..1 (12 direzioni)
    o = np.empty((H, W), np.float32)
    for i in nb.prange(H):
        for j in range(W):
            x = x0 + r * (j + .5); y = y1 - r * (i + .5); z = quota(Q, G, x, y) + 1.5; v = 0.
            for k in range(12):
                a = 2 * np.pi * k / 12; sa = np.sin(a); ca = np.cos(a); m = 0.; s = r * .8
                while s < smax: m = max(m, (quota(Q, G, x + sa * s, y + ca * s) - z) / s); s *= 1.2
                v += 1 - m / np.sqrt(1 + m * m)
            o[i, j] = v / 12
    return o
OM = {'o4': (4., -5200., 5600., 2600, 2800), 'o20': (20., -16000., 16000., 1600, 1600), 'o80': (80., -46000., 46000., 1150, 1150)}
def luce():
    S = dem(True)
    for n, (r, x0, y1, W, H) in OM.items(): np.save(F('ombra_' + n + '.npy'), _ombra(S, GG, x0, y1, r, W, H, SOLE, 2500. if r < 5 else 9000., r)); np.save(F('cielo_' + n + '.npy'), _cielo(S, GG, x0, y1, r, W, H, 900. if r < 5 else 6000.)); print(n)

# ---------- alberi: una chioma per cella di sei metri dove la foto dice bosco ----------
BC, BX, BY, BW, BH = 6., -9000., 9000., 3000, 3000
def zone_bosco():  # altezza degli alberi per zona (metri, minimo e quanto in piu'), da lat e lon
    j, i = np.meshgrid(np.arange(BW), np.arange(BH)); la, lo = mondo(BX + BC * (j + .5), BY - BC * (i + .5)); a = np.full(la.shape, 5., np.float32); b = np.full(la.shape, 4., np.float32)
    if L['pre'] == 'sf':
        for la0, la1, lo0, lo1, h, d in ((37.786, 37.8125, -122.487, -122.4468, 13, 13), (37.8030, 37.8078, -122.4335, -122.4243, 10, 6), (37.85, 37.875, -122.447, -122.415, 6, 6), (37.82, 37.90, -122.60, -122.4705, 1.3, 1.6), (37.7955, 37.8035, -122.4490, -122.4468, 11, 8), (37.8015, 37.8038, -122.4497, -122.4468, 12, 8)): m = (la > la0) & (la < la1) & (lo > lo0) & (lo < lo1); a[m] = h; b[m] = d
    else:
        a[:] = 6.; b[:] = 5.
        for la0, la1, lo0, lo1, h, d in ((39.6055, 39.70, -9.10, -9.055, 5, 5), (39.56, 39.593, -9.09, -9.06, 6, 5)): m = (la > la0) & (la < la1) & (lo > lo0) & (lo < lo1); a[m] = h; b[m] = d
    return a, b
@nb.njit(parallel=True, fastmath=True)
def _bosco(C1, G1, C4, G4, V1, V4, Q, G, S, A, B, lin, marin):
    o = np.zeros((BH, BW, 4), np.uint8)
    for i in nb.prange(BH):
        for j in range(BW):
            x = BX + BC * (j + .15 + .7 * hsh(i, j, 1)); y = BY - BC * (i + .15 + .7 * hsh(i, j, 2)); r = int((G1[2] - y) / G1[0]); c = int((x - G1[1]) / G1[0]); R = Gr = Bl = 0.; n = 0
            if 1 < r < C1.shape[0] - 2 and 1 < c < C1.shape[1] - 2 and C1[r, c, 1] > 0:
                for u in range(-1, 2):
                    for v in range(-1, 2): R += lin[C1[r + u, c + v, 0]]; Gr += lin[C1[r + u, c + v, 1]]; Bl += lin[C1[r + u, c + v, 2]]; n += 1
                mosso = V1[r // 4, c // 4] / 255.
            else:
                r = int((G4[2] - y) / G4[0]); c = int((x - G4[1]) / G4[0])
                if r < 0 or c < 0 or r >= C4.shape[0] or c >= C4.shape[1] or C4[r, c, 1] == 0: continue
                R = lin[C4[r, c, 0]]; Gr = lin[C4[r, c, 1]]; Bl = lin[C4[r, c, 2]]; n = 1; mosso = V4[r, c] / 255.
            R /= n; Gr /= n; Bl /= n; z = quota(Q, G, x, y)
            if z < 1.: continue
            if quota(S, G, x, y) - z > 2.2: continue
            Y = .25 * R + .65 * Gr + .1 * Bl; ge = (2 * Gr - R - Bl) / (R + Gr + Bl + 1e-4); f = sm((ge - .015) / .09) * sm((.112 - Y) / .05) * sm((mosso - .10) / .13)
            if Y < .030: f = max(f, .9 * sm((ge + .03) / .07))
            if Bl > Gr * .97 or Bl > R * 1.45: continue  # acqua ferma, non chiome
            if f < .16 + .30 * hsh(i, j, 3): continue
            h0 = A[i, j]; H = h0 + B[i, j] * hsh(i, j, 4)
            if marin and h0 < 2: H = H * (.6 + .8 * f) if Y > .034 or ge < .16 else 5.5 + 6 * hsh(i, j, 4)
            H *= .55 + .45 * min(1., f * 1.2); k = 1.30; o[i, j, 0] = int(min(250., max(8., H * 10))); o[i, j, 1] = int(255 * np.sqrt(min(.25, max(.004, R * k)) / .25)); o[i, j, 2] = int(255 * np.sqrt(min(.25, max(.006, Gr * k)) / .25)); o[i, j, 3] = int(255 * np.sqrt(min(.25, max(.003, Bl * k)) / .25))
    return o
def mosso(C, k, d=1):  # quanto cambia la luce da un punto all'altro: un prato e' liscio, un bosco no
    Y = LIN[C] @ np.array([.25, .65, .10], np.float32); m = cv2.blur(Y, (k, k)); q = cv2.blur(Y * Y, (k, k)); v = np.sqrt(np.maximum(q - m * m, 0)) / (m + .004); return np.clip(v[::d, ::d] * 255, 0, 255).astype(np.uint8)
def bosco():
    A, B = zone_bosco(); C1, C4 = np.load(F('c1_grezzo.npy'), mmap_mode='r'), np.load(F('c4_grezzo.npy')); os.path.exists(F('bosco_fine.npy')) and os.remove(F('bosco_fine.npy')); superficie(); superficie_senza = dem(True); o = _bosco(np.asarray(C1), np.array(CO['c1'][:3]), C4, np.array(CO['c4'][:3]), mosso(np.asarray(C1), 9, 4), mosso(C4, 5), dem(), GG, superficie_senza, A, B, LIN, L['pre'] == 'sf'); np.save(F('chiome.npy'), o); h = o[..., 0] / 10.; print('chiome', (h > 0).sum(), 'alte', np.percentile(h[h > 0], [5, 50, 95]))
    r, x0, y1, w, hh = GR['fine']; X, Y = xy('fine'); q = cv2.remap(h.astype(np.float32), ((X - BX) / BC - .5).astype(np.float32), ((BY - Y) / BC - .5).astype(np.float32), cv2.INTER_NEAREST); np.save(F('bosco_fine.npy'), q.astype(np.float32)); superficie()

# ---------- maglia ----------
@nb.njit(fastmath=True)
def chioma(Ch, Q, G, x, y, z):  # (distanza libera in verticale, i, j, quota al piede): <0 dentro una chioma, un uovo appoggiato al pendio
    u = (x - BX) / BC; v = (BY - y) / BC; j0 = int(u); i0 = int(v); c = 1e3; bi = bj = -1; bz = 0.; bt = -1e9
    if u < 2 or v < 2 or j0 > BW - 3 or i0 > BH - 3: return 1e3, -1, -1, 0.
    for i in range(i0 - 1, i0 + 2):
        for j in range(j0 - 1, j0 + 2):
            H = Ch[i, j, 0]
            if H == 0: continue
            H = H * .1; r = min(1.02, .26 + .062 * H) * (.86 + .30 * hsh(i, j, 5)); cx = j + .15 + .7 * hsh(i, j, 1); cy = i + .15 + .7 * hsh(i, j, 2); dx = u - cx; dy = v - cy; q = (dx * dx + dy * dy) / (r * r)
            if q >= 1: continue
            zc = quota(Q, G, BX + BC * cx, BY - BC * cy); t = np.sqrt(1 - q); top = zc + H * (.34 + .66 * t); bot = zc + H * (.34 - .38 * t)
            if z <= top and z >= bot:
                if top > bt: bt = top; c = -1.; bi = i; bj = j; bz = zc
            elif c > 0: c = min(c, z - top if z > top else bot - z)
    return c, bi, bj, bz
@nb.njit(parallel=True, fastmath=True)
def _cima(Q, G, B, X, Y):  # quota da disegnare: terreno piu' quasi tutta la chioma
    o = np.empty(X.shape, np.float32)
    for a in nb.prange(X.shape[0]):
        t = np.empty(9)
        for b in range(X.shape[1]):
            g = quota(Q, G, X[a, b], Y[a, b]); k = 0; e = 7.
            for i in range(-1, 2):
                for j in range(-1, 2): q = bil(B, (BY - Y[a, b] - j * e) / BC - .5, (X[a, b] + i * e - BX) / BC - .5); t[k] = q if q > -1e8 else 0; k += 1
            t.sort(); o[a, b] = g + (.5 * t[6] + .5 * t[4]) * .80 if g > .3 else g
    return o
@nb.njit(parallel=True, fastmath=True)
def _sguardi(Q, S, G, x, y, z, V):  # direzione media da cui ogni vertice e' davvero visto navigando
    A, B = x.shape; o = np.zeros((A, B, 4), np.float32)
    for a in nb.prange(A):
        for b in range(B):
            px = x[a, b]; py = y[a, b]; pz = z[a, b]; e = 12.; gx = (quota(Q, G, px + e, py) - quota(Q, G, px - e, py)) / (2 * e); gy = (quota(Q, G, px, py + e) - quota(Q, G, px, py - e)) / (2 * e); n = 1 / np.sqrt(1 + gx * gx + gy * gy); nx = -gx * n; ny = -gy * n; nz = n; sx = sy = sz = sw = 0.
            for k in range(len(V)):
                ex = V[k, 0] - px; ey = V[k, 1] - py; ez = V[k, 2] - pz; H = np.sqrt(ex * ex + ey * ey); R = np.sqrt(H * H + ez * ez); c = (ex * nx + ey * ny + ez * nz) / R
                if c <= .01: continue
                t = 16.; ok = True
                while t < H - 20:
                    g = H - t
                    if quota(S, G, px + ex * t / H, py + ey * t / H) - KT * g * g > pz + 5 + (ez - 5) * t / H: ok = False; break
                    t += max(8., min(t * .05, 90.))
                if ok: w = V[k, 3] * c / max(R, 300.) ** 2 * 1e6; sx -= w * ex / R; sy -= w * ey / R; sz -= w * ez / R; sw += w
            o[a, b, 0] = sx; o[a, b, 1] = sy; o[a, b, 2] = sz; o[a, b, 3] = sw
    return o
def maglia():
    q, d = nodi(); bx, by, dx, dy = raggio(np.where(q >= PERIM, q - PERIM, q)); x = bx[:, None] + dx[:, None] * d; y = by[:, None] + dy[:, None] * d; Q = dem(); Ch = np.load(F('chiome_b.npy') if os.path.exists(F('chiome_b.npy')) else F('chiome.npy')); g = np.array([[quota(Q, GG, a, b) for a, b in zip(r, t)] for r, t in zip(x, y)], np.float32); z = _cima(Q, GG, cv2.blur(Ch[..., 0].astype(np.float32) / 10., (2, 2)), x, y); z = g + ndi.gaussian_filter(z - g, (1.1, .5), mode=('wrap', 'nearest')) * (g > .3)
    curva = (KT * ((x - SX) ** 2 + (y - np.clip(y, SYS, SYN)) ** 2)).astype(np.float32); z = np.where(z < .25, -1.6, z - curva); z[:, 0] = -1.6; z[:, 1] = np.minimum(z[:, 1], .9)
    v = _sguardi(Q, dem(True), GG, x, y, (z + curva).astype(np.float64), vedute((2.2, 6.), 700)); o = np.stack([ndi.gaussian_filter(v[..., k].astype(np.float64), (2.5, 1.6), mode=('wrap', 'nearest')) for k in range(4)], -1); D = np.maximum(d, 1); base = np.stack([np.broadcast_to(dx[:, None], d.shape), np.broadcast_to(dy[:, None], d.shape), (z - 2.5) / D], -1); base /= np.linalg.norm(base, axis=2, keepdims=True); w = o[..., 3:]; k = np.percentile(w[w > 1e-6], 12); v = o[..., :3] + base * k * .35; v /= np.linalg.norm(v, axis=2, keepdims=True)
    np.savez(F('maglia.npz'), q=q, d=d, x=x, y=y, z=z, curva=curva, v=v.astype(np.float32)); print('maglia', x.shape, 'max', z.max(), 'in acqua %.2f' % (z < -1).mean())

# ---------- cottura ----------
@nb.njit(fastmath=True)
def suolo(Q, G, x, y, fine, rug):  # terreno, con la roccia rotta dove e' ripido
    h = quota(Q, G, x, y)
    if h < .4 or rug <= 0: return h
    m1 = (quota(Q, G, x + 6, y) - quota(Q, G, x - 6, y)) / 12; m2 = (quota(Q, G, x, y + 6) - quota(Q, G, x, y - 6)) / 12; a = sm((np.sqrt(m1 * m1 + m2 * m2) - .62) / .6) * rug * fine * min(1., h / 9.)
    if a < .02: return h
    return h + a * (7. * fbm(x / 31., y / 31., 50, 4) + 1.9 * cresta(x / 8.5, y / 8.5, h / 11., 65) + 1.0 * cresta(x / 3.1, y / 3.1, h / 4.1, 66))
@nb.njit(fastmath=True)
def foto(C1, G1, C4, G4, C20, G20, lin, x, y, lev):  # albedo dalla foto alla risoluzione giusta
    for A, G, mx in ((C1, G1, 2.6), (C4, G4, 14.), (C20, G20, 1e9)):
        if lev > mx: continue
        u = (x - G[1]) / G[0] - .5; v = (G[2] - y) / G[0] - .5; j = int(u); i = int(v)
        if i < 1 or j < 1 or i >= A.shape[0] - 2 or j >= A.shape[1] - 2: continue
        if A[i, j, 1] == 0 or A[i + 1, j + 1, 1] == 0: continue
        u -= j; v -= i; o0 = o1 = o2 = 0.
        for a in range(2):
            for b in range(2): w = (v if a else 1 - v) * (u if b else 1 - u); q = A[i + a, j + b]; o0 += w * lin[q[0]]; o1 += w * lin[q[1]]; o2 += w * lin[q[2]]
        return max(.004, o0), max(.005, o1), max(.003, o2)
    return .11, .105, .075
@nb.njit(fastmath=True)
def mappa3(M4, M20, M80, G, x, y):
    for A, k in ((M4, 0), (M20, 1), (M80, 2)):
        h = bil(A, (G[k, 2] - y) / G[k, 0] - .5, (x - G[k, 1]) / G[k, 0] - .5)
        if h > -1e8: return h
    return -1e9
@nb.njit(parallel=True, fastmath=True)
def _cuoci(out, i0, Q, SU, G, Ch, C1, G1, C4, G4, C20, G20, O4, O20, O80, Z4, Z20, Z80, GO, lin, mx, my, mz, mc, mv, W, H, spp, S, rug, tinta):
    nw = out.shape[1]; MS = mx.shape[0] - 1; NV = mx.shape[1] - 1; sg = np.sqrt(S[0] ** 2 + S[1] ** 2)
    for ii in nb.prange(nw):
        i = i0 + ii
        for j in range(H):
            a0 = a1 = a2 = 0.
            for s in range(spp):
                fu = (i + ((s & 1) + hsh(i, j, 90 + s)) * .5) / W * MS; fv = (j + ((s >> 1) + hsh(i, j, 95 + s)) * (.5 if spp > 2 else 1.)) / H * NV; a = min(MS - 1, int(fu)); b = min(NV - 1, int(fv)); fu -= a; fv -= b
                if fu > fv: k0 = 1 - fu; k1 = fu - fv; k2 = fv; p1 = a + 1; p2 = b
                else: k0 = 1 - fv; k1 = fv - fu; k2 = fu; p1 = a; p2 = b + 1
                x = k0 * mx[a, b] + k1 * mx[p1, p2] + k2 * mx[a + 1, b + 1]; y = k0 * my[a, b] + k1 * my[p1, p2] + k2 * my[a + 1, b + 1]; z = k0 * mz[a, b] + k1 * mz[p1, p2] + k2 * mz[a + 1, b + 1] + mc[a, b]
                lat = np.hypot(mx[a + 1, b] - mx[a, b], my[a + 1, b] - my[a, b]) / (W / MS); rad = np.hypot(mx[a, b + 1] - mx[a, b], my[a, b + 1] - my[a, b]) / (H / NV)
                ux = k0 * mv[a, b, 0] + k1 * mv[p1, p2, 0] + k2 * mv[a + 1, b + 1, 0]; uy = k0 * mv[a, b, 1] + k1 * mv[p1, p2, 1] + k2 * mv[a + 1, b + 1, 1]; uz = k0 * mv[a, b, 2] + k1 * mv[p1, p2, 2] + k2 * mv[a + 1, b + 1, 2]
                m1 = (quota(Q, G, x + 9, y) - quota(Q, G, x - 9, y)) / 18; m2 = (quota(Q, G, x, y + 9) - quota(Q, G, x, y - 9)) / 18; w = 1 / np.sqrt(1 + m1 * m1 + m2 * m2); c = -(ux * -m1 + uy * -m2 + uz) * w
                if c < .30: ux += m1 * w * (.30 - c); uy += m2 * w * (.30 - c); uz -= w * (.30 - c)
                w = 1 / np.sqrt(ux * ux + uy * uy + uz * uz); ux *= w; uy *= w; uz *= w; fp = max(lat, .35); fine = 1 - .75 * sm((lat - 3) / 9); alberi = lat < 7
                # indietro finche' lo sguardo e' sopra le chiome, poi avanti fino al primo ostacolo
                t = 0.; ts = 0.; best = -1e9
                while t > -80:
                    c = z + uz * t - quota(Q, G, x + ux * t, y + uy * t)
                    if c > best: best = c; ts = t
                    if c > 16 or c < best - 9: break
                    t -= 3.
                t = ts; pt = t; hit = 0; g = 0.; top = 0.; ci = cj = -1; cq = 0.
                while t < 260:
                    px = x + ux * t; py = y + uy * t; pz = z + uz * t; g = suolo(Q, G, px, py, fine, rug); top, ci, cj, cq = chioma(Ch, Q, G, px, py, pz) if alberi and pz - g < 30 else (1e3, -1, -1, 0.); c = min(pz - g, top)
                    if c <= 0: hit = 1; break
                    pt = t; t += max(.30 + .12 * fp, min(3. + .5 * fp, c * .55))
                if hit:
                    for _ in range(4):
                        m = .5 * (pt + t); px = x + ux * m; py = y + uy * m; pz = z + uz * m; g2 = suolo(Q, G, px, py, fine, rug); t2, i2, j2, q2 = chioma(Ch, Q, G, px, py, pz) if alberi else (1e3, -1, -1, 0.)
                        if pz <= g2 or t2 <= 0: t = m; g = g2; top = t2; ci = i2; cj = j2; cq = q2
                        else: pt = m
                else: t = 0.; g = suolo(Q, G, x, y, fine, rug); top = 1e3
                px = x + ux * t; py = y + uy * t; pz = z + uz * t; trans = 0.; foglia = top <= 0
                if foglia:
                    Hc = Ch[ci, cj, 0] * .1; r = min(1.02, .26 + .062 * Hc) * (.86 + .30 * hsh(ci, cj, 5)) * BC; gx = px - (BX + BC * (cj + .15 + .7 * hsh(ci, cj, 1))); gy = py - (BY - BC * (ci + .15 + .7 * hsh(ci, cj, 2))); c = pz - cq - .34 * Hc; vr = (.66 if c > 0 else .38) * Hc; nx = gx / (r * r); ny = gy / (r * r); nz = c / (vr * vr); w = 1 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-9); nx *= w; ny *= w; nz *= w
                    q = .95 * (1 - .6 * sm((lat - 1.5) / 4)); vx = px + .7 * pz; vy = py - .6 * pz; nx += q * (vn(vx / 1.7, vy / 1.7, 11) - .5) + .7 * q * (vn(vx / .8, vy / .8, 14) - .5); ny += q * (vn(vx / 1.7, vy / 1.7, 12) - .5) + .7 * q * (vn(vx / .8, vy / .8, 15) - .5); nz += .6 * q * (vn(vx / 1.7, vy / 1.7, 13) - .4)
                    f = (.74 + .52 * hsh(ci, cj, 7)) * (.80 + .40 * vn(vx / 1.2, vy / 1.2, 16)); c0 = (Ch[ci, cj, 1] / 255.) ** 2 * .25; c1 = (Ch[ci, cj, 2] / 255.) ** 2 * .25; c2 = (Ch[ci, cj, 3] / 255.) ** 2 * .25; hu = (hsh(ci, cj, 8) - .45) * .22; f *= 1.05 * (.82 + .36 * vn(px / 95., py / 95., 17)) * (.86 + .28 * vn(px / 31., py / 31., 18)); al0 = c0 * f * (1 + hu); al1 = c1 * f; al2 = c2 * f * (1 - .5 * abs(hu)); p = max(0., min(1., (pz - cq) / Hc + .06)); ao = .26 + .74 * p ** .8; trans = min(1., (gx * gx + gy * gy) / (r * r))
                else:
                    ep = max(.6, min(12., lat * .7)); gx = (suolo(Q, G, px + ep, py, fine, rug) - suolo(Q, G, px - ep, py, fine, rug)) / (2 * ep); gy = (suolo(Q, G, px, py + ep, fine, rug) - suolo(Q, G, px, py - ep, fine, rug)) / (2 * ep); w = 1 / np.sqrt(1 + gx * gx + gy * gy); nx = -gx * w; ny = -gy * w; nz = w; al0, al1, al2 = foto(C1, G1, C4, G4, C20, G20, lin, px, py, max(lat, min(rad, 4.))); ao = 1.
                    slm = np.sqrt(m1 * m1 + m2 * m2); rip = sm((slm - .62) / .5) * rug
                    if rip > .02:  # la foto dall'alto si stira sulle pareti: colore medio li' attorno, spaccature e strati a parte
                        c0 = c1 = c2 = 0.; W0 = 0.
                        for h1 in range(7):
                            h2 = 6.283 * h1 / 6 + .5; h3 = 0. if h1 == 6 else 7.; q0, q1, q2 = foto(C1, G1, C4, G4, C20, G20, lin, px + h3 * np.cos(h2), py + h3 * np.sin(h2), 3.); w = (.25 * q0 + .65 * q1 + .1 * q2 + .004) ** 1.5; c0 += w * q0; c1 += w * q1; c2 += w * q2; W0 += w
                        c0 /= W0; c1 /= W0; c2 /= W0; Y = .25 * c0 + .65 * c1 + .1 * c2; verde = sm(((2 * c1 - c0 - c2) / (c0 + c1 + c2) - .14) / .14); m = .55 * (1 - verde); c0 = c0 * (1 - m) + tinta[0] * m; c1 = c1 * (1 - m) + tinta[1] * m; c2 = c2 * (1 - m) + tinta[2] * m
                        st = pz + tinta[3] * px + tinta[4] * py + 12 * fbm(px / 150., py / 150., 40, 2); vv = fbm(px / 5., py / 5., 70, 3); det = (1 + tinta[5] * (vn(st / 1.6 + 2 * vv, 3.3, 77) - .5) + .8 * fbm(px / 1.8 + pz / 2.3, py / 1.8 - pz / 2.9, 78, 3)) * (1 - .5 * sm(1 - abs(fbm(px / 7. + pz / 30., py / 7., 84, 3)) / .02)) * (1 - tinta[6] * sm(1 - abs(vn(st / 6.5 + .8 * vv, 1.7, 85) - .5) / .05)); al0 = al0 * (1 - rip) + rip * c0 * det; al1 = al1 * (1 - rip) + rip * c1 * det; al2 = al2 * (1 - rip) + rip * c2 * det
                        av = .25 * (suolo(Q, G, px + 4, py, fine, rug) + suolo(Q, G, px - 4, py, fine, rug) + suolo(Q, G, px, py + 4, fine, rug) + suolo(Q, G, px, py - 4, fine, rug)); ao = max(.25, min(1.2, .85 + .24 * (g - av)))
                    if quota(SU, G, px, py) - quota(Q, G, px, py) > 2.2: al0 = .09; al1 = .088; al2 = .084; ao = .5  # sotto le case non serve il colore dei tetti
                    if pz < 1.7: k = sm((1.7 - pz) / 1.2); al0 *= 1 - .55 * k; al1 *= 1 - .50 * k; al2 *= 1 - .52 * k  # la fascia bagnata dalla marea
                w = 1 / np.sqrt(nx * nx + ny * ny + nz * nz); nx *= w; ny *= w; nz *= w; d = nx * S[0] + ny * S[1] + nz * S[2]
                zs = mappa3(O4, O20, O80, GO, px, py); sh = sm((pz - zs + 1.5) / 4.); ts = 1.2 + fp
                if sh > .01 and d > -.4:
                    for _ in range(9):
                        qx = px + S[0] * ts; qy = py + S[1] * ts; qz = pz + S[2] * ts; g2 = suolo(Q, G, qx, qy, fine, rug) if ts < 26 else quota(Q, G, qx, qy)
                        if alberi and qz - g2 < 28 and chioma(Ch, Q, G, qx, qy, qz)[0] < 0: sh *= .30 if ts > 3 else .62
                        sh = min(sh, sm((qz - g2) / (.08 * ts + .3) + .6))
                        if sh < .01: break
                        ts *= 1.52
                if foglia: Lu = max(0., (d + .22) / 1.22) ** 1.25 * sh; Tr = trans * max(0., -d + .25) * sh * .36
                else: Lu = max(0., d) * sh; Tr = 0.
                sky = max(.15, min(1., mappa3(Z4, Z20, Z80, GO, px, py))) * ao; u = nz
                if u > 0: r0 = RL[0] + (RU[0] - RL[0]) * u; r1 = RL[1] + (RU[1] - RL[1]) * u; r2 = RL[2] + (RU[2] - RL[2]) * u
                else: r0 = RL[0] - (RG[0] - RL[0]) * u; r1 = RL[1] - (RG[1] - RL[1]) * u; r2 = RL[2] - (RG[2] - RL[2]) * u
                a0 += al0 * (RS[0] * (Lu + Tr * 1.5) + r0 * sky); a1 += al1 * (RS[1] * (Lu + Tr * 1.7) + r1 * sky); a2 += al2 * (RS[2] * (Lu + Tr * .7) + r2 * sky)
            out[j, ii, 0] = a0 / spp; out[j, ii, 1] = a1 / spp; out[j, ii, 2] = a2 / spp
SCALA_LUCE = .70  # radianza che vale 1 nell'atlante (js: D.luce)
def codifica(c): return srgb8(np.clip(c / SCALA_LUCE, 0, 1))
ROCCIA = {'sf': (1., np.array([.150, .108, .078, .25, -.15, .45, .20])), 'nz': (1., np.array([.300, .235, .160, .03, .02, .95, .45]))}[L['pre']]  # quanto e' rotta; tinta, pendenza degli strati, quanto si vedono
def dati():
    O = lambda n: np.load(F(n + '.npy')); return [dem(), dem(True), GG, O('chiome_b' if os.path.exists(F('chiome_b.npy')) else 'chiome'), O('c1_grezzo'), np.array(CO['c1'][:3]), O('c4_grezzo'), np.array(CO['c4'][:3]), O('c20_grezzo'), np.array(CO['c20'][:3]), O('ombra_o4'), O('ombra_o20'), O('ombra_o80'), O('cielo_o4'), O('cielo_o20'), O('cielo_o80'), np.array([OM[k][:3] for k in ('o4', 'o20', 'o80')]), LIN]
def cuoci(settori='01234567', spp='4', scala='1'):
    from PIL import Image
    M = np.load(F('maglia.npz')); K = dati(); f = int(scala); W, H = CW // f, CH // f; n = MU // NS
    for k in map(int, settori):
        t = time.time(); T = slice(k * n, k * n + n + 1); o = np.zeros((H, W, 3), np.float32); _cuoci(o, 0, *K, M['x'][T], M['y'][T], M['z'][T].astype(np.float64), M['curva'][T].astype(np.float64), M['v'][T].astype(np.float64), W, H, int(spp), SOLE, *ROCCIA); Image.fromarray(codifica(o)).save(F('atl%d%s.png' % (k, '' if f == 1 else '_p'))); print('settore', k, W, H, round(time.time() - t, 1), 's; media', o.mean((0, 1)).round(3), 'p99', np.percentile(o, 99).round(2), flush=True)

# ---------- file per il gioco ----------
DA, DB, ZA, ZB = DMIN * .9, np.log(50000. / (DMIN * .9)) / 65535, 200., .06  # codici a 16 bit: distanza logaritmica, quota
def b16(a): import base64; return base64.b64encode(np.round(a).astype(np.int64).astype(np.uint16).tobytes()).decode()
def scarti(a): import base64; return base64.b64encode(np.diff(a.astype(np.int64), axis=0, prepend=0).astype(np.uint16).tobytes()).decode()
XA, YA, KP = 9000., 9000., 3.6  # posti in un ventesimo... di metro: da -9000 a +9200, passo 28 cm
def gradoni(S, V, T):  # hm e' l'altezza mediana del tetto, top quella del punto piu' alto: sopra ci va un secondo corpo, o la casetta degli ascensori
    A, B, C = [S], [V], [T]; R = np.random.default_rng(5)
    for s, v, t in zip(S, V, T):
        hm, top = s[6], s[7]; d = top - hm; k = int(t[0]) // 8
        if d < 2.6 or hm < 9 or int(t[0]) % 8 or v[0] < .8e-3 or k in (1, 5) or min(s[2], s[3]) < 4: continue
        grande = d > 9; f = .80 if d > 24 else .66 if grande else .40; b = s.copy(); c, w = np.cos(s[4]), np.sin(s[4]); u, z = ((R.random(2) - .5) * 2 * (1 - f) * .7) * s[2:4]; b[0] += u * c - z * w; b[1] += u * w + z * c; b[2] *= f; b[3] *= f; b[6] = top if grande else min(top, hm + 5); q = t.copy(); q[0] = t[0] if grande else 8 * 8; q[2:5] = t[2:5] if grande else t[2:5] * .9; A.append(b[None]); B.append(v[None]); C.append(q[None])
    print('gradoni', len(A) - 1); return np.vstack(A), np.vstack(B), np.vstack(C)
def scrivi(scala='1', qual='62', qualc='78'):
    from PIL import Image
    M = np.load(F('maglia.npz')); q, d, z = M['q'], M['d'], M['z']; f = int(scala); cd = np.round(np.log(np.maximum(d, DA + .01) / DA) / DB).astype(np.int64); cz = np.round((z + ZA) / ZB).astype(np.int64)
    dl = np.minimum(d[:-1, 1], 9000.); bx, by, dx, dy = raggio(q[:-1]); riva = [[round(float(v)) for v in p[0]] for p in cv2.approxPolyDP(np.stack([bx + dx * dl, by + dy * dl], 1).astype(np.float32)[:, None], 7., True)]
    J = dict(luogo=ID, seg=[SX, SYS, SYN], nu=MU, nv=MV, ns=NS, cw=CW, ch=CH, da=DA, db=DB, za=ZA, zb=ZB, luce=SCALA_LUCE, q=[round(float(v), 2) for v in q], d=scarti(cd), z=scarti(cz), riva=riva, case='', alberi='', pos=[XA, YA, KP])
    if os.path.exists(F('scatole.npy')):
        S, V = np.load(F('scatole.npy')), np.load(F('visti.npy')); m = V[:, 0] > .35e-3; S, V, T = S[m], V[m], np.load(F('scatole_tipo.npy'))[m]; o = np.argsort(-V[:, 0]); S, V, T = S[o], V[o], T[o]; S, V, T = gradoni(S, V, T); kc = KT * ((S[:, 0] - SX) ** 2 + (S[:, 1] - np.clip(S[:, 1], SYS, SYN)) ** 2)
        J['edifici'] = b16(np.c_[(S[:, 0] + XA) * KP, (S[:, 1] + YA) * KP, (S[:, 5] - kc + 30) * 50, S[:, 6] * 100, S[:, 2] * 100, S[:, 3] * 100, np.mod(S[:, 4], np.pi) * 1e4, T[:, 0] * 256 + T[:, 1], T[:, 2] * 256 + T[:, 3], T[:, 4] * 256 + T[:, 5]]); J['colonne'] = 10; print('edifici', len(S), 'dei quali oltre 1.2 mrad', (V[:, 0] > 1.2e-3).sum())
    for n, k in (('alberi.npy', 'alberi'), ('barche.npy', 'barche')):
        if not os.path.exists(F(n)): continue
        A = np.load(F(n))
        if k == 'barche': J[k] = [[round(float(v), 1) for v in r[:3]] + [round(float(r[3]) % 6.283, 2)] for r in A]; continue
        kc = KT * ((A[:, 0] - SX) ** 2 + (A[:, 1] - np.clip(A[:, 1], SYS, SYN)) ** 2); col = np.round(np.sqrt(np.clip(A[:, 5:8], 0, .25) / .25) * 255); J[k] = b16(np.c_[(A[:, 0] + XA) * KP, (A[:, 1] + YA) * KP, (A[:, 2] - kc + 100) * 10, A[:, 3] * 100, np.floor(A[:, 4] * 255.9) * 256 + col[:, 0], col[:, 1] * 256 + col[:, 2], A[:, 8] * 256 + np.round(A[:, 9] * 255)])
    if os.path.exists(F('isole.json')): J['isole'] = json.load(open(F('isole.json')))
    json.dump(J, open(os.path.join(OUT, 'terra.json'), 'w'), separators=(',', ':')); tot = os.path.getsize(os.path.join(OUT, 'terra.json')); print('terra.json', tot)
    for k in range(NS):
        im = Image.open(F('atl%d%s.png' % (k, '' if f == 1 else '_p'))); im = im if f == 1 else im.resize((CW, CH), Image.BICUBIC); a = np.asarray(im).astype(np.float32); Y = a @ np.array([.299, .587, .114], np.float32); o = os.path.join(OUT, 'terra%d.webp' % k); Image.fromarray(np.clip(Y + .5, 0, 255).astype(np.uint8)).convert('RGB').save(o, quality=int(qual), method=6); oc = os.path.join(OUT, 'terra%dc.webp' % k); im.resize((im.width // 2, im.height // 2), Image.BOX).save(oc, quality=int(qualc), method=6); tot += os.path.getsize(o) + os.path.getsize(oc); print(os.path.basename(o), os.path.getsize(o), os.path.getsize(oc))
    print('totale', tot)

# ---------- che edificio e': tipo di facciata, colori ----------
def pr_arte(x, y): return L['pre'] == 'sf' and 70 < np.hypot(x - 1503, y + 385) < 165 and y < -455 and x < 1625  # il capannone ad arco dietro il Palace of Fine Arts
def tipi():  # per scatola: tipo, seme, parete r g b (radice), tetto grigio
    S = np.load(F('scatole.npy')); C = np.load(F('c1_grezzo.npy'), mmap_mode='r'); C4 = np.load(F('c4_grezzo.npy')); r1, X1, Y1, W1, H1 = CO['c1']; r4, X4, Y4, W4, H4 = CO['c4']; R = np.random.default_rng(29); o = np.zeros((len(S), 6)); n = 0
    # tinte vere di quella costa: bianchi, crema, grigi chiari, pastelli; piu' rare terracotta, verde salvia, ardesia
    P = np.array([[.72, .70, .64], [.76, .75, .72], [.66, .62, .52], [.70, .66, .57], [.58, .55, .48], [.62, .62, .61], [.70, .60, .46], [.52, .56, .58], [.66, .53, .44], [.60, .61, .50], [.48, .47, .45], [.42, .33, .27], [.74, .71, .60], [.36, .36, .37]]); PP = np.array([16, 14, 10, 12, 8, 8, 6, 5, 4, 4, 5, 3, 10, 2.]); PP /= PP.sum()
    G = np.array([[.62, .60, .55], [.55, .54, .51], [.70, .67, .60], [.46, .45, .43], [.60, .52, .43], [.40, .36, .33], [.66, .66, .65]])
    la, lo = mondo(S[:, 0], S[:, 1])
    for i, b in enumerate(S):
        x, y, hx, hy, t, z, hm, top, A = b; c, s = np.cos(t), np.sin(t); q = []
        for u in (-.5, 0, .5):
            for v in (-.5, 0, .5):
                px, py = x + u * hx * c - v * hy * s, y + u * hx * s + v * hy * c; a, e = int((Y1 - py) / r1), int((px - X1) / r1)
                if 0 <= a < H1 and 0 <= e < W1 and C[a, e, 1] > 0: q.append(LIN[C[a, e]])
                else:
                    a, e = int((Y4 - py) / r4), int((px - X4) / r4)
                    if 0 <= a < H4 and 0 <= e < W4 and C4[a, e, 1] > 0: q.append(LIN[C4[a, e]])
        q = np.median(np.array(q), 0) if q else np.array([.3, .3, .3]); rosso = q[0] / (q[1] + .01); lum = q @ np.array([.25, .65, .1]); pr = 37.786 < la[i] < 37.8125 and lo[i] < -122.4470; mol = 37.8045 < la[i] < 37.8085 and -122.4335 < lo[i] < -122.4285; m = R.random()
        if mol and A > 500: tipo, col = 5, np.array([.74, .66, .50])
        elif top > 95 or (hm > 70): tipo, col = (3 if m < .62 else 4), G[R.integers(0, len(G))] * (1 if m < .62 else .8)
        elif hm > 24: tipo, col = (2 if (lo[i] < -122.4085 or m < .35) else 3), P[R.choice(len(P), p=PP)]
        elif A > 1500 and hm < 16 and (la[i] > 37.8055 or lo[i] > -122.402): tipo, col = 5, P[R.integers(0, 6)] * .85
        elif A > 420 or hm > 14.5: tipo, col = 2, P[R.choice(len(P), p=PP)]
        else: tipo, col = 1, P[R.choice(len(P), p=PP)]
        if pr and tipo in (1, 2): tipo, col = 2 if A > 300 else 1, np.array([.74, .70, .60]) if m < .75 else np.array([.45, .20, .13])
        if pr_arte(x, y): tipo, col = 8, np.array([.46, .37, .26])
        col = np.clip(col * (.92 + .16 * R.random()), .02, .9); tr = 1 if rosso > 1.28 and lum < .34 else 0; n += tr
        o[i] = tipo * 8 + tr, R.integers(0, 256), *np.round(np.sqrt(col) * 255), np.round(np.sqrt(np.clip(lum, .02, .8)) * 255)
    np.save(F('scatole_tipo.npy'), o); print('tipi', np.unique(o[:, 0] // 8, return_counts=True), 'tetti rossi', n)

# ---------- Alcatraz: una maglia sua, dal rilievo a mezzo metro ----------
def alcatraz():
    from PIL import Image
    T0, CX, CY, LX, LY, NX, NY, PX, PY = np.radians(33.), -484., 2397., 552., 224., 110, 56, 1024, 416  # giro della griglia, centro, misure, maglie, pixel
    c, s = np.cos(T0), np.sin(T0); u, v = np.meshgrid((np.arange(PX) + .5) / PX * LX - LX / 2, LY / 2 - (np.arange(PY) + .5) / PY * LY); X, Y = CX + u * c - v * s, CY + u * s + v * c; E, N = carta(X, Y)
    a = img(os.path.join(RAW, 'sf_c05_550400_4186540.png')); C, m = prendi(a, .5, 550400, 4186540, E, N); C = np.where(m[..., None], C, 60); C = np.clip((LIN[C] - np.array([.030, .044, .046])) / .93, .012, .8) * np.array([1.05, 1., .94]); b = img(os.path.join(RAW, 'sf_q05_550400_4186540.png')).astype(np.float32); h = b[..., 0] / 5 + np.where(b[..., 0] > 254, b[..., 1] / 5, 0); H, m = prendi(cv2.GaussianBlur(h, (0, 0), 1.), .5, 550400, 4186540, E, N, cv2.INTER_LINEAR); H = np.where(m, H, 0) - L['mare']; terra = H > .15; n, lb, st, _ = cv2.connectedComponentsWithStats(terra.astype(np.uint8), connectivity=4); terra = lb == 1 + st[1:, 4].argmax()
    H = np.where(terra, H, -2.5); r = LX / PX; case = [(-451, 2413, 31, 24, 30, 15.5), (-510, 2382, 25, 10.5, 27, 11), (-588, 2283, 47.5, 10.5, 15, 10.5), (-675, 2236, 10.5, 9.5, 40, 13), (-653, 2240, 14, 9.5, 35, 13), (-642, 2344, 19, 6.3, 37, 9), (-661, 2318, 7, 13, 10, 10), (-447, 2512, 40, 10.5, 38, 17)]; B = H.copy()
    for x, y, hx, hy, g, z in case: t = np.radians(g); p = (X - x) * np.cos(t) + (Y - y) * np.sin(t); q = -(X - x) * np.sin(t) + (Y - y) * np.cos(t); k = (np.abs(p) < hx) & (np.abs(q) < hy); B[k] = np.median(H[k]) + z
    gv, gu = np.gradient(cv2.GaussianBlur(H, (0, 0), 1.2), r); gx, gy = gu * c + gv * s, gu * s - gv * c; w = 1 / np.sqrt(1 + gx * gx + gy * gy); nx, ny, nz = -gx * w, -gy * w, w  # riga 0 = nord della griglia: gv punta in basso
    su, sv = SOLE[0] * c + SOLE[1] * s, -SOLE[0] * s + SOLE[1] * c; luce_ = np.ones(H.shape, np.float32); uu, vv = np.meshgrid(np.arange(PX, dtype=np.float32), np.arange(PY, dtype=np.float32))
    for t in np.geomspace(1.5, 70, 26): q = cv2.remap(B.astype(np.float32), (uu + su * t / r).astype(np.float32), (vv - sv * t / r).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=-3); luce_ = np.minimum(luce_, np.clip((H + SOLE[2] * t - q) / (.05 * t + .4) + .5, 0, 1))
    ao = np.ones(H.shape)
    for d in (4, 12, 40): ao *= np.clip(1 - .5 * np.clip((cv2.GaussianBlur(np.maximum(B, 0), (0, 0), d) - H) / (d * r * 2.2), 0, 1), .3, 1)
    Lu = np.clip(nx * SOLE[0] + ny * SOLE[1] + nz * SOLE[2], 0, 1) * luce_; sky = RL + (RU - RL) * nz[..., None]; bagna = 1 - .5 * np.clip((1.6 - H) / 1.2, 0, 1); ripido = np.clip((1 - nz - .22) / .25, 0, 1)[..., None]; roccia = np.array([.36, .325, .262]); C = C * (1 - .55 * ripido) + roccia * .55 * ripido * (.75 + .5 * cv2.GaussianBlur(np.random.default_rng(3).random(H.shape), (0, 0), 1.3)[..., None])
    o = C * bagna[..., None] * (RS * Lu[..., None] + sky * ao[..., None]); Image.fromarray(codifica(o)).save(os.path.join(OUT, 'isola.webp'), quality=82, method=6)
    gu_, gv_ = np.meshgrid(np.arange(NX + 1) / NX, np.arange(NY + 1) / NY); Z = cv2.remap(H.astype(np.float32), (gu_ * PX - .5).astype(np.float32), (gv_ * PY - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE); Z = np.where(Z < .2, -2.5, Z); J = [dict(img='isola.webp', giro=round(float(T0), 5), x=CX, y=CY, lx=LX, ly=LY, nx=NX, ny=NY, z=b16((Z + 10) * 100), luce=SCALA_LUCE)]; json.dump(J, open(F('isole.json'), 'w')); print('Alcatraz', Z.max(), os.path.getsize(os.path.join(OUT, 'isola.webp')))

# ---------- alberi veri, uno per uno, dove si va vicino ----------
def alberi():
    Ch = np.load(F('chiome.npy')); Q, S = dem(), dem(True); i, j = np.nonzero(Ch[..., 0]); hs = np.array([[hsh(int(a), int(b), k) for k in (1, 2, 9, 10)] for a, b in zip(i, j)]); x = BX + BC * (j + .15 + .7 * hs[:, 0]); y = BY - BC * (i + .15 + .7 * hs[:, 1]); H = Ch[i, j, 0] / 10.
    V = vedute((2.2,), 620); T = np.c_[x, y, np.full(len(x), 1.5), np.full(len(x), 1.5), np.zeros(len(x)), np.array([quota(Q, GG, a, b) for a, b in zip(x, y)]), H, H]; near = np.array([np.hypot(V[:, 0] - a, V[:, 1] - b).min() for a, b in zip(x, y)]); m = (near < (1500 if L['pre'] == 'sf' else 1700)) & (H > 2.6); i, j, x, y, H, T, hs, near = i[m], j[m], x[m], y[m], H[m], T[m], hs[m], near[m]; v = _visti(dem(), GG, T, V); m = v[:, 0] > 0; print('candidati', len(x), 'visti', m.sum())
    p = H / np.maximum(v[:, 1], 80); p[~m] = 0; tieni = np.argsort(-p)[:9500]; tieni = tieni[p[tieni] > 2.2e-3]; B = Ch.copy(); B[i[tieni], j[tieni]] = 0; np.save(F('chiome_b.npy'), B); O = np.load(F('ombra_o4.npy')); q = []
    for a in tieni: z = T[a, 5]; zs = mappa3(O, O, O, np.array([OM['o4'][:3]] * 3), x[a], y[a]); lit = np.clip((z + .6 * H[a] - zs) / 6 + .5, 0, 1) if zs > -1e8 else 1.; c = (Ch[i[a], j[a], 1:4] / 255.) ** 2 * .25; q.append((x[a], y[a], z, H[a] * (.9 + .25 * hs[a, 3]), hs[a, 2], *c, specie(x[a], y[a], H[a], hs[a, 3]), lit))
    A = np.array(q); np.save(F('alberi.npy'), A); print('alberi', len(A), 'altezze', np.percentile(A[:, 3], [5, 50, 95]).round(1))
def specie(x, y, h, r):  # 0..7: quale sagoma (terra_alberi.webp di quel luogo)
    if L['pre'] == 'sf': return 5 if h < 4 else (0 if r < .34 else 1 if r < .56 else 2 if r < .86 else 3) if h > 11 else (4 if r < .30 else 0 if r < .62 else 6)
    return 5 if h < 3.6 else (0 if r < .55 else 1 if r < .85 else 4)
SPECIE = {'sf': ('cipresso', 'eucalipto', 'pino', 'giovane', 'tondo', 'cespuglio', 'basso', 'palma'), 'nz': ('marittimo', 'ombrello', 'marittimo', 'giovane', 'tondo', 'cespuglio', 'basso', 'palma')}[L['pre']]
def fronde():  # terra_alberi.webp: otto alberi visti di lato, con lo stesso metodo del Garda (tools/terra.py). Sopra normale e luce ambiente, sotto la sagoma
    from PIL import Image
    n = 256; R = np.random.default_rng(23); T = np.zeros((4 * n, 4 * n, 3), np.float32); T[..., :2] = .5; yy, xx = np.mgrid[0:n, 0:n]; X = (xx + .5) / n * 2 - 1; Y = 1 - (yy + .5) / n
    def pal(P, cx, cy, cz, rx, ry, k, r0, r1):  # foglie sparse sulla buccia di un ellissoide
        for _ in range(k): d = R.normal(size=3); d /= np.linalg.norm(d); u = R.random() ** .33 * .97; P.append((cx + d[0] * rx * u, cy + d[1] * ry * u, cz + d[2] * rx * u, r0 + (r1 - r0) * R.random()))
    def sagoma(q):
        P, Tr = [], []  # foglie; tronco e rami: x0 y0 x1 y1 mezzo spessore
        if q == 'cipresso':  # cipresso di Monterey vecchio: palchi piatti e larghi, cima spianata, tutto spinto dal vento
            Tr = [(0, 0, .03, .34, .042), (.03, .30, -.24, .60, .020), (.03, .30, .26, .66, .022), (.03, .32, .06, .80, .020)]
            for _ in range(30): a = R.random() * 6.283; u = R.random() ** .6; cy = .34 + .56 * R.random() ** .8; w = .56 * min(1., .55 + .9 * (cy - .3)); pal(P, np.cos(a) * u * w + .10 * (cy - .4), cy - .10 * u * u, np.sin(a) * u * w, .23, .052, 74, .012, .028)
        if q == 'eucalipto':  # tronco chiaro e nudo, chioma alta a nuvole staccate
            Tr = [(0, 0, .02, .55, .026), (.02, .42, -.17, .66, .013), (.02, .46, .18, .74, .013), (.02, .5, 0, .86, .013)]
            for cx, cy, rr in ((-.20, .62, .15), (.21, .70, .16), (-.05, .50, .11), (.02, .84, .15), (-.15, .78, .14), (.12, .56, .11), (.05, .70, .13), (.16, .86, .11), (-.27, .72, .09)): pal(P, cx, cy, .2 * (R.random() - .5), rr * 1.05, rr * .72, 150, .012, .028)
        if q == 'pino':  # pino di Monterey: cupola fitta e irregolare
            Tr = [(0, 0, 0, .40, .032)]
            for _ in range(28): a = R.random() * 6.283; u = R.random() ** .75; cy = .20 + .70 * R.random() * (1 - .30 * u); pal(P, np.cos(a) * u * .42, cy, np.sin(a) * u * .42, .19, .095, 80, .014, .032)
        if q == 'giovane':  # cono fitto
            Tr = [(0, 0, 0, .2, .028)]
            for _ in range(1700): cy = R.random() ** 1.2; w = .30 * (1 - cy) ** .75 + .035; w *= .8 + .2 * np.sin(cy * 40 + 2 * R.random()); a = R.random() * 6.283; u = R.random() ** .45; P.append((np.cos(a) * u * w, .05 + cy * .93, np.sin(a) * u * w, .013 + .018 * R.random()))
        if q == 'tondo':
            Tr = [(0, 0, 0, .40, .030)]
            for _ in range(26): a = R.random() * 6.283; u = R.random() ** .8; pal(P, np.cos(a) * u * .36, .30 + .56 * R.random() * (1 - .3 * u), np.sin(a) * u * .36, .19, .13, 80, .014, .034)
        if q == 'cespuglio':
            for _ in range(24): a = R.random() * 6.283; u = R.random() ** .6; pal(P, np.cos(a) * u * .70, .08 + .62 * R.random() * (1 - .65 * u), np.sin(a) * u * .70, .20, .16, 70, .016, .040)
        if q == 'basso':  # chioma bassa e larga, piegata
            Tr = [(-.10, 0, 0, .34, .038), (0, .28, .30, .52, .02)]
            for _ in range(28): a = R.random() * 6.283; u = R.random() ** .65; cy = .30 + .46 * R.random(); pal(P, np.cos(a) * u * .60 + .16 * (cy - .3), cy + .10 * np.cos(a) * u, np.sin(a) * u * .5, .20, .065, 72, .013, .030)
        if q == 'palma':
            Tr = [(0, 0, .02, .74, .026)]
            for k in range(34):
                a = R.random() * 6.283; e = -.5 + 1.7 * R.random(); l = .30 + .08 * R.random()
                for t in np.linspace(.05, 1, 26): rr = l * t * np.cos(e * .8) + .02; P.append((.02 + np.cos(a) * rr, .76 + l * t * np.sin(e) * .8 - .26 * t * t * (1.1 - .3 * e), np.sin(a) * rr, .008 + .009 * np.sin(np.pi * min(1, t + .1))))
        if q in ('marittimo', 'ombrello'):  # pini della costa: tronco alto e nudo, chioma in cima; quello marittimo rado e a cupola, quello domestico piatto come un ombrello
            o = q == 'ombrello'; b = .035 if R.random() < .5 else -.05; Tr = [(-b, 0, b * .5, .62, .024), (b * .5, .54, -.20, .74, .012), (b * .5, .56, .20, .78, .012), (b * .5, .6, .02, .86, .013)]
            for _ in range(26 if o else 22): a = R.random() * 6.283; u = R.random() ** .55; cy = (.80 + .10 * R.random() - .10 * u * u) if o else .52 + .40 * R.random() * (1 - .25 * u); w = .50 if o else .36 * min(1., 1.9 - 1.5 * cy + .2); pal(P, np.cos(a) * u * w, cy, np.sin(a) * u * w, .17, .058, 66 if o else 56, .011, .025)
        return np.array(P), Tr
    for k, q in enumerate(SPECIE):
        P, Tr = sagoma(q); Zb = np.full((n, n), -9., np.float32); N = np.zeros((n, n, 3), np.float32); A = np.zeros((n, n), np.float32); C = np.array([0, P[:, 1].mean(), 0])
        for x0, y0, x1, y1, th in Tr:
            dx, dy = x1 - x0, y1 - y0; l2 = dx * dx + dy * dy; t = np.clip(((X - x0) * dx + (Y - y0) * dy) / l2, 0, 1); ex = X - x0 - t * dx; ey = Y - y0 - t * dy; w = th * (1.25 - .5 * t); m = ex * ex + ey * ey < w * w; Zb[m] = 0; A[m] = 1; N[m] = np.stack([(ex / w)[m] * .8, 0 * X[m], np.full(m.sum(), .6)], 1)
        for x, y, z, r in P[np.argsort(P[:, 2])]:
            i0, i1 = int((1 - y - r) * n), int((1 - y + r) * n) + 2; j0, j1 = int((x - r + 1) / 2 * n), int((x + r + 1) / 2 * n) + 2; i0, j0 = max(0, i0), max(0, j0); S = (slice(i0, min(n, i1)), slice(j0, min(n, j1)))
            if i0 >= n or j0 >= n or i1 <= 0 or j1 <= 0: continue
            dx, dy = X[S] - x, Y[S] - y; qq = (dx * dx + dy * dy) / (r * r) * (1 + .7 * np.sin(dx * 310 + x * 90) * np.sin(dy * 290 + y * 70)); m = qq < 1; zz = z + r * np.sqrt(np.clip(1 - qq, 0, 1)); m &= zz > Zb[S]; g = np.array([x - C[0], (y - C[1]) * 1.1, z * .9 + .10]); g /= np.linalg.norm(g) + 1e-6; nn = np.stack([.55 * dx / r + g[0], .55 * dy / r + g[1], .45 * np.sqrt(np.clip(1 - qq, 0, 1)) + g[2]], -1); N[S][m] = nn[m]; Zb[S][m] = zz[m]; A[S][m] = 1
        A[:3] = 0; A[:, :3] = 0; A[:, -3:] = 0; LL = np.linalg.norm(N, axis=2, keepdims=True); N = np.where(LL > 0, N / np.maximum(LL, 1e-6), 0); blur = ndi.gaussian_filter; Zf = np.where(A > 0, Zb, 0); mz = blur(Zf, 7) / np.maximum(blur(A, 7), .05); ao = np.clip(.62 + 2.6 * (Zb - mz), .25, 1) * np.clip(.55 + .55 * Y, 0, 1); ao = np.where(A > 0, ao, .6)
        for s in (2, 5, 12): w = blur(A, s); fill = np.stack([blur(N[..., c] * A, s) for c in range(3)] + [blur(ao * A, s)], -1) / np.maximum(w, 1e-3)[..., None]; m = (A == 0) & (w > .02) & (np.abs(N).sum(2) == 0); N[m] = fill[m][:, :3]; ao[m] = fill[m][:, 3]
        r, c = (k // 4) * n, (k % 4) * n; T[r:r + n, c:c + n] = np.dstack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, ao]); T[2 * n + r:2 * n + r + n, c:c + n] = A[..., None]; print(q, len(P), 'copre %.2f' % A.mean())
    Image.fromarray((np.clip(T, 0, 1) * 255 + .5).astype(np.uint8)).save(os.path.join(OUT, 'terra_alberi.webp'), quality=82, method=6); print('fronde', os.path.getsize(os.path.join(OUT, 'terra_alberi.webp')))
def barche():  # barche ormeggiate: macchie chiare e piccole sull'acqua dei porti
    T = np.load(F('terra2.npy')); r, x0, y1, w, h = GR['fine']; C = np.load(F('c1_grezzo.npy'), mmap_mode='r'); r1, X1, Y1, W1, H1 = CO['c1']; o = []
    for (xa, xb, ya, yb) in ((980, 1560, -420, 1300), (1500, 2700, 1700, 3300)) if L['pre'] == 'sf' else ((-3400, -1900, 1100, 3200),):
        S = (slice(int(Y1 - yb), int(Y1 - ya)), slice(int(xa - X1), int(xb - X1))); a = np.array(C[S]); Y = LIN[a] @ np.array([.25, .65, .1], np.float32); sat = a.max(2).astype(int) - a.min(2); mx, my = np.meshgrid((np.arange(xa, xb) + .5 - x0) / r - .5, (y1 - (yb - np.arange(yb - ya) - .5)) / r - .5); t = cv2.remap(T.astype(np.uint8), mx.astype(np.float32), my.astype(np.float32), cv2.INTER_NEAREST) > 0; m = (~t) & (Y > .20) & (sat < 70); m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((2, 2), np.uint8)); n, lb, st, _ = cv2.connectedComponentsWithStats(m, connectivity=4)
        for k in range(1, n):
            x, y, ww, hh, A = st[k]
            if A < 8 or A > 150 or max(ww, hh) > 26: continue
            yy, xx = np.nonzero(lb[y:y + hh, x:x + ww] == k); (cx, cy), (bw, bh), an = cv2.minAreaRect(np.stack([xx + x, yy + y], 1).astype(np.float32)); M, mi = max(bw, bh) + 1, min(bw, bh) + 1
            if M < 5 or M > 21 or mi > 7: continue
            an = np.radians(an if bw >= bh else an + 90); o.append((xa + cx + .5, yb - cy - .5, min(M, 15), -an))
    o = np.array(o); np.save(F('barche.npy'), o); print('barche', len(o))
if __name__ == '__main__':
    t0 = time.time(); globals()[sys.argv[2]](*sys.argv[3:]); print('%.1f s' % (time.time() - t0))
