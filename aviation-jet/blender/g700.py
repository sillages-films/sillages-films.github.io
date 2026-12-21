"""Gulfstream G700 générique (sans texte, logo ni immatriculation), construit par code.

Repère Blender : Z vers le haut, nez vers +Y, aile droite vers +X. Unité : mètre.
Le fuselage va de y = +16,5 (nez) à y = -16,5 (cône de queue), comme la maquette Three.js,
pour que les cadrages de la caméra relevée restent identiques.

Dimensions de référence G700 : longueur 33,5 m, envergure 31,4 m, hauteur 7,8 m,
diamètre extérieur du fuselage environ 2,8 m.
"""
import math

import bpy
import bmesh  # noqa: E402  (après bpy)
import numpy as np

L = 33.0          # longueur du fuselage (pointe avant -> pointe arrière)
R = 1.40          # rayon du tronçon cylindrique
Y0 = L / 2        # y du nez


def y_of(s):
    """Abscisse s (0 au nez, L à la queue) -> y Blender."""
    return Y0 - s


# ---------------------------------------------------------------- fuselage
def _g(x, p):
    x = np.clip(x, 0.0, 1.0)
    return np.sin(np.pi / 2 * x) ** p


def fuselage_profile(s):
    """Renvoie (haut, bas, demi-largeur) de la section à l'abscisse s (tableaux numpy)."""
    s = np.asarray(s, dtype=float)
    top = np.full_like(s, R)
    bot = np.full_like(s, -R)
    w = np.full_like(s, R)
    # nez : pointe un peu sous l'axe, dessus qui remonte vers le pare-brise, menton plus court
    n = s < 9.0
    tip = -0.40
    top[n] = tip + (R - tip) * _g(s[n] / 8.6, 1.0)
    bot[n] = tip - (R + tip) * _g(s[n] / 6.4, 0.72)
    w[n] = R * _g(s[n] / 7.6, 0.85)
    # cône de queue : le dessous remonte fort, le dessus descend doucement
    t = s > 20.5
    k = (s[t] - 20.5) / (L - 20.5)
    top[t] = R - (R - 0.95) * k ** 2.4
    bot[t] = -R + (R + 0.62) * k ** 1.55
    w[t] = R * (1 - 0.86 * k ** 1.6)
    # fermeture propre de la pointe arrière (sortie APU)
    end = s > L - 0.35
    f = np.clip((L - s[end]) / 0.35, 0, 1) ** 0.5
    mid = (top[end] + bot[end]) / 2
    top[end] = mid + (top[end] - mid) * f
    bot[end] = mid + (bot[end] - mid) * f
    w[end] = w[end] * f
    return top, bot, w


def fuselage_mesh(n_around=160):
    # sections plus serrées au nez et à la queue
    u = np.linspace(0, 1, 420)
    s = L * (u - 0.10 * np.sin(2 * np.pi * u) / (2 * np.pi))
    s[0] = 0.0
    top, bot, w = fuselage_profile(s)
    zc = (top + bot) / 2
    hh = (top - bot) / 2
    th = np.linspace(0, 2 * np.pi, n_around, endpoint=False)
    # léger « carré » (super-ellipse) pour un fuselage moins tubulaire
    c, sn = np.cos(th), np.sin(th)
    e = 2.15
    cx = np.sign(c) * np.abs(c) ** (2 / e)
    sz = np.sign(sn) * np.abs(sn) ** (2 / e)
    verts = []
    for i in range(len(s)):
        y = y_of(s[i])
        for j in range(n_around):
            verts.append((w[i] * cx[j], y, zc[i] + hh[i] * sz[j]))
    faces = []
    for i in range(len(s) - 1):
        for j in range(n_around):
            a = i * n_around + j
            b = i * n_around + (j + 1) % n_around
            faces.append((a, b, b + n_around, a + n_around))
    me = bpy.data.meshes.new("G700_fuselage")
    me.from_pydata(verts, [], faces)
    # UV : u = angle autour (0 = flanc droit, 0,25 = dessus), v = abscisse
    uv = me.uv_layers.new(name="livree")
    loops_uv = np.zeros((len(me.loops), 2))
    for poly in me.polygons:
        for li, vi in zip(poly.loop_indices, poly.vertices):
            i, j = divmod(vi, n_around)
            jj = j
            # couture : faire tourner u jusqu'à 1 pour la dernière colonne
            if j == 0 and any((v % n_around) == n_around - 1 for v in poly.vertices):
                jj = n_around
            loops_uv[li] = (jj / n_around, 1 - s[i] / L)
    uv.data.foreach_set("uv", loops_uv.ravel())
    for p in me.polygons:
        p.use_smooth = True
    me.validate()
    return me


