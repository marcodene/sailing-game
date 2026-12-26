# 7. Pelle, sopracciglia, barba di un giorno, occhi
from tessuti import *
import os
MASK = os.path.join(os.environ['MPFB'], 'src/mpfb/data/textures/') # labbra, palpebre, orecchie: maschere CC0 di MPFB 2
def maschera(nome, uv): a = cv2.imread(MASK + nome + '.jpg', 0).astype(np.float32) / 255; H, W = a.shape; return campiona(a, uv[:, 0] * W - .5, (1 - uv[:, 1]) * H - .5)
def campiona(a, x, y): # bilineare
    H, W = a.shape[:2]; x = np.clip(x, 0, W - 1.001); y = np.clip(y, 0, H - 1.001); i, j = x.astype(int), y.astype(int); f, g = x - i, y - j
    if a.ndim == 3: f, g = f[:, None], g[:, None]
    return (a[j, i] * (1 - f) + a[j, i + 1] * f) * (1 - g) + (a[j + 1, i] * (1 - f) + a[j + 1, i + 1] * f) * g
class Viso:
    def __init__(s, c):
        s.c = c; s.e = (c.seg['eyeL'][0] + c.seg['eyeR'][0]) / 2; lab = c.V[c.gruppo('lips')]; s.boc = lab.mean(0); s.bl = np.abs(lab[:, 0]).max(); m = (np.abs(c.V[:, 0]) < .012) & (c.V[:, 1] < s.e[1] - .012) & (c.V[:, 1] > lab[:, 1].max() + .004) & c.body; k = np.where(m)[0]; s.naso = c.V[k[c.V[k, 2].argmax()]]; m = (np.abs(c.V[:, 0]) < .02) & (c.V[:, 1] < lab[:, 1].min() - .012) & (c.V[:, 1] > lab[:, 1].min() - .05) & c.body; k = np.where(m)[0]; s.mento = c.V[k[c.V[k, 2].argmax()]]
        rng = np.random.default_rng(12); s.S = 12000; s.x0, s.x1, s.y0, s.y1 = -.075, .075, s.e[1] - .004, s.e[1] + .046; W, H = int((s.x1 - s.x0) * s.S), int((s.y1 - s.y0) * s.S); im = np.zeros((H, W), np.uint8) # sopracciglia pelo per pelo
        xs = np.array([.0125, .020, .030, .040, .050, .0585]); ys = np.array([.0175, .0205, .0232, .0243, .0226, .0180]) + c.stile.get('sopracciglia_y', 0.); sp = np.array([.0030, .0042, .0042, .0036, .0026, .0010]) * c.stile.get('folte', 1.); an = np.array([80, 52, 28, 12, -8, -22])
        for sd in (1, -1):
            for _ in range(round(560 * c.stile.get('folte', 1.))):
                a = rng.beta(1.15, 1.35); x = .0120 + a * .0465; y = np.interp(x, xs, ys) + rng.normal(0, .42) * np.interp(x, xs, sp); g = (np.interp(x, xs, an) + rng.normal(0, 11) - 26 * (y - np.interp(x, xs, ys)) / .004) * D; L = rng.uniform(.0050, .0088) * (1 - .35 * a); p = []
                for k in range(5): f = k / 4; p.append((x + L * f * math.cos(g - .5 * f), y + L * f * math.sin(g - .5 * f)))
                p = np.array([[(sd * X - s.x0) * s.S * 16, (s.y1 - (s.e[1] + Y)) * s.S * 16] for X, Y in p])
                q = p.astype(np.int32); x0, x1 = q[:, 0].min() // 16 - 6, q[:, 0].max() // 16 + 6; y0, y1 = q[:, 1].min() // 16 - 6, q[:, 1].max() // 16 + 6; x0, y0 = max(0, x0), max(0, y0); sub = np.zeros((max(1, min(H, y1) - y0), max(1, min(W, x1) - x0)), np.uint8); cv2.polylines(sub, [(q - [x0 * 16, y0 * 16]).reshape(-1, 1, 2)], False, int(rng.uniform(120, 235)), 1 if rng.random() < .55 else 2, cv2.LINE_AA, 4); im[y0:y0 + sub.shape[0], x0:x0 + sub.shape[1]] = np.maximum(im[y0:y0 + sub.shape[0], x0:x0 + sub.shape[1]], sub)
        s.ciglio = cv2.GaussianBlur(im, (0, 0), 1.3).astype(np.float32) / 255
    def sopra(s, P): x = (P[:, 0] - s.x0) * s.S; y = (s.y1 - P[:, 1]) * s.S; k = (x > 0) & (x < s.ciglio.shape[1] - 2) & (y > 0) & (y < s.ciglio.shape[0] - 2) & (P[:, 2] > s.e[2] - .05); o = np.zeros(len(P)); o[k] = campiona(s.ciglio, x[k], y[k]); return o
