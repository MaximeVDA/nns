'use strict';
// ============================================================
//  NARUDJO NINJA STORM — prototype
//  Roguelike plateforme 2D parodique (univers des Potichats)
// ============================================================

const TILE = 30, COLS = 32, ROWS = 18, W = COLS * TILE, H = ROWS * TILE;
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

function fit() {
  const s = Math.min(innerWidth / W, innerHeight / H);
  cv.style.width = Math.floor(W * s) + 'px';
  cv.style.height = Math.floor(H * s) + 'px';
}
addEventListener('resize', fit); fit();

// ---------- utils ----------
const rand = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = randi(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const dist = (a, b, c, d) => Math.hypot(c - a, d - b);
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const cx = o => o.x + o.w / 2, cy = o => o.y + o.h / 2;

// ---------- input ----------
const keys = {}, pressed = {};
const BLOCK = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
addEventListener('keydown', e => {
  if (!keys[e.code]) pressed[e.code] = true;
  keys[e.code] = true;
  if (BLOCK.includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });
const down = (...c) => c.some(k => keys[k]);
const hit = (...c) => c.some(k => pressed[k]);

// ---------- données ----------
// --- NIVEAUX : un par boss. Chaque partie en tire 3 au hasard ; la difficulté monte avec l'étage, pas avec le niveau ---
const LEVELS = [
  { key: 'narubar', name: 'Le Narubar', bg: ['#2b1830', '#46263f'], tile: '#5a3a2e', top: '#8a5a3c', plat: '#c98a4b', grav: 1800, music: 'floor0',
    enemies: ['spoileur', 'bot', 'chocolatine', 'cdi', 'perruche', 'skyjo'], boss: 'lolap' },
  { key: 'abysses', name: 'Les abysses de Subnauticaca', bg: ['#05213a', '#0b4466'], tile: '#16485a', top: '#2a7a85', plat: '#3fb3a6', grav: 700, water: true, music: 'floor1',
    enemies: ['bisounou', 'meduse', 'maj200', 'lag', 'meduse', 'spoileur'], boss: 'leviathan' },
  { key: 'arene', name: 'Arène de la Croquette League', bg: ['#0d2a18', '#1c4a2a'], tile: '#34344a', top: '#55557a', plat: '#ff8c1a', grav: 1800, music: 'floor2',
    enemies: ['rusheur', 'spammeur', 'wasave', 'maj200', 'perruche', 'lag', 'wasave'], boss: 'julien' },
  { key: 'spa', name: 'Le Refuge de la SPA', bg: ['#2a2418', '#4d4129'], tile: '#6d5a44', top: '#7fa04f', plat: '#c9a26b', grav: 1800, music: 'spa',
    enemies: ['puce', 'lag', 'perruche', 'bot', 'puce', 'spoileur'], boss: 'panne' },
  { key: 'pc', name: 'Dans le PC en carton', bg: ['#0c1a13', '#173626'], tile: '#a07c4a', top: '#c8a165', plat: '#e6c98f', grav: 1800, music: 'pc',
    enemies: ['pub', 'maj200', 'lag', 'bot', 'pub', 'spammeur'], boss: 'windows' },
  { key: 'ferme', name: 'La Ferme de Monsieur Pooorc', bg: ['#2d2a4a', '#8a5a6a'], tile: '#6b4a2b', top: '#6ab04c', plat: '#d4a017', grav: 1800, music: 'ferme',
    enemies: ['meule', 'chocolatine', 'rusheur', 'perruche', 'skyjo', 'meule'], boss: 'pooorc' },
  { key: 'brocante', name: 'La Brocante de Zato', bg: ['#24180e', '#523620'], tile: '#4a4a5a', top: '#7a7a8a', plat: '#e17055', grav: 1800, music: 'brocante',
    enemies: ['arnaque', 'bot', 'spoileur', 'skyjo', 'rusheur', 'arnaque', 'cdi'], boss: 'zato' },
];
const RUN_FLOORS = 3;
const LV = () => levels[floorIdx];
// la difficulté grimpe d'un étage à l'autre (on accumule du stuff) : PV, nombre, nervosité et vitesse des tirs
const DEPTH = { hp: 0.4, bossHp: 0.5, aggr: 0.12, bspd: 0.08 };
const depth = k => 1 + floorIdx * DEPTH[k];

const USERS = ['VinsGecko', 'Valentin', 'Lolaptite', 'Julien', 'Zato', 'LyricSkipper', 'ChesterZedog', 'cocoline99',
  'Acres_Sharingan', 'Titi_Tc59', 'Dubeys', 'Honoré', 'Klorokin', 'Tonewa2020', 'Foxyes', 'EdwigeRiyuk'];
const UCOL = ['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff', '#c77dff', '#ff9f1c', '#2ec4b6', '#f15bb5', '#9bf6ff', '#fdffb6'];
const userColor = u => UCOL[[...u].reduce((s, c) => s + c.charCodeAt(0), 0) % UCOL.length];

const CHAT_AMBIENT = ['il arrive quand ?', 'sip', 'quart d\'heure béarnais', 'mouais', 'on t\'aime Naru <3', 'KEKW',
  'le son est ok ?', 'c\'est de toute beauté', 'PC en carton confirmé', 'il fait -8000', 'Naroue ! Naroue !', '!combien',
  'pas de spoil svp', 'câlin collectif', 'Bisounou <3', '2 mois ?', 'chocolatine (ban)', 'Organisation Naru / 20',
  'l\'aura de Naru', 'il a 1% de batterie', 'pépouze', 'qualité > quantité'];
const CHAT_HIT = ['KEKW', '!honteux', 'aïe', 'il a 1% de vie comme son tel', 'skill issue', 'Bye la station', 'mouais'];
const CHAT_ITEM = ['POGGERS', 'oh le loot', 'c\'est de toute beauté', 'build cassé', 'incroyaaaaable'];
const CHAT_CLEAR = ['GG', 'salle clean', 'câlin aux survivants', 'il a pas rush, respect', 'propre'];

// --- ARMES : trouvées en salle au trésor ou achetées chez Zato (une seule équipée) ---
const WEAPONS = {
  shuriken:  { name: 'Shuriken', desc: 'L\'arme de base du ninja.', icon: '✴️', col: '#dfe6e9', dmg: 1, delay: 0.36, speed: 520, size: 6, count: 1, spread: 0 },
  chester:   { name: 'Le ChesterSong', desc: 'Des notes à tête chercheuse.', icon: '🎵', col: '#c77dff', dmg: 0.85, delay: 0.34, speed: 440, size: 6, count: 1, homing: true },
  poulpe:    { name: 'Beignets de poulpe', desc: 'Signé Acres. Trois beignets en éventail.', icon: '🐙', col: '#ff9f43', dmg: 0.7, delay: 0.42, speed: 500, size: 6, count: 3, spread: 0.18 },
  pcCarton:  { name: 'PC en carton', desc: 'Lent, lourd, dévastateur.', icon: '📦', col: '#c8a165', dmg: 2.4, delay: 0.65, speed: 340, size: 12, count: 1 },
  fibre:     { name: 'Fibre optique', desc: 'Adieu le lag. Rayons rapides et perçants.', icon: '📡', col: '#00d2d3', dmg: 0.6, delay: 0.16, speed: 900, size: 4, count: 1, pierce: true },
  claquette: { name: 'Claquette boomerang', desc: 'Le confort avant tout. Elle revient toujours.', icon: '🩴', col: '#54a0ff', dmg: 1.3, delay: 0.5, speed: 560, size: 9, count: 1, pierce: true, boomerang: true },
  banHammer: { name: 'Marteau BAN', desc: 'Emprunté à Lolap. Tir en cloche, frappe fort.', icon: '🔨', col: '#b2bec3', dmg: 2, delay: 0.55, speed: 480, size: 10, count: 1, gravity: 900, pierce: true },
  pokemon:   { name: 'Cartes Pokémon holo', desc: 'Deux cartes brillantes à la volée.', icon: '🃏', col: '#f9ca24', dmg: 0.55, delay: 0.2, speed: 620, size: 5, count: 2, spread: 0.1 },
};
// --- MARCHAND ZATO : dialogues (« N: » = réplique de Naru) ---
const ZATO = {
  greet: [
    'Bienvenue chez Zato ! Ici tout est garanti. Sauf ce qui ne l\'est pas.',
    'Ah, Naru ! Je t\'attendais… depuis 45 minutes. Comme d\'hab.',
    'Entre, entre ! Les prix sont fixes. Enfin, fixes… ça dépend de ta tête.',
    'Bienvenue au Juste Prix version belge ! Promis, rien n\'est à 14 298.',
    'Oh, un client ! Fais comme chez toi. Mais paie comme chez moi.',
  ],
  talk: [
    ['Je suis radin, et j\'assume.', 'C\'est mon choix.', 'Et c\'est surtout mon magasin.'],
    ['Qui veut gagner de l\'argent en masse ?', 'Moi. Avec toi. Maintenant.', 'N:Et moi, je gagne quoi ?', 'Un objet. Et ma sympathie, mais ça c\'est en option.'],
    ['Tu sais la différence entre un Spoileur et moi ?', 'Lui, il te raconte la fin gratuitement.', 'Moi, je te la vends 20 Narouuuz.'],
    ['La chocolatine…', 'Nindô n°2. Je ne peux pas en parler.', '…', 'PAIN AU CHOCOLAT. Voilà, c\'est dit. Bannissez-moi.'],
    ['N:Tu peux m\'expliquer comment marche le Marteau BAN ?', 'C\'est pas faux.', 'N:…Tu n\'as rien compris, hein ?', 'C\'est pas faux non plus.'],
    ['Un Belge entre dans un magasin…', '…et il ressort avec une claquette boomerang.', 'Fin de la blague. J\'ai pas de chute, j\'ai que du stock.'],
    ['Les méchants, c\'est pas nous.', 'Nous, on est commerçants.', 'C\'est pire.'],
    ['Tu t\'es encore arrêté devant une plante ?', 'J\'en ai une superbe ici. 50 Narouuuz.', 'N:Elle est en plastique.', 'Elle est éternelle. Nuance.'],
    ['La Naroue t\'a collé 200 pompes ?', 'Moi, je te colle 200 % de marge.', 'Chacun son cardio.'],
    ['Lolap m\'a demandé de te transmettre un message.', '« Arrête de m\'énerver. »', 'Je crois que c\'était pour toi. Ou pour tout le monde. Surtout Julien.'],
    ['Tu étais l\'élu, Naru !', 'Tu devais acheter, pas juste regarder !', 'N:J\'ai le droit de comparer les prix…', 'Y a pas d\'autre magasin. C\'est ça, le monopole.'],
    ['Avant d\'ouvrir ma boutique, j\'étais dans la finance.', 'J\'ai tout misé sur une prédiction de ton live.', '« Est-ce que Naru sera à l\'heure ? » … J\'ai tout perdu.'],
    ['Tu veux un conseil gratuit ?', 'Ici, rien n\'est gratuit.', 'Ce conseil t\'a coûté 2 Narouuuz. Je te fais crédit.'],
  ],
  broke: [
    'COMBIEN ??? Non, non. Reviens avec des Narouuuz.',
    'Je suis radin et j\'assume : pas de crédit, pas d\'ardoise.',
    'Tu me fais un « !combien », je te fais un « !non ».',
    'Ici c\'est pas la BFO : pas de dons, que des ventes.',
    'Le paiement en câlins n\'est pas accepté. Nindô n°7 ou pas.',
  ],
  buy: [
    'Excellent choix ! Ni repris, ni échangé, ni regretté.',
    'Vendu ! Tu viens de financer ma retraite anticipée.',
    'Garantie deux minutes. Ou un étage. Selon ce qui arrive en premier.',
    'Merci ! Quelque part, un potichat est heureux. Moi.',
    'Ah, ça c\'est de l\'achat ! Je te mets une étoile sur ma tier-list des clients.',
  ],
  // dans sa propre brocante, avant le combat
  home: [
    'Bienvenue dans MA brocante ! Profite bien. Au bout de l\'étage, c\'est moi le boss.',
    'Tu te promènes chez moi, Naru. Tout ce que tu casses, tu le paies. Au fond de l\'étage.',
    'Ici, c\'est le Juste Prix version belge. Et à la fin, c\'est moi qui fixe le prix de ta défaite.',
  ],
  // après l'avoir battu : -50 % et un moral en berne
  beaten: {
    greet: [
      'Ah… c\'est toi. Bienvenue. Moins 50 %, comme convenu. Sous la contrainte.',
      'Le client qui m\'a battu ! Entre. Achète. Et ne raconte rien à Julien.',
      'Prix cassés. Comme mon moral.',
      'Tout est à moitié prix. Mon ego aussi.',
    ],
    talk: [
      ['Tu sais ce qui fait mal ?', 'Pas tes shurikens.', 'La remise de 50 %.'],
      ['J\'ai appelé mon avocat.', 'Il m\'a facturé 200 Narouuuz pour me dire « c\'est pas faux ».', 'Même lui me fait des marges.'],
      ['N:Tu m\'en veux encore ?', 'Moi ? Rancunier ?', 'Non. J\'ai juste noté ton pseudo dans un petit carnet.', 'Le carnet des clients à -50 %. Il est très court.'],
      ['Lolap m\'a prévenu : si je remonte les prix…', '…elle me bannit du serveur.', 'Alors voilà. Les prix sont bas. Moi aussi.'],
      ['Avant, j\'étais radin et j\'assumais.', 'Maintenant, je suis radin et je suis triste.', 'C\'est une évolution.'],
      ['N:Tu fais toujours des blagues ratées ?', 'Old but gold.', 'Comme mes prix. Enfin… plus vraiment gold.'],
      ['Le Juste Prix, version belge, édition défaite :', 'tout est à moitié prix.', 'Et cette blague aussi : je n\'en dis que la moit—'],
      ['Tu veux un conseil gratuit ?', 'Ici, rien n\'est gratuit.', 'Mais pour toi, il est à 1 Narouuuz. Moitié prix. Je te fais crédit.'],
    ],
    buy: [
      'Vendu. À perte. Je sens mon cœur de commerçant qui saigne.',
      'Merci… Pense à me mettre 5 étoiles. Il ne me reste que ça.',
      'Moitié prix, double regret.',
      'Prends, prends. Je compte jusqu\'à 10 pour ne pas pleurer.',
    ],
    broke: [
      'Même à -50 %, t\'as pas assez ? Là, c\'est toi qui me fais de la peine.',
      'Je baisse déjà mes prix. Plus bas, j\'ai une dignité. Enfin, j\'en avais une.',
    ],
  },
  // en plein combat
  fight: ['C\'est pas faux.', 'Un Belge entre dans un magasin…', 'Je suis radin, et j\'assume !', 'Les méchants c\'est pas nous. C\'est pire.', 'Qui veut gagner de l\'argent en masse ?'],
};
let zatoBeaten = false;
const zatoLines = k => (zatoBeaten ? ZATO.beaten[k] : ZATO[k]);
function zatoContext() {
  const c = [];
  if (zatoBeaten) { if (P.coins < 6) c.push('Même à moitié prix, tes poches sonnent creux.'); return c; }
  if (retard > 90) c.push(`T'as déjà ${fmtRetard(retard)} de retard. Même pour toi, c'est un record.`);
  if (P.hp <= 2) c.push('T\'as une sale mine. Le gaspacho d\'Acres te ferait du bien.');
  if (P.weapon === 'claquette') c.push('Jolie claquette boomerang. Le confort avant tout.');
  if (P.weapon === 'pcCarton') c.push('Tu tires avec un PC en carton ? Ça explique tes FPS.');
  if (P.skin === 'narudjette') c.push('La Narudjette… Ça te va bien. Je dis ça, je dis rien.');
  if (rescued >= 6) c.push(`${rescued} potichats derrière toi ? Ils achètent aussi, eux ?`);
  if (P.coins >= 30) c.push('Oh, des Narouuuz qui brillent… Approche, approche.');
  if (P.coins < 6) c.push('Tes poches sonnent creux, Naru. Je les entends d\'ici.');
  return c;
}
let zatoPool = [], zatoPoolSrc = null;
function zatoSay(seq) { const n = room.npc; if (!n) return; n.queue = seq.slice(); n.cur = null; n.t = 0; n.idleT = rand(6, 9); }
function zatoNext() {
  const src = zatoLines('talk');
  if (!zatoPool.length || zatoPoolSrc !== src) { zatoPool = shuffle(src.slice()); zatoPoolSrc = src; }
  zatoSay(zatoPool.pop());
}
function zatoGreet() {
  const ctxl = zatoContext(), home = LV().boss === 'zato' && !zatoBeaten;
  zatoSay([pick(home ? ZATO.home : zatoLines('greet')), ...(ctxl.length ? [pick(ctxl)] : [])]); room.npc.idleT = 2;
}

// --- COMPAGNONS : récompense de boss ---
const COMPANIONS = {
  kyubi:   { name: 'Kyubi', desc: 'Attaque mimi-queue ! C\'est très efficace.', icon: '🐈', col: '#f7a541' },
  biscuit: { name: 'Biscuit', desc: 'Dort près de papa… et tire avec toi.', icon: '🐱', col: '#b08968' },
};
// --- POTICHATS : chacun donne un passif unique et fixe ---
const POTICHATS = [
  { name: 'Julien', col: '#e17055', perk: 'Humour piquant', desc: 'Qui s\'y frotte s\'y pique : 6 dégâts au contact, et tes tirs les rendent !honteux (ralentis).', apply: p => { p.thorns = true; p.slowShots = true; } },
  { name: 'Lolaptite', col: '#fd79a8', perk: 'Naruto Run', desc: 'Sa récompense de chaîne préférée : ton dash blesse les ennemis.', apply: p => { p.dashDmg = true; } },
  { name: 'VinsGecko', col: '#00b894', perk: 'Roi des mèmes', desc: 'Chaque ennemi vaincu envoie un mème sur l\'ennemi le plus proche.', apply: p => { p.memes = true; } },
  { name: 'Valentin', col: '#6c5ce7', perk: 'Favoritisme, révolte !', desc: '+50 % de dégâts quand il te reste 1 cœur ou moins.', apply: p => { p.revolte = true; } },
  { name: 'LyricSkipper', col: '#fdcb6e', perk: 'Quart d\'heure béarnais', desc: 'Le retard s\'accumule deux fois moins vite. C\'est culturel.', apply: p => { p.retardMul = 0.5; } },
  { name: 'ChesterZedog', col: '#a29bfe', perk: 'Le ChesterSong', desc: 'Tes potichats alliés tirent 2× plus vite, en notes à tête chercheuse.', apply: p => { p.chesterSong = true; } },
  { name: 'Acres_Sharingan', col: '#e67e22', perk: 'Chef à domicile', desc: 'Chaque salle nettoyée te sert ½ cœur. Mnom mnom mnom.', apply: p => { p.chef = true; } },
  { name: 'cocoline99', col: '#81ecec', perk: 'Reine du Skyjo', desc: 'La Naroue ne tombe plus jamais sur un malus. (Elle triche.)', apply: p => { p.noMalus = true; } },
  { name: 'Titi_Tc59', col: '#ffeaa7', perk: 'Voix rétablie', desc: 'Immunisé au « CHUT » de la dame du CDI.', apply: p => { p.antiChut = true; } },
  { name: 'Honoré', col: '#b2bec3', perk: 'Grimpeur à la Alain Robert', desc: 'Double saut. Le Burj Khalifa n\'a qu\'à bien se tenir.', apply: p => { p.maxJumps = 2; } },
  { name: 'Klorokin', col: '#55efc4', perk: 'Sans filtre', desc: 'Tous tes tirs deviennent perçants.', apply: p => { p.pierceAll = true; } },
  { name: 'Tonewa2020', col: '#74b9ff', perk: 'Points de chaîne', desc: '+1 Narouuuz par ennemi vaincu.', apply: p => { p.coinBonus++; } },
  { name: 'Foxyes', col: '#fab1a0', perk: 'Il fait -8000', desc: '25 % de chances que tes tirs gèlent l\'ennemi 1 seconde.', apply: p => { p.freezeShots = true; } },
  { name: 'Dubeys', col: '#636e72', perk: 'Pétition officielle', desc: 'Une pétition a été signée : +1 dash.', apply: p => { p.maxDashes++; p.dashes++; } },
  { name: 'Saucisson Normand', col: '#d63031', perk: 'Je viens de débarquer', desc: 'Dites-lui bonjour ! +1 cœur max.', apply: p => { p.maxHp += 2; p.hp += 2; } },
  { name: 'K4Y', col: '#e84393', perk: 'Fou rire', desc: 'Quand tu es touché, un fou rire efface les projectiles autour de toi.', apply: p => { p.fouRire = true; } },
];

const EDEF = {
  spoileur:    { hp: 8, w: 24, h: 26, coin: 1, say: ['Il meurt à la fin !', 'Le héros c\'est son père !', 'Le majordome est coupable !', 'C\'était un rêve !', 'SPOILER !'] },
  bot:         { hp: 6, w: 26, h: 24, coin: 1, fly: true, say: ['GG EZ', 'Achète des followers', 'free-viewers.biz', 'Bot ? Moi ?'] },
  rusheur:     { hp: 10, w: 24, h: 26, coin: 2, say: ['SKIP !', 'Plus vite !', 'Rush la quête !', 'Any% !'] },
  chocolatine: { hp: 9, w: 32, h: 20, coin: 1, say: ['CHOCOLATINE !', 'Pain au quoi ?', 'Débat interdit !'] },
  lag:         { hp: 8, w: 24, h: 24, coin: 2, fly: true, say: ['*buffering*', 'Ping 999', 'Connexion perdue', '...'] },
  bisounou:    { hp: 7, w: 30, h: 20, coin: 1, fly: true, say: ['Bisounou !', 'Blub', 'Nounou ?'] },
  cdi:         { hp: 9, w: 24, h: 30, coin: 2, say: ['CHUT !', 'Silence au CDI !', 'On ne court pas !'] },
  perruche:    { hp: 6, w: 26, h: 20, coin: 1, fly: true, say: ['Coucou !', 'Coucou petite perruche !', 'Cui cui'] },
  skyjo:       { hp: 9, w: 26, h: 26, coin: 2, say: ['Skyjo !', 'Skymoi ?', 'Merci pour les 23 cartes'] },
  meduse:      { hp: 8, w: 28, h: 26, coin: 1, fly: true, say: ['Bzzz', 'Zap ?', '*bloup*'] },
  maj200:      { hp: 20, w: 40, h: 34, coin: 3, say: ['Téléchargement…', 'Il me faut 200 Go', 'Redémarrage requis'] },
  patch:       { hp: 5, w: 20, h: 18, coin: 1, say: ['Patch 50 Go', 'Hotfix !'] },
  spammeur:    { hp: 10, w: 26, h: 28, coin: 2, say: ['!honteux', '!combien', '!sip', '!honteux !honteux'] },
  wasave:      { hp: 12, w: 44, h: 22, coin: 2, say: ['What a save!', 'Nice shot!', 'Wow!', 'Calculated.'] },
  juju:        { hp: 30, w: 56, h: 26, coin: 6, say: ['1v1 fiston', '!honteux'] },
  puce:        { hp: 4, w: 16, h: 12, coin: 1, say: ['Gratte gratte', 'On s\'incruste !', 'Hop !', 'Pas de collier ?'] },
  pub:         { hp: 7, w: 36, h: 26, coin: 1, fly: true, say: ['Vous avez gagné !', 'Cliquez ici', 'Offre limitée', 'Fermer (X)'] },
  meule:       { hp: 14, w: 30, h: 30, coin: 2, say: ['Ça roule !', 'Comté 31 €', 'Fromage volé ?', 'Je pue, et alors ?'] },
  arnaque:     { hp: 9, w: 24, h: 28, coin: 2, say: ['Arnaque !', 'Vends PC en carton TBE', 'Prix d\'ami !', 'Livraison offerte*', '*hors frais'] },
  lolap:       { hp: 75, w: 40, h: 56, coin: 0, boss: true, title: 'LOLAP ÉNERVÉE', sub: 'Il ne fallait pas l\'énerver.' },
  leviathan:   { hp: 80, w: 44, h: 44, coin: 0, boss: true, fly: true, title: 'LE LÉVIATHAN DE SUBNAUTICACA', sub: 'Version early access. Très early.' },
  julien:      { hp: 95, w: 74, h: 34, coin: 0, boss: true, title: 'JULIEN — 1v1 ROCKET LEAGUE', sub: '« Faut souffrir pour la cause Naru. »' },
  pooorc:      { hp: 80, w: 70, h: 48, coin: 0, boss: true, title: 'MONSIEUR POOORC', sub: '« On m\'appelle MONSIEUR POOORC ! »' },
  panne:       { hp: 75, w: 56, h: 40, coin: 0, boss: true, fly: true, title: 'LA PANNE INTERNET GÉNÉRALE', sub: 'Souvenir de la BFO. Le stream va couper…' },
  windows:     { hp: 85, w: 96, h: 66, coin: 0, boss: true, fly: true, title: 'LA MISE À JOUR WINDOWS', sub: 'Ne pas éteindre votre ordinateur. Ni votre live.' },
  zato:        { hp: 85, w: 40, h: 56, coin: 0, boss: true, title: 'ZATO, LE MARCHAND', sub: '« Le client est roi. Le marchand est empereur. »' },
};

// ---------- état global ----------
// ---------- difficulté ----------
const DIFFS = [
  { key: 'facile', name: 'Facile', desc: 'Pépouze. Nindô n°6 : on prend son temps.', col: '#7bed9f', ehp: 1, dmg: 1, aggr: 1, bspd: 1, count: 1, price: 1 },
  { key: 'normal', name: 'Normal', desc: 'Le live classique : trolls plus nombreux, plus coriaces, plus nerveux.', col: '#ffd93d', ehp: 1.4, dmg: 1, aggr: 1.2, bspd: 1.15, count: 1.3, price: 1.2 },
  { key: 'difficile', name: 'Lolap énervée', desc: 'Il ne fallait pas l\'énerver. Chaque coup fait plus mal.', col: '#ff6b6b', ehp: 1.8, dmg: 1.5, aggr: 1.4, bspd: 1.3, count: 1.6, price: 1.4 },
];
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
let diffIdx = clamp(+store.get('nns-diff') || 0, 0, DIFFS.length - 1);
const D = () => DIFFS[diffIdx];

// ---------- classement en ligne (api/scores.php sur le serveur) ----------
const API = 'api/scores.php';
const boards = {};           // clé de difficulté -> { status: 'loading' | 'ok' | 'off', list: [] }
let online = null;           // null = inconnu, true/false après le premier appel
let entry = null;            // saisie du pseudo en fin de partie
function fetchBoard(key) {
  boards[key] = { status: 'loading', list: (boards[key] && boards[key].list) || [] };
  fetch(API + '?difficulty=' + encodeURIComponent(key), { cache: 'no-store' })
    .then(r => r.ok ? r.json() : Promise.reject(r.status))
    .then(j => { if (!Array.isArray(j.scores)) throw 0; boards[key] = { status: 'ok', list: j.scores }; online = true; })
    .catch(() => { boards[key] = { status: 'off', list: [] }; if (online === null) online = false; });
}
function submitScore() {
  const name = entry.name.trim();
  if (name.length < 2) { entry.err = 'Au moins 2 caractères'; return; }
  store.set('nns-pseudo', name);
  entry.sending = true; entry.err = null;
  fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pseudo: name, difficulty: D().key, retard: Math.floor(retard), time: Math.round(runTime), rescued }) })
    .then(r => r.json().then(j => (r.ok ? j : Promise.reject(j.error || 'Erreur ' + r.status))))
    .then(j => { entry.active = false; entry.sending = false; entry.result = j; boards[D().key] = { status: 'ok', list: j.scores }; })
    .catch(err => { entry.sending = false; entry.err = typeof err === 'string' ? err : 'Serveur injoignable'; });
}
// saisie clavier du pseudo (écran de victoire)
addEventListener('keydown', e => {
  if (state !== 'win' || !entry || !entry.active || entry.sending) return;
  if (e.key === 'Enter') { submitScore(); delete pressed.Enter; e.preventDefault(); }
  else if (e.key === 'Escape') { entry.active = false; delete pressed.Escape; }
  else if (e.key === 'Backspace') { entry.name = entry.name.slice(0, -1); e.preventDefault(); }
  else if (e.key.length === 1 && /^[\p{L}\p{N} _\-.]$/u.test(e.key) && entry.name.length < 16) { entry.name += e.key; e.preventDefault(); }
});

