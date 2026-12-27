# 8. Cuce tutto: apre la maglia in piano (Blender), impacchetta due fogli, dipinge ogni punto, calcola rilievo e ombre, salva
# uso: MPFB=... python bake.py corpo.npz cartella 1024 2048 96   (lato del foglio pelle, lato del foglio abiti, raggi per l'ombra)
import sys, os, time, json, math; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, cv2, bpy
from pelle import *; import viso as VI, tessuti as TE, disegni as DI; from tessuti import lungo; from strati import macchie; from scipy.spatial import cKDTree
from scipy.ndimage import distance_transform_edt
t0 = time.time(); log = lambda *a: print(f'[{time.time() - t0:6.1f}]', *a, flush=True)
def verso_fuori(z, c, kd, ib): # ogni pezzo guarda fuori: al contrario l'ombra d'ambiente si calcolerebbe dentro il corpo e il pezzo verrebbe nero
    N = normali(z.P, z.T); n = z.nome
    if n == 'visiera': s = N[z.uvp[:, 1] < .45, 1].mean()
    elif n in ('barra', 'gancio') or n.startswith(('calzare', 'occhio')): q = z.P[z.T] - z.P.mean(0); s = (np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) * q.mean(1)).sum()
    else: _, j = kd.query(z.P); s = (N * normali(c.V, c.tri)[ib[j]]).sum(1).mean()
    if s < 0: z.T = z.T[:, ::-1].copy()
    return z
