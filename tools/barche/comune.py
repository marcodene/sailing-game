# Attrezzi comuni per modellare in Blender le altre barche (49er, ILCA 7, Optimist): forme, misure, occlusione, uscita in .glb, .blend e .json.
# Coordinate del gioco: x prua, y alto, z dritta, in metri. In Blender: (x, -z, y). Origine: mezzeria, meta' della lunghezza, pelo dell'acqua con l'equipaggio a bordo.
# Uso: python tools/barche/<barca>.py   (serve il modulo bpy di Blender 5, con numpy, scipy, trimesh, embreex e opencv)
import bpy, bmesh, math, json, base64, struct, os, time
import numpy as np, cv2, trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from mathutils import Vector
QUI = os.path.dirname(os.path.abspath(__file__)); DATI = os.path.join(QUI, '..', '..', 'data', 'barche'); D = math.pi / 180
GIOCO = bool(os.environ.get('GIOCO')) # GIOCO=1: niente .glb e .blend, si scrive il file leggero che il gioco scarica (data/<id>.json e due immagini della coperta), come tools/boat.py fa per il 29er
clamp = lambda x, a, b: max(a, min(b, x))
lerp = lambda a, b, t: a + (b - a) * t
def sm(a, b, x): t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
S_ = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
def interp(x, xs, ys): # curva liscia per punti dati, senza gobbe fra l'uno e l'altro (Hermite monotona)
    xs = np.array(xs, float); ys = np.array(ys, float); x = clamp(x, xs[0], xs[-1]); i = int(clamp(np.searchsorted(xs, x) - 1, 0, len(xs) - 2)); d = np.diff(ys) / np.diff(xs); m = np.r_[d[0], [0 if d[k - 1] * d[k] <= 0 else 2 * d[k - 1] * d[k] / (d[k - 1] + d[k]) for k in range(1, len(d))], d[-1]]
    h = xs[i + 1] - xs[i]; t = (x - xs[i]) / h; return float((2*t**3 - 3*t**2 + 1) * ys[i] + (t**3 - 2*t**2 + t) * h * m[i] + (-2*t**3 + 3*t**2) * ys[i + 1] + (t**3 - t**2) * h * m[i + 1])
curva = lambda xs, ys: (lambda x: interp(x, xs, ys))
def spline(P, n): # B-spline cubica agganciata agli estremi
    P = np.array(P, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); m = len(P) - 3; o = []
    for t in np.linspace(0, m, n): i = min(int(t), m - 1); u = t - i; o.append(((1-u)**3 * P[i] + (3*u**3 - 6*u*u + 4) * P[i+1] + (-3*u**3 + 3*u*u + 3*u + 1) * P[i+2] + u**3 * P[i+3]) / 6)
    return np.array(o)
def passa(P, n): # Catmull-Rom: passa proprio per i punti. n: quanti punti, o l'elenco dei posti (0 = primo punto, 1 = secondo...)
    P = np.array(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); m = len(P) - 1; o = []
    for t in n if hasattr(n, '__len__') else np.linspace(0, m, n): i = min(int(t), m - 1); u = t - i; a, b, c, d = Q[i:i + 4]; o.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(o)
def raccordo(P, r, n=5): # spezzata con gli spigoli arrotondati: r un raggio per ogni punto interno (0 = vivo)
    P = [np.array(p, float) for p in P]; o = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]; u, v = a - b, c - b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); R = r[i - 1] if hasattr(r, '__len__') else r
        if R <= 0 or lu < 1e-6 or lv < 1e-6: o.append(b); continue
        u /= lu; v /= lv; an = math.acos(clamp(float(u @ v), -1, 1)); d = min(R / max(math.tan(an / 2), 1e-3), lu * .49, lv * .49)
        for t in np.linspace(0, 1, n): o.append((b + u * d) * (1 - t) ** 2 + b * 2 * t * (1 - t) + (b + v * d) * t * t)
    o.append(P[-1]); return np.array(o)

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
SC = bpy.context.scene
def obj(name, verts, faces, mat, part='hull', smooth=40, uv=None, col=(1, 1, 1)):
    me = bpy.data.meshes.new(name); me.from_pydata([(float(v[0]), -float(v[2]), float(v[1])) for v in verts], [], [list(f) for f in faces]); me.update(); o = bpy.data.objects.new(name, me); SC.collection.objects.link(o); o['mat'] = mat; o['part'] = part; o['smooth'] = smooth; o['col'] = col
    if uv is not None: l = me.uv_layers.new(name='uv'); [setattr(l.data[i], 'uv', uv[me.loops[i].vertex_index]) for i in range(len(me.loops))]
    return o
def fix(o): b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o # normali verso l'esterno
def due(f, *a, **k): return [f(s, *a, **k) for s in (1, -1)] # lo stesso pezzo a dritta e a sinistra
def bevel(o, w, seg=2, ang=30): b = bmesh.new(); b.from_mesh(o.data); e = [e for e in b.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > ang * D]; bmesh.ops.bevel(b, geom=e, offset=w, segments=seg, profile=.5, affect='EDGES', clamp_overlap=True); bmesh.ops.recalc_face_normals(b, faces=b.faces); b.to_mesh(o.data); b.free(); return o
def frame(d, up=(0, 1, 0)): d = np.array(d, float); d /= np.linalg.norm(d); u = np.array(up, float); s = np.cross(d, u); s = np.cross(d, [0, 0, 1.]) if np.linalg.norm(s) < 1e-4 else s; s /= np.linalg.norm(s); return d, s, np.cross(s, d)
def box(name, c, size, mat, rx=(1, 0, 0), up=(0, 1, 0), b=.004, seg=2, taper=(1, 1), **k): # size: lungo rx, alto, largo
    d, s, u = frame(rx, up); L, H, Z = [q / 2 for q in size]; v = []; seg = 1 if max(size) < .075 else seg # i pezzetti hanno lo smusso semplice
    for i in (-1, 1):
        for j in (-1, 1):
            for m in (-1, 1): t = taper if i > 0 else (1, 1); v.append(np.array(c) + d * i * L + u * j * H * t[0] + s * m * Z * t[1])
    o = obj(name, v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], mat, **k); fix(o); return bevel(o, b, seg) if b else o