// ---------- musique : M couper, + / - volume ----------
let volFlash = 0;
addEventListener('keydown', e => {
  if (state === 'win' && entry && entry.active) return; // on tape son pseudo
  if (e.code === 'KeyM') { Music.toggleMute(); volFlash = 1.6; }
  else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') { Music.changeVolume(1); volFlash = 1.6; }
  else if (e.key === '-' || e.code === 'NumpadSubtract') { Music.changeVolume(-1); volFlash = 1.6; }
});
let lastState = null;
function updateMusic() {
  if (state !== lastState) {
    if (state === 'dead') Music.jingle('dead');
    if (state === 'win') Music.jingle('win');
    lastState = state;
  }
  Music.setPaused(state === 'pause');
  if (state === 'title') Music.play('title');
  else if (state === 'play' || state === 'pause') {
    const boss = room && room.type === 'boss' && room.enemies.some(e => e.boss);
    Music.play(boss ? 'boss' : LV().music);
  } else if (state === 'win' && !Music.jingleBusy) Music.play('title');
}
// réglage du volume affiché à l'écran d'accueil et en pause : ↑ ↓, clic sur les barres, clic sur l'icône = muet
let volWidget = null;
const volMenu = () => state === 'title' || state === 'pause';
function drawVolumeWidget(x, y) {
  const v = Music.volume, m = Music.muted, w = 250, h = 40;
  ctx.save(); ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(10,6,20,.75)'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.textAlign = 'left'; ctx.font = '18px "Trebuchet MS"'; ctx.fillStyle = '#fff';
  ctx.fillText(m || v === 0 ? '🔇' : '🎵', x + 10, y + 27);
  ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.fillText('Musique', x + 38, y + 17);
  ctx.font = '10px "Trebuchet MS"'; ctx.fillStyle = '#999'; ctx.fillText('↑ ↓ · M muet', x + 38, y + 31);
  const bx = x + 110;
  for (let i = 0; i < 10; i++) { const bh = 8 + i * 1.6; ctx.fillStyle = !m && i < v ? '#ff9f1c' : '#444'; ctx.fillRect(bx + i * 13, y + 30 - bh, 10, bh); }
  ctx.restore();
  volWidget = { x, y, w, h, bx, bw: 130 };
}
addEventListener('pointerdown', e => {
  if (!volMenu() || !volWidget) return;
  const r = cv.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, py = (e.clientY - r.top) * H / r.height, V = volWidget;
  if (py < V.y || py > V.y + V.h || px < V.x || px > V.x + V.w) return;
  if (px < V.x + 36) Music.toggleMute();
  else if (px >= V.bx - 4) Music.changeVolume(clamp(Math.ceil((px - V.bx) / 13), 0, 10) - Music.volume);
});
function drawVolume() {
  if (volFlash <= 0 || volMenu()) return;
  const a = Math.min(1, volFlash / 0.4), v = Music.volume, m = Music.muted;
  ctx.save(); ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.beginPath(); ctx.roundRect(W / 2 - 110, 14, 220, 44, 10); ctx.fill();
  ctx.textAlign = 'left'; ctx.font = 'bold 15px "Trebuchet MS"'; ctx.fillStyle = '#fff';
  ctx.fillText(m || v === 0 ? '🔇' : '🎵', W / 2 - 98, 42);
  for (let i = 0; i < 10; i++) { ctx.fillStyle = !m && i < v ? '#ff9f1c' : '#444'; ctx.fillRect(W / 2 - 66 + i * 16, 42 - 6 - i * 1.4, 11, 8 + i * 1.4); }
  ctx.restore();
}

let state = 'title';
let runTime = 0;
let P, room, floorIdx, roomIdx, floorRooms, retard, familiars, allies, rescued, kills, chatLog, chatTimer;
let potiQueue = [], levels = [LEVELS[0]];
let RC = COLS, RW = W, camX = 0; // largeur de la salle courante (cases / px) et caméra
let bullets, ebullets, particles, floats, banner, shake, fade, bossRef, time, retardEvent, stats;

function newPlayer() {
  return {
    x: 50, y: 0, w: 22, h: 34, vx: 0, vy: 0, onGround: false, facing: 1,
    hp: 6, maxHp: 6, inv: 0, invulnTime: 1,
    speed: 250, dmg: 3.5, rate: 1, fireDelay: 0.36, fireCd: 0, weapon: 'shuriken', perks: [], companions: [],
    slowShots: false, dashDmg: false, retardMul: 1,
    maxJumps: 1, jumps: 0, maxDashes: 1, dashes: 1, dashT: 0, dashCd: 0,
    coins: 0, coinBonus: 0, skin: 'naru', freeze: 0, coyote: 0, jumpBuf: 0, anim: 0,
    shootDir: { x: 1, y: 0 }, swimCd: 0, dropT: 0, silence: 0,
  };
}

function startGame() {
  P = newPlayer();
  floorIdx = 0; retard = 0; familiars = []; allies = []; rescued = 0; kills = 0;
  potiQueue = shuffle([...POTICHATS]); zatoPool = []; zatoBeaten = false;
  levels = shuffle(LEVELS.slice()).slice(0, RUN_FLOORS);
  runTime = 0; entry = null;
  chatLog = []; chatTimer = 2; bullets = []; ebullets = []; particles = []; floats = [];
  banner = null; shake = 0; fade = 1; time = 0; retardEvent = 90;
  stats = { items: 0, plants: 0 };
  state = 'play';
  startFloor();
  chat('ON EST LIVE ! Bienvenue les Potichats <3', 'Naru');
}

function startFloor() {
  const mid = shuffle(['combat', 'treasure', 'combat', 'naroue', 'combat', 'shop']);
  floorRooms = ['combat', ...mid, 'boss'];
  roomIdx = 0;
  enterRoom();
  showBanner(LV().name, ['Étage 1/3', 'Étage 2/3 — les trolls ont pris du niveau', 'Étage 3/3 — dernière ligne droite avant la BFO'][floorIdx], '#fff');
}

function enterRoom() {
  room = genRoom(floorRooms[roomIdx], LV());
  bullets = []; ebullets = []; particles = [];
  P.x = 45; P.y = (ROWS - 1) * TILE - P.h; P.vx = 0; P.vy = 0; P.safe = { x: P.x, y: P.y }; camX = 0;
  familiars.forEach(f => { f.x = P.x; f.y = P.y; });
  fade = 1; P.inv = 1.2;
  room.enemies.forEach(e => { if (e.boss) e.t = 2.2; });
  if (room.npc) zatoGreet();
  if (room.type === 'boss') {
    const d = EDEF[LV().boss];
    showBanner(d.title, d.sub, '#ff5c5c');
    chat(pick(['BOSS !!', 'oh non', 'on y croit', 'GL Naru', 'je sens le !honteux arriver']));
  }
}

// ---------- génération de salle ----------
function genRoom(type, F) {
  // les salles de combat sont longues (défilement horizontal), les autres tiennent dans un écran
  RC = type === 'combat' ? randi(80, 105) : COLS; RW = RC * TILE;
  const g = Array.from({ length: ROWS }, () => Array(RC).fill(0));
  for (let x = 0; x < RC; x++) { g[ROWS - 1][x] = 1; if (type !== 'combat') g[0][x] = 1; }
  for (let y = 0; y < ROWS; y++) { g[y][0] = 1; g[y][RC - 1] = 1; }
  for (let y = ROWS - 4; y <= ROWS - 2; y++) g[y][RC - 1] = 3; // porte de sortie
  const r = { type, cols: RC, grid: g, blackout: 0, open: type !== 'combat' && type !== 'boss', enemies: [], cages: [], plants: [], pickups: [],
    pedestals: [], wheel: null, npc: null, hazards: [], ball: null, cleared: false, deco: [] };

  const plat = (x, y, len) => { for (let i = 0; i < len; i++) if (x + i > 0 && x + i < RC - 1 && g[y][x + i] === 0) g[y][x + i] = 2; };

  if (type === 'combat') {
    // terrain façon plateforme classique : sol à hauteur variable, trous, plateformes basses
    const gh = Array(RC).fill(1);
    let x = 1, h = 1, lastPit = true;
    while (x < RC - 1) {
      if (x < 10 || x >= RC - 10) { gh[x++] = 1; h = 1; continue; }
      if (!lastPit && Math.random() < 0.22) { // trou de 2-3 cases
        const w = randi(2, 3); for (let k = 0; k < w && x < RC - 10; k++) gh[x++] = 0;
        lastPit = true; h = Math.min(h, randi(1, h + 1)); continue;
      }
      const prevH = h;
      h = clamp(h + pick([-2, -1, 0, 0, 1, 1, 2]), 1, 4);
      if (lastPit) h = Math.min(h, prevH + 1);
      const len = randi(4, 10);
      for (let k = 0; k < len && x < RC - 10; k++) gh[x++] = h;
      lastPit = false;
    }
    for (let x2 = 1; x2 < RC - 1; x2++) { if (gh[x2] === 0) g[ROWS - 1][x2] = 0; for (let k = 0; k < gh[x2]; k++) g[ROWS - 1 - k][x2] = 1; }
    r.gh = gh;
    // plateformes basses (atteignables depuis le sol), parfois un 2e étage
    for (let px = randi(11, 15); px < RC - 12; px += randi(7, 13)) {
      const len = randi(3, 6);
      let top = ROWS - 1;
      for (let k = 0; k < len; k++) top = Math.min(top, ROWS - Math.max(1, gh[px + k]));
      const y = top - 3;
      if (y < 4) continue;
      plat(px, y, len);
      if (Math.random() < 0.3 && y - 3 >= 4) plat(px + randi(-1, 2), y - 3, randi(3, 5));
    }
    const n = clamp(Math.round((Math.round(RC / 11) + floorIdx * 2 + Math.floor(roomIdx / 3)) * D().count), 6, 24);
    for (let i = 0; i < n; i++) spawnEnemy(r, pick(F.enemies));
    placeCage(r);
    for (let i = 0; i < randi(0, 2); i++) {
      const px = randi(12, RC - 12);
      if (gh[px] > 0) r.plants.push({ x: px * TILE + 4, y: (ROWS - gh[px]) * TILE - 28, w: 22, h: 28, used: false });
    }
  } else if (type === 'boss') {
    const bk = F.boss;
    plat(4, 14, 6); plat(COLS - 10, 14, 6); plat(12, 11, 8);
    if (bk !== 'julien') { plat(8, 8, 5); plat(COLS - 13, 8, 5); }
    spawnEnemy(r, bk, W * 0.7 - EDEF[bk].w / 2, EDEF[bk].fly ? 120 : (ROWS - 1) * TILE - EDEF[bk].h);
    if (bk === 'julien') r.ball = { x: W / 2, y: 200, vx: 0, vy: 0, rad: 24, lastHit: null };
  } else {
    plat(5, 14, 5); plat(COLS - 10, 14, 5); if (type !== 'naroue') plat(12, 11, 8);
    if (type === 'treasure') {
      r.pedestals.push(makePedestal(W / 2 - 15, (ROWS - 1) * TILE, randomWeapon(), 0));
      if (Math.random() < 0.5) r.plants.push({ x: 8 * TILE, y: (ROWS - 1) * TILE - 28, w: 22, h: 28, used: false });
    } else if (type === 'shop') {
      r.npc = { x: W / 2 - 20, y: (ROWS - 1) * TILE - 50, w: 40, h: 50, name: 'Zato', queue: [], cur: null, t: 0, idleT: 3 };
      const w1 = randomWeapon(), w2 = randomWeapon([w1]);
      const sale = (x, item, full) => { const pd = makePedestal(x, (ROWS - 1) * TILE, item, zatoBeaten ? Math.max(1, Math.round(full / 2)) : full); if (zatoBeaten) pd.full = full; r.pedestals.push(pd); };
      sale(W / 2 - 150, w1, Math.round(15 * D().price));
      sale(W / 2 + 170, 'gaspacho', 6);
      sale(W / 2 + 280, w2, Math.round(20 * D().price));
    } else if (type === 'naroue') {
      r.wheel = { x: W / 2, y: 250, rad: 110, ang: 0, spd: 0, used: false, result: null, done: false };
    }
  }
  r.bg = renderBg(F, type, RW);
  return r;
}

function makePedestal(x, floorY, item, price) { return { x, y: floorY - 40, w: 30, h: 40, item, price, taken: false, bob: Math.random() * 6 }; }

function randomWeapon(exclude = []) {
  return pick(Object.keys(WEAPONS).filter(k => k !== 'shuriken' && k !== P.weapon && !exclude.includes(k)));
}

function freeSpot(r, wide) {
  // case de sol (plateforme ou sol) libre, loin de l'entrée
  for (let tries = 0; tries < 200; tries++) {
    const tx = randi(12, RC - 3), ty = randi(2, ROWS - 1);
    const t = r.grid[ty][tx];
    if ((t === 1 || t === 2) && r.grid[ty - 1][tx] === 0 && r.grid[ty - 2][tx] === 0 && (!wide || r.grid[ty][tx + 1])) return { x: tx * TILE, y: ty * TILE };
  }
  return { x: randi(12, RC - 4) * TILE, y: (ROWS - 1) * TILE };
}

function spawnEnemy(r, type, x, y) {
  const d = EDEF[type];
  const e = { type, x: 0, y: 0, w: d.w, h: d.h, vx: 0, vy: 0, hp: d.hp * depth(d.boss ? 'bossHp' : 'hp') * D().ehp, maxHp: 0, dir: Math.random() < .5 ? -1 : 1,
    t: rand(0.5, 2), st: 'idle', flash: 0, slow: 0, sayT: rand(2, 6), say: null, sayLife: 0, onGround: false, anim: Math.random() * 9, boss: !!d.boss };
  e.maxHp = e.hp;
  if (x !== undefined) { e.x = x; e.y = y; }
  else if (d.fly) { const tx = randi(14, RC - 4), gtop = ROWS - Math.max(1, r.gh ? r.gh[tx] : 1); e.x = tx * TILE; e.y = randi(Math.max(3, gtop - 7), Math.max(4, gtop - 3)) * TILE; }
  else { const s = freeSpot(r); e.x = s.x + (TILE - e.w) / 2; e.y = s.y - e.h; }
  e.hx = e.x; e.hy = e.y;
  if (type === 'leviathan') { e.segs = []; for (let i = 0; i < 12; i++) e.segs.push({ x: e.x + i * 20, y: e.y }); e.tx = W / 2; e.ty = H / 2; }
  r.enemies.push(e);
  return e;
}

function placeCage(r) {
  const pc = potiQueue.shift(); if (!pc) return; // chaque potichat n'est libérable qu'une fois par partie
  const s = freeSpot(r);
  r.cages.push({ x: s.x, y: s.y - 30, w: 30, h: 30, hp: 1, name: pc.name, col: pc.col, poti: pc });
}

