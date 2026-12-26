# 4. Le parti che seguono la pelle: testa, mani, muta, guanti, calzoncino del trapezio, capelli, occhi. Vengono dalla maglia del corpo, tagliata lungo linee pulite
from capi import *
def taglia(t, f, *arr): # tiene f>=0; taglia i triangoli lungo f=0
    arr = [np.asarray(a, float).copy() for a in arr]; n = len(f); new = {}; ext = []; out = []; pos = f >= 0; c = pos[t].sum(1); out += t[c == 3].tolist()
    def cut(a, b):
        k = (min(a, b), max(a, b))
        if k not in new: new[k] = n + len(ext); ext.append((a, b, f[a] / (f[a] - f[b])))
        return new[k]
    for tr in t[(c > 0) & (c < 3)]:
        tr = list(tr)
        while not (pos[tr[0]] and not pos[tr[2]]): tr = tr[1:] + tr[:1]
        a, b, d = tr
        if pos[b]: x = cut(b, d); y = cut(a, d); out += [[a, b, x], [a, x, y]]
        else: x = cut(a, b); y = cut(a, d); out += [[a, x, y]]
    if ext: A, B, Q = np.array([e[0] for e in ext]), np.array([e[1] for e in ext]), np.array([e[2] for e in ext]); arr = [np.concatenate([a, a[A] * (1 - Q.reshape((-1,) + (1,) * (a.ndim - 1))) + a[B] * Q.reshape((-1,) + (1,) * (a.ndim - 1))]) for a in arr]
    return np.array(out, int).reshape(-1, 3), arr
def orli(t): e = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); k = np.sort(e, 1); _, i, c = np.unique(k, axis=0, return_index=True, return_counts=True); return e[i[c == 1]]
def grandi(t, m=60): # via i ritagli
    import scipy.sparse.csgraph as G; n = t.max() + 1; A = sp.coo_matrix((np.ones(len(t) * 2), (np.r_[t[:, 0], t[:, 1]], np.r_[t[:, 1], t[:, 2]])), (n, n)); _, c = G.connected_components(A, directed=False); z = np.bincount(c[t[:, 0]]); return t[z[c[t[:, 0]]] >= m]
def compatta(t, *arr): u, inv = np.unique(t, return_inverse=True); return inv.reshape(t.shape), [a[u] for a in arr]
class Pezzo:
    def __init__(s, nome, P, T, W, uv=None, atlante='C', **k): s.nome, s.P, s.T, s.W, s.uv, s.atlante = nome, P, T, W, uv, atlante; s.toppa = None; s.at = {}; s.__dict__.update(k)
def labbro(z, bordo, sp, uvw=.006): # bordo con spessore: un anello di quadri verso l'interno
    e = orli(z.T); m = bordo(z.P[e[:, 0]]) & bordo(z.P[e[:, 1]]); e = e[m]; ids = np.unique(e); N = normali(z.P, z.T); k = {v: i + len(z.P) for i, v in enumerate(ids)}; z.P = np.vstack([z.P, z.P[ids] - N[ids] * sp]); z.W = np.vstack([z.W, z.W[ids]]); z.at = {a: np.concatenate([v, v[ids]]) for a, v in z.at.items()}; q = [[a, k[a], b] for a, b in e] + [[b, k[a], k[b]] for a, b in e]; z.T = np.vstack([z.T, np.array(q)]); z.lab = np.concatenate([getattr(z, 'lab', np.zeros(len(z.P) - len(ids))), np.ones(len(ids))]); return z
