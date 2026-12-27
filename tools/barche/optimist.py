# L'Optimist: scafo a spigolo con fondo piatto e due specchi, vela a tarchia. Misure: regole di classe IODA 2020, modulo di stazza della vela, piani del 1948 di Clark Mills. Uscita: data/barche/optimist
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from comune import *
L, HX = 2.30, 1.15 # X: distanza dallo specchio di poppa; h: altezza dal punto piu' basso del fondo
XB = 2.16 # dove finisce il fondo a prua: lo specchio di prua e' inclinato
yb = lambda X: .066 * ((1.10 - X) / 1.10) ** 2 if X < 1.10 else .124 * ((X - 1.10) / 1.06) ** 2      # fondo
zc = lambda X: .516 - .078 * (max(0, 1.15 - X) / 1.15) ** 2 if X < 1.15 else .516 - .268 * ((X - 1.15) / 1.01) ** 1.9  # spigolo
zs = lambda X: .565 - .076 * (max(0, 1.20 - X) / 1.20) ** 2 if X < 1.20 else .565 - .267 * ((X - 1.20) / 1.10) ** 1.9  # falchetta
ys = lambda X: .352 + (.019 * ((1 - X) / 1) ** 2 if X < 1 else .042 * ((X - 1) / 1.3) ** 2)
def sez(s, n=9): # una sezione dello scafo, dalla chiglia alla falchetta: (X, z, h). s da 0 (poppa) a 1 (prua)
    Xb, Xs = XB * s, L * s; a, b, c = np.array([Xb, 0, yb(Xb)]), np.array([Xb, zc(Xb), yb(Xb)]), np.array([Xs, zs(Xs), ys(Xs)]); r = .010 * sm(0, .05, s); return np.vstack([[lerp(a, b, t) for t in (0, .35, .7, .9)], raccordo([lerp(a, b, .9), b, lerp(b, c, .1)], r + 1e-4, 6)[1:-1], [lerp(b, c, t) for t in (.1, .3, .55, .8, 1)]])
def interno(s): # la pelle di dentro: fondo rialzato e gola tonda
    Xb, Xs = lerp(.014, XB - .016, s), lerp(.014, L - .020, s); a, b, c = np.array([Xb, 0, yb(Xb) + .017]), np.array([Xb, zc(Xb) - .012, yb(Xb) + .017]), np.array([Xs, zs(Xs) - .013, ys(Xs) - .012]); return np.vstack([[lerp(a, b, t) for t in (0, .3, .6, .85)], raccordo([lerp(a, b, .85), b, lerp(b, c, .2)], .045, 8)[1:-1], [lerp(b, c, t) for t in (.2, .4, .6, .8, 1)]])
PESO = dict(scafo=35., deriva=2.2, timone=1.7, albero_boma_picco=5.2, vela=1.4, attrezzatura=2.5, equipaggio=45.); MASSA = sum(PESO.values())
def sotto(H): # litri immersi con l'acqua ad altezza H sul punto piu' basso
    v = 0
    for i in range(200): X = (i + .5) / 200 * L; b = yb(min(X, XB)); t = clamp((H - b) / max(ys(X) - b, .01), 0, 1); v += 2 * (max(0, H - b) * (zc(min(X, XB)) + lerp(zc(min(X, XB)), zs(X), t)) / 2) * L / 200 if X < XB else 0
    return v * 1000
H0 = .05
while sotto(H0) < MASSA: H0 += .0005
P_ = lambda X, z, h: (X - HX, h - H0, z)
print('acqua a', round(H0, 4), 'sopra il fondo, litri', round(sotto(H0), 1), 'per', MASSA, 'kg')

# ---------- scafo ----------
NS = 44; S = np.linspace(0, 1, NS)
for s in (1, -1):
    fasce('fuori', [[P_(X, z * s, h) for X, z, h in sez(t)] for t in S], 'gel', giro=s < 0, smooth=35); fasce('dentro', [[P_(X, z * s, h) for X, z, h in interno(t)] for t in S], 'deck', giro=s > 0, smooth=50)
def specchio(sz, mat, giro, X0=None): # chiude una sezione: ventaglio fra mezzeria e bordo
    R = [];
    for q in np.linspace(0, 1, 7): R.append([P_(X + 0, z, h) for X, z, h in [(lerp(sz[0][0] + (p[0] - sz[0][0]) * (p[2] - sz[0][2]) / max(1e-6, p[2] - sz[0][2]), p[0], 1), p[1] * k, p[2]) for k in (1,) for p in [lerp(np.array([sz[0][0] + (sz[-1][0] - sz[0][0]) * (g[2] - sz[0][2]) / (sz[-1][2] - sz[0][2]), 0, g[2]]), g, 1 - q) for g in sz]]])
    for s in (1, -1): fasce('specchio', [[(x, y, z * s) for x, y, z in r] for r in R], mat, giro=giro if s > 0 else not giro, smooth=30)