def parti(f):
    c = Corpo(f); b = Busto(c); bt = berretto(c); Z, M = costruisci(c, b, bt); Z.append(capelli(c, bt, np.random.default_rng(4))); extra = {}
    dv, sd = davanti(b); sc, ss_ = schiena(b); dv.solchi, sc.solchi = sd, ss_; T = [dv, sc]; T += [bretella(b, 1), bretella(b, -1), fianco(b, 1), fianco(b, -1)] + ([fascia(b), pettorina(b), barra(b), gancio(b)] if b.trap else [])
    # fettucce e fibbie
    su_f = lambda th, y: .0030 + .0045 + sotto(b, th, y); sv = lambda th, y: .0125 + 0 * y
    for s, k in ((1, 'L'), (-1, 'R')):
        T += [nastro(b, 'cinta1' + k, s * 50, s * 132, 1.212, 1.212, .030, su_f, DI.dis_nastro, n=9), nastro(b, 'cinta2' + k, s * 50, s * 132, 1.296, 1.300, .022, su_f, DI.dis_nastro, n=9)]
        if b.trap: T += [nastro(b, 'tira1' + k, s * 33, s * 82, 1.128, 1.120, .024, lambda th, y: .0150 + 0 * y, DI.dis_nastro, n=7), nastro(b, 'tira2' + k, s * 33, s * 78, 1.098, 1.088, .024, lambda th, y: .0150 + 0 * y, DI.dis_nastro, n=7)]
        for nm, th, y, d in (('fib1', 62, 1.212, .0085), ('fib2', 60, 1.297, .0080)): th_ = np.array([s * th * D]); yy = np.array([y]); p = b.fuori(th_, yy, su_f(th_, yy) + .002)[0]; m = b.n(th_, yy)[0]; T.append(scatola(nm + k, p, np.cross([0, 1, 0], m), m, .038 if nm == 'fib1' else .030, .040 if nm == 'fib1' else .030, d, DI.dis_fibbia))
        if not b.trap: continue
        for nm, th, y in (('fib3', 50, 1.1245), ('fib4', 49, 1.0940)): th_ = np.array([s * th * D]); yy = np.array([y]); p = b.fuori(th_, yy, np.array([.0165]))[0]; m = b.n(th_, yy)[0]; T.append(scatola(nm + k, p, np.cross([0, 1, 0], m), m, .024, .030, .0060, DI.dis_fibbia))
        # cosciale: dalla barra giu' davanti all'inguine
        Sh = Z[[z.nome for z in Z].index('calzoncino')]; mm = trimesh.Trimesh(Sh.P, Sh.T, process=False); pp = np.array([[.112, 1.088], [.106, 1.050], [.094, 1.005], [.078, .965], [.062, .930], [.050, .905]]); O = np.c_[s * pp[:, 0], pp[:, 1], np.full(6, .5)]; loc, ir, it = mm.ray.intersects_location(O, np.tile([0, 0, -1.], (6, 1)), multiple_hits=False); o_ = np.argsort(ir); ok = ir[o_]; P_ = loc[o_]; N_ = mm.face_normals[it[o_]]
        if len(P_) > 3: P_ = np.vstack([b.fuori(np.array([s * 47 * D]), np.array([1.088]), np.array([.0135]))[0], P_[P_[:, 1] < 1.06]]); N_ = np.vstack([N_[0], N_[-len(P_) + 1:]]); T.append(striscia('cosciale' + k, P_, N_, .024, .0020, .0030, DI.dis_nastro, n=8))
    T += [calzare(c, 'L'), calzare(c, 'R')] + bt[0]; oc = {}
    for s in 'LR':
        o, C, R = occhio(c, s); o.dip = VI.dis_occhio; oc[s] = (C, R); T.append(o)
        for t, P, q, k in sorted(ciglia(c, s, C, R), key=lambda q_: -q_[1][:, 1].mean())[:1]: # solo quelle di sopra
            W = np.zeros((len(P), len(BX))); W[:, jx['lid' + s]] = 1; Z.append(Pezzo(f'ciglia{k}{s}', P, t, W, uv=np.full((len(P), 2), .5), atlante='T', condivisa=(.003, .003)))
    # tappo scuro dentro il collo: chi guarda in giu' dai propri occhi, con la testa nascosta, non vede il corpo vuoto
    te = next(z for z in Z if z.nome == 'testa'); mt = trimesh.Trimesh(te.P, te.T, process=False); nk = c.seg['neck'][0]; an = np.linspace(0, 2 * math.pi, 22, endpoint=False); O = np.array([0, nk[1] - .022, nk[2] + .012]); dr = np.c_[np.sin(an), -.20 * np.cos(an), np.cos(an)]; dr = unit(dr); loc, ir, _ = mt.ray.intersects_location(np.tile(O, (22, 1)), dr, multiple_hits=False); rr = np.full(22, np.nan); rr[ir] = np.linalg.norm(loc - O, axis=1); rr = np.where(np.isnan(rr), np.nanmean(rr), rr); Pt = np.vstack([O + dr * (rr * .99)[:, None], O - [0, .012, 0]]); Tt = np.array([[22, i, (i + 1) % 22] for i in range(22)]); W = np.zeros((23, len(BX))); W[:, jx['chest']] = .5; W[:, jx['neck']] = .5; Z.append(Pezzo('tappo', Pt, Tt, W, uv=np.full((23, 2), .5), atlante='C', condivisa=(.0041, .0041)))
    # pesi delle toppe
    kd = cKDTree(b.S[c.body]); ib = np.where(c.body)[0]; wv = c.W.copy()
    for q in 'LR':
        for a, z, f in (('uarm' + q, 'sho' + q, .10), ('ftw' + q, 'chest', 0), ('farm' + q, 'chest', 0), ('elb' + q, 'chest', 0)): m = wv[:, jx[a]].copy(); wv[:, jx[a]] = 0; wv[:, jx[z]] += m * f if f else 0; wv[:, jx['chest']] += m * (1 - f) if f else m
        m = wv[:, jx['sho' + q]].copy(); wv[:, jx['sho' + q]] = m * .30; wv[:, jx['chest']] += m * .70; m = wv[:, jx['clav' + q]].copy(); wv[:, jx['clav' + q]] = m * .35; wv[:, jx['chest']] += m * .65
        for a in ('thigh' + q, 'hip' + q): wv[:, jx['hips']] += wv[:, jx[a]]; wv[:, jx[a]] = 0
    wv[:, jx['chest']] += wv[:, jx['neck']] + wv[:, jx['head']]; wv[:, jx['neck']] = wv[:, jx['head']] = 0; wv = c.liscia(wv, c.body * 1., 14); c.wv = wv; wb = c.W.copy()
    for q in 'LR': m = wb[:, jx['uarm' + q]].copy(); wb[:, jx['uarm' + q]] = m * .25; wb[:, jx['sho' + q]] += m * .45; wb[:, jx['clav' + q]] += m * .30
    wb = c.liscia(wb, c.body * 1., 8)
    def pesi(P, come):
        W = np.zeros((len(P), len(BX)))
        if come in jx: W[:, jx[come]] = 1; return W
        dd, j = kd.query(P, k=6); w = 1 / (dd + .004) ** 2; w /= w.sum(1, keepdims=True); src = wv if come == 'busto' else wb if come == 'spalla' else c.W; W = (src[ib[j]] * w[:, :, None]).sum(1); return W / W.sum(1, keepdims=True)
    L = []
    for t in T:
        P, Qd, U = t.maglia(); Tt = triangoli(Qd); nome = t.nome; come = t.pesi
        if nome.startswith(('fascia', 'pettorina', 'tira', 'fib3', 'fib4')): come = 'fascia'
        if nome.startswith(('cinta', 'fib1', 'fib2')): come = 'busto'
        if nome.startswith('bretella'): come = 'spalla'
        if nome.startswith('calzare'):
            s = nome[-1]; W = np.zeros((len(P), len(BX))); f = unit(c.seg['toe' + s][1] - c.seg['foot' + s][0]); a = (P - c.seg['toe' + s][0]) @ f; tq = ss(-.012, .030, a) * ss(.06, .045, P[:, 1]); up = ss(c.seg['foot' + s][0][1] - .020, c.seg['foot' + s][0][1] + .045, P[:, 1]); W[:, jx['toe' + s]] = tq * (1 - up); W[:, jx['foot' + s]] = (1 - tq) * (1 - up); W[:, jx['shin' + s]] = up
        elif come == 'fascia': a = .55 * ss(1.09, 1.22, P[:, 1]); W = np.zeros((len(P), len(BX))); W[:, jx['spine']] = a; W[:, jx['hips']] = 1 - a
        else: W = pesi(P, come)
        z = Pezzo(nome, P, Tt, W, uv=U * [t.w, t.h], atlante='T' if nome.startswith('occhio') else 'C'); z.toppa = t; z.uvp = U; L.append(verso_fuori(z, c, kd, ib))
    mu = Z[[z.nome for z in Z].index('muta')]; t = ss(-.016, .016, mu.at['via']) * ss(1.150, 1.185, mu.P[:, 1]); dd, j = kd.query(mu.P); Nm = normali(mu.P, mu.T); mu.P = mu.P - Nm * (.0050 * t)[:, None]; mu.W = mu.W * (1 - t[:, None]) + wv[ib[j]] * t[:, None]
    return c, b, bt, Z + L, M, oc