// ---------- fond ----------
function renderBg(F, type, width) {
  const c = document.createElement('canvas'); c.width = width; c.height = H;
  const b = c.getContext('2d');
  const gr = b.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, F.bg[0]); gr.addColorStop(1, F.bg[1]);
  b.fillStyle = gr; b.fillRect(0, 0, width, H);
  for (let ox = 0; ox < width; ox += W) { b.save(); b.translate(ox, 0); bgChunk(b, F, type, ox); b.restore(); }
  return c;
}
function bgSign(b, text, x, y, glow, col, size = 26) {
  b.font = `bold ${size}px "Trebuchet MS", sans-serif`; b.textAlign = 'center';
  b.shadowColor = glow; b.shadowBlur = 18; b.fillStyle = col; b.fillText(text, x, y); b.shadowBlur = 0;
}
function bgChunk(b, F, type, ox) {
  const first = (ox / W) % 2 === 0 && type !== 'boss' && type !== 'naroue';
  if (F.key === 'spa') {
    // refuge : rangée de box avec chiens et chats qui attendent la BFO
    b.globalAlpha = 0.35;
    for (let k = 0; k < 6; k++) {
      const x = 40 + k * 150, y = 170;
      b.fillStyle = '#3b3122'; b.fillRect(x, y, 120, 110);
      const cat = Math.random() < 0.5, col = pick(['#f7a541', '#b08968', '#dfe6e9', '#2d3436', '#a0785a']);
      b.fillStyle = col; b.beginPath(); b.arc(x + 60, y + 72, 20, 0, 7); b.fill();
      if (cat) { b.beginPath(); b.moveTo(x + 42, y + 66); b.lineTo(x + 45, y + 44); b.lineTo(x + 56, y + 55); b.fill(); b.beginPath(); b.moveTo(x + 78, y + 66); b.lineTo(x + 75, y + 44); b.lineTo(x + 64, y + 55); b.fill(); }
      else { b.beginPath(); b.ellipse(x + 39, y + 76, 7, 15, 0.3, 0, 7); b.ellipse(x + 81, y + 76, 7, 15, -0.3, 0, 7); b.fill(); }
      b.fillStyle = '#111'; b.fillRect(x + 52, y + 68, 4, 4); b.fillRect(x + 64, y + 68, 4, 4);
      b.fillStyle = '#9e9e9e'; for (let i = 0; i <= 8; i++) b.fillRect(x + i * 15, y, 3, 110);
      b.fillRect(x, y, 120, 4); b.fillRect(x, y + 106, 120, 4);
      b.fillStyle = '#ff6b9a'; b.font = 'bold 11px sans-serif'; b.textAlign = 'center'; b.fillText(pick(['Adopte-moi', 'Câlin ?', '♥', 'Biscuit 2', 'Kyubi bis']), x + 60, y - 6);
    }
    b.globalAlpha = 1;
    if (first) {
      bgSign(b, '🐾 REFUGE DE LA SPA', W / 2, 128, '#7bed9f', '#d4ffd9');
      b.fillStyle = 'rgba(0,0,0,.4)'; b.fillRect(W / 2 - 150, 138, 300, 18); b.fillStyle = '#ff6b9a'; b.fillRect(W / 2 - 148, 140, 296 * 0.87, 14);
      b.fillStyle = '#fff'; b.font = 'bold 11px sans-serif'; b.fillText('BFO : objectif de dons 87 % — connexion stable : 0 %', W / 2, 151);
    }
  } else if (F.key === 'pc') {
    // l'intérieur du PC en carton : pistes de circuit, scotch, ventilo et puces
    b.globalAlpha = 0.3; b.strokeStyle = '#4cd964'; b.lineWidth = 3;
    for (let i = 0; i < 14; i++) { let x = rand(0, W), y = rand(40, H - 60); b.beginPath(); b.moveTo(x, y); for (let k = 0; k < 4; k++) { if (k % 2) y += rand(-80, 80); else x += rand(-140, 140); b.lineTo(x, y); } b.stroke(); b.fillStyle = '#ffd93d'; b.beginPath(); b.arc(x, y, 5, 0, 7); b.fill(); }
    b.globalAlpha = 0.35;
    for (let k = 0; k < 3; k++) { const x = 100 + k * 300 + rand(-30, 30), y = rand(150, 300); b.fillStyle = '#222'; b.fillRect(x, y, 90, 70); b.fillStyle = '#aaa'; for (let i = 0; i < 6; i++) { b.fillRect(x - 8, y + 6 + i * 11, 8, 4); b.fillRect(x + 90, y + 6 + i * 11, 8, 4); } b.fillStyle = '#ddd'; b.font = 'bold 10px monospace'; b.textAlign = 'center'; b.fillText(pick(['CPU (carton)', 'RAM 2 Go', 'GPU ???', 'BIOS 1998']), x + 45, y + 40); }
    b.strokeStyle = '#ddd'; b.lineWidth = 4; b.beginPath(); b.arc(W - 120, 120, 50, 0, 7); b.stroke();
    for (let k = 0; k < 5; k++) { const a = k * 1.256; b.beginPath(); b.moveTo(W - 120, 120); b.lineTo(W - 120 + Math.cos(a) * 46, 120 + Math.sin(a) * 46); b.stroke(); }
    b.fillStyle = 'rgba(240,230,180,.5)'; b.save(); b.translate(rand(100, W - 200), 60); b.rotate(-0.2); b.fillRect(0, 0, 160, 24); b.restore();
    b.globalAlpha = 1;
    if (first) { bgSign(b, '📦 PC EN CARTON — NE PAS MOUILLER', W / 2, 150, '#4cd964', '#d9ffd9', 22); b.fillStyle = '#c8a165'; b.font = '12px monospace'; b.fillText('Espace disque : 3 Go libres sur 200 Go demandés', W / 2, 172); }
  } else if (F.key === 'ferme') {
    // la ferme de Monsieur Pooorc : lune, grange, clôture, foin et meules de fromage
    b.fillStyle = 'rgba(255,248,220,.8)'; b.beginPath(); b.arc(W - 140, 80, 34, 0, 7); b.fill();
    b.globalAlpha = 0.4;
    b.fillStyle = '#7a2e2e'; b.fillRect(140, 200, 220, 170); b.beginPath(); b.moveTo(120, 205); b.lineTo(250, 120); b.lineTo(380, 205); b.fill();
    b.fillStyle = '#f5f0e1'; b.fillRect(220, 270, 60, 100); b.strokeStyle = '#f5f0e1'; b.lineWidth = 4; b.beginPath(); b.moveTo(220, 270); b.lineTo(280, 370); b.moveTo(280, 270); b.lineTo(220, 370); b.stroke();
    b.fillStyle = '#c9a66b'; for (let x = 0; x < W; x += 40) b.fillRect(x, 400, 6, 70); b.fillRect(0, 415, W, 6); b.fillRect(0, 445, W, 6);
    for (let k = 0; k < 4; k++) { const x = rand(420, W - 80), y = 440; b.fillStyle = '#ffd32a'; b.beginPath(); b.arc(x, y, 22, 0, 7); b.fill(); b.fillStyle = '#e1a100'; b.beginPath(); b.arc(x - 6, y - 5, 4, 0, 7); b.arc(x + 7, y + 4, 3, 0, 7); b.fill(); }
    b.fillStyle = '#d4a017'; for (let k = 0; k < 3; k++) b.fillRect(rand(30, W - 100), 430, 60, 40);
    b.globalAlpha = 1;
    if (first) { bgSign(b, '🐷 FERME DE MONSIEUR POOORC', W / 2 + 120, 150, '#f8a5c2', '#ffe0ec', 24); b.fillStyle = '#ffd32a'; b.font = 'bold 13px "Trebuchet MS"'; b.fillText('Comté affiné : 31 € — les voleurs de fromage seront chargés', W / 2 + 120, 172); }
  } else if (F.key === 'brocante') {
    // la brocante de Zato : guirlandes, stands rayés, étiquettes de prix
    b.globalAlpha = 0.6;
    for (let k = 0; k < 2; k++) { const y = 60 + k * 40; b.strokeStyle = '#555'; b.lineWidth = 2; b.beginPath(); b.moveTo(0, y); b.quadraticCurveTo(W / 2, y + 40, W, y); b.stroke(); for (let x = 20; x < W; x += 40) { const yy = y + 40 * (1 - Math.pow((x - W / 2) / (W / 2), 2)) * 0.5; b.fillStyle = pick(['#ffd93d', '#ff6b6b', '#7bed9f', '#74b9ff']); b.beginPath(); b.arc(x, yy + 6, 4, 0, 7); b.fill(); } }
    b.globalAlpha = 0.35;
    for (let k = 0; k < 4; k++) {
      const x = 30 + k * 235, y = 260;
      for (let i = 0; i < 6; i++) { b.fillStyle = i % 2 ? '#fff' : '#e17055'; b.fillRect(x + i * 30, y, 30, 26); }
      b.fillStyle = '#6d4c41'; b.fillRect(x + 4, y + 26, 6, 150); b.fillRect(x + 170, y + 26, 6, 150); b.fillRect(x, y + 120, 180, 14);
      for (let i = 0; i < 4; i++) { b.fillStyle = pick(['#c8a165', '#54a0ff', '#f9ca24', '#b2bec3', '#ff9f43']); b.fillRect(x + 14 + i * 40, y + 92, 26, 28); }
      b.fillStyle = '#fffbe6'; b.fillRect(x + 60, y + 40, 60, 24); b.fillStyle = '#111'; b.font = 'bold 11px sans-serif'; b.textAlign = 'center'; b.fillText(pick(['14 298 ¤', '200 % marge', 'PROMO -0 %', 'Ni repris', 'Prix ami']), x + 90, y + 56);
    }
    b.globalAlpha = 1;
    if (first) { bgSign(b, '🏷️ BROCANTE DE ZATO', W / 2, 160, '#ffd93d', '#fff3c4'); b.fillStyle = '#ddd'; b.font = 'italic 13px "Trebuchet MS"'; b.fillText('Ni repris, ni échangé, ni regretté.', W / 2, 182); }
  } else if (F.key === 'narubar') {
    // Narubar : étagères de bouteilles + néon
    b.globalAlpha = 0.25;
    for (let s = 0; s < 3; s++) {
      const y = 90 + s * 110; b.fillStyle = '#000'; b.fillRect(40, y, W - 80, 6);
      for (let x = 60; x < W - 60; x += randi(18, 34)) { b.fillStyle = pick(['#2ecc71', '#e67e22', '#9b59b6', '#f1c40f', '#c0392b']); const h = randi(26, 46); b.fillRect(x, y - h, 10, h); b.fillRect(x + 3, y - h - 10, 4, 10); }
    }
    b.globalAlpha = 1;
    b.font = 'bold 28px "Trebuchet MS", sans-serif'; b.textAlign = 'center';
    b.shadowColor = '#ff4fd8'; b.shadowBlur = 20; b.fillStyle = '#ffb3f0';
    if (type !== 'boss' && type !== 'naroue' && (ox / W) % 2 === 0) b.fillText('🍺 NARUBAR', W / 2, 78);
    b.shadowBlur = 0;
  } else if (F.key === 'abysses') {
    b.globalAlpha = 0.12; b.fillStyle = '#bff';
    for (let i = 0; i < 6; i++) { b.beginPath(); const x = rand(0, W); b.moveTo(x, 0); b.lineTo(x + 60, 0); b.lineTo(x + 220, H); b.lineTo(x + 120, H); b.fill(); }
    b.globalAlpha = 0.3;
    for (let i = 0; i < 14; i++) { b.fillStyle = pick(['#ff6b9a', '#a29bfe', '#55efc4']); const x = rand(30, W - 30), y = H - 30; for (let k = 0; k < 5; k++) b.fillRect(x + Math.sin(k) * 6, y - k * 14, 6, 14); }
    b.globalAlpha = 1;
  } else {
    // arène : lignes de terrain, cages de but, public
    b.globalAlpha = 0.25; b.strokeStyle = '#fff'; b.lineWidth = 3;
    b.beginPath(); b.arc(W / 2, H - 30, 90, Math.PI, 0); b.stroke();
    b.beginPath(); b.moveTo(W / 2, 60); b.lineTo(W / 2, H - 30); b.stroke();
    b.fillStyle = '#ff8c1a'; b.fillRect(20, H - 150, 14, 120); b.fillStyle = '#4d96ff'; b.fillRect(W - 34, H - 150, 14, 120);
    b.globalAlpha = 0.35;
    for (let x = 10; x < W; x += 14) for (let y = 40; y < 110; y += 16) { b.fillStyle = pick(UCOL); b.beginPath(); b.arc(x + rand(-3, 3), y + rand(-3, 3), 5, 0, 7); b.fill(); }
    b.globalAlpha = 1;
  }
}

// ---------- collisions tuiles ----------
function tileAt(tx, ty) { if (ty >= ROWS) return 0; if (tx < 0 || tx >= RC || ty < 0) return 1; return room.grid[ty][tx]; }
function solid(tx, ty) { const t = tileAt(tx, ty); return t === 1 || (t === 3 && !room.open); }

function moveBody(b, dt, grav, maxFall = 900) {
  b.vy = Math.min(b.vy + grav * dt, maxFall);
  b.hitWall = 0;
  // X
  b.x += b.vx * dt;
  const top = Math.floor(b.y / TILE), bot = Math.floor((b.y + b.h - 1) / TILE);
  if (b.vx > 0) {
    const tx = Math.floor((b.x + b.w) / TILE);
    for (let ty = top; ty <= bot; ty++) if (solid(tx, ty)) { b.x = tx * TILE - b.w - 0.01; b.vx = 0; b.hitWall = 1; break; }
  } else if (b.vx < 0) {
    const tx = Math.floor(b.x / TILE);
    for (let ty = top; ty <= bot; ty++) if (solid(tx, ty)) { b.x = (tx + 1) * TILE + 0.01; b.vx = 0; b.hitWall = -1; break; }
  }
  // Y
  const prevBottom = b.y + b.h;
  b.y += b.vy * dt;
  b.onGround = false;
  const l = Math.floor(b.x / TILE), r = Math.floor((b.x + b.w - 1) / TILE);
  if (b.vy > 0) {
    const ty = Math.floor((b.y + b.h) / TILE);
    for (let tx = l; tx <= r; tx++) {
      const t = tileAt(tx, ty);
      if (solid(tx, ty) || (t === 2 && prevBottom <= ty * TILE + 1 && !(b.dropT > 0))) { b.y = ty * TILE - b.h; b.vy = 0; b.onGround = true; break; }
    }
  } else if (b.vy < 0) {
    const ty = Math.floor(b.y / TILE);
    for (let tx = l; tx <= r; tx++) if (solid(tx, ty)) { b.y = (ty + 1) * TILE; b.vy = 0; break; }
  }
}

function groundAhead(e) {
  const fx = e.dir > 0 ? e.x + e.w + 2 : e.x - 2;
  const tx = Math.floor(fx / TILE), ty = Math.floor((e.y + e.h + 2) / TILE);
  const t = tileAt(tx, ty);
  return t === 1 || t === 2 || t === 3;
}

// ---------- effets ----------
function burst(x, y, col, n = 10, spd = 200, size = 4) {
  for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), s = rand(spd * 0.3, spd); particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), max: 0.7, col, size: rand(size * 0.5, size) }); }
}
function floatText(x, y, text, col = '#fff', size = 14) { floats.push({ x, y, text, col, life: 1.1, size }); }
function showBanner(title, sub, col, life = 3) { banner = { title, sub, col, life }; }
function chat(text, user) {
  user = user || pick(USERS);
  chatLog.push({ user, text, col: user === 'Naru' ? '#ff9f1c' : userColor(user), life: 14 });
  if (chatLog.length > 7) chatLog.shift();
}
function fmtRetard(m) { m = Math.floor(m); const h = Math.floor(m / 60), mm = m % 60; return (h ? h + 'h' : '') + String(mm).padStart(h ? 2 : 1, '0') + (h ? '' : ' min'); }

function addFamiliar(type) { familiars.push({ type, x: P.x, y: P.y, cd: 0, tx: 0, ty: 0, anim: 0 }); }

// ---------- joueur ----------
function damagePlayer(n, src) {
  if (P.inv > 0 || P.dashT > 0 || state !== 'play') return;
  n = Math.ceil(n * D().dmg);
  P.hp -= n; P.inv = P.invulnTime; shake = 8;
  burst(cx(P), cy(P), '#ff4757', 14, 220);
  if (src) { P.vx = (cx(P) < src ? -1 : 1) * 260; P.vy = -300; }
  if (P.fouRire) { ebullets = ebullets.filter(b => dist(b.x, b.y, cx(P), cy(P)) > 220); floatText(cx(P), P.y - 34, 'AHAHAHAH', '#e84393', 16); }
  if (Math.random() < 0.6) chat(pick(CHAT_HIT));
  if (P.hp <= 0) { P.hp = 0; state = 'dead'; chat('NOOOON', 'Lolaptite'); chat('le stream a coupé ?', 'Julien'); }
}

function updatePlayer(dt) {
  const F = LV();
  P.inv = Math.max(0, P.inv - dt); P.anim += dt; P.dropT = Math.max(0, P.dropT - dt);
  P.fireCd -= dt; P.dashCd -= dt; P.swimCd -= dt; P.silence = Math.max(0, P.silence - dt);
  if (P.freeze > 0) { P.freeze -= dt; P.vx = 0; moveBody(P, dt, F.grav); return; }

  const left = down('KeyA', 'KeyQ'), right = down('KeyD');
  let mx = (right ? 1 : 0) - (left ? 1 : 0);
  if (P.dashT > 0) {
    P.dashT -= dt; P.vy = 0;
    if (Math.random() < 0.8) particles.push({ x: cx(P), y: cy(P) + rand(-10, 10), vx: -P.facing * 60, vy: 0, life: 0.25, max: 0.25, col: P.skin === 'narudjette' ? '#ff8ad8' : '#ff9f1c', size: 6 });
  } else {
    const target = mx * P.speed;
    const acc = P.onGround ? 2600 : 1600;
    if (P.vx < target) P.vx = Math.min(target, P.vx + acc * dt); else if (P.vx > target) P.vx = Math.max(target, P.vx - acc * dt);
    if (mx) P.facing = mx;
  }

  // saut
  if (P.onGround) { P.coyote = 0.1; P.jumps = 0; P.dashes = P.maxDashes; } else P.coyote -= dt;
  if (hit('KeyW', 'KeyZ', 'Space')) P.jumpBuf = 0.12; else P.jumpBuf -= dt;
  if (P.jumpBuf > 0) {
    if (down('KeyS') && P.onGround) { P.dropT = 0.25; P.jumpBuf = 0; P.y += 2; }
    else if (F.water && P.swimCd <= 0) { P.vy = -340; P.swimCd = 0.22; P.jumpBuf = 0; burst(cx(P), P.y + P.h, '#bff', 4, 60, 3); }
    else if (P.coyote > 0) { P.vy = -680; P.coyote = 0; P.jumps = 1; P.jumpBuf = 0; }
    else if (P.jumps < P.maxJumps) { P.vy = -580; P.jumps = Math.max(P.jumps, 1) + 1; P.jumpBuf = 0; burst(cx(P), P.y + P.h, '#ffe66d', 8, 120); }
  }
  if (!down('KeyW', 'KeyZ', 'Space') && P.vy < -250 && !F.water) P.vy += 2600 * dt; // saut variable
  if (down('KeyS') && hit('KeyS') && P.onGround) { P.dropT = 0.25; }

  // dash
  if (hit('ShiftLeft', 'ShiftRight', 'KeyK') && P.dashes > 0 && P.dashCd <= 0) {
    P.dashT = 0.16; P.dashCd = 0.35; P.dashes--; P.vx = P.facing * 820; P.vy = 0; shake = 3; P.dashHit = new Set();
  }
  if (P.dashT > 0 && P.dashDmg) {
    for (const e of room.enemies) if (!P.dashHit.has(e) && overlap(P, e)) { P.dashHit.add(e); hurtEnemy(e, playerDmg() * 1.5, P.facing * 200); }
  }

  moveBody(P, dt, P.dashT > 0 ? 0 : F.grav, F.water ? 220 : 900);
  if (P.onGround) {
    const fy = Math.floor((P.y + P.h + 1) / TILE);
    // point de reprise : seulement sur un sol continu d'au moins une case de chaque côté (jamais au bord d'un trou)
    const l = Math.floor(P.x / TILE) - 1, r = Math.floor((P.x + P.w - 1) / TILE) + 1;
    let ok = true; for (let tx = l; tx <= r; tx++) if (!tileAt(tx, fy)) ok = false;
    if (ok) P.safe = { x: P.x, y: P.y };
  }
  if (P.y > H + 30) {
    P.inv = 0; P.dashT = 0; damagePlayer(1);
    P.x = P.safe.x; P.y = P.safe.y - 2; P.vx = 0; P.vy = 0; P.inv = 1.2;
    floatText(cx(P), P.y - 20, 'Chute !', '#ff6b6b', 15);
    chat(pick(['il est tombé KEKW', 'Bye la station', 'la gravité 1 - Naru 0']));
  }

  // tir (flèches, façon Isaac)
  let sx = 0, sy = 0;
  if (down('ArrowLeft')) sx = -1; else if (down('ArrowRight')) sx = 1;
  else if (down('ArrowUp')) sy = -1; else if (down('ArrowDown')) sy = 1;
  if ((sx || sy) && P.fireCd <= 0 && P.silence <= 0) {
    const wp = WEAPONS[P.weapon];
    P.fireDelay = wp.delay * P.rate; P.fireCd = P.fireDelay;
    if (sx) P.facing = sx;
    P.shootDir = { x: sx, y: sy };
    fireShots(cx(P) + sx * 10, P.y + 14, sx, sy);
    familiars.filter(f => f.type === 'biscuit').forEach(f => {
      const b = makeShot(f.x + 10, f.y + 10, sx, sy, P.dmg * 0.5, 0, 'shuriken'); b.r = 4; bullets.push(b);
    });
  }
}

function playerDmg() { return P.dmg * (P.revolte && P.hp <= 2 ? 1.5 : 1); }
function makeShot(x, y, dx, dy, dmg, spread, wkey) {
  const wp = WEAPONS[wkey], a = Math.atan2(dy, dx) + spread;
  const b = { x, y, vx: Math.cos(a) * wp.speed + (dx ? 0 : P.vx * 0.3), vy: Math.sin(a) * wp.speed, dmg, r: wp.size, life: wp.boomerang ? 2 : 0.5 + wp.speed / 1400,
    rot: 0, hits: new Set(), wp: wkey, homing: !!wp.homing, pierce: !!wp.pierce || !!P.pierceAll, boomerang: !!wp.boomerang, g: wp.gravity || 0, age: 0 };
  if (b.g && dy === 0) { b.vy = -330; b.vx *= 0.75; }
  if (b.g && dy > 0) b.vy *= 0.5;
  return b;
}
function fireShots(x, y, dx, dy) {
  const wp = WEAPONS[P.weapon], n = wp.count;
  for (let i = 0; i < n; i++) {
    const spread = n === 1 ? 0 : (i - (n - 1) / 2) * (wp.spread || 0.16);
    bullets.push(makeShot(x, y, dx, dy, playerDmg() * wp.dmg, spread, P.weapon));
  }
}

// ---------- ennemis ----------
function hurtEnemy(e, dmg, kx = 0, fromPlayer = false) {
  e.hp -= dmg; e.flash = 0.1;
  if (!e.boss) e.vx += kx * 0.4;
  floatText(cx(e) + rand(-8, 8), e.y - 4, Math.round(dmg * 10) / 10, '#fff', 12);
  if (P.slowShots && fromPlayer) e.slow = 1.2;
  if (P.freezeShots && fromPlayer && !e.boss && Math.random() < 0.25) { e.frozen = 1; floatText(cx(e), e.y - 14, '-8000', '#74b9ff', 12); }
  if (e.hp <= 0 && !e.dead) killEnemy(e);
}

function killEnemy(e) {
  e.dead = true; kills++;
  burst(cx(e), cy(e), e.boss ? '#ffd93d' : '#c77dff', e.boss ? 60 : 14, e.boss ? 400 : 220, e.boss ? 7 : 4);
  const d = EDEF[e.type];
  const n = d.coin + (d.coin ? P.coinBonus : 0) + (e.stolen || 0); // l'arnaqueur rend ce qu'il a volé
  for (let i = 0; i < n; i++) room.pickups.push({ kind: 'coin', x: cx(e) + rand(-8, 8), y: cy(e), vx: rand(-120, 120), vy: rand(-300, -150), w: 10, h: 10, t: 0 });
  if (e.type === 'maj200') {
    for (const s of [-1, 1]) { const p = spawnEnemy(room, 'patch', clamp(e.x + 10 + s * 12, 40, RW - 60), e.y + 10); p.vx = s * 200; p.vy = -300; p.t = 0.6; }
    floatText(cx(e), e.y - 20, 'Divisée en patchs !', '#a4b0be', 13);
  }
  if (P.memes && !e.boss) {
    let best = null, bd = 400;
    for (const o of room.enemies) if (o !== e && !o.dead) { const dd = dist(cx(o), cy(o), cx(e), cy(e)); if (dd < bd) { bd = dd; best = o; } }
    if (best) { const a = Math.atan2(cy(best) - cy(e), cx(best) - cx(e)); bullets.push({ x: cx(e), y: cy(e), vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, dmg: playerDmg() * 1.5, r: 8, life: 1.5, rot: 0, hits: new Set(), ally: true, meme: true, homing: true, txt: pick(['KEKW', 'sip', 'mouais', 'POG', 'BÈÈH']) }); }
  }
  if (!e.boss && Math.random() < 0.08) room.pickups.push({ kind: 'heart', x: cx(e), y: cy(e), vx: 0, vy: -200, w: 14, h: 12, t: 0 });
  if (e.boss) {
    shake = 20;
    showBanner('BOSS VAINCU !', pick(['Câlin de réconciliation.', 'Le chat explose de joie.', 'POGGERS dans le chat.']), '#ffd93d');
    chat('GGGGG', 'VinsGecko'); chat('incroyaaaaable', 'ChesterZedog'); chat('il a pas rush, respect', 'Lolaptite');
    const comp = ['kyubi', 'biscuit'][floorIdx];
    if (comp && !P.companions.includes(comp)) room.pedestals.push(makePedestal(W / 2 - 15, (ROWS - 1) * TILE, comp, 0));
    room.pickups.push({ kind: 'heart', x: W / 2 - 60, y: 300, vx: 0, vy: 0, w: 14, h: 12, t: 0 });
    room.ball = null; room.hazards = []; ebullets = []; room.blackout = 0;
    room.enemies.forEach(o => { if (o !== e) o.dead = true; });
    if (e.type === 'zato') {
      zatoBeaten = true;
      showBanner('ZATO CAPITULE !', '« D\'accord, d\'accord ! -50 % sur toute ma boutique jusqu\'à la fin du live. Mais tu le dis à personne. »', '#ffd93d', 5);
      chat('il a battu le marchand ??', 'Julien'); chat('PROMO PROMO PROMO', 'Tonewa2020');
    }
  }
}

function enemyShoot(x, y, tx, ty, spd, kind = 'orb', extra = {}) {
  const a = Math.atan2(ty - y, tx - x);
  ebullets.push(Object.assign({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 7, kind, life: 4, g: 0, rot: 0 }, extra));
}

