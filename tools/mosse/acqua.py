# Movimenti catturati per quando la barca si corica: nuoto a stile e a rana, scendere da un muretto (al contrario: salirci), cadere all'indietro.
# Scrive js/acqua_dati.js. Uso: BVH=<cartella dei file .bvh> python3 acqua.py
import os, numpy as np
from cattura import leggi, rot, GAMBA, DOVE
RAD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); LATI = (('L', 'Left'), ('R', 'Right')); FPS = 60

# posizioni e direzioni nel mondo, in metri del nostro velista
def mondo(nome, t0, t1):
    J, M, dt = leggi(f'{DOVE}/{nome}.bvh'); M = M[1:]; n = len(M); q = {j['n']: k for k, j in enumerate(J)}; P = np.zeros((n, len(J), 3)); G = np.zeros((n, len(J), 3, 3))
    for k, j in enumerate(J):
        R = np.broadcast_to(np.eye(3), (n, 3, 3)); T = np.broadcast_to(j['o'], (n, 3)).copy()
        for e, c in enumerate(j['c']):
            v = M[:, j['i'] + e]
            if c.endswith('position'): T[:, 'XYZ'.index(c[0])] = v
            else: R = R @ rot(c[0], v)
        if j['p'] < 0: P[:, k] = T; G[:, k] = R
        else: P[:, k] = P[:, j['p']] + np.einsum('nij,nj->ni', G[:, j['p']], T); G[:, k] = G[:, j['p']] @ R
    seg = lambda a, b: np.linalg.norm(P[:, q[a]] - P[:, q[b]], axis=1).mean(); P *= GAMBA / np.mean([seg(L + 'UpLeg', L + 'Leg') + seg(L + 'Leg', L + 'Foot') for _, L in LATI]); ax = lambda b, k: G[:, q[b]][:, :, k]
    D = dict(hip=(P[:, q['LeftUpLeg']] + P[:, q['RightUpLeg']]) / 2, pu=ax('Hips', 1), pf=ax('Hips', 2), cu=ax('Spine1', 1), cf=ax('Spine1', 2), look=ax('Head', 2), petto=(P[:, q['LeftArm']] + P[:, q['RightArm']]) / 2)
    for s, L in LATI:
        for k, b in (('f', 'Foot'), ('g', 'Leg'), ('a', 'UpLeg'), ('h', 'Hand'), ('e', 'ForeArm'), ('s', 'Arm')): D[k + s] = P[:, q[L + b]]
        t = P[:, q[L + 'ToeBase']] - P[:, q[L + 'Foot']]; D['t' + s] = t / np.linalg.norm(t, axis=1)[:, None]
    t = np.arange(n) * dt; T = np.arange(t0, t1 + 1e-9, 1 / FPS); g = np.exp(-.5 * (np.arange(-4, 5) / 1.8) ** 2); g /= g.sum(); O = {}
    for k, v in D.items(): x = np.stack([np.interp(np.arange(t0 - .1, t1 + .1, 1 / FPS), t, v[:, i]) for i in range(3)], 1); x = np.stack([np.convolve(np.pad(x[:, i], 4, 'edge'), g, 'valid') for i in range(3)], 1); O[k] = np.stack([np.interp(T, np.arange(t0 - .1, t1 + .1, 1 / FPS), x[:, i]) for i in range(3)], 1)
    return O, T

PUNTI = {'hip', 'petto'} | {a + s for a in 'fgahes' for s in 'LR'}
def visto(D, F, E):  # avanti, alto, destra di chi guarda verso F, dal punto E
    F = np.array([F[0], 0, F[2]]); F /= np.linalg.norm(F); B = np.stack([F, [0, 1, 0], np.cross(F, [0, 1, 0])]); return {k: ((v - E) if k in PUNTI else v) @ B.T for k, v in D.items()}
uno = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1), 1e-6)[..., None]
r3 = lambda a: [round(float(x), 3) for x in np.asarray(a).ravel()]

# un gesto dall'inizio alla fine: N istanti. Piedi, ginocchia, mani e gomiti come li vuole il gioco: i gomiti e le ginocchia sono la direzione in cui piegano
def gesto(nome, t0, t1, tF, tE, N, specchio=False):
    D, T = mondo(nome, t0, t1); i = lambda t: int(round((t - t0) * FPS)); F = D['pf'][i(tF)]; E = (D['hL'][i(tE)] + D['hR'][i(tE)]) / 2; L = visto(D, F, E); k = np.linspace(0, len(T) - 1, N).round().astype(int); m = np.array([1, 1, -1]) if specchio else np.ones(3); o = {}
    for c in ('hip', 'pu', 'pf', 'cu', 'cf', 'look'): o[c] = L[c][k] * m
    for s in 'LR':
        z = {'L': 'R', 'R': 'L'}[s] if specchio else s
        for c in 'ft': o[c + s] = L[c + z][k] * m
        o['k' + s] = uno(L['g' + z] - (L['a' + z] + L['f' + z]) / 2)[k] * m; o['p' + s] = uno(L['e' + z] - (L['s' + z] + L['h' + z]) / 2)[k] * m; o['h' + s] = (L['h' + z] - L['petto'])[k] * m  # le mani si contano dalle spalle: le braccia nostre sono piu' corte
    return dict(n=N, **{c: r3(v) for c, v in o.items()})

