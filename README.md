# Narudjo Ninja Storm (prototype)

Roguelike plateforme 2D parodique dans l'univers de Narudjo et des Potichats. Le lore est dans [LORE.md](LORE.md).

## Lancer

Depuis ce dossier :

```bash
python3 -m http.server 8137 -d docs
```

puis ouvrir http://127.0.0.1:8137.

En ligne : https://maximevda.github.io/nns/ — publié automatiquement par GitHub Pages (dossier `docs/`) à chaque push sur `main`, voir [DEPLOIEMENT.md](DEPLOIEMENT.md).

## Difficulté

- 3 modes, choisis sur l'écran titre avec ◀ ▶ (réglés en décembre 2026 avec le banc d'essai `outils/banc-equilibrage.html`) : **Facile** (trolls ×0,85, PV ×0,8, moins nerveux, tirs plus lents, et ils se renforcent moins vite d'un étage à l'autre : +30 % de PV par étage au lieu de +40 %), **Normal** (≈ l'ancien Facile : trolls et PV ×1,05), **Lolaptite énervée** (×1,3 trolls, PV ×1,4, plus nerveux, dégâts ×1,5 : un coup sur deux coûte un cœur entier, l'autre ½ cœur). Ce qui ne dépend pas de l'arme suit la résistance des trolls du mode : la Bibiffle et le décor interactif frappent plus fort, le chrono du Stand de tir laisse ×1,15 / ×1 / ×0,9 de temps, et les mini-boss sont étalonnés au banc (≈ 22 s chacun).
- **Vie critique** : Naru clignote, entouré d'un halo rouge qui bat, quand le pire coup possible pourrait être le dernier (1 cœur restant en Facile et Normal, 1,5 cœur en Lolaptite, câlins compris). Les boss gagnent **une attaque en plus en Normal, deux en Lolaptite énervée** (par exemple « TIMEOUT » et pluie de marteaux pour Lolaptite, pluie de météores et baudroie pour le Soleil, tempête de sable et momies pour le Pharaon).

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
| Salle au trésor / boutique de Zato | Une **arme** (une seule équipée, prise avec E ; l'ancienne reste sur le piédestal ; Zato n'en vend qu'**une** par boutique). Une arme gratuite qu'on ne veut pas peut être **revendue** en maintenant R : 6 Narouuuz (2 pour le shuriken), +2 par étage. Les armes de la boutique ne se revendent pas |
| La Naroue | 14 cases égales, bonus et malus en alternance. **Bonus** : Arme améliorée (une rareté de plus, donc un passif de plus, jusqu'à légendaire ; +0,5 Attaque sinon), +1 Cœur, Potichat ! (une cage apparaît ; 2 Bibiffles s'il n'en reste plus), Mode tryhard (cadence ×1,5 jusqu'à la fin de l'étage), Clé, Soin complet, JACKPOT (Narudjette). **Malus** : 200 pompes (Naru fait réellement ses pompes, bloqué 4 s), Batterie 1 % (−1 cœur), Spoilers !, Taxe Zato (la moitié des Narouuuz), Connexion pourrie (la prochaine salle de combat se joue dans le noir), Arme rayée (une rareté de moins et un passif perdu ; −0,5 dégât si elle est commune), +30 min. Avec cocoline99, jamais de malus |
| Potichat libéré | Un **passif unique**, propre à chaque potichat |
| Boss vaincu | Un **compagnon** (Kyubi après l'étage 1 : il fonce sur les trolls proches et les griffe ; Biscuit après l'étage 2 : il tire un shuriken à chacun de tes tirs). Leur rôle s'affiche sur le piédestal, au-dessus d'eux à leur arrivée et à la pause. Battre **Zato** donne en plus -50 % dans ses boutiques pour le reste de la partie |

`P` met le jeu en pause et affiche le récap complet du build. **Devant une arme posée** (piédestal, boutique), la pause montre plutôt une **comparaison** : ton arme et celle du piédestal, avec description, rareté et passifs complets. En jeu, ramasser une arme n'affiche qu'un bandeau court (nom, rareté, icônes des passifs) ; le piédestal montre la même chose.

### Raretés
Chaque arme trouvée (trésor, boutique) a une rareté, visible à l'anneau de couleur autour de l'icône. On garde la rareté en échangeant : l'ancienne arme reste sur le piédestal avec la sienne.

| Rareté | Dégâts | Cadence | Projectiles | Prix boutique | Revente | Chances étage 1 / 2 / 3 |
|---|---|---|---|---|---|---|
| Commune (gris) | ×1 | — | — | ×1 | ×1 | 60 / 50 / 40 % |
| Rare (bleu) | ×1,1 | +4 % | +5 % | ×1,4 | ×1,5 | 33 / 40 / 46 % |
| Épique (mauve) | ×1,2 | +9 % | +10 %, halo | ×2 | ×2,5 | 6,5 / 9 / 12 % |
| Légendaire (doré) | ×1,3 | +15 % | +20 %, halo pulsant | ×3 | ×4 | 0,5 / 1 / 2 % |

**Rareté contre niveau (09/12/2026)** : la puissance d'une arme ne dépend que de sa **rareté** (×1 / ×1,2 / ×1,4 / ×1,6) et de son **niveau** (×1 / ×1,1 / ×1,25 / ×1,37 / ×1,55, maîtrises comprises). À niveau égal, une rareté de plus est toujours meilleure ; à rareté égale, un niveau de plus est toujours meilleur, **quelle que soit l'arme**. Une rareté vaut entre un et deux niveaux (rare Nv 1 entre commune Nv 2 et Nv 3) : au joueur d'arbitrer. Pour ça, chaque arme et chacune de ses maîtrises sont **étalonnées au banc d'essai** (`WPN_CAL` dans `docs/game.js`, `calibrate()` / `refineCal()` dans `outils/banc-equilibrage.html`) : à rareté et niveau égaux, les 40 armes vident salles et boss dans le même temps à ±3 % (±6 % au pire, bruit du banc compris). Les **passifs** changent la façon de faire mal, pas la quantité : leur gain moyen (`PERK_VAL`) est retiré des dégâts de base. Le Terminal est étalonné en tirs payés.

Une rare, c'est courant ; une épique, c'est de la chance ; une légendaire, c'est l'exception. Les récompenses méritées (coffre, mini-boss, défi) sont **au moins rares** et tirent avec les chances de l'étage suivant (au 3e étage : 32 / 50 / 15 / 3 %). Les armes à rareté fixe (BazooKat légendaire, armes toujours épiques) ne sortent que si le tirage atteint leur rareté. **Les améliorations s'arrêtent à épique** (Naroue, boost, bague, arme retrouvée) : une légendaire, ça se trouve.

**Passifs de rareté** : chaque rareté ajoute des passifs à l'arme, tirés au hasard (jamais deux fois le même) et qui restent attachés à elle : commune **aucun**, rare **1**, épique **2**, légendaire **3**. Leurs icônes s'affichent sur le piédestal et sous l'arme dans l'interface ; le détail est à la pause. Liste : 🔥 Flambé (enflamme 2 s), ❄️ Givré (15 % de gel 1 s), 💥 Critique (15 % : ×2,5), 🗡️ Perforant (traverse), 🩸 Vampirique (½ cœur tous les 15 trolls), 💰 Cupide (+1 Narouuuz par troll), ⚡ Survolté (cadence +15 %), 💪 Gonflé (dégâts +15 %), 🔌 Électrique (20 % : touche aussi les voisins), 👊 Repoussant, 🎯 Tête chercheuse, 🔍 Grand format (+40 % de taille), ☠️ Exécuteur (+60 % sous 30 % de vie). Perforant, Tête chercheuse et Grand format ne tombent que sur les armes à projectiles classiques.

**La Bibiffle de Bibite** (grenade rare et consommable, 3 au plus) : on la trouve surtout à des endroits repérables : **la boutique de Zato** en vend une (10 / 15 / 20 Narouuuz selon l'étage, avant difficulté et inflation), **un coffre sur cinq** en donne 2 sur un piédestal, **la salle au trésor** a parfois (35 %) un second piédestal avec une Bibiffle, et les récompenses en donnent (**défi** : 1, **mini-boss** : 1, **Stand de tir** : 1). Un troll en lâche rarement une (1 %, contre 5 % pour une clé). Inventaire plein : on ne peut ni l'acheter ni la ramasser. On la lance avec le **clic droit** (ou **G**), ou avec **X / □** à la manette : elle part toujours **en cloche du côté où Naru regarde**, avec une trajectoire fixe (la souris, le stick droit et les flèches ne la changent pas). Elle rebondit, explose au contact d'un troll ou après 1,2 s : 8× l'attaque de Naru dans un grand rayon, gros recul, fait sauter le décor interactif, et ne blesse jamais Naru.

**Équilibrage** : les dégâts sont réglés avec un banc d'essai (`outils/banc-equilibrage.html`, voir l'en-tête du fichier) : un robot vide des salles de combat de tous les niveaux avec chaque arme, rareté, étage et mode, et mesure le temps pour vider la salle et les coups reçus sans esquiver. Le shuriken de départ a été renforcé (+15 %) et les armes trouvables font environ 1 à 1,3 fois le shuriken (les armes lancées en cloche ou posées, que le robot vise mal, ont été laissées un peu au-dessus de ses mesures), chacune avec son point fort : cible seule (PC en carton, thé, katana), groupe (fibre, ballon, câlin électrique, Ring Light), contrôle (cri, sablier) ou utilité (yaourt, terminal).

Le bonus de dégâts s'applique aussi aux effets des armes : dash du katana, arcs du câlin, figurines, explosions, flaques, croquettes en orbite, rayon de la Ring Light.

### Armes (30 à trouver, shuriken compris ; 10 d'entre elles se débloquent avec l'objectif commun)
Shuriken, Le ChesterSong (notes à tête chercheuse), Beignets de poulpe (éventail ×3), PC en carton (lent et dévastateur), Fibre optique (rayons perçants rapides), Claquette boomerang, Marteau BAN (en cloche), Cartes Pokémon holo (rafale), Fleur de feu en pot (boule de feu lancée en cloche qui passe exactement par le curseur, puis rebondit), Câlin collectif électrique (le troll touché électrocute jusqu'à 4 voisins à 60 %), Katana du Hokage de Wish (coup de lame de près qui traverse le groupe, et le dash tranche ×3), La Collection de VinsGecko (figurines Monster Hunter, Bionicle et gecko qui tirent seules 5 s, 3 au maximum ; +3 s si le potichat VinsGecko est sauvé), Le Téléphone à 1 % (se colle au troll ou au décor, puis explose en zone 1,5 s plus tard), Le Cri de Naru (cône qui repousse les trolls et efface leurs tirs), La Ring Light (rayon continu sur toute la ligne, qui chauffe tant qu'on maintient ; Naru ralentit), Les Croquettes en orbite (4 croquettes tournent et mordent au contact ; les flèches en lancent une, elle revient en 1,2 s), Le Ballon de la Croquette League (rebondit sur le sol, les murs, le plafond et les trolls ; 3 au maximum), La Mini-Naroue (chaque tir emprunte une arme au hasard dans tout l'arsenal, sauf la Ring Light, la Patience, les Croquettes et le Cri ; dégâts ramenés à sa cadence ; 10 % de tirs ratés « 200 pompes »), Le Thé du sip (laisse une flaque brûlante 3 s), Le Téléchargement de GTA 6 (orbe lente qui aspire les trolls puis explose à 100 %), La Patience — Nindô n°6 (maintenir pour charger, relâcher pour tirer ; jusqu'à ×5 et perçant à pleine charge), **Le BazooKat** (uniquement légendaire, plus rare que les autres : missiles-chats qui accélèrent, filent vers le troll le plus proche et explosent à l'impact — « MIAOUBOUM » ; recul à chaque tir), Le Quart d'heure béarnais (les tirs s'arrêtent en l'air et attendent ; dès que Naru arrête de tirer, ou au bout de 2,5 s, toute la salve part vers les trolls, jusqu'à ×1,4 selon l'attente, et traverse), La Meule de Comté (roule au sol, grimpe les marches, bondit sur les volants), Le Pain au chocolat (se coupe en deux au premier troll, puis encore en deux), La Manette déconnectée (piège posé, 3 au maximum, qui explose en colonne sur ce qui passe dessus ou au-dessus), Le Terminal sans contact de Zato (chaque tir coûte 1 Narouuuz : grosse pièce perçante ; sans Narouuuz, tir « à crédit » à 35 % des dégâts), Le Micro de karaoké (ondes qui traversent les murs et s'élargissent), **Le Sablier d'Âtrebois** (uniquement épique : bulle de temps qui ralentit trolls et tirs), **Le Yaourt à 1000 $** (uniquement épique : +2 Narouuuz par troll achevé).

**Armes de l'objectif commun** (une par niveau parodique, toutes font de vrais dégâts, réglées au banc) : **Batte rose de Vice Cité** (coup de près en arc ; chaque troll éliminé donne une étoile, +10 % de dégâts jusqu'à 5, perdues si on est touché), **Le Patch 1.0** (rafale ; 1 tir sur 5 se téléporte sur un troll, ×2), **Ward de lane** (petites balles ; tous les 6 tirs, une ward-tourelle, 2 au plus), **Pinceau de Tiny Glade** (trait perçant qui laisse des fleurs brûlantes), **Lance-croquettes d'épaule** (salve de 4 mini-missiles guidés), **Bouton d'urgence** (tous les 10 tirs, réunion d'urgence : toute la salle prend un coup et reste figée 1 s), **Pal-sphère** (en cloche ; capture un troll sous 30 % de vie, qui se bat pour toi), **Drone B-12** (lasers perçants tirés du drone), **Multi-outil** (laser de minage continu, sans ralentir ; un troll miné rapporte 2 Narouuuz), **!honteux** (marque le troll : +50 % de dégâts reçus, les tirs suivants foncent vers lui).

**XP des armes** : chaque arme gagne de l'XP avec les trolls éliminés pendant qu'on la tient (troll 1, nid 2, mini-boss 8, boss 10) : **niveaux 1 à 5** (10 / 25 / 45 / 70 XP), puissance ×1 / ×1,1 / ×1,25 / ×1,37 / ×1,55 (maîtrises comprises), et une **maîtrise** propre à l'arme aux niveaux 3 et 5 qui renforce ce que l'arme fait déjà plutôt que d'ajouter de la cadence ou des projectiles (ex. shuriken : ricochet sur les murs, puis perçants et plus gros ; Marteau BAN : mute qui fige, puis ban d'un troll sous 25 % ; Sablier : bulle plus grande, puis +30 % de dégâts dedans). Effets possibles : brûlure, ralenti, troll figé, recul, éclaboussure, coup critique, ricochet, achèvement. L'XP reste attachée à l'arme, même posée sur un piédestal : une commune bien montée peut valoir mieux qu'une rare toute neuve. Le niveau s'affiche dans l'interface (pastille « Nv » et barre), sur le piédestal et à la pause, qui liste les maîtrises débloquées ou à venir. Au banc d'essai, une arme niveau 5 vide les salles 30 à 45 % plus vite qu'au niveau 1.

**Retrouver son arme** : ton arme actuelle peut réapparaître (environ 1 fois sur 10) et elle arrive alors **une rareté au-dessus** (« ⬆ AMÉLIORATION »). L'ancienne reste sur le piédestal, à revendre avec R. Une arme déjà épique (ou légendaire) ne réapparaît plus.

### Potichats (24, chacun libérable une seule fois par partie)
Chaque potichat change une **mécanique** de jeu, jamais le retard. Cages garanties en salle de combat, étage par étage : **2-2-2 en Facile, 2-2-1 en Normal, 2-1-1 en Lolaptite énervée**, plus **25 %** de chances d'une cage dans la salle au trésor et **12 %** dans un coffre : en moyenne **8 / 7 / 6 potichats** par partie complète. Le potichat du perso joué peut apparaître aussi.

| Potichat | Famille | Passif |
|---|---|---|
| Julien | 💨 Mobilité | **1v1 Rocket League** : le dash devient un boost qui traverse et DÉMOLIT les trolls (×4 dégâts), invulnérable pendant le dash. Une fois libéré, il chambre Naru toutes les 35 à 60 s |
| Lolaptite | 📢 Chat | **BAN hammer** : 1 troll touché sur 10 est banni sur-le-champ (boss et mini-boss : ×3 dégâts à la place) |
| VinsGecko | 🐱 Équipe | **Collectionneur** : 1 troll éliminé sur 5 laisse une figurine qui se bat pour toi (3 au plus) |
| Valentin | 📢 Chat | **BÈÈH** : quand tu prends un coup, les trolls à l'écran deviennent des moutons 2 s (inoffensifs, +50 % de dégâts reçus) |
| LyricSkipper | 📢 Chat | **Quart d'heure béarnais** : en entrant dans une salle de combat, les trolls sont ralentis 3 s (60 %) *(objectif commun, palier 6)* |
| ChesterZedog | 📢 Chat | **Concert** : toutes les 20 s, les trolls à l'écran dansent, immobiles, 3 s |
| Acres_Sharingan | 💗 Câlin | **Menu du chef** : chaque salle nettoyée sert gaspacho (½ cœur), beignets de poulpe (+25 % de dégâts dans la salle suivante) ou cannelé (un câlin) |
| cocoline99 | 💰 Business | **Skymoi ?** : la Naroue ne tombe plus sur un malus, et chaque coffre donne deux récompenses |
| Titi_Tc59 | 🐱 Équipe | **Voix qui porte** : tes tirs traversent un troll de plus, et frappent le suivant 50 % plus fort |
| Honoré | 💨 Mobilité | **Grimpeur à la Alain Robert** : +1 saut en l'air (qui s'ajoute aux autres) et sauts muraux (on glisse contre un mur et on rebondit) |
| Klorokin | 🐱 Équipe | **Pépouze** : après 1 s immobile au sol, mode tourelle : cadence ×2 tant qu'on ne bouge pas |
| Tonewa2020 | 💰 Business | **Points de chaîne** : +1 Narouuuz par troll, et un câlin tous les 40 Narouuuz ramassés |
| Foxyes | 🔥 Chaos | **Il fait -8000** : 25 % de gel ; un troll gelé éliminé éclate et gèle ses voisins *(objectif commun, palier 9)* |
| Dubeys | 💨 Mobilité | **Pétition officielle** : +1 dash, et chaque troll éliminé recharge les dashs *(objectif commun, palier 7)* |
| Saucisson Normand | 💗 Câlin | **Je viens de débarquer** : +1 cœur max, puis +1 à chaque nouvel étage |
| Chocapic07 | 🔥 Chaos | **Petit-déj de champion** : les tirs envoient valser ; contre un mur, SLAM (dégâts doublés) |
| CrazyGroot | 💨 Mobilité | **CrazyGoat** : +40 vitesse, et on rebondit sur la tête des trolls (×3 dégâts) |
| tchernobyl_7 | 🔥 Chaos | **Réacteur n°7** : chaque troll éliminé laisse une flaque radioactive qui brûle 3 s |
| ctarwen | 💗 Câlin | **Immortalité prêtée** : une fois par étage, au lieu de mourir, retour à 2 cœurs |
| EdwigeRiyuk | 🔥 Chaos | **L'aura de Naru** (d'après le clip) : les trolls tout près de Naru brûlent dans son aura, même sans tirer |
| Tango | 🐱 Équipe | **Pas de deux** : un dash sur deux laisse un double qui danse 2 s ; les trolls le visent à ta place *(objectif commun, palier 2)* |
| Manonolita | 💰 Business | **Collecte BFO** : 1 € par troll éliminé dans la cagnotte des petits nanimaux ; à 30 €, un cœur soigné (ou +0,5 Attaque si les cœurs sont pleins) *(objectif commun, palier 4)* |
| Jake (FPTeam) | 💗 Câlin | **La main tendue** : le premier coup reçu dans chaque salle de combat devient une caresse, sans dégâts *(objectif commun, palier 10)* |
| Giu | 💰 Business | **Stand de speculoos** : chez Zato tout est 10 % moins cher, et chaque boutique offre un speculoos (+1 cœur soigné) *(objectif commun, palier 11)* |

**Familles** (6 familles de 4 ; 2 potichats de la même famille, 3 pour plus fort) : 💨 Mobilité (dashs rechargés en 1 s / 0,7 s au lieu de 1,3 s), 🔥 Chaos (aura, flaques et éclats 25 % / 50 % plus grands, trolls projetés 25 % / 50 % plus loin), 🐱 Équipe (+10 % / +20 % de dégâts), 📢 Chat (ban, moutons, danse et ralenti 30 % / 60 % plus fréquents ou plus longs), 💗 Câlin (1 / 2 câlins au début de chaque étage), 💰 Business (Zato à −20 % / −35 %, et +5 Narouuuz par coffre à 3).

**Dash** : chaque dash utilise une **charge** (pastilles bleues à droite des cœurs). Une charge se recharge en 1,3 s, qu'on soit au sol ou en l'air ; les « +1 Dash » ajoutent des charges, Dubeys recharge tout à chaque troll éliminé, la famille Mobilité recharge plus vite.

## Personnages

Choix sur l'écran d'accueil (C ou clic sur un portrait ; LB / RB à la manette ; seuls les persos débloqués défilent, les autres restent un mystère). Chaque perso incarne un gameplay : un **talent de départ** qui **grandit à chaque boss vaincu** (boss 1 et boss 2 ; le 3e termine la partie), et un malus. Tous ont les mêmes dégâts et la même cadence, et aucun n'a d'arme fétiche. La fiche et la pause (« ⭐ TALENT ») montrent le talent et ses paliers ; une ligne sous les dashs montre son état en partie.

**Le Potichapon** : chaque partie commence sans arme. Dans la salle de départ, une machine à capsules en tête de potichat tourne toute seule pendant que le nom du niveau s'affiche, puis envoie une capsule au perso : une arme **au hasard parmi celles débloquées, commune et niveau 1** (pas les armes à rareté fixe), équipée d'office, sans rien ramasser. Si on quitte la salle avant la fin, l'arme suit quand même. Les persos se débloquent avec l'objectif commun ; l'icône du perso s'affiche au classement.

| Perso | Talent de départ | Boss 1 vaincu | Boss 2 vaincu | Malus |
|---|---|---|---|---|
| 🥷 Naru — *Maître d'armes* | l'arme gagne de l'XP ×1,5 | l'arme en main monte d'une rareté (déjà légendaire : +0,5 Attaque) | pareil | chez Zato, tout coûte 25 % plus cher |
| 🚗 Julien — *Rocket League* | double saut | **boost** : maintenir saut en l'air pour s'envoler (jauge de 1,5 s, rechargée au sol) | **vol libre** : il vole partout, à travers les plateformes (pas les murs) | −1 cœur max |
| 🔨 Lola — *Élémentaliste* | 20 % de chances par coup d'un élément, tous de même force : chacun ajoute 30 % des dégâts du coup et un contrôle (🔥 brûlure : 40 % en 3 s, sans contrôle ; ❄️ gel : ralenti 2,5 s ; ⚡ éclair : sonné 0,8 s ; 🪨 pilier : éjecté). Sur un boss, le contrôle devient +30 % de dégâts. La chance par coup baisse un peu avec les armes rapides et monte avec les lentes | dégâts et durées +50 %, et chaque élément touche aussi les voisins (l'éclair rebondit sur 2 trolls) | 30 % de chances par coup | démarre sans dash (les « +1 Dash » trouvés comptent) |
| 🦎 VinsGecko — *L'album Panini* | démarre avec un potichat ; chaque troll éliminé = 1 vignette, à 70 un potichat apparaît en cage. **Ces potichats en plus ne comptent pas pour l'objectif commun** | album à 55 vignettes | album à 40 vignettes | pas de chance : 1 fois sur 3, une arme tirée perd une rareté ; 40 % de clés en moins |
| 🎮 Lou — *Cœur d'artichaut* | +1 cœur max ; un cœur ramassé en trop devient ½ cœur max, rempli tout de suite | le premier coup de chaque étage est annulé | un cœur en trop donne 1 cœur max entier | les armes gagnent 25 % d'XP en moins |
| 💳 Zato — *Coinflip* | 30 Narouuuz au départ ; +1 % de dégâts tous les 2 Narouuuz en poche (jusqu'à +50 % à 100) | paliers de richesse : 30 → chaque troll éliminé lâche 1 Narouuuz de plus ; 60 → ses coups éclaboussent autour (30 %) ; 100 → ses tirs traversent un troll | +1 % de cadence tous les 4 Narouuuz (jusqu'à +25 %) | touché, il perd 5 Narouuuz pour de bon |