function updateEnemy(e, dt) {
  const F = LV();
  if (e.frozen > 0) { e.frozen -= dt; if (overlap(P, e)) damagePlayer(1, cx(e)); return; }
  const sm = e.slow > 0 ? 0.5 : 1; e.slow -= dt;
  dt *= sm;
  e.flash -= dt; e.t -= dt * D().aggr * depth('aggr'); e.anim += dt;
  const px = cx(P), py = cy(P), ex = cx(e), ey = cy(e);
  const d = EDEF[e.type];
  if (d.say && !e.boss) { e.sayT -= dt; if (e.sayT <= 0) { e.say = pick(d.say); e.sayLife = 1.6; e.sayT = rand(4, 9); } }
  e.sayLife -= dt;

  switch (e.type) {
    case 'spoileur': {
      e.vx = e.dir * 70;
      moveBody(e, dt, F.grav);
      if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1;
      if (e.t <= 0 && Math.abs(px - ex) < 320) { e.t = rand(2.2, 3.2); enemyShoot(ex, ey - 4, px, py, 190, 'text', { txt: pick(['SPOIL', '!!!', 'IL MEURT']) }); }
      break;
    }
    case 'rusheur': {
      if (e.st === 'idle') {
        e.vx = e.dir * 50;
        if (Math.abs(py - ey) < 40 && Math.abs(px - ex) < 420 && e.t <= 0) { e.st = 'tele'; e.t = 0.45; e.dir = Math.sign(px - ex) || 1; e.say = pick(d.say); e.sayLife = 1; }
      } else if (e.st === 'tele') { e.vx = 0; if (e.t <= 0) { e.st = 'charge'; e.t = 1.1; } }
      else if (e.st === 'charge') { e.vx = e.dir * 400; if (Math.random() < 0.5) particles.push({ x: ex, y: ey, vx: -e.dir * 80, vy: 0, life: .2, max: .2, col: '#ff4757', size: 4 }); if (e.t <= 0 || e.hitWall) { e.st = 'idle'; e.t = 1.4; } }
      moveBody(e, dt, F.grav);
      if (e.st === 'idle' && (e.hitWall || (e.onGround && !groundAhead(e)))) e.dir *= -1;
      break;
    }
    case 'chocolatine': {
      if (e.onGround) { e.vx *= 0.8; if (e.t <= 0) { e.t = rand(0.9, 1.6); e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * rand(140, 200); e.vy = F.water ? -380 : -560; } }
      moveBody(e, dt, F.grav, F.water ? 260 : 900);
      break;
    }
    case 'bot': {
      e.hx += clamp(px - e.hx, -1, 1) * 40 * dt;
      e.x = e.hx + Math.sin(e.anim * 1.3) * 60; e.y = e.hy + Math.sin(e.anim * 2.1) * 30;
      if (e.t <= 0) { e.t = rand(2, 2.8); enemyShoot(ex, ey, px, py, 210, 'text', { txt: pick(['EZ', 'GG', 'BOT', '$$$']) }); }
      break;
    }
    case 'lag': {
      if (e.st === 'idle' && e.t <= 0) {
        burst(ex, ey, '#00d2d3', 10, 150);
        const a = rand(0, Math.PI * 2), r = rand(130, 200);
        e.x = clamp(px + Math.cos(a) * r, 40, RW - 60); e.y = clamp(py + Math.sin(a) * r, 40, H - 120);
        e.st = 'aim'; e.t = 0.6;
      } else if (e.st === 'aim' && e.t <= 0) {
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, r: 6, kind: 'lag', life: 3, g: 0, rot: 0 }); }
        e.st = 'idle'; e.t = rand(2.2, 3);
      }
      break;
    }
    case 'bisounou': {
      if (e.st === 'idle') {
        const a = Math.atan2(py - ey, px - ex);
        e.vx += Math.cos(a) * 60 * dt; e.vy += Math.sin(a) * 60 * dt;
        e.vx *= 0.99; e.vy *= 0.99;
        if (e.t <= 0 && dist(ex, ey, px, py) < 300) { e.st = 'dash'; e.t = 0.6; e.vx = Math.cos(a) * 340; e.vy = Math.sin(a) * 340; e.say = 'Bisounou !'; e.sayLife = 1; }
      } else { e.vx *= 0.98; e.vy *= 0.98; if (e.t <= 0) { e.st = 'idle'; e.t = rand(2, 3); } }
      e.x = clamp(e.x + e.vx * dt, 32, RW - 32 - e.w); e.y = clamp(e.y + e.vy * dt, 32, H - 32 - e.h);
      e.dir = e.vx >= 0 ? 1 : -1;
      break;
    }
    case 'cdi': {
      if (e.st === 'idle') {
        e.vx = e.dir * 50;
        if (e.t <= 0 && dist(ex, ey, px, py) < 260) { e.st = 'tele'; e.t = 0.7; e.say = 'CHUUUT !'; e.sayLife = 1.2; }
      } else {
        e.vx = 0;
        if (e.t <= 0) { room.hazards.push({ kind: 'chut', x: ex, y: ey, r: 10, max: 200, hit: false }); e.st = 'idle'; e.t = rand(2.8, 3.6); }
      }
      moveBody(e, dt, F.grav);
      if (e.st === 'idle' && (e.hitWall || (e.onGround && !groundAhead(e)))) e.dir *= -1;
      break;
    }
    case 'perruche': {
      if (e.st === 'idle') {
        const tx = px, ty = py - 150, d2 = dist(ex, ey, tx, ty), a = Math.atan2(ty - ey, tx - ex), sp = Math.min(160, d2 * 2);
        e.x += Math.cos(a) * sp * dt; e.y += Math.sin(a) * sp * dt;
        if (e.t <= 0 && d2 < 90) { e.st = 'tele'; e.t = 0.45; }
      } else if (e.st === 'tele') {
        if (e.t <= 0) { const a = Math.atan2(py - ey, px - ex); e.vx = Math.cos(a) * 470; e.vy = Math.sin(a) * 470; e.st = 'dive'; e.t = 0.9; e.say = 'Coucou !'; e.sayLife = 0.8; }
      } else {
        e.x += e.vx * dt; e.y += e.vy * dt;
        if (e.t <= 0 || e.y > H - 70 || e.x < 35 || e.x > RW - 60) { e.st = 'idle'; e.t = rand(1.5, 2.5); }
      }
      e.x = clamp(e.x, 32, RW - 32 - e.w); e.y = clamp(e.y, 32, H - 60); e.dir = px > ex ? 1 : -1;
      break;
    }
    case 'skyjo': {
      e.vx = 0; moveBody(e, dt, F.grav); e.dir = Math.sign(px - ex) || 1;
      if (e.t <= 0 && dist(ex, ey, px, py) < 460) {
        e.t = rand(2.2, 3);
        for (let i = -1; i <= 1; i++) ebullets.push({ x: ex, y: e.y, vx: (px - ex) / 0.8 + i * 80, vy: -380 + Math.abs(i) * 40, r: 8, kind: 'card', txt: String(pick([-2, -1, 0, 5, 7, 9, 12])), life: 3, g: 600, rot: 0 });
        e.say = pick(d.say); e.sayLife = 1;
      }
      break;
    }
    case 'meduse': {
      e.x = e.hx + Math.sin(e.anim * 0.8) * 50; e.y = e.hy + Math.sin(e.anim * 2) * 14;
      if (e.st === 'idle' && e.t <= 0) { e.st = 'tele'; e.t = 0.8; }
      else if (e.st === 'tele' && e.t <= 0) { e.st = 'zap'; e.t = 0.9; }
      else if (e.st === 'zap') { if (dist(ex, ey, px, py) < 70) damagePlayer(1, ex); if (e.t <= 0) { e.st = 'idle'; e.t = rand(2, 3); } }
      break;
    }
    case 'maj200': {
      e.prog = (e.prog || 0) + dt * 9;
      if (e.onGround) { e.vx *= 0.8; if (e.t <= 0) { e.t = rand(1.4, 2); e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * 110; e.vy = F.water ? -300 : -420; } }
      moveBody(e, dt, F.grav, F.water ? 260 : 900);
      if (e.prog >= 100) {
        e.prog = 0; e.say = 'Mise à jour installée !'; e.sayLife = 1.5;
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, r: 7, kind: 'orb', life: 3, g: 0, rot: 0 }); }
      }
      break;
    }
    case 'patch': {
      if (e.onGround) { e.vx *= 0.8; if (e.t <= 0) { e.t = rand(0.5, 0.9); e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * rand(170, 230); e.vy = F.water ? -260 : -380; } }
      moveBody(e, dt, F.grav, F.water ? 260 : 900);
      break;
    }
    case 'spammeur': {
      e.vx = e.dir * 40; moveBody(e, dt, F.grav);
      if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1;
      if (e.t <= 0 && dist(ex, ey, px, py) < 400) { e.burst = 6; e.bt = 0; e.t = rand(3, 4); e.say = pick(d.say); e.sayLife = 1.4; }
      if (e.burst > 0) {
        e.bt -= dt;
        if (e.bt <= 0) { e.bt = 0.12; e.burst--; const a = Math.atan2(py - ey, px - ex) + rand(-0.35, 0.35); ebullets.push({ x: ex, y: e.y + 6, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, r: 7, kind: 'note', life: 3, g: 0, rot: 0 }); }
      }
      break;
    }
    case 'wasave': {
      if (e.onGround && e.t <= 0) { e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * 300; e.t = rand(1.2, 2); if (Math.random() < .5) { e.vy = -560; e.say = pick(d.say); e.sayLife = 1; } }
      e.vx *= 0.99;
      moveBody(e, dt, F.grav);
      if (e.hitWall) { e.dir *= -1; e.vx = e.dir * 150; }
      break;
    }
    case 'juju': {
      if (e.onGround && e.t <= 0) { e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * 380; e.t = 1.6; if (Math.random() < .4) e.vy = -500; }
      e.vx *= 0.995;
      moveBody(e, dt, F.grav);
      if (e.hitWall) e.dir *= -1;
      break;
    }
    case 'puce': { // saute partout, petite et agaçante
      if (e.onGround) { e.vx *= 0.7; if (e.t <= 0) { e.t = rand(0.35, 0.9); e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * rand(140, 260); e.vy = -rand(480, 700); } }
      moveBody(e, dt, F.grav);
      break;
    }
    case 'pub': { // pop-up de pub : flotte, puis s'ouvre et crache son offre
      e.hx += clamp(px - e.hx, -1, 1) * 50 * dt;
      e.x = e.hx + Math.sin(e.anim * 1.1) * 40; e.y = e.hy + Math.sin(e.anim * 1.7) * 20;
      if (e.t <= 0 && dist(ex, ey, px, py) < 360) {
        e.t = rand(1.8, 2.6); e.open = 0.4;
        enemyShoot(ex, ey, px, py, 200, 'text', { txt: pick(['GAGNEZ UN IPHONE', 'CLIQUEZ ICI', 'VIRUS DÉTECTÉ', '(1) MESSAGE', 'NARU NU ?!']) });
      }
      e.open = Math.max(0, (e.open || 0) - dt);
      break;
    }
    case 'meule': { // meule de comté qui roule, puis fonce
      if (e.st === 'idle') {
        e.vx += ((Math.sign(px - ex) || 1) * 70 - e.vx) * 2 * dt;
        if (e.t <= 0 && Math.abs(px - ex) < 380 && Math.abs(py - ey) < 90) { e.st = 'tele'; e.t = 0.45; e.dir = Math.sign(px - ex) || 1; e.say = pick(['Ça roule !', 'Comté 31 € !']); e.sayLife = 1; }
      } else if (e.st === 'tele') { e.vx = -e.dir * 30; if (e.t <= 0) { e.st = 'roll'; e.t = 1.3; } }
      else { e.vx = e.dir * 360; if (e.t <= 0 || e.hitWall) { e.st = 'idle'; e.t = rand(1.4, 2.2); } }
      moveBody(e, dt, F.grav);
      if (e.st === 'idle' && (e.hitWall || (e.onGround && !groundAhead(e)))) e.vx = -e.vx;
      e.rot = (e.rot || 0) + e.vx * dt / 15;
      break;
    }
    case 'arnaque': { // vend du vent, lance de fausses pièces, vole tes Narouuuz au contact
      e.vx = e.dir * 60; moveBody(e, dt, F.grav);
      if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1;
      if (e.t <= 0 && dist(ex, ey, px, py) < 380) {
        e.t = rand(2, 2.8); e.say = pick(d.say); e.sayLife = 1.2;
        for (let i = 0; i < 2; i++) ebullets.push({ x: ex, y: e.y, vx: (px - ex) / 0.9 + (i ? 60 : -60), vy: -360, r: 7, kind: 'fakecoin', life: 3, g: 650, rot: 0 });
      }
      break;
    }
    case 'zato': bossZato(e, dt, F); break;
    case 'lolap': bossLolap(e, dt, F); break;
    case 'leviathan': bossLeviathan(e, dt); break;
    case 'julien': bossJulien(e, dt, F); break;
    case 'pooorc': bossPooorc(e, dt, F); break;
    case 'panne': bossPanne(e, dt); break;
    case 'windows': bossWindows(e, dt); break;
  }

  // contact
  if (e.type === 'leviathan') {
    for (const s of [{ x: e.x, y: e.y, r: 22 }, ...e.segs.map(s => ({ x: s.x, y: s.y, r: 15 }))])
      if (dist(s.x, s.y, px, py) < s.r + 12) { damagePlayer(2, s.x); break; }
  } else if (overlap(P, e)) {
    const was = P.inv;
    damagePlayer(e.boss ? 2 : 1, ex);
    if (P.thorns && was <= 0 && P.inv > 0) { hurtEnemy(e, 6, 0); e.slow = 2; floatText(ex, e.y - 16, '!honteux', '#e17055', 13); }
    if (e.type === 'julien' && was <= 0) { e.st = 'idle'; e.vx = -(Math.sign(cx(P) - ex) || 1) * 350; e.t = 1.2; }
    if (e.type === 'arnaque' && was <= 0 && P.inv > 0 && P.coins > 0) {
      const s = Math.min(P.coins, 2); P.coins -= s; e.stolen = (e.stolen || 0) + s;
      floatText(cx(P), P.y - 30, `-${s} Narouuuz : ARNAQUE !`, '#ffd93d', 14); e.say = 'Merci pour l\'achat !'; e.sayLife = 1.2;
      chat(pick(['il s\'est fait arnaquer KEKW', 'ARNAQUE', 'rends l\'argent !']));
    }
  }
}

// --- Boss : Zato, le marchand ---
function bossZato(e, dt, F) {
  const px = cx(P), ex = cx(e), rage = e.hp < e.maxHp / 2;
  if (rage && !e.raged) {
    e.raged = true; e.say = 'Bon. On passe aux prix pros.'; e.sayLife = 2; shake = 8;
    for (const s of [-1, 1]) spawnEnemy(room, 'arnaque', clamp(ex + s * 60, 60, W - 90), e.y + e.h - EDEF.arnaque.h);
    chat('il appelle ses fournisseurs KEKW', 'VinsGecko');
  }
  if (e.st === 'idle') {
    // garde ses distances, comme avec un client qui négocie trop
    const want = Math.abs(px - ex) < 220 ? -1 : Math.abs(px - ex) > 360 ? 1 : 0;
    e.vx += ((Math.sign(px - ex) || 1) * want * 160 - e.vx) * 3 * dt;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.32) { // étiquettes de prix en cloche
        const n = rage ? 5 : 3;
        for (let i = 0; i < n; i++) { const tt = 0.8 + i * 0.14; ebullets.push({ x: ex, y: e.y + 10, vx: (px - ex) / tt + rand(-70, 70), vy: -460 + rand(-60, 40), r: 10, kind: 'tag', txt: pick(['14 298 ¤', '20 ¤', '-0 %', 'PROMO', '+200 %']), life: 4, g: 900, rot: 0 }); }
        e.say = pick(['Le Juste Prix !', 'Tout doit partir !', 'Prix d\'ami !']); e.sayLife = 1.3; e.t = rage ? 1 : 1.4;
      } else if (r < 0.55) { // blague ratée : lente, mais elle te suit
        for (let i = 0; i < (rage ? 2 : 1); i++) ebullets.push({ x: ex + i * 30, y: e.y - 10, vx: 0, vy: -40, r: 14, kind: 'joke', txt: pick(ZATO.fight), life: 5, g: 0, rot: 0 });
        e.say = 'Tu la connais, celle-là ?'; e.sayLife = 1.3; e.t = rage ? 1.3 : 1.8;
      } else if (r < 0.8) { // soldes : pluie de pièces
        const n = rage ? 12 : 8;
        for (let k = 0; k < n; k++) ebullets.push({ x: rand(50, W - 50), y: TILE + 8, vx: 0, vy: 40, r: 7, kind: 'coinrain', life: 4, g: 520, rot: 0, wait: 0.5 + k * 0.12 });
        e.say = 'SOLDES ! Tout doit disparaître !'; e.sayLife = 1.5; e.t = rage ? 1.6 : 2.1;
        chat('il jette ses pièces ??', 'Tonewa2020');
      } else { // saut sur le client
        e.st = 'air'; e.vy = -740; e.vx = clamp((px - ex) * 1.2, -420, 420); e.say = 'Satisfait ou… satisfait !'; e.sayLife = 1.2;
      }
    }
  }
  moveBody(e, dt, F.grav);
  if (e.st === 'air' && e.onGround) {
    e.st = 'idle'; e.t = rage ? 0.7 : 1.1; shake = 10;
    for (const s of [-1, 1]) ebullets.push({ x: cx(e), y: e.y + e.h - 10, vx: s * 300, vy: 0, r: 10, kind: 'wave', life: 2.5, g: 0, rot: 0 });
  }
  e.dir = Math.sign(px - ex) || 1;
}

// --- Boss 1 : Lolap énervée ---
function bossLolap(e, dt, F) {
  const px = cx(P), ex = cx(e);
  const rage = e.hp < e.maxHp / 2;
  if (rage && !e.raged) { e.raged = true; e.say = 'MODE MODO ACTIVÉ'; e.sayLife = 2; chat('il l\'a énervée...', 'VinsGecko'); }
  if (e.st === 'idle') {
    e.vx *= 0.85;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.4) { e.st = 'air'; e.vy = -760; e.vx = clamp((px - ex) * 1.2, -420, 420); e.say = pick(['Faut pas m\'énerver !', 'Tu vas voir !']); e.sayLife = 1.3; }
      else if (r < 0.75) {
        const n = rage ? 5 : 3;
        for (let i = 0; i < n; i++) {
          const tt = 0.9 + i * 0.12;
          ebullets.push({ x: ex, y: e.y + 10, vx: (px - ex) / tt + rand(-60, 60), vy: -480 + rand(-60, 30), r: 10, kind: 'hammer', life: 4, g: 900, rot: 0 });
        }
        e.say = 'BAN HAMMER !'; e.sayLife = 1.2; e.st = 'idle'; e.t = rage ? 0.9 : 1.3;
      } else {
        room.hazards.push({ kind: 'beam', y: cy(P), warn: 0.8, active: 0.3 });
        if (rage) room.hazards.push({ kind: 'beam', y: clamp(cy(P) + (Math.random() < .5 ? -90 : 90), 60, H - 60), warn: 1.1, active: 0.3 });
        e.say = 'BAN !'; e.sayLife = 1.2; e.t = rage ? 1.1 : 1.5;
      }
    }
  }
  moveBody(e, dt, F.grav);
  if (e.st === 'air' && e.onGround) {
    e.st = 'idle'; e.t = rage ? 0.7 : 1.1; shake = 10;
    for (const s of [-1, 1]) ebullets.push({ x: cx(e), y: e.y + e.h - 10, vx: s * 320, vy: 0, r: 10, kind: 'wave', life: 2.5, g: 0, rot: 0 });
  }
  e.dir = Math.sign(px - ex) || 1;
}

// --- Boss 2 : Léviathan ---
function bossLeviathan(e, dt) {
  const px = cx(P), py = cy(P);
  const rage = e.hp < e.maxHp / 2;
  if (e.st === 'idle') {
    if (dist(e.x, e.y, e.tx, e.ty) < 40) { e.tx = rand(100, W - 100); e.ty = rand(80, H - 120); }
    const a = Math.atan2(e.ty - e.y, e.tx - e.x);
    e.vx += (Math.cos(a) * 170 - e.vx) * 2 * dt; e.vy += (Math.sin(a) * 170 - e.vy) * 2 * dt;
    if (e.t <= 0) {
      if (Math.random() < 0.5) { e.st = 'tele'; e.t = 0.7; e.say = 'GRRRBLUB'; e.sayLife = 1; }
      else { const n = rage ? 7 : 5; for (let i = 0; i < n; i++) { const a2 = Math.atan2(py - e.y, px - e.x) + (i - (n - 1) / 2) * 0.22; ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a2) * 200, vy: Math.sin(a2) * 200, r: 8, kind: 'bubble', life: 4, g: -40, rot: 0 }); } e.t = rage ? 1.6 : 2.2; }
    }
  } else if (e.st === 'tele') {
    e.vx *= 0.9; e.vy *= 0.9;
    if (e.t <= 0) { const a = Math.atan2(py - e.y, px - e.x); e.vx = Math.cos(a) * (rage ? 600 : 500); e.vy = Math.sin(a) * (rage ? 600 : 500); e.st = 'charge'; e.t = 1; }
  } else if (e.st === 'charge') {
    if (e.t <= 0) { e.st = 'idle'; e.t = rand(1.2, 2); e.tx = rand(100, W - 100); e.ty = rand(80, H - 120); }
  }
  e.x = clamp(e.x + e.vx * dt, 40, W - 40); e.y = clamp(e.y + e.vy * dt, 40, H - 60);
  let prev = { x: e.x, y: e.y };
  for (const s of e.segs) {
    const dd = dist(s.x, s.y, prev.x, prev.y);
    if (dd > 22) { s.x = prev.x + (s.x - prev.x) / dd * 22; s.y = prev.y + (s.y - prev.y) / dd * 22; }
    prev = s;
  }
  e.dir = e.vx >= 0 ? 1 : -1;
}

// --- Boss 3 : Julien en Rocket League ---
function bossJulien(e, dt, F) {
  const px = cx(P), ex = cx(e);
  const rage = e.hp < e.maxHp / 2;
  const ball = room.ball;
  if (e.st === 'idle') {
    e.dir = Math.sign(px - ex) || 1;
    e.vx += e.dir * 500 * dt; e.vx = clamp(e.vx, -300, 300);
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.45) { e.st = 'boost'; e.t = 0.9; e.vx = e.dir * (rage ? 720 : 620); e.say = pick(['BOOST !', '1v1 fiston', '!honteux']); e.sayLife = 1.2; }
      else if (r < 0.7 && e.onGround) { e.vy = -680; e.t = 1.2; e.say = 'Flip reset !'; e.sayLife = 1; }
      else if (ball) { // tir vers la balle
        const a = Math.atan2(ball.y - cy(e), ball.x - ex);
        e.vx = Math.cos(a) * 600; e.st = 'boost'; e.t = 0.7; e.say = 'Je centre !'; e.sayLife = 1;
      }
      if (e.st === 'idle') e.t = rage ? 1 : 1.5;
    }
  } else if (e.st === 'boost') {
    particles.push({ x: e.dir > 0 ? e.x : e.x + e.w, y: cy(e), vx: -e.dir * 200, vy: rand(-30, 30), life: .3, max: .3, col: pick(['#ff9f1c', '#ffd93d', '#ff4757']), size: 7 });
    if (e.t <= 0 || e.hitWall) { e.st = 'idle'; e.t = rage ? 0.8 : 1.2; if (e.hitWall) shake = 6; }
  }
  moveBody(e, dt, F.grav);
  // collision voiture / balle
  if (ball && dist(ball.x, ball.y, cx(e), cy(e)) < ball.rad + 34 && !(ball.carCd > 0)) {
    const a = Math.atan2(cy(P) - ball.y, cx(P) - ball.x);
    ball.vx = Math.cos(a) * 520 + e.vx * 0.3; ball.vy = -380; ball.lastHit = 'julien'; ball.carCd = 0.4;
    floatText(ball.x, ball.y - 30, 'TOUCHE !', '#ff9f1c');
  }
}

