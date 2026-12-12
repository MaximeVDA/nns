# Feuille de route — décembre 2026

Ce qui a été décidé avec Maxime le 09/12/2026, avant l'arrivée des premiers joueurs réguliers (4-5 au départ). Rien de tout ça n'est encore dans le jeu.

## Règles de conception

- **Chaque partie, on fait avec ce que le jeu propose** : pas de choix d'arme au départ, Zato ne vend qu'**une** arme au hasard, pas de relance.
- **Chaque arme a sa propre façon de jouer** : pas l'impression de refaire toujours la même chose.
- **Chaque arme fait de vrais dégâts** : les salles se verrouillent, on ne doit jamais rester bloqué.
- **Les personnages jouables sont équilibrés entre eux** et ne sont jamais de simples skins.

## Phase 1 — Équilibrage et lisibilité

**Faite le 09/12/2026** : banc d'essai `outils/banc-equilibrage.html` ; raretés ≈ ×1,15 / ×1,3 / ×1,5 ; shuriken +15 % ; armes hors normes ramenées (Cri, Fleur de feu, Pain au chocolat, Patience, Katana, GTA 6, ChesterSong) et armes faibles +10 % ; modes refaits (Facile pépouze avec une montée par étage plus douce, Normal ≈ ancien Facile, Lolaptite exigeant) ; boosts « +1 Attaque » ramenés à +0,5 ; Zato ne vend plus qu'une arme (+ un câlin à emporter) ; bandeau d'arme court, icônes sur le piédestal, comparaison à la pause ; bulles de Zato, de Naru et de Lou qui ne recouvrent plus celles des piédestaux ; clignotement en vie critique. Reste à faire dans cette phase : départager les armes qui se ressemblent et revoir les synergies (à faire avec l'XP des armes, phase 2).

**Constat** : les bonus se multiplient. Une arme trouvée fait ×1,2 à ×1,4 le shuriken, puis la rareté multiplie dégâts × cadence (rare ≈ ×1,4, épique ≈ ×2, légendaire ≈ ×3,4), et les passifs s'ajoutent. Une rare ≈ ×1,8 le shuriken, une épique ≈ ×2,9. Le début est trop dur, la suite trop facile, quel que soit le mode (Lolaptite fini en 12h48).