def orlo_liscio(z, N): # normali del colletto: i triangolini del taglio non fanno macchie di luce
    A, d = vicini(z.T, len(z.P)); k = ss(-.022, -.008, z.at['collo'])[:, None]; M_ = N.copy()
    for _ in range(6): M_ = unit(lerp(M_, (A @ M_) / d[:, None], .6 * k))
    return M_
def apri(Z, c): # Blender: cuciture dove le ha un capo vero, poi si stende in piano
    V, F, id_, off, seam, base = [], [], [], 0, [], []
    for i, z in enumerate(Z):
        cg = z.P[z.T].mean(1); w = z.W[z.T].mean(1); g = lambda *n: w[:, [jx[x] for x in n]].sum(1); n = np.cross(z.P[z.T[:, 1]] - z.P[z.T[:, 0]], z.P[z.T[:, 2]] - z.P[z.T[:, 0]]); n = unit(n); lb = np.zeros(len(z.T), int); an = np.zeros(len(z.T))
        if z.nome == 'muta':
            for s, sg in (('L', 1), ('R', -1)):
                ar = g(*[k + s for k in ('uarm','farm','ftw','elb','sho')]) + .5 * g('clav' + s) > .5; ar &= cg[:, 0] * sg > .14; le = (g(*[k + s for k in ('thigh','shin','knee','hip','foot')]) > .35) & (cg[:, 0] * sg > 0) & (cg[:, 1] < .99); lb[ar] = 1 if sg > 0 else 2; lb[le] = 3 if sg > 0 else 4
                a1, _, _ = lungo(cg, *c.seg['uarm'+s], (.35 * sg, .8, .35)); a2, _, t2 = lungo(cg, *c.seg['farm'+s], (.35 * sg, .8, .35)); an[ar] = np.where(t2 > 0, a2, a1)[ar]; a, _, _ = lungo(cg, c.seg['thigh'+s][0], c.seg['shin'+s][1], (-sg, 0, 0)); an[le] = a[le]
        elif z.nome in ('guanti', 'dita'):
            for s, sg in (('L', 1), ('R', -1)):
              a, b_ = c.seg['nocche'+s]; wr = c.seg['hand'+s][0]; y = unit(c.seg['hand'+s][1] - wr); x = b_ - a; x = unit(x - y * (x @ y)); pal = unit(np.cross(x, y) * (1 if s == 'L' else -1)); k = cg[:, 0] * sg > 0; A_, dg = vicini(z.T, len(z.P)); f_ = normali(z.P, z.T) @ pal
              for _ in range(7): f_ = .4 * f_ + .6 * (A_ @ f_) / dg
              lb[k] = (1 if sg > 0 else 3) + (f_[z.T].mean(1)[k] > .03)
        elif z.nome == 'calzoncino': lb = (cg[:, 2] < .03).astype(int)
        elif z.nome == 'pantaloncini': lb = (cg[:, 2] < np.where(cg[:, 1] > .98, -.01, .012)).astype(int) + 2 * (cg[:, 0] > 0)
        elif z.nome == 'testa': an = np.arctan2(-cg[:, 0], -(cg[:, 2] - .03))
        e = {}; 
        for k, t in enumerate(z.T):
            for a, b_ in ((0, 1), (1, 2), (2, 0)): e.setdefault((min(t[a], t[b_]), max(t[a], t[b_])), []).append(k)
        if z.nome in ('guanti', 'dita', 'muta', 'calzoncino', 'pantaloncini'):
            pr = [fs for fs in e.values() if len(fs) == 2]; pr = np.array(pr); import scipy.sparse.csgraph as cg_
            for _ in range(6):
                same = lb[pr[:, 0]] == lb[pr[:, 1]]; G_ = sp.coo_matrix((np.ones(same.sum()), (pr[same, 0], pr[same, 1])), (len(lb),) * 2); nc, comp = cg_.connected_components(G_, directed=False); sz = np.bincount(comp); pic = sz[comp] < 40; mv_ = 0
                for x_, y_ in pr[~same]:
                    if pic[x_] and not pic[y_]: lb[comp == comp[x_]] = lb[y_]; pic[comp == comp[x_]] = False; mv_ += 1
                    elif pic[y_] and not pic[x_]: lb[comp == comp[y_]] = lb[x_]; pic[comp == comp[y_]] = False; mv_ += 1
                if not mv_: break
        for (a, b_), fs in e.items():
            if len(fs) == 2 and (lb[fs[0]] != lb[fs[1]] or (z.nome == 'muta' and lb[fs[0]] > 0 and abs(an[fs[0]] - an[fs[1]]) > math.pi) or (z.nome == 'testa' and abs(an[fs[0]] - an[fs[1]]) < 2 and an[fs[0]] * an[fs[1]] < 0 and z.P[a, 2] < .045 and abs(z.P[a, 0]) < .004 and abs(z.P[b_, 0]) < .004)): seam.append((a + off, b_ + off))
        V.append(z.P); F += (z.T + off).tolist(); id_ += [i] * len(z.T); base.append(off); off += len(z.P)
    V = np.vstack(V); me = bpy.data.meshes.new('u'); me.from_pydata(V.tolist(), [], F); me.update(); o = bpy.data.objects.new('u', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True); S = {tuple(sorted(s)) for s in seam}
    for ed in me.edges: ed.use_seam = tuple(sorted(ed.vertices)) in S
    me.uv_layers.new(name='uv'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', margin=.001, iterations=40, no_flip=True); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 3, 2).astype(float); f = np.array(F); A3 = np.linalg.norm(np.cross(V[f[:, 1]] - V[f[:, 0]], V[f[:, 2]] - V[f[:, 0]]), axis=1).sum(); d1, d2 = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; A2 = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum(); u *= math.sqrt(A3 / A2); id_ = np.array(id_); bpy.data.objects.remove(o)
    pts = [[] for _ in Z]
    for i, z in enumerate(Z): # si raddoppiano i vertici sulle cuciture
        k = id_ == i; T = z.T; uu = u[k]; key = np.c_[T.ravel(), np.round(uu.reshape(-1, 2) * 2e4)]; _, ix, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); vo = T.ravel()[ix]; N = normali(z.P, T); z.N = (orlo_liscio(z, N) if z.nome == 'muta' else N)[vo]; z.P = z.P[vo]; z.W = z.W[vo]; z.at = {a: v[vo] for a, v in z.at.items()}; z.uv = uu.reshape(-1, 2)[ix]; z.T = inv.reshape(-1, 3); z.lab = getattr(z, 'lab', np.zeros(vo.max() + 1))[vo]
    return [(V[a], V[b_]) for a, b_ in S]
