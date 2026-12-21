"""Livrée du fuselage dessinée par code (numpy seul, utilisable dans le Python de Blender).

Inspirée de la photo du G700 : nez et dessus du cockpit bleu nuit presque noir, qui s'effile
vers l'arrière sur le dos ; filet sombre et filet argent sous les hublots, qui remontent vers
les réacteurs ; hublots ovales Gulfstream. Aucun texte, logo ni immatriculation.

Repère de la texture (UV du fuselage, voir g700.py) :
  u = angle autour du fuselage / 2 pi (0 = flanc droit, 0,25 = dessus, 0,5 = flanc gauche, 0,75 = dessous)
  v = 1 - s / L (v = 1 au nez)
"""
import numpy as np

from profil import L, R, surface_z

BLANC = np.array([0.86, 0.865, 0.86])      # linéaire
NUIT = np.array([0.010, 0.013, 0.022])     # bleu nuit très sombre
FILET = np.array([0.012, 0.015, 0.024])
ARGENT = np.array([0.42, 0.44, 0.46])
CADRE = np.array([0.55, 0.57, 0.60])
CADRE_COCKPIT = np.array([0.50, 0.52, 0.55])
VITRE = np.array([0.035, 0.050, 0.058])   # verre teinté, un peu plus clair que la peinture