// --- Boss : Monsieur Pooorc ---
function bossPooorc(e, dt, F) {
  const px = cx(P), ex = cx(e), rage = e.hp < e.maxHp / 2;
  if (e.st === 'idle') {
    e.vx *= 0.85; e.dir = Math.sign(px - ex) || 1;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.45) { e.st = 'tele'; e.t = 0.6; e.say = pick(['On m\'appelle MONSIEUR POOORC !', 'GROUIIIK !']); e.sayLife = 1.3; }
      else if (r < 0.75) {
        const n = rage ? 3 : 2;
        for (let i = 0; i < n; i++) ebullets.push({ x: ex, y: e.y + e.h - 14, vx: e.dir * (200 + i * 80), vy: -250 - i * 90, r: 11, kind: 'cheese', life: 4, g: 900, rot: 0 });
        e.say = 'Vous avez volé du fromage ?'; e.sayLife = 1.4; e.t = rage ? 1 : 1.4;
      } else { e.st = 'air'; e.vy = -720; e.vx = clamp((px - ex) * 1.1, -380, 380); e.say = 'Pour 31 euros ?!'; e.sayLife = 1.2; }
    }
  } else if (e.st === 'tele') { e.vx = 0; if (e.t <= 0) { e.st = 'charge'; e.t = 2.5; } }
  else if (e.st === 'charge') { e.vx = e.dir * (rage ? 620 : 520); if (Math.random() < 0.6) particles.push({ x: e.dir > 0 ? e.x : e.x + e.w, y: e.y + e.h - 4, vx: -e.dir * 80, vy: -40, life: .3, max: .3, col: '#a1887f', size: 6 }); }
  else if (e.st === 'stun') { e.vx = 0; if (e.t <= 0) { e.st = 'idle'; e.t = 0.6; } }
  moveBody(e, dt, F.grav);
  if (e.st === 'charge' && (e.hitWall || e.t <= 0)) {
    e.st = 'stun'; e.t = 1; shake = 14; e.say = 'Aïe.'; e.sayLife = 0.8;
    for (let k = 0; k < (rage ? 7 : 5); k++) ebullets.push({ x: rand(60, W - 60), y: TILE + 10, vx: 0, vy: 60, r: 9, kind: 'debris', life: 4, g: 700, rot: 0, wait: 0.4 + k * 0.15 });
  }
  if (e.st === 'air' && e.onGround) {
    e.st = 'idle'; e.t = rage ? 0.7 : 1; shake = 10;
    for (const sd of [-1, 1]) ebullets.push({ x: cx(e), y: e.y + e.h - 10, vx: sd * 300, vy: 0, r: 10, kind: 'wave', life: 2.5, g: 0, rot: 0 });
  }
}

// --- Boss : La Panne Internet Générale ---
function bossPanne(e, dt) {
  const px = cx(P), py = cy(P), ex = cx(e), ey = cy(e), rage = e.hp < e.maxHp / 2;
  if (e.tx === undefined) { e.tx = e.x; e.ty = e.y; }
  e.x += (e.tx - e.x) * 1.5 * dt; e.y += (e.ty - e.y) * 1.5 * dt + Math.sin(e.anim * 3) * 0.4;
  if (e.t <= 0) {
    const r = Math.random();
    if (r < 0.4) {
      burst(ex, ey, '#00d2d3', 16, 200);
      e.x = e.tx = rand(80, W - 140); e.y = e.ty = rand(70, 250);
      const n = rage ? 16 : 12;
      for (let k = 0; k < n; k++) { const a = k * Math.PI * 2 / n; ebullets.push({ x: cx(e), y: cy(e), vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, r: 6, kind: 'lag', life: 4, g: 0, rot: 0 }); }
      e.say = '*buffering*'; e.sayLife = 1.2; e.t = rage ? 1.3 : 1.7;
    } else if (r < 0.7) {
      room.blackout = rage ? 2.6 : 2;
      for (let k = 0; k < 3; k++) { const a = Math.atan2(py - ey, px - ex) + (k - 1) * 0.25; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 190, vy: Math.sin(a) * 190, r: 6, kind: 'lag', life: 4, g: 0, rot: 0 }); }
      e.say = 'Connexion perdue…'; e.sayLife = 1.5; chat('PANNE INTERNET GÉNÉRALE 🫪', 'Naru'); e.t = 2.8;
    } else {
      if (room.enemies.length < 5) { spawnEnemy(room, 'lag', ex - 30, ey); spawnEnemy(room, 'lag', ex + 30, ey); }
      e.say = 'Ping 999'; e.sayLife = 1.2; e.t = 2.2;
    }
    e.tx = rand(80, W - 140); e.ty = rand(70, 250);
  }
  e.dir = px > ex ? 1 : -1;
}

// --- Boss : La Mise à jour Windows ---
function bossWindows(e, dt) {
  const ex = cx(e), ey = cy(e), rage = e.hp < e.maxHp / 2;
  e.prog = (e.prog || 0) + dt * (rage ? 7 : 5);
  e.x = W / 2 - e.w / 2 + Math.sin(e.anim * 0.6) * 300; e.y = 70 + Math.sin(e.anim * 1.3) * 20;
  if (e.t <= 0) {
    const r = Math.random();
    if (r < 0.4) {
      for (let k = 0; k < (rage ? 4 : 3); k++) ebullets.push({ x: ex + rand(-50, 50), y: e.y + e.h, vx: rand(-60, 60), vy: 60, r: 13, kind: 'popup', life: 5, g: 0, rot: 0, home: true, txt: pick(['Redémarrer ?', 'Mise à jour', 'OK', 'Plus tard ?']) });
      e.say = 'Une mise à jour est disponible'; e.sayLife = 1.4; e.t = rage ? 1.4 : 2;
    } else if (r < 0.7) {
      room.hazards.push({ kind: 'beam', y: cy(P), warn: 0.9, active: 0.3, blue: true });
      e.say = ':('; e.sayLife = 1; e.t = rage ? 1.2 : 1.6;
    } else {
      if (room.enemies.length < 5) { spawnEnemy(room, 'patch', ex - 30, ey); spawnEnemy(room, 'patch', ex + 30, ey); }
      e.say = 'Installation des patchs…'; e.sayLife = 1.3; e.t = 2;
    }
  }
  if (e.prog >= 100) {
    e.prog = 0; e.say = 'Redémarrage…'; e.sayLife = 1.5; shake = 8;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 180, vy: Math.sin(a) * 180, r: 7, kind: 'orb', life: 4, g: 0, rot: 0 }); }
  }
}

function updateBall(dt) {
  const b = room.ball; if (!b) return;
  b.carCd = (b.carCd || 0) - dt;
  b.vy += 900 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
  const floorY = (ROWS - 1) * TILE;
  if (b.y + b.rad > floorY) { b.y = floorY - b.rad; b.vy = -Math.abs(b.vy) * 0.75; b.vx *= 0.97; }
  if (b.y - b.rad < TILE) { b.y = TILE + b.rad; b.vy = Math.abs(b.vy) * 0.8; }
  if (b.x - b.rad < TILE) { b.x = TILE + b.rad; b.vx = Math.abs(b.vx) * 0.85; }
  if (b.x + b.rad > W - TILE) { b.x = W - TILE - b.rad; b.vx = -Math.abs(b.vx) * 0.85; }
  const spd = Math.hypot(b.vx, b.vy);
  if (spd > 220 && dist(b.x, b.y, cx(P), cy(P)) < b.rad + 14 && b.lastHit === 'julien') { damagePlayer(1, b.x); }
  const boss = room.enemies.find(e => e.type === 'julien');
  if (boss && b.lastHit === 'naru' && spd > 260 && dist(b.x, b.y, cx(boss), cy(boss)) < b.rad + 34) {
    hurtEnemy(boss, 14, 0); b.vx *= -0.6; b.vy = -400; b.lastHit = null; shake = 10;
    floatText(cx(boss), boss.y - 30, 'BUUUT !', '#ffd93d', 22); chat('QUEL BUT', 'Dubeys');
  }
}

// ---------- mise à jour principale ----------
function update(dt) {
  time += dt;
  if (state !== 'play') return;
  const F = LV();
  retard += dt * P.retardMul; runTime += dt;
  if (retard >= retardEvent) {
    retardEvent += 90;
    showBanner('Retard : ' + fmtRetard(retard), 'Le chat s\'impatiente…', '#ff9f43');
    chat('il arrive QUAND ?', pick(USERS));
    if (room.type === 'combat' && !room.open) spawnEnemy(room, 'rusheur');
  }
  updatePlayer(dt);

  // tirs joueur
  for (const b of bullets) {
    b.life -= dt; b.rot += dt * 18;
    b.age = (b.age || 0) + dt;
    if (b.g) b.vy += b.g * dt;
    if (b.boomerang && b.age > 0.38) {
      const a = Math.atan2(cy(P) - b.y, cx(P) - b.x); b.vx = Math.cos(a) * 600; b.vy = Math.sin(a) * 600;
      if (dist(b.x, b.y, cx(P), cy(P)) < 22) b.life = 0;
    }
    if (b.homing) {
      let best = null, bd = 260;
      for (const e of room.enemies) { const d = dist(b.x, b.y, cx(e), cy(e)); if (d < bd && !b.hits.has(e)) { bd = d; best = e; } }
      if (best) { const a = Math.atan2(cy(best) - b.y, cx(best) - b.x), sp = Math.hypot(b.vx, b.vy); const ca = Math.atan2(b.vy, b.vx); let da = a - ca; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const na = ca + clamp(da, -6 * dt, 6 * dt); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; }
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) { if (b.boomerang) b.age = Math.max(b.age, 0.38); else { b.life = 0; burst(b.x, b.y, '#ddd', 4, 80, 3); } }
    for (const e of room.enemies) {
      if (b.life <= 0 || b.hits.has(e) || e.dead) continue;
      let h = false;
      if (e.type === 'leviathan') h = [{ x: e.x, y: e.y, r: 22 }, ...e.segs.map(s => ({ x: s.x, y: s.y, r: 15 }))].some(s => dist(s.x, s.y, b.x, b.y) < s.r + b.r);
      else h = b.x + b.r > e.x && b.x - b.r < e.x + e.w && b.y + b.r > e.y && b.y - b.r < e.y + e.h;
      if (h) { b.hits.add(e); hurtEnemy(e, b.dmg, Math.sign(b.vx) * 120, !b.ally || b.meme); if (!b.pierce) b.life = 0; }
    }
    const ball = room.ball;
    if (ball && b.life > 0 && dist(b.x, b.y, ball.x, ball.y) < ball.rad + b.r) { ball.vx += b.vx * 0.35; ball.vy += b.vy * 0.25 - 60; ball.lastHit = 'naru'; b.life = 0; }
  }
  bullets = bullets.filter(b => b.life > 0);
  room.cages = room.cages.filter(c => c.hp > 0);

  // ennemis
  for (const e of room.enemies) {
    if (e.boss || (e.x > camX - 220 && e.x < camX + W + 220)) updateEnemy(e, dt);
    if (e.y > H + 60 && !e.dead) { e.dead = true; kills++; floatText(cx(e), H - 20, 'tombé !', '#aaa', 12); }
  }
  bossRef = room.enemies.find(e => e.boss && !e.dead) || null;
  room.enemies = room.enemies.filter(e => !e.dead);
  updateBall(dt);

  // tirs ennemis
  for (const b of ebullets) {
    if (b.wait > 0) { b.wait -= dt; continue; } // tir annoncé (chute depuis le plafond)
    b.life -= dt; b.rot += dt * 10; b.vy += (b.g || 0) * dt;
    const bs = D().bspd * depth('bspd'); b.x += b.vx * dt * bs; b.y += b.vy * dt * bs;
    if (b.kind === 'wave') { if (b.x < TILE || b.x > RW - TILE) b.life = 0; }
    else if (b.kind === 'cheese') {
      if (solid(Math.floor(b.x / TILE), Math.floor((b.y + b.r) / TILE)) && b.vy > 0) { b.y = Math.floor((b.y + b.r) / TILE) * TILE - b.r; b.vy = -Math.max(220, Math.abs(b.vy) * 0.6); }
      if (solid(Math.floor((b.x + Math.sign(b.vx) * b.r) / TILE), Math.floor(b.y / TILE))) b.life = 0;
    } else if (b.kind === 'popup' || b.kind === 'joke') {
      const a = Math.atan2(cy(P) - b.y, cx(P) - b.x); b.vx += Math.cos(a) * 140 * dt; b.vy += Math.sin(a) * 140 * dt;
      const sp = Math.hypot(b.vx, b.vy), mx = b.kind === 'joke' ? 105 : 130; if (sp > mx) { b.vx *= mx / sp; b.vy *= mx / sp; }
    }
    else if (b.kind !== 'bubble' && solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) b.life = 0;
    if (b.y < -50 || b.y > H + 50) b.life = 0;
    if (b.life > 0 && dist(b.x, b.y, cx(P), cy(P)) < b.r + 11) { damagePlayer(bossRef ? 2 : 1, b.x); b.life = 0; }
  }
  ebullets = ebullets.filter(b => b.life > 0);

  // dangers (faisceaux BAN)
  for (const hz of room.hazards) {
    if (hz.kind === 'chut') {
      hz.r += 260 * dt;
      if (!hz.hit && !P.antiChut && Math.abs(dist(hz.x, hz.y, cx(P), cy(P)) - hz.r) < 20) {
        hz.hit = true; P.silence = 2.2;
        floatText(cx(P), P.y - 30, 'Réduit au silence !', '#dfe6e9', 13);
        chat(pick(['CHUT au fond', 'la dame du CDI <3', 'il a plus le droit de tirer KEKW']));
      }
      if (hz.r >= hz.max) hz.dead = true;
      continue;
    }
    if (hz.warn > 0) hz.warn -= dt;
    else { hz.active -= dt; if (Math.abs(cy(P) - hz.y) < 22) damagePlayer(2); if (hz.active <= 0) hz.dead = true; if (!hz.shook) { hz.shook = 1; shake = 6; } }
  }
  room.hazards = room.hazards.filter(h => !h.dead);

  // familiers & potichats sauvés
  familiars.forEach((f, i) => {
    f.anim += dt; f.cd -= dt;
    let tx = P.x - P.facing * (30 + i * 26), ty = P.y + 8;
    if (f.type === 'kyubi') {
      const tgt = room.enemies.find(e => dist(cx(e), cy(e), f.x, f.y) < 160);
      if (tgt) { tx = cx(tgt) - 10; ty = cy(tgt) - 10; if (f.cd <= 0 && dist(cx(tgt), cy(tgt), f.x + 10, f.y + 10) < 40) { f.cd = 0.6; hurtEnemy(tgt, 2.5 + floorIdx, 0); floatText(f.x, f.y - 10, 'mimi-queue !', '#f7a541', 11); } }
    }
    f.x += (tx - f.x) * Math.min(1, 6 * dt); f.y += (ty - f.y) * Math.min(1, 6 * dt);
  });
  allies.forEach((a, i) => {
    a.cd -= dt;
    const ang = time * 1.6 + i * (Math.PI * 2 / allies.length);
    a.x = cx(P) + Math.cos(ang) * 46; a.y = cy(P) - 6 + Math.sin(ang) * 30;
    if (a.cd <= 0) {
      let best = null, bd = 320;
      for (const e of room.enemies) { const d = dist(cx(e), cy(e), a.x, a.y); if (d < bd) { bd = d; best = e; } }
      if (best) { a.cd = P.chesterSong ? 0.75 : 1.5; const ang2 = Math.atan2(cy(best) - a.y, cx(best) - a.x); bullets.push({ x: a.x, y: a.y, vx: Math.cos(ang2) * 420, vy: Math.sin(ang2) * 420, dmg: 1.2 + floorIdx * 0.5, r: 4, life: 1.2, rot: 0, hits: new Set(), ally: true, col: a.col, homing: !!P.chesterSong, note: !!P.chesterSong }); }
    }
  });

  // ramassables
  for (const p of room.pickups) {
    p.t += dt;
    const d = dist(p.x, p.y, cx(P), cy(P));
    if (p.kind === 'coin' && d < 90 && p.t > 0.3) { p.vx += (cx(P) - p.x) * 10 * dt; p.vy += (cy(P) - p.y) * 10 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    else { const b = { x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h, vx: p.vx * 0.98, vy: p.vy }; moveBody(b, dt, Math.min(F.grav, 1400), F.water ? 200 : 900); p.x = b.x + p.w / 2; p.y = b.y + p.h / 2; p.vx = b.onGround ? p.vx * 0.85 : b.vx; p.vy = b.vy; }
    if (d < 22 && p.t > 0.25) {
      if (p.kind === 'coin') { P.coins++; p.dead = true; floatText(p.x, p.y - 10, '+1 Narouuuz', '#ffd93d', 11); }
      else if (p.kind === 'heart' && P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 2); p.dead = true; floatText(p.x, p.y - 10, '+1 ♥', '#ff6b9a'); }
    }
  }
  room.pickups = room.pickups.filter(p => !p.dead && p.y < H + 40);
  if (room.blackout > 0) room.blackout -= dt;
  const camT = clamp(cx(P) - W * 0.42, 0, RW - W);
  camX += (camT - camX) * Math.min(1, 8 * dt);

  // interactions
  const interact = hit('KeyE');
  for (const pl of room.plants) {
    if (!pl.used && overlap(P, pl) && interact) {
      pl.used = true; P.hp = Math.min(P.maxHp, P.hp + 2); retard += 15; stats.plants++;
      floatText(cx(pl), pl.y - 20, 'Oh… une jolie plante. (+15 min)', '#7bed9f', 13);
      chat(pick(['il s\'arrête ENCORE pour une plante', 'Nindô n°6 respecté', 'sip', 'la plante > le boss']));
    }
  }
  for (const pd of room.pedestals) {
    const on = overlap(P, pd);
    if (pd.taken || !on) continue;
    // les armes s'échangent avec E (comme la plante) ; soins et compagnons gratuits restent automatiques
    if ((pd.price === 0 && !WEAPONS[pd.item]) || interact) {
      if (pd.price > P.coins) { if (interact) { floatText(cx(pd), pd.y - 30, 'Pas assez de Narouuuz', '#ff6b6b'); if (room.npc) zatoSay([pick(ZATO.broke)]); } continue; }
      if (pd.price > 0 && room.npc) zatoSay([pick(ZATO.buy)]);
      P.coins -= pd.price; pd.price = 0;
      takePedestal(pd);
    }
  }
  for (const c of room.cages) if (overlap(P, { x: c.x - 6, y: c.y - 6, w: c.w + 12, h: c.h + 12 })) { c.hp = 0; freeCage(c); }
  room.cages = room.cages.filter(c => c.hp > 0);
  if (room.npc) {
    const n = room.npc, near = dist(cx(P), cy(P), cx(n), cy(n));
    if (interact && near < 80) zatoNext();
    n.t -= dt;
    if (n.t <= 0) {
      if (n.queue.length) { n.cur = n.queue.shift(); n.t = clamp(n.cur.length * 0.065, 2.2, 4.5); }
      else n.cur = null;
    }
    if (!n.cur && !n.queue.length) { n.idleT -= dt; if (n.idleT <= 0 && near < 320) zatoNext(); }
  }
  updateWheel(dt, interact);

  // ouverture de la porte
  if (!room.open && room.enemies.length === 0 && room.cages.length && !room.hinted) {
    room.hinted = true;
    showBanner('Libère le potichat !', 'Passe devant sa cage — la porte reste fermée sans lui', '#ffd93d');
    chat(pick(['et le potichat là ??', 'LIBÈRE-LE', 'on laisse personne derrière']), 'Lolaptite');
  }
  if (!room.open && room.enemies.length === 0 && room.cages.length === 0) {
    room.open = true; room.cleared = true;
    if (P.chef && room.type === 'combat' && P.hp < P.maxHp) { P.hp += 1; floatText(cx(P), P.y - 30, '+½ ♥ (Chef à domicile)', '#e67e22', 13); }
    if (room.type !== 'boss') { chat(pick(CHAT_CLEAR)); floatText(cx(P), P.y - 40, 'Porte ouverte → (au bout de la salle)', '#7bed9f', 14); }
  }
  // sortie
  if (room.open && P.x + P.w > RW - TILE - 2 && P.y > (ROWS - 5) * TILE) nextRoom();

  // particules & textes
  for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; }
  particles = particles.filter(p => p.life > 0);
  for (const f of floats) { f.life -= dt; f.y -= 30 * dt; }
  floats = floats.filter(f => f.life > 0);
  if (banner) { banner.life -= dt; if (banner.life <= 0) banner = null; }
  shake = Math.max(0, shake - 40 * dt); fade = Math.max(0, fade - 3 * dt);

  // chat ambiant
  chatTimer -= dt;
  if (chatTimer <= 0) { chatTimer = rand(3, 7); chat(pick(CHAT_AMBIENT)); }
  chatLog.forEach(c => c.life -= dt);
}

function freeCage(c) {
  const pc = c.poti;
  rescued++;
  pc.apply(P); P.perks.push(pc);
  burst(c.x + 15, c.y + 15, pc.col, 24, 240);
  allies.push({ name: pc.name, col: pc.col, x: c.x, y: c.y, cd: 1 });
  showBanner(pc.name + ' rejoint l\'équipe !', 'Passif « ' + pc.perk + ' » : ' + pc.desc, pc.col, 5);
  chat(pick(['merci Naru <3', 'LIBRE !', 'câlin !!', 'je reste avec toi']), pc.name);
}

function takePedestal(pd) {
  const k = pd.item;
  if (k === 'gaspacho') { pd.taken = true; P.hp = P.maxHp; showBanner('Gaspacho d\'Acres', 'Soin complet. Mnom mnom mnom.', '#ff6b6b'); return; }
  if (COMPANIONS[k]) {
    pd.taken = true; P.companions.push(k); addFamiliar(k);
    showBanner('Compagnon : ' + COMPANIONS[k].name, COMPANIONS[k].desc, COMPANIONS[k].col, 4.5);
    chat(k === 'kyubi' ? 'KYUBIIII' : 'Biscuit <3'); return;
  }
  // arme : on échange avec l'arme actuelle, qui reste sur le piédestal
  const old = P.weapon; P.weapon = k; stats.items++;
  const wp = WEAPONS[k];
  showBanner('Nouvelle arme : ' + wp.name, wp.desc + '  (ton ' + WEAPONS[old].name + ' reste sur le piédestal)', wp.col, 4.5);
  burst(cx(P), cy(P), wp.col, 24, 260);
  chat(pick(CHAT_ITEM));
  pd.item = old;
}

