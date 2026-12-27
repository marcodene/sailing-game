# 9. Uno strato sotto l'altro. Quello che un capo copre si muove con lui, cosi' piegandosi non lo buca: sotto il capo prende i pesi del punto che lo copre, e torna ai suoi quattro dita oltre l'orlo. Due dita dentro l'orlo non serve piu', e si toglie
from base import *; from scipy.spatial import cKDTree
STRATI = [(('schiena', 'davanti', 'fianco'), ('fascia', 'pettorina')), (('fascia',), ('calzoncino',)), (('schiena', 'davanti', 'fianco', 'bretella'), ('muta',)), (('fascia', 'pettorina'), ('muta',)), (('calzoncino', 'pantaloncini'), ('muta',)), (('calzare', 'guanti'), ('muta',))]
def orlo(t): e = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); u, c = np.unique(np.sort(e, 1), axis=0, return_counts=True); return u[c == 1]
def vicino(P, V, t, k=24): # il punto piu' vicino su una maglia: distanza, triangolo, coordinate baricentriche, normale, distanza di quel punto dall'orlo
    k = min(k, len(t)); _, j = cKDTree(V[t].mean(1)).query(P, k=k); q = trimesh.triangles.closest_point(V[t[j.ravel()]], np.repeat(P, k, 0)).reshape(-1, k, 3); d = np.linalg.norm(q - P[:, None], axis=2); z = d.argmin(1); i = np.arange(len(P)); q, d, it = q[i, z], d[i, z], j[i, z]; tr = V[t[it]]
    b = np.clip(trimesh.triangles.points_to_barycentric(tr, q), 0, 1); b /= b.sum(1, keepdims=True); n = np.cross(tr[:, 1] - tr[:, 0], tr[:, 2] - tr[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12); e = orlo(t); A = V[e[:, 0]]; g = V[e[:, 1]] - A; gg = np.maximum((g * g).sum(1), 1e-12)
    c = np.array([np.linalg.norm(x - (A + np.clip(((x - A) * g).sum(1) / gg, 0, 1)[:, None] * g), axis=1).min() for x in q]); return d, it, b, n, c
def strati(K, dmax=.028, oltre=.045, dentro=.020):
    Z = K['Z']; tolti = 0
    for sopra, sotto in STRATI:
        for s in Z:
            if not s['nome'].startswith(sotto): continue
            P = s['P']; W0 = s['W'].copy(); tot = np.zeros(len(P)); acc = np.zeros_like(W0); via = np.zeros(len(P), bool)
            for c in Z:
                if not c['nome'].startswith(sopra): continue
                d, it, b, n, r = vicino(P, c['P'], c['T']); verso = (s['N'] * n).sum(1) > .2; fuori = np.sqrt(np.maximum(d ** 2 - .010 ** 2, 0)); k = np.where(verso, np.where(r < 1e-4, 1 - ss(0, oltre, fuori), (d < dmax) * 1.), 0.) * np.maximum(0, 1 - tot); acc += k[:, None] * (c['W'][c['T'][it]] * b[:, :, None]).sum(1); tot += k; via |= verso & (d < dmax) & (r > dentro)
            s['W'] = acc + W0 * (1 - tot)[:, None]; t = s['T']; resta = ~via[t].all(1); tolti += (~resta).sum(); t = t[resta]; u, inv = np.unique(t, return_inverse=True); s['T'] = inv.reshape(t.shape)
            for a in ('P', 'N', 'uv', 'W', 'tinta'):
                if s.get(a) is not None and len(s[a]) == len(P): s[a] = s[a][u]
    print('strati: tolti', tolti, 'triangoli nascosti'); return K
def macchie(ao, di): # ombra d'ambiente: dove uno strato bucava quello sopra resta una macchiolina nera isolata, e si riempie con quello che ha attorno. di: di che pezzo e' ogni punto del foglio (-1 nessuno)
    import cv2; ao = ao.copy(); n = 0
    for i in np.unique(di[di >= 0]):
        m = di == i; q, et, st, _ = cv2.connectedComponentsWithStats((m & (ao < .55)).astype(np.uint8), connectivity=8); dentro = cv2.erode(m.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
        for k in range(1, q):
            x, y, w, h, a = st[k]
            if a > max(200, .008 * m.sum()): continue
            r = (slice(max(0, y - 12), y + h + 12), slice(max(0, x - 12), x + w + 12)); b = cv2.dilate((et[r] == k).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0; g = (cv2.dilate(b.astype(np.uint8), np.ones((7, 7), np.uint8)) > 0) & ~b & m[r]
            if not dentro[r][et[r] == k].all() or g.sum() < 20 or np.median(ao[r][g]) < .8: continue
            ao[r][b & m[r]] = np.median(ao[r][g]); n += 1
    return ao, n
if __name__ == '__main__': # python strati.py cartella: pulisce un foglio degli abiti gia' cotto
    import sys, pickle, cv2; d = sys.argv[1]; K = pickle.load(open(d + '/velista.pkl', 'rb')); im = cv2.imread(d + '/C_n.webp'); H = len(im); di = np.full((H, H), -1, np.int32)
    for i, z in enumerate(K['Z']):
        if z['atlante'] == 'C': m = np.zeros((H, H), np.uint8); [cv2.fillConvexPoly(m, np.round(z['uv'][t] * H - .5).astype(np.int32), 1) for t in z['T']]; di[m > 0] = i
    ao, n = macchie(im[:, :, 0].astype(np.float32) / 255, di); im[:, :, 0] = np.round(ao * 255); print('macchie tolte', n)
    if n: cv2.imwrite(d + '/C_n.webp', im, [cv2.IMWRITE_WEBP_QUALITY, 90])