- Renforcer le shuriken pour que l'étage 1 se joue bien avec lui.
- Raréfier la puissance brute : rareté ≈ ×1,15 / ×1,3 / ×1,5 ; la rareté vaut surtout par ses **passifs**.
- Revoir les 3 modes : **Facile** vraiment pépouze (trolls moins résistants et moins nombreux, montée par étage plus douce), **Normal** ≈ l'actuel Facile, **Lolaptite** exigeant même avec une bonne arme.
- **Banc d'essai** : temps pour vider une salle par arme, rareté, mode (et plus tard par personnage), pour régler sur des mesures.
- Passer en revue les armes qui se ressemblent (ChesterSong / BazooKat à tête chercheuse ; Fibre / Ring Light / Micro en ligne) et les synergies arme × potichat trop fortes ou inutiles.
- **Texte des armes** : à la prise, un bandeau court (~1,5 s, « Katana du Hokage · rare · 🔥 ») ; sur le piédestal : nom, anneau de rareté, icônes des passifs, niveau ; **tout le détail à la pause**, avec un **comparatif** arme équipée / arme du piédestal proche.
- **Textes superposés chez Zato** : une seule bulle à la fois (file d'attente), étiquettes de prix placées sans chevauchement. À reproduire d'abord.
- **Vie critique** : le personnage **clignote** quand le prochain coup peut le tuer (seuil selon les dégâts du mode : en Lolaptite un coup peut coûter un cœur entier).

## Phase 2 — XP des armes

**Faite le 09/12/2026** (seuils 10 / 25 / 45 / 70 XP, maîtrises dans `MASTERY` de `docs/game.js`).

- Niveaux 1 à 5, gagnés par les trolls éliminés avec l'arme ; pastilles sous l'icône.
- +6 % de dégâts par niveau ; une **maîtrise** propre à l'arme aux niveaux 3 et 5, qui renforce ce qui la rend unique (2 claquettes à la fois, dash du katana ×4, Meule qui se coupe en deux…).
- L'XP reste attachée à l'arme, même posée sur un piédestal.
- Dilemme voulu : une commune niveau 5 avec ses maîtrises contre une rare neuve.
- La case « Arme améliorée » de la Naroue peut donner un niveau d'XP.

## Phase 3 — Paliers communautaires

**Faite le 09/12/2026** : compteur côté Worker (`/community`, `/run`), 12 paliers, écran d'accueil ; contenu des paliers dans `TIERS` (`docs/game.js`).

- Compteur commun : **potichats sauvés** par tous les joueurs, parties perdues comprises. Tenu par le Worker Cloudflare (même serveur que le classement ; limite par partie et délai entre deux envois).
- Écran d'accueil : « Objectif commun : 1 234 / 2 000 potichats sauvés — prochain déblocage : ❓ *indice* ».
- L'écran d'accueil montre aussi le **dernier contenu débloqué** ; son effet s'affiche au survol de la souris (et à la sélection à la manette).
- Le contenu est écrit à l'avance dans le jeu ; le palier le débloque pour tout le monde. (Le dépôt est public : un curieux peut lire ce qui arrive.)
- **Taille des paliers** : une partie sauve 5 à 6 potichats. Avec 4-5 joueurs à ~5 parties par semaine, ≈ 130 potichats par semaine. Premiers paliers rapides, puis plus espacés :

| Palier | Potichats sauvés (cumul) | À ~130 / semaine |
|---|---|---|
| 1 | 25 | quelques jours |
| 2 | 60 | quelques jours |
| 3 | 110 | 1re semaine |
| 4 | 175 | ~1-2 semaines |
| 5 | 250 | ~2 semaines |
| 6 | 350 | ~3 semaines |
| 7 | 475 | ~4 semaines |
| 8 | 625 | ~5 semaines |
| 9 | 800 | ~6 semaines |
| 10 | 1 000 | ~8 semaines |
| 11 | 1 250 | ~10 semaines |
| 12 | 1 500 | ~12 semaines |

12/12/2026 : seuils divisés par 2 pour rendre l'objectif commun deux fois plus accessible (avant : 50 … 3 000, ~23 semaines).

Les seuils restent réglables côté serveur si le rythme réel est très différent.

- **Contenu par palier** (ordre indicatif) : un nouveau niveau à chaque palier, avec son arme ; les personnages Julien, Lola et VinsGecko dans les premiers paliers, puis Lou et Zato ; Tango et Manonolita en potichats.

## Personnages jouables

**Faits le 09/12/2026** (avec les échanges de répliques quand Naru remplace un perso ; équilibrés au banc : 10 à 15 s par salle au 1er étage).

**Changé le 09/12/2026** : l'arme de départ n'est plus fixe. Le **Potichapon** (salle de départ) tire au hasard une arme débloquée, commune et niveau 1, et la donne directement au perso. Chaque perso garde son affinité avec son « arme fétiche » (celle du tableau), s'il tombe dessus. Au banc, avec une arme au hasard : Naru, Julien, VinsGecko et Lou ~13,3 s par salle, Zato 14,6 s (compensé par ses Narouuuz), Lola 11,4 s (le robot du banc ne souffre pas de sa courte portée). Les armes les plus lentes au banc (thé, téléphone, Comté, marteau, Pal-sphère, ballon) ont été remontées de 10 à 25 %, pour qu'un mauvais tirage ne gâche pas le départ.

**Boss rallongés le 09/12/2026** : ils tombaient en ~12 s en Facile. Points de vie des boss ×1,6 en Facile et ×1,5 en Normal (Lolaptite énervée inchangé). Au banc, shuriken de base : Facile ~20 s au 1er étage et ~35 s au 3e, Normal ~24 s et ~53 s. La courte portée de Lola s'applique désormais à toutes les armes (avant, la moitié y échappaient) : au banc, avec une arme au hasard, Lola fait jeu égal avec Naru (14,7 s par salle). L'accueil a un panneau **Succès débloqués** (historique de tous les paliers atteints).

**Ajusté le 09/12/2026 (suite)** : trolls ×1,4 de PV en Facile et ×1,33 en Normal (ils tombaient en ~0,6 s de tir), boss inchangés. Le Quart d'heure béarnais ne perce plus et sa salve se répartit entre les trolls (bonus d'attente ×1,25 au lieu de ×1,4). Le marchand appelle le perso joué par son nom. **Le Jungler** a sa propre IA (buissons, ping, camp à voler, Smite, Flash) au lieu du moteur commun des boss parodiques .