def impacchetta(Z, lato, margine, scale): # due fogli quadrati: ogni pezzo diventa un rettangolo o un'isola, Blender li incastra
    me = bpy.data.meshes.new('p'); V, F, own = [], [], []; off = 0; U = []; vista = {}
    for i, z in enumerate(Z):
        if hasattr(z, 'condivisa'):
            k = z.condivisa
            if k in vista: z.come = vista[k]; continue
            vista[k] = i; w, h = k; V += [[off * .001, 0, 0], [off * .001 + .1, 0, 0], [off * .001 + .1, .1, 0], [off * .001, .1, 0]]; F.append([off, off + 1, off + 2, off + 3]); U += [(np.array(q) * k).tolist() for q in ((0, 0), (1, 0), (1, 1), (0, 1))]; own += [(i, j) for j in range(4)]; off += 4; continue
        s = next((v for k, v in scale.items() if z.nome.startswith(k)), 1.); t = z.uv * s; V += np.c_[t + [i * 3., 0], np.zeros(len(t))].tolist(); F += (z.T + off).tolist(); U += t.tolist(); own += [(i, j) for j in range(len(t))]; off += len(t)
    me.from_pydata(V, [], F); me.update(); o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.objects.active = o; [q.select_set(False) for q in bpy.data.objects]; o.select_set(True); l = me.uv_layers.new(name='uv'); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); U = np.array(U, np.float32); l.data.foreach_set('uv', U[vi].ravel()); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=margine, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); W = np.zeros((len(U), 2)); W[vi] = u.reshape(-1, 2); own = np.array(own); bpy.data.objects.remove(o)
    for i, z in enumerate(Z):
        if hasattr(z, 'condivisa'):
            j = z.come if hasattr(z, 'come') else i; q = W[own[:, 0] == j]; z.rett = q; z.padrona = not hasattr(z, 'come'); f = z.uv; z.uvt = q[0] + (q[1] - q[0]) * f[:, :1] + (q[3] - q[0]) * f[:, 1:]
        else: z.uvt = W[own[:, 0] == i]
    a = sum(np.abs(np.cross(np.c_[z.uvt[z.T[:, 1]] - z.uvt[z.T[:, 0]], 0 * z.T[:, 0]], np.c_[z.uvt[z.T[:, 2]] - z.uvt[z.T[:, 0]], 0 * z.T[:, 0]])[:, 2]).sum() / 2 for z in Z if not hasattr(z, 'condivisa')); log('foglio', lato, 'pieno al', round(a * 100), '%')
