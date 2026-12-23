# Il 29er modellato in Blender: scafo aperto a conchiglia, trave dell'albero a V, attrezzatura di coperta, antenne, appendici.
# Coordinate del gioco: x prua, y alto, z dritta. In Blender: (x, -z, y). Uscita: data/boat.json, data/deck.webp
import bpy, bmesh, math, json, base64, sys, os
import numpy as np
from mathutils import Vector, Matrix
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
D = math.pi / 180
clamp = lambda x, a, b: max(a, min(b, x))
lerp = lambda a, b, t: a + (b - a) * t
def sm(a, b, x): t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def interp(x, xs, ys): # Hermite monotona
    xs = np.array(xs, float); ys = np.array(ys, float); x = clamp(x, xs[0], xs[-1]); i = int(clamp(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)); d = np.diff(ys) / np.diff(xs); m = np.r_[d[0], [0 if d[k - 1] * d[k] <= 0 else 2 * d[k - 1] * d[k] / (d[k - 1] + d[k]) for k in range(1, len(d))], d[-1]]
    h = xs[i + 1] - xs[i]; t = (x - xs[i]) / h; return (2*t**3 - 3*t**2 + 1) * ys[i] + (t**3 - 2*t**2 + t) * h * m[i] + (-2*t**3 + 3*t**2) * ys[i + 1] + (t**3 - t**2) * h * m[i + 1]

# ---------- forme dello scafo, misurate dalla vista in pianta ----------
XA, XF = -2.15, 2.30
W = lambda x: interp(x, [-2.15, -2.0, -1.5, -.9, -.35, -.12, .02, .22, .52, .8, 1.1, 1.66, 2.18, 2.30], [.835, .858, .878, .885, .882, .868, .825, .72, .58, .492, .405, .235, .078, .030])
G = lambda x: interp(x, [-2.15, -1.6, -.8, -.15, .3, .9, 1.6, 2.3], [.425, .455, .472, .478, .452, .428, .420, .432])      # falchetta
K = lambda x: interp(x, [-2.15, -1.2, -.1, .8, 1.6, 2.05, 2.22, 2.30], [-.035, -.085, -.125, -.125, -.090, -.035, .045, .16])   # chiglia
WL = lambda x: interp(x, [-2.15, -1.0, .2, .9, 1.6, 2.1, 2.30], [.515, .535, .455, .330, .175, .050, .012])                    # spigolo
FL = lambda x: interp(x, [-2.15, -1.6, -.4, .30, .50, .9, 1.5, 2.0, 2.30], [.118, .122, .118, .122, .175, .205, .285, .385, .425]) # piano interno
def spline(P, n): # B-spline cubica agganciata agli estremi
    P = np.array(P, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); m = len(P) - 3; o = []
    for t in np.linspace(0, m, n): i = min(int(t), m - 1); u = t - i; o.append(((1-u)**3 * P[i] + (3*u**3 - 6*u*u + 4) * P[i+1] + (-3*u**3 + 3*u*u + 3*u + 1) * P[i+2] + u**3 * P[i+3]) / 6)
    return np.array(o)
def outer(x):
    w, g, k, l = W(x), G(x), K(x), WL(x); f = max(0, w - l); d = g - k; b = min(.13, d * .34)
    return [(0, k), (.5 * l, k + .012), (.92 * l, k + .040), (l + .045 * min(1, f / .3), k + b), (l + f * .42, k + b + (g - k - b) * .42), (l + f * .80, k + b + (g - k - b) * .76), (w - .010, g - .034), (w + .002, g - .016)]
def inner(x):
    w, g, y = W(x), G(x), FL(x); a = max(.0, min(.47, w - .30 * sm(1.9, .4, x) - .04)); wi = w - .030
    if a < .02: a = min(.02, wi * .3)
    return [(0, y), (.5 * a, y), (.90 * a, y + .002), (a + (wi - a) * .22, y + (g - y) * .06), (a + (wi - a) * .52, y + (g - y) * .40), (a + (wi - a) * .82, y + (g - y) * .80), (wi - .004, g - .016), (wi + .006, g - .001)]
