# Dai movimenti catturati alla posa del gioco. Legge un file BVH dell'archivio della Carnegie Mellon (mocap.cs.cmu.edu) e lo riduce a quello che serve qui:
# bacino, torace, sguardo, ginocchia, piedi e mani, in metri del nostro velista. I file non stanno nel repository: README di questa cartella.
import numpy as np, os
GAMBA = .893  # anca-caviglia del nostro velista
DOVE = os.environ.get('BVH', os.path.expanduser('~/lab/mocap/bvh'))

def leggi(f):
    L = open(f).read().split('\n'); J = []; st = []; i = 0; canali = 0; cur = 0
    while not L[i].strip().startswith('MOTION'):
        t = L[i].split()
        if t:
            if t[0] in ('ROOT', 'JOINT'): J.append(dict(n=t[1], p=st[-1] if st else -1, o=None, c=[], i=0)); cur = len(J) - 1
            elif t[0] == 'End': J.append(dict(n=J[st[-1]]['n'] + '_fine', p=st[-1], o=None, c=[], i=0)); cur = len(J) - 1
            elif t[0] == '{': st.append(cur)
            elif t[0] == '}': st.pop()
            elif t[0] == 'OFFSET': J[cur]['o'] = np.array([float(x) for x in t[1:4]])
            elif t[0] == 'CHANNELS': J[cur]['c'] = t[2:]; J[cur]['i'] = canali; canali += int(t[1])
        i += 1
    n = int(L[i + 1].split()[1]); dt = float(L[i + 2].split()[2]); return J, np.array([[float(x) for x in r.split()] for r in L[i + 3:i + 3 + n] if r.strip()]), dt

def rot(ax, a):
    a = np.radians(a); c, s = np.cos(a), np.sin(a); z = np.zeros_like(c); u = np.ones_like(c)
    return np.moveaxis(np.array({'X': [[u, z, z], [z, c, -s], [z, s, c]], 'Y': [[c, z, s], [z, u, z], [-s, z, c]], 'Z': [[c, -s, z], [s, c, z], [z, z, u]]}[ax]), (0, 1), (-2, -1))

# Le persone catturate guardano verso Z, con la sinistra verso X. Qui ogni istante e' visto da chi guarda dove guarda il bacino: resta solo come sono messe le parti fra loro e quanto sono inclinate
def corpo(nome):
    J, M, dt = leggi(f'{DOVE}/{nome}.bvh'); M = M[1:]; n = len(M); q = {j['n']: k for k, j in enumerate(J)}; P = np.zeros((n, len(J), 3)); G = np.zeros((n, len(J), 3, 3))
    for k, j in enumerate(J):
        R = np.broadcast_to(np.eye(3), (n, 3, 3)); T = np.broadcast_to(j['o'], (n, 3)).copy()
        for e, c in enumerate(j['c']):
            v = M[:, j['i'] + e]
            if c.endswith('position'): T[:, 'XYZ'.index(c[0])] = v
            else: R = R @ rot(c[0], v)
        if j['p'] < 0: P[:, k] = T; G[:, k] = R
        else: P[:, k] = P[:, j['p']] + np.einsum('nij,nj->ni', G[:, j['p']], T); G[:, k] = G[:, j['p']] @ R
    seg = lambda a, b: np.linalg.norm(P[:, q[a]] - P[:, q[b]], axis=1).mean(); P *= GAMBA / np.mean([seg(s + 'UpLeg', s + 'Leg') + seg(s + 'Leg', s + 'Foot') for s in ('Left', 'Right')])
    hip = (P[:, q['LeftUpLeg']] + P[:, q['RightUpLeg']]) / 2; f = G[:, q['Hips']][:, :, 2].copy(); f[:, 1] = 0; f /= np.linalg.norm(f, axis=1)[:, None]; psi = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); Y = rot('Y', -np.degrees(psi))
    loc = lambda v: np.einsum('nij,nj->ni', Y, v); terra = np.percentile(np.minimum(P[:, q['LeftFoot'], 1], P[:, q['RightFoot'], 1]), 5)
    D = dict(t=np.arange(n) * dt, psi=psi, h=hip[:, 1] - terra + .075, hip=hip, B=Y @ G[:, q['Hips']], T=Y @ G[:, q['Spine1']], look=loc(G[:, q['Head']][:, :, 2]), terra=terra)
    pet = (P[:, q['LeftArm']] + P[:, q['RightArm']]) / 2; Ti = np.transpose(G[:, q['Spine1']], (0, 2, 1))
    for s, L in (('L', 'Left'), ('R', 'Right')):
        D['f' + s] = P[:, q[L + 'Foot']]; t = P[:, q[L + 'ToeBase']] - P[:, q[L + 'Foot']]; D['punta' + s] = np.degrees(np.arcsin(t[:, 1] / np.linalg.norm(t, axis=1)))
        k = P[:, q[L + 'Leg']] - (P[:, q[L + 'UpLeg']] + P[:, q[L + 'Foot']]) / 2; D['k' + s] = loc(k / np.maximum(np.linalg.norm(k, axis=1), .02)[:, None]); D['h' + s] = np.einsum('nij,nj->ni', Ti, P[:, q[L + 'Hand']] - pet); D['e' + s] = np.einsum('nij,nj->ni', Ti, P[:, q[L + 'ForeArm']] - (P[:, q[L + 'Arm']] + P[:, q[L + 'Hand']]) / 2)
    return D
