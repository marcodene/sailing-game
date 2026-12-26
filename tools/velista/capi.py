# 3. I capi: muta, giubbino, trapezio, calzari, guanti, cappellino. Quelli imbottiti sono toppe a griglia stese sul busto vero, con spessore, bordi e cuciture; ognuna si porta dietro il suo pezzo di texture.
import numpy as np, math
from base import *
from scipy.interpolate import RectBivariateSpline
from scipy.spatial import cKDTree
from disegni import *
D = math.pi / 180
class Toppa:
    '''sup(u,v)->punti [0,1]^2 (anche di texture); nu,nv maglie; w,h misure in metri; dip(s,t,T)->disegno della texture; pesi: come si lega al corpo'''
    def __init__(s, nome, sup, nu, nv, w, h, dip, pesi='busto', us=None, vs=None, chiusa=False, nascosta=1): s.nome, s.sup, s.w, s.h, s.dip, s.pesi, s.chiusa, s.nascosta = nome, sup, w, h, dip, pesi, chiusa, nascosta; s.us = np.linspace(0, 1, nu + 1) if us is None else np.asarray(us, float); s.vs = np.linspace(0, 1, nv + 1) if vs is None else np.asarray(vs, float)
    def maglia(s):
        U, Vv = np.meshgrid(s.us, s.vs); P = s.sup(U.ravel(), Vv.ravel()); m = len(s.us); i, j = np.meshgrid(np.arange(m - 1), np.arange(len(s.vs) - 1)); a = (j * m + i).ravel(); return P, np.c_[a, a + 1, a + m + 1, a + m], np.c_[U.ravel(), Vv.ravel()]
def fitti(n, bordo): # nodi della griglia: fitti vicino ai bordi, dove la gommapiuma si arrotonda. bordo: distanze in frazione
    b = np.array(bordo, float); return np.r_[b, np.linspace(b[-1], 1 - b[-1], n + 1)[1:-1], 1 - b[::-1]]
tondo = lambda e, r: np.sqrt(np.clip(1 - (1 - np.clip(e / r, 0, 1)) ** 2, 0, 1))
class Busto:
    '''raggio del busto attorno a un asse verticale, liscio come lo fa un capo teso: niente ombelico, niente solchi'''
    def __init__(s, c, extra=.0045):
        s.c = c; s.trap = c.stile.get('trapezio', True); s.doghe = c.stile.get('giubbino') == 'doghe'; arm = c.wp('uarmL','uarmR','farmL','farmR','ftwL','ftwR','handL','handR'); trunk = c.body * (1 - ss(.4, .7, arm)); S = c.liscia(c.V, trunk, 14, .5); s.S = S; keep = (arm[c.tri] < .55).all(1) & (S[c.tri][:, :, 1] < 1.66).all(1); s.m = trimesh.Trimesh(S, c.tri[keep], process=False); s.zc = .034
        s.th = np.arange(-180, 181, 3.) * D; s.ys = np.arange(.90, 1.58, .008); T, Y = np.meshgrid(s.th, s.ys); O = np.c_[0 * T.ravel(), Y.ravel(), 0 * T.ravel() + s.zc]; dr = np.c_[np.sin(T.ravel()), 0 * T.ravel(), np.cos(T.ravel())]; loc, ir, it = s.m.ray.intersects_location(O, dr, multiple_hits=False); r = np.full(T.size, np.nan); r[ir] = np.linalg.norm(loc - O[ir], axis=1); r = r.reshape(T.shape)
        for i in range(len(r)): k = np.isnan(r[i]); r[i, k] = np.interp(s.th[k], s.th[~k], r[i, ~k])
        r3 = np.hstack([r[:, :-1], r[:, :-1], r]); r3 = grey_closing(r3, (13, 15)); r3 = gaussian_filter(r3, (2.6, 2.4), mode='nearest'); n = r.shape[1] - 1; s.raw = r; s.R = np.maximum(r3[:, n:2 * n + 1], gaussian_filter(np.hstack([r[:, :-1], r[:, :-1], r]), (1.2, 1.2), mode='nearest')[:, n:2 * n + 1]) + extra; s.R[:, -1] = s.R[:, 0]; s.f = RectBivariateSpline(s.ys, s.th, s.R, kx=3, ky=3)
    def p(s, th, y, d=0.): th = (np.asarray(th) + math.pi) % (2 * math.pi) - math.pi; r = s.f.ev(y, th) + d; return np.c_[r * np.sin(th), y + 0 * th, r * np.cos(th) + s.zc]
    def n(s, th, y): e = 2e-3; a = s.p(th + e * 4, y) - s.p(th - e * 4, y); b = s.p(th, y + e) - s.p(th, y - e); return unit(np.cross(b, a)) * -1
    def fuori(s, th, y, d): return s.p(th, y) + s.n(th, y) * np.asarray(d)[:, None]
    def arco(s, th0, th1, y, n=40): P = s.p(np.linspace(th0, th1, n), np.full(n, y)); return np.linalg.norm(np.diff(P, axis=0), axis=1).sum()

