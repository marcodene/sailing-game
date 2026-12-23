# eseguito in coda a boat.py: normali, occlusione, texture di coperta, mappa delle quote, anteprima
import trimesh, cv2
from trimesh.ray.ray_pyembree import RayMeshIntersector
rng = np.random.default_rng(7)
def arrays(o):
    me = o.data; me.set_sharp_from_angle(angle=o['smooth'] * D); me.calc_loop_triangles(); n = len(me.loops)
    for p in me.polygons: p.use_smooth = True
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); vi = np.empty(n, int); me.loops.foreach_get('vertex_index', vi); cn = np.array([c.vector[:] for c in me.corner_normals]); tr = np.array([t.loops[:] for t in me.loop_triangles])
    uv = np.zeros((n, 2)); 
    if me.uv_layers: u = np.empty(n * 2); me.uv_layers[0].data.foreach_get('uv', u); uv = u.reshape(-1, 2)
    T = lambda a: np.c_[a[:, 0], a[:, 2], -a[:, 1]]; P = T(co)[vi]; N = T(cn); key = np.c_[np.round(P, 5), np.round(N, 2), np.round(uv, 4)]; _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); t = inv.ravel()[tr]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 2] != t[:, 0])]
    return P[i], N[i], uv[i], np.tile(np.array(o['col'][:]), (len(i), 1)), t
G_ = {}
for o in SC.collection.objects: G_.setdefault((o['part'], o['mat']), []).append(arrays(o))
def cat(L):
    P, N, U, C, T = [], [], [], [], []; k = 0
    for p, n, u, c, t in L: P.append(p); N.append(n); U.append(u); C.append(c); T.append(t + k); k += len(p)
    return [np.vstack(a) for a in (P, N, U, C, T)]
M = {k: cat(v) for k, v in G_.items()}
# verso delle facce dello scafo: fuori verso fuori, coperta verso l'alto
def orient(m, want):
    P, N, U, C, T = m; c = P[T].mean(1); n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); bad = (n * want(c)).sum(1) < 0; T[bad] = T[bad][:, ::-1]; print('facce girate', bad.sum(), 'di', len(T)); w = np.zeros_like(P); n2 = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); [np.add.at(w, T[:, k], n2) for k in range(3)]; f = (w * N).sum(1) < 0; N[f] *= -1
orient(M[('hull', 'gel')], lambda c: np.c_[np.where(c[:, 0] < -2.12, -3., 0), np.where((c[:, 1] > .40), 0, -.35), np.sign(c[:, 2]) * (.25 + np.abs(c[:, 2]))])
orient(M[('hull', 'deck')], lambda c: np.c_[0 * c[:, 0], np.ones(len(c)), -np.sign(c[:, 2]) * .35 * (np.abs(c[:, 2]) > .4)])
print({f'{a}/{b}': (len(m[0]), len(m[4])) for (a, b), m in M.items()}, 'triangoli', sum(len(m[4]) for m in M.values()))
stat = [m for (p, _), m in M.items() if p in ('hull', 'board')]; k = 0; SP_, ST = [], []
for m in stat: SP_.append(m[0]); ST.append(m[4] + k); k += len(m[0])
SM = trimesh.Trimesh(np.vstack(SP_), np.vstack(ST), process=False); RS = RayMeshIntersector(SM)
def occl(P, N, R, k=64, far=1.6, eps=.0025): # coseno-pesata; oltre "far" non conta
    out = np.zeros(len(P)); a = np.abs(N[:, 1:2]) < .9; t = np.cross(N, np.where(a, [[0, 1., 0]], [[1., 0, 0]])); t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(N, t); O = P + N * eps
    for i in range(k):
        r = math.sqrt((i + .5) / k); ph = 2.399963 * i + rng.random(len(P)) * 6.283; d = t * (r * np.cos(ph))[:, None] + b * (r * np.sin(ph))[:, None] + N * math.sqrt(1 - r * r); h = R.intersects_first(O, d) if far > 5 else None
        loc, ir, _ = R.intersects_location(O, d, multiple_hits=False); ds = np.linalg.norm(loc - O[ir], axis=1); w = np.clip(1 - ds / far, 0, 1) ** .7; out[ir] += w
    return 1 - out / k