# un ciclo medio: i giri si tagliano dove lo stesso arto fa la stessa cosa, si portano alla stessa durata e se ne fa la media
def giri(x, dmin):  # massimi di x lontani fra loro almeno dmin fotogrammi
    p = [i for i in range(1, len(x) - 1) if x[i] >= x[i - 1] and x[i] > x[i + 1]]; p.sort(key=lambda i: -x[i]); o = []
    for i in p:
        if all(abs(i - j) >= dmin for j in o): o.append(i)
    return sorted(o)
def media(V, tagli, N, sf=0.):  # V: (tempo, c). sf: di quanto e' avanti la fase (0..1)
    R = []
    for a, b in zip(tagli[:-1], tagli[1:]):
        u = a + (b - a) * (np.arange(N) / N + sf)
        if u[-1] < len(V) - 1: R.append(np.stack([np.interp(u, np.arange(len(V)), V[:, c]) for c in range(V.shape[1])], 1))
    return np.mean(R, 0), np.std(R, 0).max(), len(R)
def armoniche(V, n):  # si chiude da solo e senza tremolii
    f = np.fft.rfft(V, axis=0); f[n + 1:] = 0; return np.fft.irfft(f, len(V), axis=0)
def nuoto(nome, t0, t1, N, guida, dmin, stile):
    D, T = mondo(nome, t0, t1); F = (D['petto'] - D['hip']).mean(0); L = visto(D, F, np.zeros(3)); S = np.array([1, 1, -1]); C = {}; info = []
    for s in 'LR':
        m = S if s == 'L' else np.ones(3); C[s] = dict(h=(L['h' + s] - L['s' + s]) * m, e=(L['e' + s] - (L['s' + s] + L['h' + s]) / 2) * m, f=(L['f' + s] - L['a' + s]) * m, g=(L['g' + s] - (L['a' + s] + L['f' + s]) / 2) * m, t=L['t' + s] * m)  # la sinistra allo specchio: un arto solo per tutte e due
    o = {}
    if stile:
        for c in 'he':
            A = []
            for s in 'LR': x, d, n = media(C[s][c], giri(C[s]['h'][:, 0], dmin), N); A.append(x); info.append((c + s, round(float(d), 2), n))
            o[c] = armoniche(np.mean(A, 0), 6)
        for c in 'fgt':
            A = []
            for s in 'LR': x, d, n = media(C[s][c], giri(C[s]['f'][:, 1], 20), N); A.append(x); info.append((c + s, round(float(d), 2), n))
            o[c] = armoniche(np.mean(A, 0), 3)
        tg = giri(C['R']['h'][:, 0], dmin); g = lambda k: np.degrees(np.unwrap(np.arctan2(-L[k][:, 2], -L[k][:, 1])))[:, None]; b = lambda k: np.degrees(np.arcsin(L[k][:, 1]))[:, None]
        for c, x in (('rs', g('cf')), ('rb', g('pf')), ('is', b('cu')), ('ib', b('pu'))): x = armoniche(media(x, tg, N)[0], 3)[:, 0]; o[c] = x - x.mean() if c[0] == 'r' else x
        o['rs'] = (o['rs'] - np.roll(o['rs'], N // 2)) / 2; o['rb'] = (o['rb'] - np.roll(o['rb'], N // 2)) / 2  # rolla uguale da una parte e dall'altra
    else:
        x = (L['fL'] + L['fR'])[:, 0] / 2 - L['hip'][:, 0]; tg = giri(x, dmin)  # talloni piu' vicini al sedere: da qui parte il calcio
        for c in 'hefgt':
            A = []
            for s in 'LR': y, d, n = media(C[s][c], tg, N); A.append(y); info.append((c + s, round(float(d), 2), n))
            o[c] = armoniche(np.mean(A, 0), 6)
        for c, k in (('is', 'cu'), ('ib', 'pu')): o[c] = armoniche(media(np.degrees(np.arcsin(L[k][:, 1]))[:, None], tg, N)[0], 4)[:, 0]
        o['su'] = armoniche(media((L['petto'][:, 1] - L['petto'][:, 1].mean())[:, None], tg, N)[0], 4)[:, 0]
    o['e'] = uno(o['e']); o['g'] = uno(o['g']); o['t'] = uno(o['t']); print(nome, 'giri', info[:2], info[-1]); return dict(n=N, **{c: r3(v) for c, v in o.items()})

if __name__ == '__main__':
    D = dict(stile=nuoto('126_10', 2.4, 10.0, 32, 'h', 80, True), rana=nuoto('125_01', 9.6, 33.0, 32, 'f', 60, False), scende=gesto('81_14', 11.4, 15.8, 12.4, 12.6, 34), cade=gesto('90_18', .50, 1.10, .50, .50, 13))
    for k, v in D.items(): print(k, sum(len(x) for c, x in v.items() if c != 'n'), 'numeri')
    import json; s = 'export const ' + ', '.join(f'{k.upper()} = {json.dumps(v, separators=(",", ":"))}' for k, v in D.items()) + ';\n'
    open(f'{RAD}/js/acqua_dati.js', 'w').write("// Fatto da tools/mosse/acqua.py: non si modifica a mano.\n// I movimenti vengono da mocap.cs.cmu.edu (Carnegie Mellon University, fondi NSF EIA-0196217), in metri del nostro velista: avanti, alto, destra\n" + s); print(len(s) // 1024, 'KB')
