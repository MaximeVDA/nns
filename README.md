# Narudjo Ninja Storm (prototype)

Roguelike plateforme 2D parodique dans l'univers de Narudjo et des Potichats. Le lore est dans [LORE.md](LORE.md).

## Lancer

Depuis ce dossier :

```bash
python3 dev_server.py
```

puis ouvrir http://127.0.0.1:8137 (ce serveur gère aussi le classement en local).

En ligne : https://nns.maxvda4.synology.me — mis à jour à la main depuis GitHub (bouton « Exécuter » de la tâche DSM), voir [DEPLOIEMENT.md](DEPLOIEMENT.md).

## Difficulté et classement

- 3 modes, choisis sur l'écran titre avec ◀ ▶ : **Facile**, **Normal** (trolls ×1,3, PV ×1,4, plus nerveux, tirs plus rapides), **Lolaptite énervée** (×1,6 trolls, PV ×1,8, dégâts ×1,5).
- Classement en ligne par difficulté : à la fin d'une partie gagnée, on entre son pseudo ; on est classé par retard à l'arrivée (le moins possible).

## Commandes

| Action | Clavier | Manette Xbox | Manette PlayStation |
|---|---|---|---|
| Se déplacer | Q/A · D | Stick gauche ou croix | Stick gauche ou croix |
| Sauter / nager | Z / W / Espace | A | ✕ |
| Descendre d'une plateforme | S | ↓ | ↓ |
| Tirer (4 directions) | Flèches | Stick droit | Stick droit |
| Dash | Shift | RB, LB ou gâchettes | R1, L1 ou gâchettes |
| Interagir (plante, arme, Naroue, boutique, Zato) | E | B | ○ |
| Revendre une arme posée sur un piédestal (« sur Vinted ») | R maintenu 1 s | Y maintenu | △ maintenu |
| Pause + récap du build | P / Échap | Start | Options |
| Couper la musique | M | Back | Share |
| Menus : difficulté / volume / valider | ◀ ▶ / ↑ ↓ / Entrée | Croix / A | Croix / ✕ |

La manette est détectée dès qu'on appuie sur un de ses boutons (Chrome, Edge, Firefox ; Safari gère mal les manettes). Les bulles d'aide affichent alors ses boutons, et le clavier reste utilisable en même temps. Elle vibre quand Naru est touché et à la mort d'un boss (Chrome et Edge). Pseudo du classement à la manette : ↑↓ change la lettre, → en ajoute une, ← efface, A/✕ envoie, B/○ n'enregistre pas.

## Logique des power-ups

