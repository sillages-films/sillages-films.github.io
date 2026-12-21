"""Profil du fuselage (numpy seul), partagé par g700.py (géométrie) et livree.py (peinture).

s : abscisse le long du fuselage, 0 à la pointe du nez, L à la pointe arrière.
Chaque section est une super-ellipse d'exposant E : x = w cos^(2/E), z = zc + hh sin^(2/E).
"""
import numpy as np

L = 33.0     # longueur du fuselage
R = 1.40     # rayon du tronçon cylindrique
E = 2.15     # exposant de la super-ellipse (un peu plus « carré » qu'un cercle)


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


def surface_z(s, theta):
    """Hauteur z du point de la peau à l'abscisse s et à l'angle theta (0 = flanc droit, pi/2 = dessus)."""
    top, bot, _ = fuselage_profile(s)
    zc, hh = (top + bot) / 2, (top - bot) / 2
    sn = np.sin(theta)
    return zc + hh * np.sign(sn) * np.abs(sn) ** (2 / E)
