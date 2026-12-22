"""Construit la scène Blender du plan d'ouverture « jet privé » et l'enregistre en .blend.

Usage (depuis ce dossier) :
    blender --background --factory-startup --python build_scene.py -- --out SILLAGES_jet_G700.blend

Ce que contient la scène :
- un G700 générique modélisé par code (g700.py) avec sa livrée (livree.py), sans texte ni immatriculation ;
- la caméra de l'animation Three.js validée, relevée image par image (camera_bake.json) :
  mêmes cadrages, même speed ramp, en 16:9 (CAM_16x9) et en 9:16 (CAM_9x16), 300 images à 30 i/s ;
- le mouvement du jet (arrivée, flottement, départ) relevé de la même façon ;
- la cabine (photo du siège) avec la traversée du hublot ;
- un ciel physique au coucher du soleil et une mer de nuages en volume qui défile sous le jet.

Repère : la maquette Three.js a Y vers le haut et le nez vers -Z. Ici Z est vers le haut et le nez vers +Y.
Conversion : (x, y, z) Three.js -> (x, -z, y) Blender.
"""
import json
import math
import os
import sys
import tempfile

import numpy as np
import bpy
import bmesh  # noqa: E402  (après bpy)
from mathutils import Euler, Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import g700      # noqa: E402
import livree    # noqa: E402

FPS = 30
N_FRAMES = 300
C = Matrix.Rotation(math.radians(90), 4, "X")      # Three.js -> Blender
CQ = C.to_quaternion()

# direction du soleil (vers le soleil), reprise de la maquette : SUN = (-0.6, 0.2, -0.8) en Three.js
SUN_DIR = (C @ Vector((-0.6, 0.2, -0.8))).normalized()


def args():
    a = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    out = os.path.join(HERE, "SILLAGES_jet_G700.blend")
    tex = 4096
    i = 0
    while i < len(a):
        if a[i] == "--out":
            out = a[i + 1]; i += 1
        elif a[i] == "--tex":
            tex = int(a[i + 1]); i += 1
        i += 1
    return out, tex


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.name = "SILLAGES_jet"
    return sc


# ---------------------------------------------------------------- matériaux
def principled(name, color, rough=0.3, metal=0.0, coat=0.0, coat_rough=0.03):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = coat_rough
    return m


def emissive(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    em = nt.nodes.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*color, 1)
    em.inputs["Strength"].default_value = strength
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    return m, em


def image_from_array(name, arr, srgb):
    h, w = arr.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=True)
    data = arr.copy()
    if srgb:
        c = data[..., :3].clip(0, 1)
        data[..., :3] = (c <= 0.0031308) * c * 12.92 + (c > 0.0031308) * (1.055 * c ** (1 / 2.4) - 0.055)
    img.pixels.foreach_set(data.ravel())
    # une image générée ne s'emballe pas dans le .blend : on l'écrit en PNG puis on la recharge emballée
    tmp = os.path.join(tempfile.mkdtemp(), name + ".png")
    img.filepath_raw = tmp
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    img = bpy.data.images.load(tmp)
    img.name = name
    img.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    img.pack()
    img.filepath = "//textures/" + name + ".png"
    return img


def livery_material(tex_size):
    rgba, masks = livree.generate(tex_size, tex_size)
    img_c = image_from_array("G700_livree", rgba, True)
    img_m = image_from_array("G700_livree_masques", masks, False)

    m = bpy.data.materials.new("Livree_G700")
    m.use_nodes = True
    nt = m.node_tree
    N, Lk = nt.nodes, nt.links
    b = N["Principled BSDF"]
    uv = N.new("ShaderNodeUVMap"); uv.uv_map = "livree"
    tc = N.new("ShaderNodeTexImage"); tc.image = img_c; tc.interpolation = "Cubic"
    tm = N.new("ShaderNodeTexImage"); tm.image = img_m; tm.interpolation = "Linear"
    for t in (tc, tm):
        Lk.new(uv.outputs[0], t.inputs[0])
    sep = N.new("ShaderNodeSeparateColor")
    Lk.new(tm.outputs["Color"], sep.inputs[0])
    Lk.new(tc.outputs["Color"], b.inputs["Base Color"])
    # rugosité : peinture 0,28 ; vitres 0,02
    rough = N.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.28
    rough.inputs["To Max"].default_value = 0.02
    Lk.new(sep.outputs[0], rough.inputs["Value"])
    Lk.new(rough.outputs[0], b.inputs["Roughness"])
    # vernis sur la peinture seulement : le verre n'a pas de vernis, il reflète net et laisse voir sa teinte
    coat = N.new("ShaderNodeMapRange")
    coat.inputs["To Min"].default_value = 1.0
    coat.inputs["To Max"].default_value = 0.0
    Lk.new(sep.outputs[0], coat.inputs["Value"])
    Lk.new(coat.outputs[0], b.inputs["Coat Weight"])
    b.inputs["Coat Roughness"].default_value = 0.035
    # légère peau d'orange du vernis : bosse très fine
    nz = N.new("ShaderNodeTexNoise"); nz.inputs["Scale"].default_value = 900.0
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.015
    Lk.new(nz.outputs["Fac"], bump.inputs["Height"])
    Lk.new(bump.outputs[0], b.inputs["Coat Normal"])
    return m