def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def generate(size_u=4096, size_s=4096):
    """Renvoie (couleur RGBA float32 [H, W, 4], masques RGBA float32 [H, W, 4]).
    Masques : R = vitre (hublots, pare-brise), G = peinture sombre, B = joints (porte, cadres)."""
    u = (np.arange(size_u) + 0.5) / size_u
    v = (np.arange(size_s) + 0.5) / size_s
    U, V = np.meshgrid(u, v)                 # ligne 0 = v petit = queue (Blender lit les images de bas en haut)
    th = U * 2 * np.pi
    s = (1 - V) * L
    # angle depuis le dessus (0) jusqu'au dessous (pi), et côté (+1 droit, -1 gauche)
    a = np.abs(np.angle(np.exp(1j * (th - np.pi / 2))))
    side = np.where(np.cos(th) >= 0, 1.0, -1.0)
    # demi-pixel en angle : sert à l'anticrénelage des bords
    px_a = 2 * np.pi / size_u
    px_s = L / size_s

    def band(x, lo, hi, soft):
        return smooth(x, lo - soft, lo + soft) * (1 - smooth(x, hi - soft, hi + soft))

    col = np.empty(U.shape + (3,), np.float32)
    col[:] = BLANC
    dark = np.zeros(U.shape, np.float32)

    # Les limites de la peinture sont des droites vues de profil (comme sur la photo) :
    # on travaille donc avec la hauteur z réelle de chaque point de la peau.
    z = surface_z(s, th)
    px_z = 0.006                                 # adoucissement des bords (m)

    def above(line_z):
        return smooth(z, line_z - px_z, line_z + px_z)

    def zline(s0, z0, s1, z1):
        return z0 + (z1 - z0) * (s - s0) / (s1 - s0)

    # --- calotte sombre : tout ce qui est au-dessus d'une droite qui part de la pointe du nez
    #     et rejoint le dos entre les hublots 4 et 5 (s = 13,1)
    CAP = (0.15, -0.50, 13.1, R + 0.02)
    cap = above(zline(*CAP)) * (1 - smooth(s, CAP[2] - 0.05, CAP[2] + 0.05))
    dark = np.maximum(dark, cap)

    # --- filet argent parallèle, juste sous la calotte, au-dessus des premiers hublots
    g_lo = zline(*CAP) - 0.150
    argent = above(g_lo) * (1 - above(g_lo + 0.07)) * smooth(s, 0.6, 1.4)

    # --- bande sombre : sort de l'emplanture de l'aile et monte jusqu'au bas de l'entrée du réacteur,
    #     en s'élargissant ; filet argent juste dessous
    B0, B1 = (10.6, -0.66), (23.35, 0.22)
    bz = zline(B0[0], B0[1], B1[0], B1[1])
    bw = 0.07 + 0.21 * smooth(s, B0[0], B1[0])
    span = smooth(s, B0[0], B0[0] + 0.6) * (1 - smooth(s, B1[0] - 0.05, B1[0] + 0.15))
    sides = smooth(np.abs(np.cos(th)), 0.15, 0.3)
    bande = above(bz - bw / 2) * (1 - above(bz + bw / 2)) * span * sides
    dark = np.maximum(dark, bande)
    fil = above(bz - bw / 2 - 0.075) * (1 - above(bz - bw / 2 - 0.045)) * span * sides
    argent = np.maximum(argent, fil)

    col = col * (1 - dark[..., None]) + NUIT * dark[..., None]
    col = col * (1 - argent[..., None]) + ARGENT * argent[..., None]

    glass = np.zeros(U.shape, np.float32)
    seams = np.zeros(U.shape, np.float32)

    # --- hublots ovales (10 par côté, plus larges que hauts)
    arc = a * R                               # distance en mètres le long de la peau depuis le dessus
    arc_c = (np.pi / 2 - 0.22) * R            # centre un peu au-dessus de l'équateur
    for i in range(10):
        sc = 8.45 + i * 1.34
        d = ((s - sc) / 0.37) ** 2 + ((arc - arc_c) / 0.28) ** 2
        rim = 1.0 + 0.13
        glass = np.maximum(glass, 1 - smooth(d, 1 - 0.04, 1 + 0.04))
        ring = (1 - smooth(d, rim - 0.05, rim + 0.05)) * smooth(d, 1 - 0.04, 1 + 0.04)
        seams = np.maximum(seams, ring)

    # --- pare-brise et vitres latérales du cockpit (dans la calotte sombre), cadres argent
    def quad_sd(pts):
        """Distance signée (m) au quadrilatère convexe pts [(a, s), ...] : positive à l'intérieur."""
        P = np.array(pts, dtype=float)
        c = P.mean(axis=0)
        sd = None
        for k in range(4):
            (a0, s0), (a1, s1) = P[k], P[(k + 1) % 4]
            ex, ey = (s1 - s0), (a1 - a0) * R
            ln = np.hypot(ex, ey)
            dist = ((s - s0) * ey - (a - a0) * R * ex) / ln
            sgn = np.sign((c[1] - s0) * ey - (c[0] - a0) * R * ex)
            dist = dist * sgn
            sd = dist if sd is None else np.minimum(sd, dist)
        return sd

    # pare-brise et vitres latérales, entièrement dans la calotte sombre, cadres argent
    panes = [
        [(0.05, 3.35), (0.80, 3.80), (0.92, 4.85), (0.05, 4.55)],   # pare-brise (un de chaque côté de l'axe)
        [(0.98, 3.95), (1.22, 4.25), (1.20, 5.15), (0.98, 4.95)],   # vitre latérale
    ]
    for pane in panes:
        sd = quad_sd(pane)
        g = smooth(sd, -0.004, 0.004)
        fr = np.clip(smooth(sd, -0.036, -0.028) - g, 0, 1)
        glass = np.maximum(glass, g)
        col = col * (1 - fr[..., None]) + CADRE_COCKPIT * fr[..., None]

    # --- porte d'entrée (côté gauche, derrière le cockpit) : simple joint
    left = side < 0
    door_s0, door_s1 = 6.45, 7.40
    door_a0, door_a1 = 0.85, 2.25
    inside = (s > door_s0) & (s < door_s1) & (a > door_a0) & (a < door_a1)
    edge = inside & ((s - door_s0 < 0.03) | (door_s1 - s < 0.03) | (a - door_a0 < 0.022) | (door_a1 - a < 0.022))
    seams = np.maximum(seams, (edge & left).astype(np.float32))
    # joints (porte, cadres des hublots) : fin trait argent, visible sur le blanc comme sur le bleu nuit
    jt = seams[..., None] * 0.8
    col = col * (1 - jt) + CADRE * jt

    # la vitre ne doit pas garder la couleur de la peinture
    col = col * (1 - glass[..., None]) + VITRE * glass[..., None]

    rgba = np.ones(U.shape + (4,), np.float32)
    rgba[..., :3] = col
    masks = np.ones(U.shape + (4,), np.float32)
    masks[..., 0] = glass
    masks[..., 1] = np.maximum(dark, glass * 0)
    masks[..., 2] = seams
    return rgba, masks


