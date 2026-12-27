# Compone i movimenti del gioco a partire da quelli catturati e scrive js/mosse_dati.js.
# Dal catturato vengono il modo di muoversi (inclinazioni di bacino e torace, dondolio a ogni passo, forma del passo, braccia libere); dalle schede (docs/manovre/schede.md) ordine dei gesti, tempi, verso dove si guarda e quote.
# python3 componi.py [cartella delle prove in immagini]     variabile BVH: dove sono i file catturati
import numpy as np, json, os, sys
from cattura import corpo, rot
RAD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); FONDO = .119; Y = np.array([0, 1., 0])
ez = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1)); norma = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)

def curva(K, x):  # passa per i punti senza tornare indietro fra l'uno e l'altro (Fritsch e Carlson)
    T = np.array([k[0] for k in K], float); P = np.array([k[1] for k in K], float); h = np.diff(T); d = np.diff(P) / h; m = np.zeros(len(T))
    for i in range(1, len(T) - 1):
        if d[i - 1] * d[i] > 0: a = 2 * h[i] + h[i - 1]; b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    x = np.clip(x, T[0], T[-1]); i = np.clip(np.searchsorted(T, x, 'right') - 1, 0, len(h) - 1); u = (x - T[i]) / h[i]; return (2*u**3 - 3*u**2 + 1) * P[i] + (u**3 - 2*u**2 + u) * h[i] * m[i] + (3*u**2 - 2*u**3) * P[i + 1] + (u**3 - u**2) * h[i] * m[i + 1]