def wing_material():
    """Aile gris clair, bord d'attaque en métal poli (attribut 'corde' < 0,05)."""
    m = bpy.data.materials.new("Aile")
    m.use_nodes = True
    nt = m.node_tree
    N, Lk = nt.nodes, nt.links
    b = N["Principled BSDF"]
    at = N.new("ShaderNodeAttribute"); at.attribute_name = "corde"
    mr = N.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.035
    mr.inputs["From Max"].default_value = 0.045
    mr.inputs["To Min"].default_value = 1.0
    mr.inputs["To Max"].default_value = 0.0
    Lk.new(at.outputs["Fac"], mr.inputs["Value"])
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs[6].default_value = (0.74, 0.755, 0.77, 1)     # gris aile
    mix.inputs[7].default_value = (0.92, 0.93, 0.94, 1)      # métal
    Lk.new(mr.outputs[0], mix.inputs[0])
    Lk.new(mix.outputs[2], b.inputs["Base Color"])
    Lk.new(mr.outputs[0], b.inputs["Metallic"])
    rough = N.new("ShaderNodeMapRange")
    rough.inputs["To Min"].default_value = 0.36
    rough.inputs["To Max"].default_value = 0.12
    Lk.new(mr.outputs[0], rough.inputs["Value"])
    Lk.new(rough.outputs[0], b.inputs["Roughness"])
    b.inputs["Coat Weight"].default_value = 0.6
    b.inputs["Coat Roughness"].default_value = 0.06
    return m