Si le perso joué est aussi un boss, un PNJ ou un potichat, **Naru prend sa place**, avec un échange de répliques dans le chat : Naru au volant de la voiture de Julien, Naru avec la perruque de Lolaptite, Naru à genoux dans la salle de la bague quand on joue Lou, Naru marchand par intérim (et en retard à l'ouverture) quand on joue Zato. Un perso joué ne se libère pas lui-même en potichat.

## Objectif commun

Les potichats sauvés par **tous les joueurs** (parties perdues comprises) s'additionnent sur le serveur, **pondérés par la difficulté** : ×1 en Facile, ×1,5 en Normal, ×2 en Lolaptite énervée (arrondi ; le bonus est affiché sous le choix de la difficulté et en fin de partie). Jouer plus dur fait avancer les paliers plus vite, même si on y sauve moins de potichats. **12 paliers** (50, 120, 220, 350, 500, 700, 950, 1 250, 1 600, 2 000, 2 500, 3 000) débloquent pour tout le monde les persos, les 9 niveaux parodiques, leurs armes, les potichats Tango, Manonolita, LyricSkipper, Dubeys, Foxyes, Jake (FPTeam) et Giu, puis un bandeau doré (la plaque du bandeau passe en or ; le bandeau garde la couleur du perso, bleu pour Naru). L'écran d'accueil montre la progression, un indice mystère pour le palier suivant et le dernier contenu débloqué (son effet au survol de la souris ; à la manette, il défile). En local, `?palier=N` simule N paliers atteints.

Sur l'écran d'accueil, le panneau **Objectif commun** montre la progression et l'indice du prochain palier ; juste en dessous, **Succès débloqués** garde l'historique de tout ce que la communauté a débloqué, palier par palier (une icône par nouveauté, son détail au survol ; à la manette, les détails défilent tout seuls).

## Contenu

- **12 niveaux, un par boss.** Chaque partie en tire **3 au hasard**. La difficulté dépend de l'étage, pas du niveau : à chaque étage, les trolls ont +40 % de PV (+50 % pour le boss), sont 12 % plus nerveux et tirent 8 % plus vite, et il y en a davantage. Les prix de Zato montent de 25 % par étage (le loot rapporte plus loin dans la partie). Les neuf derniers parodient les jeux streamés par Naru.

| Niveau | Jeu parodié | Boss |
|---|---|---|
| Le Narubar | — | Lolaptite énervée |
| Les abysses de Subnauticaca (gravité réduite, nage) | Subnautica | Léviathan |
| Arène de la Croquette League | Rocket League | Julien, 1v1 Rocket League |
| La Station Sébastopoubelle (conduits, écrans verts) | Alien: Isolation | **La Bête de Sébastopoubelle** |
| Âtrebois : la boucle des 22 minutes (gravité réduite) | Outer Wilds | **Le Soleil — supernova dans 22 min** |
| Le Supermarché de Zato (rayons, prix délirants) | Supermarket Simulator | **Zato, le marchand** |
| Lumière : l'Expédition 33 (et demie) | Clair Obscur: Expedition 33 | **La Peintresse** |
| Jour 7 : la Horde (lune de sang, ruines) | 7 Days to Die | **Le Zombie Démolisseur** |
| La Vallée de Stardoux (ferme de M. Pooorc) | Stardew Valley | Monsieur Pooorc |
| Les Zims 4 : la maison témoin | Les Sims 4 | **La Faucheuse des Zims** |
| Le Tombeau de Tomb Raideur | Tomb Raider | **Le Pharaon maudit** |
| ARK : Survie Approximative (volcan, fougères) | ARK | **Le Rex alpha** |
| *Débloqués par l'objectif commun :* | | |
| La Lane du milieu | Predecessor | Le Jungler qui ne gank jamais (farm son camp — vole-le pour le faire tilter —, se cache dans les buissons, ping « ! » avant de ganker, Smite ; phase 2, Flash dans ton dos ; phase 3, **le Nashor** : il va le prendre et finit au Smite, mets le dernier coup avant lui pour le voler) |
| GTA 6 : encore reporté (tuer vite fait venir la police) | GTA 6 | Le Calendrier des reports (pages « REPORTÉ » = +1 min de retard ; voitures qui traversent l'arène, étoiles de recherche qui font venir les flics ; phase 3, **l'hélico de police** : son projecteur te verrouille puis il arrose, sauf si tu t'abrites sous une plateforme) |
| Tiny Glade pépouze | Tiny Glade | Le Mouton architecte (piliers qui sortent du sol ; blindé tant que ses tours de guet tiennent ; pauses café où il encaisse plus ; phase 3, **le rempart** : un mur de pierre entre lui et toi, percé de deux fenêtres, reconstruit ailleurs toutes les 9 s) |
| Le Vaisseau Sus (des trolls innocents… jusqu'à ce qu'on s'approche) | Among Us | L'Imposteur (passe par les conduits ; se cache parmi des membres d'équipage identiques — taper un innocent le soigne ; sabotage des lumières) |
| Palmonde | Palworld | Le DRH des Pals (Pal-sphères qui te capturent ; chaîne de production qui te déporte tant que les ouvriers travaillent ; licenciements : il te lance ses Pals ; phase 3, il monte sur **Jetragros** : sa monture encaisse tout, abattue il tombe sonné et prend +50 %) |
| Night Cité 1.0 (trolls qui traversent les murs) | Cyberpunk 2077 | Le Bug T-pose géant (passe sous le sol et ressort sous toi ; zones « texture manquante » ; bras-hélices au patch 2.0 ; phase 3, **bug de physique** : gravité au quart pendant 5 s et voitures qui flottent en tournant) |
| Stray : la ville des chats (le perso joué devient un chat) | Stray | L'Essaim (un vrai nuage de Zurks qui fond sur toi et rétrécit avec sa vie ; se divise ; en phase 3, **B-12 allume sa lampe UV** : un cône de lumière violette qui change de place toutes les ~6,5 s, annoncé 1 s avant ; l'essaim le contourne et ne plonge pas sur toi quand tu es dedans (il pond de loin), les Zurks isolés y grillent, et s'il le traverse, il est ébloui : +50 % de dégâts pendant 1,2 s) |
| Armored Croquette VI (mechas à bouclier) | Armored Core VI | **Balteux, le contrôle de compétence** (robot volant inspiré de Balteus : esquives en « quick boost » ; **bouclier pulse** (barre bleue) qui encaisse tout tant qu'il tient, et le déséquilibre en cassant ; **jauge de choc** (barre orange) qui se remplit à chaque coup et redescend si tu arrêtes : pleine, « équilibre rompu », il chute, figé 2,2 s, +60 % de dégâts ; phase 1 missiles et fusil à impulsions, phase 2 barrages de missiles, phase 3 bouclier rechargé une fois et **lame de feu** : trajectoire affichée, puis charge qui sème des braises) |
| No Naru's Sky (planète, couleurs et gravité au hasard à chaque partie) | No Man's Sky | La Créature procédurale (génome tiré au hasard à chaque phase : forme, couleur et 2 capacités parmi 6 ; phase 3, **la scission** : deux corps, un gène chacun, une seule vie partagée) |

Chaque boss de ces niveaux a ses **phases** (annoncées à l'écran) : 2 en Facile, 3 en Normal et en Lolaptite énervée, où elles sont plus nombreuses et plus rapides.
- **Chaque étage est un labyrinthe de 12 salles** sur une grille : départ, salles de combat, trésor, boutique de Zato, La Naroue et le boss (toujours au bout d'une branche, à au moins 3 salles du départ). Les salles sont reliées par :
- **Salle de défi** (une par étage, « ⚑ DÉFI ») : les portes se verrouillent et 3 vagues de trolls du niveau arrivent (4 au dernier étage ; la dernière vague contient le duo de synergie en double). Récompense : la **récompense garantie** (ci-dessous), un boost de stat, 10 à 20 Narouuuz, une clé, un cœur et une Bibiffle.
- **Récompense garantie** (mini-boss, défi) : ces salles remboursent toujours le temps investi. Une autre arme, **une rareté au-dessus de la tienne** (rare au moins, légendaire au plus) et **au même niveau que la tienne** (elle a déjà servi) : strictement meilleure. Si ton arme est déjà légendaire, un **potichat en cage** s'ajoute une fois sur trois (sinon, ou s'il n'en reste plus, un boost).
- **Le Stand de tir** (« 🎯 STAND DE TIR », ◉ sur la mini-carte ; une seule fois par partie, à un étage au hasard, comme Lou Prems ; ex-Salle du Temps) : les portes se verrouillent, pas un troll, mais **des cibles** un peu partout (8 / 11 / 14 selon l'étage). Un coup suffit pour en éclater une : tir, coup de près, explosion ou allié. Elles sont **fixes** ou suivent une **trajectoire prévisible**, dessinée en pointillés : va-et-vient horizontal ou vertical, cercle (dès l'étage 2), huit (étage 3). Des flèches au bord de l'écran montrent celles hors champ. **Chrono** : 2,6 s par cible + 8 s, ×1,15 / ×1 / ×0,9 selon le mode, calculé à l'entrée selon l'arme tenue : les armes lentes sur cibles en l'air (tir en cloche, pièges au sol : `TIR_K`, mesuré au banc) ont jusqu'à ×2. **Le retard est figé** (« tout le chat a mis le stream en pause pour regarder »). **Réussite** : petit bonus, puisque la salle ne coûte pas de temps : un boost de stat, 8 / 12 / 16 Narouuuz, une clé et une Bibiffle ; avec 30 % du chrono d'avance (« carton plein »), 6 Narouuuz et un cœur en plus. **Échec** : le stream reprend, +3 min de retard par cible ratée (15 au plus), pas de bonus.
- **Salle Mini-boss** (rare : sur 60 % des étages, une au plus, « ✪ MINI-BOSS », optionnelle) : une arène d'un seul écran, comme celle du boss, les portes se verrouillent, et **une seule créature** à affronter, propre au niveau et inspirée du jeu parodié. Elle blague pendant le combat, change de rythme à mi-vie et lâche une dernière réplique en tombant. Ses PV sont étalonnés au banc pour qu'elle tombe en ≈ 22 s pour le robot (un boss : ≈ 53 s). Le retard reste au tarif « chat captivé » (×0,2) : ce n'est pas un boss. Récompense : la récompense garantie, une fois sur deux un boost de stat, 6 à 12 Narouuuz, une clé et une Bibiffle ; 8 XP pour l'arme tenue.

  | Niveau | Mini-boss | Le gag |
  |---|---|---|
  | Narubar | Le Roi du Spoil | te raconte la fin de tous les films |
  | Abysses | Le Stalker collectionneur | veut récupérer sa ferraille |
  | Arène | Le Bot All-Star | « What a save! » en boucle, démolitions |
  | Station | Le Joe superviseur | « Restez calme. » Et ton retard a été noté. |
  | Outer | La Baudroie mère | aveugle : elle charge si tu bouges, saute ou dashes |
  | Supermarché | La Caisse automatique | « Article inattendu dans la zone d'ensachage » |
  | Clair | Le Grand Mime | muet, il devient intangible en « faisant le mur » |
  | Horde | La Hurleuse | son cri te ralentit |
  | Stardoux | Le Corbeau des cultures | vole tes panais, appelle ses cousins |
  | Zims | Le Sim cuistot | « Sul sul ! », la cuisine brûle |
  | Tombeau | Le Rocher qui roule | piège de 1996, il roule et roule encore |
  | Ark | Le Dodo alpha | niveau 150, toujours aussi inutile |
  | Lane | Le Héraut de la Faille | le jungler devait le prendre |
  | GTA | L'Influenceur Florida Man | flash selfie, « abonne-toi » |
  | Glade | Le Nuage grognon | averses et éclairs sur le pique-nique |
  | Sus | Le Crewmate rose | « Vote Naru » : le vote te ralentit |
  | Pal | Le Pal en grève | préavis déposé, sphères renvoyées |
  | Night Cité | La Voiture qui spawne dans le ciel | glitch, téléportation |
  | Stray | La Sentinelle anti-chats | projecteurs et tirs de sommation |
  | Armored | Le Juggernaut croquette | blindage avant à 100 % |
  | No Naru's Sky | Le Ver géant des sables | surgit sous tes pieds |
  - des **portes** à gauche et à droite, au niveau du sol ;
  - des **trappes** dans le sol : on descend avec S (↓ à la manette), comme pour quitter une plateforme ;
  - des **ouvertures au plafond**, atteintes par un escalier de plateformes (en nageant dans les abysses).
- Il y a toujours **plusieurs chemins** (2 à 4 boucles par étage). On peut **revenir en arrière** : les salles gardent leur état (arme laissée sur un piédestal, Zato, plantes…).
- Les **salles de combat sont facultatives** : on peut filer au boss, ou explorer pour les potichats, les Narouuuz et le loot (le chat captivé rend l'exploration peu coûteuse en retard). Une salle de combat dans laquelle on entre se verrouille jusqu'à ce qu'elle soit nettoyée et son potichat libéré.
- **Lieux clés mis en évidence** : enseignes néon au-dessus des portes (« ¤ ZATO », « ★ TRÉSOR », « ◎ NAROUE », « ☠ BOSS », « ▶ DÉPART »), flèches au bord de l'écran pour les portes hors champ, et une **mini-carte** qui se dévoile en explorant (salles visitées, salles voisines en « ? », icônes des lieux clés).
- Sur la mini-carte, l'icône de la salle de la clé, de la salle de défi, de la salle Mini-boss et du Stand de tir se **grisent** une fois la clé récupérée, le défi réussi, le mini-boss vaincu ou le chrono terminé.
- **Câlin (« !calin »)** : un cœur bonus (icône : un cœur qui se fait un câlin), affiché à droite des cœurs. Il encaisse les coups en premier et ne se soigne jamais. Il peut sortir d'un coffre ou d'une salle de défi (boost « !câlin »), ou de la bague de Lou Prems.
- Après le boss, un **portail** mène à l'étage suivant (au BFO au dernier étage) : on y entre avec la touche d'action (E, B ou ○), comme pour admirer une plante.
- Les salles de combat font environ 2 écrans de large et sont découpées en **3 ou 4 mini-salles** (sans chargement), chacune avec son relief : colline, vallée, plateau, escalier, tours (on grimpe en zigzag) ou bosses. Elles sont séparées par des **cloisons percées** (ouverture au sol et passage de la passerelle) ou des **murets** de 2 cases à sauter, et les trolls sont répartis entre elles. Le sol est fait de **vraies pentes** à 45° (les pieds suivent la rampe en continu, à la montée comme à la descente, et on peut atterrir dessus ; plus aucun trou ; aucune plateforme à moins de 3 cases du sol), plafond qui descend par endroits, corniches qui sortent des murs, **murs flottants** dans le style du niveau, et des **parcours en hauteur** pour traverser la salle sans toucher le sol : une passerelle principale à hauteur fixe d'un bout à l'autre (3 cases au-dessus du sommet de la colline, trous de 2 à 3 cases), des marches d'accès depuis les creux (3 cases de montée au plus) et une passerelle haute au-dessus des trous. Ruches et lustres s'accrochent sous les passerelles. Plus de tremplins. Des flèches indiquent la cage hors écran.
- **Décor interactif** (salles de combat et de défi) : 1 à 3 objets propres au niveau, qui ne blessent jamais Naru. À faire exploser en 2 tirs : Tonneau de Narubière (mousse qui ralentit), Bouteille d'oxygène (souffle qui repousse), Extincteur (gèle), Pyramide de conserves (les boîtes partent en projectiles), Pot de peinture (flaque collante), Bidon d'essence (grosse explosion qui enflamme), Jarre maudite (nuage toxique), Buisson de narcobaies (endort). Suspendus, on tire sur la corde : Ruche (essaim d'abeilles) et Lustre (écrase ce qui est dessous). Arène : pastilles de **boost** (3 s plus rapide, on démolit les trolls au contact sans prendre de dégâts). Âtrebois : **geysers** qui éjectent trolls et Naru. Les explosions déclenchent les objets voisins.
- À l'entrée d'une salle, aucun troll n'est à moins de ~11 cases de Naru (même nombre de trolls, placés plus loin).
- **Contre le camping au bord** :
  - **Ferme à bots** (2 salles de combat sur 3) : au sommet de la colline du milieu, elle fait apparaître un troll toutes les ~5 s (10 au plus, 5 vivants au plus) ; la salle ne s'ouvre qu'une fois la ferme cassée.
  - **Renforts dans le dos** : si Naru reste collé à un bord 7 s alors qu'il reste des trolls, deux trolls tombent du plafond derrière lui (annoncés par des « ! » ; 3 fois par salle au plus).
  - **Traits de trolls** : bouclier devant (les tirs de face font 15 % des dégâts : frappe de dos ou d'en haut), tireur planqué (garde ses distances, vise avec un laser puis tire), volant qui pique (« ! » puis plongeon sur Naru).
- Les trolls n'apparaissent plus sur les corniches ni sur les murs flottants ; s'il ne reste qu'un ou deux trolls et que l'un n'a pas été touché depuis 18 s, il redescend au sol près de Naru.
- **61 trolls, 5 propres à chaque niveau (6 au supermarché)** (au moins un volant par niveau ; ✈ = vole, 👻 = traverse le décor). Une salle sur deux environ contient le **duo de synergie** du niveau.

| Niveau | Trolls | Duo de synergie |
|---|---|---|
| Le Narubar | Spoileur (crie la fin), Chocolatine (gros bonds, miettes au sol), Dame du CDI (onde « CHUT » : plus de tir), Perruche ✈ (piqué), **Banni fantôme** ✈👻 (réapparaît dans ton dos « nouveau compte ! » ; on voit sa silhouette et un « ! » 0,9 s avant qu'il réapparaisse, à bonne distance) | CHUT de la dame du CDI + piqués des perruches |
| Les abysses de Subnauticaca | Bisounou ✈ (fonce), Méduse ✈ (s'électrifie), **Crabe « Bye la station »** (court de côté, bulles), **Anguille** ✈👻 (ondule à travers le décor, décharges), **Mine** ✈ (dérive, s'arme, explose) | Anguille + mines |
| Arène de la Croquette League | Rusheur (charge), Spammeur (rafales de notes), Bot « What a save! » (voiture), **Ballon fou** ✈ (rebondit partout), **Supporter** (la ola au sol, **motive les trolls autour** : ils attaquent 60 % plus souvent) | Supporter + rusheurs |
| La Station Sébastopoubelle | **Joe l'androïde** (avance sans courir, « restez calme », **se relève une fois** : il veut pas arrêter de mourir), **Câlinvisage** (saute au visage), **Paniqueur** (court partout en tirant au hasard, « PANIC ! »), **Queue dans les conduits** ✈👻 (suit Naru au plafond, puis plonge), **Caméra de sécurité** ✈ (laser, et **alerte les trolls autour**) | Caméra + androïdes |
| Âtrebois | **Baudroie** ✈ (aveugle : **fonce sur le bruit** si Naru court, dashe ou tire), **Navette de Naru** ✈ (vol approximatif, puis FACEPLANT explosif), **Rôtisseur de guimauves** (guimauves enflammées en cloche), **Matière fantôme** ✈👻 (presque invisible), **La Lune qui veut pas** ✈ (orbite, te repousse, cratères) | Baudroies + navettes |
| Le Supermarché de Zato | Caddie fou (n'arrive pas à freiner), Arnaqueur (vole 2 ¤ au contact), Meule de comté « Comteeey » (roule puis fonce), **Caisse enregistreuse** (rafales de tickets « BIP »), **Yaourt à 1000 $** (bondit, rapporte 3 ¤), **Voleur « Free money »** (ramasse tes pièces, t'en pique une et file) | Caddie + caisse |
| L'Expédition 33 | **Nevron tour par tour** (« SON TOUR » : il attaque ; « TON TOUR » : il attend et **encaisse ×1,5**), **Mime** (t'envoie une boîte invisible qui **ralentit**), **Pinceau** ✈ (fait couler de la peinture), **Banane mâchouillée** (jette des peaux qui restent au sol), **Le rire de Lola** ✈ (couronne de « HA HI HO ») | Mime + pinceau |
| Jour 7 : la Horde | **Zombie** (se jette sur toi), **Chien zombie** (charge), **Vautour** ✈ (piqué), **La hurleuse « WIWIWI »** (cri qui **ralentit** et **appelle un zombie**), **Zombie flic** (crache de l'acide, **explose en mourant**) | Hurleuse + zombies |
| La Vallée de Stardoux | **Slime** (se divise en deux petits slimes), Cochonnet (bondit sur toi), Poule ✈ (pond des œufs), Mouches ✈👻 (essaims de 3), Épouvantail (lâche des corbeaux qui te suivent) | Épouvantail + poules |
| Les Zims 4 | **Zim** (parle zimlish : « SUL SUL »), **Feu de cuisine** (braises, **se propage**, 4 au maximum), Aspirateur (aspire Naru et avale les Narouuuz), **Facture** ✈ (te suit, **te prend 2 ¤** au contact : « trop bien de l'argent… ah bah non »), **Fantôme de Zim** ✈👻 (« BOUH ») | Feu + Zims |
| Le Tombeau de Tomb Raideur | **Momie** (bandelettes qui **ralentissent**), **Chauve-souris** ✈ (piqué), **Rocher roulant** (prend de la vitesse, rebondit sur les murs), **Piège à fléchettes** (tire quand tu passes devant), **Scarabées** ✈👻 (essaims de 3) | Piège + momies |
| ARK : Survie Approximative | **Raptor** (charge en bondissant), **Dodo** (ne regarde pas où il va, tombe tout seul, « C'EST NUUUL »), **Ptérodactyle** ✈ (lâche des cailloux), **Dilophosaure** (collerette, venin qui **ralentit**), **Compys** (meutes de 3) | Dilophosaure + raptor |

Les trolls qui volent tes Narouuuz (Arnaqueur, Aspirateur, Voleur, Facture) les rendent à leur mort.
- **12 boss**, chacun lié à son niveau : **Lolaptite énervée** (BAN hammer, faisceaux BAN), **Léviathan de Subnauticaca**, **Julien en 1v1 Rocket League** (renvoie le ballon dans sa voiture ; **aériennes** : si toi ou le ballon êtes en hauteur, il saute puis booste en diagonale vers vous), **La Bête de Sébastopoubelle** (rôde au sol, puis se cache dans les conduits où seul le bip du détecteur la trahit — intouchable — et retombe sur Naru ; coupures de courant à mi-vie), **Le Soleil d'Âtrebois** (éruptions, navettes, et toutes les « 22 minutes » une supernova en faisceaux ; en phase 2, le trou noir de Sombronce **respire** : calme, « il inspire… », puis 2,2 s d'aspiration visible ; tomber dedans te recrache toujours au **trou blanc** marqué « SORTIE » au sol), **Zato** (étiquettes de prix en cloche, blagues ratées à tête chercheuse, pluie de pièces « SOLDES », appelle deux arnaqueurs à mi-vie), **La Peintresse** (Gommage en faisceaux, pluie de pétales, invoque des Nevrons ; passe de 33 à 32 à mi-vie), **Le Zombie Démolisseur** (charges, sauts, appelle la horde, et plante des **barricades** de pieux de part et d'autre de Naru pendant 6 s : ses charges s'y fracassent et il reste sonné plus longtemps ; lune de sang : la horde arrive par les bords et ses charges contre le mur **effondrent une plateforme**, rebâtie 9 s plus tard ; dernière phase : la bombe de son torse explose toutes les 5 s, et **la toucher de face, d'assez près, quand elle clignote vite** la fait sauter sur lui : −10 % de PV et sonné), **Monsieur Pooorc** (charges, fromages rebondissants, éboulis), **La Faucheuse des Zims** (faux à tête chercheuse, « piscine sans échelle », fantômes), **Le Pharaon maudit** (scarabées, malédiction, ânkhs en cloche, rocher roulant), **Le Rex alpha** (charges, rugissement qui pétrifie, sauts, compys). Zato vaincu : -50 % et de nouveaux dialogues (vexés) dans ses boutiques.
- **Phase 3 de chaque boss** (déc. 2026) : chacune ajoute sa propre mécanique, pas seulement plus d'attaques. **Lolaptite** : sondage « Bannir Naru ? » (le chat vote OUI tout seul ; tire dans l'urne NON : renversé, elle est en timeout 3 s et prend +60 % ; sinon trois BAN d'affilée). **Julien** : mode **Rumble** (bonus annoncé au-dessus de lui : ventouse qui t'attire, un dash l'arrache ; congélateur qui te gèle ; botte en zone). **La Bête** : elle a appris, les casiers ne marchent plus ; une jauge de **bruit** (courir, dasher, tirer) : quand elle disparaît, reste immobile et silencieux et elle tombe loin, vulnérable. **Zato** : il **solde les plateformes** (étiquette, puis « VENDU », 6 s) pendant que les caddies passent. **Monsieur Pooorc** : l'**hiver**, le sol gèle et tu glisses ; lui repart sonné en glissant après un mur, boules de neige. **La Faucheuse** : **la maison brûle**, les plateformes prennent feu (fumée, puis flammes) pendant que la piscine monte toujours. **Le Pharaon** : **le plafond à pics descend**, chaque vase allumé le fait remonter (et il remonte quand le sarcophage est ouvert). **Le Rex et son ptéro** : **livraison de Rex**, le ptéro l'attrape, le monte au-dessus de toi (cible au sol) et le lâche. Les autres : voir le tableau des niveaux.
- **Les potichats sortent toujours d'une cage** : des cages garanties en salle de combat, étage par étage **2-2-2 en Facile, 2-2-1 en Normal, 2-1-1 en Lolaptite énervée**, plus parfois sur un piédestal au trésor (25 %) ou dans un coffre (12 %). En visitant tout, une partie finie donne en moyenne **8 / 7 / 6 potichats** (simulation, déc. 2026). Coffres (3 par étage, une clé chacun) : 12 % un potichat, 20 % deux Bibiffles, 20 % une arme **au moins rare**, 48 % un boost. Les **boosts** (coffres, défi, mini-boss, Stand de tir) sont tous sensibles : +0,5 Attaque (≈ +14 %), +1 Cœur, +1 Dash, Arme améliorée (une rareté et un passif de plus), !câlin.
- **Piédestaux** : salle au trésor (une arme ; 25 % une cage de potichat, 35 % une Bibiffle), boutique de Zato (**une** arme, gaspacho, une Bibiffle, **une clé de coffre** et un **câlin à emporter** qui encaisse le prochain coup). Prix ×1 / ×1,5 / ×2 selon l'étage, multipliés par la difficulté, et **+15 % à chaque achat chez Zato** pour le reste de la partie), salle de la clé, coffres, récompenses de défi / mini-boss / Stand de tir, bague de Lou Prems, compagnons des boss.
- **Bague de Lou Prems** : un bonus et un malus de même poids. Gros (tier 2) : Arme de mariage (une rareté de plus), +2 cœurs max, **« Merci mon chaton »** (Lou-Marine rejoint l'équipe et tire à tes côtés, 2,5× plus fort qu'un potichat), un potichat témoin (sa cage apparaît), contre −1 cœur max, arme rayée (une rareté de moins), −1 saut, ou les invités débarquent (+2 trolls par salle de combat jusqu'à la fin de l'étage suivant). Moyens (tier 1) : voyage de noces (+1 dash et +1 saut), cagnotte (+30 Narouuuz), cadeau de Bibite (+2 Bibiffles et 5 au plus), +2 clés, Lou gère l'agenda (retard −40 %), contre belle-maman (+45 min), le traiteur de Zato (la moitié des Narouuuz), −1 dash, ou la lune de miel (prochaine salle de combat dans le noir). Si tu refuses (touche R), pas de malus : Lou Prems sort un calendrier qui s'effeuille (« JOUR 1 : Pas aujourd'hui », « JOUR 47 : Il admire une plante »… jusqu'à JOUR ∞), retourne son sablier, tape du pied, regarde sa montre, et une araignée finit par tisser sa toile sur sa tête.
- Le potichat en cage d'une salle de combat est **obligatoire** à libérer (il suffit de passer devant) pour rouvrir les portes de la salle. Il donne son passif et suit Naru, sans tirer (déc. 2026 : seule Lou Prems et le troll capturé à la Pal-sphère tirent avec toi). Les cœurs lâchés par les trolls : 4 % en Facile, 3 % en Normal, 2 % en Lolaptite énervée, jamais sur un troll tué par un allié, et ils disparaissent au bout de 20 s.
- Plateformes générées pour être toujours atteignables (le double saut vient du potichat Honoré ou de Julien).
- Jauge de **Retard** : admirer une plante soigne mais coûte +15 min ; toutes les 90 min le chat s'impatiente.
- **Temps figé** chez Zato (« il a revendu l'horloge du stream sur Vinted »), chez Lou Prems et devant la Naroue (« la Naroue tourne, le temps non »), comme au Stand de tir. Le malus « +30 min » de la roue s'applique quand même.
- **Boss étalonnés** : chaque boss a un multiplicateur de PV (`BOSS_CAL`) pour tomber en moyenne dans le même temps que les autres (mesuré au banc, `calibrateBosses()`). Pooorc et le Pharaon sont gardés à ×0,5 : le robot rate leurs mécaniques.
- **Le chat captivé** (déc. 2026) : tant qu'on explore, le retard monte 5 fois moins vite (« 😺 captivé ×0,2 » à côté du compteur) ; face à un boss vivant, tout le BFO attend et il monte à vitesse normale (« ⚠ BOSS ×1 »). Les boss ont aussi bien plus de PV aux étages 2 et 3 (×1 / ×2,5 / ×4 en Normal). Résultat voulu : filer au boss avec l'arme de départ n'est plus le plus rapide (le boss dure trop longtemps et devient dangereux), sauf si on a trouvé tôt une arme épique ou légendaire. Calibré au banc d'essai (`benchBoss` dans `outils/banc-equilibrage.html`).
- Faux chat Twitch qui réagit à la partie.