def misure(c):
    e = (c.seg['eyeL'][0] + c.seg['eyeR'][0]) / 2; nk = c.seg['neck'][0]; x, y, z = c.V.T; collo = y - (nk[1] - .002 - .20 * (z - nk[2])); dita = np.zeros(len(c.V))
    for s in 'LR':
        for f in range(1, 6):
            J = [c.B[f'finger{f}-{i}.{s}'][0] for i in (1, 2, 3)] + [c.B[f'finger{f}-3.{s}'][1]]; ids = np.array(sorted({int(i) for i_ in (1, 2, 3) for i, w in c.g[f'finger{f}-{i_}.{s}'] if w > .12})); best = np.full(len(ids), 9.); t = np.zeros(len(ids))
            for i in range(3): d = J[i + 1] - J[i]; q = ((c.V[ids] - J[i]) @ d) / (d @ d); qc = np.clip(q, -.5 if i == 0 else 0, 1 if i < 2 else 1.6); r = np.linalg.norm(c.V[ids] - J[i] - qc[:, None] * d, axis=1); k = r < best - 1e-6; best[k] = r[k]; t[k] = i + qc[k]
            t = t + (.28 if f == 1 else 0); dita[ids] = np.maximum(dita[ids], t)
    return dict(e=e, collo=collo, dita=dita, mano=c.wp(*[a + s for s in 'LR' for a in ('hand','f2A','f2B','f3A','f3B','f4A','f4B','f5A','f5B','thA','thB')]), testa=c.wp('head'), nk=c.wp('neck'))