def fin_material():
    """Dérive : blanche, haut bleu nuit (limite légèrement inclinée, plus basse au bord d'attaque),
    bord d'attaque en métal poli, inscription « G700 » sur les deux faces."""
    m = bpy.data.materials.new("Derive")
    nt = m.node_tree if m.node_tree else None
    if nt is None:
        m.use_nodes = True
        nt = m.node_tree
    N, Lk = nt.nodes, nt.links
    b = N["Principled BSDF"]
    tc = N.new("ShaderNodeTexCoord")
    sep = N.new("ShaderNodeSeparateXYZ")
    Lk.new(tc.outputs["Object"], sep.inputs[0])      # repère du jet (la dérive n'est pas décalée)
    sepn = N.new("ShaderNodeSeparateXYZ")
    Lk.new(tc.outputs["Normal"], sepn.inputs[0])

    def op(kind, *ins):
        """Nœud Math : les entrées sont des sorties de nœuds ou des nombres."""
        n = N.new("ShaderNodeMath"); n.operation = kind
        for i, x in enumerate(ins):
            if isinstance(x, (int, float)):
                n.inputs[i].default_value = x
            else:
                Lk.new(x, n.inputs[i])
        return n.outputs[0]

    # limite du haut sombre : z = 3,696 - 0,086 y  (4,92 m au bord d'attaque haut, 5,2 m au bord de fuite)
    val = op("ADD", op("MULTIPLY_ADD", sep.outputs["Y"], 0.086, -3.696), sep.outputs["Z"])
    top = N.new("ShaderNodeMapRange")
    top.inputs["From Min"].default_value = -0.01
    top.inputs["From Max"].default_value = 0.01
    Lk.new(val, top.inputs["Value"])

    # inscription G700 : projetée sur les flancs, lisible des deux côtés
    ink, ratio = livree.lettrage_g700(2048, int(2048 / 3.903))
    rgba = np.zeros(ink.shape + (4,), np.float32)
    rgba[..., 0] = rgba[..., 1] = rgba[..., 2] = ink
    rgba[..., 3] = 1
    img = image_from_array("G700_lettrage", rgba, False)
    H = 0.46
    W = H * ratio
    yc, zc = -15.30, 4.42
    sgn = op("SIGN", sepn.outputs["X"])
    u = op("MULTIPLY_ADD", op("MULTIPLY", op("SUBTRACT", sep.outputs["Y"], yc), sgn), 1 / W, 0.5)
    v = op("MULTIPLY_ADD", op("SUBTRACT", sep.outputs["Z"], zc), 1 / H, 0.5)
    uv = N.new("ShaderNodeCombineXYZ")
    Lk.new(u, uv.inputs["X"]); Lk.new(v, uv.inputs["Y"])
    tx = N.new("ShaderNodeTexImage"); tx.image = img; tx.extension = "CLIP"; tx.interpolation = "Cubic"
    Lk.new(uv.outputs[0], tx.inputs[0])
    side = N.new("ShaderNodeMapRange")
    side.inputs["From Min"].default_value = 0.4
    side.inputs["From Max"].default_value = 0.6
    absn = op("ABSOLUTE", sepn.outputs["X"])
    Lk.new(absn, side.inputs["Value"])
    sepc = N.new("ShaderNodeSeparateColor")
    Lk.new(tx.outputs["Color"], sepc.inputs[0])
    ink_f = op("MULTIPLY", sepc.outputs[0], side.outputs[0])

    # bord d'attaque poli
    at = N.new("ShaderNodeAttribute"); at.attribute_name = "corde"
    le = N.new("ShaderNodeMapRange")
    le.inputs["From Min"].default_value = 0.035
    le.inputs["From Max"].default_value = 0.045
    le.inputs["To Min"].default_value = 1.0
    le.inputs["To Max"].default_value = 0.0
    Lk.new(at.outputs["Fac"], le.inputs["Value"])

    def mixc(fac, a, c):
        mx = N.new("ShaderNodeMix"); mx.data_type = "RGBA"
        Lk.new(fac, mx.inputs[0])
        if isinstance(a, tuple):
            mx.inputs[6].default_value = (*a, 1)
        else:
            Lk.new(a, mx.inputs[6])
        mx.inputs[7].default_value = (*c, 1)
        return mx.outputs[2]

    c1 = mixc(top.outputs[0], tuple(livree.BLANC), tuple(livree.NUIT))
    c2 = mixc(ink_f, c1, (0.025, 0.027, 0.03))
    c3 = mixc(le.outputs[0], c2, (0.92, 0.93, 0.94))
    Lk.new(c3, b.inputs["Base Color"])
    Lk.new(le.outputs[0], b.inputs["Metallic"])
    b.inputs["Roughness"].default_value = 0.28
    b.inputs["Coat Weight"].default_value = 1.0
    b.inputs["Coat Roughness"].default_value = 0.035
    return m


def materials(tex_size):
    mats = {
        "livree": livery_material(tex_size),
        "aile": wing_material(),
        "derive": fin_material(),
        "peinture": principled("Peinture_blanche", (0.86, 0.865, 0.86), 0.28, coat=1.0),
        "peinture_sombre": principled("Peinture_nuit", (0.010, 0.013, 0.022), 0.25, coat=1.0),
        "nacelle": principled("Nacelle", (0.88, 0.885, 0.88), 0.24, coat=1.0),
        "metal_poli": principled("Metal_poli", (0.93, 0.93, 0.94), 0.08, metal=1.0),
        "metal_sombre": principled("Metal_sombre", (0.05, 0.052, 0.056), 0.45, metal=0.8),
        "titane": principled("Titane_soufflante", (0.32, 0.33, 0.35), 0.28, metal=1.0),
    }
    for key, col, strength in (("feu_rouge", (1.0, 0.05, 0.03), 40.0), ("feu_vert", (0.1, 1.0, 0.25), 40.0),
                               ("feu_blanc", (1.0, 1.0, 1.0), 0.0), ("feu_anticollision", (1.0, 0.05, 0.03), 0.0)):
        mats[key], mats[key + "_em"] = emissive("Feu_" + key, col, strength)
    return mats