def sweep(name, path, r, mat, n=10, cap=True, sq=1, up=(0, 1, 0), closed=False, prof=None, **k): # tubo lungo un cammino; r numero o funzione (alto, largo); prof: sezione qualunque, punti (alto, largo)
    P = [np.array(p, float) for p in path]; m = len(P); V = []; F = []; pf = np.array(prof, float) if prof is not None else None; n = len(pf) if pf is not None else n
    if GIOCO and pf is None: # per il gioco i tubi hanno anche l'uv (sei per metro lungo il tubo, un giro attorno): serve al disegno di carbonio, cime e nastri
        U = []; l = 0
        for i, p in enumerate(P):
            t = P[(i + 1) % m] - P[i - 1] if closed else P[min(i + 1, m - 1)] - P[max(i - 1, 0)]; d, s, u = frame(t, up); R = r(i / max(1, m - 1)) if callable(r) else r; R = R if isinstance(R, tuple) else (R, R * sq); l += np.linalg.norm(P[i] - P[i - 1]) if i else 0
            for j in range(n + 1): a = 2 * math.pi * j / n; V.append(p + u * math.cos(a) * R[0] + s * math.sin(a) * R[1]); U.append((l * 6, j / n))
        q = n + 1; F = [(i * q + j, i * q + j + 1, ((i + 1) % m) * q + j + 1, ((i + 1) % m) * q + j) for i in range(m if closed else m - 1) for j in range(n)]
        if cap and not closed: F.append(list(range(n))[::-1]); F.append([(m - 1) * q + j for j in range(n)])
        return obj(name, V, F, mat, uv=U, **k)
    for i, p in enumerate(P):
        t = P[(i + 1) % m] - P[i - 1] if closed else P[min(i + 1, m - 1)] - P[max(i - 1, 0)]; d, s, u = frame(t, up); R = r(i / max(1, m - 1)) if callable(r) else r; R = R if isinstance(R, tuple) else (R, R * sq)
        for j in range(n): a = 2 * math.pi * j / n; q = pf[j] if pf is not None else (math.cos(a), math.sin(a)); V.append(p + u * q[0] * R[0] + s * q[1] * R[1])
    for i in range(m if closed else m - 1):
        for j in range(n): a = i * n + j; b = ((i + 1) % m) * n + j; c = (j + 1) % n - j; F.append((a, a + c, b + c, b))
    if cap and not closed: F.append(list(range(n))[::-1]); F.append([(m - 1) * n + j for j in range(n)])
    o = obj(name, V, F, mat, **k); return fix(o)
def arc(c, r, a0, a1, n, ax=(1, 0, 0), ay=(0, 1, 0)): ax, ay = np.array(ax, float), np.array(ay, float); return [np.array(c) + ax * r * math.cos(a) + ay * r * math.sin(a) for a in np.linspace(a0, a1, n)]
def lathe(name, c, axis, prof, mat, n=16, **k): # tornito: prof (lungo l'asse, raggio)
    rm = max(q[1] for q in prof); n = min(n, 8 if rm < .009 else 10 if rm < .015 else 14 if rm < .024 else n)
    d, s, u = frame(axis, (0, 0, 1) if abs(axis[2]) < .9 else (0, 1, 0)); V = []; F = []; m = len(prof)
    for h, r in prof:
        for j in range(n): a = 2 * math.pi * j / n; V.append(np.array(c) + d * h + s * math.cos(a) * r + u * math.sin(a) * r)
    for i in range(m - 1):
        for j in range(n): a = i * n + j; b = i * n + (j + 1) % n; F.append((a, b, b + n, a + n))
    F.append(list(range(n))[::-1]); F.append([(m - 1) * n + j for j in range(n)]); return fix(obj(name, V, F, mat, **k))
def grid(name, f, nu, nv, mat, uv=None, giro=False, **k):
    V = []; F = []; U = []
    for i in range(nu + 1):
        for j in range(nv + 1): V.append(f(i / nu, j / nv)); U.append(uv(i / nu, j / nv) if uv else (i / nu, j / nv))
    for i in range(nu):
        for j in range(nv): a = i * (nv + 1) + j; q = (a, a + nv + 1, a + nv + 2, a + 1); F.append(q[::-1] if giro else q)
    return obj(name, V, F, mat, uv=U, **k)
def fasce(name, righe, mat, giro=False, **k): # superficie tesa fra righe di punti tutte lunghe uguale
    R = [np.array(r, float) for r in righe]; m = len(R[0]); V = np.vstack(R); F = []
    for i in range(len(R) - 1):
        for j in range(m - 1): a = i * m + j; q = (a, a + m, a + m + 1, a + 1); F.append(q[::-1] if giro else q)
    return obj(name, V, F, mat, **k)
def block(name, c, r, ax, mat='black', th=.012, part='hull', n=16): # bozzello: due guance forate e puleggia
    ax = np.array(ax, float); ax /= np.linalg.norm(ax); c = np.array(c, float)
    for q in (1, -1): lathe(name + 'g', c + ax * q * th * .62, ax * q, [(0, r * .96), (th * .25, r), (th * .5, r * .93), (th * .52, r * .55), (th * .30, r * .50), (th * .30, r * .22), (th * .62, r * .20)], mat, n=n, part=part)
    lathe(name + 'p', c - ax * th * .5, ax, [(0, r * .90), (th * .30, r * .74), (th * .70, r * .74), (th, r * .90)], 'alu', n=n, part=part)
def cima(name, pts, d=.005, col=(.85, .85, .82), part='hull', n=6, mat='cord', liscia=0, **k): return sweep(name, passa(pts, liscia) if liscia else pts, d / 2, mat, n=n, part=part, col=col, **k)
def occhiello(name, c, ax=(0, 1, 0), r=.011, mat='steel', part='hull', n=12): return lathe(name, c, ax, [(0, r), (.002, r * 1.05), (.005, r * .9), (.004, r * .55), (.0005, r * .5)], mat, n=n, part=part)
def golfare(name, c, w=.030, h=.016, d=(0, 0, 1), up=(0, 1, 0), mat='steel', part='hull', f=.0028): # ponticello: due piedini e un archetto
    c, d, up = np.array(c, float), np.array(d, float), np.array(up, float); d /= np.linalg.norm(d); up /= np.linalg.norm(up); sweep(name, [c + d * w / 2 * math.cos(a) + up * h * math.sin(a) for a in np.linspace(0, math.pi, 9)], f, mat, n=6, part=part); [lathe(name + 'v', c + d * q * w * .62, up, [(0, .0055), (.0016, .0052), (.0022, .003)], mat, n=8, part=part) for q in (1, -1)]
def strozza(name, c, rx=(1, 0, 0), s=1., part='hull', up=(0, 1, 0)): # strozzatore a camme
    d, z, u = frame(rx, up); c = np.array(c, float); box(name, c + u * .008 * s, (.046 * s, .014 * s, .022 * s), 'black', rx=rx, up=up, b=.003 * s, part=part); [lathe(name + 'c', c + u * .015 * s + z * k * .008 * s, u, [(0, .0078 * s), (.007 * s, .0078 * s), (.009 * s, .0055 * s)], 'black', n=10, part=part) for k in (1, -1)]