# ---------------------------------------------------------------- surfaces portantes
def airfoil(n=48, camber=0.0):
    """Profil NACA 4 chiffres, points de bord de fuite -> extrados -> bord d'attaque -> intrados."""
    beta = np.linspace(0, 2 * np.pi, n, endpoint=False)
    xc = 0.5 * (1 + np.cos(beta))
    yt = 5 * (0.2969 * np.sqrt(xc) - 0.1260 * xc - 0.3516 * xc ** 2 + 0.2843 * xc ** 3 - 0.1036 * xc ** 4)
    m, p = camber, 0.4
    yc = np.where(xc < p, m / p ** 2 * (2 * p * xc - xc ** 2), m / (1 - p) ** 2 * (1 - 2 * p + 2 * p * xc - xc ** 2))
    side = np.where(np.sin(beta) >= 0, 1.0, -1.0)
    return xc, yc + side * yt


def loft(name, sections, n=48, camber=0.0, close_root=True):
    """sections : liste de dicts {p: bord d'attaque (x,y,z), c: corde, t: épaisseur relative,
    a: roulis (0 = horizontal, pi/2 = vertical), sweep: direction de la corde (vecteur, défaut -Y)}.
    Ajoute un attribut 'corde' (0 au bord d'attaque, 1 au bord de fuite)."""
    xc, yy = airfoil(n, camber)
    verts, chord = [], []
    for S in sections:
        a = S.get("a", 0.0)
        nrm = np.array([-math.sin(a), 0.0, math.cos(a)])
        cd = np.array(S.get("dir", (0.0, -1.0, 0.0)), dtype=float)
        cd /= np.linalg.norm(cd)
        P = np.array(S["p"], dtype=float)
        for x, y in zip(xc, yy):
            verts.append(tuple(P + cd * x * S["c"] + nrm * y * S["t"] * S["c"]))
            chord.append(x)
    faces = []
    ns = len(sections)
    for i in range(ns - 1):
        for k in range(n):
            a = i * n + k
            b = i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    # bouts fermés par un éventail
    for idx, S in ((ns - 1, sections[-1]), (0, sections[0])):
        if idx == 0 and not close_root:
            continue
        cd = np.array(S.get("dir", (0.0, -1.0, 0.0)), dtype=float)
        cd /= np.linalg.norm(cd)
        ci = len(verts)
        verts.append(tuple(np.array(S["p"]) + cd * 0.4 * S["c"]))
        chord.append(0.4)
        for k in range(n):
            f = (idx * n + k, idx * n + (k + 1) % n, ci)
            faces.append(f if idx else f[::-1])
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    attr = me.attributes.new("corde", "FLOAT", "POINT")
    attr.data.foreach_set("value", chord)
    for p in me.polygons:
        p.use_smooth = True
    me.validate()
    return me


def mirror_mesh(me, name):
    """Copie miroir en X, faces retournées pour garder les normales vers l'extérieur."""
    m2 = me.copy()
    m2.name = name
    bm = bmesh.new()
    bm.from_mesh(m2)
    for v in bm.verts:
        v.co.x = -v.co.x
    bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    bm.to_mesh(m2)
    bm.free()
    return m2


def smooth_sections(ctrl, count):
    """Interpole des sections de contrôle (Catmull-Rom sur chaque grandeur) pour un loft lisse."""
    keys = ["p", "c", "t", "a"]
    arr = {k: np.array([np.atleast_1d(np.array(S[k], dtype=float)) for S in ctrl]) for k in keys}
    out = []
    m = len(ctrl)
    for i in range(count):
        u = i / (count - 1) * (m - 1)
        j = min(int(u), m - 2)
        t = u - j
        S = {}
        for k in keys:
            P = arr[k]
            p0 = P[max(j - 1, 0)]
            p1, p2 = P[j], P[j + 1]
            p3 = P[min(j + 2, m - 1)]
            v = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
            S[k] = tuple(v) if k == "p" else float(v[0])
        out.append(S)
    return out