# ---------- giubbino ----------
def ang(b, u, v, A, y0, y1, w, h, rc, base=0., yq=None): # contorno con angoli tondi: (u,v) -> angolo, quota, distanza dal bordo in metri
    k = np.abs(2 * u - 1); t = v * h; q = np.clip(1 - np.minimum(t, h - t) / rc, 0, 1); a = A(v) * D - (rc * (1 - np.sqrt(1 - q * q))) / .135; th = base + np.sign(2 * u - 1) * k * a; y = yq(u, v) if yq else lerp(y0(k), y1(k), v); return th, y, np.minimum((1 - k) * w / 2, np.minimum(t, h - t))
gauss = lambda x, s: np.exp(-(x / s) ** 2)
DOGHE, YD = (1.236, 1.296, 1.356), 1.398 # quote dei canali del giubbino a doghe; da YD in su c'e' lo scollo
def davanti(b):
    w, h, rc = .315, .285, .030; A = lambda v: np.interp(v, [0, .18, .42, .62, .80, 1], [55, 59, 63, 60, 56, 56]); y0 = lambda k: 1.176 - .008 * k * k; y1 = lambda k: 1.444 + .054 * ss(.10, .66, k) - .012 * ss(.8, 1, k)
    def quota(u, v): k = np.abs(2 * u - 1); a = y0(k); return np.where(v < .8, lerp(a, YD, v / .8), lerp(YD, y1(k), (v - .8) / .2)) # doghe: righe orizzontali fin sotto lo scollo
    yq = quota if b.doghe else None; vd = [(z - 1.174) / (YD - 1.174) * .8 for z in DOGHE]
    def solchi(u, v):
        k = np.abs(2 * u - 1); lat = ss(.37, .41, k); g = gauss((k - .39) * w / 2, .0042)
        if b.doghe: return np.maximum.reduce([gauss(quota(u, v) - z, .0046) for z in DOGHE])
        return np.maximum(g, np.maximum(gauss((v - .335) * h, .0042) * lat, np.maximum(gauss((v - .640) * h, .0042) * lat, gauss((v - .520) * h, .0036) * (1 - lat) * .8)))
    def spess(u, v, fine=True): k = np.abs(2 * u - 1); th, y, e = ang(b, u, v, A, y0, y1, w, h, rc, yq=yq); T = .031 * lerp(1, .50, ss(.70, 1, v)) * lerp(1, .82, ss(.5, 1, k)) * tondo(e, .026); return T * (1 - .50 * solchi(u, v) * ss(.004, .02, e)) if fine else T
    def sup(u, v, fine=True): th, y, e = ang(b, u, v, A, y0, y1, w, h, rc, yq=yq); return b.fuori(th, y, .0010 + .0085 * ss(0, .0022, e) + sotto(b, th, y) + spess(u, v, fine))
    t = Toppa('davanti', sup, 0, 0, w, h, dis_davanti_doghe if b.doghe else dis_davanti, us=fitti(17, [0, .0075, .022, .046, .085]), vs=np.unique(np.r_[0, .008, .026, .054, .098, [z + q for z in vd for q in (-.020, 0, .020)], [(vd[0] + vd[1]) / 2, (vd[1] + vd[2]) / 2], .78, .84, .902, .946, .974, .992, 1]) if b.doghe else fitti(12, [0, .008, .026, .054, .098])); t.quota, t.doghe = quota, DOGHE; return t, solchi
