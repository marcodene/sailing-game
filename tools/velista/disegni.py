# 5. Che cosa c'e' disegnato su ogni pezzo: colore (lineare), ruvidita', metallo, rilievo fine in metri, e dove va la tinta della barca (g: giubbino, a: accento). Calcolato punto per punto, in metri veri.
import numpy as np, math, cv2
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
lerp = lambda a, b, t: a + (b - a) * t
gauss = lambda x, s: np.exp(-(x / s) ** 2)
def n3(p, seme=0): # rumore morbido 0..1 in tre dimensioni
    p = np.asarray(p, float) + seme * 17.31; i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f)
    def h(a, b, c): x = (i[:, 0] + a) * 374761393 + (i[:, 1] + b) * 668265263 + (i[:, 2] + c) * 2147483647 + seme * 1274126177; x = (x ^ (x >> 13)) * 1274126177; x = x ^ (x >> 16); return (x & 0xffff) / 65535.
    L = lerp; X, Y, Z = f.T; return L(L(L(h(0,0,0), h(1,0,0), X), L(h(0,1,0), h(1,1,0), X), Y), L(L(h(0,0,1), h(1,0,1), X), L(h(0,1,1), h(1,1,1), X), Y), Z)
def fbm(P, f, n=4, seme=0):
    o = np.zeros(len(P)); a = 1.; s = 0.
    for k in range(n): o += a * n3(P * f, seme + k); s += a; a *= .5; f *= 2.03
    return o / s
class Q: # i punti da dipingere di un pezzo
    def __init__(self, **k): self.__dict__.update(k)
def foglio(q, c=.03, r=.7, m=0.): n = len(q.P); return dict(c=np.tile(np.broadcast_to(np.asarray(c, float), 3), (n, 1)).copy(), r=np.full(n, float(r)), m=np.full(n, float(m)), h=np.zeros(n), g=np.zeros(n), a=np.zeros(n))
def tinta(o, k, c=None, r=None, h=0., g=None, a=None, m=None): # stende sopra con copertura k
    k = np.clip(k, 0, 1)
    if a is not None and np.ndim(a) == 0 and a == 1.: # zona d'accento: il gioco moltiplica colore e tinta. Sul bordo il colore scende invece di mescolare le due tinte, altrimenti resta un filo chiaro
        s = k > .02; o['c'][s] = lerp(.30, 1., k[s])[:, None]; o['a'][s] = 1.; o['g'][s] = 0.; c = a = g = None
    if g is not None and np.ndim(g) == 0 and g == 0. and c is not None and np.mean(c) < .2: # dal giubbino a un bordo scuro: stessa cosa
        s = o['g'] > .5; p = s & (k <= .9); d = s & (k > .9); C_ = np.broadcast_to(np.asarray(c, float), o['c'].shape); o['c'][p] = lerp(o['c'][p], .10, k[p][:, None]); o['c'][d] = C_[d]; o['g'][d] = 0.; q = np.where(s, 0., k); o['c'] = o['c'] * (1 - q[:, None]) + C_ * q[:, None]; o['g'] = np.where(s, o['g'], o['g'] * (1 - k)); c = g = None
    if c is not None: o['c'] = o['c'] * (1 - k[:, None]) + np.broadcast_to(np.asarray(c, float), 3) * k[:, None] if np.ndim(c) < 2 else o['c'] * (1 - k[:, None]) + c * k[:, None]
    for n, v in (('r', r), ('g', g), ('a', a), ('m', m)):
        if v is not None: o[n] = o[n] * (1 - k) + v * k
    o['h'] = o['h'] + h * k; return o
def punti(d, l, passo=.0042, pieno=.62, sp=.0007): # cucitura: d distanza dalla riga, l lunghezza lungo la riga
    x = np.abs((l / passo) % 1 - .5) * 2; return gauss(d, sp) * ss(pieno + .16, pieno - .16, x)