PELLE = (.545, .318, .218); PELO = (.040, .023, .012)
def dis_pelle(q, V, fondo, CB, dita=False):
    st = V.c.stile; BA = st.get('barba', 1.); RU = st.get('rughe', 1.); P, N = q.P, q.N; e = V.e; o = foglio(q, st.get('pelle', PELLE), .47); x, y, z = P.T; ax = np.abs(x); d3 = lambda c, r: np.exp(-(((P - c) / r) ** 2).sum(1)); spec = lambda c, r: d3(np.array(c), np.array(r)) + d3(np.array(c) * [-1, 1, 1], np.array(r)); mul = lambda k, t: o.__setitem__('c', o['c'] * (1 + (np.array(t) - 1) * np.clip(k, 0, 1)[:, None]))
    m1, m2, m3 = fbm(P, 45., 3, 31), fbm(P, 130., 3, 41), n3(P * 520, 51); o['c'] *= (.93 + .14 * m1)[:, None]; mul((m2 - .42) * 1.2, (1.03, .95, .935)); o['c'] *= (.965 + .07 * m3)[:, None]
    pori = n3(P * 1250, 6); po2 = n3(P * 2100, 7); o['h'] -= .00011 * ss(.62, .9, pori) + .00006 * ss(.6, .9, po2); o['c'] *= (1 - .06 * ss(.66, .92, pori))[:, None]
    if dita:
        t = q.at['dita']; dor = np.zeros(len(P))
        for sd, sg in (('L', 1), ('R', -1)): a, b = V.c.seg['nocche'+sd]; wr = V.c.seg['hand'+sd][0]; yy = unit(V.c.seg['hand'+sd][1] - wr); xx = b - a; xx = unit(xx - yy * (xx @ yy)); pal = unit(np.cross(xx, yy) * (1 if sd == 'L' else -1)); k = np.sign(x) == sg; dor[k] = -(N[k] @ pal)
        mul(gauss(t - 2.02, .13) * ss(-.1, .4, dor), (.90, .74, .70)); mul(ss(2.5, 3., t), (1.02, .84, .80)); mul(ss(.1, -.4, dor), (1.06, .93, .88)); o['h'] -= .00035 * np.abs(np.sin((t - 2.02) * 62)) * gauss(t - 2.02, .11) * ss(-.2, .3, dor); un = ss(.45, .55, q.at['unghia']); o['h'] -= .0005 * gauss(q.at['unghia'] - .42, .16); tinta(o, un, c=(.60, .365, .295), r=.26, h=.0002); return o
    viso = ss(e[2] - .085, e[2] - .02, z); nt = V.naso
    mul(d3(nt + [0, .004, -.004], [.015, .013, .017]) * .50, (1.05, .80, .76)); mul(spec(nt + [.013, -.002, -.016], [.008, .008, .010]) * .55, (1.0, .74, .70)); mul(spec([.043, e[1] - .040, e[2] - .008], [.024, .019, .026]) * (.35 + .4 * m1), (1.06, .84, .80)); mul(d3(V.mento, [.016, .012, .014]) * .4, (1.03, .84, .80)); mul(maschera('mpfb_ears', q.at['uv0']) * .45, (1.05, .80, .75)); mul(d3([0, e[1] + .045, e[2] + .01], [.06, .02, .05]) * .5, (1.02, .97, .90))
    mul(spec([.031, e[1] - .0165, e[2] + .012], [.017, .0065, .016]) * .55, (.90, .80, .84)); mul(spec([.0165, e[1] - .001, e[2] + .012], [.006, .010, .012]) * .6, (.86, .74, .74)); pal = maschera('mpfb_eyelids', q.at['uv0']); mul(pal * .7, (.94, .78, .75))
    # barba di un giorno: baffi, mento, mascella, sotto il mento
    dm = np.hypot((ax) / .034, (y - V.boc[1] - .002) / .013); lin = V.boc[1] + .010 + st.get('barba_alta', 0.) + 1.05 * np.maximum(0, ax - .030) + .30 * np.maximum(0, e[2] - z - .03); ba = ss(.006, -.012, y - lin) * ss(e[2] - .115, e[2] - .07, z) * ss(V.mento[1] - .075, V.mento[1] - .035, y); ba = np.maximum(ba, ss(1.75, 1.0, dm) * (y > V.boc[1]) * ss(V.boc[2] - .03, V.boc[2] - .012, z) * .9) * (.55 + .7 * m1); lab = maschera('mpfb_lips', q.at['uv0']); ba *= (1 - ss(.1, .5, lab)); mul(ba * .55 * BA, st.get('barba_tinta', (.78, .80, .86))); pel = ss(.55 - .12 * (BA - 1), .80 - .10 * (BA - 1), n3(P * [1450, 620, 1450], 61) if BA > 1 else n3(P * 1900, 61)) * ba * (1. if BA <= 1 else (.72 + .45 * np.maximum(ss(.050, .020, ax), 0))); mul(pel * np.minimum(.9, .34 * BA ** 1.6), st.get('barba_peli', (.45, .45, .47))); o['h'] += pel * .00008 * BA ** 1.5; o['r'] += ba * .08
    # labbra
    lb = ss(.25, .75, lab + .10 * (m2 - .5)); su = ss(-.001, .001, y - V.boc[1]); lc = lerp(np.array([.455, .235, .190]), np.array([.395, .195, .160]), su[:, None]) * np.array(st.get('labbra', (1., 1., 1.))) * (.86 + .28 * m2)[:, None]; tinta(o, lb * .90, c=lc, r=.36); o['h'] += lb * .00022 * np.sin(x * 2100 + 3 * n3(P * 260, 3)) * ss(.2, .6, n3(P * 300, 9)); r = np.abs(y - V.boc[1] - .30 * ax * ax * 4 + .0012); mul(ss(V.bl + .004, V.bl - .006, ax) * gauss(r, .0009) * viso * .85, (.35, .28, .28))
    # bordo delle palpebre e piega sopra l'occhio
    for s in 'LR': C = V.oc[s][0]; R = V.oc[s][1]; de = np.linalg.norm(P - C, axis=1) - R; k = (np.abs(x - C[0]) < .024) & (z > C[2]); mul(ss(.0022, .0004, de) * k, (.84, .68, .66)); su_ = ss(.0, .004, y - C[1]); mul(ss(.0018, .0002, de) * k * su_, (.42, .36, .34)); o['r'] = np.where(k & (de < .0016), .30, o['r'])
    o['h'] -= RU * (.00030 * viso * gauss((y - e[1] - .041 - .05 * ax * ax * 20) , .0012) + .00026 * viso * gauss((y - e[1] - .053), .0014)); ca = np.arctan2(y - e[1] + .002, ax - .049); o['h'] -= .00022 * RU * viso * gauss(ax - .060, .008) * (np.abs(np.sin(ca * 6.0)) > .93) * gauss(ca, .6); o['h'] -= .0006 * ss(.35, .8, q.W[:, jx['neck']]) * (gauss(y - V.mento[1] + .055 - .35 * (z - e[2] + .05), .0016) + gauss(y - V.mento[1] + .083 - .30 * (z - e[2] + .05), .0016))
    rng = np.random.default_rng(st.get('seme', 8))
    for _ in range(16): a = rng.uniform(-1.3, 1.3); yy = rng.uniform(-.075, .012); c0 = np.array([math.sin(a) * .075, e[1] + yy, e[2] - .085 + .10 * math.cos(a)]); rr = rng.uniform(.0008, .0019); dd = np.linalg.norm((P - c0) * [1, 1, .15], axis=1); mul(ss(rr * 1.25, rr * .7, dd) * viso * rng.uniform(.25, .7), (.55, .42, .36)) # nei e lentiggini
    fr = (n3(P * 330, 71) > .76) * (spec([.036, e[1] - .034, e[2]], [.030, .016, .04]) + d3(nt + [0, .015, -.01], [.02, .02, .03])); mul(np.clip(fr, 0, 1) * st.get('lentiggini', .12), (.80, .68, .60))
    b = V.sopra(P); tinta(o, np.clip(b * 1.15, 0, .94), c=st.get('sopracciglia', PELO), r=.55, h=.0004)
    # capelli rasati sotto le ciocche
    L = P - CB; ps = np.degrees(np.abs(np.arctan2(L[:, 0], L[:, 2]))); lim = e[1] + fondo(ps); k = ss(-.004, .010, y - lim + .006 * (m2 - .5) + .006 * (n3(P * [420, 90, 420], 77) - .5)) * ss(50, 56, ps) * (1 - maschera('mpfb_ears', q.at['uv0'])); fili = n3(P * [900, 140, 900], 78); tinta(o, k * (.62 + .36 * fili), c=np.array(st.get('capelli', (.080, .043, .020))) * [1.0625, 1.07, 1.10], r=.55, h=.0003); return o