specchio(sez(0), 'gel', True); specchio(sez(1), 'gel', False); specchio(interno(0), 'deck', False); specchio(interno(1), 'deck', True)
# la falchetta gira tutto attorno, col bottazzo di gomma fuori
def giro_falchetta(dx=0, dz=0, n=26):
    f = [(X, zs(X), ys(X)) for X in np.linspace(0, L, n)]; pr = [(L + .004 * math.sin(math.pi * t), lerp(zs(L), -zs(L), t), ys(L) + .010 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 9)]; po = [(0, lerp(-zs(0), zs(0), t), ys(0) + .010 * math.sin(math.pi * t)) for t in np.linspace(0, 1, 9)]
    R = lambda a, b, c: list(raccordo([a, b, c], .030, 5)[1:-1]); f2 = [(X, -z, h) for X, z, h in f[::-1]]; return [P_(*p) for p in f[1:-1] + R(f[-2], f[-1], pr[1]) + pr[1:-1] + R(pr[-2], f2[0], f2[1]) + f2[1:-1] + R(f2[-2], f2[-1], po[1]) + po[1:-1] + R(po[-2], f[0], f[1])]
G = giro_falchetta(); sweep('falchetta', G, 1, 'gel', closed=True, prof=[(-.036, .001), (-.004, .003), (.0005, -.002), (.002, -.008), (.002, -.034), (.0005, -.040), (-.004, -.043), (-.026, -.043), (-.028, -.040), (-.010, -.037), (-.007, -.014), (-.036, -.012)], smooth=50)
sweep('bottazzo', G, 1, 'gomma', closed=True, prof=[(-.038, .000), (-.037, .010), (-.031, .0155), (-.022, .0175), (-.013, .0155), (-.007, .010), (-.006, .000)], smooth=60)
def lastra_x(name, contorno, x, sp, mat, **k): # pezzo piatto messo di traverso: contorno (z, h)
    n = len(contorno); V = [P_(x - sp / 2, z, h) for z, h in contorno] + [P_(x + sp / 2, z, h) for z, h in contorno]; F = [list(range(n)), [n + i for i in range(n)][::-1]] + [(i, n + i, n + (i + 1) % n, (i + 1) % n) for i in range(n)]; return bevel(fix(obj(name, V, F, mat, **k)), .003, 2, 50)
def bordo_interno(X, h): # quanto e' larga la pelle di dentro a quell'altezza
    s = clamp((X - .014) / (XB - .03), 0, 1); q = interno(s); return float(np.interp(h, np.maximum.accumulate(q[4:, 2]), q[4:, 1]))
fondo = lambda X: yb(min(X, XB)) + .017
# ordinata centrale: bassa in mezzo, sale ai lati fino alla falchetta
XO = .990; ho = fondo(XO); hs = ys(XO) - .012; giu = [(z, h) for z, h in ((.0, ho + .185), (.30, ho + .185), (.405, ho + .205), (.462, ho + .255), (.488, hs - .02), (.492, hs))]; ap = [tuple(p) for p in raccordo([(0, ho + .185), (.40, ho + .185), (.487, hs - .01), (.489, hs)], [.12, .02], 8)]
for s in (1, -1):
    est = [(bordo_interno(XO, h) + .006, h) for h in np.linspace(hs, ho + .03, 10)] + [(.44, ho - .006), (0, ho - .006)]; lastra_x('ordinata', [(z * s, h) for z, h in ap + est], XO, .020, 'deck', smooth=40)
    sweep('bordo_ord', [P_(XO, z * s, h) for z, h in ap], (.0055, .026), 'deck', n=12, smooth=60)
# scassa della deriva: 330 x 17 mm
XD0, XD1 = 1.054, 1.384; hd = fondo(XD0) + .300; xc = (XD0 + XD1) / 2
def tondo(l, w, n=10): a = [(l / 2 - w / 2 + w / 2 * math.cos(q), w / 2 * math.sin(q)) for q in np.linspace(-math.pi / 2, math.pi / 2, n)]; return a + [(-x, -z) for x, z in a]
def anello(name, c0, c1, h0, h1, mat, **k): n = len(c0); V = [P_(xc + x, z, h0) for x, z in c0] + [P_(xc + x, z, h1) for x, z in c1]; return obj(name, V, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat, **k)
fuori, lab, ap_ = tondo(.420, .062), tondo(.436, .078), tondo(.330, .017)
for a, b, h0, h1 in ((tondo(.440, .078), fuori, ho - .004, ho + .020), (fuori, fuori, ho + .020, hd - .012), (fuori, lab, hd - .012, hd - .010), (lab, lab, hd - .010, hd - .003), (lab, tondo(.430, .072), hd - .003, hd), (tondo(.430, .072), ap_, hd, hd)): fix(anello('scassa', a, b, h0, h1, 'deck', smooth=35))
anello('gola', ap_, ap_, hd, .0, 'black'); anello('gola_sotto', tondo(.336, .021), ap_, .0005, .0004, 'black')
# banco dell'albero e la sua paratia
XT0, XT1 = 1.925, 2.116; ht = ys(2.0) - .026
fasce('banco', [[P_(X, z * bordo_interno(X, ht - .01) * 1.004, ht + d) for z in np.linspace(-1, 1, 19)] for X, d in ((XT0 - .004, -.030), (XT0 - .004, -.006), (XT0, 0), (XT1, 0), (XT1 + .004, -.006), (XT1 + .004, -.030))], 'deck', giro=True, smooth=35)
for s in (1, -1):
    w = lambda h: bordo_interno(XT0, h) + .005; hb = fondo(XT0); arco = [tuple(p) for p in raccordo([(0, ht - .115), (.115, ht - .115), (.150, hb - .004)], [.05], 7)]
    lastra_x('paratia', [(z * s, h) for z, h in [(0, ht - .004)] + arco + [(w(hb + .05) - .04, hb - .004)] + [(w(h), h) for h in np.linspace(hb + .05, ht - .004, 7)]], XT0 + .006, .012, 'deck', smooth=40)