| Source | Ce qu'elle donne |
|---|---|
| Salle au trésor / boutique de Zato | Une **arme** (une seule équipée, prise avec E ; l'ancienne reste sur le piédestal). Une arme gratuite qu'on ne veut pas peut être **revendue** en maintenant R : 6 Narouuuz (2 pour le shuriken), +2 par étage. Les armes de la boutique ne se revendent pas |
| La Naroue | Un **boost de stats** (Attaque, Vie, Vitesse, Cadence, Soin, Jackpot) ou un malus (200 pompes, Spoilers) |
| Potichat libéré | Un **passif unique**, propre à chaque potichat |
| Boss vaincu | Un **compagnon** (Kyubi après l'étage 1, Biscuit après l'étage 2). Battre **Zato** donne en plus -50 % dans ses boutiques pour le reste de la partie |

`P` met le jeu en pause et affiche le récap complet du build.

### Raretés
Chaque arme trouvée (trésor, boutique) a une rareté, visible à l'anneau de couleur autour de l'icône. On garde la rareté en échangeant : l'ancienne arme reste sur le piédestal avec la sienne.

| Rareté | Dégâts | Cadence | Prix boutique | Revente | Chances étage 1 / 2 / 3 |
|---|---|---|---|---|---|
| Commune (gris) | ×1 | — | ×1 | ×1 | 62 / 50 / 38 % |
| Rare (bleu) | ×1,25 | +5 % | ×1,4 | ×1,5 | 26 / 30 / 32 % |
| Épique (mauve) | ×1,45 | +11 % | ×2 | ×2,5 | 10 / 15 / 21 % |
| Légendaire (doré) | ×1,8 | +18 % | ×3 | ×4 | 2 / 5 / 9 % |

Le bonus de dégâts s'applique aussi aux effets des armes : dash du katana, arcs du câlin, figurines, explosions, flaques, croquettes en orbite, rayon de la Ring Light.

### Armes (20 à trouver + le shuriken de départ)
Shuriken (base, jamais proposé), Le ChesterSong (notes à tête chercheuse), Beignets de poulpe (éventail ×3), PC en carton (lent et dévastateur), Fibre optique (rayons perçants rapides), Claquette boomerang, Marteau BAN (en cloche), Cartes Pokémon holo (rafale), Fleur de feu en pot (boules de feu qui rebondissent au sol), Câlin collectif électrique (le troll touché électrocute jusqu'à 4 voisins à 60 %), Katana du Hokage de Wish (coup de lame de près qui traverse le groupe, et le dash tranche ×3), La Collection de VinsGecko (figurines Monster Hunter, Bionicle et gecko qui tirent seules 5 s, 3 au maximum ; +3 s si le potichat VinsGecko est sauvé), Le Téléphone à 1 % (se colle au troll ou au décor, puis explose en zone 1,5 s plus tard), Le Cri de Naru (cône qui repousse les trolls et efface leurs tirs), La Ring Light (rayon continu sur toute la ligne, qui chauffe tant qu'on maintient ; Naru ralentit), Les Croquettes en orbite (4 croquettes tournent et mordent au contact ; les flèches en lancent une, elle revient en 1,2 s), Le Ballon de la Croquette League (rebondit sur le sol, les murs, le plafond et les trolls ; 3 au maximum), La Mini-Naroue (chaque tir au hasard : feu, gel, géant, triple… ou 200 pompes), Le Thé du sip (laisse une flaque brûlante 3 s), Le Téléchargement de GTA 6 (orbe lente qui aspire les trolls puis explose à 100 %), La Patience — Nindô n°6 (maintenir pour charger, relâcher pour tirer ; jusqu'à ×5 et perçant à pleine charge).

**Retrouver son arme** : ton arme actuelle peut réapparaître (environ 1 fois sur 10) et elle arrive alors **une rareté au-dessus** (« ⬆ AMÉLIORATION »). L'ancienne reste sur le piédestal, à revendre avec R. Une arme légendaire ne réapparaît plus.

### Potichats (16, chacun libérable une seule fois par partie)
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
| Chocapic07 | Petit-déj de champion : +30 % de dégâts, et tes tirs repoussent les trolls (pas les boss) |

## Contenu

- **7 niveaux, un par boss.** Chaque partie en tire **3 au hasard**. La difficulté dépend de l'étage, pas du niveau : à chaque étage, les trolls ont +40 % de PV (+50 % pour le boss), sont 12 % plus nerveux et tirent 8 % plus vite, et il y en a davantage. Les prix de Zato montent de 25 % par étage (le loot rapporte plus loin dans la partie).

| Niveau | Boss | Ennemis propres |
|---|---|---|
| Le Narubar | Lolaptite énervée | Dame du CDI, Perruche, Joueur de Skyjo… |
| Les abysses de Subnauticaca (gravité réduite, nage) | Léviathan | Bisounou, Méduse… |
| Arène de la Croquette League | Julien, 1v1 Rocket League | Bot « What a save! », Spammeur… |
| Le Refuge de la SPA (box de chiens et chats, jauge BFO) | La Panne Internet Générale | **Puce** (saute partout) |
| Dans le PC en carton (circuits, scotch, ventilo) | La Mise à jour Windows | **Pop-up de pub** (« GAGNEZ UN IPHONE ») |
| La Ferme de Monsieur Pooorc (grange, foin, comté à 31 €) | Monsieur Pooorc | **Meule de comté** (roule puis fonce) |
| La Brocante de Zato (stands, guirlandes, étiquettes) | **Zato, le marchand** | **Arnaqueur** (fausses pièces, te vole 2 Narouuuz au contact, les rend à sa mort) |
- **Chaque étage est un labyrinthe de 12 salles** sur une grille : départ, salles de combat, trésor, boutique de Zato, La Naroue et le boss (toujours au bout d'une branche, à au moins 3 salles du départ). Les salles sont reliées par :
  - des **portes** à gauche et à droite, au niveau du sol ;
  - des **trappes** dans le sol : on descend avec S (↓ à la manette), comme pour quitter une plateforme ;
  - des **ouvertures au plafond**, atteintes par un escalier de plateformes (en nageant dans les abysses).
- Il y a toujours **plusieurs chemins** (2 à 4 boucles par étage). On peut **revenir en arrière** : les salles gardent leur état (arme laissée sur un piédestal, Zato, plantes…).
- Les **salles de combat sont facultatives** : on peut filer au boss pour limiter le retard, ou tout nettoyer pour les potichats, les Narouuuz et le loot. Une salle de combat dans laquelle on entre se verrouille jusqu'à ce qu'elle soit nettoyée et son potichat libéré.
- **Lieux clés mis en évidence** : enseignes néon au-dessus des portes (« ¤ ZATO », « ★ TRÉSOR », « ◎ NAROUE », « ☠ BOSS », « ▶ DÉPART »), flèches au bord de l'écran pour les portes hors champ, et une **mini-carte** qui se dévoile en explorant (salles visitées, salles voisines en « ? », icônes des lieux clés).
- Après le boss, un **portail** mène à l'étage suivant (à la BFO au dernier étage).
- Les salles de combat font 1,5 à 2 écrans de large : collines, trous (chute = −½ cœur et retour au dernier sol sûr), plateformes basses. Des flèches indiquent la cage hors écran.
- **35 trolls, 5 propres à chaque niveau** (au moins un volant par niveau ; ✈ = vole, 👻 = traverse le décor). Une salle sur deux environ contient le **duo de synergie** du niveau.

| Niveau | Trolls | Duo de synergie |
|---|---|---|
| Le Narubar | Spoileur (crie la fin), Chocolatine (gros bonds, miettes au sol), Dame du CDI (onde « CHUT » : plus de tir), Perruche ✈ (piqué), **Banni fantôme** ✈👻 (réapparaît dans ton dos « nouveau compte ! ») | CHUT de la dame du CDI + piqués des perruches |
| Les abysses de Subnauticaca | Bisounou ✈ (fonce), Méduse ✈ (s'électrifie), **Crabe « Bye la station »** (court de côté, bulles), **Anguille** ✈👻 (ondule à travers le décor, décharges), **Mine** ✈ (dérive, s'arme, explose) | Anguille + mines |
| Arène de la Croquette League | Rusheur (charge), Spammeur (rafales de notes), Bot « What a save! » (voiture), **Ballon fou** ✈ (rebondit partout), **Supporter** (la ola au sol, **motive les trolls autour** : ils attaquent 60 % plus souvent) | Supporter + rusheurs |
| Le Refuge de la SPA | Puce (petits bonds), Lag ✈ (téléportation), **Box Internet** (onde Wi-Fi qui **ralentit** Naru), **Wi-Fi fantôme** ✈👻 (disparaît, intouchable, réapparaît près de toi), **Aspirateur** (aspire Naru et avale les Narouuuz, rendus à sa mort) | Box Internet + Lag |
| Dans le PC en carton | Pop-up de pub ✈, Bot de follow ✈ (te tourne autour en spammant « GG »), Mise à jour 200 Go (se divise en patchs), **Virus** ✈👻 (se recopie toutes les 6 s, 6 au maximum), **Ventilo** (rafales qui te repoussent) | Ventilo + virus |
| La Ferme de Monsieur Pooorc | Meule de comté (roule puis fonce), **Cochonnet** (bondit sur toi), **Poule** ✈ (pond des œufs), **Mouches** ✈👻 (essaims de 3), **Épouvantail** (lâche des corbeaux qui te suivent) | Épouvantail + poules |
| La Brocante de Zato | Arnaqueur (vole 2 ¤ au contact), Joueur de Skyjo (cartes), **Caddie fou** (n'arrive pas à freiner), **Pigeon voleur** ✈ (ramasse tes pièces et fuit), **Vase hanté** ✈👻 (tourne autour de toi, éclate en éclats) | Pigeon + arnaqueur |

Les trolls qui volent tes Narouuuz (Arnaqueur, Aspirateur, Pigeon) les rendent à leur mort.
- **7 boss**, chacun lié à son niveau : **Lolaptite énervée** (BAN hammer, faisceaux BAN), **Léviathan de Subnauticaca**, **Julien en 1v1 Rocket League** (renvoie le ballon dans sa voiture), **Monsieur Pooorc** (charges, fromages rebondissants, éboulis), **La Panne Internet Générale** (téléportation, coupure qui plonge la salle dans le noir, invoque des Lags), **La Mise à jour Windows** (pop-ups qui te suivent, écran bleu, patchs, redémarrage à 100 %), **Zato** (étiquettes de prix en cloche, blagues ratées à tête chercheuse, pluie de pièces « SOLDES », appelle deux arnaqueurs à mi-vie). Zato vaincu : -50 % et de nouveaux dialogues (vexés) dans ses boutiques.
- Un potichat en cage par salle de combat : **obligatoire** à libérer (il suffit de passer devant) pour rouvrir les portes de la salle. Il donne son passif et devient un allié qui tire.
- Plateformes générées pour être toujours atteignables (le double saut vient du potichat Honoré).
- Jauge de **Retard** : admirer une plante soigne mais coûte +15 min ; toutes les 90 min le chat s'impatiente.
- Faux chat Twitch qui réagit à la partie.