aft = lambda z: -.045 * math.exp(-((abs(z) - .47) / .20) ** 2) + .135 * sm(.60, .90, abs(z)) ** 1.5   # contorno dello specchio
def stations(n): t = np.linspace(0, 1, n); return XA + (XF - XA) * t
def sx(x, z): return x + aft(z) * sm(-1.70, -2.15, x)

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
SC = bpy.context.scene; PARTS = {}
def obj(name, verts, faces, mat, part='hull', smooth=40, uv=None, col=(1, 1, 1)):
    me = bpy.data.meshes.new(name); me.from_pydata([(v[0], -v[2], v[1]) for v in verts], [], [list(f) for f in faces]); me.update(); o = bpy.data.objects.new(name, me); SC.collection.objects.link(o); o['mat'] = mat; o['part'] = part; o['smooth'] = smooth; o['col'] = col
    if uv is not None: l = me.uv_layers.new(name='uv'); [setattr(l.data[i], 'uv', uv[me.loops[i].vertex_index]) for i in range(len(me.loops))]
    return o
def fix(o): # normali verso l'esterno
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o
def mirror(f, *a, **k): return [f(s, *a, **k) for s in (1, -1)]
def bevel(o, w, seg=3, ang=30):
    b = bmesh.new(); b.from_mesh(o.data); e = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > ang * D]; bmesh.ops.bevel(b, geom=e, offset=w, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o
def frame(d, up=(0, 1, 0)): d = np.array(d, float); d /= np.linalg.norm(d); u = np.array(up, float); s = np.cross(d, u); s = np.cross(d, [0, 0, 1.]) if np.linalg.norm(s) < 1e-4 else s; s /= np.linalg.norm(s); return d, s, np.cross(s, d)
def box(name, c, size, mat, rx=(1, 0, 0), up=(0, 1, 0), b=.004, seg=2, taper=(1, 1), **k): # size: lungo rx, alto, largo
    d, s, u = frame(rx, up); L, H, Z = [q / 2 for q in size]; v = []
    for i in (-1, 1):
        for j in (-1, 1):
            for m in (-1, 1): t = taper if i > 0 else (1, 1); v.append(np.array(c) + d * i * L + u * j * H * t[0] + s * m * Z * t[1])
    o = obj(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, **k); fix(o); return bevel(o, b, seg) if b else o
def sweep(name, path, r, mat, n=10, cap=True, sq=1, up=(0, 1, 0), uvs=6., closed=False, **k): # tubo lungo un cammino; r numero o funzione; sq = larghezza/altezza
    P = [np.array(p, float) for p in path]; m = len(P); V = []; F = []; U = []; L = 0
    for i, p in enumerate(P):
        t = P[(i + 1) % m] - P[i - 1] if closed else P[min(i + 1, m - 1)] - P[max(i - 1, 0)]; d, s, u = frame(t, up); R = r(i / max(1, m - 1)) if callable(r) else r; R = R if isinstance(R, tuple) else (R, R * sq); L += np.linalg.norm(P[i] - P[i - 1]) if i else 0
        for j in range(n + (0 if 0 else 1)): a = 2 * math.pi * j / n; V.append(p + u * math.cos(a) * R[0] + s * math.sin(a) * R[1]); U.append((L * uvs, j / n))
    q = n + 1
    for i in range(m if closed else m - 1):
        for j in range(n): a = i * q + j; b = ((i + 1) % m) * q + j; F.append((a, a + 1, b + 1, b))
    if cap and not closed: F.append([j for j in range(n)][::-1]); F.append([(m - 1) * q + j for j in range(n)])
    return obj(name, V, F, mat, uv=U, **k)
def arc(c, r, a0, a1, n, ax=(1, 0, 0), ay=(0, 1, 0)): ax, ay = np.array(ax, float), np.array(ay, float); return [np.array(c) + ax * r * math.cos(a) + ay * r * math.sin(a) for a in np.linspace(a0, a1, n)]
def lathe(name, c, axis, prof, mat, n=20, **k): # prof: (lungo l'asse, raggio)
    d, s, u = frame(axis, (0, 0, 1) if abs(axis[2]) < .9 else (0, 1, 0)); V = []; F = []; m = len(prof)
    for h, r in prof:
        for j in range(n): a = 2 * math.pi * j / n; V.append(np.array(c) + d * h + s * math.cos(a) * r + u * math.sin(a) * r)
    for i in range(m - 1):
        for j in range(n): a = i * n + j; b = i * n + (j + 1) % n; F.append((a, b, b + n, a + n))
    F.append(list(range(n))[::-1]); F.append([(m - 1) * n + j for j in range(n)]); return fix(obj(name, V, F, mat, **k))
def grid(name, f, nu, nv, mat, uv=None, **k):
    V = []; F = []; U = []
    for i in range(nu + 1):
        for j in range(nv + 1): V.append(f(i / nu, j / nv)); U.append(uv(i / nu, j / nv) if uv else (i / nu, j / nv))
    for i in range(nu):
        for j in range(nv): a = i * (nv + 1) + j; F.append((a, a + nv + 1, a + nv + 2, a + 1))
    return obj(name, V, F, mat, uv=U, **k)

# ---------- guscio esterno, falchetta, interno ----------
NX = 74; NS = 15; X = np.array([XA + (XF - XA) * t for t in np.linspace(0, 1, NX)]); hull = []; deck = []
for x in X:
    a = spline(outer(x), NS); b = spline(inner(x), NS); g = G(x); w = W(x)
    rim = [(w - .011 + .013 * math.cos(q), g - .013 + .013 * math.sin(q)) for q in np.linspace(-.35, math.pi * .62, 6)]
    hull.append(a); deck.append((b, rim))
def ring(s): # un fianco: esterno + bordo
    V = []; F = []; m = NS + 6
    for i, x in enumerate(X):
        for z, y in list(hull[i]) + list(deck[i][1]): V.append((sx(x, z), y, z * s))
    for i in range(NX - 1):
        for j in range(m - 1): a = i * m + j; f = (a, a + 1, a + m + 1, a + m); F.append(f if s > 0 else f[::-1])
    return V, F, m
for s in (1, -1): V, F, m = ring(s); obj('scafo%d' % s, V, F, 'gel', smooth=60, uv=[(v[0], v[1]) for v in V])
for s in (1, -1): # interno
    V = []; F = []; m = NS + 1
    for i, x in enumerate(X):
        for z, y in list(deck[i][0]) + [deck[i][1][-1]]: V.append((sx(x, z), y, z * s))
    for i in range(NX - 1):
        for j in range(m - 1): a = i * m + j; f = (a, a + m, a + m + 1, a + 1); F.append(f if s > 0 else f[::-1])
    obj('interno%d' % s, V, F, 'deck', smooth=60)
for s in (1, -1): # specchio: fra fondo e piano, con labbro arrotondato
    A = [(z, y) for z, y in hull[0]] ; B = [(z, y) for z, y in deck[0][0]]; V = []; F = []; n = NS
    for j in range(n):
        for q in (0, .18, .5, .82, 1):
            z = lerp(A[j][0], B[j][0], q); y = lerp(A[j][1], B[j][1], q); V.append((sx(XA, z) - .012 * math.sin(math.pi * q) , y, z * s))
    for j in range(n - 1):
        for q in range(4): a = j * 5 + q; f = (a, a + 1, a + 6, a + 5); F.append(f if s > 0 else f[::-1])
    obj('specchio%d' % s, V, F, 'gel', smooth=60, uv=[(v[0], v[1]) for v in V])
def deckY(x, z):
    b = np.array(spline(inner(x), 40)); return float(np.interp(abs(z), b[:, 0], b[:, 1]))

# ---------- trave a V sotto l'albero ----------
ZB = .815
xa = lambda z: .205 - .435 * (abs(z) / ZB) ** 1.05            # spigolo di poppa
xf = lambda z: .430 + .040 * (abs(z) / .5) ** 2 if abs(z) < .5 else .470 - .56 * ((abs(z) - .5) / .315) ** 1.6 # spigolo di prua
yb = lambda z: .262 + .205 * (abs(z) / ZB) ** 1.45
def beam():
    nz = 41; prof = []; V = []; F = []; U = []
    for i in range(nz):
        z = lerp(-ZB, ZB, i / (nz - 1)); a, f, y = xa(z), max(xf(z), xa(z) + .03), yb(z); r = .016; lo = FL(a) - .01; lf = FL(min(f, 2)) - .02
        y = max(y, min(deckY(a, z), G(a)) + .004, min(deckY(f, z), G(f)) + .004); lo = min(deckY(a - .03, z) - .006, y - .02); lf = min(deckY(f + .012, z) - .006, y - .02)
        pr = [(a - .030, lo), (a - .018, lo + .3 * (y - lo)), (a - .004, y - .030)] + [(a + r - r * math.cos(q), y - r + r * math.sin(q)) for q in np.linspace(0, math.pi / 2, 5)] + [(lerp(a, f, .33), y + .001), (lerp(a, f, .66), y + .001)] + [(f - r + r * math.sin(q), y - r + r * math.cos(q)) for q in np.linspace(0, math.pi / 2, 5)] + [(f + .004, y - .05 if y - .05 > lf else (y + lf) / 2), (f + .012, lf)]
        prof.append(pr); m = len(pr)
        for x, yy in pr: V.append((x, yy, z))
    for i in range(nz - 1):
        for j in range(m - 1): a = i * m + j; F.append((a, a + 1, a + m + 1, a + m))
    return fix(obj('trave', V, F, 'deck', smooth=50))
beam()
# ---------- pozzetto ----------
def strap(s): # cinghia imbottita, tesa fra due cimette
    z = .31 * s; pts = [(lerp(-.32, -1.86, t), .205 + .030 * math.sin(math.pi * t), z) for t in np.linspace(0, 1, 18)]; sweep('cinghia', pts, lambda t: (.0105 + .004 * math.sin(math.pi * min(1, t * 12, (1 - t) * 12) / 2), .034), 'strap', n=14, sq=1, smooth=60)
    for t in (.03, .97): p = pts[1 if t < .5 else -2]; box('fibbia', p, (.03, .024, .074), 'black', b=.003)
    sweep('cimetta', [(-.30, .206, z), (-.05, .16, z * .98), (.14, .150, z * .95)], .0028, 'cord', n=6); sweep('cimetta', [(-1.88, .206, z), (-2.10, .165, s * .40)], .0028, 'cord', n=6); sweep('cimetta', [(-1.88, .206, z), (-1.70, .17, s * .02)], .0028, 'cord', n=6)
    for (x, zz) in ((.145, z * .95), (-2.11, s * .40)): lathe('occhiello', (x, deckY(x, zz) + .004, zz), (0, 1, 0), [(0, .010), (.006, .010), (.010, .005)], 'steel', n=10)
mirror(strap)
def rail(s): # listello antiscivolo sul raccordo
    pts = [];
    for t in np.linspace(0, 1, 20): x = lerp(-.13, -1.17, t); z = s * (.495 + .035 * math.sin(math.pi * t) * .6 + .015 * t); pts.append((x, deckY(x, z) + .004, z))
    sweep('listello', pts, lambda t: (.016 * min(1, .55 + 6 * t, .55 + 6 * (1 - t)), .024), 'grip', n=12, smooth=60)
mirror(rail)
sweep('spina', [(-.50, .158, 0), (-1.76, .152, 0)], .0165, 'alu', n=16, smooth=60)
for x in (-.52, -1.12, -1.74): box('sella', (x, .134, 0), (.05, .034, .05), 'black', b=.006)
# scassa della deriva con guarnizione
sl = [(lerp(-.285, .055, t), 0) for t in np.linspace(0, 1, 26)]; prof = lambda t: .021 * math.sin(math.pi * clamp(t, 0, 1)) ** .62 + .001
V = [];
for side in (1, -1):
    for i, (x, _) in enumerate(sl): V.append((x, .1235, side * prof(i / 25)))
n_ = len(sl); obj('scassa', V, [(i, i + 1, n_ + i + 1, n_ + i) for i in range(n_ - 1)], 'black')
for side in (1, -1): sweep('guarnizione', [(x, .124, side * (prof(i / 25) + .004)) for i, (x, _) in enumerate(sl)], .004, 'black', n=8)
# rotaia curva del fiocco autovirante, sopra la trave
trk = [(xf(z) - .034, yb(z) + .013, z) for z in np.linspace(-.425, .425, 25)]; sweep('rotaia', trk, lambda t: (.0085, .0115), 'black', n=8, smooth=30)
for z in np.linspace(-.40, .40, 9): lathe('vite', (xf(z) - .034, yb(z) + .0215, z), (0, 1, 0), [(0, .0045), (.0012, .0042), (.0016, .002)], 'steel', n=8)
for s in (1, -1): box('fermo', (xf(.43) - .034, yb(.43) + .016, s * .435), (.022, .026, .030), 'black', b=.004)
# piede d'albero e landa
box('scassa_albero', (.300, .272, 0), (.15, .018, .075), 'black', b=.004); lathe('perno', (.300, .28, -.045), (0, 0, 1), [(0, .006), (.09, .006)], 'steel', n=10)
def block(name, c, r, ax, mat='black', up=(0, 1, 0), th=.012, part='hull'): # bozzello: due guance forate e puleggia
    ax = np.array(ax, float); ax /= np.linalg.norm(ax); c = np.array(c, float)
    for q in (1, -1): lathe(name + 'g', c + ax * q * th * .62, ax * q, [(0, r * .96), (th * .25, r), (th * .5, r * .93), (th * .52, r * .55), (th * .30, r * .50), (th * .30, r * .22), (th * .62, r * .20)], mat, n=22, part=part)
    lathe(name + 'p', c - ax * th * .5, ax, [(0, r * .90), (th * .30, r * .74), (th * .70, r * .74), (th, r * .90)], 'alu', n=22, part=part)
def shoulder(s):
    p = (-.045, G(-.045) + .036, s * .765); block('ratchet', p, .036, (.25, .25, s), th=.018); lathe('molla', (p[0], p[1] - .058, p[2]), (0, 1, 0), [(0, .016), (.006, .018), (.022, .013), (.026, .010)], 'black', n=14)
    q = (-.160, G(-.16) + .012, s * .838); box('landa', (q[0], q[1] + .045, q[2]), (.022, .125, .0045), 'steel', rx=(1, 0, 0), b=.0015); [lathe('foro', (q[0], q[1] + .02 + .018 * i, q[2] - .004), (0, 0, 1), [(0, .0035), (.008, .0035)], 'black', n=8) for i in range(5)]
    for i, dx in enumerate((-.055, -.095)): # strozzatori delle manovre
        c = (xa(.70) + dx + .02, yb(.70) + .012, s * (.700 + .018 * i)); box('strozza', c, (.044, .018, .020), 'black', rx=(.45, 0, s * .9), b=.004); [lathe('camma', (c[0] + k * .008 * .9, c[1] + .010, c[2] - k * .008 * .45 * s), (0, 1, 0), [(0, .0085), (.007, .0085), (.009, .006)], 'black', n=12) for k in (1, -1)]
    for i, c in enumerate(('red', 'blue', 'blue')): # paranchi lungo la trave
        o = .010 * i; sweep('paranco', [(xa(z) - .012 - o, yb(z) + .010 + .012 * math.sin(math.pi * abs(z) / .7), s * z) for z in np.linspace(.03, .70, 10)], .0026, 'cord', n=6, col={'red': (.55, .05, .05), 'blue': (.10, .32, .62)}[c])
mirror(shoulder)
for z in (.012, -.012): block('rinvio', (.188, .245, z * 2.2), .015, (0, 0, 1), th=.008)
for x, z in ((-.55, .155), (-.20, .155)): box('strozz', (x, FL(x) + .014, z), (.040, .024, .030), 'black', b=.005); [lathe('camma', (x, FL(x) + .026, z + k * .009), (0, 1, 0), [(0, .009), (.008, .009), (.010, .006)], 'black', n=12) for k in (1, -1)]
# briglia della randa a poppa
for s in (1, -1): sweep('briglia', [(-1.96, .158, s * .33), (-1.70, .30, s * .10), (-1.58, .395, 0)], .0030, 'cord', n=6, col=(.05, .05, .06))
lathe('anello', (-1.58, .400, -.004), (0, 0, 1), [(0, .013), (.008, .013)], 'steel', n=14); block('boz_briglia', (-1.58, .436, 0), .021, (0, 0, 1), th=.012)
# tondi di ispezione e scarichi
for x, z in ((-1.95, .56), ): lathe('tappo', (x, deckY(x, z) + .001, z), (0, 1, 0), [(0, .058), (.005, .057), (.007, .050), (.005, .048), (.005, .012), (.009, .010)], 'white', n=28)
def drain(s): lathe('scarico', (XA - .010 + aft(.33), .055, s * .33), (-1, 0, 0), [(-.004, .046), (.004, .045), (.007, .036), (.003, .033)], 'black', n=24)
mirror(drain)
def pad(s): # paraurti grigi sulla falchetta
    for x0, x1 in ((-.02, .55), (-1.95, -.35)):
        pts = [(lerp(x0, x1, t), G(lerp(x0, x1, t)) - .012, s * (W(lerp(x0, x1, t)) - .003)) for t in np.linspace(0, 1, 16)]; sweep('bordo', pts, lambda t: (.019 * min(1, .3 + 9 * t, .3 + 9 * (1 - t)), .0125 * min(1, .3 + 9 * t, .3 + 9 * (1 - t))), 'grip', n=12, smooth=60)
mirror(pad)
# portatimone: due bracci e piastra
XR = -2.40
for s in (1, -1): sweep('braccio', [(-2.115, .137, s * .175), (-2.20, .160, s * .135), (XR + .035, .235, s * .014)], .0125, 'carbon', n=12); sweep('braccio', [(-2.150, .030, s * .11), (XR + .035, .045, s * .012)], .0105, 'carbon', n=12); box('base', (-2.10, .130, s * .175), (.085, .016, .050), 'black', b=.004); box('base2', (-2.158, .030, s * .11), (.012, .050, .045), 'black', b=.003)
o = obj('triangolo', [(-2.09, .148, .14), (-2.09, .148, -.14), (XR + .04, .245, -.016), (XR + .04, .245, .016), (-2.09, .142, .14), (-2.09, .142, -.14), (XR + .04, .239, -.016), (XR + .04, .239, .016)], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], 'black'); fix(o); bevel(o, .0015, 1)
sweep('montante', [(XR + .035, .02, 0), (XR + .035, .30, 0)], .0135, 'carbon', n=12)
for y in (.045, .245): box('femminella', (XR + .018, y, 0), (.05, .016, .036), 'alu', b=.003)
# musone e battagliola: piastra nera col passaggio del bompresso
box('musone', (2.235, .452, 0), (.17, .012, .078), 'black', b=.004, taper=(1, .6)); sweep('manicotto', [(2.17, .478, .005), (2.36, .470, 0)], .0305, 'black', n=18); box('puntale', (2.315, .400, 0), (.05, .09, .038), 'black', b=.010)
lathe('landaprua', (2.12, .466, -.004), (0, 0, 1), [(0, .009), (.008, .009)], 'steel', n=12)
# telo del gennaker a prua (dritta il bompresso), bocca ad arco, calza in pozzetto
def cover(u, v): # u da poppa a prua, v da sinistra a dritta
    x = lerp(.475, 1.64, u); zl = lerp(-.405, -.205, u); zr = lerp(.030, .185, u); z = lerp(zl, zr, v); y0 = max(deckY(x, z), FL(x)) + .012; hump = (.050 + .085 * sm(.45, 1, u)) * math.sin(math.pi * v) ** .8; base = lerp(max(deckY(x, zl), FL(x)), max(deckY(x, zr), FL(x)), v) + .012
    return (x, max(y0, base + hump), z)