def raster(uv, T, H): # quale triangolo sta sotto ogni punto del foglio, e dove
    p = uv[T] * H - .5; lo = np.floor(p.min(1)).astype(int).clip(0, H - 1); hi = np.ceil(p.max(1)).astype(int).clip(0, H - 1); w = hi - lo + 1; n = w[:, 0] * w[:, 1]; tid = np.repeat(np.arange(len(T)), n); st = np.repeat(np.r_[0, np.cumsum(n)[:-1]], n); k = np.arange(n.sum()) - st; x = lo[tid, 0] + k % w[tid, 0]; y = lo[tid, 1] + k // w[tid, 0]; a, b, c = p[tid, 0], p[tid, 1], p[tid, 2]; den = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0]); den = np.where(np.abs(den) < 1e-9, 1e-9, den); l1 = ((x - a[:, 0]) * (c[:, 1] - a[:, 1]) - (y - a[:, 1]) * (c[:, 0] - a[:, 0])) / den; l2 = ((b[:, 0] - a[:, 0]) * (y - a[:, 1]) - (b[:, 1] - a[:, 1]) * (x - a[:, 0])) / den; l0 = 1 - l1 - l2; e = -.02; m = (l0 >= e) & (l1 >= e) & (l2 >= e); return tid[m], x[m], y[m], np.c_[l0, l1, l2][m]