CORTI = (1.052, .255) # pantaloncini: quota della vita, metri di coscia coperti
def costruisci(c, b, bt):
    c.CORTI = CORTI[1]; M = misure(c); V, T = c.V, c.tri; x, y, z = V.T; out = []; e = M['e']; arm = c.wp('uarmL','uarmR','farmL','farmR','ftwL','ftwR'); leg = c.wp('thighL','thighR','shinL','shinR','footL','footR','toeL','toeR'); foot = c.wp('footL','footR','toeL','toeR'); N0 = normali(V, T); cup, pt, orlo, CB, _ = bt
    # --- testa: solo l'isola del viso e della nuca, senza bocca interna; sotto il cappellino niente
    uvq = c.quv.mean(1); isola = ~((uvq[:, 0] > .75) & (uvq[:, 1] < .14)) & ~((uvq[:, 0] < .16) & (np.abs(uvq[:, 1] - .59) < .06)); fq = c.quad[isola & ((M['testa'] + M['nk'])[c.quad] > .02).any(1)]; tt = triangoli(fq); L = V - CB; rr = np.linalg.norm(L, axis=1); ps = np.arctan2(L[:, 0], L[:, 2]); fi = np.arcsin(np.clip(L[:, 1] / rr, -1, 1)); sotto_cap = (orlo(ps) + 13 * D - fi); f = np.where(M['testa'] > .5, sotto_cap * .1, 1); f = np.minimum(f, M['collo'] + .026); Vt = V - N0 * (.0055 * ss(.001, -.012, M['collo']) * (M['testa'] < .9))[:, None]; t2, a = taglia(tt, f, Vt, c.W, np.c_[M['testa'], sotto_cap]); t2, a = compatta(t2, *a); out.append(Pezzo('testa', a[0], t2, a[1], atlante='T', at={'testa': a[2][:, 0], 'cap': a[2][:, 1]}))
    # --- dita nude oltre il taglio del guanto
    gl = c.liscia(V, (M['mano'] > .4) * 1., 1, .3); pr = lambda s: ((V - c.seg['farm' + s][1]) @ unit(c.seg['farm' + s][0] - c.seg['farm' + s][1])); polso = np.where(x > 0, pr('L'), pr('R')); hm = (M['mano'][T] > .4).all(1) & (M['dita'][T] > .8).all(1); t2, a = taglia(T[hm], M['dita'] - 1.22, V, c.W, c.gruppo('fingernails').astype(float)); t2, a = compatta(t2, *a); out.append(Pezzo('dita', a[0], t2, a[1], atlante='T', at={'unghia': a[2]}))
    fg = np.where(M['mano'] + c.wp('ftwL', 'ftwR', 'farmL', 'farmR') > .5, .050 - polso, -1); g0 = gl + N0 * (.0022 + .0052 * ss(-.012, .016, polso))[:, None]; gg = ((M['mano'] + c.wp('ftwL','ftwR','farmL','farmR'))[T] > .5).all(1) & (polso[T] < .10).all(1); fd = 1.42 - M['dita']
    t2, a = taglia(T[gg], fg, g0, c.W, np.c_[M['dita'], polso, fd]); t2, a = taglia(t2, a[2][:, 2], *a); t2, a = compatta(t2, *a); g = Pezzo('guanti', a[0], t2, a[1], at={'dita': a[2][:, 0], 'polso': a[2][:, 1]}); out.append(labbro(g, lambda P: np.ones(len(P), bool), .0022))
    # --- muta: liscia, un dito piu' spessa della pelle; tolta dove non si vede
    fc = -M['collo'] ; trunk = ss(.02, -.015, M['collo']) * (1 - ss(.35, .65, M['mano'])); S = c.liscia(V, trunk, 7, .45); S = S + normali(S, T) * (.0042 * trunk + .0030 * gauss(fc, .014) * ss(0, .25, M['nk'] + M['testa']))[:, None]; th = np.arctan2(x, z - b.zc); dietro = np.abs(th) > math.pi / 2; braccio = arm > .5
    # sotto il giubbino: distanza dal bordo piu' vicino di quello che copre, in metri circa
    tors = (arm < .30) & (leg < .5); av = np.abs(th) / D; cop = np.minimum.reduce([np.minimum(y - 1.150, 1.470 - y), (166 - np.abs(av - 0)) * .0023]); fx = np.abs(x); dav = np.minimum.reduce([y - 1.21, 1.455 - y - .5 * np.maximum(0, fx - .05), .118 - fx]); die = np.minimum.reduce([y - 1.21, 1.470 - y, .112 - fx]); lat = np.minimum(y - 1.21, 1.310 - y); sotto_g = np.where(z > b.zc, dav, die); sotto_g = np.maximum(sotto_g, np.where(tors, lat, -1)); fascia_ = np.minimum(y - lerp(.99, 1.085, ss(20, 135, 180 - av)), 1.23 - y); sotto_t = np.maximum(sotto_g, np.where(leg < .9, fascia_, -1)); q_ = np.abs(x); gi_ = np.where(z < .02, y - (.862 + .20 * np.clip(q_ - .05, 0, .2)), y - (.872 + 1.05 * np.clip(q_ - .012, 0, .3))); cz_ = np.minimum(np.maximum(gi_, .062 - q_), 1.12 - y); sotto_t = np.maximum(sotto_t, np.where((y > .74) & (y < 1.12), cz_, -1))
    lc = np.zeros(len(V)); coscia = np.full(len(V), 9.)
    for s, sg in (('L', 1), ('R', -1)): A, B = c.seg['thigh' + s]; k = x * sg > 0; lc[k] = ((S[k] - A) @ (B - A)) / np.linalg.norm(B - A)  # metri lungo la coscia, dall'anca
    vita = CORTI[0] + .010 * np.cos(np.arctan2(x, z)) - S[:, 1]; corti = np.minimum(CORTI[1] - lc, vita)  # pantaloncini: quanto si sta dentro i loro orli, davanti un dito piu' alti
    if not b.trap: sotto_t = np.maximum(sotto_g, np.where(y > .5, corti, -1))
    via = np.where((arm < .25), sotto_t, -1) # >0: nascosto
    keep = ~(M['mano'][T] > .60).all(1) & ~(y[T] < .170).all(1); fc = -(S[:, 1] - (c.seg['neck'][0][1] - .002 - .20 * (S[:, 2] - c.seg['neck'][0][2]))); t2, a = taglia(T[keep], np.minimum(fc + .001, .034 - via), S, c.W, np.c_[fc, via, polso, y]); t2 = grandi(t2); t2, a = compatta(t2, *a); out.append(Pezzo('muta', a[0], t2, a[1], at={'collo': a[2][:, 0], 'via': a[2][:, 1]})); labbro(out[-1], lambda P: P[:, 1] > 1.55, .0042)
    if not b.trap: # --- pantaloncini da cinghie, dalla vita a meta' coscia
        bs = leg + c.wp('hips', 'spine', 'chest'); Sc = S + normali(S, T) * (.0052 + .0010 * ss(.03, .0, CORTI[1] - lc))[:, None]; mm = (bs[T] > .5).all(1) & (y[T] > .55).all(1) & (arm[T] < .1).all(1); t2, a = taglia(T[mm], corti, Sc, c.W, np.c_[corti, vita, CORTI[1] - lc]); t2 = grandi(t2); t2, a = compatta(t2, *a); out.append(Pezzo('pantaloncini', a[0], t2, a[1], at={'orlo': a[2][:, 0], 'vita': a[2][:, 1], 'fondo': a[2][:, 2]})); labbro(out[-1], lambda P: P[:, 1] < 2, .0050); return out, M
    # --- calzoncino del trapezio: sedere e cavallo
    Sc = c.liscia(V, (leg + c.wp('hips') > .5) * 1., 18, .5); Sc = Sc + normali(Sc, T) * .0105; q = np.abs(x); giu = np.where(z < .02, y - (.862 + .20 * np.clip(q - .05, 0, .2)), y - (.872 + 1.05 * np.clip(q - .012, 0, .3))); cr = np.maximum(giu, .062 - q); fs = np.minimum(cr, 1.10 - y); mm = (((leg + c.wp('hips', 'spine'))[T] > .5).all(1)) & (y[T] > .74).all(1) & (arm[T] < .1).all(1); t2, a = taglia(T[mm], fs, Sc, c.W, fs); t2, a = compatta(t2, *a); out.append(Pezzo('calzoncino', a[0], t2, a[1], at={'orlo': a[2]})); labbro(out[-1], lambda P: P[:, 1] < 1.08, .006)
    return out, M
