# Narudjo Ninja Storm (prototype)

Roguelike plateforme 2D parodique dans l'univers de Narudjo et des Potichats. Le lore est dans [LORE.md](LORE.md).

## Lancer

Depuis ce dossier :

```bash
python3 dev_server.py
```

puis ouvrir http://127.0.0.1:8137 (ce serveur gère aussi le classement en local).

En ligne : https://nns.maxvda4.synology.me — mis à jour automatiquement depuis GitHub, voir [DEPLOIEMENT.md](DEPLOIEMENT.md).

## Difficulté et classement

- 3 modes, choisis sur l'écran titre avec ◀ ▶ : **Facile**, **Normal** (trolls ×1,3, PV ×1,4, plus nerveux, tirs plus rapides), **Lolap énervée** (×1,6 trolls, PV ×1,8, dégâts ×1,5).
- Classement en ligne par difficulté : à la fin d'une partie gagnée, on entre son pseudo ; on est classé par retard à l'arrivée (le moins possible).

## Commandes

| Action | Touche |
|---|---|
| Se déplacer | Q/A · D |
| Sauter / nager | Z / W / Espace |
| Descendre d'une plateforme | S |
| Lancer des shurikens (4 directions) | Flèches |
| Dash | Shift |
| Interagir (plante, Naroue, boutique, Zato) | E |
| Pause + récap du build | P / Échap |

## Logique des power-ups

| Source | Ce qu'elle donne |
|---|---|
| Salle au trésor / boutique de Zato | Une **arme** (une seule équipée ; l'ancienne reste sur le piédestal) |
| La Naroue | Un **boost de stats** (Attaque, Vie, Vitesse, Cadence, Soin, Jackpot) ou un malus (200 pompes, Spoilers) |
| Potichat libéré | Un **passif unique**, propre à chaque potichat |
| Boss vaincu | Un **compagnon** (Kyubi après l'étage 1, Biscuit après l'étage 2). Battre **Zato** donne en plus -50 % dans ses boutiques pour le reste de la partie |

`P` met le jeu en pause et affiche le récap complet du build.

### Armes
Shuriken (base), Le ChesterSong (notes à tête chercheuse), Beignets de poulpe (éventail ×3), PC en carton (lent et dévastateur), Fibre optique (rayons perçants rapides), Claquette boomerang, Marteau BAN (en cloche), Cartes Pokémon holo (rafale).

### Potichats (16, chacun libérable une seule fois par partie — on en croise 12)
| Potichat | Passif |
|---|---|
| Julien | Humour piquant : 6 dégâts au contact + tirs !honteux (ralentissent) |
| Lolaptite | Naruto Run : le dash blesse |
| VinsGecko | Roi des mèmes : chaque kill envoie un mème sur l'ennemi le plus proche |
| Valentin | Favoritisme, révolte ! : +50 % de dégâts à 1 cœur ou moins |
| LyricSkipper | Quart d'heure béarnais : retard ×0,5 |
| ChesterZedog | Le ChesterSong : alliés 2× plus rapides, notes à tête chercheuse |
| Acres_Sharingan | Chef à domicile : ½ cœur par salle nettoyée |
| cocoline99 | Reine du Skyjo : la Naroue ne tombe plus sur un malus |
| Titi_Tc59 | Voix rétablie : immunisé au CHUT |
| Honoré | Grimpeur à la Alain Robert : double saut |
| Klorokin | Sans filtre : tirs perçants |
| Tonewa2020 | Points de chaîne : +1 Narouuuz par ennemi |
| Foxyes | Il fait -8000 : 25 % de gel |
| Dubeys | Pétition officielle : +1 dash |
| Saucisson Normand | Je viens de débarquer : +1 cœur max |
| K4Y | Fou rire : efface les projectiles proches quand tu es touché |

## Contenu

- **7 niveaux, un par boss.** Chaque partie en tire **3 au hasard** (8 salles chacun). La difficulté dépend de l'étage, pas du niveau : à chaque étage, les trolls ont +40 % de PV (+50 % pour le boss), sont 12 % plus nerveux et tirent 8 % plus vite, et il y en a davantage.

| Niveau | Boss | Ennemis propres |
|---|---|---|
| Le Narubar | Lolap énervée | Dame du CDI, Perruche, Joueur de Skyjo… |
| Les abysses de Subnauticaca (gravité réduite, nage) | Léviathan | Bisounou, Méduse… |
| Arène de la Croquette League | Julien, 1v1 Rocket League | Bot « What a save! », Spammeur… |
| Le Refuge de la SPA (box de chiens et chats, jauge BFO) | La Panne Internet Générale | **Puce** (saute partout) |
| Dans le PC en carton (circuits, scotch, ventilo) | La Mise à jour Windows | **Pop-up de pub** (« GAGNEZ UN IPHONE ») |
| La Ferme de Monsieur Pooorc (grange, foin, comté à 31 €) | Monsieur Pooorc | **Meule de comté** (roule puis fonce) |
| La Brocante de Zato (stands, guirlandes, étiquettes) | **Zato, le marchand** | **Arnaqueur** (fausses pièces, te vole 2 Narouuuz au contact, les rend à sa mort) |
- Les salles de combat sont **longues** (2,5 à 3,5 écrans, défilement horizontal) : collines, trous (chute = −½ cœur et retour au dernier sol sûr), plateformes basses. Des flèches indiquent la cage et la sortie hors écran.
- Salles : combat, trésor, boutique du Marchand Zato, **La Naroue**, boss.
- Ennemis :
  - Étage 1 : Spoileur, Bot, Chocolatine, **Dame du CDI** (onde « CHUT » qui empêche de tirer), **Perruche** (« coucou petite perruche », attaque en piqué), **Joueur de Skyjo** (lance des cartes).
  - Étage 2 : Bisounou, Lag, **Méduse** (s'électrifie), **Mise à jour 200 Go** (barre de téléchargement ; à 100 % elle explose, à sa mort elle se divise en patchs de 50 Go).
  - Étage 3 : Rusheur, **Spammeur de commandes sonores** (rafales de notes, Nindô n°4), **Bot « What a save! »** (petite voiture), Mise à jour 200 Go, Perruche, Lag.
- **7 boss**, chacun lié à son niveau : **Lolap énervée** (BAN hammer, faisceaux BAN), **Léviathan de Subnauticaca**, **Julien en 1v1 Rocket League** (renvoie le ballon dans sa voiture), **Monsieur Pooorc** (charges, fromages rebondissants, éboulis), **La Panne Internet Générale** (téléportation, coupure qui plonge la salle dans le noir, invoque des Lags), **La Mise à jour Windows** (pop-ups qui te suivent, écran bleu, patchs, redémarrage à 100 %), **Zato** (étiquettes de prix en cloche, blagues ratées à tête chercheuse, pluie de pièces « SOLDES », appelle deux arnaqueurs à mi-vie). Zato vaincu : -50 % et de nouveaux dialogues (vexés) dans ses boutiques.
- Un potichat en cage par salle de combat : **obligatoire** à libérer (il suffit de passer devant) pour ouvrir la porte. Il donne son passif et devient un allié qui tire.
- Plateformes générées pour être toujours atteignables (le double saut vient du potichat Honoré).
- Jauge de **Retard** : admirer une plante soigne mais coûte +15 min ; toutes les 90 min le chat s'impatiente.
- Faux chat Twitch qui réagit à la partie.