def quat(R):
    n = len(R); q = np.zeros((n, 4))
    for i in range(n):
        m = R[i]; t = np.trace(m)
        if t > 0: s = np.sqrt(t + 1) * 2; q[i] = [.25 * s, (m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s]
        else:
            k = int(np.argmax(np.diag(m))); a, b = (k + 1) % 3, (k + 2) % 3; s = np.sqrt(1 + m[k, k] - m[a, a] - m[b, b]) * 2; q[i, 0] = (m[b, a] - m[a, b]) / s; q[i, 1 + k] = .25 * s; q[i, 1 + a] = (m[a, k] + m[k, a]) / s; q[i, 1 + b] = (m[b, k] + m[k, b]) / s
        if i and q[i] @ q[i - 1] < 0: q[i] *= -1
    return q
def mat(q):
    q = norma(q); w, x, y, z = q.T; return np.stack([np.stack([1 - 2*(y*y + z*z), 2*(x*y - z*w), 2*(x*z + y*w)], -1), np.stack([2*(x*y + z*w), 1 - 2*(x*x + z*z), 2*(y*z - x*w)], -1), np.stack([2*(x*z - y*w), 2*(y*z + x*w), 1 - 2*(x*x + y*y)], -1)], -2)
def fra(A, B, k):  # rotazioni a meta' strada, istante per istante
    a, b = quat(A), quat(B); s = np.sign((a * b).sum(1)); s[s == 0] = 1; return mat(a * (1 - k)[:, None] + b * (s * k)[:, None])
giu = lambda g: rot('X', np.asarray(g, float))  # inclinare in avanti, visto da chi si inclina

class Pezzo:  # un tratto di movimento catturato, steso sui tempi del gioco: tempi = [(secondi nel file, secondi nel gioco), ...]. specchio: destra e sinistra scambiate
    def __init__(s, nome, tempi, specchio=False):
        s.D = D = corpo(nome); s.a = np.array([x[1] for x in tempi], float); s.b = np.array([x[0] for x in tempi], float); s.sp = specchio
    def legge(s, t):
        T = np.interp(t, s.a, s.b); D = s.D; f = lambda v: np.stack([np.interp(T, D['t'], v.reshape(len(v), -1)[:, i]) for i in range(v.reshape(len(v), -1).shape[1])], 1); i = np.clip(np.searchsorted(D['t'], T), 1, len(D['t']) - 1); O = {}
        for k in ('B', 'T'): O[k] = mat(quat(D[k][i]))
        for k in ('look', 'kL', 'kR', 'hL', 'hR', 'eL', 'eR'): O[k] = f(D[k])
        O['h'] = np.interp(T, D['t'], D['h']); O['psi'] = np.interp(T, D['t'], D['psi'])
        if s.sp:
            M = np.diag([-1., 1, 1]); O['B'] = M @ O['B'] @ M; O['T'] = M @ O['T'] @ M; O['psi'] = -O['psi']
            for k in ('k', 'h', 'e'): L, R = O[k + 'L'], O[k + 'R']; O[k + 'L'], O[k + 'R'] = R * [-1, 1, 1], L * [-1, 1, 1]
            O['look'] = O['look'] * [-1, 1, 1]
        return O
def sfuma(A, B, k):  # da A a B, k 0..1 istante per istante
    O = {}
    for q in A: O[q] = fra(A[q], B[q], k) if q in 'BT' else A[q] * (1 - (k if A[q].ndim == 1 else k[:, None])) + B[q] * (k if A[q].ndim == 1 else k[:, None])
    return O

# --- il nostro velista, quanto basta per sapere dove sta il suo peso
class Velista:
    def __init__(s, chi):
        d = json.load(open(f'{RAD}/data/{chi}.json')); s.b = {k: np.array(v) * .945 for k, v in d['bones'].items()}; b = s.b; s.hc = (b['thighL'][0] + b['thighR'][0]) / 2; l = lambda n: np.linalg.norm(b[n][0] - b[n][1]); s.th, s.sh, s.ank = l('thighL'), l('shinL'), b['footL'][0][1]
    def ginocchio(s, a, t, polo):
        u = t - a; d = np.linalg.norm(u, axis=1); d = np.minimum(d, (s.th + s.sh) * .9985); u = norma(u); x = (s.th**2 - s.sh**2 + d*d) / (2*d); h = np.sqrt(np.maximum(0, s.th**2 - x*x)); p = norma(polo - (polo * u).sum(1)[:, None] * u); return a + u * x[:, None] + p * h[:, None]
    # hip, basi di bacino e torace, piedi: torna testa, spalle e baricentro
    def peso(s, hip, Rh, Rc, fL, fR, kL, kR):
        b = s.b; ap = lambda R, v: np.einsum('nij,j->ni', R, v); m = lambda n, k: b[n][0] * (1 - k) + b[n][1] * k; n = len(hip); Rs = fra(Rh, Rc, np.full(n, .52)); sp = hip + ap(Rh, b['spine'][0] - s.hc); ch = sp + ap(Rs, b['chest'][0] - b['spine'][0]); C = lambda v: ch + ap(Rc, v - b['chest'][0]); nk = C(b['neck'][0]); testa = nk + ap(Rc, b['head'][0] - b['neck'][0]) + ap(Rc, np.array([0, .10, .04])); O = dict(collo=nk, testa=testa, spL=C(b['uarmL'][0]), spR=C(b['uarmR'][0]))
        c = .081 * testa + .497 * (hip * .5 + nk * .5) + .10 * (C(np.array([0, b['uarmL'][0][1] - .24, .14]))); 
        for q, f, k in (('L', fL, kL), ('R', fR, kR)): a = hip + ap(Rh, b['thigh' + q][0] - s.hc); g = s.ginocchio(a, f, k); c = c + .10 * (a * .567 + g * .433) + .0465 * (g * .567 + f * .433) + .0145 * f; O['anca' + q] = a; O['gin' + q] = g
        O['c'] = c / (.081 + .497 + .10 + 2 * (.10 + .0465 + .0145)); return O

# --- passo: quanta strada, quanto alza la caviglia, quanto abbassa la punta (gradi in piu' di quando e' piatto). u 0..1 mentre il piede e' in aria
def passo(nome, chi, a, b, specchio=False):
    D = corpo(nome); q = ({'L': 'R', 'R': 'L'}[chi] if specchio else chi); u = np.linspace(-.35, 1.25, 33); T = a + u * (b - a); p = np.stack([np.interp(T, D['t'], D['f' + q][:, i]) for i in range(3)], 1); A = p[np.argmin(abs(u + .1))]; B = p[np.argmin(abs(u - 1.1))]; d = (B - A) * [1, 0, 1]; L = np.linalg.norm(d); d /= L; pu = np.interp(T, D['t'], D['punta' + q]); w = ez((u + .3) / .5) * ez((1.25 - u) / .3)
    r = pu[0] * (1 - ez(u)) + pu[-1] * ez(u); s = ((p - A) @ d) / L; h = p[:, 1] - np.interp(u, [-.35, 1.25], [p[0, 1], p[-1, 1]]); return dict(u=u, s=np.clip(s, 0, 1.02), h=np.maximum(0, h) * w, punta=(pu - r) * w)

# --- un attraversamento, da dritta (z>0) a sinistra
def attraversa(chi, M):
    v = Velista(chi); fps = 120; t = np.arange(M['t'][0], M['t'][1] + 1e-9, 1 / fps); y = curva(M['peso'], t); X = M['pezzi']; O = X[0][0].legge(t)
    for p, (a, b) in X[1:]: O = sfuma(O, p.legge(t), ez((t - a) / (b - a)))
    # dondolio della rotazione a ogni passo: quello catturato, tolto l'andamento
    psi = curva(M['gira'], t); g = M['pezzi'][M.get('ritmo', 1)][0].legge(t)['psi']; l = np.convolve(np.pad(g, 60, 'edge'), np.ones(121) / 121, 'valid'); osc = np.degrees(g - l); w = ez((t - M['mezzo'][0]) / .2) * ez((M['mezzo'][1] - t) / .2); psi = psi + osc * w * M.get('kosc', .6)
    base = np.einsum('n,ij->nij', np.ones(len(t)), np.eye(3)); f = np.stack([np.cos(np.radians(psi)), 0 * psi, -np.sin(np.radians(psi))], 1); sn = np.cross(Y, f); F = np.stack([sn, np.broadcast_to(Y, f.shape), f], -1)
    Rh = F @ giu(curva(M['bacino'], t)) @ O['B']; Rc = F @ rot('Y', curva(M.get('busto_gira', [(0, 0), (1, 0)]), t)) @ giu(curva(M['torace'], t)) @ O['T']
    hh = O['h'] - np.convolve(np.pad(O['h'], 60, 'edge'), np.ones(121) / 121, 'valid'); H = FONDO + curva(M['alto'], t) + hh * w * .5
    loc = lambda k: np.einsum('nij,nj->ni', F, O[k]); kL, kR = loc('kL'), loc('kR'); 
    for k, q in (('ginocchia', 1),):
        if k in M: a = curva(M[k], t)[:, None]; kL = norma(kL * (1 - a) + a * (f + Y * .35 + sn * .30)); kR = norma(kR * (1 - a) + a * (f + Y * .35 - sn * .30))
    # piedi: fermi dove poggiano, in aria come nel passo catturato
    pie = {}
    for q in 'LR':
        S = M['piedi'][q]; p = np.tile(np.array([S[0][2], S[0][3], 0.]), (len(t), 1)); on = np.ones(len(t), bool); z = np.zeros(len(t))
        for (a0, a, dx0, z0, *_), (b0, b, dx1, z1, *_) in zip(S[:-1], S[1:]):
            u = (t - a) / (b0 - a); P = b_passi[M['passi'][q]]; s = np.interp(u, P['u'], P['s']); s[u < -.3] = 0; s[u > 1.2] = 1; k = (u > -.3); p[k, 0] = dx0 + (dx1 - dx0) * s[k]; p[k, 1] = z0 + (z1 - z0) * s[k]; z = np.where((u > -.35) & (u < 1.25), np.interp(u, P['u'], P['h']), z); on &= ~((u > 0) & (u < 1))
        pie[q] = (np.stack([p[:, 0], FONDO + v.ank + z, p[:, 1]], 1), on)
    dx = curva(M['avanti'], t); hip = np.stack([dx, H, y], 1); r0 = None
    for _ in range(6):  # il bacino va dove serve perche' il peso del corpo sia dove lo mette la fisica
        W = v.peso(hip, Rh, Rc, pie['L'][0], pie['R'][0], kL, kR); e = y - W['c'][:, 2]; c0 = curva(M['scarto'], t); hip[:, 2] += (e + c0) * .8
    dz = hip[:, 2] - y; dz = np.convolve(np.pad(dz, 8, 'edge'), np.hanning(19)[1:-1] / np.hanning(19)[1:-1].sum(), 'valid')
    hip[:, 2] = y + dz; W = v.peso(hip, Rh, Rc, pie['L'][0], pie['R'][0], kL, kR); return dict(t=t, y=y, hip=hip, dz=dz, Rh=Rh, Rc=Rc, look=norma(loc('look')), kL=norma(kL), kR=norma(kR), pie=pie, W=W, O=O, psi=psi, v=v)

b_passi = {}
def impara_passi():
    b_passi.update(alto=passo('139_14', 'L', 5.80, 6.23), radente=passo('139_14', 'R', 5.47, 5.85), alto2=passo('139_14', 'L', 6.63, 6.98), radente2=passo('139_14', 'R', 7.07, 7.40))

# Tempi in secondi da quando il peso comincia a muoversi, a 13 nodi. peso: metri a dritta, dalla fisica. gira: gradi dalla prua verso sinistra. bacino, torace: gradi in avanti in piu' del catturato. alto: anche sopra il fondo. avanti: metri verso prua. piedi: da quando a quando poggia, dove (avanti, a dritta)
PRODIERE = dict(
    t=(-.1, 1.8), peso=[(-.1, .88), (.05, .88), (.1, .87), (.2, .81), (.3, .68), (.4, .51), (.5, .34), (.6, .17), (.7, 0), (.8, -.17), (.9, -.34), (1., -.51), (1.1, -.68), (1.2, -.78), (1.3, -.83), (1.4, -.86), (1.5, -.87), (1.8, -.88)],
    pezzi=[('13_04', [(7.77, .02), (8.27, .32), (8.6, .55)]), ('139_14', [(5.30, 0.), (5.47, .16), (5.825, .55), (6.23, 1.), (6.4, 1.2)], (.12, .34)), ('13_05', [(29.02, .85), (29.42, 1.12), (29.82, 1.55)], (.86, 1.10))], mezzo=(.15, 1.05),
    gira=[(0, 60), (.15, 56), (.35, 38), (.52, 22), (.7, 4), (.9, -22), (1.05, -42), (1.2, -55), (1.4, -60)], busto_gira=[(0, -26), (.3, -12), (.6, 0), (.9, 10), (1.3, 26)],
    bacino=[(0, 15), (.3, 18), (.6, 22), (.9, 18), (1.2, 8), (1.55, 15)], torace=[(0, -11), (.25, 6), (.45, 18), (.8, 18), (1.1, 0), (1.55, -10)], alto=[(0, .433), (.1, .438), (.25, .470), (.4, .485), (.7, .475), (.85, .475), (1., .460), (1.12, .443), (1.22, .435), (1.5, .433)],
    avanti=[(0, 0), (.3, -.06), (.6, -.14), (.9, -.10), (1.2, 0)], ginocchia=[(0, .8), (.25, .2), (.95, .2), (1.25, .8)],
    piedi=dict(L=[(-1, .60, -.165, .395, 80), (1.0, 9, .165, -.395, -70)], R=[(-1, .16, .165, .395, 70), (.52, 1.24, -.10, -.42, 6), (1.48, 9, -.165, -.395, -84)]), passi=dict(L='alto', R='radente'))
TIMONIERE = dict(
    t=(.2, 2.1), peso=[(.2, .90), (.34, .88), (.4, .80), (.5, .64), (.6, .48), (.7, .32), (.8, .16), (.9, 0), (1., -.16), (1.1, -.32), (1.2, -.46), (1.3, -.60), (1.4, -.74), (1.5, -.84), (1.6, -.88), (2.1, -.89)],
    pezzi=[('13_04', [(7.77, .28), (8.27, .58), (8.6, .80)]), ('139_14', [(6.45, .20), (6.63, .42), (6.98, .78), (7.07, .86), (7.40, 1.24), (7.6, 1.45)], (.38, .60)), ('13_05', [(29.02, 1.15), (29.42, 1.42), (29.82, 1.85)], (1.14, 1.38))], mezzo=(.4, 1.3),
    gira=[(.3, 60), (.42, 50), (.62, 24), (.8, 4), (1., -8), (1.2, -26), (1.4, -48), (1.6, -60)], busto_gira=[(.3, -26), (.6, -10), (.9, 0), (1.2, 10), (1.6, 26)],
    bacino=[(.3, 15), (.55, 18), (.9, 20), (1.15, 18), (1.45, 8), (1.85, 15)], torace=[(.3, -11), (.52, 4), (.75, 14), (1.1, 14), (1.4, 0), (1.85, -10)], alto=[(.3, .433), (.4, .438), (.55, .475), (.7, .50), (1., .50), (1.15, .495), (1.3, .47), (1.42, .445), (1.52, .435), (1.85, .433)],
    avanti=[(.3, 0), (.6, -.04), (.9, -.08), (1.2, -.05), (1.5, 0)], ginocchia=[(.3, .8), (.55, .2), (1.2, .2), (1.5, .8)],
    piedi=dict(L=[(-1, .42, -.165, .372, 80), (.78, 9, .165, -.372, -70)], R=[(-1, .86, .165, .372, 70), (1.24, 9, -.165, -.372, -84)]), passi=dict(L='alto2', R='radente2'))

def fai(chi, M):
    M = dict(M); M['pezzi'] = [(Pezzo(p[0], p[1]), p[2] if len(p) > 2 else None) for p in M['pezzi']]; v = Velista(chi)
    M['scarto'] = [(M['t'][0], 0), (M['t'][1], 0)]; q = attraversa(chi, dict(M, peso=M['peso'])); i0, i1 = 0, -1  # lo scarto fra peso e anche di chi sta seduto, all'inizio e alla fine
    A = v.peso(np.stack([0 * q['y'], q['hip'][:, 1], q['y']], 1), q['Rh'], q['Rc'], q['pie']['L'][0], q['pie']['R'][0], q['kL'], q['kR'])['c'][:, 2] - q['y']; a, b = M['mezzo']; M['scarto'] = [(M['t'][0], A[0]), (a, A[0]), (b, A[-1]), (M['t'][1], A[-1])]
    return attraversa(chi, M), M

N = 41; r3 = lambda a: [round(float(x), 3) for x in np.asarray(a).ravel()]
def scrivi(q, M):  # tutto in funzione di dove sta il peso: f = 0 seduto a dritta, 1 seduto a sinistra
    y = np.minimum.accumulate(q['y']); F = (.88 - y) / 1.76; f = np.linspace(0, 1, N); T = np.interp(f, F, q['t']); i = lambda v: np.stack([np.interp(T, q['t'], v[:, k]) for k in range(v.shape[1])], 1); j = lambda v: np.interp(T, q['t'], v); O = q['O']; ph = lambda t: round(float(np.interp(t, q['t'], F)), 3)
    P = []
    for n in 'LR':
        S = M['piedi'][n]
        for (a0, a, *_), (b0, b, x, z, g) in zip(S[:-1], S[1:]): P.append(dict(n=n, su=ph(a), giu=ph(b0), t=round(b0 - a, 2), x=x, z=z, g=g, p=M['passi'][n]))
    return dict(h=r3(j(q['hip'][:, 1] - FONDO)), dz=r3(j(q['dz'])), dx=r3(j(q['hip'][:, 0])), pu=r3(i(q['Rh'][:, :, 1])), pf=r3(i(q['Rh'][:, :, 2])), cu=r3(i(q['Rc'][:, :, 1])), cf=r3(i(q['Rc'][:, :, 2])), g=r3(i(q['look'])), kL=r3(i(q['kL'])), kR=r3(i(q['kR'])), hL=r3(i(O['hL'])), hR=r3(i(O['hR'])), eL=r3(i(norma(O['eL']))), eR=r3(i(norma(O['eR']))), da={n: M['piedi'][n][0][2:] for n in 'LR'}, passi=sorted(P, key=lambda p: p['su']))

if __name__ == '__main__':
    impara_passi(); D = {}
    for chi, M in (('prodiere', PRODIERE), ('timoniere', TIMONIERE)):
        q, M = fai(chi, M); D[chi] = scrivi(q, M); W = q['W']; print(chi, 'scarto', [round(x[1], 3) for x in M['scarto']], 'dz da', q['dz'].min().round(2), 'a', q['dz'].max().round(2))
        for k in range(0, len(q['t']), 12): print(f"  t {q['t'][k]:.2f} y {q['y'][k]:5.2f} anche x {q['hip'][k,0]:5.2f} y {q['hip'][k,1]:.2f} z {q['hip'][k,2]:5.2f} | testa x {W['testa'][k,0]:5.2f} y {W['testa'][k,1]:.2f} z {W['testa'][k,2]:5.2f} | gamba L {np.linalg.norm(W['ancaL'][k]-q['pie']['L'][0][k]):.2f} R {np.linalg.norm(W['ancaR'][k]-q['pie']['R'][0][k]):.2f} | busto {np.degrees(np.arccos(q['Rc'][k,1,1])):.0f} bacino {np.degrees(np.arccos(q['Rh'][k,1,1])):.0f} gira {q['psi'][k]:.0f}")
    U = np.linspace(0, 1, 21); P = {}
    for k, v in b_passi.items():  # solo la parte in aria, da fermo a fermo: strada 0..1, altezza 0..1 (alto: metri), punta in radianti
        g = lambda x: np.interp(U, v['u'], x); piu = lambda x: g(x) - (g(x)[0] * (1 - U) + g(x)[-1] * U); h = np.maximum(0, piu(v['h'])); w = g(v['s']); P[k] = dict(s=r3((w - w[0]) / (w[-1] - w[0])), h=r3(h / h.max()), alto=round(float(h.max()), 3), p=r3(np.radians(piu(v['punta']))))
    open(f'{RAD}/js/mosse_dati.js', 'w').write('// Fatto da tools/mosse/componi.py: non si modifica a mano.\n// I movimenti vengono da mocap.cs.cmu.edu (Carnegie Mellon University, fondi NSF EIA-0196217), adattati al 29er\nexport const N = %d, MOSSE = %s, PASSI = %s;\n' % (N, json.dumps(D, separators=(',', ':')), json.dumps(P, separators=(',', ':')))); print(os.path.getsize(f'{RAD}/js/mosse_dati.js') // 1024, 'KB', {k: v['alto'] for k, v in P.items()})
