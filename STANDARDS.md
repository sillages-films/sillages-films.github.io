# Standards du site

Validés par Valentin le 24.12.2026. Un test ne se désactive pas et ne s'allège pas pour faire passer une modification.

```bash
node tests/parcours.mjs
```

Rien à installer : Node 22 ou plus, et Chrome. `--seul 3` lance un seul parcours, `--dossier ../v3` teste un autre dossier.
`node tests/lecture.mjs bandes` (ou `menu`, `suivant`) vérifie que la vidéo d’ouverture de Yacht et d’Automobile joue après chaque passage.

| Axe | Règle |
|---|---|
| Qualité | Les 8 parcours essentiels passent, sur téléphone et sur ordinateur |
| Qualité | Aucune erreur de script, aucun fichier manquant |
| Qualité | Tout bouton et tout lien du téléphone fait au moins 44 px de côté |
| Qualité | Contraste de 4,5 pour 1 au moins pour les textes ; tout est utilisable au clavier ; les animations réduites sont respectées |
| Qualité | Tourner le téléphone ou revenir en arrière ne fait rien perdre |
| Sécurité | Aucun secret, aucun numéro en clair, aucune position GPS dans les fichiers |
| Sécurité | Chaque page garde sa protection (CSP), sans script en ligne |
| Sécurité | Aucune bibliothèque avec une faille connue |
| Vitesse | Ouverture sur ordinateur : 5 % d'images sautées au plus, 12 Mo au plus en 9 s |
| Vitesse | Accueil sur téléphone : 3 Mo au plus en 9 s ; contenu principal d'un univers en 2,5 s au plus |
| Vitesse | Scène 3D au défilement : 55 images par seconde au moins, 6 Mo au plus |

Règle à retenir : **un seul film joue à la fois à l'écran.** Avec deux films de 30 images par seconde, Chrome ralentit toute la page à 30.