def bounce(a, alb=.80): x, y, z = 2.0404 * alb - .3324, -4.7951 * alb + .6417, 2.7552 * alb + .6903; return np.maximum(a, ((a * x + y) * a + z) * a)
# --- texture di coperta: vista in pianta
TW, TH = 2048, 832; X0, X1, Z0, Z1 = -2.25, 2.40, -.945, .945
dk = M[('hull', 'deck')]; DM = trimesh.Trimesh(dk[0], dk[4], process=False); RD = RayMeshIntersector(DM); gx, gz = np.meshgrid(X0 + (np.arange(TW) + .5) / TW * (X1 - X0), Z0 + (np.arange(TH) + .5) / TH * (Z1 - Z0)); O = np.c_[gx.ravel(), np.full(gx.size, 2.), gz.ravel()]
loc, ir, it = RD.intersects_location(O, np.tile([0, -1., 0], (len(O), 1)), multiple_hits=False); hit = np.zeros(len(O), bool); hit[ir] = True; PP = np.zeros((len(O), 3)); NN = np.tile([0, 1., 0], (len(O), 1)); PP[ir] = loc; bc = trimesh.triangles.points_to_barycentric(dk[0][dk[4][it]], loc); nn = (dk[1][dk[4][it]] * bc[:, :, None]).sum(1); nn /= np.linalg.norm(nn, axis=1, keepdims=True); nn[nn[:, 1] < 0] *= -1; NN[ir] = nn
ao = np.ones(len(O)); T0 = __import__('time').time(); KS = 24 if os.environ.get('BOZZA') else 72
for s in range(0, len(ir), 200000): q = ir[s:s + 200000]; ao[q] = occl(PP[q], NN[q], RS, KS)
print('occlusione coperta', round(__import__('time').time() - T0, 1), 's'); H = PP[:, 1].reshape(TH, TW); msk = hit.reshape(TH, TW); ao = ao.reshape(TH, TW)
def fill(a, m):
    a = a.astype(np.float32); a[~m] = 0; w = m.astype(np.float32); o = a.copy(); 
    for r in (5, 15, 45, 135): b = cv2.blur(a, (r, r)); c = cv2.blur(w, (r, r)); g = (w == 0) & (c > 0) & (o == 0); o[g] = (b / np.maximum(c, 1e-6))[g]
    return o
ao = cv2.GaussianBlur(fill(ao, msk), (0, 0), .8); H = fill(H, msk)
nz = lambda s, k=1: cv2.GaussianBlur(rng.random((TH, TW)).astype(np.float32), (0, 0), s) * k
def unit(a): return np.clip((a - a.mean()) / (a.std() * 5) + .5, 0, 1)
x, z = gx, gz; az = np.abs(z); xaV = np.vectorize(xa)(np.linspace(0, ZB, 400)); xfV = np.vectorize(xf)(np.linspace(0, ZB, 400)); ax_ = np.interp(az, np.linspace(0, ZB, 400), xaV); fx_ = np.interp(az, np.linspace(0, ZB, 400), xfV); on = (x > ax_ + .004) & (x < fx_ - .004) & (az < ZB)
S = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
rgb = np.ones((TH, TW, 3), np.float32) * np.array([.86, .87, .865]); rough = np.full((TH, TW), .26, np.float32); bump = np.zeros((TH, TW), np.float32)
soft, fine, big = unit(nz(9)), unit(nz(1.1)), unit(nz(60)); rgb *= (1 - .05 * (big - .5) - .035 * (soft - .5))[..., None]
# strisce antisdrucciolo sulla trave: trapezi con angoli tondi
grip = np.zeros((TH, TW), np.float32)
for i, zc in enumerate((.115, .215, .325, .445, .575)):
    hw = .026 + .003 * i; d = np.maximum(np.abs(az - zc) - hw, np.maximum(ax_ + .040 - x, x - (np.where(az < .43, fx_ - .070, fx_ - .035)))); grip = np.maximum(grip, S(.004, -.001, d) * on)