def cucito(o, d, l, filo=.16, sp=.0007, fondo=1.): k = punti(d, l, sp=sp); o['h'] -= .00045 * gauss(d, .0016) * fondo; o['h'] += .00035 * k; return tinta(o, k * .9, c=np.full(3, filo), r=.6)
def tela(o, P, f=1500., k=.00006): o['h'] += k * (n3(P * f, 3) - .5); return o
def bordo(e, w=.0060): return ss(w + .0006, w - .0006, e)
def rett(s, t, s0, s1, t0, t1, rc=.008): qx = np.abs(s - (s0 + s1) / 2) - (s1 - s0) / 2 + rc; qy = np.abs(t - (t0 + t1) / 2) - (t1 - t0) / 2 + rc; return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - rc # <0 dentro
def sporco(o, P, k=.12): n = fbm(P, 9., 4, 11); o['c'] *= (1 - k * ss(.45, .75, n))[:, None]; o['c'] *= (.94 + .12 * n3(P * 60, 5))[:, None]; o['r'] = np.clip(o['r'] + .10 * (n3(P * 38, 8) - .5), .05, 1); return o
CREMA = np.array([.80, .80, .79]); NERO = np.array([.028, .029, .032]); GRIGIO = np.array([.085, .088, .095]); RIFL = np.array([.50, .52, .54])
def imbottito(q, solchi, e): # gommapiuma foderata: bordo nero, solchi trapuntati, grinze vicino alle cuciture
    o = foglio(q, CREMA, .62); o['g'][:] = 1; s = solchi; o['c'] *= (1 - .20 * s ** 1.5)[:, None]; g = n3(np.c_[q.s * 95, q.t * 95, 0 * q.s], 2) - .5; vic = np.clip(s * 1.6, 0, 1) + .9 * gauss(e - .010, .009); o['h'] += .0011 * g * np.clip(vic, 0, 1); o['h'] += .0016 * (fbm(np.c_[q.s, q.t, 0 * q.s], 16., 3, 6) - .5); b = bordo(e, .0066); tinta(o, b, c=NERO, r=.72, g=0., h=.0007); cucito(o, e - .0085, q.s + q.t, .20); return tela(o, q.P)
def dis_davanti(q):
    s, t, k = q.s, q.t, np.abs(q.u * 2 - 1); o = imbottito(q, q.solchi(q.u, q.v), q.e); lat = k > .39
    for z, m, l in ((( k - .39) * q.w / 2, np.ones_like(k), t), ((q.v - .335) * q.h, ss(.40, .43, k), s), ((q.v - .640) * q.h, ss(.40, .43, k), s), ((q.v - .52) * q.h, ss(.38, .35, k), s)): cucito(o, np.where(m > .5, np.abs(z) - .0062, 9), l, .22)
    r = rett(s, t, -.050, .050, .026, .132, .010); pk = ss(.0006, -.0006, r); o['h'] += .0012 * ss(.0012, -.0012, r); o['c'] *= (1 - .10 * pk)[:, None]; cucito(o, r + .0040, s + t, .22); z = np.where(np.abs(s) < .043, t - .112, 9); tinta(o, ss(.0052, .0044, np.abs(z)), c=NERO, r=.6, g=0., h=-.0006); d = ss(.0021, .0014, np.abs(z)) * (np.abs((s / .0022) % 1 - .5) < .3); tinta(o, d, c=(.20, .20, .21), r=.35, h=.0008); p = rett(s, t, .036, .046, .0985, .1155, .002); tinta(o, ss(.0004, -.0004, p), c=(.10, .10, .11), r=.4, h=.0015) # tasca con cerniera
    p = rett(s, t, -.036, .036, .1545, .1620, .002); tinta(o, ss(.0004, -.0004, p), c=RIFL, r=.30, g=0., h=.0002) # nastro riflettente
    return sporco(o, q.P, .10)