lathe('collare', P_(2.007, 0, ht - .002), (0, 1, 0), [(0, .037), (.004, .036), (.006, .031), (.006, .0245), (-.012, .0240)], 'black', n=28)
XP = 2.007 + .245 * math.tan(2.4 * D); hp = fondo(XP); box('piede', P_(XP, 0, hp + .010), (.105, .026, .085), 'gel', b=.006); lathe('bicchiere', P_(XP, 0, hp + .020), (0, 1, 0), [(0, .034), (.016, .033), (.018, .029), (.018, .0242), (.002, .0240)], 'black', n=24)
# sacche d'aria con le cinghie
def sacca(path, ry, rz, n=22, mat='pvc'):
    sweep('sacca', path, lambda t: (ry * (.10 + .90 * (1 - abs(2 * t - 1) ** 7) ** .55), rz * (.55 + .45 * (1 - abs(2 * t - 1) ** 9) ** .5)), mat, n=n, up=(0, 1, 0), smooth=80)
for s in (1, -1):
    cam = []; 
    for X in np.linspace(XO + .035, XT0 - .020, 18): cam.append(P_(X, s * (bordo_interno(X, fondo(X) + .05) - .130), fondo(X) + .122))
    sacca(cam, .114, .112)
    for t in (.17, .5, .83): i = int(t * 17); c, d = np.array(cam[i]), np.array(cam[i + 1]) - np.array(cam[i]); d /= np.linalg.norm(d); n_ = np.cross(d, [0, 1, 0]); sweep('cinghia_s', [c + np.array([0, 1, 0]) * math.sin(a) * .1155 + n_ * math.cos(a) * .1138 for a in np.linspace(-.80, math.pi + .80, 24)], (.0225, .0012), 'strap', n=6, up=tuple(d))
cam = [P_(.145, z, fondo(.145) + .128) for z in np.linspace(-.415, .415, 18)]; sacca(cam, .118, .125)
for z in (-.26, 0, .26): c = np.array(P_(.145, z, fondo(.145) + .128)); sweep('cinghia_s', [c + np.array([math.cos(a) * .1265, math.sin(a) * .1195, 0]) for a in np.linspace(-.42, math.pi + .42, 22)], (.0225, .0012), 'strap', n=6, up=(0, 0, 1))
# cinghie per i piedi: dall'ordinata allo specchio, con l'elastico
for s in (1, -1):
    a, b = np.array(P_(XO - .012, s * .115, ho + .150)), np.array(P_(.060, s * .075, fondo(.06) + .272)); sweep('cinghia', [lerp(a, b, t) + np.array([0, .020 * math.sin(math.pi * t) - .010 * math.sin(2 * math.pi * t), 0]) for t in np.linspace(0, .93, 20)], lambda t: (.0052 * min(1, .35 + 9 * t, .35 + 9 * (1 - t)), .0245), 'strap', n=12, smooth=60); box('piastrina', a + np.array([.002, 0, 0]), (.004, .024, .052), 'steel', b=.001); cima('elastico', [lerp(a, b, .925), lerp(a, b, .96) + np.array([0, .004, .008 * s]), b + np.array([-.030, .022, 0])], .005, (.10, .25, .60), n=6); box('piastrina', b + np.array([-.044, .022, 0]), (.004, .022, .045), 'steel', b=.001)