def lettrage_g700(width=2048, height=440):
    """Inscription « G700 » de la dérive, en trait fin géométrique (dessinée ici, sans police).
    Renvoie un tableau float32 [height, width] : 1 = encre. Ligne 0 = bas de l'image (repère Blender)."""
    H = 1.0                       # hauteur des capitales
    sw = 0.085                    # épaisseur du trait
    pad = 0.12
    # glyphes : (largeur, fonction distance(x, y) au trait, repère local du glyphe)
    def d_arc(x, y, cx, cy, rx, ry, a0, a1):
        ang = np.arctan2((y - cy) / ry, (x - cx) / rx)
        ang = np.where(ang < 0, ang + 2 * np.pi, ang)
        inside = (ang >= a0) & (ang <= a1)
        r = np.hypot((x - cx) / rx, (y - cy) / ry)
        d = np.abs(r - 1) * min(rx, ry)
        # extrémités de l'arc
        e = []
        for a in (a0, a1):
            ex, ey = cx + rx * np.cos(a), cy + ry * np.sin(a)
            e.append(np.hypot(x - ex, y - ey))
        return np.where(inside, d, np.minimum(*e))

    def d_seg(x, y, x0, y0, x1, y1):
        vx, vy = x1 - x0, y1 - y0
        t = np.clip(((x - x0) * vx + (y - y0) * vy) / (vx * vx + vy * vy), 0, 1)
        return np.hypot(x - (x0 + t * vx), y - (y0 + t * vy))

    r = (H - sw) / 2
    glyphs = [
        (1.10, lambda x, y: np.minimum(d_arc(x, y, 0.55, 0.5, 0.55 - sw / 2, r, np.radians(38), np.radians(360)),
                                       d_seg(x, y, 0.58, 0.5, 1.10 - sw / 2, 0.5))),
        (0.86, lambda x, y: np.minimum(d_seg(x, y, 0.0 + sw / 2, H - sw / 2, 0.86 - sw / 2, H - sw / 2),
                                       d_seg(x, y, 0.86 - sw / 2, H - sw / 2, 0.30, sw / 2))),
        (1.08, lambda x, y: d_arc(x, y, 0.54, 0.5, 0.54 - sw / 2, r, 0, 2 * np.pi)),
        (1.08, lambda x, y: d_arc(x, y, 0.54, 0.5, 0.54 - sw / 2, r, 0, 2 * np.pi)),
    ]
    gaps = 0.16
    total = sum(g[0] for g in glyphs) + gaps * (len(glyphs) - 1) + 2 * pad
    scale = width / total                     # pixels par unité
    hh = H + 2 * pad
    yy, xx = np.mgrid[0:height, 0:width].astype(np.float32)
    X = xx / scale - pad
    Y = (yy / height) * hh - pad
    ink = np.zeros((height, width), np.float32)
    x0 = 0.0
    px = 1.0 / scale
    for wdt, f in glyphs:
        d = f(X - x0, Y)
        ink = np.maximum(ink, 1 - smooth(d, sw / 2 - px, sw / 2 + px))
        x0 += wdt + gaps
    return ink, total / hh               # encre, rapport largeur / hauteur de l'image