grid('telo', cover, 34, 16, 'mesh', uv=lambda u, v: (u * .5, v), smooth=80)
def hood(u, v): x = lerp(1.67, 2.17, u); w = W(x) - .026; z = lerp(-w, w, v); return (x, G(x) - .010 + (.012 + .040 * (1 - u)) * math.sin(math.pi * v), z)
grid('telo2', hood, 14, 10, 'mesh', uv=lambda u, v: (.80 + u * .18, v), smooth=80)
sweep('bocca', [cover(1, v) for v in np.linspace(0, 1, 16)], .0085, 'orange', n=8)
def sock(u, v): x = lerp(.175, -.66, u); w = lerp(.150, .115, u); a = math.pi * v; r = lerp(.055, .040, u); return (x, .127 + r * math.sin(a) ** .7 * (1 + .10 * math.sin(u * 23)), -.225 - w * math.cos(a) + .010 * math.sin(u * 9))
grid('calza', sock, 30, 14, 'mesh', uv=lambda u, v: (.5 + u * .28, v), smooth=80)
sweep('calzafine', [sock(1, v) for v in np.linspace(0, 1, 12)], .006, 'orange', n=8)
# antisdrucciolo sulla trave: strisce dipinte nella texture. Viti e giunti: idem.

# ---------- appendici ----------
def foil(name, c0, c1, y0, y1, xc, mat, part, tc=.12, sweepb=0, tip=.12, n=14, m=16, x0=0): # corda da c0 a c1, profilo NACA, punta ellittica
    V = []; F = []; ny = m
    ys = [lerp(y0, y1, t) for t in np.linspace(0, 1, ny)]
    pr = [];
    for i in range(2 * n): a = i / (2 * n) * 2 * math.pi; u = .5 - .5 * math.cos(a); t = 5 * tc * (.2969 * math.sqrt(u) - .1260 * u - .3516 * u * u + .2843 * u ** 3 - .1036 * u ** 4); pr.append((u, t if i <= n else -t))
    for k, y in enumerate(ys):
        t = k / (ny - 1); q = max(0, (t - (1 - tip)) / tip); c = lerp(c0, c1, t) * math.sqrt(max(.02, 1 - q * q * .985)); xm = xc + sweepb * t + .10 * (lerp(c0, c1, t) - c)
        for u, h in pr: V.append((xm + c * (.35 - u) + x0, y, h * c))
    w = 2 * n
    for k in range(ny - 1):
        for i in range(w): a = k * w + i; b = k * w + (i + 1) % w; F.append((a, b, b + w, a + w))
    F.append(list(range(w))); F.append([(ny - 1) * w + i for i in range(w)][::-1]); return fix(obj(name, V, F, mat, part=part, smooth=60))
