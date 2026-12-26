# 2. Attrezzi comuni: pesi sulle ossa del gioco, lisciature, normali, raggi, toppe a griglia
import numpy as np, json, math
import scipy.sparse as sp
from scipy.ndimage import gaussian_filter1d, gaussian_filter, grey_closing
import trimesh
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((np.asarray(x, float) - a) / (b - a), 0, 1))
lerp = lambda a, b, t: a + (b - a) * t
BN = ['hips','spine','chest','neck','head','clavL','clavR','uarmL','uarmR','farmL','farmR','handL','handR','thighL','thighR','shinL','shinR','footL','footR']
BX = BN + [x + s for s in 'LR' for x in ('ftw','f2A','f2B','f3A','f3B','f4A','f4B','f5A','f5B','thA','thB','toe','knee','elb','hip','sho')] + ['uawL','uawR','eyeL','eyeR','lidL','lidR']; jx = {b: i for i, b in enumerate(BX)}
def osso(b):  # da osso MPFB a osso del gioco
    if '.' not in b: 
        if b in ('root','spine05'): return 'hips'
        if b in ('spine04','spine03'): return 'spine'
        if b in ('spine02','spine01'): return 'chest'
        return 'neck' if b.startswith('neck') else 'head'
    n, s = b.rsplit('.', 1)
    if n == 'pelvis': return 'hips'
    if n == 'breast': return 'chest'
    if n in ('clavicle','shoulder01'): return 'clav' + s
    if n.startswith('upperarm'): return 'uarm' + s
    if n == 'lowerarm02': return 'ftw' + s
    if n.startswith('lowerarm'): return 'farm' + s
    if n.startswith('finger'): f, k = n[6:].split('-'); return ('th' if f == '1' else 'f' + f) + ('A' if k == '1' else 'B') + s
    if n.startswith(('wrist','metacarpal')): return 'hand' + s
    if n.startswith('upperleg'): return 'thigh' + s
    if n.startswith('lowerleg'): return 'shin' + s
    if n.startswith('toe'): return 'toe' + s
    if n.startswith('foot'): return 'foot' + s
    if n == 'orbicularis03': return 'lid' + s
    return 'head'
