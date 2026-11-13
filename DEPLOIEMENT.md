# nns — hébergement sur le NAS (DS923)

## Ce qui est en place

| Élément | Valeur |
|---|---|
| Adresse publique | `https://nns.maxvda4.synology.me` (sous-domaine du DDNS Synology `maxvda4.synology.me`) |
| Web Station → service | `nns` — PHP 8.4, profil `nns-php84`, racine `web/nns` |
| Profil PHP `nns-php84` | cache activé, `open_basedir = /volume1/web/nns:/var/services/web/nns:/var/services/web_packages:/tmp`, `allow_url_fopen = 0` |
| Portail | basé sur le nom `nns.maxvda4.synology.me`, ports 80/443 (les mêmes que l'autre site : rien à changer sur la box) |
| Copie du dépôt sur le NAS | `/volume1/nns-depot` (hors du dossier `web`, jamais servie) |
| Classement | `web/nns/api/data/scores.data.php` (JSON protégé contre la lecture directe ; jamais écrasé par les mises à jour) |

Le site est complètement séparé de l'autre site hébergé : service, profil PHP (limité à son dossier), dossier et portail distincts.

## Organisation du dépôt

```
site/            ← ce qui est publié (copié dans web/nns)
  index.html
  game.js
  api/scores.php ← classement (PHP)
  api/data/      ← données du classement (seulement sur le serveur)
deploy/tache-nas.sh  ← script de la tâche planifiée du NAS
dev_server.py        ← serveur de test local (imite api/scores.php), pas utilisé en production
```

## Mise à jour (manuelle)

Il n'y a **plus de synchronisation automatique** : une vérification toutes les 5 minutes écrivait sur le volume et empêchait les disques d'hiberner.

Pour mettre le site en ligne :
1. pousser sur la branche `main` du dépôt GitHub privé ;
2. dans DSM : Panneau de configuration → Planificateur de tâches → sélectionner la tâche `nns` → **Exécuter**.

La tâche (root, **désactivée**, donc sans répétition) exécute `deploy/tache-nas.sh`, qui fait un `git fetch` et, si quelque chose a changé, copie `site/` vers `web/nns` (sans toucher à `api/data`). Le résultat se lit avec « Action → Afficher le résultat ».

L'accès du NAS au dépôt privé passe par une **clé de déploiement en lecture seule** (GitHub → dépôt → Settings → Deploy keys → « nns-nas »). Le NAS ne peut rien modifier sur GitHub.

## Réglages faits à la main (une seule fois)

1. **Certificat** : Panneau de configuration → Sécurité → Certificat → Ajouter → Let's Encrypt pour `nns.maxvda4.synology.me`, puis *Paramètres* → associer ce certificat au service `nns.maxvda4.synology.me`.
2. **HSTS** sur le portail une fois le certificat en place.
3. **Droits** (File Station → Propriétés → Permission) : groupe `http` en *Lecture* sur `web/nns` (appliqué à tout le contenu), et en *Lecture + Écriture* sur `web/nns/api/data`.
4. **Tâche planifiée** : Panneau de configuration → Planificateur de tâches → Créer → Tâche planifiée → Script défini par l'utilisateur → utilisateur `root`, script = contenu de `deploy/tache-nas.sh`, puis décocher **Activé** (elle ne sert qu'avec le bouton « Exécuter »).

## Remettre le classement à zéro
Supprimer `web/nns/api/data/scores.data.php` (File Station).

## Tester en local
```bash
python3 dev_server.py
```
puis ouvrir http://127.0.0.1:8137
