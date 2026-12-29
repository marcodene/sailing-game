# Una persona sola, leggera, per chi guarda la regata da lontano: dal corpo vero del timoniere (data/timoniere.json, MakeHuman, CC0) a mezzo migliaio di triangoli, in piedi e seduta. Le braccia e la testa le muove lo shader (js/pubblico.js). uso: python persona.py -> data/gente.json
# Prima si fa un guscio solo (volume a un centimetro, riempito e lisciato), poi si sfoltisce: a trenta metri conta la sagoma, non le pieghe. Pesi e zone (pelle, maglia, giubbetto, gambe, capelli) vengono dal vertice vero piu' vicino
import json, base64, os, sys, numpy as np
from scipy.ndimage import binary_fill_holes, gaussian_filter, binary_dilation
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import pyfqmr
from PIL import Image
QUI = os.path.dirname(os.path.abspath(__file__)); DATI = os.path.join(QUI, '../../data'); K = .945; QUANTI = int(os.environ.get('TRI', 560)); CHI = os.environ.get('CHI', 'timoniere')
d = json.load(open(f'{DATI}/{CHI}.json')); dec = lambda s, t: np.frombuffer(base64.b64decode(s), t); n = d['n']; lo, hi = np.array(d['lo']), np.array(d['hi'])
P = (lo + (hi - lo) * dec(d['pos'], np.uint16).reshape(-1, 3) / 65535) * K; I = dec(d['idx'], np.uint16).reshape(-1, 3); UV = dec(d['uv'], np.uint16).reshape(-1, 2) / 65535; SI = dec(d['si'], np.uint8).reshape(-1, 4); SW = dec(d['sw'], np.uint8).reshape(-1, 4) / 255; OSSA = d['ossa']; B = {k: np.array(v) * K for k, v in d['bones'].items()}
par = np.zeros(n, int); i = 0
for k in range(0, len(d['par']), 2): par[i:i + d['par'][k + 1]] = d['par'][k]; i += d['par'][k + 1]
testa = np.zeros(n, bool); testa[np.unique(I[d['groups'][1][1] // 3:(d['groups'][1][1] + d['groups'][1][2]) // 3])] = True

# ---------- il guscio ----------
PASSO = .009; base = P.min(0) - .05; dim = np.ceil((P.max(0) + .05 - base) / PASSO).astype(int); V = np.zeros(dim, bool); T = P[I]; lati = np.linalg.norm(T - np.roll(T, 1, 1), axis=2).max(1); q = np.maximum(1, np.ceil(lati / (PASSO * .5))).astype(int)
for m in np.unique(q):
    t = T[q == m]; u, v = np.meshgrid(np.arange(m + 1), np.arange(m + 1)); s = u + v <= m; u, v = u[s] / m, v[s] / m; X = (t[:, None, 0] * (1 - u - v)[None, :, None] + t[:, None, 1] * u[None, :, None] + t[:, None, 2] * v[None, :, None]).reshape(-1, 3); j = ((X - base) / PASSO).astype(int); V[j[:, 0], j[:, 1], j[:, 2]] = True
V = binary_fill_holes(binary_dilation(V)); D = gaussian_filter(V.astype(float), 1.1); v, f, _, _ = marching_cubes(D, .5); v = v * PASSO + base + PASSO / 2; f = f[:, ::-1]
G = coo_matrix((np.ones(len(f) * 3), (f.ravel(), np.roll(f, 1, 1).ravel())), (len(v), len(v))); _, c = connected_components(G, directed=False); f = f[c[f[:, 0]] == np.bincount(c).argmax()] # solo il pezzo grande
m = pyfqmr.Simplify(); m.setMesh(v, f); m.simplify_mesh(target_count=QUANTI, aggressiveness=5, preserve_border=False, verbose=False); v, f, _ = m.getMesh(); v = v.astype(float)
if np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum() < 0: f = f[:, ::-1]


def normali(v, f): # pesate con l'angolo, cosi' i triangoli lunghi non comandano
    N = np.zeros_like(v); a = v[f]; fn = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
    for k in range(3): e1 = a[:, (k + 1) % 3] - a[:, k]; e2 = a[:, (k + 2) % 3] - a[:, k]; c = np.einsum('ij,ij->i', e1, e2) / (np.linalg.norm(e1, axis=1) * np.linalg.norm(e2, axis=1) + 1e-12); np.add.at(N, f[:, k], fn * np.arccos(np.clip(c, -1, 1))[:, None])
    return N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-12)


# ---------- pesi e zone dal corpo vero ----------
W = np.zeros((n, len(OSSA)))
for k in range(4): np.add.at(W, (np.arange(n), SI[:, k]), SW[:, k])
tree = cKDTree(P); dd, nn = tree.query(v, k=12); g = np.exp(-(dd / .02) ** 2) + 1e-6; g /= g.sum(1, keepdims=True); w = np.einsum('ij,ijk->ik', g, W[nn]); w /= w.sum(1, keepdims=True); col = lambda *c: [i for i, o in enumerate(OSSA) if o.startswith(c)]
LATO = np.sign(v[:, 0]); LATO[LATO == 0] = 1
avanti = w[:, col('farm', 'ftw', 'elb', 'hand', 'f2', 'f3', 'f4', 'f5', 'th', 'nocche')]; TH = [i for i, o in enumerate(OSSA) if o.startswith('thigh')]; fore = w[:, col('farm', 'ftw', 'hand', 'f2', 'f3', 'f4', 'f5', 'thA', 'thB', 'nocche')].sum(1); up = fore + w[:, col('uarm', 'uaw', 'elb')].sum(1) + .5 * w[:, col('sho')].sum(1); capo = w[:, col('head', 'eye', 'lid')].sum(1) + .5 * w[:, col('neck')].sum(1)
elb = .5 * w[:, col('elb')].sum(1); fore = np.clip(fore + elb, 0, 1); up = np.clip(np.maximum(up, fore), 0, 1); mano = w[:, col('hand', 'f2', 'f3', 'f4', 'f5', 'thA', 'thB', 'nocche')].sum(1); cosc = w[:, TH].sum(1) + w[:, col('hip')].sum(1) * 0; gin = w[:, col('shin', 'knee')].sum(1); pie = w[:, col('foot', 'toe')].sum(1)
pelle = np.asarray(Image.open(f'{DATI}/{CHI}_pc.webp').convert('RGB')).astype(float); H_, W_ = pelle.shape[:2]; tex = pelle[np.clip((UV[:, 1] * H_).astype(int), 0, H_ - 1), np.clip((UV[:, 0] * W_).astype(int), 0, W_ - 1)]; bruno = (tex[:, 0] < 172) & (tex[:, 0] - tex[:, 2] < 75); vic = nn[:, :6]
Z = np.full(len(v), 1) # 0 pelle, 1 maglia, 2 giubbetto, 3 coscia, 4 gamba, 5 capo coperto o capelli, 6 scarpe, 7 avambraccio, 8 visiera
h = v[:, 1]; dentro = (np.abs(v[:, 0]) < .175) & (up < .45); Z[(dentro) & (h > 1.0) & (h < 1.44)] = 2; Z[(h < .98)] = 3; Z[(h < .60)] = 4; Z[pie > .5] = 6; Z[(h < .115)] = 6; Z[fore > .5] = 7; Z[mano > .5] = 0
su = h > 1.50; Z[su] = 0; cap = (par[vic] == 1).mean(1) > .5; hair = (bruno[vic] & testa[vic]).mean(1) > .5; Z[su & hair] = 5; Z[su & cap] = 5; Z[(h > 1.44) & (h < 1.52) & (up < .5) & (np.abs(v[:, 0]) < .075)] = 0; Z[su & (h > 1.70)] = 5

# ---------- seduta ----------
def verso(a, b): a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); e = a @ b; S = np.array([[0, -c[2], c[1]], [c[2], 0, -c[0]], [-c[1], c[0], 0]]); return np.eye(3) + S + S @ S / (1 + e)
def siedi(v):
    o = np.zeros_like(v); piega = 9 * np.pi / 180; Rt = np.array([[1, 0, 0], [0, np.cos(piega), -np.sin(piega)], [0, np.sin(piega), np.cos(piega)]]); perno = np.array([0, .97, -.03]); torso = (v - perno) @ Rt.T + perno; o[:] = torso
    for s in (1, -1):
        L = 'L' if s > 0 else 'R'; a, g_ = B['thigh' + L] if 'thigh' + L in B else B['hip' + L]; g_, c = B['shin' + L]; anca = B['hip' + L][0]; R1 = verso(g_ - anca, np.array([s * .20, -.10, 1.])); g2 = anca + R1 @ (g_ - anca); R2 = verso(c - g_, np.array([s * .02, -1., .12])); lato = LATO == s
        wt, ws = cosc[lato] + gin[lato] + pie[lato], gin[lato] + pie[lato]; wt = np.clip(wt, 0, 1)[:, None]; ws = np.clip(ws, 0, 1)[:, None]; x = v[lato]; A = (x - anca) @ R1.T + anca; C = (x - g_) @ R2.T + g2; Rp = verso(np.array([0, -1., 0]), np.array([0, -1., 0])); o[lato] = torso[lato] * (1 - wt) + (A * (1 - ws) + C * ws) * wt
    return o
def siedi_punto(p): piega = 9 * np.pi / 180; Rt = np.array([[1, 0, 0], [0, np.cos(piega), -np.sin(piega)], [0, np.sin(piega), np.cos(piega)]]); perno = np.array([0, .97, -.03]); return (p - perno) @ Rt.T + perno
s = siedi(v); fondo = s[(cosc > .5)][:, 1].min(); s[:, 1] -= fondo + .015; N, NS = normali(v, f), normali(s, f)

# il colore di un triangolo e' quello del suo ultimo vertice (varying flat): si gira perche' l'ultimo sia della zona piu' presente, cosi' i bordi dei vestiti sono netti senza vertici in piu'
def ultimo(k): z = Z[k]; m = np.bincount(z).argmax() if len(set(z)) < 3 else z[np.argmin(abs(v[k][:, 1] - v[k][:, 1].mean()))]; j = int(np.where(z == m)[0][-1]); return [k[(j + 1) % 3], k[(j + 2) % 3], k[j]]
f = np.array([ultimo(k) for k in f])
# spalle, gomiti e polsi di sinistra anche da seduta: le braccia girano attorno a quelli
anche = lambda p: siedi_punto(np.array(p))
# ---------- fuori ----------
def q16(x): a, b = x.min(0), x.max(0); return [round(float(c), 5) for c in a], [round(float(c), 5) for c in b], base64.b64encode(np.round((x - a) / (b - a) * 65535).astype(np.uint16).tobytes()).decode()
b64 = lambda x, t: base64.b64encode(np.asarray(x).astype(t).tobytes()).decode(); a = q16(v); c = q16(s); giu = np.array([0, fondo + .015, 0]); tondo = lambda *p: [[round(float(x), 4) for x in q] for q in p]; snodi = [B['uarmL'][0], B['farmL'][0], B['farmL'][1], B['neck'][0]]
out = dict(v=1, nota='Dal corpo di MakeHuman/MPFB 2 (CC0), sfoltito da tools/pubblico/persona.py', n=len(v), lo=a[0], hi=a[1], pos=a[2], slo=c[0], shi=c[1], sed=c[2], nor=b64(np.round(N * 127), np.int8), sno=b64(np.round(NS * 127), np.int8), zona=b64(Z, np.uint8), bra=b64(np.round(np.stack([up, fore, capo], 1) * 255), np.uint8), idx=b64(f, np.uint16), piedi=tondo(*snodi), seduta=tondo(*[anche(p) - giu for p in snodi])) # spalla, gomito, polso, collo
out['idx'] = b64(f, np.uint16); json.dump(out, open(f'{DATI}/gente.json', 'w'), separators=(',', ':')); print('vertici', len(v), 'triangoli', len(f), 'byte', os.path.getsize(f'{DATI}/gente.json'), 'zone', np.bincount(Z), 'alto', round(v[:, 1].max(), 3))

if '--foto' in sys.argv:
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt; from mpl_toolkits.mplot3d.art3d import Poly3DCollection
    CO = np.array([[.85, .62, .50], [.2, .5, .8], [.9, .3, .15], [.2, .22, .3], [.8, .6, .48], [.95, .95, .92], [.2, .2, .2], [.85, .62, .50], [.1, .1, .1]]); fig = plt.figure(figsize=(16, 7)); L = np.array([.4, .7, .5]); L /= np.linalg.norm(L)
    for i, (X, M, az) in enumerate(((v, N, 25), (v, N, 90), (v, N, 200), (s, NS, 25), (s, NS, 90))):
        ax = fig.add_subplot(1, 5, i + 1, projection='3d'); t = X[f][:, :, [2, 0, 1]]; lum = np.clip(M[f].mean(1) @ L, 0, 1) * .65 + .35; zz = np.array([np.bincount(Z[k]).argmax() for k in f]); ax.add_collection3d(Poly3DCollection(t, facecolors=np.clip(CO[zz] * lum[:, None], 0, 1), edgecolors=(0, 0, 0, .15), linewidths=.3)); m = t.reshape(-1, 3).mean(0); r = .95; ax.set_xlim(m[0] - r / 2, m[0] + r / 2); ax.set_ylim(m[1] - r / 2, m[1] + r / 2); ax.set_zlim(m[2] - r, m[2] + r); ax.set_box_aspect((1, 1, 2)); ax.view_init(8, az); ax.axis('off')
    plt.tight_layout(); plt.savefig('/tmp/b4musica/img/persona.png', dpi=70)