def dis_davanti_doghe(q): # tre canali orizzontali, tasca piatta sul fianco, striscia riflettente in alto
    s, t, k = q.s, q.t, np.abs(q.u * 2 - 1); o = imbottito(q, q.solchi(q.u, q.v), q.e)
    for z in q.doghe: cucito(o, np.abs(q.quota(q.u, q.v) - z) - .0066, s, .22)
    r = rett(s, t, .030, .108, .076, .122, .006); o['h'] += .0009 * ss(.0010, -.0010, r); cucito(o, r + .0032, s + t, .22); tinta(o, ss(.0032, .0026, np.abs(t - .1165)) * ss(.0004, -.0004, rett(s, t, .034, .104, .110, .124, .002)), c=NERO, r=.6, g=0., h=.0008); a = rett(s, t, .098, .106, .104, .119, .002); tinta(o, ss(.0004, -.0004, a), c=GRIGIO, r=.5, g=0., h=.0012)
    p = rett(np.abs(s), t, .070, .079, .222, .252, .002); tinta(o, ss(.0004, -.0004, p), c=RIFL, r=.30, g=0., h=.0002); return sporco(o, q.P, .10)
def dis_schiena_doghe(q):
    s, t, k = q.s, q.t, np.abs(q.u * 2 - 1); o = imbottito(q, q.solchi(q.u, q.v), q.e)
    for z, l, m in (((k - .40) * q.w / 2, t, k > -1), ((q.v - .50) * q.h, s, k < .37), ((q.v - .36) * q.h, s, k > .43)): cucito(o, np.where(m, np.abs(z) - .0066, 9), l, .22)
    p = np.abs(t - .262 + .10 * s * s); tinta(o, ss(.0068, .0062, p) * (np.abs(s) < .052), c=RIFL, r=.30, g=0., h=.0002); return sporco(o, q.P, .10)
def dis_schiena(q):
    s, t, k = q.s, q.t, np.abs(q.u * 2 - 1); o = imbottito(q, q.solchi(q.u, q.v), q.e)
    for z, l in ((k * q.w / 2, t), ((q.v - .32 - .03 * k) * q.h, s), ((q.v - .63 - .04 * k) * q.h, s)): cucito(o, np.abs(z) - .0066, l, .22)
    p = np.abs(t - .272 + .10 * s * s); tinta(o, ss(.0068, .0062, p) * (np.abs(s) < .062) * (np.abs(s) > .012), c=RIFL, r=.30, g=0., h=.0002); return sporco(o, q.P, .10)
def dis_bretella(q): o = foglio(q, NERO * 1.7, .78); e = q.e; o['h'] += .00025 * (np.abs(((q.s + q.t) / .0032) % 1 - .5) + np.abs(((q.s - q.t) / .0032) % 1 - .5)) * ss(.008, .010, e); tinta(o, bordo(e, .0050), c=NERO, r=.6, h=.0004); cucito(o, e - .0072, q.t, .13); tinta(o, ss(.0016, .0011, np.abs(np.abs(q.s) - .0205)), c=(1, 1, 1), r=.6, a=1., h=.0003); return sporco(tela(o, q.P), q.P, .08)
def dis_fianco(q): # rete elastica a nido d'ape con due fettucce
    o = foglio(q, NERO * 1.7, .80); a, b = q.s / .0052, q.t / .0045; a = a + .5 * (np.floor(b) % 2); d = np.hypot((a % 1) - .5, (b % 1) - .5); o['h'] += .00055 * ss(.22, .40, d); o['c'] *= (.55 + .6 * ss(.18, .36, d))[:, None]; o['h'] += .0012 * (fbm(np.c_[q.s * .5, q.t * 1.6, 0 * q.s], 30., 3, 4) - .5); cucito(o, np.minimum(q.t, q.h - q.t) - .010, q.s, .14); return sporco(o, q.P, .06)