def ala(name, corda, entrata, ys, spess, mat, part, n=14, tc=None, giu=None): # profilo portante: corda(t), x del bordo d'entrata(t), quote; spess: massimo in metri
    V = []; F = []; pr = []; w = 2 * n
    for i in range(w): a = i / w * 2 * math.pi; u = .5 - .5 * math.cos(a); t = 5 * (.2969 * math.sqrt(u) - .1260 * u - .3516 * u * u + .2843 * u ** 3 - .1036 * u ** 4); pr.append((u, t if i <= n else -t))
    m = len(ys)
    for k, y in enumerate(ys):
        t = k / (m - 1); c = corda(t); x0 = entrata(t); T = spess(t) if callable(spess) else spess
        for u, h in pr: V.append((x0 - u * c, y if not giu else y + giu(t, u), h * T))
    for k in range(m - 1):
        for i in range(w): a = k * w + i; b = k * w + (i + 1) % w; F.append((a, b, b + w, a + w))
    F.append(list(range(w))); F.append([(m - 1) * w + i for i in range(w)][::-1]); return fix(obj(name, V, F, mat, part=part, smooth=60))
def lastra(name, contorno, sp, mat, part='hull', b=.003, asse=(0, 0, 1), seg=2, **k): # pezzo piatto: contorno (x, y) e spessore lungo z
    n = len(contorno); V = [(x, y, -sp / 2) for x, y in contorno] + [(x, y, sp / 2) for x, y in contorno]; F = [list(range(n))[::-1], [n + i for i in range(n)]] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]; o = fix(obj(name, V, F, mat, part=part, **k)); return bevel(o, b, seg, 50) if b else o

# colore (lineare), ruvidita', metallo, opacita'
MATERIALI = dict(gel=(.84, .85, .85, .20, 0, 1), deck=(1, 1, 1, 1, 0, 1), parete=(.80, .805, .80, .34, 0, 1), white=(.84, .85, .84, .28, 0, 1), black=(.018, .018, .020, .42, 0, 1), carbon=(.022, .023, .026, .34, .1, 1), alu=(.56, .57, .59, .36, 1, 1), scuro=(.045, .046, .050, .40, .8, 1), steel=(.62, .62, .61, .24, 1, 1), grip=(.105, .110, .118, .92, 0, 1), strap=(.020, .020, .023, .90, 0, 1), cord=(.78, .78, .75, .85, 0, 1), rete=(.42, .46, .49, .80, 0, 1), gomma=(.055, .058, .064, .70, 0, 1), pvc=(.72, .74, .76, .46, 0, 1), dacron=(.86, .87, .88, .62, 0, .97), tela=(.030, .032, .036, .48, 0, 1), film=(.60, .66, .70, .12, 0, .22), spi=(.78, .16, .10, .55, 0, .92), stecca=(.62, .05, .03, .5, 0, 1))

rng = np.random.default_rng(7)
def _arrays(o):
    me = o.data; me.set_sharp_from_angle(angle=o['smooth'] * D); me.calc_loop_triangles(); n = len(me.loops)
    for p in me.polygons: p.use_smooth = True
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); vi = np.empty(n, int); me.loops.foreach_get('vertex_index', vi); cn = np.array([c.vector[:] for c in me.corner_normals]); tr = np.array([t.loops[:] for t in me.loop_triangles]); uv = np.zeros((n, 2))
    if me.uv_layers: u = np.empty(n * 2); me.uv_layers[0].data.foreach_get('uv', u); uv = u.reshape(-1, 2)
    T = lambda a: np.c_[a[:, 0], a[:, 2], -a[:, 1]]; P = T(co)[vi]; N = T(cn); key = np.c_[np.round(P, 5), np.round(N, 2), np.round(uv, 4)]; _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); t = inv.ravel()[tr]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
    return P[i], N[i], uv[i], np.tile(np.array(o['col'][:]), (len(i), 1)), t
def _cat(L):
    P, N, U, C, T = [], [], [], [], []; k = 0
    for p, n, u, c, t in L: P.append(p); N.append(n); U.append(u); C.append(c); T.append(t + k); k += len(p)
    return [np.vstack(a) for a in (P, N, U, C, T)]
def raccogli(): # tutti i pezzi, per (parte, materiale)
    G = {}
    if os.environ.get('CONTA'): c = {}; [c.__setitem__(o.name.split('.')[0], c.get(o.name.split('.')[0], 0) + sum(len(p.vertices) - 2 for p in o.data.polygons)) for o in SC.collection.objects]; print(sorted(c.items(), key=lambda q: -q[1])[:40])
    L = [(o.name.split('.')[0], o['part'], o['mat'], _arrays(o)) for o in SC.collection.objects if 'mat' in o]; raddrizza([q for q in L if q[1] not in ('main', 'jib', 'gen')])
    for n, p, m, M in L: [G.setdefault((p, x), []).append(q) for x, q in (spacca(M, m, 'parete') if m == 'deck' else [(m, M)])]
    return {k: _cat(v) for k, v in G.items()}
def spacca(M, su, altro, soglia=.35): # la coperta e' dipinta dall'alto: pareti ripide e facce sotto prendono un bianco liscio, senno' il disegno si stira
    P, N, U, C, T = M; t = P[T]; q = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); b = q[:, 1] < soglia * np.maximum(np.linalg.norm(q, axis=1), 1e-12); o = []
    for m, f in ((su, T[~b]), (altro, T[b])):
        if len(f): v, k = np.unique(f, return_inverse=True); o.append((m, (P[v], N[v], U[v], C[v], k.reshape(-1, 3))))
    return o
def raddrizza(L, raggi=24): # ogni superficie mostra il diritto dal lato che si vede: pezzo per pezzo si contano i raggi liberi davanti e dietro
    R = RayMeshIntersector(maglia([q[3] for q in L])); g = np.random.default_rng(5); girati = {}
    for nome, _, _, (P, N, U, C, T) in L:
        t = P[T]; q = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); A = np.linalg.norm(q, axis=1); n = q / np.maximum(A, 1e-12)[:, None]; c = t.mean(1); a = np.abs(n[:, 1:2]) < .9; u = np.cross(n, np.where(a, [[0, 1., 0]], [[1., 0, 0]])); u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9); w = np.cross(n, u); vede = np.zeros(len(T))
        for i in range(raggi):
            r = math.sqrt((i + .5) / raggi); ph = 2.399963 * i + g.random(len(T)) * 6.283; lato = u * (r * np.cos(ph))[:, None] + w * (r * np.sin(ph))[:, None]; su = n * math.sqrt(1 - r * r)
            for s in (1, -1): vede += s * ~R.intersects_any(c + n * .0015 * s, lato + su * s)
        _, k = np.unique(np.round(P, 5), axis=0, return_inverse=True); k = k.reshape(-1)[T]; gr = connected_components(coo_matrix((np.ones(2 * len(T)), (np.r_[k[:, 0], k[:, 1]], np.r_[k[:, 1], k[:, 2]])), shape=(k.max() + 1,) * 2), directed=False)[1][k[:, 0]]
        voto = np.bincount(gr, weights=vede * A); f = voto[gr] < 0
        if f.any(): T[f] = T[f][:, ::-1]; N[np.unique(T[f])] *= -1; girati[nome] = girati.get(nome, 0) + round(float(A[f].sum() / 2), 3)
    print('girati verso chi guarda (m2):', girati)
