// ============================================================
//  Derniers mots des monstres : le son de leur mort, et parfois une blague (21/12/2026).
//  Une ligne par monstre : clé de EDEF: [son, hauteur, blague, blague, …]
//    - son : une recette de DEATHS dans music.js ; hauteur : 1 = normale, plus haut = plus aigu
//    - blagues : une bulle au hasard, de temps en temps (réglages : MORT_BLAGUE dans game.js) ; toujours pour un boss ou un mini-boss
//  Nouveau monstre : lui ajouter sa ligne ici (sans ligne, il fait le son « cri », sans blague).
// ============================================================
const MORTS = {
  // --- Le Narubar et trolls communs ---
  spoileur: ['cri', 1, 'Spoiler : je meurs ici.', 'La suite… au prochain épisode…', 'Tu l\'avais vue venir, celle-là ?'],
  rusheur: ['cri', 1.45, 'Mort any%. Record battu.', 'J\'ai skip ma propre vie.', 'GG, temps final : 4 secondes.'],
  chocolatine: ['papier', 1.1, 'Dis-le… une fois… « chocolatine »…', 'Je finis en miettes.', 'Bon. Pain au chocolat. T\'es content ?'],
  bisounou: ['bulle', 1.2, 'Nounou… plus…', 'Même pas un bisou d\'adieu ?'],
  cdi: ['cri', 0.8, 'Mourez… en silence…', 'Tu me copieras cent fois « Aïe ».', 'Et mon livre ? Rendu en retard, évidemment.'],
  perruche: ['oiseau', 1.25, 'Au revoir petite perruche !', 'J\'y laisse des plumes.'],
  meduse: ['zap', 1.1, 'Je suis médusée.', 'Batterie : 1 %… comme ton tel…'],
  spammeur: ['bip', 1.2, '!mort', '!rip !rip !rip', 'Mode lent activé. Définitivement.'],
  wasave: ['klaxon', 1.1, 'What a kill!', 'Calculated… mal calculé.', 'Okay. Okay. Okay.'],
  juju: ['klaxon', 0.8, 'C\'était pas un vrai 1v1, fiston.', 'J\'avais du ping.'],
  banni: ['fantome', 1, 'Banni deux fois. C\'est un record.', 'Je fais appel !', 'Je reviens avec un autre compte.'],
  nid: ['robot', 0.65, '500 followers perdus d\'un coup.', 'Les bots, vengez-moi ! Bip.'],

  // --- Subnauticaca ---
  crabe: ['carapace', 1, 'Pincé…', 'Je meurs de côté.', 'Bye la carapace !'],
  anguille: ['zap', 0.8, 'Je te file… entre les doigts…', 'Le courant ne passe plus.'],
  mine: ['ballon', 0.6, 'Je t\'avais dit de ne pas toucher.', 'Bip. Bi… ah.'],

  // --- L'Arène ---
  ballonfou: ['ballon', 1, 'Je suis complètement à plat.', 'Hors-jeu !'],
  supporter: ['trompette', 1, 'On a perdu, mais on a bien chanté.', 'Remboursez le billet !'],
  aspirateur: ['moteur', 1.5, 'Je n\'aspirais qu\'à la paix.', 'Sac plein. Cœur vide.', 'Biscuit a gagné.'],

  // --- La Ferme de Pooorc ---
  poule: ['poule', 1, 'Qui était là en premier ? Pas moi, visiblement.', 'Cot… cot… code erreur.', 'Je finis en nuggets, c\'est ça ?'],
  mouche: ['mouche', 1.2, 'Fine mouche, mais pas assez.', 'bzz… bz… b.'],
  cochonnet: ['cochon', 1.4, 'Ça va être ma tête de lard…', 'Je le dirai à Papa Pooorc !'],
  epouvantail: ['papier', 0.7, 'Je suis sur la paille.', 'Même les corbeaux riaient déjà.'],
  caddie: ['ferraille', 1.1, 'Il y avait 1 € dans la fente…', 'Rangez-moi avec les autres.'],
  meule: ['blob', 0.7, 'J\'en ai fait tout un fromage.', 'Je fonds pour toi.', 'Comté… mes heures…'],
  arnaque: ['caisse', 1.1, 'Ma garantie couvrait pas ça.', 'Mort non remboursable.*', 'Vends vie, très peu servie.'],

  // --- Station Sébastopoubelle ---
  joe: ['robot', 0.9, 'Vous semblez satisfait.', 'Il est interdit de me tuer.', 'Merci de patienter pendant mon décès.'],
  calinvisage: ['couic', 0.8, 'C\'était juste un câlin…', 'Personne n\'aime les câlins faciaux.'],
  paniqueur: ['cri', 1.25, 'JE L\'AVAIS DIIIT !', 'Ah tiens. En fait, ça va.', 'J\'ai paniqué pour rien ? Ah non.'],
  queue: ['bestiole', 0.8, 'Je n\'ai ni queue ni tête.', 'On fait la queue pour mourir ici.'],
  camera: ['bip', 1, 'Fin de l\'enregistrement.', 'J\'ai tout filmé. C\'est flou.'],

  // --- Âtrebois ---
  baudroie: ['monstre', 1.1, 'Je ne t\'ai pas vu venir. Normal.', 'Qui a éteint la lumière ? Ah, moi.'],
  navette: ['moteur', 1.3, 'Pilote : Naru. Tout s\'explique.', 'Je gérais, pourtant !'],
  rotisseur: ['feu', 1, 'Je suis cuit.', 'Servez-vous, c\'est encore chaud.'],
  matiere: ['verre', 0.7, 'Tu m\'as regardée ou pas ?', 'Je suis morte ET vivante. Surtout morte.'],
  lune: ['pierre', 1.1, 'Bon. Elle veut bien.', 'Un petit pas pour toi…', 'Je suis décrochée.'],

  // --- Supermarché de Zato ---
  yaourt: ['blob', 1.4, 'Date limite : aujourd\'hui.', '1000 $ par terre…', 'Tu pouvais me lécher l\'opercule, au moins.'],
  voleur: ['cri', 1.1, 'J\'ai volé… ma dernière heure.', 'Même ça, c\'était gratuit.'],
  caisse: ['caisse', 0.9, 'Total : une vie. Avec ou sans sac ?', 'Fermeture de la caisse 3.', 'Vous avez la carte de fidélité ?'],

  // --- L'Expédition 33 ---
  nevron: ['monstre', 1.3, 'C\'était MON tour !', 'Je passe mon tour. Pour toujours.'],
  mime: ['couic', 1.3, '*mime une pierre tombale*', '…', '*mime un ascenseur. Vers le bas.*'],
  pinceau: ['couic', 1.6, 'Ma dernière touche…', 'Je ne peux plus la voir en peinture.'],
  banane: ['blob', 1.1, 'J\'ai glissé.', 'Quelle peau de vache.', '*chomp*… *ch*…'],
  rire: ['rire', 1.1, 'Mort de rire. Littéralement.', 'HAHA… ha… aïe.'],

  // --- Jour 7 ---
  zombie: ['zombie', 1, 'Encore ?!', 'Je m\'y habitue, à force.', 'Cerveau introuvable. Ni chez toi, ni chez moi.'],
  chienz: ['chien', 1, 'Pas bouger. Facile.', 'Qui va enterrer mon os ?'],
  vautour: ['corbeau', 1.1, 'Je vais devoir me manger moi-même.', 'J\'attendais que ce soit TOI.'],
  wiwi: ['cri', 1.6, 'Wi… wi… oui.', 'Wiwi est parti.', 'WIWIW— (connexion perdue)'],
  flicz: ['zombie', 0.8, 'Circulez, y a plus rien à voir.', 'Je prends ma retraite. Encore.'],

  // --- Vallée de Stardoux ---
  slime: ['blob', 1, 'On se dédouble pour en finir plus vite.', 'Je me sens divisé.'],
  slimette: ['blob', 1.9, 'blob… (triste)', 'J\'étais si petit…'],

  // --- Les Zims 4 ---
  sim: ['cri', 1.35, 'Qui a enlevé l\'échelle de la piscine ?', 'Dag dag… pour de vrai.', 'Sauvegarde ! SAUVEGARDE !'],
  incendie: ['feu', 1.1, 'Tu m\'as refroidi.', 'Tout feu, tout… pschitt.'],
  facture: ['papier', 1.4, 'Payée ! Pour ce mois-ci.', 'Tu recevras une relance.'],
  fantomesim: ['fantome', 1.2, 'Déjà mort. Tu perds ton temps.', 'Bouh… hou hou… je pleure.'],

  // --- Tombeau de Tomb Raideur ---
  momie: ['zombie', 1.15, 'Je perds le fil…', 'Emballé, c\'est pesé.', 'Enfin, ma sieste.'],
  chauvesouris: ['souris', 1.2, 'J\'ai la tête à l\'envers.', 'Kiii… c\'est fini.'],
  rocher: ['pierre', 0.9, 'Pierre qui roule… s\'arrête.', 'Je suis tombé sur un os.'],
  flechettes: ['ferraille', 1.4, 'Raté la cible.', 'Fin du piège. Garantie 3000 ans.'],
  scarabee: ['bestiole', 1.8, 'crr… crac.', 'J\'étais sacré, moi !'],

  // --- ARK ---
  dodo: ['poule', 0.75, 'Espèce éteinte. Bravo.', 'Au dodo.', 'C\'EST NUUUL de mourir.'],
  raptor: ['dino', 1.5, 'J\'étais le petit malin…', 'Clever girl… pas assez.'],
  ptero: ['dino', 1.8, 'Atterrissage réussi à 0 %.', 'Le P est muet. Moi aussi.'],
  dilo: ['dino', 1.3, 'Ma collerette me donnait bien 3 ans de moins.', 'Pfft… pfff… pf.'],
  compy: ['souris', 0.9, 'Kik… kaput.', 'Dis aux 47 autres que je les aime.'],

  // --- La Lane du milieu ---
  sbire: ['couic', 1, 'Au moins, tu m\'as last hit ?', '+20 or. C\'est tout ce que je vaux.'],
  sbireMage: ['couic', 1.25, 'Plus de mana. Plus de moi.', 'J\'étais presque niveau 2.'],
  tourelle: ['pierre', 0.7, 'Tour détruite. Merci le jungler.', 'Je vois de moins haut, d\'un coup.'],
  jungleCamp: ['monstre', 1.2, 'Je réapparais dans 2 minutes.', 'Tu as volé le camp de quelqu\'un…'],
  ganker: ['cri', 0.9, 'Jungle diff.', 'Surprise… pour moi.'],

  // --- GTA 6 : encore reporté ---
  flic: ['cri', 0.75, 'Je laisse mes collègues gérer.', 'Et la paperasse, qui va la faire ?'],
  taxi: ['klaxon', 1, 'Ça fera quand même 80 $.', 'Le compteur tourne encore.'],
  gangster: ['cri', 0.85, 'Ah shit. Here we go again.', 'Ma mort est reportée à 2027.'],
  mouette: ['oiseau', 0.8, 'La frite… en valait… la peine…', 'MIENNE ! Ah. Non.'],

  // --- Tiny Glade ---
  mouton: ['mouton', 1, 'Je suis tondu.', 'Compte-moi, et dors bien.', 'Bêêêtement mort.'],
  moutonNoir: ['mouton', 0.75, 'Et la famille ne viendra même pas.', 'Bêê… tise.'],
  abeille: ['mouche', 1, 'Adieu, miel.', 'Mon seul dard… gâché.'],
  tuile: ['pierre', 1.6, 'Ça, c\'est la tuile.', 'Clac. Pour de bon.'],
  nuage: ['souffle', 0.9, 'Il va faire beau, du coup.', 'Je m\'évapore. Pépouze.'],

  // --- Le Vaisseau Sus ---
  crewmate: ['couic', 0.9, 'Je n\'étais pas l\'imposteur.', 'Bravo. Il me restait UNE tâche.'],
  crewBleu: ['couic', 1.1, 'Bleu était innocent.', 'Votez Naru. Je dis ça…'],
  ventouse: ['ferraille', 1.2, 'J\'ai pris un vent.', 'Clonk… couic.'],
  fantomeSus: ['fantome', 1.4, 'Et mes tâches de fantôme, alors ?', 'Tuer un fantôme, c\'est sus.'],
  taches: ['robot', 1.2, 'Envoi annulé à 99 %.', 'Tâche terminée. Par la force.'],

  // --- Palmonde ---
  lamballe: ['mouton', 1.4, 'Enfin un congé !', 'Je suis déjà en écharpe.'],
  pengu: ['couic', 0.7, 'J\'ai jeté un froid.', 'Glisse… une dernière fois…'],
  chikipi: ['poule', 1.4, 'L\'œuf est offert.', 'Chi… ki… pi.'],
  renardFeu: ['chien', 1.4, 'Qui va chauffer l\'usine ?', 'Ma flamme s\'éteint. Le contrat aussi.'],
  ouvrier: ['cri', 0.95, 'Accident du travail ! Vous êtes témoins !', 'Mes heures sup… payez-les à ma mère.'],

  // --- Night Cité ---
  tpose: ['glitch', 0.8, '*T-pose, mais couché*', 'Ce sera corrigé au prochain patch.'],
  glitch: ['glitch', 1.3, 'Mort.exe a cessé de fonctionner.', '404 : vie introuvable.'],
  gonk: ['cri', 0.7, 'Mes implants étaient en leasing, choom.', 'Preem… mort preem.'],
  dronecop: ['bip', 1.4, 'Amende envoyée par courrier.', 'Bip… b… contravention…'],
  pnjMur: ['cri', 1.05, 'Je ne verrai plus jamais ce mur.', 'Au revoir au revoir au revoir'],

  // --- Stray ---
  zurk: ['souris', 1.5, 'zurk… zut.', 'Nous sommes légion. Moins un.'],
  zurkGros: ['blob', 0.6, 'J\'ai mangé trop de Zurks.', 'ZUUU… rk.'],
  sentinelle: ['robot', 1.4, 'Le chat a gagné. Comme toujours.', 'Mise à jour : j\'aime les chats.'],
  robotSdf: ['robot', 1.1, 'Je peux caresser le chat… avant ?', 'Bip boop… bouh.'],
  neon: ['verre', 1, 'Fermé.', 'Une enseigne qui brillait trop.'],

  // --- Croquettes blindées ---
  mecha: ['ferraille', 0.7, 'Garantie pièces, pas main-d\'œuvre.', 'Désassemblage terminé.'],
  missileAc: ['souffle', 1.5, 'Raté ma sortie.', 'FIOU… flop.'],
  tankAc: ['moteur', 0.8, 'J\'avais dit : pas par derrière !', 'Je tanke, je tanke… je tanke plus.'],
  scout: ['moteur', 1.7, 'Contact… perdu.', 'Plus vite mort que mon ombre.'],
  canon: ['ballon', 0.45, 'Boum. Mais dans le mauvais sens.', 'J\'étais canon, pourtant.'],

  // --- La planète procédurale ---
  sentiNms: ['bip', 0.8, 'Bon… sers-toi.', 'Infraction notée. Par personne.'],
  bestiole: ['bestiole', 1.1, 'Espèce découverte. Et disparue.', 'Tu m\'as même pas donné de nom…'],
  crabeNms: ['carapace', 0.8, 'Mort générée aléatoirement.', 'Il reste 18 quintillions de cousins.'],
  planteNms: ['souffle', 0.7, 'Je me suis plantée.', 'Naru, toi qui aimais les plantes…'],
  flotteur: ['ballon', 1.4, 'La gravité, c\'est donc ça.', 'Je me dégonfle.'],

  // --- GeoNaruGuessr ---
  pietonFlou: ['cri', 1.15, 'Au moins, on ne m\'a pas reconnu.', 'Floutez aussi ma mort.'],
  borne: ['pierre', 1.3, 'J\'ai dépassé les bornes.', 'Dernier indice : aïe.'],
  pinGeo: ['oiseau', 1.6, 'Je meurs à 4 999 km de chez moi.', '0 point.'],
  kangourou: ['boing', 1, 'Un dernier petit bond.', 'C\'était dans la poche… pas la mienne.'],
  panneauGeo: ['ferraille', 0.9, 'Sens interdit : vers moi.', 'Je tombe dans le panneau.'],
  boussole: ['ressort', 1.2, 'J\'ai perdu le nord.', 'Le paradis, c\'est par où ?'],

  // --- Invoqués par les boss ---
  tourGuet: ['pierre', 0.6, 'Je n\'ai rien vu venir. Un comble.'],
  leurreSus: ['couic', 0.6, 'Tu vois, c\'était pas moi.', 'Leurre de vérité.'],
  creatureJum: ['bestiole', 0.6, 'Et moi, et moi ?', 'On partage aussi la mort.'],
  urne: ['pierre', 1, 'À voté. Une dernière fois.'],
  nashor: ['monstre', 0.5, 'Et c\'est encore l\'autre équipe qui a le buff.', 'Smite volé. Classique.'],
  rejeton: ['bestiole', 1.4, 'Mini-mort.', 'Je le dirai à Maman Bug !'],

  // --- Mini-boss ---
  roiSpoil: ['cri', 0.65, 'Je voulais te dire la fin du jeu : c\'est…', 'Le roi est mort. Spoiler : pas de saison 2.'],
  stalker: ['monstre', 0.8, 'Ma ferraille… garde-la bien…', 'Je lègue ma collection au musée.'],
  botAllStar: ['klaxon', 0.7, 'What a death! What a death!', 'Moi aussi j\'avais un PC en carton.'],
  joeChef: ['robot', 0.6, 'Ma mort a été notée. Dans votre dossier.', 'Je suis en pause. Longue pause.'],
  baudroieMere: ['monstre', 0.6, 'Tu dashes encore ?! Même LÀ ?!', 'Mes petits te retrouveront. Au bruit.'],
  caisseAuto: ['caisse', 0.6, 'Défaite inattendue dans la zone d\'ensachage.', 'Un vendeur va arriver. (Non.)'],
  grandMime: ['couic', 0.55, '« … » (il mime un générique de fin)', '*salue, tombe, attend les applaudissements*'],
  hurleuse: ['cri', 1.8, 'aaaah… pardon. J\'ai plus de voix.', 'Même morte, ton build me fait peur.'],
  corbeau: ['corbeau', 0.75, 'Mon panais… ton panais… notre panais.', 'Ça sent le sapin. Et le panais.'],
  simCuistot: ['feu', 0.8, 'Le dîner est prêt. C\'est moi.', 'Zut zut ! (il fallait lire la recette)'],
  rocherRoulant: ['pierre', 0.5, 'Je m\'effrite, comme en 1996.', 'Tu m\'as eu. J\'ai plus trop la forme.'],
  dodoAlpha: ['poule', 0.5, 'Niveau 150. Mort niveau 1.', 'Alpha ? Plutôt bêta.'],
  heraut: ['monstre', 0.7, 'Le jungler arrive dans 5 secondes. Il a dit.', 'Et personne ne prendra mon œil…'],
  influenceur: ['cri', 0.68, 'Likez… abonnez-vous… à mon enterrement…', 'Ça va faire des vues, ça.'],
  nuageGrognon: ['souffle', 0.55, 'Bon, d\'accord. Pépouze.', 'Éclaircies prévues. Tant pis pour moi.'],
  crewRose: ['couic', 0.5, 'Rose n\'était PAS l\'imposteur. Bravo.', 'J\'avais dit que c\'était Naru !'],
  palGreve: ['mouton', 0.55, 'La grève continue. Allongé.', 'Je vote la reconduction !'],
  voitureCiel: ['moteur', 0.7, 'Physique réactivée au pire moment.', 'Je respawne dans le sol, du coup.'],
  sentinelleChef: ['robot', 0.7, 'Zone désormais… réservée aux chats. Miaou.', 'Animal non autorisé… mignon, quand même.'],
  juggernaut: ['ferraille', 0.45, 'Le blindage arrière était en option.', 'Croquettes à terre ! Appelez Biscuit !'],
  verGeant: ['monstre', 0.55, 'Tu m\'as tiré les vers du nez.', 'La planète se souviendra de moi. Laquelle ?'],
  voitureCamera: ['klaxon', 0.55, 'Mise à jour de ma mort : 2034.', 'Souriez, vous m\'avez eu.'],

  // --- Boss ---
  lolap: ['cri', 1.2, 'Ok. Je suis calme. JE SUIS CALME.', 'T\'es débanni. Pour l\'instant.'],
  leviathan: ['monstre', 0.4, 'Je serai corrigé en version 1.0.', 'Glou.'],
  julien: ['klaxon', 0.6, 'On refait ? J\'avais pas mis mes lunettes.', '1-0. Mais moralement, 0-1, fiston.'],
  pooorc: ['cochon', 0.6, 'MONSIEUR Pooorc… vous salue.', 'Dans le cochon, tout est… vexé.'],
  xeno: ['dino', 1.1, 'Dans l\'espace, personne ne t\'entend râler.', 'J\'aurais dû rester dans les conduits.'],
  soleil: ['feu', 0.5, 'Rendez-vous dans 22 minutes.', 'Bonne nuit.'],
  peintresse: ['verre', 0.55, 'Je peins… le mot fin.', 'Ton retard, lui, je ne peux pas l\'effacer.'],
  demolisseur: ['zombie', 0.5, 'Ok. Là, je dégage vraiment.', 'J\'ai été démoli. Ironique.'],
  faucheuse: ['fantome', 0.6, 'Je suis fauchée.', 'Attends… qui vient ME chercher, moi ?'],
  pharaon: ['zombie', 0.65, 'incroyaaaaable.', 'Je retourne au lit. 3000 ans, cette fois.'],
  rex: ['dino', 0.5, 'C\'EST NUUUUUUL.', 'La météorite, c\'était mieux.'],
  pteroAlpha: ['dino', 1.4, 'KRAAA… (c\'est nul aussi)', 'Rex… mange tes baies…'],
  zato: ['caisse', 0.7, 'Mes funérailles : 40 Narouuuz l\'entrée.', 'Ni repris, ni échangé…'],
  jungler: ['monstre', 0.75, 'J\'arrive ! …Ah non.', 'C\'est la faute de la mid.'],
  calendrier: ['cri', 0.6, 'Tuto terminé ? Non ? Ah.', 'WASTED. Enfin, presque la même police.'],
  braqueuse: ['cri', 1.3, 'On l\'aura fait ensemble. Presque.', 'Le jeu sort avant ma guérison, tu paries ?'],
  moutonArchi: ['mouton', 0.45, 'Pépouze… je pose juste… ma tombe.', 'Le permis de construire est annulé.'],
  imposteur: ['monstre', 0.95, 'Il reste 0 imposteur. À vérifier.', 'J\'étais VRAIMENT à l\'électricité.'],
  drh: ['cri', 0.55, 'Je démissionne !', 'Votre candidature a été retenue. Contre moi.'],
  tposeGeant: ['glitch', 0.5, 'Bug connu. Pas prioritaire.', '*tombe à travers le sol*'],
  essaim: ['souris', 0.6, 'zurk zurk… zurk… z.', 'On n\'était pas assez nombreux ?!'],
  balteux: ['moteur', 0.5, 'Contrôle de compétence : réussi. Pfff.', 'Tu avais lu un guide. Avoue.'],
  creature: ['bestiole', 0.45, '18 quintillions de bugs… corrigés.', 'Régénère-moi avec plus de pattes.'],
  globe: ['trompette', 0.6, 'Ma défaite ? Facile : Belgique.', 'Je suis au bout de mon tour du monde.'],
};