// --- LA NAROUE : boosts de stats (ou malus) ---
const WHEEL = [
  { label: '+1 Attaque', col: '#ff7675', good: true, fx: () => { const o = P.dmg; P.dmg += 1; return `Dégâts : ${o.toFixed(1)} → ${P.dmg.toFixed(1)}`; } },
  { label: '+1 Cœur', col: '#ff8ad8', good: true, fx: () => { P.maxHp += 2; P.hp += 2; return `Vie max : ${P.maxHp / 2} cœurs`; } },
  { label: '+Vitesse', col: '#74b9ff', good: true, fx: () => { const o = P.speed; P.speed += 40; return `Vitesse : ${o} → ${P.speed}`; } },
  { label: '+Cadence', col: '#ffeaa7', good: true, fx: () => { P.rate *= 0.85; return `Cadence de tir : ${Math.round(100 / P.rate)} %`; } },
  { label: '200 pompes', col: '#636e72', good: false, fx: () => { P.freeze = 3; chat('ALLEZ LES POMPES', 'Lolaptite'); return 'Malus : Naru est immobilisé 3 secondes.'; } },
  { label: 'Soin complet', col: '#55efc4', good: true, fx: () => { P.hp = P.maxHp; chat('câlin collectif !!', 'Lolaptite'); return 'Câlin collectif : toute ta vie est restaurée.'; } },
  { label: 'Spoilers !', col: '#6c5ce7', good: false, fx: () => { room.open = false; for (let k = 0; k < 3; k++) spawnEnemy(room, 'spoileur'); chat('PAS DE SPOIL', 'Zato'); return 'Malus : 3 Spoileurs débarquent.'; } },
  { label: 'JACKPOT', col: '#fdcb6e', good: true, fx: () => { P.dmg += 0.5; P.maxHp += 2; P.hp = P.maxHp; P.speed += 20; P.skin = 'narudjette'; P.invulnTime = 1.5; chat('Dites-moi que vous avez des screenshots', 'VinsGecko'); return 'Narudjette ! +½ dégâts, +1 cœur, +vitesse, invincibilité prolongée.'; } },
];
function updateWheel(dt, interact) {
  const w = room.wheel; if (!w) return;
  if (!w.used && interact && dist(cx(P), cy(P), w.x, w.y + w.rad) < 170) {
    w.used = true; w.spd = rand(14, 20); chat('NAROUE ! NAROUE !', 'Valentin'); chat('la roue de l\'infortune', 'Julien');
  }
  if (w.spd > 0) {
    w.ang += w.spd * dt; w.spd -= 5 * dt;
    if (w.spd <= 0) {
      w.spd = 0;
      const seg = Math.PI * 2 / WHEEL.length;
      let a = ((-Math.PI / 2 - w.ang) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      let i = Math.floor(a / seg) % WHEEL.length, cheat = false;
      if (P.noMalus && !WHEEL[i].good) { cheat = true; while (!WHEEL[i].good) i = (i + 1) % WHEEL.length; w.ang -= seg; }
      w.result = WHEEL[i].label;
      const sub = WHEEL[i].fx();
      showBanner('La Naroue : ' + WHEEL[i].label, (cheat ? 'cocoline99 a triché : relance ! ' : '') + sub, WHEEL[i].col, 5);
      floatText(cx(P), P.y - 30, WHEEL[i].label, WHEEL[i].col, 18);
    }
  }
}

function nextRoom() {
  if (room.type === 'boss') {
    if (floorIdx === levels.length - 1) { state = 'win'; banner = null; chat('CÂLIN COLLECTIF', 'Lolaptite'); entry = { active: online === true, name: store.get('nns-pseudo') || '', err: null, sending: false, result: null }; if (online) fetchBoard(D().key); return; }
    floorIdx++; startFloor(); return;
  }
  roomIdx++; enterRoom();
}

// ============================================================
//  RENDU
// ============================================================
function drawCatHead(x, y, r, col, o = {}) {
  ctx.fillStyle = col;
  ctx.beginPath(); ctx.moveTo(x - r * 0.9, y - r * 0.2); ctx.lineTo(x - r * 0.75, y - r * 1.25); ctx.lineTo(x - r * 0.2, y - r * 0.8); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + r * 0.9, y - r * 0.2); ctx.lineTo(x + r * 0.75, y - r * 1.25); ctx.lineTo(x + r * 0.2, y - r * 0.8); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.arc(x, y + r * 0.25, r * 0.8, 0.1, Math.PI - 0.1); ctx.fill();
  // yeux
  const ey = y - r * 0.1, eo = r * 0.38;
  if (o.evil) {
    ctx.fillStyle = '#ff2e2e';
    ctx.beginPath(); ctx.moveTo(x - eo - 5, ey - 4); ctx.lineTo(x - eo + 5, ey - 1); ctx.lineTo(x - eo - 3, ey + 3); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + eo + 5, ey - 4); ctx.lineTo(x + eo - 5, ey - 1); ctx.lineTo(x + eo + 3, ey + 3); ctx.fill();
  } else if (o.sleep) {
    ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x - eo, ey, 3, 0, Math.PI); ctx.stroke(); ctx.beginPath(); ctx.arc(x + eo, ey, 3, 0, Math.PI); ctx.stroke();
  } else {
    ctx.fillStyle = '#1b1b1b';
    ctx.beginPath(); ctx.arc(x - eo, ey, r * 0.16, 0, 7); ctx.arc(x + eo, ey, r * 0.16, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(x - eo - 1, ey - 3, 2, 2); ctx.fillRect(x + eo - 1, ey - 3, 2, 2);
  }
  // bouche "ω"
  ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x - 3, y + r * 0.3, 3, 0, Math.PI); ctx.arc(x + 3, y + r * 0.3, 3, 0, Math.PI); ctx.stroke();
}