# ---------------------------------------------------------------- ciel, soleil, nuages
def world_and_sun(sc):
    w = bpy.data.worlds.new("Ciel_crepuscule")
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    N, Lk = nt.nodes, nt.links
    bg = N["Background"]
    sky = N.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING" if "MULTIPLE_SCATTERING" in sky.bl_rna.properties["sky_type"].enum_items.keys() else "NISHITA"
    el = math.asin(SUN_DIR.z)
    sky.sun_elevation = el
    # azimut : 0 = soleil vers +Y ; on tourne dans le sens trigonométrique
    sky.sun_rotation = math.atan2(-SUN_DIR.x, SUN_DIR.y) % (2 * math.pi)
    sky.altitude = 6000.0
    sky.sun_disc = False
    Lk.new(sky.outputs[0], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = 0.30

    sun = bpy.data.lights.new("Soleil", "SUN")
    sun.energy = 6.0
    sun.angle = math.radians(0.6)
    sun.color = (1.0, 0.86, 0.72)
    ob = bpy.data.objects.new("Soleil", sun)
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(SUN_DIR)
    sc.collection.objects.link(ob)
    return sky


def clouds(sc):
    """Mer de nuages en volume, sous le jet. Défile vers l'arrière à 60 m/s comme dans la maquette."""
    top, bottom = -260.0, -620.0
    size = 60000.0
    me = bpy.data.meshes.new("Nuages")
    hs = size / 2
    v = [(x, y, z) for z in (bottom, top) for y in (-hs, hs) for x in (-hs, hs)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me.from_pydata(v, [], f)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])   # normales vers l'extérieur, sinon pas de volume
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Mer_de_nuages", me)
    sc.collection.objects.link(ob)

    m = bpy.data.materials.new("Nuages_volume")
    m.use_nodes = True
    nt = m.node_tree
    N, Lk = nt.nodes, nt.links
    N.clear()
    out = N.new("ShaderNodeOutputMaterial")
    vol = N.new("ShaderNodeVolumePrincipled")
    vol.inputs["Color"].default_value = (1, 1, 1, 1)
    vol.inputs["Anisotropy"].default_value = 0.45
    Lk.new(vol.outputs[0], out.inputs["Volume"])

    geo = N.new("ShaderNodeNewGeometry")
    mp = N.new("ShaderNodeMapping"); mp.name = "Defilement"
    Lk.new(geo.outputs["Position"], mp.inputs["Vector"])
    # grandes masses (~ 2,5 km) et bourgeonnements (~ 250 m)
    big = N.new("ShaderNodeTexNoise")
    big.inputs["Scale"].default_value = 1 / 2600.0
    big.inputs["Detail"].default_value = 5.0
    big.inputs["Roughness"].default_value = 0.5
    big.inputs["Distortion"].default_value = 0.4
    puff = N.new("ShaderNodeTexNoise")
    puff.inputs["Scale"].default_value = 1 / 240.0
    puff.inputs["Detail"].default_value = 7.0
    puff.inputs["Roughness"].default_value = 0.50
    for t in (big, puff):
        Lk.new(mp.outputs[0], t.inputs["Vector"])
    # le bruit de Blender reste proche de 0,5 : on étire son contraste avant de le seuiller
    def stretch(src, lo, hi):
        r = N.new("ShaderNodeMapRange")
        r.inputs["From Min"].default_value = lo
        r.inputs["From Max"].default_value = hi
        Lk.new(src.outputs["Fac"], r.inputs["Value"])
        return r.outputs[0]
    mix = N.new("ShaderNodeMix"); mix.data_type = "FLOAT"
    mix.inputs["Factor"].default_value = 0.30
    Lk.new(stretch(big, 0.36, 0.64), mix.inputs["A"])
    Lk.new(stretch(puff, 0.34, 0.66), mix.inputs["B"])
    # hauteur relative dans la couche (0 en bas, 1 en haut)
    sep = N.new("ShaderNodeSeparateXYZ")
    Lk.new(geo.outputs["Position"], sep.inputs[0])
    h = N.new("ShaderNodeMapRange")
    h.inputs["From Min"].default_value = bottom
    h.inputs["From Max"].default_value = top
    Lk.new(sep.outputs["Z"], h.inputs["Value"])
    # seuil qui monte avec la hauteur : sommets bourgeonnants
    thr = N.new("ShaderNodeMath"); thr.operation = "MULTIPLY_ADD"
    thr.inputs[1].default_value = 0.42
    thr.inputs[2].default_value = 0.38
    Lk.new(h.outputs[0], thr.inputs[0])
    diff = N.new("ShaderNodeMath"); diff.operation = "SUBTRACT"
    Lk.new(mix.outputs["Result"], diff.inputs[0])
    Lk.new(thr.outputs[0], diff.inputs[1])
    dens = N.new("ShaderNodeMapRange")
    dens.inputs["From Min"].default_value = 0.0
    dens.inputs["From Max"].default_value = 0.16
    dens.inputs["To Max"].default_value = 0.06   # densité max (1/m)
    Lk.new(diff.outputs[0], dens.inputs["Value"])
    # base adoucie et bords lointains effacés
    base = N.new("ShaderNodeMapRange")
    base.inputs["From Min"].default_value = 0.0
    base.inputs["From Max"].default_value = 0.25
    Lk.new(h.outputs[0], base.inputs["Value"])
    m1 = N.new("ShaderNodeMath"); m1.operation = "MULTIPLY"
    Lk.new(dens.outputs[0], m1.inputs[0]); Lk.new(base.outputs[0], m1.inputs[1])
    ln = N.new("ShaderNodeVectorMath"); ln.operation = "LENGTH"
    sepxy = N.new("ShaderNodeCombineXYZ")
    Lk.new(sep.outputs["X"], sepxy.inputs["X"]); Lk.new(sep.outputs["Y"], sepxy.inputs["Y"])
    Lk.new(sepxy.outputs[0], ln.inputs[0])
    edge = N.new("ShaderNodeMapRange")
    edge.inputs["From Min"].default_value = hs * 0.5
    edge.inputs["From Max"].default_value = hs * 0.98
    edge.inputs["To Min"].default_value = 1.0
    edge.inputs["To Max"].default_value = 0.0
    Lk.new(ln.outputs["Value"], edge.inputs["Value"])
    m2 = N.new("ShaderNodeMath"); m2.operation = "MULTIPLY"
    Lk.new(m1.outputs[0], m2.inputs[0]); Lk.new(edge.outputs[0], m2.inputs[1])
    Lk.new(m2.outputs[0], vol.inputs["Density"])
    me.materials.append(m)

    # défilement : le motif recule (vers -Y) de 60 m/s ; t = 2 s à la première image, comme la maquette
    loc = mp.inputs["Location"]
    for fr, t in ((1, 2.0), (N_FRAMES, 2.0 + (N_FRAMES - 1) / FPS)):
        loc.default_value = (0.0, 60.0 * t, 0.0)
        loc.keyframe_insert("default_value", frame=fr)
    linear_fcurves(m.node_tree)
    # Découpe en 3 x 3 morceaux de 20 km. D'un seul bloc de 60 km sur 360 m d'épaisseur,
    # Cycles estime mal la densité maximale par zone : stries claires dans les nuages proches
    # et taches de grain. Le motif reste continu (il dépend de la position dans le monde).
    n = 3
    ob.scale = (1 / n, 1 / n, 1)
    for i in range(n):
        for j in range(n):
            t = ob if (i, j) == (n // 2, n // 2) else ob.copy()
            if t is not ob:
                t.name = f"Mer_de_nuages_{i}{j}"
                sc.collection.objects.link(t)
            t.location = ((i - n // 2) * size / n, (j - n // 2) * size / n, 0.0)
    return ob


def haze(sc):
    """Brume légère et homogène : fond les nuages lointains dans l'horizon. Sans effet visible près du jet."""
    hs, bottom, top = 40000.0, -700.0, 2500.0
    me = bpy.data.meshes.new("Brume")
    v = [(x, y, z) for z in (bottom, top) for y in (-hs, hs) for x in (-hs, hs)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me.from_pydata(v, [], f)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("Brume_horizon", me)
    sc.collection.objects.link(ob)
    m = bpy.data.materials.new("Brume")
    nt = m.node_tree if m.node_tree else None
    if nt is None:
        m.use_nodes = True
        nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    sc_ = nt.nodes.new("ShaderNodeVolumeScatter")
    sc_.inputs["Color"].default_value = (0.92, 0.94, 1.0, 1)
    sc_.inputs["Density"].default_value = 1 / 24000.0
    sc_.inputs["Anisotropy"].default_value = 0.6
    nt.links.new(sc_.outputs[0], out.inputs["Volume"])
    me.materials.append(m)
    return ob


def linear_fcurves(idblock):
    ad = idblock.animation_data
    if not ad or not ad.action:
        return
    for fc in fcurves_of(ad.action):
        for k in fc.keyframe_points:
            k.interpolation = "LINEAR"
        fc.extrapolation = "LINEAR"


def fcurves_of(action):
    if hasattr(action, "fcurves") and len(getattr(action, "fcurves", [])):
        return list(action.fcurves)
    out = []
    for layer in getattr(action, "layers", []):
        for strip in layer.strips:
            for bag in strip.channelbags:
                out.extend(bag.fcurves)
    return out


# ---------------------------------------------------------------- cabine
IMG = dict(w=1069, h=1058)
EXT = dict(w=1731, h=1310, x0=534, y0=126)
ELL = dict(cx=391 / 1069, cy=246 / 1058, rx=268 / 1069, ry=192 / 1058)
PW = 4.0
PH = PW * IMG["h"] / IMG["w"]
PX = PW / IMG["w"]
PP = Vector((-48.0, 12.0, 4.0))           # centre de la photo, repère Three.js


def t2b(v):
    return C @ Vector(v)


def cabin(sc):
    col = bpy.data.collections.new("Cabine")
    sc.collection.children.link(col)
    W, H = EXT["w"] * PX, EXT["h"] * PX
    c = t2b(PP)
    # plan face à +X ; l'image va de +Y (gauche) à -Y (droite)
    verts = [(c.x, c.y + W / 2, c.z - H / 2), (c.x, c.y - W / 2, c.z - H / 2),
             (c.x, c.y - W / 2, c.z + H / 2), (c.x, c.y + W / 2, c.z + H / 2)]
    me = bpy.data.meshes.new("Photo_cabine")
    me.from_pydata(verts, [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap")
    for li, (u, v) in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[li].uv = (u, v)
    photo = bpy.data.objects.new("Photo_cabine", me)
    col.objects.link(photo)

    for cand in (os.path.join(HERE, "interior-extended.jpg"), os.path.join(HERE, "..", "interior-extended.jpg")):
        if os.path.exists(cand):
            break
    img = bpy.data.images.load(cand)
    img.pack()
    m = bpy.data.materials.new("Photo_cabine")
    m.use_nodes = True
    nt = m.node_tree
    N, Lk = nt.nodes, nt.links
    N.clear()
    out = N.new("ShaderNodeOutputMaterial")
    tex = N.new("ShaderNodeTexImage"); tex.image = img
    em = N.new("ShaderNodeEmission")
    bright = N.new("ShaderNodeValue"); bright.name = "Luminosite_cabine"; bright.outputs[0].default_value = 1.0
    gain = N.new("ShaderNodeMath"); gain.operation = "MULTIPLY"; gain.inputs[1].default_value = 1.0
    gain.name = "Gain_photo"
    Lk.new(bright.outputs[0], gain.inputs[0])
    Lk.new(tex.outputs["Color"], em.inputs["Color"])
    Lk.new(gain.outputs[0], em.inputs["Strength"])
    # trou ovale du hublot : ((x - cx)/rx)^2 + ((y - cy)/ry)^2 < 1, en pixels de l'image prolongée
    tc = N.new("ShaderNodeTexCoord")
    sep = N.new("ShaderNodeSeparateXYZ")
    Lk.new(tc.outputs["UV"], sep.inputs[0])
    cx = (EXT["x0"] + ELL["cx"] * IMG["w"]) / EXT["w"]
    cy = 1 - (EXT["y0"] + ELL["cy"] * IMG["h"]) / EXT["h"]
    rx = ELL["rx"] * IMG["w"] / EXT["w"]
    ry = ELL["ry"] * IMG["h"] / EXT["h"]

    def term(output, center, radius):
        a = N.new("ShaderNodeMath"); a.operation = "SUBTRACT"; a.inputs[1].default_value = center
        Lk.new(output, a.inputs[0])
        d = N.new("ShaderNodeMath"); d.operation = "DIVIDE"; d.inputs[1].default_value = radius
        Lk.new(a.outputs[0], d.inputs[0])
        p = N.new("ShaderNodeMath"); p.operation = "POWER"; p.inputs[1].default_value = 2.0
        Lk.new(d.outputs[0], p.inputs[0])
        return p.outputs[0]

    add = N.new("ShaderNodeMath"); add.operation = "ADD"
    Lk.new(term(sep.outputs["X"], cx, rx), add.inputs[0])
    Lk.new(term(sep.outputs["Y"], cy, ry), add.inputs[1])
    hole = N.new("ShaderNodeMapRange")
    hole.inputs["From Min"].default_value = 0.985
    hole.inputs["From Max"].default_value = 1.015
    Lk.new(add.outputs[0], hole.inputs["Value"])
    tr = N.new("ShaderNodeBsdfTransparent")
    mix = N.new("ShaderNodeMixShader")
    Lk.new(hole.outputs[0], mix.inputs[0])
    Lk.new(tr.outputs[0], mix.inputs[1])
    Lk.new(em.outputs[0], mix.inputs[2])
    Lk.new(mix.outputs[0], out.inputs["Surface"])
    me.materials.append(m)

    # vitre lumineuse du hublot, qui s'efface pendant la traversée
    hole_t = (PP.x, PP.y + (EXT["h"] / 2 - (EXT["y0"] + ELL["cy"] * IMG["h"])) * PX,
              PP.z + (EXT["x0"] + ELL["cx"] * IMG["w"] - EXT["w"] / 2) * PX)
    hc = t2b(hole_t) + Vector((0.002, 0, 0))
    ex, ey = ELL["rx"] * PW * 1.02, ELL["ry"] * PH * 1.02
    n = 96
    gv = [(hc.x, hc.y - ex * math.cos(2 * math.pi * i / n), hc.z + ey * math.sin(2 * math.pi * i / n)) for i in range(n)]
    gme = bpy.data.meshes.new("Vitre_hublot")
    gme.from_pydata(gv, [], [list(range(n))])
    glass = bpy.data.objects.new("Vitre_hublot", gme)
    col.objects.link(glass)
    gm = bpy.data.materials.new("Vitre_hublot")
    gm.use_nodes = True
    nt = gm.node_tree
    N, Lk = nt.nodes, nt.links
    N.clear()
    out = N.new("ShaderNodeOutputMaterial")
    em2 = N.new("ShaderNodeEmission")
    em2.inputs["Color"].default_value = (0.92, 0.91, 0.89, 1)
    em2.inputs["Strength"].default_value = 6.0
    tr2 = N.new("ShaderNodeBsdfTransparent")
    op = N.new("ShaderNodeValue"); op.name = "Opacite_vitre"; op.outputs[0].default_value = 1.0
    mx = N.new("ShaderNodeMixShader")
    Lk.new(op.outputs[0], mx.inputs[0])
    Lk.new(tr2.outputs[0], mx.inputs[1])
    Lk.new(em2.outputs[0], mx.inputs[2])
    Lk.new(mx.outputs[0], out.inputs["Surface"])
    gme.materials.append(gm)

    # ces surfaces ne doivent ni éclairer ni se refléter : visibles par la caméra seulement
    for ob in (photo, glass):
        for attr in ("visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter", "visible_shadow"):
            setattr(ob, attr, False)
    return col, m, gm, photo, glass


# ---------------------------------------------------------------- animation relevée
def keyframe_value(node, value, frame):
    node.outputs[0].default_value = value
    node.outputs[0].keyframe_insert("default_value", frame=frame)


def animate(sc, bake, root, fans, lights, mats, cabin_parts):
    col, photo_mat, glass_mat, photo, glass = cabin_parts
    cams = {}
    for tag in ("16x9", "9x16"):
        cd = bpy.data.cameras.new("CAM_" + tag)
        cd.sensor_fit = "VERTICAL"
        cd.sensor_height = 24.0
        cd.clip_start = 0.02
        cd.clip_end = 150000
        ob = bpy.data.objects.new("CAM_" + tag, cd)
        ob.rotation_mode = "QUATERNION"
        sc.collection.objects.link(ob)
        frames = bake[tag]["frames"]
        for i, f in enumerate(frames):
            fr = i + 1
            ob.location = t2b(f["cam"])
            x, y, z, w = f["q"]
            ob.rotation_quaternion = CQ @ Quaternion((w, x, y, z))
            ob.keyframe_insert("location", frame=fr)
            ob.keyframe_insert("rotation_quaternion", frame=fr)
            cd.lens = 12.0 / math.tan(math.radians(f["fov"]) / 2)
            cd.keyframe_insert("lens", frame=fr)
        cams[tag] = ob
        linear_fcurves(ob)
        linear_fcurves(cd)
    sc.camera = cams["16x9"]

    # jet (le mouvement ne dépend pas du format)
    root.rotation_mode = "QUATERNION"
    frames = bake["16x9"]["frames"]
    bright = photo_mat.node_tree.nodes["Luminosite_cabine"]
    opac = glass_mat.node_tree.nodes["Opacite_vitre"]
    strobe_w = mats["feu_blanc_em"]
    strobe_r = mats["feu_anticollision_em"]
    for i, f in enumerate(frames):
        fr = i + 1
        t = 2.0 + i / FPS
        Mt = Matrix.Translation(f["jet"]) @ Euler(f["jr"], "XYZ").to_matrix().to_4x4()
        Mb = C @ Mt @ C.inverted()
        loc, rot, _ = Mb.decompose()
        root.location = loc
        root.rotation_quaternion = rot
        root.keyframe_insert("location", frame=fr)
        root.keyframe_insert("rotation_quaternion", frame=fr)
        keyframe_value(bright, f["photo"], fr)
        keyframe_value(opac, f["glass"], fr)
        for ob in (photo, glass):
            ob.hide_render = not f["cabin"]
            ob.keyframe_insert("hide_render", frame=fr)
        on = (t % 1.3) < 0.08
        strobe_w.inputs["Strength"].default_value = 300.0 if on else 0.0
        strobe_w.inputs["Strength"].keyframe_insert("default_value", frame=fr)
        on2 = ((t + 0.65) % 1.3) < 0.08
        strobe_r.inputs["Strength"].default_value = 200.0 if on2 else 0.0
        strobe_r.inputs["Strength"].keyframe_insert("default_value", frame=fr)
    linear_fcurves(root)
    for m in (photo_mat, glass_mat):
        linear_fcurves(m.node_tree)
    for ob in (photo, glass):
        ad = ob.animation_data
        for fc in fcurves_of(ad.action):
            for k in fc.keyframe_points:
                k.interpolation = "CONSTANT"
    for key in ("feu_blanc", "feu_anticollision"):
        ad = mats[key].node_tree.animation_data
        for fc in fcurves_of(ad.action):
            for k in fc.keyframe_points:
                k.interpolation = "CONSTANT"

    # soufflantes : rotation rapide (floue avec le flou de mouvement)
    for fobj in fans:
        fobj.rotation_mode = "XYZ"
        for fr in (1, N_FRAMES):
            fobj.rotation_euler = (0, fr * 2.6, 0)
            fobj.keyframe_insert("rotation_euler", frame=fr)
        linear_fcurves(fobj)
    return cams


# ---------------------------------------------------------------- rendu
def render_settings(sc):
    sc.render.engine = "CYCLES"
    sc.render.fps = FPS
    sc.frame_start = 1
    sc.frame_end = N_FRAMES
    sc.render.resolution_x = 1920
    sc.render.resolution_y = 1080
    sc.render.resolution_percentage = 100
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 0.5
    cy = sc.cycles
    cy.device = "GPU"
    cy.samples = 256
    cy.use_adaptive_sampling = True
    cy.adaptive_threshold = 0.02
    cy.use_denoising = True
    cy.max_bounces = 12
    cy.volume_bounces = 4
    cy.glossy_bounces = 4
    cy.transparent_max_bounces = 8
    for k, v in (("volume_step_rate", 2.0), ("volume_max_steps", 512), ("volume_preview_step_rate", 4.0)):
        if hasattr(cy, k):
            setattr(cy, k, v)
    vs = sc.view_settings
    vs.view_transform = "AgX"
    looks = [i.identifier for i in vs.bl_rna.properties["look"].enum_items]
    for want in ("AgX - Medium High Contrast", "Medium High Contrast"):
        if want in looks:
            vs.look = want
            break
    vs.exposure = 0.0
    sc.render.image_settings.file_format = "PNG"
    sc.render.film_transparent = False


def main():
    out, tex = args()
    sc = reset()
    render_settings(sc)
    mats = materials(tex)
    jet_col = bpy.data.collections.new("Jet_G700")
    sc.collection.children.link(jet_col)
    root, fans, lights = g700.build(jet_col, mats)
    world_and_sun(sc)
    clouds(sc)
    haze(sc)
    cab = cabin(sc)
    with open(os.path.join(HERE, "camera_bake.json")) as fh:
        bake = json.load(fh)
    animate(sc, bake, root, fans, lights, mats, cab)
    # repères de montage : les 7 moments du storyboard (vidéo de 10 s)
    for name, sec in (("K1 cabine", 0.0), ("K2 hublot", 1.5), ("K3 le jet arrive", 3.2), ("K4 cockpit", 4.8),
                      ("K5 reacteur droit", 6.5), ("K6 empennage", 7.7), ("K7 le jet s'eloigne", 9.97)):
        sc.timeline_markers.new(name, frame=1 + round(sec * FPS))
    sc.frame_set(1)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True)
    print("OK", out)


if __name__ == "__main__":
    main()