def cuoci(Z, c, b, bt, M, oc, cuc, H, A, ao_raggi=48):
    '''dipinge un foglio: per ogni punto trova dove sta sul corpo, chiama il disegno del pezzo, poi rilievo e ombre'''
    Pi = np.zeros((H, H, 3)); hi = np.zeros((H, H)); Ni = np.zeros((H, H, 3)); own = np.full((H, H), -1, np.int16); C = np.zeros((H, H, 3), np.float32); R = np.full((H, H), .7, np.float32); Mt = np.zeros((H, H), np.float32); Gm = np.zeros((H, H), np.float32); Am = np.zeros((H, H), np.float32); Tg = np.zeros((H, H, 3), np.float32); Bt = np.zeros((H, H, 3), np.float32); piatto = np.zeros((H, H), bool); morbido = np.zeros((H, H), bool)
    VI_ = VI.Viso(c) if A == 'T' else None
    if VI_: VI_.oc = oc
    fondo = lambda a: np.interp(a, [53, 60, 68, 75, 86, 104, 118, 135, 155, 180], [.010, -.004, -.034, -.004, .018, .012, -.040, -.064, -.084, -.090])
    S = c.liscia(c.V, c.body * 1., 3, .4); k, d = TE.campo_pieghe(c, S, c.tri); rng = np.random.default_rng(6); ix = np.where(c.body & (c.wp('head', 'neck') < .5) & (c.wp('handL', 'handR') < .4))[0]; tr = c.tri[np.isin(c.tri, ix).all(1)]; tt = tr[rng.integers(0, len(tr), 26000)]; w = rng.dirichlet([1, 1, 1], len(tt)); f = lambda a: (a[tt] * w.reshape(w.shape + (1,) * (a.ndim - 1))).sum(1); d0 = d[tt[:, 0]]; NS = normali(S, c.tri); G = TE.Grinze(f(S), unit(f(NS)), f(k), d0, rng)
    for i, z in enumerate(Z):
        if z.atlante != A or (hasattr(z, 'condivisa') and not z.padrona): continue
        if hasattr(z, 'condivisa'):
            q0 = z.rett; uvq = np.array([[0, 0], [1, 0], [1, 1], [0, 1.]]); T = np.array([[0, 1, 2], [0, 2, 3]]); t, x, y, l = raster(q0, T, H); uv = (uvq[T[t]] * l[:, :, None]).sum(1); w_, h_ = z.condivisa; q = DI.Q(stile=c.stile, u=uv[:, 0], v=uv[:, 1], P=np.c_[uv * [w_, h_], 0 * uv[:, 0]], s=(uv[:, 0] - .5) * w_, t=uv[:, 1] * h_); o = DI.capello(q) if z.nome == 'capelli' else DI.foglio(q, (.012, .012, .014), .9) if z.nome == 'tappo' else DI.foglio(q, c.stile.get('ciglia', (.016, .009, .006)), .55); 
            for im, v in ((C, o['c']), (R, o['r'])): im[y, x] = v
            own[y, x] = i; Pi[y, x] = q.P; hi[y, x] = o['h']; Ni[y, x] = [0, 0, 1]; ex, ey = q0[1] - q0[0], q0[3] - q0[0]; g = np.array([[ex[0] / w_, ey[0] / h_], [ex[1] / w_, ey[1] / h_]]); Tg[y, x] = [g[0, 0], g[0, 1], 0]; Bt[y, x] = [g[1, 0], g[1, 1], 0]; piatto[y, x] = True; continue
        t, x, y, l = raster(z.uvt, z.T, H); f = lambda a: (a[z.T[t]] * l.reshape(l.shape + (1,) * (a.ndim - 1))).sum(1); P = f(z.P); N = unit(f(z.N)); p0, p1, p2 = (z.P[z.T[t, j]] for j in range(3)); a0, a1, a2 = (z.uvt[z.T[t, j]] for j in range(3)); E1, E2 = p1 - p0, p2 - p0; du1, du2 = a1 - a0, a2 - a0; det = du1[:, 0] * du2[:, 1] - du1[:, 1] * du2[:, 0]; det = np.where(np.abs(det) < 1e-14, 1e-14, det); Pu = (E1 * du2[:, 1:] - E2 * du1[:, 1:]) / det[:, None]; Pv = (E2 * du1[:, :1] - E1 * du2[:, :1]) / det[:, None]; Gn = unit(np.cross(E1, E2)); c1 = np.cross(Pv, Gn); c2 = np.cross(Gn, Pu); dd = (Pu * c1).sum(1); dd = np.where(np.abs(dd) < 1e-12, 1e-12, dd); Tg[y, x] = c1 / dd[:, None]; Bt[y, x] = c2 / dd[:, None]
        q = DI.Q(stile=c.stile, P=P, N=N, W=f(z.W) if z.nome in ('muta', 'testa') else None, at={k_: f(v) for k_, v in z.at.items()})
        if z.toppa is not None:
            T_ = z.toppa; uv = np.clip(f(z.uvp), 0, 1); q.u, q.v = uv.T; q.w, q.h = T_.w, T_.h; q.s = (q.u - .5) * T_.w; q.t = q.v * T_.h; P = T_.sup(q.u, q.v); q.P = P; n = z.nome; q.e = np.minimum(np.minimum(q.u, 1 - q.u) * T_.w, np.minimum(q.v, 1 - q.v) * T_.h)
            for a_ in ('solchi', 'quota', 'doghe'):
                if hasattr(T_, a_): setattr(q, a_, getattr(T_, a_))
            if n == 'fascia': F_ = np.abs(lerp(40, 320, q.v) - 180); q.alt = lerp(1.238, 1.166, ss(35, 120, F_)) - lerp(.952, 1.052, ss(20, 135, F_)); q.x = (q.u - .5) * q.alt; q.w2 = T_.h; q.e = np.minimum(np.minimum(q.u, 1 - q.u) * q.alt, np.minimum(q.v, 1 - q.v) * T_.h)
            if n.startswith('bretella'): q.e = np.minimum(q.u, 1 - q.u) * T_.w
            o = T_.dip(q)
        else: o = {'muta': lambda: TE.dis_muta(q, c, G, cuc), 'calzoncino': lambda: TE.dis_calzoncino(q, c, G), 'pantaloncini': lambda: TE.dis_pantaloncini(q, c, G), 'guanti': lambda: TE.dis_guanti(q, c), 'testa': lambda: VI.dis_pelle(q, VI_, fondo, bt[3]), 'dita': lambda: VI.dis_pelle(q, VI_, fondo, bt[3], True)}[z.nome]()
        for im, v in ((C, o['c']), (R, o['r']), (Mt, o['m']), (Gm, o['g']), (Am, o['a']), (hi, o['h'])): im[y, x] = v
        Pi[y, x] = P; Ni[y, x] = N; own[y, x] = i; morbido[y, x] = z.toppa is None
    log(A, 'dipinto'); Qi = Pi + Ni * hi[:, :, None]
    def deriva(ax, Qi=Qi): # differenze solo fra punti dello stesso pezzo e vicini davvero
        a = np.roll(Qi, -1, ax) - Qi; ok = (np.roll(own, -1, ax) == own) & (own >= 0); L_ = np.linalg.norm(np.roll(Pi, -1, ax) - Pi, axis=2); med = np.median(L_[ok]); ok &= L_ < med * 6; b_ = np.roll(a, 1, ax); okb = np.roll(ok, 1, ax); s = (a * ok[:, :, None] + b_ * okb[:, :, None]); return s / np.maximum(ok.astype(float) + okb, 1)[:, :, None]
    dx, dy = deriva(1), deriva(0); n = np.cross(dx, dy); sg = np.sign((n * Ni).sum(2)); sg[sg == 0] = 1; n = n * sg[:, :, None]; L_ = np.linalg.norm(n, axis=2); n = np.where((L_ > 1e-14)[:, :, None], n / np.maximum(L_, 1e-20)[:, :, None], Ni); lim = (n * Ni).sum(2) < .25; n[lim] = unit(n[lim] * .5 + Ni[lim]); Px, Py = deriva(1, Pi), deriva(0, Pi); H3 = np.repeat(hi[:, :, None], 3, 2); hx, hy = deriva(1, H3)[:, :, :1], deriva(0, H3)[:, :, :1]; a_, b_ = np.cross(Py, Ni), np.cross(Ni, Px); de = (Px * a_).sum(2, keepdims=True); gr = (hx * a_ + hy * b_) / np.where(np.abs(de) < 1e-16, 1e-16, de); gl = np.linalg.norm(gr, axis=2, keepdims=True); gr *= np.minimum(1, 1.6 / np.maximum(gl, 1e-9)); ns = unit(Ni - gr); n[morbido] = ns[morbido]; log(A, 'rilievo')
    # ombra d'ambiente: raggi dal punto vero verso fuori, su tutto il velista
    PV, PT, off = [], [], 0
    for z in Z: PV.append(z.P); PT.append(z.T + off); off += len(z.P)
    m = trimesh.Trimesh(np.vstack(PV), np.vstack(PT), process=False); ao = np.ones((H, H), np.float32); ys, xs = np.where((own >= 0) & ~piatto); p2 = (ys % 2 == 0) & (xs % 2 == 0); ys, xs = ys[p2], xs[p2]; O = Pi[ys, xs] + n[ys, xs] * .0022; Nn = unit(n[ys, xs] * .6 + Ni[ys, xs]); up = np.where(np.abs(Nn[:, 1:2]) < .9, [[0, 1., 0]], [[1., 0, 0]]); t1 = unit(np.cross(Nn, up)); t2 = np.cross(Nn, t1); acc = np.zeros(len(O)); far = .55; rng = np.random.default_rng(2)
    from trimesh.ray.ray_pyembree import RayMeshIntersector; rt = RayMeshIntersector(m)
    for k_ in range(ao_raggi):
        r = math.sqrt((k_ + .5) / ao_raggi); ph = 2.399963 * k_ + rng.random(len(O)) * 6.283; dr = t1 * (r * np.cos(ph))[:, None] + t2 * (r * np.sin(ph))[:, None] + Nn * math.sqrt(1 - r * r); loc, ir, _ = rt.intersects_location(O, dr, multiple_hits=False); ds = np.linalg.norm(loc - O[ir], axis=1); np.add.at(acc, ir, np.clip(1 - ds / far, 0, 1) ** .6)
    lo = np.zeros((H // 2, H // 2), np.float32); mk = np.zeros((H // 2, H // 2), np.float32); lo[ys // 2, xs // 2] = 1 - acc / ao_raggi; mk[ys // 2, xs // 2] = 1; num = cv2.GaussianBlur(lo, (0, 0), 1.0); den = cv2.GaussianBlur(mk, (0, 0), 1.0); g = np.where(den > .02, num / np.maximum(den, 1e-6), 1); ao = cv2.resize(g.astype(np.float32), (H, H), interpolation=cv2.INTER_LINEAR); hs = cv2.GaussianBlur(hi.astype(np.float32), (0, 0), 3.0) - cv2.GaussianBlur(hi.astype(np.float32), (0, 0), .8); ao = np.clip(ao * (1 - np.clip(hs * 300, 0, .22)), 0, 1); ao[piatto] = 1; oc_ = np.isin(own, [i for i, z in enumerate(Z) if z.nome.startswith('occhio')]); ao[oc_] = .45 + .55 * ao[oc_]; ao = macchie(ao, own)[0] if A == 'C' else ao; log(A, 'ombre')
    # rilievo nel sistema che three.js ricostruisce dalle derivate
    T, B = Tg.astype(float), Bt.astype(float); s = 1 / np.maximum(np.maximum(np.linalg.norm(T, axis=2), np.linalg.norm(B, axis=2)), 1e-12); T *= s[:, :, None]; B *= s[:, :, None]; M3 = np.stack([T, B, Ni], 3); det = np.linalg.det(M3); ok = np.abs(det) > .02; tn = np.zeros_like(n); tn[:, :, 2] = 1; tn[ok] = np.linalg.solve(M3[ok], n[ok][:, :, None])[:, :, 0]; tn[tn[:, :, 2] < .12, 2] = .12; tn = unit(tn)
    vuoto = own < 0; ind = distance_transform_edt(vuoto, return_distances=False, return_indices=True); riempi = lambda a: a[ind[0], ind[1]]; return dict(c=riempi(C), n=riempi(tn), r=riempi(R), m=riempi(Mt), g=riempi(Gm), a=riempi(Am), ao=riempi(ao), own=own, z=vuoto)
srgb = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, 1) ** (1 / 2.4) - .055)
def salva(o, base, qual=(84, 88, 84)): # c: colore; n: rilievo xy + ombra; m: ruvidita', tinta giubbino, tinta accento (il metallo sta dove la tinta giubbino e' a meta' e l'accento e' pieno: vedi il gioco)
    im = lambda f, a, q: cv2.imwrite(f, (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)[:, :, ::-1], [cv2.IMWRITE_WEBP_QUALITY, q] if f.endswith('webp') else []); im(base + '_c.webp', srgb(o['c']), qual[0]); im(base + '_n.webp', np.dstack([o['n'][:, :, 0] * .5 + .5, o['n'][:, :, 1] * .5 + .5, o['ao']]), qual[1]); im(base + '_m.webp', np.dstack([o['r'], np.clip(o['g'] * .5 + o['m'], 0, 1), o['a']]), qual[2]); return [os.path.getsize(base + e) // 1024 for e in ('_c.webp', '_n.webp', '_m.webp')]
if __name__ == '__main__':
    f, dest, HT, HC, raggi = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]); os.makedirs(dest, exist_ok=True); c, b, bt, Z, M, oc = parti(f); log('pezzi', len(Z), 'triangoli', sum(len(z.T) for z in Z)); org = [z for z in Z if z.nome in ('testa', 'dita', 'muta', 'guanti', 'calzoncino', 'pantaloncini')]
    for z in Z:
        if z.nome == 'testa': kd = cKDTree(c.V[c.body]); ib = np.where(c.body)[0]; uvv = np.zeros((len(c.V), 2)); isq = c.quv.mean(1)[:, 0] > .64; uvv[c.quad[isq].ravel()] = c.quv[isq].reshape(-1, 2); _, j = kd.query(z.P); z.at['uv0'] = uvv[ib[j]]
        if z.nome == 'dita': kd = cKDTree(c.V[c.body]); ib = np.where(c.body)[0]; _, j = kd.query(z.P); z.at['dita'] = M['dita'][ib[j]]
    sm = apri(org, c); pt = np.vstack([a + (b_ - a) * f_ for a, b_ in sm for f_ in (0, .25, .5, .75)]); ln = np.concatenate([[(a + (b_ - a) * f_) @ [1.3, 1.7, 1.1] for f_ in (0, .25, .5, .75)] for a, b_ in sm]); cuc = (cKDTree(pt), ln)
    for z in Z:
        if not hasattr(z, 'N'): z.N = normali(z.P, z.T)
        if z.toppa is not None and z.toppa.chiusa: # normali continue dove la griglia si richiude
            m_ = len(z.toppa.us); k_ = np.arange(len(z.P)); a, b_ = k_[k_ % m_ == 0], k_[k_ % m_ == m_ - 1]; s_ = unit(z.N[a] + z.N[b_]); z.N[a] = z.N[b_] = s_
    for A, L, m in (('T', HT, .006), ('C', HC, .0028)): impacchetta([z for z in Z if z.atlante == A], L, m, dict(testa=1.0, dita=.95, occhio=1.7, davanti=1.12, schiena=1.12, muta=.96))
    for A, L in (('T', HT), ('C', HC)): o = cuoci(Z, c, b, bt, M, oc, cuc, L, A, raggi); print(A, 'KB', salva(o, f'{dest}/{A}'))
    import pickle; pickle.dump(dict(Z=[dict(nome=z.nome, P=z.P, N=z.N, T=z.T, W=z.W, uv=z.uvt, atlante=z.atlante, tinta=getattr(z, 'tinta', None)) for z in Z], seg=c.seg, anello=ANELLO(b) if b.trap else c.seg['hips'][0] + [0, .106, .143], oc=oc, collo=c.seg['neck'][0], k=c.k, stile=c.stile), open(f'{dest}/velista.pkl', 'wb')); log('fatto')