COLLO = 1.60721 # altezza della base del collo del prodiere, in metri
class Corpo:
    def __init__(s, f):
        d = np.load(f, allow_pickle=True); s.V = d['V'].copy(); s.low = s.V[:13380, 1].min(); s.V[:, 1] -= s.low; s.F = d['F']; s.UV = d['UV']; s.g = json.loads(str(d['W'])); s.B = {k: np.array(v) - [0, s.low, 0] for k, v in json.loads(str(d['B'])).items()}; n = len(s.V); s.stile = json.loads(str(d['stile'])) if 'stile' in d.files else {}
        s.k = COLLO / s.B['neck01'][0][1]; s.k = 1. if abs(s.k - 1) < 2e-3 else s.k; s.V *= s.k; s.B = {k: v * s.k for k, v in s.B.items()}  # i capi sono disegnati sulla taglia del prodiere: chi e' piu' alto o piu' basso si veste a quella scala e torna alla sua quando si esporta
        s.gruppo = lambda *k: np.isin(np.arange(n), [i for q in k for i, w in s.g[q] if w > .5]); s.body = s.gruppo('body'); s.fb = s.body[s.F].all(1); W = np.zeros((n, len(BX)))
        for b in s.B:
            for i, w in s.g.get(b, []): W[i, jx[osso(b)]] += w
        s.W = W / np.maximum(W.sum(1, keepdims=True), 1e-9); s.Wp = s.W.copy()  # Wp: senza ossa di mezzo
        def half(a, b, h): A = s.W[:, [jx[q] for q in a]].sum(1); Bq = s.W[:, jx[b]]; m = np.minimum(A, Bq); [s.W.__setitem__((slice(None), jx[q]), s.W[:, jx[q]] * (1 - m / np.maximum(A, 1e-9))) for q in a]; s.W[:, jx[b]] -= m; s.W[:, jx[h]] += 2 * m
        for q in 'LR': half(['thigh' + q], 'shin' + q, 'knee' + q); half(['uarm' + q], 'farm' + q, 'elb' + q); half(['hips'], 'thigh' + q, 'hip' + q); half(['chest', 'clav' + q], 'uarm' + q, 'sho' + q)
        H = lambda b: s.B[b][0]; T = lambda b: s.B[b][1]; S = {'hips': (H('root'), H('spine04')), 'spine': (H('spine04'), H('spine02')), 'chest': (H('spine02'), H('neck01')), 'neck': (H('neck01'), H('head')), 'head': (H('head'), H('head') + [0, .2, 0])}
        for q in 'LR':
            k = '.' + q; S['clav'+q] = (H('clavicle'+k), H('upperarm01'+k)); S['uarm'+q] = (H('upperarm01'+k), H('lowerarm01'+k)); S['farm'+q] = (H('lowerarm01'+k), H('wrist'+k)); S['hand'+q] = (H('wrist'+k), T('finger3-1'+k)); S['thigh'+q] = (H('upperleg01'+k), H('lowerleg01'+k)); S['shin'+q] = (H('lowerleg01'+k), H('foot'+k)); S['foot'+q] = (H('foot'+k), T('toe2-1'+k)); S['ftw'+q] = (H('lowerarm02'+k), H('wrist'+k)); S['toe'+q] = (H('toe2-1'+k), T('toe2-3'+k)); S['thA'+q] = (H('finger1-1'+k), T('finger1-1'+k)); S['thB'+q] = (H('finger1-2'+k), T('finger1-3'+k)); S['nocche'+q] = (H('finger2-1'+k), H('finger5-1'+k)); S['uaw'+q] = S['uarm'+q]; S['eye'+q] = (H('eye'+k), T('eye'+k)); S['lid'+q] = S['eye'+q]
            for a, b in (('knee','shin'),('elb','farm'),('hip','thigh'),('sho','uarm')): S[a+q] = S[b+q]
            for f in range(2, 6): S[f'f{f}A{q}'] = (H(f'finger{f}-1'+k), T(f'finger{f}-1'+k)); S[f'f{f}B{q}'] = (H(f'finger{f}-2'+k), T(f'finger{f}-3'+k))
        s.seg = {k: (np.array(a), np.array(b)) for k, (a, b) in S.items()}
        # mani rilassate, come nel gioco di oggi: le dita partono appena piegate
        s.V0 = s.V.copy()
        for q in 'LR':
            k = '.' + q; a, b, wr = H('finger2-1'+k), H('finger5-1'+k), H('wrist'+k); pn = np.cross(b - a, (a + b) / 2 - wr) * (1 if q == 'L' else -1); pn /= np.linalg.norm(pn)
            for f in range(2, 6):
                Q = [(H(f'finger{f}-{i}{k}'), T(f'finger{f}-{i}{k}')) for i in (1, 2, 3)]; ax = np.cross(Q[0][1] - Q[0][0], pn); M = np.eye(4)
                for i, an in enumerate((.10, .16, .42)): R = np.eye(4); r = ruota(ax, an); R[:3, :3] = r; R[:3, 3] = Q[i][0] - r @ Q[i][0]; M = M @ R; ids = np.array([int(z[0]) for z in s.g[f'finger{f}-{i+1}{k}']]); ws = np.array([z[1] for z in s.g[f'finger{f}-{i+1}{k}']]); s.V[ids] += ws[:, None] * ((s.V0[ids] @ M[:3, :3].T + M[:3, 3]) - s.V0[ids])
        s.quad = s.F[s.fb]; s.tri = triangoli(s.quad); s.quv = s.UV[s.fb]; s.adj, s.deg = vicini(s.tri, n); piu = lambda b: [jx[x] for x in dict.fromkeys(sum([[q, 'lidL', 'lidR'] if q == 'head' else [q] for q in b], []))]; s.wa = lambda *b: s.W[:, piu(b)].sum(1); s.wp = lambda *b: s.Wp[:, piu(b)].sum(1)
    def liscia(s, X, m, n, k=.5):
        X = X.copy(); m = np.asarray(m, float)
        for _ in range(n): d = (s.adj @ X) / (s.deg[:, None] if X.ndim == 2 else s.deg) - X; X += (k * m)[:, None] * d if X.ndim == 2 else k * m * d
        return X
def ruota(ax, a): ax = np.array(ax, float) / np.linalg.norm(ax); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]]); return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def triangoli(Q): t = np.vstack([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
def vicini(t, n): e = np.unique(np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); A = sp.coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (n, n)).tocsr(); d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1; return A, d
def normali(P, T):
    n = np.zeros_like(P); f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); [np.add.at(n, T[:, k], f) for k in range(3)]; return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
