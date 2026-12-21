# Jet privé, scène 3D au scroll : passation

Ce dossier sert de base au plan d'ouverture du site : on part de la cabine d'un jet privé, on traverse le hublot, un second jet arrive, la caméra en fait le tour, puis il s'éloigne. La même scène sert aussi de vidéo de référence (10 s) pour un générateur vidéo (Muse, Gemini/Veo, Flow).

Emplacement : dossier `aviation-jet/` sur la branche `claude/private-jet-3d-animation-tgw2yl` (hors du site en ligne tant qu'elle n'est pas fusionnée dans `main`).

Tout est en code local : Three.js r170 (copié dans `vendor/`), Chromium headless pour le rendu image par image, ffmpeg pour l'encodage. Aucun service payant n'a été utilisé.

## Fichiers

| Fichier | Rôle |
|---|---|
| `index.html` | **La scène validée** (style « maquette » sans textures). Une seule page, ES module, aucune dépendance hors `vendor/`. |
| `interior-flipped.jpg` | Photo du siège retournée horizontalement (demande client). |
| `interior-extended.jpg` | Même photo, bords prolongés (flou + assombri) pour que le cadrage large ne montre pas de vide. C'est celle que la scène charge. |
| `jet-10s-16x9.mp4`, `jet-10s-9x16.mp4` | Vidéos de référence 10 s, 30 i/s (crf 17). |
| `jet-10s-*-scroll.mp4` | Mêmes vidéos en « tout intra » (`-g 1`) : chaque image est une image clé, pour piloter la vidéo au scroll sans saccade. |
| `muse/STORYBOARD-10s.jpg` | Storyboard 7 images avec minutage. |
| `muse/16x9/`, `muse/9x16/` | Les 7 images clés K1 à K7. |
| `muse/PROMPT-GEMINI.txt` | Prompt prêt à coller (Gemini / Veo / Muse). |
| `tools/` | Scripts de rendu et de mesure (voir plus bas). |
| `blender/` | **Reprise dans Blender** (21.12.2026) : G700 modélisé, ciel physique, nuages en volume, même caméra relevée image par image. Voir `blender/README.md`. |
| `tools/bake_camera.js` | Relève caméra et jet image par image pour Blender (`window.state()` en mode rendu). |
| `v2.html` + `vendor/addons/` | Version texturée (nuages volumétriques, bloom). **Rejetée par le client**, gardée pour mémoire. |

## Lancer la scène

```bash
cd aviation-jet
python3 -m http.server 8765
# ouvrir http://localhost:8765/index.html et faire défiler
```

Un serveur est nécessaire (module ES + chargement de texture), un double-clic sur le fichier ne suffit pas.

## Où modifier quoi (dans `index.html`)

- **Trajectoire caméra** : `buildKeys()`, tableau `keys`. Chaque clé a `p` (progression 0 à 1 de la scène), `pos` (position caméra), `tgt` (point visé), `fov`. Positions et visées sont interpolées par deux splines Catmull-Rom centripètes ; `cameraAt()` adoucit chaque segment.
  - Repère : le jet est à l'origine, nez vers −z (nez à z ≈ −16,5, queue à z ≈ +19,7, envergure ±16). La cabine et le hublot (`HOLE`) sont vers x ≈ −48, on regarde vers +x.
  - Garder les distances visée-caméra du même ordre d'une clé à l'autre : un saut de distance fait tourner la caméra par à-coups.
