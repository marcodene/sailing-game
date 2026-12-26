# 1. Il corpo: MPFB 2 (base MakeHuman, CC0) dentro Blender. Salva vertici, facce, UV, pesi e articolazioni in un .npz
# uso: python corpo.py uscita.npz prodiere.json   (BLENDER_USER_EXTENSIONS deve contenere user_default/mpfb: lo prepara fai.sh)
import sys, json, os, importlib
import numpy as np, bpy
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='bl_ext.user_default.mpfb')
def serv(nome, chiave): return getattr(importlib.import_module(next(m for m in sys.modules if m.endswith('mpfb.services.' + nome))), chiave)
H = serv('humanservice', 'HumanService'); T = serv('targetservice', 'TargetService'); L = serv('locationservice', 'LocationService')
OUT = sys.argv[1]; C = json.load(open(sys.argv[2]))
m = T.get_default_macro_info_dict(); m.update(C['macro']); b = H.create_human(macro_detail_dict=m, scale=.1)
root = L.get_mpfb_data('targets')
def metti(n, k): 
    f = os.path.join(root, n + '.target.gz'); assert os.path.exists(f), n; T.load_target(b, f, weight=k, name=n.split('/')[-1])
for n, k in C['bersagli'].items():
    for q in ([n[1:].replace('@', s) for s in 'lr'] if n.startswith('*') else [n]): metti(q, k) # *...@...: a sinistra e a destra
T.bake_targets(b); r = H.add_builtin_rig(b, 'default'); bpy.context.view_layer.update()
me = b.data; V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); V = np.c_[V[:, 0], V[:, 2], -V[:, 1]]  # gioco: y alto, z avanti
faces = [list(p.vertices) for p in me.polygons]; F = np.array([f if len(f) == 4 else f + [f[2]] for f in faces]); uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
UV = np.array([[uv[p.loop_indices[k] if k < len(p.loop_indices) else p.loop_indices[2]] for k in range(4)] for p in me.polygons])
gn = [g.name for g in b.vertex_groups]; W = {}
for v in me.vertices:
    for g in v.groups: W.setdefault(gn[g.group], []).append((v.index, g.weight))
B = {x.name: (list(r.matrix_world @ x.head_local), list(r.matrix_world @ x.tail_local)) for x in r.data.bones}; B = {k: [[a[0], a[2], -a[1]] for a in v] for k, v in B.items()}
np.savez_compressed(OUT, V=V, F=F, UV=UV, W=json.dumps(W), B=json.dumps(B), stile=json.dumps(C.get('stile', {}))); print('corpo', V[:13380].min(0), V[:13380].max(0), len(F), len(W))