# scotta: due attacchi sul fondo a 786 e 894 mm dallo specchio, bozzello con cricco
for X in (.786, .894): golfare('attacco', P_(X, 0, fondo(X)), .036, .018, d=(1, 0, 0), f=.0032)
sweep('molla', [np.array(P_(.840, 0, fondo(.84) + .012)) + np.array([math.cos(a) * .013, .034 * a / 25, math.sin(a) * .013]) for a in np.linspace(0, 25, 80)], .0013, 'steel', n=5); block('cricco', P_(.840, 0, fondo(.84) + .086), .029, (0, 0, 1), th=.019, n=22); box('testa_cr', P_(.840, 0, fondo(.84) + .055), (.016, .014, .012), 'steel', b=.002); cima('briglia', [P_(.786, 0, fondo(.786) + .016), P_(.84, 0, fondo(.84) + .050), P_(.894, 0, fondo(.894) + .016)], .005, (.85, .15, .10))
# attacchi del timone, tappo, golfare di prua con la cima da rimorchio, elastico della deriva
XR = -.030; HG = (ys(0) - .062, ys(0) - .262)
for h in HG: box('femminella', P_(-.0015, 0, h), (.003, .024, .058), 'steel', b=.0008); box('femm_b', P_(XR / 2 - .004, 0, h), (.030, .004, .020), 'steel', b=.001); lathe('foro', P_(XR, 0, h - .004), (0, 1, 0), [(0, .0095), (.008, .0095), (.008, .0042), (0, .0042)], 'steel', n=14)
lathe('tappo', P_(-.001, .200, ys(0) - .20), (-1, 0, 0), [(0, .019), (.005, .018), (.008, .012), (.012, .010)], 'black', n=18); golfare('golf_prua', P_(L - .035, 0, ys(L) - .080), .034, .018, d=(0, 0, 1), up=(-1, 0, 0)); cima('rimorchio', [P_(L - .055, 0, ys(L) - .080), P_(L - .09, .03, ys(L) - .16), P_(L - .15, .10, fondo(2.10) + .03), P_(L - .22, .02, fondo(2.05) + .012), P_(L - .20, -.09, fondo(2.05) + .012), P_(L - .13, -.05, fondo(2.10) + .015)], .0085, (.86, .86, .20), liscia=40, n=7)
cima('elastico_der', [P_(xc + .10, .036, hd - .03), P_(xc + .20, .10, hd - .06), P_(XT0 + .001, .13, ht - .05)], .005, (.12, .12, .13), liscia=10)

# ---------- deriva: 1067 x 285 x 14,5 mm, tutta giu' appoggia sui listelli ----------
YB = hd - H0; b0, b1 = YB + .002 + .035, YB + .002 + .035 - 1.067; xs = np.linspace(-.1425, .1425, 13)
def tavola(xa, xb, ya, yb_, r, sp, part, bis=.055, n=6): # tavola piana coi bordi smussati: spessore pieno al centro, tondo davanti e filo dietro
    cont = [tuple(p) for p in raccordo([(xa, ya - .1), (xa, yb_), (xb, yb_), (xb, ya - .1)], [r, r], n)]; cont = [(xb, ya - .005), (xb - .005, ya), (xa + .005, ya), (xa, ya - .005)] + cont[1:-1] + [(xb, ya - .1)][:0]
    c = np.array(cont); ce = np.array([(xa + xb) / 2, (ya + yb_) / 2]); m = len(c); V, F = [], []; dentro = lambda d: np.array([[clamp(x, xa + d, xb - d), clamp(y, yb_ + d, ya - (d if 0 else .004))] for x, y in c]); A = [(c, .0015), (dentro(bis * .25), sp / 2 * .62), (dentro(bis * .6), sp / 2 * .92), (dentro(bis), sp / 2)]
    for s in (1, -1):
        k = len(V); [V.extend([(x, y, s * w) for x, y in q]) for q, w in A]
        for i in range(len(A) - 1): F += [(k + i * m + j, k + i * m + (j + 1) % m, k + (i + 1) * m + (j + 1) % m, k + (i + 1) * m + j) for j in range(m)]
        F.append([k + (len(A) - 1) * m + j for j in range(m)])
    F += [(j, (j + 1) % m, len(A) * m + (j + 1) % m, len(A) * m + j) for j in range(m)]; return fix(obj('tavola', V, F, 'white', part=part, smooth=30))
xcb = xc - HX; tavola(xcb - .1425, xcb + .1425, b0, b1, .032, .0145, 'board')
for s in (1, -1): box('listello', (xcb, b0 - .0175, s * .0150), (.285, .035, .0152), 'white', b=.004, part='board'); [lathe('bullone', (xcb + q * .09, b0 - .0175, s * .0225), (0, 0, s), [(0, .0062), (.002, .0058), (.003, .003)], 'steel', n=10, part='board') for q in (1, -1)]
cima('manico', [(xcb - .035, b0 - .004, 0), (xcb - .030, b0 + .030, 0), (xcb + .030, b0 + .030, 0), (xcb + .035, b0 - .004, 0)], .007, (.12, .30, .62), part='board', liscia=14)

# ---------- timone: origine sull'asse degli agugliotti ----------
ht0 = ys(0) + .092; Yt = lambda h: h - H0; tc = [tuple(p) for p in raccordo([(-.012, Yt(ht0)), (-.012, Yt(-.150)), (-.020, Yt(-.290)), (-.120, Yt(-.325)), (-.250, Yt(-.290)), (-.300, Yt(-.150)), (-.235, Yt(.020)), (-.165, Yt(.160)), (-.150, Yt(.300)), (-.150, Yt(ht0))], [.06, .055, .10, .10, .12, .16, .12, .08], 7)]
def pala(cont, sp, part, bis=.05): # come tavola, ma con un contorno qualunque: si restringe verso il baricentro
    c = np.array(cont); m = len(c); ar = np.roll(c, -1, 0) - c; no = np.c_[ar[:, 1], -ar[:, 0]]; no = no + np.roll(no, 1, 0); no /= np.maximum(np.linalg.norm(no, axis=1, keepdims=True), 1e-9); ce = c.mean(0); sg = -np.sign(((c - ce) * no).sum()); A = [(c, .0015), (c + no * sg * bis * .25, sp / 2 * .62), (c + no * sg * bis * .6, sp / 2 * .92), (c + no * sg * bis, sp / 2)]; V, F = [], []
    for s in (1, -1):
        k = len(V); [V.extend([(x, y, s * w) for x, y in q]) for q, w in A]
        for i in range(3): F += [(k + i * m + j, k + i * m + (j + 1) % m, k + (i + 1) * m + (j + 1) % m, k + (i + 1) * m + j) for j in range(m)]
        F.append([k + 3 * m + j for j in range(m)])
    F += [(j, (j + 1) % m, 4 * m + (j + 1) % m, 4 * m + j) for j in range(m)]; return fix(obj('pala', V, F, 'white', part=part, smooth=30))