def wing_sections():
    sweep = math.tan(math.radians(36.0))
    dih = math.radians(3.0)
    # (demi-envergure b depuis l'emplanture, corde, épaisseur)
    plan = [(0.0, 7.6, 0.135), (1.4, 6.6, 0.13), (2.8, 5.35, 0.12), (6.0, 4.0, 0.11),
            (10.0, 2.85, 0.10), (13.8, 1.85, 0.092)]
    ctrl = []
    for b, c, t in plan:
        ctrl.append({"p": (1.05 + b * math.cos(dih), 2.9 - b * sweep, -0.80 + b * math.sin(dih)), "c": c, "t": t, "a": dih})
    T = np.array(ctrl[-1]["p"])
    # winglet G700 : raccord courbe vers le haut, très incliné vers l'arrière
    for (dx, dy, dz), c, t, a in [((0.42, -0.40, 0.10), 1.80, 0.09, 0.45),
                                  ((0.66, -0.78, 0.42), 1.55, 0.09, 1.00),
                                  ((0.76, -1.20, 0.95), 1.25, 0.085, 1.32),
                                  ((0.80, -1.85, 1.75), 0.92, 0.08, 1.42),
                                  ((0.82, -2.45, 2.45), 0.62, 0.075, 1.45)]:
        ctrl.append({"p": tuple(T + np.array((dx, dy, dz))), "c": c, "t": t, "a": a})
    return smooth_sections(ctrl, 64)


def fin_sections():
    # dérive très flèchée, base noyée dans le cône de queue
    ctrl = [{"p": (0, -9.4, 0.6), "c": 5.6, "t": 0.11, "a": math.pi / 2},
            {"p": (0, -11.9, 3.0), "c": 4.0, "t": 0.11, "a": math.pi / 2},
            {"p": (0, -14.2, 5.3), "c": 3.0, "t": 0.10, "a": math.pi / 2},
            {"p": (0, -15.3, 6.45), "c": 2.7, "t": 0.10, "a": math.pi / 2}]
    return smooth_sections(ctrl, 24)


def stab_sections():
    ctrl = [{"p": (0.0, -15.2, 6.55), "c": 2.8, "t": 0.10, "a": math.radians(-1.5)},
            {"p": (2.6, -17.0, 6.63), "c": 2.05, "t": 0.095, "a": math.radians(-1.5)},
            {"p": (5.3, -18.8, 6.72), "c": 1.15, "t": 0.09, "a": math.radians(-1.5)}]
    return smooth_sections(ctrl, 16)


# ---------------------------------------------------------------- corps de révolution
def lathe(name, profile, segments=96, axis_dir=(0, -1, 0)):
    """profile : liste (rayon, distance le long de l'axe). Axe +distance = vers l'arrière (-Y)."""
    verts, faces = [], []
    n = len(profile)
    for r, d in profile:
        for j in range(segments):
            a = 2 * math.pi * j / segments
            verts.append((r * math.cos(a), -d, r * math.sin(a)))
    for i in range(n - 1):
        for j in range(segments):
            a = i * segments + j
            b = i * segments + (j + 1) % segments
            faces.append((a, a + segments, b + segments, b))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for p in me.polygons:
        p.use_smooth = True
    me.validate()
    return me


def nacelle_meshes():
    # nacelle Rolls-Royce Pearl : grosse entrée d'air, corps long, tuyère qui se resserre
    shell = [(0.66, 0.30), (0.70, 0.07), (0.76, 0.0), (0.83, 0.05), (0.87, 0.30), (0.89, 1.0),
             (0.88, 2.0), (0.84, 3.0), (0.76, 3.9), (0.66, 4.55), (0.60, 4.85), (0.57, 4.9), (0.54, 4.82)]
    lip = [(0.66, 0.30), (0.70, 0.07), (0.76, 0.0), (0.83, 0.05), (0.86, 0.22)]
    inner = [(0.66, 0.30), (0.64, 0.55)]
    plug = [(0.0, 5.55), (0.18, 5.35), (0.34, 4.95), (0.40, 4.6), (0.40, 4.3)]
    return {
        "shell": lathe("nacelle", shell, 128),
        "lip": lathe("levre", lip, 128),
        "inner": lathe("conduit", inner, 96),
        "plug": lathe("cone_tuyere", plug, 64),
    }


def fan_mesh(blades=22, r_hub=0.2, r_tip=0.63):
    bm = bmesh.new()
    for i in range(blades):
        a0 = 2 * math.pi * i / blades
        pts = []
        for k, r in enumerate(np.linspace(r_hub, r_tip, 8)):
            tw = math.radians(55 - 35 * k / 7)   # vrillage
            chord = 0.16 + 0.05 * k / 7
            a = a0 + 0.05 * k / 7
            c, s = math.cos(a), math.sin(a)
            for sgn in (-1, 1):
                off = sgn * chord / 2
                # bord de la pale : décalé en tangence (x,z) et en profondeur (y) selon le vrillage
                tx, tz = -s, c
                pts.append((r * c + tx * off * math.cos(tw), -off * math.sin(tw), r * s + tz * off * math.cos(tw)))
        vs = [bm.verts.new(p) for p in pts]
        for k in range(7):
            a, b, c2, d = vs[2 * k], vs[2 * k + 1], vs[2 * k + 3], vs[2 * k + 2]
            bm.faces.new((a, b, c2, d))
    me = bpy.data.meshes.new("soufflante")
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return me