foil('deriva', .330, .235, .20, -1.02, -.095, 'white', 'board', tc=.10, sweepb=-.03); box('testa', (-.105, .225, 0), (.30, .030, .034), 'white', b=.008, part='board'); sweep('maniglia', arc((-.06, .24, 0), .035, 0, math.pi, 10, (1, 0, 0), (0, 1, 0)), .004, 'cord', n=6, part='board', col=(.9, .25, .1))
# timone: origine sull'asse
foil('pala', .235, .165, .16, -.86, -.075, 'white', 'rudder', tc=.115, sweepb=-.02); box('cassa', (-.062, .205, 0), (.150, .330, .040), 'carbon', b=.010, part='rudder'); box('piastra', (-.02, .375, 0), (.13, .020, .052), 'black', b=.004, part='rudder')
sweep('barra', [(-.02, .392, 0), (.12, .400, 0), (.86, .418, 0)], lambda t: lerp(.0155, .0125, t), 'carbon', n=14, part='rudder'); lathe('giunto', (.855, .418, 0), (1, 0, .0), [(0, .0125), (.02, .0135), (.045, .009)], 'black', n=12, part='rudder'); lathe('snodo', (.885, .418, 0), (0, 1, 0), [(0, .010), (.03, .010), (.034, .006)], 'black', n=12, part='rudder')