**Boss refaits le 09/12/2026** : les 8 autres boss de l'objectif commun ont chacun leur IA et leur mécanique (voitures du Calendrier, tours du Mouton, leurres de l'Imposteur, capture du DRH, clipping du T-pose, nuage de l'Essaim, tourelles du Mur, génome de la Créature) et des phases selon la difficulté (2 en Facile, 3 au-delà). Au banc (shuriken, étage 1) : 18 à 33 s en Facile, comme les boss d'origine.

**Armes revues le 09/12/2026** : le shuriken tire deux shurikens l'un au-dessus de l'autre (pardonne la visée). Les 80 maîtrises ont été réécrites à thème : il ne reste que 4 maîtrises « + de projectiles » (Beignets, Figurines, Drone, Lance-croquettes) et aucune « + de cadence ». BazooKat −20 % ; Thé, Téléphone, Marteau BAN, Meule, Pal-sphère, Ballon, Lance-croquettes et Multi-outil renforcés ; Pinceau −7 %. Au banc, le Nv 5 fait gagner 15 à 30 % de temps par salle selon l'arme (dont +24 % de dégâts liés aux niveaux). Naru gagne une 2e affinité : **Katana du Hokage** (lame +25 % de portée, dash qui tranche ×4).

Débloqués en premier : **Julien, Lola (Lolaptite), VinsGecko**. Plus tard : **Lou, Zato**.

- Chaque perso a une **arme de départ** (commune, niveau 1). Ces armes sont **aussi trouvables en partie**, shuriken compris.
- Chaque perso a une **affinité avec son arme de départ** : un bonus quand il la tient (même trouvée plus tard, même en rareté supérieure). Exemple : VinsGecko a une figurine de plus avec sa Collection.
- Points forts et points faibles **affichés à la sélection du personnage**.
- Si le perso joué est aussi un boss, un PNJ ou un potichat, il sort de la partie et **Naru prend sa place** (« Naru en 1v1 : ça fait 2 mois, fiston », Naru qui fait sa demande dans la salle de la bague, Naru en retard à l'ouverture de la boutique…).
- Même banc d'essai que les armes ; l'icône du perso s'affiche à côté de chaque temps au classement.

| Perso | Arme de départ | Point fort | Point faible |
|---|---|---|---|
| **Naru** | Shuriken | Référence, polyvalent | — |
| **Julien** | Ballon de la Croquette League | Dash « boost » qui démolit (×4) | −1 cœur |
| **Lola** | Marteau BAN, de près et large | Dégâts ×1,25, et 1 troll sur 8 est banni | Courte portée, pas de dash en l'air |
| **VinsGecko** | La Collection de VinsGecko (figurines) | Gecko : s'accroche aux murs et y grimpe ; +1 figurine au maximum | Vitesse −10 % |
| **Lou** | Manette Nalou : tirs alternés, un sur deux à tête chercheuse | Un allié de plus dès le départ | −1 cœur |
| **Zato** | Terminal sans contact | 30 Narouuuz au départ, un article de plus en boutique | Dégâts ×0,85 ; ses blagues ratées l'immobilisent parfois ½ s |

À éviter (trop « foireux ») : vol permanent (casse les niveaux et les trappes), invulnérabilité, multiplicateurs de Narouuuz qui s'emballent, tout ce qui touche directement au **retard** (le score doit rester comparable entre persos).

## Nouveaux potichats et famille 🎮 Gamer

**Faits le 09/12/2026.**

- **Tango** (🎮 Gamer) — **Pas de deux** (« il faut être deux pour danser le tango ») : un dash sur deux laisse un double de Naru qui danse 2 s ; les trolls le visent à ta place.
- **Manonolita** (🎮 Gamer) — **Collecte BFO** : chaque troll éliminé remplit une cagnotte pour les petits nanimaux ; à 30, +1 cœur ou un boost de stat.
- **Famille 🎮 Gamer** (2 / 3 membres) : l'XP des armes monte ×1,5 / ×2.
- Passifs prêts pour d'autres potichats (pseudos à fournir) : Cinq étoiles (GTA), Bug de collision (Cyberpunk), Farm de sbires (Predecessor), Bâtisseur pépouze (Tiny Glade), Double arsenal (Armored Core), Sus (Among Us), Dresseur (Palworld), Retomber sur ses pattes (Stray), Monde procédural (No Man's Sky).
- Duos à prévoir : *Bal du samedi soir* (Tango + ChesterZedog : les trolls dansent plus longtemps, le double de Naru aussi), *Téléthon* (Manonolita + cocoline99 : chaque coffre remplit aussi la cagnotte).