def schiena(b):
    w, h, rc = .330, .335, .034; A = lambda v: np.interp(v, [0, .2, .45, .62, .78, 1], [58, 62, 61, 52, 47, 40]); y0 = lambda k: 1.172 + .004 * k * k; y1 = lambda k: 1.520 - .010 * k * k
    def solchi(u, v):
        k = np.abs(2 * u - 1)
        if b.doghe: return np.maximum(gauss((k - .40) * w / 2, .0046), np.maximum(gauss((v - .50) * h, .0042) * ss(.44, .38, k), gauss((v - .36) * h, .0042) * ss(.36, .42, k)))
        return np.maximum(gauss(k * w / 2, .0045), np.maximum(gauss((v - .32 - .03 * k) * h, .0042), gauss((v - .63 - .04 * k) * h, .0042)))
    def spess(u, v, fine=True): k = np.abs(2 * u - 1); th, y, e = ang(b, u, v, A, y0, y1, w, h, rc); T = .026 * lerp(1, .55, ss(.74, 1, v)) * lerp(1, .85, ss(.5, 1, k)) * tondo(e, .024); return T * (1 - .50 * solchi(u, v) * ss(.004, .02, e)) if fine else T
    def sup(u, v, fine=True): th, y, e = ang(b, u, v, A, y0, y1, w, h, rc, math.pi); return b.fuori(th, y, .0010 + .0085 * ss(0, .0022, e) + sotto(b, th, y) + spess(u, v, fine))
    return Toppa('schiena', sup, 0, 0, w, h, dis_schiena_doghe if b.doghe else dis_schiena, us=fitti(17, [0, .0075, .022, .046, .085]), vs=fitti(13, [0, .007, .022, .046, .085])), solchi
def sotto(b, th, y): # sotto l'orlo dietro passa la fascia del trapezio: il giubbino le sta sopra
    if not b.trap: return 0. * np.asarray(th, float)
    f = np.abs((np.asarray(th) + math.pi) % (2 * math.pi) - math.pi); return .012 * ss(1.262, 1.215, y) * ss(38 * D, 60 * D, f)
def bretella(b, s): # dal petto alla schiena, sopra la spalla
    w, h = .066, .30; C = np.array([0, 1.425, .018]); ph = np.linspace(-14, 196, 71) * D; dx = np.linspace(-.6, .6, 9); xs = lambda q: s * (.112 + .010 * np.sin(np.clip(q, 0, math.pi))); PH, DX = np.meshgrid(ph, dx, indexing='ij'); O = np.c_[xs(PH.ravel()) + DX.ravel() * w * s, np.full(PH.size, C[1]), np.full(PH.size, C[2])]; dr = np.c_[0 * PH.ravel(), np.sin(PH.ravel()), np.cos(PH.ravel())]
    loc, ir, _ = b.m.ray.intersects_location(O, dr, multiple_hits=False); r = np.full(PH.size, np.nan); r[ir] = np.linalg.norm(loc - O[ir], axis=1); r = r.reshape(PH.shape)
    for j in range(r.shape[1]): k = np.isnan(r[:, j]); r[k, j] = np.interp(ph[k], ph[~k], r[~k, j]) if (~k).any() else .1
    r = gaussian_filter(r, (3.5, 2.2), mode='nearest'); m_ = r.mean(1, keepdims=True); r = m_ + (r - m_) * .80 + .0050; f = RectBivariateSpline(ph, dx, r, kx=3, ky=3)
    def pos(a, d, o): rr = f.ev(a, d) + o + .0045; return np.c_[xs(a) + d * w * s, C[1] + rr * np.sin(a), C[2] + rr * np.cos(a)]
    def sup(u, v, fine=True): a = lerp(ph[2], ph[-3], v); d = u - .5; e = (.5 - np.abs(d)) * w; return pos(a, d, .003 + .0105 * tondo(e, .009) )
    return Toppa('bretella' + ('L' if s > 0 else 'R'), sup, 0, 0, w, h, dis_bretella, us=[0, .06, .22, .5, .78, .94, 1], vs=np.linspace(0, 1, 25))
def fianco(b, s): # tessuto elastico sotto il braccio
    a0, a1 = 50, 130; w, h = .20, .165
    def sup(u, v, fine=True): th = s * lerp(a0, a1, u) * D; y = lerp(1.186, 1.352 - .012 * np.cos((u - .5) * 6.28), v); e = np.minimum(v, 1 - v) * h; return b.fuori(th, y, .0022 + sotto(b, th, y) + .0045 * tondo(e, .006))
    return Toppa('fianco' + ('L' if s > 0 else 'R'), sup, 0, 0, w, h, dis_fianco, us=np.linspace(0, 1, 9), vs=[0, .04, .2, .5, .8, .96, 1])
