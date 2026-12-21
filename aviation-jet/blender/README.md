# Jet G700 dans Blender

Reprise dans Blender de la scène validée (`../index.html`) : mêmes mouvements de caméra, même speed ramp, mêmes cadrages, mais avec un G700 modélisé, de vraies matières, un ciel physique et une mer de nuages en volume.

Tout est construit par code : on peut refaire le fichier `.blend` à tout moment, et chaque réglage est un nombre dans un script.

## Fichiers

| Fichier | Rôle |
|---|---|
| `build_scene.py` | Construit la scène et enregistre `SILLAGES_jet_G700.blend`. |
| `g700.py` | Le jet : fuselage, ailes et winglets, dérive en T, réacteurs, feux. |
| `livree.py` | La livrée (nez et dos bleu nuit, filets, hublots, pare-brise, porte). Aucun texte ni immatriculation. |
| `camera_bake.json` | Caméra et jet relevés image par image dans la scène Three.js (300 images, 16:9 et 9:16). Refait par `../tools/bake_camera.js`. |
| `render.py` | Rend une séquence PNG ou les 7 images clés, en 16:9 ou 9:16. |
| `planche.py` | Assemble les images clés en une planche (Pillow). |

Le `.blend` n'est pas dans le dépôt (fichier lourd, et il se refait en 1 minute).

## Construire

```bash
cd aviation-jet/blender
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python build_scene.py -- --out SILLAGES_jet_G700.blend
```

## Rendre

```bash
B=/Applications/Blender.app/Contents/MacOS/Blender
# 7 images clés, petite taille, pour contrôler
$B -b SILLAGES_jet_G700.blend --python render.py -- --format 16x9 --keys --scale 50 --samples 64 --out controle/16x9
# séquence complète (300 images) en 1920 × 1080, sur le GPU du Mac
$B -b SILLAGES_jet_G700.blend --python render.py -- --format 16x9 --out rendu/16x9
$B -b SILLAGES_jet_G700.blend --python render.py -- --format 9x16 --out rendu/9x16
```

Les images vont de `f0001.png` à `f0300.png` (30 i/s). La vidéo pour le scroll se fait ensuite comme les anciennes (`-g 1`, voir `../tools/render.sh`).

## Dans la scène

- Repère : Z vers le haut, nez du jet vers +Y. Le jet est l'Empty `JET` (tout y est rattaché).
- Caméras : `CAM_16x9` et `CAM_9x16`, une image clé par image (ne pas les retoucher à la main : refaire le relevé si la trajectoire change dans `index.html`).
- Repères de la timeline : K1 cabine (image 1), K2 hublot (46), K3 le jet arrive (97), K4 cockpit (145), K5 réacteur droit (196), K6 empennage (232), K7 le jet s'éloigne (300).
- Cabine : collection `Cabine` (photo du siège en émission, trou ovale, vitre lumineuse qui s'efface). Ces surfaces ne sont visibles que par la caméra.
- Ciel : texture de ciel physique (soleil bas à l'avant gauche, comme la maquette) + lampe `Soleil`.
- Nuages : objet `Mer_de_nuages` (volume, 60 km de côté, entre 260 et 620 m sous le jet), qui défile vers l'arrière à 60 m/s ; `Brume_horizon` fond les nuages lointains dans l'horizon.
- Rendu : Cycles, 256 échantillons adaptatifs, débruitage, flou de mouvement, AgX.

## Temps de rendu (mesuré le 21/12/2026)

Dans la cabine, une image 9:16 prend environ 16 min sur le Mac mini. Dès que les nuages en volume entrent dans le champ, le temps passe à plus d'une heure. Test sur le plan K3 (image 97), recadrage en pleine définition :

| Réglage | Temps | Écart avec 256 échantillons |
|---|---|---|
| 256 échantillons, seuil 0.02 (réglage complet) | 100 % | — |
| `--samples 128 --seuil 0.03` | 53 % | invisible |
| `--samples 64 --seuil 0.04` | 27 % | invisible en image fixe |
| 128 échantillons et 2 rebonds de volume | 43 % | nuages nettement plus sombres : à éviter |

Le pas de calcul des volumes (`volume_step_rate`) ne change rien dans Blender 5.3.
