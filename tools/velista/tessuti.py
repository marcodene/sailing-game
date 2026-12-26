# 6. Quello che si dipinge sulla maglia del corpo: muta con le grinze vere, guanti, calzoncino, pelle, occhi
from disegni import *
from base import *
from scipy.spatial import cKDTree
D = math.pi / 180
# ---------- grinze: si piega il corpo come sta di solito a bordo, si guarda dove il tessuto si accorcia, e li' nascono pieghe di traverso
def piega_corpo(c):
    R = {}; inv = {}; par = {'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
    for q in 'LR': par.update({'clav'+q: 'chest', 'uarm'+q: 'clav'+q, 'farm'+q: 'uarm'+q, 'ftw'+q: 'farm'+q, 'hand'+q: 'farm'+q, 'thigh'+q: 'hips', 'shin'+q: 'thigh'+q, 'foot'+q: 'shin'+q, 'toe'+q: 'foot'+q, 'uaw'+q: 'uarm'+q})
    loc = {'spine': ((1, 0, 0), 12), 'chest': ((1, 0, 0), 14)}
    for q, s in (('L', 1), ('R', -1)): u = unit(c.seg['uarm'+q][1] - c.seg['uarm'+q][0]); f = unit(c.seg['farm'+q][1] - c.seg['farm'+q][0]); loc.update({'uarm'+q: ((.5, 0, -s * 1.), 34), 'farm'+q: (np.cross(u, f), 48), 'thigh'+q: ((-1, 0, 0), 62), 'shin'+q: ((1, 0, 0), 78), 'foot'+q: ((-1, 0, 0), 14), 'clav'+q: ((0, 0, -s * 1.), 6)})
    G = {}
    def mondo(b):
        if b in G: return G[b]
        A = mondo(par[b]) if b in par else np.eye(4); M = np.eye(4)
        if b in loc: ax, an = loc[b]; r = ruota(ax, an * D); p = c.seg[b][0]; M[:3, :3] = r; M[:3, 3] = p - r @ p
        G[b] = A @ M; return G[b]
    out = np.zeros((len(c.V), 3)); 
    for i, b in enumerate(BX):
        w = c.Wp[:, i]
        if w.max() <= 0: continue
        n = b if b in par or b == 'hips' else ('hand' + b[-1] if b[-1] in 'LR' and b[:2] in ('f2','f3','f4','f5','th') else b); M = mondo(n) if (n in par or n == 'hips') else mondo('head'); out += w[:, None] * (c.V @ M[:3, :3].T + M[:3, 3])
    return out
def campo_pieghe(c, S, T): # tensore di accorciamento per vertice, lisciato
    D_ = piega_corpo(c); a, b, d = T.T; e1, e2 = S[b] - S[a], S[d] - S[a]; f1, f2 = D_[b] - D_[a], D_[d] - D_[a]; u = unit(e1); n = unit(np.cross(e1, e2)); v = np.cross(n, u); M = np.stack([np.stack([(e1 * u).sum(1), (e2 * u).sum(1)], 1), np.stack([(e1 * v).sum(1), (e2 * v).sum(1)], 1)], 1); Mi = np.linalg.inv(M + np.eye(2) * 1e-9); F = np.stack([f1, f2], 2) @ Mi; C = np.transpose(F, (0, 2, 1)) @ F; w, E = np.linalg.eigh(C); k = np.clip(1 - np.sqrt(np.maximum(w[:, 0], 1e-6)), 0, .8); d3 = u * E[:, 0, :1] + v * E[:, 1, :1]; X = np.zeros((len(S), 3, 3)); A = np.linalg.norm(np.cross(e1, e2), axis=1); [np.add.at(X, T[:, j], (k * A)[:, None, None] * d3[:, :, None] * d3[:, None, :]) for j in range(3)]; Z = np.zeros(len(S)); [np.add.at(Z, T[:, j], A) for j in range(3)]; X /= np.maximum(Z, 1e-12)[:, None, None]; X = c.liscia(X.reshape(-1, 9), np.ones(len(S)), 4, .5).reshape(-1, 3, 3); w, E = np.linalg.eigh(X); return w[:, 2], E[:, :, 2]
class Grinze:
    def __init__(s, P, N, k, d, rng, lam=(.021, .034), raggio=.026): s.kd = cKDTree(P); s.P, s.N, s.k, s.d = P, N, k, d; s.f = 1 / rng.uniform(*lam, len(P)); s.ph = rng.uniform(0, 6.283, len(P)); s.R = raggio
    def h(s, X, NX, m=22):
        o = np.zeros(len(X)); A = np.zeros(len(X))
        for i in range(0, len(X), 150000):
            x, n = X[i:i + 150000], NX[i:i + 150000]; dd, j = s.kd.query(x, k=m); w = np.exp(-(dd / s.R) ** 2 * 1.6) * np.clip((s.N[j] * n[:, None]).sum(2), 0, 1); ref = s.d[j[:, 0]]; dj = s.d[j]; sg = np.sign((dj * ref[:, None]).sum(2)); sg[sg == 0] = 1; fa = 2 * math.pi * s.f[j] * ((dj * sg[:, :, None]) * (x[:, None] - s.P[j])).sum(2) + s.ph[j] * sg; kk = (s.k[j] * w).sum(1) / np.maximum(w.sum(1), 1e-9); G = (w * np.exp(1j * fa)).sum(1); fase = np.angle(G); co = np.abs(G) / np.maximum(w.sum(1), 1e-9); o[i:i + 150000] = (1 - np.abs(np.cos(fase / 2)) ** 1.0) * ss(.05, .45, co); A[i:i + 150000] = kk
        return o, A
def lungo(P, A, B, ref): # attorno a un arto: angolo rispetto a ref, raggio, posizione 0..1
    u = unit(B - A); e = unit(np.array(ref, float) - u * (u @ np.array(ref, float))); f = np.cross(u, e); r = P - A; t = r @ u; r = r - np.outer(t, u); return np.arctan2(r @ f, r @ e), np.linalg.norm(r, axis=1), t / np.linalg.norm(B - A)
def dis_muta(q, c, G, cuc): # cuc: albero dei punti di cucitura
    spalle = c.stile.get('muta') == 'spalle'; P, N = q.P, q.N; o = foglio(q, NERO * c.stile.get('nero', 1.75), .72); w, A = G.h(P, N); amp = (.0054 * ss(.04, .34, A) + .0009) * (1. if c.stile.get('trapezio', True) else 1 - .55 * ss(.5, .8, q.W[:, [jx['hips'], jx['spine'], jx['chest']]].sum(1))); liv = .35 + .9 * n3(P * 11, 21); o['h'] += w * amp * np.clip(liv, 0, 1.25); o['h'] += .0011 * (fbm(P, 26., 3, 2) - .5) + .00007 * (n3(P * 1500, 3) - .5); o['c'] *= (1 - .22 * w * ss(.10, .4, A))[:, None]
    for s, sg in (('L', 1), ('R', -1)):
        lato = P[:, 0] * sg > .0; W = q.W; arm = W[:, jx['uarm'+s]] + W[:, jx['farm'+s]] + W[:, jx['ftw'+s]] + W[:, jx['sho'+s]] + W[:, jx['elb'+s]] + W[:, jx['clav'+s]]; leg = W[:, jx['thigh'+s]] + W[:, jx['shin'+s]] + W[:, jx['knee'+s]] + W[:, jx['hip'+s]]
        # pannelli grigi sotto il braccio e dentro la gamba, riga d'accento all'esterno
        for (a, b), W_, ref, larg in ((c.seg['uarm'+s], arm, (0, 1, 0), .0095), (c.seg['farm'+s], arm, (0, 1, 0), .0080)):
            th, r, t = lungo(P, a, b, np.array(ref, float) + [sg * .5, 0, 0]); k = lato * (W_ > .45) * (t > -.35) * (t < 1.05); primo = (t < 1.0) if larg > .009 else (t > 0.0); g = np.abs(th) * r; ini = (ss(.20, .21, t) if larg > .009 else 1.) * (0. if spalle and larg > .009 else 1.); tinta(o, ss(larg + .0006, larg - .0006, g) * k * primo * ini, c=(1, 1, 1), r=.62, a=1.); cucito(o, np.where(k * primo * ini > .5, np.abs(g - larg) - .0004, 9), t * .3, .17, .0006); sotto = (np.abs(np.abs(th) - math.pi) - .80) * r; tinta(o, ss(.0006, -.0006, sotto) * k * primo, c=GRIGIO * .72, r=.80); cucito(o, np.where(k * primo > 0, sotto, 9), t * .3, .17)
        for (a, b), (t0, t1), larg in ((c.seg['thigh'+s], (.12, 1.0), .0125), (c.seg['shin'+s], (0., .84), .0105)):
            th, r, t = lungo(P, a, b, (sg, 0, 0)); k = (leg > .5) * lato * (t > t0) * (t <= t1) if larg > .012 else (leg > .5) * lato * (t > t0) * (t < t1); g = np.abs(th + .12) * r; tinta(o, ss(larg + .0006, larg - .0006, g) * k, c=(1, 1, 1), r=.62, a=1.); cucito(o, np.where(k, np.abs(g - larg) - .0004, 9), t * .47, .17, .0006); th2, _, _ = lungo(P, a, b, (-sg, 0, -.55)); dn = (np.abs(th2) - .62) * r; tinta(o, ss(.0006, -.0006, dn) * k, c=GRIGIO * .72, r=.80); cucito(o, np.where(k, dn, 9), t * .47, .17)
        K = c.seg['shin'+s][0]; dx, dy = (P[:, 0] - K[0]) * 1.0, P[:, 1] - K[1] - .010; kn = np.abs(dx / .056) ** 3 + np.abs(dy / .094) ** 3; k = lato * (leg > .5) * (N[:, 2] > -.05); tinta(o, ss(1.03, .97, kn) * k, c=(.050, .052, .056), r=.55, h=.0011); a_, b_ = dx / .0085, dy / .0074; a_ = a_ + .5 * (np.floor(b_) % 2); hx = np.maximum(np.abs((a_ % 1) - .5), np.abs((b_ % 1) - .5)); o['h'] += .0009 * ss(.46, .36, hx) * ss(1.0, .9, kn) * k; cucito(o, np.where(k, (kn ** (1 / 3) - 1.045) * .070, 9), dx + dy, .17) # ginocchiere gommate
        w1 = (c.seg['farm'+s][1] - P) @ unit(c.seg['farm'+s][1] - c.seg['farm'+s][0]); cucito(o, np.where(lato * (arm > .5), w1 - .030, 9), P[:, 1] + P[:, 2], .17)
    if spalle: # la manica di sopra e' tutta d'accento, dal raglan a meta' braccio, col bordo tagliato di sbieco
        for s, sg in (('L', 1), ('R', -1)):
            W = q.W; arm = W[:, jx['uarm'+s]] + W[:, jx['farm'+s]] + W[:, jx['ftw'+s]] + W[:, jx['sho'+s]] + W[:, jx['elb'+s]]; th, r, t = lungo(P, *c.seg['uarm'+s], (0, 1, 0)); r0 = ((np.abs(P[:, 0]) - .075) * .21 + (P[:, 1] - 1.585) * .10) / .2326; su = np.where(P[:, 1] > 1.36, r0, np.where(arm > .5, .05, -.05)); fine = (.60 + .13 * np.cos(th) - t) * .29; k = (P[:, 0] * sg > 0) * ((arm > .35) | (P[:, 1] > 1.36)); tinta(o, k * ss(-.0004, .0004, su) * ss(-.0004, .0004, fine), c=(1, 1, 1), r=.66, a=1.); cucito(o, np.where(k * (arm > .4) > 0, fine, 9), th * r, .17)
    ra = np.where(P[:, 1] > 1.36, ((np.abs(P[:, 0]) - .075) * .21 + (P[:, 1] - 1.585) * .10) / .2326, 9); k = ss(.0036, .0028, np.abs(ra)); o['h'] += .00035 * k - .0006 * gauss(ra, .0011); o['c'] *= (1 + .55 * k * ss(.0006, .0012, np.abs(ra)))[:, None] # cucitura raglan, dal collo all'ascella
    co = q.at['collo']; tinta(o, ss(.0072, .0066, np.abs(co)), c=NERO * .8, r=.55, h=.0006); cucito(o, co - .0095, P[:, 0] * 2 + P[:, 2], .15); z = np.where((P[:, 2] < .02) & (P[:, 1] > 1.40), np.abs(P[:, 0]), 9); tinta(o, ss(.0095, .0085, z), c=NERO * .9, r=.6, h=.0009); tinta(o, ss(.0030, .0022, z) * (np.abs((P[:, 1] / .0026) % 1 - .5) < .32), c=(.10, .10, .11), r=.35, h=.0007); return sporco(o, P, .12) # cerniera dietro il collo
def dis_pantaloncini(q, c, G): # neoprene grigio scuro, gomma dove si struscia sul bordo, riga d'accento sul fianco
    P, N = q.P, q.N; o = foglio(q, c.stile.get('pantaloncini', (.058, .060, .066)), .76); w, A = G.h(P, N); o['h'] += w * (.0048 * ss(.05, .32, A) + .0008); o['h'] += .0012 * (fbm(P, 24., 3, 2) - .5) + .00008 * (n3(P * 1500, 3) - .5); gomma = np.zeros(len(P)); bordi = np.full(len(P), 9.)
    for s, sg in (('L', 1), ('R', -1)):
        a, b = c.seg['thigh' + s]; lato = P[:, 0] * sg > 0; l = c.CORTI - q.at['fondo']; th, r, t = lungo(P, a, b, (0, 0, -1)); d = np.where(l > -.01, (np.abs(th + sg * .10) - .92) * r, np.hypot(np.maximum(0, np.abs(P[:, 0]) - .085), 0) - .040) ; d = np.maximum(d, np.where(P[:, 2] < .03, -1, 1)); d = np.maximum(d, P[:, 1] - 1.000); d = np.maximum(d, .030 - q.at['fondo']); k = lato * ss(.0006, -.0006, d); gomma = np.maximum(gomma, k); bordi = np.where(lato, np.abs(d), bordi)
        th2, r2, _ = lungo(P, a, b, (sg, 0, .10)); g = np.where(l > -.05, np.abs(th2) * r2, 9); riga = lato * ss(.0112, .0100, g) * (q.at['vita'] > .034) * (q.at['fondo'] > .024); tinta(o, riga, c=(1, 1, 1), r=.62, a=1.); cucito(o, np.where(lato * (q.at['vita'] > .034) * (q.at['fondo'] > .024), np.abs(g - .0110) - .0004, 9), l, .20, .0006)
    tinta(o, gomma, c=(.030, .031, .034), r=.58, h=.0007); a_, b_ = P[:, 0] / .0078, (P[:, 1] + P[:, 2] * .4) / .0068; a_ = a_ + .5 * (np.floor(b_) % 2); hx = np.maximum(np.abs((a_ % 1) - .5), np.abs((b_ % 1) - .5)); o['h'] += .0008 * ss(.46, .34, hx) * gomma; cucito(o, bordi - .0040, P[:, 0] * 1.3 + P[:, 1] + P[:, 2], .20)
    v = q.at['vita']; tinta(o, ss(.0305, .0297, v), c=NERO * 1.2, r=.70, h=.0009); o['h'] += ss(.0305, .0297, v) * .00045 * np.sin(v / .0024 * 6.283); cucito(o, v - .0335, np.arctan2(P[:, 0], P[:, 2]) * .15, .20); e = q.at['fondo']; tinta(o, ss(.0040, .0034, e), c=NERO * .9, r=.6, h=.0004); cucito(o, e - .0200, P[:, 0] + P[:, 2], .20); cucito(o, e - .0165, P[:, 0] + P[:, 2], .20)
    cucito(o, np.where((np.abs(P[:, 0]) < .02) & (v > .034), np.abs(P[:, 0]) - .0025, 9), P[:, 1] + P[:, 2], .20); return sporco(o, P, .16)
def dis_calzoncino(q, c, G):
    P, N = q.P, q.N; o = foglio(q, NERO * 2.3, .74); w, A = G.h(P, N); o['h'] += w * (.0046 * ss(.05, .32, A) + .0008); o['h'] += .00020 * (np.sin(P[:, 0] * 2900) * np.sin(P[:, 1] * 2900)) + .0014 * (fbm(P, 24., 3, 2) - .5); e = q.at['orlo']; tinta(o, bordo(e, .0085), c=NERO * .8, r=.6, h=.0008); cucito(o, e - .0115, P[:, 0] + P[:, 1], .16); r = np.where(P[:, 2] < .0, np.hypot(np.maximum(0, np.abs(P[:, 0]) - .060), np.maximum(0, np.abs(P[:, 1] - .945) - .030)) - .038, 9); tinta(o, ss(.0006, -.0006, r), c=(.052, .054, .058), r=.58, h=.0008); o['h'] += ss(0, -.003, r) * .0004 * np.sin(P[:, 0] * 1300 + P[:, 1] * 1300); cucito(o, r + .0045, P[:, 0] + P[:, 1], .17); cucito(o, np.where(np.abs(r) < .2, np.abs(P[:, 0]) - .0025, 9) * np.where(P[:, 1] < .93, 1, 9), P[:, 1] + P[:, 2], .15); return sporco(o, P, .12)
def dis_guanti(q, c):
    P, N = q.P, q.N; o = foglio(q, c.stile.get('guanti', NERO * 1.8), .76); s = np.where(P[:, 0] > 0, 1, -1)
    for sd, sg in (('L', 1), ('R', -1)):
        a, b = c.seg['nocche'+sd]; wr = c.seg['hand'+sd][0]; y = unit(c.seg['hand'+sd][1] - wr); x = b - a; x = unit(x - y * (x @ y)); pal = unit(np.cross(x, y) * (1 if sd == 'L' else -1)); k = s == sg; pn = N @ pal; d = (P - wr) @ y; lx = (P - (a + b) / 2) @ x; palmo = k * ss(.02, .10, pn); tinta(o, palmo, c=(.105, .100, .094), r=.86); o['h'] += palmo * .00025 * (n3(P * 900, 4) - .5); Ln = np.linalg.norm((a + b) / 2 - wr); L = d / Ln; pt = palmo * ss(.0006, -.0006, rett(lx, d, -.036, .036, Ln * .60, Ln * 1.12, .010)); tinta(o, pt, c=(.052, .050, .050), r=.80, h=.0009); cucito(o, np.where(k * (np.abs(pn - .05) < .4), np.abs(pn - .03) * .018, 9), d + lx, .16)
        dor = k * ss(-.05, -.2, pn); jj = np.where(dor > .3, np.abs(d - Ln * 1.0 + 12. * lx * lx), 9); o['h'] += dor * .0016 * gauss(jj, .0060); [cucito(o, np.where(dor > .3, np.abs(d - Ln * 1.0 + 12. * lx * lx) - z, 9), lx, .16) for z in (.0095,)]
        o['h'] += k * .0009 * (np.sin(d * 520 + 2.5 * n3(P * 45, 2)) * ss(1.05, 1.25, L)) # pieghe fra le falangi
        st = np.abs(q.at['polso'] - .022); tinta(o, k * ss(.0125, .0117, st), c=NERO * .95, r=.55, h=.0013); cucito(o, np.where(k, st - .0100, 9), lx, .15); tinta(o, k * ss(.0125, .0117, st) * dor * ss(.0006, -.0006, rett(lx, q.at['polso'], -.012, .020, .013, .031, .004)), c=(1, 1, 1), r=.5, h=.0007, a=1.)
    e = 1.42 - q.at['dita']; eo = np.where(q.at['dita'] > .9, e * .024, 9); tinta(o, ss(.0036, .0030, eo), c=NERO * .8, r=.6, h=.0004); cucito(o, eo - .0052, P[:, 0] + P[:, 1], .15); ep = .050 - q.at['polso']; tinta(o, ss(.0040, .0034, ep), c=NERO * .8, r=.6, h=.0004); o['h'] += .0009 * (fbm(P, 60., 3, 2) - .5) + .00008 * (n3(P * 1500, 3) - .5); return sporco(o, P, .16)