# passatoie sul fondo e sui fianchi, dove si appoggiano i piedi
floor = (x > -1.98) & (x < .10); d = np.maximum(np.abs(az - .205) - .062, np.abs(x + 1.02) - .84); g2 = S(.012, .0, d) * (np.abs(((x + 2.0) / .28) % 1 - .5) < .462); d3 = np.maximum(np.abs(az - .665) - .070, np.abs(x + .92) - .80); g3 = S(.012, 0, d3) * (np.abs(((x + 2.0) / .28) % 1 - .5) < .47)
gr = np.maximum(g2, g3 * .9); tone = np.array([.36, .385, .40]); rgb = rgb * (1 - gr[..., None]) + tone * (.86 + .28 * fine)[..., None] * gr[..., None]; rgb = rgb * (1 - grip[..., None]) + np.array([.62, .085, .045]) * (.80 + .4 * fine)[..., None] * grip[..., None]; gg = np.maximum(gr, grip); rough = rough * (1 - gg) + .92 * gg; bump += gg * (fine - .3) * 1.0
# sporco: colature verso poppa, strisciate di scarpe, giunto dello stampo
st = unit(cv2.GaussianBlur(rng.random((TH, TW)).astype(np.float32), (0, 0), sigmaX=60, sigmaY=1.3)); dirt = np.clip(1.5 * (.62 - ao), 0, 1) * .55 + S(.55, .8, st) * .16 * (x < .2); scuff = np.zeros((TH, TW), np.float32)
for _ in range(230):
    a = rng.normal(0, .5); cx, cz, L = rng.uniform(-1.95, .1), rng.choice([-1, 1]) * abs(rng.normal(.42, .20)), rng.uniform(.03, .13); p0 = (int((cx - X0) / (X1 - X0) * TW), int((cz - Z0) / (Z1 - Z0) * TH)); p1 = (int(p0[0] + math.cos(a) * L / .00227), int(p0[1] + math.sin(a) * L / .00227)); t = np.zeros((TH, TW), np.uint8); cv2.line(t, p0, p1, int(rng.uniform(60, 200)), int(rng.integers(1, 5)), cv2.LINE_AA); scuff = np.maximum(scuff, t / 255.)
scuff = cv2.GaussianBlur(scuff, (0, 0), 1.0) * (.35 + .8 * fine); rgb *= (1 - .30 * dirt[..., None] * np.array([.85, .95, 1.1])); rgb *= (1 - .34 * np.clip(scuff, 0, 1) * (1 - gg))[..., None]; rough += .22 * scuff + .15 * dirt
seam = S(.0035, .001, np.abs(np.where(on, 9, az - np.interp(x, np.linspace(-2.2, 2.3, 200), [max(.0, min(.47, W(q) - .30 * sm(1.9, .4, q) - .04)) + .05 for q in np.linspace(-2.2, 2.3, 200)])))) * (x < .1); bump -= seam * .7; rgb *= (1 - .10 * seam)[..., None]
drops = S(.80, .92, unit(nz(3.2))) * (1 - gg); rough = np.where(True, rough - .16 * drops, 0); bump += drops * .35
# scritte: numero di prua e nome (inventato), leggere da poppa
def text(s, cx, cz, h, col, rot=0, al=.9):
    global rgb
    t = np.zeros((TH, TW), np.uint8); f = cv2.FONT_HERSHEY_DUPLEX; sc = h / .00227 / 22; (w_, h_), _ = cv2.getTextSize(s, f, sc, max(1, int(sc * 1.6))); cv2.putText(t, s, (int((cx - X0) / (X1 - X0) * TW - w_ / 2), int((cz - Z0) / (Z1 - Z0) * TH + h_ / 2)), f, sc, 255, max(1, int(sc * 1.6)), cv2.LINE_AA); 
    if rot: t = cv2.warpAffine(t, cv2.getRotationMatrix2D(((cx - X0) / (X1 - X0) * TW, (cz - Z0) / (Z1 - Z0) * TH), rot, 1), (TW, TH))
    a = (t / 255. * al)[..., None]; rgb = rgb * (1 - a) + np.array(col) * a