function drawNaru() {
  const p = P;
  if (p.inv > 0 && Math.floor(p.inv * 20) % 2 === 0) return;
  const x = cx(p), y = p.y + p.h;
  ctx.save(); ctx.translate(x, y); ctx.scale(p.facing, 1);
  const moving = p.onGround && Math.abs(p.vx) > 20;
  const bob = moving ? Math.abs(Math.sin(p.anim * 14)) * -2 : 0;
  const leg = moving ? Math.sin(p.anim * 14) * 5 : 0;
  const nd = p.skin === 'narudjette';
  // jambes
  ctx.fillStyle = '#2d3436';
  ctx.fillRect(-6 + leg * 0.5, -9, 5, 9); ctx.fillRect(2 - leg * 0.5, -9, 5, 9);
  // corps
  ctx.fillStyle = nd ? '#ff8ad8' : '#ff8c1a';
  if (nd) { ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(9, -8); ctx.lineTo(5, -21 + bob); ctx.lineTo(-5, -21 + bob); ctx.fill(); }
  else { ctx.fillRect(-8, -21 + bob, 16, 13); ctx.fillStyle = '#2b2b52'; ctx.fillRect(-8, -12 + bob, 16, 3); }
  // bras (naruto run en dash)
  ctx.strokeStyle = '#f2c9a0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  if (p.dashT > 0) { ctx.moveTo(-4, -18); ctx.lineTo(-17, -14); }
  else if (p.fireCd > p.fireDelay - 0.1) { ctx.moveTo(4, -17 + bob); ctx.lineTo(15, -17 + bob); }
  else { ctx.moveTo(6, -18 + bob); ctx.lineTo(9, -11 + bob); }
  ctx.stroke();
  // tête (grosse, façon Isaac)
  const hy = -33 + bob;
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(0, hy, 15, 0, Math.PI * 2); ctx.fill();
  // cheveux
  ctx.fillStyle = nd ? '#ffe066' : '#3b2a20';
  ctx.beginPath(); ctx.arc(0, hy - 3, 15, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  if (nd) { ctx.beginPath(); ctx.arc(-15, hy + 2, 6, 0, 7); ctx.arc(15, hy + 2, 6, 0, 7); ctx.fill(); }
  // bandeau ninja
  ctx.fillStyle = '#25408f'; ctx.fillRect(-15, hy - 9, 30, 6);
  ctx.fillStyle = '#cfd6dd'; ctx.fillRect(-6, hy - 10, 12, 8);
  ctx.fillStyle = '#25408f'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N', 0, hy - 3);
  // nœud du bandeau
  ctx.strokeStyle = '#25408f'; ctx.lineWidth = 3;
  const fl = Math.sin(time * 10) * 3;
  ctx.beginPath(); ctx.moveTo(-14, hy - 6); ctx.lineTo(-24, hy - 4 + fl); ctx.moveTo(-14, hy - 6); ctx.lineTo(-22, hy + 2 - fl); ctx.stroke();
  // lunettes de soleil
  ctx.fillStyle = '#111';
  ctx.fillRect(-11, hy - 1, 9, 6); ctx.fillRect(2, hy - 1, 9, 6); ctx.fillRect(-2, hy, 4, 2);
  ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(-9, hy, 3, 2); ctx.fillRect(4, hy, 3, 2);
  // sourire
  ctx.strokeStyle = '#6b3e26'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(2, hy + 8, 4, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.restore();
  if (p.silence > 0) { ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🤫', x + 16, p.y - 30); }
  // bulle de pompes
  if (p.freeze > 0) { ctx.fillStyle = '#fff'; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('Pompe n°' + Math.floor((3 - p.freeze) * 66), x, p.y - 26); }
}

function drawEnemy(e) {
  const x = cx(e), y = cy(e);
  ctx.save();
  if (e.flash > 0) ctx.filter = 'brightness(3)';
  switch (e.type) {
    case 'spoileur': {
      drawCatHead(x, y, 13, '#8e6fb5', { evil: true });
      // mégaphone
      ctx.fillStyle = '#e74c3c'; ctx.save(); ctx.translate(x + e.dir * 12, y + 4); ctx.scale(e.dir, 1);
      ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(12, -8); ctx.lineTo(12, 8); ctx.lineTo(0, 3); ctx.fill(); ctx.restore();
      break;
    }
    case 'rusheur': {
      drawCatHead(x, y, 13, e.st === 'tele' ? '#ff6b6b' : '#c0392b', { evil: true });
      ctx.fillStyle = '#fff'; ctx.fillRect(x - 13, y - 9, 26, 3);
      if (e.st === 'tele') { ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', x, e.y - 14); }
      break;
    }
    case 'chocolatine': {
      ctx.fillStyle = '#d4a056';
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.ellipse(x + i * 6, y + Math.abs(i) * 2, 7, 9 - Math.abs(i) * 1.5, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#5b3a1e'; ctx.fillRect(x - 10, y - 1, 20, 3);
      ctx.fillStyle = '#ff2e2e'; ctx.fillRect(x - 7, y - 6, 4, 3); ctx.fillRect(x + 3, y - 6, 4, 3);
      break;
    }
    case 'bot': {
      ctx.fillStyle = '#7f8c8d'; ctx.fillRect(e.x, e.y, e.w, e.h);
      ctx.fillStyle = '#2d3436'; ctx.fillRect(e.x + 3, e.y + 5, e.w - 6, 9);
      ctx.fillStyle = '#ff2e2e'; ctx.fillRect(e.x + 6, e.y + 8, 4, 3); ctx.fillRect(e.x + e.w - 10, e.y + 8, 4, 3);
      ctx.fillStyle = '#bdc3c7'; ctx.fillRect(x - 1, e.y - 8, 2, 8); ctx.fillStyle = '#ff2e2e'; ctx.beginPath(); ctx.arc(x, e.y - 9, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#ecf0f1'; ctx.font = 'bold 7px monospace'; ctx.textAlign = 'center'; ctx.fillText('BOT', x, e.y + e.h - 3);
      break;
    }
    case 'lag': {
      const g = Math.random() < 0.3 ? rand(-3, 3) : 0;
      ctx.fillStyle = '#00d2d3'; ctx.globalAlpha = 0.6; ctx.fillRect(e.x + g, e.y, e.w, e.h);
      ctx.fillStyle = '#ff2e88'; ctx.fillRect(e.x - g, e.y + 3, e.w, e.h - 6); ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(x, y, 7, time * 8, time * 8 + 4.5); ctx.stroke();
      if (e.st === 'aim') { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.strokeRect(e.x - 4, e.y - 4, e.w + 8, e.h + 8); }
      break;
    }
    case 'bisounou': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#ff8fb1'; ctx.beginPath(); ctx.ellipse(0, 0, 15, 10, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-22, -8 + Math.sin(time * 12) * 3); ctx.lineTo(-22, 8 + Math.sin(time * 12) * 3); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(6, -2, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(8, -2, 3, 0, 7); ctx.fill();
      ctx.strokeStyle = '#c0396b'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(11, 5, 3, 0, Math.PI); ctx.stroke();
      ctx.restore();
      break;
    }
    case 'juju': drawCar(e, '#4d96ff', 'JU'); break;
    case 'puce': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#5d4037'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 6, -0.2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#3e2723'; ctx.lineWidth = 1.5; for (const lx of [-4, 0, 4]) { ctx.beginPath(); ctx.moveTo(lx, 3); ctx.lineTo(lx - 3, 8); ctx.stroke(); }
      ctx.fillStyle = '#ff2e2e'; ctx.beginPath(); ctx.arc(5, -2, 1.8, 0, 7); ctx.fill();
      ctx.restore();
      break;
    }
    case 'pub': {
      const o = e.open > 0 ? 3 : 0;
      ctx.fillStyle = '#f5f6fa'; ctx.fillRect(e.x - o, e.y - o, e.w + o * 2, e.h + o * 2);
      ctx.fillStyle = '#e84393'; ctx.fillRect(e.x - o, e.y - o, e.w + o * 2, 7);
      ctx.fillStyle = '#d63031'; ctx.fillRect(e.x + e.w - 7 + o, e.y - o + 1, 5, 5);
      ctx.fillStyle = '#d63031'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(Math.sin(time * 8) > 0 ? 'PUB !' : '100 % ', x, e.y + 17);
      ctx.fillStyle = '#ffd93d'; ctx.fillText('★', x - 12, e.y + 23); ctx.fillText('★', x + 12, e.y + 23);
      break;
    }
    case 'meule': {
      ctx.save(); ctx.translate(x, y); ctx.rotate(e.rot || 0);
      if (e.st === 'tele') ctx.translate(rand(-1.5, 1.5), 0);
      ctx.fillStyle = '#ffd32a'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fill();
      ctx.strokeStyle = '#c69500'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 13.5, 0, 7); ctx.stroke();
      ctx.fillStyle = '#e1a100'; ctx.beginPath(); ctx.arc(-5, -4, 3, 0, 7); ctx.arc(5, 3, 2.5, 0, 7); ctx.arc(-2, 7, 2, 0, 7); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#ff2e2e'; ctx.fillRect(x - 6, y - 5, 4, 3); ctx.fillRect(x + 2, y - 5, 4, 3);
      if (e.st !== 'idle') { ctx.fillStyle = 'rgba(160,200,80,.6)'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; for (let k = 0; k < 3; k++) ctx.fillText('~', x - e.dir * (18 + k * 6), y - 8 + Math.sin(time * 9 + k) * 4); }
      break;
    }
    case 'arnaque': {
      drawCatHead(x, y + 2, 12, '#a4b0be', { evil: true });
      ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 11, y - 13, 22, 4); ctx.fillRect(x - 7, y - 21, 14, 9); // chapeau
      ctx.fillStyle = '#111'; ctx.fillRect(x - 10, y - 3, 9, 4); ctx.fillRect(x + 1, y - 3, 9, 4); // lunettes noires
      ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('€', x + e.dir * 15, y + 10);
      break;
    }
    case 'zato': {
      drawZato(x, e.y + e.h, 1.15, { angry: true, rage: e.raged });
      break;
    }
    case 'wasave': drawCar(e, '#a4b0be', 'BOT'); break;
    case 'cdi': {
      const by = e.y + e.h;
      ctx.fillStyle = '#6a8d73'; ctx.fillRect(x - 9, by - 14, 18, 14);
      ctx.fillStyle = '#f5d0b0'; ctx.beginPath(); ctx.arc(x, e.y + 9, 11, 0, 7); ctx.fill();
      ctx.fillStyle = '#b2bec3'; ctx.beginPath(); ctx.arc(x, e.y + 4, 11, Math.PI, 0); ctx.fill(); ctx.beginPath(); ctx.arc(x - e.dir * 9, e.y - 1, 6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x - 4, e.y + 9, 3.5, 0, 7); ctx.arc(x + 4, e.y + 9, 3.5, 0, 7); ctx.stroke();
      ctx.fillStyle = '#f5d0b0'; ctx.fillRect(x + e.dir * 2 - 1, e.y + 12, 3, 9); // doigt « chut »
      if (e.st === 'tele') { ctx.strokeStyle = 'rgba(223,230,233,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 22 + Math.sin(time * 30) * 3, 0, 7); ctx.stroke(); }
      break;
    }
    case 'perruche': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      if (e.st === 'tele') ctx.translate(rand(-2, 2), rand(-2, 2));
      ctx.fillStyle = '#55e07a'; ctx.beginPath(); ctx.ellipse(0, 2, 12, 9, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(7, -5, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.moveTo(13, -6); ctx.lineTo(19, -3); ctx.lineTo(13, -1); ctx.fill();
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(9, -7, 1.8, 0, 7); ctx.fill();
      ctx.fillStyle = '#2ecc71'; const fl = Math.sin(time * 25) * 7; ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(-10, -8 + fl); ctx.lineTo(4, -2); ctx.fill();
      ctx.fillStyle = '#4d96ff'; ctx.fillRect(-16, 2, 6, 3);
      ctx.restore();
      break;
    }
    case 'skyjo': {
      drawCatHead(x, y + 2, 12, '#48c9b0', { evil: true });
      ctx.fillStyle = '#27ae60'; ctx.fillRect(x - 13, y - 13, 26, 4); ctx.fillRect(x - 3 + e.dir * 6, y - 13, 10 * e.dir, 3);
      for (let k = -1; k <= 1; k++) { ctx.save(); ctx.translate(x + e.dir * 13, y + 6); ctx.rotate(k * 0.3); ctx.fillStyle = '#fff'; ctx.fillRect(-3, -10, 7, 11); ctx.strokeStyle = '#111'; ctx.lineWidth = 1; ctx.strokeRect(-3, -10, 7, 11); ctx.restore(); }
      break;
    }
    case 'meduse': {
      const glow = e.st === 'tele' ? 0.5 + 0.5 * Math.sin(time * 30) : e.st === 'zap' ? 1 : 0;
      if (e.st === 'zap') { ctx.fillStyle = 'rgba(255,234,0,.15)'; ctx.beginPath(); ctx.arc(x, y, 70, 0, 7); ctx.fill(); ctx.strokeStyle = '#ffea00'; ctx.lineWidth = 2; for (let k = 0; k < 5; k++) { const a = rand(0, 7); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 35 + rand(-8, 8), y + Math.sin(a) * 35); ctx.lineTo(x + Math.cos(a) * 68, y + Math.sin(a) * 68); ctx.stroke(); } }
      ctx.strokeStyle = glow ? '#ffea00' : '#e0aaff'; ctx.lineWidth = 2;
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + k * 5, y); ctx.quadraticCurveTo(x + k * 5 + Math.sin(time * 4 + k) * 6, y + 14, x + k * 5, y + 24); ctx.stroke(); }
      ctx.fillStyle = glow ? `rgba(255,234,120,${0.6 + glow * 0.4})` : 'rgba(224,170,255,.8)';
      ctx.beginPath(); ctx.arc(x, y, 14, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 14, y - 1, 28, 4);
      ctx.fillStyle = '#5a189a'; ctx.fillRect(x - 6, y - 6, 3, 3); ctx.fillRect(x + 3, y - 6, 3, 3);
      break;
    }
    case 'maj200': case 'patch': {
      const big = e.type === 'maj200';
      ctx.fillStyle = big ? '#57606f' : '#747d8c'; ctx.fillRect(e.x, e.y, e.w, e.h);
      ctx.fillStyle = '#2f3542'; ctx.fillRect(e.x + 3, e.y + 3, e.w - 6, big ? 12 : 7);
      ctx.fillStyle = '#ff4757'; ctx.fillRect(e.x + 7, e.y + 6, 4, 3); ctx.fillRect(e.x + e.w - 11, e.y + 6, 4, 3);
      ctx.fillStyle = '#fff'; ctx.font = `bold ${big ? 9 : 7}px sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(big ? '200 Go' : '50 Go', x, e.y + e.h - (big ? 9 : 3));
      if (big) { ctx.fillStyle = '#111'; ctx.fillRect(e.x + 3, e.y + e.h - 6, e.w - 6, 4); ctx.fillStyle = '#2ed573'; ctx.fillRect(e.x + 3, e.y + e.h - 6, (e.w - 6) * (e.prog || 0) / 100, 4); }
      break;
    }
    case 'spammeur': {
      drawCatHead(x, y, 13, '#e17055', { evil: true });
      ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y - 2, 15, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 17, y - 4, 6, 9); ctx.fillRect(x + 11, y - 4, 6, 9);
      if (e.burst > 0) { ctx.fillStyle = '#ff6bcb'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♪', x + Math.sin(time * 20) * 10, e.y - 6); }
      break;
    }
    case 'lolap': {
      const by = e.y + e.h;
      ctx.fillStyle = '#6c5ce7'; ctx.fillRect(x - 13, by - 26, 26, 22);
      ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 10, by - 6, 7, 6); ctx.fillRect(x + 3, by - 6, 7, 6);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('MODO', x, by - 12);
      const hy = e.y + 14;
      ctx.fillStyle = '#5b3a29'; ctx.beginPath(); ctx.arc(x, hy + 2, 21, Math.PI, 0); ctx.fillRect(x - 21, hy, 8, 26); ctx.fillRect(x + 13, hy, 8, 26); ctx.fill();
      ctx.fillStyle = '#f5cba7'; ctx.beginPath(); ctx.arc(x, hy + 4, 17, 0, 7); ctx.fill();
      ctx.fillStyle = '#5b3a29'; ctx.beginPath(); ctx.arc(x, hy - 2, 17, Math.PI * 1.1, Math.PI * 1.9); ctx.fill();
      ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x - 11, hy - 2); ctx.lineTo(x - 3, hy + 2); ctx.moveTo(x + 11, hy - 2); ctx.lineTo(x + 3, hy + 2); ctx.stroke();
      ctx.fillStyle = e.raged ? '#ff2e2e' : '#2d3436'; ctx.fillRect(x - 8, hy + 4, 4, 4); ctx.fillRect(x + 4, hy + 4, 4, 4);
      ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, hy + 16, 5, Math.PI + 0.3, -0.3); ctx.stroke();
      if (e.raged) { ctx.fillStyle = 'rgba(255,50,50,.25)'; ctx.beginPath(); ctx.arc(x, y, 40 + Math.sin(time * 10) * 4, 0, 7); ctx.fill(); }
      // marteau
      ctx.save(); ctx.translate(x + e.dir * 22, by - 20); ctx.rotate(Math.sin(time * 4) * 0.4 * e.dir);
      ctx.fillStyle = '#8d6e63'; ctx.fillRect(-2, -26, 4, 26); ctx.fillStyle = '#b2bec3'; ctx.fillRect(-10, -34, 20, 11);
      ctx.fillStyle = '#d63031'; ctx.font = 'bold 8px sans-serif'; ctx.fillText('BAN', 0, -25); ctx.restore();
      break;
    }
    case 'leviathan': {
      for (let i = e.segs.length - 1; i >= 0; i--) {
        const s = e.segs[i]; const r = 16 - i * 0.5;
        ctx.fillStyle = i % 2 ? '#3d6e70' : '#4f8a8b'; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7); ctx.fill();
        ctx.fillStyle = '#ff7675'; ctx.beginPath(); ctx.moveTo(s.x - 4, s.y - r); ctx.lineTo(s.x, s.y - r - 8); ctx.lineTo(s.x + 4, s.y - r); ctx.fill();
      }
      ctx.save(); ctx.translate(e.x, e.y); ctx.scale(e.dir, 1);
      ctx.fillStyle = e.st === 'tele' ? '#ff7675' : '#4f8a8b'; ctx.beginPath(); ctx.ellipse(0, 0, 28, 22, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffeaa7'; ctx.beginPath(); ctx.arc(10, -6, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#d63031'; ctx.beginPath(); ctx.arc(12, -6, 3.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.moveTo(14, 6); ctx.lineTo(30, 2); ctx.lineTo(30, 14); ctx.fill();
      ctx.fillStyle = '#fff'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(16 + k * 4, 5); ctx.lineTo(18 + k * 4, 9); ctx.lineTo(20 + k * 4, 5); ctx.fill(); }
      ctx.restore();
      break;
    }
    case 'julien': drawCar(e, '#ff8c1a', 'JULIEN'); break;
    case 'pooorc': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      if (e.st === 'tele') ctx.translate(rand(-2, 2), 0);
      ctx.fillStyle = '#f8a5c2'; ctx.beginPath(); ctx.ellipse(-6, 6, 32, 20, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e77f9f'; for (const lx of [-26, -12, 6, 18]) ctx.fillRect(lx, 20, 7, 6 + (e.st === 'charge' ? Math.sin(time * 30 + lx) * 3 : 0));
      ctx.strokeStyle = '#e77f9f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(-40, 0, 5, 0, 5); ctx.stroke();
      ctx.fillStyle = '#f8a5c2'; ctx.beginPath(); ctx.arc(22, -6, 17, 0, 7); ctx.fill();
      ctx.fillStyle = '#e77f9f'; ctx.beginPath(); ctx.moveTo(12, -20); ctx.lineTo(16, -32); ctx.lineTo(22, -21); ctx.fill(); ctx.beginPath(); ctx.moveTo(25, -21); ctx.lineTo(32, -31); ctx.lineTo(34, -17); ctx.fill();
      ctx.beginPath(); ctx.ellipse(36, -2, 7, 8, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#6d214f'; ctx.beginPath(); ctx.arc(34, -4, 1.8, 0, 7); ctx.arc(38, 0, 1.8, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(20, -13, 4, 4); ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(16, -18); ctx.lineTo(26, -15); ctx.stroke();
      ctx.restore();
      if (e.st === 'stun') { ctx.fillStyle = '#ffd93d'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; for (let k = 0; k < 3; k++) ctx.fillText('★', x + Math.cos(time * 6 + k * 2) * 20, e.y - 6 + Math.sin(time * 6 + k * 2) * 5); }
      break;
    }
    case 'panne': {
      ctx.fillStyle = '#2f3542'; ctx.fillRect(e.x, e.y + 10, e.w, e.h - 10);
      ctx.strokeStyle = '#57606f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(e.x + 10, e.y + 10); ctx.lineTo(e.x + 4, e.y - 14); ctx.moveTo(e.x + e.w - 10, e.y + 10); ctx.lineTo(e.x + e.w - 4, e.y - 14); ctx.stroke();
      for (let k = 0; k < 5; k++) { ctx.fillStyle = Math.sin(time * 9 + k * 1.7) > 0 ? '#ff4757' : '#ffa502'; ctx.fillRect(e.x + 8 + k * 9, e.y + e.h - 10, 5, 4); }
      ctx.strokeStyle = '#dfe4ea'; ctx.lineWidth = 2;
      for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.arc(x, e.y + 32, k * 6, Math.PI * 1.25, Math.PI * 1.75); ctx.stroke(); }
      ctx.strokeStyle = '#ff4757'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 8, e.y + 14); ctx.lineTo(x + 8, e.y + 28); ctx.moveTo(x + 8, e.y + 14); ctx.lineTo(x - 8, e.y + 28); ctx.stroke();
      break;
    }
    case 'windows': {
      ctx.fillStyle = '#2f3542'; ctx.fillRect(x - 8, e.y + e.h, 16, 10); ctx.fillRect(x - 24, e.y + e.h + 8, 48, 5);
      ctx.fillStyle = '#1e272e'; ctx.fillRect(e.x - 5, e.y - 5, e.w + 10, e.h + 10);
      ctx.fillStyle = '#0078d7'; ctx.fillRect(e.x, e.y, e.w, e.h);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 22px "Trebuchet MS"'; ctx.textAlign = 'left'; ctx.fillText(':(', e.x + 8, e.y + 26);
      ctx.font = '8px "Trebuchet MS"'; ctx.fillText('Mise à jour : ' + Math.floor(e.prog || 0) + ' %', e.x + 8, e.y + 42);
      ctx.fillText('Ne pas éteindre le live', e.x + 8, e.y + 53);
      ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(e.x + 8, e.y + 58, e.w - 16, 4); ctx.fillStyle = '#fff'; ctx.fillRect(e.x + 8, e.y + 58, (e.w - 16) * (e.prog || 0) / 100, 4);
      break;
    }
  }
  ctx.restore();
  // bulle de dialogue
  if (e.say && e.sayLife > 0) drawBubble(cx(e), e.y - (e.boss ? 18 : 12), e.say, e.boss ? '#ffd1d1' : '#fff');
  // barre de vie mini
  if (!e.boss && e.hp < e.maxHp) { ctx.fillStyle = '#000'; ctx.fillRect(e.x, e.y - 6, e.w, 3); ctx.fillStyle = '#ff4757'; ctx.fillRect(e.x, e.y - 6, e.w * e.hp / e.maxHp, 3); }
}

function drawCar(e, col, label) {
  const x = e.x, y = e.y;
  ctx.save(); ctx.translate(cx(e), cy(e)); ctx.scale(e.dir, 1); ctx.translate(-e.w / 2, -e.h / 2);
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, e.h - 8); ctx.lineTo(4, 8); ctx.lineTo(e.w * 0.45, 0); ctx.lineTo(e.w * 0.8, 4); ctx.lineTo(e.w, 14); ctx.lineTo(e.w, e.h - 8); ctx.fill();
  ctx.fillStyle = '#9bf6ff'; ctx.fillRect(e.w * 0.45, 5, e.w * 0.28, 9);
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(e.w * 0.22, e.h - 6, 8, 0, 7); ctx.arc(e.w * 0.8, e.h - 6, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#888'; ctx.beginPath(); ctx.arc(e.w * 0.22, e.h - 6, 3, 0, 7); ctx.arc(e.w * 0.8, e.h - 6, 3, 0, 7); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(label, cx(e), cy(e) + 5);
}

function drawSpeech(x, y, text, bg = '#fff', maxW = 250) {
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  const lines = wrapText(text, maxW), lh = 15;
  const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 14, h = lines.length * lh + 8;
  const bx = clamp(x - w / 2, camX + 4, camX + W - w - 4), top = y - 7 - h;
  ctx.fillStyle = bg; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(bx, top, w, h, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 5, y - 8); ctx.lineTo(x, y); ctx.lineTo(x + 5, y - 8); ctx.fill();
  ctx.fillStyle = '#111'; ctx.textAlign = 'left';
  lines.forEach((l, i) => ctx.fillText(l, bx + 7, top + 16 + i * lh));
}
function drawBubble(x, y, text, bg = '#fff') {
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  const w = ctx.measureText(text).width + 12;
  const bx = clamp(x - w / 2, camX + 4, camX + W - w - 4);
  ctx.fillStyle = bg; ctx.strokeStyle = '#111'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(bx, y - 24, w, 18, 6); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 4, y - 7); ctx.lineTo(x, y); ctx.lineTo(x + 4, y - 7); ctx.fill();
  ctx.fillStyle = '#111'; ctx.textAlign = 'left'; ctx.fillText(text, bx + 6, y - 11);
}

function drawTiles() {
  const F = LV();
  const x0 = Math.max(0, Math.floor(camX / TILE) - 1), x1 = Math.min(RC - 1, Math.ceil((camX + W) / TILE) + 1);
  for (let y = 0; y < ROWS; y++) for (let x = x0; x <= x1; x++) {
    const t = room.grid[y][x], px = x * TILE, py = y * TILE;
    if (t === 1) {
      ctx.fillStyle = F.tile; ctx.fillRect(px, py, TILE, TILE);
      if (y > 0 && room.grid[y - 1][x] !== 1) { ctx.fillStyle = F.top; ctx.fillRect(px, py, TILE, 6); }
      ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fillRect(px, py + TILE - 2, TILE, 2); ctx.fillRect(px + TILE - 2, py, 2, TILE);
    } else if (t === 2) {
      ctx.fillStyle = F.plat; ctx.fillRect(px, py, TILE, 9);
      ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(px, py + 7, TILE, 2);
    } else if (t === 3) {
      if (!room.open) {
        ctx.fillStyle = '#2d3436'; ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = '#d63031'; ctx.fillRect(px + 4, py, 4, TILE); ctx.fillRect(px + 14, py, 4, TILE); ctx.fillRect(px + 24, py, 4, TILE);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(px, py, TILE, TILE);
      }
    }
  }
  if (room.open) {
    ctx.fillStyle = `rgba(123,237,159,${0.5 + Math.sin(time * 6) * 0.4})`;
    ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('▶', RW - TILE / 2 - 30, (ROWS - 2.5) * TILE + 8);
  }
}

function drawRoomStuff() {
  // plantes
  for (const pl of room.plants) {
    const x = pl.x + 11, y = pl.y + pl.h;
    ctx.fillStyle = '#a0522d'; ctx.fillRect(x - 9, y - 10, 18, 10);
    ctx.fillStyle = pl.used ? '#6b8e23' : '#2ecc71';
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(x + (i - 2) * 5, y - 18 - Math.abs(i - 2) * -2, 4, 10, (i - 2) * 0.4, 0, 7); ctx.fill(); }
    if (!pl.used) { ctx.fillStyle = '#ff6b9a'; ctx.beginPath(); ctx.arc(x, y - 28, 4, 0, 7); ctx.fill(); }
    if (!pl.used && overlap(P, pl)) drawBubble(x, pl.y - 12, '[E] Admirer la plante', '#d4ffd9');
  }
  // cages
  for (const c of room.cages) {
    drawCatHead(c.x + 15, c.y + 17, 10, c.col);
    ctx.strokeStyle = '#95a5a6'; ctx.lineWidth = 2; ctx.strokeRect(c.x, c.y, c.w, c.h);
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(c.x + i * 6, c.y); ctx.lineTo(c.x + i * 6, c.y + c.h); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(c.name, c.x + 15, c.y - 4);
    if (c.x + 15 > camX && c.x + 15 < camX + W && (Math.sin(time * 3 + c.x) > 0.7 || (room.enemies.length === 0 && Math.sin(time * 6) > 0))) drawBubble(c.x + 15, c.y - 14, 'à l\'aide !');
  }
  // piédestaux
  for (const pd of room.pedestals) {
    ctx.fillStyle = '#636e72'; ctx.fillRect(pd.x - 4, pd.y + 22, pd.w + 8, 18); ctx.fillStyle = '#b2bec3'; ctx.fillRect(pd.x - 6, pd.y + 20, pd.w + 12, 5);
    if (pd.taken) continue;
    const by = pd.y + Math.sin(time * 3 + pd.bob) * 4;
    drawItemIcon(pd.item, pd.x + 15, by + 4);
    if (pd.price) {
      ctx.fillStyle = P.coins >= pd.price ? '#ffd93d' : '#ff7675'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
      if (pd.full) {
        ctx.fillText(pd.price + ' ¤', pd.x + 30, pd.y + 56);
        ctx.fillStyle = '#aaa'; ctx.fillText(pd.full, pd.x + 4, pd.y + 56); ctx.fillStyle = '#ff4757'; ctx.fillRect(pd.x - 6, pd.y + 51, 20, 2);
      } else ctx.fillText(pd.price + ' ¤', pd.x + 15, pd.y + 56);
    }
    if (overlap(P, pd)) {
      const inf = itemInfo(pd.item);
      drawBubble(pd.x + 15, pd.y - 16, (pd.price ? '[E] Acheter — ' : WEAPONS[pd.item] ? '[E] Prendre — ' : '') + inf.kind + ' : ' + inf.name, '#fff7d1');
    }
  }
  // PNJ Zato
  if (room.npc) {
    const n = room.npc, x = cx(n), by = n.y + n.h;
    drawZato(x, by, 1, { sad: zatoBeaten });
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(zatoBeaten ? 'Marchand Zato (−50 %)' : 'Marchand Zato', x, by - 56);
    // comptoir
    ctx.fillStyle = '#8d6e63'; ctx.fillRect(x - 60, by - 14, 120, 14);
    if (n.cur && n.cur.startsWith('N:')) drawSpeech(cx(P), P.y - 22, n.cur.slice(2), '#ffe3c2');
    else if (n.cur) drawSpeech(x, by - 64, n.cur, '#e0e7ff');
    if (!n.cur && dist(cx(P), cy(P), x, by - 25) < 80) drawBubble(x, by - 64, '[E] Raconte-m\'en une autre', '#e0e7ff');
  }
  // Naroue
  if (room.wheel) drawWheel(room.wheel);
  // ballon
  if (room.ball) {
    const b = room.ball;
    ctx.fillStyle = '#ecf0f1'; ctx.beginPath(); ctx.arc(b.x, b.y, b.rad, 0, 7); ctx.fill();
    ctx.strokeStyle = '#636e72'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#636e72'; for (let k = 0; k < 5; k++) { const a = k * 1.256 + b.x * 0.03; ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * 13, b.y + Math.sin(a) * 13, 5, 0, 7); ctx.fill(); }
    if (b.lastHit === 'naru') { ctx.strokeStyle = '#ff9f1c'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.rad + 4, 0, 7); ctx.stroke(); }
  }
  // pickups
  for (const p of room.pickups) {
    if (p.kind === 'coin') {
      ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 6 * Math.abs(Math.cos(time * 5 + p.x)) + 1, 6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e1a100'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N', p.x, p.y + 3);
    } else drawHeart(p.x - 7, p.y - 6, 14, 1);
  }
}

function drawZato(x, by, s, o = {}) {
  ctx.save(); ctx.translate(x, by); ctx.scale(s, s);
  if (o.rage) { ctx.fillStyle = 'rgba(255,217,61,.22)'; ctx.beginPath(); ctx.arc(0, -28, 36 + Math.sin(time * 10) * 4, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#2d6a4f'; ctx.fillRect(-12, -22, 24, 22);
  ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('¤', 0, -8);
  ctx.fillStyle = '#5865f2'; ctx.beginPath(); ctx.arc(0, -34, 16, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-6, -36, 3, 4, 0, 0, 7); ctx.ellipse(6, -36, 3, 4, 0, 0, 7); ctx.fill();
  if (o.angry) { ctx.strokeStyle = '#111'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-11, -44); ctx.lineTo(-3, -40); ctx.moveTo(11, -44); ctx.lineTo(3, -40); ctx.stroke(); }
  if (o.sad) { ctx.fillStyle = '#74b9ff'; ctx.beginPath(); ctx.ellipse(-7, -29 + (time * 20) % 8, 1.6, 2.6, 0, 0, 7); ctx.fill(); }
  ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5; ctx.beginPath();
  if (o.sad) ctx.arc(0, -22, 5, Math.PI + 0.4, -0.4); else ctx.arc(0, -30, 5, 0.3, Math.PI - 0.3);
  ctx.stroke();
  ctx.fillStyle = '#ffd93d'; ctx.fillRect(-20, -50, 40, 6);
  ctx.restore();
}

function itemInfo(k) {
  if (k === 'gaspacho') return { name: 'Gaspacho d\'Acres', icon: '🍅', col: '#ff6b6b', kind: 'Soin' };
  if (COMPANIONS[k]) return Object.assign({ kind: 'Compagnon' }, COMPANIONS[k]);
  return Object.assign({ kind: 'Arme' }, WEAPONS[k]);
}
function drawItemIcon(k, x, y) {
  const inf = itemInfo(k), col = inf.col;
  ctx.save();
  ctx.shadowColor = col; ctx.shadowBlur = 16;
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#111'; ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(inf.icon, x, y + 1);
  ctx.restore();
}

function drawWheel(w) {
  const seg = Math.PI * 2 / WHEEL.length;
  ctx.save(); ctx.translate(w.x, w.y);
  ctx.fillStyle = '#5d4037'; ctx.fillRect(-8, w.rad - 10, 16, (ROWS - 1) * TILE - w.y - w.rad + 10);
  for (let i = 0; i < WHEEL.length; i++) {
    ctx.fillStyle = WHEEL[i].col; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, w.rad, w.ang + i * seg, w.ang + (i + 1) * seg); ctx.fill();
    ctx.save(); ctx.rotate(w.ang + (i + 0.5) * seg); ctx.fillStyle = '#111'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'right'; ctx.fillText(WHEEL[i].label, w.rad - 8, 4); ctx.restore();
  }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, w.rad, 0, 7); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill();
  ctx.fillStyle = '#ff9f1c'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('NA', 0, 4);
  ctx.fillStyle = '#ff2e2e'; ctx.beginPath(); ctx.moveTo(-12, -w.rad - 16); ctx.lineTo(12, -w.rad - 16); ctx.lineTo(0, -w.rad + 6); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('LA NAROUE', w.x, 100);
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#ddd'; ctx.fillText('Roue des stats : Attaque · Vie · Vitesse · Cadence… ou un malus', w.x, 120);
  if (w.result && !w.spd) { ctx.font = 'bold 16px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.fillText('Résultat : ' + w.result, w.x, 395); }
  if (!w.used && dist(cx(P), cy(P), w.x, w.y + w.rad) < 170) drawBubble(cx(P), P.y - 20, '[E] Lancer la Naroue', '#fff7d1');
}

function drawHeart(x, y, s, fillFrac) {
  const draw = () => { ctx.beginPath(); ctx.moveTo(x + s / 2, y + s * 0.9); ctx.bezierCurveTo(x - s * 0.2, y + s * 0.4, x + s * 0.1, y - s * 0.2, x + s / 2, y + s * 0.25); ctx.bezierCurveTo(x + s * 0.9, y - s * 0.2, x + s * 1.2, y + s * 0.4, x + s / 2, y + s * 0.9); ctx.fill(); };
  ctx.fillStyle = '#3d1f2a'; draw();
  if (fillFrac > 0) { ctx.save(); ctx.beginPath(); ctx.rect(x - 2, y - 2, (s + 4) * fillFrac, s + 4); ctx.clip(); ctx.fillStyle = '#ff4766'; draw(); ctx.restore(); }
}

function drawShots() {
  for (const b of bullets) {
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
    if (b.meme) { ctx.rotate(-b.rot); ctx.font = 'bold 13px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(b.txt, 0, 0); ctx.fillStyle = '#00ff9c'; ctx.fillText(b.txt, 0, 0); }
    else if (b.ally && b.note) { ctx.rotate(-b.rot); ctx.fillStyle = b.col; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♪', 0, 0); }
    else if (b.ally) { ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); }
    else if (b.wp === 'chester') { ctx.rotate(-b.rot); ctx.fillStyle = '#c77dff'; ctx.font = `bold ${b.r * 3}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♪', 0, 0); }
    else if (b.wp === 'poulpe') { ctx.fillStyle = '#e1a95f'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.fillStyle = '#c0392b'; ctx.fillRect(-2, -2, 3, 3); ctx.fillRect(2, 1, 2, 2); }
    else if (b.wp === 'pcCarton') { ctx.rotate(b.rot * -0.7); ctx.fillStyle = '#c8a165'; ctx.fillRect(-b.r, -b.r * 0.8, b.r * 2, b.r * 1.6); ctx.strokeStyle = '#8d6e3c'; ctx.lineWidth = 2; ctx.strokeRect(-b.r, -b.r * 0.8, b.r * 2, b.r * 1.6); ctx.beginPath(); ctx.moveTo(-b.r, 0); ctx.lineTo(b.r, 0); ctx.stroke(); }
    else if (b.wp === 'fibre') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = '#00f5ff'; ctx.shadowColor = '#00f5ff'; ctx.shadowBlur = 10; ctx.fillRect(-14, -2, 28, 4); }
    else if (b.wp === 'claquette') { ctx.fillStyle = '#54a0ff'; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.3, b.r * 0.6, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-2, 0, b.r * 0.5, -1.2, 1.2); ctx.stroke(); }
    else if (b.wp === 'banHammer') { ctx.fillStyle = '#8d6e63'; ctx.fillRect(-2, -2, 4, 16); ctx.fillStyle = '#b2bec3'; ctx.fillRect(-10, -10, 20, 10); ctx.fillStyle = '#d63031'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BAN', 0, -3); }
    else if (b.wp === 'pokemon') { ctx.fillStyle = '#f9ca24'; ctx.fillRect(-5, -7, 10, 14); ctx.fillStyle = '#fff'; ctx.fillRect(-3, -5, 6, 5); ctx.fillStyle = `hsl(${time * 400 % 360},90%,60%)`; ctx.fillRect(-3, 2, 6, 3); }
    else {
      ctx.fillStyle = '#dfe6e9'; ctx.beginPath();
      for (let i = 0; i < 8; i++) { const r = i % 2 ? b.r * 0.4 : b.r * 1.3, a = i * Math.PI / 4; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.fill(); ctx.fillStyle = '#636e72'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.3, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  for (const b of ebullets) {
    if (b.wait > 0) { // annonce de chute
      if (Math.sin(time * 25) > 0) { ctx.fillStyle = 'rgba(255,217,61,.8)'; ctx.beginPath(); ctx.moveTo(b.x - 6, b.y - 4); ctx.lineTo(b.x + 6, b.y - 4); ctx.lineTo(b.x, b.y + 6); ctx.fill(); }
      continue;
    }
    ctx.save(); ctx.translate(b.x, b.y);
    if (b.kind === 'tag') {
      ctx.rotate(b.rot); ctx.fillStyle = '#fffbe6'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-22, -8); ctx.lineTo(16, -8); ctx.lineTo(24, 0); ctx.lineTo(16, 8); ctx.lineTo(-22, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d63031'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.txt, -2, 1);
    } else if (b.kind === 'joke') {
      ctx.font = 'bold 12px "Trebuchet MS"'; const w = ctx.measureText(b.txt).width + 14;
      ctx.fillStyle = '#e0e7ff'; ctx.strokeStyle = '#5865f2'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(-w / 2, -11, w, 22, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.txt, 0, 1);
    } else if (b.kind === 'coinrain' || b.kind === 'fakecoin') {
      const fake = b.kind === 'fakecoin';
      ctx.fillStyle = fake ? '#b8a04a' : '#ffd93d'; ctx.beginPath(); ctx.ellipse(0, 0, 7 * Math.abs(Math.cos(b.rot)) + 1, 7, 0, 0, 7); ctx.fill();
      ctx.fillStyle = fake ? '#6b5a1e' : '#e1a100'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(fake ? '?' : 'N', 0, 3);
    } else if (b.kind === 'text') {
      ctx.font = 'bold 13px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff4757'; ctx.strokeStyle = '#111'; ctx.lineWidth = 3; ctx.strokeText(b.txt, 0, 0); ctx.fillText(b.txt, 0, 0);
    } else if (b.kind === 'hammer') {
      ctx.rotate(b.rot); ctx.fillStyle = '#8d6e63'; ctx.fillRect(-2, -2, 4, 16); ctx.fillStyle = '#b2bec3'; ctx.fillRect(-9, -9, 18, 9);
    } else if (b.kind === 'wave') {
      ctx.fillStyle = 'rgba(162,155,254,.85)'; ctx.beginPath(); ctx.ellipse(0, 0, 14, 12, 0, Math.PI, 0); ctx.fill();
    } else if (b.kind === 'bubble') {
      ctx.strokeStyle = '#bff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(180,255,255,.25)'; ctx.fill();
    } else if (b.kind === 'card') {
      ctx.rotate(b.rot); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 1.5;
      ctx.fillRect(-7, -10, 14, 20); ctx.strokeRect(-7, -10, 14, 20);
      ctx.fillStyle = +b.txt < 0 ? '#3742fa' : +b.txt > 8 ? '#ff4757' : '#2ed573';
      ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(b.txt, 0, 1);
    } else if (b.kind === 'note') {
      ctx.fillStyle = '#ff6bcb'; ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♫', 0, 0);
    } else if (b.kind === 'cheese') {
      ctx.rotate(b.rot); ctx.fillStyle = '#ffd32a'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill();
      ctx.fillStyle = '#e1a100'; ctx.beginPath(); ctx.arc(-3, -3, 2.5, 0, 7); ctx.arc(4, 2, 2, 0, 7); ctx.arc(-1, 5, 1.6, 0, 7); ctx.fill();
    } else if (b.kind === 'debris') {
      ctx.rotate(b.rot); ctx.fillStyle = '#8d6e63'; ctx.fillRect(-b.r, -b.r * 0.8, b.r * 2, b.r * 1.6); ctx.fillStyle = '#6d4c41'; ctx.fillRect(-b.r, -2, b.r * 2, 3);
    } else if (b.kind === 'popup') {
      ctx.fillStyle = '#f5f6fa'; ctx.strokeStyle = '#0078d7'; ctx.lineWidth = 2; ctx.fillRect(-26, -14, 52, 28); ctx.strokeRect(-26, -14, 52, 28);
      ctx.fillStyle = '#0078d7'; ctx.fillRect(-26, -14, 52, 7); ctx.fillStyle = '#e84118'; ctx.fillRect(18, -13, 6, 5);
      ctx.fillStyle = '#111'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(b.txt, 0, 6);
    } else if (b.kind === 'lag') {
      ctx.fillStyle = Math.random() < .5 ? '#00d2d3' : '#ff2e88'; ctx.fillRect(-5, -5, 10, 10);
    } else { ctx.fillStyle = '#ff4757'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); }
    ctx.restore();
  }
}

function drawHazards() {
  for (const hz of room.hazards) {
    if (hz.kind === 'chut') {
      ctx.globalAlpha = 1 - hz.r / hz.max;
      ctx.strokeStyle = '#dfe6e9'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r, 0, 7); ctx.stroke();
      ctx.fillStyle = '#dfe6e9'; ctx.font = 'bold 14px "Trebuchet MS"'; ctx.textAlign = 'center';
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + hz.r * 0.01; ctx.fillText('CHUT', hz.x + Math.cos(a) * hz.r, hz.y + Math.sin(a) * hz.r); }
      ctx.globalAlpha = 1;
      continue;
    }
    const wc = hz.blue ? '0,120,215' : '255,60,60';
    if (hz.warn > 0) {
      ctx.fillStyle = `rgba(${wc},${0.15 + 0.15 * Math.sin(time * 30)})`; ctx.fillRect(TILE, hz.y - 20, W - 2 * TILE, 40);
      ctx.strokeStyle = `rgba(${wc},.7)`; ctx.setLineDash([10, 8]); ctx.strokeRect(TILE, hz.y - 20, W - 2 * TILE, 40); ctx.setLineDash([]);
    } else {
      ctx.fillStyle = hz.blue ? 'rgba(0,120,215,.95)' : 'rgba(255,255,255,.9)'; ctx.fillRect(TILE, hz.y - 18, W - 2 * TILE, 36);
      ctx.fillStyle = hz.blue ? '#fff' : '#ff2e2e'; ctx.font = 'bold 26px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(hz.blue ? ':(   É C R A N   B L E U' : 'B A N N E D', W / 2, hz.y + 9);
    }
  }
}

function drawFamiliars() {
  for (const f of familiars) drawCatHead(f.x + 10, f.y + 10, 9, f.type === 'kyubi' ? '#f7a541' : '#b08968', { sleep: f.type === 'biscuit' && Math.sin(f.anim) > 0.6 });
  for (const a of allies) { drawCatHead(a.x, a.y, 7, a.col); }
}

function drawHUD() {
  // cœurs
  for (let i = 0; i < P.maxHp / 2; i++) { const v = clamp((P.hp - i * 2) / 2, 0, 1); drawHeart(14 + i * 22, 12, 18, v); }
  ctx.textAlign = 'left'; ctx.font = 'bold 14px "Trebuchet MS"';
  ctx.fillStyle = '#ffd93d'; ctx.fillText('¤ ' + P.coins + ' Narouuuz', 14, 50);
  ctx.fillStyle = '#ffeaa7'; ctx.fillText('🐱 ' + rescued + (rescued > 1 ? ' potichats sauvés' : ' potichat sauvé'), 14, 68);
  // dashs
  for (let i = 0; i < P.maxDashes; i++) { ctx.fillStyle = i < P.dashes ? '#ff9f1c' : '#444'; ctx.fillRect(14 + i * 14, 76, 10, 5); }
  // retard
  ctx.textAlign = 'right'; ctx.font = 'bold 16px "Trebuchet MS"';
  ctx.fillStyle = retard > 120 ? '#ff6b6b' : '#fff';
  ctx.fillText('⏰ Retard : +' + fmtRetard(retard), W - 14, 26);
  ctx.font = '12px "Trebuchet MS"'; ctx.fillStyle = '#aaa'; ctx.fillText('🔴 LIVE · ' + (40 + rescued * 7 + floorIdx * 30) + ' potichats', W - 14, 44);
  // mini-carte
  const n = floorRooms.length, mw = n * 22;
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'bold 12px "Trebuchet MS"';
  ctx.fillText(LV().name + ' — ' + (floorIdx + 1) + '/' + levels.length, W / 2, 18);
  const ICONS = { combat: '⚔', treasure: '★', shop: '¤', naroue: '◎', boss: '☠' };
  for (let i = 0; i < n; i++) {
    const x = W / 2 - mw / 2 + i * 22;
    ctx.fillStyle = i === roomIdx ? '#ff9f1c' : i < roomIdx ? '#555' : '#222'; ctx.fillRect(x, 26, 18, 16);
    ctx.fillStyle = i <= roomIdx || floorRooms[i] === 'boss' ? '#fff' : '#666'; ctx.font = '11px sans-serif'; ctx.fillText(i <= roomIdx + 1 || floorRooms[i] === 'boss' ? ICONS[floorRooms[i]] : '?', x + 9, 38);
  }
  // barre boss
  if (bossRef) {
    const bw = 500;
    ctx.fillStyle = '#000'; ctx.fillRect(W / 2 - bw / 2 - 2, H - 26, bw + 4, 16);
    ctx.fillStyle = '#d63031'; ctx.fillRect(W / 2 - bw / 2, H - 24, bw * bossRef.hp / bossRef.maxHp, 12);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(EDEF[bossRef.type].title, W / 2, H - 14);
  }
  // chat Twitch
  const cw = 250, chH = 24 + chatLog.length * 17, chx = W - cw - 10, chy = 52;
  ctx.fillStyle = 'rgba(14,10,24,.55)'; ctx.fillRect(chx, chy, cw, chH);
  ctx.fillStyle = '#9146ff'; ctx.fillRect(chx, chy, cw, 16);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('CHAT DU STREAM', chx + 6, chy + 12);
  ctx.font = '11px "Trebuchet MS"';
  let ly = chy + 30;
  for (const c of chatLog) {
    ctx.globalAlpha = clamp(c.life / 3, 0.3, 1);
    ctx.fillStyle = c.col; const u = c.user + ': '; ctx.fillText(u, chx + 6, ly);
    ctx.fillStyle = '#eee'; ctx.fillText(c.text.slice(0, 34 - u.length), chx + 6 + ctx.measureText(u).width, ly);
    ly += 17;
  }
  ctx.globalAlpha = 1;
  // indicateurs hors écran (cage, sortie) + ennemis restants
  if (room.type === 'combat') {
    ctx.textAlign = 'left'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = '#ff9f9f';
    ctx.fillText(room.enemies.length ? `⚔ ${room.enemies.length} trolls restants` : '✔ Salle nettoyée', 14, 98);
    for (const c of room.cages) {
      const sx = c.x + 15 - camX;
      if (sx > W - 10 || sx < 10) { const right = sx > 0; const ax = right ? W - 44 : 14, ay = clamp(c.y + 15, 120, H - 110);
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(ax - 4, ay - 16, 34, 24); drawCatHead(ax + 13, ay - 2, 8, c.col);
        ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 14px sans-serif'; ctx.fillText(right ? '▶' : '◀', right ? ax + 22 : ax - 2, ay + 4); }
    }
    if (room.open && RW - camX > W + 10) { ctx.fillStyle = `rgba(123,237,159,${0.6 + 0.4 * Math.sin(time * 6)})`; ctx.font = 'bold 15px "Trebuchet MS"'; ctx.textAlign = 'right'; ctx.fillText('Sortie ▶▶', W - 14, H - 80); }
  }
  // build : arme, stats, passifs
  const wp = WEAPONS[P.weapon];
  const hy = 106;
  ctx.fillStyle = 'rgba(14,10,24,.55)'; ctx.fillRect(8, hy, 236, 40);
  drawItemIcon(P.weapon, 28, hy + 20);
  ctx.textAlign = 'left'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = wp.col; ctx.fillText(wp.name, 46, hy + 16);
  ctx.font = '11px "Trebuchet MS"'; ctx.fillStyle = '#ddd';
  ctx.fillText(`ATK ${playerDmg().toFixed(1)}  ·  VIT ${P.speed}  ·  CAD ${Math.round(100 / P.rate)}%`, 46, hy + 32);
  P.perks.forEach((pc, i) => { drawCatHead(18 + i * 18, hy + 56, 7, pc.col); });
  if (P.perks.length) { ctx.font = '10px "Trebuchet MS"'; ctx.fillStyle = '#aaa'; ctx.textAlign = 'left'; ctx.fillText('Passifs — P : détail', 14 + P.perks.length * 18, hy + 60); }
}

function wrapText(t, maxW) {
  const words = String(t).split(' '), out = []; let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (ctx.measureText(n).width > maxW && cur) { out.push(cur); cur = w; } else cur = n; }
  if (cur) out.push(cur); return out;
}
function drawBanner() {
  if (!banner) return;
  const a = clamp(banner.life, 0, 1);
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 140, W, 74);
  ctx.textAlign = 'center';
  ctx.font = 'bold 30px "Trebuchet MS"'; ctx.fillStyle = banner.col; ctx.strokeStyle = '#000'; ctx.lineWidth = 5;
  ctx.strokeText(banner.title, W / 2, 178); ctx.fillText(banner.title, W / 2, 178);
  ctx.font = 'italic 15px "Trebuchet MS"'; ctx.fillStyle = '#eee';
  const lines = wrapText(banner.sub, W - 80);
  if (lines.length > 1) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, 214, W, 20 * (lines.length - 1)); ctx.fillStyle = '#eee'; }
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 202 + i * 20));
  ctx.globalAlpha = 1;
}

