# Una persona sola, leggera, per chi guarda la regata da lontano: dal corpo vero del timoniere (data/timoniere.json, MakeHuman, CC0) a settecento triangoli, in piedi e seduta. Le braccia e la testa le muove lo shader (js/pubblico.js). uso: python persona.py [--foto] -> data/gente.json
# Prima si fa un guscio solo (volume a un centimetro, riempito e lisciato), poi si sfoltisce, poi si taglia lungo gli orli dei vestiti: cosi' i bordi sono dritti. Pesi delle ossa dal vertice vero piu' vicino
import json, base64, os, sys, numpy as np
from scipy.ndimage import binary_fill_holes, gaussian_filter, binary_dilation
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from skimage.measure import marching_cubes
import pyfqmr
QUI = os.path.dirname(os.path.abspath(__file__)); DATI = os.path.join(QUI, '../../data'); K = .945; QUANTI = int(os.environ.get('TRI', 500)); CHI = os.environ.get('CHI', 'timoniere')
d = json.load(open(f'{DATI}/{CHI}.json')); dec = lambda s, t: np.frombuffer(base64.b64decode(s), t); n = d['n']; lo, hi = np.array(d['lo']), np.array(d['hi'])
P = (lo + (hi - lo) * dec(d['pos'], np.uint16).reshape(-1, 3) / 65535) * K; I = dec(d['idx'], np.uint16).reshape(-1, 3); SI = dec(d['si'], np.uint8).reshape(-1, 4); SW = dec(d['sw'], np.uint8).reshape(-1, 4) / 255; OSSA = d['ossa']; B = {k: np.array(v) * K for k, v in d['bones'].items()}

# ---------- il guscio ----------
PASSO = .009; base = P.min(0) - .05; dim = np.ceil((P.max(0) + .05 - base) / PASSO).astype(int); V = np.zeros(dim, bool); T = P[I]; lati = np.linalg.norm(T - np.roll(T, 1, 1), axis=2).max(1); q = np.maximum(1, np.ceil(lati / (PASSO * .5))).astype(int)
for m in np.unique(q):
    t = T[q == m]; u, w = np.meshgrid(np.arange(m + 1), np.arange(m + 1)); s = u + w <= m; u, w = u[s] / m, w[s] / m; X = (t[:, None, 0] * (1 - u - w)[None, :, None] + t[:, None, 1] * u[None, :, None] + t[:, None, 2] * w[None, :, None]).reshape(-1, 3); j = ((X - base) / PASSO).astype(int); V[j[:, 0], j[:, 1], j[:, 2]] = True
v, f, _, _ = marching_cubes(gaussian_filter(binary_fill_holes(binary_dilation(V)).astype(float), 1.1), .5); v = v * PASSO + base + PASSO / 2; f = f[:, ::-1]
G = coo_matrix((np.ones(len(f) * 3), (f.ravel(), np.roll(f, 1, 1).ravel())), (len(v), len(v))); _, c = connected_components(G, directed=False); f = f[c[f[:, 0]] == np.bincount(c).argmax()] # solo il pezzo grande
m = pyfqmr.Simplify(); m.setMesh(v, f); m.simplify_mesh(target_count=QUANTI, aggressiveness=5, preserve_border=False, verbose=False); v, f, _ = m.getMesh(); v = v.astype(float); f = f.astype(int)
if np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum() < 0: f = f[:, ::-1]