text('PELER', -1.62, .60, .045, (.10, .14, .20)); text('PELER', -1.62, -.60, .045, (.10, .14, .20), rot=180)
aob = bounce(np.clip(ao, 0, 1)); enc = lambda a: np.clip(np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 1e-9, 1) ** (1 / 2.4) - .055) * 255, 0, 255).astype(np.uint8)
cv2.imwrite(OUT + '/deck.webp', enc(rgb)[:, :, ::-1], [cv2.IMWRITE_WEBP_QUALITY, 86]); cv2.imwrite(OUT + '/deck_m.webp', np.dstack([np.clip(bump * 60 + 110, 0, 255), np.clip(rough, .05, 1) * 255, np.clip(aob, 0, 1) * 255]).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
# --- quote per i piedi (fondo, trave, falchetta)
HW, HH = 150, 63; hx = np.linspace(-2.2, 2.3, HW); hz = np.linspace(-.93, .93, HH); a, b = np.meshgrid(hx, hz); O2 = np.c_[a.ravel(), np.full(a.size, 2.), b.ravel()]; TR = [M[('hull', 'deck')], M[('hull', 'gel')]]; Q = trimesh.Trimesh(np.vstack([t[0] for t in TR]), np.vstack([TR[0][4], TR[1][4] + len(TR[0][0])]), process=False); l2, i2, _ = RayMeshIntersector(Q).intersects_location(O2, np.tile([0, -1., 0], (len(O2), 1)), multiple_hits=False); hm = np.full(len(O2), -1.); hm[i2] = l2[:, 1]; hm = hm.reshape(HH, HW)
for r in range(HH): # fuori bordo: quota della falchetta piu' vicina
    pass
for c in range(HW): v = np.where(hm[:, c] >= 0)[0]; hm[:, c] = np.interp(np.arange(HH), v, hm[v, c]) if len(v) else .4
b64 = lambda a: base64.b64encode(a.tobytes()).decode()
parts = {}
for (part, mat), (P, N, U, C, T) in M.items():
    R = RS if part == 'hull' else RayMeshIntersector(trimesh.Trimesh(np.vstack([m[0] for (p, _), m in M.items() if p == part]), np.vstack([t + o for t, o in zip([m[4] for (p, _), m in M.items() if p == part], np.r_[0, np.cumsum([len(m[0]) for (p, _), m in M.items() if p == part])[:-1]])]), process=False))
    a = np.clip(occl(P, N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9), R, 96, far=1.0 if part == 'hull' else .25), 0, 1); a = bounce(a, .8 if mat in ('gel', 'white', 'deck') else .3); lo, hi = P.min(0), P.max(0); hi = np.maximum(hi, lo + 1e-5); ul, uh = U.min(0), np.maximum(U.max(0), U.min(0) + 1e-5)
    parts.setdefault(part, {})[mat] = dict(n=len(P), lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), pos=b64(np.round((P - lo) / (hi - lo) * 65535).astype('<u2')), nor=b64(np.clip(np.round(N * 127), -127, 127).astype(np.int8)), col=b64(np.c_[enc(C), np.round(a * 255)].astype(np.uint8)), ul=ul.round(5).tolist(), uh=uh.round(5).tolist(), uv=b64(np.round((U - ul) / (uh - ul) * 65535).astype('<u2')), idx=b64(T.astype('<u4' if len(P) > 65535 else '<u2')))
