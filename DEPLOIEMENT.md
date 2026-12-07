# nns — hébergement sur GitHub Pages

| | |
|---|---|
| Adresse publique | https://maximevda.github.io/nns/ |
| Hébergeur | GitHub Pages (gratuit, HTTPS automatique) |
| Contenu publié | le dossier `docs/` uniquement (fichiers statiques : HTML, JavaScript) |
| Publication | automatique à chaque push sur `main` (réglage du dépôt : Pages → branche `main`, dossier `/docs`) |

Le jeu est entièrement statique : il n'y a plus de PHP ni de classement en ligne (retirés le 07/12/2026, GitHub Pages n'exécute pas de code serveur). La difficulté choisie, le volume et les réglages restent mémorisés dans le navigateur (`localStorage`).

Historique : jusqu'en décembre 2026, le jeu était servi par le NAS Synology (`nns.maxvda4.synology.me`, Web Station + PHP 8.4) avec un classement en ligne en PHP.

## Publier une modification
1. Committer sur `main` et pousser.
2. GitHub Pages republie le dossier `docs/` en une minute environ (suivi dans l'onglet **Actions**, « pages build and deployment »).

## Tester en local
```bash
python3 -m http.server 8137 -d docs
```
puis ouvrir http://127.0.0.1:8137
