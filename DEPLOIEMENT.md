# nns — hébergement sur GitHub Pages

| | |
|---|---|
| Adresse publique | https://maximevda.github.io/nns/ |
| Hébergeur | GitHub Pages (gratuit, HTTPS automatique) |
| Contenu publié | le dossier `docs/` uniquement (fichiers statiques : HTML, JavaScript) |
| Publication | automatique à chaque push sur `main` (réglage du dépôt : Pages → branche `main`, dossier `/docs`) |
| Classement en ligne | https://nns-scores.nns-scores.workers.dev/scores — Cloudflare Worker `nns-scores` + base D1 `nns-scores` (code dans `worker/`) |

Le jeu est statique (GitHub Pages n'exécute pas de code serveur). Le classement est donc servi à part par un **Cloudflare Worker** (offre gratuite), qui reprend les règles de l'ancien `scores.php` : pseudo de 2 à 16 caractères, top 10 renvoyé, 100 temps gardés par difficulté, 20 s minimum entre deux envois d'une même IP. Le Worker n'accepte que les appels venant de `maximevda.github.io` (et de `localhost` pour les tests). La difficulté choisie, le volume et le dernier pseudo restent mémorisés dans le navigateur (`localStorage`).

Historique : jusqu'en décembre 2026, le jeu était servi par le NAS Synology (`nns.maxvda4.synology.me`, Web Station + PHP 8.4) avec un classement en ligne en PHP.

## Publier une modification
1. Committer sur `main` et pousser.
2. GitHub Pages republie le dossier `docs/` en une minute environ (suivi dans l'onglet **Actions**, « pages build and deployment »).

## Classement (Cloudflare Worker)

Organisation : `worker/src/index.js` (l'API), `worker/schema.sql` (tables), `worker/wrangler.toml` (nom du Worker et identifiant de la base). L'adresse du Worker est écrite dans `docs/game.js` (constante `API`).

Première mise en place (une seule fois), depuis le dossier `worker/` :
```bash
npm install
npx wrangler login                      # ouvre le navigateur : autoriser Wrangler sur le compte Cloudflare
npx wrangler d1 create nns-scores       # recopier le database_id affiché dans wrangler.toml
npx wrangler d1 execute nns-scores --remote --file=schema.sql
npx wrangler deploy                     # affiche l'adresse https://nns-scores.<compte>.workers.dev
```

Modifier l'API : éditer `worker/src/index.js`, puis `npx wrangler deploy` (un push sur GitHub ne suffit pas : GitHub ne fait que garder le code).

Arme et potichats de la run (09/12/2026) : le classement garde aussi l'arme de fin de run (`weapon`, `rar`, `lvl`) et les potichats secourus (`potis`, tableau JSON de noms), affichés au survol. Sur la base en ligne, ajouter les colonnes **avant** de déployer le Worker (sinon la lecture du classement échoue) :
```bash
npx wrangler d1 execute nns-scores --remote --command "ALTER TABLE scores ADD COLUMN weapon TEXT; ALTER TABLE scores ADD COLUMN rar INTEGER; ALTER TABLE scores ADD COLUMN lvl INTEGER; ALTER TABLE scores ADD COLUMN potis TEXT"
npx wrangler deploy
```
Les temps enregistrés avant n'ont pas ces informations : pas d'icône d'arme, et l'infobulle des potichats indique « détail non enregistré ».

Un seul temps par joueur (09/12/2026) : chaque joueur n'a qu'une ligne par difficulté. Le joueur est reconnu à son IP (hachée avec le secret `SALT`, jamais en clair, colonne `who`) **ou** à un jeton aléatoire gardé par son navigateur (`nns-pid`, colonne `pid`). En fin de partie, le temps part tout seul avec le pseudo connu. Un temps moins bon que le record du joueur n'est pas enregistré, et un meilleur remplace l'ancien. Le pseudo n'est demandé qu'au premier record d'un joueur inconnu. Les temps d'avant (sans `who` ni `pid`) sont rattachés au joueur par leur pseudo à sa prochaine partie. Mise en ligne, **dans cet ordre** :
```bash
npx wrangler secret put SALT            # taper une longue phrase au hasard, à ne plus changer (sinon les joueurs ne sont plus reconnus par leur IP)
npx wrangler d1 execute nns-scores --remote --command "ALTER TABLE scores ADD COLUMN who TEXT; ALTER TABLE scores ADD COLUMN pid TEXT; CREATE INDEX IF NOT EXISTS scores_who ON scores (who); CREATE INDEX IF NOT EXISTS scores_pid ON scores (pid)"
npx wrangler deploy
```
puis pousser `docs/game.js`. Facultatif, pour nettoyer tout de suite les doublons d'avant (garde le meilleur temps de chaque pseudo par difficulté) :
```bash
npx wrangler d1 execute nns-scores --remote --command "DELETE FROM scores WHERE id NOT IN (SELECT id FROM (SELECT id, ROW_NUMBER() OVER (PARTITION BY difficulty, lower(pseudo) ORDER BY retard, time, date) AS n FROM scores) WHERE n = 1)"
```

Voir les scores : tableau de bord Cloudflare → Storage & Databases → D1 → `nns-scores` → Console, ou
```bash
npx wrangler d1 execute nns-scores --remote --command "SELECT * FROM scores ORDER BY difficulty, retard"
```

Remettre le classement à zéro :
```bash
npx wrangler d1 execute nns-scores --remote --command "DELETE FROM scores"
```

## Objectif commun (même Worker)

Le Worker tient aussi le compteur de potichats sauvés par tous les joueurs (table `community`, une seule ligne). Les **seuils des paliers** sont dans `worker/src/index.js` (`TIERS`) : on peut les ajuster puis `npx wrangler deploy`, sans republier le jeu. Le **contenu** de chaque palier est dans `docs/game.js` (`TIERS`). Une partie compte au plus 12 potichats, et une même IP ne peut envoyer qu'une partie toutes les 30 s.

Voir le compteur :
```bash
npx wrangler d1 execute nns-scores --remote --command "SELECT * FROM community"
```

Le corriger (par exemple pour débloquer un palier à la main) :
```bash
npx wrangler d1 execute nns-scores --remote --command "UPDATE community SET rescued = 500 WHERE id = 1"
```

Sur une base créée avant décembre 2026, la colonne du perso joué a été ajoutée avec `ALTER TABLE scores ADD COLUMN char TEXT NOT NULL DEFAULT 'naru'` (déjà fait sur la base en ligne).

## Statistiques des parties (10/12/2026)

Chaque partie, gagnée, perdue ou **abandonnée** (onglet fermé ou page rechargée en pleine partie), est enregistrée dans la table `runs` : difficulté, résultat, étage et niveau atteints, ce qui a tué Naru (boss, mini-boss, troll, chute), perso, arme, **potichats sauvés (détail)**, cœurs max, power-ups de talent pris, durée et retard. Les abandons ne comptent pas pour l'objectif commun, et le délai anti-spam ne retire aucune partie des statistiques.

Lecture : **https://maximevda.github.io/nns/stats.html** (taux de victoire par difficulté avec la cible 75 / 60 / 40 % et la marge d'erreur, morts par étage, ce qui tue Naru, persos, potichats). `?days=7` pour changer la période.

Mise en place (une seule fois), depuis le dossier `worker/` :
```bash
npx wrangler d1 execute nns-scores --remote --command "CREATE TABLE IF NOT EXISTS runs (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, difficulty TEXT NOT NULL, outcome TEXT NOT NULL, time INTEGER, retard INTEGER, rescued INTEGER, potis TEXT, char TEXT, weapon TEXT, rar INTEGER, lvl INTEGER, floor INTEGER, level TEXT, room TEXT, killer TEXT, killer_kind TEXT, max_hp REAL, talent INTEGER, who TEXT, pid TEXT); CREATE INDEX IF NOT EXISTS runs_date ON runs (date); CREATE INDEX IF NOT EXISTS runs_diff ON runs (difficulty, date);"
npx wrangler deploy                  # le Worker (nns-scores.workers.dev)
cd pages && npx wrangler pages deploy # la copie sur nns-scores.pages.dev, celle qu'utilise le jeu
```
Tant que ce n'est pas fait, le jeu continue de marcher normalement : le serveur ignore simplement les statistiques.

**Détail des parties** (ajouté le 10/12/2026, colonne `detail` en JSON) : cœurs perdus par source (victoires comprises), chaque combat de boss et de mini-boss (durée, cœurs à l'entrée et à la fin, gagné ou non), chaque étage (niveau, durée, cœurs perdus et soignés, salles, kills, retard), armes tenues, power-ups de talent pris ou vendus, achats chez Zato, potichats par famille. La page stats.html les affiche dans « Détail des parties », filtrables par difficulté. Une seule commande, depuis `worker/`, avant de redéployer :
```bash
npx wrangler d1 execute nns-scores --remote --command "ALTER TABLE runs ADD COLUMN detail TEXT"
```
Sans elle, le serveur enregistre quand même les parties, sans le détail.

Requêtes utiles :
```bash
npx wrangler d1 execute nns-scores --remote --command "SELECT difficulty, outcome, COUNT(*) FROM runs GROUP BY difficulty, outcome"
npx wrangler d1 execute nns-scores --remote --command "SELECT * FROM runs ORDER BY id DESC LIMIT 20"
npx wrangler d1 execute nns-scores --remote --command "DELETE FROM runs WHERE date < '2026-12-10'"   # repartir de zéro après un gros rééquilibrage
```

## Tester en local
Dans un terminal, le classement (base de test locale, sans compte Cloudflare) :
```bash
cd worker && npx wrangler d1 execute nns-scores --local --file=schema.sql && npx wrangler dev
```
Dans un autre, le jeu :
```bash
python3 -m http.server 8137 -d docs
```
puis ouvrir http://127.0.0.1:8137 (en local, le jeu utilise automatiquement le Worker sur le port 8787)