# ---------- antenne ----------
MX = .300; mastX = lambda y: MX - .046 * (y - .28) - .0030 * (y - .28) ** 2
ys = [lerp(.28, 6.56, t) for t in np.linspace(0, 1, 34)]
sweep('albero', [(mastX(y), y, 0) for y in ys], lambda t: (lerp(.0345, .0205, max(0, (t - .45) / .55)), lerp(.0285, .0175, max(0, (t - .45) / .55))), 'carbon', n=18, up=(1, 0, 0), part='mast', smooth=60)
for y, h in ((2.10, .05), (4.25, .05)): sweep('fascia', [(mastX(y - h), y - h, 0), (mastX(y + h), y + h, 0)], (.0355 if y < 3 else .0325), 'alu', n=18, sq=.84, up=(1, 0, 0), part='mast', smooth=60)
sweep('manica', [(mastX(y), y, 0) for y in np.linspace(.70, 2.35, 12)], (.0385), 'sleeve', n=16, sq=.80, up=(1, 0, 0), part='mast', smooth=60)
HO, SP = 4.75, 2.92
def rigside(s):
    root = np.array((mastX(SP) - .01, SP, s * .02)); tip = np.array((mastX(SP) - .13, SP + .015, s * .445)); sweep('crocetta', [root, lerp(root, tip, .5), tip], lambda t: (.0065, .0125), 'carbon', n=10, part='mast', up=(0, 1, 0)); lathe('punta', tip - np.array([0, 0, 0]), (0, 0, s), [(-.012, .010), (.006, .009), (.010, .004)], 'black', n=10, part='mast')
    ch = (-.160, G(-.16) + .118, s * .838); sweep('sartia', [(mastX(HO) - .01, HO, s * .018), tip], .0019, 'steel', n=6, part='mast'); sweep('sartia', [tip, ch], .0019, 'steel', n=6, part='mast'); sweep('arridatoio', [np.array(ch) + (tip - ch) * .015, np.array(ch) + (tip - ch) * .055], .0055, 'steel', n=8, part='mast')