def dis_nastro(q): o = foglio(q, NERO * 1.9, .58); o['h'] += .00022 * np.sin(q.t / .0021 * 6.283) + .00018 * np.sin(q.s / .0030 * 6.283); o['c'] *= (1 + .20 * np.sin(q.t / .0021 * 6.283))[:, None]; tinta(o, ss(.0030, .0022, .5 * q.w - np.abs(q.s)), c=NERO, r=.55); return sporco(o, q.P, .08)
def dis_fibbia(q): o = foglio(q, (.022, .022, .024), .34); r = rett(q.s, q.t, -.33 * q.w, .33 * q.w, .24 * q.h, .76 * q.h, .002); tinta(o, ss(.0004, -.0004, r), c=(.012, .012, .013), r=.5, h=-.0010); return o
def dis_fascia(q):
    o = foglio(q, NERO * 2.4, .74); f = (q.v - .5) * q.w2; o['h'] += .00020 * (np.sin(q.x * 2900) * np.sin(q.t * 2900)); e = q.e; tinta(o, bordo(e, .0070), c=NERO, r=.6, h=.0005); cucito(o, e - .0095, q.t, .16)
    for a in (-.30, -.155, 0., .155, .30): cucito(o, np.where(np.abs(q.x) < .5 * q.alt - .014, np.abs(f - a) - .0024, 9), q.x, .14); o['h'] -= .0014 * gauss(f - a, .0045) * ss(.010, .022, e)
    tinta(o, ss(.0022, .0016, np.abs(e - .0165)), c=(1, 1, 1), r=.6, a=1., h=.0003); o['h'] += .0014 * (fbm(q.P, 22., 3, 6) - .5); return sporco(o, q.P, .10)
def dis_pettorina(q): o = foglio(q, NERO * 1.9, .70); e = q.e; tinta(o, bordo(e, .0060), c=NERO * .8, r=.55, h=.0005); cucito(o, e - .0085, q.s + q.t, .15); o['h'] += .00020 * (np.sin(q.s * 2900) * np.sin(q.t * 2900)); return sporco(o, q.P, .08)
def dis_acciaio(q): o = foglio(q, (.40, .40, .395), .30, 1.); g = n3(np.c_[q.s * 900, q.t * 60, 0 * q.s], 4); o['r'] += .14 * (g - .5) + .18 * ss(.55, .8, fbm(q.P, 60., 3, 9)); o['c'] *= (.86 + .2 * g)[:, None]; return o
def dis_scarpa(q): # u .5 collo del piede, 0 e 1 centro suola; y vera per suola e fascia
    y = q.P[:, 1]; av = q.P[:, 2]; o = foglio(q, NERO * q.stile.get('calzari', 2.1), .76); o['h'] += .0008 * (fbm(q.P, 40., 3, 2) - .5) + .00008 * n3(q.P * 1700, 1); co = np.abs(q.u - .5) * 2; f = ss(.0135, .0125, y); tinta(o, f, c=(.060, .062, .066), r=.62, h=.0010); o['h'] += f * .0004 * np.sin(q.P[:, 0] * 1800 + q.P[:, 2] * 1800); sb = ss(-.0118, -.0122, y); tinta(o, sb, c=(.10, .102, .108), r=.70); o['h'] -= sb * .0016 * ss(.30, .10, np.abs(((q.t + .010 * np.sin(q.u * 40)) / .0095) % 1 - .5))
    pun = ss(.050, .046, q.t) * ss(.0125, .0135, y); tinta(o, pun, c=(.048, .050, .054), r=.60, h=.0007); cucito(o, np.where(y > .014, q.t - .053, 9), q.u * .22, .14)
    l = (co < .30) & (q.t > .070) & (q.t < .175); tinta(o, np.where(l, ss(.30, .285, co), 0), c=NERO * .85, r=.7, h=-.0005) # linguetta e lacci
    for i in range(6): z = q.t - (.080 + .017 * i) - .010 * co * (1 if i % 2 else -1) * np.sign(q.u - .5); tinta(o, ss(.0024, .0016, np.abs(z)) * (co < .27), c=(.20, .205, .21), r=.6, h=.0016); tinta(o, ss(.0036, .0028, np.hypot(q.t - .080 - .017 * i, (co - .31) * .11)), c=(.10, .10, .105), r=.4, h=.0006)
    cucito(o, np.where((q.t > .066) & (q.t < .19), (co - .355) * .11, 9), q.t, .15); s = np.abs(q.t - .235); tinta(o, ss(.0160, .0152, s), c=NERO * 1.1, r=.55, h=.0014); cucito(o, s - .0135, q.u * .24, .14); tinta(o, ss(.0160, .0152, s) * ss(.24, .20, np.abs(q.u - .70) * 2) * ss(.0030, .0022, np.abs(s - .0075)), c=(1, 1, 1), r=.5, a=1.); e = q.h - q.t; tinta(o, bordo(e, .0070), c=NERO * .8, r=.6, h=.0006); cucito(o, e - .010, q.u * .24, .13); return sporco(o, q.P, .16)