function render() {
  ctx.save();
  if (shake > 0) ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
  if (state === 'title') { drawTitle(); ctx.restore(); return; }
  ctx.translate(-Math.round(camX), 0);
  ctx.drawImage(room.bg, 0, 0);
  if (LV().water) { ctx.fillStyle = 'rgba(190,255,255,.25)'; for (let i = 0; i < 12; i++) { const x = camX + (i * 83 + time * 20) % W, y = H - ((time * 40 + i * 57) % H); ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); } }
  drawTiles();
  drawRoomStuff();
  drawHazards();
  for (const e of room.enemies) drawEnemy(e);
  if (room.blackout > 0) {
    const g2 = ctx.createRadialGradient(cx(P), cy(P), 50, cx(P), cy(P), 150);
    g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,.95)');
    ctx.fillStyle = g2; ctx.fillRect(camX - 20, -20, W + 40, H + 40);
    ctx.fillStyle = '#ff4757'; ctx.font = 'bold 18px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('📶✖  CONNEXION PERDUE', camX + W / 2, 120);
  }
  drawFamiliars();
  drawNaru();
  drawShots();
  for (const p of particles) { ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.col; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
  ctx.globalAlpha = 1;
  for (const f of floats) { ctx.globalAlpha = clamp(f.life, 0, 1); ctx.font = `bold ${f.size}px "Trebuchet MS"`; ctx.textAlign = 'center'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y); }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawHUD();
  drawBanner();
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
  if (state === 'pause') drawBuild();
  if (state === 'dead') overlay('LE STREAM A COUPÉ', ['Batterie à 1%… puis 0%.', '', `Retard final : +${fmtRetard(retard)}  ·  ${rescued} potichats sauvés  ·  ${kills} trolls bannis`, `Étage atteint : ${LV().name}  ·  Mode ${D().name}`, '', 'Seules les parties terminées entrent au classement.', '', 'Entrée : retour au menu']);
  if (state === 'win') drawWin();
}

function drawBuild() {
  ctx.fillStyle = 'rgba(8,6,16,.9)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.font = 'bold 30px "Trebuchet MS"'; ctx.fillStyle = '#fff';
  ctx.fillText('PAUSE — « Be right back »', W / 2, 46);
  ctx.textAlign = 'left';
  const col = (x, y, title, colr) => { ctx.font = 'bold 16px "Trebuchet MS"'; ctx.fillStyle = colr; ctx.fillText(title, x, y); };
  // arme
  const wp = WEAPONS[P.weapon];
  col(40, 90, '🗡  ARME (trésor / boutique)', '#ffd93d');
  drawItemIcon(P.weapon, 58, 116);
  ctx.font = 'bold 14px "Trebuchet MS"'; ctx.fillStyle = wp.col; ctx.fillText(wp.name, 80, 112);
  ctx.font = '12px "Trebuchet MS"'; ctx.fillStyle = '#ccc'; ctx.fillText(wp.desc, 80, 128);
  // stats
  col(40, 170, '📊  STATS (la Naroue)', '#ff7675');
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#eee';
  [`Dégâts : ${playerDmg().toFixed(1)}`, `Vie max : ${P.maxHp / 2} cœurs`, `Vitesse : ${P.speed}`, `Cadence : ${Math.round(100 / P.rate)} %`, `Dashs : ${P.maxDashes}  ·  Sauts : ${P.maxJumps}`]
    .forEach((t, i) => ctx.fillText(t, 50, 194 + i * 19));
  // compagnons
  col(40, 310, '🐾  COMPAGNONS (boss)', '#f7a541');
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#eee';
  if (!P.companions.length) ctx.fillText('Aucun pour l\'instant. Bats un boss !', 50, 334);
  P.companions.forEach((k, i) => ctx.fillText(COMPANIONS[k].name + ' — ' + COMPANIONS[k].desc, 50, 334 + i * 19));
  // potichats
  col(420, 90, `🐱  POTICHATS SAUVÉS : ${P.perks.length} (passifs)`, '#55efc4');
  if (!P.perks.length) { ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#aaa'; ctx.fillText('Passe devant une cage pour libérer un potichat.', 430, 116); }
  P.perks.forEach((pc, i) => {
    const y = 116 + i * 30;
    drawCatHead(436, y - 4, 8, pc.col);
    ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = pc.col; ctx.fillText(pc.name + ' — ' + pc.perk, 452, y - 2);
    ctx.font = '11px "Trebuchet MS"'; ctx.fillStyle = '#ccc'; ctx.fillText(wrapText(pc.desc, 480)[0] + (wrapText(pc.desc, 480).length > 1 ? '…' : ''), 452, y + 12);
  });
  ctx.textAlign = 'center'; ctx.font = '14px "Trebuchet MS"'; ctx.fillStyle = '#aaa';
  ctx.fillText('P / Échap : reprendre le live', W / 2, H - 20);
  drawVolumeWidget(W / 2 - 125, H - 84);
}

function drawBoard(x, y, w, diff, n, highlight) {
  const b = boards[diff.key] || { status: 'loading', list: [] };
  const rows = Math.max(1, Math.min(n, b.list.length));
  ctx.fillStyle = 'rgba(10,6,20,.7)'; ctx.fillRect(x, y, w, 46 + rows * 18);
  ctx.textAlign = 'left'; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d';
  ctx.fillText('🏆 Meilleurs temps — ' + diff.name, x + 10, y + 20);
  ctx.font = '10px "Trebuchet MS"'; ctx.fillStyle = '#999'; ctx.fillText('(le moins de retard à l\'arrivée)', x + 10, y + 34);
  ctx.font = '12px "Trebuchet MS"';
  if (b.status === 'off') { ctx.fillStyle = '#aaa'; ctx.fillText('Classement indisponible (hors ligne)', x + 10, y + 54); return; }
  if (!b.list.length) { ctx.fillStyle = '#aaa'; ctx.fillText(b.status === 'loading' ? 'Chargement…' : 'Aucun temps. Sois le premier !', x + 10, y + 54); return; }
  b.list.slice(0, n).forEach((s, i) => {
    const yy = y + 54 + i * 18, me = highlight && s.id === highlight;
    if (me) { ctx.fillStyle = 'rgba(255,217,61,.25)'; ctx.fillRect(x + 4, yy - 13, w - 8, 17); }
    ctx.fillStyle = i === 0 ? '#ffd93d' : i < 3 ? '#dfe6e9' : '#bbb'; ctx.textAlign = 'left';
    ctx.fillText((i + 1) + '. ' + s.pseudo, x + 10, yy);
    ctx.textAlign = 'right'; ctx.fillText('+' + fmtRetard(s.retard) + '  🐱' + s.rescued, x + w - 10, yy);
  });
  ctx.textAlign = 'left';
}

function drawWin() {
  ctx.fillStyle = 'rgba(8,6,16,.94)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.font = 'bold 42px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d';
  ctx.fillText('BFO ATTEINTE !', W / 2, 70);
  ctx.font = '16px "Trebuchet MS"'; ctx.fillStyle = '#eee';
  ctx.fillText('Naru arrive enfin au refuge de la SPA. Les Potichats l\'attendaient : CÂLIN COLLECTIF !', W / 2, 104);
  ctx.font = 'bold 20px "Trebuchet MS"'; ctx.fillStyle = D().col;
  ctx.fillText(`Mode ${D().name}  ·  Retard : +${fmtRetard(retard)}  ·  ${Math.floor(runTime / 60)} min ${String(Math.floor(runTime % 60)).padStart(2, '0')} s de jeu`, W / 2, 138);
  ctx.font = '14px "Trebuchet MS"'; ctx.fillStyle = '#ccc';
  ctx.fillText(`${rescued} potichats sauvés · ${kills} trolls bannis · ${stats.plants} plantes admirées`, W / 2, 162);
  const lx = W / 2 - 320;
  if (entry && entry.active) {
    ctx.textAlign = 'left'; ctx.font = 'bold 16px "Trebuchet MS"'; ctx.fillStyle = '#fff';
    ctx.fillText('Entre ton pseudo pour le classement :', lx, 214);
    ctx.fillStyle = '#1e1a2e'; ctx.fillRect(lx, 226, 300, 40); ctx.strokeStyle = D().col; ctx.lineWidth = 2; ctx.strokeRect(lx, 226, 300, 40);
    ctx.font = 'bold 20px "Trebuchet MS"'; ctx.fillStyle = '#fff';
    ctx.fillText(entry.name + (Math.sin(time * 8) > 0 && !entry.sending ? '|' : ''), lx + 12, 254);
    ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#aaa';
    ctx.fillText(entry.sending ? 'Envoi…' : 'Entrée : envoyer    Échap : ne pas enregistrer', lx, 288);
    if (entry.err) { ctx.fillStyle = '#ff6b6b'; ctx.fillText(entry.err, lx, 308); }
  } else {
    ctx.textAlign = 'left'; ctx.font = 'bold 16px "Trebuchet MS"';
    if (entry && entry.result) { ctx.fillStyle = '#7bed9f'; ctx.fillText(`Enregistré ! Tu es ${entry.result.rank}${entry.result.rank === 1 ? 'er' : 'e'} sur ${entry.result.total}.`, lx, 214); }
    else if (online === false) { ctx.fillStyle = '#aaa'; ctx.fillText('Classement indisponible : le jeu tourne hors ligne.', lx, 214); }
    else { ctx.fillStyle = '#aaa'; ctx.fillText('Temps non enregistré.', lx, 214); }
    ctx.font = 'bold 18px "Trebuchet MS"'; ctx.fillStyle = `rgba(255,217,61,${0.6 + 0.4 * Math.sin(time * 4)})`;
    ctx.fillText('Entrée : retour au menu', lx, 250);
  }
  drawBoard(W / 2 + 40, 196, 290, D(), 10, entry && entry.result && entry.result.id);
}

function overlay(title, lines) {
  ctx.fillStyle = 'rgba(8,6,16,.82)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.font = 'bold 44px "Trebuchet MS"'; ctx.fillStyle = state === 'win' ? '#ffd93d' : state === 'dead' ? '#ff6b6b' : '#fff';
  ctx.fillText(title, W / 2, 180);
  ctx.font = '17px "Trebuchet MS"'; ctx.fillStyle = '#eee';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 230 + i * 26));
}

function drawTitle() {
  const gr = ctx.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1a1030'); gr.addColorStop(1, '#3d1f4a');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { ctx.fillStyle = `rgba(255,255,255,${0.2 + 0.2 * Math.sin(time * 2 + i)})`; ctx.fillRect((i * 137) % W, (i * 71) % 300, 2, 2); }
  ctx.textAlign = 'center';
  ctx.font = 'bold 58px "Trebuchet MS"'; ctx.lineWidth = 8; ctx.strokeStyle = '#000';
  const t = 'NARUDJO NINJA STORM';
  ctx.strokeText(t, W / 2, 110); ctx.fillStyle = '#ff9f1c'; ctx.fillText(t, W / 2, 110);
  ctx.font = 'italic 18px "Trebuchet MS"'; ctx.fillStyle = '#ffd1f0'; ctx.fillText('Les 7 Nindôs du retard — un roguelike de Potichats', W / 2, 142);
  // Naru géant
  const saveP = { ...P };
  P.x = W / 2 - 11; P.y = 230; P.facing = 1; P.anim = time; P.onGround = true; P.vx = 0; P.inv = 0; P.dashT = 0; P.freeze = 0;
  ctx.save(); ctx.translate(W / 2, 315); ctx.scale(2.4, 2.4); ctx.translate(-W / 2, -264); drawNaru(); ctx.restore();
  Object.assign(P, saveP);
  drawCatHead(W / 2 - 150, 290, 18, '#f7a541'); drawCatHead(W / 2 + 150, 290, 18, '#b08968', { sleep: true });
  ctx.font = '12px "Trebuchet MS"'; ctx.fillStyle = '#ccc'; ctx.fillText('Kyubi', W / 2 - 150, 324); ctx.fillText('Biscuit', W / 2 + 150, 324);
  // choix de la difficulté
  ctx.font = 'bold 15px "Trebuchet MS"';
  const pills = DIFFS.map(d => ctx.measureText(d.name).width + 28), tot = pills.reduce((a, b) => a + b, 0) + 16 * (DIFFS.length - 1);
  let px0 = W / 2 - tot / 2;
  DIFFS.forEach((d, i) => {
    const sel = i === diffIdx;
    ctx.fillStyle = sel ? d.col : 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.roundRect(px0, 340, pills[i], 26, 13); ctx.fill();
    ctx.fillStyle = sel ? '#111' : '#bbb'; ctx.textAlign = 'center'; ctx.fillText(d.name, px0 + pills[i] / 2, 358);
    px0 += pills[i] + 16;
  });
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = D().col; ctx.fillText('◀ ▶  ' + D().desc, W / 2, 386);
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#ddd';
  const L = ['Q/A · D : se déplacer    Z/W/Espace : sauter    S : descendre d\'une plateforme    Shift : dash',
    'Flèches : tirer    E : interagir (plante, arme, Naroue, boutique)    P : pause + récap du build    M / + / − : musique',
    'Libère les potichats, bannis les trolls, et arrive à la BFO avec le moins de retard possible.'];
  L.forEach((l, i) => ctx.fillText(l, W / 2, 418 + i * 20));
  ctx.font = 'bold 22px "Trebuchet MS"'; ctx.fillStyle = `rgba(255,217,61,${0.6 + 0.4 * Math.sin(time * 4)})`;
  ctx.fillText('Appuie sur Entrée pour lancer le live', W / 2, 505);
  drawBoard(W - 262, 160, 250, D(), 5);
  drawVolumeWidget(14, 14);
}

// ---------- boucle ----------
P = newPlayer(); time = 0;
fetchBoard(D().key); // classement de l'écran d'accueil, chargé une fois (puis à chaque changement de difficulté / retour au menu)
let last = performance.now(), acc = 0;
const STEP = 1 / 60;
function loop(now) {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  while (acc >= STEP) {
    if (state === 'title' && (hit('ArrowLeft') || hit('ArrowRight'))) {
      diffIdx = (diffIdx + (hit('ArrowRight') ? 1 : DIFFS.length - 1)) % DIFFS.length; store.set('nns-diff', diffIdx);
      if (!boards[D().key] || boards[D().key].status !== 'loading') fetchBoard(D().key);
    }
    if (state === 'title' && hit('Enter', 'Space')) startGame();
    else if ((state === 'dead' || (state === 'win' && !(entry && entry.active))) && hit('Enter')) { state = 'title'; fetchBoard(D().key); }
    else if (state === 'play' && hit('KeyP', 'Escape')) state = 'pause';
    else if (state === 'pause' && hit('KeyP', 'Escape')) state = 'play';
    if (volMenu() && hit('ArrowUp')) Music.changeVolume(1);
    if (volMenu() && hit('ArrowDown')) Music.changeVolume(-1);
    if (state === 'title') time += STEP; else update(STEP);
    if (volFlash > 0) volFlash -= STEP;
    for (const k in pressed) delete pressed[k];
    acc -= STEP;
  }
  render();
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); drawVolume(); ctx.restore();
  updateMusic();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