def occlusione(P, N, R, k=64, far=1.4, eps=.0025): # quanto cielo vede ogni punto, 0..1; oltre "far" metri non conta
    out = np.zeros(len(P)); N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); a = np.abs(N[:, 1:2]) < .9; t = np.cross(N, np.where(a, [[0, 1., 0]], [[1., 0, 0]])); t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(N, t); O = P + N * eps
    for i in range(k):
        r = math.sqrt((i + .5) / k); ph = 2.399963 * i + rng.random(len(P)) * 6.283; d = t * (r * np.cos(ph))[:, None] + b * (r * np.sin(ph))[:, None] + N * math.sqrt(1 - r * r); loc, ir, _ = R.intersects_location(O, d, multiple_hits=False); out[ir] += np.clip(1 - np.linalg.norm(loc - O[ir], axis=1) / far, 0, 1) ** .7
    return 1 - out / k
def ombre(P, N, T, R, k, far, dentro=.03): # occlusione ai vertici. Nelle facce grandi gli angoli stanno spesso dentro un altro pezzo: li' si guarda da un punto tre centimetri piu' in dentro
    t = P[T]; c = t.mean(1, keepdims=True); d = np.linalg.norm(t - c, axis=2, keepdims=True); A = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) + 1e-9; g = d[:, :, 0].max(1) > .05; o = np.zeros(len(P)); w = np.zeros(len(P))
    v = np.unique(T[~g]); a = np.zeros(len(P)); a[v] = occlusione(P[v], N[v], R, k, far) if len(v) else 0; [(np.add.at(o, T[~g][:, j], a[T[~g][:, j]] * A[~g]), np.add.at(w, T[~g][:, j], A[~g])) for j in range(3)]
    if g.any(): Q = t[g] + (c[g] - t[g]) * np.minimum(.4, dentro / np.maximum(d[g], 1e-6)); n = N[T[g]]; q = occlusione(Q.reshape(-1, 3), n.reshape(-1, 3), R, k, far).reshape(-1, 3); [(np.add.at(o, T[g][:, j], q[:, j] * A[g]), np.add.at(w, T[g][:, j], A[g])) for j in range(3)]
    return o / np.maximum(w, 1e-12)
def rimbalzo(a, alb=.80): x, y, z = 2.0404 * alb - .3324, -4.7951 * alb + .6417, 2.7552 * alb + .6903; return np.maximum(a, ((a * x + y) * a + z) * a) # la luce che rimbalza fra pareti chiare schiarisce gli angoli
srgb = lambda a: np.clip(np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, 1) ** (1 / 2.4) - .055) * 255, 0, 255).astype(np.uint8)
def maglia(L): V, F, k = [], [], 0; [(V.append(m[0]), F.append(m[4] + (k if i == 0 else sum(len(q[0]) for q in L[:i])))) for i, m in enumerate(L)]; return trimesh.Trimesh(np.vstack(V), np.vstack(F), process=False)

