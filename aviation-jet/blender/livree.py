"""Livrée du fuselage dessinée par code (numpy seul, utilisable dans le Python de Blender).

Inspirée de la photo du G700 : nez et dessus du cockpit bleu nuit presque noir, qui s'effile
vers l'arrière sur le dos ; filet sombre et filet argent sous les hublots, qui remontent vers
les réacteurs ; hublots ovales Gulfstream. Aucun texte, logo ni immatriculation.

Repère de la texture (UV du fuselage, voir g700.py) :
  u = angle autour du fuselage / 2 pi (0 = flanc droit, 0,25 = dessus, 0,5 = flanc gauche, 0,75 = dessous)
  v = 1 - s / L (v = 1 au nez)
"""
import numpy as np

L = 33.0
R = 1.40

BLANC = np.array([0.86, 0.865, 0.86])      # linéaire
NUIT = np.array([0.010, 0.013, 0.022])     # bleu nuit très sombre
FILET = np.array([0.012, 0.015, 0.024])
ARGENT = np.array([0.42, 0.44, 0.46])
CADRE = np.array([0.55, 0.57, 0.60])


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

    # --- calotte sombre du nez : couvre la pointe, descend sous le pare-brise, puis remonte en pointe sur le dos
    capA = np.where(s < 1.2, 2.35,
           np.where(s < 4.5, lerp(2.35, 1.78, smooth(s, 1.2, 4.5)),
           np.where(s < 6.2, lerp(1.78, 1.10, smooth(s, 4.5, 6.2)),
           np.where(s < 10.0, 1.10,
                    1.10 * (1 - smooth(s, 10.0, 15.5)) ** 0.9))))
    cap = (1 - smooth(a, capA - px_a, capA + px_a)) * smooth(capA, 0, 2 * px_a)
    dark = np.maximum(dark, cap)

    # --- filet sombre puis filet argent, sous les hublots, remontant vers l'arrière
    stA = lerp(1.98, 1.50, smooth(s, 6.0, 25.0))
    w1 = 0.030 + 0.012 * smooth(s, 4.0, 12.0)
    taper = smooth(s, 3.2, 5.0) * (1 - smooth(s, 24.0, 25.2))
    filet = band(a, stA - w1, stA + w1, px_a) * taper
    dark = np.maximum(dark, filet)
    g0 = stA + w1 + 0.035
    argent = band(a, g0, g0 + 0.022, px_a) * smooth(s, 5.5, 7.0) * (1 - smooth(s, 23.6, 24.8))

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
        seams = np.maximum(seams, ring * 0.6)

    # --- pare-brise et vitres latérales du cockpit (dans la calotte sombre), cadres argent
    def quad(pts):
        """pts : 4 sommets (a, s) dans l'ordre ; renvoie un masque adouci."""
        m = np.ones(U.shape, np.float32)
        P = np.array(pts, dtype=float)
        sgn = None
        for k in range(4):
            (a0, s0), (a1, s1) = P[k], P[(k + 1) % 4]
            # distance signée au côté, en mètres (a converti en longueur d'arc)
            ex, ey = (s1 - s0), (a1 - a0) * R
            ln = np.hypot(ex, ey)
            dist = ((s - s0) * ey - (a - a0) * R * ex) / ln
            if sgn is None:
                c = P.mean(axis=0)
                sgn = np.sign((c[1] - s0) * ey - (c[0] - a0) * R * ex)
            m = m * smooth(dist * sgn, -0.004, 0.004)
        return m

    def frame(pts, width=0.035):
        inner = quad(pts)
        P = np.array(pts, dtype=float)
        c = P.mean(axis=0)
        big = [(c[0] + (p[0] - c[0]) * 1 + np.sign(p[0] - c[0]) * width / R, c[1] + (p[1] - c[1]) + np.sign(p[1] - c[1]) * width) for p in P]
        return inner, np.clip(quad(big) - inner, 0, 1)

    panes = [
        [(0.06, 3.55), (0.80, 3.95), (0.88, 4.75), (0.06, 4.55)],   # pare-brise
        [(0.98, 4.10), (1.36, 4.40), (1.33, 5.30), (0.98, 5.05)],   # vitre latérale avant
        [(1.02, 5.42), (1.30, 5.55), (1.28, 6.10), (1.02, 6.02)],   # vitre latérale arrière
    ]
    for pane in panes:
        g, fr = frame(pane)
        glass = np.maximum(glass, g)
        col = col * (1 - fr[..., None]) + CADRE * fr[..., None]

    # --- porte d'entrée (côté gauche, derrière le cockpit) : simple joint
    left = side < 0
    door_s0, door_s1 = 6.45, 7.40
    door_a0, door_a1 = 0.80, 2.02
    inside = (s > door_s0) & (s < door_s1) & (a > door_a0) & (a < door_a1)
    edge = inside & ((s - door_s0 < 0.012) | (door_s1 - s < 0.012) | (a - door_a0 < 0.009) | (door_a1 - a < 0.009))
    seams = np.maximum(seams, (edge & left).astype(np.float32))
    # joint de la porte : fin trait gris
    jt = seams[..., None] * 0.35
    col = col * (1 - jt) + np.array([0.25, 0.26, 0.27]) * jt

    # la vitre ne doit pas garder la couleur de la peinture
    col = col * (1 - glass[..., None]) + np.array([0.004, 0.005, 0.007]) * glass[..., None]

    rgba = np.ones(U.shape + (4,), np.float32)
    rgba[..., :3] = col
    masks = np.ones(U.shape + (4,), np.float32)
    masks[..., 0] = glass
    masks[..., 1] = np.maximum(dark, glass * 0)
    masks[..., 2] = seams
    return rgba, masks