## Phase 4 — Nouveaux niveaux (un par palier)

**Faite le 09/12/2026** : les 9 niveaux passent par un kit commun (`KIT`, `KIT_BOSS`, `KIT_LEVELS`). Pas encore fait : les mécaniques les plus lourdes (jauge de vol d'Armored Croquette, admirer les fleurs de Tiny Glade, « miaou » pour distraire dans Stray, plateforme temporaire du Pinceau).

Parodies avec noms déformés et dessins faits maison.

| Niveau | Mécanique | Boss | Arme liée |
|---|---|---|---|
| GTA 6 : encore reporté | Étoiles de recherche : plus tu tues vite, plus la police arrive | Jayson et Lucía, les braqueurs (un duo ; refait le 10/12/2026, remplace le Calendrier des reports) | Uzi rose de Vice Cité |
| Night Cité 1.0 (Cyberpunk 2077) | Bugs : plateformes en T-pose, trolls qui traversent les murs | Adam Smasheur (refait le 10/12/2026, remplace le Bug T-pose géant) | Le Patch 1.0 |
| La Lane du milieu (Predecessor) | Vagues de sbires sur une ligne, tourelles | Khaiméra, le jungler qui ne gank jamais (façon Khaimera depuis le 10/12/2026) | Ward de lane |
| Tiny Glade pépouze | Peu de trolls ; admirer les fleurs donne un bonus mais le retard monte | La Main du bâtisseur (refaite le 10/12/2026, remplace le Mouton architecte) | Pinceau de Tiny Glade |
| Armored Croquette VI | Jauge de boost pour voler, trolls blindés | Le Mur | Lance-croquettes d'épaule |
| Le Vaisseau Sus (Among Us) | Trappes = bouches d'aération, un allié est un imposteur | L'Imposteur, caché parmi les trolls | Bouton d'urgence |
| Palmonde (Palworld) | Capturer des trolls qui se battent pour toi | Le DRH des Pals | Pal-sphère |
| Stray : la ville des chats | Le **personnage joué en version chat** : passages étroits, « miaou » pour distraire | L'Essaim | Drone B-12 |
| No Naru's Sky | Planète différente à chaque partie, gravité aléatoire | La Créature procédurale | Multi-outil |
| GeoNaruGuessr (GeoGuessr), palier 10 | Piétons floutés, bornes-indices ; le chat devine le pays à chaque salle | Le Globe-Trolleur : manches « où sommes-nous ? », Duel, NMPZ | Le Pin à 5 000 points |

## Nouvelles armes (toutes font de vrais dégâts)

**Une arme par niveau de base (10/12/2026)** : Abysses → Canon de propulsion, Station → Bruiteur, Expédition 33 → Pictos « Coup parfait », Horde → Barricade cloutée, Zims → Plumbob, Tomb Raideur → Deux Pistolets, ARK → Arbalète tranquillisante. Chacune a une mécanique neuve (projeter un troll, attirer les trolls, combo de précision, mur défensif, trolls qui se battent entre eux, tir dans le dos, sommeil) et deux maîtrises ; dégâts étalonnés au banc.

**Faites le 09/12/2026** (réglées au banc). Écarts avec le tableau : le Bouton d'urgence déclenche la réunion tous les 10 tirs (pas de bouton maintenu) ; le Lance-croquettes tire une salve guidée sans verrouillage.

| Arme | Dégâts | Ce qui la rend unique |
|---|---|---|
| Uzi rose de Vice Cité (remplace la Batte, 11/12/2026) | Rafales rapides et dispersées, en drive-by | Éliminations enchaînées = étoiles (+dégâts), perdues si touché ; à 5 étoiles, l'hélico de police mitraille les trolls |
| Le Patch 1.0 | Rafale rapide | 20 % des tirs se téléportent sur un troll à ×2 |
| Ward de lane | Petites balles + tourelles posées (2 max) | Jeu défensif |
| Pinceau de Tiny Glade | Trait de peinture continu qui brûle | Laisse une plateforme temporaire |
| Lance-croquettes d'épaule | Salve de 4 mini-missiles | Maintenir pour verrouiller plusieurs cibles |
| Bouton d'urgence | Tirs normaux ; maintenir = « réunion » : dégâts sur toute la salle, trolls figés 1 s | Grosse attaque à recharger |
| Pal-sphère | Lancer en cloche, gros impact | Troll sous 30 % capturé, se bat pour toi (1 max) |
| Drone B-12 | Laser du drone vers le curseur | Naru esquive pendant que le drone tire |
| Multi-outil | Laser de minage continu | Troll achevé au laser = 2 Narouuuz |
| `!honteux` | Tir moyen qui marque | Troll marqué : +50 % de dégâts reçus, les tirs suivants vont vers lui |

## Refonte des boss d'origine (09/12/2026)

Chaque boss parodie son jeu avec une mécanique propre, et a maintenant 3 phases (2 en Facile), comme les boss des niveaux parodiques.

| Boss | Parodie | Mécanique |
|---|---|---|
| Lolaptite | Modération Twitch | Phase 2 « mode abonnés » : elle ne prend des coups que si Naru tire depuis le cercle doré. Phase 3 : ban définitif |
| Léviathan | Subnautica | Phase 2 : jauge d'oxygène, à remplir dans les cheminées de bulles. Phase 3 : son cri déplace les cheminées |
| Julien | Rocket League | Les buts font très mal. Prolongations (buts ×1,5), puis mode démo |
| La Bête | Alien : Isolation | Phase 2 : casiers. Caché dedans quand elle sort des conduits, elle ne te trouve pas (×1,5 dégâts). Phase 3 : elle ouvre parfois le casier |
| Le Soleil | Outer Wilds | Phase 2 : Trou noir qui aspire (le Trou blanc te recrache). Phase 3 : abrite-toi sous la statue à chaque supernova, le Soleil s'use |
| Zato | Supermarket Simulator | Phase 2 : caddies qui traversent le rayon. Phase 3 : liquidation, il jette de vraies pièces |
| La Peintresse | Expédition 33 | Tour par tour : intouchable pendant SON tour (esquive), +25 % de dégâts pendant TON tour. Phase 3 : le Gommage efface le sol |
| Le Démolisseur | 7 Days to Die | Phase 2 : lune de sang, la horde arrive par les bords. Dernière phase : la bombe de son torse |
| Monsieur Pooorc | Stardew Valley | Protégé par son lard : il ne prend des coups que sonné, après une charge dans un mur (il faut l'esquiver). Phases = saisons |
| La Faucheuse | Les Sims 4 | Phase 2 : la piscine sans échelle se remplit, reste sur les plateformes. Phase 3 : le four est en feu |
| Le Pharaon | Tomb Raider | Scellé dans son sarcophage : allume tous les vases canopes (en les touchant) pour l'ouvrir quelques secondes. Pièges à fléchettes, éboulement |
| Rex + Ptéro | ARK | Duo. Ptéro abattu en premier : le Rex enrage. Rex K.O. en premier : le ptéro vient le relever avec des baies, abats-le avant |

Le Jungler (refait le même jour) garde sa mécanique. Pas de renvoi de projectile au dash (refusé).