class Pianta: # la coperta vista dall'alto: colori, ruvidita', rilievo e ombre degli angoli, disegnati da noi
    def __init__(s, M, x0, x1, z1, px=.0024, parti=('hull', 'board'), campioni=64):
        s.x0, s.x1, s.z0, s.z1 = x0, x1, -z1, z1; s.w = 4 * round((x1 - x0) / px / 4); s.h = 4 * round(2 * z1 / px / 4); s.px = px; dk = M[('hull', 'deck')]; T = maglia([dk]); R = RayMeshIntersector(T); gx, gz = np.meshgrid(x0 + (np.arange(s.w) + .5) / s.w * (x1 - x0), -z1 + (np.arange(s.h) + .5) / s.h * 2 * z1); O = np.c_[gx.ravel(), np.full(gx.size, 3.), gz.ravel()]
        loc, ir, it = R.intersects_location(O, np.tile([0, -1., 0], (len(O), 1)), multiple_hits=False); hit = np.zeros(len(O), bool); hit[ir] = True; bc = trimesh.triangles.points_to_barycentric(dk[0][dk[4][it]], loc); nn = (dk[1][dk[4][it]] * bc[:, :, None]).sum(1); nn /= np.linalg.norm(nn, axis=1, keepdims=True); nn[nn[:, 1] < 0] *= -1
        RS = RayMeshIntersector(maglia([m for (p, _), m in M.items() if p in parti])); ao = np.ones(len(O)); K = 20 if os.environ.get('BOZZA') else campioni
        for q in range(0, len(ir), 200000): i = slice(q, q + 200000); ao[ir[i]] = occlusione(loc[i], nn[i], RS, K)
        s.x, s.z, s.az = gx, gz, np.abs(gz); s.msk = hit.reshape(s.h, s.w); H = np.zeros(len(O)); H[ir] = loc[:, 1]; s.y = s.riempi(H.reshape(s.h, s.w), s.msk); s.ao = cv2.GaussianBlur(s.riempi(ao.reshape(s.h, s.w), s.msk), (0, 0), .8); s.rgb = np.ones((s.h, s.w, 3), np.float32) * np.array([.80, .81, .805], np.float32); s.ruv = np.full((s.h, s.w), .26, np.float32); s.ril = np.zeros((s.h, s.w), np.float32); s.fine, s.soft, s.big = s.rumore(1.1), s.rumore(9), s.rumore(60); s.rgb *= (1 - .05 * (s.big - .5) - .035 * (s.soft - .5))[..., None]
    def riempi(s, a, m):
        a = a.astype(np.float32).copy(); a[~m] = 0; w = m.astype(np.float32); o = a.copy()
        for r in (5, 15, 45, 135, 405): b = cv2.blur(a, (r, r)); c = cv2.blur(w, (r, r)); g = (w == 0) & (c > 0) & (o == 0); o[g] = (b / np.maximum(c, 1e-6))[g]
        return o
    def rumore(s, k): a = cv2.GaussianBlur(rng.random((s.h, s.w)).astype(np.float32), (0, 0), k); return np.clip((a - a.mean()) / (a.std() * 5) + .5, 0, 1)
    def tinta(s, m, col, ruv=None, ril=0, var=.28): m = np.clip(m, 0, 1).astype(np.float32); s.rgb = s.rgb * (1 - m[..., None]) + np.array(col, np.float32) * (1 - var / 2 + var * s.fine)[..., None] * m[..., None]; s.ruv = s.ruv if ruv is None else s.ruv * (1 - m) + ruv * m; s.ril += m * (s.fine - .3) * ril
    def grana(s, m, k=1.): m = np.clip(m, 0, 1).astype(np.float32); g = s.rumore(1.9); s.ril += m * (g - .5) * 1.7 * k; s.ruv = s.ruv * (1 - m) + (.50 + .1 * s.soft) * m; s.rgb *= (1 - .05 * m * (1 - g))[..., None] # antisdrucciolo stampato nella vetroresina
    def riquadro(s, x0, x1, z0, z1, r=.03, soglia=.004): cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; qx, qz = np.abs(s.x - cx) - (x1 - x0) / 2 + r, np.abs(s.z - cz) - (z1 - z0) / 2 + r; d = np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - r; return S_(soglia, -.001, d)
    def dentro(s, poli, soglia=.004): m = np.zeros((s.h, s.w), np.uint8); q = np.array([[(p[0] - s.x0) / (s.x1 - s.x0) * s.w, (p[1] - s.z0) / (s.z1 - s.z0) * s.h] for p in poli]) * 16; cv2.fillPoly(m, [np.round(q).astype(np.int32)], 255, cv2.LINE_AA, 4); return m / 255.
    def usura(s, quanto=1., n=160, zona=None): # colature verso poppa, strisciate di scarpe
        st = cv2.GaussianBlur(rng.random((s.h, s.w)).astype(np.float32), (0, 0), sigmaX=60, sigmaY=1.3); st = np.clip((st - st.mean()) / (st.std() * 5) + .5, 0, 1); sp = (np.clip(1.5 * (.62 - s.ao), 0, 1) * .55 + S_(.55, .8, st) * .14) * quanto; sc = np.zeros((s.h, s.w), np.float32); zx, zz = zona or ((s.x0 + .3, 0), .5)
        for _ in range(n): a = rng.normal(0, .5); cx, cz, L = rng.uniform(*zx), rng.uniform(-zz, zz), rng.uniform(.03, .13); p0 = (int((cx - s.x0) / (s.x1 - s.x0) * s.w), int((cz - s.z0) / (s.z1 - s.z0) * s.h)); p1 = (int(p0[0] + math.cos(a) * L / s.px), int(p0[1] + math.sin(a) * L / s.px)); t = np.zeros((s.h, s.w), np.uint8); cv2.line(t, p0, p1, int(rng.uniform(50, 170)), int(rng.integers(1, 4)), cv2.LINE_AA); sc = np.maximum(sc, t / 255.)
        sc = cv2.GaussianBlur(sc, (0, 0), 1.0) * (.35 + .8 * s.fine) * quanto; s.rgb *= 1 - .28 * sp[..., None] * np.array([.85, .95, 1.1]); s.rgb *= (1 - .30 * np.clip(sc, 0, 1))[..., None]; s.ruv += .2 * sc + .12 * sp
    def immagini(s): # colore; occlusione, ruvidita', metallo; normali
        ao = np.clip(rimbalzo(np.clip(s.ao, 0, 1)), 0, 1); b = cv2.GaussianBlur(s.ril, (0, 0), .7) * .0010; gx = cv2.Sobel(b, cv2.CV_32F, 1, 0, ksize=3) / (8 * s.px); gz = cv2.Sobel(b, cv2.CV_32F, 0, 1, ksize=3) / (8 * s.px); n = np.dstack([-gx, -gz, np.ones_like(gx)]); n /= np.linalg.norm(n, axis=2, keepdims=True); n[..., 1] *= -1
        j = lambda a, q: cv2.imencode('.jpg', a[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, q])[1].tobytes(); return dict(colore=j(srgb(s.rgb), 88), orm=j(np.dstack([ao * 255, np.clip(s.ruv, .05, 1) * 255, 0 * ao]).astype(np.uint8), 88), normale=j(np.clip(n * 127.5 + 127.5, 0, 255).astype(np.uint8), 90))
    def uv(s, P): return np.c_[(P[:, 0] - s.x0) / (s.x1 - s.x0), (P[:, 2] - s.z0) / (s.z1 - s.z0)]

def quote(M, x0, x1, z1, w=150, h=None): # altezza di quello che si calpesta, vista dall'alto: come "quote" in data/boat.json
    h = h or int(round(w * 2 * z1 / (x1 - x0))) | 1; hx, hz = np.linspace(x0, x1, w), np.linspace(-z1, z1, h); a, b = np.meshgrid(hx, hz); T = maglia([M[k] for k in (('hull', 'deck'), ('hull', 'parete'), ('hull', 'gel')) if k in M]); O = np.c_[a.ravel(), np.full(a.size, 3.), b.ravel()]; l, i, _ = RayMeshIntersector(T).intersects_location(O, np.tile([0, -1., 0], (len(O), 1)), multiple_hits=False); q = np.full(len(O), np.nan); q[i] = l[:, 1]; q = q.reshape(h, w)
    for c in range(w): v = np.where(~np.isnan(q[:, c]))[0]; q[:, c] = np.interp(np.arange(h), v, q[v, c]) if len(v) else np.nan
    for c in range(w): # davanti alla prua e dietro lo specchio: come la colonna piu' vicina
        if np.isnan(q[0, c]): k = min((k for k in range(w) if not np.isnan(q[0, k])), key=lambda k: abs(k - c)); q[:, c] = q[:, k]
    lo, hi = float(q.min()), float(q.max()); return dict(w=w, h=h, x=[x0, x1], z=[-z1, z1], lo=round(lo, 5), hi=round(hi, 5), d=base64.b64encode(np.round((q - lo) / (hi - lo) * 255).astype(np.uint8).tobytes()).decode()), q
def volume(sezione, x0, x1, y, n=120): # litri immersi con il pelo dell'acqua alla quota y. sezione(x): punti (z, y) di un fianco, dalla chiglia alla falchetta
    v = 0; dx = (x1 - x0) / n
    for i in range(n):
        s = np.array(sezione(x0 + (i + .5) * dx)); yy = np.linspace(s[:, 1].min(), y, 24) if y > s[:, 1].min() else []; k = np.argsort(s[:, 1], kind='stable')
        if len(yy): v += 2 * np.trapezoid(np.interp(yy, np.maximum.accumulate(s[:, 1]), s[:, 0]), yy) * dx
    return v * 1000