# ---------- gli orli ----------
# i vestiti finiscono dove finisce la stoffa, non dove capita un triangolo: il guscio si taglia lungo ogni orlo. Un orlo e' un piano (normale, punto) e la zona in cui vale; i vertici che gli stanno a un dito ci scivolano sopra lungo un lato, cosi' non nascono schegge
def sul(o, p): a = np.array(o[0], float); return (p - np.array(o[1], float)) @ (a / np.linalg.norm(a))
def taglia(v, f, o, dove, dito=.014):
    v = v.copy(); e, qui = sul(o, v), dove(v); lati = {}
    for k in f:
        for a, b in ((k[0], k[1]), (k[1], k[2]), (k[2], k[0])): lati.setdefault(a, set()).add(b); lati.setdefault(b, set()).add(a)
    for i in np.where((np.abs(e) < dito) & qui & (np.abs(e) > 1e-9))[0]:
        u = [(v[j] - v[i]) * e[i] / (e[i] - e[j]) for j in lati.get(i, ()) if e[j] * e[i] < 0]
        if u: v[i] = v[i] + min(u, key=np.linalg.norm); e[i] = 0
    W, F, fatti = list(v), [], {}
    def mezzo(a, b):
        k = (min(a, b), max(a, b))
        if k not in fatti: fatti[k] = len(W); W.append(v[a] + (v[b] - v[a]) * e[a] / (e[a] - e[b]))
        return fatti[k]
    for k in f.tolist():
        s = [0 if abs(e[i]) < 1e-9 else 1 if e[i] > 0 else -1 for i in k]
        if not qui[k].all() or not (max(s) > 0 > min(s)): F.append(k); continue
        if 0 in s: i = s.index(0); a, b, g = k[i], k[(i + 1) % 3], k[(i + 2) % 3]; m = mezzo(b, g); F += [[a, b, m], [a, m, g]]; continue
        i = s.index(1 if s.count(1) == 1 else -1); a, b, g = k[i], k[(i + 1) % 3], k[(i + 2) % 3]; m, r = mezzo(a, b), mezzo(a, g); F += [[a, m, r]] + ([[m, b, r], [b, g, r]] if np.linalg.norm(W[b] - W[r]) < np.linalg.norm(W[g] - W[m]) else [[m, b, g], [m, g, r]])
    return np.array(W), np.array(F)
spalla, gomito = B['uarmL']; gomito_, polso = B['farmL']; sp = lambda s, p: np.array([s * p[0], p[1], p[2]]); largo = lambda v: np.abs(v[:, 0]); BASSO, ALTO = 1.0, 1.415 # il giubbetto: da dove a dove
MANICA, POLSINO = (gomito - spalla, spalla + (gomito - spalla) * .62), (polso - gomito_, gomito_ + (polso - gomito_) * .90); VITA, CALZONI, CALZE, COLLO = ([0, 1, 0], [0, .93, 0]), ([0, 1, .12], [0, .585, 0]), ([0, 1, 0], [0, .105, 0]), ([0, 1, 0], [0, 1.475, 0]); FALDA, NUCA, GIRO = ([0, 1, -.36], [0, 1.665, .03]), ([0, .5, 1], [0, 1.60, 0]), ([1, .10, 0], [.172, 1.2, 0])
SPECCHIO = lambda o, s: (sp(s, o[0]), sp(s, o[1])); ORLI = [(VITA, lambda v: largo(v) < .30), (([0, 1, 0], [0, BASSO, 0]), lambda v: largo(v) < .24), (([0, 1, 0], [0, ALTO, 0]), lambda v: largo(v) < .21), (COLLO, lambda v: largo(v) < .14), (CALZONI, lambda v: v[:, 1] < .9), (CALZE, lambda v: v[:, 1] < .4), (FALDA, lambda v: v[:, 1] > 1.5), (NUCA, lambda v: (v[:, 1] > 1.49) & (v[:, 1] < 1.74))]
for s in (1, -1):
    b_ = lambda v, s=s: (v[:, 0] * s > .20) & (v[:, 1] > .9); ORLI += [(SPECCHIO(MANICA, s), b_), (SPECCHIO(POLSINO, s), b_), (SPECCHIO(GIRO, s), lambda v, s=s: (v[:, 0] * s > .07) & (v[:, 0] * s < .27) & (v[:, 1] > BASSO - .03) & (v[:, 1] < ALTO + .03))]
for o, dove in ORLI: v, f = taglia(v, f, o, dove)
f = np.array([k for k in f if len(set(k)) == 3 and np.linalg.norm(np.cross(v[k[1]] - v[k[0]], v[k[2]] - v[k[0]])) > 3e-6]); u, r = np.unique(f, return_inverse=True); v = v[u]; f = r.reshape(-1, 3)