def nastro(b, nome, th0, th1, y0, y1, w, off, dip, T0=.0030, n=10, hh=None): # fettuccia attorno al busto
    h = hh or b.arco(th0 * D, th1 * D, (y0 + y1) / 2)
    def sup(u, v, fine=True): th = lerp(th0, th1, v) * D; y = lerp(y0, y1, ss(0, 1, v)); e = (.5 - np.abs(u - .5)) * w; return b.fuori(th, y + (u - .5) * w, off(th, y) + T0 * tondo(e, .0025))
    return Toppa(nome, sup, 0, 0, w, h, dip, us=[0, .08, .92, 1], vs=np.linspace(0, 1, n + 1))
# ---------- trapezio (l'imbrago) ----------
def fascia(b):
    w, h = .30, .80; lo = lambda f: lerp(.952, 1.052, ss(20, 135, f)); hi = lambda f: lerp(1.238, 1.166, ss(35, 120, f))
    def sup(u, v, fine=True): th = lerp(40, 320, v) * D; f = np.abs(th / D - 180); a, c = lo(f), hi(f); y = lerp(a, c, u); e = np.minimum(np.minimum(u, 1 - u) * (c - a), np.minimum(v, 1 - v) * h); return b.fuori(th, y, .0025 + .0100 * tondo(e, .009))
    return Toppa('fascia', sup, 0, 0, w, h, dis_fascia, us=[0, .03, .10, .28, .5, .72, .90, .97, 1], vs=np.r_[0, .008, .03, np.linspace(.08, .92, 25), .97, .992, 1])
def pettorina(b): # imbottitura dietro la barra
    w, h = .235, .128
    def sup(u, v, fine=True): th = lerp(-44, 44, u) * D; y = lerp(1.050 + .012 * (2 * u - 1) ** 2, 1.176 - .010 * (2 * u - 1) ** 2, v); e = np.minimum(np.minimum(u, 1 - u) * w, np.minimum(v, 1 - v) * h); return b.fuori(th, y, .0030 + .0085 * tondo(e, .010))
    return Toppa('pettorina', sup, 0, 0, w, h, dis_pettorina, us=fitti(8, [0, .03, .10]), vs=[0, .05, .2, .5, .8, .95, 1])
BARY = 1.115
def barraz(b): z0 = b.p(np.array([0.]), np.array([BARY]))[0, 2] + .0225; return z0
def barra(b): # piastra d'acciaio larga 29 cm, piegata sul ventre
    z0 = barraz(b); L = .290; H = lambda k: lerp(.052, .024, ss(.10, .34, k)); prof = lambda x: z0 - 1.15 * x * x - 9. * x ** 4
    def sup(u, v, fine=True): x = (v - .5) * L; k = np.abs(v - .5) * 2; a = u * 2 * math.pi; hh = H(k) / 2 * np.sqrt(np.clip(1 - np.clip((k - .93) / .07, 0, 1) ** 2, .02, 1)); cy = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** .32; cz = np.sign(np.sin(a)) * np.abs(np.sin(a)) ** .5; sl = -2.3 * x; n = np.sqrt(1 + sl * sl); return np.c_[x - cz * .0026 * sl / n, BARY + hh * cy, prof(x) + cz * .0026 / n]
    return Toppa('barra', sup, 0, 0, .11, L, dis_acciaio, pesi='hips', us=np.linspace(0, 1, 11), vs=np.r_[0, .02, .06, np.linspace(.15, .85, 9), .94, .98, 1], chiusa=True)
def tubo(nome, path, r, dip, n=8, m=16, pesi='hips', up=(1, 0, 0), sq=1.): # tondino lungo un cammino
    P = np.array(path, float); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; tt = L / L[-1]; from scipy.interpolate import PchipInterpolator; f = PchipInterpolator(tt, P); up = np.array(up, float)
    def sup(u, v, fine=True): p = f(v); d = unit(f(np.clip(v + .01, 0, 1)) - f(np.clip(v - .01, 0, 1))); s1 = unit(up - d * (d @ up)[:, None]); s2 = np.cross(d, s1); a = -u * 2 * math.pi; q = np.sqrt(np.clip(1 - np.clip((np.abs(v - .5) * 2 - .94) / .06, 0, 1) ** 2, .03, 1)); return p + (s1 * (np.cos(a) * sq)[:, None] + s2 * np.sin(a)[:, None]) * (r * q)[:, None]
    return Toppa(nome, sup, 0, 0, 2 * math.pi * r, L[-1], dip, pesi=pesi, us=np.linspace(0, 1, n + 1), vs=np.r_[0, .03, np.linspace(.08, .92, m - 3), .97, 1], chiusa=True)