# ---------- uscita ----------
def _acc(buf, js, a, tipo, comp, target, norm=False, mm=False):
    while len(buf) % 4: buf.append(0)
    o = len(buf); buf.extend(a.tobytes()); js['bufferViews'].append(dict(buffer=0, byteOffset=o, byteLength=a.nbytes, **({'target': target} if target else {}))); d = dict(bufferView=len(js['bufferViews']) - 1, componentType=comp, count=len(a) if tipo != 'SCALAR' else a.size, type=tipo)
    if norm: d['normalized'] = True
    if mm: d['min'], d['max'] = a.min(0).astype(float).tolist(), a.max(0).astype(float).tolist()
    js['accessors'].append(d); return len(js['accessors']) - 1
def glb(percorso, parti, img, extra): # parti: {nome: (perno, {materiale: (P, N, UV, colore, occlusione, triangoli)})}
    buf = bytearray(); js = dict(asset=dict(version='2.0', generator='tools/barche'), scene=0, scenes=[dict(nodes=[], name=extra['id'])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[], images=[], textures=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)]); im = {}; mi = {}
    for k, b in img.items():
        while len(buf) % 4: buf.append(0)
        js['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=len(b))); buf.extend(b); js['images'].append(dict(bufferView=len(js['bufferViews']) - 1, mimeType='image/jpeg', name=k)); js['textures'].append(dict(sampler=0, source=len(js['images']) - 1)); im[k] = len(js['textures']) - 1
    def mat(n):
        if n in mi: return mi[n]
        r, g, b, ru, me, al = MATERIALI[n.split(':')[0]]; m = dict(name=n, pbrMetallicRoughness=dict(baseColorFactor=[r, g, b, al], roughnessFactor=ru, metallicFactor=me)); t = {'deck': ('colore', 'orm', 'normale')}.get(n) or ((n + '_colore',) if n + '_colore' in im else None)
        if t and t[0] in im: m['pbrMetallicRoughness']['baseColorTexture'] = dict(index=im[t[0]]); m['pbrMetallicRoughness']['baseColorFactor'] = [1, 1, 1, al]
        if t and len(t) > 1: m['pbrMetallicRoughness']['metallicRoughnessTexture'] = dict(index=im[t[1]]); m['occlusionTexture'] = dict(index=im[t[1]]); m['normalTexture'] = dict(index=im[t[2]])
        if al < 1: m['alphaMode'] = 'BLEND'
        if n in ('dacron', 'tela', 'film', 'spi', 'rete'): m['doubleSided'] = True
        js['materials'].append(m); mi[n] = len(js['materials']) - 1; return mi[n]
    for nome, (perno, pezzi) in parti.items():
        pr = []
        for mt, (P, N, U, C, A, T) in pezzi.items():
            at = dict(POSITION=_acc(buf, js, (P - np.array(perno)).astype('<f4'), 'VEC3', 5126, 34962, mm=True), NORMAL=_acc(buf, js, (N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)).astype('<f4'), 'VEC3', 5126, 34962), COLOR_0=_acc(buf, js, np.round(np.c_[C, A].clip(0, 1) * 65535).astype('<u2'), 'VEC4', 5123, 34962, norm=True))
            if U is not None: at['TEXCOORD_0'] = _acc(buf, js, U.astype('<f4'), 'VEC2', 5126, 34962)
            pr.append(dict(attributes=at, indices=_acc(buf, js, T.astype('<u4' if len(P) > 65535 else '<u2').ravel(), 'SCALAR', 5125 if len(P) > 65535 else 5123, 34963), material=mat(mt)))
        js['meshes'].append(dict(name=nome, primitives=pr)); js['nodes'].append(dict(name=nome, mesh=len(js['meshes']) - 1, translation=[round(float(v), 5) for v in perno])); js['scenes'][0]['nodes'].append(len(js['nodes']) - 1)
    while len(buf) % 4: buf.append(0)
    js['buffers'] = [dict(byteLength=len(buf))]; js = {k: v for k, v in js.items() if v != []}; j = json.dumps(js, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); open(percorso, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(j) + len(buf)) + struct.pack('<I4s', len(j), b'JSON') + j + struct.pack('<I4s', len(buf), b'BIN\0') + bytes(buf))
def _bmat(n, img, cache={}):
    if n in cache: return cache[n]
    r, g, b, ru, me, al = MATERIALI[n.split(':')[0]]; m = bpy.data.materials.new(n); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (r, g, b, 1); bs.inputs['Roughness'].default_value = ru; bs.inputs['Metallic'].default_value = me; bs.inputs['Alpha'].default_value = al; L = nt.links.new
    def im(k, dati): f = f'/tmp/{n.replace(":", "_")}_{k}.jpg'; open(f, 'wb').write(img[k]); i = bpy.data.images.load(f, check_existing=False); i.name = k; i.pack(); t = nt.nodes.new('ShaderNodeTexImage'); t.image = i; t.extension = 'EXTEND'; i.colorspace_settings.name = 'Non-Color' if dati else 'sRGB'; return t
    vc = nt.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'; mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1; base = nt.nodes.new('ShaderNodeRGB'); base.outputs[0].default_value = (r, g, b, 1); k = 'colore' if n == 'deck' else n + '_colore'
    L((im(k, False) if k in img else base).outputs[0], mx.inputs[6]); L(vc.outputs['Color'], mx.inputs[7]); L(mx.outputs[2], bs.inputs['Base Color'])
    if n == 'deck' and 'orm' in img: o = im('orm', True); sp = nt.nodes.new('ShaderNodeSeparateColor'); L(o.outputs[0], sp.inputs[0]); L(sp.outputs[1], bs.inputs['Roughness']); q = im('normale', True); nm = nt.nodes.new('ShaderNodeNormalMap'); L(q.outputs[0], nm.inputs['Color']); L(nm.outputs[0], bs.inputs['Normal'])
    cache[n] = m; return m
def blend(percorso, parti, img): # gli stessi pezzi in un file di Blender: un oggetto per parte, con l'origine nel perno
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    out = {}
    for nome, (perno, pezzi) in parti.items():
        V, T, Nn, C, U, mi = [], [], [], [], [], []; k = 0; me = bpy.data.meshes.new(nome)
        for i, (mt, (P, N, UV, Cc, A, t)) in enumerate(pezzi.items()): V.append(P - np.array(perno)); Nn.append(N); C.append(np.c_[Cc, A]); U.append(UV if UV is not None else np.zeros((len(P), 2))); T.append(t + k); mi += [i] * len(t); k += len(P); me.materials.append(_bmat(mt, img))
        V, Nn, C, U, T = map(np.vstack, (V, Nn, C, U, T)); B = lambda a: np.c_[a[:, 0], -a[:, 2], a[:, 1]]; me.from_pydata(B(V).tolist(), [], T.tolist()); me.polygons.foreach_set('material_index', mi); me.polygons.foreach_set('use_smooth', [True] * len(T)); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', C.astype(np.float32).ravel()); ul = me.uv_layers.new(name='uv'); lv = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', lv); uu = U[lv].copy(); uu[:, 1] = 1 - uu[:, 1]; ul.data.foreach_set('uv', uu.astype(np.float32).ravel()); me.normals_split_custom_set_from_vertices([tuple(v) for v in B(Nn / np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9))]); me.update()
        o = bpy.data.objects.new(nome, me); o.location = (perno[0], -perno[2], perno[1]); SC.collection.objects.link(o); out[nome] = o
    bpy.context.preferences.filepaths.save_version = 0; bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(percorso), compress=True); return out