- **Speed ramp** : `STOPS` (arrêts : `p` visé, `h` part du scroll, `d` glissement autour de l'arrêt) et `MOVES` (part du scroll de chaque transition). Courbe monotone (Hermite Fritsch-Carlson), donc jamais de retour en arrière au scroll.
- **Arrivée du jet** : `const arrive = band(p, 0.12, 0.36)` dans `update()`. Le jet vient de z = +110 et s'arrête à l'origine.
- **Départ final** : `const depart = ...band(p, 0.84, 1.0)`.
- **Traversée du hublot** : `reveal = band(p, 0.04, 0.15)` (la vitre blanche s'efface, la cabine s'assombrit). Pas de flash blanc, à la demande du client.
- **Vertical (9:16)** : facteur `portrait` dans `update()` élargit le champ hors de la cabine, et un peu plus pendant l'arrivée pour que le jet soit entier.
- **Hauteur de scroll** : `#track{height:420vh}` dans le CSS.
- **Livrée** : `fuselageTexture()` (nez bleu nuit, filets anthracite et argent, hublots ovales). Volontairement **aucun texte, logo ni immatriculation** (marque et immatriculation réelles).
- **Libellés** à l'écran : `SHOW_LABELS` et `LABELS`.

## Rendre les vidéos

Prérequis : Node avec `playwright` (Chromium), ffmpeg, python3.

```bash
cd aviation-jet
bash tools/render.sh      # vidéos 16:9 et 9:16, versions scroll, images clés dans muse/
```

Le mode rendu est activé par `window.RENDER_MODE = true` (injecté par les scripts). La page expose alors :
- `renderAt(scroll, t)` : rend l'image correspondant à une position de scroll (passe par la speed ramp) ;
- `renderP(p, t)` : rend directement la progression `p` ;
- `camDir()`, `dbg()` : direction caméra, positions caméra/jet et boîte englobante du jet.

Autres scripts (serveur lancé sur le port 8765) :
- `tools/stills.js W H dossier p1 p2 …` : images fixes à des progressions données ;
- `tools/angvel.js` : vitesse de rotation caméra en degrés par image (vidéo de 300 images). Sert à repérer les à-coups ;
- `tools/rel.js` : position de la caméra par rapport au jet. Sert à vérifier que la caméra ne recule pas le long de l'avion ;
- `tools/box.js` : dimensions du jet.

Le storyboard se refait avec ImageMagick `montage` à partir de `muse/16x9/K*.jpg` (2 colonnes, 4 lignes, libellés avec minutage).

## Minutage actuel (vidéo de 10 s)

| Moment | Temps |
|---|---|
| Cabine | 0 s |
| Hublot | 1,5 s |
| Le jet entre dans le plan | ≈ 2,1 s |
| Le jet arrive, entier | 3,2 s |
| Cockpit (avant gauche) | 4,8 s |
| Passage devant le nez | 5,6 s |
| Réacteur droit | 6,5 s |
| Empennage en T | 7,6 s |
| La caméra recule, le jet s'éloigne | 7,6 à 10 s |

Si on change `STOPS` ou `MOVES`, ces temps changent : les recalculer en inversant la ramp (ou en lisant les images de la vidéo).

## Historique des décisions client

1. Photo du siège retournée. Départ plus loin pour bien voir le siège.
2. Speed ramp : lent sur chaque détail, rapide entre, scroll plus court, pas d'effet de tournis.
3. Version texturée testée puis **rejetée** : « reprendre vraiment le même style qu'avant ». On garde seulement les couleurs de la livrée.
4. Coupe à 10 s (limite du générateur) : suppression de l'arrêt sur le winglet, passage direct du cockpit au réacteur, plan final plus large qui montre le jet partir.
5. Tour complet de l'avion : accent sur le réacteur de l'autre côté (droit).
6. Suppression du flash blanc après le hublot.
7. Suppression du passage où la caméra repartait vers l'arrière (aile) avant le cockpit.
8. Virage après le hublot adouci (pic de rotation passé de 10,8° à 1,8° par image).
9. Arrivée refaite : caméra presque fixe qui descend légèrement, le jet entre dans le plan et s'arrête entier, puis la caméra va directement au cockpit sans reculer. En 9:16, le jet est entier pendant l'arrêt.

## Pistes ouvertes

- Génération du plan final : prompt dans `muse/PROMPT-GEMINI.txt`. Si le générateur ne suit pas la vidéo de référence, générer en deux morceaux (K1 → K3, puis K3 → K7) avec images de début et de fin, puis monter.
- En 9:16 le jet paraît petit pendant l'arrêt sur l'arrivée (36 m de long dans un cadre étroit). Alternative : le garder plus grand en acceptant que la queue soit légèrement coupée.
- Intégration site : soit la scène `index.html` en direct (WebGL), soit la vidéo `-scroll.mp4` pilotée par le scroll (plus sûr sur les vieux téléphones).