BLU_ = np.array([.020, .029, .062])
def dis_berretto(q):
    BLU, FI = np.array(q.stile.get('cappello', BLU_)), q.stile.get('filo', .055); o = foglio(q, BLU, .82); p = (q.u * 6) % 1; d = np.minimum(p, 1 - p) / 6 * .60 * np.sqrt(np.clip(1 - q.v ** 2, .003, 1)); o['h'] -= .0007 * gauss(d, .0016) * ss(1, .97, q.v); cucito(o, np.where(q.v < .96, d - .0042, 9), q.t, FI); o['h'] += .00012 * np.sin((q.u * .60 + q.t) * 3300) + .0020 * (fbm(q.P, 17., 3, 3) - .5); cucito(o, q.t - .026, q.u * .6, FI); cucito(o, q.t - .004, q.u * .6, FI); eo = np.hypot((np.abs(p - .5)) / 6 * .60 * np.sqrt(np.clip(1 - q.v ** 2, .01, 1)), q.t - .122); tinta(o, ss(.0046, .0040, eo), c=BLU * .6, r=.6, h=.0004); tinta(o, ss(.0020, .0014, eo), c=(.003, .003, .004), r=.9, h=-.0012); sale = ss(.55, .8, fbm(q.P * [1, 2.5, 1], 40., 4, 7)) * gauss(q.t - .030, .010); tinta(o, sale * .05, c=(.35, .36, .37)); return sporco(o, q.P, .14)
def dis_visiera(q):
    BLU, FI = np.array(q.stile.get('cappello', BLU_)), q.stile.get('filo', .055); o = foglio(q, BLU, .82); su = q.v < .5; k = np.where(su, q.v * 2, 2 - q.v * 2) * .070; cu = np.abs(q.u * 2 - 1); d = np.minimum(.070 - k, (1 - cu) * .115); 
    for i in range(6): cucito(o, d - .004 - .0105 * i, q.u * .23, FI)
    o['h'] += .00012 * np.sin((q.s + q.t) * 3300); o['c'] = np.where(su[:, None], o['c'], o['c'] * q.stile.get('sottovisiera', .75)); return sporco(o, q.P, .12)
def capello(q): # ciocche: sei varianti affiancate, fili nel verso della lunghezza
    x, y = q.u * 72, 1 - q.v; w = .35 * np.sin(y * 5 + np.floor(q.u * 6) * 2.1); a = n3(np.c_[(x + w) * 3.1, y * 2.2, 0 * x], 1); b = n3(np.c_[(x + w) * 7.7, y * 3.5, 0 * x], 2); f = .6 * a + .4 * b; o = foglio(q, q.stile.get('capelli', (.080, .043, .020)), .56); o['c'] *= (.42 + 1.35 * f)[:, None]; o['c'] = lerp(o['c'], o['c'] * [1.35, 1.25, 1.05], (ss(.62, .85, b) * .6)[:, None]); o['h'] += .0010 * f; o['r'] += .20 * (.5 - f); return o