pala(tc, .0145, 'rudder')
for h in HG: box('agugliotto', (-.045, Yt(h) + .006, 0), (.090, .018, .0185), 'steel', b=.001, part='rudder'); lathe('perno', (0, Yt(h) + .010, 0), (0, -1, 0), [(0, .0030), (.030, .0030), (.034, .0015)], 'steel', n=10, part='rudder'); box('perno_b', (-.004, Yt(h) + .007, 0), (.016, .010, .010), 'steel', b=.001, part='rudder')
yt = Yt(ht0) - .030; [box('guancia', (-.075, yt, s * .0105), (.160, .034, .005), 'alu', b=.0015, part='rudder') for s in (1, -1)]
sweep('barra', [(-.13, yt, 0), (0, yt + .004, 0), (.30, yt + .020, 0), (.580, yt + .030, 0)], .0125, 'alu', n=14, part='rudder', smooth=60); lathe('tappo_b', (.578, yt + .030, 0), (1, .03, 0), [(0, .0128), (.012, .0128), (.016, .009)], 'black', n=14, part='rudder'); lathe('snodo', (.560, yt + .043, 0), (0, 1, 0), [(0, .008), (.018, .007), (.024, .010), (.034, .009)], 'black', n=12, part='rudder')

# ---------- albero, boma, picco ----------
RK = 2.4 * D; piede = np.array(P_(XP, 0, hp + .022)); su, dietro = np.array([-math.sin(RK), math.cos(RK), 0]), np.array([-math.cos(RK), -math.sin(RK), 0]); alb = lambda a, d=0, z=0: piede + su * a + dietro * d + np.array([0, 0, z]) # a: lungo l'albero; d: verso poppa
sweep('albero', [alb(a) for a in (0, .3, .6, 1.2, 1.8, 2.340)], .0225, 'alu', n=22, up=(1, 0, 0), part='mast', smooth=60); lathe('tappo_a', alb(2.338), su, [(0, .0228), (.008, .0228), (.012, .018)], 'black', n=22, part='mast'); lathe('tallone', alb(0), su, [(-.006, .020), (0, .0226), (.030, .0226)], 'black', n=22, part='mast'); lathe('manicotto', alb(.195), su, [(0, .0232), (.10, .0232)], 'black', n=22, part='mast')
A0 = .610; AG = A0 + 1.730 # mura e gola, lungo l'albero dal piede
for a in (.670,): lathe('fermo', alb(a, -.018), -dietro, [(0, .004), (.014, .004), (.016, .003)], 'steel', n=8, part='mast')
for a in (1.02, AG - .02, AG - .12): golfare('occhio', alb(a, -.0225), .022, .012, d=su, up=-dietro, part='mast', f=.0022)
strozza('strozza_p', alb(.86, -.031), rx=su, s=.8, part='mast', up=-dietro); golfare('segnavento', alb(2.30, -.0225), .02, .01, d=su, up=-dietro, part='mast', f=.002); sweep('asta_v', [alb(2.30, -.03), alb(2.36, -.045), alb(2.50, -.045)], .0014, 'steel', n=5, part='mast'); lastra_v = obj('mostravento', [alb(2.47, -.045 - .0), alb(2.47, .10), alb(2.50, .13), alb(2.44, .13), alb(2.47, -.12), alb(2.463, -.045)], [(4, 5, 0), (0, 1, 2), (0, 3, 1)], 'spi', part='mast')
for a, c in ((A0 + .60, 0), (AG - .62, 0)): lathe('fascia', alb(a), su, [(0, .0229), (.012, .0229)], 'black', n=22, part='mast')
TR = alb(A0 - .035); bd = np.array([-1.967, .107 + .012, 0]); bd = -dietro * 0 + (dietro * 1.967 + su * (.107)) ; bd /= np.linalg.norm(bd); LB = 2.057; bm = lambda d, u=0, z=0: bd * d + np.cross([0, 0, 1.], -bd) * u * -1 + np.array([0, 0, z]) # lungo il boma dalla trozza, e verso l'alto
if bm(0, 1)[1] < 0: bm0 = bm; bm = lambda d, u=0, z=0: bm0(d, -u, z)
sweep('boma', [bm(d) for d in (.055, .6, 1.3, LB)], .0200, 'alu', n=20, part='boom', smooth=60); lathe('tappo_bo', bm(LB - .002), bd, [(0, .0203), (.010, .0203), (.014, .016)], 'black', n=20, part='boom'); [box('forcella', bm(.006, 0, s * .0285), (.115, .034, .009), 'black', rx=bd, b=.003, part='boom') for s in (1, -1)]; box('forcella_b', bm(.066), (.034, .034, .062), 'black', rx=bd, b=.006, part='boom')
box('fascia_bo', bm(1.985), (.012, .0408, .0408), 'black', rx=bd, b=.012, part='boom'); golfare('occhio_base', bm(1.955, .020), .03, .012, d=bd, up=bm(0, 1), part='boom', f=.0024); strozza('strozza_base', bm(1.45, -.025), rx=bd, s=.9, part='boom', up=-bm(0, 1)); golfare('caricabasso', bm(.15, -.020), .03, .012, d=bd, up=-bm(0, 1), part='boom', f=.0024)
for d in (.78, LB - .10): sweep('stroppo', [bm(d) + np.cross(bd, [0, 0, 1.]) * math.cos(a) * .0235 + np.array([0, 0, 1.]) * math.sin(a) * .0235 for a in np.linspace(0, 2 * math.pi, 17)[:-1]], .0022, 'cord', n=6, part='boom', closed=True, col=(.10, .10, .11)); block('boz_boma', bm(d, -.050), .021, (0, 0, 1), th=.013, part='boom'); box('grillo', bm(d, -.028), (.010, .012, .008), 'steel', rx=bd, b=.002, part='boom')
gola, bugna, penna = alb(AG), alb(A0) + dietro * 1.967 + su * .107, alb(A0) + dietro * .819 + su * 2.661
PP = alb(A0 + .54); zp = .038; pd = penna + np.array([0, 0, zp]) - PP - np.array([0, 0, zp]); LP = np.linalg.norm(pd); pd = pd / LP; pc = lambda d: pd * d + np.array([0, 0, zp])
sweep('picco', [pc(d) for d in (0, .7, 1.5, 2.270)], .01375, 'alu', n=16, part='pole', smooth=60); [lathe('tappo_p', pc(d), pd * s, [(0, .0140), (.030, .0140), (.036, .008)], 'black', n=16, part='pole') for d, s in ((2.262, 1), (.008, -1))]; golfare('occhio_p', pc(-.022), .018, .010, d=(0, 0, 1), up=-pd, part='pole', f=.0022); cima('paranco', [pc(-.030), np.array([.020, .02, zp * .8]), (alb(1.02, -.030) - PP), (alb(.88, -.030) - PP)], .004, (.80, .12, .10), part='pole')
print('picco', round(LP, 3), 'm (max 2,286); base', round(np.linalg.norm(bugna - alb(A0)), 3), 'balumina', round(np.linalg.norm(penna - bugna), 3), 'testa', round(np.linalg.norm(penna - gola), 3), 'diagonale', round(np.linalg.norm(gola - bugna), 3))