mirror(rigside)
box('attacco', (mastX(SP) - .005, SP, 0), (.07, .05, .062), 'alu', b=.006, part='mast'); box('attaccosartie', (mastX(HO), HO, 0), (.06, .10, .052), 'alu', b=.008, part='mast'); block('pul_drizza', (mastX(5.48) + .036, 5.48, 0), .018, (0, 0, 1), th=.010, part='mast'); lathe('testa', (mastX(6.56), 6.55, 0), (0, 1, 0), [(0, .024), (.018, .022), (.026, .012)], 'black', n=16, part='mast')
box('snodo_boma', (mastX(1.28) - .035, 1.28, 0), (.05, .055, .034), 'black', b=.006, part='mast'); box('cursore_gnav', (mastX(1.98) - .030, 1.98, 0), (.028, .070, .038), 'black', b=.005, part='mast')
for i, c in enumerate(((.12, .30, .60), (.75, .72, .60), (.05, .35, .20))): sweep('drizza', [(mastX(y) - .034 * (1 if i else -1), y, (i - 1) * .012) for y in np.linspace(.42, 1.9 if i else 5.4, 14)], .0026, 'cord', n=6, part='mast', col=c)
# boma: origine alla trozza, verso poppa -x
sweep('boma', [(-.045, 0, 0), (-1.1, 0, 0), (-2.27, 0, 0)], .0285, 'carbon', n=20, part='boom', smooth=60); lathe('tappo_boma', (-2.265, 0, 0), (-1, 0, 0), [(0, .0300), (.018, .0300), (.026, .024)], 'black', n=20, part='boom')
for x in (-.62, -1.10): sweep('collare', [(x + .02, 0, 0), (x - .02, 0, 0)], .0305, 'alu', n=20, part='boom', smooth=60)
block('boz_mezzo', (-1.02, -.066, 0), .026, (0, 0, 1), th=.016, part='boom'); sweep('stroppo', arc((-1.02, -.004, 0), .040, 0, 2 * math.pi, 16, (0, 1, 0), (0, 0, 1)), .0028, 'cord', n=6, part='boom', closed=True, cap=False); block('boz_fine', (-1.86, -.056, 0), .020, (0, 0, 1), th=.012, part='boom'); sweep('stroppo', arc((-1.86, -.002, 0), .036, 0, 2 * math.pi, 16, (0, 1, 0), (0, 0, 1)), .0028, 'cord', n=6, part='boom', closed=True, cap=False)
box('strozza_base', (-.80, -.036, 0), (.06, .014, .030), 'black', b=.004, part='boom'); sweep('tesabase', [(-.80, -.034, .012), (-1.6, -.036, .010), (-2.25, .0, .0)], .0026, 'cord', n=6, part='boom', col=(.75, .72, .20))
sweep('bompresso', [(0, 0, 0), (-.9, 0, 0), (-1.95, 0, 0)], .0235, 'carbon', n=18, part='pole', smooth=60); lathe('punta_bomp', (0, 0, 0), (1, 0, 0), [(-.02, .0250), (.012, .0250), (.020, .018)], 'black', n=18, part='pole')
# carrello del fiocco e maniglia del trapezio
box('carrello', (0, .013, 0), (.040, .020, .056), 'black', b=.005, part='car'); block('boz_carrello', (0, .043, 0), .017, (1, 0, 0), th=.010, part='car')
sweep('maniglia_tr', arc((0, 0, 0), .050, -.25 * math.pi, 1.25 * math.pi, 14, (0, 0, 1), (0, 1, 0)), .0035, 'steel', n=8, part='handle'); sweep('impugnatura', [(0, -.036, -.050), (0, -.036, .050)], .0125, 'grip', n=14, part='handle'); lathe('occhio', (0, .055, -.004), (0, 0, 1), [(0, .008), (.008, .008)], 'steel', n=10, part='handle')
lathe('gancio', (0, 0, -.005), (0, 0, 1), [(0, .018), (.010, .018)], 'steel', n=14, part='ring')
if __name__ == '__main__': exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'boat_out.py')).read())