def chiudi(ident, M, perni, img, scheda, uvf=None, scuro=('gel', 'white', 'deck', 'parete', 'pvc', 'dacron')): # occlusione di ogni pezzo e i tre file
    d = os.path.join(DATI, ident); os.makedirs(d, exist_ok=True); K = 24 if os.environ.get('BOZZA') else 96; ST = RayMeshIntersector(maglia([m for (p, _), m in M.items() if p in ('hull', 'board')])); parti = {}
    for nome in perni:
        ms = {mt: m for (p, mt), m in M.items() if p == nome}
        if not ms: continue
        vela = nome in ('main', 'jib', 'gen'); R = ST if nome == 'hull' else RayMeshIntersector(maglia(list(ms.values()))); pz = {}
        for mt, (P, N, U, C, T) in ms.items(): A = np.ones(len(P)) if vela else np.clip(rimbalzo(np.clip(ombre(P, N, T, R, K, 1.0 if nome == 'hull' else .25), 0, 1), .8 if mt in scuro else .3), 0, 1); u = uvf.uv(P) if uvf is not None and mt == 'deck' else U if vela else None; pz[mt] = (P, N, u, C, A, T)
        parti[nome] = (perni[nome], pz)
    tri = {n: int(sum(len(q[5]) for q in p.values())) for n, (_, p) in parti.items()}; scheda['modello'] = dict(file=[f'{ident}.glb', f'{ident}.blend'], triangoli=tri, totale=sum(v for k, v in tri.items() if k not in ('main', 'jib', 'gen')), parti={n: dict(perno=[round(float(v), 4) for v in p], **scheda.get('perni', {}).get(n, {})) for n, (p, _) in parti.items()}); scheda.pop('perni', None)
    glb(f'{d}/{ident}.glb', parti, img, dict(id=ident)); O = blend(f'{d}/{ident}.blend', parti, img); scrivi(f'{d}/{ident}.json', scheda); print(ident, tri, 'totale', scheda['modello']['totale'], {f: os.path.getsize(f'{d}/{ident}.{f}') // 1024 for f in ('glb', 'blend', 'json')}, 'KB'); return parti, O
def scrivi(percorso, o): # json leggibile: elenchi di numeri su una riga
    def f(v, r=0):
        if isinstance(v, dict): return '{\n' + ',\n'.join(' ' * (r + 1) + json.dumps(k, ensure_ascii=False) + ': ' + f(q, r + 1) for k, q in v.items()) + '\n' + ' ' * r + '}' if any(isinstance(q, (dict, list)) for q in v.values()) and len(json.dumps(v)) > 140 else json.dumps(v, ensure_ascii=False)
        if isinstance(v, list) and any(isinstance(q, dict) for q in v): return '[\n' + ',\n'.join(' ' * (r + 1) + f(q, r + 1) for q in v) + '\n' + ' ' * r + ']'
        return json.dumps(v, ensure_ascii=False)
    open(percorso, 'w').write(f(o) + '\n')
def foto(viste, cart, w=1100, h=700, campioni=24, cielo=.55): # anteprime con Cycles. viste: {nome: (da, verso, focale)}, coordinate del gioco
    SC.render.engine = 'CYCLES'; SC.cycles.samples = campioni; SC.cycles.use_denoising = True; SC.cycles.device = 'CPU'; SC.render.resolution_x, SC.render.resolution_y = w, h; SC.view_settings.view_transform = 'AgX'; os.makedirs(cart, exist_ok=True)
    if not SC.world or SC.world.name != 'cielo': q = bpy.data.worlds.new('cielo'); q.use_nodes = True; q.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1); q.node_tree.nodes['Background'].inputs[1].default_value = cielo; SC.world = q; l = bpy.data.lights.new('sole', 'SUN'); l.energy = 3.2; l.angle = .01; o = bpy.data.objects.new('sole', l); o.rotation_euler = (.7, .3, .9); SC.collection.objects.link(o); c = bpy.data.objects.new('occhio', bpy.data.cameras.new('occhio')); SC.collection.objects.link(c); SC.camera = c
    c = SC.camera; B = lambda p: Vector((p[0], -p[2], p[1]))
    for n, (p, t, f) in viste.items(): t0 = time.time(); c.location = B(p); c.rotation_euler = (B(t) - B(p)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = f; SC.render.filepath = f'{cart}/{n}.png'; bpy.ops.render.render(write_still=True); print(n, round(time.time() - t0), 's', flush=True)

# ---------- vele ----------
def vela(nome, bordo, uscita, nu, nv, mat, freccia, dove=.42, parte=None, lato=1, bocche=None): # mesh ferma di riferimento. bordo(v), uscita(v): inferitura e balumina, dal basso in alto; freccia(v): pancia in frazione della corda
    def P(u, v): a, b = np.array(bordo(v), float), np.array(uscita(v), float); d = b - a; c = np.linalg.norm(d) or 1e-6; n = np.cross(d / c, [0, 1., 0]); n = n / (np.linalg.norm(n) or 1) * lato; f = (u / dove) * (2 - u / dove) if u < dove else 1 - ((u - dove) / (1 - dove)) ** 2; q = a + d * u + n * c * freccia(v) * f; return q + (np.array(bocche(u, v)) if bocche else 0)
    return grid(nome, lambda i, j: P(j, i), nv, nu, mat, uv=lambda i, j: (j, i), part=parte or nome, smooth=80)

class Telo: # il disegno di una vela: teli, rinforzi, tasche delle stecche, finestra. u: dall'inferitura (0) alla balumina (1); v: dalla base (0) alla penna (1)
    def __init__(s, w, h, col, corda, alta, var=.03): s.w, s.h, s.corda, s.alta = w, h, corda, alta; r = np.random.default_rng(11); q = lambda k: (lambda a: (a - a.mean()) / (a.std() * 5))(cv2.GaussianBlur(r.random((h, w)).astype(np.float32), (0, 0), k)); s.a = np.ones((h, w, 3), np.float32) * np.array(col, np.float32) * (1 + var * q(40) + var * .6 * q(3))[..., None]
    def P(s, u, v): return (u * s.w, (1 - v) * s.h)
    def poli(s, pts, col, al=1.): m = np.zeros((s.h, s.w), np.uint8); cv2.fillPoly(m, [np.round(np.array([s.P(*p) for p in pts]) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); m = (m / 255. * al)[..., None].astype(np.float32); s.a = s.a * (1 - m) + np.array(col, np.float32) * m
    def riga(s, pts, mm, col, al=1.): m = np.zeros((s.h, s.w), np.uint8); cv2.polylines(m, [np.round(np.array([s.P(*p) for p in pts]) * 16).astype(np.int32)], False, 255, max(1, round(mm / 1000 / s.alta * s.h)), cv2.LINE_AA, 4); m = (m / 255. * al)[..., None].astype(np.float32); s.a = s.a * (1 - m) + np.array(col, np.float32) * m
    def angolo(s, u, v, raggio, col, al=1., n=24): # rinforzo tondo attorno a un angolo, raggio in metri
        s.poli([(clamp(u + math.cos(a) * raggio / max(s.corda(clamp(v + math.sin(a) * raggio / s.alta, 0, 1)), .05), 0, 1), clamp(v + math.sin(a) * raggio / s.alta, 0, 1)) for a in np.linspace(0, 2 * math.pi, n)], col, al)
    def png(s): return cv2.imencode('.jpg', srgb(s.a)[:, :, ::-1], [cv2.IMWRITE_JPEG_QUALITY, 90])[1].tobytes()

# ---------- scheda ----------
reg = lambda v, n: dict(v=v, da='regola di classe', nota=n)
pub = lambda v, n: dict(v=v, da='fonte pubblica', nota=n)
sti = lambda v, n='': dict(v=v, da='stima', **({'nota': n} if n else {}))
def pt(p, n=3): return [round(float(v), n) for v in p]
def tab(P, n=3): return [pt(p, n) for p in P]
def area(P): P = np.array(P); a = 0; o = P[0]; return round(float(sum(np.linalg.norm(np.cross(P[i] - o, P[i + 1] - o)) / 2 for i in range(1, len(P) - 1))), 2)
def sezioni(f, x0, x1, n=64): return dict(cosa="scafo a fette, come 'sezioni' in data/boat.json: per ogni x [mezza larghezza alla falchetta, quota falchetta, quota chiglia, mezza larghezza allo spigolo]", x=[round(x0, 4), round(x1, 4)], n=n, d=[pt(f(x), 4) for x in np.linspace(x0, x1, n)])
ASSI = "x prua, y alto, z dritta, in metri; origine in mezzeria, a meta' della lunghezza, sul pelo dell'acqua con l'equipaggio a bordo"

# ---------- il file del gioco ----------
# Lo stesso formato di data/boat.json, che js/hull3d.js sa gia' leggere: posizioni in 16 bit fra lo e hi, normali in 8, colore e ombra degli angoli in 8, uv in 16. Le vele non ci sono: nel gioco si muovono
# nomi: materiale del modello -> materiale del gioco; via: parti che il gioco disegna da se'
def gioco(ident, M, perni, p, scheda, nomi={}, via=('main', 'jib', 'gen'), fuori=None, scuro=('gel', 'white', 'deck', 'parete')):
    K = 24 if os.environ.get('BOZZA') else 96; ST = RayMeshIntersector(maglia([m for (q, _), m in M.items() if q in ('hull', 'board')])); b64 = lambda a: base64.b64encode(a.tobytes()).decode(); parti = {}; tri = {}
    for nome in perni:
        ms = {mt: m for (q, mt), m in M.items() if q == nome}
        if not ms or nome in via: continue
        R = ST if nome == 'hull' else RayMeshIntersector(maglia(list(ms.values()))); G = {}
        for mt, (P, N, U, C, T) in ms.items(): A = np.clip(rimbalzo(np.clip(ombre(P, N, T, R, K, 1.0 if nome == 'hull' else .25), 0, 1), .8 if mt in scuro else .3), 0, 1); u = p.uv(P) if mt == 'deck' else U; G.setdefault(nomi.get(mt, mt), []).append((P - np.array(perni[nome]), N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9), u, np.c_[C, A], T))
        for mt, L in G.items():
            P, N, U, C = (np.vstack([q[i] for q in L]) for i in range(4)); T = np.vstack([q[4] + sum(len(r[0]) for r in L[:i]) for i, q in enumerate(L)]); lo, hi = P.min(0), np.maximum(P.max(0), P.min(0) + 1e-5); ul, uh = U.min(0), np.maximum(U.max(0), U.min(0) + 1e-5); tri[nome] = tri.get(nome, 0) + len(T)
            parti.setdefault(nome, {})[mt] = dict(n=len(P), lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), pos=b64(np.round((P - lo) / (hi - lo) * 65535).astype('<u2')), nor=b64(np.clip(np.round(N * 127), -127, 127).astype(np.int8)), col=b64(np.c_[srgb(C[:, :3]), np.round(C[:, 3] * 255)].astype(np.uint8)), ul=ul.round(5).tolist(), uh=uh.round(5).tolist(), uv=b64(np.round((U - ul) / (uh - ul) * 65535).astype('<u2')), idx=b64(T.astype('<u4' if len(P) > 65535 else '<u2')))
    d = os.path.join(QUI, '..', '..', 'data'); ao = np.clip(rimbalzo(np.clip(p.ao, 0, 1)), 0, 1); cv2.imwrite(f'{d}/{ident}_deck.webp', srgb(p.rgb)[:, :, ::-1], [cv2.IMWRITE_WEBP_QUALITY, 86]); cv2.imwrite(f'{d}/{ident}_deck_m.webp', np.dstack([ao * 255, np.clip(p.ruv, .05, 1) * 255, np.clip(p.ril * 60 + 110, 0, 255)]).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88]) # opencv vuole blu, verde, rosso: rosso il rilievo, verde la ruvidita', blu l'ombra degli angoli, come li legge js/hull3d.js
    q = scheda['quote']; json.dump(dict(sezioni=scheda['sezioni']['d'], sx=scheda['sezioni']['x'], parts=parti, perni={k: pt(v, 4) for k, v in perni.items() if k in parti}, tex=[p.x0, p.x1, p.z0, p.z1], quote=q, **(fuori or {})), open(f'{d}/{ident}.json', 'w'), separators=(',', ':')); print(ident, 'per il gioco', tri, sum(tri.values()), 'triangoli', {f: os.path.getsize(f'{d}/{ident}{f}') // 1024 for f in ('.json', '_deck.webp', '_deck_m.webp')}, 'KB')