def dis_occhio(q):
    t = q.v * 100; an = q.u * 2 * math.pi; o = foglio(q, (.68, .64, .61), .09); ri, rp = 20.8, 6.6; f = np.c_[np.cos(an), np.sin(an)]; fib = n3(np.c_[f * 9., t * .16], 3) * .6 + n3(np.c_[f * 23., t * .10], 4) * .4; ve = ss(.70, .86, fbm(np.c_[f * t[:, None] * .22, t * .03], 1.1, 4, 5)); o['c'] = o['c'] * (1 + (np.array([1.02, .74, .70]) - 1) * (ve * .45 * ss(30, 60, t) + .30 * ss(45, 85, t))[:, None])
    I0, I1 = q.stile.get('iride', ((.40, .245, .105), (.150, .125, .070))); iri = lerp(np.array(I0), np.array(I1), ss(rp, ri, t)[:, None]) * (.40 + 1.25 * fib)[:, None]; iri *= (1 - .72 * ss(ri - 4.0, ri, t))[:, None]; k = ss(ri + 1.1, ri - .9, t); o['c'] = o['c'] * (1 - k[:, None]) + iri * k[:, None]; k = ss(rp + .7, rp - .7, t); o['c'] = o['c'] * (1 - k[:, None]) + .004 * k[:, None]; o['r'][:] = .07; return o