def occhio(c, s): # calotta con la cornea che sporge
    ids = [i for i, _ in c.g['helper-%s-eye' % s.lower()]]; P = c.V[ids]; C = P.mean(0); r = np.percentile(np.linalg.norm(P - C, axis=1), 80); f = unit(np.array([.045 if s == 'L' else -.045, -.02, 1.])); a = unit(np.cross([0, 1, 0], f)); up = np.cross(f, a); R = r * .995
    def sup(u, v, fine=True): t = v * 100 * D; q = u * 2 * math.pi; rr = R * (1 + .055 * np.clip(1 - (t / (30 * D)) ** 2, 0, 1)); return C + f * (rr * np.cos(t))[:, None] + (a * np.cos(q)[:, None] + up * np.sin(q)[:, None]) * (rr * np.sin(t))[:, None]
    return Toppa('occhio' + s, sup, 0, 0, .05, .05, None, pesi='eye' + s, us=np.linspace(0, 1, 19), vs=[0, .10, .22, .32, .45, .62, .8, 1], chiusa=True), C, R
def ciglia(c, s, C, R): # striscia scura sul bordo delle palpebre
    out = []
    for k in (1, 2):
        g = 'helper-%s-eyelashes-%d' % (s.lower(), k); ids = np.array([i for i, _ in c.g[g]]); m = np.zeros(len(c.V), bool); m[ids] = True; F = c.F[m[c.F].all(1)]; T = triangoli(F); d = np.linalg.norm(c.V - C, axis=1); A, _ = vicini(T, len(c.V)); P = c.V.copy(); ini = ids[d[ids] < R * 1.12]; 
        from scipy.spatial import cKDTree; tr = cKDTree(c.V[ini]); dd, j = tr.query(c.V[ids]); P[ids] = c.V[ini][j] + (c.V[ids] - c.V[ini][j]) * .36; q = np.zeros(len(P)); q[ids] = dd / max(1e-6, dd.max()); t2, a = compatta(T, P, q); out.append((t2, a[0], a[1], k))
    return out