def normali(v, f): # pesate con l'angolo, cosi' i triangoli lunghi non comandano
    N = np.zeros_like(v); a = v[f]; fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    for k in range(3): e1 = a[:, (k + 1) % 3] - a[:, k]; e2 = a[:, (k + 2) % 3] - a[:, k]; c = np.einsum('ij,ij->i', e1, e2) / (np.linalg.norm(e1, axis=1) * np.linalg.norm(e2, axis=1) + 1e-12); np.add.at(N, f[:, k], fn * np.arccos(np.clip(c, -1, 1))[:, None])
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


# ---------- pesi dal corpo vero ----------
W = np.zeros((n, len(OSSA)))
for k in range(4): np.add.at(W, (np.arange(n), SI[:, k]), SW[:, k])
dd, nn = cKDTree(P).query(v, k=12); g = np.exp(-(dd / .02) ** 2) + 1e-6; g /= g.sum(1, keepdims=True); w = np.einsum('ij,ijk->ik', g, W[nn]); w /= w.sum(1, keepdims=True); col = lambda *c: w[:, [i for i, o in enumerate(OSSA) if o.startswith(c)]].sum(1)
MANO = ('hand', 'f2', 'f3', 'f4', 'f5', 'thA', 'thB', 'nocche'); fore = np.clip(col('farm', 'ftw', *MANO) + .5 * col('elb'), 0, 1); up = np.clip(np.maximum(col('farm', 'ftw', *MANO) + col('uarm', 'uaw', 'elb') + .5 * col('sho'), fore), 0, 1); capo = col('head', 'eye', 'lid') + .5 * col('neck'); cosc, gin, pie = col('thigh'), col('shin', 'knee'), col('foot', 'toe'); LATO = np.where(v[:, 0] < 0, -1, 1)

# ---------- zone, una per triangolo dal suo centro ----------
# 0 pelle, 1 maglia, 2 giubbetto, 3 coscia, 4 gamba, 5 cappello, 6 scarpe, 7 avambraccio, 8 capelli
M = v[f].mean(1); A = np.abs(M) * [1, 0, 0] + M * [0, 1, 1]; mx, my = A[:, 0], A[:, 1]; Z = np.full(len(f), 1); braccio = (mx > .20) & (my > .85) & (up[f].mean(1) > .5)
Z[(sul(VITA, M) < 0) & (mx < .30)] = 3; Z[(Z == 3) & (sul(CALZONI, M) < 0)] = 4; Z[sul(CALZE, M) < 0] = 6; Z[(my > BASSO) & (my < ALTO) & (sul(GIRO, A) < 0) & (mx < .25)] = 2; Z[braccio & (sul(MANICA, A) > 0)] = 7; Z[braccio & (fore[f].mean(1) > .5)] = 7; Z[braccio & (sul(POLSINO, A) > 0) & (fore[f].mean(1) > .5)] = 0
testa = (my > 1.475) & (mx < .14); Z[testa] = 0; Z[testa & (sul(NUCA, M) < 0) & (my > 1.53)] = 8; Z[testa & (sul(FALDA, M) > 0)] = 5; Z[testa & (M[:, 2] > .150) & (my > 1.655)] = 5 # e la visiera


# ---------- seduta ----------
def verso(a, b): a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); e = a @ b; S = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]]); return np.eye(3) + S + S @ S / (1 + e)
def busto(p): a = 9 * np.pi / 180; return (p - [0, .97, -.03]) @ np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]).T + [0, .97, -.03] # un po' in avanti
def siedi(v):
    o = busto(v)
    for s, L in ((1, 'L'), (-1, 'R')):
        g_, c = B['shin' + L]; anca = B['hip' + L][0]; R1 = verso(g_ - anca, np.array([s * .20, -.10, 1.])); g2 = anca + R1 @ (g_ - anca); R2 = verso(c - g_, np.array([s * .02, -1., .12])); q = LATO == s; wt = np.clip(cosc + gin + pie, 0, 1)[q, None]; ws = np.clip(gin + pie, 0, 1)[q, None]; x = v[q]; o[q] = o[q] * (1 - wt) + (((x - anca) @ R1.T + anca) * (1 - ws) + ((x - g_) @ R2.T + g2) * ws) * wt
    return o
s = siedi(v); giu = np.array([0, s[cosc > .5][:, 1].min() + .015, 0]); s = s - giu; N, NS = normali(v, f), normali(s, f)