# ---------- vela di riferimento: ferma, boma al centro, pancia a sinistra ----------
f0 = .027 # la vela sta legata a un dito dall'albero
def bordo(v): return alb(A0 + 1.73 * v, f0 + .010 * math.sin(math.pi * v)) # inferitura
TT = 1.73 / (1.73 + 1.24)
def alto(u): return None
def pelle(u, v): # quadrilatero mura, bugna, penna, gola: i lati alti e bassi quasi dritti
    a, b, c, d = alb(A0, f0), bugna, penna, alb(AG, f0); q = (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v; q = q + np.array([0, -.030 * math.sin(math.pi * u) * (1 - v) ** 3, 0]) + dietro * .012 * math.sin(math.pi * v) * (1 - u) ** 6; f = (u / .42) * (2 - u / .42) if u < .42 else 1 - ((u - .42) / .58) ** 2; return q + np.array([0, 0, -1]) * (.215 * f * math.sin(math.pi * (.10 + .84 * v)) ** .8 * lerp(1, .55, v))
V0 = alb(A0); grid('vela', lambda i, j: pelle(j, i), 36, 26, 'dacron', uv=lambda i, j: (j, 1 - i), part='main', smooth=80); d_ = penna - bugna
for q, l in ((.95 / 2.80, .46), (1.90 / 2.80, .55)): p = penna - d_ * q; vv = 1 - q; a = [pelle(1 - k * l / lerp(1.967, 1.24, vv), vv + .0 - k * .06) for k in np.linspace(0, 1, 6)]; sweep('stecca', a, (.0025, .016), 'dacron', n=8, part='main', up=(0, 1, 0))
for i in range(8): p = alb(A0 + 1.73 * i / 7, f0 + .012); sweep('legatura', [alb(A0 + 1.73 * i / 7) + dietro * math.cos(a) * .0245 + np.array([0, 0, 1]) * math.sin(a) * .0245 + dietro * (.020 if abs(math.sin(a / 2)) < .35 else 0) for a in np.linspace(0, 2 * math.pi, 15)[:-1]], .0015, 'cord', n=5, closed=True, part='main', col=(.15, .15, .16))

# ---------- misure e uscita ----------
if __name__ == '__main__':
    M = raccogli(); BZ = not os.environ.get('SENZA')
    p = Pianta(M, -1.20, 1.20, .60, px=.0016 if BZ else .004); fl = p.y; pav = p.riquadro(.32 - HX, XO - .03 - HX, -.40, .40, .05); p.grana(pav * 1.0); p.usura(.8, 110, ((-.85, -.10), .40)); IM = p.immagini()
    T = Telo(768, 1024, (.86, .87, .88), lambda v: lerp(1.967, 1.24, v), 2.2); gr = (.80, .81, .83)
    for a in np.linspace(.12, .95, 8): T.riga([(0, a - .055), (1, a + .015)], 7, (.70, .72, .75), .55)
    for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)): [T.angolo(u, v, q, gr, .5) for q in (.42, .30, .19)]
    T.poli([(.16, .085), (.50, .075), (.50, .200), (.19, .245)], (.52, .60, .66)); T.riga([(.16, .085), (.50, .075), (.50, .200), (.19, .245), (.16, .085)], 9, gr)
    for v, l in ((1 - .95 / 2.80, .46), (1 - 1.90 / 2.80, .55)): k = l / lerp(1.967, 1.24, v); T.poli([(1, v - .012), (1, v + .006), (1 - k, v - .054), (1 - k, v - .072)], gr, .9)
    T.riga([(.004, 0), (.004, 1)], 26, gr); T.riga([(0, .004), (1, .004)], 26, gr); T.riga([(.996, 0), (.996, 1)], 14, gr); T.riga([(0, .996), (1, .996)], 20, gr); IM['dacron_colore'] = T.png()
    PERNI = dict(hull=(0, 0, 0), board=(xcb, YB, 0), rudder=P_(XR, 0, H0), mast=piede, boom=TR, pole=PP, main=V0)
    for k in list(M): # la geometria di timone, boma e picco e' gia' attorno al suo perno
        if k[0] in ('rudder', 'boom', 'pole'): M[k][0][:] += np.array(PERNI[k[0]])
    q, _ = quote(M, -1.16, 1.17, .56, 110); alto_ = lambda X: ys(X) - H0; wb = lambda d, u=0: TR + bm(d, u)
    SCHEDA = dict(id='optimist', nome='Optimist', persone=1, assi=ASSI,
        fonti=dict(regole='Regole di classe IODA 2020, https://www.ussailing.org/wp-content/uploads/2020/08/IODA-Class-Rules-2020.pdf', vela='Modulo di stazza della vela, https://www.svensksegling.se/om-oss/dokumentbanken/339-optimist-matformular-segel.pdf/', piani='Piani del 1948 di Clark Mills, https://stexboat.com/boat_building/plans/opti1948/opti_1948.htm', wikipedia='https://en.wikipedia.org/wiki/Optimist_(dinghy)'),
        misure=dict(lunghezza=reg(2.30, '3.2.2.5, tolleranza 7 mm'), larghezza=pub(1.13, 'piani: 44,5 pollici alla falchetta, senza bottazzo'), lunghezza_fondo=pub(XB, 'piani: specchio di prua inclinato'), larghezza_specchio=pub([.876, .978], 'piani: in basso e in alto'), larghezza_prua=pub([.495, .597], 'piani: in basso e in alto'), altezza_specchio=pub(.305, 'piani'), curva_del_fondo=pub([.066, .124], 'quanto salgono fondo a poppa e a prua sul punto piu\' basso: piani e regola 3.2.2.3'), immersione_scafo=sti(round(H0, 3), 'dal volume del modello, col peso qui sotto'), scassa=reg([.330, .017], '3.2.2.10 e 3.2.2.11'), albero_da_poppa=pub(2.007, 'piani: 79 pollici'), banco_albero=pub([XT0, XT1], 'piani, distanza dallo specchio'), ordinata=pub(XO, 'piani, distanza dallo specchio'), albero=reg(dict(diametro=.045, lunghezza=2.35), '3.5.2'), boma=reg(dict(lunghezza=2.057, diametro=.040), '3.5.3; diametro fra 29,5 e 55,5 mm'), picco=reg(dict(diametro=.0275, lunghezza=round(float(LP), 3)), '3.5.4, massimo 2,286'), deriva=reg([1.067, .285, .0145], '3.3.2: lunga, larga, spessa'), deriva_sotto_lo_scafo=sti(round(-b1 - H0, 3)), timone=sti([round(ht0 + .325, 3), .288, .0145], 'forma da foto; spessore 3.4.2.2'), barra=reg(.58, '3.4.2.4: massimo 0,75'), stick=reg(.60, '3.4.2.4: massimo 0,75, con la barra 1,20'), inclinazione_albero=sti(2.4, 'gradi verso poppa'), scassa_alta=sti(.30, 'dal fondo'), attacchi_scotta_sul_fondo=reg([.786, .894], '3.2.6.1, distanza dallo specchio')),
        pesi_kg=dict(**{k: (reg(v, '3.2.8') if k == 'scafo' else sti(v)) for k, v in PESO.items()}, totale=MASSA),
        perni=dict(hull=dict(cosa='scafo con sacche, cinghie e ferramenta'), board=dict(cosa='deriva a baionetta', scorre=[0, 1, 0], corsa=.62), rudder=dict(cosa='timone e barra', gira='attorno a y', massimo_gradi=60), mast=dict(cosa='albero', gira="attorno al proprio asse", asse=pt(su, 4)), boom=dict(cosa='boma con forcella', gira="attorno all'albero e in su"), pole=dict(cosa="picco (sprit): qui 'pole' e' il picco che regge la penna, non un bompresso", gira="attorno all'albero insieme al boma", punta=pt(PP + pc(LP))), main=dict(cosa='vela ferma di riferimento')),
        equipaggio=[dict(ruolo='timoniere', nota="posti a dritta; a sinistra cambia segno a z. Bacino: centro delle anche. Stimati da foto e dalle misure", posti=dict(centro=dict(quando='poco vento', bacino=pt(P_(.80, .20, fondo(.8) + .13)), piedi=tab([P_(1.02, .20, fondo(1.02) + .02), P_(.95, .05, fondo(.95) + .02)])), bordo=dict(quando='vento medio', bacino=pt(P_(.80, .555, ys(.8) + .105)), piedi=tab([P_(.90, .17, fondo(.9) + .03), P_(.70, .17, fondo(.7) + .03)])), cinghie=dict(quando='vento forte', bacino=pt(P_(.80, .72, ys(.8) + .045)), piedi=tab([P_(.88, .115, ho + .118), P_(.72, .110, ho + .125)])), poppa=dict(quando='al lasco con onda', bacino=pt(P_(.38, .50, ys(.38) + .105)), piedi=tab([P_(.62, .16, fondo(.6) + .03), P_(.45, .16, fondo(.45) + .03)]))), lungo_barca=dict(x=[round(.30 - HX, 3), round(.96 - HX, 3)], nota='fin dove puo\' scorrere il bacino'), mani=dict(stick=pt(PERNI['rudder'] + np.array([.560, yt + .060, 0])), scotta=pt(P_(.84, 0, fondo(.84) + .10))))],
        timone=dict(asse=pt(PERNI['rudder']), agugliotti=[round(h - H0, 3) for h in HG], snodo_stick=pt(PERNI['rudder'] + np.array([.560, yt + .058, 0]))),
        albero=dict(piede=pt(piede), testa=pt(alb(2.35)), al_banco=pt(P_(2.007, 0, ht)), asse=pt(su, 4), trozza=pt(TR), sartie=[]),
        vele=dict(main=dict(tipo='tarchia: quattro lati, legata ad albero e boma', angoli=dict(mura=pt(alb(A0, f0)), gola=pt(alb(AG, f0)), penna=pt(penna), bugna=pt(bugna)), lati_m=dict(inferitura=reg(1.73, 'massimo'), testa=reg(1.24, 'massimo'), balumina=reg(2.80, 'massimo'), diagonale=reg(2.55, 'fra 2,45 e 2,58'), base=sti(1.97, 'dalla diagonale')), contorno=dict(inferitura=tab([pelle(0, v) for v in np.linspace(0, 1, 9)]), testa=tab([pelle(u, 1) for u in np.linspace(0, 1, 7)]), balumina=tab([pelle(1, v) for v in np.linspace(0, 1, 9)]), base=tab([pelle(u, 0) for u in np.linspace(0, 1, 9)])), stecche=[dict(dalla_penna=.95, lunga=.46), dict(dalla_penna=1.90, lunga=.55)], freccia_massima=.10, superficie_m2=dict(modello=area([alb(A0), bugna, penna, gola]), dichiarata=pub(3.3, 'wikipedia')))),
        scotte=dict(randa=dict(sul_boma=tab([wb(.78, -.058), wb(LB - .10, -.058)]), sul_boma_distanza=[.78, round(LB - .10, 3)], sullo_scafo=pt(P_(.84, 0, fondo(.84) + .10)), attacchi=tab([P_(.786, 0, fondo(.786) + .018), P_(.894, 0, fondo(.894) + .018)]), parti=3, nota='dal bozzello di varea a quello a meta\' boma, poi al bozzello col cricco sul fondo e in mano')), manovre=dict(tesabase=pt(wb(1.45, -.03)), caricabasso=pt(wb(.15, -.03)), paranco_picco=pt(PP)), trapezi=[],
        sezioni=sezioni(lambda x: (zs(clamp(x + HX, 0, L)), ys(clamp(x + HX, 0, L)) - H0, (yb(x + HX) if x + HX < XB else lerp(yb(XB), ys(L), (x + HX - XB) / (L - XB))) - H0, zc(min(x + HX, XB)) if x + HX < XB else lerp(zc(XB), zs(L), (x + HX - XB) / (L - XB))), -HX, L - HX), quote=q)
    parti, O = chiudi('optimist', M, PERNI, IM, SCHEDA, p)