hl, hh = float(hm.min()), float(hm.max()); sez = [[round(float(f(x)), 4) for f in (W, G, K, WL)] for x in np.linspace(-2.20, 2.30, 64)]; json.dump(dict(sezioni=sez, parts=parts, tex=[X0, X1, Z0, Z1], quote=dict(w=HW, h=HH, x=[-2.2, 2.3], z=[-.93, .93], lo=hl, hi=hh, d=b64(np.round((hm - hl) / (hh - hl) * 255).astype(np.uint8)))), open(OUT + '/boat.json', 'w')); print('boat.json', os.path.getsize(OUT + '/boat.json') // 1024, 'KB', 'deck', os.path.getsize(OUT + '/deck.webp') // 1024, os.path.getsize(OUT + '/deck_m.webp') // 1024)
# --- anteprima
if os.environ.get('VISTA'):
    cols = dict(gel=(.85, .86, .86), deck=(.85, .86, .86), white=(.86, .87, .87), black=(.02, .02, .022), carbon=(.025, .026, .03), alu=(.55, .57, .6), steel=(.5, .5, .5), grip=(.18, .19, .20), strap=(.02, .02, .022), cord=(.6, .6, .5), mesh=(.62, .68, .72), orange=(.9, .15, .05), sleeve=(.9, .15, .05)); mats = {}
    for n, c in cols.items(): m = bpy.data.materials.new(n); m.use_nodes = True; bs = m.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (*c, 1); bs.inputs['Roughness'].default_value = .3; bs.inputs['Metallic'].default_value = .9 if n in ('alu', 'steel') else 0; mats[n] = m
    im = bpy.data.images.load(os.path.abspath(OUT + '/deck.webp')); nt = mats['deck'].node_tree; tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = im; gm = nt.nodes.new('ShaderNodeNewGeometry'); mp = nt.nodes.new('ShaderNodeMapping'); nt.links.new(gm.outputs['Position'], mp.inputs['Vector']); mp.inputs['Scale'].default_value = (1 / (X1 - X0), 1 / (Z1 - Z0), 1); mp.inputs['Location'].default_value = (-X0 / (X1 - X0), Z1 / (Z1 - Z0), 0); nt.links.new(mp.outputs['Vector'], tx.inputs['Vector']); nt.links.new(tx.outputs['Color'], nt.nodes['Principled BSDF'].inputs['Base Color'])
    off = dict(rudder=(XR, 0, 0), boom=(mastX(1.28), 0, 1.28), pole=(2.45, -.0, .478), car=(xf(0) - .034, 0, yb(0) + .012), handle=(0, 0, -5), ring=(0, 0, -5))
    for o in SC.collection.objects: o.data.materials.append(mats[o['mat']]); o.location = off.get(o['part'], (0, 0, 0))
    SC.render.engine = 'CYCLES'; SC.cycles.samples = 24; SC.cycles.use_denoising = True; SC.cycles.device = 'CPU'; SC.render.resolution_x, SC.render.resolution_y = 1100, 700; SC.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9; SC.world = w; l = bpy.data.lights.new('s', 'SUN'); l.energy = 3.2; l.angle = .01; lo_ = bpy.data.objects.new('s', l); lo_.rotation_euler = (.7, .3, .9); SC.collection.objects.link(lo_)
    cm = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cm); SC.collection.objects.link(co); SC.camera = co
    V_ = dict(alto=((-.0, .01, 6.5), (0.1, 0, 0), 38), poppa=((-4.2, 1.6, 1.9), (-.6, 0, .25), 42), prua=((4.0, -2.0, 1.4), (.5, 0, .25), 42), fianco=((.0, -5.6, .7), (0, 0, .35), 42), pozzetto=((-2.0, 1.1, 1.5), (-.2, -.05, .2), 30), rig=((-5.5, -8.5, 3), (0, 0, 3), 42))
    for n in os.environ['VISTA'].split(','):
        p, t, f = V_[n]; co.location = p; co.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler(); cm.lens = f; SC.render.filepath = f'/tmp/s/bl_{n}.png'; bpy.ops.render.render(write_still=True)