# il colore di un triangolo e' quello del suo ultimo vertice (varying flat): ognuno ne sceglie uno libero o gia' della sua zona; se non c'e' il vertice si sdoppia
da, zv, doppi, F = list(range(len(v))), [-1] * len(v), {}, []
for k, z in zip(f.tolist(), Z.tolist()):
    j = next((j for j in range(3) if zv[k[j]] == z), None); j = next((j for j in range(3) if zv[k[j]] < 0), None) if j is None else j
    if j is None:
        j = 2; q = (da[k[2]], z)
        if q not in doppi: doppi[q] = len(da); da.append(q[0]); zv.append(z)
        k = k[:2] + [doppi[q]]
    zv[k[j]] = z; F.append([k[(j + 1) % 3], k[(j + 2) % 3], k[j]])
f = np.array(F); zv = np.maximum(zv, 0); v, s, N, NS, up, fore, capo = (x[da] for x in (v, s, N, NS, up, fore, capo))

# ---------- fuori ----------
def q16(x): a, b = x.min(0), x.max(0); return [round(float(c), 5) for c in a], [round(float(c), 5) for c in b], base64.b64encode(np.round((x - a) / (b - a) * 65535).astype(np.uint16).tobytes()).decode()
b64 = lambda x, t: base64.b64encode(np.asarray(x).astype(t).tobytes()).decode(); a = q16(v); c = q16(s); tondo = lambda *p: [[round(float(x), 4) for x in q] for q in p]; SNODI = [B['uarmL'][0], B['farmL'][0], B['farmL'][1], B['neck'][0]]
out = dict(v=2, nota='Dal corpo di MakeHuman/MPFB 2 (CC0), sfoltito da tools/pubblico/persona.py', n=len(v), lo=a[0], hi=a[1], pos=a[2], slo=c[0], shi=c[1], sed=c[2], nor=b64(np.round(N * 127), np.int8), sno=b64(np.round(NS * 127), np.int8), zona=b64(zv, np.uint8), bra=b64(np.round(np.stack([up, fore, capo], 1) * 255), np.uint8), idx=b64(f, np.uint16), piedi=tondo(*SNODI), seduta=tondo(*[busto(p) - giu for p in SNODI])) # snodi: spalla, gomito, polso, collo
json.dump(out, open(f'{DATI}/gente.json', 'w'), separators=(',', ':')); print('vertici', len(v), 'triangoli', len(f), 'byte', os.path.getsize(f'{DATI}/gente.json'), 'zone', np.bincount(Z), 'alto', round(v[:, 1].max(), 3))

if '--foto' in sys.argv:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt; from mpl_toolkits.mplot3d.art3d import Poly3DCollection
    CO = np.array([[.85, .62, .50], [.2, .5, .8], [.9, .3, .15], [.2, .22, .3], [.8, .6, .48], [.95, .95, .92], [.2, .2, .2], [.85, .62, .50], [.3, .2, .12]]); fig = plt.figure(figsize=(20, 8)); L = np.array([.4, .7, .5]); L /= np.linalg.norm(L)
    for i, (X, M, az) in enumerate(((v, N, 25), (v, N, 90), (v, N, 200), (s, NS, 25), (s, NS, 90))):
        ax = fig.add_axes([i / 5, 0, .2, 1], projection='3d'); t = X[f][:, :, [2, 0, 1]]; lum = np.clip(M[f].mean(1) @ L, 0, 1) * .65 + .35; ax.add_collection3d(Poly3DCollection(t, facecolors=np.clip(CO[zv[f[:, 2]]] * lum[:, None], 0, 1), edgecolors=(0, 0, 0, .12), linewidths=.3)); m = t.reshape(-1, 3).mean(0); r = .62; ax.set_xlim(m[0] - r / 2, m[0] + r / 2); ax.set_ylim(m[1] - r / 2, m[1] + r / 2); ax.set_zlim(m[2] - r, m[2] + r); ax.set_box_aspect((1, 1, 2)); ax.view_init(8, az); ax.axis('off')
    plt.savefig('/tmp/b4musica/img/persona.png', dpi=75)
