# anteprime in Cycles: maglie in coordinate del gioco (y alto, z avanti), colore a vertici o texture
import bpy, numpy as np, math
from mathutils import Vector
bl = lambda p: np.c_[np.asarray(p)[:, 0], -np.asarray(p)[:, 2], np.asarray(p)[:, 1]]
def pulisci():
    bpy.ops.wm.read_factory_settings(use_empty=True)
def materiale(nome, col=(.5, .5, .5), rough=.5, sss=0, metal=0, immagini=None, vcol=None, mult=None):
    m = bpy.data.materials.new(nome); m.use_nodes = True; nt = m.node_tree; p = nt.nodes['Principled BSDF']; p.inputs['Base Color'].default_value = (*col, 1); p.inputs['Roughness'].default_value = rough; p.inputs['Metallic'].default_value = metal
    if sss: p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = (1, .3, .15); p.inputs['Subsurface Scale'].default_value = .006
    if vcol: a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = vcol; nt.links.new(a.outputs['Color'], p.inputs['Base Color'])
    if immagini:
        def tex(f, srgb): t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(f, check_existing=False); t.image.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'; return t
        if 'c' in immagini: nt.links.new(tex(immagini['c'], True).outputs['Color'], p.inputs['Base Color'])
        if 'n' in immagini: nm = nt.nodes.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = immagini.get('forza', 1); nt.links.new(tex(immagini['n'], False).outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], p.inputs['Normal'])
        if 'r' in immagini: s = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tex(immagini['r'], False).outputs['Color'], s.inputs['Color']); nt.links.new(s.outputs['Red'], p.inputs['Roughness'])
    return m
def maglia(nome, V, F, mat, uv=None, col=None, liscia=True, sub=0):
    me = bpy.data.meshes.new(nome); F = [list(dict.fromkeys(int(i) for i in f)) for f in F]; me.from_pydata(bl(V).tolist(), [], F); me.update(); o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o); me.materials.append(mat)
    if liscia: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if uv is not None: l = me.uv_layers.new(name='uv'); a = np.empty(len(me.loops) * 2, np.float32); vi = np.empty(len(me.loops), int); me.loops.foreach_get('vertex_index', vi); u = np.asarray(uv); a = (u[vi] if u.ndim == 2 else np.concatenate([u[i][:len(f)] for i, f in enumerate(F)])).astype(np.float32).ravel(); l.data.foreach_set('uv', a)
    if col is not None: c = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); c.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype(np.float32).ravel())
    if sub: q = o.modifiers.new('s', 'SUBSURF'); q.levels = q.render_levels = sub
    return o
def scena(sole=3.0, cielo=.9, dir=(.55, .75, .55), camp=24, w=640, h=640, fondo=(.55, .66, .78)):
    S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = camp; S.cycles.use_denoising = True; S.cycles.max_bounces = 4; S.render.resolution_x, S.render.resolution_y = w, h; S.view_settings.view_transform = 'AgX'; S.render.image_settings.file_format = 'JPEG'; S.render.image_settings.quality = 92; S.render.threads_mode = 'AUTO'
    W = bpy.data.worlds.new('w'); W.use_nodes = True; W.node_tree.nodes['Background'].inputs[0].default_value = (*fondo, 1); W.node_tree.nodes['Background'].inputs[1].default_value = cielo; S.world = W
    l = bpy.data.lights.new('sole', 'SUN'); l.energy = sole; l.angle = .02; o = bpy.data.objects.new('sole', l); d = Vector((dir[0], -dir[2], dir[1])); o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); S.collection.objects.link(o)
    c = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', c); S.collection.objects.link(co); S.camera = co
def scatto(f, da, a, lente=85):
    S = bpy.context.scene; co = S.camera; P = Vector((da[0], -da[2], da[1])); A = Vector((a[0], -a[2], a[1])); co.location = P; co.rotation_euler = (A - P).to_track_quat('-Z', 'Y').to_euler(); co.data.lens = lente; co.data.clip_start = .01; S.render.filepath = f; bpy.ops.render.render(write_still=True)
