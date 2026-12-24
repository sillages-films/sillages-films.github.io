# SILLAGES : le site

Site de SILLAGES, duo de filmmakers (Romeo et Valentin) : yacht, automobile, aviation privée.
En ligne : https://sillages-films.github.io (GitHub Pages, dépôt `sillages-films/sillages-films.github.io`, branche `main`).
Site statique : HTML, CSS et JS sans étape de build. Le réglage principal est dans `assets/js/config.js`.

Avant toute modification, lire `STANDARDS.md` : les objectifs chiffrés du site et la commande de test.

## Travail à deux

Romeo et Valentin ont chacun leur copie du dépôt sur leur Mac et travaillent tous les deux sur le site.

- Au début de chaque session, un hook récupère la dernière version (`git pull --ff-only`). S'il signale un échec, prévenir l'utilisateur avant de modifier quoi que ce soit.
- Quand l'utilisateur dit « publie » :
  1. vérifier le rendu dans l'aperçu ;
  2. `git pull` pour récupérer le travail de l'autre ;
  3. en cas de conflit, montrer les deux versions et laisser l'utilisateur choisir ;
  4. faire un commit au message clair, en français ;
  5. `git push`, puis vérifier que le site en ligne s'est mis à jour (1 à 2 minutes).
- Ne jamais forcer un push (`--force`) sans l'accord explicite de l'utilisateur : cela effacerait le travail de l'autre.

## Dépôt public : rien de privé

Le dépôt est public, sinon le site gratuit ne fonctionne pas. Tout ce qui est poussé ici est lisible par tous.

- Jamais de mot de passe, clé, contrat, devis, facture ni coordonnées de client.
- Jamais de musique sous droits (la piste TRON reste dans le dossier iCloud partagé).
- Le numéro WhatsApp est codé dans `config.js` (`whatsapp.code`, décodé dans `assets/js/i18n.js`). Ne jamais l'écrire en clair dans un fichier du dépôt.
- Vérifier qu'une photo ne contient pas de position GPS avant de l'ajouter.

## Charte

- Textes du site écrits au « nous » (« we » en anglais). Les visiteurs sont vouvoyés.
- Tout en capitales, police SILLAGES (A sans barre) pour le logo.
- Aucune ligne ni filet décoratif.
- Jamais de doré. Thème ardoise et monochrome : ardoise #3E4953, graphite #2A2826, papier #E8E7E3.
- Le menu montre le monogramme, pas le nom complet.
- La charte SILLAGES prime sur les règles génériques des outils de design.

## Ailleurs

- Motion design, charte complète, logos, police et rushs : dossier iCloud partagé **SILLAGES**. Avant de toucher à un projet de motion, noter son prénom dans `EN-COURS.md` à la racine de ce dossier.