def gancio(b): z = barraz(b) + .001; y = BARY + .010; return tubo('gancio', [(0, y, z - .002), (0, y + .001, z + .014), (0, y - .002, z + .024), (0, y - .012, z + .029), (0, y - .026, z + .028), (0, y - .036, z + .024)], .0052, dis_acciaio, n=8, m=14, sq=1.5)
ANELLO = lambda b: [0., BARY + .0005, barraz(b) + .0135] # dove sta l'anello del cavo, sotto la curva del gancio
def striscia(nome, P, N, w, off, T0, dip, pesi='pelle', n=None, us=(0, .1, .9, 1)): # fettuccia lungo un cammino sulla superficie
    from scipy.interpolate import PchipInterpolator; P = np.array(P, float); N = unit(np.array(N, float)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = L / L[-1]; f, g = PchipInterpolator(t, P), PchipInterpolator(t, N)
    def sup(u, v, fine=True): p, m = f(v), unit(g(v)); d = unit(f(np.clip(v + .02, 0, 1)) - f(np.clip(v - .02, 0, 1))); s = unit(np.cross(d, m)); e = (.5 - np.abs(u - .5)) * w; return p + s * ((u - .5) * w)[:, None] + m * (off + T0 * tondo(e, .0025))[:, None]
    return Toppa(nome, sup, 0, 0, w, L[-1], dip, pesi=pesi, us=us, vs=np.linspace(0, 1, (n or len(P)) + 1))
def scatola(nome, c, ax, up, L, H, T, dip, pesi='pelle', r=.18): # fibbia: mattoncino smussato appoggiato alla superficie
    c, ax = np.array(c, float), unit(np.array(ax, float)); m = np.array(up, float); m = unit(m - ax * (m @ ax)); s = np.cross(ax, m)
    def sup(u, v, fine=True): e = np.minimum(np.minimum(u, 1 - u) * H, np.minimum(v, 1 - v) * L); return c + ax * ((v - .5) * L)[:, None] + s * ((u - .5) * H)[:, None] + m * (T * tondo(e, r * H))[:, None]
    return Toppa(nome, sup, 0, 0, H, L, dip, pesi=pesi, us=[0, .06, .2, .8, .94, 1], vs=[0, .06, .2, .8, .94, 1])

# ---------- calzari: sezioni del piede dalla punta al tallone e su per la caviglia ----------
def calzare(c, q, alto=.205):
    s = 1 if q == 'L' else -1; w = c.wp('foot' + q, 'toe' + q, 'shin' + q); S = c.liscia(c.V, (w > .4) * 1., 3, .4); m = (w > .35) & (c.V[:, 1] < .30) & c.body; t = c.tri[m[c.tri].all(1)]; rng = np.random.default_rng(3); a, b_, d = S[t[:, 0]], S[t[:, 1]], S[t[:, 2]]; k = rng.random((len(t), 60, 2)); k = np.where(k.sum(2, keepdims=True) > 1, 1 - k, k); N = (a[:, None] + (b_ - a)[:, None] * k[:, :, :1] + (d - a)[:, None] * k[:, :, 1:]).reshape(-1, 3)
    an = c.seg['foot' + q][0]; to = c.seg['toe' + q][1]; f = unit(np.array([to[0] - an[0], 0, to[2] - an[2]])); lat = np.cross([0, 1, 0], f); X = (N - [an[0], 0, an[2]]) @ np.c_[f, [0, 1, 0], lat]  # avanti, su, di lato
    pun, tal = X[:, 0].max(), X[X[:, 1] < .06][:, 0].min(); H = np.array([.108, .150]); M = 28; ring = []; cen = []
    def anello(o, dn, up2, tieni): # piano per o, normale dn; up2: verso "alto" nel piano
        e = ((X[:, :2] - o) @ dn); k = (np.abs(e) < .0055) & tieni(X); Y = np.c_[(X[k][:, :2] - o) @ up2, X[k][:, 2]]; from scipy.spatial import ConvexHull; Y = Y[ConvexHull(Y).vertices]; g = (Y.min(0) + Y.max(0)) / 2; an_ = np.linspace(0, 2 * math.pi, M, endpoint=False) - math.pi; dd = np.c_[np.cos(an_), np.sin(an_)]; E = np.roll(Y, -1, 0) - Y; r = np.full(M, 0.)
        for i in range(M): den = dd[i, 0] * E[:, 1] - dd[i, 1] * E[:, 0]; den = np.where(np.abs(den) < 1e-12, 1e-12, den); tt = ((Y[:, 0] - g[0]) * E[:, 1] - (Y[:, 1] - g[1]) * E[:, 0]) / den; uu = ((Y[:, 0] - g[0]) * dd[i, 1] - (Y[:, 1] - g[1]) * dd[i, 0]) / den; ok = (tt > 0) & (uu >= -1e-6) & (uu <= 1 + 1e-6); r[i] = tt[ok].max() if ok.any() else np.nan
        k = np.isnan(r); r[k] = np.interp(np.where(k)[0], np.where(~k)[0], r[~k], period=M); y = g + dd * r[:, None]; ring.append(np.c_[(o + y[:, :1] * up2), y[:, 1:]]); cen.append(np.r_[o + g[0] * up2, g[1]])
    for x in np.r_[pun - np.array([.004, .011, .022, .040, .062]), np.linspace(pun - .086, H[0] + .008, 2)]: anello(np.array([x, 0.]), np.array([1., 0]), np.array([0., 1]), lambda Z: Z[:, 1] < .13)
    for a_ in np.linspace(85, 5, 9) * D: dn = np.array([np.sin(a_), -np.cos(a_)]) ; up2 = np.array([np.cos(a_), np.sin(a_)]); anello(H, dn, up2, lambda Z: ((Z[:, :2] - H) @ up2) < .02)
    for y in np.linspace(.150, alto, 5)[0:]: anello(np.array([0., y]), np.array([0., -1]), np.array([1., 0]), lambda Z: Z[:, 1] > .09)
    R = np.array(ring)
    for i_, d_ in enumerate((.004, .011, .022, .040)): q_ = 1 - d_ / .046; fl, fa = np.sqrt(1 - q_ ** 2) ** .75, np.sqrt(1 - q_ ** 2) ** .35; m_ = R[i_].mean(0); R[i_, :, 2] = m_[2] + (R[i_, :, 2] - m_[2]) * fl * 1.02; b_y = R[i_, :, 1].min(); R[i_, :, 1] = b_y + (R[i_, :, 1] - b_y) * fa * 1.10
    R = gaussian_filter(np.concatenate([R] * 3, 1), (.55, .8, 0), mode='nearest')[:, M:2 * M]; C = np.array(cen)
    d = R - R.mean(1, keepdims=True); d /= np.linalg.norm(d, axis=2, keepdims=True); np_ = len(ring) - 5; giu = np.arange(len(R))[:, None] < np_; bs = ss(.034, .004, R[:, :, 1]) * giu; R = R + d * (.0060 + .0022 * bs)[:, :, None]; R[:, :, 1] = np.where(giu & (R[:, :, 1] < .010), lerp(R[:, :, 1], -.0125, ss(.010, .001, R[:, :, 1])), R[:, :, 1]); R[:, :, 1] = np.maximum(R[:, :, 1], -.0125)
    tip = R[0].mean(0) + [.004, .001, 0]; R = np.concatenate([np.repeat(tip[None, None], M, 1), R]); R = np.concatenate([R, R[:, :1]], 1); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R.mean(1), axis=0), axis=1).clip(.006))]; L[1:] += .010; vs = L / L[-1]; us = np.linspace(0, 1, M + 1); G = R @ np.c_[f, [0, 1, 0], lat].T + [an[0], 0, an[2]]
    if s < 0: G = G[:, ::-1]
    from scipy.interpolate import RegularGridInterpolator; g = RegularGridInterpolator((vs, us), G, method='linear')
    return Toppa('calzare' + q, lambda u, v, fine=True: g(np.c_[np.clip(v, 0, 1), np.clip(u, 0, 1)]), 0, 0, .27, L[-1], dis_scarpa, us=us, vs=vs, chiusa=True)