def spinner_mesh():
    prof = [(0.0, -0.32), (0.08, -0.26), (0.15, -0.14), (0.2, 0.0), (0.21, 0.08)]
    return lathe("cone_entree", prof, 64)


def ellipsoid(name, center, radii, seg=64, rings=32):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=1.0)
    for v in bm.verts:
        v.co.x = v.co.x * radii[0] + center[0]
        v.co.y = v.co.y * radii[1] + center[1]
        v.co.z = v.co.z * radii[2] + center[2]
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    return me


# ---------------------------------------------------------------- assemblage
def build(collection, mats):
    """Crée le jet dans `collection`, parenté à un Empty 'JET'. mats : dict de matériaux."""
    root = bpy.data.objects.new("JET", None)
    root.empty_display_type = "ARROWS"
    root.empty_display_size = 4
    collection.objects.link(root)

    def add(name, me, mat, parent=root, loc=(0, 0, 0), rot=None):
        ob = bpy.data.objects.new(name, me)
        if mat is not None:
            me.materials.clear()
            me.materials.append(mat)
        ob.location = loc
        if rot is not None:
            ob.rotation_euler = rot
        ob.parent = parent
        collection.objects.link(ob)
        return ob

    add("Fuselage", fuselage_mesh(), mats["livree"])
    wing = loft("aile_droite", wing_sections(), n=56, camber=0.02)
    add("Aile_droite", wing, mats["aile"])
    add("Aile_gauche", mirror_mesh(wing, "aile_gauche"), mats["aile"])
    add("Derive", loft("derive", fin_sections(), n=48), mats["peinture"])
    stab = loft("stab_droit", stab_sections(), n=40)
    add("Stab_droit", stab, mats["peinture"])
    add("Stab_gauche", mirror_mesh(stab, "stab_gauche"), mats["peinture"])
    # carénage au sommet de la dérive (ogive avant + arrière)
    add("Ogive_derive", ellipsoid("ogive_derive", (0, -16.5, 6.70), (0.24, 2.2, 0.28)), mats["peinture_sombre"])
    # carénage ventral aile-fuselage
    add("Carenage_ventral", ellipsoid("carenage", (0, -0.2, -0.95), (1.30, 6.4, 0.62)), mats["peinture"])
    nac = nacelle_meshes()
    fan = fan_mesh()
    spin = spinner_mesh()
    fans = []
    for sx, tag in ((1, "droit"), (-1, "gauche")):
        e = bpy.data.objects.new(f"Reacteur_{tag}", None)
        e.location = (2.78 * sx, -6.85, 1.10)
        e.rotation_euler = (math.radians(-1.0), 0, math.radians(1.5 * sx))
        e.parent = root
        collection.objects.link(e)
        add(f"Nacelle_{tag}", nac["shell"], mats["nacelle"], e)
        add(f"Levre_{tag}", nac["lip"], mats["metal_poli"], e)
        add(f"Conduit_{tag}", nac["inner"], mats["metal_sombre"], e)
        add(f"Tuyere_{tag}", nac["plug"], mats["metal_sombre"], e)
        f = add(f"Soufflante_{tag}", fan, mats["titane"], e, loc=(0, -0.52, 0))
        add(f"Cone_{tag}", spin, mats["metal_poli"], f)
        fans.append(f)
        # mât (pylône) entre le fuselage et la nacelle
        py = loft(f"pylone_{tag}", [
            {"p": (0.95 * sx, -7.9, 1.05), "c": 3.1, "t": 0.10, "a": 0.0},
            {"p": (2.0 * sx, -8.1, 1.10), "c": 2.6, "t": 0.10, "a": 0.0},
        ], n=32)
        add(f"Pylone_{tag}", py, mats["peinture"])

    # feux de navigation
    lights = {}
    for name, loc, mat in (("Feu_gauche_rouge", (-15.15, -7.9, -0.05), "feu_rouge"),
                           ("Feu_droit_vert", (15.15, -7.9, -0.05), "feu_vert"),
                           ("Feu_queue_blanc", (0, -18.65, 6.8), "feu_blanc"),
                           ("Anticollision_ventral", (0, 0.5, -1.45), "feu_anticollision")):
        me = ellipsoid(name, (0, 0, 0), (0.06, 0.06, 0.06), 16, 8)
        lights[name] = add(name, me, mats[mat], loc=loc)
    return root, fans, lights