def capelli(c, bt, rng, H=.0035): # ciocche corte sotto il cappellino: tempie, sopra e dietro l'orecchio, nuca
    cup, pt, orlo, CB, e = bt; ear = c.liscia(c.gruppo('ears').astype(float), np.ones(len(c.V)), 4); hd = c.wp('head') + c.wp('neck'); S = c.liscia(c.V, np.clip(ear * 2.5, 0, 1), 120, .5); t = c.tri[(hd[c.tri] > .5).all(1)]; m = trimesh.Trimesh(S, t, process=False); mv = trimesh.Trimesh(c.V, t, process=False); NV = normali(S, t); from scipy.spatial import cKDTree; ok = np.unique(t); kd = cKDTree(S[ok])
    fondo = lambda a: np.interp(a, [53, 60, 68, 75, 86, 104, 118, 135, 155, 180], [.010, -.004, -.034, -.004, .018, .012, -.040, -.064, -.084, -.090]) # fin dove scendono, rispetto agli occhi
    P, T, U, C, R = [], [], [], [], []; n = 0
    for lay in range(5):
        for a in list(np.arange(53 + lay * .55, 181, 2.35)) + [500 + x for x in np.arange(172 + lay * .7, 188, 3.1)]: # oltre 500: il giro in piu' sulla riga di mezzo della nuca, dritto in giu'
            for s in (1, -1):
                mezzo = a > 500
                if (a > 179 or mezzo) and s < 0: continue
                an = (a - 500 * mezzo + rng.normal(0, 1.3)) * s; ps = an * D; top = pt(np.array([ps]), np.array([orlo(ps)]))[0]; y0 = top[1] + .010; y1 = e[1] + fondo(abs(an)) + rng.normal(0, .004); q = [0, .22, .44, .64, .82][lay]; ya = lerp(y0, y1, q); L = min(ya - y1 + .004, .030 + .014 * rng.random()); 
                if L < .007: continue
                d0 = np.array([np.sin(ps), 0, np.cos(ps)]); back = np.cross([0, 1, 0], d0) * s * -1; vai = unit(np.array([0, -1, 0]) + back * (.30 * ss(60, 100, abs(an)) * (not mezzo) + rng.normal(0, .10))); w0 = .0088 * (.75 + .5 * rng.random()); o = CB + d0 * .16; o[1] = ya; loc, _, _ = m.ray.intersects_location(o[None], -d0[None], multiple_hits=False)
                if not len(loc): continue
                p = loc[0]; K = 4; col = .62 + .5 * rng.random(); uv0 = rng.integers(0, 6); pts = []
                for k in range(K):
                    f = k / (K - 1); dd, j = kd.query(p); nn = NV[ok[j]]; pp = p + nn * (H * [.9, 1.5, 1.25, .75][k] + .0008 * rng.random()); sd = unit(np.cross(vai, nn)); w = w0 * [.9, 1., .70, .08][k]; pts += [pp - sd * w / 2, pp + sd * w / 2]; U += [[(uv0 + .06) / 6, 1 - f], [(uv0 + .94) / 6, 1 - f]]; C += [col * lerp(.55, 1.1, f)] * 2; R += [j] * 2
                    p = p + vai * L / (K - 1); dd, j = kd.query(p); p = p - NV[ok[j]] * ((p - S[ok[j]]) @ NV[ok[j]])
                P += pts; 
                for k in range(K - 1): i = n + k * 2; T += [[i, i + 2, i + 1], [i + 1, i + 2, i + 3]]
                n += K * 2
    P, T = np.array(P), np.array(T); N = normali(P, T); lato = ((P - CB) * [1, 0, 1]); g = (N * lato).sum(1) < 0; fl = g[T].sum(1) > 1; T[fl] = T[fl][:, ::-1]; W = np.zeros((n, len(BX))); W[:, jx['head']] = 1; ny = ss(e[1] - .06, e[1] - .10, P[:, 1]); W[:, jx['neck']] = ny * .4; W[:, jx['head']] = 1 - ny * .4
    return Pezzo('capelli', P, T, W, uv=np.array(U), atlante='T', tinta=np.array(C), condivisa=(.072, .040))