# ---------- cappellino ----------
def testa(c):
    e = (c.seg['eyeL'][0] + c.seg['eyeR'][0]) / 2; hd = c.wp('head') > .5; t = c.tri[hd[c.tri].all(1)]; return e, trimesh.Trimesh(c.V, t, process=False)
def berretto(c):
    e, m = testa(c); C = np.array([0, e[1] + .040, e[2] - .088]); ps = np.linspace(-180, 180, 61) * D; fi = np.linspace(-18, 90, 28) * D; PS, FI = np.meshgrid(ps, fi); dr = np.c_[np.sin(PS.ravel()) * np.cos(FI.ravel()), np.sin(FI.ravel()), np.cos(PS.ravel()) * np.cos(FI.ravel())]; O = np.tile(C, (len(dr), 1)); loc, ir, _ = m.ray.intersects_location(O + dr * .4, -dr, multiple_hits=False); r = np.full(len(dr), np.nan); r[ir] = np.linalg.norm(loc - C, axis=1); r = r.reshape(PS.shape); r[:, -1] = r[:, 0]
    r = np.where(np.abs(dr[:, 0].reshape(PS.shape)) > .97, np.nan, r); 
    for i in range(len(r)): k = np.isnan(r[i]); r[i, k] = np.interp(ps[k], ps[~k], r[i, ~k])
    r = np.minimum(r, np.percentile(r, 95)); r = gaussian_filter(np.hstack([r[:, :-1]] * 3), (2., 2.2), mode='nearest')[:, 60:121]; fr = np.exp(-(PS / 1.0) ** 2); r += .0085 + .0015 * fr + .007 * fr * ss(5 * D, 40 * D, FI) + .002 * ss(10 * D, 60 * D, FI); kp = ss(66 * D, 86 * D, FI); r = r * (1 - kp) + r[-4:].mean() * kp; f = RectBivariateSpline(fi, ps, r, kx=3, ky=3)
    orlo = lambda p: lerp(-12.5, 5.5, (np.cos(p) + 1) / 2) * D # dietro scende sulla nuca
    def pt(p, a, o=0.): p = (p + math.pi) % (2 * math.pi) - math.pi; rr = f.ev(a, p) + o; return C + np.c_[rr * np.sin(p) * np.cos(a), rr * np.sin(a), rr * np.cos(p) * np.cos(a)]
    def sup(u, v, fine=True): p = (u * 2 - 1) * math.pi; a0 = orlo(p); a = lerp(a0, 89.6 * D, v); return pt(p, a)
    cup = Toppa('berretto', sup, 0, 0, .60, .175, dis_berretto, pesi='head', us=np.linspace(0, 1, 37), vs=[0, .04, .12, .21, .30, .39, .48, .57, .66, .74, .82, .89, .95, .985, 1])
    am = 63 * D; ln = .070
    def vis(u, v, fine=True): # sopra e sotto: v 0..5 sopra dal bordo del berretto alla punta, poi torna sotto
        p = (u * 2 - 1) * am; k = np.abs(u * 2 - 1); q = np.where(v < .5, v * 2, 2 - v * 2); bs = pt(p, orlo(p) + 1.0 * D, -.001); L = ln * np.power(np.clip(1 - k ** 2.6, 0, 1), .62) + .002; out = np.c_[np.sin(p) * .42, 0 * p, np.cos(p)]; out = unit(out); g = bs + out * (q * L)[:, None]; g[:, 1] += -.007 * q * L / ln - .008 * q * q * L / ln - .014 * k * k * np.minimum(1, q * 1.2) * np.sqrt(L / ln) + np.where(v < .5, .0012, -.0012) * ss(0, .1, 1 - q); return g
    vz = Toppa('visiera', vis, 0, 0, .23, .150, dis_visiera, pesi='head', us=np.r_[0, .02, .06, np.linspace(.12, .88, 13), .94, .98, 1], vs=[0, .12, .28, .42, .49, .5, .51, .58, .75, 1])
    bt = pt(np.array([0.]), np.array([89.9 * D]))[0]; bott = Toppa('bottone', lambda u, v, fine=True: bt + np.c_[np.cos(u * 6.2832) * .0085 * np.sin((1 - v) * 1.5708), .0045 * np.cos((1 - v) * 1.5708) - .0008, -np.sin(u * 6.2832) * .0085 * np.sin((1 - v) * 1.5708)], 0, 0, .05, .012, dis_berretto, pesi='head', us=np.linspace(0, 1, 9), vs=[0, .5, 1], chiusa=True)
    return [cup, vz, bott], pt, orlo, C, e
