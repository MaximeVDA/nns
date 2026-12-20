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
// tirage « paquet de cartes » : toute la liste passe avant qu'une réplique revienne (et jamais deux fois de suite)
const decks = new WeakMap();
const deal = a => {
  let d = decks.get(a);
  if (!d || !d.pool.length) { const pool = shuffle(a.slice()); if (d && pool.length > 1 && pool[pool.length - 1] === d.last) [pool[0], pool[pool.length - 1]] = [pool[pool.length - 1], pool[0]]; d = { pool, last: d && d.last }; decks.set(a, d); }
  return (d.last = d.pool.pop());
};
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

// ---------- manette Xbox / PlayStation ----------
// Le navigateur présente les deux avec la même disposition « standard ». La manette « appuie » sur les touches
// du clavier correspondantes : toute la logique du jeu reste la même, et clavier + manette marchent ensemble.
let padAim = null, padMove = null; // padMove : stick gauche (vecteur brut) pour orienter le dash // direction exacte du stick droit (vecteur unitaire) ou null
let inputMode = 'kb', padKind = 'xbox', padIdx = -1, padHeld = new Set(), padPrev = [], padDirPrev = {};
const padKindOf = id => (/xbox|xinput|045e/i.test(id) ? 'xbox' : /054c|playstation|dualsense|dualshock|wireless controller/i.test(id) ? 'ps' : 'xbox');
addEventListener('keydown', () => { inputMode = 'kb'; });
addEventListener('gamepadconnected', e => { padIdx = e.gamepad.index; padKind = padKindOf(e.gamepad.id); });
const PAD_LABEL = {
  kb:   { bomb: 'Clic droit / G', act: 'E', sell: 'R', ok: 'Entrée', pause: 'P / Échap', back: 'Échap', move: 'Q/A · D', jump: 'Z/W/Espace', shoot: 'Flèches', dash: 'Shift', down: 'S', music: 'M' },
  xbox: { bomb: 'X', act: 'B', sell: 'Y', ok: 'A', pause: 'Start', back: 'B', move: 'Stick gauche', jump: 'A', shoot: 'Stick droit', dash: 'RB', down: '↓', music: 'Back' },
  ps:   { bomb: '□', act: '○', sell: '△', ok: '✕', pause: 'Options', back: '○', move: 'Stick gauche', jump: '✕', shoot: 'Stick droit', dash: 'R1', down: '↓', music: 'Share' },
};
const K = a => PAD_LABEL[inputMode][a];
// souris : clic gauche maintenu = tir vers le curseur
const mouse = { x: 0, y: 0, down: false };
const toCanvas = e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) * W / r.width; mouse.y = (e.clientY - r.top) * H / r.height; };
cv.addEventListener('pointermove', e => { toCanvas(e); });
let bibiteReq = false; // clic droit : lancer une Bibiffle de Bibite
cv.addEventListener('pointerdown', e => { toCanvas(e); if (e.button === 0 && state === 'play') { mouse.down = true; inputMode = 'kb'; } if (e.button === 2 && state === 'play') { bibiteReq = true; inputMode = 'kb'; } });
addEventListener('pointerup', e => { if (e.button === 0) mouse.down = false; });
addEventListener('blur', () => { mouse.down = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
function activePad() {
  const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(g => g && g.connected) : [];
  const g = pads.find(x => x.index === padIdx) || pads[0] || null;
  if (g && g.index !== padIdx) { padIdx = g.index; padKind = padKindOf(g.id); }
  return g;
}
function rumble(ms, strong, weak = strong) { // vibrations (Chrome / Edge)
  if (inputMode === 'kb') return;
  const g = activePad(), v = g && g.vibrationActuator;
  if (v && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak }).catch(() => {});
}
const PAD_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';
function padEntry(edge, dir) { // saisie du pseudo du classement à la manette
  if (entry.sending) return;
  const n = entry.name;
  if (dir('U') || dir('D')) {
    const base = n.length ? n : 'A', last = base.slice(-1).toUpperCase(), i = PAD_CHARS.indexOf(last);
    entry.name = base.slice(0, -1) + PAD_CHARS[((i < 0 ? 0 : i) + (dir('U') ? 1 : PAD_CHARS.length - 1)) % PAD_CHARS.length];
  }
  if (dir('R') && n.length < 16) entry.name += 'A';
  if (dir('L')) entry.name = n.slice(0, -1);
  if (edge(0) || edge(9)) submitScore();
  if (edge(1)) entry.active = false;
}
function pollGamepad() {
  const g = activePad();
  if (!g) { for (const c of padHeld) keys[c] = false; padHeld.clear(); padAim = null; padMove = null; return; }
  const b = i => !!(g.buttons[i] && g.buttons[i].pressed), ax = i => g.axes[i] || 0, edge = i => b(i) && !padPrev[i];
  const lx = ax(0), ly = ax(1), rx = ax(2), ry = ax(3);
  const dirs = { L: b(14) || lx < -0.45, R: b(15) || lx > 0.45, U: b(12) || ly < -0.6, D: b(13) || ly > 0.6 };
  const dir = k => dirs[k] && !padDirPrev[k];
  const now = new Set();
  if (state === 'win' && entry && entry.active) padEntry(edge, dir);
  else if (state !== 'play') { // menus : croix / stick = flèches, A = valider
    if (dirs.L) now.add('ArrowLeft'); if (dirs.R) now.add('ArrowRight'); if (dirs.U) now.add('ArrowUp'); if (dirs.D) now.add('ArrowDown');
    if (b(0)) now.add('Enter'); if (b(9)) now.add(state === 'pause' ? 'KeyP' : 'Enter'); if (b(4)) now.add('PageUp'); if (b(5)) now.add('PageDown'); if (b(1) && state === 'pause') now.add('Escape');
  } else {
    if (dirs.L) now.add('KeyA'); if (dirs.R) now.add('KeyD'); if (dirs.D) now.add('KeyS');
    if (b(0)) now.add('Space');                                    // A / ✕ : sauter
    if (b(4) || b(5) || b(6) || b(7)) now.add('ShiftLeft');        // gâchettes : dash
    if (b(1)) now.add('KeyE');                                     // B / ○ : interagir
    if (b(3)) now.add('KeyR');                                     // Y / △ : revendre (maintenu)
    if (b(2)) now.add('KeyG');                                     // X / □ : lancer une Bibiffle de Bibite
    if (b(9)) now.add('KeyP');                                     // Start / Options : pause
  }
  if (edge(8)) { Music.toggleMute(); volFlash = 1.6; }            // Back / Share : musique
  padMove = Math.hypot(lx, ly) > 0.4 ? { x: lx, y: ly } : null;
  const rm = Math.hypot(rx, ry); // stick droit : on tire exactement dans sa direction (zone morte au centre)
  padAim = state === 'play' && rm > 0.4 ? { x: rx / rm, y: ry / rm } : null;
  if (now.size || g.buttons.some(x => x.pressed) || rm > 0.5) inputMode = padKind;
  for (const c of now) { if (!padHeld.has(c)) pressed[c] = true; keys[c] = true; }
  for (const c of padHeld) if (!now.has(c)) keys[c] = false;
  padHeld = now; padPrev = g.buttons.map(x => x.pressed); padDirPrev = dirs;
}

// ---------- données ----------
// --- NIVEAUX : un par boss. Chaque partie en tire 3 au hasard ; la difficulté monte avec l'étage, pas avec le niveau ---
const LEVELS = [
  { key: 'narubar', name: 'Le Narubar', bg: ['#2b1830', '#46263f'], tile: '#5a3a2e', top: '#8a5a3c', plat: '#c98a4b', grav: 1800, music: 'floor0',
    enemies: ['spoileur', 'spoileur', 'chocolatine', 'cdi', 'perruche', 'banni'], combo: ['cdi', 'perruche'], boss: 'lolap' },
  { key: 'abysses', name: 'Les abysses de Subnauticaca', bg: ['#05213a', '#0b4466'], tile: '#16485a', top: '#2a7a85', plat: '#3fb3a6', grav: 700, water: true, music: 'floor1',
    enemies: ['bisounou', 'bisounou', 'meduse', 'crabe', 'anguille', 'mine'], combo: ['anguille', 'mine'], boss: 'leviathan' },
  { key: 'arene', name: 'Arène de la Croquette League', bg: ['#0d2a18', '#1c4a2a'], tile: '#34344a', top: '#55557a', plat: '#ff8c1a', grav: 1800, music: 'floor2',
    enemies: ['rusheur', 'rusheur', 'spammeur', 'wasave', 'ballonfou', 'supporter'], combo: ['supporter', 'rusheur'], boss: 'julien' },
  { key: 'station', name: 'La Station Sébastopoubelle', bg: ['#08120e', '#18291f'], tile: '#353f3a', top: '#56645b', plat: '#8fbf8f', grav: 1800, music: 'station',
    enemies: ['joe', 'joe', 'calinvisage', 'paniqueur', 'queue', 'camera'], combo: ['camera', 'joe'], boss: 'xeno' },
  { key: 'outer', name: 'Âtrebois : la boucle des 22 minutes', bg: ['#0b0a2a', '#2b1e5a'], tile: '#4a3b2a', top: '#6b8f3a', plat: '#e0a050', grav: 1250, music: 'outer',
    enemies: ['baudroie', 'navette', 'navette', 'rotisseur', 'matiere', 'lune'], combo: ['baudroie', 'navette'], boss: 'soleil' },
  { key: 'supermarche', name: 'Le Supermarché de Zato', bg: ['#22323b', '#46606b'], tile: '#7d838a', top: '#c9ced4', plat: '#ff7b54', grav: 1800, music: 'supermarche',
    enemies: ['caddie', 'caisse', 'arnaque', 'yaourt', 'voleur', 'meule'], combo: ['caddie', 'caisse'], boss: 'zato' },
  { key: 'clair', name: 'Lumière : l\'Expédition 33 (et demie)', bg: ['#1d1430', '#5a3a5e'], tile: '#3d3046', top: '#c9a96e', plat: '#e8d5a8', grav: 1800, music: 'clair',
    enemies: ['nevron', 'nevron', 'mime', 'pinceau', 'banane', 'rire'], combo: ['mime', 'pinceau'], boss: 'peintresse' },
  { key: 'horde', name: 'Jour 7 : la Horde', bg: ['#1a0b0b', '#4a1c1c'], tile: '#3b3328', top: '#5a4a32', plat: '#8a7a5a', grav: 1800, music: 'horde',
    enemies: ['zombie', 'zombie', 'chienz', 'vautour', 'wiwi', 'flicz'], combo: ['wiwi', 'zombie'], boss: 'demolisseur' },
  { key: 'stardoux', name: 'La Vallée de Stardoux', bg: ['#2d2a4a', '#8a5a6a'], tile: '#6b4a2b', top: '#6ab04c', plat: '#d4a017', grav: 1800, music: 'ferme',
    enemies: ['cochonnet', 'slime', 'slime', 'poule', 'mouche', 'epouvantail'], combo: ['epouvantail', 'poule'], boss: 'pooorc' },
  { key: 'zims', name: 'Les Zims 4 : la maison témoin', bg: ['#173528', '#3f6e55'], tile: '#7a5c3e', top: '#a0d468', plat: '#f6bb42', grav: 1800, music: 'zims',
    enemies: ['sim', 'sim', 'incendie', 'aspirateur', 'facture', 'fantomesim'], combo: ['incendie', 'sim'], boss: 'faucheuse' },
  { key: 'tombeau', name: 'Le Tombeau de Tomb Raideur', bg: ['#22170b', '#5e4420'], tile: '#8a6d3b', top: '#b8935a', plat: '#d9b779', grav: 1800, music: 'tombeau',
    enemies: ['momie', 'momie', 'chauvesouris', 'rocher', 'flechettes', 'scarabee'], combo: ['flechettes', 'momie'], boss: 'pharaon' },
  { key: 'ark', name: 'ARK : Survie Approximative', bg: ['#10321f', '#2f6b4a'], tile: '#4b3a2a', top: '#3fa34d', plat: '#a0784a', grav: 1800, music: 'ark',
    enemies: ['raptor', 'dodo', 'dodo', 'ptero', 'dilo', 'compy'], combo: ['dilo', 'raptor'], boss: 'rex' },
];
const RUN_FLOORS = 3;
const LV = () => levels[floorIdx];
// la difficulté grimpe d'un étage à l'autre (on accumule du stuff) : vie (TROLL_HP, ci-dessous), nervosité et vitesse des tirs ;
// le nombre de trolls, lui, ne change pas. BOSS_HP : vie des boss par étage (voir aussi BOSS_CAL). Arriver faible au boss coûte cher.
// Les boss et mini-boss ont leur propre nervosité et vitesse de tir (bossAggr, bossBspd) et leur propre vie (BOSS_HP, MINI_HP).
// 11/12/2026 : en Normal, les boss (sauf Monsieur Pooorc, déjà bien dosé) enchaînaient trop vite : leur rythme ×0,85 (1,05 → ~0,89).
const BOSS_CALM = [0.85, 0.85, 0.85]; // 12/12/2026 : le même dans tous les modes (seul le temps de réaction change, voir DIFFS)
// Naru, talent « Maître d'armes » (11/12/2026) : Dans la zone (boss 1) et Coup de maître (boss 2)
const ZONE_HITS = 10, ZONE_MAX = 2, ZONE_K = 0.12, MASTER_CD = 3;
function policeHeli() { // Uzi rose : 5 étoiles, la police arrive… et mitraille les trolls (pas Naru)
  P.heli = { t: WEAPONS.batte.heliT || 4, x: camX + (cx(P) - camX < W / 2 ? W - 270 : 70), cd: 0.6, trc: [] };
  showBanner('🚁 5 ÉTOILES', 'La police arrive… et elle tire sur les trolls', '#ff6b9a', 2, false, true);
  chat(pick(['5 ÉTOILES', 'la police arrive', 'wanted level max', 'l\'hélico KEKW']));
}
function heliTick(dt) {
  const h = P.heli; if (!h) return;
  h.t -= dt; h.cd -= dt; for (const z of h.trc) z.life -= dt; h.trc = h.trc.filter(z => z.life > 0);
  const vis = room.enemies.filter(e => !e.dead && !e.intangible && !EDEF[e.type].target && cx(e) > camX && cx(e) < camX + W);
  const tg = vis.sort((a, b) => Math.abs(cx(a) - h.x) - Math.abs(cx(b) - h.x))[0];
  h.x = clamp(h.x + clamp((tg ? cx(tg) : cx(P)) - h.x, -1, 1) * 260 * dt, camX + 70, camX + W - 270); // jamais sous le chat du stream (à droite) : il tire en biais
  if (tg && h.cd <= 0 && h.t > 0) {
    h.cd = 0.12; const d = playerDmg() * WEAPONS.batte.dmg * RAR(P.rarity).dmg * 0.6;
    hurtEnemy(tg, d, 0, true, true); h.trc.push({ x1: h.x, y1: 182, x2: cx(tg) + rand(-6, 6), y2: cy(tg) + rand(-6, 6), life: 0.08 });
  }
  if (h.t <= -1) P.heli = null; // la dernière seconde : il repart
}
function drawHeli() {
  const h = P && P.heli; if (!h) return;
  const y = 172 - Math.max(0, -h.t) * 200, x = h.x; // sous la barre du haut et le chat du stream
  for (const z of h.trc) { ctx.strokeStyle = 'rgba(255,217,61,.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(z.x1, z.y1); ctx.lineTo(z.x2, z.y2); ctx.stroke(); }
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.ellipse(0, 0, 24, 11, 0, 0, 7); ctx.fill(); ctx.fillRect(16, -3, 30, 5); ctx.fillRect(42, -9, 4, 12); // carlingue et queue
  ctx.fillStyle = '#74b9ff'; ctx.beginPath(); ctx.ellipse(-10, -2, 9, 6, 0, 0, 7); ctx.fill(); // cockpit
  ctx.fillStyle = (time * 8 | 0) % 2 ? '#ff4757' : '#3742fa'; ctx.fillRect(-4, -14, 8, 4); // gyrophare
  ctx.strokeStyle = '#636e72'; ctx.lineWidth = 3; const r = 34 * Math.cos(time * 40); ctx.beginPath(); ctx.moveTo(-r, -16); ctx.lineTo(r, -16); ctx.stroke(); // rotor
  ctx.fillStyle = '#fff'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('POLICE', 4, 4);
  ctx.restore();
}
function zoneHit() {
  P.zoneLast = time; if (P.zoneLv >= ZONE_MAX) return;
  if (++P.zoneHits < ZONE_HITS) return;
  P.zoneHits = 0; P.zoneLv++;
  floatText(cx(P), P.y - 50, P.zoneLv >= ZONE_MAX ? 'DANS LA ZONE ×2 !' : 'DANS LA ZONE', P.zoneLv > 1 ? '#ff9f1c' : '#48dbfb', 16); burst(cx(P), cy(P), P.zoneLv > 1 ? '#ff9f1c' : '#48dbfb', 14, 200, 3);
  if (Math.random() < 0.4) chat(pick(['il est dans la zone', 'MAÎTRE D\'ARMES', 'touche-le pas, il est chaud']));
}
const DEPTH = { aggr: [0, 0.32, 1], bspd: [0, 0.13, 0.3], count: [0, 0, 0], /* même nombre de trolls à chaque étage (11/12/2026) : ils deviennent plus résistants, pas plus nombreux */ bossAggr: [0, 0.12, 0.24], bossBspd: [0, 0.08, 0.16] }; // bonus par étage (1, 2, 3) ; count : trolls en plus par salle de combat
const depthAdd = k => DEPTH[k][Math.min(floorIdx, DEPTH[k].length - 1)];
// VIE DES TROLLS (11/12/2026, 5e réglage, passifs à ×1,38 brut) : réglée en COUPS QUI TOUCHENT par troll tué, pour un joueur qui
// explore normalement (commune Nv 2 + 1 potichat / rare Nv 3 + 3 potichats + 0,5 Att. / épique Nv 4 + 4 potichats + 1 Att., passifs au hasard).
// Au banc (médiane, quartiles) : étage 1 3 coups (2-6), étage 2 4 (3-6), étage 3 4 (2-7). Très bonne partie (épique Nv 3 à l'étage 1,
// légendaire Nv 5 ensuite, 3 à 7 potichats) : 2 / 2 / 3 coups. ~5 % des trolls tombent en un coup (~17 % à l'étage 3 : petits trolls,
// armes à zone ; ça ne bouge pas avec leur vie). Sans potichats ni passifs (qui fonce au boss) : ~5 coups à l'étage 3.
const TROLL_HP = [0.64, 1.43, 3.5];
// VIE DES BOSS par étage (11/12/2026, 3e réglage) : réglée sur un très bon build (Figurines légendaires Nv 5 Critique + Exécuteur +
// Repoussant, 7 potichats dont Titi) qui doit tenir 12-15 s au boss 3 en Facile (banc : 13 s ; 17 s en Normal). Un équipement correct
// (épique, passifs et potichats au hasard) met alors ~40 s en Normal à chaque étage (banc : 40 / 38 / 42 s). La vie des boss et des
// mini-boss suit le mode simplement (Facile ×0,75, Lolaptite ×1,25) : plus de montée adoucie d'un étage à l'autre, pour garder le même
// scénario à chaque étage. Avant : ×4 à ×5 de moins, et le boss 3 tombait en 3 s avec ce build (10 potichats, passifs trop forts).
// Les boss vulnérables par moments (Pooorc, Pharaon…) ont leur propre réglage (BOSS_CAL).
// 11/12/2026 : boss 1 à moitié de vie (4,6 → 2,3) à l'essai : trop long et trop dur au niveau 1.
const BOSS_HP = [2.3, 6.3, 6.6];
// MINI-BOSS : ~60 % d'un boss de l'étage, ~24 s en Normal avec l'équipement du milieu de l'étage.
// 11/12/2026 : étage 1 divisé par 2 comme le boss 1 (4,76 → 2,38), pour garder ~60 % du boss.
const MINI_HP = [2.38, 4.8, 9.13];
const hpK = (T) => { const f = T[Math.min(floorIdx, 2)]; return T[0] * (1 + (f / T[0] - 1) * D().depth); }; // Facile : monte plus doucement
const trollHp = () => hpK(TROLL_HP);
const depth = k => 1 + depthAdd(k) * D().depth; // le mode Facile monte plus doucement

const USERS = ['VinsGecko', 'Valentin', 'Lolaptite', 'Julien', 'Zato', 'LyricSkipper', 'ChesterZedog', 'cocoline99',
  'Acres_Sharingan', 'Titi_Tc59', 'Dubeys', 'Honoré', 'Klorokin', 'Tonewa2020', 'Foxyes', 'EdwigeRiyuk', 'CrazyGroot', 'tchernobyl_7', 'ctarwen'];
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
  shuriken:  { name: 'Shuriken', desc: 'L\'arme de base du ninja : deux shurikens partent l\'un au-dessus de l\'autre, pour toucher même quand on vise mal.', icon: '✴️', col: '#dfe6e9', dmg: 0.72, delay: 0.36, speed: 520, size: 6, count: 1, stack: 2, stackGap: 22, spread: 0 },
  chester:   { name: 'Le ChesterSong', desc: 'Des notes à tête chercheuse.', icon: '🎵', col: '#c77dff', dmg: 1.05, delay: 0.34, speed: 440, size: 6, count: 1, homing: true },
  poulpe:    { name: 'Beignets de poulpe', desc: 'Signé Acres. Trois beignets en éventail.', icon: '🐙', col: '#ff9f43', dmg: 0.79, delay: 0.42, speed: 500, size: 6, count: 3, spread: 0.18 },
  pcCarton:  { name: 'PC en carton', desc: 'Lent, lourd, dévastateur.', icon: '📦', col: '#c8a165', dmg: 2.42, delay: 0.65, speed: 340, size: 12, count: 1 },
  fibre:     { name: 'Fibre optique', desc: 'Adieu le lag. Rayons rapides et perçants.', icon: '📡', col: '#00d2d3', dmg: 0.36, delay: 0.16, speed: 900, size: 4, count: 1, pierce: true },
  claquette: { name: 'Claquette boomerang', desc: 'Le confort avant tout. Elle revient toujours.', icon: '🩴', col: '#54a0ff', dmg: 1.94, delay: 0.5, speed: 560, size: 9, count: 1, pierce: true, boomerang: true },
  banHammer: { name: 'Marteau BAN', desc: 'Emprunté à Lolaptite. Tir en cloche, frappe fort.', icon: '🔨', col: '#b2bec3', dmg: 2.47, delay: 0.48, speed: 480, size: 10, count: 1, gravity: 900, pierce: true, aimArc: true },
  pokemon:   { name: 'Cartes Pokémon holo', desc: 'Deux cartes brillantes à la volée.', icon: '🃏', col: '#f9ca24', dmg: 0.38, delay: 0.2, speed: 620, size: 5, count: 2, spread: 0.1 },
  fleurFeu:  { name: 'Fleur de feu (en pot)', desc: 'Naru l\'a admirée 45 minutes : elle a pris feu. Elle rebondit, elle brûle, et elle réclame quand même de l\'eau.', icon: '🔥', col: '#ff7b25', dmg: 1.45, delay: 0.45, speed: 430, size: 7, count: 1, gravity: 1300, bounce: true },
  calin:     { name: 'Câlin collectif électrique', desc: 'Validé par les Câlineurs : 10 000 volts d\'affection. Un troll touché, et tous ses voisins y passent.', icon: '⚡', col: '#7fd8ff', dmg: 0.88, delay: 0.4, speed: 400, size: 8, count: 1, chain: true },
  figurines: { name: 'La Collection de VinsGecko', desc: 'VinsGecko te prête sa précieuse collection de figurines (Monster Hunter, Bionicle, geckos…). Lance-les : elles tirent pour toi. Une rayure et il te bannit à vie.', icon: '🦎', col: '#00b894', dmg: 0.99, delay: 0.85, speed: 420, size: 8, count: 1, gravity: 1100, deploy: true },
  telephone:  { name: 'Le Téléphone à 1 %', desc: 'Toujours à 1 %, jamais chargé. Il se colle au troll, bipe une dernière fois… et la batterie explose.', icon: '📱', col: '#ff4757', dmg: 2.4, delay: 0.75, speed: 470, size: 7, count: 1, gravity: 700, sticky: true, fuse: 1.5, blast: 95 },
  cri:        { name: 'Le Cri de Naru', desc: 'Tiré du clip « Imitation cri ». Peu de dégâts, mais les trolls reculent, et toutes les 2 s, le cri à pleine voix efface leurs tirs : ils s\'envolent avec leur dignité.', icon: '📣', col: '#ff9ff3', dmg: 1.55, delay: 0.6, speed: 0, size: 0, count: 1, cone: true, range: 220, eraseCd: 2 },
  ringlight:  { name: 'La Ring Light', desc: 'Éclairage studio 5 000 lumens. Maintiens la flèche : ça brûle de plus en plus, mais Naru avance moins vite, ébloui par son propre talent.', icon: '💡', col: '#fff3b0', dmg: 0.15, delay: 0.1, speed: 0, size: 0, count: 1, beam: true, range: 620 },
  croquettes: { name: 'Les Croquettes en orbite', desc: 'Officielles de la Croquette League. Elles tournent autour de toi et mordent au contact ; les flèches en lancent une, une autre la remplace.', icon: '🥣', col: '#c0843d', dmg: 1.21, delay: 0.3, speed: 540, size: 6, count: 1, orbit: 4, orbitDmg: 0.5 },
  ballon:     { name: 'Le Ballon de la Croquette League', desc: 'Le ballon du 1v1 contre Julien. Il ricoche partout : murs, plafond, trolls. Calculated.', icon: '⚽', col: '#dfe6e9', dmg: 1.3, delay: 0.75, speed: 470, size: 16, count: 1, gravity: 900, ricochet: true },
  miniNaroue: { name: 'La Mini-Naroue', desc: 'La roue des donation goals, format poche : chaque tir emprunte une arme au hasard dans tout l\'arsenal (missile-chat, meule de Comté, téléphone, figurine…). Ou 200 pompes.', icon: '🎰', col: '#fdcb6e', dmg: 1.21, delay: 0.42, speed: 520, size: 6, count: 1, random: true },
  sip:        { name: 'Le Thé du sip', desc: 'Une gorgée pour Naru, une tasse bouillante pour les trolls : lancée droit, elle ébouillante le troll touché (il brûle 2 s) et éclabousse ses voisins. Au sol, elle laisse une flaque brûlante. *sip*', icon: '🍵', col: '#6ab04c', dmg: 1.1, delay: 0.6, speed: 560, size: 7, count: 1, puddle: true, scald: 0.8, splash: 60 }, // 20/12/2026 : plus de lancer en cloche ni de dégâts seulement au sol (nul contre les volants)
  gta6:       { name: 'Le Téléchargement de GTA 6', desc: '200 Go qui aspirent tout : les trolls, ta bande passante, ton espoir. Elle se pose sur le premier troll touché (ou là où tu vises), aspire tout autour, et à 100 %, l\'installation explose.', icon: '💿', col: '#a55eea', dmg: 3.9, delay: 1.1, speed: 150, size: 12, count: 1, vortex: true },
  patience:   { name: 'La Patience (Nindô n°6)', desc: 'Naru ne rush pas. Maintiens la flèche pour charger : plus tu attends, plus ça fait mal. Lâche quand tu es prêt (vers 20 h 45).', icon: '⏳', col: '#ffd93d', dmg: 1.25, delay: 0.25, speed: 640, size: 6, count: 1, charge: 1.4 },
  katana:    { name: 'Katana du Hokage (de Wish)', desc: 'Livré avec trois semaines de retard, comme son propriétaire. Chaque coup envoie une onde tranchante qui traverse le groupe (coup net ×1,5 de près), et ton dash découpe tout sans te laisser à découvert.', icon: '🗡️', col: '#e8ecf5', dmg: 2.7, delay: 0.4, speed: 700, size: 18, count: 1, melee: true, range: 200, near: 75, nearK: 1.5, dashSlash: 9.8, dashInv: 0.3 }, // 20/12/2026 : onde tranchante à 200 px (×1,5 dans les 75 premiers px) et fin de dash protégée 0,3 s — « trop punitif, personne ne l'aime ». Étalonnage ÷2,2 : dashSlash 4,5 → 9,8 (et maîtrise 6,5 → 14) pour que le dash frappe aussi fort qu'avant. // 16/12/2026, prime de risque du corps à corps : lame ×1,5 (1,8 → 2,7), dash ×4,5 (au lieu de ×3, invulnérable : le jeu « traverse et tranche » est récompensé). Au banc (visée humaine, sans esquive), à l'étalonnage d'avant, le katana prenait ~25 % de coups de plus que l'arme médiane ; désormais il tue 20-35 % plus vite pour autant de coups. Ne pas le réétalonner vers la médiane.
  bazookat:  { name: 'Le BazooKat', desc: 'Tire des missiles-chats qui foncent en miaulant vers le troll le plus proche et explosent à l\'impact. Aucun chat n\'a été blessé : ils retombent toujours sur leurs pattes. Ailleurs.', icon: '🚀', col: '#ff9f43', dmg: 1, delay: 0.85, speed: 300, size: 10, count: 1, missile: true, blast: 85 },
  bearnais:  { name: 'Le Quart d\'heure béarnais', desc: 'Les tirs arrivent en retard, comme Naru : ils s\'arrêtent en l\'air et attendent. Arrête de tirer et toute la salve part d\'un coup vers les trolls (au bout de 2,5 s, elle part de toute façon). Des tirs patients font des tirs plus forts, et la salve se répartit entre les trolls.', icon: '⏰', col: '#ff9f43', dmg: 0.78, delay: 0.26, speed: 520, size: 7, count: 1, late: true },
  comte:     { name: 'La Meule de Comté (31 €)', desc: 'Volée chez Monsieur Pooorc, qui la cherche encore. Elle roule au sol, grimpe les marches, écrase tout sur son passage… et bondit sur les trolls volants qui la narguent.', icon: '🧀', col: '#ffd32a', dmg: 1.33, delay: 0.6, speed: 330, size: 11, count: 1, roll: true },
  painchoc:  { name: 'Le Pain au chocolat', desc: 'Ou la chocolatine. Le débat est interdit au Narubar (Nindô n°2), alors il se règle ici : au premier troll touché, le tir se coupe en deux, puis encore en deux.', icon: '🥐', col: '#d4a056', dmg: 1.2, delay: 0.45, speed: 560, size: 7, count: 1, split: 2 },
  manette:   { name: 'La Manette déconnectée', desc: 'Elle se déconnecte toute seule. Les trolls aussi, maintenant : pose-la au sol (3 au maximum) et elle explose en colonne quand un troll passe dessus… ou au-dessus.', icon: '🎮', col: '#636e72', dmg: 2.09, delay: 0.6, speed: 420, size: 8, count: 1, gravity: 1100, trap: true },
  terminal:  { name: 'Le Terminal sans contact de Zato', desc: 'Loué par Zato, frais de dossier offerts (pas les autres). Chaque tir encaisse 1 Narouuuz et lance une grosse pièce perçante. Plus un sou ? Il tire « à crédit » : un petit ticket d\'ardoise qui pique moins fort. Zato note tout.', icon: '💳', col: '#ffd93d', dmg: 1.11, delay: 0.42, speed: 560, size: 9, count: 1, pay: true, broke: 0.35 },
  micro:     { name: 'Le Micro de karaoké', desc: 'Tiré du clip « Karaoké ». Les ondes traversent les murs et s\'élargissent en avançant : de plus en plus larges, de moins en moins justes.', icon: '🎤', col: '#ff9ff3', dmg: 1.54, delay: 0.65, speed: 300, size: 10, count: 1, grow: true },
  sablier:   { name: 'Le Sablier d\'Âtrebois', desc: 'À l\'impact, il ouvre une bulle de temps de 3 s : les trolls et leurs tirs y avancent au ralenti… puis le temps se rattrape, et tous ceux qui y sont passés prennent un gros coup d\'un seul coup. 22 minutes plus tard.', icon: '⏳', col: '#7fd8ff', dmg: 1.95, delay: 0.9, speed: 380, size: 9, count: 1, bubble: true },
  yaourt:    { name: 'Le Yaourt à 1000 $', desc: 'Bio, local, hors de prix. Chaque troll achevé avec rapporte 2 Narouuuz de plus : free money.', icon: '🥛', col: '#fdfdfd', dmg: 0.75, delay: 0.32, speed: 560, size: 7, count: 1, rich: true },
  // --- une par niveau de base qui n'en avait pas (10/12/2026) ---
  propulsion: { name: 'Le Canon de propulsion', desc: 'Les abysses de Subnauticaca : il attrape le premier troll touché et le relance sur les autres. Contre un mur, ça fait mal aussi. Les boss sont trop lourds : ils prennent juste le coup.', icon: '🌀', col: '#48dbfb', dmg: 1.4, delay: 0.55, speed: 600, size: 9, count: 1, fling: 560, flingK: 1 },
  bruiteur:   { name: 'Le Bruiteur', desc: 'Station Sébastopoubelle : il se colle (sol, mur ou troll) et bipe. Tous les trolls accourent pour voir, et leurs tirs visent le bruit. 1,8 s plus tard, il explose. Deux à la fois au plus. « Cours Forest ! »', icon: '📟', col: '#ffb142', dmg: 2.2, delay: 0.9, speed: 470, size: 7, count: 1, gravity: 700, sticky: true, noise: true, fuse: 1.8, blast: 95, noiseMax: 2 },
  pictos:     { name: 'Le Pictos « Coup parfait »', desc: 'Lumière : l\'Expédition 33 (et demie). Chaque tir qui touche ajoute +12 % au suivant, jusqu\'à ×2,2. Un tir qui rate (mur, vide) remet le compteur à zéro. Pour ceux qui visent.', icon: '🎭', col: '#e8d5a8', dmg: 0.5, delay: 0.3, speed: 780, size: 5, count: 1, combo: 10, comboStep: 0.12 },
  barricade:  { name: 'La Barricade cloutée', desc: 'Jour 7 : une planche à clous qui se plante pile sous ton curseur. Sur un troll, elle se plante dedans et le pique en continu (puis tombe au sol à sa mort) ; au sol, elle arrête les tirs des trolls, bloque ceux qui marchent et pique tout ce qui la touche. Deux à la fois, 8 s chacune. On tient la nuit.', icon: '🪵', col: '#a0784a', dmg: 0.9, delay: 0.8, speed: 430, size: 8, count: 1, plank: true, plankMax: 2, plankLife: 8, spike: 0.8 },
  plumbob:    { name: 'Le Plumbob', desc: 'Les Zims 4 : au 2e coup, le troll pique une crise (Plumbob rouge) : 3 s à taper ses voisins au lieu de toi. Et le drama est contagieux : un troll tapé par un troll en crise s\'énerve à son tour. Un boss ne se laisse pas faire : tous les 3 coups, sa crise, c\'est juste ×2 sur ce coup.', icon: '💎', col: '#2ecc71', dmg: 0.9, delay: 0.38, speed: 600, size: 6, count: 1, mood: 2, bossMood: 3, angryT: 3, rageK: 1.2, contagion: 1 },
  pistolets:  { name: 'Les Deux Pistolets de Tomb Raideur', desc: 'Deux pistolets, pan-pan : le second tire juste après le premier… sauf si un troll s\'approche dans ton dos, qu\'il vise alors tout seul. « incroyaaaaable. »', icon: '🤠', col: '#d9b779', dmg: 0.5, delay: 0.22, speed: 760, size: 4, count: 1, akimbo: true },
  tranq:      { name: 'L\'Arbalète tranquillisante', desc: 'ARK : chaque fléchette ajoute de la torpeur. À 4, le troll s\'endort 3 s, inoffensif, et prend ×2. Un boss ne dort pas (« C\'EST NUUUUL ») : à 12, il est sonné et prend ×1,5 pendant 3 s.', icon: '🏹', col: '#a29bfe', dmg: 0.95, delay: 0.42, speed: 820, size: 5, count: 1, torpor: 4, sleepT: 3 },
  // --- débloquées par l'objectif commun (une par niveau parodique) ---
  batte:      { name: 'Uzi rose de Vice Cité', desc: 'GTA 6, toujours reporté ; l\'Uzi, lui, est livré. Rafales rapides en drive-by, un peu dispersées. Chaque troll éliminé donne une étoile de recherche (+10 % de dégâts, 5 au plus)… perdues dès que tu prends un coup. À 5 étoiles, la police arrive : son hélico mitraille les trolls pendant 4 s.', icon: '🔫', col: '#ff6b9a', dmg: 0.34, delay: 0.11, speed: 820, size: 4, count: 1, jitter: 0.12, stars: true, heliT: 4 }, // 11/12/2026 : remplace la Batte (corps à corps trop punitif) ; clé « batte » gardée (déblocages, statistiques)
  patch:      { name: 'Le Patch 1.0', desc: 'Night Cité, version day one. Rafale rapide et buggée : 1 tir sur 5 se téléporte directement sur un troll et fait double dégâts. C\'est pas un bug, c\'est une feature.', icon: '🩹', col: '#fcee0a', dmg: 0.33, delay: 0.13, speed: 820, size: 4, count: 1, glitch: true },
  ward:       { name: 'Ward de lane', desc: 'La vision gagne les games. Petites balles, et tous les 6 tirs une ward-tourelle se pose et tire toute seule (2 au plus). Le jungler, lui, ne viendra jamais.', icon: '👁️', col: '#74b9ff', dmg: 0.78, delay: 0.3, speed: 620, size: 4, count: 1, ward: true },
  pinceau:    { name: 'Pinceau de Tiny Glade', desc: 'Pépouze. Un trait de peinture qui traverse les trolls et sème des fleurs tout le long de son passage… des fleurs qui brûlent. Parce que même les fleurs en ont marre des trolls.', icon: '🖌️', col: '#a3cb38', dmg: 0.39, delay: 0.2, speed: 600, size: 6, count: 1, pierce: true, paint: true, flowerGap: 56, flowerLife: 2.2, flowerK: 0.6 },
  lanceCroq:  { name: 'Lance-croquettes d\'épaule', desc: 'Armored Croquette VI : une salve de 4 mini-missiles croquettes à tête chercheuse. Balteux n\'a qu\'à bien se tenir.', icon: '🦾', col: '#c0843d', dmg: 0.65, delay: 0.75, speed: 380, size: 5, count: 4, spread: 0.32, homing: true },
  urgence:    { name: 'Bouton d\'urgence', desc: 'Tirs normaux… et tous les 10 tirs, RÉUNION D\'URGENCE : toute la salle prend un gros coup et les trolls restent figés 1 s, le temps de voter.', icon: '🚨', col: '#ff4757', dmg: 0.9, delay: 0.4, speed: 560, size: 7, count: 1, meeting: true },
  palsphere:  { name: 'Pal-sphère', desc: 'Palmonde : lancer en cloche, gros impact. Un troll sous 30 % de vie touché est CAPTURÉ et se bat pour toi (1 à la fois). Le DRH n\'est pas au courant.', icon: '🔴', col: '#74b9ff', dmg: 3.45, delay: 0.7, speed: 500, size: 10, count: 1, gravity: 900, capture: true },
  drone:      { name: 'Drone B-12', desc: 'Stray : le petit drone flotte au-dessus de toi et tire des lasers perçants. Toi, tu fais le chat : tu esquives.', icon: '🛸', col: '#7fd8ff', dmg: 0.55, delay: 0.2, speed: 900, size: 4, count: 1, pierce: true, drone: true },
  multioutil: { name: 'Multi-outil', desc: 'No Naru\'s Sky : laser de minage continu. Pas d\'éblouissement, pas de ralentissement… et un troll miné rapporte 2 Narouuuz. Pour l\'hyperpropulseur.', icon: '🔫', col: '#55efc4', dmg: 0.25, delay: 0.1, speed: 0, size: 0, count: 1, beam: true, range: 360, mining: true },
  geopin:     { name: 'Le Pin à 5 000 points', desc: 'GeoNaruGuessr : tu cliques, tu valides, tu pries. Le pin se plante (sol, mur ou troll), puis l\'impact tombe 0,6 s plus tard. Pile dessus : ×2 et 5 000 points. Au bord : ×0,5 et 4 999 km. Deux pins en attente au plus.', icon: '📍', col: '#ff4757', dmg: 2, delay: 0.6, speed: 520, size: 7, count: 1, gravity: 650, sticky: true, fuse: 0.6, blast: 80, pin: true, pinTop: 2, pinMax: 2 },
  honteux:    { name: '!honteux', desc: 'La commande du chat. Le troll touché est MARQUÉ !honteux (4 s) : il prend +50 % de dégâts et tes tirs suivants foncent vers lui.', icon: '😳', col: '#ff9ff3', dmg: 1.2, delay: 0.42, speed: 560, size: 7, count: 1, mark: true },
  // déc. 2026 : les 49e et 50e armes, pensées pour partir exactement là où on vise
  cable:      { name: 'Le Câble HDMI de 3 m', desc: 'Le câble de la carte d\'acquisition, en coup de fouet : il claque d\'un coup jusqu\'au point visé (3 m max), touche les deux premiers trolls sur la ligne et les ramène au pied du bureau.', icon: '➰', col: '#a29bfe', dmg: 1.5, delay: 0.46, speed: 600, size: 6, count: 1, whip: true, range: 240, whipN: 2, pull: 240 },
  clip:       { name: 'Le Clip du chat', desc: '« Ça, c\'est clippé. » Chaque tir est rejoué 0,5 s plus tard, du même endroit et dans la même direction. Bouge après avoir tiré : le replay, lui, reste là.', icon: '🎬', col: '#9146ff', dmg: 0.62, delay: 0.32, speed: 560, size: 6, count: 1, echo: 0.5, echoK: 0.8 },

};
// Équilibrage (novembre 2026) : dégâts réglés d'après des mesures en jeu (cible seule de près/de loin, groupe de 5),
// pour qu'aucune arme n'écrase les autres : chacune a son point fort (cible seule, groupe, contrôle, utilité).
// --- PASSIFS D'ARME : une arme rare en a 1, épique 2, légendaire 3 (commune : aucun). Ils restent attachés à l'arme. ---
// PASSIFS (11/12/2026) : la rareté ne donne que des passifs, et chacun vaut ~×1,38 de DÉGÂTS BRUTS (ou l'équivalent), pour que
// commune / rare / épique / légendaire tuent à ×0,75 / ×1 / ×1,4 / ×1,9 environ. Un passif utilitaire doit rapporter l'équivalent.
// 2e réglage du même jour : le 1er visait +40 % de temps au banc, mais le robot y perd du temps à marcher : il avait fallu des
// multiplicateurs bruts énormes (Exécuteur ×3,3, Critique 35 % ×3), et trois passifs de dégâts se multipliaient jusqu'à ×5 sur un boss
// (Léviathan en 3 s en Facile). Désormais on règle les dégâts bruts. Cupide : +1/+2/+3 Narouuuz par troll ≈ un Affûtage par étage.
const PK = { gonfle: 1.38, survolte: 0.72, critP: 0.25, critK: 2.5, execHp: 0.5, execK: 2.2, burnK: 0.38, gelP: 0.3, gelK: 2, perfK: 1.2, elecP: 0.35, elecK: 1.25, geantR: 1.6, geantK: 1.25, repK: 1.35, chercK: 1.15, vampN: 6 };
const WEAPON_PERKS = {
  brulure:    { name: 'Flambé', icon: '🔥', desc: 'les tirs enflamment les trolls : +38 % de dégâts en brûlure' },
  gel:        { name: 'Givré', icon: '❄️', desc: '30 % de chances de geler 1 s ; un troll gelé encaisse ×2 (un boss : +30 %)' },
  critique:   { name: 'Critique', icon: '💥', desc: '25 % de chances de faire ×2,5 dégâts' },
  perforant:  { name: 'Perforant', icon: '🗡️', desc: 'les tirs traversent les trolls, dégâts +20 %', proj: true },
  vampire:    { name: 'Vampirique', icon: '🩸', desc: '½ cœur tous les 6 trolls éliminés' },
  cupide:     { name: 'Cupide', icon: '💰', desc: '+1 Narouuuz par troll éliminé (+2 à l\'étage 2, +3 à l\'étage 3)' },
  survolte:   { name: 'Survolté', icon: '⚡', desc: 'cadence de tir +40 %' },
  gonfle:     { name: 'Gonflé', icon: '💪', desc: 'dégâts +38 %' },
  electrique: { name: 'Électrique', icon: '🔌', desc: 'dégâts +25 %, 35 % de chances de toucher aussi les voisins' },
  repoussant: { name: 'Repoussant', icon: '👊', desc: 'les tirs repoussent les trolls, dégâts +35 %' },
  chercheur:  { name: 'Tête chercheuse', icon: '🎯', desc: 'les tirs suivent les trolls, dégâts +15 %', proj: true },
  geant:      { name: 'Grand format', icon: '🔍', desc: 'projectiles 60 % plus gros, dégâts +25 %', proj: true },
  executeur:  { name: 'Exécuteur', icon: '☠️', desc: '×2,2 dégâts sur un troll à moins de 50 % de vie' },
};
// les passifs « projectile » n'ont de sens que pour les tirs classiques (pas le rayon, le cri, la lame, les pièges…)
const projPerkOk = wp => !(wp.beam || wp.cone || wp.melee || wp.deploy || wp.sticky || wp.missile || wp.puddle || wp.trap || wp.bubble || wp.vortex || wp.roll || wp.ricochet || wp.late || wp.plank || wp.whip);
function rollPerks(k, rar) {
  const wp = WEAPONS[k]; if (!wp || !rar) return [];
  const pool = Object.keys(WEAPON_PERKS).filter(q => (projPerkOk(wp) || !WEAPON_PERKS[q].proj) && !(q === 'perforant' && wp.pierce) && !(q === 'chercheur' && wp.homing));
  return shuffle(pool).slice(0, rar);
}
const hasPerk = q => !!(P && P.wpPerks && P.wpPerks.includes(q));
const perkIcons = perks => (perks || []).map(q => WEAPON_PERKS[q].icon).join(' ');
const perkLine = perks => perks.map(q => WEAPON_PERKS[q].icon + ' ' + WEAPON_PERKS[q].name + ' : ' + WEAPON_PERKS[q].desc).join('  ·  ');
let perkBusy = false; // évite qu'un câlin électrique en déclenche un autre en chaîne
// --- RARETÉS : chaque arme trouvée a une rareté : elle donne ses passifs et fixe le prix et la revente ---
const RARITY = [
  // 11/12/2026 : LA RARETÉ NE DONNE QUE DES PASSIFS (1 / 2 / 3), plus aucune stat (avant : dégâts × cadence ×1,2 / ×1,4 / ×1,6,
  // projectiles plus gros, et la valeur des passifs retirée des dégâts). Chaque passif apporte maintenant sa vraie valeur
  // (~×1,38 de dégâts chacun, voir PK ; Cupide et Vampirique rapportent l'équivalent) : tomber sur des passifs qui vont bien à l'arme, c'est la chance.
  { key: 'commune',    name: 'commune',    col: '#b2bec3', dmg: 1,    delay: 1,    size: 1,    price: 1,   sell: 1 },
  { key: 'rare',       name: 'rare',       col: '#4d96ff', dmg: 1, delay: 1, size: 1, price: 1.4, sell: 1.5 },
  { key: 'epique',     name: 'épique',     col: '#a55eea', dmg: 1, delay: 1, size: 1, price: 2,   sell: 2.5 },
  { key: 'legendaire', name: 'légendaire', col: '#ffd93d', dmg: 1, delay: 1, size: 1, price: 3,   sell: 4 },
];
// chances de tirage (%) selon l'étage : une rare, c'est courant ; une épique, de la chance ; une légendaire, l'exception
// bonus : les récompenses méritées (coffre, élite, défi, salle du temps) tirent une ligne plus haut
// 11/12/2026 : la rareté ne montait presque pas d'un étage à l'autre (trésor : épique 6 % / 6 % / 7 %, commune 50 % / 44 % / 36 %).
// Plafonnés par la rareté de la partie (inchangée : rare 100 % / épique ~50 % / légendaire ~25 %), les trésors donnent maintenant
// commune 49 % / 27 % / 9 % et épique 7 % / 9 % / 16 % (simulation sur 4 000 parties). La meilleure rareté rencontrée ne change pas.
const RARITY_ODDS = [[60, 33, 6.5, 0.5], [30, 50, 15, 5], [10, 50, 28, 12], [5, 45, 33, 17]];
const RAR_UP_MAX = 3; // les améliorations (roue, bague) vont jusqu'à légendaire
// RARETÉ DE LA PARTIE (10/12/2026) : tirée au départ, c'est la meilleure rareté qu'on TROUVERA pendant la partie
// (trésor, boutique, coffre, défi, mini-boss, Stand de tir). Sur une partie complète : une rare au moins à coup sûr,
// une épique au moins ~1 fois sur 2, une légendaire ~1 fois sur 4 (RUN_TOP_ODDS). Les tirages ne la dépassent jamais ;
// tant qu'elle n'est pas sortie, chaque arme proposée a RUN_TOP_PITY[étage] de chances d'être de cette rareté,
// et si elle n'est toujours pas sortie au boss de l'étage 2, il la lâche (filet). Elle peut sortir n'importe où.
// Les améliorations (Naroue, bague) ne sont pas des trouvailles : elles peuvent la dépasser.
const RUN_TOP_ODDS = [0.5, 0.25, 0.25], RUN_TOP_PITY = [0.15, 0.3, 0.5]; // rare / épique / légendaire
let runRar = { top: 1, seen: 0 };
function rollRunTop() {
  const u = Math.random();
  let top = u < RUN_TOP_ODDS[2] ? 3 : u < RUN_TOP_ODDS[2] + RUN_TOP_ODDS[1] ? 2 : 1;
  if (P && P.unlucky && top > 1 && Math.random() < 1 / 3) top--; // VinsGecko : pas de chance
  runRar = { top, seen: 0 };
}
function rollRarity(bonus = 0) {
  if (runRar.seen < runRar.top && Math.random() < RUN_TOP_PITY[Math.min(floorIdx, RUN_TOP_PITY.length - 1)]) return runRar.top;
  const odds = RARITY_ODDS[Math.min(floorIdx + bonus, RARITY_ODDS.length - 1)];
  let r = Math.random() * 100;
  for (let i = 0; i < odds.length; i++) { if (r < odds[i]) return Math.min(runRar.top, i > 0 && P && P.unlucky && Math.random() < 1 / 3 ? i - 1 : i); r -= odds[i]; } // VinsGecko : pas de chance
  return 0;
}
const RAR = i => RARITY[i || 0];
// ---------- XP DES ARMES (déc. 2026) ----------
// Chaque arme gagne de l'XP avec les trolls éliminés pendant qu'on la tient : niveaux 1 à 5, +3 % de puissance par niveau,
// et une MAÎTRISE propre à l'arme aux niveaux 3 et 5. L'XP reste attachée à l'arme, même posée sur un piédestal :
// le niveau reste un léger bonus : une rareté de plus vaut toujours mieux (voir LVL_MUL).
const XP_LVL = [0, 25, 52, 78, 105]; // XP cumulée pour atteindre les niveaux 1 à 5 (troll : 1, nid : 2, élite : 5, boss : 10), × XP_FLOOR
// 11/12/2026 (2e réglage) : UN PALIER DE MAÎTRISE PAR ÉTAGE. Un étage vidé rapporte 59 / 58 / 80 XP (boss compris, médiane de 20 étages ;
// même nombre de trolls par salle, mais le raid a une vague de plus au dernier étage) ;
// XP_FLOOR le ramène à ~55 partout. L'arme de départ gardée : Nv 3 à la fin de l'étage 1, Nv 5 à la fin de l'étage 2 (90 % des salles).
// Une arme trouvée aux 3/4 de l'étage 1 (ou au début du 2) n'atteint le Nv 5 qu'en faisant ~90 % des salles jusqu'au bout.
const XP_FLOOR = [1, 1, 0.7];
// 11/12/2026 : ×2,5 (avant : 10/25/45/70). Un étage vidé rapporte ~50 XP aux étages 1-2 et ~80 au 3 (Naru ×1,5) : une arme
// trouvée au milieu de l'étage 1 était déjà niveau 5 au premier boss. Désormais : niveau 2-3 au boss 1, niveau 5 au cours de l'étage 3.
// Puissance par niveau, maîtrise comprise : à rareté égale, un niveau de plus est TOUJOURS meilleur, quelle que soit l'arme.
// 11/12/2026 : le Nv 5 vaut environ une rareté et demie (×1,36) : garder l'arme de départ jusqu'au bout vaut la peine.
// Une arme plus rare ne vaut plus que par ses passifs : une Nv 5 bien montée vaut souvent mieux qu'une rare neuve. Un palier par niveau :
// Nv 2 et Nv 4 : +8 % de DÉGÂTS ou de CADENCE (l'ordre dépend de l'arme, voir lvRate) ; Nv 3 et Nv 5 : une maîtrise (+8 % chacune).
const LVL_MUL = [1, 1.08, 1.17, 1.26, 1.36];
const LVL_CAL_K = 1.17 / 1.25; // boss et mini-boss étaient étalonnés avec une arme rare Nv 3 à ×1,25 : même durée avec le nouveau ×1,17
// Cadence ou dégâts d'abord : les armes lentes (délai ≥ 0,5 s) gagnent la cadence au Nv 2 et les dégâts au Nv 4, les rapides l'inverse.
// Sans effet de cadence (mesuré au banc : la cadence n'y change rien) : les deux paliers sont des dégâts.
const LVL_NO_RATE = new Set(['figurines', 'ringlight', 'croquettes']);
const LVL_RATE_AT = Object.fromEntries(Object.entries(WEAPONS).map(([k, w]) => [k, LVL_NO_RATE.has(k) ? 0 : w.delay >= 0.5 ? 2 : 4]));
function lvRate(k = P.weapon, lv = wpLevel(P.wpXp)) { // diviseur du délai de tir ; la puissance totale reste LVL_MUL
  const at = LVL_RATE_AT[k]; return at && lv >= at ? LVL_MUL[at - 1] / LVL_MUL[at - 2] : 1;
}
const wpLevel = xp => XP_LVL.filter(t => (xp || 0) >= t).length;
const mStage = lv => (lv >= 5 ? 2 : lv >= 3 ? 1 : 0); // 0 : sans maîtrise, 1 : maîtrise Nv 3, 2 : les deux
// ÉTALONNAGE (banc d'essai, calibrate() dans outils/banc-equilibrage.html) : multiplicateur de dégâts par arme et par palier
// de maîtrise, pour que toutes les armes aient la même puissance à rareté et niveau égaux (avec un pilotage parfait).
// [sans maîtrise, maîtrise Nv 3, les deux] ; < 1 : l'arme (ou sa maîtrise) était au-dessus du lot.
const WPN_CAL = {
  // 10/12/2026 : réétalonné en VISÉE HUMAINE (AIM.human au banc : ~0,2 s de réaction, ~7° d'erreur), 50 armes,
  // pour qu'aucune arme ne soit avantagée par une visée parfaite que personne n'a. Toutes à ±15 % du temps médian (salles + boss).
  // Puis contrôle « run complète » (salles + mini-boss + boss, 3 étages, Normal et Difficile) : retouches ringlight ×0,9, multioutil ×0,92, gta6 ×1,12, barricade ×1,05, propulsion ×0,95.
  shuriken: [0.876, 0.804, 0.566],
  chester: [0.875, 0.861, 0.773],
  poulpe: [0.723, 0.74, 0.514],
  pcCarton: [0.938, 0.942, 0.823],
  fibre: [1.385, 1.303, 0.804],
  claquette: [0.801, 0.699, 0.73],
  banHammer: [0.505, 0.484, 0.465],
  pokemon: [0.997, 0.962, 0.711],
  fleurFeu: [1.117, 0.91, 0.92],
  calin: [1.364, 1.359, 1.285],
  figurines: [0.833, 0.872, 0.672],
  telephone: [1.12, 0.899, 0.876],
  cri: [0.762, 0.652, 0.634], // 20/12/2026 : ×0,7 — arme de contrôle (recul + tirs effacés), volontairement sous la médiane : elle était trop efficace
  ringlight: [1.29, 1.175, 1.165],
  croquettes: [0.855, 0.782, 0.701],
  ballon: [0.903, 0.896, 0.841],
  miniNaroue: [0.899, 0.78, 0.783],
  sip: [1.168, 1.09, 0.948], // 20/12/2026 : jet droit qui ébouillante ; réétalonné au banc (visée humaine)
  gta6: [0.791, 0.731, 0.431], // 20/12/2026 : s'arrête au curseur ou sur le premier troll et aspire plus fort une fois posé ; réétalonné au banc (visée humaine)
  patience: [0.929, 0.738, 0.74],
  katana: [0.313, 0.317, 0.305], // 20/12/2026 : onde tranchante à 200 px ; réétalonné au banc (visée humaine, le robot ne dashe pas : le dash est compté à part, voir dashSlash)
  bazookat: [1.363, 1.315, 1.173],
  bearnais: [1.004, 1.015, 0.885],
  comte: [0.922, 0.893, 0.711],
  painchoc: [1.101, 1.053, 1.063],
  manette: [0.812, 0.711, 0.682],
  terminal: [2.794, 1.906, 1.696],
  micro: [1.103, 1.119, 1.028],
  sablier: [0.59, 0.54, 0.435], // 20/12/2026 : le temps se rattrape (×1,2 à la fin de la bulle, sur tous les trolls passés dedans) ; réétalonné au banc (visée humaine)
  yaourt: [1.497, 1.513, 1.245],
  batte: [1, 0.86, 0.81], // Uzi rose (11/12/2026, banc en visée humaine) : 3 468 / 3 310 / 3 528 pour une médiane de ~3 420 (Pistolets, Shuriken, Plumbob…)
  patch: [1.004, 0.852, 0.723],
  ward: [0.8, 0.62, 0.393],
  pinceau: [1.175, 1.177, 1.061], // 15/12/2026 : fleurs semées le long du trait (≈ 1/4 des dégâts), réétalonné en visée humaine (cible 3 498)
  lanceCroq: [0.769, 0.74, 0.517],
  urgence: [1.012, 0.945, 0.806],
  palsphere: [0.789, 0.745, 0.713],
  drone: [1.295, 1.237, 0.914],
  multioutil: [1.274, 1.282, 1.236],
  honteux: [0.679, 0.681, 0.604],
  geopin: [0.498, 0.376, 0.348],
  cable: [0.944, 1.014, 0.907],
  clip: [1.078, 0.996, 0.733],
  propulsion: [0.977, 1.065, 0.978],
  bruiteur: [1.28, 1.197, 1.076],
  pictos: [1.439, 1.448, 1.331],
  barricade: [1.32, 1.05, 0.94], // 20/12/2026 : se plante sous le curseur, cloue les trolls au pied et se plante DANS un troll (piqûres en continu) ; réétalonné au banc (visée humaine)
  plumbob: [0.809, 0.759, 0.658], // 15/12/2026 : crise au 2e coup + contagion (boss : tous les 3 coups), réétalonné
  pistolets: [0.802, 0.68, 0.624], // 20/12/2026 : le 2e pistolet tire devant (« pan-pan ») sauf troll tout près derrière ; réétalonné au banc (visée humaine)
  tranq: [1.355, 1.276, 1.239],
};
// gain moyen de chaque passif, mesuré au banc ; compensé dans les dégâts de base (voir RARITY)
const PERK_VAL = { gonfle: 0.38, survolte: 0.39, critique: 0.375, perforant: 0.3, executeur: 0.37, electrique: 0.3, chercheur: 0.35, brulure: 0.38, geant: 0.3, gel: 0.3, repoussant: 0.35 }; // ≈ gain de dégâts bruts (voir PK), 11/12/2026
// (mesure au banc : critique +16 %, perforant +12 %, survolté +12 %, gonflé +7 %… en temps de salle, trajets compris ; arrondi en dégâts)
// 20/12/2026 : à puissance égale au banc, on préférait quand même les armes rapides (un tir raté ou perdu sur un troll déjà
// presque mort coûte plus cher quand on attend le suivant). Prime aux armes lentes : rien jusqu'à 0,4 s entre deux tirs,
// puis jusqu'à +12 % de dégâts à 0,9 s et au-delà. Hors armes dont la cadence ne compte pas (rayons, orbite, charge, figurines).
const SLOW_NO = new Set(['cri', 'ringlight', 'multioutil', 'croquettes', 'patience', 'figurines', 'bazookat', 'lanceCroq', 'gta6', 'telephone']); // guidés ou à explosion de zone : ils ne ratent pas et ne gâchent pas (20/12/2026)
const slowK = k => SLOW_NO.has(k) ? 1 : 1 + 0.12 * clamp((WEAPONS[k].delay - 0.4) / 0.5, 0, 1);
function wpPower(k = P.weapon, xp = P.wpXp, perks = P.wpPerks) {
  const lv = wpLevel(xp), c = (WPN_CAL[k] || [1, 1, 1])[mStage(lv)] * slowK(k);
  const pc = 1; // les passifs ne sont plus retirés des dégâts (PERK_VAL ne sert plus qu'au banc et à l'information)
  return LVL_MUL[lv - 1] / lvRate(k, lv) * c * pc; // la part « cadence » du niveau passe par le délai de tir
}
const lvlPct = lv => Math.round((LVL_MUL[lv - 1] - 1) * 100);
// mul : multiplie un champ de l'arme ; set : le remplace. Les maîtrises renforcent ce qui rend l'arme unique.
const MASTERY = { // refait le 09/12/2026 : chaque maîtrise renforce ce que l'arme fait déjà, plutôt que « + de cadence / + de projectiles »
  shuriken:   [{ name: 'Ninjutsu du rebond', desc: 'les shurikens ricochent une fois sur les murs', set: { wallBounce: 1 } }, { name: 'Shuriken du Hokage', desc: 'ils traversent les trolls et grossissent', set: { pierce: true }, mul: { size: 1.3 } }],
  chester:    [{ name: 'Fausse note', desc: 'les trolls touchés sont ralentis', set: { slowHit: 1.2 } }, { name: 'Le refrain', desc: 'chaque note résonne sur les trolls autour (50 %)', set: { boomHit: 45 } }],
  poulpe:     [{ name: 'Sauce takoyaki', desc: 'les beignets brûlent (+30 % en 2 s)', set: { burnHit: 0.3 } }, { name: 'Menu dégustation', desc: 'cinq beignets', set: { count: 5 } }],
  pcCarton:   [{ name: 'Écran bleu', desc: '35 % de chances de figer le troll 1 s', set: { stunHit: 0.35, stunTxt: 'ÉCRAN BLEU' } }, { name: 'Écran plat', desc: 'traverse les trolls', set: { pierce: true } }],
  fibre:      [{ name: 'Paquet prioritaire', desc: '15 % de coups critiques (×2)', set: { crit: 0.15 } }, { name: '1 Gbit/s', desc: 'les rayons ricochent deux fois sur les murs', set: { wallBounce: 2 } }],
  claquette:  [{ name: 'Chaussette mouillée', desc: 'les trolls touchés sont ralentis', set: { slowHit: 1.5 } }, { name: 'Pointure 46', desc: 'claquettes 40 % plus grandes, qui repoussent', mul: { size: 1.4 }, set: { knock: 40 } }],
  banHammer:  [{ name: 'Mute', desc: '40 % de chances de figer le troll 1 s', set: { stunHit: 0.4, stunTxt: 'MUTE' } }, { name: 'Ban définitif', desc: 'un troll sous 25 % de vie est banni d\'un coup', set: { execute: 0.25, execTxt: 'BANNI' } }],
  pokemon:    [{ name: 'Carte Feu', desc: 'les cartes brûlent (+40 % en 2 s)', set: { burnHit: 0.4 } }, { name: 'Holo rare', desc: '30 % de coups critiques (×2)', set: { crit: 0.3 } }],
  fleurFeu:   [{ name: 'Racines', desc: 'les trolls touchés sont ralentis', set: { slowHit: 1.5 } }, { name: 'Le bouquet', desc: 'elle éclate en pétales de feu sur les trolls autour', set: { boomHit: 55 } }],
  calin:      [{ name: 'Câlin de groupe', desc: 'électrocute jusqu\'à 6 voisins', set: { chainN: 6 } }, { name: '20 000 volts', desc: 'les voisins prennent 85 % au lieu de 60 %', set: { chainK: 0.85 } }],
  figurines:  [{ name: 'Édition collector', desc: 'les figurines restent 3 s de plus', set: { figLife: 3 } }, { name: 'Vitrine complète', desc: 'deux figurines par lancer', set: { count: 2, spread: 0.2 } }],
  telephone:  [{ name: 'Batterie gonflée', desc: 'explosion 35 % plus large', mul: { blast: 1.35 } }, { name: 'Charge rapide', desc: 'explose bien plus vite', mul: { fuse: 0.6 } }],
  cri:        [{ name: 'Cordes vocales', desc: 'portée +35 %', mul: { range: 1.35 } }, { name: 'Le contre-ut', desc: '50 % de chances de laisser le troll sonné 1 s', set: { stunHit: 0.5, stunTxt: 'sonné' } }],
  ringlight:  [{ name: 'Éblouissement', desc: 'les trolls dans le rayon sont ralentis', set: { slowHit: 0.6 } }, { name: 'Projecteur de plateau', desc: 'le rayon enflamme les trolls', set: { burnHit: 0.3 } }],
  croquettes: [{ name: 'Gamelle pleine', desc: '6 croquettes en orbite', set: { orbit: 6 } }, { name: 'Croquettes premium', desc: 'morsures +50 %', mul: { orbitDmg: 1.5 } }],
  ballon:     [{ name: 'Ballon gonflé', desc: 'ballon 30 % plus gros', mul: { size: 1.3 } }, { name: 'Démolition', desc: 'les trolls touchés sont envoyés valser', set: { knock: 60 } }],
  miniNaroue: [{ name: 'Jackpot', desc: '1 tir sur 10 lance trois armes d\'un coup', set: { jackpot: 0.1 } }, { name: 'Donation goal', desc: 'un troll éliminé lâche 1 Narouuuz une fois sur trois', set: { coinKill: 0.33 } }],
  sip:        [{ name: 'Grande tasse', desc: 'éclaboussures et flaques 40 % plus larges', set: { puddleW: 1.4, splashK: 1.4 } }, { name: 'Thé brûlant', desc: '+25 % de dégâts', mul: { dmg: 1.25 } }],
  gta6:       [{ name: 'Fibre 10 Gb', desc: 'aspire les trolls de 40 % plus loin', set: { pull: 1.4 } }, { name: 'Édition Ultimate', desc: 'l\'explosion finale est 30 % plus large et +50 % de dégâts', set: { blast: 1.3, boomK: 1.5 } }],
  patience:   [{ name: 'Zen', desc: 'charge 20 % plus rapide', mul: { charge: 0.8 } }, { name: 'Nindô maîtrisé', desc: 'tir chargé 50 % plus gros', mul: { size: 1.5 } }],
  katana:     [{ name: 'Affûté (sur Wish)', desc: 'portée de la lame +35 %', mul: { range: 1.35 } }, { name: 'Dash du Hokage', desc: 'le dash tranche encore plus fort (+43 %)', set: { dashSlash: 14 } }],
  bazookat:   [{ name: 'Chats de gouttière', desc: 'explosions 25 % plus larges', mul: { blast: 1.25 } }, { name: 'MIAOUBOUM XXL', desc: 'les explosions enflamment les trolls', set: { burnHit: 0.4 } }],
  bearnais:   [{ name: 'Excuse bidon', desc: 'les tirs qui attendent sont 40 % plus gros', mul: { size: 1.4 } }, { name: 'En retard mais à l\'heure', desc: '25 % de coups critiques (×2)', set: { crit: 0.25 } }],
  comte:      [{ name: 'Affiné 24 mois', desc: 'meule plus grosse, +10 % de dégâts', mul: { size: 1.3, dmg: 1.1 } }, { name: 'Raclette', desc: 'la meule fond sur les trolls et les brûle', set: { burnHit: 0.35 } }],
  painchoc:   [{ name: 'Feuilletage', desc: 'se coupe trois fois', set: { split: 3 } }, { name: 'Sortie du four', desc: 'les morceaux brûlent les trolls', set: { burnHit: 0.3 } }],
  manette:    [{ name: 'Manette pro', desc: 'piège plus gros, +15 % de dégâts', mul: { size: 1.3, dmg: 1.15 } }, { name: 'Rumble', desc: 'l\'explosion fige les trolls 1 s', set: { rumble: true } }],
  terminal:   [{ name: 'Découvert autorisé', desc: 'à crédit : 60 % des dégâts au lieu de 35 %', set: { broke: 0.6 } }, { name: 'Carte Gold', desc: 'pièces plus grosses, +10 % de dégâts', mul: { size: 1.4, dmg: 1.1 } }],
  micro:      [{ name: 'La sono', desc: 'ondes 30 % plus larges', mul: { size: 1.3 } }, { name: 'Larsen', desc: 'les trolls touchés sont ralentis', set: { slowHit: 1.5 } }],
  sablier:    [{ name: 'Sablier XL', desc: 'bulle de temps 40 % plus grande', set: { bubbleR: 1.4 } }, { name: 'La boucle complète', desc: 'dans une bulle, les trolls prennent +30 %', set: { bubbleDmg: 1.3 } }],
  yaourt:     [{ name: 'Édition limitée', desc: '+3 Narouuuz par troll achevé au lieu de +2', set: { richN: 3 } }, { name: 'Lait entier', desc: '20 % de coups critiques (×2)', set: { crit: 0.2 } }],
  batte:      [{ name: 'Drive-by de pro', desc: 'dispersion divisée par deux, +10 % de dégâts', mul: { jitter: 0.5, dmg: 1.1 } }, { name: 'Six étoiles', desc: 'jusqu\'à 6 étoiles de recherche, et l\'hélico reste 6 s', set: { maxStars: 6, heliT: 6 } }],
  patch:      [{ name: 'Hotfix', desc: '1 tir sur 3 se téléporte (au lieu de 1 sur 5)', set: { glitchP: 0.33 } }, { name: 'Patch 2.0', desc: 'tirs perçants', set: { pierce: true } }],
  ward:       [{ name: 'Ward de contrôle', desc: '3 wards à la fois au lieu de 2', set: { wardMax: 3 } }, { name: 'Vision totale', desc: 'les wards tirent deux fois plus vite', set: { wardRate: 0.5 } }],
  pinceau:    [{ name: 'Gros pinceau', desc: 'trait 40 % plus large', mul: { size: 1.4 } }, { name: 'Aquarelle', desc: 'le trait ralentit les trolls', set: { slowHit: 1 } }],
  lanceCroq:  [{ name: 'Croquettes explosives', desc: 'chaque missile éclabousse les trolls autour', set: { boomHit: 50 } }, { name: 'Salve complète', desc: '6 missiles par salve', set: { count: 6 } }],
  urgence:    [{ name: 'Vote rapide', desc: 'réunion tous les 8 tirs au lieu de 10', set: { meetEvery: 8 } }, { name: 'Imposteur éjecté', desc: 'chaque réunion éjecte le troll le plus amoché', set: { eject: true } }],
  palsphere:  [{ name: 'Super-sphère', desc: 'capture sous 45 % de vie au lieu de 30 %', set: { captureAt: 0.45 } }, { name: 'Ultra-sphère', desc: 'deux Pals capturés à la fois', set: { palMax: 2 } }],
  drone:      [{ name: 'Lasers chauffés', desc: 'les lasers brûlent les trolls', set: { burnHit: 0.25 } }, { name: 'Double drone', desc: 'deux lasers à la fois', set: { count: 2, spread: 0.1 } }],
  multioutil: [{ name: 'Module de minage', desc: 'portée +35 %', mul: { range: 1.35 } }, { name: 'Laser surchargé', desc: 'le laser enflamme les trolls', set: { burnHit: 0.3 } }],
  geopin:     [{ name: 'Mode Duel', desc: 'pile dessus : ×2,5 au lieu de ×2', set: { pinTop: 2.5 } }, { name: 'Pin sur la capitale', desc: 'zone d\'impact 35 % plus large', mul: { blast: 1.35 } }],
  honteux:    [{ name: '!honteux !honteux', desc: 'la marque dure 7 s au lieu de 4', set: { markDur: 7 } }, { name: 'Ban de la honte', desc: 'un troll marqué sous 25 % de vie est banni', set: { execute: 0.25, executeMarked: true, execTxt: 'BAN DE LA HONTE' } }],
  cable:      [{ name: 'Rallonge', desc: 'portée +35 %', mul: { range: 1.35 } }, { name: 'Câble tressé', desc: 'touche trois trolls et les sonne un instant', set: { whipN: 3, stunHit: 0.35, stunTxt: 'débranché' } }],
  clip:       [{ name: 'Clip en 60 fps', desc: 'le replay fait 100 % des dégâts', set: { echoK: 1 } }, { name: 'Best-of de la semaine', desc: 'chaque tir est rejoué deux fois', set: { echoN: 2 } }],
  propulsion: [{ name: 'Moteur de Seamoth', desc: 'les trolls partent 40 % plus vite et plus loin', mul: { fling: 1.4 } }, { name: 'Coque de Prawn', desc: 'le troll projeté cogne +60 %', mul: { flingK: 1.6 } }],
  bruiteur:   [{ name: 'Bruiteur XL', desc: 'explosion 35 % plus large', mul: { blast: 1.35 } }, { name: 'Fusée éclairante', desc: 'l\'explosion enflamme les trolls', set: { burnHit: 0.4 } }],
  pictos:     [{ name: 'Pictos Gommage', desc: 'le compteur monte jusqu\'à ×2,8', set: { combo: 15 } }, { name: 'Second souffle', desc: 'un tir raté ne fait perdre que la moitié du compteur', set: { keepHalf: true } }],
  barricade:  [{ name: 'Clous rouillés', desc: 'les clous piquent +60 %', mul: { spike: 1.6 } }, { name: 'Fort en bois', desc: '3 barricades à la fois, qui tiennent 12 s', set: { plankMax: 3, plankLife: 12 } }],
  plumbob:    [{ name: 'Drama', desc: 'un seul coup d\'un troll en crise suffit à énerver sa victime', set: { contagion: 2 } }, { name: 'Crise de nerfs', desc: 'la crise dure 5 s et tape +50 %', set: { angryT: 5 }, mul: { rageK: 1.5 } }],
  pistolets:  [{ name: 'Gros calibre', desc: 'balles plus grosses, +15 % de dégâts', mul: { size: 1.4, dmg: 1.15 } }, { name: 'Saut de l\'ange', desc: 'en l\'air, le pistolet de devant vise tout seul aussi', set: { airAim: true } }],
  tranq:      [{ name: 'Dose de cheval', desc: 'endort en 3 fléchettes au lieu de 4', set: { torpor: 3 } }, { name: 'Narcoberries', desc: 'le sommeil dure 5 s', set: { sleepT: 5 } }],
};
const WPN_BASE = {}; // valeurs d'origine : les maîtrises ne modifient que l'arme tenue
function applyMastery() {
  for (const k in WEAPONS) { const w = WEAPONS[k], b = WPN_BASE[k] || (WPN_BASE[k] = { ...w }); for (const f in w) if (!(f in b)) delete w[f]; Object.assign(w, b); }
  if (!P) return;
  const w = WEAPONS[P.weapon]; if (!w) return;
  const lv = wpLevel(P.wpXp), m = MASTERY[P.weapon]; if (!m) return;
  m.forEach((t, i) => { if (lv < (i ? 5 : 3)) return; Object.assign(w, t.set || {}); for (const f in t.mul || {}) w[f] = (w[f] || 0) * t.mul[f]; });
}
function gainXp(n) {
  if (!P || state !== 'play') return;
  const before = wpLevel(P.wpXp); P.wpXp = (P.wpXp || 0) + n * (P.xpK || 1) * XP_FLOOR[Math.min(floorIdx, 2)]; const after = wpLevel(P.wpXp); // Naru ×1,5, Lou ×0,75
  if (after <= before) return;
  applyMastery();
  const m = MASTERY[P.weapon], t = m && (after === 3 ? m[0] : after === 5 ? m[1] : null), wp = WEAPONS[P.weapon];
  showBanner(`⬆ ${wp.name} — niveau ${after}`, t ? `Maîtrise : ${t.name} (${t.desc})` : `+${lvlPct(after) - lvlPct(before)} % de ${LVL_RATE_AT[P.weapon] === after ? 'cadence' : 'dégâts'} avec cette arme`, '#7bed9f', t ? 3.5 : 2.5, !t, true);
  burst(cx(P), cy(P), '#7bed9f', 18, 220);
  if (famLv('naru') >= 3 && room) { let k = 0; for (const e of room.enemies) if (!e.dead && !e.boss && !EDEF[e.type].nest && cx(e) > camX - 20 && cx(e) < camX + W + 20) { e.danceT = Math.max(e.danceT || 0, 2); k++; } if (k) { floatText(cx(P), P.y - 60, '♪ LE CHAT FÊTE LE LEVEL UP ♪', '#ff6b9a', 15); chat('LEVEL UP PogChamp', pick(USERS)); } } // Naru, famille Chat
  if (t) chat(pick(['elle a pris du niveau', 'maîtrise débloquée !', 'fidèle à son arme <3', 'le grind paie']));
}
function xpLine(xp) { // « Nv 3 ●●●○○ » (pour les bulles et la pause)
  const lv = wpLevel(xp); return `Nv ${lv} ` + '●'.repeat(lv) + '○'.repeat(5 - lv);
}

const weaponLabel = (k, rar) => WEAPONS[k].name + (k === 'shuriken' && !rar ? '' : ' (' + RAR(rar).name + ')');

// --- MARCHAND ZATO : dialogues (« N: » = réplique de Naru) ---
const ZATO = {
  greet: [
    'Bienvenue chez Zato ! Satisfait ou… non. Juste « ou ».',
    'Ah, Naru ! Tu tombes bien, je viens d\'augmenter les prix. Hasard total.',
    'Entre ! Ici, les prix sont barrés. Puis réécrits au-dessus. Plus haut.',
    'Bienvenue ! Les petits prix sont au rayon du fond. Le rayon du fond n\'existe pas.',
    'Tiens, un client ! Attends, je mets mon tablier. Et mon sourire de vendeur.',
    'Bienvenue chez Zato, partenaire officiel de rien du tout.',
    'Tu veux l\'accueil version courte ou version longue ? La longue est payante.',
    'Le paillasson dit « Bienvenue ». Moi je dis « Bonjour, ça fera 2 Narouuuz ».',
    'Bienvenue ! J\'ai une blague pour toi. Elle est en rayon, comme tout le reste.',
    'Oh ! Un potichat… Ah non, c\'est toi. Bienvenue quand même.',
    'Bienvenue chez Zato ! Ici tout est garanti. Sauf ce qui ne l\'est pas.',
    'Ah, Naru ! Je t\'attendais… depuis 45 minutes. Comme d\'hab.',
    'Entre, entre ! Les prix sont fixes. Enfin, fixes… ça dépend de ta tête.',
    'Bienvenue au Juste Prix version belge ! Promis, rien n\'est à 14 298.',
    'Oh, un client ! Fais comme chez toi. Mais paie comme chez moi.',
    'Bienvenue ! Aujourd\'hui, promo sur tout. Enfin, sur rien. Mais l\'intention est là.',
    'Ah, Naru ! Essuie tes pieds. Le paillasson est à vendre, d\'ailleurs.',
    'Entre ! Je viens de remonter mes prix exprès pour toi.',
    'Tiens, le streameur en retard. Moi, je suis toujours ouvert. Pour les Narouuuz.',
    'Bienvenue ! Tout ce que tu touches, tu l\'achètes. Tout ce que tu regardes, je le note.',
    'Ah, Naru ! T\'as l\'air pressé. C\'est nouveau, ça.',
    'Entre ! Ma boutique est ouverte 24 h/24. Sauf quand je compte.',
    'Bienvenue ! Ici, le client a toujours raison. Ensuite, il paie.',
    'Tiens, des potichats derrière toi ? Plein tarif pour eux aussi.',
    'Salut Naru ! Je t\'ai gardé le meilleur. Le plus cher, quoi.',
    'Bienvenue chez Zato, la seule boutique où les soldes font monter les prix.',
    'Oh, mon client préféré ! Enfin, mon seul client. Mais préféré.',
    'Entre ! Attention à la marche. Elle est payante aussi.',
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
    ['Lolaptite m\'a demandé de te transmettre un message.', '« Arrête de m\'énerver. »', 'Je crois que c\'était pour toi. Ou pour tout le monde. Surtout Julien.'],
    ['Tu étais l\'élu, Naru !', 'Tu devais acheter, pas juste regarder !', 'N:J\'ai le droit de comparer les prix…', 'Y a pas d\'autre magasin. C\'est ça, le monopole.'],
    ['Avant d\'ouvrir ma boutique, j\'étais dans la finance.', 'J\'ai tout misé sur une prédiction de ton live.', '« Est-ce que Naru sera à l\'heure ? » … J\'ai tout perdu.'],
    ['Tu veux un conseil gratuit ?', 'Ici, rien n\'est gratuit.', 'Ce conseil t\'a coûté 2 Narouuuz. Je te fais crédit.'],
    ['N:Pourquoi ton yaourt coûte 1000 $ ?', 'Il est bio.', 'N:C\'est tout ?', 'Il est bio, et moi je suis riche. Les deux sont liés.'],
    ['Tu connais la différence entre un Belge et un Français ?', '…', 'Moi non plus. C\'est pour ça que je vends aux deux.'],
    ['J\'ai un PC en carton en rayon. Même modèle que le tien.', 'N:Il marche ?', 'Ni repris, ni échangé, ni allumé.'],
    ['N:Tu fais des cartes de fidélité ?', 'Bien sûr ! Dix achats, et…', '…la onzième fois, je te reconnais.', 'C\'est déjà énorme.'],
    ['Ton téléphone est à 1 % ?', 'J\'ai des chargeurs.', 'À 99 Narouuuz. Un par pourcent manquant. C\'est logique.'],
    ['N:J\'ai vu du Comté à 31 € chez Monsieur Pooorc.', 'Et moi, je te le fais à 31 Narouuuz.', 'N:C\'est pareil.', 'Non : chez moi, il y a le sourire. Le mien. Il est payant.'],
    ['J\'ai vendu une bague à Lou Prems.', 'Elle l\'a notée dans son carnet : « première bague ».', 'Moi, j\'ai noté « première cliente qui paie plein pot ».'],
    ['N:Tu me fais un prix ?', 'Bien sûr.', '…', 'Voilà, je t\'ai fait un prix. Il est élevé, mais c\'est un prix.'],
    ['Old but gold.', 'Mes blagues, c\'est pareil.', 'N:Elles sont surtout old.', 'Et toi, t\'es surtout en retard. Chacun ses défauts.'],
    ['Tu sais pourquoi je n\'ai pas de caisse automatique ?', 'Elle rendait la monnaie.', 'Inacceptable.'],
    ['Les potichats me demandent toujours des réductions.', 'Je leur fais -0 %.', 'C\'est une réduction. Techniquement.'],
    ['N:Il y a une garantie sur tes armes ?', 'Oui : je garantis qu\'elles sont vendues.', 'Le reste, c\'est entre toi et les trolls.'],
    ['Julien m\'a défié en 1v1 Rocket League.', 'J\'ai perdu.', 'Je lui ai facturé sa victoire. 20 Narouuuz. Il a payé. Ça, c\'est le business.'],
    ['Nouveau slogan : « Chez Zato, le client est roi. »', 'N:C\'est gentil.', '« Et le roi paie ses impôts. » C\'est la suite.'],
    ['N:Tu peux me faire un câlin ? Nindô n°7.', 'Bien sûr.', '…', 'Ça fera 5 Narouuuz. Câlin premium, avec tapotement dans le dos.'],
    ['N:Zato, t\'as une blague ?', 'Bien sûr : mes prix.', 'N:C\'est pas une blague, ça.', 'Pour toi, non. Moi, j\'en ris tous les jours.'],
    ['Pourquoi les trolls ne viennent jamais chez moi ?', 'Parce qu\'ils n\'ont pas de Narouuuz.', '…Et parce que je fais payer l\'entrée.'],
    ['N:Tu livres ?', 'Oui. Avec trois semaines de retard.', 'Comme le katana du Hokage. C\'est le même transporteur.'],
    ['J\'ai défié Kyubi en 1v1 Rocket League.', 'Il s\'est endormi sur la manette.', 'Il a quand même gagné. Je ne veux pas en parler.'],
    ['N:Pourquoi tes étagères sont vides ?', 'C\'est du minimalisme.', 'N:C\'est de la rupture de stock.', 'C\'est du minimalisme en rupture. 10 Narouuuz la visite.'],
    ['VinsGecko m\'a proposé un échange : une figurine contre une arme.', 'J\'ai dit oui.', 'Il m\'a donné un vrai gecko. Il mord. Il est en rayon.'],
    ['Tu sais pourquoi je souris tout le temps ?', 'Chaque client entre avec des Narouuuz…', '…et ressort sans. C\'est thérapeutique.'],
    ['N:Tu fais quoi pendant mes lives ?', 'Je compte combien de fois tu dis « on y va ».', 'Et combien de temps après on y va vraiment.', 'Moyenne : 45 minutes.'],
    ['J\'ai lancé Zato Prime : livraison en un jour.', 'N:Et ça coûte combien ?', 'Un jour de stream. Payé d\'avance.'],
    ['Acres_Sharingan m\'a vendu du gaspacho.', 'Je l\'ai revendu plus cher.', 'Puis je l\'ai réchauffé. C\'est devenu de la soupe premium.'],
    ['N:C\'est quoi, ton Nindô à toi ?', 'Nindô n°1 : on ne rend pas la monnaie.', 'Nindô n°2 : relire le Nindô n°1.'],
    ['cocoline99 m\'a proposé un Skyjo. « Skymoi ? »', 'J\'ai répondu « Skytoi ».', 'Elle a gagné. Elle gagne toujours. Je l\'ai bannie de la boutique.'],
    ['N:Tu crois que je serai à l\'heure au BFO ?', 'Je prends les paris. Cote : 1 contre 1000.', 'Et même là, je perds de l\'argent.'],
    ['Mes blagues, c\'est comme mes produits.', 'Recyclées.', 'N:Et garanties ?', 'Garanties de faire un flop. Ça, je m\'y engage.'],
    ['N:Pourquoi t\'as un panneau « Ne pas énerver Lolap » ?', 'Il était en promo.', 'Et depuis que je l\'ai mis, plus personne ne négocie. Coïncidence.'],
    ['J\'ai vendu GTA 6. 200 Go.', 'Le client aura fini de le télécharger en 2031.', 'Je lui ai fait payer les intérêts.'],
    ['N:Tu as la Narudjette en rayon ?', 'J\'ai la perruque.', 'N:Et le reste ?', 'Le reste, c\'est un palier de don. Je ne fais pas dans le caritatif.'],
    ['Un potichat entre dans ma boutique…', '…il achète tout…', '…et je me réveille.', 'Chaque nuit, le même rêve.'],
    ['N:Ta boutique, elle est vide quand je ne suis pas là ?', 'Oui.', 'N:C\'est triste.', 'C\'est économique : pas de clients, pas de vols.'],
    ['Le ChesterSong passe en boucle dans ma boutique.', 'Chester m\'a réclamé des droits d\'auteur.', 'Je lui ai facturé la diffusion. On est quittes.'],
    ['N:Tu peux me prêter 10 Narouuuz ?', 'Bien sûr. À 300 % d\'intérêt par étage.', 'N:Ça fait combien ?', 'Ça fait que tu ne me redemanderas plus.'],
    ['J\'ai engagé Biscuit comme vigile.', 'Il dort sur le comptoir.', 'Les voleurs n\'osent pas le réveiller. Ça marche du tonnerre.'],
    ['N:Pourquoi les étiquettes sont écrites en tout petit ?', 'Pour que tu te rapproches.', 'Plus tu te rapproches, plus t\'es dans la boutique. Plus t\'achètes.'],
    ['Bibite m\'a vendu sa bibiffle.', 'N:C\'est quoi, une bibiffle ?', 'Aucune idée. Elle est en rayon à 80 Narouuuz.'],
    ['N:On dit chocolatine ou pain au chocolat ?', 'On dit « 4 Narouuuz ».', 'Le nom, je m\'en fiche. Le prix, je m\'en souviens.'],
    ['Je vais t\'avouer un truc, Naru.', 'Mes prix sont honnêtes.', '…', 'Non, je rigole. Old but gold.'],
    ['N:Tu fais le Black Friday ?', 'Chez moi, c\'est le Black Zataday.', 'N:C\'est quoi ?', 'Pareil, mais les prix montent. Exclusivité maison.'],
    ['Un jour, j\'ai fait une blague drôle.', 'Personne n\'a ri.', 'Ils pensaient que c\'était le prix.', 'N:…C\'était le prix ?', 'C\'était le prix.'],
  ],
  broke: [
    'COMBIEN ??? Non, non. Reviens avec des Narouuuz.',
    'Je suis radin et j\'assume : pas de crédit, pas d\'ardoise.',
    'Tu me fais un « !combien », je te fais un « !non ».',
    'Ici c\'est pas le BFO : pas de dons, que des ventes.',
    'Le paiement en câlins n\'est pas accepté. Nindô n°7 ou pas.',
    'Tu veux payer en points de chaîne ? Moi aussi, j\'aimerais être payé en rêves.',
    'Pas assez ? Va admirer une plante, c\'est gratuit. Enfin, ça coûte 15 minutes.',
    'Reviens quand tes poches feront « gling » et pas « fffff ».',
    'Tu m\'as pris pour la Naroue ? Ici, on ne tourne pas, on paie.',
    'Pas de Narouuuz, pas de chocolatine. Ni de pain au chocolat.',
    'T\'es plus fauché qu\'un potichat en fin de mois.',
    'Tes poches, c\'est Subnauticaca : profondes, sombres et vides.',
    'Va farmer des trolls, je t\'attends. Avec toi, j\'ai l\'habitude d\'attendre.',
    'Pas de crédit. Le dernier, c\'était Julien : il me doit encore un 1v1.',
    'Même ton téléphone a plus de batterie que toi de Narouuuz.',
    'Reviens quand t\'auras de quoi. Je ne bouge pas. Je suis la seule boutique.',
  ],
  buy: [
    'Excellent choix ! Ni repris, ni échangé, ni regretté.',
    'Vendu ! Tu viens de financer ma retraite anticipée.',
    'Garantie deux minutes. Ou un étage. Selon ce qui arrive en premier.',
    'Merci ! Quelque part, un potichat est heureux. Moi.',
    'Ah, ça c\'est de l\'achat ! Je te mets une étoile sur ma tier-list des clients.',
    'Un plaisir de faire affaire ! Surtout pour moi.',
    'Emballé, pesé, surtaxé. Bonne route !',
    'Merci ! Ton ticket fait trois mètres de long, c\'est normal.',
    'Bon achat ! Le reçu n\'est pas contractuel. Comme mes sourires.',
    'Merci ! Je vais pouvoir m\'acheter… autre chose à revendre.',
    'Vendu ! Si ça casse, c\'est que tu l\'as mal tenu.',
    'Bienvenue au club des clients satisfaits. Nombre de membres : toi.',
    'Excellente affaire ! Pour moi. Pour toi, on verra.',
    'Ding ! C\'est le son de ma caisse. Mon son préféré.',
    'Merci ! Les Narouuuz, c\'est comme les câlins : moi, je les garde.',
    'Vendu ! Je te mets un sac ? 2 Narouuuz.',
  ],
  // dans sa propre brocante, avant le combat
  home: [
    'Bienvenue dans MON supermarché ! Profite bien. Au bout de l\'étage, c\'est moi le boss.',
    'Tu te promènes dans mes rayons, Naru. Tout ce que tu casses, tu le paies. À la caisse, au fond de l\'étage.',
    'Ici, c\'est le Juste Prix version belge. Et à la fin, c\'est moi qui fixe le prix de ta défaite.',
    'Tu fais tes courses chez moi ? Le rayon « boss », c\'est tout au fond.',
    'Attention aux caddies, ici. Surtout à ceux que j\'ai dressés.',
    'Bienvenue dans mon royaume. Le client est roi, mais c\'est moi qui encaisse.',
    'Les portes automatiques ne s\'ouvrent que dans un sens : vers ma caisse.',
    'Promo spéciale aujourd\'hui : un boss offert. Il t\'attend au fond.',
  ],
  // après l'avoir battu : -50 % et un moral en berne
  beaten: {
    greet: [
      'Ah… Naru. Entre. J\'ai rangé les étiquettes rouges : elles me rappelaient ma défaite.',
      'Bienvenue chez Zato, version low-cost. Comme mon moral.',
      'Entre, mon bourreau préféré. Tout est à moitié prix, même mes blagues.',
      'Ah, toi. Je t\'ai déroulé le tapis rouge. Il est d\'occasion. Comme ma dignité.',
      'Ah… c\'est toi. Bienvenue. Moins 50 %, comme convenu. Sous la contrainte.',
      'Le client qui m\'a battu ! Entre. Achète. Et ne raconte rien à Julien.',
      'Prix cassés. Comme mon moral.',
      'Tout est à moitié prix. Mon ego aussi.',
      'Bonjour, client préféré. Préféré par la force des choses.',
      'Entre… Attention, il y a des morceaux de mon ego par terre.',
      'Ah, mon bourreau. Bienvenue. Les paniers sont à moitié prix, eux aussi.',
      'Bonjour… Tu viens finir le travail ou faire des courses ?',
      'Bienvenue chez Zato, la boutique où même le patron est soldé.',
      'J\'ai collé « -50 % » sur ma porte. Et un autre sur mon cœur.',
    ],
    talk: [
      ['Tu sais ce qui fait mal ?', 'Pas tes shurikens.', 'La remise de 50 %.'],
      ['J\'ai appelé mon avocat.', 'Il m\'a facturé 200 Narouuuz pour me dire « c\'est pas faux ».', 'Même lui me fait des marges.'],
      ['N:Tu m\'en veux encore ?', 'Moi ? Rancunier ?', 'Non. J\'ai juste noté ton pseudo dans un petit carnet.', 'Le carnet des clients à -50 %. Il est très court.'],
      ['Lolaptite m\'a prévenu : si je remonte les prix…', '…elle me bannit du serveur.', 'Alors voilà. Les prix sont bas. Moi aussi.'],
      ['Avant, j\'étais radin et j\'assumais.', 'Maintenant, je suis radin et je suis triste.', 'C\'est une évolution.'],
      ['N:Tu fais toujours des blagues ratées ?', 'Old but gold.', 'Comme mes prix. Enfin… plus vraiment gold.'],
      ['Le Juste Prix, version belge, édition défaite :', 'tout est à moitié prix.', 'Et cette blague aussi : je n\'en dis que la moit—'],
      ['Tu veux un conseil gratuit ?', 'Ici, rien n\'est gratuit.', 'Mais pour toi, il est à 1 Narouuuz. Moitié prix. Je te fais crédit.'],
      ['N:Ça va, Zato ?', 'Ça va.', 'Enfin… ça va à -50 %.'],
      ['J\'ai remplacé « Ni repris, ni échangé »…', '…par « Repris, échangé, et un peu pleuré ».'],
      ['Tu sais ce qui est gratuit, maintenant ?', 'Rien.', 'Mais c\'est moins cher qu\'avant.'],
      ['N:Tu as retrouvé le moral ?', 'Je l\'ai mis en rayon.', 'Personne ne l\'achète. Même à -50 %.'],
      ['J\'ai consulté un coach.', 'Il m\'a dit : « Visualise ta victoire. »', 'J\'ai visualisé. Tu gagnais encore.'],
      ['N:Tu veux un câlin ?', '…Oui. Mais je ne le paie pas.', 'N:Il est gratuit.', 'Gratuit… C\'est la pire chose que tu m\'aies jamais dite.'],
      ['J\'ai réécrit toutes mes blagues.', 'Elles sont toujours ratées.', 'Mais elles sont moins chères.'],
      ['Julien a appris que tu m\'avais battu.', 'Il m\'a envoyé « !honteux » 47 fois.', 'Je les ai revendus. 1 Narouuuz pièce. Il faut bien vivre.'],
      ['N:Tes prix sont vraiment à moitié prix ?', 'Oui.', 'Je les avais juste doublés avant. …Non, je rigole. Lolap me surveille.'],
      ['Avant, je comptais mes Narouuuz.', 'Maintenant, je compte les minutes avant la fin du live.', 'C\'est beaucoup moins rentable.'],
      ['N:Tu me fais encore un prix ?', 'Je t\'ai déjà fait -50 %.', 'Il ne reste que le prix de ma dignité. Et il est offert.'],
      ['Les caddies m\'ont quitté.', 'Ils disent que je ne suis plus un boss.', 'Ils roulent pour toi, maintenant. Traîtres à roulettes.'],
      ['J\'ai lancé une pétition pour annuler ta victoire.', 'Une signature : la mienne. Deux fois.', 'Elle a été refusée pour fraude.'],
      ['N:Sans rancune ?', 'Sans rancune.', '*il note quand même quelque chose dans son carnet*'],
    ],
    buy: [
      'Vendu. À perte. Je sens mon cœur de commerçant qui saigne.',
      'Merci… Pense à me mettre 5 étoiles. Il ne me reste que ça.',
      'Moitié prix, double regret.',
      'Prends, prends. Je compte jusqu\'à 10 pour ne pas pleurer.',
      'Vendu… Ça me fait de la peine, mais vendu.',
      'Prends-le. Prends tout. Prends mon tablier, tant que t\'y es.',
      'Merci… Le ticket est à moitié prix, lui aussi.',
      'Encore un achat ? Tu veux ma ruine ? …Ah, c\'est déjà fait.',
    ],
    broke: [
      'Même à -50 %, t\'as pas assez ? Là, c\'est toi qui me fais de la peine.',
      'Je baisse déjà mes prix. Plus bas, j\'ai une dignité. Enfin, j\'en avais une.',
      'Même à moitié prix ? T\'as dépensé quoi, ta dignité ? Moi, c\'est fait.',
      'Reviens avec des Narouuuz. Moi, je reste ici. Avec mes remords.',
    ],
  },
  // en plein combat
  fight: ['C\'est pas faux.', 'Un Belge entre dans un magasin…', 'Je suis radin, et j\'assume !', 'Les méchants c\'est pas nous. C\'est pire.', 'Qui veut gagner de l\'argent en masse ?', 'Ni repris, ni échangé !', 'Old but gold !', 'Tout doit disparaître. Toi d\'abord.', 'Ni remboursé !', 'C\'est pas une blague, c\'est une facture !', 'Taxe de combat : 20 % !', 'Promo sur les coups !', 'Tu paies en cœurs ?', 'Le client est roi. Toi, t\'es en retard.', 'Soldes de fin de Naru !', 'Pas de retour, pas de pitié !'],
  // selon le niveau en cours (ajouté aux remarques de bienvenue)
  level: {
    narubar: ['Une consommation au Narubar, et je t\'offre… le droit de payer.', 'Au Narubar, la chocolatine est interdite. Chez moi, elle est surtaxée.'],
    abysses: ['Oxygène en bouteille : 20 Narouuuz. Il te reste combien de souffle ?', 'Une bulle d\'air ? Je la vends à l\'unité. Respire petit.'],
    arene: ['Le ballon de la Croquette League ? Je le loue. À la minute.', 'Je vends des boosts. Pas pour la voiture : pour mon chiffre d\'affaires.'],
    station: ['Joe l\'androïde voulait que je reste calme sur mes prix. Je l\'ai démonté. Il s\'est relevé.', 'Dans l\'espace, personne ne t\'entend crier. Pratique, pour mes prix.'],
    outer: ['La supernova arrive dans 22 minutes. Tout est à prix plein jusqu\'à la fin du monde.', 'Un aller vers le Soleil ? Aller simple, prix double.'],
    clair: ['Un Nevron m\'a dit « à ton tour ». Alors j\'ai encaissé. C\'est mon métier.', 'Tout est à 33 Narouuuz. Bientôt 32, si la Peintresse s\'en mêle. Achète vite.'],
    horde: ['C\'est le jour 7. Les zombies ne paient pas. Toi, si.', 'Une barricade, 30 Narouuuz. Deux, c\'est pour fuir plus vite : 40.'],
    stardoux: ['Monsieur Pooorc me vend son Comté 31 €. Je te le revends 31 Narouuuz. Taux de change maison.', 'Une citrouille de Stardoux ? Récoltée hier, vendue aujourd\'hui, regrettée demain.'],
    zims: ['Une facture m\'a suivi jusqu\'ici. Je l\'ai encaissée. Elle était pour toi.', 'Chez les Zims, un clic et tu construis une maison. Chez moi, un clic et tu l\'as payée.'],
    tombeau: ['Un trésor maudit ? Je reprends. À 2 Narouuuz, malédiction comprise.', 'Le Pharaon n\'a rien emporté dans sa tombe. Moi, j\'emporte tout.'],
    ark: ['J\'ai un dodo à vendre. Il est tombé de l\'étagère tout seul.', 'Un œuf de dino ? Frais du jour. Enfin, du Jurassique.'],
  },
};
let zatoBeaten = false;
let propHinted = new Set(); // le chat signale une fois par niveau l'objet de décor à utiliser
const zatoLines = k => (zatoBeaten ? ZATO.beaten[k] : ZATO[k]);
function zatoContext() {
  const c = [];
  if (zatoBeaten) { if (P.coins < 6) c.push('Même à moitié prix, tes poches sonnent creux.'); return c; }
  if (retard > 90) c.push(`T'as déjà ${fmtRetard(retard)} de retard. Même pour toi, c'est un record.`);
  if (P.hp <= 2) c.push('T\'as une sale mine. Le gaspacho d\'Acres te ferait du bien.');
  if (P.weapon === 'claquette') c.push('Jolie claquette boomerang. Le confort avant tout.');
  if (P.weapon === 'pcCarton') c.push('Tu tires avec un PC en carton ? Ça explique tes FPS.');
  if (P.weapon === 'fleurFeu') c.push('Une plante en feu ? Reste loin de mon stock. Et de mes plantes en plastique.');
  if (P.weapon === 'figurines') c.push('Les figurines de VinsGecko ? Je t\'en donne 3 Narouuuz. Non ? 4. Dernier prix.');
  if (P.weapon === 'bazookat') c.push('Un BazooKat ? Tu tires des chats sur mes clients ? …Je t\'en rachète un. Pour la vitrine.');
  if (P.weapon === 'katana') c.push('Un katana ? Range-moi ça, on n\'est pas dans un anime. …Enfin, si, un peu.');
  if (P.weapon === 'terminal') c.push(P.coins > 0 ? 'Mon terminal ! Chaque tir, une petite commission. Tire, Naru, tire.' : 'Tu tires à crédit sur mon terminal ? Je note. Je note tout.');
  if (P.weapon === 'calin') c.push('Pas de câlin électrique dans ma boutique. La dernière fois, j\'ai perdu trois néons.');
  if (P.skin === 'narudjette') c.push('La Narudjette… Ça te va bien. Je dis ça, je dis rien.');
  if (rescued >= 6) c.push(`${rescued} potichats derrière toi ? Ils achètent aussi, eux ?`);
  if (P.coins >= 30) c.push('Oh, des Narouuuz qui brillent… Approche, approche.');
  if (ZATO.level[LV().key] && Math.random() < 0.6) c.push(deal(ZATO.level[LV().key]));
  if (P.coins < 6) c.push('Tes poches sonnent creux, Naru. Je les entends d\'ici.');
  return c;
}
const zatoName = t => typeof t === 'string' && P && P.char && P.char !== 'naru' && !swapNpc('zato') ? t.replace(/\bNaru\b/g, CH().name) : t; // le marchand appelle le perso joué par son nom
function zatoSay(seq) { const n = room.npc; if (!n) return; n.queue = seq.map(zatoName); n.cur = null; n.t = 0; n.idleT = rand(6, 9); }
function zatoNext() {
  zatoSay(deal(zatoLines('talk')));
}
function zatoGreet() {
  const ctxl = zatoContext(), home = LV().boss === 'zato' && !zatoBeaten;
  zatoSay([deal(home ? ZATO.home : zatoLines('greet')), ...(ctxl.length ? [pick(ctxl)] : [])]); room.npc.idleT = 2;
  if (swapNpc('zato') && !P.zatoTalked) { P.zatoTalked = true; talk(swapNpc('zato').lines); } // Zato joue : Naru tient la boutique
}

// --- COMPAGNONS : récompense de boss ---
// Kyubi et Biscuit (déc. 2026) : plus sur le piédestal du boss. Dans 1 salle de trolls sur 10, l'un des deux (moitié-moitié)
// surgit du décor et aide jusqu'à ce que la salle soit nettoyée, puis repart. Kyubi griffe de près, Biscuit tire de loin.
const CAT_CHANCE = 0.1;
const COMPANIONS = {
  kyubi:   { name: 'Kyubi', role: 'griffe les trolls', desc: 'Le chasseur : il surgit du décor, fonce sur le troll le plus proche et le griffe au corps à corps (« attaque mimi-queue ! C\'est très efficace. »), toutes les 0,5 s, jusqu\'à ce que la salle soit nettoyée.', icon: '🐈', col: '#f7a541' },
  biscuit: { name: 'Biscuit', role: 'lance des shurikens', desc: 'Le tireur : il surgit du décor, se poste à distance du troll le plus proche et lui lance un shuriken toutes les 0,55 s, jusqu\'à ce que la salle soit nettoyée.', icon: '🐱', col: '#b08968' },
};
// --- JULIEN : une fois libéré, il chambre Naru de temps en temps (taquin, façon chat Twitch / Discord) ---
const JULIEN_PIQUES = [
  '!honteux',
  'Fiston, même mon ballon vise mieux que toi.',
  '2 mois pour finir une salle ? 2 mois ?',
  'T\'es nul. Affectueusement. Mais nul.',
  '1v1 Rocket League quand tu veux. Tu perdras.',
  'Ton PC en carton a plus de skill que toi.',
  'Arrête d\'admirer les plantes et joue, fiston.',
  'C\'est ça, un ninja ? Je demande pour un ami.',
  'Skill issue.',
  'Lolap, tu peux le ban ? Pour le sport.',
  'Il rush pas, il est juste lent.',
  'Je t\'ai pas libéré pour ça. Honteux.',
  'Clip it, que tout le monde voie le désastre.',
  'Même les blagues de Zato visent mieux que toi.',
  'Tu joues pépouze ou tu joues pas du tout ?',
  'KEKW. Pardon. Non, en fait.',
  'Ton Naruto run, c\'est un footing en claquettes.',
  'C\'est la Croquette League, pas la Croquette Ligue 2.',
  'Faut souffrir pour la cause, Naru. Surtout nous.',
  'Je mettrais bien un !honteux, mais il est déjà là.',
  // le retard, son sujet préféré
  'Le live, c\'est 20 h. Naru, c\'est 20 h 45. Tradition.',
  'Quart d\'heure béarnais ? T\'as pris l\'heure entière.',
  'Même ton retard est en retard.',
  'Si t\'étais à l\'heure, je croirais à un bug.',
  'Ta montre, elle est en carton aussi ?',
  'Tu dashes vite pour un mec toujours en retard.',
  'Plus lent que le téléchargement de GTA 6.',
  'On t\'attendait. Comme d\'hab. Comme toujours.',
  '« J\'arrive dans 5 min. » Fiston, ça fait 2 mois.',
  'Tu vises les trolls ou tu leur fais coucou ?',
  'Même Biscuit fait plus de dégâts. Et il dort.',
  'Pain au chocolat. Voilà. Maintenant t\'es énervé ET nul.',
  '200 pompes ? Fais-en 400, t\'en as besoin.',
  'Fiston, le dash, c\'est pour esquiver. Pas pour décorer.',
  'Le BFO commence à 20 h. Toi, tu commences quand ?',
  'Tu sautes comme un dodo d\'Ark.',
  'Lou t\'a fait sa demande ? Elle a du courage. Beaucoup.',
  'Je t\'ai vu rater ce saut. Le chat aussi. Le clip aussi.',
  'Ton aim, c\'est la Naroue : on sait jamais où ça tombe.',
  'Un conseil : arrête. Voilà, gratuit. Pas comme chez Zato.',
  'Je te laisse le troll de droite. Le facile. Si t\'y arrives.',
  'Même Kyubi a plus de réflexes. Il dort 20 h par jour.',
  'C\'est pas un speedrun, c\'est un slowrun.',
  'Ça, un ninja ? J\'ai cru voir une plante qui bouge.',
  'Ton katana du Hokage est arrivé ? Non ? Comme toi.',
  'Les potichats que tu libères demandent à retourner en cage.',
  'Tu joues avec les pieds ? Ça expliquerait les claquettes.',
  'Un jour, tu finiras un étage. Pas aujourd\'hui. Mais un jour.',
  'Même la Narudjette se battait mieux. Et elle avait une perruque.',
  'Je compte tes ratés. Il me faut une calculatrice.',
  'Fiston, c\'est « on y va ». Pas « on y va peut-être ».',
  'Si les trolls avaient un chat, ils écriraient « !facile ».',
  'Respire. Vise. Rate. Classique.',
];
function julienPique() {
  const c = [];
  if (retard > 20) c.push(`Déjà ${fmtRetard(retard)} de retard ? Petit joueur… non, je rigole : honteux.`);
  if (retard > 60) c.push(`${fmtRetard(retard)} de retard. Le quart d'heure béarnais a bon dos.`);
  if (retard > 120) c.push(`${fmtRetard(retard)} de retard. Le chat a eu le temps de faire un 1v1. Et une sieste.`);
  if (P.hp <= 2) c.push('T\'as autant de vie que ton tel a de batterie.');
  if (P.weapon === 'terminal' && P.coins === 0) c.push('Tu tires à crédit ? Même Zato a honte.');
  if (P.weapon === 'shuriken' && floorIdx > 0) c.push('Toujours le shuriken de base ? Fiston…');
  return c.length && Math.random() < 0.35 ? pick(c) : deal(JULIEN_PIQUES);
}
function julienTaunt(a, dt) {
  if (a.name !== 'Julien') return;
  a.sayLife = Math.max(0, (a.sayLife || 0) - dt);
  if (a.reply && (a.reply.t -= dt) <= 0) { chat(a.reply.txt, a.reply.user); a.reply = null; } // un viewer réagit
  if (a.tauntT === undefined) a.tauntT = rand(18, 28); // première pique peu après sa libération
  if ((a.tauntT -= dt) > 0) return;
  a.tauntT = rand(35, 60); // de temps en temps, pas plus
  a.say = julienPique(); a.sayLife = 3.5;
  chat(a.say, 'Julien', true);
  if (Math.random() < 0.3) { const r = pick([['Julien. Arrête.', 'Lolaptite'], ['!honteux', 'VinsGecko'], ['il a pas tort KEKW', 'Valentin'], ['calme-toi fiston', 'Tonewa2020'], ['on se calme les garçons', 'Lolaptite']]); a.reply = { t: 1.2, txt: r[0], user: r[1] }; }
}

// --- POTICHATS : chacun donne un passif qui change la façon de jouer. Les familles se combinent ---
const FAMILIES = { // 6 familles de 4 potichats (déc. 2026) : chaque bonus agit sur les mécaniques de ses membres
  mob:   { name: 'Mobilité', icon: '💨', col: '#74b9ff', b2: 'charges de dash rechargées en 1 s au lieu de 1,3 s', b3: 'charges de dash rechargées en 0,7 s' },
  chaos: { name: 'Chaos', icon: '🔥', col: '#ff7f50', b2: 'aura, flaques et éclats 25 % plus grands, trolls projetés 25 % plus loin', b3: 'aura, flaques et éclats 50 % plus grands, trolls projetés 50 % plus loin' },
  team:  { name: 'Équipe', icon: '🐱', col: '#00b894', b2: 'tes alliés (potichats, figurines, Pal, compagnons) frappent 25 % plus fort', b3: 'tes alliés frappent 50 % plus fort' },
  chat:  { name: 'Chat', icon: '📢', col: '#ff6b9a', b2: 'ban, moutons, danse et ralenti : 30 % plus fréquents ou plus longs', b3: 'ban, moutons, danse et ralenti : 60 % plus fréquents ou plus longs' },
  calin: { name: 'Câlin', icon: '💗', col: '#ff9ff3', b2: 'au début de chaque étage, tes câlins remontent à 1', b3: 'au début de chaque étage, tes câlins remontent à 2' },
  biz:   { name: 'Business', icon: '💰', col: '#ffd93d', b2: 'boutique de Zato à −20 %', b3: 'boutique de Zato à −35 %, et +5 Narouuuz par coffre' },
};
const famN = f => (P && P.perks ? P.perks.filter(pc => pc.fam === f).length : 0);
const allyK = () => (famN('team') >= 3 ? 1.5 : famN('team') >= 2 ? 1.25 : 1); // famille Équipe : la bande frappe plus fort
let allySrc = false; // un coup porté par un allié hors tir (compagnon, écho de Titi…)
// COMBINAISONS (déc. 2026) : 1 potichat de chacune de deux familles différentes = un effet qui marie les deux thèmes.
// Une seule fois par paire, quel que soit le nombre de potichats. Clé = les deux familles, triées.
const COMBOS = {
  'chaos+mob':   { name: 'Tornade', desc: 'ton dash blesse et repousse les trolls traversés' },
  'mob+team':    { name: 'En escouade', desc: 'quand tu dashes, tes potichats foncent avec toi et bousculent les trolls' },
  'chat+mob':    { name: 'Action de clip', desc: 'un troll éliminé en l\'air ou en dash fait hurler le chat : les trolls proches sont sonnés 1 s' },
  'calin+mob':   { name: 'Repli', desc: 'touché : tous tes dashs sont rechargés, pour fuir' },
  'biz+mob':     { name: 'Livraison express', desc: 'ton dash aspire les Narouuuz à l\'écran' },
  'chaos+team':  { name: 'Feu nourri', desc: 'tes potichats tirent à tour de rôle : +20 % des dégâts de ton arme' },
  'chaos+chat':  { name: 'Pluie d\'emotes', desc: 'toutes les 20 s, le chat spamme : des emotes tombent sur les trolls' },
  'calin+chaos': { name: 'Amour vache', desc: 'touché : les trolls proches prennent des dégâts' },
  'biz+chaos':   { name: 'Multi-kill', desc: '2 trolls éliminés en moins d\'une demi-seconde : +3 Narouuuz' },
  'chat+team':   { name: 'Les modos', desc: 'toutes les 8 s, un de tes potichats sonne 1,5 s le troll le plus proche (un boss encaisse +30 %)' },
  'calin+team':  { name: 'Câlin collectif', desc: 'chaque potichat sauvé te donne un câlin' },
  'biz+team':    { name: 'Cagnotte d\'équipe', desc: 'tes potichats ramassent pour toi les Narouuuz près d\'eux' },
  'calin+chat':  { name: 'Soutien du chat', desc: 'à 1 cœur, le chat t\'envoie un câlin (une fois par étage)' },
  'biz+chat':    { name: 'Bits', desc: 'salle nettoyée sans être touché : le chat te donne 5 Narouuuz' },
  'biz+calin':   { name: 'Mutuelle', desc: 'chaque coup pris te rembourse 3 Narouuuz' },
};
const comboIcons = k => k.split('+').map(f => FAMILIES[f].icon).join('');
const activeCombos = (pk = P && P.perks || []) => Object.keys(COMBOS).filter(k => k.split('+').every(f => pk.some(pc => pc.fam === f)));
const cbOn = k => !!(P && P.perks && k.split('+').every(f => famN(f) > 0));
const comboLine = k => `${comboIcons(k)} ${COMBOS[k].name} : ${COMBOS[k].desc}`;
const cbTag = (k, x, y) => floatText(x, y, `${comboIcons(k)} ${COMBOS[k].name}`, '#7fd8ff', 12); // l'effet se déclenche : on rappelle son nom
const chaosK = () => (famN('chaos') >= 3 ? 1.5 : famN('chaos') >= 2 ? 1.25 : 1);
const foeK = () => (P && P.foeSlowT > 0 ? 0.6 : 1); // vitesse du temps pour les trolls (ralenti de LyricSkipper)
const ctrlK = () => (famN('chat') >= 3 ? 1.6 : famN('chat') >= 2 ? 1.3 : 1); // famille Chat : ban, moutons, danse et ralenti
function synergyLines(pk = P && P.perks || []) { // familles actives, pour la pause (ou pour une run du classement)
  const out = [];
  for (const [k, f] of Object.entries(FAMILIES)) { const n = pk.filter(pc => pc.fam === k).length; if (n >= 2 && f.b2) out.push(`${f.icon} ${f.name} ×${n} : ${n >= 3 && f.b3 ? f.b3 : f.b2}`); }
  return out;
}
const POTICHATS = [ // chacun change une mécanique (jamais le retard) ; fam = famille (2 ou 3 de la même famille = bonus), voir FAMILIES
  { name: 'Julien', col: '#e17055', fam: 'mob', perk: '1v1 Rocket League', desc: 'Ton dash devient un boost : il traverse les trolls et les DÉMOLIT (gros dégâts).', apply: p => { p.demoDash = true; } },
  { name: 'Lolaptite', col: '#fd79a8', fam: 'chat', perk: 'BAN hammer', desc: '1 troll touché sur 10 est BANNI sur-le-champ. Les boss et les mini-boss prennent un gros coup à la place.', apply: p => { p.ban = true; } },
  { name: 'VinsGecko', col: '#00b894', fam: 'team', perk: 'Collectionneur', desc: '1 troll éliminé sur 5 laisse une figurine de sa collection, qui se bat pour toi (3 au plus).', apply: p => { p.figDrop = true; } },
  { name: 'Valentin', col: '#6c5ce7', fam: 'chat', perk: 'BÈÈH', desc: 'Quand tu prends un coup, tous les trolls à l\'écran deviennent des moutons pendant 2 s : inoffensifs, et ils prennent +50 % de dégâts.', apply: p => { p.sheep = true; } },
  { name: 'LyricSkipper', col: '#fdcb6e', fam: 'chat', perk: 'Quart d\'heure béarnais', desc: 'En entrant dans une salle de combat, le temps ralentit 3 s pour les trolls.', apply: p => { p.entrySlow = true; } }, // déc. 2026 : plus aucun potichat ne touche au retard
  { name: 'ChesterZedog', col: '#a29bfe', fam: 'chat', perk: 'Concert', desc: 'Toutes les 20 s, le ChesterSong retentit : les trolls à l\'écran dansent, immobiles, pendant 3 s.', apply: p => { p.chesterSong = true; p.concert = true; } },
  { name: 'Acres_Sharingan', col: '#e67e22', fam: 'calin', perk: 'Menu du chef', desc: 'Chaque salle nettoyée sert un plat : gaspacho (½ cœur), beignets de poulpe (+25 % de dégâts dans la salle suivante) ou cannelé aux crevettes (un câlin).', apply: p => { p.chef = true; } },
  { name: 'cocoline99', col: '#81ecec', fam: 'biz', perk: 'Skymoi ?', desc: 'La Naroue ne tombe plus jamais sur un malus (elle triche), et chaque coffre donne deux récompenses.', apply: p => { p.noMalus = true; p.doubleChest = true; } },
  { name: 'Titi_Tc59', col: '#ffeaa7', fam: 'team', perk: 'Voix qui porte', desc: 'Voix retrouvée, et la bande la suit : à chaque coup que tu portes, un de tes potichats en remet une couche (30 % de tes dégâts, 3 fois par seconde au plus). Avec toutes les armes.', apply: p => { p.titi = true; } },
  { name: 'Honoré', col: '#b2bec3', fam: 'mob', perk: 'Grimpeur à la Alain Robert', desc: '+1 saut en l\'air (il s\'ajoute aux autres), et tu t\'accroches aux murs : saute contre un mur pour rebondir dessus. Le Burj Khalifa n\'a qu\'à bien se tenir.', apply: p => { p.maxJumps++; p.wallJump = true; } },
  { name: 'Klorokin', col: '#55efc4', fam: 'team', perk: 'Pépouze', desc: 'Klorokin joue pépouze, comme Naru (Nindô n°6) : après 1 s sans bouger au sol, ta bande prend le relais : tes potichats tirent sur les trolls tant que tu restes immobile (+50 % des dégâts de ton arme, à se partager).', apply: p => { p.turret = true; } },
  { name: 'Tonewa2020', col: '#74b9ff', fam: 'biz', perk: 'Points de chaîne', desc: '+1 Narouuuz par troll, et tous les 40 Narouuuz ramassés, un câlin (cœur bonus).', apply: p => { p.coinBonus++; p.coinShield = true; } },
  { name: 'Foxyes', col: '#fab1a0', fam: 'chaos', perk: 'Il fait -8000', desc: '25 % de chances que tes tirs gèlent 1 s. Un troll gelé qu\'on élimine éclate en glace et gèle ses voisins.', apply: p => { p.freezeShots = true; p.shatter = true; } },
  { name: 'Dubeys', col: '#636e72', fam: 'mob', perk: 'Pétition officielle', desc: 'Une pétition a été signée : +1 dash, et chaque troll éliminé recharge tes dashs.', apply: p => { p.maxDashes++; p.dashes++; p.killDash = true; } },
  { name: 'Saucisson Normand', col: '#d63031', fam: 'calin', perk: 'Je viens de débarquer', desc: 'Dites-lui bonjour ! +1 cœur max tout de suite, puis ½ cœur soigné à chaque nouvel étage.', apply: p => { p.maxHp += 2; p.hp += 2; p.floorHeart = true; } },
  { name: 'Chocapic07', col: '#8b5a2b', fam: 'chaos', perk: 'Petit-déj de champion', desc: 'Un bol de céréales et ça cogne : le coup qui achève un troll l\'envoie valser comme un boulet, et il blesse tous les trolls qu\'il traverse. Sur un boss, 1 coup sur 5 est un SLAM (double dégâts).', apply: p => { p.brute = true; } },
  { name: 'CrazyGroot', col: '#a3cb38', fam: 'mob', perk: 'CrazyGoat', desc: 'Il gambade comme une chèvre de montagne : +40 de vitesse, et tu rebondis sur la tête des trolls (ça les blesse et te relance en l\'air).', apply: p => { p.speed += 40; p.stomp = true; } },
  { name: 'tchernobyl_7', col: '#c4e538', fam: 'chaos', perk: 'Réacteur n°7', desc: 'Le compteur Geiger fait « tic tic tic » : chaque troll éliminé laisse une flaque radioactive qui brûle les autres trolls pendant 3 s.', apply: p => { p.nuke = true; } },
  { name: 'ctarwen', col: '#dff9fb', fam: 'calin', perk: 'Immortalité prêtée', desc: 'Arwen a renoncé à l\'immortalité, mais elle te la prête : une fois par étage, au lieu de tomber à 0, tu reviens à 2 cœurs.', apply: p => { p.revive = true; } },
  { name: 'Tango', col: '#e84393', fam: 'team', perk: 'Pas de deux', desc: 'Il faut être deux pour danser le tango : un dash sur deux laisse un double de toi qui danse 2 s. Les trolls le visent à ta place.', apply: p => { p.tango = true; } },
  { name: 'Manonolita', col: '#fd9644', fam: 'biz', perk: 'Collecte BFO', desc: 'Chaque troll éliminé met 1 € dans la cagnotte pour les petits nanimaux. À 30 € : un cœur soigné (ou +0,5 Attaque si tu es au max).', apply: p => { p.collecte = 0; } },
  { name: 'EdwigeRiyuk', col: '#ff7f50', fam: 'chaos', perk: 'L\'aura de Naru', desc: 'Elle a clippé « L\'aura de Naru » : les trolls tout près de toi brûlent dans ton aura, même sans tirer.', apply: p => { p.aura = true; } },
  { name: 'Jake (FPTeam)', col: '#ffb8b8', fam: 'calin', perk: 'La main tendue', desc: 'Il fait d\'abord sentir sa main : le premier coup que tu prends dans chaque salle de combat devient une caresse, sans dégâts.', apply: p => { p.jake = true; } },
  { name: 'Giu', col: '#c8a165', fam: 'biz', perk: 'Stand de speculoos', desc: 'Comme à chaque marché de Noël, Giu tient le stand : chez Zato tout est 10 % moins cher, et chaque boutique t\'offre un speculoos (+1 cœur soigné).', apply: p => { p.speculoos = true; } },
];


const EDEF = {
  spoileur:    { hp: 8, w: 24, h: 26, coin: 1, say: ['Il meurt à la fin !', 'Le héros c\'est son père !', 'Le majordome est coupable !', 'C\'était un rêve !', 'SPOILER !'] },
  rusheur:     { hp: 10, w: 24, h: 26, coin: 2, say: ['SKIP !', 'Plus vite !', 'Rush la quête !', 'Any% !'] },
  chocolatine: { hp: 9, w: 32, h: 20, coin: 1, say: ['CHOCOLATINE !', 'Pain au quoi ?', 'Débat interdit !'] },
  bisounou:    { hp: 7, w: 30, h: 20, coin: 1, fly: true, say: ['Bisounou !', 'Blub', 'Nounou ?'] },
  cdi:         { hp: 9, w: 24, h: 30, coin: 2, say: ['CHUT !', 'Silence au CDI !', 'On ne court pas !'] },
  perruche:    { hp: 6, w: 26, h: 20, coin: 1, fly: true, say: ['Coucou !', 'Coucou petite perruche !', 'Cui cui'] },
  meduse:      { hp: 8, w: 28, h: 26, coin: 1, fly: true, say: ['Bzzz', 'Zap ?', '*bloup*'] },
  spammeur:    { hp: 10, w: 26, h: 28, coin: 2, say: ['!honteux', '!combien', '!sip', '!honteux !honteux'] },
  wasave:      { hp: 12, w: 44, h: 22, coin: 2, say: ['What a save!', 'Nice shot!', 'Wow!', 'Calculated.'] },
  juju:        { hp: 30, w: 56, h: 26, coin: 6, say: ['1v1 fiston', '!honteux'] },
  // --- nouveaux trolls (fly = vole, phase = traverse le décor) ---
  banni:       { hp: 7, w: 26, h: 28, coin: 2, fly: true, phase: true, say: ['Je reviens toujours', 'Unban stp', 'C\'était pour rire'] },
  crabe:       { hp: 10, w: 30, h: 20, coin: 2, say: ['Bye la station !', 'Clac clac', 'De côté !'] },
  anguille:    { hp: 9, w: 42, h: 14, coin: 2, fly: true, phase: true, say: ['Bzzzt', 'Je passe partout', '*glisse*'] },
  mine:        { hp: 6, w: 24, h: 24, coin: 1, fly: true, say: ['bip', 'Ne me touche pas', 'Oxygène : 0 %'] },
  ballonfou:   { hp: 12, w: 30, h: 30, coin: 2, fly: true, say: ['Calculated.', 'Ricochet !', 'What a save!'] },
  supporter:   { hp: 9, w: 24, h: 30, coin: 2, say: ['OLÉ !', 'ALLEZ !', 'Croquette League !'] },
  aspirateur:  { hp: 14, w: 34, h: 26, coin: 2, say: ['VROUM', 'Les poils de Biscuit !', 'Sac plein'] },
  poule:       { hp: 7, w: 26, h: 22, coin: 1, fly: true, say: ['COT COT', 'Œuf frais !', 'Cot ?'] },
  mouche:      { hp: 3, w: 12, h: 10, coin: 1, fly: true, phase: true, pack: 3, say: ['bzz', 'BZZ'] },
  cochonnet:   { hp: 8, w: 26, h: 18, coin: 1, say: ['GROIN !', 'Papa Pooorc !', 'Oink'] },
  epouvantail: { hp: 15, w: 26, h: 42, coin: 2, say: ['CROA', 'Allez, mes corbeaux', '…'] },
  caddie:      { hp: 12, w: 34, h: 26, coin: 2, say: ['PROMO !', 'Je freine pas', 'Allée 3 !'] },
  meule:       { hp: 14, w: 30, h: 30, coin: 2, say: ['Ça roule !', 'Comté 31 €', 'Fromage volé ?', 'Je pue, et alors ?'] },
  arnaque:     { hp: 9, w: 24, h: 28, coin: 2, say: ['Arnaque !', 'Vends PC en carton TBE', 'Prix d\'ami !', 'Livraison offerte*', '*hors frais'] },
  // --- Station Sébastopoubelle ---
  joe:         { hp: 13, w: 24, h: 34, coin: 2, say: ['Vous semblez agité.', 'Veuillez rester calme.', 'Il est interdit de courir.', 'Je suis là pour vous aider.'] },
  calinvisage: { hp: 6, w: 22, h: 14, coin: 1, say: ['CÂLIN !', '*skrrr*', 'Un bisou ?'] },
  paniqueur:   { hp: 9, w: 22, h: 30, coin: 2, say: ['PANIC !', 'AAAAAH', 'Cours Forest !', 'On va tous mourir'] },
  queue:       { hp: 9, w: 18, h: 30, coin: 2, fly: true, phase: true, say: ['*bruit dans les conduits*', 'Clac', '…'] },
  camera:      { hp: 7, w: 26, h: 18, coin: 1, fly: true, say: ['Intrus détecté', 'Bip', 'Alerte sécurité'] },
  // --- Âtrebois ---
  baudroie:    { hp: 13, w: 38, h: 26, coin: 2, fly: true, say: ['*silence*', 'Je t\'entends…', 'Chhhh'] },
  navette:     { hp: 8, w: 34, h: 18, coin: 2, fly: true, say: ['Je gère !', 'La Lune elle veut pas !', 'Pilote : Naru'] },
  rotisseur:   { hp: 10, w: 24, h: 30, coin: 2, say: ['Une guimauve ?', 'Bien grillée !', 'Elle brûle un peu…'] },
  matiere:     { hp: 8, w: 30, h: 30, coin: 2, fly: true, phase: true, say: ['…', '*crépite*'] },
  lune:        { hp: 12, w: 30, h: 30, coin: 2, fly: true, say: ['Elle veut pas !', 'Non.', 'Pas aujourd\'hui.'] },
  // --- Supermarché de Zato ---
  yaourt:      { hp: 6, w: 18, h: 20, coin: 3, say: ['1000 $ !', 'Bio, local, 1000 $', 'Date limite : hier'] },
  voleur:      { hp: 8, w: 22, h: 28, coin: 1, steal: 1, say: ['Free money !', 'C\'est gratuit, non ?', 'Je paie pas, moi'] },
  caisse:      { hp: 14, w: 32, h: 30, coin: 2, say: ['BIP', 'Article inconnu', 'Ça dégage !', 'Appelez un vendeur'] },
  // --- Expédition 33 ---
  nevron:      { hp: 13, w: 28, h: 30, coin: 2, say: ['À mon tour !', 'Tour par tour, Naru.', 'Attends ton tour !'] },
  mime:        { hp: 10, w: 22, h: 32, coin: 2, say: ['…', '*mime une boîte*', '*mime ta défaite*'] },
  pinceau:     { hp: 7, w: 14, h: 34, coin: 1, fly: true, say: ['Coup de pinceau !', 'Tableau !', 'Splotch'] },
  banane:      { hp: 9, w: 18, h: 28, coin: 1, say: ['*CHOMP CHOMP*', '*mâchouille*', 'Le bruit le plus ignoble'] },
  rire:        { hp: 7, w: 26, h: 26, coin: 2, fly: true, say: ['HAHAHA', 'HIHIHI', 'Le rire de Lola !'] },
  // --- Jour 7 ---
  zombie:      { hp: 12, w: 24, h: 32, coin: 1, say: ['Grrraaah', 'Cerveauuux…', 'Jour 7 !'] },
  chienz:      { hp: 8, w: 30, h: 18, coin: 1, say: ['WAF', 'Grrr', 'Ouaf (mort)'] },
  vautour:     { hp: 7, w: 30, h: 18, coin: 1, fly: true, say: ['Croaaa', 'J\'ai faim', '*plane*'] },
  wiwi:        { hp: 9, w: 22, h: 30, coin: 2, say: ['WIWIWIWIWI', 'Wiwiwi…', 'Ils arrivent !'] },
  flicz:       { hp: 14, w: 28, h: 34, coin: 2, boom: 85, say: ['Halte !', '*blurp*', 'Vous êtes en état de décomposition'] },
  // --- Vallée de Stardoux ---
  slime:       { hp: 10, w: 26, h: 20, coin: 1, say: ['Blob', 'Sploutch', 'Le mec n\'apprend rien'] },
  slimette:    { hp: 4, w: 16, h: 12, coin: 0, say: ['blob'] },
  // --- Les Zims 4 ---
  sim:         { hp: 9, w: 22, h: 32, coin: 2, say: ['Sul sul !', 'Nooboo !', 'Lalalalala…', 'Dag dag !'] },
  incendie:    { hp: 10, w: 24, h: 26, coin: 1, say: ['Ça crame', 'Qui a fait cuire des œufs ?', 'Ça se propage !'] },
  facture:     { hp: 5, w: 26, h: 18, coin: 0, fly: true, steal: 2, say: ['Trop bien de l\'argent…', '…ah bah non.', 'Facture d\'électricité', 'Impayé !'] },
  fantomesim:  { hp: 8, w: 24, h: 28, coin: 1, fly: true, phase: true, say: ['Bouh', 'Mort de rire', 'Noyé…'] },
  // --- Tombeau de Tomb Raideur ---
  momie:       { hp: 15, w: 24, h: 34, coin: 2, say: ['Mmmmh', 'Ma sieste !', 'Rends le trésor'] },
  chauvesouris: { hp: 5, w: 26, h: 14, coin: 1, fly: true, say: ['Kiii', 'Kiiiii !'] },
  rocher:      { hp: 24, w: 34, h: 34, coin: 2, say: ['ROULE', 'Grrrondement', 'Pousse-toi'] },
  flechettes:  { hp: 12, w: 26, h: 30, coin: 2, say: ['Clic', 'Piège !', 'Fsst'] },
  scarabee:    { hp: 3, w: 12, h: 10, coin: 1, fly: true, phase: true, pack: 3, say: ['crr', 'CRR'] },
  // --- ARK ---
  dodo:        { hp: 6, w: 24, h: 24, coin: 2, say: ['Dodo.', 'C\'EST NUUUL', 'Hein ?', '*tombe*'] },
  raptor:      { hp: 11, w: 34, h: 26, coin: 2, say: ['Kraaa', 'GRAOU', '*renifle*'] },
  ptero:       { hp: 8, w: 40, h: 18, coin: 1, fly: true, say: ['KRAAA', 'Caillou !'] },
  dilo:        { hp: 10, w: 28, h: 28, coin: 2, say: ['Kss kss', '*déploie sa collerette*', 'Pfft !'] },
  compy:       { hp: 3, w: 14, h: 12, coin: 1, pack: 3, say: ['Kik', 'Kik kik'] },
  lolap:       { hp: 112, w: 40, h: 56, coin: 0, boss: true, title: 'LOLAPTITE ÉNERVÉE', sub: 'Il ne fallait pas l\'énerver.' },
  leviathan:   { hp: 120, w: 44, h: 44, coin: 0, boss: true, fly: true, title: 'LE LÉVIATHAN DE SUBNAUTICACA', sub: 'Version early access. Très early.' },
  nid:         { hp: 20, w: 34, h: 40, coin: 4, nest: true }, // ferme à bots : fait apparaître des trolls tant qu'on ne l'a pas cassée
  julien:      { hp: 142, w: 74, h: 34, coin: 0, boss: true, title: 'JULIEN — 1v1 ROCKET LEAGUE', sub: '« Faut souffrir pour la cause Naru. »' },
  pooorc:      { hp: 120, w: 70, h: 48, coin: 0, boss: true, title: 'MONSIEUR POOORC', sub: '« On m\'appelle MONSIEUR POOORC ! »' },
  xeno:        { hp: 130, w: 50, h: 40, coin: 0, boss: true, title: 'LA BÊTE DE SÉBASTOPOUBELLE', sub: '« Cours Forest ! »' },
  soleil:      { hp: 130, w: 70, h: 70, coin: 0, boss: true, fly: true, title: 'LE SOLEIL — SUPERNOVA DANS 22 MIN', sub: 'Et après, on recommence la boucle.' },
  peintresse:  { hp: 130, w: 46, h: 70, coin: 0, boss: true, fly: true, title: 'LA PEINTRESSE', sub: 'Elle peint 33. Puis 32. Puis ton retard.' },
  demolisseur: { hp: 145, w: 54, h: 60, coin: 0, boss: true, title: 'LE ZOMBIE DÉMOLISSEUR', sub: '« J\'ai peur. » — « Ok, je dégage. »' },
  faucheuse:   { hp: 125, w: 44, h: 60, coin: 0, boss: true, fly: true, title: 'LA FAUCHEUSE DES ZIMS', sub: 'Ton Zim est mort dans une piscine sans échelle.' },
  pharaon:     { hp: 135, w: 44, h: 62, coin: 0, boss: true, title: 'LE PHARAON MAUDIT', sub: '« incroyaaaaable. »' },
  rex:         { hp: 120, w: 90, h: 56, coin: 0, boss: true, title: 'LE REX ALPHA', sub: '« C\'EST NUUUUL. »', duoTitle: 'LE REX ALPHA ET SON PTÉRO', duoSub: '« C\'EST NUUUUL. » — « KRAAA. »' },
  pteroAlpha:  { hp: 55, w: 54, h: 26, coin: 0, boss: true, fly: true, title: 'LE PTÉRO DE LA TRIBU', sub: '« KRAAA. »' },
  zato:        { hp: 128, w: 40, h: 56, coin: 0, boss: true, title: 'ZATO, LE MARCHAND', sub: '« Le client est roi. Le marchand est empereur. »' },
};

// ---------- état global ----------
// ---------- difficulté ----------
// 12/12/2026 : les monstres sont LES MÊMES dans les trois modes (vie, nervosité, vitesse des tirs, attaques et phases des boss :
// tout est réglé sur le Normal, ci-dessous FOE). Seul change leur TEMPS DE RÉACTION (react, en secondes) : chaque fois qu'un troll,
// un mini-boss ou un boss se met en attente de sa prochaine décision, il attend ½ s de plus en Facile, ½ s de moins en Lolaptite
// énervée (jamais moins de REACT_MIN). Les annonces d'attaque (télégraphes) et la durée des attaques ne changent pas. Voir reactShift.
// Partout : ½ cœur par coup, même nombre de trolls, mêmes potichats, cœurs et prix (POTI_CAGES, HEART_DROP, PRICE_K). commK : chaque potichat sauvé compte pour l'objectif commun ×commK (calculé par le serveur)
// FOE (valeurs de l'ancien Normal) : ehp ×1,15 le 10/12/2026 pour que la médiane d'un troll tombe en 2-3 s en visée humaine (banc, AIM.human) ;
// depth : vitesse à laquelle les trolls se renforcent d'un étage à l'autre.
const FOE = { ehp: 1.61, bossK: 1.125, dmg: 1, aggr: 1.05, bspd: 1.05, count: 1.05, depth: 1 };
const DIFFS = [
  { ...FOE, key: 'facile', name: 'Facile', desc: 'Pépouze. Nindô n°6 : on prend son temps. Les trolls aussi.', col: '#7bed9f', react: 0.5, commK: 1 },
  { ...FOE, key: 'normal', name: 'Normal', desc: 'Le live classique : reste concentré.', col: '#ffd93d', react: 0, commK: 1.5 },
  { ...FOE, key: 'difficile', name: 'Lolaptite énervée', desc: 'Il ne fallait pas l\'énerver. Les trolls dégainent plus vite.', col: '#ff6b6b', react: -0.5, commK: 2 },
];
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
let diffIdx = clamp(+store.get('nns-diff') || 0, 0, DIFFS.length - 1);
const D = () => DIFFS[diffIdx];
// Potichats garantis à chaque étage (en salle de combat), dans tous les modes : 3-3-2 (14/12/2026, 2-2-1 avant) ; avec les cages au hasard ≈ 9,5 par partie complète, ~3 par étage.
// Tirage sans favoriser de famille (simulation déc. 2026) : famille du perso ≥1 : 76 %, ≥2 : 31 %, 3 : 6 % ; 8,4 combinaisons en moyenne.
const POTI_CAGES = [3, 3, 2], HEART_DROP = 0.03, HALF_HEART = 0.75, PRICE_K = 1.2; // cœurs lâchés : 3 % des trolls, ¾ sont des demi-cœurs (déc. 2026 : on se soignait trop)

// ---------- classement en ligne (Cloudflare Worker, dossier worker/ du dépôt) ----------
// En local (python3 -m http.server), le jeu parle au Worker lancé avec « npx wrangler dev » dans worker/.
const API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://127.0.0.1:8787/scores'
  : 'https://nns-scores.pages.dev/scores'; // même serveur que le Worker, servi par Cloudflare Pages : certains réseaux bloquent *.workers.dev (déc. 2026)
const boards = {};           // clé de difficulté -> { status: 'loading' | 'ok' | 'off', list: [] }
let online = null;           // null = inconnu, true/false après le premier appel
let entry = null;            // saisie du pseudo en fin de partie
// Délai large et nouvelles tentatives en cas de réseau capricieux.
function fetchBoard(key, attempt = 1) {
  boards[key] = { status: 'loading', list: (boards[key] && boards[key].list) || [] };
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl && setTimeout(() => ctl.abort(), 15000);
  fetch(API + '?difficulty=' + encodeURIComponent(key), { cache: 'no-store', signal: ctl && ctl.signal })
    .then(r => r.ok ? r.json() : Promise.reject('HTTP ' + r.status))
    .then(j => { if (!Array.isArray(j.scores)) throw 'réponse invalide'; boards[key] = { status: 'ok', list: j.scores }; online = true; })
    .catch(err => {
      if (attempt < 3) { setTimeout(() => fetchBoard(key, attempt + 1), 2500 * attempt); return; }
      boards[key] = { status: 'off', list: [], why: typeof err === 'string' ? err : err && err.name === 'AbortError' ? 'délai dépassé' : err instanceof SyntaxError ? 'réponse invalide' : 'serveur injoignable' }; if (!online) online = false;
    })
    .finally(() => timer && clearTimeout(timer));
}
// Un seul temps par joueur et par difficulté (déc. 2026) : le serveur reconnaît le joueur à son IP ou à ce jeton.
// En fin de partie, le temps part tout seul avec le pseudo connu ; le pseudo n'est demandé que pour un record
// d'un joueur que le serveur ne connaît pas encore. Un temps moins bon que son record n'est pas enregistré.
const PID = store.get('nns-pid') || (() => { const id = Array.from({ length: 24 }, () => Math.floor(Math.random() * 36).toString(36)).join(''); store.set('nns-pid', id); return id; })();
function submitScore(auto) {
  const name = entry.name.trim();
  if (!auto && name.length < 2) { entry.err = 'Au moins 2 caractères'; return; }
  entry.sending = true; entry.err = null;
  fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pseudo: name.length >= 2 ? name : '', pid: PID, difficulty: D().key, retard: Math.floor(retard), time: Math.round(runTime), rescued, char: P.char || 'naru', weapon: P.weapon, rar: P.rarity || 0, lvl: wpLevel(P.wpXp), potis: (P.perks || []).map(pc => pc.name) }) })
    .then(r => r.json().then(j => (r.ok ? j : Promise.reject(j.error || 'Erreur ' + r.status))))
    .then(j => {
      entry.sending = false;
      if (j.needPseudo) { entry.active = true; entry.err = null; return; } // record d'un nouveau joueur : on demande son pseudo
      if (j.pseudo) store.set('nns-pseudo', j.pseudo);
      entry.active = false; entry.result = j; boards[D().key] = { status: 'ok', list: j.scores };
    })
    .catch(err => { entry.sending = false; entry.active = true; entry.err = (typeof err === 'string' ? err : 'Serveur injoignable') + ' — Entrée pour réessayer'; });
}


// ---------- PERSONNAGES JOUABLES (déc. 2026) ----------
// Pas des skins : chacun incarne un gameplay avec un TALENT de départ, qui grandit d'un niveau à chaque power-up pris sur le piédestal des boss 1 et 2 (on peut aussi le revendre sur Vinted) (
// le 3e termine la partie), et un malus. Mêmes dégâts et même cadence pour tous ; l'arme vient du Potichapon.
// Rien ne touche au retard : les temps restent comparables. Si le perso joué est aussi un boss, un PNJ ou un potichat,
// Naru prend sa place (voir SWAP).
const CHARS = {
  naru: { name: 'Naru', icon: '🥷', body: '#ff8c1a', hair: '#3b2a20', band: '#25408f', letter: 'N',
            fam: 'chat', fb: { name: "Le chat s'en mêle", lv: ["un troll contrôlé (banni, mouton, qui danse, ralenti) que tu élimines donne +50 % d'XP à l'arme", "tes tirs sur un troll contrôlé ricochent vers un autre troll", "quand ton arme monte de niveau, tous les trolls à l'écran dansent 2 s"] },
            talent: 'Maître d\'armes', base: 'Ton arme gagne de l\'XP ×1,5.', up1: 'DANS LA ZONE : 10 coups touchés sans être touché = +12 % de dégâts (2 crans au plus) ; un coup reçu et tout retombe', up2: 'COUP DE MAÎTRE : toutes les 3 s, ton prochain tir fait ×3 (et déclenche tout de suite la crise du Plumbob ou le sommeil de l\'Arbalète)', /* 11/12/2026 : avant, +1 rareté par boss (légendaire trop facile), puis Polyvalent / niveau 5 */ minus: 'Zato : tout coûte 25 % plus cher',
            apply: p => { p.xpK = 1.5; p.priceK = 1.25; } },
  julien: { name: 'Julien', icon: '🚗', body: '#e17055', hair: '#1e1e1e', band: '#ff8c1a', letter: 'J', // Mr Muscle avec la tête du giga-chad : débardeur blanc, biceps gonflés, cheveux courts, mâchoire carrée et barbe courte
            skin: '#d9a47e', chad: true, eyes: 'chad', mouth: 'smirk', noBelt: true, body: '#f5f6fa',
            fam: 'mob', fb: { name: "Flip reset", lv: ["éliminer un troll en l'air te rend un saut (en vol libre : un dash)", "… et recharge aussi la jauge de boost", "un dash en l'air laisse une traînée supersonique qui brûle les trolls"] },
            talent: 'Rocket League', base: 'Double saut.', up1: 'BOOST : maintiens saut en l\'air pour t\'envoler (jauge de 1,5 s, rechargée au sol)', up2: 'VOL LIBRE : tu voles partout, à travers les plateformes (pas à travers les murs)', minus: '−1 cœur max',
            apply: p => { p.maxJumps = 2; p.maxHp -= 2; p.hp -= 2; } },
  lola: { name: 'Lola', icon: '🔨', body: '#6c5ce7', hair: '#5b3a29', band: '#6d214f', letter: 'L', // comme Lolaptite : cheveux bruns longs, t-shirt MODO
            skin: '#f5cba7', longHair: ['#5b3a29', '#5b3a29'], bodyText: 'MODO', eyes: 'kind', noBelt: true, // jouable : Lola de bonne humeur (le boss, lui, reste énervé)
            fam: 'chaos', fb: { name: "Réactions", lv: ["2 éléments différents sur un même troll déclenchent une réaction (vapeur, surcharge…) qui explose autour", "la réaction propage son élément aux trolls voisins", "les effets des potichats Chaos comptent comme tes éléments : gel de Foxyes = ❄️, aura d'Edwige et flaques de tchernobyl = 🔥, SLAM de Chocapic = 🪨"] },
            talent: 'Élémentaliste', base: '20 % de chances par coup d\'un élément, tous de même force : 🔥 brûlure, ❄️ gel (ralenti), ⚡ éclair (sonne) ou 🪨 pilier (éjecte), +30 à 40 % de dégâts. Un peu moins par coup avec les armes rapides.', up1: 'éléments renforcés : effets +50 %, et chacun touche aussi les voisins (l\'éclair rebondit sur 2 trolls)', up2: '30 % de chances par coup', minus: 'Démarre sans dash (les +1 Dash trouvés comptent ; un potichat Mobilité ou Tango t\'en prête un)',
            apply: p => { p.elemP = 0.2; p.elemK = 1; p.maxDashes = 0; p.dashes = 0; } },
  vins: { name: 'VinsGecko', icon: '🦎', body: '#00b894', hair: '#111418', band: '#55efc4', letter: 'V', // fan de cosplay et de mèmes : combinaison de gecko (capuche à gros yeux, queue rayée), frange noire, badge BÈÈH (tag avec Valentin)
            skin: '#efc9a4', fringe: true, eyes: 'dots', geckoSuit: true, bodyText: 'BÈÈH', noBelt: true,
            fam: 'team', fb: { name: "Échange de vignettes", lv: ["album complet : 2 cages, tu choisis ton potichat (l'autre retourne dans le paquet)", "un troll éliminé par ta bande (potichats, figurines, Pal, compagnons) donne 2 vignettes", "album complet : 3 cages au choix"] },
            talent: 'L\'album Panini', base: 'Démarre avec un potichat. Chaque troll éliminé = 1 vignette ; à 70, un potichat apparaît en cage. Ces potichats en plus ne comptent pas pour l\'objectif commun.', up1: 'l\'album se complète à 55 vignettes', up2: 'l\'album se complète à 40 vignettes', minus: 'Pas de chance : armes moins rares, moins de clés',
            apply: p => { p.album = true; p.vign = 0; p.unlucky = true; } },
  lou: { name: 'Lou', icon: '🎮', body: '#a8307a', hair: '#7a4b2a', band: '#ff6b9a', letter: 'L', // comme Lou Prems : longs cheveux châtain → blond, débardeur magenta, jean, grand sourire
            skin: '#f3c9a8', longHair: ['#7a4b2a', '#e2b877'], legs: '#3d4a6b', eyes: 'laugh', mouth: 'open', noBelt: true,
            fam: 'calin', fb: { name: "Trop d'amour", lv: ["un cœur ramassé en trop libère une onde d'amour qui repousse les trolls", "l'onde blesse aussi", "un coup annulé (talent, Jake) ou encaissé par un câlin libère aussi l'onde"] },
            talent: 'Cœur d\'artichaut', base: '+1 cœur max. Un cœur ramassé en trop devient ½ cœur max, rempli tout de suite.', up1: 'le premier coup de chaque étage est annulé', up2: 'un cœur en trop donne 1 cœur max entier', minus: 'Tes armes gagnent 25 % d\'XP en moins',
            apply: p => { p.maxHp += 2; p.hp += 2; p.louHeart = true; p.xpK = 0.75; } },
  zato: { name: 'Zato', icon: '💳', body: '#2d6a4f', hair: null, band: '#ffd93d', letter: 'Z', // comme Zato le marchand : tête ronde bleu Discord, grands yeux blancs, tablier vert ¤
            skin: '#5865f2', bodyText: '¤', eyes: 'bot', noBelt: true,
            fam: 'biz', fb: { name: "Investisseur", lv: ["intérêts : +5 % de ta poche à chaque salle nettoyée (10 au plus)", "ton dash lance une pièce (1 Narouuuz) qui frappe plus fort quand tu es riche", "touché : pile ou face. Pile, tu ne perds pas tes Narouuuz"] },
            talent: 'Coinflip', base: '30 Narouuuz au départ. +1 % de dégâts tous les 2 Narouuuz en poche (jusqu\'à +50 % à 100).', up1: 'paliers de richesse : 30 → chaque troll éliminé lâche 1 Narouuuz de plus ; 60 → tes coups éclaboussent autour ; 100 → tes tirs traversent un troll', up2: '+1 % de cadence tous les 4 Narouuuz en poche (jusqu\'à +25 %)', minus: 'Touché : il perd 5 Narouuuz pour de bon',
            apply: p => { p.coins += 30; p.zatoCash = true; } },
};
const CHAR_KEYS = Object.keys(CHARS);
let charKey = store.get('nns-char') || 'naru'; if (!CHARS[charKey]) charKey = 'naru';
const CH = () => CHARS[(P && P.char) || charKey] || CHARS.naru;
const charOk = k => k === 'naru' || unlocked('char', k);
// bonus de famille (déc. 2026) : chaque potichat sauvé de la famille du perso joué fait monter son bonus (3 niveaux)
const famLv = (k = P && P.char) => (P && CHARS[k] && P.char === k ? Math.min(3, famN(CHARS[k].fam)) : 0);
const talentLines = (c, lvl = 2) => [['base', c.base], ...(lvl >= 1 ? [[c.up2 ? 'Power-up 1' : 'Chaque power-up', c.up1]] : []), ...(lvl >= 2 && c.up2 ? [['Power-up 2', c.up2]] : [])];
const albumMax = () => [70, 55, 40][P.talent || 0] || 40; // VinsGecko : 70, puis 55, puis 40 vignettes
const zatoTier = () => !P.zatoCash || !P.talent ? 0 : P.coins >= 100 ? 3 : P.coins >= 60 ? 2 : P.coins >= 30 ? 1 : 0; // paliers de richesse (après le power-up 1)
const zatoDmgK = () => (P && P.zatoCash ? 1 + Math.min(P.coins, 100) / 200 : 1);
// Naru remplace le perso joué quand celui-ci est aussi un boss, un PNJ ou un potichat. who : qui est remplacé.
// lines : l'échange de blagues dans le chat, [texte, auteur] ; title/sub : bandeau du boss.
const SWAP = {
  julien: { boss: 'julien', poti: 'Julien', title: 'NARU (dans la voiture de Julien)', sub: '« Le 1v1, ça fait 2 mois que tu le réclames, fiston. »',
    lines: [['Naru ?? Qu\'est-ce que tu fais dans MA voiture ?', 'Julien'], ['Tu voulais un 1v1. Le voilà, ton 1v1.', 'Naru'], ['T\'as même pas le permis !', 'Julien'], ['J\'ai le permis Croquette League. Catégorie B comme Boost.', 'Naru']] },
  lola: { boss: 'lolap', poti: 'Lolaptite', title: 'NARU (avec la perruque de Lolaptite)', sub: '« Je suis modo aussi, j\'ai le marteau. Enfin, la perruque. »',
    lines: [['Naru… c\'est MA perruque ?', 'Lola'], ['C\'est un prêt. Comme le marteau.', 'Naru'], ['Rends le marteau.', 'Lola'], ['…BAN.', 'Naru'], ['tu peux pas ban la modo KEKW', 'Julien']] },
  vins: { poti: 'VinsGecko', lines: [['Où est passé VinsGecko ?', 'Naru'], ['Je suis là. Je joue. C\'est moi le perso.', 'VinsGecko'], ['Ah. Qui va ranger la collection ?', 'Naru'], ['Touche pas aux figurines.', 'VinsGecko']] },
  lou: { npc: 'lou', title: 'Naru Prems', lines: [['Attends… c\'est MOI qui fais la demande, normalement.', 'Lou'], ['Pas aujourd\'hui. Aujourd\'hui c\'est Naru Prems.', 'Naru'], ['T\'es à genoux depuis 10 minutes, ça va ?', 'Lou'], ['Je suis coincé. Aide-moi à me relever et dis oui.', 'Naru']] },
  zato: { boss: 'zato', npc: 'zato', title: 'NARU, MARCHAND PAR INTÉRIM', sub: '« Zato joue ? Alors c\'est moi qui tiens la caisse. En retard. »',
    lines: [['La boutique ouvre à 9 h. Il est 9 h 47.', 'Zato'], ['Nindô n°1 : arriver en retard, même à l\'ouverture.', 'Naru'], ['Et les prix ?', 'Zato'], ['J\'ai tout mis à 31 €. Comme le Comté.', 'Naru'], ['!honteux', 'cocoline99']] },
};
const swapOf = () => (P && P.char && P.char !== 'naru' ? SWAP[P.char] : null);
const swapBoss = type => { const sw = swapOf(); return sw && sw.boss === type ? sw : null; };
const swapNpc = n => { const sw = swapOf(); return sw && sw.npc === n ? sw : null; };
let talkQ = []; // échanges de répliques : une toutes les 1,6 s dans le chat
function talk(lines) { if (!lines) return; let t = 0.3; for (const [txt, who] of lines) { talkQ.push({ t, txt, who }); t += 1.6; } }
function updateTalk(dt) { for (const q of talkQ) q.t -= dt; while (talkQ.length && talkQ[0].t <= 0) { const q = talkQ.shift(); chat(q.txt, q.who); } }

// ---------- OBJECTIF COMMUN (paliers) ----------
// Les potichats sauvés par TOUS les joueurs (parties perdues comprises) s'additionnent sur le serveur.
// Chaque palier débloque du contenu pour tout le monde. Les seuils viennent du serveur (worker/src/index.js),
// le contenu de chaque palier est ici. kind : char (personnage), level, weapon, poti.
const TIERS = [
  { hint: 'Quelqu\'un réclame un 1v1 depuis 2 mois…', items: [['char', 'julien'], ['level', 'lane'], ['weapon', 'ward']] },
  { hint: 'Ça sent les 200 Go… et le samedi soir.', items: [['level', 'gta'], ['weapon', 'batte'], ['poti', 'Tango']] },
  { hint: 'Ne pas énerver. Et pourquoi des moutons ?', items: [['char', 'lola'], ['level', 'glade'], ['weapon', 'pinceau']] },
  { hint: 'Quelqu\'un est sus. Et la cagnotte s\'ouvre.', items: [['level', 'sus'], ['weapon', 'urgence'], ['poti', 'Manonolita']] },
  { hint: 'Une collection qui s\'agrandit… et des trucs à capturer.', items: [['char', 'vins'], ['level', 'pal'], ['weapon', 'palsphere']] },
  { hint: 'Une ville pleine de bugs.', items: [['level', 'nightcite'], ['weapon', 'patch'], ['poti', 'LyricSkipper']] },
  { hint: 'Miaou ?', items: [['level', 'stray'], ['weapon', 'drone'], ['poti', 'Dubeys']] },
  { hint: 'Une manette pour deux… et un mur.', items: [['char', 'lou'], ['level', 'armored'], ['weapon', 'lanceCroq']] },
  { hint: 'Une planète qui ne ressemble à aucune autre.', items: [['level', 'nms'], ['weapon', 'multioutil'], ['poti', 'Foxyes']] },
  { hint: '!honteux… et une carte du monde floue.', items: [['level', 'geo'], ['weapon', 'geopin'], ['weapon', 'honteux'], ['poti', 'Jake (FPTeam)']] },
  { hint: 'Le marchand veut passer de l\'autre côté du comptoir. Câble fourni.', items: [['char', 'zato'], ['weapon', 'cable'], ['poti', 'Giu']] },
  { hint: '1 500 potichats. Ça mérite de l\'or… et un clip.', items: [['weapon', 'clip'], ['gold', 'bandeau']] },
];
const API_BASE = API.replace(/\/scores$/, '');
const comm = { status: 'loading', total: +store.get('nns-comm-total') || 0, tiers: JSON.parse(store.get('nns-comm-tiers') || 'null') || [25, 60, 110, 175, 250, 350, 475, 625, 800, 1000, 1250, 1500] };
// en local, ?palier=N pour tester le contenu débloqué
const TIER_OVERRIDE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]palier=(\d+)/.test(location.search) ? +RegExp.$1 : null;
const tiersDone = () => (TIER_OVERRIDE !== null ? TIER_OVERRIDE : comm.tiers.filter(t => comm.total >= t).length);
function tierOf(kind, key) { return TIERS.findIndex(t => t.items.some(([k, v]) => k === kind && v === key)); }
function unlocked(kind, key) { const i = tierOf(kind, key); return i < 0 || i < tiersDone(); }
function fetchCommunity() {
  fetch(API_BASE + '/community', { cache: 'no-store' }).then(r => r.ok ? r.json() : Promise.reject())
    .then(j => { comm.status = 'ok'; comm.total = j.total; if (Array.isArray(j.tiers)) comm.tiers = j.tiers; store.set('nns-comm-total', comm.total); store.set('nns-comm-tiers', JSON.stringify(comm.tiers)); })
    .catch(() => { comm.status = 'off'; });
}
let runSent = false;
addEventListener('pagehide', () => { // partie abandonnée (onglet fermé, page rechargée) : comptée aussi, sinon le taux de victoire serait gonflé
  if (runSent || !P || !['play', 'pause'].includes(state)) return;
  runSent = true;
  try { navigator.sendBeacon(API_BASE + '/run', new Blob([JSON.stringify(runReport('quit'))], { type: 'text/plain' })); } catch (e) {}
});
const commPts = () => Math.round(Math.min(rescued, 12) * D().commK); // ce que la partie rapporte à l'objectif commun (même calcul que le serveur)
const commTag = d => `🐱 ×${String(d.commK).replace('.', ',')} pour l'objectif commun`;
// Statistiques des parties (déc. 2026) : chaque partie, gagnée, perdue ou abandonnée, est enregistrée sur le serveur
// (difficulté, étage, ce qui a tué Naru, build complet…) pour régler la difficulté. Voir stats.html.
// Détail de la partie (déc. 2026) : tout ce qui sert à équilibrer, en plus des colonnes de base. Envoyé dans « detail ».
// dmg : demi-cœurs perdus par source · fl : par étage (niveau, durée, dégâts, soins, salles, kills) · bf : combats de boss et mini-boss
// wp : armes tenues · buy : achats chez Zato · tal : power-ups de talent pris (p) ou vendus (v) · fam : potichats par famille
let RS = null;
const newRS = () => ({ dmg: {}, fl: [], bf: [], cur: null, wp: [], buy: [], tal: [], heal: 0, hp: null });
function rsFloor() { // étage en cours (créé à l'entrée de l'étage)
  if (!RS) return null;
  let f = RS.fl[RS.fl.length - 1];
  if (!f || f.i !== floorIdx) { f = { i: floorIdx, lv: LV().key, t0: runTime, k0: kills, r0: retard, dmg: 0, heal: 0, rooms: 0 }; RS.fl.push(f); }
  return f;
}
function rsBossEnd(won) { // fin d'un combat de boss ou de mini-boss
  const b = RS && RS.cur; if (!b) return; RS.cur = null;
  RS.bf.push({ n: b.n, k: b.k, f: b.f, t: Math.round(runTime - b.t0), dmg: b.dmg, hp0: b.hp0 / 2, hp1: Math.max(0, P.hp) / 2, won: won ? 1 : 0 });
}
function runDetail() {
  if (!RS) return null;
  const fl = RS.fl.map(f => ({ lv: f.lv, t: Math.round((f.t1 ?? runTime) - f.t0), dmg: f.dmg, heal: f.heal, rooms: f.rooms, kills: (f.k1 ?? kills) - f.k0, retard: Math.floor((f.r1 ?? retard) - f.r0) }));
  const fam = {}; for (const f in FAMILIES) { const n = famN(f); if (n) fam[f] = n; }
  return { dmg: RS.dmg, fl, bf: RS.bf.slice(0, 12), wp: RS.wp.slice(0, 16), buy: RS.buy.slice(0, 20), tal: RS.tal, heal: RS.heal, kills, coins: P.coins || 0, zato: P.zatoBuys || 0,
    items: stats.items || 0, fam, wpPerks: (P.wpPerks || []).slice(0, 8), shield: P.shield || 0, hp: Math.max(0, P.hp) / 2 };
}
function runReport(outcome) {
  if (RS && RS.cur) rsBossEnd(false); // mort ou abandon en plein combat
  const k = P.lastHit || null;
  return { outcome, rescued, difficulty: D().key, time: Math.round(runTime), retard: Math.floor(retard), pid: PID,
    potis: (P.perks || []).map(pc => pc.name), char: P.char || 'naru', weapon: P.unarmed ? null : P.weapon, rar: P.rarity || 0, lvl: wpLevel(P.wpXp),
    floor: floorIdx + 1, level: LV().key, room: room ? room.type : null, killer: outcome === 'dead' && k ? k.name : null, killerKind: outcome === 'dead' && k ? k.kind : null,
    maxHp: P.maxHp / 2, talent: P.talent || 0, detail: runDetail() };
}
function sendRun(outcome = 'dead') { // fin de partie (victoire ou défaite) : les potichats sauvés comptent pour tout le monde
  if (runSent) return; runSent = true;
  fetch(API_BASE + '/run', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(runReport(outcome)) })
    .then(r => r.ok ? r.json() : Promise.reject()).then(j => { comm.status = 'ok'; comm.total = j.total; store.set('nns-comm-total', comm.total); }).catch(() => {});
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
let P, room, floorIdx, fmap, cell, pendingMove, retard, familiars, allies, rescued, kills, chatLog, chatTimer;
let potiQueue = [], levels = [LEVELS[0]], premsFloor = 0, floorCages = [2, 2, 2];
let RC = COLS, RW = W, camX = 0; // largeur de la salle courante (cases / px) et caméra
let zaps = [];
let bubbleTop = null; // voir le dessin des piédestaux
// --- figurines de VinsGecko : posées au sol, elles tirent toutes seules quelques secondes ---
const FIGS = [
  { name: 'Chasseur MH', col: '#d35400', dmg: 0.8, cd: 0.7, spd: 520, r: 5, shot: 'fleche' },
  { name: 'Bionicle', col: '#2980b9', dmg: 0.55, cd: 0.6, spd: 430, r: 6, shot: 'disque', pierce: true },
  { name: 'Gecko collector', col: '#27ae60', dmg: 0.45, cd: 0.38, spd: 600, r: 4, shot: 'langue' },
];
const FIG_MAX = 3, FIG_LIFE = 5, DASH_SPEED = 820;
let slashFx = []; // effets du dash au katana : traînée, images rémanentes, entailles
let figs = [];
let lashes = []; // coups de câble HDMI
let flowers = []; // fleurs du pinceau de Tiny Glade
let waves = [], rings = [], puddles = [], traps = [], bubbles = [], planks = []; // cri, explosions, flaques de thé, manettes posées, bulles de temps
const vinsHere = () => P.perks.some(pc => pc.name === 'VinsGecko'); // VinsGecko sauvé : il veille sur sa collection (+3 s)
function dropFig(x, y) {
  const t = pick(FIGS);
  figs.push({ x: x - 7, y: y - 20, w: 14, h: 20, vx: 0, vy: 0, life: FIG_LIFE + (vinsHere() ? 3 : 0) + (WEAPONS.figurines.figLife || 0), age: 0, cd: 0.3, t, rar: P.rarity });
  while (figs.length > FIG_MAX) figs.shift();
  burst(x, y, t.col, 8, 140, 3);
  if (Math.random() < 0.25) chat(pick(['ATTENTION À MES FIGURINES', 'pas la Bionicle !!', 'elle est en édition limitée celle-là', 'tu la poses DOUCEMENT']), 'VinsGecko');
}
function updateFigs(dt, F) {
  for (const f of figs) {
    f.life -= dt; f.cd -= dt; f.age += dt;
    moveBody(f, dt, Math.min(F.grav, 1400), F.water ? 200 : 900);
    if (f.y > H + 30) f.life = 0;
    if (f.life <= 0 && f.y < H) floatText(cx(f), f.y - 8, 'retour dans la vitrine de VinsGecko', '#00b894', 11);
    if (f.cd > 0) continue;
    let best = null, bd = 380;
    for (const e of room.enemies) { const d = dist(cx(e), cy(e), cx(f), f.y + 4); if (d < bd) { bd = d; best = e; } }
    if (!best) continue;
    f.cd = f.t.cd * (f.t.ward ? WEAPONS.ward.wardRate || 1 : 1); f.dir = cx(best) > cx(f) ? 1 : -1;
    const a = Math.atan2(cy(best) - (f.y + 4), cx(best) - cx(f));
    bullets.push({ x: cx(f), y: f.y + 4, vx: Math.cos(a) * f.t.spd, vy: Math.sin(a) * f.t.spd, dmg: playerDmg() * f.t.dmg * RAR(f.rar).dmg * allyK(), r: f.t.r, life: 1, rot: 0, hits: new Set(), ally: true, fig: f.t.shot, col: f.t.col, pierce: !!f.t.pierce });
  }
  figs = figs.filter(f => f.life > 0);
}
let bullets, ebullets, particles, floats, banner, shake, fade, bossRef, time, retardEvent, stats;
let hitCtx = null; // 'boss' pendant la mise à jour d'un boss (pas d'un mini-boss), 'foe' pendant celle d'un autre ennemi
let hitFoe = null; // qui frappe Naru en ce moment (ennemi, ou { name, kind }) : pour les statistiques (ce qui l'a tué)
const foeInfo = o => !o ? null : o.kind && o.name ? o : { name: o.mini ? o.elite.name : o.boss ? (EDEF[o.type].title || o.type) : (EDEF[o.type].name || o.type), kind: o.mini ? 'mini' : o.boss ? 'boss' : 'troll' };

function newPlayer() {
  return {
    x: 50, y: 0, w: 22, h: 34, vx: 0, vy: 0, onGround: false, facing: 1, canStep: true,
    hp: 6, maxHp: 6, shield: 0, inv: 0, invulnTime: 1, // shield : câlins (2 points par câlin), perdus en premier, jamais soignés
    speed: 250, dmg: 3.5, rate: 1, fireDelay: 0.36, fireCd: 0, weapon: 'shuriken', rarity: 0, perks: [], companions: [],
    slowShots: false, dashDmg: false, retardMul: 1,
    maxJumps: 1, jumps: 0, maxDashes: 1, dashes: 1, dashT: 0, dashCd: 0,
    coins: 0, zatoBuys: 0, keys: 0, bibites: 0, wpXp: 0, coinTally: 0, coinBonus: 0, wpPerks: [], vampK: 0, skin: 'naru', freeze: 0, coyote: 0, jumpBuf: 0, anim: 0,
    shootDir: { x: 1, y: 0 }, swimCd: 0, dropT: 0, silence: 0,
  };
}

const lumOf = hex => { const n = parseInt(hex.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255); };
function talentNext() { // ce que donnera le prochain niveau du talent (bulle du power-up)
  const c = CH(), lvl = (P.talent || 0) + 1;
  return lvl === 1 || !c.up2 ? c.up1 : c.up2;
}
function talentUp() { // power-up pris sur le piédestal d'un boss (déc. 2026 : la montée n'est plus automatique)
  const c = CH(), from = (P.talent || 0) + 1; let txt = talentNext(); P.talent = from;
  if (RS) RS.tal.push('p' + (floorIdx + 1));
  const lvl = P.talent;
  if (P.char === 'naru') { if (lvl === 1) { P.zone = true; P.zoneHits = 0; P.zoneLv = 0; } else { P.master = true; P.msT = MASTER_CD; } } // Maître d'armes (11/12/2026) : Dans la zone, puis Coup de maître
  else if (P.char === 'julien') { if (lvl === 1) P.jet = true; else { P.fly = true; const x = P.maxJumps - 2; if (x > 0) { P.maxDashes += x; P.dashes += x; txt += ` (tes ${x} saut${x > 1 ? 's' : ''} en plus devien${x > 1 ? 'nent' : 't'} des dashs)`; } } } // en vol, un saut en plus ne sert plus
  else if (P.char === 'lola') { if (lvl === 1) P.elemK = 1.5; else P.elemP = 0.3; }
  else if (P.char === 'lou') { if (lvl === 1) P.louGuard = P.louReady = true; }
  burst(cx(P), cy(P), '#ffd93d', 30, 280); shake = Math.max(shake, 5);
  floatText(cx(P), P.y - 40, `⭐ Talent niveau ${from} → ${from + 1}`, '#ffd93d', 16, 2.5);
  const t1 = `⭐ Talent « ${c.talent} » : niveau ${from} → ${from + 1}`, t2 = 'Nouveau : ' + txt + '  ·  détail complet à la pause';
  showBanner(t1, t2, '#ffd93d', readTime(t1, t2) + 1, true);
  chat(pick(['LE TALENT MONTE', 'il a pris le power-up', 'pas vendu sur Vinted, respect']));
}

function startGame() {
  if (!charOk(charKey)) charKey = 'naru';
  P = newPlayer(); P.char = charKey; P.unarmed = true; CH().apply(P); applyMastery(); rollRunTop(); // l'arme vient du Potichapon (salle de départ) // remet les armes à leurs valeurs d'origine
  floorIdx = 0; retard = 0; familiars = []; allies = []; rescued = 0; kills = 0;
  potiQueue = shuffle(POTICHATS.filter(pc => unlocked('poti', pc.name))); // le potichat du perso joué peut apparaître aussi (sinon sa famille serait désavantagée)
  zatoBeaten = false; propHinted = new Set();
  rollPlanet(); // No Naru's Sky : nouvelle planète
  levels = shuffle(LEVELS.filter(l => unlocked('level', l.key))).slice(0, RUN_FLOORS);
  premsFloor = randi(0, RUN_FLOORS - 1); // la salle de Lou Prems : une seule fois par partie, à un étage au hasard
  floorCages = POTI_CAGES.slice(); // 3-3-2 dans tous les modes
  runTime = 0; entry = null; runSent = false; RS = newRS();
  decoy = null; chatLog = []; chatTimer = 2; bombs = []; bullets = []; ebullets = []; particles = []; floats = []; zaps = []; figs = []; waves = []; rings = []; puddles = []; flowers = []; traps = []; bubbles = []; planks = [];
  banner = null; bannerNext = null; shake = 0; fade = 1; time = 0; retardEvent = 90;
  stats = { items: 0, plants: 0 };
  state = 'play';
  startFloor();
  chat('ON EST LIVE ! Bienvenue les Potichats <3', 'Naru'); talkQ = [];
  if (P.char !== 'naru') { chat(pick([`aujourd'hui c'est ${CH().name} aux manettes ?!`, `${CH().name} en jeu, Naru en spectateur`, `GL ${CH().name} !`])); }
  if (swapOf() && swapOf().poti && !swapOf().boss) talk(swapOf().lines); // VinsGecko : l'échange dès le début
  if (P.album) { const pc = potiQueue.shift(); if (pc) { pc.apply(P); P.perks.push(pc); P.bonusPoti = 1; allies.push({ name: pc.name, col: pc.col, x: cx(P), y: cy(P), cd: 1, mute: true }); chat(`première vignette de l'album : ${pc.name} (« ${pc.perk} »)`, 'VinsGecko'); } } // VinsGecko : hors objectif commun
  // le Potichapon tourne tout seul, au milieu de l'écran ; le perso l'attend juste devant, sans pouvoir bouger
  room.gacha = { x: W / 2 + 40, y: (ROWS - 1) * TILE, t: 0, st: 'spin', k: pick(startPool()), lines: shuffle(GACHA_LINES.slice()).slice(0, 2) };
  P.x = W / 2 - 60 - P.w / 2; P.facing = 1; P.safe = { x: P.x, y: P.y }; camX = clamp(cx(P) - W * 0.42, 0, RW - W); familiars.forEach(f => { f.x = P.x; f.y = P.y; });
}

// ---------- plan de l'étage : une grille de salles reliées, façon labyrinthe ----------
// Portes à gauche/droite (au sol), trappes dans le sol (on descend avec S) et ouvertures au plafond
// (on y monte par un escalier de plateformes). Plusieurs chemins mènent au boss ; on peut revenir en arrière.
const MAP_W = 7, MAP_H = 5, ROOMS_PER_FLOOR = 12, CHESTS_PER_FLOOR = 3; // cages garanties : POTI_CAGES, étage par étage (8 en tout) ; + parfois une cage en salle au trésor (15 %) ou dans un coffre (7 %)
const DIRS = { L: [-1, 0, 'R'], R: [1, 0, 'L'], U: [0, -1, 'D'], D: [0, 1, 'U'] };
const ckey = (x, y) => x + ',' + y;
const ROOM_SIGN = { shop: { txt: '¤ ZATO', col: '#ffd93d' }, treasure: { txt: '★ TRÉSOR', col: '#7fd8ff' }, naroue: { txt: '◎ NAROUE', col: '#ff8ad8' }, cles: { txt: '⚷ CLÉ', col: '#f9ca24' }, defi: { txt: '⚔ RAID', col: '#ff9f43' }, elite: { txt: '✪ MINI-BOSS', col: '#ff7f50' }, temps: { txt: '🎯 STAND DE TIR', col: '#f5f6fa' }, prems: { txt: '♥ LOU PREMS', col: '#ff6b9a' }, boss: { txt: '☠ BOSS', col: '#ff5c5c' }, start: { txt: '▶ DÉPART', col: '#7bed9f' } };
// salle de la clé vidée : plus d'icône ni de panneau, c'est une salle comme les autres
const keyGone = c => c.type === 'cles' && !!c.room && c.room.pedestals.every(p => p.taken);
const roomDone = c => keyGone(c) || (c.type === 'defi' && !!c.room && !!c.room.waveDone) || (c.type === 'elite' && !!c.room && !!c.room.eliteDone) || (c.type === 'temps' && !!c.room && !!c.room.timeDone); // clé prise / défi réussi / élite vaincu / salle du temps jouée
const roomSign = c => (c && !roomDone(c) ? (c.type === 'temps' ? FUN_INFO[c.fun || 'cibles'] : ROOM_SIGN[c.type]) : null);
const neighbor = (c, d) => fmap.cells[ckey(c.x + DIRS[d][0], c.y + DIRS[d][1])];
function mapDistances(cells, start) {
  for (const c of Object.values(cells)) c.d = Infinity;
  start.d = 0; const q = [start];
  while (q.length) { const c = q.shift(); for (const d in DIRS) if (c.doors[d]) { const n = cells[ckey(c.x + DIRS[d][0], c.y + DIRS[d][1])]; if (n.d > c.d + 1) { n.d = c.d + 1; q.push(n); } } }
}
function genFloorMap() {
  for (let tries = 0; tries < 200; tries++) {
    const cells = {};
    const mk = (x, y) => (cells[ckey(x, y)] = { x, y, doors: { L: false, R: false, U: false, D: false }, type: 'combat', room: null, seen: false, visited: false });
    const start = mk(3, 2), list = [start];
    for (let guard = 0; list.length < ROOMS_PER_FLOOR && guard < 3000; guard++) {
      const from = pick(list), dk = pick(['L', 'R', 'L', 'R', 'U', 'D']); // plus de couloirs horizontaux que de puits
      const [dx, dy, back] = DIRS[dk], nx = from.x + dx, ny = from.y + dy;
      if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || cells[ckey(nx, ny)]) continue;
      const around = Object.values(DIRS).filter(([ax, ay]) => cells[ckey(nx + ax, ny + ay)]).length;
      if (around > 1 && Math.random() < 0.55) continue; // surtout des branches, mais des salles voisines pour les boucles
      const c = mk(nx, ny); from.doors[dk] = true; c.doors[back] = true; list.push(c);
    }
    if (list.length < ROOMS_PER_FLOOR) continue;
    mapDistances(cells, start);
    const ends = list.filter(c => c !== start && Object.values(c.doors).filter(Boolean).length === 1).sort((a, b) => b.d - a.d);
    if (ends.length < 3 || ends[0].d < 4) continue;
    const boss = ends[0]; boss.type = 'boss';
    // lieux clés : de préférence au bout des branches
    const pool = ends.slice(1).concat(shuffle(list.filter(c => c !== start && c !== boss && !ends.includes(c) && c.d >= 2)));
    ['shop', 'treasure', 'naroue', 'cles', 'temps', ...(floorIdx === premsFloor ? ['prems'] : [])].forEach((t, i) => { if (pool[i]) pool[i].type = t; }); // 20/12/2026 : la salle de jeu remplace le raid
    { let tc = list.find(c => c.type === 'temps'); if (!tc) { tc = pool.find(c => c.type === 'combat') || list.find(c => c.type === 'combat' && c !== start); if (tc) tc.type = 'temps'; } if (tc) tc.fun = FUN_OF_LEVEL[LV().key] || 'cibles'; } // une par étage, celle du niveau
    if (Math.random() < 0.6) { const el = pool.find(c => c.type === 'combat'); if (el) el.type = 'elite'; } // salle élite : rare, une par étage au plus
    start.type = 'start';
    // coffres et cages : seulement dans quelques salles de combat (pas une cage par salle)
    const fights = shuffle(list.filter(c => c.type === 'combat'));
    for (let k = 0; k < (floorCages[floorIdx] ?? 1); k++) if (fights.length) { const c = fights[k % fights.length]; c.cage = (c.cage || 0) + 1; } // une cage par salle (deux dans la même s'il manque de salles de combat)
    shuffle(fights.slice()).slice(0, CHESTS_PER_FLOOR).forEach(c => { c.chest = true; });
    // boucles : quelques passages en plus entre salles voisines (jamais vers le boss) = plusieurs chemins
    for (const c of list) for (const d of ['R', 'D']) {
      const n = cells[ckey(c.x + DIRS[d][0], c.y + DIRS[d][1])];
      if (n && !c.doors[d] && c !== boss && n !== boss && Math.random() < 0.6) { c.doors[d] = true; n.doors[DIRS[d][2]] = true; }
    }
    mapDistances(cells, start);
    let edges = 0; for (const c of list) edges += c.doors.R + c.doors.D;
    if (edges - list.length + 1 < 2 || boss.d < 3) continue; // au moins 2 chemins alternatifs, boss loin du départ
    return { cells, start, boss };
  }
  throw new Error('plan d\'étage impossible');
}
function revealAround(c) {
  c.visited = c.seen = true;
  for (const d in DIRS) if (c.doors[d]) neighbor(c, d).seen = true;
}
function goRoom(dir) {
  const n = neighbor(cell, dir); if (!n) return;
  cell = n; enterRoom(DIRS[dir][2]);
}
function nextFloor() {
  if (floorIdx === levels.length - 1) { const f = rsFloor(); if (f) { f.t1 = runTime; f.k1 = kills; f.r1 = retard; } state = 'win'; sendRun('win'); banner = null; bannerNext = null; chat('CÂLIN COLLECTIF', 'Lolaptite'); entry = { active: false, name: store.get('nns-pseudo') || '', err: null, sending: false, result: null }; submitScore(true); return; }
  const f = rsFloor(); if (f) { f.t1 = runTime; f.k1 = kills; f.r1 = retard; }
  floorIdx++; startFloor();
}

function startFloor() {
  fmap = genFloorMap(); cell = fmap.start; pendingMove = null;
  P.revUsed = false; // ctarwen : de nouveau disponible
  P.louReady = !!P.louGuard; // Lou (power-up 1) : le premier coup de l'étage est annulé
  if (floorIdx > 0) {
    if (P.floorHeart) P.hp = Math.min(P.maxHp, P.hp + 1); // Saucisson Normand : ½ cœur soigné (avant le 11/12/2026 : +1 cœur max par étage)
    const c = famN('calin'); if (c >= 2) P.shield = Math.max(P.shield, c >= 3 ? 4 : 2); // famille Câlin : on RECHARGE jusqu'à 1 (2) câlin(s), sans cumul d'un étage à l'autre (11/12/2026)
  }
  enterRoom();
  showBanner(LV().name, ['Étage 1/3 — explorer ne coûte presque rien, c\'est face au boss que le retard file', 'Étage 2/3 — les trolls ont pris du niveau, le boss encore plus', 'Étage 3/3 — dernière ligne droite avant le BFO'][floorIdx], '#fff');
}

// from : côté par lequel on entre dans la salle ('L', 'R', 'U' = par le plafond, 'D' = par la trappe du sol)
function enterRoom(from) {
  if (P && P.unarmed && room && room.gacha) gachaGive(room.gacha); // parti trop vite : l'arme suit quand même
  decoy = null;
  if (!cell.room) cell.room = genRoom(cell.type, LV(), cell);
  room = cell.room; RC = room.cols; RW = RC * TILE;
  familiars = familiars.filter(f => !f.temp); // Kyubi et Biscuit restent dans leur salle
  const firstVisit = !cell.visited; revealAround(cell);
  if (RS && firstVisit) { const f = rsFloor(); if (f) f.rooms++; }
  if (RS && !RS.cur && room.enemies) { const b = room.enemies.find(e => e.boss && !e.dead); if (b && P) { const fi = foeInfo(b); RS.cur = { n: fi.name, k: fi.kind, f: floorIdx + 1, t0: runTime, hp0: P.hp, dmg: 0 }; } } // combat de boss ou de mini-boss
  lashes = []; if (P) { P.echoQ = []; P.heli = null; }
  bullets = []; ebullets = []; particles = []; zaps = []; figs = []; waves = []; rings = []; puddles = []; flowers = []; trailPts = []; slashFx = []; traps = []; bubbles = []; planks = []; bombs = [];
  const floorY = (ROWS - 1) * TILE - P.h;
  P.vx = 0; P.vy = 0;
  if (room.type === 'boss' && room.enemies.some(e => e.boss && !e.dead)) P.inv = Math.max(P.inv || 0, 1.5); // 11/12/2026 : 1,5 s d'invincibilité en entrant chez le boss (Naru clignote)
  if (from === 'R') { P.x = RW - 45 - P.w; P.y = floorY; }
  else if (from === 'U') { P.x = (room.up + 1.5) * TILE - P.w / 2; P.y = TILE + 2; P.vy = 120; }
  else if (from === 'D') { P.x = (room.down + 2) * TILE - P.w / 2; P.y = floorY; P.vy = -380; } // on surgit de la trappe
  else { P.x = 45; P.y = floorY; }
  P.safe = from === 'U' ? { x: P.x, y: 3 * TILE - P.h } : { x: P.x, y: from === 'D' ? floorY : P.y };
  camX = clamp(cx(P) - W * 0.42, 0, RW - W);
  familiars.forEach(f => { f.x = P.x; f.y = P.y; });
  fade = firstVisit ? 0.8 : 0.5; P.inv = Math.max(P.inv, 1);
  room.enemies.forEach(e => { if (e.boss) e.t = 2.2; e.lastHurt = time; });
  const fight = room.enemies.length && ['combat', 'elite', 'defi', 'temps', 'boss'].includes(room.type);
  if (fight && P.entrySlow && firstVisit) { P.foeSlowT = 3 * ctrlK(); floatText(cx(P), P.y - 44, 'quart d\'heure béarnais…', '#fdcb6e', 13); }
  P.jakeReady = !!(P.jake && fight); // boss compris // Jake (FPTeam) : une caresse par salle
  P.roomHit = false; // Bits
  if (room.type === 'shop' && firstVisit && P.speculoos) { // Giu : le stand de speculoos
    if (P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 2); floatText(cx(P), P.y - 56, 'Speculoos offert par Giu : +1 ♥', '#c8a165', 13); } else floatText(cx(P), P.y - 56, 'Speculoos offert par Giu (tu as déjà tous tes cœurs)', '#c8a165', 12);
  }
  if (firstVisit && room.type === 'combat' && P.guestsUntil !== undefined && floorIdx <= P.guestsUntil) { // bague : les invités débarquent
    for (let k = 0; k < 2; k++) { const e = spawnEnemy(room, pick(LV().enemies)); giveTrait(e); e.lastHurt = time; if (dist(cx(e), cy(e), cx(P), cy(P)) < 340) { e.x = clamp(cx(P) + 400 * (cx(P) < RW / 2 ? 1 : -1), 3 * TILE, RW - 4 * TILE); } }
    if (Math.random() < 0.5) chat(pick(['les invités sont là', 'qui a invité les trolls ??', 'le mariage dégénère']), 'Lou Prems');
  }
  if (fight && P.blackoutNext && room.type !== 'boss') { P.blackoutNext = false; room.blackout = 9999; room.blackoutTxt = '📶✖  CONNEXION POURRIE'; chat('ça lag de ouf', 'Tonewa2020'); }
  if (fight && P.roomBuffNext) { P.roomBuffNext = false; P.roomBuff = 1.25; floatText(cx(P), P.y - 30, 'beignets de poulpe : +25 % !', '#e67e22', 13); }
  for (const e of room.enemies) { // pas de troll sur Naru à l'entrée : on garde le même nombre, mais plus loin
    if (e.boss || EDEF[e.type].nest) continue;
    for (let k = 0; k < 25 && dist(cx(e), cy(e), cx(P), cy(P)) < 340; k++) {
      const t = spawnEnemy(room, e.type); room.enemies.pop();
      e.x = e.hx = t.x; e.y = e.hy = t.y; e.vx = e.vy = 0;
    }
  }
  if (firstVisit && room.type === 'combat' && room.enemies.length && Math.random() < CAT_CHANCE) roomCat(); // 1 salle de trolls sur 10
  if (firstVisit && room.props && room.props.length && !propHinted.has(LV().key)) { propHinted.add(LV().key); chat(pick(PROPS[LV().key].hint)); }
  if (room.npc) zatoGreet();
  if (room.type === 'shop') { // le temps s'arrête chez le marchand
    if (firstVisit) showBanner(`⏸ CHEZ ${room.npc ? room.npc.name.toUpperCase() : 'ZATO'}, LE TEMPS EST OFFERT`, 'Il a revendu l\'horloge du stream sur Vinted : ton retard ne bouge plus tant que tu fais tes courses. C\'est bien la seule chose gratuite ici.', '#ffd93d', 5);
    else floatText(cx(P), P.y - 40, '⏸ retard figé (horloge vendue)', '#ffd93d', 13);
  }
  if (room.type === 'naroue') { // le temps s'arrête aussi devant la roue
    if (firstVisit) showBanner('⏸ LA NAROUE TOURNE, LE TEMPS NON', 'Tout le chat retient son souffle devant la roue : ton retard est figé. Et quoi qu\'elle tire, elle n\'y touchera pas.', '#ff8ad8', 5);
    else floatText(cx(P), P.y - 40, '⏸ retard figé (le chat regarde la roue)', '#ff8ad8', 13);
  }
  if (room.lou && firstVisit) louEnter();
  if (room.type === 'temps' && room.timeT === undefined && room.fun && room.fun !== 'cibles') funEnter();
  else if (room.type === 'temps' && room.timeT === undefined) {
    room.timeMax = tirTime(room.enemies.length); room.timeT = room.timeMax; room.graceT = 2.5; // chrono calculé à l'entrée : selon l'arme tenue
    const t1 = '🎯 STAND DE TIR', s1 = `${room.enemies.length} cibles en ${room.timeMax} s${TIR_K[P.weapon] ? ' (bonus d\'arme)' : ''} · retard figé`; // court : le bandeau disparaît avec le délai de grâce, pour voir le chrono (11/12/2026)
    showBanner(t1, s1, '#f5f6fa', room.graceT, false, true);
    chat(pick(['LE STAND DE TIR', 'aim test', 'montre-nous ton aim', 'go go go', 'il va tout rater KEKW']));
  }
  if (room.type === 'elite' && firstVisit) {
    const el = room.enemies.find(o => o.elite);
    if (el) { const t1 = '✪ MINI-BOSS : ' + el.elite.name, s1 = el.elite.desc + '  ·  Optionnel… mais le loot est garanti. Les portes restent fermées jusqu\'à sa chute.'; showBanner(t1, s1, el.elite.col, readTime(t1, s1)); }
    chat(pick(['un mini-boss ?!', 'ça sent le gros loot', 'il a l\'air vénère celui-là', 'GL Naru', 'mini-boss, maxi-loot']));
  }
  if (room.type === 'defi' && room.wave === undefined) {
    room.wave = 0; room.waveT = 2.2;
    showBanner('⚔ RAID DE TROLLS', `${room.waves.length} vagues de trolls débarquent. Les portes restent fermées jusqu'au bout… et le loot est énorme.`, '#ff9f43', 7); banner.defiIntro = true;
    chat(pick(['RAID DE TROLLS', 'ils arrivent en masse là', 'c\'est un piège ??', 'GL Naru, gros loot à la clé']));
  }
  if (room.type === 'boss' && room.enemies.some(e => e.boss)) {
    const d = EDEF[LV().boss], sw = swapBoss(LV().boss);
    showBanner(sw ? sw.title : d.duoTitle || d.title, sw ? sw.sub : d.duoSub || d.sub, '#ff5c5c'); if (sw) talk(sw.lines);
    chat(pick(['BOSS !!', 'oh non', 'on y croit', 'GL Naru', 'je sens le !honteux arriver']));
    if (floorIdx === 0) chat('tout le BFO attend : le retard file pendant le boss', 'Lolaptite'); else if (!P.rarity) chat(pick(['avec une commune ? courage', 'il a exploré au moins ?', 'j\'espère qu\'il a du stuff']));
  } else if (firstVisit && room.type === 'treasure') chat(pick(['oh une salle au trésor', 'LOOT', 'ça brille là-dedans']));
  else if (firstVisit && room.type === 'cles') chat(pick(['une clé !', 'le serrurier est passé', 'va falloir trouver un coffre']));
}
const WATER = () => !!LV().water;

// ---------- génération de salle ----------
// ---------- relief des salles de combat et de défi ----------
// sol à étages reliés par des escaliers (plus de trous), plafond qui descend par endroits, corniches aux murs,
// murs flottants (dans le style du niveau), quelques plateformes et des tremplins.
function buildTerrain(r, g, RC, doors, nearDoor, plat) {
  const gh = Array(RC).fill(1), ch = Array(RC).fill(1); // hauteur du sol / épaisseur du plafond (en cases)
  const edge = x => x < 6 || x >= RC - 6 || nearDoor(x);
  // 1) la salle est découpée en mini-salles (2 à 4) sans chargement : chacune a son propre relief,
  //    et elles sont séparées par des cloisons percées ou des murets (posés plus bas, une fois le plafond connu).
  const N = clamp(Math.round((RC - 2) / 17), 2, 4), areas = [];
  for (let i = 0, x = 1; i < N; i++) {
    const w = i === N - 1 ? RC - 1 - x : Math.round((RC - 2 - (N - 1)) / N) + randi(-2, 2);
    areas.push({ x0: x, x1: x + w - 1 }); x += w + 1;
  }
  const KINDS = shuffle(['colline', 'vallee', 'plateau', 'escalier', 'tours', 'bosses']);
  areas.forEach((a, i) => {
    a.kind = KINDS[i % KINDS.length];
    const c = (a.x0 + a.x1) / 2, H = randi(3, 5), pw = randi(1, 3), dir = Math.random() < 0.5 ? 1 : -1;
    for (let x = a.x0; x <= a.x1; x++) {
      let h = 0;
      if (a.kind === 'colline') h = Math.max(0, H - Math.max(0, Math.abs(x - c) - pw));
      else if (a.kind === 'vallee') h = Math.min(H - 1, Math.max(0, Math.round(Math.abs(x - c)) - pw));
      else if (a.kind === 'plateau') h = randi(0, 0) + Math.min(2, H - 2);
      else if (a.kind === 'escalier') h = Math.min(H, Math.max(0, (dir > 0 ? x - a.x0 : a.x1 - x) - 3));
      else if (a.kind === 'bosses') h = Math.max(0, 2 - Math.min(Math.abs(x - (a.x0 + (a.x1 - a.x0) * 0.3)), Math.abs(x - (a.x0 + (a.x1 - a.x0) * 0.7))) + 1);
      gh[x] = edge(x) ? 1 : 1 + Math.round(h); // 'tours' : sol plat, tout se passe en hauteur
    }
  });
  for (let i = 0; i + 1 < N; i++) { const xd = areas[i].x1 + 1; gh[xd] = Math.min(gh[xd - 1], gh[xd + 1]); }
  // jamais de marche de plus d'une case : partout des escaliers, aucune falaise
  for (let x2 = 2; x2 < RC - 1; x2++) gh[x2] = Math.min(gh[x2], gh[x2 - 1] + 1);
  for (let x2 = RC - 3; x2 > 0; x2--) gh[x2] = Math.min(gh[x2], gh[x2 + 1] + 1);
  for (let x2 = 1; x2 < RC - 1; x2++) for (let k = 0; k < gh[x2]; k++) g[ROWS - 1 - k][x2] = 1;
  const yMain = ROWS - Math.max(...gh.slice(2, RC - 2)) - 3; // passerelle principale : 3 cases au-dessus du sommet de la colline
  // 2) plafond : il descend par endroits (jamais au-dessus des portes ni de l'ouverture du plafond)
  for (let x2 = randi(4, 9); x2 < RC - 4; ) {
    const len = randi(3, 9), depth = randi(2, 4);
    if (Math.random() < 0.55) for (let k = 0; k < len && x2 + k < RC - 3; k++) { if (!nearDoor(x2 + k) && !areas.some((a, i) => i + 1 < N && Math.abs(a.x1 + 1 - (x2 + k)) < 2)) { ch[x2 + k] = depth - (k === 0 || k === len - 1 ? 1 : 0); for (let y = 1; y < ch[x2 + k]; y++) g[y][x2 + k] = 1; } }
    x2 += len + randi(2, 8);
  }
  // 2 bis) entre deux mini-salles : une cloison percée (ouverture au sol + passage de la passerelle) ou un muret à sauter
  r.areas = areas; r.dividers = [];
  for (let i = 0; i + 1 < N; i++) {
    const xd = areas[i].x1 + 1, G = ROWS - gh[xd];
    if (nearDoor(xd) || nearDoor(xd - 1) || nearDoor(xd + 1)) continue;
    if (Math.random() < 0.55 && G - 4 > yMain + 1) { // cloison : plafond → sol, sauf le passage du sol (3 cases) et celui de la passerelle
      for (let y = ch[xd]; y <= G - 4; y++) if (y < yMain - 3 || y > yMain) g[y][xd] = 1;
      g[yMain][xd] = 2;
      r.dividers.push({ x: xd, kind: 'cloison' });
    } else { // muret de 2 cases : on saute par-dessus ; les trolls qui marchent font demi-tour
      g[G - 1][xd] = 1; g[G - 2][xd] = 1; gh[xd] += 2;
      r.dividers.push({ x: xd, kind: 'muret' });
    }
  }
  const nearDiv = (x, d) => r.dividers.some(o => Math.abs(o.x - x) < d);
  // 3) corniches qui sortent des murs, à mi-hauteur (la salle n'est plus un rectangle)
  for (const side of [1, RC - 2]) if (Math.random() < 0.6) {
    const y0 = randi(4, 7), hh = randi(2, 4), w = randi(1, 3);
    for (let y = y0; y < y0 + hh; y++) for (let k = 0; k < w; k++) g[y][side === 1 ? 1 + k : RC - 2 - k] = 1;
  }
  // 4) murs immobiles qui lévitent
  const walls = [];
  for (let t = 0, n = randi(1, N); t < 40 && walls.length < n; t++) {
    const w = randi(1, 3), hh = w === 1 ? randi(3, 4) : randi(1, 3), wx = randi(12, RC - 14);
    let lo = ROWS; for (let k = -1; k <= w; k++) lo = Math.min(lo, ROWS - gh[wx + k]);
    const bottom = lo - randi(4, 6), top = bottom - hh + 1;
    if (top <= Math.max(...ch.slice(wx - 1, wx + w + 1)) + 2) continue;
    if (walls.some(o => Math.abs(o.x - wx) < 7) || nearDiv(wx, 4) || nearDiv(wx + w, 4)) continue;
    if (top <= yMain + 1 && bottom >= yMain - 5) continue; // ni sur la passerelle principale, ni sur la haute
    let ok = true; for (let k = -1; k <= w; k++) if (nearDoor(wx + k)) ok = false;
    if (!ok) continue;
    for (let y = top; y <= bottom; y++) for (let k = 0; k < w; k++) g[y][wx + k] = 1;
    walls.push({ x: wx, w, top, bottom });
  }
  // 5) parcours en hauteur, pour traverser la salle sans toucher le sol :
  //    - passerelle principale à hauteur fixe (3 cases au-dessus du sommet de la colline), d'un bout à l'autre, trous de 2 à 3 cases ;
  //    - marches d'accès depuis les creux (3 cases de montée au plus entre deux marches) ;
  //    - passerelle haute, 3 cases plus haut, au-dessus des trous de la principale.
  //    Saut : ~4 cases de haut, ~6 de long ; les plateformes se traversent par en dessous.
  const free = (x0, y, len) => { for (let k = 0; k < len; k++) { const xx = x0 + k; if (xx < 1 || xx >= RC - 1 || g[y][xx] || g[y - 1][xx] || g[y - 2][xx] || y - 2 < ch[xx] || y > ROWS - gh[xx] - 3) return false; } return true; }; // jamais à moins de 3 cases du sol (ni dans une pente)
  const upCols = (x0, len) => r.up !== null && r.up !== undefined && x0 + len > r.up - 3 && x0 < r.up + 7; // l'escalier du plafond a déjà les siennes
  const main = [];
  for (let x = randi(2, 3); x < RC - 4; ) {
    let len = Math.min(randi(4, 7), RC - 2 - x);
    while (len >= 3 && !(free(x, yMain, len) && !upCols(x, len))) len--;
    if (len >= 3) { plat(x, yMain, len); main.push({ x, len }); x += len + randi(2, 3); }
    else x++;
  }
  let lastAccess = -99;
  for (let i = 0; i <= main.length; i++) { // accès : dans un trou de la passerelle (ou avant la première), au plus tous les ~10 cases
    const gx = i === 0 ? (main[0] ? main[0].x - 2 : 4) : i === main.length ? main[i - 1].x + main[i - 1].len + 1 : Math.round((main[i - 1].x + main[i - 1].len + main[i].x) / 2);
    if (gx < 2 || gx > RC - 4 || gx - lastAccess < 10) continue;
    const G = ROWS - gh[gx], D = G - yMain;
    if (D <= 3) { lastAccess = gx; continue; } // la colline sert d'accès
    const ys = []; for (let y = G - 3; ; ) { ys.push(y); if (y - yMain <= 3) break; y = Math.max(y - 3, yMain + 3); } // de bas en haut : 3 cases de montée au plus, et 3 cases sous la passerelle
    let okAll = true;
    ys.forEach((y, j) => { const x0 = clamp(gx - 1 + (j % 2 ? 1 : -1), 1, RC - 4); if (!upCols(x0, 3) && free(x0, y, 3)) plat(x0, y, 3); else okAll = false; });
    if (okAll) lastAccess = gx;
  }
  for (let i = 0; i + 1 < main.length; i++) {
    if (Math.random() < 0.3) continue;
    const a = main[i], b = main[i + 1], len = randi(3, 4), x0 = Math.round((a.x + a.len + b.x) / 2 - len / 2);
    if (yMain - 3 >= 4 && !upCols(x0, len) && free(x0, yMain - 3, len)) plat(x0, yMain - 3, len);
  }
  for (const a of areas) if (a.kind === 'tours') { // tours : on grimpe en zigzag au-dessus de la passerelle
    const c = Math.round((a.x0 + a.x1) / 2);
    [yMain - 3, yMain - 6].forEach((y, i) => { const x0 = c + (i % 2 ? 1 : -4); if (y >= 4 && free(x0, y, 3)) plat(x0, y, 3); });
  }
  // 6) plus de tremplins (source de frustration) : la liste reste vide pour le reste du code
  r.springs = [];
  r.gh = gh; r.ch = ch;
}

function updateSprings(dt) {
  if (!room.springs) return;
  const boing = WATER() ? -560 : -1020;
  for (const s of room.springs) {
    s.sq = Math.max(0, s.sq - dt);
    const on = b => b.vy >= 0 && b.x + b.w > s.x + 3 && b.x < s.x + s.w - 3 && b.y + b.h >= s.y - 2 && b.y + b.h <= s.y + 16;
    if (on(P)) {
      P.y = s.y - P.h; P.vy = boing; P.onGround = false; P.coyote = 0; P.jumps = 1; s.sq = 0.25;
      burst(s.x + s.w / 2, s.y, LV().plat, 8, 160, 3); rumble(60, 0.3);
      if (Math.random() < 0.15) chat(pick(['BOING', 'il s\'envole', 'trampoline > escalier']));
    }
    for (const e of room.enemies) if (!e.boss && !EDEF[e.type].fly && on(e)) { e.y = s.y - e.h; e.vy = boing * 0.8; e.onGround = false; s.sq = 0.25; }
  }
}
// ---------- LA BIBIFFLE DE BIBITE : grenade rare et consommable (3 au plus) ----------
// Lancée en cloche du côté où Naru regarde (trajectoire fixe, la visée ne compte pas). Elle rebondit, explose au contact
// d'un troll ou au bout de 1,2 s : gros dégâts de zone, recul, et jamais de dégâts pour Naru.
let bombs = [];
function bibiteIntro() { // la première fois qu'on en ramasse une : à quoi ça sert
  if (P.bibiteSeen) return; P.bibiteSeen = true;
  const t1 = 'La Bibiffle de Bibite !', s1 = `Personne ne sait ce que c'est. Mais ça explose. ${K('bomb')} pour la lancer (${bibMax()} au plus) : grosse explosion qui ne blesse jamais Naru.`;
  showBanner(t1, s1, '#ff6bcb', readTime(t1, s1)); chat('ma bibiffle !!', 'Bibite');
}
function throwBibite() {
  P.bibites--; P.bibiteCd = 0.35;
  // trajectoire fixe : en cloche, du côté où Naru regarde (ni la souris, ni le stick, ni les flèches ne la changent)
  const dx = P.facing || 1;
  bombs.push({ x: cx(P) + dx * 12, y: P.y + 10, vx: dx * 330, vy: -520, r: 8, fuse: 1.2, bounces: 0, rot: 0 });
  floatText(cx(P), P.y - 24, pick(['BIBIFFLE !', 'Tiens, une bibiffle', 'De la part de Bibite']), '#ff6bcb', 13);
  if (Math.random() < 0.4) chat(pick(['LA BIBIFFLE', 'qu\'est-ce que c\'est que ce truc', 'Bibite valide', 'ça va péter']));
}
function bibiteBoom(b) {
  // 11/12/2026 : suit la vie des trolls (mode ET étage : avant, elle ne tuait plus rien à l'étage 3) et rase tout troll ordinaire
  // dans un grand rayon. Contre un boss ou un mini-boss : 12 % de sa vie max au plus (trois Bibiffles ≈ un tiers du combat).
  const R = 160, dmg = naruDmg() * 12 * D().ehp * trollHp();
  for (const e of room.enemies) if (!e.dead && !e.intangible && dist(cx(e), cy(e), b.x, b.y) < R + Math.max(e.w, e.h) / 2) {
    hurtEnemy(e, e.boss ? Math.min(dmg, e.maxHp * 0.12) : dmg, Math.sign(cx(e) - b.x) * 400, true);
    if (!e.dead && !e.boss) { pushEnemy(e, Math.sign(cx(e) - b.x) * 50, -20); e.vy = -280; }
  }
  for (const o of room.props || []) if (o.kind === 'boom' && !o.dead && Math.abs(o.x - b.x) < R) o.fuse = 0.15; // fait sauter le décor
  rings.push({ x: b.x, y: b.y, r: 10, max: R, col: '#ff6bcb', life: 0.45 }); rings.push({ x: b.x, y: b.y, r: 6, max: R * 0.6, col: '#fff', life: 0.3 });
  burst(b.x, b.y, '#ff6bcb', 40, 420, 6); burst(b.x, b.y, '#ffd93d', 20, 300, 5);
  floatText(b.x, b.y - 30, pick(['BIBIFFLE !!', 'BIBIBOUM', 'MERCI BIBITE']), '#ff6bcb', 20);
  shake = Math.max(shake, 12); rumble(300, 0.9);
}
function updateBombs(dt) {
  for (const b of bombs) {
    b.fuse -= dt; b.rot += dt * 10; b.vy += 1100 * dt;
    const nx = b.x + b.vx * dt, ny = b.y + b.vy * dt;
    if (solid(Math.floor(nx / TILE), Math.floor(b.y / TILE))) { b.vx *= -0.5; } else b.x = nx;
    const below = Math.floor((ny + b.r) / TILE), t = tileAt(Math.floor(b.x / TILE), below), S = room.gh ? floorAt(b.x) : Infinity;
    if (b.vy > 0 && (solid(Math.floor(b.x / TILE), below) || (t === 2 && b.y + b.r <= below * TILE + 2) || ny + b.r > S)) {
      b.y = Math.min(below * TILE, S) - b.r; b.vy = b.bounces++ < 2 ? -Math.abs(b.vy) * 0.45 : 0; b.vx *= 0.7;
    } else if (b.vy < 0 && solid(Math.floor(b.x / TILE), Math.floor((ny - b.r) / TILE))) b.vy = 0;
    else b.y = ny;
    const touch = room.enemies.some(e => !e.dead && !e.intangible && b.x + b.r > e.x && b.x - b.r < e.x + e.w && b.y + b.r > e.y && b.y - b.r < e.y + e.h);
    if (b.fuse <= 0 || touch || b.y > H + 40) { if (b.y < H + 40) bibiteBoom(b); b.dead = true; }
    else if (Math.random() < 0.5) particles.push({ x: b.x, y: b.y - 13, vx: rand(-30, 30), vy: rand(-80, -30), life: 0.25, max: 0.25, col: pick(['#ffd93d', '#ff9f43']), size: 2.5 }); // la mèche
  }
  bombs = bombs.filter(b => !b.dead);
}
function drawBibite(x, y, s = 1, lit = true, rot = 0) { // la bibiffle : une peluche toute blanche en forme de zizi, avec des yeux et un sourire
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(rot);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#c3c9d1'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(-4.2, 6, 4.6, 0, 7); ctx.fill(); ctx.stroke(); // les deux boules du bas
  ctx.beginPath(); ctx.arc(4.2, 6, 4.6, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(-4.2, -7, 8.4, 14, 4); ctx.fill(); ctx.stroke(); // le corps
  ctx.beginPath(); ctx.ellipse(0, -8, 5.4, 4.2, 0, 0, 7); ctx.fill(); ctx.stroke(); // le bout
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-3.4, -6, 6.8, 4); // on efface la jointure : c'est une peluche, tout est doux
  ctx.strokeStyle = '#d5dae0'; ctx.beginPath(); ctx.arc(0, -5.6, 4.6, 0.25, Math.PI - 0.25); ctx.stroke(); // la petite couture
  ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.arc(-1.7, -0.8, 0.95, 0, 7); ctx.arc(1.7, -0.8, 0.95, 0, 7); ctx.fill(); // les yeux
  ctx.fillStyle = '#fff'; ctx.fillRect(-1.5, -1.3, 0.6, 0.6); ctx.fillRect(1.9, -1.3, 0.6, 0.6);
  ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.arc(0, 1, 1.8, 0.25, Math.PI - 0.25); ctx.stroke(); // le sourire
  ctx.fillStyle = 'rgba(255,107,203,.55)'; ctx.beginPath(); ctx.arc(-3, 1.4, 1, 0, 7); ctx.arc(3, 1.4, 1, 0, 7); ctx.fill(); // les joues
  if (lit) { ctx.fillStyle = Math.sin(time * 40) > 0 ? '#ffd93d' : '#ff9f43'; ctx.beginPath(); ctx.arc(0, -13.5, 1.8, 0, 7); ctx.fill(); } // ça va péter
  ctx.restore();
}

// ---------- STAND DE TIR (type 'temps') : une fois par partie. Toutes les cibles, avant la fin du chrono ----------
// Réussite : la plus grosse récompense du jeu hors boss. Échec : les trolls s'en vont en riant, et le temps rattrape Naru.
// MINI-BOSS, DÉFI (déc. 2026) : la récompense rembourse TOUJOURS le temps investi.
// Une autre arme, une rareté au-dessus de la tienne (rare au moins ; jamais au-delà de la rareté de la partie, runRar.top),
// AU MÊME NIVEAU que la tienne (elle a déjà servi) : à niveau égal, une rareté de plus est toujours meilleure. Déjà à la
// rareté de la partie ? L'arme ne peut plus monter : un potichat en cage s'ajoute (ou un boost s'il n'en reste plus).
function flatTx(x, lo = 3, avoid = null) { // case de sol plat la plus proche de x (hors tremplins), loin de « avoid »
  const tx = clamp(Math.floor(x / TILE), lo, room.cols - lo - 2);
  const ok = c => c >= lo && c <= room.cols - lo - 2 && room.gh[c - 1] === room.gh[c] && room.gh[c + 1] === room.gh[c] && room.gh[c + 2] === room.gh[c]
    && !springAt(room, c, c + 1, ROWS - room.gh[c]) && (avoid === null || Math.abs(c - avoid) >= 4);
  for (let d = 0; d < 24; d++) { if (ok(tx + d)) return tx + d; if (ok(tx - d)) return tx - d; }
  return tx;
}
function riskPrize(x, lo = 3) {
  const tx = flatTx(x, lo), fy = (ROWS - room.gh[tx]) * TILE;
  const capped = (P.rarity || 0) >= runRar.top; // déjà à la rareté de la partie : l'arme ne peut plus monter
  const o = weaponOffer([P.weapon], 1);
  const rar = Math.max(o.rar, Math.min((P.rarity || 0) + 1, runRar.top), 1);
  const pd = makePedestal(tx * TILE + 7, fy, o.k, 0, rar); room.pedestals.push(pd); // niveau 1 (11/12/2026) : plus de raccourci, la rareté en plus suffit
  let txt = `une arme ${RAR(rar).name}`;
  if (capped) {
    const tc = flatTx(x, lo, tx), cg = Math.random() < 1 / 4 && makeCage(tc * TILE, (ROWS - room.gh[tc]) * TILE - 30);
    if (cg) { room.cages.push(cg); txt += ' et un potichat en cage'; chat(pick(['un potichat en bonus !', 'libère-le !!', 'le loot de fou'])); }
    else { const b = pick(BOOSTS), sub = b.fx(); txt += ` et ${b.label} (${sub})`; }
  }
  return { rar, txt };
}
function updateTimeRoom(dt) {
  if (room.type !== 'temps' || room.timeT === undefined || room.timeDone) return;
  if (room.fun && room.fun !== 'cibles') { updateFunRoom(dt); return; }
  if (room.graceT > 0) { room.graceT -= dt; return; }
  room.timeT -= dt;
  if (room.timeT <= 10 && Math.floor(room.timeT + dt) !== Math.floor(room.timeT) && room.timeT > 0) { shake = Math.max(shake, 2); if (room.timeT <= 5) chat(pick(['VITE', 'ALLEZ', 'plus que ' + Math.ceil(room.timeT) + ' s !!'])); }
  if (!room.enemies.length) { // réussite : petit bonus (la salle ne coûte pas de temps)
    room.timeDone = true; room.locked = false;
    const left = Math.max(0, room.timeT), fast = left >= room.timeMax * 0.3, x = cx(P), y = cy(P) - 40, n = 8 + 4 * floorIdx + (fast ? 6 : 0);
    for (let i = 0; i < n; i++) room.pickups.push({ kind: 'coin', x: x + rand(-20, 20), y, vx: rand(-280, 280), vy: rand(-540, -260), w: 10, h: 10, t: 0 });
    room.pickups.push({ kind: 'key', x, y, vx: rand(-60, 60), vy: -420, w: 18, h: 12, t: 0 });
    room.pickups.push({ kind: 'bibite', x: x - 30, y: y, vx: rand(-90, 90), vy: -440, w: 14, h: 16, t: 0 });
    if (fast) room.pickups.push({ kind: 'heart', x: x + 30, y, vx: 80, vy: -380, w: 14, h: 12, t: 0 });
    const b = pick(BOOSTS), sub = b.fx();
    const t1 = fast ? 'STAND DE TIR : CARTON PLEIN !' : 'STAND DE TIR : RÉUSSI !', s1 = `${b.label} (${sub})  ·  ${n} Narouuuz, une clé, une Bibiffle${fast ? `, un cœur (${Math.round(left)} s d'avance)` : ''}`;
    showBanner(t1, s1, '#ffd93d', readTime(t1, s1)); shake = 8; rumble(300, 0.6); burst(x, y, '#f5f6fa', 40, 340, 5);
    chat(pick(['AIMBOT', 'il a un aimbot ou quoi', 'headshot', 'tir de précision']), 'VinsGecko'); chat(pick(['montre ton écran', 'clean', 'c\'est de toute beauté']), 'ChesterZedog');
  } else if (room.timeT <= 0) { // échec : le stream reprend, et le retard avec
    room.timeDone = true; room.locked = false;
    const k = room.enemies.length, pen = Math.min(15, 3 * k);
    for (const o of room.enemies) { o.dead = true; burst(cx(o), cy(o), '#dfe6e9', 10, 160, 3); floatText(cx(o), o.y - 10, pick(['KEKW', 'raté', 'à côté']), '#dfe6e9', 11); }
    retard += pen;
    const t1 = 'TEMPS ÉCOULÉ…', s1 = `${k} cible${k > 1 ? 's' : ''} encore debout. Le chat relance le stream : +${pen} min de retard (3 par cible ratée). Pas de bonus.`;
    showBanner(t1, s1, '#b2bec3', readTime(t1, s1));
    chat(pick(['NOOOON', 'si près…', 'aim de stormtrooper', '!honteux']), pick(USERS));
  }
}
function drawTimeHUD() {
  if (room.type !== 'temps' || room.timeT === undefined || room.timeDone) return;
  if (room.fun && room.fun !== 'cibles') { drawFunHUD(); return; }
  const t = Math.max(0, room.timeT), low = t <= 10, sc = low ? 1 + 0.12 * Math.abs(Math.sin(time * 8)) : 1;
  ctx.save(); ctx.translate(W / 2, 178); ctx.scale(sc, sc);
  ctx.textAlign = 'center'; ctx.font = 'bold 34px "Trebuchet MS"'; ctx.lineWidth = 6; ctx.strokeStyle = '#000';
  const txt = '🎯 ' + (room.graceT > 0 ? 'PRÊT ?' : Math.ceil(t) + ' s'); ctx.strokeText(txt, 0, 0); ctx.fillStyle = low ? '#ff4757' : '#f5f6fa'; ctx.fillText(txt, 0, 0);
  ctx.font = 'bold 12px "Trebuchet MS"'; ctx.lineWidth = 3; const sub = `${room.enemies.length} cible${room.enemies.length > 1 ? 's' : ''} · retard figé`; ctx.strokeText(sub, 0, 18); ctx.fillStyle = '#dfe6e9'; ctx.fillText(sub, 0, 18);
  ctx.restore();
  for (const e of room.enemies) { // flèches au bord de l'écran vers les cibles hors champ
    if (e.dead) continue; const sx = cx(e) - camX; if (sx > 0 && sx < W) continue;
    const L = sx <= 0, ax = L ? 14 : W - 14, ay = clamp(cy(e), 70, H - 40);
    ctx.fillStyle = 'rgba(214,48,49,.85)'; ctx.beginPath(); ctx.moveTo(ax + (L ? -8 : 8), ay); ctx.lineTo(ax + (L ? 6 : -6), ay - 8); ctx.lineTo(ax + (L ? 6 : -6), ay + 8); ctx.fill();
  }
}

// ---------- SALLES DE JEU (20/12/2026) : une par étage, trois types différents par partie parmi quatre ----------
// Le Stand de tir (cibles), le Raid de viewers (rush), le Tape-troll (taupe) et le Troll piñata (pinata) remplacent le raid
// (3-4 vagues de vrais trolls, portes fermées : jugé dangereux et trop long, les joueurs l'évitaient).
// Même chrono que le Stand de tir de l'étage, retard figé, et Naru ne peut pas y être touché.
// Hors Stand de tir : un score et trois paliers (bronze, argent, or), jamais d'échec sec ; l'or donne une arme d'une rareté au-dessus.
const FUN_INFO = {
  cibles: { txt: '🎯 STAND DE TIR', icon: '◉', col: '#f5f6fa' },
  rush: { txt: '📢 RAID DE VIEWERS', icon: '⚑', col: '#bfa0ff', sub: 'Une foule de trolls en carton débarque : un coup chacun, enchaîne pour le combo (jusqu\'à ×2). Les dorés valent 5.' },
  taupe: { txt: '🔨 TAPE-TROLL', icon: '◍', col: '#ffb142', sub: 'Les trolls sortent des trous : tape-les avant qu\'ils replongent (dorés : 3 points). Pas les potichats : −3 !' },
  pinata: { txt: '🪅 TROLL PIÑATA', icon: '✦', col: '#ff6bcb', sub: 'Il est bourré de Narouuuz et il fuit avec ses gardes. Chaque coup en fait tomber : abats-le avant la fin !' },
};
// paliers bronze / argent / or, en points par seconde de chrono (réglés au banc : robot en visée humaine, arme médiane)
const FUN_TIERS = { rush: [1.5, 3, 4.5], taupe: [0.4, 0.8, 1.2] }; // robot du banc (arme rare 0, 8 armes, 3 niveaux) : rush ~6 pts/s en médiane (3,7 à 7,9), taupe ~0,8 (0,4 à 1,5) ; l'or ≈ un bon robot
EDEF.potiTaupe = { hp: 1, w: 26, h: 26, coin: 0, harmless: true, target: true, title: 'Potichat' };
const funTime = () => tirTime(8 + 3 * floorIdx); // le même chrono que le Stand de tir de l'étage (armes lentes comprises)
const funPool = (F, ground = false) => { const l = F.enemies.filter(k => EDEF[k] && !EDEF[k].nest && !EDEF[k].boss && !EDEF[k].mini && (!ground || !EDEF[k].fly)); return l.length ? l : F.enemies; };
function makeHoles(r) { // Tape-troll : des trous au sol, et un sur chaque plateforme basse
  const out = [], gy = (ROWS - 1) * TILE, n = 5 + Math.min(floorIdx, 2);
  for (let i = 0; i < n; i++) out.push({ x: Math.round((4 + (i + 0.5) * (COLS - 8) / n) * TILE), gy, busy: false });
  out.push({ x: 7 * TILE, gy: 14 * TILE, busy: false }, { x: (COLS - 7) * TILE, gy: 14 * TILE, busy: false });
  return out;
}
function funEnter() {
  const I = FUN_INFO[room.fun];
  room.timeMax = funTime(); room.timeT = room.timeMax; room.graceT = 2.5; room.score = 0; room.combo = 0; room.comboT = 0; room.spawnT = 0;
  if (FUN_TIERS[room.fun]) room.tiers = FUN_TIERS[room.fun].map(v => Math.max(1, Math.round(v * room.timeMax)));
  if (room.fun === 'pinata') funPinata();
  funSetup();
  showBanner(I.txt, `${I.sub}  ·  ${room.timeMax} s${TIR_K[P.weapon] ? ' (bonus d\'arme)' : ''} · retard figé`, I.col, room.graceT, false, true);
  const FUN_CHAT = { rush: ['RAID !!', 'on débarque', 'le chat arrive en masse', 'go go go'], taupe: ['TAPE-TROLL', 'whack-a-troll', 'pas les potichats !!', 'tape tape tape'], pinata: ['PIÑATA !', 'il est plein de thunes', 'attrape-le !', 'le loot qui court'],
    foot: ['KICK-OFF', 'What a save!', 'ceiling shot ou rien', 'Calculated.'], defense: ['PROTÉGEZ LE PC', 'pas le PC en carton !!', 'il tient à un fil', 'tower defense time'], pluie: ['IL PLEUT DES BITS', 'free money', 'les pubs non !!', 'skip ad'], sus: ['qui est sus ?', 'emergency meeting', 'je vote le rose', 'regardez les yeux'] };
  chat(pick(FUN_CHAT[room.fun] || FUN_CHAT.rush));
}
function funPinata() {
  const F = LV(), k = pick(funPool(F, true)), tx = Math.floor(room.cols * 0.7), gy = (ROWS - Math.max(1, room.gh ? room.gh[tx] : 1)) * TILE;
  const e = spawnEnemy(room, k, tx * TILE, 0);
  e.w0 = e.w; e.h0 = e.h; e.big = 1.5; e.w = Math.round(e.w * 1.5); e.h = Math.round(e.h * 1.5); e.y = gy - e.h; e.x = tx * TILE - e.w / 2;
  e.fun = 'pinata'; e.maxHp = e.hp = e.maxHp * (2 + 0.25 * room.timeMax); e.drops = 0; e.dir = -1; room.pinata = e; // ~ 4 à 6 trolls de vie
  for (let i = 0; i < 3; i++) { // les gardes : ils encaissent tes tirs à sa place
    const gk = pick(funPool(F)), gx = clamp(cx(e) + (i - 1) * 70 + rand(-15, 15), 60, RW - 90), gt = Math.floor(gx / TILE), gg = (ROWS - Math.max(1, room.gh ? room.gh[gt] : 1)) * TILE;
    const g = spawnEnemy(room, gk, gx, EDEF[gk].fly ? gg - 150 : gg - EDEF[gk].h); g.fun = 'garde';
  }
}
function updateFunRoom(dt) {
  ebullets.length = 0; // pas de danger : rien ne tire ici
  for (const e of room.enemies) if (!e.fun) e.fun = room.fun === 'rush' || room.fun === 'taupe' ? room.fun : 'garde'; // invoqués en cours de route
  if (room.graceT > 0) { room.graceT -= dt; return; }
  room.timeT -= dt; room.comboT -= dt; if (room.comboT <= 0) room.combo = 0;
  if (room.timeT <= 5 && Math.floor(room.timeT + dt) !== Math.floor(room.timeT) && room.timeT > 0) { shake = Math.max(shake, 2); chat(pick(['VITE', 'ALLEZ', 'plus que ' + Math.ceil(room.timeT) + ' s !!'])); }
  const F = LV();
  room.spawnT -= dt;
  if (room.fun === 'rush' && room.spawnT <= 0 && room.enemies.filter(e => !e.dead).length < 10 + 2 * Math.min(floorIdx, 2)) { room.spawnT = 0.22; spawnRushTroll(F); }
  if (room.fun === 'taupe' && room.spawnT <= 0) { room.spawnT = 0.42 - 0.04 * Math.min(floorIdx, 2); popMole(F); }
  funTick(dt);
  if (room.timeT <= 0 || (room.fun === 'pinata' && room.pinataDown) || room.pcDown) funEnd();
}
function spawnRushTroll(F) {
  const k = pick(funPool(F)), d = EDEF[k]; let x = 0, y = 0;
  for (let tr = 0; tr < 10; tr++) {
    x = randi(2, COLS - 3) * TILE; y = d.fly ? rand(100, (ROWS - 4) * TILE) : (ROWS - 1) * TILE - d.h;
    if (dist(x, y, cx(P), cy(P)) > 150) break;
  }
  const e = spawnEnemy(room, k, x, y); e.fun = 'rush'; e.gold = Math.random() < 0.1; e.t = rand(0.2, 0.7); e.sayT = 99;
  burst(cx(e), cy(e), e.gold ? '#ffd93d' : '#bfa0ff', 10, 160, 3);
}
function popMole(F) {
  const free = (room.holes || []).filter(h => !h.busy); if (!free.length) return;
  const h = pick(free), poti = Math.random() < 0.2, k = poti ? 'potiTaupe' : pick(funPool(F, true));
  const e = spawnEnemy(room, k, h.x - EDEF[k].w / 2, h.gy); h.busy = true;
  e.fun = poti ? 'poti' : 'taupe'; e.gold = !poti && Math.random() < 0.12; e.sayT = 99; if (poti) e.col = pick(['#f7a541', '#b08968', '#dfe6e9', '#2d3436', '#ff9ff3']);
  e.mole = { x: h.x, gy: h.gy, t: 0, life: 1.9 - 0.2 * Math.min(floorIdx, 2), hole: h };
}
function moleTick(e, dt) {
  const m = e.mole; m.t += dt; e.anim = (e.anim || 0) + dt; e.flash -= dt;
  const up = clamp(Math.min(m.t, m.life - m.t) / 0.18, 0, 1);
  e.x = m.x - e.w / 2; e.y = m.gy - e.h * up; e.vx = e.vy = 0;
  if (m.t >= m.life) { e.dead = true; m.hole.busy = false; } // replongé
}
function pinataTick(e, dt) {
  const F = LV(); e.anim = (e.anim || 0) + dt; e.flash -= dt;
  if (room.graceT > 0 || room.timeDone) { e.vx = 0; moveBody(e, dt, F.grav); return; }
  const dx = cx(e) - cx(P), sp = 150 + 25 * Math.min(floorIdx, 2);
  if (e.cornerT > 0) e.cornerT -= dt; else if (Math.abs(dx) < 300) e.dir = Math.sign(dx) || 1; // il fuit Naru…
  if ((e.dir < 0 && e.x < 2 * TILE) || (e.dir > 0 && e.x + e.w > RW - 2 * TILE)) { e.dir = -e.dir; e.cornerT = 1.1; floatText(cx(e), e.y - 14, pick(['AAAH', 'laissez-moi !', 'pas mes sous !']), '#ff6bcb', 12); } // … et acculé, il repart de l'autre côté
  e.vx = e.dir * sp; moveBody(e, dt, F.grav);
  if (e.onGround && (e.hitWall || Math.random() < dt * 0.7)) e.vy = -560; // saute les marches, et pour le plaisir
}
function funHit(e, dmg) {
  if (e.dead) return;
  if (e.fun === 'keeper') { if (!(e.frozen > 0)) { e.frozen = 1.2; floatText(cx(e), e.y - 14, 'sonné', '#74b9ff', 12); } e.flash = 0.1; return; } // gardien : sonné, jamais éliminé
  if (e.fun === 'sus') { // qui est l'imposteur ?
    if (e.imp) { room.score += 1; floatText(cx(e), e.y - 16, 'IMPOSTEUR ÉJECTÉ !', '#ff4757', 15); burst(cx(e), cy(e), '#ff4757', 30, 280, 4); shake = 6;
      for (const o of room.enemies) if (o.fun === 'sus' && !o.dead) { o.dead = true; burst(cx(o), cy(o), '#dfe6e9', 6, 120, 2); } room.nextRound = 0.6;
      chat(pick(['SUS', 'je l\'avais vu', 'il était rouge !!', 'ejected.']), pick(USERS)); }
    else { e.dead = true; room.score = Math.max(0, room.score - 1); floatText(cx(e), e.y - 14, 'innocent… −1', '#ff9ff3', 13); burst(cx(e), cy(e), '#ff9ff3', 10, 160, 3); chat(pick(['il était innocent !!', '!honteux', 'pauvre minou']), pick(USERS)); }
    return;
  }
  if (e.fun === 'pinata') {
    e.hp -= dmg; e.flash = 0.1;
    while (e.drops < 12 && e.hp <= e.maxHp * (1 - (e.drops + 1) / 13)) { e.drops++; room.pickups.push({ kind: 'coin', x: cx(e), y: cy(e), vx: rand(-200, 200), vy: rand(-420, -220), w: 10, h: 10, t: 0 }); } // 12 Narouuuz en route
    if (e.hp <= 0) funScoreKill(e);
    return;
  }
  if (e.fun === 'poti') { // un potichat !
    e.dead = true; e.mole.hole.busy = false; room.score = Math.max(0, room.score - 3); room.combo = 0;
    floatText(cx(e), e.y - 12, 'AÏE ! −3', '#ff6b9a', 15); burst(cx(e), cy(e), '#ff9ff3', 12, 200, 3);
    chat(pick(['PAS LES POTICHATS', 'il a tapé un chat ?!', '!honteux', 'pauvre minou']), pick(USERS));
    return;
  }
  funScoreKill(e); // trolls en carton (rush) et trolls des trous (taupe) : un coup suffit
}
function funScoreKill(e) {
  if (e.dead) return; e.dead = true;
  if (e.mole) e.mole.hole.busy = false;
  if (e.fun === 'pinata') { room.pinataDown = true; burst(cx(e), cy(e), '#ffd93d', 60, 420, 6); floatText(cx(e), e.y - 20, 'PIÑATA EXPLOSÉE !', '#ffd93d', 18); shake = 10; return; }
  if (e.fun === 'poti') return;
  room.combo = room.comboT > 0 ? room.combo + 1 : 1; room.comboT = 1.2;
  const m = room.fun === 'rush' ? 1 + Math.min(room.combo - 1, 10) * 0.1 : 1, pts = (e.gold ? (room.fun === 'rush' ? 5 : 3) : 1) * m;
  room.score += pts;
  floatText(cx(e), e.y - 10, '+' + (Math.round(pts * 10) / 10) + (m > 1.15 ? `  combo ×${m.toFixed(1)}` : ''), e.gold ? '#ffd93d' : '#f5f6fa', e.gold ? 15 : 12);
  burst(cx(e), cy(e), e.gold ? '#ffd93d' : '#c8a165', 12, 220, 3);
}
function funEnd() {
  room.timeDone = true; room.locked = false;
  for (const o of room.enemies) if (!o.dead) { o.dead = true; burst(cx(o), cy(o), '#dfe6e9', 8, 140, 3); }
  for (const h of room.holes || []) h.busy = false;
  if (room.pubs) room.pubs = [];
  let tier; // 0 : rien, 1 : bronze, 2 : argent, 3 : or
  if (room.fun === 'pinata') { const p = room.pinata, f = p ? 1 - Math.max(0, p.hp) / p.maxHp : 0; tier = room.pinataDown ? 3 : f >= 0.6 ? 2 : f >= 0.25 ? 1 : 0; }
  else if (room.fun === 'defense') tier = PC_TIERS.filter(t => room.pc.hp >= t).length;
  else tier = room.tiers.filter(t => room.score >= t).length;
  const x = cx(P), y = cy(P) - 40, I = FUN_INFO[room.fun], names = ['', 'BRONZE', 'ARGENT', 'OR'], cols = ['#b2bec3', '#e0a060', '#dfe6e9', '#ffd93d'];
  const n = [3, 6, 8, 10][tier] + 2 * Math.min(floorIdx, 2), got = [`${n} Narouuuz`];
  for (let i = 0; i < n; i++) room.pickups.push({ kind: 'coin', x: x + rand(-20, 20), y, vx: rand(-280, 280), vy: rand(-540, -260), w: 10, h: 10, t: 0 });
  if (tier >= 2) {
    room.pickups.push({ kind: 'key', x, y, vx: rand(-60, 60), vy: -420, w: 18, h: 12, t: 0 });
    room.pickups.push({ kind: 'bibite', x: x - 30, y, vx: rand(-90, 90), vy: -440, w: 14, h: 16, t: 0 });
    const b = pick(BOOSTS), sub = b.fx(); got.unshift(`${b.label} (${sub})`); got.push('une clé', 'une Bibiffle');
  }
  if (tier >= 3) { room.pickups.push({ kind: 'heart', x: x + 30, y, vx: 80, vy: -380, w: 14, h: 12, t: 0 }); const pr = riskPrize(x); got.push(pr.txt, 'un cœur'); }
  const t1 = tier ? `${I.txt} : ${names[tier]} !` : room.pcDown ? `${I.txt} : PC CRAMÉ` : `${I.txt} : TEMPS ÉCOULÉ`, s1 = (room.fun === 'pinata' ? '' : room.fun === 'defense' ? `PC : ${room.pc.hp} PV sur 10 (🥉 ${PC_TIERS[0]} · 🥈 ${PC_TIERS[1]} · 🥇 ${PC_TIERS[2]})  ·  ` : `Score ${Math.round(room.score)} (🥉 ${room.tiers[0]} · 🥈 ${room.tiers[1]} · 🥇 ${room.tiers[2]})  ·  `) + got.join(', ');
  showBanner(t1, s1, cols[tier], readTime(t1, s1)); shake = tier >= 2 ? 8 : 3; if (tier >= 2) { rumble(300, 0.6); burst(x, y, cols[tier], 40, 340, 5); }
  if (tier === 3) { chat(pick(['GGGGG', 'le loot de fou', 'MÉDAILLE D\'OR']), 'VinsGecko'); chat(pick(['c\'est de toute beauté', 'incroyaaaaable', 'clean']), 'ChesterZedog'); }
  else chat(pick(tier ? ['pas mal', 'on prend', 'GG quand même', 'la prochaine c\'est l\'or'] : ['KEKW', 'aïe', 'il a lag ?', '!honteux']), pick(USERS));
}
function drawFunHUD() {
  const t = Math.max(0, room.timeT), low = t <= 5, sc = low ? 1 + 0.12 * Math.abs(Math.sin(time * 8)) : 1, I = FUN_INFO[room.fun];
  ctx.save(); ctx.translate(W / 2, 178); ctx.scale(sc, sc);
  ctx.textAlign = 'center'; ctx.font = 'bold 34px "Trebuchet MS"'; ctx.lineWidth = 6; ctx.strokeStyle = '#000';
  const txt = I.txt.split(' ')[0] + ' ' + (room.graceT > 0 ? 'PRÊT ?' : Math.ceil(t) + ' s'); ctx.strokeText(txt, 0, 0); ctx.fillStyle = low ? '#ff4757' : '#f5f6fa'; ctx.fillText(txt, 0, 0);
  ctx.font = 'bold 13px "Trebuchet MS"'; ctx.lineWidth = 3;
  let sub;
  if (room.fun === 'pinata') { const p = room.pinata, f = p ? Math.max(0, p.hp) / p.maxHp : 0; sub = `Piñata : ${Math.round((1 - f) * 100)} %  (🥉 25 · 🥈 60 · 🥇 abattue) · retard figé`; ctx.fillStyle = '#000'; ctx.fillRect(-90, 26, 180, 8); ctx.fillStyle = '#ff6bcb'; ctx.fillRect(-90, 26, 180 * f, 8); }
  else if (room.fun === 'defense') { const pc = room.pc, med = pc.hp >= PC_TIERS[2] ? '🥇' : pc.hp >= PC_TIERS[1] ? '🥈' : pc.hp >= PC_TIERS[0] ? '🥉' : ''; sub = `PC : ${pc.hp} PV ${med}  (🥉 ${PC_TIERS[0]} · 🥈 ${PC_TIERS[1]} · 🥇 ${PC_TIERS[2]}) · ${Math.round(room.score)} trolls arrêtés`; }
  else { const tr = room.tiers, med = room.score >= tr[2] ? '🥇' : room.score >= tr[1] ? '🥈' : room.score >= tr[0] ? '🥉' : ''; sub = `Score ${Math.round(room.score)} ${med}  (🥉 ${tr[0]} · 🥈 ${tr[1]} · 🥇 ${tr[2]})${room.fun === 'rush' && room.combo >= 2 ? `  · combo ×${(1 + Math.min(room.combo - 1, 10) * 0.1).toFixed(1)}` : ''}`; }
  ctx.strokeText(sub, 0, 18); ctx.fillStyle = '#dfe6e9'; ctx.fillText(sub, 0, 18);
  ctx.restore();
  const p = room.pinata; if (room.fun === 'pinata' && p && !p.dead) { const sx = cx(p) - camX; if (sx < 0 || sx > W) { const L = sx <= 0, ax = L ? 14 : W - 14, ay = clamp(cy(p), 70, H - 40); ctx.fillStyle = 'rgba(255,107,203,.9)'; ctx.beginPath(); ctx.moveTo(ax + (L ? -8 : 8), ay); ctx.lineTo(ax + (L ? 6 : -6), ay - 8); ctx.lineTo(ax + (L ? 6 : -6), ay + 8); ctx.fill(); } }
}
function drawFunHoles() { // Tape-troll : les trous
  if (room.type !== 'temps' || !room.holes) return;
  for (const h of room.holes) { ctx.fillStyle = '#6d4c33'; ctx.beginPath(); ctx.ellipse(h.x, h.gy, 26, 7, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#1e1410'; ctx.beginPath(); ctx.ellipse(h.x, h.gy, 19, 4.5, 0, 0, 7); ctx.fill(); }
}
// ---------- 20/12/2026 (2) : la salle de jeu dépend du niveau (plus de tirage), et quatre salles de plus ----------
const FUN_OF_LEVEL = { narubar: 'rush', ark: 'rush', abysses: 'taupe', station: 'taupe', stardoux: 'taupe', outer: 'cibles', tombeau: 'cibles', nightcite: 'cibles', geo: 'cibles',
  gta: 'pinata', pal: 'pinata', arene: 'foot', horde: 'defense', lane: 'defense', armored: 'defense', supermarche: 'pluie', zims: 'pluie', glade: 'pluie', nms: 'pluie', sus: 'sus', stray: 'sus', clair: 'sus' };
Object.assign(FUN_INFO, {
  foot: { txt: '⚽ CROQUETTE LEAGUE', icon: '◒', col: '#ff8c1a', sub: 'Pousse le ballon dans le but à coups de tirs, de dash ou d\'épaule. Les gardiens le renvoient : tire-leur dessus pour les sonner.' },
  defense: { txt: '🛡️ DÉFENDS LE PC', icon: '▣', col: '#74b9ff', sub: 'Des trolls en carton foncent sur le PC en carton de Naru (10 PV). Un coup chacun ; chaque troll qui le touche lui enlève 1 PV.' },
  pluie: { txt: '💸 PLUIE DE BITS', icon: '⁂', col: '#ffd93d', sub: 'Il pleut des Narouuuz : attrape-les, tu les gardes. Les pubs te figent (tire dessus pour les passer), et les trolls volent ce qui traîne.' },
  sus: { txt: '🕵️ QUI EST L\'IMPOSTEUR ?', icon: '?', col: '#ff4757', sub: 'Un des potichats est un troll déguisé : de temps en temps, ses yeux virent au rouge. Tire-le ! Un innocent touché : −1.' },
});
const funFlat = f => f === 'rush' || f === 'taupe' || f === 'foot' || f === 'defense' || f === 'pluie' || f === 'sus'; // un seul écran, sol plat
const funScaled = T => [Math.max(1, Math.round(T / 9)), Math.max(2, Math.round(2 * T / 9)), Math.max(3, Math.round(3 * T / 9))]; // buts / imposteurs : 1-2-3 pour 9 s
FUN_TIERS.pluie = [0.5, 1, 1.5]; // Narouuuz attrapés par seconde (il en tombe 4,5 par seconde ; les pubs figent, les trolls volent)
const PC_TIERS = [2, 5, 8]; // PV du PC à la fin : bronze, argent, or
function funSetup() { // appelé à l'entrée de la salle de jeu
  const f = room.fun, floorY = (ROWS - 1) * TILE;
  if (f === 'foot') room.tiers = [1, 2, 3]; // buts, quel que soit le chrono
  if (f === 'sus') room.tiers = [Math.max(1, Math.round(room.timeMax / 4.5)), Math.max(2, Math.round(room.timeMax / 3)), Math.max(3, Math.round(room.timeMax / 2.2))]; // imposteurs trouvés : 2-3-4 pour 9 s (un robot qui tire 0,25 s après les yeux rouges en trouve 5)
  if (f === 'foot') {
    room.goal = { x0: RW - TILE - 54, x1: RW - TILE, y0: floorY - 120, y1: floorY };
    room.fball = { x: RW * 0.4, y: floorY - 200, vx: 0, vy: 0, r: 22, cd: 0 };
    const F = LV(), pool = funPool(F, true);
    for (let i = 0; i < 1 + Math.min(floorIdx, 2) * 0.5 + 0.5; i++) { const k = pick(pool), e = spawnEnemy(room, k, room.goal.x0 - 70 - i * 70, floorY - EDEF[k].h); e.fun = 'keeper'; e.home = e.x; e.sayT = 99; }
  }
  if (f === 'defense') room.pc = { x: RW / 2, y: floorY, w: 46, h: 40, hp: 10, max: 10, flash: 0 };
  if (f === 'pluie') { room.pubs = []; room.rainT = 0; room.pubT = 1; const F = LV(); for (let i = 0; i < 2 + Math.min(floorIdx, 2); i++) { const k = pick(funPool(F, true)), e = spawnEnemy(room, k, randi(4, COLS - 5) * TILE, floorY - EDEF[k].h); e.fun = 'garde'; e.sayT = 99; } }
  if (f === 'sus') { room.round = 0; room.nextRound = 0; }
}
function funTick(dt) { // une image de la salle de jeu (après le délai de grâce)
  const f = room.fun, F = LV();
  if (f === 'foot') ballTick(dt);
  if (f === 'defense') {
    if (room.spawnT <= 0 && room.enemies.filter(e => !e.dead).length < 8 + 2 * Math.min(floorIdx, 2)) { room.spawnT = 0.5 - 0.06 * Math.min(floorIdx, 2); spawnDefTroll(F); }
    room.pc.flash -= dt;
  }
  if (f === 'pluie') {
    room.rainT -= dt;
    while (room.rainT <= 0) { room.rainT += 1 / 4.5; room.pickups.push({ kind: 'coin', x: rand(2 * TILE, RW - 2 * TILE), y: 2 * TILE, vx: rand(-30, 30), vy: rand(0, 120), w: 10, h: 10, t: 0, rain: true, fade: 1.5 }); }
    room.pubT -= dt; if (room.pubT <= 0) { room.pubT = rand(0.8, 1.4) - 0.1 * Math.min(floorIdx, 2); room.pubs.push({ x: rand(2 * TILE, RW - 2 * TILE), y: 2 * TILE, vy: 120 }); }
    for (const q of room.pubs) { q.vy = Math.min(320, q.vy + 400 * dt); q.y += q.vy * dt; if (q.y > (ROWS - 1) * TILE - 10) q.dead = true;
      if (!q.dead && Math.abs(q.x - cx(P)) < 22 + P.w / 2 && q.y > P.y - 12 && q.y < P.y + P.h + 12) { q.dead = true; P.freeze = Math.max(P.freeze || 0, 0.5); floatText(cx(P), P.y - 24, pick(['PUB (5 s)…', 'Votre vidéo commence après cette pub', 'RAID SHADOW…']), '#dfe6e9', 12); } }
    room.pubs = room.pubs.filter(q => !q.dead);
    for (const e of room.enemies) if (!e.dead && e.fun === 'garde') for (const p of room.pickups) if (p.rain && !p.dead && Math.abs(p.x - cx(e)) < e.w / 2 + 8 && Math.abs(p.y - cy(e)) < e.h / 2 + 8) { p.dead = true; if (Math.random() < 0.3) floatText(p.x, p.y - 12, 'volé !', '#ff7675', 11); }
  }
  if (f === 'sus') { if (room.nextRound > 0) room.nextRound -= dt; else if (!room.enemies.some(e => !e.dead && e.fun === 'sus')) susRound(); }
  if (f === 'defense' && room.pc.hp <= 0) room.pcDown = true;
}
// --- Croquette League : le ballon
function ballKick(dx, dy, power) { const B = room.fball, L = Math.hypot(dx, dy) || 1; B.vx += dx / L * power; B.vy += dy / L * power - 80; const sp = Math.hypot(B.vx, B.vy); if (sp > 900) { B.vx *= 900 / sp; B.vy *= 900 / sp; } }
function ballTick(dt) {
  const B = room.fball, g = room.goal; if (!B) return;
  if (B.cd > 0) { B.cd -= dt; if (B.cd <= 0) { B.x = RW * 0.35; B.y = 4 * TILE; B.vx = B.vy = 0; } return; }
  B.vy = Math.min(B.vy + 900 * dt, 900); B.vx *= Math.pow(0.6, dt);
  B.x += B.vx * dt; if (solid(Math.floor((B.x + Math.sign(B.vx) * B.r) / TILE), Math.floor(B.y / TILE))) { B.x -= B.vx * dt; B.vx = -B.vx * 0.8; }
  B.y += B.vy * dt; if (solid(Math.floor(B.x / TILE), Math.floor((B.y + Math.sign(B.vy) * B.r) / TILE))) { B.y -= B.vy * dt; B.vy = Math.abs(B.vy) > 120 ? -B.vy * 0.7 : 0; if (B.vy === 0) B.vx *= Math.pow(0.3, dt); }
  // Naru : coup d'épaule, et le dash frappe fort
  if (Math.abs(B.x - cx(P)) < B.r + P.w / 2 && Math.abs(B.y - cy(P)) < B.r + P.h / 2) { const s = Math.sign(B.x - cx(P)) || P.facing, pow = P.dashT > 0 ? 700 : 300 + Math.abs(P.vx) * 0.6; B.vx = s * Math.max(Math.abs(B.vx), pow); B.vy = Math.min(B.vy, P.dashT > 0 && P.dashDir ? P.dashDir.y * 500 - 200 : -260); B.x = cx(P) + s * (B.r + P.w / 2 + 1); }
  // gardiens : le ballon rebondit dessus
  for (const e of room.enemies) if (!e.dead && e.fun === 'keeper' && Math.abs(B.x - cx(e)) < B.r + e.w / 2 && Math.abs(B.y - cy(e)) < B.r + e.h / 2) { const s = Math.sign(B.x - cx(e)) || -1; B.vx = s * Math.max(260, Math.abs(B.vx) * 0.8); B.vy = -320; B.x = cx(e) + s * (B.r + e.w / 2 + 1); if (Math.random() < 0.4) floatText(cx(e), e.y - 14, pick(['What a save!', 'ARRÊT !', 'Nope.']), '#ff8c1a', 12); }
  if (B.x + B.r * 0.4 > g.x0 && B.y > g.y0 && B.y < g.y1) { // BUT !
    room.score += 1; B.cd = 0.8; burst(B.x, B.y, '#ff8c1a', 40, 360, 5); shake = 8; rumble(200, 0.5);
    floatText(B.x - 60, g.y0 - 20, 'BUUUUT !', '#ff8c1a', 22, 1.4); chat(pick(['WHAT A GOAL', 'BUUUT', 'ceiling shot ??', 'Calculated.']), pick(USERS));
  }
}
function keeperTick(e, dt) { // gardien : il garde sa ligne devant le but et suit le ballon
  const F = LV(), B = room.fball, g = room.goal; e.anim = (e.anim || 0) + dt; e.flash -= dt;
  if (e.frozen > 0) { e.frozen -= dt; e.vx = 0; moveBody(e, dt, F.grav); return; }
  const want = B && !B.cd ? clamp(B.x + 40, g.x0 - 220, g.x0 - e.w - 6) : e.home;
  e.vx = clamp((want - e.x) * 4, -170 - 25 * floorIdx, 170 + 25 * floorIdx); e.dir = Math.sign(e.vx) || -1; moveBody(e, dt, F.grav);
  if (B && e.onGround && B.y < e.y - 10 && Math.abs(B.x - cx(e)) < 90 && Math.random() < dt * 4) e.vy = -520;
}
// --- Défends le PC
function spawnDefTroll(F) {
  const k = pick(funPool(F)), d = EDEF[k], side = pick([-1, 1]), x = clamp(room.pc.x + side * rand(300, 440), 2 * TILE, RW - 3 * TILE);
  const e = spawnEnemy(room, k, x, d.fly ? rand(3 * TILE, 9 * TILE) : (ROWS - 1) * TILE - d.h); e.fun = 'def'; e.sayT = 99; e.gold = false; burst(cx(e), cy(e), '#74b9ff', 8, 140, 3);
}
function defTick(e, dt) {
  const F = LV(), pc = room.pc, sp = 80 + 15 * Math.min(floorIdx, 2), tx = pc.x - cx(e), ty = pc.y - pc.h / 2 - cy(e); e.anim = (e.anim || 0) + dt; e.flash -= dt;
  if (e.frozen > 0) { e.frozen -= dt; return; }
  if (EDEF[e.type].fly) { const L = Math.hypot(tx, ty) || 1; e.x += tx / L * sp * dt; e.y += ty / L * sp * dt; }
  else { e.vx = Math.sign(tx) * sp; e.dir = Math.sign(tx); moveBody(e, dt, F.grav); if (e.onGround && e.hitWall) e.vy = -520; }
  if (Math.abs(cx(e) - pc.x) < pc.w / 2 + e.w / 2 - 4 && cy(e) > pc.y - pc.h - e.h / 2 && cy(e) < pc.y + 4) { // il touche le PC
    e.dead = true; pc.hp = Math.max(0, pc.hp - 1); pc.flash = 0.3; shake = Math.max(shake, 4); burst(pc.x, pc.y - pc.h / 2, '#ff4757', 14, 200, 3);
    floatText(pc.x, pc.y - pc.h - 14, pick(['BUG !', '−1 PV', 'écran bleu…', 'ça lag !!']), '#ff4757', 13);
  }
}
// --- Qui est l'imposteur ?
function susRound() {
  room.round++; const n = Math.min(9, 5 + room.round + Math.min(floorIdx, 2)), floorY = (ROWS - 1) * TILE, spots = [];
  for (let i = 0; i < n; i++) spots.push({ x: Math.round((3 + (i + 0.5) * (COLS - 6) / n) * TILE), y: floorY - 34 });
  for (const sp of shuffle(spots).slice(0, Math.floor(n / 3))) sp.y = (sp.x < 10 * TILE && sp.x > 4 * TILE) || (sp.x > (COLS - 10) * TILE && sp.x < (COLS - 4) * TILE) ? 14 * TILE - 30 : sp.x > 12 * TILE && sp.x < 20 * TILE ? 11 * TILE - 30 : sp.y;
  const imp = randi(0, n - 1), cols = ['#f7a541', '#b08968', '#dfe6e9', '#2d3436', '#ff9ff3', '#a29bfe', '#55efc4'];
  spots.forEach((sp, i) => { const e = spawnEnemy(room, 'potiTaupe', sp.x - 13, sp.y - 13); e.fun = 'sus'; e.intangible = true; /* les tirs passent : on désigne au curseur (susShot), sinon le premier de la file prenait tout */ e.imp = i === imp; e.col = pick(cols); e.base = { x: e.x, y: e.y }; e.ph = rand(0, 7); e.tellT = rand(0.6, 1.4); e.sayT = 99; burst(cx(e), cy(e), '#dfe6e9', 6, 120, 2); });
  if (room.round > 1) floatText(W / 2 + camX, 140, `Manche ${room.round}`, '#ff4757', 16);
}
function susShot(x, y, dx, dy) { // le potichat désigné : le plus proche du curseur, sinon le plus proche de la direction du tir
  if (time < (room.susCd || 0)) return; room.susCd = time + 0.3;
  let best = null, bd = 1e9; const cats = room.enemies.filter(e => !e.dead && e.fun === 'sus');
  if (P.aimPt) { for (const e of cats) { const d = dist(cx(e), cy(e), P.aimPt.x, P.aimPt.y); if (d < 46 && d < bd) { bd = d; best = e; } } }
  else { const L = Math.hypot(dx, dy) || 1; for (const e of cats) { const ex = cx(e) - x, ey = cy(e) - y, el = Math.hypot(ex, ey) || 1, da = Math.acos(clamp((ex * dx + ey * dy) / (el * L), -1, 1)); if (da < 0.22 && da < bd) { bd = da; best = e; } } }
  if (best) { best.intangible = false; funHit(best, 1); }
}
function susTick(e, dt) {
  e.anim = (e.anim || 0) + dt; e.x = e.base.x + Math.sin(time * 0.9 + e.ph) * 10; e.y = e.base.y + Math.sin(time * 3 + e.ph) * 2;
  if (e.imp) { e.tellT -= dt; if (e.tellT < -0.35) e.tellT = rand(0.9, 1.7) - 0.15 * Math.min(floorIdx, 2); }
}
function drawFunStuff() { // ballon et but, PC, pubs
  const g = room.goal, B = room.fball, pc = room.pc;
  if (g) { ctx.save(); ctx.strokeStyle = '#f5f6fa'; ctx.lineWidth = 3; ctx.strokeRect(g.x0, g.y0, g.x1 - g.x0, g.y1 - g.y0); ctx.strokeStyle = 'rgba(245,246,250,.35)'; ctx.lineWidth = 1; for (let x = g.x0; x < g.x1; x += 9) { ctx.beginPath(); ctx.moveTo(x, g.y0); ctx.lineTo(x, g.y1); ctx.stroke(); } for (let y = g.y0; y < g.y1; y += 9) { ctx.beginPath(); ctx.moveTo(g.x0, y); ctx.lineTo(g.x1, y); ctx.stroke(); } ctx.restore(); }
  if (B && !(B.cd > 0)) { ctx.save(); ctx.translate(B.x, B.y); ctx.rotate(B.x / B.r); ctx.fillStyle = '#c0843d'; ctx.beginPath(); ctx.arc(0, 0, B.r, 0, 7); ctx.fill(); ctx.fillStyle = '#7a4e1d'; for (let k = 0; k < 5; k++) { const a = k * 1.256; ctx.fillRect(Math.cos(a) * B.r * 0.55 - 3, Math.sin(a) * B.r * 0.55 - 2, 6, 4); } ctx.strokeStyle = '#5a3a14'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, B.r, 0, 7); ctx.stroke(); ctx.restore(); }
  if (pc) { const x0 = pc.x - pc.w / 2, y0 = pc.y - pc.h; ctx.fillStyle = pc.flash > 0 ? '#ff7675' : '#c8a165'; ctx.fillRect(x0, y0, pc.w, pc.h); ctx.strokeStyle = '#8d6e3c'; ctx.lineWidth = 2; ctx.strokeRect(x0, y0, pc.w, pc.h);
    ctx.fillStyle = pc.hp > 3 ? '#1e3799' : '#0652DD'; ctx.fillRect(x0 + 5, y0 + 5, pc.w - 10, pc.h - 16); ctx.fillStyle = '#f5f6fa'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(pc.hp > 0 ? 'LIVE' : ':(', pc.x, y0 + 18);
    ctx.fillStyle = '#000'; ctx.fillRect(x0, y0 - 9, pc.w, 5); ctx.fillStyle = pc.hp > 3 ? '#55efc4' : '#ff4757'; ctx.fillRect(x0, y0 - 9, pc.w * pc.hp / pc.max, 5); }
  for (const q of room.pubs || []) { ctx.fillStyle = '#f5f6fa'; ctx.fillRect(q.x - 18, q.y - 11, 36, 22); ctx.fillStyle = '#ff4757'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PUB', q.x, q.y + 1); ctx.fillStyle = '#2d3436'; ctx.font = '6px sans-serif'; ctx.fillText('passer ▸', q.x, q.y + 8); }
}

// ---------- SALLE ÉLITE : rare (une par étage au plus), un troll d'élite avec un pseudo et un défaut ----------
// Récompense entre une salle de combat et une salle de défi : des Narouuuz, une clé, et une arme (au moins rare) ou un boost.
const ELITE_AFFIX = [
  { key: 'blinde', title: 'le Blindé', desc: 'Il encaisse moitié moins de dégâts. Il va falloir taper. Longtemps.', col: '#b2bec3' },
  { key: 'dedouble', title: 'aux Multi-comptes', desc: 'À 2/3 et à 1/3 de sa vie, il ouvre deux nouveaux comptes (deux trolls de plus).', col: '#a55eea' },
  { key: 'modo', title: 'le Modo autoproclamé', desc: 'Les trolls près de lui sont protégés (−75 % de dégâts). Éloigne-les de lui, ou fonce sur lui.', col: '#4d96ff' },
  { key: 'enrage', title: 'l\'Enragé', desc: 'Plus rapide et plus agressif, tout le temps. Il a lu les commentaires.', col: '#ff4757' },
  { key: 'chef', title: 'le Chef de raid', desc: 'Il appelle un troll en renfort toutes les 6 s. Ne traîne pas.', col: '#ff9f43' },
];
const ELITE_NAMES = ['TrollMaster3000', 'xX_Spoil_Xx', 'KevinDu59', 'Darksasuke_77', 'LeVraiNaru', 'Ratio_Man', 'BotDeLaFerme', 'CaptainCringe', 'Jean-Kévin', 'PasLeVraiJulien', 'Hater2Naru', 'Spammeur_Pro'];
function makeElite(e) {
  const a = pick(ELITE_AFFIX);
  e.elite = { ...a, name: pick(ELITE_NAMES) + ' ' + a.title };
  e.hp = e.maxHp = e.maxHp * 6; // ×6 un troll normal (la vie du mode s'applique déjà au troll) e.splits = 0; e.callT = 6; e.t = 1.5; e.shield = e.sniper = e.diver = false;
  if (a.key === 'enrage') e.buffT = 1e9;
}
function eliteTick(e, dt) {
  if (e.elite.key !== 'chef') return;
  if ((e.callT -= dt) > 0) return;
  e.callT = 6;
  if (room.enemies.filter(o => !o.dead).length >= 7) return;
  const t = pick(LV().enemies), d = EDEF[t], n = spawnEnemy(room, t, clamp(cx(e) + pick([-1, 1]) * rand(60, 120), 2 * TILE, RW - 3 * TILE), d.fly ? e.y - 40 : e.y + e.h - d.h);
  if (!d.fly && inWall(n)) { n.x = e.x; n.y = e.y + e.h - d.h; }
  n.lastHurt = time; n.t = rand(0.6, 1.2); burst(cx(n), cy(n), '#ff9f43', 12, 180, 4);
  e.say = pick(['RENFORTS !', 'À moi la team !', 'On raid !']); e.sayLife = 1.4;
}
function eliteSplit(e) {
  while (e.splits < 2 && e.hp / e.maxHp < (2 - e.splits) / 3) {
    e.splits++;
    for (let k = 0; k < 2; k++) { const n = spawnEnemy(room, e.type, packX(room, e), e.y); n.lastHurt = time; n.t = rand(0.5, 1); n.vy = -300; }
    burst(cx(e), cy(e), '#a55eea', 20, 260, 4); floatText(cx(e), e.y - 30, 'NOUVEAUX COMPTES', '#a55eea', 15);
    if (Math.random() < 0.5) chat(pick(['il a 15 comptes lui', 'ban les multi-comptes', 'Lolap, il triche']));
  }
}
function eliteDown(e) {
  room.locked = false; room.eliteDone = true;
  for (const o of room.enemies) if (o !== e && !o.dead) { o.dead = true; burst(cx(o), cy(o), '#dfe6e9', 10, 160, 3); floatText(cx(o), o.y - 10, pick(['*déconnecté*', '*ragequit*', 'fuite !']), '#dfe6e9', 11); }
  const x = cx(e), y = cy(e), n = 6 + 3 * floorIdx;
  for (let i = 0; i < n; i++) room.pickups.push({ kind: 'coin', x: x + rand(-10, 10), y, vx: rand(-240, 240), vy: rand(-480, -240), w: 10, h: 10, t: 0 });
  room.pickups.push({ kind: 'key', x, y: y - 20, vx: rand(-60, 60), vy: -420, w: 18, h: 12, t: 0 });
  let what = riskPrize(x).txt;
  if (Math.random() < 0.5) { const b = pick(BOOSTS), sub = b.fx(); what += `, et ${b.label} (${sub})`; }
  if (e.mini && MINI_BOSS[e.type]) floatText(cx(e), e.y - 30, MINI_BOSS[e.type].last, '#ffeaa7', 14, 3);
  const t1 = e.mini ? 'MINI-BOSS VAINCU !' : 'ÉLITE VAINCU !', s1 = `${e.elite.name} est tombé  ·  ${n} Narouuuz, une clé et ${what}`;
  showBanner(t1, s1, '#ff7f50', readTime(t1, s1));
  shake = 10; rumble(350, 0.8);
  chat(pick(['GG LE MINI-BOSS', 'il est tombé !!', 'ratio', 'c\'est de toute beauté']), pick(USERS)); chat('!honteux', 'Julien');
}
function drawElite(e) {
  const x = cx(e), top = e.y + e.h - e.h * 1.35, a = e.elite;
  if (a.key === 'modo') { ctx.strokeStyle = 'rgba(77,150,255,.35)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(x, cy(e), 170, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  ctx.fillStyle = a.col; ctx.globalAlpha = 0.25 + 0.15 * Math.sin(time * 5); ctx.beginPath(); ctx.ellipse(x, e.y + e.h, e.w * 0.9, 6, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
  ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.strokeText('✪ ' + a.name, x, top - 16); ctx.fillStyle = a.col; ctx.fillText('✪ ' + a.name, x, top - 16);
  const w = 60, k = Math.max(0, e.hp / e.maxHp); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - w / 2 - 1, top - 11, w + 2, 6); ctx.fillStyle = a.col; ctx.fillRect(x - w / 2, top - 10, w * k, 4);
}

// ---------- CONTRE LE CAMPING AU BORD ----------
// Traits de troll : bouclier devant (frapper de dos ou d'en haut), tireur planqué qui garde ses distances, volant qui pique.
function giveTrait(e) {
  const d = EDEF[e.type]; if (e.boss || d.nest) return;
  const r = Math.random();
  if (d.fly) { if (r < 0.35) e.diver = true; }
  else if (r < 0.15) e.shield = true;
  else if (r < 0.27) { e.sniper = true; e.t = rand(1, 2); }
}
function traitTick(e, dt, F, px, py, ex, ey) {
  if (e.diving) { // piqué : avertissement, puis plongeon en ligne droite
    e.diveT -= dt;
    if (e.diving === 'warn') { e.x += Math.sin(time * 60) * 0.8; if (e.diveT <= 0) { const a = Math.atan2(py - ey, px - ex); e.diving = 'go'; e.diveT = 0.8; e.dvx = Math.cos(a) * 520; e.dvy = Math.sin(a) * 520; } }
    else {
      const nx = e.x + e.dvx * dt, ny = e.y + e.dvy * dt;
      if (solid(Math.floor((nx + e.w / 2) / TILE), Math.floor((ny + e.h / 2) / TILE)) || e.diveT <= 0) { e.diving = null; e.diveCd = rand(3, 5); e.hx = e.x; e.hy = clamp(e.y - 80, 40, H - 120); }
      else { e.x = nx; e.y = ny; if (Math.random() < 0.6) particles.push({ x: cx(e), y: cy(e), vx: -e.dvx * 0.1, vy: -e.dvy * 0.1, life: 0.3, max: 0.3, col: '#ff7675', size: 4 }); }
    }
    return;
  }
  // tireur planqué : reste à distance, vise, tire
  const dx = px - ex, far = Math.abs(dx);
  e.dir = Math.sign(dx) || e.dir;
  e.vx = far < 160 ? -e.dir * 90 : 0; // trop près : il recule
  if (e.vx && e.onGround && !groundAhead({ ...e, dir: Math.sign(e.vx) })) e.vx = 0;
  moveBody(e, dt, F.grav);
  if (e.aimT > 0) { e.aimT -= dt; if (e.aimT <= 0) { enemyShoot(ex, ey - 6, e.ax, e.ay, 330 * depth('bspd'), 'orb'); e.t = rand(2.2, 3.2); } }
  else if (e.t <= 0 && far < 650) { e.aimT = 0.6; e.ax = px; e.ay = py; }
}
function drawTraits(e) {
  if (e.tp) { const x = e.tp.x + e.w / 2, y = e.tp.y + e.h / 2, a = 0.35 + 0.35 * Math.sin(time * 18);
    ctx.strokeStyle = `rgba(223,230,233,${a + 0.2})`; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, y - 2, 13, Math.PI, 0); ctx.lineTo(x + 13, y + 12); ctx.lineTo(x - 13, y + 12); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = '#ff4757'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', x, y - 20); }
  if (e.elite && !e.mini) drawElite(e);
  if (e.sheepT > 0) { // un mouton (Valentin)
    const x = cx(e), y = cy(e); ctx.fillStyle = '#fff'; for (const [dx, dy, r] of [[-8, 0, 9], [0, -5, 10], [8, 0, 9], [0, 5, 9]]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.ellipse(x + 13, y - 3, 5, 6, 0, 0, 7); ctx.fill(); ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BÈÈH', x, e.y - 8 - Math.abs(Math.sin(time * 6)) * 3);
  }
  if (e.mood > 0 || e.angryT > 0) { // le Plumbob au-dessus de la tête
    const px = cx(e), py = e.y - 14 + Math.sin(time * 4) * 2, need = heavyFoe(e) ? WEAPONS.plumbob.bossMood || 3 : WEAPONS.plumbob.mood || 3, c = e.angryT > 0 ? '#ff4757' : ['#2ecc71', '#f1c40f', '#ff9f43'][clamp(e.mood + 3 - need, 0, 2)];
    ctx.save(); ctx.translate(px, py); ctx.scale(Math.cos(time * 3), 1); ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(4, 0); ctx.lineTo(0, 8); ctx.lineTo(-4, 0); ctx.closePath(); ctx.fill(); ctx.restore();
    if (e.angryT > 0) { ctx.fillStyle = '#ff4757'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💢', px + 12, py - 4); }
  }
  if (e.sleepT > 0) { ctx.fillStyle = '#a29bfe'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(e.boss ? '💫' : 'z Z', cx(e) + 10 + Math.sin(time * 3) * 3, e.y - 6 - (time * 10 % 8)); }
  else if (e.torpor > 0) { const need = (WEAPONS.tranq.torpor || 4) * (e.boss ? 3 : e.elite ? 2 : 1); ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(cx(e) - 12, e.y + e.h + 3, 24, 3); ctx.fillStyle = '#a29bfe'; ctx.fillRect(cx(e) - 12, e.y + e.h + 3, 24 * Math.min(1, e.torpor / need), 3); }
  if (e.danceT > 0) { ctx.fillStyle = '#a29bfe'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♪', cx(e) + Math.sin(time * 8) * 10, e.y - 8 - Math.abs(Math.cos(time * 8)) * 6); }
  const x = cx(e);
  if (e.shield) { const sx = x + (e.dir || 1) * (e.w / 2 + 3); ctx.fillStyle = 'rgba(178,190,195,.9)'; ctx.strokeStyle = '#636e72'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(sx - 4, e.y + 2, 8, e.h - 4, 4); ctx.fill(); ctx.stroke(); }
  if (e.sniper) {
    ctx.strokeStyle = '#ff7675'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, e.y - 10, 5, 0, 7); ctx.moveTo(x - 8, e.y - 10); ctx.lineTo(x + 8, e.y - 10); ctx.moveTo(x, e.y - 18); ctx.lineTo(x, e.y - 2); ctx.stroke();
    if (e.aimT > 0) { ctx.strokeStyle = `rgba(255,71,87,${0.3 + 0.5 * (1 - e.aimT / 0.6)})`; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(x, cy(e) - 6); ctx.lineTo(e.ax, e.ay); ctx.stroke(); ctx.setLineDash([]); }
  }
  if (e.diving === 'warn') { ctx.fillStyle = '#ff4757'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', x, e.y - 8); }
  else if (e.diver && !e.diving) { ctx.fillStyle = 'rgba(255,118,117,.8)'; ctx.beginPath(); ctx.moveTo(x - 4, e.y + e.h + 4); ctx.lineTo(x + 4, e.y + e.h + 4); ctx.lineTo(x, e.y + e.h + 10); ctx.fill(); }
}

// Ferme à bots : posée au sommet de la colline du milieu, elle fait apparaître un troll toutes les ~5 s (10 au plus)
function nestTick(e, dt) {
  e.flash -= dt; e.anim += dt; e.t -= dt;
  if (e.t > 0) return;
  e.t = rand(4.5, 6) / D().aggr;
  const alive = room.enemies.filter(o => !o.dead && !EDEF[o.type].nest).length;
  if (alive >= 5 || (e.spawned || 0) >= 10) return;
  e.spawned = (e.spawned || 0) + 1;
  const t = pick(LV().enemies), d = EDEF[t];
  const n = spawnEnemy(room, t, cx(e) - d.w / 2 + rand(-24, 24), d.fly ? e.y - 50 : e.y + e.h - d.h);
  n.t = rand(0.6, 1.2); n.lastHurt = time; n.vy = -250; giveTrait(n);
  e.pulse = 0.4; burst(cx(e), e.y + 6, '#a55eea', 14, 200, 4); floatText(cx(e), e.y - 12, pick(['+1 bot', 'nouveau compte', 'bot spawn']), '#a55eea', 11);
}
function drawNest(e) {
  const x = e.x, y = e.y, w = e.w, h = e.h, glow = (e.pulse = Math.max(0, (e.pulse || 0) - 1 / 60));
  if (glow > 0) { ctx.fillStyle = `rgba(165,94,234,${glow})`; ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, 34, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.roundRect(x, y, w, h, 3); ctx.fill();
  ctx.strokeStyle = '#a55eea'; ctx.lineWidth = 2; ctx.stroke();
  for (let i = 0; i < 4; i++) { ctx.fillStyle = '#636e72'; ctx.fillRect(x + 4, y + 5 + i * 8, w - 8, 5); ctx.fillStyle = Math.sin(time * 9 + i * 2) > 0 ? '#7bed9f' : '#ff4757'; ctx.fillRect(x + w - 9, y + 6 + i * 8, 3, 3); }
  ctx.fillStyle = '#a55eea'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BOTS', x + w / 2, y - 4);
  const k = Math.max(0, e.hp / e.maxHp); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 2, y - 16, w + 4, 5); ctx.fillStyle = '#a55eea'; ctx.fillRect(x - 1, y - 15, (w + 2) * k, 3);
}

// Renforts dans le dos : si Naru reste collé à un bord pendant 7 s alors qu'il reste des trolls, 2 trolls tombent du plafond derrière lui (3 fois par salle au plus)
function updateCamping(dt) {
  if (room.type !== 'combat' || room.open || !room.gh || !room.enemies.length) return;
  if (room.reinfWarn) {
    room.reinfWarn.t -= dt;
    if (room.reinfWarn.t <= 0) {
      for (const x of room.reinfWarn.xs) {
        const tx = Math.floor(x / TILE), t = pick(LV().enemies.filter(k => !EDEF[k].fly)) || pick(LV().enemies), d = EDEF[t];
        const n = spawnEnemy(room, t, x - d.w / 2, (room.ch[tx] + 1) * TILE); n.lastHurt = time; n.t = rand(0.8, 1.4); giveTrait(n);
        burst(x, (room.ch[tx] + 1) * TILE, '#ff7675', 12, 200, 4);
      }
      room.reinfWarn = null;
    }
    return;
  }
  const edgeZone = 7 * TILE, atEdge = cx(P) < edgeZone || cx(P) > RW - edgeZone;
  room.campT = atEdge ? (room.campT || 0) + dt : Math.max(0, (room.campT || 0) - 2 * dt);
  if (room.campT < 7 || (room.reinf || 0) >= 3) return;
  room.campT = 0; room.reinf = (room.reinf || 0) + 1;
  const wallSide = cx(P) < RW / 2 ? -1 : 1, space = wallSide < 0 ? cx(P) - TILE : RW - TILE - cx(P);
  const side = space > 3.5 * TILE ? wallSide : -wallSide, xs = [];
  for (let i = 0; i < 2; i++) {
    const off = side === wallSide ? rand(2.2, Math.min(5, space / TILE - 1)) : rand(4, 7);
    xs.push(clamp(cx(P) + side * (off + i * 1.2) * TILE, 2 * TILE, RW - 2 * TILE));
  }
  room.reinfWarn = { t: 0.9, xs };
  chat(pick(['RENFORTS DANS TON DOS', 'derrière toi !!', 'il campe, ils arrivent', 'le camping c\'est fini']), pick(USERS));
}
function drawCampWarn() {
  if (!room.reinfWarn) return;
  for (const x of room.reinfWarn.xs) {
    const tx = Math.floor(x / TILE), y = (room.ch[tx] + 1) * TILE;
    ctx.fillStyle = `rgba(255,71,87,${0.5 + 0.5 * Math.sin(time * 20)})`; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', x, y + 26);
    ctx.strokeStyle = 'rgba(255,71,87,.35)'; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(x, y + 30); ctx.lineTo(x, (ROWS - room.gh[tx]) * TILE); ctx.stroke(); ctx.setLineDash([]);
  }
}
// Pentes : chaque marche d'une case du sol est dessinée en rampe
function drawSlopes() {
  if (!room.gh) return;
  const F = LV(), gh = room.gh, x0 = Math.max(1, Math.floor(camX / TILE) - 1), x1 = Math.min(room.cols - 2, Math.ceil((camX + W) / TILE) + 1);
  for (let x = x0; x <= x1; x++) {
    const y0 = (ROWS - gh[x]) * TILE, X = x * TILE;
    const k = slopeKind(x), up = k === 'up' || k === 'v', dn = k === 'dn' || k === 'v';
    if (!k) continue;
    ctx.fillStyle = F.tile; ctx.strokeStyle = F.top; ctx.lineWidth = 6; ctx.beginPath();
    if (up && dn) { ctx.moveTo(X, y0 - TILE); ctx.lineTo(X + TILE / 2, y0 - 4); ctx.lineTo(X + TILE, y0 - TILE); ctx.lineTo(X + TILE, y0); ctx.lineTo(X, y0); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(X, y0 - TILE + 3); ctx.lineTo(X + TILE / 2, y0 - 1); ctx.lineTo(X + TILE, y0 - TILE + 3); ctx.stroke(); }
    else if (up) { ctx.moveTo(X, y0); ctx.lineTo(X + TILE, y0 - TILE); ctx.lineTo(X + TILE, y0); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(X - 1, y0 + 3); ctx.lineTo(X + TILE, y0 - TILE + 3); ctx.stroke(); }
    else { ctx.moveTo(X, y0 - TILE); ctx.lineTo(X + TILE, y0); ctx.lineTo(X, y0); ctx.closePath(); ctx.fill(); ctx.beginPath(); ctx.moveTo(X, y0 - TILE + 3); ctx.lineTo(X + TILE + 1, y0 + 3); ctx.stroke(); }
  }
}

// ---------- DÉCOR INTERACTIF : un objet propre à chaque niveau, dans les salles de combat et de défi ----------
// boom = à faire exploser (2 tirs) · drop = suspendu, on tire dessus et il tombe · pad = boost au sol · geyser = jet périodique
// Rien de tout ça ne blesse Naru : c'est un piège à trolls.
const PROPS = {
  narubar:     { kind: 'boom', name: 'Tonneau de Narubière', fx: 'slow', dmg: 3, r: 95, col: '#f5e6a8', word: ['SPLOOSH !', 'TOURNÉE GÉNÉRALE !', 'MOUSSE !'], hint: ['tire sur le tonneau !!', 'tournée générale de mousse'] },
  abysses:     { kind: 'boom', name: 'Bouteille d\'oxygène', fx: 'knock', dmg: 2.5, r: 115, col: '#9fe8ff', word: ['PSCHHHT !', 'BLOUB !'], hint: ['la bouteille d\'oxygène, tire dessus', 'ça va faire des bulles'] },
  arene:       { kind: 'pad', name: 'Pastille de boost', hint: ['passe sur le boost !', 'DÉMOLITION avec le boost'] },
  station:     { kind: 'boom', name: 'Extincteur', fx: 'freeze', dmg: 1.5, r: 115, col: '#dff9fb', word: ['FSHHHH !', 'GIVRÉ !'], hint: ['l\'extincteur gèle tout', 'tire sur l\'extincteur'] },
  outer:       { kind: 'geyser', name: 'Geyser', hint: ['attention au geyser', 'le geyser envoie les trolls en orbite'] },
  supermarche: { kind: 'boom', name: 'Pyramide de conserves', fx: 'cans', dmg: 2, r: 70, col: '#dfe6e9', word: ['BADABOUM !', 'RAYON CONSERVES !'], hint: ['la pyramide de conserves KEKW', 'tire dans les conserves'] },
  clair:       { kind: 'boom', name: 'Pot de peinture', fx: 'paint', dmg: 1.5, r: 85, col: '#c56cf0', word: ['SPLASH !', 'GOMMAGE !'], hint: ['le pot de peinture colle les trolls', 'peins-les'] },
  horde:       { kind: 'boom', name: 'Bidon d\'essence', fx: 'burn', dmg: 4, r: 125, col: '#ff9f43', word: ['BOUM !', 'KABOOM !'], hint: ['le bidon d\'essence !!', 'fais tout péter'] },
  stardoux:    { kind: 'drop', name: 'Ruche', fx: 'bees', dmg: 2.5, col: '#f9ca24', word: ['BZZZZ !', 'LES ABEILLES !'], hint: ['tire sur la ruche', 'les abeilles vont s\'occuper d\'eux'] },
  zims:        { kind: 'drop', name: 'Lustre', fx: 'crush', dmg: 5, col: '#ffd93d', word: ['CRASH !', 'BLING !'], hint: ['le lustre au plafond…', 'tire sur la corde du lustre'] },
  tombeau:     { kind: 'boom', name: 'Jarre maudite', fx: 'poison', dmg: 1, r: 100, col: '#7bed9f', word: ['MALÉDICTION !', 'POUF !'], hint: ['la jarre est maudite, vise-la', 'nuage maudit incoming'] },
  ark:         { kind: 'boom', name: 'Buisson de narcobaies', fx: 'sleep', dmg: 1, r: 115, col: '#a29bfe', word: ['Zzz…', 'NARCO !'], hint: ['les narcobaies endorment les dinos', 'tire dans le buisson'] },
};
const propDmg = d => d * trollHp() * D().ehp; // suit les PV des trolls (étage et mode)

function placeProps(r, F, nearDoor) {
  const def = PROPS[F.key]; r.props = []; r.zones = []; if (!def) return;
  const gh = r.gh, ch = r.ch, n = def.kind === 'pad' || def.kind === 'geyser' ? randi(1, 2) : randi(2, 3);
  for (let t = 0; t < 90 && r.props.length < n; t++) {
    const tx = randi(12, r.cols - 13);
    if (nearDoor(tx) || nearDoor(tx + 1) || gh[tx] !== gh[tx - 1] || gh[tx] !== gh[tx + 1]) continue;
    if (r.props.some(o => Math.abs(o.tx - tx) < 7) || (r.nestTx !== undefined && Math.abs(tx - r.nestTx) < 5)) continue;
    if (r.springs.some(o => Math.abs(o.tx - tx) < 3) || r.plants.some(o => Math.abs(Math.floor(o.x / TILE) - tx) < 3)) continue;
    const gy = (ROWS - gh[tx]) * TILE, x = tx * TILE + TILE / 2, box = { x: x - 22, y: gy - 44, w: 44, h: 44 };
    if (r.cages.some(o => overlap(o, box)) || r.chests.some(o => overlap(o, box))) continue;
    if (def.kind === 'drop') {
      let ay = ROWS - gh[tx] - 1; while (ay > 0 && !r.grid[ay][tx]) ay--; // accroché sous la première plateforme (ou le plafond) au-dessus
      const top = (ay + 1) * TILE;
      if (gy - top < 6 * TILE) continue;
      r.props.push({ kind: 'drop', tx, x, top, y: top + randi(1, 2) * TILE, gy, w: 30, h: 26, st: 'hang', vy: 0, hits: new Set(), hp: 1, life: 4 });
    } else {
      let clear = true; for (let y = ROWS - gh[tx] - 1; y >= ROWS - gh[tx] - 3; y--) if (r.grid[y][tx]) clear = false;
      if (!clear) continue;
      if (def.kind === 'boom') r.props.push({ kind: 'boom', tx, x, y: gy - 30, gy, w: 26, h: 30, hp: 2, hurt: 0 });
      else if (def.kind === 'pad') r.props.push({ kind: 'pad', tx, x, y: gy - 6, gy, w: 44, h: 6, cd: 0 });
      else { // le jet s'arrête au premier obstacle au-dessus (plateforme, mur, plafond)
        let hTop = ROWS - gh[tx] - 1; while (hTop > 0 && hTop > ROWS - gh[tx] - 11 && !r.grid[hTop][tx] && !r.grid[hTop][tx - 1] && !r.grid[hTop][tx + 1]) hTop--;
        const jet = gy - (hTop + 1) * TILE; if (jet < 4 * TILE) continue; // trop bas : pas de geyser ici
        r.props.push({ kind: 'geyser', tx, x, y: gy - 12, gy, w: 34, h: 12, st: 'idle', t: rand(1.5, 4), tick: 0, jet });
      }
    }
  }
}
const propBox = o => ({ x: o.x - o.w / 2, y: o.y, w: o.w, h: o.h });
// un tir touche-t-il un objet du décor ?
function hitProp(b) {
  for (const o of room.props) {
    if (!(o.kind === 'boom' && !o.dead) && !(o.kind === 'drop' && o.st === 'hang')) continue;
    const bx = propBox(o); if (o.kind === 'drop') { bx.y = o.top; bx.h = o.y + o.h - o.top; } // la corde compte aussi
    if (b.x + b.r < bx.x || b.x - b.r > bx.x + bx.w || b.y + b.r < bx.y || b.y - b.r > bx.y + bx.h) continue;
    if (b.propHits && b.propHits.has(o)) continue;
    (b.propHits = b.propHits || new Set()).add(o);
    if (!b.pierce) b.life = 0;
    burst(b.x, b.y, '#fff', 4, 90, 2);
    if (o.kind === 'drop') { o.st = 'fall'; floatText(o.x, o.y - 10, '*crac*', '#fff', 12); }
    else { o.hp--; o.hurt = 0.2; if (o.hp <= 0) propBoom(o); }
    if (b.life <= 0) return;
  }
}
function propBoom(o) {
  if (o.dead) return; o.dead = true;
  const def = PROPS[LV().key], x = o.x, y = o.y + o.h / 2, dmg = propDmg(def.dmg);
  rings.push({ x, y, r: 10, max: def.r, col: def.col, life: 0.4 });
  burst(x, y, def.col, 30, 340, 5); shake = Math.max(shake, 8); rumble(200, 0.6);
  floatText(x, o.y - 14, pick(def.word), def.col, 18);
  for (const e of room.enemies) {
    if (e.dead || e.intangible || dist(cx(e), cy(e), x, y) > def.r + Math.max(e.w, e.h) / 2) continue;
    const dir = Math.sign(cx(e) - x) || 1;
    hurtEnemy(e, dmg, dir * 300, true);
    if (e.dead) continue;
    if (def.fx === 'slow') { e.slow = Math.max(e.slow, 3.5); floatText(cx(e), e.y - 14, 'collant…', def.col, 11); }
    else if (def.fx === 'knock') { pushEnemy(e, dir * 100, -50); e.vx = dir * 400; e.vy = -300; }
    else if (def.fx === 'freeze' && !e.boss) { e.frozen = 2.2; floatText(cx(e), e.y - 14, 'gelé !', '#74b9ff', 12); }
    else if (def.fx === 'burn') { e.burnT = 3; e.burnDps = Math.max(e.burnDps || 0, dmg * 0.3); }
    else if (def.fx === 'sleep' && !e.boss) { e.frozen = 3; floatText(cx(e), e.y - 14, 'Zzz…', '#a29bfe', 13); }
  }
  if (def.fx === 'cans') for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + rand(-1.2, 1.2), sp = rand(380, 560);
    bullets.push({ x, y: o.y + 6, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, dmg: dmg * 0.6, r: 5, life: 1.4, rot: 0, hits: new Set(), g: 1100, age: 0, can: true, propHits: new Set([o]) }); }
  if (def.fx === 'paint') room.zones.push({ fx: 'paint', x, y: o.gy, r: 95, life: 7, max: 7, col: def.col, tick: 0 });
  if (def.fx === 'poison') room.zones.push({ fx: 'poison', x, y: o.gy, r: 100, life: 5, max: 5, col: def.col, tick: 0, dmg: dmg * 0.35 });
  for (const o2 of room.props) if (o2 !== o && o2.kind === 'boom' && !o2.dead && Math.abs(o2.x - x) < def.r) o2.fuse = 0.18; // réaction en chaîne
  if (Math.random() < 0.5) chat(pick(['KABOOM', 'le décor a parlé', 'c\'est de toute beauté', 'utilise le décor, big brain', 'les trolls ont rien vu venir']));
}
// renverser un troll quand on fonce dessus en boost (Croquette League)
const DASH_RECHARGE = 1.3; // secondes par charge de dash
const dashRecharge = () => DASH_RECHARGE * (famN('mob') >= 3 ? 0.55 : famN('mob') >= 2 ? 0.75 : 1);
function stomp(e) { // CrazyGroot : on rebondit sur la tête des trolls
  if (!P.stomp || P.vy < 60 || e.intangible || P.y + P.h - e.y > 18) return false;
  hurtEnemy(e, naruDmg() * 3, 0, true); P.vy = -560; P.inv = Math.max(P.inv, 0.15);
  floatText(cx(e), e.y - 18, pick(['BOING', 'BÊÊÊ', 'chèvre !']), '#a3cb38', 14); burst(cx(e), e.y, '#a3cb38', 10, 180, 3);
  return true;
}
function demolish(e) {
  if (!(P.boostT > 0) || e.boss || EDEF[e.type].nest) return false;
  if (e.demoAt && time - e.demoAt < 0.5) return true;
  e.demoAt = time; const dir = Math.sign(cx(e) - cx(P)) || P.facing;
  hurtEnemy(e, naruDmg() * 3, dir * 500, true); pushEnemy(e, dir * 60, -30);
  floatText(cx(e), e.y - 18, 'DÉMOLITION !', '#ff8c1a', 15); burst(cx(e), cy(e), '#ff8c1a', 16, 300, 4); shake = Math.max(shake, 6);
  if (Math.random() < 0.3) chat(pick(['DEMO !!', 'what a save! (non)', 'il l\'a démoli', 'calculated']));
  return true;
}
function updateProps(dt) {
  if (P.aura) { // EdwigeRiyuk : l'aura de Naru
    P.auraT = (P.auraT || 0) - dt;
    if (P.auraT <= 0) { P.auraT = 0.5; for (const e of room.enemies) if (!e.dead && !e.intangible && dist(cx(e), cy(e), cx(P), cy(P)) < 90 * chaosK() + Math.max(e.w, e.h) / 2) { hurtEnemy(e, playerDmg() * RAR(P.rarity).dmg * 0.6, 0, true, true); if (famLv('lola') >= 3) elemReact(e, 'feu', playerDmg() * 0.6); } }
  }
  if (P.boostT > 0) { P.boostT -= dt; if (Math.random() < 0.8) particles.push({ x: cx(P) - P.facing * 10, y: P.y + P.h - 6, vx: -P.facing * rand(40, 120), vy: rand(-40, 10), life: 0.35, max: 0.35, col: pick(['#ff8c1a', '#ffd93d', '#ff4757']), size: 4 }); }
  if (!room.props) return;
  const def = PROPS[LV().key];
  for (const o of room.props) {
    if (o.kind === 'boom') { o.hurt = Math.max(0, (o.hurt || 0) - dt); if (o.fuse !== undefined && !o.dead && (o.fuse -= dt) <= 0) propBoom(o); }
    else if (o.kind === 'drop' && o.st === 'fall') {
      o.vy += 1500 * dt; o.y += o.vy * dt;
      for (const e of room.enemies) if (!e.dead && !o.hits.has(e) && overlap(e, propBox(o))) { o.hits.add(e); hurtEnemy(e, propDmg(def.dmg), 0, true); }
      if (o.y + o.h >= o.gy) { // atterrissage
        o.y = o.gy - o.h; o.st = 'done'; shake = Math.max(shake, 7); rumble(160, 0.5);
        burst(o.x, o.gy - 6, def.col, 26, 280, 4); floatText(o.x, o.gy - 46, pick(def.word), def.col, 17);
        for (const e of room.enemies) if (!e.dead && !o.hits.has(e) && Math.abs(cx(e) - o.x) < 60 && Math.abs(e.y + e.h - o.gy) < 40) hurtEnemy(e, propDmg(def.dmg) * 0.6, Math.sign(cx(e) - o.x) * 300, true);
        if (def.fx === 'bees') room.zones.push({ fx: 'bees', x: o.x, y: o.gy, r: 115, life: 5, max: 5, col: def.col, tick: 0, dmg: propDmg(def.dmg) * 0.3 });
        if (Math.random() < 0.5) chat(pick(['il est tombé pile dessus', 'CRASH KEKW', 'la physique', 'le décor > les armes']));
      }
    }
    else if (o.kind === 'drop' && o.st === 'done') o.life -= dt;
    else if (o.kind === 'pad') {
      o.cd = Math.max(0, o.cd - dt);
      if (o.cd <= 0 && P.x + P.w > o.x - o.w / 2 && P.x < o.x + o.w / 2 && Math.abs(P.y + P.h - o.gy) < 10) {
        o.cd = 7; P.boostT = 3; floatText(cx(P), P.y - 20, 'BOOST !', '#ff8c1a', 16); burst(o.x, o.gy - 4, '#ff8c1a', 18, 240, 4);
        if (Math.random() < 0.4) chat(pick(['100 % boost', 'il a le boost, ATTENTION', 'boost pad volé KEKW']));
      }
    }
    else if (o.kind === 'geyser') {
      o.t -= dt;
      if (o.t <= 0) { if (o.st === 'idle') { o.st = 'warn'; o.t = 0.9; } else if (o.st === 'warn') { o.st = 'erupt'; o.t = 1.3; shake = Math.max(shake, 4); } else { o.st = 'idle'; o.t = rand(2.5, 4); } }
      if (o.st === 'warn' && Math.random() < 0.5) particles.push({ x: o.x + rand(-10, 10), y: o.gy - 10, vx: rand(-20, 20), vy: rand(-120, -60), life: 0.4, max: 0.4, col: '#dfe6e9', size: 4 });
      if (o.st === 'erupt') {
        const col = { x: o.x - 22, y: o.gy - o.jet, w: 44, h: o.jet };
        o.tick -= dt; const hit = o.tick <= 0; if (hit) o.tick = 0.35;
        for (const e of room.enemies) if (!e.dead && !e.boss && overlap(e, col)) { if (!EDEF[e.type].fly) { e.vy = -700; e.onGround = false; } else e.y = Math.max(32, e.y - 300 * dt); if (hit) hurtEnemy(e, propDmg(1.2), 0, true, true); }
        if (overlap(P, col)) { P.vy = -820; P.onGround = false; P.coyote = 0; }
        if (Math.random() < 0.9) particles.push({ x: o.x + rand(-16, 16), y: o.gy - rand(0, o.jet - 20), vx: rand(-30, 30), vy: rand(-260, -120), life: 0.5, max: 0.5, col: pick(['#dff9fb', '#c7ecee', '#fff']), size: rand(3, 6) });
      }
    }
  }
  room.props = room.props.filter(o => !(o.kind === 'drop' && o.st === 'done' && o.life <= 0) && !(o.kind === 'boom' && o.dead));
  for (const z of room.zones) { // flaque de peinture, nuage maudit, essaim d'abeilles
    z.life -= dt; z.tick -= dt; const hit = z.tick <= 0; if (hit) z.tick = 0.4;
    for (const e of room.enemies) if (!e.dead && dist(cx(e), e.y + e.h, z.x, z.y) < z.r) {
      if (z.fx === 'paint') e.slow = Math.max(e.slow, 0.3);
      else if (hit) hurtEnemy(e, z.dmg, 0, true, true);
    }
  }
  room.zones = room.zones.filter(z => z.life > 0);
}
function drawProps() {
  if (!room.props) return;
  for (const z of room.zones) {
    const a = Math.min(1, z.life / 1.2);
    if (z.fx === 'paint') { ctx.fillStyle = `rgba(197,108,240,${0.55 * a})`; ctx.beginPath(); ctx.ellipse(z.x, z.y - 2, z.r, 9, 0, 0, 7); ctx.fill(); ctx.fillStyle = `rgba(255,159,243,${0.6 * a})`; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(z.x - z.r * 0.6 + i * z.r * 0.4, z.y - 3, 5, 0, 7); ctx.fill(); } }
    else if (z.fx === 'poison') { for (let i = 0; i < 7; i++) { ctx.fillStyle = `rgba(123,237,159,${0.22 * a})`; ctx.beginPath(); ctx.arc(z.x + Math.cos(time * 1.3 + i) * z.r * 0.6, z.y - 30 - Math.sin(time * 1.7 + i * 2) * 22, 26, 0, 7); ctx.fill(); } }
    else if (z.fx === 'bees') { ctx.fillStyle = `rgba(30,30,30,${a})`; for (let i = 0; i < 14; i++) { const bx = z.x + Math.sin(time * 5 + i * 1.7) * z.r * 0.8, by = z.y - 40 + Math.cos(time * 6.3 + i * 2.3) * 32; ctx.fillStyle = i % 2 ? '#f9ca24' : '#2d3436'; ctx.fillRect(bx - 2, by - 1.5, 4, 3); } }
  }
  for (const o of room.props) {
    const sh = o.hurt > 0 ? Math.sin(time * 80) * 2 : 0, x = o.x + sh, top = o.y, k = LV().key;
    ctx.save();
    if (o.kind === 'boom') {
      if (o.fuse !== undefined) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(time * 40);
      if (k === 'narubar') { ctx.fillStyle = '#8d5524'; ctx.beginPath(); ctx.roundRect(x - 13, top + 2, 26, 28, 6); ctx.fill(); ctx.fillStyle = '#4a2c12'; ctx.fillRect(x - 13, top + 8, 26, 3); ctx.fillRect(x - 13, top + 21, 26, 3); ctx.fillStyle = '#f5e6a8'; ctx.beginPath(); ctx.ellipse(x, top + 3, 13, 5, 0, 0, 7); ctx.fill(); }
      else if (k === 'abysses') { ctx.fillStyle = '#d0d6da'; ctx.beginPath(); ctx.roundRect(x - 9, top + 4, 18, 26, 8); ctx.fill(); ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 3, top - 1, 6, 6); ctx.fillStyle = '#0984e3'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('O₂', x, top + 20); }
      else if (k === 'station') { ctx.fillStyle = '#d63031'; ctx.beginPath(); ctx.roundRect(x - 8, top + 4, 16, 26, 6); ctx.fill(); ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 3, top, 7, 5); ctx.fillRect(x + 4, top + 1, 7, 3); ctx.fillStyle = '#fff'; ctx.fillRect(x - 6, top + 13, 12, 6); }
      else if (k === 'supermarche') { for (const [cx2, cy2] of [[-10, 20], [0, 20], [10, 20], [-5, 10], [5, 10], [0, 0]]) { ctx.fillStyle = '#b2bec3'; ctx.fillRect(x + cx2 - 4.5, top + cy2, 9, 10); ctx.fillStyle = '#e17055'; ctx.fillRect(x + cx2 - 4.5, top + cy2 + 3, 9, 4); } }
      else if (k === 'clair') { ctx.fillStyle = '#b2bec3'; ctx.beginPath(); ctx.roundRect(x - 11, top + 8, 22, 22, 3); ctx.fill(); ctx.fillStyle = '#c56cf0'; ctx.fillRect(x - 11, top + 8, 22, 5); ctx.fillRect(x + 4, top + 12, 4, 9); ctx.strokeStyle = '#636e72'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x, top + 8, 10, Math.PI, 0); ctx.stroke(); }
      else if (k === 'horde') { ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.roundRect(x - 11, top + 5, 22, 25, 3); ctx.fill(); ctx.fillStyle = '#2d3436'; ctx.fillRect(x + 2, top, 7, 6); ctx.fillStyle = '#f9ca24'; ctx.beginPath(); ctx.moveTo(x - 5, top + 24); ctx.lineTo(x, top + 13); ctx.lineTo(x + 5, top + 24); ctx.fill(); }
      else if (k === 'tombeau') { ctx.fillStyle = '#d9b779'; ctx.beginPath(); ctx.ellipse(x, top + 18, 11, 13, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.moveTo(x - 7, top + 6); ctx.lineTo(x - 4, top - 2); ctx.lineTo(x, top + 4); ctx.lineTo(x + 4, top - 2); ctx.lineTo(x + 7, top + 6); ctx.fill(); ctx.fillStyle = '#7bed9f'; ctx.fillRect(x - 6, top + 16, 12, 3); }
      else if (k === 'ark') { ctx.fillStyle = '#2e7d32'; for (const [dx, dy, rr] of [[-8, 20, 10], [8, 20, 10], [0, 11, 11]]) { ctx.beginPath(); ctx.arc(x + dx, top + dy, rr, 0, 7); ctx.fill(); } ctx.fillStyle = '#a29bfe'; for (const [dx, dy] of [[-9, 16], [-2, 8], [6, 14], [10, 22], [-5, 24], [2, 19]]) { ctx.beginPath(); ctx.arc(x + dx, top + dy, 2.6, 0, 7); ctx.fill(); } }
      if (o.hp < 2) { ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x - 4, top + 6); ctx.lineTo(x + 1, top + 14); ctx.lineTo(x - 2, top + 20); ctx.stroke(); } // fissure après un tir
    }
    else if (o.kind === 'drop') {
      if (o.st === 'done') ctx.globalAlpha = Math.min(1, o.life);
      if (o.st === 'hang') { ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(o.x, o.top); ctx.lineTo(o.x, top); ctx.stroke(); }
      if (k === 'zims') { ctx.fillStyle = '#e1b12c'; ctx.beginPath(); ctx.moveTo(x - 15, top + 12); ctx.lineTo(x + 15, top + 12); ctx.lineTo(x + 6, top + 22); ctx.lineTo(x - 6, top + 22); ctx.fill(); ctx.fillRect(x - 2, top, 4, 12); for (const dx of [-13, 0, 13]) { ctx.fillStyle = '#fff'; ctx.fillRect(x + dx - 1.5, top + 4, 3, 8); if (o.st === 'hang') { ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(x + dx, top + 2 + Math.sin(time * 9 + dx) * 0.8, 2.5, 0, 7); ctx.fill(); } } }
      else { ctx.fillStyle = '#f9ca24'; ctx.beginPath(); ctx.ellipse(x, top + 13, 14, 13, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#b8860b'; for (let i = 0; i < 3; i++) ctx.fillRect(x - 13, top + 6 + i * 6, 26, 2); ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.arc(x, top + 18, 3, 0, 7); ctx.fill(); }
    }
    else if (o.kind === 'pad') {
      const on = o.cd <= 0, g = on ? 0.6 + 0.4 * Math.sin(time * 6) : 0.25;
      ctx.fillStyle = `rgba(255,140,26,${g})`; ctx.shadowColor = '#ff8c1a'; ctx.shadowBlur = on ? 14 : 0;
      ctx.beginPath(); ctx.ellipse(o.x, o.gy - 3, o.w / 2, 5, 0, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      if (!on) { ctx.strokeStyle = '#ff8c1a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(o.x, o.gy - 18, 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - o.cd / 7)); ctx.stroke(); }
      else { ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BOOST', o.x, o.gy - 12 - Math.abs(Math.sin(time * 4)) * 3); }
    }
    else if (o.kind === 'geyser') {
      ctx.fillStyle = '#4a3b2a'; ctx.beginPath(); ctx.moveTo(o.x - 20, o.gy); ctx.lineTo(o.x - 9, o.gy - 12); ctx.lineTo(o.x + 9, o.gy - 12); ctx.lineTo(o.x + 20, o.gy); ctx.fill();
      ctx.fillStyle = '#1e272e'; ctx.fillRect(o.x - 7, o.gy - 13, 14, 3);
      if (o.st === 'erupt') { const gr = ctx.createLinearGradient(0, o.gy - o.jet, 0, o.gy); gr.addColorStop(0, 'rgba(223,249,251,.15)'); gr.addColorStop(1, 'rgba(223,249,251,.85)'); ctx.fillStyle = gr; const w = 18 + Math.sin(time * 30) * 3; ctx.fillRect(o.x - w, o.gy - o.jet, w * 2, o.jet - 10); }
      else if (o.st === 'warn') { ctx.fillStyle = '#ff7675'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', o.x, o.gy - 20 - Math.abs(Math.sin(time * 12)) * 4); }
    }
    ctx.restore();
  }
}
// ---------- SALLE DE RAID (ex-salle de défi, clé interne 'defi') : des vagues de trolls, un gros loot à la clé ----------
function makeWaves(F) {
  const nW = floorIdx >= 2 ? 4 : 3, waves = [];
  for (let w = 0; w < nW; w++) {
    const n = clamp(Math.round((3 + w * 2 + floorIdx) * D().count), 3, 12), list = [];
    if (w === nW - 1 && F.combo) list.push(...F.combo, ...F.combo); // dernière vague : le duo de synergie, en double
    while (list.length < n) list.push(pick(F.enemies));
    waves.push(list);
  }
  return waves;
}
function spawnWave() {
  const list = room.waves[room.wave]; room.wave++;
  for (const t of list) {
    let e;
    for (let k = 0; k < 8; k++) { // pas sur la tête de Naru
      e = spawnEnemy(room, t);
      if (dist(cx(e), cy(e), cx(P), cy(P)) > 170 || k === 7) break;
      room.enemies.pop();
    }
    e.t = rand(0.8, 1.6); giveTrait(e); burst(cx(e), cy(e), '#ff9f43', 12, 180, 4);
    const pk = EDEF[t].pack; if (pk) for (let k = 1; k < pk; k++) spawnEnemy(room, t, packX(room, e), EDEF[t].fly ? clamp(e.y + rand(-30, 30), 40, H - 80) : e.y);
  }
  const last = room.wave === room.waves.length;
  if (banner && banner.defiIntro) { floatText(cx(P), P.y - 30, `Vague ${room.wave} / ${room.waves.length}`, '#ff9f43', 18, 2); } // le texte d'entrée reste lisible jusqu'au bout
  else showBanner(`Vague ${room.wave} / ${room.waves.length}`, last ? 'Dernière vague : le duo de synergie, en double !' : pick(['Ça arrive de partout.', 'Le chat compte sur toi.', 'Courage, pépouze.']), '#ff9f43', 4, true);
  chat(last ? pick(['DERNIÈRE VAGUE', 'allez allez allez', 'on y croit !!']) : pick(['encore ?!', 'ils sont combien', 'tiens bon Naru']));
}
function updateDefi(dt) {
  if (room.type !== 'defi' || room.waveDone || room.wave === undefined) return;
  if (room.enemies.length) return;
  room.waveT -= dt;
  if (room.waveT > 0) return;
  if (room.wave < room.waves.length) { spawnWave(); room.waveT = 1.6; return; }
  // défi réussi : la récompense
  room.waveDone = true; room.locked = false; shake = 10; rumble(400, 0.8);
  const wpTxt = '  ·  et ' + riskPrize(cx(P), 13).txt;
  const b = pick(BOOSTS), sub = b.fx();
  const nCoins = 10 + floorIdx * 5;
  for (let i = 0; i < nCoins; i++) room.pickups.push({ kind: 'coin', x: cx(P) + rand(-20, 20), y: cy(P) - 40, vx: rand(-260, 260), vy: rand(-520, -260), w: 10, h: 10, t: 0 });
  room.pickups.push({ kind: 'key', x: cx(P), y: cy(P) - 40, vx: rand(-60, 60), vy: -420, w: 18, h: 12, t: 0 });
  room.pickups.push({ kind: 'bibite', x: cx(P) - 30, y: cy(P) - 40, vx: rand(-90, 90), vy: -440, w: 14, h: 16, t: 0 });
  room.pickups.push({ kind: 'heart', x: cx(P) + 30, y: cy(P) - 40, vx: 80, vy: -380, w: 14, h: 12, t: 0 });
  showBanner('RAID REPOUSSÉ !', `${b.label} (${sub})  ·  ${nCoins} Narouuuz, une clé, un cœur, une Bibiffle${wpTxt}`, '#ffd93d', 12);
  burst(cx(P), cy(P), '#ffd93d', 50, 380, 6);
  chat('GGGGG LE RAID', 'VinsGecko'); chat(pick(['le loot de fou', 'c\'est de toute beauté', 'incroyaaaaable']), 'ChesterZedog');
}

function genRoom(type, F, c) {
  // les salles de combat font 1,5 à 2 écrans de large (défilement horizontal), les autres tiennent dans un écran
  const wide = type === 'combat' || type === 'defi' || type === 'temps';
  RC = type === 'combat' ? randi(52, 70) : type === 'defi' ? randi(34, 40) : type === 'temps' ? (funFlat(c.fun) ? COLS : randi(40, 46)) : COLS; RW = RC * TILE;
  const doors = c.doors;
  const g = Array.from({ length: ROWS }, () => Array(RC).fill(0));
  for (let x = 0; x < RC; x++) { g[ROWS - 1][x] = 1; g[0][x] = 1; }
  for (let y = 0; y < ROWS; y++) { g[y][0] = 1; g[y][RC - 1] = 1; }
  if (doors.L) for (let y = ROWS - 4; y <= ROWS - 2; y++) g[y][0] = 3;
  if (doors.R) for (let y = ROWS - 4; y <= ROWS - 2; y++) g[y][RC - 1] = 3;
  // ouverture au plafond (3 cases) et trappe au sol (4 cases) : jamais au centre des petites salles (piédestaux, Zato, Naroue)
  const side = () => (type === 'shop' || Math.random() < 0.5 ? randi(3, 6) : randi(COLS - 9, COLS - 7)); // boutique : à gauche, loin des piédestaux
  let up = null, down = null;
  if (doors.U) up = wide ? randi(12, RC - 16) : pick([9, 10, 20]); // en haut de l'écran : entre le HUD, la mini-carte et le chat
  if (doors.D) {
    for (let t = 0; t < 30; t++) { down = wide ? randi(12, RC - 16) : side(); if (up === null || Math.abs(down - up) >= 9) break; }
  }
  const r = { type, cols: RC, grid: g, blackout: 0, open: !wide && type !== 'boss', enemies: [], cages: [], chests: [], plants: [], pickups: [],
    pedestals: [], wheel: null, npc: null, hazards: [], ball: null, cleared: false, deco: [], up, down, portal: null };
  const nearDoor = x => (up !== null && x >= up - 6 && x <= up + 8) || (down !== null && x >= down - 2 && x <= down + 5);

  const plat = (x, y, len) => { for (let i = 0; i < len; i++) if (x + i > 0 && x + i < RC - 1 && g[y][x + i] === 0) g[y][x + i] = 2; };

  if (type === 'combat') {
    buildTerrain(r, g, RC, doors, nearDoor, plat);
    const gh = r.gh;
    if (Math.random() < 0.65) { // ferme à bots au sommet de la colline du milieu
      let best = -1;
      for (let x = Math.round(RC * 0.33); x <= Math.round(RC * 0.67); x++)
        if (!nearDoor(x) && gh[x - 1] === gh[x] && gh[x + 1] === gh[x] && !r.springs.some(sp => Math.abs(sp.tx - x) < 3) && (best < 0 || gh[x] > gh[best] || (gh[x] === gh[best] && Math.random() < 0.3))) best = x;
      if (best > 0) r.nestTx = best;
    }
    const n = clamp(Math.round((RC / 12 + depthAdd('count') + c.d / 3) * D().count), 4, 14);
    const roster = Math.random() < 0.55 && F.combo ? [...F.combo] : []; // une salle sur deux : le duo de synergie du niveau
    const order = shuffle(r.areas.map((a, i) => i));
    for (let i = 0; i < n; i++) {
      r.spawnRange = r.areas[order[i % order.length]]; // chaque mini-salle a ses trolls : moins de paquets
      const e = spawnEnemy(r, roster[i] || pick(F.enemies)); giveTrait(e);
      const pk = EDEF[e.type].pack; // essaims et meutes : on en fait apparaître plusieurs d'un coup
      if (pk) for (let k = 1; k < pk; k++) spawnEnemy(r, e.type, packX(r, e), EDEF[e.type].fly ? clamp(e.y + rand(-30, 30), 40, H - 80) : e.y);
    }
    r.spawnRange = null;
    if (r.nestTx !== undefined) spawnEnemy(r, 'nid', r.nestTx * TILE + (TILE - 34) / 2, (ROWS - gh[r.nestTx]) * TILE - 40);
    for (let k = 0; k < (c.cage || 0); k++) placeCage(r);
    if (c.chest) placeChest(r, nearDoor);
    for (let i = 0; i < randi(0, 2); i++) {
      const px = randi(12, RC - 12);
      if (gh[px] > 0 && gh[px - 1] === gh[px] && gh[px + 1] === gh[px] && !(r.nestTx !== undefined && Math.abs(px - r.nestTx) < 4) && !r.springs.some(sp => Math.abs(sp.tx - px) < 4)) r.plants.push( // jamais collée à un tremplin, même sur la marche voisine
        { x: px * TILE + 4, y: (ROWS - gh[px]) * TILE - 28, w: 22, h: 28, used: false });
    }
    placeProps(r, F, nearDoor);
  } else if (type === 'elite') { // MINI-BOSS : une arène comme celle du boss, une seule créature (celle du niveau)
    plat(4, 14, 6); plat(COLS - 10, 14, 6); plat(12, 11, 8); plat(8, 8, 5); plat(COLS - 13, 8, 5);
    r.open = false; r.locked = true; r.gh = Array(RC).fill(1); // sol plat (piédestal de récompense)
    const k = MINI_OF[F.key] || 'roiSpoil', d = EDEF[k];
    const e = spawnEnemy(r, k, W * 0.7 - d.w / 2, d.fly ? 120 : (ROWS - 1) * TILE - d.h);
    e.mini = true; e.boss = true; e.canStep = false; e.t = 0.6; e.elite = { key: 'mini', name: d.title, col: '#ff7f50', desc: d.sub }; // « boss » pour les effets (gel, mouton, BAN…), mais pas pour la fin d'étage ni le tarif du retard
  } else if (type === 'temps') { // SALLE DE JEU : Stand de tir (cibles), Raid de viewers, Tape-troll ou Troll piñata
    r.fun = c.fun || 'cibles'; r.locked = true;
    if (funFlat(r.fun)) { // un seul écran, sol plat et quelques plateformes : tout se voit
      if (r.fun !== 'foot') { plat(4, 14, 6); plat(COLS - 10, 14, 6); plat(12, 11, 8); } r.gh = Array(RC).fill(1);
      if (r.fun === 'taupe') r.holes = makeHoles(r);
    } else {
      buildTerrain(r, g, RC, doors, nearDoor, plat);
      if (r.fun === 'cibles') r.targets = makeTargets(r, RC); // des cibles un peu partout, fixes ou sur des trajectoires visibles ; un tir = une cible
      placeProps(r, F, nearDoor);
    }
  } else if (type === 'defi') { // arène : relief de combat, pas de trolls au départ ; les vagues commencent à l'entrée
    buildTerrain(r, g, RC, doors, nearDoor, plat);
    r.locked = true; r.waves = makeWaves(F);
    placeProps(r, F, nearDoor);
  } else if (type === 'start') {
    plat(5, 14, 5); plat(COLS - 10, 14, 5); plat(12, 11, 8);
    if (Math.random() < 0.5) r.plants.push({ x: 15 * TILE, y: (ROWS - 1) * TILE - 28, w: 22, h: 28, used: false });
  } else if (type === 'boss') {
    const bk = F.boss;
    plat(4, 14, 6); plat(COLS - 10, 14, 6); plat(12, 11, 8);
    if (bk !== 'julien') { plat(8, 8, 5); plat(COLS - 13, 8, 5); }
    spawnEnemy(r, bk, W * 0.7 - EDEF[bk].w / 2, EDEF[bk].fly ? 120 : (ROWS - 1) * TILE - EDEF[bk].h);
    if (bk === 'julien') r.ball = { x: W / 2, y: 200, vx: 0, vy: 0, rad: 18, lastHit: null }; // 11/12/2026 : 24 → 18
    if (bk === 'rex') { spawnEnemy(r, 'pteroAlpha', W * 0.3, 110); r.enemies.forEach(e => { if (e.boss) e.duo = true; }); } // ARK : le Rex et son ptéro
    if (bk === 'calendrier') { spawnEnemy(r, 'braqueuse', 21.5 * TILE - EDEF.braqueuse.w / 2, 8 * TILE - EDEF.braqueuse.h); r.enemies.forEach(e => { if (e.boss) e.duo = true; }); } // GTA 6 : Jayson et Lucía
  } else {
    plat(5, 14, 5); plat(COLS - 10, 14, 5); if (type !== 'naroue') plat(12, 11, 8);
    if (type === 'treasure') {
      const o = weaponOffer(), pd = makePedestal(W / 2 - 15, (ROWS - 1) * TILE, o.k, 0, o.rar); pd.up = o.up; r.pedestals.push(pd);
      if (pd.rar === 3) chat(pick(['je vois du doré là', 'LÉGENDAIRE ?!', 'le loot brille']));
      if (Math.random() < 0.15) r.pedestals.push(makePedestal(W / 2 + 105, (ROWS - 1) * TILE, 'bibite', 0)); // et parfois une Bibiffle
      if (Math.random() < 0.15) { const cg = makeCage(W / 2 - 150, (ROWS - 1) * TILE - 24 - 30, true); if (cg) r.cages.push(cg); } // et parfois (15 %, 25 % avant le 11/12/2026) un potichat, dans sa cage, sur un piédestal
      if (Math.random() < 0.5) r.plants.push({ x: 8 * TILE, y: (ROWS - 1) * TILE - 28, w: 22, h: 28, used: false });
    } else if (type === 'shop') {
      r.npc = { x: W / 2 - 20, y: (ROWS - 1) * TILE - 50, w: 40, h: 50, name: 'Zato', queue: [], cur: null, t: 0, idleT: 3 };
      // une seule arme : chaque partie, on fait avec ce que le jeu propose (déc. 2026).
      // 11/12/2026 (3e réglage) : n'importe quelle arme débloquée, la tienne comprise (même rareté possible : ses passifs changent),
      // au moins rare, tirée au hasard : 65 % rare, 28 % épique, 7 % légendaire (~1 partie sur 5 voit une légendaire chez Zato).
      // Ce tirage ignore la rareté de la partie.
      const u = Math.random(), o1 = { k: pick(startPool()), rar: u < 0.07 ? 3 : u < 0.35 ? 2 : 1, up: false };
      // prix de base : ×1 / ×1,5 / ×2 selon l'étage, multiplié par la difficulté ; l'inflation Zato s'applique par-dessus (zatoPrice)
      const fm = (1 + floorIdx * 0.5) * PRICE_K;
      const sale = (x, item, base, rar, up, xp) => { const pd = makePedestal(x, (ROWS - 1) * TILE, item, 0, rar); if (xp) pd.xp = xp; pd.base = base * RAR(rar).price * (famN('biz') >= 3 ? 0.65 : famN('biz') >= 2 ? 0.8 : 1) * (P.speculoos ? 0.9 : 1); pd.up = up; zatoPrice(pd); r.pedestals.push(pd); };
      // 11/12/2026 : plus de Bibiffle, de câlin à emporter ni de boost (trop d'objets en vente)
      sale(W / 2 - 150, o1.k, 20 * fm, o1.rar, o1.up, o1.xp);
      sale(W / 2 - 260, 'affutage', 35 * fm); // Affûtage : Zato améliore TON arme (voir affutageFx)
      sale(W / 2 + 60, 'cle', 15 * fm); // une clé de coffre, pour qui a des Narouuuz
      sale(W / 2 + 170, 'gaspacho', 8 * fm);
    } else if (type === 'prems') {
      r.open = false; r.locked = true; // tout se verrouille : il faut choisir
      r.lou = { x: W / 2 - 160, y: (ROWS - 1) * TILE, queue: [], cur: null, t: 0, idleT: 9, choice: null };
      const pd = makePedestal(W / 2 + 25, (ROWS - 1) * TILE, 'bague', 0); pd.ring = ringRoll(); pd.cushion = true; r.pedestals.push(pd);
    } else if (type === 'cles') {
      r.pedestals.push(makePedestal(W / 2 - 15, (ROWS - 1) * TILE, 'cle', 0));
    } else if (type === 'naroue') {
      r.wheel = { x: W / 2, y: 250, rad: 110, ang: 0, spd: 0, used: false, result: null, done: false };
    }
  }
  // escalier de plateformes jusqu'à l'ouverture du plafond
  if (up !== null) [[14, 2], [11, -2], [8, 2], [5, -2], [3, -1]].forEach(([y, dx], i) => { // zigzag serré
    const x0 = clamp(up + dx, 1, RC - 6), len = i === 4 ? 5 : 4;
    if (r.gh && [...Array(len)].some((_, k) => y > ROWS - r.gh[x0 + k] - 3)) return; // trop près du sol (colline) : on n'écrase pas la pente
    plat(x0, y, len);
  });
  if (up !== null) for (let k = 0; k < 3; k++) g[0][up + k] = 3;
  if (down !== null) for (let k = 0; k < 4; k++) g[ROWS - 1][down + k] = 4;
  r.bg = renderBg(F, type, RW);
  return r;
}

// inflation Zato : chaque achat chez lui fait monter tous ses prix de ZATO_INFL pour le reste de la partie
const ZATO_INFL = 0.15;
function zatoPrice(pd) {
  const full = Math.max(1, Math.round(pd.base * (1 + ZATO_INFL) ** P.zatoBuys * (P.priceK || 1))); // Naru : +25 %
  pd.price = zatoBeaten ? Math.max(1, Math.round(full / 2)) : full; pd.full = zatoBeaten ? full : undefined;
}
function makePedestal(x, floorY, item, price, rar = 0) {
  if (WEAPONS[item] && rar > runRar.seen) runRar.seen = rar; // rareté de la partie : une arme posée = une arme rencontrée
  return { x, y: floorY - 40, w: 30, h: 40, item, price, rar, perks: rollPerks(item, rar), taken: false, bob: Math.random() * 6 }; }

// Une arme proposée (trésor, boutique, coffre). Retomber sur l'arme qu'on porte = la même, une rareté au-dessus
// (jamais au-delà de la rareté de la partie). Toutes les armes existent dans toutes les raretés.
function weaponOffer(exclude = [], bonus = 0) {
  const pool = Object.keys(WEAPONS).filter(w => unlocked('weapon', w) && !exclude.includes(w) && !(w === P.weapon && P.rarity >= Math.min(RAR_UP_MAX, runRar.top)));
  if (pool.includes(P.weapon)) pool.push(P.weapon); // ton arme compte double : environ 1 chance sur 25 de la retrouver, une rareté de plus
  const rar = rollRarity(bonus);
  const k = pick(pool);
  if (k === P.weapon) return { k, rar: P.rarity + 1, up: true };
  return { k, rar, up: false };
}

// un tremplin occupe-t-il les cases x0..x1 posées sur la rangée ty (avec une case de marge de chaque côté) ?
const springAt = (r, x0, x1, ty) => (r.springs || []).some(s => s.y + s.h === ty * TILE && s.tx >= x0 - 1 && s.tx <= x1 + 1);
function freeSpot(r, wide) {
  // case de sol (plateforme ou sol) libre, loin de l'entrée. Jamais sur une corniche ni sur un mur flottant :
  // sur un bloc plein, seulement à la surface du sol (sinon un troll peut se percher hors d'atteinte dans un coin).
  const R = r.spawnRange;
  for (let tries = 0; tries < 200; tries++) {
    const tx = R ? randi(Math.max(R.x0 + 1, 3), Math.min(R.x1 - 1, RC - 5)) : randi(12, RC - 5), ty = randi(2, ROWS - 1);
    const t = r.grid[ty][tx];
    if (t === 1 && r.gh && (ty !== ROWS - r.gh[tx] || r.gh[tx - 1] !== r.gh[tx] || r.gh[tx + 1] !== r.gh[tx] || (wide && r.gh[tx + 2] !== r.gh[tx]))) continue; // pas sur une pente
    if (r.nestTx !== undefined && Math.abs(tx - r.nestTx) < 3) continue;
    if ((t === 1 || t === 2) && r.grid[ty - 1][tx] === 0 && r.grid[ty - 2][tx] === 0 && (!wide || r.grid[ty][tx + 1]) && !springAt(r, tx, tx + (wide ? 1 : 0), ty)) return { x: tx * TILE, y: ty * TILE };
  }
  const tx = randi(12, RC - 5); return { x: tx * TILE, y: (ROWS - (r.gh ? r.gh[tx] : 1)) * TILE }; // secours : à la surface du sol
}

// position d'un membre de meute, à côté du chef, mais jamais dans une marche de l'escalier
function packX(r, e) {
  const x = clamp(e.x + rand(-30, 30), 40, RW - 60);
  if (EDEF[e.type].fly || !r.gh) return x;
  const h = r.gh[Math.floor(cx(e) / TILE)], ok = [x, x + e.w - 1].every(px => r.gh[Math.floor(px / TILE)] === h);
  return ok ? x : e.x;
}
function spawnEnemy(r, type, x, y) {
  const d = EDEF[type];
  const e = { type, x: 0, y: 0, w: d.w, h: d.h, vx: 0, vy: 0, hp: d.hp * (d.boss ? BOSS_HP[Math.min(floorIdx, 2)] : d.mini ? MINI_HP[Math.min(floorIdx, 2)] : trollHp()) * D().ehp * (d.boss ? (BOSS_CAL[type] || 1) * LVL_CAL_K : 1) * (d.mini ? (MINI_CAL[type] || 1) * LVL_CAL_K : 1) * (d.boss ? D().bossK || 1 : 1), maxHp: 0, dir: Math.random() < .5 ? -1 : 1,
    t: Math.max(REACT_MIN, (d.boss ? 0.6 : rand(0.5, 2)) + D().react) /* première réaction, selon le mode */, st: 'idle', flash: 0, slow: 0, sayT: rand(2, 6), say: null, sayLife: 0, onGround: false, anim: Math.random() * 9, boss: !!d.boss };
  e.maxHp = e.hp; e.canStep = !d.fly && !d.boss && !d.nest;
  if (x !== undefined) { e.x = x; e.y = y; }
  else if (d.fly) {
    for (let t = 0; t < 12; t++) { // une case libre dans le ciel (pas dans un mur flottant ni dans le plafond)
      const tx = r.spawnRange ? randi(r.spawnRange.x0 + 1, r.spawnRange.x1 - 1) : randi(14, RC - 4), gtop = ROWS - Math.max(1, r.gh ? r.gh[tx] : 1), ty = randi(Math.max(4, gtop - 7), Math.max(5, gtop - 3));
      e.x = tx * TILE; e.y = ty * TILE;
      if (!r.grid[ty][tx] && !r.grid[Math.min(ROWS - 1, ty + 1)][tx]) break;
    }
  }
  else { const s = freeSpot(r); e.x = s.x + (TILE - e.w) / 2; e.y = s.y - e.h; }
  e.hx = e.x; e.hy = e.y;
  if (type === 'leviathan') { e.segs = []; for (let i = 0; i < 12; i++) e.segs.push({ x: e.x + i * 20, y: e.y }); e.tx = W / 2; e.ty = H / 2; }
  r.enemies.push(e);
  return e;
}

// POTICHATS PAR PARTIE (14/12/2026) : ~9,5 en moyenne en vidant tout (~3 par étage), dans tous les modes, sans plafond (6-7 avant). Les 8 cages garanties
// (POTI_CAGES, 3-3-2) + ~1,5 cage au hasard : trésor 15 % (25 % avant), coffre 7 % (12 %), récompense de mini-boss / RAID quand l'arme
// est déjà au max 1 sur 4 (1 sur 3), roue, Naroue. Avant : ~3 en plus en moyenne, jusqu'à 10 potichats en une partie.
const cageOk = () => potiQueue.length > 0;
function makeCage(x, y, base = false, kind = 'extra') { // chaque potichat n'est libérable qu'une fois par partie ; kind : extra, garanti, album
  const pc = potiQueue.shift(); if (!pc) return null;
  return { x, y, w: 30, h: 30, hp: 1, name: pc.name, col: pc.col, poti: pc, base };
}
function placeCage(r) {
  const s = freeSpot(r), c = makeCage(s.x, s.y - 30, false, 'garanti'); if (c) r.cages.push(c);
}

// --- COFFRES : s'ouvrent avec une clé (troll, Naroue ou salle de la clé) ---
function placeChest(r, nearDoor) {
  for (let t = 0; t < 60; t++) {
    const s = freeSpot(r, true);
    if (nearDoor(Math.floor(s.x / TILE)) || nearDoor(Math.floor(s.x / TILE) + 1)) continue; // ni sur l'escalier ni près de la trappe
    const ch = { x: s.x - 2, y: s.y - 26, w: 34, h: 26, opened: false, seen: false };
    if (!r.cages.some(c => overlap(c, { x: ch.x - 20, y: ch.y - 20, w: ch.w + 40, h: ch.h + 40 }))) { r.chests.push(ch); return; }
  }
}
// power-ups des coffres : un petit boost de stats
const BOOSTS = [ // coffres et récompenses : que des effets qu'on sent
  { label: '+0,5 Attaque', col: '#ff7675', fx: () => { const o = P.dmg; P.dmg += 0.5; return `Dégâts : ${o.toFixed(1)} → ${P.dmg.toFixed(1)}`; } },
  { label: '+1 Cœur', col: '#ff8ad8', fx: () => { P.maxHp += 2; P.hp += 2; return `Vie max : ${P.maxHp / 2} cœurs`; } },
  { label: '+1 Dash', col: '#74b9ff', fx: () => { P.maxDashes++; P.dashes++; return `Dashs : ${P.maxDashes}`; } },
  { label: 'Arme améliorée', col: '#a55eea', fx: () => { const t = upgradeWeapon(); if (t) return t; P.dmg += 0.5; return 'Ton arme est déjà au maximum : +0,5 Attaque à la place.'; } },
  { label: '!câlin', col: '#ff9ff3', fx: () => { P.shield += 2; chat('!calin', pick(USERS)); return 'Un câlin : il encaisse le prochain coup à la place d\'un cœur. Il ne revient pas.'; } },
];

function addCollecte(n) { // Manonolita : la cagnotte pour les petits nanimaux
  P.collecte += n; if (P.collecte < 30) return;
  P.collecte -= 30;
  if (P.hp < P.maxHp) { P.hp = Math.min(P.maxHp, P.hp + 2); showBanner('🐾 COLLECTE BFO : 30 € !', 'Merci pour les petits nanimaux : un cœur soigné', '#fd9644', 2.5, true, true); }
  else { P.dmg += 0.5; showBanner('🐾 COLLECTE BFO : 30 € !', 'Cagnotte pleine et cœurs au max : +0,5 Attaque', '#fd9644', 2.5, true, true); }
  chat(pick(['MERCI POUR LES NANIMAUX', 'la cagnotte explose', 'Manonolita régale <3']), 'Manonolita');
}
function openChest(ch) {
  P.keys--; ch.opened = true; shake = 5; rumble(150, 0.5);
  const x = ch.x + ch.w / 2, y = ch.y;
  burst(x, y + 6, '#f9ca24', 26, 260);
  chestReward(ch, x, y, 0);
  if (P.doubleChest) chestReward(ch, x, y, 1); // cocoline99 : « Skymoi ? », deux récompenses
  if (famN('biz') >= 3) for (let i = 0; i < 5; i++) room.pickups.push({ kind: 'coin', x: x + rand(-8, 8), y: y - 10, vx: rand(-200, 200), vy: rand(-420, -220), w: 10, h: 10, t: 0 });
}
function chestReward(ch, x, y, slot) { // slot 1 : seconde récompense, posée à côté
  const r = Math.random(), px = x - 15 + slot * 38;
  if (r < 0.07 && cageOk()) { // un potichat, dans sa cage, sort du coffre (7 %, 12 % avant le 11/12/2026)
    const cg = makeCage(px, ch.y - 30); if (cg) { room.cages.push(cg); floatText(x, y - 30, 'Un potichat était enfermé dedans !', cg.col, 14, 3); chat(pick(['UNE CAGE DANS LE COFFRE', 'libère-le !!', 'qui l\'a mis là-dedans ?'])); }
  } else if (r < 0.17) { // une Bibiffle de Bibite, posée sur le coffre (10 %) (les potichats, eux, ne sortent que de leur cage)
    const pd = makePedestal(px, ch.y + 6, 'bibite', 0); pd.chest = true; room.pedestals.push(pd);
    floatText(x, y - 20, 'Une Bibiffle de Bibite !', '#ff6bcb', 15, 1.1 + PICKUP_EXTRA);
    chat(pick(['DES BIBIFFLES', 'Bibite a planqué son stock', 'ça va péter']));
  } else if (r < 0.37) { // une arme, posée sur le coffre (20 %, à prendre avec E, ou à revendre)
    const o = weaponOffer([], 1), pd = makePedestal(px, ch.y + 6, o.k, 0, o.up ? o.rar : Math.max(o.rar, 1)); // au moins rare : on a payé une clé
    pd.up = o.up; pd.chest = true; room.pedestals.push(pd);
    floatText(x, y - 20, 'Une arme ' + RAR(pd.rar).name + ' !', RAR(pd.rar).col, 15, 1.1 + PICKUP_EXTRA);
    chat(pick(CHAT_ITEM));
  } else if (r < 0.62) { // une bourse de Narouuuz (25 %, 11/12/2026 : à la place d'une partie des boosts, on manquait de Narouuuz)
    const n = Math.round(12 * (1 + floorIdx * 0.5));
    for (let i = 0; i < n; i++) room.pickups.push({ kind: 'coin', x: x + rand(-10, 10), y: y - 10, vx: rand(-240, 240), vy: rand(-480, -240), w: 10, h: 10, t: 0 });
    floatText(x, y - 20, `Une bourse : ${n} Narouuuz !`, '#ffd93d', 15, 1.1 + PICKUP_EXTRA);
  } else { // un boost permanent (38 %, 58 % avant le 11/12/2026)
    const b = pick(BOOSTS), sub = b.fx();
    showBanner('Coffre : ' + b.label, sub, b.col, 4);
    floatText(x, y - 20, b.label, b.col, 18);
    chat(pick(['petit boost', 'ça se prend', 'le coffre a parlé']));
  }
}
function drawChest(ch) {
  const x = ch.x, y = ch.y, w = ch.w, h = ch.h;
  ctx.fillStyle = '#7a4a1e'; ctx.fillRect(x, y + 8, w, h - 8);
  ctx.fillStyle = '#f9ca24'; ctx.fillRect(x, y + 14, w, 3); ctx.fillRect(x + 3, y + 8, 3, h - 8); ctx.fillRect(x + w - 6, y + 8, 3, h - 8);
  if (ch.opened) {
    ctx.fillStyle = '#2b1608'; ctx.fillRect(x + 3, y + 6, w - 6, 5);
    ctx.fillStyle = '#5c3613'; ctx.fillRect(x, y - 6, w, 8); // couvercle ouvert, rabattu vers l'arrière
  } else {
    ctx.fillStyle = '#8f5a26'; ctx.beginPath(); ctx.roundRect(x, y, w, 10, [6, 6, 0, 0]); ctx.fill();
    ctx.fillStyle = '#f9ca24'; ctx.fillRect(x + w / 2 - 4, y + 6, 8, 9);
    ctx.fillStyle = '#2b1608'; ctx.fillRect(x + w / 2 - 1, y + 9, 2, 4);
    if (Math.sin(time * 3 + x) > 0.85) { ctx.fillStyle = '#fff6c4'; ctx.fillRect(x + 6 + (x % 20), y + 2, 3, 3); }
  }
}
function drawKey(x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = '#f9ca24'; ctx.fillStyle = '#f9ca24'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-6, 0, 4.5, 0, 7); ctx.stroke();
  ctx.fillRect(-2, -1.5, 13, 3); ctx.fillRect(7, 1, 2.5, 4); ctx.fillRect(3.5, 1, 2.5, 3);
  ctx.restore();
}

// --- LOU PREMS : elle collectionne les premières fois de la vie dans son « carnet des prems »… aujourd'hui, sa première demande en mariage ---
// La bague : un bonus et un malus tirés au hasard, de même poids (tier) pour que ce soit équitable.
const RING_BONUS = [ // tier 2 = gros effet, tier 1 = moyen ; un bonus est toujours tiré avec un malus du même tier
  { tier: 2, desc: 'Arme de mariage : ton arme monte d\'une rareté (un passif de plus)', fx: () => { if (!upgradeWeapon()) P.dmg += 0.5; } },
  { tier: 2, desc: '+2 cœurs max', fx: () => { P.maxHp += 4; P.hp += 4; } },
  // un allié qui tire (les potichats, eux, ne tirent plus) ; quand on joue Lou, c'est Naru, à genoux tout à l'heure, qui rejoint l'équipe
  { tier: 2, get desc() { return P.char === 'lou' ? '« Merci mon chaton » : Naru se relève et rejoint l\'équipe ; il tire à tes côtés pour le reste de la partie' : '« Merci mon chaton » : Lou-Marine rejoint l\'équipe et tire à tes côtés pour le reste de la partie'; },
    fx: () => { const n = P.char === 'lou'; allies.push({ name: n ? 'Naru' : 'Lou Prems', col: n ? '#ff8c1a' : '#ff6b9a', x: cx(P), y: cy(P), cd: 1, lou: !n, naru: n, power: 2.5 }); } },
  { tier: 2, desc: 'Un potichat témoin : sa cage apparaît dans la salle (2 Bibiffles s\'il n\'en reste plus)', fx: () => { const cg = makeCage(W / 2 - 60, (ROWS - 1) * TILE - 30); if (cg) room.cages.push(cg); else P.bibites = Math.min(bibMax(), P.bibites + 2); } },
  { tier: 1, get desc() { return P.fly ? 'Voyage de noces : +2 dashs (en vol libre, un saut ne sert plus)' : 'Voyage de noces : +1 dash et +1 saut'; }, fx: () => { const d = P.fly ? 2 : 1; P.maxDashes += d; P.dashes += d; if (!P.fly) P.maxJumps++; } },
  { tier: 1, desc: 'La cagnotte des mariés : +30 Narouuuz', fx: () => { P.coins += 30; } },
  { tier: 1, desc: 'Le cadeau de Bibite : +2 Bibiffles, et tu peux en porter 5', fx: () => { P.bibiteMax = 5; P.bibites = Math.min(5, P.bibites + 2); bibiteIntro(); } },
  { tier: 1, desc: '+2 clés (pour les coffres de la liste de mariage)', fx: () => { P.keys += 2; } },
  { tier: 1, desc: 'Lou gère l\'agenda : +15 % de vitesse jusqu\'à la fin de l\'étage', fx: () => { P.fastFloor = floorIdx; } }, // 20/12/2026 : ex −40 % de retard (le hasard ne touche plus au retard)
];
const RING_MALUS = [
  { tier: 2, desc: '−1 cœur max', ok: () => P.maxHp > 4, fx: () => { P.maxHp -= 2; P.hp = Math.min(P.hp, P.maxHp); } },
  { tier: 2, desc: 'Arme rayée par l\'émotion : ton arme perd une rareté (et un passif)', ok: () => P.rarity > 0, fx: () => { P.rarity--; (P.wpPerks || []).pop(); } },
  // jamais moins d'un saut : sans double saut, ce malus n'est pas tiré
  { tier: 2, desc: '−1 saut (la robe de mariée est trop longue)', ok: () => P.maxJumps >= 2 && P.char !== 'julien', fx: () => { P.maxJumps--; } },
  { tier: 2, desc: 'Les invités débarquent : 2 trolls de plus dans chaque salle de combat, jusqu\'à la fin de l\'étage suivant', fx: () => { P.guestsUntil = floorIdx + 1; } },
  { tier: 1, desc: 'Belle-maman passe dire bonjour et te tient la jambe : −15 % de vitesse jusqu\'à la fin de l\'étage', fx: () => { P.slowFloor = floorIdx; } }, // 20/12/2026 : ex +45 min de retard
  { tier: 1, desc: 'Zato facture le traiteur : la moitié de tes Narouuuz', ok: () => P.char !== 'zato', fx: () => { P.coins = Math.floor(P.coins / 2); } },
  { tier: 1, desc: '−1 dash (la traîne de la robe)', ok: () => P.maxDashes >= 2, fx: () => { P.maxDashes--; P.dashes = Math.min(P.dashes, P.maxDashes); } },
  { tier: 1, desc: 'Lune de miel : la prochaine salle de combat se joue dans le noir', fx: () => { P.blackoutNext = true; } },
];
function ringRoll() {
  const bonus = pick(RING_BONUS);
  const ok = RING_MALUS.filter(m => m.tier === bonus.tier && (!m.ok || m.ok()));
  return { bonus, malus: pick(ok.length ? ok : RING_MALUS.filter(m => m.tier === bonus.tier)) };
}
const LOU = {
  intro: [
    ['Naru ! Tu es là ! Première fois que tu arrives avant la fin du live.', 'Je note ça dans le carnet des prems.', 'Et tant qu\'on y est : tu prends la bague ?'],
    ['Attention, question importante.', 'Non, ce n\'est pas « chocolatine ou pain au chocolat ».', 'C\'est encore plus important. Tu prends la bague ?'],
    ['J\'ai demandé conseil au chat pour faire ma demande.', 'VinsGecko m\'a proposé une figurine. Julien m\'a dit « 1v1 ».', 'J\'ai pris une bague. Tu la prends ?'],
    ['N:Lou ? Qu\'est-ce que tu fais dans un donjon ?', 'Première fois que je visite un donjon. Il fallait marquer le coup.', 'Prends la bague, qu\'on ressorte vite. Il y a des trolls partout.'],
    ['J\'ai fermé les portes à clé. Lolaptite surveille la sortie.', 'Ce n\'est pas une prise d\'otage, c\'est une demande.', 'Bon. Un peu les deux. Tu prends la bague ?'],
    ['Le chat m\'a dit que c\'était le bon moment.', 'Le chat dit ça pour tout.', 'Mais pour une fois, je l\'écoute. Tu prends la bague ?'],
    ['Naru, j\'ai une annonce.', 'Non, je ne lance pas de Naroue.', 'Quoique… Prends la bague, et je te promets zéro malus. Enfin, presque.'],
    ['Tu passes tes journées à attraper des potichats.', 'Aujourd\'hui, c\'est toi qui te fais attraper.', 'Prends la bague. Résister ne sert à rien.'],
    ['Naru… Enfin. Je t\'attendais.', 'Tu sais que je note toutes mes premières fois ? Mon carnet des prems.', 'Page 47 : première demande en mariage.', 'Alors… Naru, tu veux bien prendre cette bague ?'],
    ['Prems !', '…Première fois que je fais une demande. Ça se voit ?', 'J\'ai les mains moites. Le chat aussi, apparemment.', 'Bref. Tu prends la bague ?'],
    ['Les portes sont fermées. C\'est normal. C\'est romantique.', 'J\'ai tout organisé sur le Discord. Même un salon #mariage.', 'Alors… cette bague, tu la prends ?'],
    ['Naru ! Tu es en retard. Évidemment.', 'Moi, je suis là depuis deux heures. Prems : première fois que j\'arrive en avance.', 'Ça m\'a laissé le temps de répéter.', 'Alors : tu prends la bague ?'],
    ['Tu te souviens de notre premier Nalou ?', 'Tu m\'as fait tomber d\'une falaise. Trois fois.', 'Je t\'ai pardonné. Et j\'ai acheté une bague.', 'Prends-la. Avant que je repense à la falaise.'],
    ['Chut. Le chat nous regarde.', 'N:Le chat regarde toujours, c\'est un live.', 'Justement. Parfait pour une demande en direct.', 'Naru… tu veux bien prendre cette bague ?'],
    ['Premier saut en parachute : fait.', 'Premier sushi au Nutella : fait. Je regrette.', 'Première demande en mariage…', '…c\'est maintenant. Tu prends la bague ?'],
    ['J\'ai une liste de trucs à vivre une fois dans ma vie.', 'Il reste deux lignes : « demande en mariage » et « battre Julien en 1v1 ».', 'On commence par la plus facile ?', 'Prends la bague.'],
    ['N:Lou ? Pourquoi les portes sont fermées ?', 'Pour que tu ne t\'enfuies pas.', 'Enfin… pour l\'ambiance.', 'Les deux. Prends la bague.'],
    ['Première fois que je m\'agenouille sur du carrelage de donjon.', 'Ça fait mal. Très mal.', 'Alors dépêche-toi : tu prends la bague ?'],
  ],
  wait: [
    'Prends ton temps. Nindô n°6. Mais pas 45 minutes, hein.',
    'Le chat retient son souffle. Enfin, le chat spamme. Mais avec émotion.',
    'J\'ai répété devant le miroir. Lui, il a dit oui du premier coup.',
    'Bonus, malus… c\'est ça, le mariage. Pour le meilleur et pour le pire.',
    'Les portes ne s\'ouvriront pas toutes seules. Je les ai fermées à clé. Une clé que tu n\'as pas.',
    'Zato m\'a fait un prix sur la bague. Enfin, « un prix ».',
    'Kyubi est d\'accord. Biscuit dort. On va dire que Biscuit est d\'accord aussi.',
    'Tu peux admirer une plante si tu veux. Mais la bague brille plus.',
    'Je compte jusqu\'à 3. 1… 2… 2 et demi… 2 et trois quarts…',
    'Ne dis rien. Laisse la bague parler. Elle dit « prends-moi ».',
    'Julien a parié que tu dirais non. Fais-lui perdre son pari.',
    'Première demande, premier blanc gênant. Je coche les deux dans le carnet.',
    'Tu hésites ? Première fois que je te vois réfléchir aussi longtemps. Je note.',
    'Si tu dis oui, tu choisis le jeu du prochain Nalou. Même s\'il y a des falaises.',
    'Lolaptite surveille. Si tu dis « Non », elle te bannit. Du serveur et du mariage.',
    'J\'ai demandé à la Naroue. Elle est tombée sur « 200 pompes ». J\'ai décidé que ça voulait dire oui.',
    'Le chat a lancé un pari : 87 % pour « oui ». Les 13 % restants, c\'est Julien sur 13 comptes.',
    'Tu fais ta tête de quand ton PC en carton démarre. Ça ne me rassure pas.',
    'J\'ai l\'habitude d\'attendre : je regarde tes lives depuis le début. Enfin, depuis 45 minutes après le début.',
    'Première fois que je vois Naru sans rien dire. Clip it.',
    'Tu sais que tu as le droit de dire oui, hein ? C\'est même conseillé.',
    'Si tu dis non, je vends la bague à Zato. Il me la reprendra à -90 %.',
    'Le gâteau est déjà commandé. Annuler, ça coûte plus cher que dire oui.',
    'J\'ai prévu un câlin collectif après. Nindô n°7. Il faut juste dire oui avant.',
  ],
  yes: [
    ['OUI ?! Le chat, vous avez vu ?!', 'Je réserve la salle. Le Narubar, évidemment.', 'Premier slow, première danse : tout ira dans le carnet des prems.'],
    ['Il a pris la bague ! C\'est un oui. C\'est juridiquement un oui.', 'Pas de retour chez Zato, hein. Ni repris, ni échangé.'],
    ['Je savais que tu dirais oui.', 'J\'ai déjà commandé le gâteau. Et des chocolatines.', '…des pains au chocolat. Ne me bannissez pas le jour de mon mariage.'],
    ['Pour le meilleur…', '…et pour le malus.', 'Allez, va finir ton live. On se retrouve au BFO : notre premier BFO de fiancés !'],
    ['Nalou officiel !', 'Je change la bannière de la chaîne ce soir.', 'Et c\'est toi qui fais le ménage. Le mariage, c\'est aussi ça.'],
    ['N:Bon… d\'accord.', '« Bon… d\'accord » ?! La plus belle déclaration de l\'histoire du stream.', 'Je la clippe.'],
    ['Il a dit oui !', 'Lolaptite, tu peux débannir tout le monde ? C\'est jour de fête.', '…Elle a dit non. Elle reste énervée. Même aujourd\'hui.'],
    ['Première bague au doigt !', 'Elle est un peu grande.', 'Normal, c\'est Zato qui l\'a vendue. Taille unique, prix unique, regret unique.'],
    ['OUI !', 'Vite, quelqu\'un prévient Zato : il me faut une deuxième bague.', 'N:Pourquoi une deuxième ?', 'Une pour ton doigt. L\'autre pour quand tu auras perdu la première.'],
    ['OUI !', 'Kyubi et Biscuit seront garçons d\'honneur.', 'Biscuit dormira pendant la cérémonie. C\'est déjà acté.'],
    ['C\'est un oui ?', 'C\'EST UN OUI !', 'Julien, tu me dois 50 Narouuuz. Et des excuses. Surtout des excuses.'],
    ['N:Oui. Mais je serai sûrement en retard au mariage.', 'Je sais.', 'J\'ai mis la cérémonie 45 minutes plus tôt sur ton invitation.'],
  ],
  // refus : jamais de séparation ni d'« ex », pas de mièvrerie non plus : des vannes positives (c'est un vrai couple)
  no: [ // les poubelles : la tâche ménagère attitrée de Naru (il doit quitter la salle de toute façon)
    ['Pas aujourd\'hui ? Pas de souci.', 'Je vais attendre.', 'Je suis très douée pour attendre. J\'ai vu tous tes débuts de live.'],
    ['N:Je peux réfléchir ?', 'Bien sûr.', 'J\'ai apporté un calendrier. Et un sablier. Et des chips.'],
    ['D\'accord. Je m\'installe.', 'Préviens-moi quand ce sera « aujourd\'hui ».', 'Je ne bouge pas. Enfin si : pour retourner le sablier.'],
    ['Ah. D\'accord.', 'N\'oublie pas de sortir les poubelles en partant.'],
    ['Pas aujourd\'hui ? D\'accord.', 'Par contre, en sortant de la salle, tu prends les poubelles.', 'C\'est ta tâche attitrée. Bague ou pas bague.'],
    ['Pas aujourd\'hui ?', 'Normal, t\'es déjà en retard sur tout le reste.', 'On le mettra dans le planning. Entre deux plantes.'],
    ['Ok !', 'Le chat avait parié sur « oui ». Julien vient de gagner 200 points de chaîne.', 'Il va être insupportable. Merci beaucoup.'],
    ['N:Je finis le live d\'abord.', 'Évidemment. Nindô n°6 : on ne rush pas.', 'Même les demandes en mariage.'],
    ['Pas de souci !', 'J\'avais la bague, le discours et une robe spéciale donjon.', 'Je recycle tout pour la prochaine run. Même le discours.'],
    ['Pas maintenant ? Logique.', 'Tu te balades encore avec le shuriken de base.', 'On en reparle quand tu auras une arme légendaire.'],
    ['N:On en parle à la maison ?', 'Ça marche, je le note.', 'Juste après « sortir les poubelles » et « retrouver le chargeur ».'],
    ['D\'accord.', 'Carnet des prems : « première demande refusée par un ninja en retard ».', 'Ça fera une super anecdote au BFO.'],
    ['Aucun souci.', 'J\'avais surtout envie de voir ta tête.', 'Elle valait le coup. Le chat l\'a déjà clippée.'],
    ['Ok, ok.', 'La bague retourne dans ma poche.', 'Zato me reprend la boîte pour 2 Narouuuz. Ça rembourse le papier cadeau.'],
    ['N:Tu m\'as pris de court, là.', 'C\'était le but.', 'Première fois que je vois Naru sans réponse. Je l\'encadre.'],
  ],
  afterYes: [
    'On fera le vin d\'honneur au BFO.',
    'Je t\'ai inscrit à un cours de danse pour le mariage. Il commence à 20 h. Donc pour toi, 20 h 45.',
    'Tu m\'appelles « ma chérie » devant le chat ? Non ? Plus tard.',
    'Lolaptite sera témoin. Elle a accepté. Elle était énervée, mais elle a accepté.',
    'Liste de mariage : chez Zato. J\'ai négocié -0 %.',
    'Lune de miel à Âtrebois. Il paraît que ça dure 22 minutes.',
    'Le gâteau aura six étages. Un par heure de retard que tu auras le jour J.',
    'Premier mariage en direct sur la chaîne. Et sûrement le premier en retard.',
    'Le chat a déjà proposé 14 prénoms pour notre futur chat. Tous des variantes de « Croquette ».',
    'Tu pourras admirer une plante pendant la cérémonie. Une seule. Courte.',
    'VinsGecko veut décorer les tables avec ses figurines. J\'ai dit non. Il en a déjà posé trois.',
    'On fera un Nalou de noces. Sans falaise, cette fois. Promis.',
    'Première dispute de couple prévue : chocolatine ou pain au chocolat sur le gâteau.',
    'J\'ai prévenu ta mère. Elle a demandé si tu serais à l\'heure. J\'ai ri.',
  ],
  afterNo: [
    'Les poubelles. En partant. N\'oublie pas.',
    'Le recyclage, c\'est le mardi. Note-le.',
    'Julien fait le tour du chat avec ses 200 points de chaîne. Il est infernal.',
    'Biscuit avait répété son rôle de garçon d\'honneur. Enfin, il a dormi dessus.',
    'Le chat a lancé un « !câlin » collectif. Personne ne sait pourquoi, tout le monde suit.',
    'Je garde la bague. Elle ira très bien avec la tenue Narudjette. Celle que TU portes.',
    'Va finir ton live. Et pas d\'arrêt devant les plantes, on a assez perdu de temps.',
    'Kyubi a miaulé. Je crois que c\'était « !honteux ».',
    'Prochain Nalou : c\'est moi qui choisis le jeu. Et il y aura des falaises.',
    'Zato m\'a proposé un « pack consolation » à 50 Narouuuz. C\'est une chocolatine.',
    'Acres avait préparé le gaspacho du vin d\'honneur. On le mange quand même ce soir.',
    'Lolaptite voulait bannir quelqu\'un. Elle ne savait pas qui. Elle a banni VinsGecko, par principe.',
    'Le chat réclame un replay de la demande. Moi aussi, pour ta tête.',
    'Carnet des prems mis à jour. Tu y es douze fois. Onze pour des retards.',
    'Jour 3 de l\'attente. Je tiens bon. Le sablier, un peu moins.',
    'J\'ai retourné le sablier. Encore. Il commence à avoir le tournis.',
    'Une araignée s\'est installée sur ma tête. Elle aussi, elle attend.',
    'Le calendrier me dit « pas aujourd\'hui ». Je lui ai demandé « et demain ? ». Il a ri.',
    'Aucun souci. J\'ai des chips. Et un deuxième calendrier en réserve.',
    'J\'ai calculé : au rythme de tes « dans 5 min », on se marie en 2047.',
    'Je ne bouge pas. Si tu changes d\'avis, je suis là. Dans la poussière, mais là.',
    'Le chat a lancé un timer « Naru se décide ». Il affiche déjà trois jours.',
    'Je regarde ma montre. Elle me regarde. On attend toutes les deux.',
    'Carnet des prems : « première fiancée en attente prolongée ». J\'ai le temps de l\'écrire en calligraphie.',
    'Zato veut louer ma place d\'attente. 2 Narouuuz la journée.',
    'Tu sais quoi ? Ton « non », c\'est juste un « oui » en retard. Comme toi.',
    'L\'araignée a fait un deuxième étage à sa toile. Elle aussi, elle prévoit long.',
    'Au pire, je repose la question à la prochaine run. Et à celle d\'après. Et à celle d\'après…',
  ],
  // pages du calendrier qui s'effeuille après un refus (l'attente infinie)
  calendar: [
    'Pas aujourd\'hui', 'Après le live', 'Après le PROCHAIN live', 'Il admire une plante', 'Il a dit « dans 5 min »',
    'Naroue : 200 pompes d\'abord', 'Le PC en carton redémarre', 'Au BFO, peut-être', 'Il cherche le chargeur',
    'Quart d\'heure béarnais', 'Il sort les poubelles', '1v1 avec Julien d\'abord', 'Mise à jour de 200 Go',
    'Chocolatine ou pain au choc ?', 'Nindô n°6 : on ne rush pas', 'Il réfléchit. Encore.', 'Il a dit « on y va »',
    'Bientôt™', 'Toujours pas', 'Le chat vote encore', 'Il est en retard. Normal.', 'Peut-être demain',
  ],
  // en attendant ta réponse, selon le niveau en cours
  level: {
    narubar: ['On aurait pu faire ça au Narubar, aux chandelles. Mais il y a des spoileurs partout.', 'Au Narubar, j\'ai bu mon premier cocktail. Ici, je fais ma première demande.'],
    abysses: ['Première demande en mariage à 300 mètres de fond. Le Léviathan est témoin.', 'Si tu dis non, je coupe ton oxygène. Je plaisante. À moitié.'],
    arene: ['Si tu dis oui, Julien te laisse gagner un 1v1. Il me l\'a promis. Enfin, presque.', 'Dis oui et je te fais une passe. La première de ma vie.'],
    station: ['Joe m\'a demandé de rester calme. Je suis très calme. Prends la bague.', 'Dans l\'espace, personne ne t\'entend dire non. Alors dis oui, qu\'on t\'entende.'],
    outer: ['On a 22 minutes avant la supernova. Ça laisse le temps de dire oui.', 'Si tu dis non, la boucle recommence. Je te redemanderai dans 22 minutes.'],
    supermarche: ['Zato voulait me vendre une bague en promo. Celle-là, je l\'ai payée plein pot.', 'Le gâteau de mariage était en tête de gondole. Périmé demain. Décide-toi vite.'],
    clair: ['La Peintresse peint 33. Moi, je peins notre avenir. Bon, surtout la bague.', '« Pour ceux qui viendront après. » Autant que ce soit nos enfants.'],
    horde: ['C\'est le jour 7. Si tu dis non, je te laisse aux zombies.', 'Première demande en mariage pendant une apocalypse zombie. Belle anecdote.'],
    stardoux: ['Dans la vallée, on se marie avec un pendentif. Ici, c\'est une bague. Upgrade.', 'J\'ai cultivé des fleurs pour le bouquet. Ne les admire pas trop, on est pressés.'],
    zims: ['Dans Les Zims, on serait déjà mariés. Avec une piscine. Sans échelle pour ceux qui disent non.', 'Chez les Zims, la jauge d\'amour est pleine. Il ne manque que ton clic.'],
    tombeau: ['Ce tombeau est maudit. Un « oui » lèverait la malédiction. Probablement.', 'Le Pharaon a mis 3000 ans à se décider. Tu as un peu moins.'],
    ark: ['J\'ai apprivoisé un dodo pour l\'occasion. C\'était nul.', 'Premier dodo apprivoisé, première bague. Ils me regardent avec le même air.'],
  },
};
// Quand on joue un autre perso que Naru : Lou attendait Naru (en retard, évidemment) et confie la bague au perso joué, pour qu'il la lui apporte.
// « N: » = c'est le perso joué qui parle ; {p} = son nom. Pas de clins d'œil de niveau (ils s'adressent à Naru).
const LOU_PROXY = {
  intro: {
    all: [
      ['{p} ? Je m\'attendais à voir Naru.', 'Il m\'a écrit « j\'arrive dans 5 min ». Il y a deux heures.', 'Tant pis : tu prends la bague et tu la lui donnes ?'],
      ['Prems ! Première demande en mariage… par intermédiaire.', 'Naru est en retard. Toi, tu es là.', 'Tu lui apportes la bague ?'],
      ['J\'ai tout préparé : la bague, le discours, les portes fermées.', 'Il manque juste le fiancé. En retard, évidemment.', 'Tu veux bien jouer le facteur ? Prends la bague.'],
      ['Carnet des prems, page 47 : première demande en mariage.', 'Page 48 : premier fiancé absent à sa propre demande.', 'Tu lui donnes la bague, {p} ? Ça sauverait la page 49.'],
      ['Chut, {p}. Le chat nous regarde.', 'Naru a raté son entrée. Comme ses débuts de live.', 'Prends la bague. Tu la lui donneras au BFO.'],
      ['N:Pourquoi les portes sont fermées ?', 'Pour que Naru ne s\'enfuie pas.', 'Il n\'est même pas arrivé. Alors c\'est toi qui gardes la bague pour lui ?'],
    ],
    julien: [
      ['Julien. Pas de 1v1 aujourd\'hui, j\'ai besoin de toi.', 'Naru est en retard pour sa propre demande en mariage.', 'Tu gardes la bague et tu la lui donnes. Sans la parier.'],
      ['N:C\'est quoi, cette bague ?', 'Celle de Naru. Enfin, celle POUR Naru.', 'Tu la lui apportes ? Tu vas plus vite que lui, avec ta voiture.'],
    ],
    lola: [
      ['Lolaptite ! Toi, au moins, tu es à l\'heure.', 'Naru, lui, a 45 minutes de retard. À sa propre demande.', 'Tu gardes la bague pour lui ? Et tu ne le bannis pas en la lui donnant.'],
      ['N:Je bannis qui, aujourd\'hui ?', 'Personne. Aujourd\'hui, tu es demoiselle d\'honneur.', 'Ta mission : apporter la bague à Naru. Tu la prends ?'],
    ],
    vins: [
      ['VinsGecko ! Pose cette figurine, j\'ai besoin de tes deux mains.', 'Naru est en retard. Tu lui apportes la bague ?', 'Et non, elle ne va pas dans ta collection.'],
      ['N:BÈÈH ?', 'BÈÈH à toi aussi.', 'Naru n\'est pas là. Tu lui donnes la bague de ma part ?'],
    ],
    zato: [
      ['Zato ? Tu as fermé la boutique pour moi ?', 'N:Pour toi. Et pour 5 Narouuuz.', 'Naru est en retard. Tu lui livres la bague. Gratuitement.'],
      ['N:Elle est à vendre, cette bague ?', 'Non. C\'est toi qui me l\'as vendue.', 'Tu la livres à Naru ? Il ne viendra jamais jusqu\'ici à l\'heure.'],
    ],
  },
  wait: [
    'Naru sera là dans 5 minutes. Ses 5 minutes à lui. Donc 45.',
    'Prends ton temps. De toute façon, Naru prend le sien.',
    'Tu n\'as rien à promettre. Juste à porter la bague.',
    'Si tu croises Naru, dis-lui que je l\'attends. Il le sait. Il est en retard quand même.',
    'J\'ai répété mon discours devant le miroir. Maintenant devant toi. Il manque juste Naru.',
    'Le chat demande si c\'est toi le fiancé. Non. Tu es le facteur.',
    'Je compte jusqu\'à 3. Naru, lui, compte jusqu\'à 45.',
    'Tu sais où il est ? Moi non plus. Sûrement devant une plante.',
  ],
  yes: [
    ['Merci ! Tu la gardes au chaud jusqu\'à ce que Naru arrive.', 'N:Et s\'il ne vient pas ?', 'Il viendra. En retard, mais il viendra.'],
    ['Mission acceptée !', 'Tu la lui donnes à genoux, hein. C\'est plus romantique.', 'Et tu filmes sa tête. Pour le carnet des prems.'],
    ['Le chat, vous êtes témoins : {p} est le facteur officiel.', 'Si la bague arrive rayée, Lolaptite bannit le facteur.'],
    ['OUI ! Enfin… un oui pour Naru. Par procuration.', 'Ça compte. Je le note dans le carnet des prems.'],
    ['Merci, {p}. Tu seras témoin au mariage.', 'C\'est le prix de la livraison.'],
  ],
  no: [
    ['Pas de souci. J\'attendrai Naru en personne.', 'J\'ai l\'habitude. J\'ai vu tous ses débuts de live.'],
    ['N:C\'est à lui de venir la chercher.', 'Tu as raison.', 'Je sors le calendrier. Et le sablier.'],
    ['D\'accord, je la garde.', 'Si tu croises Naru, dis-lui de sortir les poubelles. Et de venir.'],
    ['Pas de facteur ? Pas grave.', 'Naru finira bien par arriver. Un jour. Je m\'installe.'],
    ['Ok ! Le chat avait parié que tu refuserais.', 'Le chat gagne toujours. Sauf contre les retards de Naru.'],
  ],
  afterYes: [
    'Si tu vois Naru, ne lui dis rien. Je veux voir sa tête.',
    'Ne perds pas la bague. Naru perd déjà assez de chargeurs.',
    'Le vin d\'honneur, ce sera au BFO. Tu es invité. Naru aussi, s\'il arrive.',
    'Tu peux la porter en attendant. Mais elle reste à Naru.',
    'Lolaptite surveille la bague. Et toi, du coup.',
    'Nouvelle page dans le carnet des prems : « première bague livrée par un ami ».',
  ],
  afterNo: [
    'Jour 1 de l\'attente de Naru. Je tiens bon.',
    'Naru m\'a écrit « j\'arrive ». Il y a trois jours.',
    'Le sablier et moi, on attend Naru. Toi, tu peux y aller.',
    'Une araignée s\'est installée sur ma tête. Elle aussi, elle attend Naru.',
    'J\'ai calculé : au rythme de Naru, il arrive en 2047.',
    'Si tu croises Naru, rappelle-lui qu\'il a presque une fiancée.',
  ],
};
// Quand on joue Lou : c'est Naru, à genoux (et pour une fois en avance), qui fait la demande. « N: » = Lou qui répond.
const NARU_PREMS = {
  intro: [
    ['Lou ! Tu es là ! Moi aussi. Et à l\'heure. Pour une fois.', 'Prems : première fois que c\'est moi qui fais la demande.', 'Alors… tu prends la bague ?'],
    ['Je suis à genoux depuis 45 minutes.', 'Je voulais être en avance. J\'ai un peu exagéré.', 'Prends la bague, que je puisse me relever.'],
    ['N:Naru ? C\'est moi qui devais faire la demande !', 'Je sais. Mais pour une fois, je voulais être le premier.', 'Prems. Tu prends la bague ?'],
    ['Nindô n°6 : on ne rush pas.', 'Sauf pour ça. J\'ai couru tout le donjon.', 'Lou… tu veux bien prendre cette bague ?'],
    ['J\'ai lu ton carnet des prems.', 'Il manquait une page : « première fois qu\'on me fait la demande ».', 'Tu prends la bague ?'],
    ['J\'ai fermé les portes. Comme toi, d\'habitude.', 'C\'est romantique. Et un peu une prise d\'otage.', 'Tu prends la bague ?'],
    ['N:Tu t\'es arrêté devant une plante en chemin ?', 'Deux. Mais j\'ai acheté la bague avant.', 'Zato me l\'a vendue 31 €. Comme le Comté. Tu la prends ?'],
  ],
  wait: [
    'Prends ton temps. Mes genoux, eux, ne le prennent pas.',
    'Le chat spamme des cœurs. Et des « il est à l\'heure ?? ».',
    'J\'ai répété devant Kyubi. Il est parti au milieu.',
    'Si tu dis oui, je ne serai plus jamais en retard. C\'est faux, mais c\'est joli.',
    'J\'ai même éteint le PC en carton. Pour qu\'il ne plante pas pendant la demande.',
    'Je compte jusqu\'à 3. 1… attends, il y a une plante, là.',
    'C\'est donc ça, attendre quelqu\'un ? Je comprends mieux le chat, maintenant.',
  ],
  yes: [
    ['ELLE A DIT OUI ! Le chat, clip it !', 'Aide-moi à me relever. Sérieusement.'],
    ['Oui ?! Je l\'écris dans ton carnet des prems.', 'Page 48 : « première fois que Naru est à l\'heure ».'],
    ['Pour le meilleur…', '…et pour mes retards.', 'N:Surtout pour tes retards.'],
    ['N:Oui. Mais c\'est la dernière fois que tu me grilles la priorité.', 'Promis. La prochaine fois, je serai en retard.'],
    ['OUI ! Vin d\'honneur au BFO.', 'J\'arriverai à l\'heure. Enfin, j\'essaierai.'],
  ],
  no: [
    ['Pas aujourd\'hui ? Pas de souci.', 'Je reste à genoux. Pour une fois, c\'est moi qui attends.'],
    ['N:Je voulais faire la demande moi-même.', 'Logique. Je te rends la main.', 'Je garde quand même la bague. Au cas où.'],
    ['D\'accord.', 'Je vais sortir les poubelles. Ma tâche attitrée.'],
    ['Ok. Je l\'ai bien mérité.', 'Pour une fois que j\'arrivais en avance.'],
    ['N:Tu as 45 minutes d\'avance. Ça me fait peur.', 'Moi aussi. Je repars et je reviens en retard ?'],
  ],
  afterYes: [
    'Je t\'apprendrai à arriver en retard. C\'est plus détendu.',
    'J\'ai déjà choisi le jeu du Nalou de noces. Il y a des falaises.',
    'Kyubi et Biscuit seront garçons d\'honneur. Biscuit dort déjà.',
    'Tu peux écrire « fiancée » dans le carnet des prems. Je l\'ai déjà fait.',
    'Zato nous fait un prix sur les alliances. C\'est-à-dire qu\'il en a fixé un.',
  ],
  afterNo: [
    'Jour 1. Je suis toujours à genoux.',
    'Le sablier tourne. Mes genoux aussi.',
    'Le chat a lancé un timer « Lou se décide ». C\'est mon tour d\'attendre.',
    'Je comprends ce que vous ressentez à chaque début de live, maintenant.',
    'Une araignée s\'est installée sur ma tête. Elle me tient compagnie.',
    'Je reste. Les plantes attendront. Comme vous tous, d\'habitude.',
  ],
  calendar: [
    'Pas aujourd\'hui', 'Après le live', 'Elle relit son carnet', 'Il est toujours à genoux', 'Genoux : 0, patience : 100',
    'Prems… mais pas aujourd\'hui', 'Il a rangé les plantes', 'Il attend. À l\'heure.', 'Le chat vote encore', 'Elle veut faire la demande',
    'Il cherche ses genoux', 'Bientôt™', 'Peut-être demain',
  ],
};
const louProxyIntro = {}; // une pioche par perso (deal garde la pioche par tableau)
const louLines = () => {
  const c = P && P.char;
  if (!c || c === 'naru') return LOU;
  if (c === 'lou') return NARU_PREMS;
  return { ...LOU_PROXY, intro: louProxyIntro[c] || (louProxyIntro[c] = [...LOU_PROXY.intro.all, ...(LOU_PROXY.intro[c] || [])]), calendar: LOU.calendar };
};
function louSay(seq) { const l = room.lou; l.queue = seq.map(t => t.replace(/\{p\}/g, CH().name)); l.cur = null; l.t = 0; l.idleT = rand(7, 10); }
function louEnter() {
  const c = P.char || 'naru', naruP = c === 'lou', proxy = c !== 'naru' && !naruP;
  showBanner(naruP ? 'NARU PREMS' : 'LOU PREMS', (naruP ? '« Première demande en mariage. Et à l\'heure ! »' : proxy ? '« Première demande en mariage. Mais Naru est en retard. »' : '« Première demande en mariage. En direct. Prems ! »') + '  ·  ⏸ Le chat retient son souffle, l\'horloge aussi : ton retard est figé.', '#ff6b9a', 5);
  if (swapNpc('lou')) talk(swapNpc('lou').lines);
  chat(naruP ? 'première demande en live : prems, et à l\'heure' : 'première demande en live : PREMS', naruP ? 'Naru' : 'Lou Prems'); chat(pick(proxy ? ['il est où Naru ??', 'Naru en retard à sa propre demande KEKW', 'LES PORTES SONT FERMÉES'] : ['oh non c\'est pas ce que je pense ?', 'il se passe quoi là', 'LES PORTES SONT FERMÉES']));
  louSay(deal(louLines().intro)); room.lou.t = 1.2;
}
function louChoice(pd, yes) {
  const l = room.lou; if (!l || l.choice) return;
  l.choice = yes ? 'yes' : 'no'; pd.taken = true; room.locked = false; // refusée : Lou Prems la remet dans sa poche room.open = true; room.cleared = true;
  if (yes) {
    const r = pd.ring; r.bonus.fx(); r.malus.fx(); P.ring = { bonus: r.bonus, malus: r.malus }; stats.items++;
    burst(cx(P), cy(P), '#ff9ff3', 40, 300); shake = 6; rumble(300, 0.6);
    for (let i = 0; i < 12; i++) particles.push({ x: rand(camX, camX + W), y: rand(-20, 60), vx: rand(-40, 40), vy: rand(80, 200), life: 3, max: 3, col: pick(['#ff6b9a', '#fff', '#ffd93d', '#ff9ff3']), size: 5 });
    const proxy = P.char && P.char !== 'naru' && P.char !== 'lou';
    showBanner(proxy ? 'Bague confiée !' : 'Fiancés !', `${P.char === 'lou' ? 'Bague de Naru Prems' : proxy ? 'Bague de Lou Prems, à remettre à Naru' : 'Bague de Lou Prems'} — Bonus : ${r.bonus.desc}  ·  Malus : ${r.malus.desc}`, '#ff9ff3', 6);
    louSay(deal(louLines().yes));
    chat('FÉLICITATIONS', 'Lolaptite'); chat(pick(['vive les mariés', 'je pleure', 'qui est le témoin ?', 'c\'est de toute beauté']), 'VinsGecko'); chat('je vous fais un prix pour la noce', 'Zato');
  } else {
    showBanner('Pas aujourd\'hui', P.char === 'lou' ? 'Naru reste à genoux, avec un calendrier et un sablier. Julien, lui, vient de gagner son pari.' : P.char && P.char !== 'naru' ? 'Lou Prems attendra Naru en personne : elle sort un calendrier et un sablier.' : 'Lou Prems sort un calendrier et un sablier. Julien, lui, vient de gagner son pari.', '#ff9ff3', 5);
    louSay(deal(louLines().no));
    chat(pick(['200 points de chaîne pour moi', 'J\'AI GAGNÉ LE PARI', 'je l\'avais dit', 'merci Naru, gros payout']), 'Julien'); chat(pick(['câlin collectif pour les deux', 'n\'oublie pas les poubelles KEKW']), 'Tonewa2020');
  }
  floatText(cx(P), P.y - 40, 'Portes ouvertes', '#7bed9f', 14);
}
function updateLou(dt) {
  const l = room.lou; if (!l) return;
  l.t -= dt;
  if (l.choice === 'no') { // l'attente infinie : le calendrier s'effeuille, les jours défilent de plus en plus vite
    if (l.day === undefined) { l.day = 1; l.page = louLines().calendar[0]; l.pageT = 3; l.wt = 0; l.pages = []; }
    l.wt += dt;
    if ((l.pageT -= dt) <= 0) {
      l.pages.push({ x: l.x - 66, y: l.y - 76, vx: rand(-60, -20), vy: rand(-40, 0), rot: 0, vr: rand(-4, 4), day: l.day, txt: l.page, life: 2.5 });
      const d = l.day;
      l.day += d < 7 ? 1 : d < 30 ? randi(2, 5) : d < 365 ? randi(20, 60) : d < 3000 ? randi(200, 600) : 0;
      if (d >= 3000) l.day = Infinity;
      l.page = deal(louLines().calendar); l.pageT = l.day === Infinity ? 6 : 2.6;
    }
    for (const p of l.pages) { p.vy += 220 * dt; p.vx *= 0.98; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.life -= dt; }
    l.pages = l.pages.filter(p => p.life > 0);
  }
  if (l.t <= 0) {
    if (l.queue.length) { l.cur = l.queue.shift(); l.t = clamp(l.cur.length * 0.065, 2.4, 4.8); }
    else l.cur = null;
  }
  if (!l.cur && !l.queue.length) {
    l.idleT -= dt;
    const L = louLines(); // clins d'œil de niveau : seulement la version de base (Lou s'adresse à Naru)
    if (l.idleT <= 0) louSay([!l.choice && L.level && L.level[LV().key] && Math.random() < 0.3 ? deal(L.level[LV().key]) : deal(l.choice === 'yes' ? L.afterYes : l.choice === 'no' ? L.afterNo : L.wait)]);
  }
}
// l'attente infinie après un refus : calendrier qui s'effeuille, sablier qu'on retourne, araignée qui s'installe
function drawLouWait(l, x, by, hy) {
  const wt = l.wt || 0;
  // calendrier sur pied, à gauche de Lou
  const cx0 = x - 66, cy0 = by - 76;
  ctx.strokeStyle = '#6d4c41'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx0, cy0 + 40); ctx.lineTo(cx0 - 10, by); ctx.moveTo(cx0, cy0 + 40); ctx.lineTo(cx0 + 10, by); ctx.stroke();
  const page = (px, py, rot, day, txt, a) => {
    ctx.save(); ctx.globalAlpha = a; ctx.translate(px, py); ctx.rotate(rot);
    ctx.fillStyle = '#fffaf0'; ctx.fillRect(-32, -22, 64, 46); ctx.fillStyle = '#e84393'; ctx.fillRect(-32, -22, 64, 11);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(day === Infinity ? 'JOUR ∞' : 'JOUR ' + day, 0, -14);
    ctx.fillStyle = '#2d3436'; ctx.font = 'bold 7px sans-serif';
    const words = txt.split(' '); let line = '', ly = -1; const lines = [];
    for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > 58 && line) { lines.push(line); line = w; } else line = t; }
    lines.push(line); ly = 6 - (lines.length - 1) * 4.5;
    for (const s of lines) { ctx.fillText(s, 0, ly); ly += 9; }
    ctx.restore();
  };
  page(cx0, cy0 + 18, 0, l.day, l.page, 1);
  ctx.fillStyle = '#b2bec3'; for (let i = -24; i <= 24; i += 8) ctx.fillRect(cx0 + i - 1, cy0 - 6, 2, 5); // spirale
  for (const p of l.pages) page(p.x, p.y + 18, p.rot, p.day, p.txt, Math.min(1, p.life));
  // sablier posé par terre, retourné toutes les 4 s
  const hx = x + 28, hy0 = by - 12, ph = wt % 4, flip = ph > 3.6 ? (ph - 3.6) / 0.4 : 0, sand = Math.min(1, ph / 3.6);
  ctx.save(); ctx.translate(hx, hy0); ctx.rotate(flip * Math.PI);
  ctx.fillStyle = '#8d6e63'; ctx.fillRect(-8, -13, 16, 3); ctx.fillRect(-8, 10, 16, 3);
  ctx.strokeStyle = 'rgba(223,230,233,.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6, -10); ctx.lineTo(6, -10); ctx.lineTo(1, 0); ctx.lineTo(6, 10); ctx.lineTo(-6, 10); ctx.lineTo(-1, 0); ctx.closePath(); ctx.stroke();
  ctx.fillStyle = '#fdcb6e';
  const top = (1 - sand) * 9; if (top > 0.5) { ctx.beginPath(); ctx.moveTo(-top * 0.55, -top); ctx.lineTo(top * 0.55, -top); ctx.lineTo(0, 0); ctx.fill(); }
  const bot = sand * 8; ctx.beginPath(); ctx.moveTo(-5.5, 10); ctx.lineTo(5.5, 10); ctx.lineTo(0, 10 - bot); ctx.fill();
  if (sand < 1 && !flip) ctx.fillRect(-0.5, 0, 1, 10 - bot);
  ctx.restore();
  // toile d'araignée qui grandit sur la tête de Lou, puis l'araignée descend au bout d'un fil
  const web = Math.min(1, wt / 25);
  if (web > 0.05) {
    const wx = x + 8, wy = hy - 10, R = 14 * web;
    ctx.strokeStyle = `rgba(255,255,255,${0.35 + 0.35 * web})`; ctx.lineWidth = 0.8; ctx.beginPath();
    for (let k = 0; k < 5; k++) { const a = -Math.PI * 0.95 + k * Math.PI * 0.24; ctx.moveTo(wx, wy); ctx.lineTo(wx + Math.cos(a) * R, wy + Math.sin(a) * R); }
    for (let r = 4; r <= R; r += 4) { ctx.moveTo(wx + Math.cos(-Math.PI * 0.95) * r, wy + Math.sin(-Math.PI * 0.95) * r); ctx.arc(wx, wy, r, -Math.PI * 0.95, -Math.PI * 0.95 + Math.PI * 0.96); }
    ctx.stroke();
    if (wt > 12) {
      const sy = wy + 6 + Math.min(1, (wt - 12) / 4) * 16 + Math.sin(time * 2) * 2;
      ctx.beginPath(); ctx.moveTo(wx + 10, wy - 2); ctx.lineTo(wx + 10, sy); ctx.stroke();
      ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.arc(wx + 10, sy + 2, 2.6, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 0.8; ctx.beginPath();
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { ctx.moveTo(wx + 10, sy + 2); ctx.lineTo(wx + 10 + s * 4.5, sy - 1 + k * 2.5); }
      ctx.stroke();
    }
  }
}
function drawLou(l) {
  const x = l.x, by = l.y, sad = false, happy = true, skin = '#f3c9a8'; // même après un « pas aujourd'hui », Lou sourit
  const bob = l.choice === 'yes' ? Math.abs(Math.sin(time * 6)) * 4 : Math.sin(time * 2) * 1;
  const hy = by - 56 - bob; // centre de la tête
  const waiting = l.choice === 'no', tap = waiting ? Math.max(0, Math.sin(time * 7)) * 3 : 0, watch = waiting && (l.wt || 0) % 5 > 3.8;
  ctx.save();
  // cheveux longs (derrière) : châtain en haut, blond aux pointes
  const hg = ctx.createLinearGradient(0, hy - 14, 0, hy + 34);
  hg.addColorStop(0, '#7a4b2a'); hg.addColorStop(0.55, '#a8743f'); hg.addColorStop(1, '#e2b877');
  ctx.fillStyle = hg; ctx.beginPath(); ctx.ellipse(x, hy + 2, 15, 15, 0, Math.PI, 0); ctx.lineTo(x + 15, hy + 32); ctx.quadraticCurveTo(x + 8, hy + 36, x + 4, hy + 30); ctx.lineTo(x - 4, hy + 30); ctx.quadraticCurveTo(x - 8, hy + 36, x - 15, hy + 32); ctx.closePath(); ctx.fill();
  // jambes (jean) et débardeur magenta
  ctx.fillStyle = '#3d4a6b'; ctx.fillRect(x - 9, by - 22 - bob, 8, 22 + bob); ctx.fillRect(x + 1, by - 22 - bob - tap, 8, 22 + bob); // pied qui tape d'impatience pendant l'attente
  ctx.fillStyle = '#a8307a'; ctx.beginPath(); ctx.roundRect(x - 10, hy + 12, 20, 24, 4); ctx.fill();
  ctx.fillStyle = skin; ctx.fillRect(x - 5, hy + 9, 10, 5); // cou / décolleté
  ctx.fillStyle = '#a8307a'; ctx.fillRect(x - 8, hy + 10, 3, 4); ctx.fillRect(x + 5, hy + 10, 3, 4); // bretelles
  // bras : un levé qui salue (comme sur la photo), l'autre le long du corps
  ctx.strokeStyle = skin; ctx.lineWidth = 5; ctx.lineCap = 'round';
  const wave = happy ? Math.sin(time * (l.choice === 'yes' ? 9 : 4)) * 0.35 : 0;
  ctx.beginPath(); ctx.moveTo(x - 9, hy + 15);
  if (happy && !waiting) { const ex = x - 18, ey = hy + 4; ctx.lineTo(ex, ey); ctx.lineTo(ex - 6 + Math.sin(wave) * 8, ey - 14); }
  else ctx.lineTo(x - 12, hy + 36);
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 9, hy + 15);
  if (watch) { ctx.lineTo(x + 17, hy + 26); ctx.lineTo(x + 8, hy + 14); ctx.stroke(); ctx.fillStyle = '#dfe6e9'; ctx.beginPath(); ctx.arc(x + 11, hy + 18, 2.6, 0, 7); ctx.fill(); } // coup d'œil à la montre
  else { ctx.lineTo(x + 12, hy + 36); ctx.stroke(); }
  // tête
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(x, hy, 11, 0, 7); ctx.fill();
  // mèches devant, raie sur le côté
  ctx.fillStyle = '#7a4b2a'; ctx.beginPath(); ctx.moveTo(x - 12, hy + 2); ctx.quadraticCurveTo(x - 12, hy - 14, x + 2, hy - 12); ctx.quadraticCurveTo(x - 6, hy - 6, x - 9, hy + 8); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + 2, hy - 12); ctx.quadraticCurveTo(x + 13, hy - 11, x + 12, hy + 4); ctx.quadraticCurveTo(x + 9, hy - 5, x + 2, hy - 12); ctx.fill();
  // visage : grand rire, yeux plissés de bonheur (ou triste après le refus)
  ctx.strokeStyle = '#3b2314'; ctx.lineWidth = 1.6;
  if (happy) { ctx.beginPath(); ctx.arc(x - 4, hy - 1, 2.2, Math.PI, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 4, hy - 1, 2.2, Math.PI, 0); ctx.stroke(); }
  else { ctx.fillStyle = '#3b2314'; ctx.fillRect(x - 5, hy - 1, 2, 2); ctx.fillRect(x + 3, hy - 1, 2, 2); }
  ctx.fillStyle = 'rgba(255,120,140,.45)'; ctx.beginPath(); ctx.arc(x - 7, hy + 3, 2.2, 0, 7); ctx.arc(x + 7, hy + 3, 2.2, 0, 7); ctx.fill();
  if (happy) { ctx.fillStyle = '#7b1e2e'; ctx.beginPath(); ctx.arc(x, hy + 4, 4.5, 0, Math.PI); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(x - 3.5, hy + 4, 7, 1.6); }
  else { ctx.beginPath(); ctx.arc(x, hy + 8, 3.5, Math.PI + 0.4, -0.4); ctx.stroke(); ctx.fillStyle = '#74b9ff'; ctx.beginPath(); ctx.ellipse(x - 5, hy + 3 + (time * 18) % 10, 1.6, 2.6, 0, 0, 7); ctx.fill(); }
  if (l.choice === 'yes') for (let i = 0; i < 3; i++) { const a = time * 2 + i * 2.1; ctx.fillStyle = '#ff6b9a'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♥', x + Math.cos(a) * 28, hy - 12 + Math.sin(a) * 10); }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(swapNpc('lou') ? 'Naru Prems (à genoux)' : 'Lou Prems', x, hy - 30);
  if (waiting) drawLouWait(l, x, by, hy);
  ctx.restore();
  const up = y0 => (bubbleTop === null ? y0 : Math.min(y0, bubbleTop)); // jamais sur les bulles de la bague
  if (l.cur && l.cur.startsWith('N:')) drawSpeech(cx(P), up(P.y - 22), l.cur.slice(2), '#ffe3c2'); // réplique du perso joué
  else if (l.cur) drawSpeech(x, up(hy - 38), l.cur, '#ffe3f1');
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
  if (F.deco) { kitBg(b, F, first); return; } // niveaux de l'objectif commun
  if (F.key === 'station') {
    // station spatiale décrépite : cloisons, conduits d'aération, écrans verts, néons qui grésillent
    b.globalAlpha = 0.35; b.strokeStyle = '#4d5d53'; b.lineWidth = 3;
    for (let k = 0; k < 6; k++) { const x = 40 + k * 160; b.strokeRect(x, 140, 120, 260); b.beginPath(); b.moveTo(x, 270); b.lineTo(x + 120, 270); b.stroke(); }
    b.fillStyle = '#2b3530'; b.fillRect(0, 50, W, 34); b.fillStyle = '#1b231f'; for (let x = 10; x < W; x += 40) b.fillRect(x, 56, 24, 22); // conduit
    for (let k = 0; k < 3; k++) { const x = rand(60, W - 160), y = rand(170, 300); b.fillStyle = '#0d1f14'; b.fillRect(x, y, 100, 64); b.fillStyle = '#2ecc71'; b.font = '10px monospace'; b.textAlign = 'left'; for (let i = 0; i < 4; i++) b.fillText(pick(['> APOLLO: OK', '> PORTE 3: VERROU', '> FORME DE VIE ?', '> O2: 87 %', '> ERREUR 0x33']), x + 6, y + 16 + i * 13); }
    b.globalAlpha = 1;
    if (first) { bgSign(b, '☢ STATION SÉBASTOPOUBELLE', W / 2, 130, '#2ecc71', '#c8ffd9', 24); b.fillStyle = '#ff4757'; b.font = 'bold 12px monospace'; b.fillText('Jours sans incident : 0', W / 2, 152); }
  } else if (F.key === 'outer') {
    // espace : étoiles, planètes, le village d'Âtrebois, l'observatoire
    for (let i = 0; i < 70; i++) { b.fillStyle = `rgba(255,255,255,${rand(0.3, 0.9)})`; b.fillRect(rand(0, W), rand(0, H - 120), 2, 2); }
    b.fillStyle = 'rgba(255,177,66,.8)'; b.beginPath(); b.arc(rand(100, W - 100), 90, 26, 0, 7); b.fill();
    b.fillStyle = 'rgba(116,185,255,.55)'; b.beginPath(); b.arc(rand(80, W - 80), 140, 14, 0, 7); b.fill();
    b.globalAlpha = 0.4;
    for (let k = 0; k < 3; k++) { const x = 80 + k * 300 + rand(-30, 30); b.fillStyle = '#6d4c41'; b.fillRect(x, 330, 90, 80); b.fillStyle = '#a0522d'; b.beginPath(); b.moveTo(x - 10, 332); b.lineTo(x + 45, 290); b.lineTo(x + 100, 332); b.fill(); b.fillStyle = '#ffeaa7'; b.fillRect(x + 35, 360, 20, 22); }
    b.fillStyle = '#5d4037'; b.fillRect(W - 170, 230, 18, 200); b.fillStyle = '#7f8c8d'; b.beginPath(); b.arc(W - 161, 230, 30, Math.PI, 0); b.fill(); // observatoire
    b.globalAlpha = 1;
    if (first) { bgSign(b, '🔥 ÂTREBOIS', W / 2, 120, '#ff9f1c', '#ffe0b0'); b.fillStyle = '#dfe6e9'; b.font = 'italic 13px "Trebuchet MS"'; b.fillText('Supernova dans 22 minutes. Bon vol !', W / 2, 142); }
  } else if (F.key === 'supermarche') {
    // supermarché : rayons, étiquettes de prix délirantes, néons de plafond
    b.globalAlpha = 0.6; b.fillStyle = '#e8f6ff'; for (let x = 60; x < W; x += 200) b.fillRect(x, 44, 120, 6);
    b.globalAlpha = 0.4;
    for (let k = 0; k < 4; k++) {
      const x = 20 + k * 240, y = 170;
      b.fillStyle = '#b2bec3'; b.fillRect(x, y, 200, 250); b.fillStyle = '#636e72'; for (let i = 0; i < 4; i++) b.fillRect(x, y + 50 + i * 60, 200, 6);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { b.fillStyle = pick(['#ff7675', '#74b9ff', '#ffeaa7', '#55efc4', '#fdcb6e', '#fab1a0']); b.fillRect(x + 8 + j * 27, y + 22 + i * 60, 18, 28); }
      b.fillStyle = '#fffbe6'; b.fillRect(x + 60, y - 30, 80, 22); b.fillStyle = '#d63031'; b.font = 'bold 11px sans-serif'; b.textAlign = 'center'; b.fillText(pick(['Yaourt : 1000 $', 'Comté : 31 €', 'PROMO -0 %', 'Free money ?', 'Rayon 33']), x + 100, y - 14);
    }
    b.globalAlpha = 1;
    if (first) { bgSign(b, '🛒 SUPERMARCHÉ DE ZATO', W / 2, 140, '#ff7b54', '#ffe2d6'); b.fillStyle = '#fff'; b.font = 'italic 13px "Trebuchet MS"'; b.fillText('Ni repris, ni échangé, ni remboursé.', W / 2, 162); }
  } else if (F.key === 'clair') {
    // Lumière : ciel crépusculaire, tour Eiffel de travers, le Monolithe et son chiffre
    b.globalAlpha = 0.45; b.fillStyle = '#2d1b3d';
    b.fillRect(W - 230, 90, 70, 340); b.fillStyle = '#f5e6c8'; b.font = 'bold 44px Georgia, serif'; b.textAlign = 'center'; b.fillText('33', W - 195, 170); // le Monolithe
    b.strokeStyle = '#4a3557'; b.lineWidth = 4; b.save(); b.translate(220, 430); b.rotate(-0.25);
    b.beginPath(); b.moveTo(-60, 0); b.lineTo(0, -260); b.lineTo(60, 0); b.moveTo(-40, -80); b.lineTo(40, -80); b.moveTo(-22, -160); b.lineTo(22, -160); b.stroke(); b.restore();
    for (let i = 0; i < 26; i++) { b.fillStyle = pick(['#ff9ff3', '#f8c291', '#fff']); b.beginPath(); b.ellipse(rand(0, W), rand(40, H - 60), 4, 2, rand(0, 3), 0, 7); b.fill(); } // pétales
    b.globalAlpha = 1;
    if (first) { bgSign(b, '🎨 EXPÉDITION 33 (ET DEMIE)', W / 2, 130, '#c9a96e', '#fff4d6', 24); b.fillStyle = '#f5e6c8'; b.font = 'italic 13px Georgia, serif'; b.fillText('Pour ceux qui viendront après. Et pour Naru, qui viendra en retard.', W / 2, 152); }
  } else if (F.key === 'horde') {
    // jour 7 : lune de sang, ville en ruine, barricades
    b.fillStyle = 'rgba(255,60,60,.85)'; b.shadowColor = '#ff4757'; b.shadowBlur = 30; b.beginPath(); b.arc(W - 150, 90, 38, 0, 7); b.fill(); b.shadowBlur = 0;
    b.globalAlpha = 0.45;
    for (let k = 0; k < 7; k++) { const x = k * 140 + rand(-20, 20), h = rand(120, 260); b.fillStyle = '#1a1212'; b.fillRect(x, H - 30 - h, 100, h); b.fillStyle = '#3a2a1a'; for (let i = 0; i < 6; i++) if (Math.random() < 0.4) b.fillRect(x + 12 + (i % 3) * 28, H - h + 10 + Math.floor(i / 3) * 40, 14, 18); b.fillStyle = '#1a1212'; b.beginPath(); b.moveTo(x + 70, H - 30 - h); b.lineTo(x + 100, H - 30 - h + 30); b.lineTo(x + 100, H - 30 - h); b.fill(); }
    b.fillStyle = '#6b5a3a'; for (let k = 0; k < 5; k++) { const x = rand(20, W - 80); b.save(); b.translate(x, H - 60); b.rotate(rand(-0.3, 0.3)); b.fillRect(-40, -4, 80, 8); b.restore(); }
    b.globalAlpha = 1;
    if (first) { bgSign(b, '☠ JOUR 7 — NUIT DE LA HORDE', W / 2, 130, '#ff4757', '#ffd6d6', 24); b.fillStyle = '#dfe6e9'; b.font = 'italic 13px "Trebuchet MS"'; b.fillText('« J\'ai peur. » — Naru, 21 h 47', W / 2, 152); }
  } else if (F.key === 'stardoux') {
    // la vallée de Stardoux, ferme de Monsieur Pooorc : lune, grange, clôture, parcelles et meules de comté
    b.fillStyle = 'rgba(255,248,220,.8)'; b.beginPath(); b.arc(W - 140, 80, 34, 0, 7); b.fill();
    b.globalAlpha = 0.4;
    b.fillStyle = '#7a2e2e'; b.fillRect(140, 200, 220, 170); b.beginPath(); b.moveTo(120, 205); b.lineTo(250, 120); b.lineTo(380, 205); b.fill();
    b.fillStyle = '#f5f0e1'; b.fillRect(220, 270, 60, 100); b.strokeStyle = '#f5f0e1'; b.lineWidth = 4; b.beginPath(); b.moveTo(220, 270); b.lineTo(280, 370); b.moveTo(280, 270); b.lineTo(220, 370); b.stroke();
    b.fillStyle = '#c9a66b'; for (let x = 0; x < W; x += 40) b.fillRect(x, 400, 6, 70); b.fillRect(0, 415, W, 6); b.fillRect(0, 445, W, 6);
    for (let k = 0; k < 10; k++) { const x = rand(420, W - 40), y = rand(330, 380); b.fillStyle = '#6ab04c'; b.fillRect(x, y, 3, 14); b.fillStyle = pick(['#ff6b6b', '#ffd93d', '#ff9ff3']); b.beginPath(); b.arc(x + 1, y, 4, 0, 7); b.fill(); } // cultures
    for (let k = 0; k < 3; k++) { const x = rand(420, W - 80), y = 440; b.fillStyle = '#ffd32a'; b.beginPath(); b.arc(x, y, 22, 0, 7); b.fill(); b.fillStyle = '#e1a100'; b.beginPath(); b.arc(x - 6, y - 5, 4, 0, 7); b.arc(x + 7, y + 4, 3, 0, 7); b.fill(); }
    b.globalAlpha = 1;
    if (first) { bgSign(b, '🌱 VALLÉE DE STARDOUX', W / 2 + 120, 150, '#7bed9f', '#e0ffe8', 24); b.fillStyle = '#ffd32a'; b.font = 'bold 13px "Trebuchet MS"'; b.fillText('Ferme de Monsieur Pooorc — comté affiné : 31 €', W / 2 + 120, 172); }
  } else if (F.key === 'zims') {
    // la maison témoin des Zims : papier peint, cadres, télé, frigo, piscine sans échelle
    b.globalAlpha = 0.25; b.fillStyle = '#a0d468'; for (let x = 0; x < W; x += 36) for (let y = 40; y < H - 60; y += 36) { b.beginPath(); b.arc(x + ((y / 36) % 2) * 18, y, 4, 0, 7); b.fill(); }
    b.globalAlpha = 0.45;
    for (let k = 0; k < 3; k++) { const x = 90 + k * 280; b.fillStyle = '#8d6e63'; b.fillRect(x, 120, 90, 66); b.fillStyle = pick(['#74b9ff', '#fab1a0', '#ffeaa7']); b.fillRect(x + 6, 126, 78, 54); }
    b.fillStyle = '#dfe6e9'; b.fillRect(W - 120, 230, 70, 170); b.fillStyle = '#b2bec3'; b.fillRect(W - 120, 300, 70, 3); // frigo
    b.fillStyle = '#2d3436'; b.fillRect(320, 300, 130, 80); b.fillStyle = '#74b9ff'; b.fillRect(326, 306, 118, 64); // télé
    b.fillStyle = '#48dbfb'; b.fillRect(560, 430, 160, 30); b.strokeStyle = '#dfe6e9'; b.lineWidth = 3; b.strokeRect(560, 430, 160, 30); // piscine… sans échelle
    b.globalAlpha = 1;
    if (first) { bgSign(b, '🏠 LES ZIMS 4', W / 2, 100, '#2ecc71', '#d6ffe4'); b.fillStyle = '#fff'; b.font = 'italic 13px "Trebuchet MS"'; b.fillText('« Trop bien de l\'argent. Ah bah non. »', W / 2, 122); }
  } else if (F.key === 'tombeau') {
    // tombeau : briques de grès, hiéroglyphes, torches, piliers
    b.globalAlpha = 0.25; b.strokeStyle = '#3e2c14'; b.lineWidth = 2;
    for (let y = 40; y < H - 40; y += 24) for (let x = (y / 24) % 2 ? 0 : 30; x < W; x += 60) b.strokeRect(x, y, 60, 24);
    b.globalAlpha = 0.45; b.fillStyle = '#3e2c14'; b.font = '20px serif'; b.textAlign = 'center';
    for (let i = 0; i < 18; i++) b.fillText(pick(['☥', '◉', '☼', '△', '≋', '♆']), rand(40, W - 40), rand(120, 360));
    for (let k = 0; k < 3; k++) { const x = 140 + k * 320; b.fillStyle = '#6f5a35'; b.fillRect(x, 130, 40, 300); b.fillStyle = '#ff9f1c'; b.shadowColor = '#ff9f1c'; b.shadowBlur = 20; b.beginPath(); b.arc(x + 20, 120, 8, 0, 7); b.fill(); b.shadowBlur = 0; }
    b.globalAlpha = 1;
    if (first) { bgSign(b, '🏺 TOMBEAU DE TOMB RAIDEUR', W / 2, 100, '#f9ca24', '#fff3c4', 24); b.fillStyle = '#ffeaa7'; b.font = 'italic 13px "Trebuchet MS"'; b.fillText('Contrôles « tank » fournis gratuitement.', W / 2, 122); }
  } else if (F.key === 'ark') {
    // île préhistorique : volcan, fougères, palmiers, ptérodactyles au loin
    b.globalAlpha = 0.5; b.fillStyle = '#3b2f2f'; b.beginPath(); b.moveTo(W - 380, 380); b.lineTo(W - 230, 130); b.lineTo(W - 190, 130); b.lineTo(W - 40, 380); b.fill();
    b.fillStyle = 'rgba(255,99,72,.8)'; b.beginPath(); b.arc(W - 210, 128, 18, Math.PI, 0); b.fill();
    b.fillStyle = 'rgba(200,200,200,.4)'; for (let k = 0; k < 4; k++) { b.beginPath(); b.arc(W - 210 + k * 14, 100 - k * 22, 16 + k * 4, 0, 7); b.fill(); }
    for (let k = 0; k < 5; k++) { const x = rand(20, W - 400); b.fillStyle = '#6d4c41'; b.fillRect(x, 260, 8, 170); b.fillStyle = '#2e7d32'; for (let i = 0; i < 5; i++) { b.beginPath(); b.ellipse(x + 4 + Math.cos(i * 1.26) * 26, 258 + Math.sin(i * 1.26) * 10, 28, 7, i * 1.26, 0, 7); b.fill(); } }
    b.fillStyle = '#1e3d24'; for (let k = 0; k < 3; k++) { const x = rand(100, W - 100), y = rand(60, 120); b.beginPath(); b.moveTo(x - 14, y); b.lineTo(x, y + 4); b.lineTo(x + 14, y); b.lineTo(x, y + 8); b.fill(); }
    b.globalAlpha = 1;
    if (first) { bgSign(b, '🦖 ARK : SURVIE APPROXIMATIVE', W / 2, 150, '#7bed9f', '#e0ffe8', 24); b.fillStyle = '#fff'; b.font = 'italic 13px "Trebuchet MS"'; b.fillText('« C\'EST NUUUUL. » — Naru, après 3 h de taming', W / 2, 172); }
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
function tileAt(tx, ty) { if (ty >= ROWS) return 0; if (tx < 0 || tx >= RC) return 1; if (ty < 0) return room.grid[0][tx]; return room.grid[ty][tx]; } // au-dessus de l'écran : comme le plafond (ouvert à l'emplacement de la trappe du haut)
function solid(tx, ty) { const t = tileAt(tx, ty); return t === 1 || t === 5 || ((t === 3 || t === 4) && !room.open); }

// pentes : chaque marche d'une case du sol est une vraie rampe à 45° ; le sol suit la rampe sous les pieds
function slopeKind(x) { // 'up' : monte vers la droite, 'dn' : monte vers la gauche, 'v' : creux d'une case, null : plat
  const gh = room.gh; if (!gh || x < 1 || x >= room.cols - 1) return null;
  const free = !room.grid[ROWS - gh[x] - 1][x], up = gh[x + 1] === gh[x] + 1 && free, dn = gh[x - 1] === gh[x] + 1 && free;
  return up && dn ? 'v' : up ? 'up' : dn ? 'dn' : null;
}
function floorAt(px) { // hauteur du sol (en pixels) sous un point, rampes comprises
  const x = clamp(Math.floor(px / TILE), 0, room.cols - 1), y0 = (ROWS - room.gh[x]) * TILE, f = clamp((px - x * TILE) / TILE, 0, 1), k = slopeKind(x);
  return k === 'up' ? y0 - f * TILE : k === 'dn' ? y0 - (1 - f) * TILE : k === 'v' ? y0 - 4 - (TILE - 4) * Math.abs(f - 0.5) * 2 : y0;
}
// une marche d'une case sans rampe (rare) : on la monte quand même tout seul
function tryStep(b, tx, top, bot) {
  if (!b.canStep || !b.onGround || b.vy < 0 || !solid(tx, bot)) return false;
  for (let ty = top; ty < bot; ty++) if (solid(tx, ty)) return false;
  const ny = bot * TILE - b.h, t2 = Math.floor(ny / TILE);
  for (let x2 = Math.floor(Math.min(b.x, tx * TILE) / TILE); x2 <= Math.floor(Math.max(b.x + b.w - 1, tx * TILE) / TILE); x2++) if (solid(x2, t2)) return false;
  const lift = b.y - ny; if (lift > 6) b.stepVis = (b.stepVis || 0) + lift; b.y = ny; return true;
}
// le corps chevauche-t-il un bloc plein ? (marge de 2-3 px pour ne pas compter le simple contact)
function bodyInSolid(b) {
  for (let tx = Math.floor((b.x + 2) / TILE); tx <= Math.floor((b.x + b.w - 3) / TILE); tx++)
    for (let ty = Math.floor((b.y + 3) / TILE); ty <= Math.floor((b.y + b.h - 3) / TILE); ty++) if (solid(tx, ty)) return true;
  return false;
}
function unstick(b) { // on remonte (puis on cherche à côté) jusqu'à une place libre ; sinon, retour au dernier endroit sûr
  const x0 = b.x, y0 = b.y;
  for (let up = 1; up <= 4 * TILE; up++) { b.y = y0 - up; if (!bodyInSolid(b)) return; }
  for (const dx of [TILE, -TILE, 2 * TILE, -2 * TILE]) for (let up = 0; up <= 3 * TILE; up += 6) { b.x = x0 + dx; b.y = y0 - up; if (!bodyInSolid(b)) return; }
  b.x = x0; b.y = y0; if (b === P && P.safe) { P.x = P.safe.x; P.y = P.safe.y - 2; P.vx = P.vy = 0; }
}
function moveBody(b, dt, grav, maxFall = 900) {
  if (b.stepVis) b.stepVis = Math.sign(b.stepVis) * Math.max(0, Math.abs(b.stepVis) - 240 * dt); // lissage visuel des marches
  const wasGround = b.onGround;
  b.vy = Math.min(b.vy + grav * dt, maxFall);
  b.hitWall = 0;
  // X
  b.x += b.vx * dt;
  const top = Math.floor(b.y / TILE), bot = Math.floor((b.y + b.h - 1) / TILE);
  if (b.vx > 0) {
    const tx = Math.floor((b.x + b.w) / TILE);
    if (!tryStep(b, tx, top, bot)) for (let ty = top; ty <= bot; ty++) if (solid(tx, ty)) { b.x = tx * TILE - b.w - 0.01; b.vx = 0; b.hitWall = 1; break; }
  } else if (b.vx < 0) {
    const tx = Math.floor(b.x / TILE);
    if (!tryStep(b, tx, top, bot)) for (let ty = top; ty <= bot; ty++) if (solid(tx, ty)) { b.x = (tx + 1) * TILE + 0.01; b.vx = 0; b.hitWall = -1; break; }
  }
  // Y
  const prevBottom = b.y + b.h;
  b.y += b.vy * dt;
  b.onGround = false;
  const l = Math.floor(b.x / TILE), r = Math.floor((b.x + b.w - 1) / TILE);
  if (b.vy >= 0) { // vy = 0 compte aussi (pendant un dash, pas de gravité) : sinon on « perd » le sol sous ses pieds
    const ty = Math.floor((b.y + b.h) / TILE);
    for (let tx = l; tx <= r; tx++) {
      const t = tileAt(tx, ty);
      if (solid(tx, ty) || ((t === 2 || t === 4) && prevBottom <= ty * TILE + 1 && !(b.dropT > 0))) { b.y = ty * TILE - b.h; b.vy = 0; b.onGround = true; break; }
    }
  } else if (b.vy < 0) {
    const ty = Math.floor(b.y / TILE);
    for (let tx = l; tx <= r; tx++) if (solid(tx, ty)) { b.y = (ty + 1) * TILE; b.vy = 0; break; }
  }
  if (b.canStep && room.gh && b.vy >= 0) { // sur une rampe : les pieds suivent la pente (en montée comme en descente), sans à-coups
    const S = Math.min(floorAt(b.x + 1), floorAt(b.x + b.w - 1)), feet = b.y + b.h;
    if (feet <= S + TILE * 0.75 && feet >= S - (wasGround ? TILE * 0.75 : 0.5) && (slopeKind(Math.floor((b.x + 1) / TILE)) || slopeKind(Math.floor((b.x + b.w - 1) / TILE)))) {
      b.y = S - b.h; b.vy = 0; b.onGround = true; b.stepVis = 0;
    }
  }
  if (b.canStep && wasGround && !b.onGround && b.vy >= 0 && b.vy < 400) { // on descend une marche au lieu de tomber
    const ty = Math.floor((b.y + b.h) / TILE) + 1, under = Math.floor((b.y + b.h + 1) / TILE);
    let supported = false; for (let tx = l; tx <= r; tx++) if (solid(tx, under)) supported = true; // déjà posé : on ne s'enfonce jamais dans le sol
    if (!supported && ty * TILE - (b.y + b.h) <= TILE + 1) for (let tx = l; tx <= r; tx++) if (solid(tx, ty) && !solid(tx, ty - 1)) { const ny = ty * TILE - b.h; b.stepVis = (b.stepVis || 0) - (ny - b.y); b.y = ny; b.vy = 0; b.onGround = true; break; }
  }
}

function groundAhead(e) {
  const fx = e.dir > 0 ? e.x + e.w + 2 : e.x - 2;
  const tx = Math.floor(fx / TILE), ty = Math.floor((e.y + e.h + 2) / TILE);
  const ok = t2 => t2 === 1 || t2 === 2 || t2 === 3 || t2 === 4;
  return ok(tileAt(tx, ty)) || (e.canStep && ok(tileAt(tx, ty + 1))); // une pente qui descend n'est pas un vide
}

// ---------- effets ----------
function burst(x, y, col, n = 10, spd = 200, size = 4) {
  for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), s = rand(spd * 0.3, spd); particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.7), max: 0.7, col, size: rand(size * 0.5, size) }); }
}
function floatText(x, y, text, col = '#fff', size = 14, life = 1.1) { floats.push({ x, y, text, col, life, size }); }
// temps de lecture d'un bandeau d'arme : proportionnel à la longueur du texte (6 à 26 s)
const readTime = (title, sub) => clamp(3 + (title.length + sub.length) / 16, 6, 26);
const PICKUP_EXTRA = 1; // les textes d'objets ramassés restent 1 s de plus à l'écran
const detailsHint = () => (inputMode === 'kb' ? 'P' : K('pause')) + ' : détails'; // le détail des armes est à la pause
// minor = bandeau secondaire (retard, vague, rappel) : il attend la fin d'un bandeau important au lieu de l'effacer
let bannerNext = null;
function showBanner(title, sub, col, life = 3, minor = false, small = false) { // small : bandeau compact (armes, clés ramassées)
  const b = { title, sub, col, life, minor, small };
  if (minor && banner && !banner.minor && banner.life > 0.5) { bannerNext = b; return; }
  banner = b; if (!minor) bannerNext = null;
}
function chat(text, user, hl = false) {
  user = user || pick(USERS);
  chatLog.push({ user, text, col: user === 'Naru' ? '#ff9f1c' : userColor(user), life: 14, hl });
  if (chatLog.length > 7) chatLog.shift();
}
const fmtK = k => String(+k.toFixed(2)).replace('.', ',');
function fmtRetard(m) { m = Math.floor(m); const h = Math.floor(m / 60), mm = m % 60; return (h ? h + 'h' : '') + String(mm).padStart(h ? 2 : 1, '0') + (h ? '' : ' min'); }

function roomCat() { // Kyubi ou Biscuit (moitié-moitié) surgit du décor, loin de Naru, un peu après l'entrée
  const type = Math.random() < 0.5 ? 'kyubi' : 'biscuit';
  let tx = Math.floor(RC / 2);
  for (let k = 0; k < 40; k++) { const t = randi(4, RC - 5); if (room.gh[t] > 0 && Math.abs(t * TILE - cx(P)) > 260) { tx = t; break; } }
  const gy = (ROWS - (room.gh[tx] || 1)) * TILE;
  familiars.push({ type, temp: true, x: tx * TILE + 6, y: gy - 20, gy, cd: 0.4, tx: 0, ty: 0, anim: 0, tagT: 0, wait: 1.2, pop: 0 });
}
function catPops(f) { // il jaillit du décor : terre, feuilles, et un bond
  const c = COMPANIONS[f.type];
  burst(f.x + 10, f.gy, '#8d6e63', 24, 280, 4); burst(f.x + 10, f.gy, '#7bed9f', 12, 220, 3); shake = Math.max(shake, 4);
  f.pop = 0.5; f.tagT = 6;
  floatText(f.x + 10, f.gy - 60, `${c.name} surgit du décor !`, c.col, 15, 2.2);
  if (f.type === 'kyubi') { chat('KYUBIIII'); chat('attaque mimi-queue !!', 'Lolaptite'); }
  else { chat('Biscuit <3'); chat('il était caché derrière le décor depuis le début ?', 'Julien'); }
}
function catsLeave() { // la salle est nettoyée : les chats retournent à leurs occupations
  for (const f of familiars) if (f.temp && !(f.wait > 0)) {
    burst(f.x + 10, f.y + 10, COMPANIONS[f.type].col, 16, 200, 3);
    floatText(f.x + 10, f.y - 16, f.type === 'kyubi' ? 'Kyubi retourne chasser les mouches' : 'Biscuit retourne dormir', COMPANIONS[f.type].col, 12, 2);
  }
  familiars = familiars.filter(f => !f.temp);
}
function addFamiliar(type) { familiars.push({ type, x: P.x, y: P.y, cd: 0, tx: 0, ty: 0, anim: 0, tagT: 12 }); } // tagT : nom et rôle affichés au-dessus au début

// ---------- joueur ----------
function damagePlayer(n, src, tick = false) {
  if (room && room.type === 'temps' && room.fun && room.fun !== 'cibles' && !room.timeDone) return; // salles de jeu : aucun danger // tick : dégâts en continu (zone où l'on reste) : toujours ½ cœur, même d'un boss
  if (P.inv > 0 || P.dashT > 0 || state !== 'play') return;
  if (P.jakeReady && n > 0) { P.jakeReady = false; P.inv = P.invulnTime; floatText(cx(P), P.y - 34, 'caresse acceptée (Jake)', '#ffb8b8', 13); burst(cx(P), cy(P), '#ffb8b8', 12, 160, 3); if (famLv('lou') >= 3) loveWave(); return; } // Jake (FPTeam) : le premier coup de la salle
  if (P.louReady && n > 0) { P.louReady = false; P.inv = P.invulnTime; floatText(cx(P), P.y - 34, 'pas aujourd\'hui (Lou)', '#ff6b9a', 13); burst(cx(P), cy(P), '#ff6b9a', 14, 180, 3); if (famLv('lou') >= 3) loveWave(); return; } // Lou (boss 1) : un coup par étage
  if (P.zatoCash && n > 0 && P.coins > 0) if (famLv('zato') >= 3 && Math.random() < 0.5) floatText(cx(P), P.y - 48, 'PILE : Narouuuz sauvés !', '#ffd93d', 13); else { const l = Math.min(5, P.coins); P.coins -= l; floatText(cx(P), P.y - 48, `−${l} Narouuuz`, '#ffd93d', 13); for (let k = 0; k < l; k++) particles.push({ x: cx(P), y: cy(P), vx: rand(-160, 160), vy: rand(-260, -120), life: 0.6, max: 0.6, col: '#ffd93d', size: 4 }); } // Zato : perdus pour de bon
  if (P.stars) { P.stars = 0; floatText(cx(P), P.y - 30, 'étoiles perdues', '#aaa', 11); } // Uzi rose : touché, plus d'étoiles
  // Règle (11/12/2026) : tout coup enlève ½ cœur, boss compris (avant : 1 cœur entier pour un coup de boss)
  const heavy = n > 0 && !tick && (hitCtx === 'boss' || (hitCtx !== 'foe' && n >= 2 && bossRef)); // coup de boss : toujours bien signalé
  n = n <= 0 ? n : 1;
  P.dmgDebt = (P.dmgDebt || 0) + n * D().dmg; n = Math.floor(P.dmgDebt + 1e-9); P.dmgDebt -= n; // D().dmg = 1 dans tous les modes (déc. 2026) : un coup = ½ cœur
  if (P.shield > 0) { // le câlin encaisse en premier
    const a = Math.min(P.shield, n); P.shield -= a; n -= a;
    floatText(cx(P), P.y - 34, P.shield % 2 ? 'câlin à moitié perdu !' : 'câlin perdu !', '#ff9ff3', 13);
    if (Math.random() < 0.5) chat(pick(['NON PAS LE CÂLIN', '!calin', 'il a perdu un câlin :(']));
    if (famLv('lou') >= 3) loveWave(); // Lou (niv. 3)
  }
  if (n > 0) P.lastHit = foeInfo(hitFoe) || foeInfo(bossRef) || { name: 'autre (' + room.type + ')', kind: 'autre' }; // pour les statistiques
  if (n > 0 && RS) { const nm = P.lastHit.name.slice(0, 40); RS.dmg[nm] = (RS.dmg[nm] || 0) + n; const f = rsFloor(); if (f) f.dmg += n; if (RS.cur) RS.cur.dmg += n; RS.hp = P.hp - n; }
  if (n > 0 && P.zoneLv > 0) { floatText(cx(P), P.y - 64, 'hors de la zone', '#b2bec3', 13); } if (n > 0 && P.zone) { P.zoneLv = 0; P.zoneHits = 0; }
  P.hp -= n; P.inv = P.invulnTime; shake = heavy ? 12 : 8; rumble(heavy ? 260 : 160, heavy ? 1 : 0.7, 0.4);
  if (heavy && n > 0) { floatText(cx(P), P.y - 52, '−½ ♥', '#ff2e4d', 24, 1.4); burst(cx(P), cy(P), '#ff2e4d', 22, 300, 4); } // coup lourd : bien visible
  P.roomHit = true; // Bits : la salle n'est plus « propre »
  if (cbOn('calin+mob') && P.dashes < P.maxDashes) { P.dashes = P.maxDashes; P.dashCd = 0; cbTag('calin+mob', cx(P), P.y - 56); } // Mobilité + Câlin : repli
  if (cbOn('calin+chaos')) { rings.push({ x: cx(P), y: cy(P), r: 8, max: 120, col: '#ff7f50', life: 0.3 }); let k = 0; for (const e of room.enemies) if (!e.dead && !e.intangible && dist(cx(e), cy(e), cx(P), cy(P)) < 120 + Math.max(e.w, e.h) / 2) { hurtEnemy(e, playerDmg() * RAR(P.rarity).dmg * 1.5, 0, true, true); k++; } if (k) cbTag('calin+chaos', cx(P), P.y - 72); } // Câlin + Chaos : amour vache
  if (cbOn('biz+calin')) { P.coins += 3; floatText(cx(P), P.y - 88, '+3 Narouuuz (mutuelle)', '#ffd93d', 12); } // Câlin + Business
  burst(cx(P), cy(P), '#ff4757', 14, 220);
  if (src) { P.vx = (cx(P) < src ? -1 : 1) * 260; P.vy = -300; }
  if (Math.random() < 0.6) chat(pick(CHAT_HIT));
  if (n > 0 && P.sheep) { // Valentin : BÈÈH
    const T = 2 * ctrlK(); let k = 0;
    for (const e of room.enemies) if (!e.dead && !e.boss && !EDEF[e.type].nest && cx(e) > camX - 20 && cx(e) < camX + W + 20) { e.sheepT = T; k++; }
    for (const e of room.enemies) if (e.boss && !e.dead) { e.ctlVulnT = Math.max(e.ctlVulnT || 0, time + T); k++; } // un boss ne devient pas mouton : il encaisse +30 %
    if (k) { floatText(cx(P), P.y - 44, 'BÈÈH !', '#fff', 18); chat('BÈÈH', pick(['Valentin', 'VinsGecko'])); }
  }
  if (P.hp <= 0 && P.revive && !P.revUsed) { // ctarwen : immortalité prêtée, une fois par étage
    P.revUsed = true; P.hp = Math.min(P.maxHp, 4); P.inv = 2; burst(cx(P), cy(P), '#dff9fb', 40, 320, 5);
    const t1 = 'IMMORTALITÉ PRÊTÉE', s1 = 'ctarwen te prête son immortalité : retour à 2 cœurs. Une fois par étage.'; showBanner(t1, s1, '#dff9fb', 5); chat('pas aujourd\'hui', 'ctarwen');
  }
  if (P.hp > 0 && P.hp <= 2 && cbOn('calin+chat') && P.supFloor !== floorIdx) { P.supFloor = floorIdx; P.shield += 2; floatText(cx(P), P.y - 60, '💗 le chat t\'envoie un câlin', '#ff9ff3', 14); chat(pick(['<3 <3 <3', 'tiens bon Naru', '!calin', 'on est avec toi']), pick(USERS)); } // Chat + Câlin
  if (P.hp <= 0) { P.hp = 0; state = 'dead'; sendRun('dead'); chat('NOOOON', 'Lolaptite'); chat('le stream a coupé ?', 'Julien'); }
}

function updatePlayer(dt) {
  const F = LV();
  P.inv = Math.max(0, P.inv - dt); P.anim += dt; P.dropT = Math.max(0, P.dropT - dt);
  if (P.master) { const was = P.msT; P.msT = Math.min(MASTER_CD, (P.msT || 0) + dt); if (was < MASTER_CD && P.msT >= MASTER_CD) burst(cx(P), cy(P), '#ffd93d', 6, 120, 2); if (P.msT >= MASTER_CD && Math.random() < 0.25) particles.push({ x: cx(P) + rand(-12, 12), y: P.y + rand(0, P.h), vx: 0, vy: -40, life: 0.4, max: 0.4, col: '#ffd93d', size: 3 }); } // Coup de maître prêt : Naru scintille
  heliTick(dt); // Uzi rose : l'hélico de police
  if (P.zoneLv > 0 && Math.random() < 0.2 * P.zoneLv) particles.push({ x: cx(P) + rand(-14, 14), y: P.y + P.h, vx: 0, vy: -90, life: 0.5, max: 0.5, col: P.zoneLv > 1 ? '#ff9f1c' : '#48dbfb', size: 4 }); // Dans la zone : flammes bleues, puis orange
  P.fireCd -= dt; P.dashCd -= dt; P.swimCd -= dt; P.silence = Math.max(0, P.silence - dt); P.slowT = Math.max(0, (P.slowT || 0) - dt);
  if (P.unarmed && room.gacha && room.gacha.st !== 'done') { // début de partie : on attend l'arme devant le Potichapon
    P.vx = 0; P.facing = Math.sign(room.gacha.x - cx(P)) || 1; moveBody(P, dt, F.grav); return;
  }
  if (P.freeze > 0) {
    P.freeze -= dt; P.vx = 0; moveBody(P, dt, F.grav);
    if (P.pushT && Math.random() < 0.08) particles.push({ x: cx(P) + P.facing * 14, y: P.y + P.h - 14, vx: rand(-30, 30), vy: rand(-60, -20), life: 0.5, max: 0.5, col: '#74b9ff', size: 3 }); // sueur
    if (P.freeze <= 0 && P.pushT) { P.pushT = 0; floatText(cx(P), P.y - 30, '200 ! 💪', '#ffd93d', 18); burst(cx(P), cy(P), '#ffd93d', 16, 200, 4); chat(pick(['200 !!', 'le cardio de Naru', 'et maintenant les abdos', 'Nindô respecté']), 'Lolaptite'); }
    return;
  }

  const left = down('KeyA', 'KeyQ'), right = down('KeyD');
  let mx = (right ? 1 : 0) - (left ? 1 : 0);
  if (P.dashT > 0) {
    const dd = P.dashDir || { x: P.facing, y: 0 };
    P.dashT -= dt; P.vx = dd.x * DASH_SPEED; P.vy = dd.y * DASH_SPEED;
    if (P.dashT <= 0 && P.vy < 0) P.vy *= 0.35; // fin d'un dash vers le haut : pas de super-saut
    if (P.dashT <= 0 && WEAPONS[P.weapon].dashInv) P.inv = Math.max(P.inv || 0, WEAPONS[P.weapon].dashInv); // katana : on ne se prend plus un coup en sortie de dash
    if (Math.random() < 0.8) particles.push({ x: cx(P), y: cy(P) + rand(-10, 10), vx: -dd.x * 60, vy: -dd.y * 60, life: 0.25, max: 0.25, col: P.skin === 'narudjette' ? '#ff8ad8' : '#ff9f1c', size: 6 });
  } else {
    const target = mx * P.speed * (P.slowFloor === floorIdx ? 0.85 : 1) * (P.fastFloor === floorIdx ? 1.15 : 1) * (P.boostT > 0 ? 1.45 : 1) * (P.beamT > 0 && P.weapon === 'ringlight' ? 0.55 : 1) * (P.charge > 0 ? 0.75 : 1) * (P.slowT > 0 ? 0.5 : 1);
    const acc = P.onGround ? (room.ice ? 480 : 2600) : 1600; // l'hiver de Stardoux : ça glisse
    P.wallKick = Math.max(0, (P.wallKick || 0) - dt);
    if (P.wallKick <= 0) { if (P.vx < target) P.vx = Math.min(target, P.vx + acc * dt); else if (P.vx > target) P.vx = Math.max(target, P.vx - acc * dt); } // juste après un saut mural, on garde l'élan
    if (mx) P.facing = mx;
  }

  // saut
  if (P.onGround) { P.coyote = 0.1; P.jumps = 0; P.jetG = 1.5; } else P.coyote -= dt;
  // dash : chaque charge se recharge avec le temps (plus vite avec la famille Mobilité ; Dubeys recharge tout à chaque troll éliminé)
  if (P.dashes < P.maxDashes) { P.dashRegen = (P.dashRegen || 0) + dt; if (P.dashRegen >= dashRecharge()) { P.dashRegen = 0; P.dashes++; } } else P.dashRegen = 0;
  if (hit('KeyW', 'KeyZ', 'Space')) P.jumpBuf = 0.12; else P.jumpBuf -= dt;
  if (P.fly && !F.water && P.dashT <= 0) { // Julien (power-up 2) : vol libre, à travers les plateformes
    const my = padMove && Math.abs(padMove.y) > 0.3 ? Math.sign(padMove.y) : (down('KeyS') ? 1 : 0) - (down('KeyW', 'KeyZ', 'Space') ? 1 : 0);
    P.vy += clamp(my * P.speed * 0.9 - P.vy, -1800 * dt, 1800 * dt); P.dropT = Math.max(P.dropT, 0.05); P.jumpBuf = 0;
    if (Math.random() < 0.4) particles.push({ x: cx(P) + rand(-6, 6), y: P.y + P.h, vx: rand(-20, 20), vy: 90, life: 0.25, max: 0.25, col: '#74b9ff', size: 4 });
  }
  if (P.jumpBuf > 0) {
    if (down('KeyS') && P.onGround) { P.dropT = 0.25; P.jumpBuf = 0; P.y += 2; }
    else if (F.water && P.swimCd <= 0) { P.vy = -340; P.swimCd = 0.22; P.jumpBuf = 0; burst(cx(P), P.y + P.h, '#bff', 4, 60, 3); }
    else if (P.wallJump && P.wallT > 0 && !P.onGround) { P.vy = -620; P.vx = -P.wallDir * 340; P.wallKick = 0.18; P.wallT = 0; P.jumps = Math.max(P.jumps, 1); P.jumpBuf = 0; burst(cx(P) + P.wallDir * 10, cy(P), '#b2bec3', 8, 140, 3); } // Honoré : saut mural
    else if (P.coyote > 0) { P.vy = -680; P.coyote = 0; P.jumps = 1; P.jumpBuf = 0; }
    else if (P.jumps < P.maxJumps) { P.vy = -580; P.jumps = Math.max(P.jumps, 1) + 1; P.jumpBuf = 0; burst(cx(P), P.y + P.h, '#ffe66d', 8, 120); }
  }
  if (!down('KeyW', 'KeyZ', 'Space') && P.vy < -250 && !F.water && !P.fly) P.vy += 2600 * dt; // saut variable
  if (P.jet && !P.fly && !P.onGround && !F.water && P.dashT <= 0 && down('KeyW', 'KeyZ', 'Space') && P.vy > -150 && P.jetG > 0) { // Julien (power-up 1) : le boost
    P.jetG -= dt; P.vy = Math.max(P.vy - 3200 * dt, -300);
    if (Math.random() < 0.7) particles.push({ x: cx(P) + rand(-4, 4), y: P.y + P.h, vx: rand(-30, 30), vy: rand(120, 220), life: 0.3, max: 0.3, col: pick(['#ff8c1a', '#ffd93d']), size: 5 });
  }
  if (down('KeyS') && hit('KeyS') && P.onGround) { P.dropT = 0.25; }

  // dash
  if (hit('ShiftLeft', 'ShiftRight', 'KeyK') && P.dashes > 0 && P.dashCd <= 0) {
    // direction : stick gauche (exacte) ; au clavier, A/D + Z/W (haut) ou S (bas) ; sinon devant soi
    let dx = 0, dy = 0;
    if (padMove) { dx = padMove.x; dy = padMove.y; }
    else { dx = mx; dy = (down('KeyS') ? 1 : 0) - (down('KeyW', 'KeyZ') ? 1 : 0); }
    if (!dx && !dy) dx = P.facing;
    if (P.onGround && dy > 0) dy = 0; // au sol, un dash vers le bas devient horizontal
    const dm = Math.hypot(dx, dy) || 1; dx /= dm; dy /= dm;
    if (!dx && !dy) dx = P.facing;
    if (Math.abs(dx) > 0.2) P.facing = Math.sign(dx);
    P.dashDir = { x: dx, y: dy };
    if (P.tango && (P.tangoN = (P.tangoN || 0) + 1) % 2 === 0) { decoy = { x: cx(P), y: cy(P), t: 2, facing: P.facing }; floatText(cx(P), P.y - 20, 'PAS DE DEUX !', '#e84393', 13); } // Tango
    P.dashT = 0.16; P.dashCd = 0.25; P.dashes--; P.vx = dx * DASH_SPEED; P.vy = dy * DASH_SPEED; shake = 3; P.dashHit = new Set();
    P.trailDash = famLv('julien') >= 3 && !P.onGround; // Julien (niv. 3) : traînée supersonique
    if (cbOn('biz+mob')) { let k = 0; for (const p of room.pickups) if (p.kind === 'coin' && p.x > camX - 20 && p.x < camX + W + 20) { p.vac = true; k++; } if (k >= 3) cbTag('biz+mob', cx(P), P.y - 40); } // Livraison express
    if (cbOn('mob+team')) P.squad = true; // En escouade
    if (famLv('zato') >= 2 && P.coins > 0) { P.coins--; bullets.push({ x: cx(P), y: cy(P) - 4, vx: dx * 620, vy: dy * 620, dmg: playerDmg() * RAR(P.rarity).dmg * (1 + Math.min(P.coins, 100) / 50), r: 7, life: 1.2, rot: 0, hits: new Set(), ally: true, meme: true, coin: true, homing: true, txt: '¤' }); } // Zato (niv. 2) : le dash lance une pièce
    if (WEAPONS[P.weapon].dashSlash) { // katana : traînée de lame + images rémanentes
      slashFx.push({ kind: 'trail', x0: cx(P), y0: cy(P) - 4, x1: cx(P), y1: cy(P) - 4, life: 0.45, max: 0.45, live: true });
      floatText(cx(P), P.y - 30, pick(['斬', 'IAI !', 'Hokage-dash']), '#bfe9ff', 16);
    }
  }
  const slash = WEAPONS[P.weapon].dashSlash || 0; // katana : le dash tranche
  if (slash && P.dashT > 0) {
    const tr = slashFx.find(f => f.kind === 'trail' && f.live); if (tr) { tr.x1 = cx(P); tr.y1 = cy(P) - 4; }
    slashFx.push({ kind: 'ghost', x: cx(P), y: P.y + P.h, f: P.facing, life: 0.22, max: 0.22 });
  } else slashFx.forEach(f => { f.live = false; });
  if (P.dashT > 0 && P.trailDash) trailPts.push({ x: cx(P), y: cy(P), life: 0.9 });
  if (P.dashT <= 0) P.squad = false;
  const tornade = cbOn('chaos+mob'); // Mobilité + Chaos
  if (P.dashT > 0 && (P.dashDmg || P.demoDash || slash || tornade)) {
    for (const e of room.enemies) if (!P.dashHit.has(e) && overlap(P, e)) {
      P.dashHit.add(e);
      hurtEnemy(e, playerDmg() * Math.max(P.dashDmg ? 1.5 : 0, P.demoDash ? 4 : 0, slash * RAR(P.rarity).dmg, tornade ? 1.2 * RAR(P.rarity).dmg : 0), (P.dashDir ? Math.sign(P.dashDir.x) || P.facing : P.facing) * 200, true);
      if (tornade && !e.boss && !e.dead) { pushEnemy(e, (P.dashDir ? Math.sign(P.dashDir.x) || P.facing : P.facing) * 40, -16); burst(cx(e), cy(e), '#dfe6e9', 8, 220, 3); if (Math.random() < 0.3) cbTag('chaos+mob', cx(e), e.y - 30); }
      if (P.demoDash) { pushEnemy(e, (P.dashDir ? Math.sign(P.dashDir.x) || P.facing : P.facing) * 50, -20); floatText(cx(e), e.y - 18, 'DÉMOLITION !', '#ff8c1a', 14); burst(cx(e), cy(e), '#ff8c1a', 12, 260, 4); shake = Math.max(shake, 5); }
      if (slash) { slashFx.push({ kind: 'cut', x: cx(e), y: cy(e), a: Math.atan2(P.dashDir.y, P.dashDir.x), life: 0.4, max: 0.4 }); floatText(cx(e), e.y - 18, pick(['TCHAK !', 'SHING !', 'Nindô tranché']), '#e8ecf5', 14); burst(cx(e), cy(e), '#fff', 10, 260, 3); shake = 5; }
    }
  }

  moveBody(P, dt, P.dashT > 0 || (P.fly && !F.water) ? 0 : F.grav * (room.gravK || 1), F.water ? 220 : (room.gravK || 1) < 1 ? 380 : 900);
  if (bodyInSolid(P)) unstick(P); // filet de sécurité : jamais coincé dans le décor
  if (P.wallJump && !P.onGround && P.hitWall) { P.wallDir = P.hitWall; P.wallT = 0.15; if (P.vy > 140) P.vy = 140;
 } // contre un mur : on glisse, et on peut rebondir
  else P.wallT = Math.max(0, (P.wallT || 0) - dt);
  P.stillT = P.onGround && Math.abs(P.vx) < 15 && P.dashT <= 0 ? (P.stillT || 0) + dt : 0; // Klorokin : immobile au sol
  if (P.turret && P.stillT >= 1 && P.stillT - dt < 1) floatText(cx(P), P.y - 40, 'pépouze : la bande prend le relais 🐢', '#55efc4', 13);
  P.foeSlowT = Math.max(0, (P.foeSlowT || 0) - dt);
  if (P.onGround) {
    const fy = Math.floor((P.y + P.h + 1) / TILE);
    // point de reprise : seulement sur un sol continu d'au moins une case de chaque côté (jamais au bord d'un trou)
    const l = Math.floor(P.x / TILE) - 1, r = Math.floor((P.x + P.w - 1) / TILE) + 1;
    let ok = true; for (let tx = l; tx <= r; tx++) if (!tileAt(tx, fy)) ok = false;
    if (ok) P.safe = { x: P.x, y: P.y };
  }
  if (P.y > H + 6 && room.down !== null && room.open) pendingMove = 'D'; // trappe : on tombe dans la salle du dessous
  else if (P.y > H + 30) {
    P.inv = 0; P.dashT = 0; hitFoe = { name: 'chute dans le vide', kind: 'chute' }; damagePlayer(1); hitFoe = null;
    P.x = P.safe.x; P.y = P.safe.y - 2; P.vx = 0; P.vy = 0; P.inv = 1.2;
    floatText(cx(P), P.y - 20, 'Chute !', '#ff6b6b', 15);
    chat(pick(['il est tombé KEKW', 'Bye la station', 'la gravité 1 - Naru 0']));
  }

  // tir (flèches, façon Isaac)
  // visée : stick droit (direction exacte), souris (vers le curseur), ou flèches (8 directions en combinant)
  let sx = 0, sy = 0;
  P.aimPt = null; // point visé à la souris (la fleur de feu vise ce point exact)
  if (padAim) { sx = padAim.x; sy = padAim.y; }
  else if (mouse.down) { P.aimPt = { x: mouse.x + camX, y: mouse.y }; const ax = mouse.x + camX - cx(P), ay = mouse.y - (P.y + 14), m = Math.hypot(ax, ay) || 1; sx = ax / m; sy = ay / m; }
  else {
    sx = (down('ArrowRight') ? 1 : 0) - (down('ArrowLeft') ? 1 : 0); sy = (down('ArrowDown') ? 1 : 0) - (down('ArrowUp') ? 1 : 0);
    if (sx && sy) { sx *= Math.SQRT1_2; sy *= Math.SQRT1_2; }
  }
  if (Math.abs(sx) < 1e-3) sx = 0; if (Math.abs(sy) < 1e-3) sy = 0;
  const wpc = WEAPONS[P.weapon];
  P.beamT = Math.max(0, (P.beamT || 0) - dt); if (P.beamT <= 0) P.heat = Math.max(0, (P.heat || 0) - dt * 2);
  P.bibiteCd = Math.max(0, (P.bibiteCd || 0) - dt);
  if (P.echoQ && P.echoQ.length) { // le Clip du chat : les tirs rejoués
    for (const q of P.echoQ) q.t -= dt;
    while (P.echoQ.length && P.echoQ[0].t <= 0) { const q = P.echoQ.shift(); if (q.akimbo) { if (P.weapon === q.wk) bullets.push(makeShot(cx(P) + q.ox, P.y + q.oy, q.dx, q.dy, q.dmg, 0, q.wk)); continue; } const b = makeShot(q.x, q.y, q.dx, q.dy, q.dmg, 0, q.wk); b.echo = true; bullets.push(b); burst(q.x, q.y, '#9146ff', 4, 80, 2); if (Math.random() < 0.03) floatText(q.x, q.y - 16, pick(['CLIPPÉ', 'replay', 'POGGERS']), '#9146ff', 11); }
    P.echoQ.sort((a, b) => a.t - b.t);
  }
  if ((hit('KeyG') || bibiteReq) && P.bibites > 0 && P.bibiteCd <= 0) throwBibite();
  bibiteReq = false;
  if (wpc.charge && !P.unarmed) { // La Patience : on charge en maintenant, on tire en relâchant
    const full = wpc.charge * RAR(P.rarity).delay * rateK() / lvRate() * (hasPerk('survolte') ? PK.survolte : 1);
    if ((sx || sy) && P.fireCd <= 0 && P.silence <= 0) {
      const was = P.charge || 0; P.charge = Math.min(full, was + dt); P.chargeMax = full; P.chargeDir = { x: sx, y: sy }; if (Math.abs(sx) > 0.2) P.facing = Math.sign(sx);
      if (was < full && P.charge >= full) { floatText(cx(P), P.y - 46, 'Nindô n°6 : prêt', '#ffd93d', 13); burst(cx(P), cy(P), '#ffd93d', 10, 160, 3); }
    } else if (P.charge > 0) firePatience();
  } else if ((sx || sy) && P.fireCd <= 0 && P.silence <= 0 && !P.unarmed) {
    const wp = WEAPONS[P.weapon];
    P.fireDelay = wp.delay * RAR(P.rarity).delay * rateK() / lvRate() * (hasPerk('survolte') ? PK.survolte : 1); P.fireCd = P.fireDelay;
    if (Math.abs(sx) > 0.2) P.facing = Math.sign(sx);
    P.shootDir = { x: sx, y: sy };
    const ms = P.master && P.msT >= MASTER_CD, nb = bullets.length; // Naru (boss 2) : Coup de maître
    if (ms) { P.msNow = true; P.msT = 0; }
    fireShots(cx(P) + sx * 10, P.y + 14, sx, sy);
    if (ms) { P.msNow = false; for (let i = nb; i < bullets.length; i++) { bullets[i].master = true; bullets[i].r = (bullets[i].r || 5) * 1.5; } floatText(cx(P), P.y - 40, 'COUP DE MAÎTRE', '#ffd93d', 16); burst(cx(P) + sx * 16, P.y + 14, '#ffd93d', 14, 220, 4); }
  }
}

function firePatience() {
  const wp = WEAPONS.patience, d = P.chargeDir || { x: P.facing, y: 0 }, f = clamp(P.charge / (P.chargeMax || 1), 0, 1);
  const b = makeShot(cx(P) + d.x * 10, P.y + 14, d.x, d.y, playerDmg() * (0.6 + 4.4 * f * f) * RAR(P.rarity).dmg, 0, 'patience');
  b.r = 5 + 11 * f; b.charge = f; b.life = 1.3; if (f >= 1) b.pierce = true;
  bullets.push(b); P.charge = 0; P.fireCd = wp.delay * RAR(P.rarity).delay * P.rate; shake = 2 + 6 * f;
  if (f >= 1 && Math.random() < 0.4) chat(pick(['il a attendu, respect', 'PATIENCE', 'Nindô n°6 respecté']));
}
const rateK = () => P.rate * (P.tryhardFloor === floorIdx ? 2 / 3 : 1) * (P.soreFloor === floorIdx ? 1.25 : 1) / (P.zatoCash && P.talent >= 2 ? 1 + Math.min(P.coins, 100) / 400 : 1); // Zato (power-up 2) : la richesse accélère // cadence (plus petit = plus rapide) ; Naroue « mode tryhard » : ×1,5 pour l'étage
function naruDmg() { return P.dmg * zatoDmgK() * (P.revolte && P.hp <= 2 ? 1.5 : 1) * (P.roomBuff || 1); } // Naru seul (Bibiffle, piétinement, potichats…)
function playerDmg() { return naruDmg() * wpPower() * (P.weapon === 'batte' ? 1 + 0.1 * (P.stars || 0) : 1) * (1 + ZONE_K * (P.zoneLv || 0)) * (P.msNow ? 3 : 1); } // Naru : Dans la zone, Coup de maître // wpPower : niveau, étalonnage et passifs de l'arme
function makeShot(x, y, dx, dy, dmg, spread, wkey) {
  const wp = WEAPONS[wkey], a = Math.atan2(dy, dx) + spread + (wp.jitter ? rand(-wp.jitter, wp.jitter) : 0); // jitter : dispersion au hasard (Uzi)
  const flat = Math.abs(dy) < 0.2; // quasi horizontal : les armes en cloche gardent leur lancer en arc
  const b = { x, y, vx: Math.cos(a) * wp.speed + (Math.abs(dx) > 0.2 ? 0 : P.vx * 0.3), vy: Math.sin(a) * wp.speed, dmg, r: wp.size * RAR(P.rarity).size, rar: P.rarity, life: wp.boomerang ? 2 : 0.5 + wp.speed / 1400,
    rot: 0, hits: new Set(), wp: wkey, homing: !!wp.homing, pierce: !!wp.pierce || !!P.pierceAll, pierceN: zatoTier() >= 3 ? 1 : 0, boomerang: !!wp.boomerang, g: wp.gravity || 0, age: 0 };
  if (wp.crit && Math.random() < wp.crit) { b.dmg *= 2; b.crit = true; } // maîtrise : coup critique
  if (wp.wallBounce) b.wb = wp.wallBounce;
  if (wp.boomerang) { const T = P.aimPt && !spread ? P.aimPt : null; b.turn = T ? clamp(dist(x, y, T.x, T.y) / wp.speed, 0.15, 0.9) : 0.38; } // claquette : va jusqu'au point visé, puis revient
  if (wp.glitch && Math.random() < (wp.glitchP || 0.2)) { // Patch 1.0 : le tir se téléporte sur un troll
    const t = pick(room.enemies.filter(e => !e.dead && !e.intangible));
    if (t) { b.x = cx(t) - Math.cos(a) * 20; b.y = cy(t) - Math.sin(a) * 20; b.dmg *= 2; b.r += 2; burst(b.x, b.y, '#fcee0a', 6, 120, 2); if (Math.random() < 0.2) floatText(b.x, b.y - 16, pick(['BUG', 'T-POSE', 'feature']), '#fcee0a', 11); }
  }
  if (wp.drone) { // Drone B-12 : le tir part du drone et vise le même point que Naru (le curseur, sinon 300 px devant)
    const T = P.aimPt && !spread ? P.aimPt : { x: x + Math.cos(a) * 300, y: y + Math.sin(a) * 300 };
    b.x = cx(P) - P.facing * 18; b.y = P.y - 26; const da = Math.atan2(T.y - b.y, T.x - b.x) + spread; b.vx = Math.cos(da) * wp.speed; b.vy = Math.sin(da) * wp.speed;
  }
  if (wp.mark) { const m = room.enemies.find(e => e.markT > 0 && !e.dead); if (m) { b.homing = true; b.target = m; } } // !honteux : vers le troll marqué
  if (wp.bounce || wp.aimArc) { // fleur de feu, marteau, thé : lancer en cloche qui passe par le point visé (le curseur, sinon 200 px dans la direction du tir)
    if (wp.bounce) b.bounce = true; else b.aimArc = true; b.life = 2.2;
    const g = b.g, T = P.aimPt && !spread ? P.aimPt : { x: x + Math.cos(a) * 200, y: y + Math.sin(a) * 200 };
    const X = T.x - x, up = y - T.y, ax = Math.abs(X), v = clamp(Math.sqrt(Math.max(0, g * (up + Math.hypot(X, up)))) * 1.05, 650, 1000); // juste assez de vitesse pour atteindre le point (même haut ou loin)
    if (ax < 8) { b.vx = 0; b.vy = up > 0 ? -v : v; }
    else { const disc = v ** 4 - g * (g * ax * ax + 2 * up * v * v), th = disc >= 0 ? Math.atan((v * v - Math.sqrt(disc)) / (g * ax)) : Math.PI / 4; b.vx = Math.sign(X) * v * Math.cos(th); b.vy = -v * Math.sin(th); }
  }
  else if (b.g && flat) { b.vy = -330; b.vx *= 0.75; }
  if (wp.chain) b.chain = true;
  if (wp.deploy) { b.deploy = true; b.life = 2.5; b.pierce = false; b.vx *= rand(0.6, 1.35); } // lancers plus ou moins longs : les figurines s'étalent
  if (wp.sticky) { b.sticky = true; b.life = 3; b.pierce = false; }
  if (wp.noise) { const mine = bullets.filter(q => q.wp === wkey && q.life > 0); if (mine.length >= (wp.noiseMax || 2)) { const o = mine[0]; if (o.fuse === undefined) { o.fuse = 0; o.stuck = null; } else o.fuse = Math.min(o.fuse, 0); } } // le 3e bruiteur fait exploser le plus ancien
  if (wp.combo && wkey === P.weapon) { b.dmg *= 1 + Math.min(P.combo || 0, wp.combo) * (wp.comboStep || 0.12); b.combo = true; if ((P.combo || 0) >= wp.combo) { b.r += 2; b.perfect = true; } } // Pictos : le compteur de coups réussis
  if (wp.plank) { // 20/12/2026 : se plante pile au sol sous le point visé (le curseur, sinon 170 px devant), 420 px au plus
    b.plank = true; b.life = 2.5; b.pierce = false; b.g = 900;
    const side = Math.abs(dx) > 0.2 ? Math.sign(dx) : P.facing, A = P.aimPt && !spread ? P.aimPt : { x: x + side * 170, y };
    const tx = x + clamp(A.x - x, -420, 420), gy = groundBelow(tx, Math.max(A.y, y) - 10) ?? groundBelow(tx, 0) ?? y + 40;
    const ty = gy - b.r, T = clamp(Math.hypot(tx - x, ty - y) / 650, 0.35, 0.75); b.vx = (tx - x) / T; b.vy = (ty - y - 0.5 * b.g * T * T) / T; // ty : le bas de la planche touche le sol pile en tx
  }
  if (wp.pin) { const mine = bullets.filter(q => q.wp === wkey && q.life > 0); if (mine.length >= (wp.pinMax || 2)) { const o = mine[0]; if (o.fuse === undefined) { o.fuse = 0; o.stuck = null; } else o.fuse = Math.min(o.fuse, 0); } } // le 3e pin fait valider le plus ancien
  if (wp.ricochet) { b.ric = true; b.pierce = true; b.life = 4; b.vx = Math.cos(a) * wp.speed; if (flat) b.vy = -300; } // vrai ballon : pesanteur + rebonds sans perte
  if (wp.puddle) { b.puddle = true; b.life = wp.scald ? 0.9 : 2; b.pierce = false; } // thé : ~500 px en ligne droite
  if (wp.vortex) { b.vortex = true; b.life = 2.2; b.pierce = true; b.goal = P.aimPt && !spread ? clamp(dist(x, y, P.aimPt.x, P.aimPt.y), 40, 330) : 330; b.run = 0; } // 20/12/2026 : s'arrête au curseur ou sur le premier troll
  if (wp.missile) { b.missile = true; b.life = 2.6; b.pierce = false; b.homing = false; P.vx -= Math.cos(a) * 160; if (Math.random() < 0.3) floatText(x, y - 18, pick(['MIAOU', 'MIAOUUU', 'NYAAA']), '#ff9f43', 12); } // recul : c'est un bazooka
  if (wp.late) { b.late = 'go'; b.life = 4; b.pierce = false; b.dir = a; } // quart d'heure béarnais : file un peu, puis attend en l'air
  if (wp.roll) { b.roll = true; b.g = 1400; b.life = 3.2; b.pierce = true; b.dir = Math.sign(Math.cos(a)) || P.facing; b.vx = b.dir * wp.speed; b.vy = dy < -0.2 ? Math.sin(a) * 640 : 0; }
  if (wp.split) { b.split = wp.split; b.pierce = false; if (Math.random() < 0.25) floatText(x, y - 18, pick(['CHOCOLATINE !', 'PAIN AU CHOCOLAT !']), '#d4a056', 12); }
  if (wp.trap) { b.trap = true; b.life = 2.5; b.pierce = false; b.vx = Math.cos(a) * wp.speed; b.vy = dy > 0.5 ? 200 : -(360 + 420 * Math.max(0, -Math.sin(a))); } // lancer en cloche : plus on vise haut, plus elle va loin
  if (wp.grow) { b.grow = true; b.life = 1.6; b.pierce = true; b.dmg0 = dmg; }
  if (wp.bubble) { b.bubble = true; b.pierce = false; b.life = 1.4; }
  if (wp.rich) b.rich = true;
  if (wp.melee) { b.melee = true; b.pierce = true; b.life = wp.range / wp.speed; b.vx = Math.cos(a) * wp.speed; if (wp.near) { b.x0 = x; b.y0 = y; } } // katana : onde tranchante qui traverse le groupe
  if (b.g && dy > 0 && !b.bounce && !b.aimArc && !b.plank) b.vy *= 0.5;
  if (wkey === P.weapon && P.wpPerks && P.wpPerks.length && projPerkOk(wp)) { // passifs « projectile » de l'arme
    if (hasPerk('perforant')) b.pierce = true;
    if (hasPerk('chercheur')) b.homing = true;
    if (hasPerk('geant')) b.r *= PK.geantR;
  }
  return b;
}
// La Ring Light : rayon continu sur toute la ligne, qui chauffe tant qu'on maintient
function fireBeam(dx, dy, base) {
  const ring = P.weapon === 'ringlight'; // le Multi-outil ne chauffe pas : dégâts constants
  P.beamT = 0.15; P.heat = ring ? Math.min(2, (P.heat || 0) + P.fireDelay) : 0;
  const x0 = dx ? cx(P) + dx * 12 : cx(P), y0 = dy ? cy(P) + dy * 12 : P.y + 14, range = WEAPONS[P.weapon].range || 300;
  let len = 0; while (len < range && !solid(Math.floor((x0 + dx * len) / TILE), Math.floor((y0 + dy * len) / TILE))) len += 8;
  const x1 = x0 + dx * len, y1 = y0 + dy * len, dmg = base * (1 + P.heat * 0.35);
  P.beam = { x0, y0, x1, y1, w: 6 + P.heat * 4, col: ring ? null : WEAPONS[P.weapon].col };
  for (const e of room.enemies) { // distance du troll au rayon (marche aussi en diagonale)
    if (e.dead) continue;
    const t = clamp(((cx(e) - x0) * dx + (cy(e) - y0) * dy), 0, len), d = dist(cx(e), cy(e), x0 + dx * t, y0 + dy * t);
    if (d < Math.max(e.w, e.h) / 2 + 9) { hurtEnemy(e, dmg, 0, true, Math.random() < 0.7); wpHit(e, dmg, WEAPONS[P.weapon], cx(e), cy(e)); }
  }
}
// La Mini-Naroue : chaque tir emprunte une arme au hasard dans tout l'arsenal (… ou 200 pompes)
// Écartées : ce qui ne marche pas en un tir isolé (rayon continu, charge, orbite, cône), le shuriken et elle-même.
// Les dégâts sont ramenés à sa cadence : une arme lente ne tire pas plus vite qu'elle-même, une arme rapide ne perd rien.
const miniPool = () => Object.keys(WEAPONS).filter(k => { const w = WEAPONS[k]; return k !== 'shuriken' && k !== 'miniNaroue' && !w.beam && !w.orbit && !w.charge && !w.cone
  && !w.deploy && !w.sticky && !w.plank && !w.trap && !w.noise && !w.pin && !w.late && !w.roll && !w.ricochet && !w.melee && !w.mark && !w.whip; }); // déc. 2026 : seulement des armes qui partent là où on vise
function miniNaroueShot(x, y, dx, dy, d) {
  if (WEAPONS.miniNaroue.jackpot && !miniNaroueShot.jp && Math.random() < WEAPONS.miniNaroue.jackpot) { // maîtrise Jackpot : trois armes d'un coup
    miniNaroueShot.jp = true; for (let k = 0; k < 3; k++) miniNaroueShot(x, y, dx, dy, d); miniNaroueShot.jp = false;
    floatText(cx(P), P.y - 40, 'JACKPOT !', '#ffd93d', 16); return;
  }
  if (!miniNaroueShot.jp && Math.random() < 0.03) { floatText(cx(P), P.y - 40, '(+ 200 pompes)', '#636e72', 11); if (Math.random() < 0.4) chat(pick(['la Naroue a parlé KEKW', 'ALLEZ LES POMPES']), 'Lolaptite'); } // plus de tir à vide : juste la blague
  const k = pick(miniPool()), wp = WEAPONS[k], dmg = d * wp.dmg * (WEAPONS.miniNaroue.delay / wp.delay), n = wp.count || 1;
  for (let i = 0; i < n; i++) {
    const b = makeShot(x, y, dx, dy, dmg, n === 1 ? 0 : (i - (n - 1) / 2) * (wp.spread || 0.16), k);
    if (wp.pay) { b.paid = true; b.pierce = true; } // le terminal de Zato, offert par la roue
    bullets.push(b);
  }
  floatText(cx(P), P.y - 22, wp.icon + ' ' + wp.name, wp.col, 11);
}
// Explosion de zone (téléphone, GTA 6)
function trapBoom(t) { // la manette explose en colonne : elle touche aussi ce qui vole au-dessus
  for (const e of room.enemies) if (!e.dead && Math.abs(cx(e) - t.x) < 48 + e.w / 2 && cy(e) < t.y + 20 && cy(e) > t.y - 290) { hurtEnemy(e, t.dmg, Math.sign(cx(e) - t.x) * 200, true); if (WEAPONS.manette.rumble && !e.dead && !e.boss) e.frozen = Math.max(e.frozen || 0, 1); }
  rings.push({ x: t.x, y: t.y - 10, r: 10, max: 60, col: '#a29bfe', life: 0.35 });
  for (let k = 0; k < 24; k++) particles.push({ x: t.x + rand(-20, 20), y: t.y - rand(0, 30), vx: rand(-40, 40), vy: -rand(400, 900), life: 0.5, max: 0.5, col: pick(['#a29bfe', '#74b9ff', '#fff']), size: 5 });
  floatText(t.x, t.y - 50, pick(['DÉCONNECTÉ', 'MANETTE 2 : DÉCONNECTÉE', 'RAGE QUIT']), '#a29bfe', 15); shake = Math.max(shake, 7);
}
function timeBubble(x, y, dmg = 0) { bubbles.push({ x, y, r: 110 * (WEAPONS.sablier.bubbleR || 1), life: 3, max: 3, dmg: dmg * (WEAPONS.sablier.catchUp || 1.2) }); floatText(x, y - 30, pick(['ralenti…', '22 minutes…', 'slow-mo']), '#7fd8ff', 13); }
function catBoom(b) { // MIAOUBOUM
  if (b.boomed) return; b.boomed = true; b.life = 0;
  explode(b.x, b.y, WEAPONS.bazookat.blast, b.dmg * 1.3, '#ff9f43');
  if (WEAPONS.bazookat.burnHit) for (const e of room.enemies) if (!e.dead && dist(cx(e), cy(e), b.x, b.y) < WEAPONS.bazookat.blast + 20) wpHit(e, b.dmg, { burnHit: WEAPONS.bazookat.burnHit }, b.x, b.y);
  floatText(b.x, b.y - 24, pick(['MIAOUBOUM', 'KABOUMIAOU', 'MRRRAOUM']), '#ff9f43', 17);
  for (let k = 0; k < 6; k++) particles.push({ x: b.x, y: b.y, vx: rand(-200, 200), vy: rand(-320, -80), life: 0.8, max: 0.8, col: pick(['#f7a541', '#b08968', '#dfe6e9']), size: 5 }); // des poils partout
}
function pinBoom(b) { // Pin à 5 000 points : plus le troll est près du pin, plus ça fait mal (×pinTop au centre, ×0,5 au bord)
  const wp = WEAPONS.geopin, r = wp.blast, top = wp.pinTop || 2; let best = -1;
  for (const e of room.enemies) {
    if (e.dead) continue;
    const d = e === b.stuck ? 0 : Math.max(0, dist(cx(e), cy(e), b.x, b.y) - Math.max(e.w, e.h) / 2);
    if (d >= r) continue;
    const k = top - (top - 0.5) * d / r; best = Math.max(best, k);
    hurtEnemy(e, b.dmg * k, Math.sign(cx(e) - b.x) * 220, true);
  }
  rings.push({ x: b.x, y: b.y, r: 10, max: r, col: '#ff4757', life: 0.35 }); burst(b.x, b.y, '#ff4757', 18, 260, 4); shake = Math.max(shake, 6);
  if (best >= top - 0.15) { floatText(b.x, b.y - 26, '5 000 POINTS !', '#ffd93d', 16); if (Math.random() < 0.25) chat(pick(['5K !!', 'le pin parfait', 'GeoNaru diff'])); }
  else if (best > 0) floatText(b.x, b.y - 24, `${Math.round(5000 * (best - 0.5) / (top - 0.5))} points`, '#ff9f43', 13);
  else if (Math.random() < 0.5) floatText(b.x, b.y - 24, pick(['4 999 km', '0 point', 'au milieu de l\'océan']), '#b2bec3', 12);
}
// --- armes des niveaux de base (10/12/2026) ---
function noiseBoom(b) { // le Bruiteur explose là où les trolls sont venus voir
  const wp = WEAPONS.bruiteur; if (decoy && decoy.noise) decoy = null;
  explode(b.x, b.y, wp.blast, b.dmg, '#ffb142');
  if (wp.burnHit) for (const e of room.enemies) if (!e.dead && dist(cx(e), cy(e), b.x, b.y) < wp.blast + 20) wpHit(e, b.dmg, { burnHit: wp.burnHit }, b.x, b.y);
  floatText(b.x, b.y - 24, pick(['BIP… BOUM', 'COURS FOREST', 'surprise !']), '#ffb142', 15);
}
function plantPlank(x, y, dmg, skip = null) { // la Barricade : y = le haut du sol
  const wp = WEAPONS.barricade; if (y === null || y === undefined) return;
  let nailed = 0, host = skip && !skip.dead && !skip.intangible ? skip : null; // 20/12/2026 : elle s'abat sur les trolls au pied de la barricade (sauf celui qu'elle vient de toucher en vol)
  for (const e of room.enemies) {
    if (e === skip || e.dead || e.intangible || EDEF[e.type].nest || EDEF[e.type].target) continue;
    if (Math.abs(cx(e) - x) < 34 + e.w / 2 && e.y < y && e.y + e.h > y - 70) { hurtEnemy(e, dmg * (wp.slam || 1.4), 0, true, true); if (!e.boss && !e.dead) e.frozen = Math.max(e.frozen || 0, 0.4); nailed++; if (!e.dead && (!host || Math.abs(cx(e) - x) < Math.abs(cx(host) - x))) host = e; }
  }
  if (nailed) { floatText(x, y - 56, nailed > 1 ? 'CLOUÉS !' : 'CLOUÉ !', '#a0784a', 13); shake = Math.max(shake, 3); }
  while (planks.length >= (wp.plankMax || 2)) planks.shift();
  planks.push({ x, y, w: 14, h: 44, life: wp.plankLife || 8, max: wp.plankLife || 8, dmg: dmg * (wp.spike || 0.8), host }); // host : plantée DANS ce troll, elle le suit et le pique en continu
  burst(x, y - 10, '#a0784a', 10, 160, 3);
  if (Math.random() < 0.1) chat(pick(['on tient la nuit', 'barricade !', 'jour 7, on est prêts', 'la base est solide (non)']));
}
function levelWpHit(e, b) { // effets à l'impact des armes de niveau
  const wp = WEAPONS[b.wp]; if (!wp || EDEF[e.type].target) return;
  if (b.master && !e.dead && !b.masterUsed) { b.masterUsed = true; // Coup de maître : l'effet de l'arme part tout de suite
    if (wp.mood) e.mood = (heavyFoe(e) ? wp.bossMood || 3 : wp.mood || 3) - 1;
    if (wp.torpor) e.torpor = (wp.torpor || 4) * (e.boss ? 3 : e.elite ? 2 : 1) - 1; }
  if (b.combo && !b.hitAny) comboHit();
  if (wp.plank) plantPlank(b.x, groundBelow(b.x, e.y), b.dmg, e);
  if (wp.fling && !e.dead) flingEnemy(e, b);
  if (wp.mood && !e.dead) moodHit(e, b.dmg);
  if (wp.torpor && !e.dead) torporHit(e);
}
function comboHit() {
  const wp = WEAPONS.pictos, was = P.combo || 0; P.combo = Math.min(wp.combo, was + 1);
  if (P.combo === wp.combo && was < wp.combo) { floatText(cx(P), P.y - 34, 'COUP PARFAIT !', '#e8d5a8', 15); if (Math.random() < 0.4) chat(pick(['PARFAIT', 'il a esquivé le Gommage', 'aim de peintre'])); }
}
function comboMiss() {
  const wp = WEAPONS.pictos, was = P.combo || 0; if (!was) return;
  P.combo = wp.keepHalf ? Math.floor(was / 2) : 0;
  if (was >= 4) floatText(cx(P), P.y - 30, pick(['raté…', 'Gommé.', 'combo perdu']), '#b2bec3', 12);
}
const heavyFoe = e => e.boss || e.elite || e.link || EDEF[e.type].nest || EDEF[e.type].target || e.type === 'leviathan';
function flingEnemy(e, b) { // Canon de propulsion : le troll part comme un projectile
  const wp = WEAPONS.propulsion; if (heavyFoe(e) || e.flung) return;
  const a = Math.atan2(b.vy, b.vx), sp = wp.fling || 560;
  e.flung = { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0.55, dmg: b.dmg * (wp.flingK || 1), hits: new Set() };
  if (!EDEF[e.type].fly) e.vy = Math.min(e.vy || 0, -160);
  if (Math.random() < 0.25) floatText(cx(e), e.y - 18, pick(['WHOOSH', 'propulsé', 'bye']), '#48dbfb', 12);
}
function flungTick(e, dt, F) {
  const f = e.flung; f.t -= dt; e.anim += dt; e.flash -= dt;
  let wall = false;
  if (EDEF[e.type].fly) { const ox = e.x, oy = e.y; e.x += f.vx * dt; e.y = clamp(e.y + f.vy * dt, 32, H - 60); if (inWall(e)) { e.x = ox; e.y = oy; wall = true; } }
  else { e.vx = f.vx; moveBody(e, dt, F.grav); wall = e.hitWall; }
  if (Math.random() < 0.5) particles.push({ x: cx(e), y: cy(e), vx: rand(-30, 30), vy: rand(-30, 30), life: 0.3, max: 0.3, col: '#48dbfb', size: 3 });
  for (const o of room.enemies) if (o !== e && !o.dead && !o.intangible && !f.hits.has(o) && overlap(e, o)) {
    f.hits.add(o); hurtEnemy(o, f.dmg, Math.sign(f.vx) * 200, true); hurtEnemy(e, f.dmg * 0.5, 0, true, true); burst(cx(o), cy(o), '#48dbfb', 8, 160, 3);
    if (e.dead) return;
  }
  if (wall && f.t < 0.5) { hurtEnemy(e, f.dmg, 0, true); burst(cx(e), cy(e), '#48dbfb', 10, 180, 3); shake = Math.max(shake, 3); f.t = 0; }
  if (f.t <= 0) { e.flung = null; e.vx = 0; }
}
function moodHit(e, dmg, n = 1) { // Plumbob : l'humeur baisse à chaque coup ; au bout, la crise
  const wp = WEAPONS.plumbob; if (e.angryT > 0) return;
  e.mood = (e.mood || 0) + n; if (e.mood < (heavyFoe(e) ? wp.bossMood || 3 : wp.mood || 3)) return;
  e.mood = 0;
  if (heavyFoe(e)) { hurtEnemy(e, dmg, 0, true, true); floatText(cx(e), e.y - 22, 'CRISE ! ×2', '#ff4757', 13); return; }
  e.angryT = wp.angryT || 3; e.moodDmg = dmg; e.rageDmg = dmg * (wp.rageK || 1.2); e.rageCd = 0.2;
  floatText(cx(e), e.y - 22, pick(['EN COLÈRE', 'CRISE DE NERFS', 'Sul sul… GRRR']), '#ff4757', 13);
  if (Math.random() < 0.2) chat(pick(['il a pas aimé', 'drama chez les Zims', 'le troll a besoin d\'un câlin', 'besoin : social à 0']));
}
function angryTick(e, dt, F) { // en crise : il fonce sur le troll le plus proche et tape ; Naru ne l'intéresse plus
  e.angryT -= dt; e.anim += dt; e.flash -= dt;
  let tgt = null, bd = 420;
  for (const o of room.enemies) { if (o === e || o.dead || o.intangible || EDEF[o.type].target) continue; const d = dist(cx(o), cy(o), cx(e), cy(e)); if (d < bd) { bd = d; tgt = o; } }
  const fly = EDEF[e.type].fly;
  if (tgt && bd > 20) { const a = Math.atan2(cy(tgt) - cy(e), cx(tgt) - cx(e)); e.dir = Math.sign(Math.cos(a)) || 1; if (fly) pushEnemy(e, Math.cos(a) * 170 * dt, Math.sin(a) * 170 * dt); else { e.vx = e.dir * 160; moveBody(e, dt, F.grav); if (e.hitWall && e.onGround) e.vy = -420; } }
  else if (!fly) { e.vx = 0; moveBody(e, dt, F.grav); }
  e.rageCd -= dt;
  if (e.rageCd <= 0) for (const o of room.enemies) if (o !== e && !o.dead && !o.intangible && dist(cx(o), cy(o), cx(e), cy(e)) < 30 + (o.w + e.w) / 2) {
    e.rageCd = 0.45; hurtEnemy(o, e.rageDmg, Math.sign(cx(o) - cx(e)) * 160, true); burst((cx(o) + cx(e)) / 2, cy(o), '#ff4757', 6, 140, 3);
    if (!o.dead && !heavyFoe(o)) moodHit(o, e.moodDmg || e.rageDmg, WEAPONS.plumbob.contagion || 1); // le drama est contagieux
    if (Math.random() < 0.3) floatText(cx(o), o.y - 14, pick(['PAF', 'BAM', 'dispute']), '#ff4757', 12);
  }
  if (e.angryT <= 0) { e.angryT = 0; e.mood = 0; }
}
function torporHit(e) { // Arbalète tranquillisante
  const wp = WEAPONS.tranq; if (e.sleepT > 0) return;
  const need = (wp.torpor || 4) * (e.boss ? 3 : e.elite ? 2 : 1);
  e.torpor = (e.torpor || 0) + 1; if (e.torpor < need) return;
  e.torpor = 0; e.sleepT = wp.sleepT || 3;
  floatText(cx(e), e.y - 22, e.boss ? 'SONNÉ' : pick(['ZZZ…', 'endormi', 'tranquillisé']), '#a29bfe', 13);
  if (e.boss && Math.random() < 0.5) chat('C\'EST NUUUUL', pick(USERS));
}
function explode(x, y, r, dmg, col) {
  for (const e of room.enemies) if (!e.dead && dist(cx(e), cy(e), x, y) < r + Math.max(e.w, e.h) / 2) hurtEnemy(e, dmg, Math.sign(cx(e) - x) * 300, true);
  if (room.wall) for (let ty = 9; ty <= ROWS - 2; ty++) if (dist((room.wall.tx + 0.5) * TILE, (ty + 0.5) * TILE, x, y) < r + TILE / 2) hitWall(room.wall.tx, ty, dmg);
  rings.push({ x, y, r: 10, max: r, col, life: 0.35 });
  burst(x, y, col, 26, 320, 5); shake = Math.max(shake, 9);
}
// Tirer un ennemi vers un point (aspiration de GTA 6, recul du cri) sans le faire entrer dans un mur
function pushEnemy(e, dx, dy) { // renvoie false si un mur l'arrête
  if (e.boss || EDEF[e.type].nest) return true;
  const d = EDEF[e.type];
  if (d.fly) { e.x += dx; e.y = clamp(e.y + dy, 32, H - 60); if (e.hx !== undefined) { e.hx += dx; e.hy = clamp(e.hy + dy, 32, H - 60); } return true; }
  const nx = e.x + dx, from = Math.floor((dx > 0 ? e.x + e.w : e.x) / TILE), to = Math.floor((dx > 0 ? nx + e.w : nx) / TILE);
  for (let tx = from; dx > 0 ? tx <= to : tx >= to; tx += dx > 0 ? 1 : -1) // toutes les cases traversées : on ne passe plus à travers un mur fin
    for (let ty = Math.floor(e.y / TILE); ty <= Math.floor((e.y + e.h - 1) / TILE); ty++) if (solid(tx, ty)) return false;
  e.x = nx; return true;
}
// Sol sous un point (pour poser une flaque)
function groundBelow(x, y) {
  const tx = Math.floor(x / TILE);
  for (let ty = Math.max(0, Math.floor(y / TILE)); ty < ROWS; ty++) { const t = tileAt(tx, ty); if (t === 1 || t === 2) return ty * TILE; }
  return null;
}
function makePuddle(x, y, dmg, kind = 'the') { // le thé du sip, ou les flaques de tchernobyl_7 (radioactive / glacée)
  const gy = groundBelow(x, y - 4); if (gy === null) return;
  puddles.push({ x, y: gy, w: kind === 'the' ? 96 * (WEAPONS.sip.puddleW || 1) : 80 * chaosK(), life: 3, tick: 0, dmg, kind });
  while (puddles.length > 6) puddles.shift();
  burst(x, gy - 4, kind === 'nuke' ? '#c4e538' : kind === 'ice' ? '#a8e6ff' : kind === 'paint' ? '#ff9ff3' : '#8bc34a', 10, 140, 3);
}
function plantFlower(x, y, dmg) { // Pinceau de Tiny Glade : une fleur au sol, qui brûle les trolls qui marchent dessus
  const gy = groundBelow(x, y); if (gy === null || gy - y > 260) return; // trop haut au-dessus du sol : rien ne pousse
  flowers.push({ x, y: gy, life: WEAPONS.pinceau.flowerLife || 2.2, max: WEAPONS.pinceau.flowerLife || 2.2, dmg, col: pick(['#ff6b6b', '#ffd93d', '#c77dff', '#ff9ff3', '#4d96ff']) });
  while (flowers.length > 40) flowers.shift();
}
const orbitPos = i => { const n = WEAPONS.croquettes.orbit, a = time * 3 + i * Math.PI * 2 / n; return { x: cx(P) + Math.cos(a) * 42, y: cy(P) - 4 + Math.sin(a) * 34 }; };
// effets d'armes qui vivent dans la salle
function updateWeaponFx(dt) {
  const rm = RAR(P.rarity).dmg;
  // croquettes en orbite
  if (P.weapon === 'croquettes') {
    const n = WEAPONS.croquettes.orbit;
    if (!P.orbit || P.orbit.length !== n) P.orbit = Array.from({ length: n }, () => ({ regen: 0 }));
    P.orbit.forEach((o, i) => {
      if (o.regen > 0) { o.regen -= dt; return; }
      const p = orbitPos(i);
      for (const e of room.enemies) if (!e.dead && (e.orbCd || 0) <= time && p.x > e.x - 7 && p.x < e.x + e.w + 7 && p.y > e.y - 7 && p.y < e.y + e.h + 7) {
        e.orbCd = time + 0.4; hurtEnemy(e, playerDmg() * WEAPONS.croquettes.orbitDmg * rm, 0, true);
      }
    });
  } else P.orbit = null;
  if (P.beamT <= 0) P.beam = null;
  // cri : cône qui grandit, repousse et efface les tirs ennemis
  for (const w of waves) {
    w.r += 700 * dt;
    const inCone = (x, y) => { const d = dist(x, y, w.x, w.y); let da = Math.atan2(y - w.y, x - w.x) - w.a; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; return Math.abs(da) < 0.62 && d < w.r; };
    for (const e of room.enemies) if (!e.dead && !w.hits.has(e) && inCone(cx(e), cy(e))) {
      w.hits.add(e); hurtEnemy(e, w.dmg, 0, true); wpHit(e, w.dmg, WEAPONS.cri, cx(e), cy(e));
      pushEnemy(e, Math.cos(w.a) * 70, Math.sin(w.a) * 50); if (!e.boss) e.vx = Math.cos(w.a) * 380;
    }
    if (w.erase) ebullets = ebullets.filter(b => !(b.wait > 0) && inCone(b.x, b.y) ? (burst(b.x, b.y, '#ff9ff3', 3, 80, 2), false) : true);
    if (w.r >= w.max) w.dead = true;
  }
  waves = waves.filter(w => !w.dead);
  // flaques de thé
  for (const p of puddles) {
    p.life -= dt; p.tick -= dt;
    if (p.tick <= 0) { p.tick = 0.3; for (const e of room.enemies) if (!e.dead && e.x < p.x + p.w / 2 && e.x + e.w > p.x - p.w / 2 && e.y + e.h > p.y - 34 && e.y < p.y) { if (p.kind === 'ice') { if (!e.boss) e.frozen = Math.max(e.frozen || 0, 0.6); } else { hurtEnemy(e, p.dmg, 0, true, Math.random() < 0.5); if (p.kind === 'nuke' && famLv('lola') >= 3) elemReact(e, 'feu', p.dmg); } } }
  }
  puddles = puddles.filter(p => p.life > 0);
  for (const f of flowers) { // fleurs du pinceau : un troll ne brûle qu'une fois par 0,35 s, même sur plusieurs fleurs
    f.life -= dt;
    for (const e of room.enemies) if (!e.dead && !e.intangible && (e.flowerCd || 0) <= time && e.x < f.x + 12 && e.x + e.w > f.x - 12 && e.y + e.h > f.y - 30 && e.y < f.y) {
      e.flowerCd = time + 0.35; hurtEnemy(e, f.dmg, 0, true, Math.random() < 0.4);
      if (WEAPONS.pinceau.slowHit) e.slow = Math.max(e.slow || 0, WEAPONS.pinceau.slowHit * 0.5);
    }
  }
  flowers = flowers.filter(f => f.life > 0);
  const fightOn = room.enemies.some(e => !e.dead && !EDEF[e.type].nest);
  if (cbOn('chaos+chat') && fightOn && (P.emoT = (P.emoT || 0) + dt) >= 20) { // Chaos + Chat : pluie d'emotes
    P.emoT = 0; const tg = room.enemies.filter(e => !e.dead && !e.intangible && cx(e) > camX - 20 && cx(e) < camX + W + 20).slice(0, 6);
    for (const e of tg) bullets.push({ x: cx(e) + rand(-30, 30), y: Math.max(20, e.y - 160), vx: 0, vy: 520, dmg: playerDmg() * RAR(P.rarity).dmg * 1.5, r: 9, life: 1.6, rot: 0, hits: new Set(), ally: true, meme: true, homing: true, target: e, txt: pick(['KEKW', 'POG', 'LUL', 'sip', 'BÈÈH', 'GG']) });
    if (tg.length) { floatText(cx(P), P.y - 60, `${comboIcons('chaos+chat')} PLUIE D'EMOTES`, '#7fd8ff', 14); for (let i = 0; i < 3; i++) chat(pick(['KEKW KEKW KEKW', 'POG POG', 'LUL', 'sip sip sip', 'GG GG GG'])); }
  }
  if (cbOn('chat+team') && fightOn && (P.modT = (P.modT || 0) + dt) >= 8) { // Équipe + Chat : les modos
    P.modT = 0; const al = allies.filter(a => a.mute);
    if (al.length) { const a = pick(al); let best = null, bd = 400; for (const e of room.enemies) if (!e.dead && !e.intangible && !EDEF[e.type].nest) { const d = dist(cx(e), cy(e), a.x, a.y); if (d < bd) { bd = d; best = e; } }
      if (best) { if (best.boss) best.ctlVulnT = Math.max(best.ctlVulnT || 0, time + 1.5); else best.frozen = Math.max(best.frozen || 0, 1.5); zaps.push({ x1: a.x, y1: a.y, x2: cx(best), y2: cy(best), life: 0.25 }); floatText(cx(best), best.y - 26, '🛡️ MODÉRÉ', '#7fd8ff', 13); if (Math.random() < 0.3) chat(pick(['/timeout troll 2', 'modéré.', 'calme-toi le troll']), a.name); } }
  }
  for (const t of trailPts) t.life -= dt; trailPts = trailPts.filter(t => t.life > 0); // Julien : la traînée brûle
  if (trailPts.length) for (const e of room.enemies) if (!e.dead && !e.intangible && (e.trailCd || 0) <= time && trailPts.some(t => t.x > e.x - 12 && t.x < e.x + e.w + 12 && t.y > e.y - 12 && t.y < e.y + e.h + 12)) { e.trailCd = time + 0.4; hurtEnemy(e, playerDmg() * RAR(P.rarity).dmg * 0.8, 0, true, true); burst(cx(e), cy(e), '#ff8c1a', 6, 140, 3); }
  for (const t of traps) { // manettes posées
    t.life -= dt; t.arm -= dt;
    if (t.arm <= 0 && room.enemies.some(e => !e.dead && Math.abs(cx(e) - t.x) < 36 + e.w / 2 && cy(e) < t.y + 10 && cy(e) > t.y - 270)) { trapBoom(t); t.life = 0; }
  }
  traps = traps.filter(t => t.life > 0);
  for (const p of planks) { // barricades cloutées : bloquent les marcheurs, piquent tout ce qui touche
    p.life -= dt;
    if (p.host) { // plantée dans un troll : elle le suit et le pique en continu ; à sa mort, elle tombe au sol et sert de barricade
      const h = p.host;
      if (h.dead || h.intangible || !room.enemies.includes(h)) { p.host = null; const gy = groundBelow(p.x, p.y - 20); if (gy === null) p.life = 0; else { p.y = gy; burst(p.x, gy - 10, '#a0784a', 6, 120, 2); } continue; }
      p.x = cx(h); p.y = h.y + h.h;
      if ((h.plankCd || 0) <= time) { h.plankCd = time + 0.4; hurtEnemy(h, p.dmg, 0, true, Math.random() < 0.6); burst(p.x, cy(h), '#a0784a', 4, 100, 2); }
      continue;
    }
    for (const e of room.enemies) {
      if (e.dead || e.intangible || EDEF[e.type].nest || EDEF[e.type].target) continue;
      if (!(e.x < p.x + p.w / 2 && e.x + e.w > p.x - p.w / 2 && e.y < p.y && e.y + e.h > p.y - p.h)) continue;
      if ((e.plankCd || 0) <= time) { e.plankCd = time + 0.4; hurtEnemy(e, p.dmg, 0, true, Math.random() < 0.6); burst(p.x, cy(e), '#a0784a', 4, 100, 2); }
      if (!e.boss && !EDEF[e.type].fly && !e.flung) { const side = cx(e) < p.x ? -1 : 1; pushEnemy(e, side < 0 ? p.x - p.w / 2 - e.w - e.x : p.x + p.w / 2 - e.x, 0); if (e.dir) e.dir = side; }
    }
  }
  planks = planks.filter(p => p.life > 0);
  for (const z of bubbles) {
    z.life -= dt; for (const e of room.enemies) if (!e.dead && dist(cx(e), cy(e), z.x, z.y) < z.r) { e.slow = Math.max(e.slow, 0.2); (z.seen = z.seen || new Set()).add(e); }
    if (z.life <= 0 && z.dmg) { // 20/12/2026 : le temps se rattrape — tous les trolls passés dans la bulle prennent le coup d'un seul coup
      let n = 0; for (const e of z.seen || []) if (!e.dead && !e.intangible && room.enemies.includes(e)) { hurtEnemy(e, z.dmg, 0, true, true); burst(cx(e), cy(e), '#7fd8ff', 8, 200, 3); n++; }
      rings.push({ x: z.x, y: z.y, r: z.r, max: z.r * 1.25, col: '#7fd8ff', life: 0.25 });
      if (n) { floatText(z.x, z.y - z.r * 0.5, '22 MINUTES PLUS TARD', '#7fd8ff', 15); shake = Math.max(shake, 4); }
    }
  }
  bubbles = bubbles.filter(z => z.life > 0);
  for (const r of rings) { r.life -= dt; r.r += (r.max - r.r) * Math.min(1, 14 * dt); }
  for (const l of lashes) l.life -= dt; lashes = lashes.filter(l => l.life > 0);
  rings = rings.filter(r => r.life > 0);
}

// Filet de sécurité : s'il ne reste qu'un ou deux trolls et que l'un d'eux n'a pas été touché depuis 18 s
// (perché, coincé, hors d'atteinte…), il redescend au sol à quelques cases de Naru.
function unstickEnemies() {
  if (!room.gh || !room.enemies.length || room.enemies.length > 2) return;
  for (const e of room.enemies) {
    if (e.boss || e.dead || EDEF[e.type].nest) continue;
    if (e.lastHurt === undefined) e.lastHurt = time;
    if (time - e.lastHurt < 18) continue;
    e.lastHurt = time;
    for (let k = 0; k < 12; k++) {
      const tx = clamp(Math.floor(cx(P) / TILE) + pick([-1, 1]) * randi(6, 10), 12, room.cols - 13), gy = (ROWS - room.gh[tx]) * TILE;
      const ox = e.x, oy = e.y;
      e.x = tx * TILE + (TILE - e.w) / 2; e.y = EDEF[e.type].fly ? gy - 4 * TILE : gy - e.h;
      if (inWall(e)) { e.x = ox; e.y = oy; continue; }
      e.hx = e.x; e.hy = e.y; e.vx = e.vy = 0;
      burst(cx(e), cy(e), '#dfe6e9', 14, 200, 4); floatText(cx(e), e.y - 16, pick(['*descend du perchoir*', 'tu me cherchais ?', 'me revoilà']), '#fff', 12);
      break;
    }
  }
}

// Câlin collectif électrique : l'ennemi touché « fait passer » le câlin à ses voisins
const WARD_T = { name: 'Ward', col: '#74b9ff', dmg: 0.6, cd: 0.55, spd: 620, r: 4, shot: 'disque', ward: true };
function dropWard(x, y) { // Ward de lane : une tourelle posée (2 au plus)
  const w = figs.filter(f => f.t.ward); if (w.length >= (WEAPONS.ward.wardMax || 2)) w[0].life = 0;
  figs.push({ x: x - 7, y: y - 20, w: 14, h: 20, vx: 0, vy: 0, life: 7, age: 0, cd: 0.3, t: WARD_T, rar: P.rarity });
  burst(x, y - 10, '#74b9ff', 8, 120, 3); if (Math.random() < 0.15) chat(pick(['ward posée, GG la vision', 'le jungler ne viendra pas', 'on a la vision']));
}
function emergencyMeeting(base) { // Bouton d'urgence : toute la salle prend un coup et reste figée 1 s
  showBanner('🚨 RÉUNION D\'URGENCE', 'Qui est sus ? On vote… tout le monde prend.', '#ff4757', 1.2, true, true); shake = 8;
  for (const e of room.enemies) if (!e.dead && cx(e) > camX - 40 && cx(e) < camX + W + 40) { hurtEnemy(e, base * 1.6, 0, true, true); if (!e.boss && !e.dead) e.frozen = Math.max(e.frozen || 0, 1); }
  if (WEAPONS.urgence.eject) { const v = room.enemies.filter(e => !e.dead && !e.boss && !e.elite && !EDEF[e.type].nest).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]; if (v) { floatText(cx(v), v.y - 26, 'ÉJECTÉ', '#ff4757', 16); hurtEnemy(v, v.hp + 1, 0, true, true); } }
  if (Math.random() < 0.4) chat(pick(['C\'EST ROUGE, ROUGE EST SUS', 'skip vote', 'je vote Naru', 'emergency meeting KEKW']));
}
function palImpact(b, e, wasAlive) { // Pal-sphère : éclaboussure, et capture si le troll est assez affaibli
  for (const o of room.enemies) if (o !== e && !o.dead && dist(cx(o), cy(o), b.x, b.y) < 60) hurtEnemy(o, b.dmg * 0.5, 0, true, true);
  burst(b.x, b.y, '#74b9ff', 12, 180, 3);
  // la capture se juge APRÈS le coup : un troll que la sphère achève est capturé aussi (avant le 16/12/2026, le coup fatal ne capturait jamais)
  if (!wasAlive || e.boss || e.elite || EDEF[e.type].nest || (!e.dead && e.hp > e.maxHp * (WEAPONS.palsphere.captureAt || 0.3)) || allies.filter(a => a.pal).length >= (WEAPONS.palsphere.palMax || 1)) return;
  if (!e.dead) hurtEnemy(e, e.hp + 1, 0, true, true);
  const look = Object.assign({}, e, { hp: e.maxHp, flash: 0, say: null, sayLife: 0, intangible: false, ctlVulnT: 0, buffT: 0, hidden: false, raged: false }); // son apparence, pour le dessiner en mini (20/12/2026 : il avait une tête de potichat)
  allies.push({ name: 'Pal ' + (EDEF[e.type].name || e.type), col: '#74b9ff', x: cx(e), y: cy(e), cd: 1, pal: true, look });
  floatText(cx(e), e.y - 20, 'CAPTURÉ !', '#74b9ff', 15); chat(pick(['il bosse pour nous maintenant', 'le DRH va pas aimer', 'contrat signé', 'capture réussie']));
}
function dropPals(k) { // le Pal repart quand on lâche la Pal-sphère (20/12/2026 : avant, il restait toute la partie)
  if (k === 'palsphere' || k === 'miniNaroue') return; // la Mini-Naroue peut aussi lancer des Pal-sphères
  for (const a of allies) if (a.pal) { floatText(a.x, a.y - 14, 'retour à la Palbox', '#74b9ff', 11); burst(a.x, a.y, '#74b9ff', 10, 140, 3); }
  allies = allies.filter(a => !a.pal);
}
function scaldHit(b, e) { // le Thé : le troll touché brûle 2 s, ses voisins sont éclaboussés (et brûlent aussi)
  const wp = WEAPONS.sip, burn = o => { if (o.dead) return; const dps = b.dmg * (wp.scald || 0.8) / 2; if (!(o.burnT > 0) || dps > o.burnDps) o.burnDps = dps; o.burnT = 2; };
  burn(e); const R = (wp.splash || 60) * (wp.splashK || 1);
  for (const o of room.enemies) if (o !== e && !o.dead && !o.intangible && dist(cx(o), cy(o), b.x, b.y) < R + Math.max(o.w, o.h) / 2) { hurtEnemy(o, b.dmg * 0.5, 0, true, true); burn(o); }
  burst(b.x, b.y, '#8bc34a', 12, 200, 3); rings.push({ x: b.x, y: b.y, r: 6, max: R, col: '#8bc34a', life: 0.2 });
  if (Math.random() < 0.12) floatText(cx(e), e.y - 18, pick(['ÉBOUILLANTÉ', '*sip*', 'trop chaud']), '#8bc34a', 12);
}
function wpHit(e, dmg, wp, x, y, wasAlive = true) { // maîtrises « à l'impact » (déc. 2026)
  if (!wp) return;
  if (P.elemP) elemProc(e, dmg); // Lola
  if (famLv('naru') >= 2 && ctlTroll(e) && !perkBusy) chatBounce(e, dmg); // Naru, famille Chat : ricochet
  if (zatoTier() >= 2) { for (const o of room.enemies) if (o !== e && !o.dead && dist(cx(o), cy(o), x, y) < 55 + Math.max(o.w, o.h) / 2) hurtEnemy(o, dmg * 0.3, 0, true, true); rings.push({ x, y, r: 6, max: 55, col: '#ffd93d', life: 0.2 }); } // Zato : palier 60
  if (wp.burnHit && !e.dead) { const dps = dmg * wp.burnHit / 2; if (!(e.burnT > 0) || dps > e.burnDps) e.burnDps = dps; e.burnT = 2; }
  if (wp.slowHit && !e.dead) e.slow = Math.max(e.slow || 0, wp.slowHit);
  if (wp.stunHit && !e.dead && !e.boss && Math.random() < wp.stunHit) { e.frozen = Math.max(e.frozen || 0, 1); floatText(cx(e), e.y - 18, wp.stunTxt || 'figé', '#74b9ff', 12); }
  if (wp.knock && !e.dead && !e.boss) pushEnemy(e, (Math.sign(cx(e) - cx(P)) || 1) * wp.knock, -4);
  if (wp.boomHit) { for (const o of room.enemies) if (o !== e && !o.dead && dist(cx(o), cy(o), x, y) < wp.boomHit + Math.max(o.w, o.h) / 2) hurtEnemy(o, dmg * 0.5, 0, true, true); rings.push({ x, y, r: 6, max: wp.boomHit, col: wp.col || '#fff', life: 0.25 }); }
  if (wp.execute && !e.dead && !e.boss && !e.elite && !EDEF[e.type].nest && e.hp < e.maxHp * wp.execute && (!wp.executeMarked || e.markT > 0)) { floatText(cx(e), e.y - 24, wp.execTxt || 'ACHEVÉ', '#ff4757', 15); hurtEnemy(e, e.hp + 1, 0, true, true); }
  if (wp.coinKill && wasAlive && e.dead && !e.boss && Math.random() < wp.coinKill) room.pickups.push({ kind: 'coin', x: cx(e), y: cy(e), vx: rand(-100, 100), vy: -250, w: 10, h: 10, t: 0 });
}
// Lola, l'élémentaliste : un élément au hasard sur un coup (moins souvent par coup avec les armes rapides).
// Les quatre se valent : chacun ajoute 30 % des dégâts du coup (le feu 40 %, mais en 3 s) et un contrôle.
// Sur un boss, le contrôle (ralenti, sonné, éjecté) ne prend pas : il devient +30 % de dégâts.
// Power-up 1 (k = 1,5) : dégâts et durées +50 %, et chaque élément touche aussi les voisins.
const ELEMS = ['feu', 'gel', 'eclair', 'pilier'];
function elemProc(e, dmg) {
  if (e.dead && e.hp <= 0) return;
  const wd = WEAPONS[P.weapon].delay || 0.36, k = P.elemK || 1;
  if (Math.random() >= P.elemP * clamp(Math.sqrt(wd / 0.36), 0.6, 1.5)) return;
  const el = pick(ELEMS), ex = cx(e), ey = cy(e);
  const near = r => room.enemies.filter(o => o !== e && !o.dead && dist(cx(o), cy(o), ex, ey) < r);
  const apply = o => {
    const ctl = !o.boss && !EDEF[o.type].nest, extra = ctl ? 0 : 0.3; // pas de contrôle sur un boss : des dégâts à la place
    if (el === 'feu') { const dps = dmg * 0.4 * k / 3; if (!(o.burnT > 0) || dps > o.burnDps) o.burnDps = dps; o.burnT = 3; burst(cx(o), cy(o), '#ff7b25', 8, 140, 3); return; }
    hurtEnemy(o, dmg * (0.3 + extra) * k, 0, true, true);
    if (el === 'gel') { if (ctl) o.slow = Math.max(o.slow || 0, 2.5 * k); burst(cx(o), cy(o), '#9ad8ff', 8, 120, 3); }
    else if (el === 'eclair') { if (ctl) o.frozen = Math.max(o.frozen || 0, 0.8 * k); burst(cx(o), cy(o), '#ffe66d', 8, 160, 3); }
    else { if (ctl && !o.dead) pushEnemy(o, (Math.sign(cx(o) - cx(P)) || 1) * 16, -22); burst(cx(o), o.y + o.h, '#a0522d', 12, 240, 4); }
  };
  apply(e); floatText(ex, e.y - 18, { feu: '🔥', gel: '❄️', eclair: '⚡', pilier: '🪨' }[el], '#fff', 14);
  elemReact(e, el, dmg); // famille Chaos : réactions
  if (k <= 1) return;
  if (el === 'eclair') { let src = e; for (const o of near(180).sort((a, b) => dist(cx(a), cy(a), ex, ey) - dist(cx(b), cy(b), ex, ey)).slice(0, 2)) { zaps.push({ x1: cx(src), y1: cy(src), x2: cx(o), y2: cy(o), life: 0.18 }); apply(o); src = o; } } // rebondit sur 2 trolls
  else for (const o of near(80)) apply(o); // feu, gel, pilier : les voisins aussi
}
function chainZap(src, dmg) {
  const sx = cx(src), sy = cy(src);
  const near = room.enemies.filter(o => o !== src && !o.dead && dist(cx(o), cy(o), sx, sy) < 150)
    .sort((a, b) => dist(cx(a), cy(a), sx, sy) - dist(cx(b), cy(b), sx, sy)).slice(0, WEAPONS.calin.chainN || 4);
  for (const o of near) { zaps.push({ x1: sx, y1: sy, x2: cx(o), y2: cy(o), life: 0.18 }); hurtEnemy(o, dmg * (WEAPONS.calin.chainK || 0.6), 0, true); }
  burst(sx, sy, '#7fd8ff', 8, 160, 3);
  if (near.length >= 3 && Math.random() < 0.4) chat(pick(['CÂLIN COLLECTIF', 'tout le monde y passe', 'câlin à 10 000 volts']));
}
function fireShots(x, y, dx, dy) {
  const wp = WEAPONS[P.weapon], n = wp.count, rm = RAR(P.rarity).dmg, base = playerDmg() * wp.dmg * rm;
  P.lastFire = time;
  if (room.type === 'temps' && room.fun === 'sus' && !room.timeDone) susShot(x, y, dx, dy); // qui est l'imposteur : on désigne un potichat
  if (wp.late) { const n2 = bullets.filter(b => b.late === 'wait').length; if (n2 === 6 && Math.random() < 0.5) chat(pick(['il stocke là', 'le retard s\'accumule', 'ça va partir d\'un coup KEKW'])); }
  if (wp.beam) { fireBeam(dx, dy, base); return; }
  if (wp.cone) {
    const erase = time >= (P.criEraseAt || 0); if (erase) P.criEraseAt = time + (wp.eraseCd || 2); // 20/12/2026 : effacer les tirs, une fois toutes les 2 s (avant : à chaque cri, spammable)
    waves.push({ x: cx(P) + dx * 10, y: cy(P) - 4, a: Math.atan2(dy, dx), r: 14, max: wp.range, dmg: base, hits: new Set(), erase });
    floatText(cx(P) + dx * 30, P.y - 10 + dy * 30, erase ? pick(['AAAAAH', 'WAAAH', 'AAAAAAAAH']) : pick(['aah…', 'hm…', '*tousse*']), erase ? '#ff9ff3' : '#d9a7cf', erase ? 15 : 12); shake = erase ? 3 : 1;
    return;
  }
  if (wp.orbit) { // lance une croquette de l'orbite (si une est disponible)
    const o = (P.orbit || []).find(c => c.regen <= 0); if (!o) return;
    o.regen = 1.2; bullets.push(makeShot(x, y, dx, dy, base, 0, 'croquettes')); return; // part de la main de Naru
  }
  if (wp.whip) { whipLash(x, y, dx, dy, base); return; }
  if (wp.ricochet) { const balls = bullets.filter(b => b.ric); if (balls.length >= 3) balls[0].life = 0; }
  if (wp.random) { miniNaroueShot(x, y, dx, dy, playerDmg() * rm); return; }
  if (wp.pay) { // terminal de Zato : 1 Narouuuz par tir, sinon tir « à crédit » plus faible
    const paid = P.coins > 0; if (paid) P.coins--;
    const sh = makeShot(x, y, dx, dy, base * (paid ? 1 : wp.broke), 0, P.weapon);
    sh.paid = paid;
    if (paid) sh.pierce = true; else { sh.r = 6; sh.vx *= 0.8; sh.vy *= 0.8; }
    bullets.push(sh);
    if (!paid && Math.random() < 0.12) floatText(cx(P), P.y - 18, pick(['à crédit', 'mis sur l\'ardoise', 'paiement refusé']), '#b2bec3', 11);
    else if (paid && Math.random() < 0.04) chat(pick(['il tire avec son PEL', 'free money (pour Zato)', 'bip, paiement accepté', 'c\'est mes subs qu\'il dépense là']));
    return;
  }
  if (wp.ward && (P.wardN = (P.wardN || 0) + 1) % 6 === 0) dropWard(cx(P) + P.facing * 20, P.y + P.h);
  if (wp.meeting && (P.meetN = (P.meetN || 0) + 1) % (wp.meetEvery || 10) === 0) emergencyMeeting(base);
  if (wp.trap) { const mine = bullets.filter(b => b.trap).length + traps.length; if (mine >= 3) { if (traps.length) traps.shift(); else bullets.find(b => b.trap).life = 0; } }
  if (wp.akimbo && wp.airAim && !P.onGround) { const t = nearestFoe(dx, dy, 1); if (t) { const tl = Math.hypot(cx(t) - x, cy(t) - y) || 1; dx = (cx(t) - x) / tl; dy = (cy(t) - y) / tl; } } // Saut de l'ange
  const st = wp.stack || 1, L = Math.hypot(dx, dy) || 1; // shuriken : plusieurs tirs empilés perpendiculairement à la visée
  for (let i = 0; i < n; i++) for (let j = 0; j < st; j++) {
    const spread = n === 1 ? 0 : (i - (n - 1) / 2) * (wp.spread || 0.16), o = st === 1 ? 0 : (j - (st - 1) / 2) * (wp.stackGap || 20);
    bullets.push(makeShot(x - dy / L * o, y + dx / L * o, dx, dy, playerDmg() * wp.dmg * RAR(P.rarity).dmg, spread, P.weapon));
  }
  if (wp.echo) { P.echoQ = P.echoQ || []; for (let k = 1; k <= (wp.echoN || 1); k++) P.echoQ.push({ t: wp.echo * k, x, y, dx, dy, dmg: playerDmg() * wp.dmg * RAR(P.rarity).dmg * (wp.echoK || 0.8), wk: P.weapon }); } // le Clip du chat : le replay
  if (wp.akimbo) { // Tomb Raideur : le second pistolet couvre tes arrières si un troll est tout près dans ton dos…
    const t = nearestFoe(dx, dy, -1, wp.backR || 220), bx = 2 * cx(P) - x;
    if (t) { const tl = Math.hypot(cx(t) - bx, cy(t) - y) || 1; bullets.push(makeShot(bx, y, (cx(t) - bx) / tl, (cy(t) - y) / tl, base, 0, P.weapon)); }
    else { // … sinon il tire devant, juste après le premier : « pan-pan » (20/12/2026 : avant, il tirait dans le vide derrière)
      P.echoQ = P.echoQ || []; P.echoQ.push({ t: 0.07, akimbo: true, ox: x - cx(P) - dy / L * 6, oy: y - P.y + dx / L * 6, dx, dy, dmg: base, wk: P.weapon });
    }
  }
}
function whipLash(x, y, dx, dy, dmg) { // le Câble HDMI : coup de fouet instantané jusqu'au point visé, qui ramène les trolls touchés
  const wp = WEAPONS.cable, L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
  let len = wp.range; if (P.aimPt) len = clamp(dist(x, y, P.aimPt.x, P.aimPt.y) + 24, 70, wp.range);
  for (let s = 10; s < len; s += 6) if (solid(Math.floor((x + dx * s) / TILE), Math.floor((y + dy * s) / TILE))) { len = s; break; }
  const hl = [];
  for (const e of room.enemies) {
    if (e.dead || e.intangible) continue;
    const rx = cx(e) - x, ry = cy(e) - y, t = rx * dx + ry * dy, R = Math.max(e.w, e.h) / 2;
    if (t < -R || t > len + R) continue;
    if (Math.abs(rx * dy - ry * dx) < R + 9) hl.push([t, e]);
  }
  hl.sort((a, b) => a[0] - b[0]);
  hl.slice(0, wp.whipN || 2).forEach(([, e], i) => {
    const d = dmg * (i ? 0.75 : 1), was = !e.dead; hurtEnemy(e, d, 0, true); wpHit(e, d, wp, cx(e), cy(e), was);
    if (!e.dead && !e.mini) { const keep = P.w / 2 + e.w / 2 + 80, pd = Math.min((wp.pull || 240) / 4, Math.max(0, Math.abs(cx(e) - cx(P)) - keep)); if (pd > 0) pushEnemy(e, Math.sign(cx(P) - cx(e)) * pd, 0); } // ramené vers Naru, mais jamais à moins de 80 px de lui : pas de dégâts de contact
  });
  lashes.push({ x, y, x2: x + dx * len, y2: y + dy * len, life: 0.16, col: wp.col });
  if (hl.length && Math.random() < 0.05) floatText(x + dx * len, y + dy * len - 16, pick(['CLAC', 'pas de signal', 'HDMI 2', 'débranché']), '#a29bfe', 12);
}
function nearestFoe(dx, dy, side, maxD = 340) { // le troll le plus proche devant (side 1) ou derrière (side -1) la visée
  let best = null, bd = maxD;
  for (const e of room.enemies) {
    if (e.dead || e.intangible || EDEF[e.type].nest) continue;
    const rx = cx(e) - cx(P), ry = cy(e) - cy(P); if ((rx * dx + ry * dy) * side <= 0) continue;
    const d = Math.hypot(rx, ry); if (d < bd) { bd = d; best = e; }
  }
  return best;
}

// ---------- BONUS DE FAMILLE (déc. 2026) : ils complètent le talent du perso, jamais une stat ----------
const ctlTroll = e => e.sheepT > 0 || e.danceT > 0 || !!e.banned || P.foeSlowT > 0 || e.ctlVulnT > time; // Naru : troll contrôlé par le chat (ban, mouton, danse, ralenti)
function chatBounce(e, dmg) { // Naru (niv. 2) : le tir ricoche vers le troll le plus proche
  let best = null, bd = 220;
  for (const o of room.enemies) if (o !== e && !o.dead && !o.intangible) { const d = dist(cx(o), cy(o), cx(e), cy(e)); if (d < bd) { bd = d; best = o; } }
  if (!best) return;
  perkBusy = true; zaps.push({ x1: cx(e), y1: cy(e), x2: cx(best), y2: cy(best), life: 0.18 }); hurtEnemy(best, dmg * 0.6, 0, true, true); perkBusy = false;
  if (Math.random() < 0.05) chat(pick(['le chat fait des passes', 'ricochet du chat', 'assist du chat']));
}
let trailPts = []; // Julien (niv. 3) : traînée supersonique
function flipReset() { // Julien : un troll éliminé en l'air rend un saut (et le boost au niv. 2)
  const lv = famLv('julien'); let got = false;
  if (P.fly) { if (P.dashes < P.maxDashes) { P.dashes++; got = true; } } // en vol libre : un dash rendu
  else if (P.jumps >= P.maxJumps) { P.jumps = P.maxJumps - 1; got = true; }
  if (lv >= 2 && P.jet && !P.fly && P.jetG < 1.5) { P.jetG = 1.5; got = true; }
  if (got) { floatText(cx(P), P.y - 30, 'FLIP RESET', '#74b9ff', 13); burst(cx(P), P.y + P.h, '#74b9ff', 8, 140, 3); }
}
const REACT = { 'eclair+feu': 'SURCHARGE', 'eclair+gel': 'SUPRACONDUCTION', 'eclair+pilier': 'SÉISME', 'feu+gel': 'VAPEUR', 'feu+pilier': 'MAGMA', 'gel+pilier': 'CRISTAUX' };
function elemTouch(o, el, dmg) { // Lola (niv. 2) : l'élément se propage, sans dégâts en plus
  if (o.dead) return;
  const ctl = !o.boss && !EDEF[o.type].nest;
  if (el === 'feu') { const dps = dmg * 0.4 / 3; if (!(o.burnT > 0) || dps > o.burnDps) o.burnDps = dps; o.burnT = 3; }
  else if (el === 'gel') { if (ctl) o.slow = Math.max(o.slow || 0, 2.5); }
  else if (el === 'eclair') { if (ctl) o.frozen = Math.max(o.frozen || 0, 0.8); }
  else if (ctl) pushEnemy(o, (Math.sign(cx(o) - cx(P)) || 1) * 16, -22);
  o.elemLast = { el, t: time };
}
function elemReact(e, el, dmg) { // Lola : deux éléments différents en moins de 4 s sur un même troll = réaction
  const lv = famLv('lola'); if (!lv || (e.dead && e.hp <= 0)) return;
  const prev = e.elemLast; e.elemLast = { el, t: time };
  if (!prev || prev.el === el || time - prev.t > 4) return;
  e.elemLast = null;
  const ex = cx(e), ey = cy(e), R = 80, base = Math.max(dmg, naruDmg()) * 0.8;
  floatText(ex, e.y - 32, REACT[[prev.el, el].sort().join('+')] + ' !', '#e056fd', 15);
  rings.push({ x: ex, y: ey, r: 8, max: R, col: '#e056fd', life: 0.3 }); burst(ex, ey, '#e056fd', 16, 240, 4); shake = Math.max(shake, 3);
  for (const o of room.enemies) if (!o.dead && !o.intangible && dist(cx(o), cy(o), ex, ey) < R + Math.max(o.w, o.h) / 2) {
    hurtEnemy(o, o === e ? base : base * 0.6, 0, true, true);
    if (lv >= 2 && o !== e) elemTouch(o, el, base);
  }
  if (Math.random() < 0.15) chat(pick(['RÉACTION !!', 'la chimie de Lola', 'combo élémentaire', 'Genshin à la maison']));
}
function loveWave() { // Lou : l'amour en trop repousse (et blesse au niv. 2) les trolls autour
  const lv = famLv('lou'); if (!lv) return;
  const R = 170;
  rings.push({ x: cx(P), y: cy(P), r: 10, max: R, col: '#ff6b9a', life: 0.35 }); burst(cx(P), cy(P), '#ff9ff3', 20, 260, 4);
  floatText(cx(P), P.y - 60, 'TROP D\'AMOUR !', '#ff6b9a', 15);
  for (const e of room.enemies) if (!e.dead && !e.intangible && dist(cx(e), cy(e), cx(P), cy(P)) < R + Math.max(e.w, e.h) / 2) {
    if (lv >= 2) hurtEnemy(e, playerDmg() * RAR(P.rarity).dmg * 2.5, 0, true, true);
    if (!e.boss && !e.dead) pushEnemy(e, (Math.sign(cx(e) - cx(P)) || 1) * 60, -20);
  }
}

// LA BANDE (11/12/2026) : Pépouze (Klorokin) et Feu nourri font des dégâts TOTAUX fixés en part des dégâts par seconde de l'arme,
// répartis entre les potichats : plus de potichats = plus de tirs, mais pas plus de dégâts. Avant, chaque potichat ajoutait les siens :
// avec 10 potichats, la bande faisait 3 à 4 fois l'arme, sans viser. Pépouze : +50 % de l'arme tant qu'on reste immobile ; Feu nourri : +20 %.
const BAND_SHARE = { pepouze: 0.5, feu: 0.2 };
const wpDps = () => { const wp = WEAPONS[P.weapon] || {}; return playerDmg() * (wp.dmg || 1) * (wp.count || 1) / Math.max(P.fireDelay || wp.delay || 0.4, 0.1); };
const bandDmg = (share, every) => wpDps() * share * every / Math.max(1, allies.filter(o => o.mute).length) * allyK();
function bandShot(a, best, dmg, txt) { // un potichat tire (Klorokin, Feu nourri) : depuis le perso s'il tourne dans le décor
  const inWallA = solid(Math.floor(a.x / TILE), Math.floor(a.y / TILE)), x = inWallA ? cx(P) : a.x, y = inWallA ? cy(P) - 8 : a.y, g = Math.atan2(cy(best) - y, cx(best) - x);
  bullets.push({ x, y, vx: Math.cos(g) * 470, vy: Math.sin(g) * 470, dmg, r: 6, life: 1.3, rot: 0, hits: new Set(), ally: true, meme: true, band: true, homing: true, target: best, txt, tcol: a.col });
}
function allyOnHit(e, dmg) { // un allié touche : ce que ta bande transmet de ton talent (éléments de Lola, ricochet du chat de Naru)
  if (e.dead && e.hp <= 0) return;
  const prev = allySrc; allySrc = true; // ce qui en découle reste un coup de la bande
  if (P.elemP) elemProc(e, dmg);
  if (famLv('naru') >= 2 && ctlTroll(e) && !perkBusy) chatBounce(e, dmg);
  allySrc = prev;
}
function titiEcho(e, dmg) { // Titi : un de tes potichats en remet une couche
  const al = allies.filter(a => a.mute); if (!al.length) return;
  const a = pick(al); P.titiT = time + 0.33;
  zaps.push({ x1: a.x, y1: a.y, x2: cx(e), y2: cy(e), life: 0.12 });
  allySrc = true; hurtEnemy(e, dmg * 0.3 * allyK(), 0, true, true); allyOnHit(e, dmg * 0.3 * allyK()); allySrc = false; // 30 % (50 % avant le 11/12/2026)
}

// ---------- ennemis ----------
// Effets « à chaque coup » des potichats (BAN de Lolaptite, gel de Foxyes) : chance proportionnelle aux dégâts du coup (déc. 2026).
// Un coup qui fait les dégâts de base de Naru (arme ×1) a la chance de base : à dégâts par seconde égaux, toutes les armes bannissent et gèlent autant,
// et les gros coups (Patience chargée, PC en carton…) ont une grosse chance à chaque fois.
const procP = (base, dmg) => clamp(base * dmg / Math.max(0.01, playerDmg()), 0, 0.6);
function chocaLaunch(e, kx, dmg) { // Chocapic07 : le troll achevé part comme un boulet et blesse les trolls qu'il traverse
  const dir = Math.sign(kx) || (cx(e) > cx(P) ? 1 : -1), k = chaosK();
  bullets.push({ x: cx(e), y: cy(e), vx: dir * 560 * k, vy: -60, dmg: Math.max(dmg, naruDmg()), r: Math.max(e.w, e.h) / 2, life: 0.5 * k, rot: 0, hits: new Set([e]), ally: true, meme: true, pierce: true, txt: '🥣', wp: 'shuriken', g: 300, age: 0 });
  floatText(cx(e), e.y - 18, pick(['BAM', 'POW', 'CRUNCH', 'STRIKE']), '#8b5a2b', 14); burst(cx(e), cy(e), '#8b5a2b', 8, 160, 3);
}
function hurtEnemy(e, dmg, kx = 0, fromPlayer = false, quiet = false) {
  if (e.intangible) return;
  if (e.fun && e.fun !== 'garde') { funHit(e, dmg); return; } // salles de jeu : un coup suffit (piñata : sa propre vie)
  if (P && P.zone && fromPlayer && !quiet && !e.dead && time - (P.zoneLast || 0) > 0.1) zoneHit(); // Naru (boss 1) : Dans la zone
  if (EDEF[e.type].target) { if (!e.dead) targetPop(e); return; } // un coup, une cible
  if (e.link) { if (!e.link.dead && !e.link.intangible) { e.flash = 0.1; hurtEnemy(e.link, dmg, 0, fromPlayer, quiet); } return; } // la Créature scindée : deux corps, une seule vie
  if (e.type === 'urne') { if (fromPlayer && !e.dead) lolaVote(e, dmg); return; } // le sondage de Lolaptite
  if (e.type === 'nashor' && fromPlayer && !e.dead && e.hp - dmg <= 0) e.naruLast = 1; // le coup de grâce est à Naru : vol du Nashor
  if (e.type === 'balteux' && !e.dead) { dmg = balteuxHit(e, dmg, quiet); if (!dmg) return; } // bouclier pulse et jauge de choc
  if (e.type === 'drh' && e.mount && !e.dead) { drhHit(e, dmg); return; } // sa monture encaisse
  if (e.type === 'essaim' && e.dazzle > 0) dmg *= 1.5; // ébloui par la lampe UV de B-12
  if (e.type === 'demolisseur' && e.raged && e.bomb < 1.5 && fromPlayer && !quiet && Math.sign(cx(P) - cx(e)) === e.dir && Math.abs(cx(P) - cx(e)) < 240 && !e.dead) { demoBomb(e, true); if (e.dead) return; } // touché de face, bombe qui clignote
  if (e.immune) { if (fromPlayer && !quiet && Math.random() < 0.2) floatText(cx(e), e.y - 14, e.immune, '#dfe6e9', 11); return; } // boss protégé par sa mécanique
  if (e.vulnK) dmg *= e.vulnK;
  if (e.elite && e.elite.key === 'blinde') dmg *= 0.5;
  if (e.armor) { dmg *= 0.35; if (Math.random() < 0.15) floatText(cx(e), e.y - 14, pick(['BLINDÉ', 'détruis les tours/tourelles !']), '#dfe6e9', 11); }
  if (e.type === 'leurreSus' && fromPlayer && !e.dead && !e.hitOnce) { e.hitOnce = true; leurreHit(e); }
  if (e.markT > 0) dmg *= 1.5; // !honteux
  if (e.ctlVulnT > time) dmg *= 1.3; // boss « contrôlé » : le contrôle ne prend pas, il encaisse plus
  if (e.sleepT > 0) dmg *= e.boss ? 1.5 : 2; // endormi (ou sonné, pour un boss) par l'Arbalète tranquillisante
  const fromAlly = allySrc || !!(bulletHit && bulletHit.ally && (!bulletHit.meme || bulletHit.band));
  if (WEAPONS.sablier.bubbleDmg && fromPlayer && bubbles.some(z => dist(cx(e), cy(e), z.x, z.y) < z.r)) dmg *= WEAPONS.sablier.bubbleDmg; // la boucle complète
  if (!e.elite && fromPlayer && room.enemies.some(o => o.elite && o.elite.key === 'modo' && !o.dead && dist(cx(o), cy(o), cx(e), cy(e)) < 170)) { // protégé par le modo
    dmg *= 0.25; if (Math.random() < 0.25) floatText(cx(e), e.y - 14, 'protégé par le modo', '#4d96ff', 11);
  }
  if (e.shield && bulletHit && !e.dead) { // bouclier devant : les tirs de face sont bloqués ; de dos ou d'en haut, ça passe
    const b = bulletHit, front = Math.sign(b.vx) === -(e.dir || 1) && Math.abs(b.vy) < Math.abs(b.vx) * 0.9;
    if (front) { dmg *= 0.15; if (Math.random() < 0.4) floatText(cx(e), e.y - 14, pick(['BLOQUÉ', 'TING', 'par derrière !']), '#b2bec3', 11); burst(cx(e) + (e.dir || 1) * e.w / 2, cy(e), '#dfe6e9', 4, 120, 2); }
  }
  if (fromPlayer && !allySrc && P.wpPerks && P.wpPerks.length) { // passifs de l'arme (pas sur l'écho de Titi ni les coups de la bande au dash : leurs dégâts viennent déjà d'un coup boosté ; avant le 11/12/2026, Critique et Exécuteur comptaient deux fois)
    if (hasPerk('gonfle')) dmg *= PK.gonfle;
    if (hasPerk('perforant')) dmg *= PK.perfK;
    if (hasPerk('repoussant')) dmg *= PK.repK;
    if (hasPerk('geant')) dmg *= PK.geantK;
    if (hasPerk('chercheur')) dmg *= PK.chercK;
    if (hasPerk('electrique') && !perkBusy) dmg *= PK.elecK;
    if (hasPerk('gel') && e.frozen > 0) dmg *= PK.gelK;
    if (hasPerk('executeur') && e.hp < e.maxHp * PK.execHp) dmg *= PK.execK;
    if (hasPerk('critique') && !perkBusy && Math.random() < PK.critP) { dmg *= PK.critK; if (!quiet) floatText(cx(e), e.y - 26, 'CRITIQUE !', '#ffd93d', 13); }
  }
  if (e.sheepT > 0) dmg *= 1.5; // mouton (Valentin)
  if (P.ban && fromPlayer && !quiet && !e.dead && !EDEF[e.type].nest && Math.random() < procP(0.1, dmg) * ctrlK() * (fromAlly ? 0.5 : 1)) { // Lolaptite : BAN hammer (chance proportionnelle aux dégâts du coup)
    if (e.boss || e.elite) { dmg *= 3; floatText(cx(e), e.y - 24, 'BAN… trop gros. Gros coup quand même', '#ff4757', 12); }
    else { e.banned = true; dmg = Math.max(dmg, e.hp + 1); floatText(cx(e), e.y - 24, 'BANNI !', '#ff4757', 16); burst(cx(e), cy(e), '#ff4757', 16, 240, 4); if (Math.random() < 0.3) chat(pick(['BANNI', 'Lolap a frappé', 'au revoir le troll']), 'Lolaptite'); }
  }
  if (e.type === 'nevron' && e.st !== 'son') dmg *= 1.5; // tour par tour : pendant ton tour, il encaisse plus
  e.hp -= dmg; e.flash = 0.1;
  if (!e.boss) e.vx += kx * 0.4;
  if (!quiet) floatText(cx(e) + rand(-8, 8), e.y - 4, Math.round(dmg * 10) / 10, '#fff', 12);
  if (P.slowShots && fromPlayer) e.slow = 1.2;
  if (P.brute && fromPlayer && !quiet && !e.boss && !e.dead && e.hp <= 0 && !EDEF[e.type].nest) chocaLaunch(e, kx, dmg); // Chocapic07 : le coup qui achève envoie le troll valser sur les autres
  else if (P.brute && fromPlayer && !quiet && e.boss && !e.dead && Math.random() < 0.2) { e.hp -= dmg; floatText(cx(e), e.y - 18, 'SLAM !', '#8b5a2b', 14); burst(cx(e), cy(e), '#8b5a2b', 8, 160, 3); if (famLv('lola') >= 3) elemReact(e, 'pilier', dmg); } // Chocapic07 sur un boss : il ne vole pas, mais 1 coup sur 5 est un SLAM
  if ((P.burn || hasPerk('brulure')) && fromPlayer && !e.dead) { // brûlure de 2 s (on garde la plus forte, ça ne s'empile pas) ; Flambé : ~+38 % des dégâts de l'arme en continu
    const dps = hasPerk('brulure') ? Math.max(dmg * 0.15, dmg * PK.burnK / Math.max(P.fireDelay || 0.3, 0.12)) : dmg * 0.15; if (!(e.burnT > 0) || dps > e.burnDps) e.burnDps = dps; e.burnT = 2;
  }
  if (P.freezeShots && fromPlayer && !e.boss && Math.random() < procP(0.25, dmg)) { e.frozen = 1; floatText(cx(e), e.y - 14, '-8000', '#74b9ff', 12); if (famLv('lola') >= 3) elemReact(e, 'gel', dmg); }
  else if (P.freezeShots && fromPlayer && e.boss && !e.dead && Math.random() < procP(0.25, dmg)) { if (!(e.ctlVulnT > time)) floatText(cx(e), e.y - 14, '-8000 : il encaisse +30 %', '#74b9ff', 12); e.ctlVulnT = Math.max(e.ctlVulnT || 0, time + 1.5); if (famLv('lola') >= 3) elemReact(e, 'gel', dmg); } // Foxyes sur un boss
  else if (hasPerk('gel') && fromPlayer && e.boss && !e.dead && Math.random() < PK.gelP) e.ctlVulnT = Math.max(e.ctlVulnT || 0, time + 1.5); // un boss ne gèle pas : il encaisse +30 %
  else if (hasPerk('gel') && fromPlayer && !e.boss && !e.dead && Math.random() < PK.gelP) { e.frozen = 1; floatText(cx(e), e.y - 14, 'givré', '#74b9ff', 11); }
  if (hasPerk('repoussant') && fromPlayer && !quiet && !e.boss && !e.dead) pushEnemy(e, (Math.sign(kx) || (cx(e) > cx(P) ? 1 : -1)) * 22, -4);
  if (hasPerk('electrique') && fromPlayer && !quiet && !perkBusy && Math.random() < PK.elecP) { perkBusy = true; chainZap(e, dmg); perkBusy = false; }
  e.lastFromPlayer = fromPlayer;
  e.lastByAlly = fromAlly; // tué par un allié : pas de cœur
  e.lastHurt = time;
  if (e.elite && e.elite.key === 'dedouble' && e.hp > 0) eliteSplit(e);
  if (P.nuke && e.boss && fromPlayer && !e.dead && time >= (e.nukeT || 0)) { e.nukeT = time + 4; makePuddle(cx(e), e.y + e.h, naruDmg() * 0.45, 'nuke'); } // tchernobyl_7 : même sans sbires
  if (P.figDrop && e.boss && fromPlayer && !fromAlly && !e.dead && time >= (e.figT || 0)) { e.figT = time + 6; dropFig(cx(P) + P.facing * 20, P.y + P.h); } // VinsGecko : même sans sbires
  if (e.hp <= 0 && !e.dead) killEnemy(e);
  if (P.titi && fromPlayer && !quiet && !fromAlly && !e.dead && time >= (P.titiT || 0)) titiEcho(e, dmg); // Titi
}
let bulletHit = null; // le tir en cours de collision (pour le bouclier : on ne bloque que les tirs, pas les explosions)

const KEY_DROP = 0.05; // chance qu'un troll lâche une clé
// 11/12/2026 : la Bibiffle est un DERNIER RECOURS, plus rare qu'une clé. Avant : ~12 à 15 par partie (1 % des trolls, trésor 35 %,
// coffre 20 % ×2, mini-boss, Stand de tir, raid). Maintenant : 0,25 % des trolls, trésor 15 %, coffre 10 % ×1, plus de mini-boss
// (restent : Stand de tir, raid, et Zato à 25 Narouuuz de base) — environ 4 à 6 par partie, achats compris.
const BIBITE_DROP = 0.0025; // … une Bibiffle de Bibite (très rare : voir ci-dessus)
const BIBITE_MAX = 3;
const bibMax = () => (P && P.bibiteMax) || BIBITE_MAX; // la bague peut l'augmenter
function killEnemy(e) {
  if (e.fun) { if (e.fun === 'garde') { e.dead = true; burst(cx(e), cy(e), '#c77dff', 12, 200, 3); } else funScoreKill(e); return; } // salles de jeu : pas de butin ni d'XP
  if (EDEF[e.type].target) { if (!e.dead) targetPop(e); return; }
  if (e.type === 'joe' && !e.revived) { // « il veut pas arrêter de mourir »
    e.revived = true; e.hp = e.maxHp * 0.6; e.st = 'down'; e.t = 1.4; e.vx = 0;
    e.say = 'Je suis toujours là pour vous aider.'; e.sayLife = 1.8; burst(cx(e), cy(e), '#dfe6e9', 10, 160);
    if (Math.random() < 0.5) chat(pick(['il veut pas arrêter de mourir', 'IL SE RELÈVE', 'mais meurs !!']));
    return;
  }
  if (e.duo) { const braq = e.type === 'calendrier' || e.type === 'braqueuse', mate = room.enemies.find(o => o !== e && o.duo && !o.dead && (!o.down || braq)); if (mate) { duoFall(e, mate); return; } } // duo de boss : l'autre tient encore (les braqueurs : même K.O., il se relèvera seul)
  e.dead = true; kills++;
  if (famLv('julien') >= 1 && !P.onGround && e.lastFromPlayer && !EDEF[e.type].nest) flipReset(); // Julien, famille Mobilité
  if (cbOn('chat+mob') && e.lastFromPlayer && (!P.onGround || P.dashT > 0) && time - (P.clipT || -9) > 1.5) { // Mobilité + Chat : action de clip
    P.clipT = time; let k = 0; for (const o of room.enemies) if (o !== e && !o.dead && !o.boss && !EDEF[o.type].nest && dist(cx(o), cy(o), cx(e), cy(e)) < 170) { o.frozen = Math.max(o.frozen || 0, 1); k++; }
    if (k) { floatText(cx(e), e.y - 34, '🎬 CLIP !', '#7fd8ff', 15); chat(pick(['CLIIIP', 'clip ça', 'le highlight de l\'année', 'POG']), pick(USERS)); }
  }
  if (cbOn('biz+chaos') && e.lastFromPlayer && !e.boss && room.type !== 'boss') { if (time - (P.mkT ?? -9) < 0.5) { P.mkT = -9; for (let i = 0; i < 3; i++) room.pickups.push({ kind: 'coin', x: cx(e), y: cy(e), vx: rand(-140, 140), vy: rand(-320, -180), w: 10, h: 10, t: 0 }); floatText(cx(e), e.y - 34, 'MULTI-KILL ! +3', '#ffd93d', 14); } else P.mkT = time; } // Chaos + Business
  if (P.album && !EDEF[e.type].nest && (P.vign += famLv('vins') >= 2 && e.lastByAlly ? 2 : 1) >= albumMax()) { P.vign = 0; if (potiQueue.length) { const lvV = famLv('vins'), nC = lvV >= 3 ? 3 : lvV >= 1 ? 2 : 1, grp = nC > 1 ? Math.random() + 0.01 : 0; let c = null; for (let q = 0; q < nC; q++) { const s = freeSpot(room), cq = makeCage(s.x, s.y - 30, false, 'album'); if (cq) { cq.bonus = true; cq.grp = grp; room.cages.push(cq); c = cq; } } if (c) { floatText(cx(P), P.y - 50, nC > 1 ? '📒 ALBUM COMPLET : choisis ton potichat !' : '📒 ALBUM COMPLET : un potichat !', '#55efc4', 15); chat(pick(['il manquait plus que celle-là', 'la vignette brillante !!', 'album complet, GG']), 'VinsGecko'); } } } // VinsGecko
  if (zatoTier() >= 1 && !e.boss && !EDEF[e.type].nest && room.type !== 'boss') room.pickups.push({ kind: 'coin', x: cx(e), y: cy(e), vx: rand(-100, 100), vy: rand(-300, -150), w: 10, h: 10, t: 0 }); // Zato : palier 30
  if (e.boss && !e.mini) arenaRestore();
  if (e.boss && RS && RS.cur && !room.enemies.some(o => o !== e && o.boss && !o.dead)) rsBossEnd(true); // stats : combat gagné
  if (e.twin && !e.twin.dead) { e.twin.dead = true; burst(cx(e.twin), cy(e.twin), e.twin.rcol || '#e056fd', 24, 260, 4); } // la Créature : sa moitié tombe avec elle
  if (e.type === 'demolisseur') { for (const b of room.barricades || []) demoUnbar(b.tx); room.barricades = []; for (const b of room.broken || []) for (let k = 0; k < b.n; k++) room.grid[b.y][b.x + k] = 2; room.broken = []; } // l'arène redevient normale
  gainXp((e.mini ? 8 : e.boss ? 10 : e.elite ? 5 : EDEF[e.type].nest ? 2 : 1) * (famLv('naru') >= 1 && ctlTroll(e) ? 1.5 : 1)); // XP de l'arme tenue (Naru, famille Chat : ×1,5 sur un troll contrôlé ; ×2 avant le 11/12/2026, cumulé au ×1,5 du talent : Nv 5 dès le boss 1)
  if (P.collecte !== undefined) addCollecte(1);
  kitOnKill(e);
  if (P.weapon === 'batte' && e.lastFromPlayer && (P.stars || 0) < (WEAPONS.batte.maxStars || 5)) { P.stars = (P.stars || 0) + 1; floatText(cx(P), P.y - 30, '★'.repeat(P.stars), '#ffd93d', 14); if (P.stars >= (WEAPONS.batte.maxStars || 5)) policeHeli(); }
  if (P.weapon === 'multioutil' && P.beamT > 0 && e.lastFromPlayer && !e.boss) for (let k = 0; k < 2; k++) room.pickups.push({ kind: 'coin', x: cx(e), y: cy(e), vx: rand(-120, 120), vy: rand(-300, -150), w: 10, h: 10, t: 0 }); // Multi-outil : minage
  if (e.lastFromPlayer && !e.boss && !EDEF[e.type].nest) { // passifs d'arme à l'élimination
    if (hasPerk('cupide')) for (let i = 0; i <= Math.min(floorIdx, 2); i++) room.pickups.push({ kind: 'coin', x: cx(e), y: cy(e), vx: rand(-100, 100), vy: rand(-300, -150), w: 10, h: 10, t: 0 });
    if (hasPerk('vampire') && ++P.vampK % PK.vampN === 0 && P.hp < P.maxHp) { P.hp += 1; floatText(cx(P), P.y - 30, '+½ ♥ (Vampirique)', '#ff4757', 13); }
  }
  if (e.elite) eliteDown(e);
  burst(cx(e), cy(e), e.boss ? '#ffd93d' : '#c77dff', e.boss ? 60 : 14, e.boss ? 400 : 220, e.boss ? 7 : 4);
  const d = EDEF[e.type];
  const n = (room.type === 'boss' ? 0 : d.coin + (d.coin ? P.coinBonus : 0)) + (e.stolen || 0); // l'arnaqueur rend ce qu'il a volé ; les sbires d'un boss ne lâchent rien (pas de pluie de pièces en plein combat)
  for (let i = 0; i < n; i++) room.pickups.push({ kind: 'coin', x: cx(e) + rand(-8, 8), y: cy(e), vx: rand(-120, 120), vy: rand(-300, -150), w: 10, h: 10, t: 0 });
  if (e.type === 'slime') { // le slime se divise
    for (const sd of [-1, 1]) { const p = spawnEnemy(room, 'slimette', clamp(e.x + 5 + sd * 10, 40, RW - 60), e.y + 6); p.vx = sd * 180; p.vy = -320; p.t = 0.6; }
    floatText(cx(e), e.y - 20, 'Sploutch !', '#7bed9f', 13);
  }
  if (d.boom) { // il explose en mourant
    burst(cx(e), cy(e), '#7bed9f', 26, 300, 5); shake = Math.max(shake, 7);
    if (dist(cx(e), cy(e), cx(P), cy(P)) < d.boom) { hitFoe = e; damagePlayer(1, cx(e)); hitFoe = null; }
    floatText(cx(e), e.y - 18, 'BLURP !', '#7bed9f', 15);
  }
  if (P.figDrop && !e.boss && !EDEF[e.type].nest && Math.random() < 0.2) dropFig(cx(e), e.y + e.h); // VinsGecko : une figurine
  if (P.killDash) { P.dashes = P.maxDashes; P.dashCd = 0; } // Dubeys : dashs rechargés
  if (P.shatter && e.frozen > 0 && !e.boss) { // Foxyes : le troll gelé éclate
    const R = 75 * chaosK(); burst(cx(e), cy(e), '#a8e6ff', 22, 260, 4); floatText(cx(e), e.y - 20, 'CRAC !', '#74b9ff', 14); rings.push({ x: cx(e), y: cy(e), r: 8, max: R, col: '#a8e6ff', life: 0.3 });
    for (const o of room.enemies) if (o !== e && !o.dead && dist(cx(o), cy(o), cx(e), cy(e)) < R) { hurtEnemy(o, naruDmg() * 1.2, 0, true, true); if (!o.boss) o.frozen = Math.max(o.frozen || 0, 1); }
  }
  if (P.nuke && !e.boss && !EDEF[e.type].nest) { makePuddle(cx(e), e.y + e.h, naruDmg() * 0.45, 'nuke'); } // tchernobyl_7
  if (P.memes && !e.boss) {
    let best = null, bd = 400;
    for (const o of room.enemies) if (o !== e && !o.dead) { const dd = dist(cx(o), cy(o), cx(e), cy(e)); if (dd < bd) { bd = dd; best = o; } }
    if (best) { const a = Math.atan2(cy(best) - cy(e), cx(best) - cx(e)); bullets.push({ x: cx(e), y: cy(e), vx: Math.cos(a) * 380, vy: Math.sin(a) * 380, dmg: naruDmg() * 1.5, r: 8, life: 1.5, rot: 0, hits: new Set(), ally: true, meme: true, homing: true, txt: pick(['KEKW', 'sip', 'mouais', 'POG', 'BÈÈH']) }); }
  }
  if (!e.boss && !e.lastByAlly && Math.random() < HEART_DROP) room.pickups.push({ kind: 'heart', half: Math.random() < HALF_HEART, x: cx(e), y: cy(e), vx: 0, vy: -200, w: 14, h: 12, t: 0, fade: 20 }); // 3 % dans tous les modes, ¾ de demi-cœurs
  if (!e.boss && !EDEF[e.type].pack && !EDEF[e.type].nest && e.type !== 'slimette' && Math.random() < BIBITE_DROP) { room.pickups.push({ kind: 'bibite', x: cx(e), y: cy(e), vx: rand(-60, 60), vy: -280, w: 14, h: 16, t: 0 }); chat(pick(['UNE BIBIFFLE', 'la bibiffle de Bibite !!', 'ramasse la bibiffle'])); }
  if (!e.boss && !EDEF[e.type].pack && e.type !== 'slimette' && Math.random() < KEY_DROP * (P.unlucky ? 0.6 : 1)) { room.pickups.push({ kind: 'key', x: cx(e), y: cy(e), vx: rand(-60, 60), vy: -260, w: 18, h: 12, t: 0 }); chat(pick(['il a lâché une clé', 'une clé !!', 'ramasse la clé'])); }
  if (e.boss && !e.mini) {
    shake = 20; rumble(450, 1);
    showBanner('BOSS VAINCU !', pick(['Câlin de réconciliation.', 'Le chat explose de joie.', 'POGGERS dans le chat.']), '#ffd93d');
    chat('GGGGG', 'VinsGecko'); chat('incroyaaaaable', 'ChesterZedog'); chat('il a pas rush, respect', 'Lolaptite');
    if (floorIdx < levels.length - 1) { // power-up de talent : à prendre (E) ou à revendre sur Vinted (R maintenu)
      room.pedestals.push(makePedestal(W / 2 - 15, (ROWS - 1) * TILE, 'talent', 0));
      chat(pick(['un power-up !!', 'tu le prends ou Vinted ?', 'le talent va monter']));
    }
    if (floorIdx === 1 && runRar.seen < runRar.top) { // filet : la rareté de la partie n'est pas encore sortie, le boss la lâche
      const o = weaponOffer([P.weapon]); room.pedestals.push(makePedestal(W / 2 + 90, (ROWS - 1) * TILE, o.k, 0, runRar.top));
      chat(pick(['il a lâché une arme !', 'le boss drop du stuff', 'ça brille là']));
    }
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

// déplacement « fantôme » : file vers un point en ignorant le décor
function phaseToward(e, tx, ty, spd, dt) {
  const a = Math.atan2(ty - cy(e), tx - cx(e)), d2 = dist(cx(e), cy(e), tx, ty), v = Math.min(spd, d2 * 3);
  e.x = clamp(e.x + Math.cos(a) * v * dt, 32, RW - 32 - e.w); e.y = clamp(e.y + Math.sin(a) * v * dt, 32, H - 40 - e.h);
  e.dir = tx > cx(e) ? 1 : -1;
}
const inWall = e => solid(Math.floor(cx(e) / TILE), Math.floor(cy(e) / TILE));
// pousse Naru horizontalement (vent, aspiration) sans le faire entrer dans un mur
function pushPlayer(dx) {
  const nx = P.x + dx, tx = Math.floor((dx > 0 ? nx + P.w : nx) / TILE);
  for (let ty = Math.floor(P.y / TILE); ty <= Math.floor((P.y + P.h - 1) / TILE); ty++) if (solid(tx, ty)) return;
  P.x = clamp(nx, 0, RW - P.w);
}
function enemyShoot(x, y, tx, ty, spd, kind = 'orb', extra = {}) {
  const a = Math.atan2(ty - y, tx - x);
  ebullets.push(Object.assign({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 7, kind, life: 4, g: 0, rot: 0 }, extra));
}

// ---------- briques de comportement partagées par les trolls ----------
function aiPatrol(e, dt, F, spd) { // marche, fait demi-tour aux murs et au bord du vide
  e.vx = e.dir * spd; moveBody(e, dt, F.grav);
  if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1;
}
function aiCharge(e, dt, F, walk, speed, range, dur, hop = 0) { // patrouille, se fige (annonce), puis fonce
  const px = cx(P), ex = cx(e);
  if (e.st === 'idle') {
    e.vx = e.dir * walk;
    if (e.t <= 0 && Math.abs(cy(P) - cy(e)) < 60 && Math.abs(px - ex) < range) { e.st = 'tele'; e.t = 0.45; e.dir = Math.sign(px - ex) || 1; e.say = pick(EDEF[e.type].say); e.sayLife = 1; }
  } else if (e.st === 'tele') { e.vx = 0; if (e.t <= 0) { e.st = 'charge'; e.t = dur; if (hop && e.onGround) e.vy = -hop; } }
  else { e.vx = e.dir * speed; if (e.t <= 0 || e.hitWall) { e.st = 'idle'; e.t = rand(1.2, 1.8); } }
  moveBody(e, dt, F.grav);
  if (e.st === 'idle' && (e.hitWall || (e.onGround && !groundAhead(e)))) e.dir *= -1;
}
function aiHop(e, dt, F, cd, vx, vy) { // bonds successifs vers Naru
  if (e.onGround) { e.vx *= 0.75; if (e.t <= 0) { e.t = rand(cd[0], cd[1]); e.dir = Math.sign(cx(P) - cx(e)) || 1; e.vx = e.dir * rand(vx[0], vx[1]); e.vy = -rand(vy[0], vy[1]); } }
  moveBody(e, dt, F.grav);
}
function aiDive(e, dt, hover, spd, h) { // plane au-dessus de Naru, puis pique sur lui
  const px = cx(P), py = cy(P), ex = cx(e), ey = cy(e);
  if (e.st === 'idle') {
    const tx = px + Math.sin(e.anim * 0.8 + e.hx) * 70, ty = py - h, d2 = dist(ex, ey, tx, ty), a = Math.atan2(ty - ey, tx - ex), sp = Math.min(hover, d2 * 2);
    e.x += Math.cos(a) * sp * dt; e.y += Math.sin(a) * sp * dt;
    if (e.t <= 0 && d2 < 100) { e.st = 'tele'; e.t = 0.45; }
  } else if (e.st === 'tele') {
    if (e.t <= 0) { const a = Math.atan2(py - ey, px - ex); e.vx = Math.cos(a) * spd; e.vy = Math.sin(a) * spd; e.st = 'dive'; e.t = 0.9; e.say = pick(EDEF[e.type].say); e.sayLife = 0.8; }
  } else {
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.t <= 0 || e.y > H - 70 || e.x < 35 || e.x > RW - 60) { e.st = 'idle'; e.t = rand(1.5, 2.5); }
  }
  e.x = clamp(e.x, 32, RW - 32 - e.w); e.y = clamp(e.y, 32, H - 60); e.dir = px > ex ? 1 : -1;
}
function lob(e, n, kind, extra = {}) { // tir en cloche vers Naru
  const ex = cx(e), px = cx(P);
  for (let i = 0; i < n; i++) ebullets.push(Object.assign({ x: ex, y: e.y + 4, vx: clamp((px - ex) / 0.85, -420, 420) + (i - (n - 1) / 2) * 70, vy: -390, r: 7, kind, life: 3.5, g: 650, rot: 0 }, extra));
}
const aliveCount = (type) => room.enemies.filter(o => !o.dead && (!type || o.type === type)).length;

// ---------- attaques de boss en plus selon la difficulté ----------
// Normal débloque la 1re attaque de la liste, « Lolaptite énervée » les deux.
const groundY = t => (ROWS - 1) * TILE - EDEF[t].h - 2;
function bossSummon(e, t, n, line, cap = 5) {
  if (aliveCount() >= cap) return false;
  for (let k = 0; k < n; k++) { const sx = (k % 2 ? 1 : -1) * (60 + k * 30); spawnEnemy(room, t, clamp(cx(e) + sx, 60, W - 90), EDEF[t].fly ? clamp(cy(e) + rand(-30, 40), 60, H - 140) : groundY(t)); }
  e.say = line; e.sayLife = 1.3; return true;
}
function bossRain(kind, n, extra = {}) { for (let k = 0; k < n; k++) ebullets.push(Object.assign({ x: rand(50, W - 50), y: TILE + 8, vx: 0, vy: 40, r: 9, kind, life: 4, g: 650, rot: 0, wait: 0.5 + k * 0.13 }, extra)); }
function bossRing(e, kind, n, spd, extra = {}) { for (let k = 0; k < n; k++) { const a = k * Math.PI * 2 / n + e.anim; ebullets.push(Object.assign({ x: cx(e), y: cy(e), vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 7, kind, life: 3.5, g: 0, rot: 0 }, extra)); } }
function bossWave(e, txt, col, slow, icon, msg, max = 260) { room.hazards.push({ kind: 'onde', x: cx(e), y: cy(e), r: 10, max, hit: false, col, txt, slow, icon, msg }); }
const BOSS_EXTRA = {
  lolap: [
    e => { bossWave(e, 'TIMEOUT', '#a29bfe', 1.8, '⏱️', 'Timeout de 10 minutes !', 280); e.say = 'TIMEOUT !'; e.sayLife = 1.2; e.t = 1.4; },
    e => { bossRain('hammer', 9); e.say = 'Mode lent activé. Les marteaux, eux, non.'; e.sayLife = 1.5; e.t = 1.8; chat('elle a activé le mode lent', 'Valentin'); },
  ],
  leviathan: [
    e => { bossRing(e, 'bubble', 14, 190, { r: 8, g: -30 }); e.say = 'TOURBILLON'; e.sayLife = 1; e.t = 1.8; },
    e => { if (!bossSummon(e, 'mine', 3, 'Cadeau : des mines !')) bossRing(e, 'bubble', 10, 220); e.t = 2; },
  ],
  julien: [
    e => { for (let k = -2; k <= 2; k++) { const a = Math.atan2(cy(P) - cy(e), cx(P) - cx(e)) + k * 0.18; ebullets.push({ x: cx(e), y: e.y, vx: Math.cos(a) * 250, vy: Math.sin(a) * 250, r: 7, kind: 'text', txt: '!honteux', life: 3, g: 0, rot: 0 }); } e.say = '!honteux !honteux !honteux'; e.sayLife = 1.3; e.t = 1.3; },
    e => { if (!bossSummon(e, 'wasave', 1, 'Je t\'ai ramené mon coéquipier.', 4)) bossRain('debris', 6); e.t = 2; chat('2v1 ?? !honteux', 'Lolaptite'); },
  ],
  xeno: [
    e => { lob(e, 3, 'acid'); e.say = '*crache de l\'acide*'; e.sayLife = 1; e.t = 1.2; },
    e => { if (!bossSummon(e, 'calinvisage', 2, 'SKREE ! (des petits câlins)')) lob(e, 3, 'acid'); e.t = 1.8; },
  ],
  soleil: [
    e => { bossRain('flare', 10, { r: 8, g: 420 }); e.say = 'Pluie de météores !'; e.sayLife = 1.3; e.t = 1.8; },
    e => { if (!bossSummon(e, 'baudroie', 1, 'Une baudroie s\'est perdue dans la boucle.', 4)) bossRain('flare', 8); e.t = 2; },
  ],
  zato: [
    e => { for (let k = 0; k < 5; k++) ebullets.push({ x: cx(e), y: e.y + 10, vx: (e.dir || 1) * (200 + k * 30), vy: -60 + k * 30, r: 8, kind: 'ticket', txt: pick(['BIP', '14 298 ¤', 'TVA', 'FRAIS']), life: 3, g: 0, rot: 0 }); e.say = 'Ton ticket de caisse !'; e.sayLife = 1.3; e.t = 1.3; },
    e => { if (!bossSummon(e, 'caddie', 1, 'Rayon 3, un caddie pour toi !', 4)) bossRain('coinrain', 8); e.t = 1.8; },
  ],
  peintresse: [
    e => { bossRing(e, 'paint', 12, 200, { col: '#c77dff' }); e.say = 'Éclaboussure !'; e.sayLife = 1; e.t = 1.6; },
    e => { if (!bossSummon(e, 'mime', 1, 'Mon mime va t\'enfermer.', 4)) bossRing(e, 'paint', 10, 180, { col: '#ff6b6b' }); bossSummon(e, 'pinceau', 1, 'Mon mime et mon pinceau !', 5); e.t = 2.2; },
  ],
  demolisseur: [
    e => { lob(e, 3, 'acid'); e.say = '*BLEURGH*'; e.sayLife = 1; e.t = 1.3; },
    e => { if (!bossSummon(e, 'chienz', 2, 'Au pied ! Enfin… attaque !')) lob(e, 4, 'acid'); e.t = 1.8; },
  ],
  pooorc: [
    e => { if (!bossSummon(e, 'cochonnet', 2, 'Mes porcelets ! GROUIK !')) bossRain('egg', 8, { r: 7 }); e.t = 1.6; },
    e => { bossRain('egg', 10, { r: 7 }); e.say = 'Les poules sont en grève : pluie d\'œufs !'; e.sayLife = 1.4; e.t = 1.8; },
  ],
  faucheuse: [
    e => { bossRing(e, 'text', 10, 170, { txt: 'BOUH' }); e.say = 'BOUH !'; e.sayLife = 1; e.t = 1.6; },
    e => { if (!bossSummon(e, 'incendie', 2, 'Quelqu\'un a laissé la poêle sur le feu…')) bossRing(e, 'ember', 10, 180, { r: 5 }); e.t = 2; },
  ],
  pharaon: [
    e => { bossWave(e, 'SABLE', '#e1b12c', 1.8, '🏜️', 'Tempête de sable !', 300); e.say = 'Tempête de sable !'; e.sayLife = 1.2; e.t = 1.4; },
    e => { if (!bossSummon(e, 'momie', 2, 'Debout, mes momies !')) bossRain('debris', 7); e.t = 2; },
  ],
  rex: [
    e => { groundWaves(e, 420); bossRain('rock', 6); e.say = 'COUP DE QUEUE !'; e.sayLife = 1.1; e.t = 1.4; shake = 8; },
    e => { if (!bossSummon(e, 'raptor', 1, 'Ma meute arrive.', 4)) bossRain('rock', 7); e.t = 1.8; },
  ],
};
// le boss est-il entre deux attaques (prêt à en lancer une) ?
const BOSS_READY = { julien: e => e.st === 'idle', leviathan: e => e.st === 'idle', xeno: e => e.st === 'prowl', soleil: () => true, peintresse: e => e.turn === 'elle', faucheuse: () => true };
// TEMPS DE RÉACTION (12/12/2026) : seule différence entre les modes. Quand un monstre programme sa prochaine décision (e.t remonte)
// en restant dans un état « prêt » (il marche, plane, rôde, attend…), on décale ce délai de D().react secondes : +½ s en Facile,
// −½ s en Lolaptite énervée, sans descendre sous REACT_MIN. Les états d'attaque (annonce « tele », charge, plongeon…) ne sont pas
// touchés : on voit venir les coups de la même façon dans tous les modes. tk : vitesse de e.t (nervosité), pour parler en vraies secondes.
const REACT_MIN = 0.15;
const READY_ST = new Set(['idle', 'walk', 'hover', 'fly', 'prowl', 'fight']);
const isReady = e => BOSS_READY[e.type] ? BOSS_READY[e.type](e) : !e.st || READY_ST.has(e.st);
function reactShift(e, t0, tk) {
  const r = D().react; if (!r || !(e.t > t0 + 1e-6) || !isReady(e)) return;
  e.t = Math.max(REACT_MIN * tk, e.t + r * tk);
}
function bossExtra(e) {
  const list = BOSS_EXTRA[e.type]; if (!list || e.t > 0) return;
  if (!(BOSS_READY[e.type] || (b => b.st === 'idle'))(e)) return;
  if (Math.random() < 0.15) list[0](e); // 15 % des attaques remplacées par l'attaque bonus, dans tous les modes (12/12/2026 : comme l'ancien Normal)
}

let decoy = null; // Tango : double de Naru qui attire les trolls
function updateEnemy(e, dt) {
  if (e.mole) { moleTick(e, dt); return; } // Tape-troll
  if (e.fun === 'sus') { susTick(e, dt); return; } // Qui est l'imposteur ?
  if (e.fun === 'keeper') { keeperTick(e, dt); return; } // Croquette League
  if (e.fun === 'def') { defTick(e, dt); return; } // Défends le PC
  if (e.fun === 'pinata') { pinataTick(e, dt); return; } // Troll piñata
  if (e.markT > 0) e.markT -= dt;
  if (e.burnT > 0) { // brûlure : dégâts par paliers de 0,5 s
    e.burnT -= dt; e.burnAcc = (e.burnAcc || 0) + dt;
    if (Math.random() < 0.3) particles.push({ x: e.x + rand(0, e.w), y: e.y + rand(0, e.h * 0.6), vx: rand(-20, 20), vy: rand(-90, -40), life: 0.4, max: 0.4, col: pick(['#ff7f50', '#ffd93d', '#ff4757']), size: 3 });
    if (e.burnAcc >= 0.5) { e.burnAcc -= 0.5; const d = e.burnDps * 0.5; floatText(cx(e) + rand(-6, 6), e.y - 6, Math.round(d * 10) / 10, '#ff9f43', 11); hurtEnemy(e, d, 0, false, true); if (e.dead) return; }
  }
  const F = LV();
  if (EDEF[e.type].nest) { nestTick(e, dt); return; }
  if (EDEF[e.type].target) { targetTick(e, dt); return; }
  if (e.flung) { flungTick(e, dt, F); return; } // Canon de propulsion
  if (e.angryT > 0) { angryTick(e, dt, F); return; } // Plumbob : en crise
  if (e.sleepT > 0) e.sleepT -= dt; // Arbalète tranquillisante
  if (e.sheepT > 0 || e.danceT > 0 || (e.sleepT > 0 && !e.boss)) { // mouton (Valentin), danse (ChesterZedog) ou endormi : inoffensif, immobile
    e.sheepT = Math.max(0, (e.sheepT || 0) - dt); e.danceT = Math.max(0, (e.danceT || 0) - dt); e.anim += dt; e.flash -= dt;
    if (!EDEF[e.type].fly) { e.vx = 0; moveBody(e, dt, F.grav); }
    return;
  }
  if (e.frozen > 0) { e.frozen -= dt; if (overlap(P, e) && !demolish(e) && !stomp(e)) damagePlayer(1, cx(e)); return; }
  const sm = e.slow > 0 ? 0.5 : 1; e.slow -= dt;
  dt *= sm * foeK();
  e.flash -= dt; e.buffT = Math.max(0, (e.buffT || 0) - dt);
  const tk = D().aggr * depth(e.boss ? 'bossAggr' : 'aggr') * (e.buffT > 0 ? 1.6 : 1) * (e.boss && !e.mini && e.type !== 'pooorc' ? BOSS_CALM[diffIdx] : 1); // vitesse de e.t
  e.t -= dt * tk; e.anim += dt;
  const t0 = e.t; // pour repérer la prochaine décision programmée pendant cette image (reactShift)
  const dk = decoy && !e.boss, px = dk ? decoy.x : cx(P), py = dk ? decoy.y : cy(P), ex = cx(e), ey = cy(e); // dk : les trolls visent le double de Tango
  const d = EDEF[e.type];
  if (d.say && !e.boss) { e.sayT -= dt; if (e.sayT <= 0) { e.say = pick(d.say); e.sayLife = 1.6; e.sayT = rand(4, 9); } }
  e.sayLife -= dt;
  if (e.boss && !e.mini) bossExtra(e); // attaques en plus en Normal et en Lolaptite énervée
  if (e.elite) eliteTick(e, dt);
  if (e.diver && !e.diving) { // volant qui pique : de temps en temps, il fond sur Naru depuis le haut
    e.diveCd = (e.diveCd === undefined ? rand(2, 4) : e.diveCd) - dt;
    if (e.diveCd <= 0 && Math.abs(px - ex) < 300 && ey < py - 50) { e.diving = 'warn'; e.diveT = 0.55; }
  }

  if (e.sniper || e.diving) traitTick(e, dt, F, px, py, ex, ey);
  else switch (e.type) {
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
    case 'chocolatine': { // gros bonds ; à l'atterrissage, des miettes de débat roulent au sol
      const wasAir = !e.onGround;
      if (e.onGround) { e.vx *= 0.8; if (e.t <= 0) { e.t = rand(0.9, 1.6); e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * rand(140, 200); e.vy = F.water ? -380 : -560; } }
      moveBody(e, dt, F.grav, F.water ? 260 : 900);
      if (wasAir && e.onGround) for (const sd of [-1, 1]) ebullets.push({ x: ex, y: e.y + e.h - 5, vx: sd * 210, vy: 0, r: 5, kind: 'miette', life: 0.7, g: 0, rot: 0 });
      break;
    }
    // --- Narubar ---
    case 'banni': { // fantôme : traverse les murs, puis réapparaît dans ton dos avec un nouveau compte
      if (e.tp) { // il réapparaît dans ton dos… mais on le voit venir : silhouette annoncée pendant 0,9 s
        e.tp.t -= dt;
        if (e.tp.t <= 0) { e.x = e.tp.x; e.y = e.tp.y; e.hx = e.x; e.hy = e.y; e.tp = null; e.intangible = false; e.spawnT = 0.5; burst(cx(e), cy(e), '#dfe6e9', 14, 180); e.say = 'Nouveau compte !'; e.sayLife = 1.3; e.shootT = 0.7; }
        break;
      }
      if (e.shootT > 0 && (e.shootT -= dt) <= 0) enemyShoot(ex, ey, px, py, 200, 'text', { txt: 'UNBAN ?' }); // il tire un peu après être apparu
      e.spawnT = Math.max(0, (e.spawnT || 0) - dt);
      phaseToward(e, px, py, 55, dt);
      if (e.t <= 0 && dist(ex, ey, px, py) < 260) {
        e.t = rand(3.5, 4.5); burst(ex, ey, '#dfe6e9', 10, 150);
        const sd = Math.sign(ex - px) || 1;
        e.tp = { t: 0.9, x: clamp(px - sd * 140 - e.w / 2, 32, RW - 32 - e.w), y: clamp(py - 50, 40, H - 80) }; e.intangible = true;
        floatText(ex, ey - 16, '*déconnexion*', '#dfe6e9', 11);
      }
      break;
    }
    // --- Abysses ---
    case 'crabe': { // court de côté, s'arrête et claque des pinces (bulles)
      if (e.st === 'idle') { e.vx = e.dir * 150; if (e.t <= 0) { e.st = 'snap'; e.t = 0.6; e.say = pick(d.say); e.sayLife = 1; } }
      else { e.vx = 0; if (e.t <= 0) { for (const sd of [-1, 1]) ebullets.push({ x: ex, y: e.y, vx: sd * 150, vy: -220, r: 7, kind: 'bubble', life: 3, g: 120, rot: 0 }); e.st = 'idle'; e.t = rand(1.5, 2.5); e.dir = Math.sign(px - ex) || 1; } }
      moveBody(e, dt, F.grav, F.water ? 260 : 900);
      if (e.st === 'idle' && (e.hitWall || (e.onGround && !groundAhead(e)))) e.dir *= -1;
      break;
    }
    case 'anguille': { // ondule à travers le décor, puis décharge à gauche et à droite
      if (!e.vx) e.vx = e.dir * 120;
      e.x += e.vx * dt; e.y = clamp(e.hy + Math.sin(e.anim * 2.5) * 40, 40, H - 60);
      if (e.x < 40 || e.x > RW - 40 - e.w) { e.vx = -e.vx; e.x = clamp(e.x, 40, RW - 40 - e.w); }
      e.dir = Math.sign(e.vx) || 1;
      if (e.st === 'idle' && e.t <= 0 && dist(ex, ey, px, py) < 380) { e.st = 'tele'; e.t = 0.6; }
      else if (e.st === 'tele' && e.t <= 0) { for (const sd of [-1, 1]) ebullets.push({ x: ex, y: ey, vx: sd * 260, vy: 0, r: 6, kind: 'zap', life: 2, g: 0, rot: 0 }); e.st = 'idle'; e.t = rand(2.5, 3.5); }
      break;
    }
    case 'mine': { // dérive vers toi, s'arme et explose (sans laisser de pièces)
      if (e.st === 'idle') {
        const a = Math.atan2(py - ey, px - ex); e.x += Math.cos(a) * 38 * dt; e.y += Math.sin(a) * 38 * dt;
        if (dist(ex, ey, px, py) < 75) { e.st = 'armed'; e.t = 0.8; e.say = 'bip bip bip'; e.sayLife = 0.8; }
      } else if (e.t <= 0) { burst(ex, ey, '#ff9f43', 30, 300, 5); shake = 8; if (dist(ex, ey, px, py) < 95) damagePlayer(2, ex); e.dead = true; }
      break;
    }
    // --- Arène ---
    case 'ballonfou': { // rebondit partout à vitesse constante, comme un logo de mise en veille
      if (!e.vx && !e.vy) { const a = rand(0, Math.PI * 2); e.vx = Math.cos(a) * 190; e.vy = Math.sin(a) * 190; }
      const sp = Math.hypot(e.vx, e.vy) || 1; e.vx *= 190 / sp; e.vy *= 190 / sp; if (Math.abs(e.vy) < 50) e.vy = 50 * (Math.sign(e.vy) || 1);
      const nx = e.x + e.vx * dt, ny = e.y + e.vy * dt;
      if (nx < TILE || nx + e.w > RW - TILE || solid(Math.floor((e.vx > 0 ? nx + e.w : nx) / TILE), Math.floor(cy(e) / TILE))) e.vx = -e.vx; else e.x = nx;
      if (ny < TILE || ny + e.h > H - TILE || solid(Math.floor(cx(e) / TILE), Math.floor((e.vy > 0 ? ny + e.h : ny) / TILE))) e.vy = -e.vy; else e.y = ny;
      e.rot = (e.rot || 0) + dt * 4 * Math.sign(e.vx);
      break;
    }
    case 'supporter': { // la ola roule au sol vers toi… et motive les trolls autour (synergie)
      e.vx = 0; moveBody(e, dt, F.grav); e.dir = Math.sign(px - ex) || 1;
      if (e.onGround && Math.random() < 0.02) e.vy = -260;
      if (e.t <= 0 && Math.abs(px - ex) < 420) {
        e.t = rand(2.6, 3.4); e.say = pick(d.say); e.sayLife = 1.1;
        ebullets.push({ x: ex, y: e.y + e.h - 10, vx: e.dir * 230, vy: 0, r: 10, kind: 'wave', life: 2.2, g: 0, rot: 0 });
        for (const o of room.enemies) if (o !== e && !o.boss && dist(cx(o), cy(o), ex, ey) < 280) { o.buffT = 3; floatText(cx(o), o.y - 12, 'motivé !', '#ffd93d', 11); }
      }
      break;
    }
    // --- Refuge de la SPA ---
    case 'aspirateur': { // aspire Naru vers lui… et avale tes Narouuuz au passage
      if (e.st === 'idle') { e.vx = (Math.sign(px - ex) || 1) * 45; if (e.t <= 0 && Math.abs(px - ex) < 340) { e.st = 'suck'; e.t = 1.5; e.say = 'VROUUUM'; e.sayLife = 1.3; } }
      else {
        e.vx = 0;
        if (Math.abs(px - ex) < 340 && Math.abs(py - ey) < 90) pushPlayer(-(Math.sign(px - ex) || 1) * 150 * dt);
        for (const pk of room.pickups) if (pk.kind === 'coin' && !pk.dead && dist(pk.x, pk.y, ex, ey) < 260) { pk.x += (ex - pk.x) * 2 * dt; pk.y += (ey - pk.y) * 2 * dt; if (dist(pk.x, pk.y, ex, ey) < 18) { pk.dead = true; e.stolen = (e.stolen || 0) + 1; } }
        if (e.t <= 0) { e.st = 'idle'; e.t = rand(2.5, 3.5); }
      }
      moveBody(e, dt, F.grav); e.dir = Math.sign(px - ex) || 1;
      break;
    }
    // --- PC en carton ---
    // --- Ferme de Monsieur Pooorc ---
    case 'poule': { // vole au-dessus de toi et pond des œufs
      const tx = px + Math.sin(e.anim * 0.7) * 120, ty = Math.max(70, py - 170);
      e.x += clamp(tx - ex, -1, 1) * 110 * dt; e.y += clamp(ty - ey, -1, 1) * 80 * dt; e.dir = px > ex ? 1 : -1;
      if (e.t <= 0 && Math.abs(px - ex) < 120) { e.t = rand(1.3, 2); ebullets.push({ x: ex, y: e.y + e.h, vx: 0, vy: 40, r: 7, kind: 'egg', life: 3, g: 700, rot: 0 }); e.say = pick(d.say); e.sayLife = 0.9; }
      break;
    }
    case 'mouche': case 'scarabee': { // essaim qui bourdonne vers toi à travers tout
      const a = Math.atan2(py - ey, px - ex) + Math.sin(e.anim * 7 + e.hx) * 1.2;
      e.x = clamp(e.x + Math.cos(a) * 120 * dt, 32, RW - 32 - e.w); e.y = clamp(e.y + Math.sin(a) * 120 * dt, 32, H - 50);
      break;
    }
    case 'cochonnet': { // trottine, puis bondit sur toi
      if (e.onGround) {
        if (e.st === 'leap') { e.st = 'idle'; e.t = rand(1.2, 2); }
        e.vx = e.dir * 110;
        if (e.hitWall || !groundAhead(e)) e.dir *= -1;
        if (e.t <= 0 && Math.abs(px - ex) < 260) { e.st = 'leap'; e.dir = Math.sign(px - ex) || 1; e.vx = clamp((px - ex) * 1.3, -380, 380); e.vy = F.water ? -380 : -520; e.say = pick(d.say); e.sayLife = 1; }
      }
      moveBody(e, dt, F.grav);
      break;
    }
    case 'epouvantail': { // lâche des corbeaux qui te suivent
      e.vx = 0; moveBody(e, dt, F.grav); e.dir = Math.sign(px - ex) || 1;
      if (e.t <= 0 && dist(ex, ey, px, py) < 420) { e.t = rand(3.5, 4.5); for (const sd of [-1, 1]) ebullets.push({ x: ex + sd * 10, y: e.y + 8, vx: sd * 120, vy: -160, r: 8, kind: 'corbeau', life: 3.5, g: 0, rot: 0 }); e.say = pick(d.say); e.sayLife = 1.2; }
      break;
    }
    // --- Brocante de Zato ---
    case 'caddie': { // accélère vers toi mais n'arrive pas à freiner
      e.vx = clamp(e.vx + (Math.sign(px - ex) || 1) * 380 * dt, -340, 340);
      const hitDir = e.vx; moveBody(e, dt, F.grav);
      if (e.hitWall) { e.vx = -Math.sign(hitDir) * 200; shake = Math.max(shake, 3); }
      e.dir = e.vx >= 0 ? 1 : -1;
      if (Math.abs(e.vx) > 280 && Math.random() < 0.3) particles.push({ x: ex - e.dir * 16, y: e.y + e.h - 2, vx: -e.dir * 60, vy: -40, life: 0.25, max: 0.25, col: '#ffd93d', size: 3 });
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
    case 'meduse': {
      e.x = e.hx + Math.sin(e.anim * 0.8) * 50; e.y = e.hy + Math.sin(e.anim * 2) * 14;
      if (e.st === 'idle' && e.t <= 0) { e.st = 'tele'; e.t = 0.8; }
      else if (e.st === 'tele' && e.t <= 0) { e.st = 'zap'; e.t = 0.9; }
      else if (e.st === 'zap') { if (dist(ex, ey, px, py) < 70) damagePlayer(1, ex); if (e.t <= 0) { e.st = 'idle'; e.t = rand(2, 3); } }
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
    // --- Station Sébastopoubelle ---
    case 'joe': { // androïde « serviable » : avance sans jamais courir, se relève une fois
      if (e.st === 'down') { e.vx = 0; moveBody(e, dt, F.grav); if (e.t <= 0) { e.st = 'idle'; e.t = 1; } break; }
      e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * (e.revived ? 75 : 50);
      if (e.onGround && !groundAhead(e)) e.vx = 0;
      moveBody(e, dt, F.grav);
      if (e.t <= 0 && dist(ex, ey, px, py) < 320) { e.t = rand(2.6, 3.4); enemyShoot(ex, e.y + 8, px, py, 170, 'text', { txt: pick(['CALME', 'RESTEZ CALME', 'NE COUREZ PAS']) }); }
      break;
    }
    case 'calinvisage': { // petites pattes, grand saut au visage
      if (e.onGround) {
        e.vx *= 0.7;
        if (e.t <= 0 && dist(ex, ey, px, py) < 330) { e.t = rand(1.3, 1.9); e.dir = Math.sign(px - ex) || 1; e.vx = clamp((px - ex) * 1.6, -420, 420); e.vy = -470; e.say = pick(d.say); e.sayLife = 0.8; }
        else if (e.t <= 0) { e.t = 0.6; e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * 120; e.vy = -200; }
      }
      moveBody(e, dt, F.grav);
      break;
    }
    case 'paniqueur': { // court dans tous les sens et tire au hasard
      if (Math.random() < dt * 0.8) e.dir *= -1;
      aiPatrol(e, dt, F, 150);
      if (e.t <= 0 && dist(ex, ey, px, py) < 420) {
        e.t = rand(2.2, 3); e.say = pick(d.say); e.sayLife = 1;
        for (let k = 0; k < 5; k++) { const a = Math.atan2(py - ey, px - ex) + rand(-0.9, 0.9); ebullets.push({ x: ex, y: ey - 4, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, r: 5, kind: 'orb', life: 2.5, g: 0, rot: 0 }); }
      }
      break;
    }
    case 'queue': { // dans les conduits du plafond : suit Naru, puis la queue plonge
      const top = 42;
      if (e.st === 'idle') { e.x += clamp(px - ex, -1, 1) * 110 * dt; e.y += (top - e.y) * 3 * dt; if (e.t <= 0 && Math.abs(px - ex) < 40) { e.st = 'tele'; e.t = 0.55; e.say = '*clac*'; e.sayLife = 0.6; } }
      else if (e.st === 'tele') { if (e.t <= 0) e.st = 'stab'; }
      else if (e.st === 'stab') { e.y += 620 * dt; if (e.y > py - 10 || e.y > H - 90) e.st = 'back'; }
      else { e.y -= 260 * dt; if (e.y <= top) { e.y = top; e.st = 'idle'; e.t = rand(1.6, 2.4); } }
      e.x = clamp(e.x, 32, RW - 32 - e.w);
      break;
    }
    case 'camera': { // caméra de sécurité : repère Naru et alerte les trolls du coin
      e.x = e.hx + Math.sin(e.anim * 0.5) * 30; e.y = e.hy; e.dir = px > ex ? 1 : -1;
      if (e.t <= 0 && dist(ex, ey, px, py) < 340) {
        e.t = rand(2.8, 3.6); e.say = 'Intrus détecté'; e.sayLife = 1.2; enemyShoot(ex, ey, px, py, 270, 'laser');
        for (const o of room.enemies) if (o !== e && !o.boss && dist(cx(o), cy(o), ex, ey) < 320) { o.buffT = 3; floatText(cx(o), o.y - 12, 'alerte !', '#ff4757', 11); }
      }
      break;
    }
    // --- Âtrebois ---
    case 'baudroie': { // aveugle : elle dérive… et fonce sur le bruit (Naru qui court, dashe ou tire)
      const loud = Math.abs(P.vx) > 200 || P.dashT > 0 || P.fireCd > 0;
      if (e.st === 'idle') {
        e.x = clamp(e.x + Math.sin(e.anim * 0.6 + e.hx) * 30 * dt, 32, RW - 32 - e.w); e.y = e.hy + Math.sin(e.anim) * 10; e.dir = px > ex ? 1 : -1;
        if (loud && e.t <= 0 && dist(ex, ey, px, py) < 380) { e.st = 'tele'; e.t = 0.5; e.say = 'Je t\'entends…'; e.sayLife = 1; }
      } else if (e.st === 'tele') { if (e.t <= 0) { const a = Math.atan2(py - ey, px - ex); e.vx = Math.cos(a) * 430; e.vy = Math.sin(a) * 430; e.st = 'charge'; e.t = 0.8; } }
      else { e.x = clamp(e.x + e.vx * dt, 32, RW - 32 - e.w); e.y = clamp(e.y + e.vy * dt, 32, H - 60); e.dir = e.vx >= 0 ? 1 : -1; if (e.t <= 0) { e.st = 'idle'; e.t = rand(1.5, 2.5); e.hy = e.y; } }
      break;
    }
    case 'navette': { // la navette pilotée par Naru : vol approximatif, puis atterrissage… sur le nez
      if (e.st !== 'crash') {
        e.x = clamp(e.x + e.dir * 130 * dt, 32, RW - 32 - e.w); e.y = e.hy + Math.sin(e.anim * 3) * 22;
        if (e.x <= 32 || e.x >= RW - 32 - e.w) e.dir *= -1;
        if (e.t <= 0 && Math.abs(px - ex) < 170 && py > ey) { e.st = 'crash'; e.vx = clamp((px - ex) * 1.5, -260, 260); e.vy = 100; e.say = pick(['Atterrissage manuel !', 'Je gère !', 'Oups']); e.sayLife = 1; }
      } else {
        e.vy += 900 * dt; e.x += e.vx * dt; e.y += e.vy * dt; e.rot = (e.rot || 0) + dt * 8;
        if (solid(Math.floor(ex / TILE), Math.floor((e.y + e.h) / TILE)) || e.y > H - 40) {
          burst(ex, ey, '#ff9f43', 26, 280, 5); shake = Math.max(shake, 7);
          if (dist(ex, ey, px, py) < 90) damagePlayer(1, ex);
          floatText(ex, e.y - 10, 'FACEPLANT', '#ff9f43', 15); killEnemy(e);
        }
      }
      break;
    }
    case 'rotisseur': { // fait griller des guimauves… et te les lance, enflammées
      e.vx = 0; moveBody(e, dt, F.grav); e.dir = Math.sign(px - ex) || 1;
      if (e.t <= 0 && dist(ex, ey, px, py) < 460) { e.t = rand(2, 2.8); lob(e, 2, 'marsh'); e.say = pick(d.say); e.sayLife = 1; }
      break;
    }
    case 'matiere': { // matière fantôme : presque invisible, elle dérive vers toi à travers tout
      phaseToward(e, px, py, 42, dt);
      break;
    }
    case 'lune': { // tourne autour de son point… et te repousse : elle veut pas
      e.oa = (e.oa === undefined ? rand(0, 6) : e.oa) + dt * 1.2;
      e.x = clamp(e.hx + Math.cos(e.oa) * 70, 32, RW - 32 - e.w); e.y = clamp(e.hy + Math.sin(e.oa) * 40, 40, H - 80);
      if (e.st === 'idle' && e.t <= 0 && dist(ex, ey, px, py) < 260) { e.st = 'push'; e.t = 0.9; e.say = 'Elle veut pas !'; e.sayLife = 1.2; }
      else if (e.st === 'push') {
        if (dist(ex, ey, px, py) < 280) pushPlayer((Math.sign(px - ex) || 1) * 260 * dt);
        if (e.t <= 0) { e.st = 'idle'; e.t = rand(2.4, 3.2); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, r: 6, kind: 'rock', life: 2.5, g: 0, rot: 0 }); } }
      }
      break;
    }
    // --- Supermarché de Zato ---
    case 'yaourt': aiHop(e, dt, F, [0.6, 1.1], [100, 180], [380, 520]); break;
    case 'voleur': { // ramasse tes Narouuuz tombés, t'en pique au contact, puis file
      const coin = room.pickups.find(pk => pk.kind === 'coin' && !pk.dead && pk.t > 0.5 && Math.abs(pk.x - ex) < 350 && Math.abs(pk.y - ey) < 80);
      if (e.flee > 0) { e.flee -= dt; e.dir = Math.sign(ex - px) || 1; }
      else if (coin) { e.dir = Math.sign(coin.x - ex) || 1; if (dist(coin.x, coin.y, ex, ey) < 22) { coin.dead = true; e.stolen = (e.stolen || 0) + 1; e.say = 'Free money !'; e.sayLife = 0.9; } }
      else e.dir = Math.sign(px - ex) || 1;
      e.vx = e.dir * (e.flee > 0 ? 190 : 120);
      if (e.onGround && !groundAhead(e)) e.vy = -480;
      moveBody(e, dt, F.grav);
      if (e.hitWall && e.onGround) e.vy = -480;
      break;
    }
    case 'caisse': { // caisse enregistreuse : rafales de tickets
      e.vx = 0; moveBody(e, dt, F.grav); e.dir = Math.sign(px - ex) || 1;
      if (e.t <= 0 && Math.abs(px - ex) < 480 && Math.abs(py - ey) < 160) { e.burst = 3; e.bt = 0; e.t = rand(2.6, 3.4); e.say = pick(d.say); e.sayLife = 1; }
      if (e.burst > 0) { e.bt -= dt; if (e.bt <= 0) { e.bt = 0.18; e.burst--; enemyShoot(ex, e.y + 8, px, py, 260, 'ticket', { txt: pick(['BIP', '1000 $', 'PROMO', 'BIP BIP']) }); } }
      break;
    }
    // --- Expédition 33 ---
    case 'nevron': { // tour par tour : « SON TOUR » il attaque, « TON TOUR » il attend et encaisse ×1,5
      if (e.t <= 0) {
        if (e.st === 'son') { e.st = 'ton'; e.t = 2.2; }
        else {
          e.st = 'son'; e.t = 1.6; e.dir = Math.sign(px - ex) || 1; e.say = pick(d.say); e.sayLife = 1;
          for (let k = -1; k <= 1; k++) { const a = Math.atan2(py - ey, px - ex) + k * 0.25; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, r: 7, kind: 'paint', col: '#c77dff', life: 3, g: 0, rot: 0 }); }
        }
      }
      e.vx = e.st === 'son' && !(e.onGround && !groundAhead(e)) ? e.dir * 110 : 0;
      moveBody(e, dt, F.grav);
      break;
    }
    case 'mime': { // il mime une boîte… et te l'envoie : on y reste coincé un moment
      aiPatrol(e, dt, F, 55);
      if (e.t <= 0 && dist(ex, ey, px, py) < 380) { e.t = rand(2.4, 3.2); e.say = pick(d.say); e.sayLife = 1.2; enemyShoot(ex, ey, px, py, 170, 'mimebox', { r: 11, slow: 1.8, icon: '📦' }); }
      break;
    }
    case 'pinceau': { // vole au-dessus de toi et laisse couler de la peinture
      const tx = px + Math.sin(e.anim * 0.9 + e.hx) * 140, ty = Math.max(60, py - 180);
      e.x += clamp(tx - ex, -1, 1) * 140 * dt; e.y += clamp(ty - ey, -1, 1) * 90 * dt; e.dir = px > ex ? 1 : -1;
      if (e.t <= 0 && Math.abs(px - ex) < 170) { e.t = rand(0.5, 0.8); ebullets.push({ x: ex, y: e.y + e.h, vx: 0, vy: 60, r: 6, kind: 'paint', col: pick(['#ff6b6b', '#ffd93d', '#4d96ff', '#c77dff']), life: 3, g: 600, rot: 0 }); }
      break;
    }
    case 'banane': { // sautille en mâchouillant bruyamment, jette ses peaux par terre
      aiHop(e, dt, F, [0.9, 1.5], [80, 150], [300, 420]);
      e.t2 = (e.t2 === undefined ? rand(1, 3) : e.t2) - dt;
      if (e.t2 <= 0 && dist(ex, ey, px, py) < 400) { e.t2 = rand(2.5, 3.5); e.say = pick(d.say); e.sayLife = 1; lob(e, 1, 'peel'); }
      break;
    }
    case 'rire': { // le rire de Lola : flotte et éclate de rire en couronne
      e.hx += clamp(px - e.hx, -1, 1) * 35 * dt;
      e.x = clamp(e.hx + Math.sin(e.anim * 0.7) * 80, 32, RW - 32 - e.w); e.y = e.hy + Math.sin(e.anim * 1.9) * 16; e.dir = px > ex ? 1 : -1;
      if (e.t <= 0 && dist(ex, ey, px, py) < 380) {
        e.t = rand(2.6, 3.4); e.say = pick(d.say); e.sayLife = 1.2; e.laugh = 0.6;
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + e.anim; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, r: 7, kind: 'text', txt: pick(['HA', 'HI', 'HO']), life: 2.5, g: 0, rot: 0 }); }
      }
      e.laugh = Math.max(0, (e.laugh || 0) - dt);
      break;
    }
    // --- Jour 7 ---
    case 'zombie': { // traîne les pieds vers toi, puis se jette dessus
      e.dir = Math.sign(px - ex) || 1;
      if (e.st === 'lunge') { if (e.onGround && e.t <= 0) { e.st = 'idle'; e.t = rand(1.5, 2.2); } }
      else {
        e.vx = e.onGround && !groundAhead(e) ? 0 : e.dir * 45;
        if (e.t <= 0 && e.onGround && Math.abs(px - ex) < 130 && Math.abs(py - ey) < 60) { e.st = 'lunge'; e.vx = e.dir * 300; e.vy = -300; e.t = 0.3; e.say = pick(d.say); e.sayLife = 0.9; }
      }
      moveBody(e, dt, F.grav);
      break;
    }
    case 'chienz': aiCharge(e, dt, F, 70, 420, 380, 0.9); break;
    case 'vautour': aiDive(e, dt, 130, 440, 150); break;
    case 'wiwi': { // la hurleuse : son cri vrille les oreilles… et attire la horde
      aiPatrol(e, dt, F, 60);
      if (e.t <= 0 && dist(ex, ey, px, py) < 380) {
        e.t = rand(4, 5); e.say = 'WIWIWIWIWI'; e.sayLife = 1.4;
        room.hazards.push({ kind: 'onde', x: ex, y: ey, r: 10, max: 220, hit: false, col: '#ff7675', txt: 'WIWI', slow: 1.6, icon: '🙉', msg: 'Ça vrille les oreilles !' });
        if (aliveCount() < 12) { const z = spawnEnemy(room, 'zombie', clamp(e.x - e.dir * 24, 40, RW - 70), e.y + e.h - EDEF.zombie.h); z.t = 1; }
      }
      break;
    }
    case 'flicz': { // zombie flic : crache de l'acide en cloche, et explose en mourant
      aiPatrol(e, dt, F, 40);
      if (e.t <= 0 && dist(ex, ey, px, py) < 420) { e.t = rand(2.4, 3.2); lob(e, 1, 'acid'); e.say = pick(d.say); e.sayLife = 1; }
      break;
    }
    // --- Vallée de Stardoux ---
    case 'slime': aiHop(e, dt, F, [0.7, 1.3], [80, 160], [300, 460]); break;
    case 'slimette': aiHop(e, dt, F, [0.4, 0.9], [120, 200], [260, 400]); break;
    // --- Les Zims 4 ---
    case 'sim': { // parle zimlish, très fort
      aiPatrol(e, dt, F, 55);
      if (e.t <= 0 && dist(ex, ey, px, py) < 400) { e.t = rand(2, 2.8); e.say = pick(d.say); e.sayLife = 1.2; enemyShoot(ex, e.y + 6, px, py, 210, 'text', { txt: pick(['SUL SUL', 'NOOBOO', 'LALALA', 'DAG DAG']) }); }
      break;
    }
    case 'incendie': { // feu de cuisine : crache des braises et se propage (4 au maximum)
      e.vx = 0; moveBody(e, dt, F.grav);
      if (e.t <= 0 && dist(ex, ey, px, py) < 420) { e.t = rand(1.6, 2.4); for (let k = 0; k < 2; k++) ebullets.push({ x: ex + rand(-6, 6), y: e.y, vx: rand(-110, 110) + (px - ex) * 0.3, vy: -rand(380, 480), r: 5, kind: 'ember', life: 3, g: 700, rot: 0 }); }
      e.spread = (e.spread || 0) + dt;
      if (e.spread > 9 && aliveCount('incendie') < 4) { e.spread = 0; spawnEnemy(room, 'incendie'); e.say = 'Ça se propage !'; e.sayLife = 1.2; }
      break;
    }
    case 'facture': { // la facture te suit partout ; au contact, elle se paie sur ta bourse
      const a = Math.atan2(py - ey, px - ex);
      e.x = clamp(e.x + (Math.cos(a) * 85 + Math.sin(e.anim * 3) * 30) * dt, 32, RW - 32 - e.w); e.y = clamp(e.y + Math.sin(a) * 85 * dt, 32, H - 60); e.dir = px > ex ? 1 : -1;
      break;
    }
    case 'fantomesim': { // fantôme de Zim : traverse les murs et fait « bouh »
      phaseToward(e, px, py - 30, 60, dt);
      if (e.t <= 0 && dist(ex, ey, px, py) < 300) { e.t = rand(3, 4); enemyShoot(ex, ey, px, py, 190, 'text', { txt: 'BOUH' }); e.say = pick(d.say); e.sayLife = 1; }
      break;
    }
    // --- Tombeau de Tomb Raideur ---
    case 'momie': { // lente, mais ses bandelettes collent (ralentissent)
      aiPatrol(e, dt, F, 35);
      if (e.t <= 0 && dist(ex, ey, px, py) < 380) { e.t = rand(2.6, 3.4); e.say = pick(d.say); e.sayLife = 1; enemyShoot(ex, ey - 4, px, py, 180, 'bandage', { slow: 1.6, icon: '🩹' }); }
      break;
    }
    case 'chauvesouris': aiDive(e, dt, 170, 400, 110); break;
    case 'rocher': { // le rocher roule, prend de la vitesse, rebondit sur les murs
      e.vx = clamp((e.vx || e.dir * 60) + e.dir * 220 * dt, -300, 300);
      const hv = e.vx; moveBody(e, dt, F.grav);
      if (e.hitWall) { e.dir *= -1; e.vx = -Math.sign(hv) * 80; shake = Math.max(shake, 4); }
      e.rot = (e.rot || 0) + e.vx * dt / 17;
      break;
    }
    case 'flechettes': { // piège à fléchettes : tire à l'horizontale quand tu passes devant
      e.vx = 0; moveBody(e, dt, F.grav); e.dir = Math.sign(px - ex) || 1;
      if (e.t <= 0 && Math.abs(py - ey) < 120 && Math.abs(px - ex) < 520) { e.t = rand(1.6, 2.2); for (const dy of [-8, 4]) ebullets.push({ x: ex + e.dir * 14, y: ey + dy, vx: e.dir * 330, vy: 0, r: 5, kind: 'dart', life: 2.5, g: 0, rot: 0 }); e.say = 'Fsst'; e.sayLife = 0.6; }
      break;
    }
    // --- ARK ---
    case 'dodo': { // ne regarde jamais où il va : il tombe dans les trous tout seul
      e.vx = e.dir * 55; if (Math.random() < dt * 0.5) e.dir *= -1;
      moveBody(e, dt, F.grav);
      if (e.hitWall) e.dir *= -1;
      if (e.onGround && Math.random() < dt * 0.4) e.vy = -260;
      break;
    }
    case 'raptor': aiCharge(e, dt, F, 60, 400, 380, 0.8, 330); break;
    case 'ptero': { // survole Naru et lâche des cailloux
      const tx = px + Math.sin(e.anim * 0.6 + e.hx) * 160, ty = Math.max(60, py - 190);
      e.x += clamp(tx - ex, -1, 1) * 150 * dt; e.y += clamp(ty - ey, -1, 1) * 80 * dt; e.dir = tx > ex ? 1 : -1;
      if (e.t <= 0 && Math.abs(px - ex) < 90) { e.t = rand(1.6, 2.4); ebullets.push({ x: ex, y: e.y + e.h, vx: 0, vy: 60, r: 8, kind: 'rock', life: 3, g: 800, rot: 0 }); e.say = 'Caillou !'; e.sayLife = 0.8; }
      break;
    }
    case 'dilo': { // déploie sa collerette, puis crache un venin qui ralentit
      if (e.st === 'tele') { e.vx = 0; if (e.t <= 0) { e.st = 'idle'; e.t = rand(2.2, 3); lob(e, 1, 'venom', { slow: 1.8, icon: '🤢' }); } }
      else { e.vx = e.dir * 40; if (e.t <= 0 && dist(ex, ey, px, py) < 400) { e.st = 'tele'; e.t = 0.6; e.dir = Math.sign(px - ex) || 1; e.say = pick(d.say); e.sayLife = 1; } }
      moveBody(e, dt, F.grav);
      if (e.st === 'idle' && (e.hitWall || (e.onGround && !groundAhead(e)))) e.dir *= -1;
      break;
    }
    case 'compy': aiHop(e, dt, F, [0.3, 0.8], [150, 260], [300, 480]); break;
    case 'xeno': bossXeno(e, dt, F); break;
    case 'soleil': bossSoleil(e, dt); break;
    case 'peintresse': bossPeintresse(e, dt); break;
    case 'demolisseur': bossDemolisseur(e, dt, F); break;
    case 'faucheuse': bossFaucheuse(e, dt); break;
    case 'pharaon': bossPharaon(e, dt, F); break;
    case 'rex': bossRex(e, dt, F); break;
    case 'pteroAlpha': bossPtero(e, dt); break;
    case 'zato': bossZato(e, dt, F); break;
    case 'lolap': bossLolaptite(e, dt, F); break;
    case 'leviathan': bossLeviathan(e, dt); break;
    case 'julien': bossJulien(e, dt, F); break;
    case 'pooorc': bossPooorc(e, dt, F); break;
    case 'jungler': bossJungler(e, dt, F); break;
    case 'calendrier': bossCalendrier(e, dt, F); break;
    case 'braqueuse': bossBraqueuse(e, dt, F); break;
    case 'moutonArchi': bossMouton(e, dt, F); break;
    case 'imposteur': bossImposteur(e, dt, F); break;
    case 'drh': bossDrh(e, dt, F); break;
    case 'tposeGeant': bossTpose(e, dt, F); break;
    case 'essaim': bossEssaim(e, dt); break;
    case 'balteux': bossBalteux(e, dt); break;
    case 'creature': bossCreature(e, dt, F); break;
    case 'globe': bossGlobe(e, dt, F); break;
    default: if (EDEF[e.type].kit) (e.boss || EDEF[e.type].mini ? kitBoss : kitAI)(e, dt, F); // niveaux de l'objectif commun
  }
  reactShift(e, t0, tk); // temps de réaction selon la difficulté

  // contact
  if (e.type === 'leviathan') {
    for (const s of [{ x: e.x, y: e.y, r: 22 }, ...e.segs.map(s => ({ x: s.x, y: s.y, r: 15 }))])
      if (dist(s.x, s.y, px, py) < s.r + 12) { damagePlayer(2, s.x); break; }
  } else if (!e.intangible && !(e.spawnT > 0) && !EDEF[e.type].harmless && overlap(P, e) && !demolish(e) && !stomp(e)) {
    const was = P.inv;
    damagePlayer(e.boss && !e.mini ? 2 : 1, ex);
    if (P.thorns && was <= 0 && P.inv > 0) { hurtEnemy(e, 6, 0); e.slow = 2; floatText(ex, e.y - 16, '!honteux', '#e17055', 13); }
    if (e.type === 'julien' && was <= 0) { e.st = 'idle'; e.vx = -(Math.sign(cx(P) - ex) || 1) * 350; e.t = 1.2; }
    if (e.type === 'pooorc' && e.st === 'charge' && was <= 0) { e.st = 'idle'; e.t = 1; e.vx = 0; e.say = 'GROUIK. Je t\'ai eu.'; e.sayLife = 1; pooorcGuard(e); } // touché : pas de mur, pas d'étourdissement
    const steal = e.type === 'arnaque' ? 2 : d.steal;
    if (steal && was <= 0 && P.inv > 0 && P.coins > 0) {
      const s = Math.min(P.coins, steal); P.coins -= s; e.stolen = (e.stolen || 0) + s; if (e.type === 'voleur') e.flee = 2;
      const why = { voleur: ['FREE MONEY', 'Free money !', ['il s\'est fait voler KEKW', 'AU VOLEUR', 'rattrape-le !']], facture: ['FACTURE', '…ah bah non.', ['trop bien de l\'argent. ah bah non', 'KEKW la facture', 'paie tes factures Naru']] }[e.type]
        || ['ARNAQUE !', 'Merci pour l\'achat !', ['il s\'est fait arnaquer KEKW', 'ARNAQUE', 'rends l\'argent !']];
      floatText(cx(P), P.y - 30, `-${s} Narouuuz : ${why[0]}`, '#ffd93d', 14); e.say = why[1]; e.sayLife = 1.2;
      chat(pick(why[2]));
    }
  }
}

// petite onde au sol, des deux côtés (atterrissages de boss)
function groundWaves(e, spd = 300) { for (const sd of [-1, 1]) ebullets.push({ x: cx(e), y: e.y + e.h - 10, vx: sd * spd, vy: 0, r: 10, kind: 'wave', life: 2.5, g: 0, rot: 0 }); }
// faisceau horizontal annoncé (comme le BAN de Lolaptite), avec son texte et sa couleur
function beamAt(y, label, rgb, fill, txtCol, warn = 0.9) { room.hazards.push({ kind: 'beam', y: clamp(y, 60, H - 60), warn, active: 0.3, label, rgb, fill, txtCol }); }

// --- Boss : la Bête de Sébastopoubelle ---

// --- Boss : le Soleil d'Âtrebois (supernova toutes les « 22 minutes ») ---

// --- Boss : la Peintresse ---

// --- Boss : le Zombie Démolisseur ---

// --- Boss : la Faucheuse des Zims ---

// --- Boss : le Pharaon maudit ---

// --- Boss : le Rex alpha ---

// --- Boss : Zato, le marchand ---

// --- Boss 1 : Lolaptite énervée ---

// --- Boss 2 : Léviathan ---

// --- Boss 3 : Julien en Rocket League ---

// --- Boss : Monsieur Pooorc ---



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
  if (spd > 220 && dist(b.x, b.y, cx(P), cy(P)) < b.rad + 14 && b.lastHit === 'julien') { damagePlayer(2, b.x); } // tir de Julien (boss) : ½ cœur comme tout coup de boss
  const boss = room.enemies.find(e => e.type === 'julien');
  if (boss && b.lastHit === 'naru' && spd > 260 && dist(b.x, b.y, cx(boss), cy(boss)) < b.rad + 34) {
    hurtEnemy(boss, Math.max(14, boss.maxHp * 0.08) * (room.goalK || 1), 0); b.vx *= -0.6; b.vy = -400; b.lastHit = null; shake = 10;
    floatText(cx(boss), boss.y - 30, 'BUUUT !', '#ffd93d', 22); chat('QUEL BUT', 'Dubeys');
  }
}

// ---------- mise à jour principale ----------
// LE CHAT CAPTIVÉ (déc. 2026) : tant qu'on explore, le chat ne voit pas le temps passer (retard ×0,2) ;
// face à un boss vivant, tout le BFO attend : vitesse normale. Explorer coûte peu, arriver faible au boss coûte cher.
// Sans ça, filer au boss était toujours le plus rapide (un meilleur stuff ne rattrapait pas le temps passé à le chercher).
const CAPTIVE = 0.2;
const bossFight = () => room.type === 'boss' && room.enemies.some(e => e.boss && !e.dead);
function retardRate() {
  if (room.type === 'temps' && !room.timeDone) return 0; // Stand de tir : le retard est figé
  if (room.type === 'shop' || room.type === 'prems' || room.type === 'naroue') return 0; // chez Zato, Lou Prems et à la Naroue : on prend le temps de choisir
  return P.retardMul * (bossFight() ? 1 : CAPTIVE);
}
function update(dt) {
  time += dt;
  if (state !== 'play') return;
  const F = LV();
  retard += dt * retardRate(); runTime += dt;
  if (RS && P) { if (RS.hp !== null && P.hp > RS.hp) { const h = P.hp - RS.hp; RS.heal += h; const f = rsFloor(); if (f) f.heal += h; } RS.hp = P.hp; } // soins reçus (demi-cœurs), pour les statistiques
  if (retard >= retardEvent) {
    retardEvent += 90;
    showBanner('Retard : ' + fmtRetard(retard), 'Le chat s\'impatiente…', '#ff9f43', 3, true);
    chat('il arrive QUAND ?', pick(USERS));
    if (room.type === 'combat' && !room.open) spawnEnemy(room, 'rusheur');
  }
  updatePlayer(dt);
  updateSprings(dt);
  updateProps(dt);
  updateBombs(dt);
  if (P.concert && room.enemies.length) { // ChesterZedog : le concert, toutes les 20 s
    P.concertT = (P.concertT || 0) + dt;
    if (P.concertT >= 20) { P.concertT = 0; let k = 0; for (const e of room.enemies) if (!e.dead && !e.boss && !EDEF[e.type].nest && cx(e) > camX - 20 && cx(e) < camX + W + 20) { e.danceT = 3 * ctrlK(); k++; } for (const e of room.enemies) if (e.boss && !e.dead) { e.ctlVulnT = Math.max(e.ctlVulnT || 0, time + 3 * ctrlK()); k++; } if (k) { floatText(cx(P), P.y - 50, '♪ LE CHESTERSONG ♪', '#a29bfe', 16); chat('♪♪♪', 'ChesterZedog'); } }
  }
  updateCamping(dt);

  // tirs joueur
  for (const b of bullets) {
    b.life -= dt; b.rot += dt * 18;
    b.age = (b.age || 0) + dt;
    if (room.fball && !room.timeDone && !(room.fball.cd > 0) && b.life > 0 && !b.hitBall && dist(b.x, b.y, room.fball.x, room.fball.y) < room.fball.r + (b.r || 4)) { b.hitBall = true; ballKick(b.vx, b.vy, 320); burst(b.x, b.y, '#c0843d', 4, 90, 2); if (!b.pierce) b.life = 0; } // Croquette League : le tir pousse le ballon
    if (room.pubs && b.life > 0) for (const q of room.pubs) if (!q.dead && Math.abs(b.x - q.x) < 18 + (b.r || 4) && Math.abs(b.y - q.y) < 11 + (b.r || 4)) { q.dead = true; floatText(q.x, q.y - 12, 'pub passée', '#dfe6e9', 11); burst(q.x, q.y, '#dfe6e9', 6, 120, 2); if (!b.pierce) b.life = 0; } // Pluie de bits : on passe la pub
    if (b.fuse !== undefined) { // téléphone collé : il suit sa cible, bipe, puis explose
      if (b.stuck && !b.stuck.dead) { b.x = b.stuck.x + b.ox; b.y = b.stuck.y + b.oy; }
      b.fuse -= dt; b.life = 1;
      if (WEAPONS[b.wp] && WEAPONS[b.wp].noise) { decoy = { x: b.x, y: b.y - 8, t: 0.1, noise: true }; b.bip = (b.bip || 0) - dt; if (b.bip <= 0) { b.bip = 0.3; rings.push({ x: b.x, y: b.y, r: 6, max: 46, col: '#ffb142', life: 0.3 }); } } // le Bruiteur : les trolls viennent voir
      if (b.fuse <= 0) { if (WEAPONS[b.wp] && WEAPONS[b.wp].pin) pinBoom(b); else if (WEAPONS[b.wp] && WEAPONS[b.wp].noise) noiseBoom(b); else { explode(b.x, b.y, WEAPONS.telephone.blast, b.dmg, '#ff4757'); floatText(b.x, b.y - 22, '0 %', '#ff4757', 16); } b.life = 0; }
      continue;
    }
    if (b.late === 'go' && b.age > 0.16) { b.late = 'wait'; b.vx = b.vy = 0; b.waitT = 0; b.hy = b.y; }
    if (b.late === 'wait') { // en retard : il attend que Naru arrête de tirer (ou 2,5 s au plus)
      b.waitT += dt; b.life = 4; b.y = b.hy + Math.sin(time * 5 + b.x) * 3;
      if (time - (P.lastFire || 0) > 0.45 || b.waitT > 2.5) {
        b.dmg *= 1 + 0.25 * Math.min(1, b.waitT / 1.5);
        // la salve se répartit : chaque tir vise le troll le plus proche qui n'est pas déjà condamné par les tirs précédents
        let best = null, bd = 700, any = null, ad = 700;
        for (const e of room.enemies) {
          if (e.dead || e.intangible) continue;
          const d = dist(b.x, b.y, cx(e), cy(e)); if (d < ad) { ad = d; any = e; }
          const claim = time - (e.claimT || -9) < 0.6 ? e.claim || 0 : 0;
          if (claim < e.hp && d < bd) { bd = d; best = e; }
        }
        best = best || any;
        if (best) { best.claim = (time - (best.claimT || -9) < 0.6 ? best.claim || 0 : 0) + b.dmg; best.claimT = time; }
        const a2 = best ? Math.atan2(cy(best) - b.y, cx(best) - b.x) + rand(-0.06, 0.06) : b.dir;
        b.late = 'late'; b.vx = Math.cos(a2) * 860; b.vy = Math.sin(a2) * 860; b.life = 1.1; // plus il a attendu, plus il cogne (jusqu'à ×1,25 ; c'était ×1,4 et perçant : on one-shotait tout)
        b.pierce = false;
      }
      continue;
    }
    if (b.g) b.vy += b.g * dt;
    if (b.boomerang && b.age > (b.turn || 0.38)) {
      const a = Math.atan2(cy(P) - b.y, cx(P) - b.x); b.vx = Math.cos(a) * 600; b.vy = Math.sin(a) * 600;
      if (dist(b.x, b.y, cx(P), cy(P)) < 22) b.life = 0;
    }
    if (b.homing) {
      let best = b.target && !b.target.dead ? b.target : null, bd = best ? 0 : 260;
      if (!best) for (const e of room.enemies) { const d = dist(b.x, b.y, cx(e), cy(e)); if (d < bd && !b.hits.has(e)) { bd = d; best = e; } }
      if (best) { const a = Math.atan2(cy(best) - b.y, cx(best) - b.x), sp = Math.hypot(b.vx, b.vy); const ca = Math.atan2(b.vy, b.vx); let da = a - ca; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; const na = ca + clamp(da, -6 * dt, 6 * dt); b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp; }
    }
    if (b.missile) { // missile-chat : accélère, file vers le troll le plus proche, explose à l'impact
      let best = null, bd = 420;
      for (const e of room.enemies) { const d = dist(b.x, b.y, cx(e), cy(e)); if (d < bd && !e.intangible) { bd = d; best = e; } }
      const sp = Math.min(780, Math.hypot(b.vx, b.vy) + 900 * dt); let ca = Math.atan2(b.vy, b.vx);
      if (best) { let da = Math.atan2(cy(best) - b.y, cx(best) - b.x) - ca; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI; ca += clamp(da, -3 * dt, 3 * dt); }
      b.vx = Math.cos(ca) * sp; b.vy = Math.sin(ca) * sp;
      if (Math.random() < 0.7) particles.push({ x: b.x - Math.cos(ca) * 14, y: b.y - Math.sin(ca) * 14, vx: rand(-30, 30), vy: rand(-30, 30), life: 0.4, max: 0.4, col: pick(['#ff9f43', '#ffd93d', '#b2bec3']), size: 4 });
    }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y > H + 40) b.life = 0;
    if (b.wp === 'pinceau' && !b.ally) { // le trait sème des fleurs au sol tout le long de son passage
      const wp = WEAPONS.pinceau; b.paintD = (b.paintD || 0) + Math.hypot(b.vx, b.vy) * dt;
      if (b.paintD >= (wp.flowerGap || 56)) { b.paintD = 0; plantFlower(b.x, b.y, b.dmg * (wp.flowerK ?? 0.6)); }
    }
    if (b.missile && (b.life <= 0 || solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE)))) { catBoom(b); continue; }
    if (b.roll) { // meule : roule, grimpe les marches, saute sur les volants
      const tx = Math.floor(b.x / TILE), ty = Math.floor((b.y + b.r) / TILE), t = tileAt(tx, ty);
      if (b.vy >= 0 && (solid(tx, ty) || (t === 2 && b.y + b.r - b.vy * dt <= ty * TILE + 2))) { b.y = ty * TILE - b.r; b.vy = 0; b.ground = true; b.vx = b.dir * WEAPONS.comte.speed; } else b.ground = false;
      if (solid(Math.floor((b.x + b.dir * b.r) / TILE), Math.floor(b.y / TILE))) { b.x -= b.vx * dt; if (b.ground) b.vy = -430; else { b.dir = -b.dir; b.vx = -b.vx; } }
      b.leapCd = (b.leapCd || 0) - dt;
      if (b.ground && b.leapCd <= 0) { const fly = room.enemies.find(e => !e.dead && EDEF[e.type].fly && Math.abs(cx(e) - b.x) < 150 && cy(e) < b.y && b.y - cy(e) < 320); if (fly) { b.vy = -Math.min(1050, Math.sqrt(2 * 1400 * (b.y - cy(fly) + 16))); b.leapCd = 0.8; b.vx = clamp((cx(fly) - b.x) * 2.5, -360, 360); } }
      b.spin = (b.spin || 0) + b.vx * dt / 11;
    }
    if (b.grow) { const k = Math.min(1, b.age / 1.6); b.r = 10 + 36 * k; b.dmg = b.dmg0 * (1 - 0.5 * k); }
    if (b.trap) { // la manette se pose au sol
      const tx = Math.floor(b.x / TILE), ty = Math.floor((b.y + b.r) / TILE), t = tileAt(tx, ty);
      if (b.vy > 0 && (solid(tx, ty) || (t === 2 && b.y + b.r - b.vy * dt <= ty * TILE + 2))) { b.life = 0; traps.push({ x: b.x, y: ty * TILE, dmg: b.dmg, arm: 0.4, life: 14 }); continue; }
      if (solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) { b.x -= b.vx * dt; b.vx = 0; }
      if (b.life <= 0) { trapBoom({ x: b.x, y: b.y + 10, dmg: b.dmg }); continue; }
      if (room.enemies.some(e => !e.dead && Math.abs(cx(e) - b.x) < 30 + e.w / 2 && cy(e) < b.y && cy(e) > b.y - 270)) { trapBoom({ x: b.x, y: b.y + 10, dmg: b.dmg }); b.life = 0; continue; } // détonation en vol sous un troll
    }
    if (b.plank) { // la Barricade se plante au sol
      const tx = Math.floor(b.x / TILE), ty = Math.floor((b.y + b.r) / TILE), t = tileAt(tx, ty);
      if (b.vy > 0 && (solid(tx, ty) || (t === 2 && b.y + b.r - b.vy * dt <= ty * TILE + 2))) { b.life = 0; plantPlank(b.x, ty * TILE, b.dmg); continue; }
      if (solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) { b.x -= b.vx * dt; b.vx = 0; }
      if (b.life <= 0) { plantPlank(b.x, groundBelow(b.x, b.y), b.dmg); continue; }
    }
    if (b.bubble && (b.life <= 0 || solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE)))) { timeBubble(b.x - b.vx * dt, b.y - b.vy * dt, b.dmg); b.life = 0; continue; }
    if (b.vortex) { // GTA 6 : aspire les trolls, explose à 100 %
      if (solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) { b.x -= b.vx * dt; b.y -= b.vy * dt; b.vx = b.vy = 0; }
      if (!b.parked) { // l'installation se pose : au point visé, ou dès qu'elle touche un troll (avant, elle passait à travers et explosait loin)
        b.run += Math.hypot(b.vx, b.vy) * dt;
        if (b.run >= b.goal || (!b.vx && !b.vy) || room.enemies.some(e => !e.dead && !e.intangible && dist(cx(e), cy(e), b.x, b.y) < b.r + Math.max(e.w, e.h) / 2)) { b.parked = true; b.vx = b.vy = 0; floatText(b.x, b.y - 26, pick(['installation…', '1 %…', 'téléchargement en cours']), '#a55eea', 11); }
      }
      b.tick = (b.tick || 0) - dt; const sip = b.tick <= 0; if (sip) b.tick = 0.25; // le téléchargement « aspire » aussi la vie des trolls tout près
      for (const e of room.enemies) if (!e.dead && !e.boss) { const d = dist(cx(e), cy(e), b.x, b.y); if (d < 190 * (WEAPONS.gta6.pull || 1) && d > 6) { const k = Math.min(1, (b.parked ? 280 : 150) * dt / d); pushEnemy(e, (b.x - cx(e)) * k, (b.y - cy(e)) * k); } if (sip && d < 70) hurtEnemy(e, b.dmg * 0.12, 0, true, true); }
      if (b.life <= 0) explode(b.x, b.y, 140 * (WEAPONS.gta6.blast || 1), b.dmg * (WEAPONS.gta6.boomK || 1), '#a55eea');
      continue;
    }
    if (b.ric) { // ballon : ricoche sur murs, sol et plafond
      if (solid(Math.floor((b.x + Math.sign(b.vx) * b.r) / TILE), Math.floor(b.y / TILE))) { b.vx = -b.vx; b.x += b.vx * dt * 2; }
      if (solid(Math.floor(b.x / TILE), Math.floor((b.y + Math.sign(b.vy) * b.r) / TILE))) { b.vy = -b.vy; b.y += b.vy * dt * 2; }
      b.clr = (b.clr || 0) + dt; if (b.clr > 0.35) { b.clr = 0; b.hits.clear(); }
    }
    if (b.sticky && solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) { // téléphone : se colle au décor
      b.x -= b.vx * dt; b.y -= b.vy * dt; b.vx = b.vy = 0; b.fuse = (WEAPONS[b.wp].sticky ? WEAPONS[b.wp] : WEAPONS.telephone).fuse; b.stuck = null; continue;
    }
    if (b.puddle && b.vy > 0) { // thé : flaque à l'atterrissage
      const tx = Math.floor(b.x / TILE), ty = Math.floor((b.y + b.r) / TILE), t = tileAt(tx, ty);
      if (solid(tx, ty) || (t === 2 && b.y + b.r - b.vy * dt <= ty * TILE + 2)) { b.life = 0; makePuddle(b.x, ty * TILE, playerDmg() * 0.4 * RAR(P.rarity).dmg); continue; }
    }
    if (b.deploy && b.vy > 0) { // la figurine atterrit et se met en place
      const tx = Math.floor(b.x / TILE), ty = Math.floor((b.y + b.r) / TILE), t = tileAt(tx, ty);
      if (solid(tx, ty) || (t === 2 && b.y + b.r - b.vy * dt <= ty * TILE + 2)) { b.life = 0; dropFig(b.x, ty * TILE); }
    }
    if (b.deploy && b.life > 0 && solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) { b.life = 0; dropFig(b.x - Math.sign(b.vx) * 14, b.y); }
    if (b.bounce && b.vy > 0) { // rebond sur le sol et les plateformes
      const tx = Math.floor(b.x / TILE), ty = Math.floor((b.y + b.r) / TILE), t = tileAt(tx, ty);
      if (solid(tx, ty) || (t === 2 && b.y + b.r - b.vy * dt <= ty * TILE + 2)) { b.y = ty * TILE - b.r; b.vy = -560; burst(b.x, b.y + b.r, '#ff9f43', 3, 80, 3); }
    }
    if (b.wb > 0 && solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) { // maîtrise : ricochet sur les murs
      b.wb--; const ox = b.x - b.vx * dt, oy = b.y - b.vy * dt;
      if (solid(Math.floor(b.x / TILE), Math.floor(oy / TILE))) b.vx = -b.vx; else b.vy = -b.vy;
      b.x = ox; b.y = oy; b.hits = new Set(); b.life = Math.max(b.life, 0.4); burst(b.x, b.y, '#ddd', 3, 60, 2);
    }
    if (!b.ric && !b.roll && !b.grow && !b.trap && !b.plank && solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) { hitWall(Math.floor(b.x / TILE), Math.floor(b.y / TILE), b.dmg || playerDmg()); if (b.puddle) makePuddle(b.x, b.y - b.vy * dt, playerDmg() * 0.4 * RAR(P.rarity).dmg); if (b.boomerang) b.age = Math.max(b.age, 0.38); else { b.life = 0; if (!b.melee) burst(b.x, b.y, '#ddd', 4, 80, 3); } }
    if (room.props && b.life > 0) hitProp(b);
    for (const e of room.enemies) {
      if (b.life <= 0 || b.hits.has(e) || e.dead || e.intangible) continue;
      let h = false;
      if (e.type === 'leviathan') h = [{ x: e.x, y: e.y, r: 22 }, ...e.segs.map(s => ({ x: s.x, y: s.y, r: 15 }))].some(s => dist(s.x, s.y, b.x, b.y) < s.r + b.r);
      else h = b.x + b.r > e.x && b.x - b.r < e.x + e.w && b.y + b.r > e.y && b.y - b.r < e.y + e.h;
      if (h) {
        b.hits.add(e);
        if (b.missile) { catBoom(b); break; }
        if (b.trap) { trapBoom({ x: b.x, y: b.y + 10, dmg: b.dmg }); b.life = 0; break; }
        if (b.bubble) { hurtEnemy(e, b.dmg, 0, true); timeBubble(b.x, b.y, b.dmg); b.life = 0; break; }
        if (b.split && !e.dead) { const ca = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy); for (const sd of [-1, 1]) { const c = Object.assign({}, b, { vx: Math.cos(ca + sd * 0.5) * sp, vy: Math.sin(ca + sd * 0.5) * sp, dmg: b.dmg * 0.7, split: b.split - 1, life: 0.7, hits: new Set(b.hits), r: Math.max(4, b.r - 1) }); if (c.split < 0) delete c.split; bullets.push(c); } }
        if (b.sticky) { const sw = WEAPONS[b.wp].sticky ? WEAPONS[b.wp] : WEAPONS.telephone; b.stuck = e; b.ox = b.x - e.x; b.oy = b.y - e.y; b.vx = b.vy = 0; b.fuse = sw.fuse; b.life = 1; floatText(b.x, b.y - 16, sw.pin ? pick(['Valider…', 'clic…']) : 'bip… bip…', sw.pin ? '#ffd93d' : '#ff4757', 12); break; }
        const wasAlive = !e.dead;
        const nearW = b.melee && b.x0 !== undefined && WEAPONS[b.wp].near && dist(b.x, b.y, b.x0, b.y0) < WEAPONS[b.wp].near; // katana : coup net de près
        if (nearW && Math.random() < 0.25) floatText(cx(e), e.y - 18, 'COUP NET', '#e8ecf5', 12);
        bulletHit = b; hurtEnemy(e, b.dmg * (nearW ? WEAPONS[b.wp].nearK || 1.5 : 1), Math.sign(b.vx) * 120, true); bulletHit = null; // les coups de ta bande comptent comme les tiens (déc. 2026)
        if (b.ally && (!b.meme || b.band) && wasAlive) allyOnHit(e, b.dmg);
        if (!b.ally) { if (b.crit) floatText(cx(e), e.y - 22, 'CRITIQUE', '#ffd93d', 12); wpHit(e, b.dmg, WEAPONS[b.wp], b.x, b.y, wasAlive); levelWpHit(e, b); }
        b.hitAny = true;
        if (b.rich && wasAlive && e.dead && !e.boss) { const rn = WEAPONS.yaourt.richN || 2; for (let k = 0; k < rn; k++) room.pickups.push({ kind: 'coin', x: cx(e), y: cy(e), vx: rand(-120, 120), vy: rand(-300, -150), w: 10, h: 10, t: 0 }); floatText(cx(e), e.y - 20, `+${rn} ¤ (bio)`, '#ffd93d', 12); }
        if (b.freezeHit && !e.boss) { e.frozen = b.freezeHit; floatText(cx(e), e.y - 14, 'gelé !', '#74b9ff', 12); }
        if (b.chain) chainZap(e, b.dmg);
        if (b.deploy) dropFig(b.x, b.y);
        if (b.puddle) scaldHit(b, e);
        if (WEAPONS[b.wp] && WEAPONS[b.wp].mark && !e.dead) { if (!(e.markT > 0)) floatText(cx(e), e.y - 18, '!honteux', '#ff9ff3', 13); e.markT = WEAPONS[b.wp].markDur || 4; }
        if (WEAPONS[b.wp] && WEAPONS[b.wp].capture && !b.ally) palImpact(b, e, wasAlive);
        if (b.ric) b.vy = -300; // petit rebond sur le troll, et il continue
        if (!b.pierce) { if (b.pierceN > 0) { b.pierceN--; b.dmg *= 1.5; } else b.life = 0; } // Zato (palier 100) : traverse un troll (+50 % sur le suivant)
      }
    }
    const ball = room.ball;
    if (ball && b.life > 0 && dist(b.x, b.y, ball.x, ball.y) < ball.rad + b.r) { ball.vx += b.vx * 0.35; ball.vy += b.vy * 0.25 - 60; ball.lastHit = 'naru'; b.life = 0; }
  }
  for (const b of bullets) if (b.life <= 0 && b.combo && !b.hitAny && !b.missed) { b.missed = true; comboMiss(); } // Pictos : tir raté
  bullets = bullets.filter(b => b.life > 0);
  room.cages = room.cages.filter(c => c.hp > 0);

  // ennemis
  for (const e of room.enemies) {
    if (e.boss || e.path || (e.x > camX - 220 && e.x < camX + W + 220)) {
      hitCtx = e.boss && !e.mini ? 'boss' : 'foe'; hitFoe = e; const nb = ebullets.length, nh = room.hazards.length;
      updateEnemy(e, dt);
      for (let i = nb; i < ebullets.length; i++) if (ebullets[i].byBoss === undefined) { ebullets[i].byBoss = hitCtx === 'boss'; ebullets[i].src = e; } // tirs et faisceaux : on retient qui les a lancés
      for (let i = nh; i < room.hazards.length; i++) if (room.hazards[i].byBoss === undefined) { room.hazards[i].byBoss = hitCtx === 'boss'; room.hazards[i].src = e; }
      hitCtx = null; hitFoe = null;
    }
    if (e.y > H + 60 && !e.dead) { e.dead = true; kills++; floatText(cx(e), H - 20, 'tombé !', '#aaa', 12); }
  }
  unstickEnemies();
  bossRef = room.enemies.find(e => e.boss && !e.mini && !e.dead) || null;
  if (room.type === 'elite' && !room.eliteDone) { // l'élite a disparu sans passer par killEnemy (tombé dans la trappe, explosé…) : on ouvre quand même
    const el = room.enemies.find(o => o.elite);
    if (el && el.dead) { if (el.y > H - 2 * TILE || inWall(el)) { el.x = P.x; el.y = P.y + P.h - el.h; } eliteDown(el); }
  }
  room.enemies = room.enemies.filter(e => !e.dead);
  updateBall(dt);

  // tirs ennemis
  for (const b of ebullets) {
    if (b.wait > 0) { b.wait -= dt; continue; } // tir annoncé (chute depuis le plafond)
    b.life -= dt; b.rot += dt * 10; b.vy += (b.g || 0) * dt;
    const bs = D().bspd * depth(b.src && b.src.boss ? 'bossBspd' : 'bspd') * foeK() * (bubbles.some(z => dist(b.x, b.y, z.x, z.y) < z.r) ? 0.3 : 1); b.x += b.vx * dt * bs; b.y += b.vy * dt * bs;
    if (planks.length) { const pk = planks.find(p => !p.host && Math.abs(b.x - p.x) < p.w / 2 + (b.r || 4) && b.y > p.y - p.h - (b.r || 4) && b.y < p.y); if (pk) { b.life = 0; pk.life -= 0.3; burst(b.x, b.y, '#a0784a', 4, 90, 2); continue; } } // la Barricade arrête les tirs
    if (b.roof && tileAt(Math.floor(b.x / TILE), Math.floor(b.y / TILE)) === 2) { b.life = 0; burst(b.x, b.y, '#fff59d', 4, 90, 2); continue; } // on s'abrite sous les plateformes
    if (b.kind === 'wave') { if (b.x < TILE || b.x > RW - TILE) b.life = 0; }
    else if (b.kind === 'cheese') {
      if (solid(Math.floor(b.x / TILE), Math.floor((b.y + b.r) / TILE)) && b.vy > 0) { b.y = Math.floor((b.y + b.r) / TILE) * TILE - b.r; b.vy = -Math.max(220, Math.abs(b.vy) * 0.6); }
      if (solid(Math.floor((b.x + Math.sign(b.vx) * b.r) / TILE), Math.floor(b.y / TILE))) b.life = 0;
    } else if (b.kind === 'joke' || b.kind === 'corbeau' || b.kind === 'scythe' || b.homing) { // tirs à tête chercheuse (lents)
      const a = Math.atan2(cy(P) - b.y, cx(P) - b.x); b.vx += Math.cos(a) * 140 * dt; b.vy += Math.sin(a) * 140 * dt;
      const sp = Math.hypot(b.vx, b.vy), mx = b.kind === 'joke' ? 105 : b.kind === 'corbeau' ? 150 : 175; if (sp > mx) { b.vx *= mx / sp; b.vy *= mx / sp; }
    } else if (b.kind === 'peel') { // la peau de banane reste par terre
      if (!b.landed && b.vy > 0 && solid(Math.floor(b.x / TILE), Math.floor((b.y + 4) / TILE))) { b.landed = true; b.vx = 0; b.vy = 0; b.g = 0; b.y = Math.floor((b.y + 4) / TILE) * TILE - 4; b.life = Math.min(b.life, 5); }
      else if (!b.landed && solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) b.life = 0;
    }
    else if (b.kind !== 'bubble' && b.kind !== 'flare' && b.kind !== 'mimebox' && solid(Math.floor(b.x / TILE), Math.floor(b.y / TILE))) { b.life = 0; if (b.kind === 'egg') burst(b.x, b.y, '#ffeaa7', 10, 140, 3); if (b.kind === 'acid' || b.kind === 'venom' || b.kind === 'paint') burst(b.x, b.y, b.kind === 'paint' ? b.col : '#7bed9f', 8, 120, 3); }
    if (b.y < -50 || b.y > H + 50) b.life = 0;
    if (b.life > 0 && dist(b.x, b.y, cx(P), cy(P)) < b.r + 11) {
      if (b.slow && P.inv <= 0) { P.slowT = b.slow; P.slowIcon = b.icon || '🐌'; }
      if (b.capture && P.inv <= 0 && P.dashT <= 0) { P.freeze = 0.8; floatText(cx(P), P.y - 30, b.capTxt || 'CAPTURÉ !', b.capTxt ? '#74b9ff' : '#ff7675', 15); if (!b.capTxt) chat(pick(['il s\'est fait capturer KEKW', 'Naru le Pal', 'CDI signé'])); }
      if (b.retard && P.inv <= 0 && P.dashT <= 0) { retard += b.retard; floatText(cx(P), P.y - 24, `+${b.retard} min (reporté)`, '#ff4757', 12); } // le Calendrier des reports
      hitFoe = b.src || bossRef; damagePlayer((b.byBoss ?? !!bossRef) ? 2 : 1, b.x); hitFoe = null; b.life = 0;
    }
  }
  ebullets = ebullets.filter(b => b.life > 0);

  // dangers (faisceaux BAN)
  for (const hz of room.hazards) {
    if (hz.kind === 'onde') { // onde qui s'élargit et ralentit Naru (cri, rugissement…)
      hz.r += 230 * dt;
      if (!hz.hit && Math.abs(dist(hz.x, hz.y, cx(P), cy(P)) - hz.r) < 20) { hz.hit = true; P.slowT = hz.slow; P.slowIcon = hz.icon; floatText(cx(P), P.y - 30, hz.msg, hz.col, 13); }
      if (hz.r >= hz.max) hz.dead = true;
      continue;
    }
    if (hz.kind === 'chut') {
      hz.r += 260 * dt;
      if (!hz.hit && Math.abs(dist(hz.x, hz.y, cx(P), cy(P)) - hz.r) < 20) {
        hz.hit = true; P.silence = 2.2;
        floatText(cx(P), P.y - 30, 'Réduit au silence !', '#dfe6e9', 13);
        chat(pick(['CHUT au fond', 'la dame du CDI <3', 'il a plus le droit de tirer KEKW']));
      }
      if (hz.r >= hz.max) hz.dead = true;
      continue;
    }
    if (hz.warn > 0) hz.warn -= dt;
    else { hz.active -= dt; if (Math.abs(cy(P) - hz.y) < 22) { hitFoe = hz.src || bossRef; damagePlayer((hz.byBoss ?? !!bossRef) ? 2 : 1); hitFoe = null; } if (hz.active <= 0) hz.dead = true; if (!hz.shook) { hz.shook = 1; shake = 6; } }
  }
  room.hazards = room.hazards.filter(h => !h.dead);

  updateFigs(dt, F);
  updateWeaponFx(dt); updateTalk(dt); kitLevelUpdate(dt); if (room.gacha) updateGacha(room.gacha, dt);
  if (decoy && (decoy.t -= dt) <= 0) decoy = null;


  // familiers & potichats sauvés
  familiars.forEach((f, i) => {
    f.anim += dt; f.cd -= dt;
    let tx = P.x - P.facing * (30 + i * 26), ty = P.y + 8;
    if (f.wait > 0) { if ((f.wait -= dt) <= 0) catPops(f); return; } // pas encore sorti du décor
    if (f.pop > 0) { f.pop -= dt; f.y = f.gy - 20 - Math.sin((1 - Math.max(0, f.pop) / 0.5) * Math.PI) * 55; return; } // le bond
    const foe = (r = 1e9) => { let best = null, bd = r; for (const e of room.enemies) if (!e.dead && !e.intangible) { const d = dist(cx(e), cy(e), f.x + 10, f.y + 10); if (d < bd) { bd = d; best = e; } } return best; };
    if (f.type === 'kyubi') { // le chasseur : fonce sur le troll le plus proche, où qu'il soit, et griffe de près
      const tgt = foe();
      if (tgt) {
        tx = cx(tgt) - 10; ty = cy(tgt) - 10;
        if (f.cd <= 0 && dist(cx(tgt), cy(tgt), f.x + 10, f.y + 10) < 42) { const d = (3 + floorIdx * 1.5) * allyK(); f.cd = 0.5; allySrc = true; hurtEnemy(tgt, d, Math.sign(cx(tgt) - f.x - 10) * 140, true); allyOnHit(tgt, d); allySrc = false; burst(cx(tgt), cy(tgt), '#f7a541', 6, 140, 2); floatText(f.x, f.y - 10, 'mimi-queue !', '#f7a541', 11); }
        f.x += (tx - f.x) * Math.min(1, 9 * dt); f.y += (ty - f.y) * Math.min(1, 9 * dt); return;
      }
    } else { // le tireur : se poste à distance du troll le plus proche, côté Naru, et lance un shuriken
      const tgt = foe();
      if (tgt) {
        const side = cx(P) < cx(tgt) ? -1 : 1;
        tx = clamp(cx(tgt) + side * 200, 40, RW - 60); ty = clamp(cy(tgt) - 70, 50, H - 120);
        if (f.cd <= 0 && dist(cx(tgt), cy(tgt), f.x + 10, f.y + 10) < 380) { const b = makeShot(f.x + 10, f.y + 10, cx(tgt) - f.x - 10, cy(tgt) - f.y - 10, P.dmg * 0.75 * allyK(), 0, 'shuriken'); b.r = 4; b.g = 0; bullets.push(b); f.cd = 0.55; }
        f.x += (tx - f.x) * Math.min(1, 4 * dt); f.y += (ty - f.y) * Math.min(1, 4 * dt); return;
      }
    }
    f.x += (tx - f.x) * Math.min(1, 6 * dt); f.y += (ty - f.y) * Math.min(1, 6 * dt);
  });
  allies.forEach((a, i) => {
    a.cd -= dt; julienTaunt(a, dt);
    const ang = time * 1.6 + i * (Math.PI * 2 / allies.length);
    a.x = cx(P) + Math.cos(ang) * 46; a.y = cy(P) - 6 + Math.sin(ang) * 30;
    if (P.squad && a.mute && P.dashDir) { a.x = cx(P) - P.dashDir.x * 26 * (i % 3 + 1); a.y = cy(P) - P.dashDir.y * 26 * (i % 3 + 1) + (i % 2 ? -10 : 10); // En escouade : ils foncent avec toi
      for (const e of room.enemies) if (!e.dead && !P.dashHit.has(e) && Math.abs(cx(e) - a.x) < e.w / 2 + 14 && Math.abs(cy(e) - a.y) < e.h / 2 + 14) { P.dashHit.add(e); allySrc = true; hurtEnemy(e, playerDmg() * RAR(P.rarity).dmg * 0.8 * allyK(), 0, true, true); allySrc = false; if (!e.boss && !e.dead) pushEnemy(e, (Math.sign(P.dashDir.x) || P.facing) * 30, -14); burst(cx(e), cy(e), a.col, 8, 180, 3); if (Math.random() < 0.3) cbTag('mob+team', cx(e), e.y - 30); } }
    if (a.mute && P.turret && P.stillT >= 1 && (a.kl = (a.kl ?? rand(0, 0.8)) - dt) <= 0) { // Klorokin : pépouze, la bande tire
      let best = null, bd = 420; for (const e of room.enemies) if (!e.dead && !e.intangible) { const d = dist(cx(e), cy(e), a.x, a.y); if (d < bd) { bd = d; best = e; } }
      a.kl = best ? 0.8 : 0.3;
      if (best) bandShot(a, best, bandDmg(BAND_SHARE.pepouze, 0.8), '•');
    }
    if (a.mute && cbOn('chaos+team') && (a.fn = (a.fn ?? rand(0.5, 3)) - dt) <= 0) { // Chaos + Équipe : feu nourri
      let best = null, bd = 360; for (const e of room.enemies) if (!e.dead && !e.intangible) { const d = dist(cx(e), cy(e), a.x, a.y); if (d < bd) { bd = d; best = e; } }
      a.fn = best ? 3 : 0.5;
      if (best) bandShot(a, best, bandDmg(BAND_SHARE.feu, 3), '✦');
    }
    if (a.cd <= 0 && !a.mute) {
      let best = null, bd = 320;
      for (const e of room.enemies) { const d = dist(cx(e), cy(e), a.x, a.y); if (d < bd) { bd = d; best = e; } }
      if (best) { a.cd = 1.5; const ang2 = Math.atan2(cy(best) - a.y, cx(best) - a.x); bullets.push({ x: a.x, y: a.y, vx: Math.cos(ang2) * 420, vy: Math.sin(ang2) * 420, dmg: naruDmg() * 0.35 * (a.power || 1) * allyK(), r: 4, life: 1.2, rot: 0, hits: new Set(), ally: true, pierce: false, col: a.col, homing: !!P.chesterSong, note: !!P.chesterSong }); }
    }
  });

  // ramassables
  for (const p of room.pickups) {
    p.t += dt;
    if (p.fade !== undefined && (p.fade -= dt) <= 0) { p.dead = true; continue; } // cœur lâché par un troll : 20 s pour le prendre
    const d = dist(p.x, p.y, cx(P), cy(P));
    const mag = p.kind === 'coin' && (p.vac || (p.t > 0.3 && d < 90)); // p.vac : Livraison express
    if (p.kind === 'coin' && p.t > 0.3 && cbOn('biz+team') && allies.some(a => a.mute && dist(a.x, a.y, p.x, p.y) < 40)) { P.coins++; p.dead = true; floatText(p.x, p.y - 10, '+1 (cagnotte)', '#ffd93d', 11); continue; } // Équipe + Business
    if (mag) { const kk = p.vac ? 40 : 10; p.vx += (cx(P) - p.x) * kk * dt; p.vy += (cy(P) - p.y) * kk * dt; if (p.vac) { p.vx *= 0.9; p.vy *= 0.9; } p.x += p.vx * dt; p.y += p.vy * dt; }
    else { const b = { x: p.x - p.w / 2, y: p.y - p.h / 2, w: p.w, h: p.h, vx: p.vx * 0.98, vy: p.vy }; moveBody(b, dt, Math.min(F.grav, 1400), F.water ? 200 : 900); p.x = b.x + p.w / 2; p.y = b.y + p.h / 2; p.vx = b.onGround ? p.vx * 0.85 : b.vx; p.vy = b.vy; }
    if (room.gh && !mag) { // posé sur une rampe : il reste à la surface, au lieu de s'enfoncer dans la pente
      const S = floorAt(p.x), bot = p.y + p.h / 2;
      if (bot > S && bot < S + TILE + 2 && slopeKind(Math.floor(p.x / TILE))) { p.y = S - p.h / 2; p.vy = 0; p.vx *= 0.85; }
    }
    const touch = Math.abs(p.x - cx(P)) < (P.w + p.w) / 2 + 4 && p.y + p.h / 2 > P.y - 4 && p.y - p.h / 2 < P.y + P.h + 6; // touche le corps de Naru (pieds compris)
    if ((d < 22 || touch) && p.t > 0.25) {
      if (p.kind === 'coin') { P.coins++; p.dead = true; if (p.rain && room.fun === 'pluie' && !room.timeDone) room.score++; floatText(p.x, p.y - 10, '+1 Narouuuz', '#ffd93d', 11); if (P.coinShield && ++P.coinTally % 40 === 0) { P.shield += 2; floatText(cx(P), P.y - 40, '+1 câlin (points de chaîne)', '#74b9ff', 13); } }
      else if (p.kind === 'heart' && (P.hp < P.maxHp || P.louHeart)) { const hv = p.half ? 1 : 2, over = P.hp + hv > P.maxHp; P.hp = Math.min(P.maxHp, P.hp + hv); p.dead = true; floatText(p.x, p.y - 10, p.half ? '+½ ♥' : '+1 ♥', '#ff6b9a');
        if (P.louHeart && over) { const a = P.talent >= 2 ? 2 : 1; P.maxHp += a; P.hp += a; floatText(cx(P), P.y - 40, a > 1 ? '+1 cœur max !' : '+½ cœur max', '#ff6b9a', 14); loveWave(); } } // Lou : le cœur en trop agrandit la barre
      else if (p.kind === 'key') { P.keys++; p.dead = true; floatText(p.x, p.y - 10, '+1 clé', '#f9ca24', 14, 1.1 + PICKUP_EXTRA); }
      else if (p.kind === 'bibite' && P.bibites < bibMax()) {
        P.bibites++; p.dead = true; floatText(p.x, p.y - 10, '+1 Bibiffle de Bibite', '#ff6bcb', 14, 1.1 + PICKUP_EXTRA);
        bibiteIntro();
      }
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
      pl.used = true; retard += 15; stats.plants++;
      const healed = P.hp < P.maxHp; floatText(cx(pl), pl.y - 20, healed ? 'Oh… une jolie plante. +1 ♥, +15 min de retard' : 'Oh… une jolie plante. +15 min de retard', '#7bed9f', 13); P.hp = Math.min(P.maxHp, P.hp + 2);
      chat(pick(['il s\'arrête ENCORE pour une plante', 'Nindô n°6 respecté', 'sip', 'la plante > le boss']));
    }
  }
  for (const pd of room.pedestals) {
    const on = overlap(P, pd);
    if (!on) pd.sell = 0;
    if (pd.taken || !on) continue;
    // arme gratuite : R maintenu 1 s = revendue sur Vinted contre des Narouuuz
    if (canSell(pd)) {
      pd.sell = down('KeyR') ? (pd.sell || 0) + dt : 0;
      if (pd.sell >= SELL_TIME) { sellWeapon(pd); continue; }
    }
    // les armes s'échangent avec E (comme la plante) ; soins et compagnons gratuits restent automatiques
    if (pd.item === 'bague') { if (interact) louChoice(pd, true); else if (hit('KeyR')) louChoice(pd, false); continue; }
    if ((pd.price === 0 && !WEAPONS[pd.item] && pd.item !== 'talent') || interact) {
      if (pd.item === 'bibite' && P.bibites >= bibMax()) { if (interact) floatText(cx(pd), pd.y - 30, `Déjà ${bibMax()} Bibiffles (le maximum)`, '#ff6bcb', 12); continue; }
      if (pd.price > P.coins) { if (interact) { floatText(cx(pd), pd.y - 30, 'Pas assez de Narouuuz', '#ff6b6b'); if (room.npc) zatoSay([deal(zatoLines('broke'))]); } continue; }
      const zatoSale = pd.price > 0 && room.npc;
      if (zatoSale) zatoSay([deal(zatoLines('buy'))]);
      if (zatoSale && RS) RS.buy.push(String(pd.item).slice(0, 24));
      P.coins -= pd.price; pd.price = 0;
      takePedestal(pd);
      if (zatoSale) { // inflation : les articles restants (et ceux des boutiques suivantes) montent
        P.zatoBuys++;
        for (const o of room.pedestals) if (o !== pd && !o.taken && o.price > 0 && o.base) zatoPrice(o);
        floatText(room.npc.x + 20, room.npc.y - 50, `Prix +${Math.round(ZATO_INFL * 100)} %`, '#ff7675', 13);
      }
    }
  }
  for (const c of room.cages) if (c.hp > 0 && overlap(P, { x: c.x - 6, y: c.y - 6, w: c.w + 12, h: c.h + 12 })) { c.hp = 0; freeCage(c); }
  room.cages = room.cages.filter(c => c.hp > 0);
  for (const ch of room.chests) {
    if (ch.opened || !interact || !overlap(P, ch)) continue;
    if (P.keys > 0) openChest(ch);
    else { floatText(ch.x + ch.w / 2, ch.y - 20, 'Il faut une clé', '#ff7675'); chat(pick(['t\'as pas de clé KEKW', 'va chercher une clé', 'le coffre est fermé, Naru'])); }
  }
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
  updateLou(dt);
  updateWheel(dt, interact);
  updateDefi(dt);
  updateTimeRoom(dt);

  // ouverture de la porte
  if (!room.open && room.enemies.length === 0 && room.cages.length && !room.hinted) {
    room.hinted = true;
    showBanner('Libère le potichat !', 'Passe devant sa cage — les portes restent fermées sans lui', '#ffd93d', 3, true);
    chat(pick(['et le potichat là ??', 'LIBÈRE-LE', 'on laisse personne derrière']), 'Lolaptite');
  }
  if (!room.open && !room.locked && room.enemies.length === 0 && room.cages.length === 0) {
    room.open = true; room.cleared = true; catsLeave();
    P.roomBuff = 1; if (room.blackout > 100) room.blackout = 0; // la connexion revient
    if (cbOn('biz+chat') && !P.roomHit && ['combat', 'elite', 'defi', 'temps', 'boss'].includes(room.type)) { P.coins += 5; floatText(cx(P), P.y - 60, '💜 +5 Narouuuz en bits (salle sans coup)', '#bfa0ff', 13); chat(pick(['cheer100', 'bits pour le no-hit', 'PROPRE', 'GG le no-hit']), pick(USERS)); } // Chat + Business
    if (famLv('zato') >= 1 && ['combat', 'elite', 'defi', 'temps', 'boss'].includes(room.type)) { const g = Math.min(10, Math.round(P.coins * 0.05)); if (g > 0) { P.coins += g; floatText(cx(P), P.y - 44, `+${g} Narouuuz d'intérêts`, '#ffd93d', 13); } } // Zato, famille Business

    if (P.chef && ['combat', 'elite', 'defi', 'temps'].includes(room.type)) for (let plat = 0; plat < 1; plat++) { // Acres_Sharingan : le menu du chef
      const dish = pick(P.hp < P.maxHp ? ['gaspacho', 'gaspacho', 'poulpe', 'cannele'] : ['poulpe', 'cannele']);
      if (dish === 'gaspacho') { P.hp = Math.min(P.maxHp, P.hp + 1); floatText(cx(P), P.y - 30, 'Gaspacho : +½ ♥', '#e67e22', 13); }
      else if (dish === 'poulpe') { P.roomBuffNext = true; floatText(cx(P), P.y - 30, 'Beignets de poulpe : +25 % de dégâts dans la prochaine salle', '#e67e22', 13); }
      else { P.shield += 2; floatText(cx(P), P.y - 30, 'Cannelé aux crevettes : +1 câlin', '#e67e22', 13); }
    }
    if (room.type !== 'boss') { chat(pick(CHAT_CLEAR)); floatText(cx(P), P.y - 40, 'Portes ouvertes', '#7bed9f', 14); }
    else room.portal = { x: W / 2 + 124, y: (ROWS - 1) * TILE - 74, w: 52, h: 74 }; // à côté du compagnon, pas dessus
  }
  // sorties : portes latérales, plafond, trappe, portail de fin d'étage
  if (room.open && !pendingMove) {
    if (cell.doors.R && P.x + P.w > RW - TILE - 2 && P.y > (ROWS - 5) * TILE) pendingMove = 'R';
    else if (cell.doors.L && P.x < TILE + 2 && P.y > (ROWS - 5) * TILE) pendingMove = 'L';
    else if (cell.doors.U && P.y < -8) pendingMove = 'U';
  }
  if (pendingMove) { const d = pendingMove; pendingMove = null; goRoom(d); return; }
  if (room.portal && overlap(P, room.portal) && interact) { nextFloor(); return; } // on entre dans le portail avec la touche d'action

  // particules & textes
  for (const p of particles) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; }
  particles = particles.filter(p => p.life > 0);
  for (const f of slashFx) f.life -= dt; slashFx = slashFx.filter(f => f.life > 0);
  for (const z of zaps) z.life -= dt; zaps = zaps.filter(z => z.life > 0);
  for (const f of floats) { f.life -= dt; f.y -= 30 * dt; }
  floats = floats.filter(f => f.life > 0);
  if (banner) { banner.life -= dt; if (banner.life <= 0) { banner = bannerNext; bannerNext = null; } }
  shake = Math.max(0, shake - 40 * dt); fade = Math.max(0, fade - 3 * dt);

  // chat ambiant
  chatTimer -= dt;
  if (chatTimer <= 0) { chatTimer = rand(3, 7); chat(pick(CHAT_AMBIENT)); }
  chatLog.forEach(c => c.life -= dt);
}

function freeCage(c) {
  const pc = c.poti;
  if (c.grp) for (const o of room.cages) if (o !== c && o.grp === c.grp && o.hp > 0) { o.hp = 0; potiQueue.unshift(o.poti); burst(o.x + 15, o.y + 15, '#b2bec3', 10, 160); floatText(o.x + 15, o.y - 10, 'retour dans le paquet', '#b2bec3', 11); } // VinsGecko : les autres choix repartent
  if (c.bonus) P.bonusPoti = (P.bonusPoti || 0) + 1; else rescued++; // l'album de VinsGecko ne compte pas pour l'objectif commun
  const before = synergyLines(), cbBefore = activeCombos();
  pc.apply(P); P.perks.push(pc);
  if (P.maxDashes === 0 && (pc.fam === 'mob' || pc.name === 'Tango')) { P.maxDashes = 1; P.dashes = 1; floatText(cx(P), P.y - 50, `+1 dash, prêté par ${pc.name}`, '#74b9ff', 14); } // Lola : sans dash, l'effet ne servirait à rien
  burst(c.x + 15, c.y + 15, pc.col, 24, 240);
  allies.push({ name: pc.name, col: pc.col, x: c.x, y: c.y, cd: 1, mute: true }); // il suit Naru, mais ne tire pas : son passif suffit (déc. 2026)
  const fam = FAMILIES[pc.fam], fresh = synergyLines().filter(l => !before.includes(l));
  const cbNew = activeCombos().filter(k => !cbBefore.includes(k)); // nouvelles combinaisons de familles
  if (cbOn('calin+team')) { P.shield += 2; floatText(cx(P), P.y - 70, '+1 câlin (Câlin collectif)', '#ff9ff3', 13); } // Équipe + Câlin
  const fbN = pc.fam === CH().fam ? famN(pc.fam) : 0, fbTxt = fbN && fbN <= 3 ? `  ·  ⭐ ${CH().name}, « ${CH().fb.name} » niveau ${fbN} : ${CH().fb.lv[fbN - 1]}` : ''; // bonus de famille du perso joué
  const t1 = pc.name + ' rejoint l\'équipe !', s1 = `${fam.icon} ${fam.name}  ·  « ${pc.perk} » : ${pc.desc}` + (fresh.length ? '  ·  NOUVEAU : ' + fresh.join('  ·  ') : '') + fbTxt;
  showBanner(t1, s1, pc.col, readTime(t1, s1));
  if (cbNew.length) { // annonce à part, juste après : une combinaison, c'est un vrai moment
    const t2 = cbNew.length > 1 ? `🤝 ${cbNew.length} NOUVELLES COMBINAISONS` : `🤝 NOUVELLE COMBINAISON : ${COMBOS[cbNew[0]].name}`, s2 = cbNew.map(comboLine).join('  ·  ') + '  ·  (détail : pause)';
    bannerNext = { title: t2, sub: s2, col: '#7fd8ff', life: readTime(t2, s2), minor: false, small: false };
    cbNew.forEach((k, i) => floatText(cx(P), P.y - 90 - i * 18, `🤝 ${comboIcons(k)} ${COMBOS[k].name} !`, '#7fd8ff', 15, 2.5));
    chat(pick(['COMBO DE FAMILLES', 'oh la synergie', 'ça se combine !!', 'le build prend forme']));
  }
  chat(pick(['merci Naru <3', 'LIBRE !', 'câlin !!', 'je reste avec toi']), pc.name);
}

const SELL_TIME = 1;
const canSell = pd => !pd.taken && pd.price === 0 && (!!WEAPONS[pd.item] || pd.item === 'talent');
const TALENT_SELL = [40, 60]; // power-up de talent revendu sur Vinted : boss 1, boss 2 (beaucoup plus qu'une arme)
const sellValue = pd => pd.item === 'talent' ? TALENT_SELL[Math.min(floorIdx, 1)] : Math.round(((pd.item === 'shuriken' ? 2 : 6) + floorIdx * 2) * RAR(pd.rar).sell);
function sellWeapon(pd) {
  const k = pd.item, v = sellValue(pd), x = pd.x + 15, y = pd.y;
  pd.taken = true; pd.sell = 0;
  if (k === 'talent') { // le power-up de talent part sur Vinted
    if (RS) RS.tal.push('v' + (floorIdx + 1));
    for (let i = 0; i < v; i++) room.pickups.push({ kind: 'coin', x: x + rand(-6, 6), y: y, vx: rand(-70, 70), vy: rand(-340, -180), w: 10, h: 10, t: 0 });
    burst(x, y + 4, '#ffd93d', 26, 260); shake = 5;
    floatText(x, y - 30, `Power-up de talent vendu sur Vinted : +${v} Narouuuz`, '#ffd93d', 14);
    chat(pick(['IL A VENDU SON TALENT', 'Vinted > talent', 'le talent ça paie pas, les Narouuuz si', 'Zato est jaloux de cette vente']));
    return;
  }
  for (let i = 0; i < v; i++) room.pickups.push({ kind: 'coin', x: x + rand(-6, 6), y: y, vx: rand(-50, 50), vy: rand(-320, -180), w: 10, h: 10, t: 0 });
  burst(x, y + 4, WEAPONS[k].col, 20, 240); shake = 4;
  floatText(x, y - 30, `${weaponLabel(k, pd.rar)} vendu sur Vinted : +${v} Narouuuz`, RAR(pd.rar).col, 14);
  chat(pick(['vendu sur Vinted KEKW', 'il a revendu le loot', 'RIP l\'arme', 'Zato va pas être content, concurrence déloyale']));
  if (k === 'figurines') chat('TU AS VENDU MA COLLECTION ???', 'VinsGecko');
  if (k === 'katana') chat('le Hokage de Wish, retour à l\'envoyeur', 'Julien');
}

function takePedestal(pd) {
  const k = pd.item;
  if (k === 'talent') { pd.taken = true; talentUp(); return; }
  if (k === 'cle') { pd.taken = true; P.keys++; showBanner('🔑 Une clé !', 'Elle ouvre un coffre : une arme, un power-up… ou des Bibiffles', '#f9ca24', 3, false, true); chat(pick(['la clé !', 'maintenant le coffre'])); return; }
  if (k === 'bibite') { pd.taken = true; const n = Math.min(pd.qty || 1, bibMax() - P.bibites); P.bibites += n; floatText(cx(P), P.y - 30, `+${n} Bibiffle${n > 1 ? 's' : ''} de Bibite`, '#ff6bcb', 14, 1.1 + PICKUP_EXTRA); bibiteIntro(); return; }
  if (k === 'gaspacho') { pd.taken = true; P.hp = P.maxHp; showBanner('Gaspacho d\'Acres', 'Soin complet. Mnom mnom mnom.', '#ff6b6b'); return; }
  if (k === 'affutage') { pd.taken = true; const t = affutageFx(true); showBanner('🔧 Affûtage de Zato', t, '#ffd93d', readTime('Affûtage', t), false, true); chat(pick(['Zato forgeron ??', 'elle brille maintenant', 'investissement rentable'])); return; }
  if (/^boost\d$/.test(k)) { pd.taken = true; const b = BOOSTS[+k[5]], t = b.fx(); showBanner(b.label, t, b.col, 2.5, false, true); return; }
  if (k === 'calin') { pd.taken = true; P.shield += 2; showBanner('🤗 Câlin à emporter', 'Il encaisse le prochain coup à ta place', '#ff9ff3', 2.5, false, true); chat('!calin', pick(USERS)); return; }
  // arme : on échange avec l'arme actuelle, qui reste sur le piédestal
  const old = P.weapon, oldRar = P.rarity, oldPerks = P.wpPerks || [], oldXp = P.wpXp || 0; P.weapon = k; dropPals(k); P.rarity = pd.rar || 0; P.wpPerks = (pd.perks || []).slice(); P.wpXp = pd.xp || 0; if (k === old) P.wpXp = Math.max(P.wpXp, oldXp); /* ta propre arme améliorée garde son XP */ applyMastery(); stats.items++;
  if (RS) RS.wp.push([k, P.rarity, floorIdx + 1]);
  // bandeau court : nom, rareté, icônes des passifs. Le détail (description, passifs, comparaison) est à la pause.
  const wp = WEAPONS[k], R = RAR(P.rarity), icons = perkIcons(P.wpPerks);
  if (k === old && P.rarity > oldRar) {
    showBanner('⬆ ' + wp.name, `${RAR(oldRar).name} → ${R.name}${icons ? '  ' + icons : ''}  ·  ${detailsHint()}`, R.col, 2.5, false, true);
    chat(pick(['UPGRADE', 'il monte son arme en rareté', 'fidèle à son arme <3']));
  } else showBanner(wp.icon + ' ' + wp.name, `${R.name}${icons ? '  ' + icons : ''}  ·  ${detailsHint()}`, P.rarity ? R.col : wp.col, 2.5, false, true);
  if (P.rarity === 3) chat(pick(['LÉGENDAIRE !!!', 'le build est cassé', 'GG le loot']));
  burst(cx(P), cy(P), wp.col, 24, 260);
  chat(pick(CHAT_ITEM));
  if (k === 'bazookat') { chat('UN BAZOOKAT ???', 'Lolaptite'); chat('la SPA est au courant ?', 'Julien'); chat('Kyubi regarde ça d\'un sale œil', 'VinsGecko'); }
  if (k === 'figurines') {
    chat('MA COLLECTION ?! Tu en prends soin hein', 'VinsGecko'); chat('pas la Bionicle de 2003 surtout', 'VinsGecko');
    if (vinsHere()) floatText(cx(P), P.y - 50, 'VinsGecko veille sur sa collection : figurines +3 s', '#00b894', 13);
  }
  pd.item = old; pd.rar = oldRar; pd.perks = oldPerks; pd.xp = oldXp; pd.up = false;
}

// --- LA NAROUE : boosts de stats (ou malus) ---
// autant de cases positives que négatives (sauf avec cocoline99, qui triche) ; bonus et malus alternent
// AFFÛTAGE (boutique de Zato) : +1 rareté pour l'arme tenue, sans dépasser la rareté de la partie (c'est un achat, pas une
// trouvaille de la Naroue) ; sinon assez d'XP pour le niveau suivant ; arme au maximum (ou mains nues) : +0,5 Attaque.
function affutageFx(apply) {
  const lv = wpLevel(P.wpXp);
  if (!P.unarmed && WEAPONS[P.weapon] && (P.rarity || 0) < Math.min(runRar.top, RAR_UP_MAX)) return apply ? upgradeWeapon() : `${WEAPONS[P.weapon].name} passe ${RAR((P.rarity || 0) + 1).name} (un passif de plus)`;
  if (!P.unarmed && WEAPONS[P.weapon] && lv < 5) { if (apply) { P.wpXp = XP_LVL[lv]; applyMastery(); } return `${WEAPONS[P.weapon].name} passe niveau ${lv + 1}`; }
  if (apply) P.dmg += 0.5; return 'ton arme est au maximum : +0,5 Attaque';
}
const upgradeWeapon = () => { // la Naroue fait monter l'arme d'une rareté : un passif de plus
  const wp = WEAPONS[P.weapon];
  if (P.rarity >= RAR_UP_MAX) return null;
  P.rarity++;
  const extra = rollPerks(P.weapon, 3).filter(q => !(P.wpPerks || []).includes(q))[0];
  if (extra) (P.wpPerks = P.wpPerks || []).push(extra);
  return `${wp.name} passe ${RAR(P.rarity).name}` + (extra ? ` : nouveau passif ${WEAPON_PERKS[extra].icon} ${WEAPON_PERKS[extra].name} (${WEAPON_PERKS[extra].desc})` : '');
};
const WHEEL = [ // bonus et malus alternent ; que des effets qu'on sent vraiment
  { label: 'Arme améliorée', col: '#a55eea', good: true, fx: () => { const t = upgradeWeapon(); if (t) { chat('UPGRADE PAR LA ROUE', 'VinsGecko'); return t + '.'; } const o = P.dmg; P.dmg += 0.5; return `Ton arme est déjà au maximum : +0,5 Attaque à la place (${o.toFixed(1)} → ${P.dmg.toFixed(1)}).`; } },
  { label: '200 pompes', col: '#636e72', good: false, fx: () => { P.freeze = P.pushT = 4; P.vx = 0; P.soreFloor = floorIdx; chat('ALLEZ LES POMPES', 'Lolaptite'); return 'Malus : Naru fait ses 200 pompes. Bras en compote : cadence de tir −20 % jusqu\'à la fin de l\'étage.'; } }, // bloqué 4 s dans une salle sans troll et au temps figé, ça ne coûtait rien
  { label: '+1 Cœur', col: '#ff8ad8', good: true, fx: () => { P.maxHp += 2; P.hp += 2; return `Vie max : ${P.maxHp / 2} cœurs`; } },
  { label: 'Batterie 1 %', col: '#2d3436', good: false, fx: () => { P.hp = Math.max(1, P.hp - 2); chat('il a 1% de vie comme son tel', 'Julien'); return 'Malus : −1 cœur. Le chargeur est resté au Narubar.'; } },
  { label: 'Potichat !', col: '#55efc4', good: true, fx: () => {
      const cg = makeCage(W / 2 + 160, (ROWS - 1) * TILE - 30);
      if (cg) { room.cages.push(cg); chat('UN POTICHAT DANS LA ROUE', 'Lolaptite'); return `${cg.name} attend dans sa cage, juste à côté : va le libérer !`; }
      P.bibites = Math.min(bibMax(), P.bibites + 2); bibiteIntro(); return 'Plus de potichat à libérer : 2 Bibiffles de Bibite à la place.'; } },
  { label: 'Spoilers !', col: '#6c5ce7', good: false, fx: () => { room.open = false; for (let k = 0; k < 3; k++) spawnEnemy(room, 'spoileur'); chat('PAS DE SPOIL', 'Zato'); return 'Malus : 3 Spoileurs débarquent.'; } },
  { label: 'Mode tryhard', col: '#ffeaa7', good: true, fx: () => { P.tryhardFloor = floorIdx; chat('il tryhard là', 'Julien'); return 'Cadence de tir ×1,5 jusqu\'à la fin de l\'étage. Naru a mis ses lunettes de compétition.'; } },
  { label: 'Taxe Zato', col: '#b8860b', good: false, fx: () => {
      if (P.char === 'zato') { P.slowFloor = floorIdx; chat('il négocie sa propre taxe KEKW', 'Julien'); return 'Malus : Zato refuse de se taxer lui-même et négocie avec la roue jusqu\'à épuisement : −15 % de vitesse jusqu\'à la fin de l\'étage.'; } // ses Narouuuz, ce sont ses dégâts ; 20/12/2026 : plus de retard tiré au sort
      const t = Math.ceil(P.coins / 2); P.coins -= t; chat('je prends ma commission', 'Zato'); return t ? `Malus : Zato prélève ${t} Narouuuz (la moitié).` : 'Malus : Zato voulait la moitié de tes Narouuuz… tu n\'en as pas. Il note ça dans son carnet.'; } },
  { label: 'Clé', col: '#f9ca24', good: true, fx: () => { P.keys++; chat('une clé !! trouve le coffre', 'VinsGecko'); return 'Une clé de coffre ! Elle ouvre un coffre de ton choix.'; } },
  { label: 'Connexion pourrie', col: '#4b4b5e', good: false, fx: () => { P.blackoutNext = true; chat('ça freeze là', 'Tonewa2020'); return 'Malus : PC en carton, connexion pourrie. La prochaine salle de combat se joue dans le noir : on ne voit qu\'autour de Naru.'; } },
  { label: 'Soin complet', col: '#55efc4', good: true, fx: () => { chat('câlin collectif !!', 'Lolaptite'); if (P.hp >= P.maxHp) { P.shield += 2; return 'Câlin collectif : tu es déjà en pleine forme, alors tu gardes un câlin qui encaissera le prochain coup.'; } P.hp = P.maxHp; return 'Câlin collectif : toute ta vie est restaurée.'; } },
  { label: 'Arme rayée', col: '#a4b0be', good: false, fx: () => { const wp = WEAPONS[P.weapon];
      if (P.rarity > 0) { P.rarity--; const lost = (P.wpPerks || []).pop(); chat('elle est rayée KEKW', 'VinsGecko'); return `Malus : ${wp.name} redescend ${RAR(P.rarity).name}` + (lost ? ` et perd ${WEAPON_PERKS[lost].icon} ${WEAPON_PERKS[lost].name}.` : '.'); }
      const o = P.dmg; P.dmg = Math.max(1.5, P.dmg - 0.5); return `Malus : patch d'équilibrage douteux. Dégâts : ${o.toFixed(1)} → ${P.dmg.toFixed(1)}`; } },
  { label: 'JACKPOT', col: '#fdcb6e', good: true, fx: () => { P.dmg += 0.5; P.maxHp += 2; P.hp = P.maxHp; P.rate /= 1.09; P.skin = 'narudjette'; P.invulnTime += 0.5; chat('Dites-moi que vous avez des screenshots', 'VinsGecko'); return 'Narudjette ! +½ dégâts, +1 cœur, cadence +9 %, invincibilité prolongée.'; } },
  { label: 'Pieds de plomb', col: '#d63031', good: false, fx: () => { P.slowFloor = floorIdx; chat('il arrive quand ?'); return 'Malus : quart d\'heure béarnais ×2. Naru traîne des pieds : −15 % de vitesse jusqu\'à la fin de l\'étage.'; } }, // 20/12/2026 : ex « +30 min » ; le hasard ne touche plus au retard (classement), on relançait les parties pour l'éviter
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
      if (P.noMalus && !WHEEL[i].good) { cheat = true; while (!WHEEL[i].good) { i = (i + 1) % WHEEL.length; w.ang -= seg; } } // l'aiguille montre bien la case gagnante
      w.result = WHEEL[i].label;
      const sub = WHEEL[i].fx();
      showBanner('La Naroue : ' + WHEEL[i].label, (cheat ? 'cocoline99 a triché : relance ! ' : '') + sub, WHEEL[i].col, 5);
      floatText(cx(P), P.y - 30, WHEEL[i].label, WHEEL[i].col, 18);
    }
  }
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

function drawSlashFx(front) {
  ctx.save();
  for (const f of slashFx) {
    const a = clamp(f.life / f.max, 0, 1);
    if (!front && f.kind === 'ghost') { // silhouettes bleutées laissées derrière
      ctx.globalAlpha = a * 0.45; ctx.fillStyle = '#7fd8ff';
      ctx.beginPath(); ctx.arc(f.x, f.y - 33, 15, 0, 7); ctx.fill(); ctx.fillRect(f.x - 8, f.y - 21, 16, 21);
    } else if (front && f.kind === 'trail') { // l'éclair de la lame sur tout le trajet
      const len = dist(f.x0, f.y0, f.x1, f.y1); if (len < 4) continue;
      const nx = -(f.y1 - f.y0) / len, ny = (f.x1 - f.x0) / len, w = 14 * a;
      ctx.globalAlpha = a; ctx.shadowColor = '#7fd8ff'; ctx.shadowBlur = 18;
      ctx.fillStyle = '#e8f7ff'; ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo((f.x0 + f.x1) / 2 + nx * w, (f.y0 + f.y1) / 2 + ny * w); ctx.lineTo(f.x1, f.y1); ctx.lineTo((f.x0 + f.x1) / 2 - nx * w * 0.4, (f.y0 + f.y1) / 2 - ny * w * 0.4); ctx.closePath(); ctx.fill();
      ctx.shadowBlur = 0; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(f.x0, f.y0); ctx.lineTo(f.x1, f.y1); ctx.stroke();
    } else if (front && f.kind === 'cut') { // entaille en X sur le troll tranché
      const t = 1 - a, r = 10 + 22 * Math.min(1, t * 3);
      ctx.globalAlpha = a; ctx.strokeStyle = '#fff'; ctx.shadowColor = '#7fd8ff'; ctx.shadowBlur = 12; ctx.lineWidth = 3 * a + 1;
      for (const da of [0, Math.PI / 2.4]) { const an = f.a + da - 0.6; ctx.beginPath(); ctx.moveTo(f.x - Math.cos(an) * r, f.y - Math.sin(an) * r); ctx.lineTo(f.x + Math.cos(an) * r, f.y + Math.sin(an) * r); ctx.stroke(); }
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}
// les 200 pompes de la Naroue : Naru en planche, les bras plient et se tendent, le compteur file jusqu'à 200
function drawPushups(p) {
  const x = cx(p), y = p.y + p.h, k = (Math.sin(time * 14) + 1) / 2, lift = 5 + k * 9, nd = p.skin === 'narudjette';
  ctx.save(); ctx.translate(x, y); ctx.scale(p.facing, 1); ctx.lineCap = 'round';
  const hip = { x: -6, y: -3 - lift * 0.5 }, sh = { x: 9, y: -lift - 4 };
  ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(-22, -2); ctx.lineTo(hip.x, hip.y); ctx.stroke(); // jambes tendues, pointes de pieds au sol
  ctx.strokeStyle = nd ? '#ff8ad8' : '#ff8c1a'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(sh.x, sh.y); ctx.stroke(); // le corps, gainé
  if (!nd) { ctx.strokeStyle = '#2b2b52'; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(hip.x + 3, hip.y - 0.6); ctx.lineTo(hip.x + 6, hip.y - 1.3); ctx.stroke(); }
  ctx.strokeStyle = '#f2c9a0'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.lineTo(sh.x + 2 + (1 - k) * 7, sh.y / 2); ctx.lineTo(12, 0); ctx.stroke(); // bras : coude qui plie en bas
  const hx = 20, hy = sh.y - 7;
  ctx.fillStyle = '#f2c9a0'; ctx.beginPath(); ctx.arc(hx, hy, 10, 0, 7); ctx.fill();
  ctx.fillStyle = nd ? '#ff4fa3' : '#3b2a20'; ctx.beginPath(); ctx.arc(hx, hy - 2, 10, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  ctx.fillStyle = '#25408f'; ctx.fillRect(hx - 10, hy - 7, 20, 4); ctx.fillStyle = '#111'; ctx.fillRect(hx - 1, hy - 1, 6, 4); ctx.fillRect(hx + 6, hy - 1, 4, 4);
  ctx.strokeStyle = '#25408f'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hx - 9, hy - 5); ctx.lineTo(hx - 17, hy - 3 + Math.sin(time * 10) * 2); ctx.stroke();
  ctx.restore();
  const n = Math.min(200, Math.floor((1 - p.freeze / (p.pushT || 4)) * 200));
  ctx.textAlign = 'center'; ctx.font = 'bold 14px "Trebuchet MS"'; ctx.lineWidth = 3; ctx.strokeStyle = '#000';
  const t = 'Pompe n°' + n + (n > 150 ? ' 😤' : ''); ctx.strokeText(t, x, p.y - 4); ctx.fillStyle = '#fff'; ctx.fillText(t, x, p.y - 4);
}
// vie critique : Naru clignote quand le prochain coup peut le tuer (½ cœur, boss compris depuis le 11/12/2026)
const lowLife = () => P.hp + P.shield <= Math.floor(D().dmg + (P.dmgDebt || 0) + 1e-9);
function drawNaru() {
  const p = P;
  if (p.freeze > 0 && p.pushT) { drawPushups(p); return; }
  if (p.inv > 0 && Math.floor(p.inv * 20) % 2 === 0) return;
  if (state !== 'title' && levels && LV() && LV().cat) { drawCatNaru(p); return; } // Stray : en chat
  const x = cx(p), y = p.y + p.h, crit = state === 'play' && lowLife();
  if (crit) { // halo rouge qui bat, comme un cœur
    const k = 0.5 + 0.5 * Math.sin(time * 14);
    ctx.fillStyle = `rgba(255,40,60,${0.18 + 0.32 * k})`; ctx.beginPath(); ctx.ellipse(x, p.y + p.h / 2, 20 + 4 * k, 26 + 4 * k, 0, 0, 7); ctx.fill();
  }
  ctx.save(); ctx.translate(x, y); ctx.scale(p.facing, 1);
  if (crit && Math.floor(time * 7) % 2 === 0) ctx.globalAlpha = 0.45; // et Naru clignote
  const moving = p.onGround && Math.abs(p.vx) > 20;
  const bob = moving ? Math.abs(Math.sin(p.anim * 14)) * -2 : 0;
  const leg = moving ? Math.sin(p.anim * 14) * 5 : 0;
  const nd = p.skin === 'narudjette', ch = CHARS[p.char || charKey] || CHARS.naru, band = ch.band, plate = unlocked('gold', 'bandeau') ? '#f9ca24' : '#cfd6dd'; // perso joué : couleurs, initiale du bandeau ; le bandeau garde sa couleur (bleu pour Naru), seule la plaque passe en or
  const skin = (!nd && ch.skin) || '#f2c9a0', hy0 = -33 + bob; let flexFists = false;
  if (!nd && ch.longHair) { // cheveux longs, derrière la tête et les épaules (Lou, Lola)
    const g = ctx.createLinearGradient(0, hy0 - 14, 0, hy0 + 26); g.addColorStop(0, ch.longHair[0]); g.addColorStop(1, ch.longHair[1]);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, hy0, 16, 16, 0, Math.PI, 0); ctx.lineTo(16, hy0 + 24); ctx.quadraticCurveTo(8, hy0 + 28, 4, hy0 + 20); ctx.lineTo(-4, hy0 + 20); ctx.quadraticCurveTo(-8, hy0 + 28, -16, hy0 + 24); ctx.closePath(); ctx.fill();
  }
  const lift = (!nd && ch.tall) || 0; // perso plus grand : jambes plus longues, le reste monte d'autant
  if (!nd && ch.cape) { // cape de cosplay qui flotte derrière
    const fl2 = moving ? Math.sin(p.anim * 14) * 3 : Math.sin(time * 3) * 1.5;
    ctx.fillStyle = ch.cape; ctx.beginPath(); ctx.moveTo(-6, -21 - lift + bob); ctx.lineTo(6, -21 - lift + bob); ctx.lineTo(-4, -4); ctx.lineTo(-16 + fl2, -2); ctx.closePath(); ctx.fill();
  }
  // jambes
  ctx.fillStyle = (!nd && ch.legs) || '#2d3436';
  ctx.fillRect(-6 + leg * 0.5, -9 - lift, 5, 9 + lift); ctx.fillRect(2 - leg * 0.5, -9 - lift, 5, 9 + lift);
  ctx.translate(0, -lift);
  // corps
  ctx.fillStyle = nd ? '#ff8ad8' : ch.body;
  if (nd) { ctx.beginPath(); ctx.moveTo(-9, -8); ctx.lineTo(9, -8); ctx.lineTo(5, -21 + bob); ctx.lineTo(-5, -21 + bob); ctx.fill(); }
  else {
    if (ch.chad) { // torse en V : épaules nues, débardeur blanc, pectoraux
      ctx.fillStyle = skin; ctx.beginPath(); ctx.moveTo(-15, -21 + bob); ctx.lineTo(15, -21 + bob); ctx.lineTo(8, -8); ctx.lineTo(-8, -8); ctx.fill();
      ctx.fillStyle = ch.body; ctx.beginPath(); ctx.moveTo(-9, -21 + bob); ctx.lineTo(-5, -21 + bob); ctx.quadraticCurveTo(0, -16 + bob, 5, -21 + bob); ctx.lineTo(9, -21 + bob); ctx.lineTo(8, -8); ctx.lineTo(-8, -8); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-7, -14 + bob); ctx.quadraticCurveTo(-3.5, -12 + bob, 0, -14 + bob); ctx.quadraticCurveTo(3.5, -12 + bob, 7, -14 + bob); ctx.moveTo(-3, -11 + bob); ctx.lineTo(3, -11 + bob); ctx.stroke();
    }
    else if (ch.slim) ctx.fillRect(-6, -21 + bob, 12, 13); else ctx.fillRect(-8, -21 + bob, 16, 13); if (!ch.noBelt) { ctx.fillStyle = '#2b2b52'; ctx.fillRect(-8, -12 + bob, 16, 3); }
    if (ch.bodyText) { ctx.fillStyle = ch.bodyText === '¤' ? '#ffd93d' : '#fff'; ctx.font = `bold ${ch.bodyText.length > 1 ? 5 : 9}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(ch.bodyText, 0, -12 + bob); }
  }
  // bras (naruto run en dash)
  ctx.strokeStyle = skin; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  if (p.dashT > 0 && WEAPONS[p.weapon].dashSlash) { ctx.moveTo(4, -18); ctx.lineTo(14, -16); ctx.stroke(); ctx.strokeStyle = '#e8ecf5'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(14, -16); ctx.lineTo(40, -22); ctx.stroke(); ctx.strokeStyle = '#2d3436'; ctx.beginPath(); ctx.moveTo(14, -12); ctx.lineTo(14, -20); }
  else if (p.dashT > 0) { ctx.moveTo(-4, -18); ctx.lineTo(-17, -14); }
  else if (p.fireCd > p.fireDelay - 0.1) { ctx.moveTo(4, -17 + bob); ctx.lineTo(15, -17 + bob); }
  else if (!nd && ch.chad) { // au repos : il fait les biceps, des deux bras
    ctx.lineWidth = 6; ctx.stroke(); ctx.beginPath();
    for (const sd of [-1, 1]) { ctx.moveTo(sd * 12, -19 + bob); ctx.lineTo(sd * 23, -21 + bob); ctx.lineTo(sd * 23, -31 + bob); }
    ctx.stroke(); ctx.fillStyle = skin; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 18, -23 + bob, 5, 4, 0, 0, 7); ctx.fill(); } // biceps gonflés (les poings sont dessinés après le bandeau)
    ctx.beginPath(); flexFists = true;
  }
  else { ctx.moveTo(6, -18 + bob); ctx.lineTo(9, -11 + bob); }
  if (!nd && ch.chad) ctx.lineWidth = 6;
  if (!flexFists) ctx.stroke();
  // tête (grosse, façon Isaac)
  const hy = -33 + bob;
  ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(0, hy, 15, 0, Math.PI * 2); ctx.fill();
  if (!nd && ch.chad) { // mâchoire carrée, menton fendu, barbe de 3 jours
    ctx.beginPath(); ctx.moveTo(-14, hy + 2); ctx.lineTo(-12, hy + 13); ctx.lineTo(-4, hy + 17); ctx.lineTo(4, hy + 17); ctx.lineTo(12, hy + 13); ctx.lineTo(14, hy + 2); ctx.fill();
    ctx.fillStyle = 'rgba(30,22,18,.42)'; ctx.beginPath(); ctx.moveTo(-13, hy + 7); ctx.lineTo(-12, hy + 13); ctx.lineTo(-4, hy + 17); ctx.lineTo(4, hy + 17); ctx.lineTo(12, hy + 13); ctx.lineTo(13, hy + 7); ctx.lineTo(7, hy + 13); ctx.lineTo(-7, hy + 13); ctx.fill();
  }
  // cheveux
  ctx.fillStyle = nd ? '#ff4fa3' : ch.hair || skin; // Narudjette : cheveux roses (plus vifs que la robe) ; Zato n'en a pas
  // cheveux courts, à la même hauteur pour tous (Julien n'a plus de banane : il dépassait Naru)
  if (nd || ch.hair) { ctx.beginPath(); ctx.arc(0, hy - 3, 15, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); }
  if (!nd && ch.geckoSuit) { // capuche de la combinaison, avec ses gros yeux de gecko
    ctx.fillStyle = '#00b894'; ctx.beginPath(); ctx.arc(0, hy - 3, 17.5, Math.PI, 0); ctx.closePath(); ctx.fill(); // le dôme couvre les cheveux
    ctx.fillRect(-17.5, hy - 4, 5, 15); ctx.fillRect(12.5, hy - 4, 5, 15); // les pans de la capuche
    for (const sd of [-1, 1]) { ctx.fillStyle = '#00b894'; ctx.beginPath(); ctx.arc(sd * 9, hy - 17, 6.5, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(sd * 9, hy - 17, 4.5, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(sd * 9 - 0.8, hy - 20.5, 1.6, 7); }
    ctx.fillStyle = '#55efc4'; for (const [dx, dy] of [[-12, hy - 6], [12, hy - 7], [-4, hy - 18]]) { ctx.beginPath(); ctx.arc(dx, dy, 1.6, 0, 7); ctx.fill(); } // taches
  }
  if (!nd && ch.fringe) { ctx.fillStyle = ch.hair; ctx.beginPath(); ctx.moveTo(-15, hy - 3); ctx.lineTo(-15, hy + 4); ctx.lineTo(-11, hy - 1); ctx.lineTo(-7, hy + 1); ctx.lineTo(-3, hy - 2); ctx.lineTo(1, hy + 1); ctx.lineTo(5, hy - 2); ctx.lineTo(9, hy + 1); ctx.lineTo(13, hy - 1); ctx.lineTo(15, hy + 3); ctx.lineTo(15, hy - 3); ctx.fill(); } // frange droite sous le bandeau
  if (nd || ch.buns) { ctx.beginPath(); ctx.arc(-15, hy + 2, 6, 0, 7); ctx.arc(15, hy + 2, 6, 0, 7); ctx.fill(); }
  // bandeau ninja
  ctx.fillStyle = band; ctx.fillRect(-15, hy - 9, 30, 6);
  ctx.fillStyle = plate; ctx.fillRect(-6, hy - 10, 12, 8);
  ctx.fillStyle = Math.abs(lumOf(band) - lumOf(plate)) < 45 ? '#2d3436' : band; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(ch.letter, 0, hy - 3); // initiale lisible : foncée si le bandeau a la couleur de la plaque (Zato)
  // nœud du bandeau
  ctx.strokeStyle = band; ctx.lineWidth = 3;
  const fl = Math.sin(time * 10) * 3;
  ctx.beginPath(); ctx.moveTo(-14, hy - 6); ctx.lineTo(-24, hy - 4 + fl); ctx.moveTo(-14, hy - 6); ctx.lineTo(-22, hy + 2 - fl); ctx.stroke();
  if (flexFists) { ctx.fillStyle = skin; for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(sd * 23, -32 + bob, 3.8, 0, 7); ctx.fill(); } } // les deux poings, identiques, devant le nœud
  const eyes = nd ? null : ch.eyes;
  if (eyes === 'laugh') { // Lou : yeux plissés de rire et joues roses
    ctx.strokeStyle = '#3b2314'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(-5, hy + 1, 2.6, Math.PI, 0); ctx.stroke(); ctx.beginPath(); ctx.arc(5, hy + 1, 2.6, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,140,.45)'; ctx.beginPath(); ctx.arc(-9, hy + 5, 2.6, 0, 7); ctx.arc(9, hy + 5, 2.6, 0, 7); ctx.fill();
  } else if (eyes === 'angry') { // Lola : sourcils froncés, comme Lolaptite énervée
    ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-10, hy - 3); ctx.lineTo(-3, hy); ctx.moveTo(10, hy - 3); ctx.lineTo(3, hy); ctx.stroke();
    ctx.fillStyle = '#2d3436'; ctx.fillRect(-7, hy + 2, 3, 3); ctx.fillRect(4, hy + 2, 3, 3);
  } else if (eyes === 'chad') { // regard d'acier sous des sourcils épais
    ctx.fillStyle = '#1e1e1e'; ctx.fillRect(-11, hy - 3, 9, 2.5); ctx.fillRect(2, hy - 3, 9, 2.5); ctx.fillRect(-6, hy + 1, 2.5, 2); ctx.fillRect(4, hy + 1, 2.5, 2);
  } else if (eyes === 'kind') { // Lola jouable : regard doux, cils, joues roses
    ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.ellipse(-5, hy + 3, 2, 2.6, 0, 0, 7); ctx.ellipse(6, hy + 3, 2, 2.6, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-7, hy); ctx.lineTo(-8.5, hy - 1.5); ctx.moveTo(8, hy); ctx.lineTo(9.5, hy - 1.5); ctx.stroke();
    ctx.fillStyle = 'rgba(255,120,140,.4)'; ctx.beginPath(); ctx.arc(-9, hy + 7, 2.4, 0, 7); ctx.arc(10, hy + 7, 2.4, 0, 7); ctx.fill();
  } else if (eyes === 'dots') { ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.ellipse(-5, hy + 4, 1.8, 2.2, 0, 0, 7); ctx.ellipse(6, hy + 4, 1.8, 2.2, 0, 0, 7); ctx.fill();
  } else if (eyes === 'bot') { // Zato : grands yeux blancs
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(-6, hy - 1, 3, 4, 0, 0, 7); ctx.ellipse(6, hy - 1, 3, 4, 0, 0, 7); ctx.fill();
  } else { // lunettes de soleil
    ctx.fillStyle = '#111';
    ctx.fillRect(-11, hy - 1, 9, 6); ctx.fillRect(2, hy - 1, 9, 6); ctx.fillRect(-2, hy, 4, 2);
    ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(-9, hy, 3, 2); ctx.fillRect(4, hy, 3, 2);
  }
  if (ch.letter === 'V') { // VinsGecko : la queue de la combinaison, enroulée et rayée
    const tw = Math.sin(time * 4) * 0.15; ctx.save(); ctx.translate(-7, -10 + bob); ctx.rotate(tw);
    ctx.strokeStyle = '#00b894'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-14, 4, -16, -6); ctx.quadraticCurveTo(-17, -12, -11, -11); ctx.stroke();
    ctx.strokeStyle = '#55efc4'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-7, 5); ctx.moveTo(-12, -1); ctx.lineTo(-15, 2); ctx.stroke(); ctx.restore();
  }
  // bouche
  const mouth = nd ? null : ch.mouth;
  if (mouth === 'open') { ctx.fillStyle = '#7b1e2e'; ctx.beginPath(); ctx.arc(1, hy + 7, 4.5, 0, Math.PI); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(-2.5, hy + 7, 7, 1.6); } // grand rire
  else if (mouth === 'smirk') { ctx.fillStyle = 'rgba(30,22,18,.45)'; ctx.fillRect(-5, hy + 8, 11, 2); ctx.strokeStyle = '#5a3a2a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(-3, hy + 11); ctx.quadraticCurveTo(2, hy + 12, 6, hy + 9); ctx.stroke(); } // petit sourire en coin
  else if (mouth === 'frown') { ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(1, hy + 12, 4, Math.PI + 0.4, -0.4); ctx.stroke(); }
  else { ctx.strokeStyle = eyes === 'bot' ? '#111' : '#6b3e26'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(2, hy + 8, 4, 0.2, Math.PI - 0.2); ctx.stroke(); }
  ctx.restore();
  if (p.silence > 0) { ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🤫', x + 16, p.y - 30); }
  if (p.slowT > 0) { ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(p.slowIcon || '🐌', x - 16, p.y - 30); }
  // bulle de pompes
}

function drawEnemy(e) {
  if (e.big && !e.bigDraw) { // Troll piñata : dessiné en grand, avec son aura dorée
    const L = Object.assign({}, e, { w: e.w0, h: e.h0, x: cx(e) - e.w0 / 2, y: cy(e) - e.h0 / 2, bigDraw: true, hp: e.maxHp });
    ctx.save(); ctx.globalAlpha = 0.35 + 0.15 * Math.sin(time * 6); ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(cx(e), cy(e), Math.max(e.w, e.h) * 0.75, 0, 7); ctx.fill(); ctx.restore();
    ctx.save(); ctx.translate(cx(e), cy(e)); ctx.scale(e.big, e.big); ctx.translate(-cx(e), -cy(e)); drawEnemy(L); ctx.restore();
    ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💰', cx(e), e.y - 8 + Math.sin(time * 5) * 3);
    return;
  }
  const x = cx(e), y = cy(e);
  ctx.save();
  if (e.mole) { ctx.beginPath(); ctx.rect(e.x - 40, 0, e.w + 80, e.mole.gy); ctx.clip(); } // Tape-troll : il sort du trou
  if (e.gold) { ctx.save(); ctx.globalAlpha = 0.45 + 0.2 * Math.sin(time * 10); ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(x, y, Math.max(e.w, e.h) * 0.7, 0, 7); ctx.fill(); ctx.restore(); }
  if (e.type === 'potiTaupe') { drawCatHead(x, y, 13, e.col); if (e.imp && e.tellT < 0) { ctx.fillStyle = '#ff1e1e'; ctx.shadowColor = '#ff1e1e'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(x - 4.5, y, 2.6, 0, 7); ctx.arc(x + 4.5, y, 2.6, 0, 7); ctx.fill(); } ctx.restore(); return; } // l'imposteur se trahit
  if (e.flash > 0) ctx.filter = 'brightness(3)';
  if (e.intangible) ctx.globalAlpha = 0.15; else if (EDEF[e.type].phase && inWall(e)) { ctx.globalAlpha = 0.75; ctx.shadowColor = '#fff'; ctx.shadowBlur = 12; } // à travers le décor : on le voit quand même venir
  if (e.ctlVulnT > time) { ctx.strokeStyle = 'rgba(127,216,255,.8)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, y, Math.max(e.w, e.h) * 0.75, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  if (e.buffT > 0) { ctx.fillStyle = 'rgba(255,217,61,.25)'; ctx.beginPath(); ctx.arc(x, y, Math.max(e.w, e.h) * 0.8, 0, 7); ctx.fill(); }
  if (e.type === 'nid') { drawNest(e); ctx.restore(); return; }
  const BFX = { calendrier: drawCalendrierFx, braqueuse: drawBraqueuseFx, moutonArchi: drawMoutonFx, drh: drawDrhFx, tposeGeant: drawTposeFx, lolap: drawLolapFx, leviathan: drawLeviathanFx, xeno: drawXenoFx, soleil: drawSoleilFx, zato: drawZatoFx, peintresse: drawPeintresseFx, demolisseur: drawDemolisseurFx, pooorc: drawPooorcFx, faucheuse: drawFaucheuseFx, pharaon: drawPharaonFx, balteux: drawBalteuxFx, julien: drawJulienFx, pteroAlpha: drawPteroFx, globe: drawGlobeFx }[e.type];
  if (BFX) { ctx.save(); ctx.globalAlpha = 1; BFX(e); ctx.restore(); }
  if (e.type === 'jungler') { drawJunglerFx(e); if (e.hidden) { ctx.restore(); return; } } // caché dans un buisson : on ne voit que les feuilles qui bougent
  switch (e.type) {
    case 'banni': {
      const wob = Math.sin(time * 4 + e.hx) * 3;
      ctx.fillStyle = 'rgba(236,240,241,.9)'; ctx.beginPath(); ctx.arc(x, y - 4 + wob, 12, Math.PI, 0); ctx.lineTo(x + 12, y + 12 + wob);
      for (let k = 0; k < 4; k++) ctx.lineTo(x + 12 - (k + 0.5) * 6, y + (k % 2 ? 12 : 7) + wob); ctx.lineTo(x - 12, y + 12 + wob); ctx.fill();
      ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 6, y - 7 + wob, 3, 4); ctx.fillRect(x + 3, y - 7 + wob, 3, 4);
      ctx.fillStyle = '#d63031'; ctx.fillRect(x - 12, y + 1 + wob, 24, 7); ctx.fillStyle = '#fff'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BANNI', x, y + 7 + wob);
      break;
    }
    case 'crabe': {
      ctx.fillStyle = e.st === 'snap' ? '#ff7675' : '#e17055'; ctx.beginPath(); ctx.ellipse(x, y + 2, 14, 9, 0, 0, 7); ctx.fill();
      const snap = e.st === 'snap' ? Math.abs(Math.sin(time * 20)) * 4 : 0;
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.arc(x + sd * 17, y - 5, 5, 0, 7); ctx.fill(); ctx.fillStyle = '#2d3436'; ctx.fillRect(x + sd * 17 - 1, y - 9 - snap, 2, 4); ctx.fillStyle = e.st === 'snap' ? '#ff7675' : '#e17055'; }
      ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2; for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(x - 8 + k * 6, y + 8); ctx.lineTo(x - 11 + k * 6, y + 12 + Math.sin(time * 18 + k) * 2); ctx.stroke(); }
      ctx.fillStyle = '#111'; ctx.fillRect(x - 5, y - 6, 3, 3); ctx.fillRect(x + 2, y - 6, 3, 3);
      break;
    }
    case 'anguille': {
      const glow = e.st === 'tele';
      ctx.strokeStyle = glow ? '#ffea00' : '#6ab04c'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath();
      for (let k = 0; k <= 6; k++) { const xx = x - e.dir * (k * 6 - 18), yy = y + Math.sin(time * 8 - k) * 4; if (k) ctx.lineTo(xx, yy); else ctx.moveTo(xx, yy); } ctx.stroke();
      ctx.fillStyle = '#111'; ctx.fillRect(x + e.dir * 16 - 1, y - 3, 3, 3);
      break;
    }
    case 'mine': {
      const armed = e.st === 'armed' && Math.sin(time * 30) > 0;
      ctx.fillStyle = '#4b4b5a'; ctx.beginPath(); ctx.arc(x, y, 10, 0, 7); ctx.fill();
      ctx.fillStyle = '#2d3436'; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ctx.fillRect(x + Math.cos(a) * 12 - 2, y + Math.sin(a) * 12 - 2, 4, 4); }
      ctx.fillStyle = armed ? '#ff4757' : '#7bed9f'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
      break;
    }
    case 'ballonfou': {
      ctx.save(); ctx.translate(x, y); ctx.rotate(e.rot || 0);
      ctx.fillStyle = '#ecf0f1'; ctx.beginPath(); ctx.arc(0, 0, 15, 0, 7); ctx.fill(); ctx.strokeStyle = '#ff8c1a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#636e72'; for (let k = 0; k < 5; k++) { const a = k * 1.256; ctx.beginPath(); ctx.arc(Math.cos(a) * 8, Math.sin(a) * 8, 3, 0, 7); ctx.fill(); }
      ctx.restore(); ctx.fillStyle = '#ff2e2e'; ctx.fillRect(x - 6, y - 3, 4, 3); ctx.fillRect(x + 2, y - 3, 4, 3);
      break;
    }
    case 'supporter': {
      drawCatHead(x, y - 2, 12, '#f39c12', { evil: true });
      ctx.fillStyle = '#ff8c1a'; ctx.fillRect(x - 13, y - 15, 26, 4); ctx.fillStyle = '#4d96ff'; ctx.fillRect(x - 13, y - 11, 26, 3); // écharpe
      const up = Math.sin(time * 10) > 0; ctx.strokeStyle = '#f5cba7'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 10, y + 6); ctx.lineTo(x - 15, y - (up ? 14 : 2)); ctx.moveTo(x + 10, y + 6); ctx.lineTo(x + 15, y - (up ? 2 : 14)); ctx.stroke();
      break;
    }
    case 'aspirateur': {
      ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.ellipse(x, y + 2, 16, 11, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.arc(x - 10, e.y + e.h - 3, 4, 0, 7); ctx.arc(x + 10, e.y + e.h - 3, 4, 0, 7); ctx.fill();
      ctx.strokeStyle = '#7f8c8d'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + e.dir * 10, y - 4); ctx.quadraticCurveTo(x + e.dir * 24, y - 18, x + e.dir * 26, y + 8); ctx.stroke();
      if (e.st === 'suck') { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2; for (let k = 0; k < 3; k++) { const r = 40 - ((time * 80 + k * 15) % 40); ctx.beginPath(); ctx.arc(x + e.dir * 28, y + 8, r, 0, 7); ctx.stroke(); } }
      ctx.fillStyle = '#ffd93d'; ctx.fillRect(x - 6, y - 3, 4, 3); ctx.fillRect(x + 2, y - 3, 4, 3);
      break;
    }
    case 'poule': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#fdfdfd'; ctx.beginPath(); ctx.ellipse(0, 2, 12, 9, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(8, -6, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.arc(8, -12, 3, 0, 7); ctx.arc(11, -11, 2.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#f39c12'; ctx.beginPath(); ctx.moveTo(13, -6); ctx.lineTo(18, -4); ctx.lineTo(13, -2); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(9, -8, 2, 2);
      ctx.fillStyle = '#dfe6e9'; const fl = Math.sin(time * 22) * 6; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-12, -6 + fl); ctx.lineTo(2, -2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'cochonnet': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#f8a5c2'; ctx.beginPath(); ctx.ellipse(-2, 2, 12, 8, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(9, -2, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#e77f9f'; ctx.beginPath(); ctx.ellipse(15, -1, 3, 4, 0, 0, 7); ctx.fill(); ctx.fillRect(-10, 8, 4, 4); ctx.fillRect(2, 8, 4, 4);
      ctx.fillStyle = '#111'; ctx.fillRect(9, -5, 2, 2);
      ctx.restore();
      break;
    }
    case 'epouvantail': {
      ctx.fillStyle = '#8d6e63'; ctx.fillRect(x - 2, e.y + 14, 4, e.h - 14); ctx.fillRect(x - 14, e.y + 18, 28, 3);
      ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 9, e.y + 16, 18, 14); ctx.fillStyle = '#f1c40f'; for (const sd of [-1, 1]) ctx.fillRect(x + sd * 14 - 2, e.y + 18, 4, 7);
      ctx.fillStyle = '#f5deb3'; ctx.beginPath(); ctx.arc(x, e.y + 9, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#5d4037'; ctx.fillRect(x - 11, e.y, 22, 4); ctx.fillRect(x - 6, e.y - 6, 12, 7);
      ctx.fillStyle = '#111'; ctx.fillRect(x - 4, e.y + 7, 2, 2); ctx.fillRect(x + 2, e.y + 7, 2, 2); ctx.fillRect(x - 3, e.y + 12, 6, 1);
      break;
    }
    case 'caddie': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.strokeStyle = '#b2bec3'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-16, -10); ctx.lineTo(14, -10); ctx.lineTo(10, 6); ctx.lineTo(-12, 6); ctx.closePath(); ctx.stroke();
      for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(-12 + (k + 1) * 8, -10); ctx.lineTo(-10 + (k + 1) * 7, 6); ctx.stroke(); }
      ctx.beginPath(); ctx.moveTo(-16, -10); ctx.lineTo(-20, -15); ctx.stroke();
      ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.arc(-9, 10, 3, 0, 7); ctx.arc(8, 10, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#e17055'; ctx.fillRect(-8, -9, 8, 7); ctx.fillStyle = '#ffd93d'; ctx.fillRect(1, -8, 7, 6);
      ctx.restore();
      break;
    }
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
    // --- Station Sébastopoubelle ---
    case 'joe': {
      const by = e.y + e.h, down = e.st === 'down';
      ctx.save(); if (down) { ctx.translate(x, by); ctx.rotate(-e.dir * 1.2); ctx.translate(-x, -by); }
      ctx.fillStyle = '#e6e2d3'; ctx.fillRect(x - 9, e.y + 14, 18, 14); ctx.fillStyle = '#3d4a5c'; ctx.fillRect(x - 8, by - 7, 6, 7); ctx.fillRect(x + 2, by - 7, 6, 7);
      ctx.fillStyle = '#c9b8a6'; ctx.beginPath(); ctx.ellipse(x, e.y + 8, 8, 9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = e.revived ? '#ff4757' : '#f9f871'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 6; ctx.fillRect(x - 5, e.y + 6, 3, 3); ctx.fillRect(x + 2, e.y + 6, 3, 3); ctx.shadowBlur = 0;
      ctx.fillStyle = '#5a6b7d'; ctx.font = 'bold 6px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('JOE', x, e.y + 24);
      ctx.restore();
      if (e.revived) { ctx.strokeStyle = '#ff4757'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 4, e.y + 2); ctx.lineTo(x + 1, e.y + 9); ctx.lineTo(x - 2, e.y + 14); ctx.stroke(); }
      break;
    }
    case 'calinvisage': {
      ctx.fillStyle = '#e8c9a0'; ctx.beginPath(); ctx.ellipse(x, y, 9, 6, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#d4a373'; ctx.lineWidth = 2.5; for (let k = 0; k < 4; k++) for (const sd of [-1, 1]) { const w = Math.sin(time * 16 + k) * 3; ctx.beginPath(); ctx.moveTo(x + sd * 5, y + 2); ctx.quadraticCurveTo(x + sd * (10 + k * 2), y - 6 + k * 3 + w, x + sd * (14 + k), y + 6 + k); ctx.stroke(); }
      ctx.strokeStyle = '#c08552'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - e.dir * 8, y); ctx.quadraticCurveTo(x - e.dir * 18, y - 8 + Math.sin(time * 10) * 4, x - e.dir * 24, y - 2); ctx.stroke();
      ctx.fillStyle = '#ff6b9a'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♥', x, y + 3);
      break;
    }
    case 'paniqueur': {
      const by = e.y + e.h, run = Math.sin(time * 18) * 4;
      ctx.fillStyle = '#e17055'; ctx.fillRect(x - 8, e.y + 12, 16, 12); ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 7 + run, by - 7, 5, 7); ctx.fillRect(x + 2 - run, by - 7, 5, 7);
      ctx.fillStyle = '#f5cba7'; ctx.beginPath(); ctx.arc(x, e.y + 7, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x - 3, e.y + 6, 2.5, 0, 7); ctx.arc(x + 3, e.y + 6, 2.5, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(x - 3, e.y + 6, 1.5, 1.5); ctx.fillRect(x + 3, e.y + 6, 1.5, 1.5);
      ctx.beginPath(); ctx.ellipse(x, e.y + 11, 2, 2.5, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = '#f5cba7'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 8, e.y + 14); ctx.lineTo(x - 13, e.y + 2 + run); ctx.moveTo(x + 8, e.y + 14); ctx.lineTo(x + 13, e.y + 2 - run); ctx.stroke();
      break;
    }
    case 'queue': {
      ctx.strokeStyle = '#1e272e'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, e.y - 20);
      for (let k = 1; k <= 5; k++) ctx.lineTo(x + Math.sin(time * 6 + k) * 3, e.y - 20 + k * 9); ctx.stroke();
      ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.moveTo(x - 6, e.y + e.h - 6); ctx.lineTo(x, e.y + e.h + 6); ctx.lineTo(x + 6, e.y + e.h - 6); ctx.fill();
      if (e.st === 'tele') { ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', x, e.y + e.h + 22); }
      break;
    }
    case 'camera': {
      ctx.fillStyle = '#57606f'; ctx.fillRect(x - 2, e.y - 6, 4, 6);
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#dfe4ea'; ctx.fillRect(-12, -7, 20, 14); ctx.fillStyle = '#2f3542'; ctx.fillRect(8, -5, 5, 10);
      ctx.fillStyle = Math.sin(time * 6) > 0 ? '#ff4757' : '#7a1c24'; ctx.beginPath(); ctx.arc(-7, -3, 2, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,71,87,.12)'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(90, -26); ctx.lineTo(90, 30); ctx.fill();
      ctx.restore();
      break;
    }
    // --- Âtrebois ---
    case 'baudroie': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = e.st === 'charge' ? '#5d4157' : '#3c2f3d'; ctx.beginPath(); ctx.ellipse(-2, 0, 18, 13, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(-26, -9); ctx.lineTo(-26, 9); ctx.fill();
      ctx.fillStyle = '#fff'; const open = e.st === 'idle' ? 2 : 6; ctx.beginPath(); ctx.moveTo(6, -open); ctx.lineTo(18, 0); ctx.lineTo(6, open); ctx.fill();
      ctx.fillStyle = '#e8f6ff'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(8 + k * 3, -open); ctx.lineTo(9 + k * 3, -open + 3); ctx.lineTo(10 + k * 3, -open); ctx.fill(); }
      ctx.strokeStyle = '#3c2f3d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(4, -11); ctx.quadraticCurveTo(14, -26, 22, -18); ctx.stroke();
      ctx.fillStyle = '#fff6b0'; ctx.shadowColor = '#fff6b0'; ctx.shadowBlur = 14; ctx.beginPath(); ctx.arc(22, -18, 3.5, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#9b8aa0'; ctx.fillRect(-2, -5, 3, 3);
      ctx.restore();
      break;
    }
    case 'navette': {
      ctx.save(); ctx.translate(x, y); ctx.rotate(e.st === 'crash' ? e.rot : Math.sin(e.anim * 3) * 0.25); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#d9a066'; ctx.fillRect(-15, -6, 24, 12); ctx.fillStyle = '#8e5a2f'; ctx.fillRect(-15, -6, 24, 3);
      ctx.fillStyle = '#74b9ff'; ctx.beginPath(); ctx.arc(9, 0, 6, -1.6, 1.6); ctx.fill();
      ctx.fillStyle = '#636e72'; ctx.fillRect(-12, 6, 4, 4); ctx.fillRect(2, 6, 4, 4);
      ctx.fillStyle = Math.random() < 0.5 ? '#ff9f1c' : '#ffd93d'; ctx.beginPath(); ctx.moveTo(-15, -4); ctx.lineTo(-24 - Math.random() * 6, 0); ctx.lineTo(-15, 4); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 6px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('NARU', x - e.dir * 3, y + 2);
      break;
    }
    case 'rotisseur': {
      const by = e.y + e.h;
      ctx.fillStyle = '#4a6fa5'; ctx.fillRect(x - 9, e.y + 12, 18, 12); ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 8, by - 6, 6, 6); ctx.fillRect(x + 2, by - 6, 6, 6);
      ctx.fillStyle = '#5b8fb9'; ctx.beginPath(); ctx.arc(x, e.y + 7, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffeaa7'; ctx.fillRect(x - 4, e.y + 5, 3, 3); ctx.fillRect(x + 1, e.y + 5, 3, 3);
      ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + e.dir * 6, e.y + 16); ctx.lineTo(x + e.dir * 22, e.y + 2); ctx.stroke();
      ctx.fillStyle = '#fff3e0'; ctx.fillRect(x + e.dir * 22 - 3, e.y - 3, 6, 6); ctx.fillStyle = '#ff7b25'; ctx.beginPath(); ctx.arc(x + e.dir * 22, e.y - 6 + Math.sin(time * 14), 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#e17055'; ctx.beginPath(); ctx.moveTo(x - 4, by); ctx.lineTo(x - e.dir * 16, by); ctx.lineTo(x - e.dir * 12, by - 12 - Math.sin(time * 12) * 3); ctx.fill(); // petit feu de camp
      break;
    }
    case 'matiere': {
      const vis = 0.12 + 0.55 * Math.max(0, Math.sin(e.anim * 1.6));
      ctx.globalAlpha *= vis; ctx.fillStyle = '#a3ffe0';
      for (let k = 0; k < 6; k++) { const a = k * 1.05 + time; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 8, y + Math.sin(a) * 8, 9, 0, 7); ctx.fill(); }
      ctx.globalAlpha = Math.min(1, vis + 0.25); ctx.strokeStyle = '#e8fff7'; ctx.lineWidth = 1.5;
      for (let k = 0; k < 3; k++) { const a = rand(0, 7); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 14, y + Math.sin(a) * 14); ctx.stroke(); }
      break;
    }
    case 'lune': {
      if (e.st === 'push') { ctx.strokeStyle = 'rgba(223,230,233,.4)'; ctx.lineWidth = 3; for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.arc(x, y, 22 + ((time * 120 + k * 30) % 60), 0, 7); ctx.stroke(); } }
      ctx.fillStyle = '#c8c8d0'; ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.fill();
      ctx.fillStyle = '#a4a4ae'; ctx.beginPath(); ctx.arc(x - 6, y - 5, 3, 0, 7); ctx.arc(x + 6, y + 6, 4, 0, 7); ctx.arc(x + 5, y - 7, 2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 6, y - 1); ctx.lineTo(x - 2, y + 1); ctx.moveTo(x + 6, y - 1); ctx.lineTo(x + 2, y + 1); ctx.moveTo(x - 4, y + 7); ctx.lineTo(x + 4, y + 7); ctx.stroke();
      break;
    }
    // --- Supermarché ---
    case 'yaourt': {
      ctx.fillStyle = '#fdfdfd'; ctx.beginPath(); ctx.moveTo(x - 9, e.y + 3); ctx.lineTo(x + 9, e.y + 3); ctx.lineTo(x + 7, e.y + e.h); ctx.lineTo(x - 7, e.y + e.h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff9ff3'; ctx.fillRect(x - 10, e.y, 20, 4); ctx.fillStyle = '#54a0ff'; ctx.fillRect(x - 8, e.y + 8, 16, 5);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 5px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('1000$', x, e.y + 12);
      ctx.fillStyle = '#111'; ctx.fillRect(x - 4, e.y + 15, 2, 2); ctx.fillRect(x + 2, e.y + 15, 2, 2);
      break;
    }
    case 'voleur': {
      const by = e.y + e.h, run = Math.sin(time * 16) * 3;
      ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 8, e.y + 11, 16, 12); ctx.fillRect(x - 7 + run, by - 6, 5, 6); ctx.fillRect(x + 2 - run, by - 6, 5, 6);
      ctx.fillStyle = '#f5cba7'; ctx.beginPath(); ctx.arc(x, e.y + 7, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(x - 8, e.y + 4, 16, 4); ctx.fillStyle = '#fff'; ctx.fillRect(x - 5, e.y + 5, 3, 2); ctx.fillRect(x + 2, e.y + 5, 3, 2);
      ctx.fillStyle = '#c8a165'; ctx.beginPath(); ctx.arc(x - e.dir * 10, e.y + 16, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('$', x - e.dir * 10, e.y + 19);
      break;
    }
    case 'caisse': {
      ctx.fillStyle = '#636e72'; ctx.fillRect(e.x, e.y + 10, e.w, e.h - 10); ctx.fillStyle = '#b2bec3'; ctx.fillRect(e.x + 3, e.y + 14, e.w - 6, 6);
      ctx.fillStyle = '#2d3436'; ctx.fillRect(e.x + 5, e.y, e.w - 10, 11); ctx.fillStyle = '#00d2d3'; ctx.font = 'bold 7px monospace'; ctx.textAlign = 'center'; ctx.fillText(e.burst > 0 ? 'BIP' : '0,00', x, e.y + 8);
      ctx.fillStyle = '#ff4757'; ctx.fillRect(e.x + 6, e.y + 22, 4, 3); ctx.fillRect(e.x + e.w - 10, e.y + 22, 4, 3);
      ctx.fillStyle = '#fffdf5'; ctx.fillRect(x + e.dir * 10 - 3, e.y + 12, 6, -8 - (e.burst > 0 ? 6 : 0));
      break;
    }
    // --- Expédition 33 ---
    case 'nevron': {
      const son = e.st === 'son';
      ctx.fillStyle = son ? '#6c3483' : '#3d2b56'; ctx.beginPath(); ctx.moveTo(x - 12, e.y + e.h); ctx.lineTo(x - 9, e.y + 8); ctx.lineTo(x, e.y); ctx.lineTo(x + 9, e.y + 8); ctx.lineTo(x + 12, e.y + e.h); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f5e6c8'; ctx.beginPath(); ctx.ellipse(x, e.y + 11, 6, 7, 0, 0, 7); ctx.fill(); // masque de théâtre
      ctx.fillStyle = '#111'; ctx.fillRect(x - 4, e.y + 9, 3, 2); ctx.fillRect(x + 1, e.y + 9, 3, 2); ctx.fillRect(x - 2, e.y + 14, 4, 1);
      ctx.fillStyle = son ? '#ff6b6b' : '#7bed9f'; ctx.font = 'bold 8px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(son ? 'SON TOUR' : 'TON TOUR', x, e.y - 8);
      break;
    }
    case 'mime': {
      const by = e.y + e.h;
      for (let k = 0; k < 4; k++) { ctx.fillStyle = k % 2 ? '#111' : '#fff'; ctx.fillRect(x - 8, e.y + 13 + k * 3, 16, 3); }
      ctx.fillStyle = '#111'; ctx.fillRect(x - 7, by - 8, 5, 8); ctx.fillRect(x + 2, by - 8, 5, 8);
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, e.y + 7, 7, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(x - 7, e.y - 1, 14, 3);
      ctx.fillRect(x - 4, e.y + 5, 2, 3); ctx.fillRect(x + 2, e.y + 5, 2, 3); ctx.fillStyle = '#e74c3c'; ctx.fillRect(x - 2, e.y + 10, 4, 2);
      const m = Math.sin(time * 4) * 3; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x - 8, e.y + 15); ctx.lineTo(x - 14, e.y + 4 + m); ctx.moveTo(x + 8, e.y + 15); ctx.lineTo(x + 14, e.y + 4 - m); ctx.stroke();
      break;
    }
    case 'pinceau': {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(time * 5) * 0.4);
      ctx.fillStyle = '#8d6e63'; ctx.fillRect(-2, -17, 4, 20); ctx.fillStyle = '#b2bec3'; ctx.fillRect(-3, 2, 6, 5);
      ctx.fillStyle = pick(['#ff6b6b', '#ffd93d', '#4d96ff', '#c77dff']); ctx.beginPath(); ctx.moveTo(-4, 7); ctx.lineTo(4, 7); ctx.lineTo(0, 17); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillRect(-2, -12, 1.5, 2); ctx.fillRect(1, -12, 1.5, 2);
      ctx.restore();
      break;
    }
    case 'banane': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#f9ca24'; ctx.beginPath(); ctx.moveTo(-4, -14); ctx.quadraticCurveTo(12, -6, 4, 14); ctx.quadraticCurveTo(0, 6, -6, -12); ctx.fill();
      ctx.fillStyle = '#6d4c41'; ctx.fillRect(-6, -16, 3, 3);
      ctx.fillStyle = '#111'; ctx.fillRect(2, -4, 2, 2); const ch = Math.abs(Math.sin(time * 14)) * 3; ctx.fillStyle = '#c0392b'; ctx.fillRect(1, 2, 5, 1 + ch);
      ctx.restore();
      break;
    }
    case 'rire': {
      const s2 = 1 + (e.laugh > 0 ? Math.sin(time * 40) * 0.1 : 0);
      ctx.fillStyle = 'rgba(255,159,243,.85)'; ctx.beginPath(); ctx.arc(x, y, 13 * s2, 0, 7); ctx.fill();
      ctx.strokeStyle = '#6c3483'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x - 5, y - 3, 3, Math.PI, 0); ctx.arc(x + 5, y - 3, 3, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#6c3483'; ctx.beginPath(); ctx.arc(x, y + 3, 6 * s2, 0, Math.PI); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('HA', x + 15, y - 12);
      break;
    }
    // --- Jour 7 ---
    case 'zombie': case 'flicz': {
      const cop = e.type === 'flicz', by = e.y + e.h, sh = Math.sin(time * 5 + e.hx) * 2;
      ctx.fillStyle = cop ? '#2c3e66' : '#6d6a4f'; ctx.fillRect(x - 9, e.y + 12, 18, e.h - 19); ctx.fillStyle = '#3d3528'; ctx.fillRect(x - 8, by - 7, 6, 7); ctx.fillRect(x + 2, by - 7, 6, 7);
      ctx.fillStyle = '#8fae6f'; ctx.beginPath(); ctx.arc(x + sh, e.y + 7, 8, 0, 7); ctx.fill();
      ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 4 + sh, e.y + 5, 3, 3); ctx.fillStyle = '#ecf0f1'; ctx.fillRect(x + 2 + sh, e.y + 5, 3, 3); ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 3 + sh, e.y + 11, 6, 2);
      ctx.strokeStyle = '#8fae6f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + e.dir * 6, e.y + 15); ctx.lineTo(x + e.dir * 18, e.y + 14 + sh); ctx.moveTo(x + e.dir * 4, e.y + 20); ctx.lineTo(x + e.dir * 17, e.y + 20 - sh); ctx.stroke();
      if (cop) { ctx.fillStyle = '#1e2a44'; ctx.fillRect(x - 9 + sh, e.y - 3, 18, 5); ctx.fillStyle = '#f9ca24'; ctx.fillRect(x - 2 + sh, e.y - 2, 4, 3); ctx.fillStyle = '#7bed9f'; ctx.beginPath(); ctx.ellipse(x, e.y + 22, 8, 6, 0, 0, 7); ctx.fill(); }
      break;
    }
    case 'chienz': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      if (e.st === 'tele') ctx.translate(rand(-1.5, 1.5), 0);
      ctx.fillStyle = '#6b5a4a'; ctx.beginPath(); ctx.ellipse(-3, 0, 12, 6, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.ellipse(10, -4, 7, 5, 0.2, 0, 7); ctx.fill();
      ctx.fillStyle = '#8fae6f'; ctx.fillRect(-8, -3, 6, 4); ctx.fillStyle = '#4a3e33'; const r2 = e.st === 'charge' ? Math.sin(time * 30) * 3 : 0; for (const lx of [-11, -6, 4, 9]) ctx.fillRect(lx, 4, 3, 6 + (lx > 0 ? r2 : -r2));
      ctx.fillStyle = '#c0392b'; ctx.fillRect(11, -6, 2, 2); ctx.fillStyle = '#fff'; ctx.fillRect(14, -1, 2, 2); ctx.fillRect(12, -1, 1, 2);
      ctx.restore();
      break;
    }
    case 'vautour': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      const f = Math.sin(time * 9) * 7;
      ctx.fillStyle = '#3d3528'; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(-16, -8 + f); ctx.lineTo(4, -2); ctx.fill(); ctx.beginPath(); ctx.ellipse(0, 2, 10, 5, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c9a8a8'; ctx.beginPath(); ctx.arc(10, -2, 4, 0, 7); ctx.fill(); ctx.fillStyle = '#e1a100'; ctx.beginPath(); ctx.moveTo(13, -2); ctx.lineTo(18, 0); ctx.lineTo(13, 1); ctx.fill();
      ctx.fillStyle = '#c0392b'; ctx.fillRect(10, -4, 2, 2);
      ctx.restore();
      break;
    }
    case 'wiwi': {
      const by = e.y + e.h, sc = e.sayLife > 0 && e.say === 'WIWIWIWIWI';
      ctx.fillStyle = '#8e7d6b'; ctx.beginPath(); ctx.moveTo(x - 10, by); ctx.lineTo(x - 7, e.y + 12); ctx.lineTo(x + 7, e.y + 12); ctx.lineTo(x + 10, by); ctx.fill();
      ctx.fillStyle = '#9fb88a'; ctx.beginPath(); ctx.arc(x, e.y + 7, 7, 0, 7); ctx.fill();
      ctx.fillStyle = '#d63031'; ctx.fillRect(x - 9, e.y - 1, 18, 4); ctx.fillRect(x - 9, e.y, 3, 14); ctx.fillRect(x + 6, e.y, 3, 14); // cheveux rouges
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.ellipse(x, e.y + 10, 2.5, sc ? 4 : 1.5, 0, 0, 7); ctx.fill(); ctx.fillRect(x - 4, e.y + 5, 2, 2); ctx.fillRect(x + 2, e.y + 5, 2, 2);
      if (sc) { ctx.strokeStyle = '#ff7675'; ctx.lineWidth = 2; for (let k = 1; k <= 3; k++) { ctx.beginPath(); ctx.arc(x, e.y + 10, 8 + k * 5, -0.6, 0.6); ctx.stroke(); ctx.beginPath(); ctx.arc(x, e.y + 10, 8 + k * 5, Math.PI - 0.6, Math.PI + 0.6); ctx.stroke(); } }
      break;
    }
    // --- Vallée de Stardoux ---
    case 'slime': case 'slimette': {
      const small = e.type === 'slimette', sq = e.onGround ? 1 + Math.sin(time * 8 + e.hx) * 0.08 : 0.85;
      ctx.fillStyle = small ? 'rgba(123,237,159,.85)' : 'rgba(46,204,113,.85)'; ctx.beginPath(); ctx.ellipse(x, e.y + e.h - e.h * 0.5 / sq, e.w / 2 * sq, e.h * 0.55 / sq, 0, Math.PI, 0); ctx.lineTo(x + e.w / 2 * sq, e.y + e.h); ctx.lineTo(x - e.w / 2 * sq, e.y + e.h); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(x - e.w * 0.2, e.y + e.h * 0.35, small ? 2 : 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(x - 5, e.y + e.h * 0.5, 2, 3); ctx.fillRect(x + 3, e.y + e.h * 0.5, 2, 3);
      break;
    }
    // --- Les Zims 4 ---
    case 'sim': {
      const by = e.y + e.h, bob = Math.sin(time * 3 + e.hx) * 2;
      ctx.fillStyle = ['#e17055', '#0984e3', '#00b894', '#fdcb6e'][Math.floor(e.hx) % 4]; ctx.fillRect(x - 8, e.y + 13, 16, 11);
      ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 7, by - 7, 5, 7); ctx.fillRect(x + 2, by - 7, 5, 7);
      ctx.fillStyle = '#f5cba7'; ctx.beginPath(); ctx.arc(x, e.y + 8, 7, 0, 7); ctx.fill(); ctx.fillStyle = '#6d4c41'; ctx.beginPath(); ctx.arc(x, e.y + 6, 7, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(x - 3, e.y + 8, 2, 2); ctx.fillRect(x + 2, e.y + 8, 2, 2);
      ctx.fillStyle = '#2ecc71'; ctx.shadowColor = '#2ecc71'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.moveTo(x, e.y - 18 + bob); ctx.lineTo(x + 5, e.y - 10 + bob); ctx.lineTo(x, e.y - 2 + bob); ctx.lineTo(x - 5, e.y - 10 + bob); ctx.fill(); ctx.shadowBlur = 0; // losange au-dessus de la tête
      break;
    }
    case 'incendie': {
      const by = e.y + e.h, s2 = 0.85 + Math.sin(time * 12 + e.hx) * 0.12;
      ctx.fillStyle = '#ff4757'; ctx.beginPath(); ctx.moveTo(x - 12, by); ctx.quadraticCurveTo(x - 14, by - 16 * s2, x - 2, by - 26 * s2); ctx.quadraticCurveTo(x + 2, by - 14, x + 6, by - 20 * s2); ctx.quadraticCurveTo(x + 15, by - 10, x + 12, by); ctx.fill();
      ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.moveTo(x - 6, by); ctx.quadraticCurveTo(x - 7, by - 9, x, by - 15 * s2); ctx.quadraticCurveTo(x + 7, by - 8, x + 6, by); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(x - 4, by - 9, 2, 3); ctx.fillRect(x + 2, by - 9, 2, 3);
      break;
    }
    case 'facture': {
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(time * 4 + e.hx) * 0.2);
      ctx.fillStyle = '#fffdf5'; ctx.fillRect(-13, -9, 26, 18); ctx.strokeStyle = '#636e72'; ctx.lineWidth = 1; ctx.strokeRect(-13, -9, 26, 18);
      ctx.beginPath(); ctx.moveTo(-13, -9); ctx.lineTo(0, 1); ctx.lineTo(13, -9); ctx.stroke();
      ctx.fillStyle = '#d63031'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('IMPAYÉ', 0, 7);
      const f = Math.sin(time * 16) * 5; ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.moveTo(-13, -4); ctx.lineTo(-22, -10 + f); ctx.lineTo(-13, 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(13, -4); ctx.lineTo(22, -10 + f); ctx.lineTo(13, 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'fantomesim': {
      const wob = Math.sin(time * 4 + e.hx) * 3;
      ctx.fillStyle = 'rgba(162,155,254,.75)'; ctx.beginPath(); ctx.arc(x, y - 3 + wob, 11, Math.PI, 0); ctx.lineTo(x + 11, y + 12 + wob);
      for (let k = 0; k < 4; k++) ctx.lineTo(x + 11 - (k + 0.5) * 5.5, y + (k % 2 ? 12 : 7) + wob); ctx.lineTo(x - 11, y + 12 + wob); ctx.fill();
      ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 5, y - 6 + wob, 3, 4); ctx.fillRect(x + 2, y - 6 + wob, 3, 4);
      ctx.fillStyle = 'rgba(46,204,113,.8)'; ctx.beginPath(); ctx.moveTo(x, y - 24 + wob); ctx.lineTo(x + 4, y - 18 + wob); ctx.lineTo(x, y - 12 + wob); ctx.lineTo(x - 4, y - 18 + wob); ctx.fill();
      break;
    }
    // --- Tombeau de Tomb Raideur ---
    case 'momie': {
      const by = e.y + e.h;
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(x - 9, e.y + 2, 18, e.h - 2);
      ctx.strokeStyle = '#b8a888'; ctx.lineWidth = 1.5; for (let k = 0; k < 8; k++) { ctx.beginPath(); ctx.moveTo(x - 9, e.y + 4 + k * 4); ctx.lineTo(x + 9, e.y + 6 + k * 4 + (k % 2 ? -2 : 2)); ctx.stroke(); }
      ctx.fillStyle = '#ffd93d'; ctx.fillRect(x - 5, e.y + 7, 3, 3); ctx.fillRect(x + 2, e.y + 7, 3, 3);
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + e.dir * 6, e.y + 14); ctx.lineTo(x + e.dir * 20, e.y + 14 + Math.sin(time * 3) * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(232,220,192,.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - e.dir * 8, e.y + 20); ctx.quadraticCurveTo(x - e.dir * 16, e.y + 26, x - e.dir * 14 + Math.sin(time * 4) * 3, by); ctx.stroke();
      break;
    }
    case 'chauvesouris': {
      const f = Math.sin(time * 24) * 6;
      ctx.fillStyle = '#2d1f3d'; ctx.beginPath(); ctx.ellipse(x, y, 5, 6, 0, 0, 7); ctx.fill();
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + sd * 3, y - 2); ctx.lineTo(x + sd * 14, y - 6 + f); ctx.lineTo(x + sd * 10, y + 2); ctx.lineTo(x + sd * 13, y + 4 + f * 0.5); ctx.lineTo(x + sd * 3, y + 3); ctx.fill(); }
      ctx.fillStyle = '#ff4757'; ctx.fillRect(x - 3, y - 3, 2, 2); ctx.fillRect(x + 1, y - 3, 2, 2);
      break;
    }
    case 'rocher': {
      ctx.save(); ctx.translate(x, y); ctx.rotate(e.rot || 0);
      ctx.fillStyle = '#8a7a64'; ctx.beginPath(); ctx.arc(0, 0, 17, 0, 7); ctx.fill();
      ctx.fillStyle = '#6f614e'; ctx.beginPath(); ctx.arc(-6, -5, 4, 0, 7); ctx.arc(7, 4, 5, 0, 7); ctx.arc(-3, 9, 3, 0, 7); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#111'; ctx.fillRect(x - 6, y - 4, 4, 3); ctx.fillRect(x + 2, y - 4, 4, 3);
      break;
    }
    case 'flechettes': {
      ctx.fillStyle = '#9c8457'; ctx.fillRect(e.x, e.y, e.w, e.h); ctx.strokeStyle = '#6f5a35'; ctx.lineWidth = 2; ctx.strokeRect(e.x + 1, e.y + 1, e.w - 2, e.h - 2);
      ctx.fillStyle = '#4a3a20'; ctx.beginPath(); ctx.arc(x, y - 5, 6, 0, 7); ctx.fill(); // visage gravé
      ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 4, y - 7, 2, 2); ctx.fillRect(x + 2, y - 7, 2, 2);
      ctx.fillStyle = '#2d3436'; ctx.fillRect(x + e.dir * 10 - 2, y - 4, 4, 3); ctx.fillRect(x + e.dir * 10 - 2, y + 7, 4, 3);
      break;
    }
    case 'mouche': case 'scarabee': { // (la mouche garde son dessin plus bas)
      if (e.type === 'scarabee') {
        ctx.fillStyle = '#1abc9c'; ctx.beginPath(); ctx.ellipse(x, y, 6, 5, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#0e6655'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.stroke();
        ctx.fillStyle = 'rgba(200,230,255,.6)'; const fl = Math.sin(time * 50) * 2; ctx.beginPath(); ctx.ellipse(x - 3, y - 5 - fl, 3, 2, -0.5, 0, 7); ctx.ellipse(x + 3, y - 5 - fl, 3, 2, 0.5, 0, 7); ctx.fill();
        break;
      }
      ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.ellipse(x, y, 5, 4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(200,230,255,.7)'; const fl = Math.sin(time * 60) * 2; ctx.beginPath(); ctx.ellipse(x - 2, y - 4 - fl, 3, 2, -0.5, 0, 7); ctx.ellipse(x + 2, y - 4 - fl, 3, 2, 0.5, 0, 7); ctx.fill();
      ctx.fillStyle = '#c0392b'; ctx.fillRect(x + 2, y - 2, 2, 2);
      break;
    }
    // --- ARK ---
    case 'dodo': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#8395a7'; ctx.beginPath(); ctx.ellipse(-2, 3, 11, 9, 0, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(7, -6, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#f6e58d'; ctx.beginPath(); ctx.moveTo(11, -8); ctx.quadraticCurveTo(20, -6, 17, 0); ctx.lineTo(11, -3); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(8, -8, 2.5, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(8, -9, 1.5, 1.5);
      ctx.fillStyle = '#f6e58d'; ctx.fillRect(-5, 11, 2, 5); ctx.fillRect(1, 11, 2, 5); ctx.fillStyle = '#dfe6e9'; ctx.beginPath(); ctx.arc(-12, 0, 4, 0, 7); ctx.fill();
      ctx.restore();
      break;
    }
    case 'raptor': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      if (e.st === 'tele') ctx.translate(rand(-1.5, 1.5), 0);
      ctx.fillStyle = '#9b7b4b'; ctx.beginPath(); ctx.ellipse(-2, 0, 12, 7, -0.15, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-12, -1); ctx.lineTo(-24, -6); ctx.lineTo(-12, 4); ctx.fill(); ctx.beginPath(); ctx.ellipse(12, -8, 7, 4, -0.3, 0, 7); ctx.fill();
      ctx.fillStyle = '#5d4a2c'; for (let k = 0; k < 3; k++) ctx.fillRect(-8 + k * 5, -6, 2, 5);
      const r2 = e.st === 'charge' ? Math.sin(time * 30) * 3 : 0; ctx.fillStyle = '#7a5f36'; ctx.fillRect(-4, 5, 3, 8 + r2); ctx.fillRect(3, 5, 3, 8 - r2);
      ctx.fillStyle = '#f9ca24'; ctx.fillRect(14, -10, 2, 2); ctx.fillStyle = '#fff'; ctx.fillRect(15, -6, 1.5, 2); ctx.fillRect(17, -6, 1.5, 2);
      ctx.restore();
      break;
    }
    case 'ptero': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      const f = Math.sin(time * 7) * 8;
      ctx.fillStyle = '#a0522d'; ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(-20, -6 + f); ctx.lineTo(-10, 3); ctx.lineTo(10, 3); ctx.lineTo(20, -6 + f); ctx.lineTo(2, 0); ctx.fill();
      ctx.fillStyle = '#8b4513'; ctx.beginPath(); ctx.ellipse(0, 1, 6, 4, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(18, 1); ctx.lineTo(4, 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(2, -2); ctx.lineTo(-6, -8); ctx.lineTo(4, -4); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(4, -2, 1.5, 1.5);
      ctx.restore();
      break;
    }
    case 'dilo': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#6ab04c'; ctx.beginPath(); ctx.ellipse(-3, 4, 11, 7, 0, 0, 7); ctx.fill(); ctx.fillRect(4, -8, 5, 12);
      if (e.st === 'tele') { ctx.fillStyle = '#ff7f50'; ctx.beginPath(); ctx.arc(8, -8, 12, 0, 7); ctx.fill(); ctx.fillStyle = '#f9ca24'; ctx.beginPath(); ctx.arc(8, -8, 8, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#6ab04c'; ctx.beginPath(); ctx.ellipse(10, -9, 6, 4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c0392b'; ctx.fillRect(4, -16, 2, 4); ctx.fillRect(8, -16, 2, 4); ctx.fillStyle = '#111'; ctx.fillRect(11, -11, 2, 2);
      ctx.fillStyle = '#4e8a36'; ctx.beginPath(); ctx.moveTo(-13, 3); ctx.lineTo(-22, 8); ctx.lineTo(-12, 8); ctx.fill(); ctx.fillRect(-6, 10, 3, 5); ctx.fillRect(1, 10, 3, 5);
      ctx.restore();
      break;
    }
    case 'compy': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#7bed9f'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 4, -0.2, 0, 7); ctx.fill(); ctx.beginPath(); ctx.arc(6, -4, 3.5, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(-12, -3); ctx.lineTo(-5, 2); ctx.fill(); ctx.fillStyle = '#2ecc71'; ctx.fillRect(-2, 3, 2, 4); ctx.fillRect(2, 3, 2, 4);
      ctx.fillStyle = '#111'; ctx.fillRect(7, -5, 1.5, 1.5);
      ctx.restore();
      break;
    }
    // --- Boss des nouveaux niveaux ---
    case 'xeno': {
      if (e.intangible) { // dans les conduits : seul le bip du détecteur trahit sa position
        ctx.globalAlpha = 1; const pr = (time * 1.5) % 1;
        ctx.strokeStyle = `rgba(123,237,159,${1 - pr})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 8 + pr * 40, 0, 7); ctx.stroke();
        ctx.fillStyle = '#7bed9f'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center'; ctx.fillText('bip', x, y + 18);
        break;
      }
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      ctx.fillStyle = '#1e272e'; ctx.beginPath(); ctx.ellipse(-4, 4, 20, 10, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(16, -6, 18, 7, -0.25, 0, 7); ctx.fill(); // tête allongée
      ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 4; for (const lx of [-16, -6, 4, 12]) { ctx.beginPath(); ctx.moveTo(lx, 10); ctx.lineTo(lx + (e.st === 'prowl' ? Math.sin(time * 14 + lx) * 4 : 0), 20); ctx.stroke(); }
      ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-22, 2); ctx.quadraticCurveTo(-40, -14 + Math.sin(time * 5) * 6, -50, -4); ctx.stroke();
      ctx.fillStyle = '#a4b0be'; ctx.beginPath(); ctx.moveTo(-50, -4); ctx.lineTo(-58, -10); ctx.lineTo(-54, 0); ctx.fill();
      for (let k = 0; k < 3; k++) { ctx.fillStyle = '#2d3436'; ctx.fillRect(-14 + k * 6, -8, 3, 6); }
      ctx.fillStyle = '#dfe6e9'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(24 + k * 3, -2); ctx.lineTo(25 + k * 3, 2); ctx.lineTo(26 + k * 3, -2); ctx.fill(); }
      ctx.fillStyle = 'rgba(164,176,190,.5)'; ctx.beginPath(); ctx.ellipse(12, -10, 10, 3, -0.25, 0, 7); ctx.fill();
      ctx.restore();
      if (e.raged) { ctx.fillStyle = 'rgba(123,237,159,.6)'; for (let k = 0; k < 2; k++) { ctx.beginPath(); ctx.arc(x + e.dir * (28 + k * 5), y + 4 + ((time * 40 + k * 7) % 14), 2, 0, 7); ctx.fill(); } } // bave acide
      break;
    }
    case 'soleil': {
      const pul = 1 + Math.sin(time * 4) * 0.04 + (e.prog || 0) / 600, red = Math.floor(180 - (e.prog || 0));
      ctx.strokeStyle = '#ffb142'; ctx.lineWidth = 4; for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + time * 0.5; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * 38 * pul, y + Math.sin(a) * 38 * pul); ctx.lineTo(x + Math.cos(a) * 50 * pul, y + Math.sin(a) * 50 * pul); ctx.stroke(); }
      ctx.shadowColor = '#ff9f1c'; ctx.shadowBlur = 30; ctx.fillStyle = `rgb(255,${clamp(red, 60, 200)},40)`; ctx.beginPath(); ctx.arc(x, y, 35 * pul, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = '#7a2e00'; ctx.fillRect(x - 13, y - 8, 7, 7); ctx.fillRect(x + 6, y - 8, 7, 7);
      ctx.strokeStyle = '#7a2e00'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y + 14, 9, Math.PI + 0.4, -0.4); ctx.stroke();
      const left = Math.max(0, Math.ceil(22 * (1 - (e.prog || 0) / 100)));
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('Supernova dans ' + left + ' min', x, e.y + e.h + 26);
      break;
    }
    case 'peintresse': {
      const by = e.y + e.h;
      ctx.fillStyle = '#2d1b3d'; ctx.beginPath(); ctx.moveTo(x - 20, by); ctx.lineTo(x - 8, e.y + 22); ctx.lineTo(x + 8, e.y + 22); ctx.lineTo(x + 20, by); ctx.fill();
      ctx.fillStyle = '#f5e6c8'; ctx.beginPath(); ctx.arc(x, e.y + 14, 10, 0, 7); ctx.fill();
      ctx.fillStyle = '#c9a96e'; ctx.beginPath(); ctx.moveTo(x - 14, e.y + 10); ctx.lineTo(x, e.y - 8); ctx.lineTo(x + 14, e.y + 10); ctx.fill();
      ctx.fillStyle = '#111'; ctx.fillRect(x - 5, e.y + 12, 3, 2); ctx.fillRect(x + 2, e.y + 12, 3, 2);
      ctx.strokeStyle = '#8d6e63'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + e.dir * 12, e.y + 30); ctx.lineTo(x + e.dir * 32, e.y + 6); ctx.stroke();
      ctx.fillStyle = '#ff6b6b'; ctx.beginPath(); ctx.arc(x + e.dir * 33, e.y + 4, 4, 0, 7); ctx.fill();
      ctx.font = 'bold 34px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(245,230,200,.85)'; ctx.fillText(e.raged ? '32' : '33', x, e.y - 18);
      break;
    }
    case 'demolisseur': {
      const by = e.y + e.h;
      ctx.save(); if (e.st === 'tele') ctx.translate(rand(-2, 2), 0);
      ctx.fillStyle = '#4a4a3a'; ctx.fillRect(x - 22, e.y + 18, 44, e.h - 30); ctx.fillStyle = '#3d3528'; ctx.fillRect(x - 18, by - 13, 13, 13); ctx.fillRect(x + 5, by - 13, 13, 13);
      ctx.fillStyle = '#f39c12'; ctx.fillRect(x - 22, e.y + 22, 44, 5); // gilet de chantier
      ctx.fillStyle = '#8fae6f'; ctx.beginPath(); ctx.arc(x, e.y + 12, 12, 0, 7); ctx.fill();
      ctx.fillStyle = '#f9ca24'; ctx.beginPath(); ctx.arc(x, e.y + 8, 13, Math.PI, 0); ctx.fill(); ctx.fillRect(x - 15, e.y + 6, 30, 3); // casque
      ctx.fillStyle = '#c0392b'; ctx.fillRect(x - 6, e.y + 12, 4, 4); ctx.fillRect(x + 2, e.y + 12, 4, 4);
      if (e.raged) { const blink = e.bomb < 1.5 ? Math.sin(time * 30) > 0 : Math.sin(time * 6) > 0; ctx.fillStyle = '#2d3436'; ctx.fillRect(x - 8, e.y + 32, 16, 12); ctx.fillStyle = blink ? '#ff4757' : '#7a1c24'; ctx.beginPath(); ctx.arc(x, e.y + 38, 4, 0, 7); ctx.fill(); }
      ctx.restore();
      if (e.st === 'stun') { ctx.fillStyle = '#ffd93d'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; for (let k = 0; k < 3; k++) ctx.fillText('★', x + Math.cos(time * 6 + k * 2) * 20, e.y - 6 + Math.sin(time * 6 + k * 2) * 5); }
      break;
    }
    case 'faucheuse': {
      const wob = Math.sin(time * 2.5) * 3;
      ctx.fillStyle = '#1e1e24'; ctx.beginPath(); ctx.moveTo(x, e.y + wob); ctx.quadraticCurveTo(x + 22, e.y + 10 + wob, x + 20, e.y + e.h + wob);
      for (let k = 0; k < 5; k++) ctx.lineTo(x + 20 - (k + 0.5) * 8, e.y + e.h - (k % 2 ? 0 : 6) + wob); ctx.lineTo(x - 20, e.y + e.h + wob); ctx.quadraticCurveTo(x - 22, e.y + 10 + wob, x, e.y + wob); ctx.fill();
      ctx.fillStyle = '#dfe6e9'; ctx.beginPath(); ctx.arc(x, e.y + 16 + wob, 8, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(x - 4, e.y + 14 + wob, 3, 3); ctx.fillRect(x + 1, e.y + 14 + wob, 3, 3);
      ctx.strokeStyle = '#6d4c41'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + e.dir * 18, e.y + e.h + wob); ctx.lineTo(x + e.dir * 18, e.y - 10 + wob); ctx.stroke();
      ctx.fillStyle = '#dfe6e9'; ctx.beginPath(); ctx.moveTo(x + e.dir * 18, e.y - 10 + wob); ctx.quadraticCurveTo(x + e.dir * 46, e.y - 12 + wob, x + e.dir * 50, e.y + 8 + wob); ctx.quadraticCurveTo(x + e.dir * 40, e.y - 2 + wob, x + e.dir * 18, e.y - 3 + wob); ctx.fill();
      ctx.fillStyle = '#2ecc71'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♦', x, e.y - 14 + wob);
      break;
    }
    case 'pharaon': {
      const by = e.y + e.h;
      ctx.fillStyle = '#e8dcc0'; ctx.fillRect(x - 14, e.y + 22, 28, e.h - 22);
      ctx.strokeStyle = '#b8a888'; ctx.lineWidth = 1.5; for (let k = 0; k < 9; k++) { ctx.beginPath(); ctx.moveTo(x - 14, e.y + 24 + k * 4); ctx.lineTo(x + 14, e.y + 26 + k * 4); ctx.stroke(); }
      ctx.fillStyle = '#f9ca24'; ctx.fillRect(x - 16, e.y + 20, 32, 6); // collier
      ctx.fillStyle = '#1e3799'; ctx.beginPath(); ctx.moveTo(x - 18, e.y + 26); ctx.lineTo(x - 12, e.y); ctx.lineTo(x + 12, e.y); ctx.lineTo(x + 18, e.y + 26); ctx.fill();
      ctx.fillStyle = '#f9ca24'; for (let k = 0; k < 4; k++) ctx.fillRect(x - 16 + k * 2, e.y + 6 + k * 5, 4, 2);
      ctx.fillStyle = '#d4a373'; ctx.fillRect(x - 9, e.y + 4, 18, 16);
      ctx.fillStyle = '#111'; ctx.fillRect(x - 7, e.y + 9, 5, 2); ctx.fillRect(x + 2, e.y + 9, 5, 2); ctx.fillStyle = '#1e3799'; ctx.fillRect(x - 2, e.y + 18, 4, 7);
      ctx.fillStyle = e.hp < e.maxHp / 2 ? '#ff4757' : '#ffd93d'; ctx.fillRect(x - 6, e.y + 9, 2, 2); ctx.fillRect(x + 4, e.y + 9, 2, 2);
      ctx.strokeStyle = '#f9ca24'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x + e.dir * 22, e.y + 24, 4, 5, 0, 0, 7); ctx.moveTo(x + e.dir * 22, e.y + 29); ctx.lineTo(x + e.dir * 22, by - 6); ctx.stroke();
      ctx.globalAlpha = 1; drawSarcophage(e);
      break;
    }
    case 'pteroAlpha': drawPtero(e); break;
    case 'rex': {
      ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
      if (e.down) { ctx.globalAlpha = 1; ctx.translate(0, 8); ctx.scale(1, -0.8); } // K.O. : sur le dos
      if (e.st === 'tele') ctx.translate(rand(-2, 2), 0);
      ctx.fillStyle = '#5b7a3a'; ctx.beginPath(); ctx.ellipse(-8, 4, 32, 18, -0.1, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-36, 0); ctx.lineTo(-60, -6); ctx.lineTo(-36, 12); ctx.fill();
      ctx.beginPath(); ctx.ellipse(28, -14, 20, 12, -0.15, 0, 7); ctx.fill();
      const jaw = e.st === 'tele' || e.say === 'ROOOAAAR' && e.sayLife > 0 ? 8 : 2;
      ctx.fillStyle = '#4a6630'; ctx.beginPath(); ctx.moveTo(14, -4); ctx.lineTo(46, -4 + jaw); ctx.lineTo(14, 4 + jaw); ctx.fill();
      ctx.fillStyle = '#fff'; for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(22 + k * 5, -5); ctx.lineTo(24 + k * 5, -1); ctx.lineTo(26 + k * 5, -5); ctx.fill(); }
      ctx.fillStyle = '#4a6630'; const r2 = e.st === 'charge' ? Math.sin(time * 26) * 5 : 0; ctx.fillRect(-18, 18, 10, 10 + r2); ctx.fillRect(2, 18, 10, 10 - r2);
      ctx.fillRect(18, 0, 6, 3); // petits bras
      ctx.fillStyle = '#f9ca24'; ctx.fillRect(32, -20, 4, 4); ctx.fillStyle = '#111'; ctx.fillRect(34, -19, 2, 2);
      for (let k = 0; k < 5; k++) { ctx.fillStyle = '#3d5426'; ctx.fillRect(-26 + k * 9, -13, 4, 4); }
      ctx.restore();
      if (e.st === 'stun') { ctx.fillStyle = '#ffd93d'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; for (let k = 0; k < 3; k++) ctx.fillText('★', x + Math.cos(time * 6 + k * 2) * 26, e.y - 6 + Math.sin(time * 6 + k * 2) * 5); }
      if (e.down) { ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('K.O. — se relève dans ' + Math.ceil(e.downT) + ' s', x, e.y - 14); }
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
    case 'julien': drawCar(e, '#ff8c1a', swapBoss('julien') ? 'NARU' : 'JULIEN'); break;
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
    default: if (e.type === 'cible') drawCible(e); else if (e.type === 'essaim') drawEssaimBody(e); else if (e.type === 'balteux') drawBalteux(e); else if (KIT_BODY[e.type]) KIT_BODY[e.type](e); else if (EDEF[e.type].kit) kitDraw(e);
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
function drawBubble(x, y, text, bg = '#fff', tag = null) {
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  const w = ctx.measureText(text).width + 12;
  const bx = clamp(x - w / 2, camX + 4, camX + W - w - 4);
  ctx.fillStyle = bg; ctx.strokeStyle = tag ? tag.col : '#111'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(bx, y - 24, w, 18, 6); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 4, y - 7); ctx.lineTo(x, y); ctx.lineTo(x + 4, y - 7); ctx.fill();
  ctx.fillStyle = '#111'; ctx.textAlign = 'left'; ctx.fillText(text, bx + 6, y - 11);
  if (tag) { // étiquette du nom au-dessus de la bulle : on voit tout de suite qui parle
    ctx.font = 'bold 10px "Trebuchet MS", sans-serif'; const tw = ctx.measureText(tag.name).width + 10;
    ctx.fillStyle = tag.col; ctx.beginPath(); ctx.roundRect(bx + 4, y - 37, tw, 14, 4); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(tag.name, bx + 9, y - 26.5);
  }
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
      drawPlatTile(F, px, py, room.grid[y][x - 1] !== 2, room.grid[y][x + 1] !== 2, x);
    } else if (t === 5 && room.wall && x === room.wall.tx) { // rempart du Mouton architecte (Tiny Glade)
      ctx.fillStyle = '#d8c7a3'; ctx.fillRect(px, py, TILE, TILE); ctx.fillStyle = '#b8a582'; ctx.fillRect(px, py + 14, TILE, 2); ctx.fillRect(px + (y % 2 ? 8 : 20), py, 2, 14); ctx.fillRect(px + (y % 2 ? 20 : 8), py + 16, 2, 14);
      if (y === 0 || room.grid[y - 1][x] !== 5) { ctx.fillStyle = '#7bc96f'; ctx.fillRect(px - 2, py - 3, TILE + 4, 5); }
      const hk = room.wall.hp[y] != null ? room.wall.hp[y] / room.wall.max : 1; // fissures : la pierre s'abîme sous les tirs
      if (hk < 0.75) { ctx.strokeStyle = 'rgba(60,40,20,.75)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(px + 6, py + 3); ctx.lineTo(px + 14, py + 12); ctx.lineTo(px + 10, py + 22); if (hk < 0.4) { ctx.moveTo(px + 14, py + 12); ctx.lineTo(px + 25, py + 9); ctx.moveTo(px + 10, py + 22); ctx.lineTo(px + 22, py + 27); } ctx.stroke(); }
    } else if (t === 5) { // barricade de pieux (Démolisseur)
      const top = y === 0 || room.grid[y - 1][x] !== 5;
      ctx.fillStyle = '#7a5230'; for (let k = 0; k < 3; k++) ctx.fillRect(px + 3 + k * 10, py + (top ? 8 : 0), 7, TILE - (top ? 8 : 0));
      if (top) { ctx.fillStyle = '#a0734a'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(px + 3 + k * 10, py + 8); ctx.lineTo(px + 6.5 + k * 10, py - 2); ctx.lineTo(px + 10 + k * 10, py + 8); ctx.fill(); } }
      ctx.fillStyle = '#4a3020'; ctx.fillRect(px, py + TILE / 2 - 2, TILE, 4);
    } else if (t === 3) {
      if (!room.open) {
        ctx.fillStyle = '#2d3436'; ctx.fillRect(px, py, TILE, TILE);
        ctx.fillStyle = '#d63031'; ctx.fillRect(px + 4, py, 4, TILE); ctx.fillRect(px + 14, py, 4, TILE); ctx.fillRect(px + 24, py, 4, TILE);
      } else {
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(px, py, TILE, TILE);
      }
    }
  }
  // trappe du sol
  if (room.down !== null) {
    const x = room.down * TILE, y = (ROWS - 1) * TILE;
    ctx.fillStyle = room.open ? '#3d3d4d' : '#2d3436'; ctx.fillRect(x, y, TILE * 4, room.open ? 9 : TILE);
    ctx.fillStyle = room.open ? '#ffd93d' : '#d63031'; for (let k = 0; k < 8; k++) ctx.fillRect(x + 4 + k * 15, y + 2, 7, 4);
  }
  // portes ouvertes : flèches + enseignes néon vers les lieux clés
  if (room.open) {
    const a = 0.5 + Math.sin(time * 6) * 0.4;
    for (const d in cell.doors) {
      if (!cell.doors[d]) continue;
      const pos = doorPos(d), n = neighbor(cell, d), sign = roomSign(n);
      ctx.fillStyle = `rgba(123,237,159,${a})`; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText({ L: '◀', R: '▶', U: '▲', D: '▼' }[d], pos.ax, pos.ay);
      if (sign) {
        ctx.save(); ctx.font = 'bold 18px "Trebuchet MS"'; ctx.textAlign = pos.align; ctx.shadowColor = sign.col; ctx.shadowBlur = 14 + Math.sin(time * 5) * 4;
        ctx.fillStyle = sign.col; ctx.fillText(sign.txt, pos.sx, pos.sy); ctx.restore();
      } else if (n && n.visited && n.room && n.room.cleared) {
        ctx.font = '12px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.textAlign = pos.align; ctx.fillText('✔', pos.sx, pos.sy);
      }
    }
  }
  if (room.portal) { // portail vers l'étage suivant
    const p = room.portal, x = p.x + p.w / 2, y = p.y + p.h / 2;
    ctx.save(); ctx.shadowColor = '#c77dff'; ctx.shadowBlur = 24;
    for (let k = 0; k < 3; k++) { ctx.strokeStyle = ['#c77dff', '#ff8ad8', '#7fd8ff'][k]; ctx.lineWidth = 4; ctx.beginPath(); ctx.ellipse(x, y, 24 - k * 6, 36 - k * 9, 0, time * (2 + k) + k, time * (2 + k) + k + 4.5); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.textAlign = 'center';
    ctx.fillText(floorIdx === levels.length - 1 ? 'Vers le BFO ▶' : 'Étage suivant ▶', x, p.y - 10);
    if (overlap(P, p)) drawBubble(x, p.y - 26, `[${K('act')}] ${floorIdx === levels.length - 1 ? 'Rejoindre le BFO' : 'Entrer dans le portail'}`, '#f3e0ff');
  }
}
// une case de plateforme, habillée selon le niveau (l = bout gauche, r = bout droit)
function drawPlatTile(F, px, py, l, r, i) {
  const c = ctx, T = TILE;
  const base = (col, h = 9) => { c.fillStyle = col; c.fillRect(px, py, T, h); };
  switch (F.key) {
    case 'narubar': // étagère de bar en bois, avec une bouteille de temps en temps
      base('#8a5a3c', 8); c.fillStyle = '#6b4226'; c.fillRect(px, py + 6, T, 2); c.fillRect(px + (i % 2 ? 3 : 17), py + 2, 8, 1);
      if (l || r) { c.fillStyle = '#5a3a2e'; c.fillRect(l ? px + 2 : px + T - 6, py + 8, 4, 8); }
      if (i % 3 === 0) { c.fillStyle = ['#2ecc71', '#e67e22', '#9b59b6'][i % 9 / 3 | 0]; c.fillRect(px + 12, py - 12, 6, 12); c.fillRect(px + 14, py - 16, 2, 4); }
      break;
    case 'abysses': // récif de corail arrondi, plein de trous
      c.fillStyle = '#3fb3a6'; c.beginPath(); c.roundRect(px - (l ? 0 : 1), py, T + (l || r ? 1 : 2), 10, [l ? 5 : 0, r ? 5 : 0, r ? 5 : 0, l ? 5 : 0]); c.fill();
      c.fillStyle = '#2a7a85'; c.beginPath(); c.arc(px + 8 + (i % 3) * 5, py + 5, 2, 0, 7); c.arc(px + 22 - (i % 2) * 6, py + 4, 1.5, 0, 7); c.fill();
      if (i % 4 === 1) { c.fillStyle = '#ff6b9a'; c.fillRect(px + 10, py - 6, 3, 6); c.fillRect(px + 7, py - 4, 3, 2); c.fillRect(px + 13, py - 5, 3, 2); }
      break;
    case 'arene': // pad de boost : bande sombre, flèches orange qui défilent
      base('#2d2d44', 9); c.fillStyle = '#ff8c1a'; c.fillRect(px, py, T, 2);
      c.fillStyle = `rgba(255,140,26,${0.35 + 0.35 * Math.sin(time * 6 - i)})`; c.beginPath(); c.moveTo(px + 9, py + 3); c.lineTo(px + 16, py + 5.5); c.lineTo(px + 9, py + 8); c.fill();
      break;
    case 'station': // caillebotis métallique, bord jaune et noir
      base('#5d6b62', 9); c.fillStyle = '#2b3530'; for (let k = 3; k < T; k += 6) c.fillRect(px + k, py + 3, 3, 4);
      if (l || r) { for (let k = 0; k < 3; k++) { c.fillStyle = k % 2 ? '#111' : '#f9ca24'; c.fillRect(l ? px + k * 3 : px + T - 9 + k * 3, py, 3, 9); } }
      break;
    case 'outer': // planche d'Âtrebois et cordages, liseré bleu nomai
      base('#b07a42', 8); c.fillStyle = '#7a5230'; c.fillRect(px, py + 6, T, 2); c.fillRect(px + T - 1, py, 1, 8);
      c.fillStyle = '#7fd8ff'; c.globalAlpha = 0.6 + 0.3 * Math.sin(time * 2 + i); c.fillRect(px, py + 8, T, 1.5); c.globalAlpha = 1;
      if (l || r) { c.strokeStyle = '#e0c9a6'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(l ? px + 3 : px + T - 3, py); c.lineTo(l ? px + 3 : px + T - 3, py - 30); c.stroke(); }
      break;
    case 'supermarche': // étagère de rayon, étiquette de prix
      base('#4a525b', 7); c.fillStyle = '#ff7b54'; c.fillRect(px, py, T, 2); c.fillRect(px, py + 7, T, 3); c.fillStyle = '#dfe6e9'; c.fillRect(px, py + 2, T, 1);
      if (i % 3 === 0) { c.fillStyle = '#fffbe6'; c.fillRect(px + 6, py + 7, 16, 6); c.fillStyle = '#d63031'; c.font = 'bold 5px sans-serif'; c.textAlign = 'center'; c.fillText(['1000$', '-0%', '31€'][i % 9 / 3 | 0], px + 14, py + 12); }
      if (i % 2 === 0) { c.fillStyle = ['#74b9ff', '#ffeaa7', '#55efc4', '#fab1a0'][i % 4]; c.fillRect(px + 4, py - 9, 8, 9); c.fillRect(px + 16, py - 7, 7, 7); }
      break;
    case 'clair': // corniche Belle Époque : crème, liseré doré, gouttes de peinture
      base('#e8d5a8', 8); c.fillStyle = '#c9a96e'; c.fillRect(px, py, T, 2); c.fillRect(px, py + 7, T, 2);
      c.fillStyle = '#c9a96e'; c.beginPath(); c.arc(px + 15, py + 4.5, 1.5, 0, 7); c.fill();
      if (i % 4 === 2) { c.fillStyle = ['#c77dff', '#ff6b6b', '#4d96ff'][i % 3]; c.fillRect(px + 8, py + 9, 3, 5); c.beginPath(); c.arc(px + 9.5, py + 14, 2, 0, 7); c.fill(); }
      break;
    case 'horde': // barricade de planches clouées, de travers
      c.save(); c.translate(px + T / 2, py + 4); c.rotate(((i * 37) % 7 - 3) * 0.015); c.fillStyle = (i % 2) ? '#8a7a5a' : '#7a6a4a'; c.fillRect(-T / 2 - 1, -4, T + 2, 9);
      c.fillStyle = '#3d3528'; c.fillRect(-T / 2 + 3, -1, 2, 2); c.fillRect(T / 2 - 5, -1, 2, 2); c.restore();
      if (i % 5 === 0) { c.fillStyle = '#8b2d2d'; c.fillRect(px + 12, py + 2, 6, 2); }
      break;
    case 'stardoux': // planche de ferme et touffes d'herbe
      base('#d4a017', 8); c.fillStyle = '#a07812'; c.fillRect(px, py + 6, T, 2); c.fillRect(px + (i % 2 ? 8 : 20), py + 2, 1, 4);
      c.fillStyle = '#6ab04c'; c.fillRect(px + 2, py - 3, 2, 3); c.fillRect(px + 5, py - 4, 2, 4); c.fillRect(px + 19 + (i % 3), py - 3, 2, 3);
      if (i % 5 === 3) { c.fillStyle = '#ff6b6b'; c.beginPath(); c.arc(px + 24, py - 5, 2.5, 0, 7); c.fill(); }
      break;
    case 'zims': // plan de travail de cuisine : dessus en bois, façade blanche
      base('#f6bb42', 4); c.fillStyle = '#f5f6fa'; c.fillRect(px, py + 4, T, 6); c.fillStyle = '#b2bec3'; c.fillRect(px + T - 1, py + 4, 1, 6); c.fillRect(px + 12, py + 6, 6, 1);
      if (i % 6 === 0) { c.fillStyle = '#2ecc71'; c.beginPath(); c.moveTo(px + 15, py - 14); c.lineTo(px + 19, py - 8); c.lineTo(px + 15, py - 2); c.lineTo(px + 11, py - 8); c.fill(); }
      break;
    case 'tombeau': // bloc de grès gravé
      base('#d9b779', 10); c.fillStyle = '#b8935a'; c.fillRect(px, py + 8, T, 2); c.fillRect(px + T - 1, py, 1, 10);
      c.fillStyle = '#8a6d3b'; c.font = '8px serif'; c.textAlign = 'center'; c.fillText(['☥', '◉', '△', '≋'][i % 4], px + 15, py + 8);
      break;
    case 'ark': // rondin moussu, feuilles
      c.fillStyle = '#7a5530'; c.beginPath(); c.roundRect(px - (l ? 0 : 1), py, T + (l || r ? 1 : 2), 10, [l ? 5 : 0, r ? 5 : 0, r ? 5 : 0, l ? 5 : 0]); c.fill();
      c.fillStyle = '#5a3d22'; c.fillRect(px, py + 5, T, 1); if (l) { c.fillStyle = '#c99a5b'; c.beginPath(); c.arc(px + 4, py + 5, 3, 0, 7); c.fill(); }
      c.fillStyle = '#3fa34d'; c.fillRect(px + 3 + (i % 3) * 4, py - 2, 10, 3); if (i % 3 === 0) { c.beginPath(); c.ellipse(px + 22, py - 3, 6, 2.5, -0.4, 0, 7); c.fill(); }
      break;
    default:
      base(F.plat, 9); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(px, py + 7, T, 2);
  }
}
// position d'une porte : flèche (ax, ay) et enseigne (sx, sy)
function doorPos(d) {
  const fy = (ROWS - 5) * TILE;
  if (d === 'L') return { x: 0, ax: TILE + 14, ay: fy + 4, sx: 8, sy: fy - 14, align: 'left' };
  if (d === 'R') return { x: RW, ax: RW - TILE - 14, ay: fy + 4, sx: RW - 8, sy: fy - 14, align: 'right' };
  if (d === 'U') { const x = (room.up + 1.5) * TILE; return { x, ax: x, ay: TILE + 26, sx: x, sy: TILE + 46, align: 'center' }; }
  const x = (room.down + 2) * TILE; return { x, ax: x, ay: (ROWS - 1) * TILE - 12, sx: x, sy: (ROWS - 1) * TILE - 36, align: 'center' };
}

function drawSprings() {
  if (!room.springs) return;
  const F = LV();
  for (const s of room.springs) {
    const k = s.sq > 0 ? 0.45 + (0.25 - s.sq) * 2 : 1, top = s.y + s.h - s.h * k - 4; // compression au rebond
    ctx.fillStyle = '#2d3436'; ctx.fillRect(s.x, s.y + s.h - 3, s.w, 3);
    ctx.strokeStyle = '#b2bec3'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= 4; i++) { const yy = s.y + s.h - 3 - (s.y + s.h - 3 - top - 2) * i / 4; ctx.lineTo(s.x + (i % 2 ? s.w - 5 : 5), yy); } ctx.stroke();
    ctx.fillStyle = F.plat; ctx.fillRect(s.x - 2, top - 2, s.w + 4, 5); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(s.x, top - 2, s.w, 1.5);
    ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.4 * Math.sin(time * 5 + s.x)})`; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('▲', s.x + s.w / 2, top - 6);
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
    if (!pl.used && overlap(P, pl)) drawBubble(x, pl.y - 12, `[${K('act')}] Admirer la plante : ${P.hp < P.maxHp ? '+1 ♥' : 'vie déjà pleine'}, mais +15 min de retard`, '#d4ffd9');
  }
  // cages
  for (const c of room.cages) {
    if (c.base) { ctx.fillStyle = '#7f8c8d'; ctx.fillRect(c.x - 4, c.y + c.h, c.w + 8, 24); ctx.fillStyle = '#95a5a6'; ctx.fillRect(c.x - 6, c.y + c.h, c.w + 12, 4); } // le piédestal
    drawCatHead(c.x + 15, c.y + 17, 10, c.col);
    ctx.strokeStyle = '#95a5a6'; ctx.lineWidth = 2; ctx.strokeRect(c.x, c.y, c.w, c.h);
    for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(c.x + i * 6, c.y); ctx.lineTo(c.x + i * 6, c.y + c.h); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(c.name, c.x + 15, c.y - 4);
    if (c.x + 15 > camX && c.x + 15 < camX + W && (Math.sin(time * 3 + c.x) > 0.7 || (room.enemies.length === 0 && Math.sin(time * 6) > 0))) drawBubble(c.x + 15, c.y - 14, 'à l\'aide !');
  }
  // coffres
  for (const ch of room.chests) {
    drawChest(ch);
    if (ch.x + ch.w > camX && ch.x < camX + W) ch.seen = true;
    if (!ch.opened && overlap(P, ch)) drawBubble(ch.x + ch.w / 2, ch.y - 12, P.keys ? `[${K('act')}] Ouvrir le coffre (${P.keys} clé${P.keys > 1 ? 's' : ''})` : 'Coffre verrouillé : il faut une clé', P.keys ? '#fff7d1' : '#ffd6d6');
  }
  // piédestaux
  bubbleTop = null; // haut des bulles du piédestal où se tient Naru : les répliques de Zato et de Naru passent au-dessus
  for (const pd of room.pedestals) {
    if (pd.cushion) { ctx.fillStyle = '#8e44ad'; ctx.fillRect(pd.x + 3, pd.y + 26, 24, 14); ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.ellipse(pd.x + 15, pd.y + 25, 17, 6, 0, 0, 7); ctx.fill(); }
    else if (!pd.chest) { ctx.fillStyle = '#636e72'; ctx.fillRect(pd.x - 4, pd.y + 22, pd.w + 8, 18); ctx.fillStyle = '#b2bec3'; ctx.fillRect(pd.x - 6, pd.y + 20, pd.w + 12, 5); }
    if (pd.taken) continue;
    const by = pd.y + Math.sin(time * 3 + pd.bob) * 4;
    drawItemIcon(pd.item, pd.x + 15, by + 4, WEAPONS[pd.item] ? pd.rar : null);
    if (pd.price) {
      ctx.fillStyle = P.coins >= pd.price ? '#ffd93d' : '#ff7675'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
      if (pd.full) {
        ctx.fillText(pd.price + ' ¤', pd.x + 30, pd.y + 56);
        ctx.fillStyle = '#aaa'; ctx.fillText(pd.full, pd.x + 4, pd.y + 56); ctx.fillStyle = '#ff4757'; ctx.fillRect(pd.x - 6, pd.y + 51, 20, 2);
      } else ctx.fillText(pd.price + ' ¤', pd.x + 15, pd.y + 56);
    }
    if (overlap(P, pd)) bubbleTop = pd.item === 'bague' ? pd.y - 110 : pd.item === 'talent' ? pd.y - 120 : pd.y - (canSell(pd) ? 40 : 16) - 28;
    if (pd.item === 'bague') {
      if (overlap(P, pd)) {
        drawSpeech(pd.x + 15, pd.y - 12, `💍 Bonus : ${pd.ring.bonus.desc}  ·  Malus : ${pd.ring.malus.desc}`, '#ffe3f1', 300);
        drawBubble(pd.x + 15, pd.y - 82, `[${K('act')}] Prendre la bague    [${K('sell')}] La laisser`, '#fff7d1');
      }
      continue;
    }
    if (overlap(P, pd)) {
      const inf = itemInfo(pd.item);
      if (pd.item === 'affutage') drawSpeech(pd.x + 15, pd.y - 66, 'Zato affûte ton arme : ' + affutageFx(false), '#fff3d6', 320);
      if (pd.item === 'talent') drawSpeech(pd.x + 15, pd.y - 66, `Talent « ${CH().talent} », niveau ${(P.talent || 0) + 1} → ${(P.talent || 0) + 2} : ${talentNext()}`, '#fff3d6', 320);
      const wIcons = WEAPONS[pd.item] ? perkIcons(pd.perks) : '';
      drawBubble(pd.x + 15, pd.y - 16, (pd.price ? `[${K('act')}] Acheter — ` : WEAPONS[pd.item] || pd.item === 'talent' ? `[${K('act')}] Prendre — ` : '') + (pd.up && pd.item === P.weapon ? '⬆ ' : '') + (WEAPONS[pd.item] ? inf.name + ' ' + RAR(pd.rar).name + (wIcons ? ' ' + wIcons : '') + (pd.xp ? ' · Nv ' + wpLevel(pd.xp) : '') + '  ·  ' + detailsHint() : inf.kind + ' : ' + inf.name) + ((pd.qty || 1) > 1 ? ' ×' + pd.qty : ''), '#fff7d1');
      if (canSell(pd)) {
        drawBubble(pd.x + 15, pd.y - 40, `[${K('sell')} maintenu] Revendre sur Vinted : +${sellValue(pd)} ¤`, '#ffe9a8');
        if (pd.sell > 0) { // jauge de revente, au-dessus des bulles (Naru cache le piédestal)
          const bw = 120, bx = clamp(pd.x + 15 - bw / 2, camX + 4, camX + W - bw - 4), yy = pd.y - 76;
          ctx.fillStyle = '#111'; ctx.fillRect(bx - 2, yy - 2, bw + 4, 10);
          ctx.fillStyle = '#ffd93d'; ctx.fillRect(bx, yy, bw * Math.min(1, pd.sell / SELL_TIME), 6);
        }
      }
    }
  }
  if (room.down !== null && room.open && P.onGround && cx(P) > room.down * TILE && cx(P) < (room.down + 4) * TILE)
    drawBubble(cx(P), P.y - 20, `[${K('down')}] Descendre par la trappe`, '#fff7d1');
  if (room.lou) drawLou(room.lou);
  // PNJ Zato
  if (room.npc) {
    const n = room.npc, x = cx(n), by = n.y + n.h;
    drawZato(x, by, 1, { sad: zatoBeaten });
    if (bubbleTop === null) { ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText((swapNpc('zato') ? 'Marchand Naru (intérim)' : 'Marchand Zato') + (zatoBeaten ? ' (−50 %)' : ''), x, by - 56); } // caché derrière les bulles d'un piédestal
    // comptoir
    ctx.fillStyle = '#8d6e63'; ctx.fillRect(x - 60, by - 14, 120, 14);
    const up = y0 => (bubbleTop === null ? y0 : Math.min(y0, bubbleTop)); // jamais sur les bulles d'un piédestal
    if (n.cur && n.cur.startsWith('N:')) drawSpeech(cx(P), up(P.y - 22), n.cur.slice(2), '#ffe3c2');
    else if (n.cur) drawSpeech(x, up(by - 64), n.cur, '#e0e7ff');
    if (!n.cur && dist(cx(P), cy(P), x, by - 25) < 80) drawBubble(x, up(by - 64), `[${K('act')}] Raconte-m'en une autre`, '#e0e7ff');
  }
  // Naroue
  if (room.wheel && !room.wheel.used && dist(cx(P), cy(P), room.wheel.x, room.wheel.y + room.wheel.rad) < 170) drawBubble(cx(P), P.y - 20, `[${K('act')}] Lancer la Naroue`, '#fff7d1');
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
    if (p.fade !== undefined && p.fade < 5 && Math.sin(time * 18) > 0) continue; // il clignote avant de disparaître
    if (p.kind === 'coin') {
      ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.ellipse(p.x, p.y, 6 * Math.abs(Math.cos(time * 5 + p.x)) + 1, 6, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#e1a100'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N', p.x, p.y + 3);
    } else if (p.kind === 'key') drawKey(p.x, p.y + Math.sin(time * 4 + p.x) * 2);
    else if (p.kind === 'bibite') drawBibite(p.x, p.y + Math.sin(time * 4 + p.x) * 2, 1, false);
    else drawHeart(p.x - 7, p.y - 6, 14, p.half ? 0.5 : 1);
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

function drawWpDot(k, x, y, r) { // l'icône d'arme comme en jeu (rond de sa couleur), en petit
  const inf = itemInfo(k); ctx.save();
  ctx.fillStyle = inf.col; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  ctx.fillStyle = '#111'; ctx.font = Math.round(r * 1.25) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(inf.icon, x, y + 0.5);
  ctx.restore();
}
function itemInfo(k) {
  if (k === 'gaspacho') return { name: 'Gaspacho d\'Acres', icon: '🍅', col: '#ff6b6b', kind: 'Soin' };
  if (k === 'calin') return { name: 'Câlin à emporter', icon: '🤗', col: '#ff9ff3', kind: 'Protection' };
  if (k === 'affutage') return { name: 'Affûtage de ton arme', icon: '🔧', col: '#ffd93d', kind: 'Service' };
  if (/^boost\d$/.test(k)) { const b = BOOSTS[+k[5]]; return { name: b.label, icon: ['⚔️', '❤️', '💨'][+k[5]], col: b.col, kind: 'Boost' }; }
  if (k === 'bague') return { name: 'Bague de fiançailles', icon: '💍', col: '#ff9ff3', kind: 'Bague' };
  if (k === 'cle') return { name: 'Clé de coffre', icon: '🗝️', col: '#f9ca24', kind: 'Clé' };
  if (k === 'talent') return { name: 'Talent +1 niveau', icon: '⭐', col: '#ffd93d', kind: 'Power-up' };
  if (k === 'bibite') return { name: 'Bibiffle de Bibite', icon: '🧸', col: '#ff9fd8', kind: 'Grenade' };
  if (COMPANIONS[k]) return Object.assign({ kind: 'Compagnon' }, COMPANIONS[k]);
  return Object.assign({ kind: 'Arme' }, WEAPONS[k]);
}
function drawItemIcon(k, x, y, rar = null) {
  const inf = itemInfo(k), col = inf.col;
  ctx.save();
  if (rar !== null) { // anneau de rareté (gris, bleu, mauve, doré)
    const R = RAR(rar);
    ctx.shadowColor = R.col; ctx.shadowBlur = rar ? 10 + rar * 6 : 0;
    ctx.strokeStyle = R.col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 15, 0, 7); ctx.stroke();
    if (rar === 3) for (let i = 0; i < 3; i++) { const a = time * 2 + i * 2.1; ctx.fillStyle = '#fff6c4'; ctx.fillRect(x + Math.cos(a) * 19 - 1, y + Math.sin(a) * 19 - 1, 3, 3); }
  }
  ctx.shadowColor = col; ctx.shadowBlur = 16;
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill();
  ctx.shadowBlur = 0;
  if (k === 'bibite') { ctx.restore(); drawBibite(x, y + 2, 1.15, false); return; }
  ctx.fillStyle = '#111'; ctx.font = '15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(inf.icon, x, y + 1);
  ctx.restore();
}

const lum = h => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };
function drawWheel(w) {
  const seg = Math.PI * 2 / WHEEL.length;
  ctx.save(); ctx.translate(w.x, w.y);
  ctx.fillStyle = '#5d4037'; ctx.fillRect(-8, w.rad - 10, 16, (ROWS - 1) * TILE - w.y - w.rad + 10);
  for (let i = 0; i < WHEEL.length; i++) {
    ctx.fillStyle = WHEEL[i].col; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, w.rad, w.ang + i * seg, w.ang + (i + 1) * seg); ctx.fill();
    ctx.save(); ctx.rotate(w.ang + (i + 0.5) * seg); ctx.fillStyle = lum(WHEEL[i].col) < 0.45 ? '#fff' : '#111'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'right'; ctx.fillText(WHEEL[i].label, w.rad - 8, 4); ctx.restore();
  }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, w.rad, 0, 7); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, 7); ctx.fill();
  ctx.fillStyle = '#ff9f1c'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('NA', 0, 4);
  ctx.fillStyle = '#ff2e2e'; ctx.beginPath(); ctx.moveTo(-12, -w.rad - 16); ctx.lineTo(12, -w.rad - 16); ctx.lineTo(0, -w.rad + 6); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('LA NAROUE', w.x, 100);
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#ddd'; ctx.fillText('Une chance sur deux : boost de stats, clé… ou malus', w.x, 120);
  if (w.result && !w.spd) { ctx.font = 'bold 16px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.fillText('Résultat : ' + w.result, w.x, 395); }
}

// « !calin » : un cœur qui se fait un câlin à lui-même (bras, yeux fermés, joues roses)
function drawCalin(x, y, s, fillFrac) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x - 4, y - 4, (s + 8) * fillFrac, s + 8); ctx.clip(); // à moitié perdu : on n'en voit que la moitié
  const cxh = x + s / 2, sq = 1 + Math.sin(time * 4) * 0.04;
  ctx.translate(cxh, y + s / 2); ctx.scale(sq, 1 / sq); ctx.translate(-cxh, -(y + s / 2));
  ctx.fillStyle = '#ff9ff3'; ctx.beginPath(); ctx.moveTo(cxh, y + s * 0.9); ctx.bezierCurveTo(x - s * 0.2, y + s * 0.4, x + s * 0.1, y - s * 0.2, cxh, y + s * 0.25); ctx.bezierCurveTo(x + s * 0.9, y - s * 0.2, x + s * 1.2, y + s * 0.4, cxh, y + s * 0.9); ctx.fill();
  ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x + s * 0.33, y + s * 0.42, 1.8, Math.PI * 1.1, Math.PI * 1.9); ctx.arc(x + s * 0.67, y + s * 0.42, 1.8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); // ^ ^
  ctx.fillStyle = 'rgba(255,80,120,.6)'; ctx.fillRect(x + s * 0.18, y + s * 0.5, 3, 2); ctx.fillRect(x + s * 0.72, y + s * 0.5, 3, 2);
  ctx.strokeStyle = '#f2c9a0'; ctx.lineWidth = 2.5; ctx.lineCap = 'round'; ctx.beginPath(); // les bras qui serrent
  ctx.moveTo(x - 1, y + s * 0.35); ctx.quadraticCurveTo(x + s * 0.2, y + s * 0.85, cxh + 2, y + s * 0.62);
  ctx.moveTo(x + s + 1, y + s * 0.35); ctx.quadraticCurveTo(x + s * 0.8, y + s * 0.85, cxh - 2, y + s * 0.62); ctx.stroke();
  ctx.restore();
}
function drawHeart(x, y, s, fillFrac) {
  const draw = () => { ctx.beginPath(); ctx.moveTo(x + s / 2, y + s * 0.9); ctx.bezierCurveTo(x - s * 0.2, y + s * 0.4, x + s * 0.1, y - s * 0.2, x + s / 2, y + s * 0.25); ctx.bezierCurveTo(x + s * 0.9, y - s * 0.2, x + s * 1.2, y + s * 0.4, x + s / 2, y + s * 0.9); ctx.fill(); };
  ctx.fillStyle = '#3d1f2a'; draw();
  if (fillFrac > 0) { ctx.save(); ctx.beginPath(); ctx.rect(x - 2, y - 2, (s + 4) * fillFrac, s + 4); ctx.clip(); ctx.fillStyle = '#ff4766'; draw(); ctx.restore(); }
}

function drawShots() {
  for (const b of bullets) {
    if (b.rar >= 2 && !b.meme) { // épique / légendaire : le tir brille, on sent l'arme en main
      ctx.save(); ctx.globalAlpha = b.rar === 3 ? 0.4 + 0.15 * Math.sin(time * 18) : 0.28; ctx.fillStyle = RAR(b.rar).col;
      ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(6, b.r) * (b.rar === 3 ? 2.1 : 1.7), 0, 7); ctx.fill(); ctx.restore();
    }
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.rot);
    if (b.meme) { ctx.rotate(-b.rot); ctx.font = 'bold 13px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(b.txt, 0, 0); ctx.fillStyle = b.tcol || (b.coin ? '#ffd93d' : '#00ff9c'); ctx.fillText(b.txt, 0, 0); }
    else if (b.fig) {
      ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = b.col;
      if (b.fig === 'fleche') { ctx.fillRect(-8, -1, 14, 2); ctx.beginPath(); ctx.moveTo(8, -4); ctx.lineTo(12, 0); ctx.lineTo(8, 4); ctx.fill(); }
      else if (b.fig === 'disque') { ctx.rotate(b.rot * 2); ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.fillStyle = '#ecf0f1'; ctx.fillRect(-b.r, -1, b.r * 2, 2); }
      else { ctx.fillStyle = '#ff7eb6'; ctx.fillRect(-6, -1.5, 12, 3); ctx.beginPath(); ctx.arc(6, 0, 3, 0, 7); ctx.fill(); }
    }
    else if (b.can) { ctx.fillStyle = '#b2bec3'; ctx.fillRect(-4, -5, 8, 10); ctx.fillStyle = '#e17055'; ctx.fillRect(-4, -2, 8, 4); }
    else if (b.wp === 'figurines') { // figurine en vol
      ctx.fillStyle = '#7f8c8d'; ctx.fillRect(-6, 5, 12, 3); ctx.fillStyle = '#00b894'; ctx.fillRect(-4, -6, 8, 11); ctx.beginPath(); ctx.arc(0, -8, 4, 0, 7); ctx.fill();
    }
    else if (b.wp === 'urgence') { ctx.rotate(-b.rot); ctx.fillStyle = '#636e72'; ctx.fillRect(-b.r - 1, 1, b.r * 2 + 2, b.r * 0.7); ctx.fillStyle = '#ff4757'; ctx.beginPath(); ctx.arc(0, 1, b.r, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#ffb8b8'; ctx.beginPath(); ctx.arc(-b.r * 0.35, -b.r * 0.35, b.r * 0.25, 0, 7); ctx.fill(); } // bouton rouge sur son socle
    else if (b.wp === 'patch') { ctx.rotate(-b.rot); const g = Math.random() < 0.3 ? rand(-2, 2) : 0; ctx.fillStyle = 'rgba(0,240,255,.7)'; ctx.fillRect(-b.r - 1 + g, -b.r, b.r * 2, b.r * 2); ctx.fillStyle = 'rgba(255,0,170,.7)'; ctx.fillRect(-b.r + 1 - g, -b.r, b.r * 2, b.r * 2); ctx.fillStyle = '#fcee0a'; ctx.fillRect(-b.r, -b.r, b.r * 2, b.r * 2); } // pixel buggé, décalage RVB
    else if (b.wp === 'ward') { ctx.rotate(-b.rot); ctx.fillStyle = '#74b9ff'; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.5, b.r, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#0c2461'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.55, 0, 7); ctx.fill(); } // petit œil
    else if (b.wp === 'lanceCroq') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = '#ff9f43'; ctx.beginPath(); ctx.moveTo(-b.r - 1, -2); ctx.lineTo(-b.r - 6 - Math.random() * 3, 0); ctx.lineTo(-b.r - 1, 2); ctx.fill(); ctx.fillStyle = '#c0843d'; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.3, b.r * 0.75, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#7a4e1d'; ctx.fillRect(-2, -1, 4, 2); } // mini-missile croquette
    else if (b.wp === 'drone') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = '#7fd8ff'; ctx.shadowColor = '#7fd8ff'; ctx.shadowBlur = 10; ctx.fillRect(-12, -1.5, 24, 3); ctx.fillStyle = '#fff'; ctx.fillRect(-8, -0.5, 16, 1); } // laser
    else if (b.wp === 'honteux') { ctx.rotate(-b.rot); ctx.fillStyle = '#ff9ff3'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.fillStyle = '#2d3436'; ctx.font = `bold ${b.r * 1.6}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 1); } // la commande du chat
    else if (b.ally && b.note) { ctx.rotate(-b.rot); ctx.fillStyle = b.col; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♪', 0, 0); }
    else if (b.ally) { ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); }
    else if (b.wp === 'chester') { ctx.rotate(-b.rot); ctx.fillStyle = '#c77dff'; ctx.font = `bold ${b.r * 3}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♪', 0, 0); }
    else if (b.wp === 'poulpe') { ctx.fillStyle = '#e1a95f'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.fillStyle = '#c0392b'; ctx.fillRect(-2, -2, 3, 3); ctx.fillRect(2, 1, 2, 2); }
    else if (b.wp === 'pcCarton') { ctx.rotate(b.rot * -0.7); ctx.fillStyle = '#c8a165'; ctx.fillRect(-b.r, -b.r * 0.8, b.r * 2, b.r * 1.6); ctx.strokeStyle = '#8d6e3c'; ctx.lineWidth = 2; ctx.strokeRect(-b.r, -b.r * 0.8, b.r * 2, b.r * 1.6); ctx.beginPath(); ctx.moveTo(-b.r, 0); ctx.lineTo(b.r, 0); ctx.stroke(); }
    else if (b.wp === 'pinceau') { // trait de peinture : une touche colorée allongée, avec sa traînée
      b.pc = b.pc || pick(['#a3cb38', '#ff9ff3', '#ffd93d', '#4d96ff', '#ff6b6b']);
      ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); const k = b.r / 6;
      ctx.globalAlpha = 0.4; ctx.fillStyle = b.pc; ctx.beginPath(); ctx.ellipse(-16 * k, 0, 12 * k, 2.5 * k, 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.moveTo(10 * k, 0); ctx.quadraticCurveTo(4 * k, -6 * k, -8 * k, -3 * k); ctx.quadraticCurveTo(-12 * k, 0, -8 * k, 3 * k); ctx.quadraticCurveTo(4 * k, 6 * k, 10 * k, 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(-4 * k, -2 * k, 8 * k, 1.5 * k);
    }
    else if (b.wp === 'fibre') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = '#00f5ff'; ctx.shadowColor = '#00f5ff'; ctx.shadowBlur = 10; ctx.fillRect(-14, -2, 28, 4); }
    else if (b.wp === 'claquette') { ctx.fillStyle = '#54a0ff'; ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.3, b.r * 0.6, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-2, 0, b.r * 0.5, -1.2, 1.2); ctx.stroke(); }
    else if (b.wp === 'banHammer') { ctx.fillStyle = '#8d6e63'; ctx.fillRect(-2, -2, 4, 16); ctx.fillStyle = '#b2bec3'; ctx.fillRect(-10, -10, 20, 10); ctx.fillStyle = '#d63031'; ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BAN', 0, -3); }
    else if (b.wp === 'telephone') {
      if (b.fuse === undefined) ctx.rotate(b.rot * 0.5); else ctx.rotate(-b.rot);
      ctx.fillStyle = '#2d3436'; ctx.fillRect(-5, -8, 10, 16); ctx.fillStyle = b.fuse !== undefined && Math.sin(time * 30) > 0 ? '#ff4757' : '#74b9ff'; ctx.fillRect(-4, -6, 8, 10);
      if (b.fuse !== undefined) { ctx.fillStyle = '#fff'; ctx.font = 'bold 6px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('1%', 0, 0); }
    }
    else if (b.wp === 'geopin') { // le pin ; planté, la zone d'impact et l'impact qui tombe
      ctx.rotate(-b.rot); // pas de toupie
      if (b.fuse !== undefined) {
        const R = WEAPONS.geopin.blast, k = clamp(b.fuse / WEAPONS.geopin.fuse, 0, 1);
        ctx.strokeStyle = `rgba(255,71,87,${0.35 + 0.4 * (1 - k)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,217,61,.8)'; ctx.beginPath(); ctx.arc(0, 0, R * 0.25, 0, 7); ctx.stroke();
        if (k < 0.4) { ctx.strokeStyle = '#ffd93d'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -12 - 260 * k / 0.4); ctx.lineTo(0, -12 - 260 * k / 0.4 - 40); ctx.stroke(); }
      } else ctx.rotate(Math.atan2(b.vy, b.vx) - Math.PI / 2); // la pointe vers l'avant
      ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom'; ctx.fillText('📍', 0, 4);
    }
    else if (b.wp === 'propulsion') { ctx.rotate(-b.rot); ctx.shadowColor = '#48dbfb'; ctx.shadowBlur = 12; ctx.strokeStyle = '#48dbfb'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, b.r, time * 9, time * 9 + 4.6); ctx.stroke(); ctx.fillStyle = 'rgba(200,245,255,.8)'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.4, 0, 7); ctx.fill(); }
    else if (b.wp === 'bruiteur') { // petit boîtier à antenne, qui clignote une fois collé
      ctx.rotate(b.fuse === undefined ? b.rot * 0.4 : -b.rot);
      ctx.fillStyle = '#57606f'; ctx.fillRect(-6, -5, 12, 10); ctx.strokeStyle = '#2f3542'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(4, -5); ctx.lineTo(6, -12); ctx.stroke();
      ctx.fillStyle = b.fuse !== undefined && Math.sin(time * 26) > 0 ? '#ffb142' : '#7a4a10'; ctx.beginPath(); ctx.arc(-1, 0, 2.5, 0, 7); ctx.fill();
      if (b.fuse !== undefined) { ctx.fillStyle = '#ffb142'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BIP', 0, -14); }
    }
    else if (b.wp === 'pictos') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); if (b.perfect) { ctx.shadowColor = '#ffd93d'; ctx.shadowBlur = 12; } ctx.fillStyle = b.perfect ? '#ffd93d' : '#e8d5a8'; ctx.beginPath(); ctx.moveTo(b.r * 2, 0); ctx.lineTo(0, -b.r); ctx.lineTo(-b.r * 2.4, 0); ctx.lineTo(0, b.r); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#5a3a5e'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.4, 0, 7); ctx.fill(); }
    else if (b.wp === 'barricade') { ctx.rotate(b.rot * -0.5); ctx.fillStyle = '#a0784a'; ctx.fillRect(-4, -12, 8, 24); ctx.fillStyle = '#7a5a34'; ctx.fillRect(-4, -4, 8, 2); ctx.fillRect(-4, 5, 8, 2); ctx.fillStyle = '#b2bec3'; ctx.fillRect(4, -9, 4, 1.5); ctx.fillRect(4, 0, 4, 1.5); ctx.fillRect(4, 8, 4, 1.5); }
    else if (b.wp === 'plumbob') { ctx.rotate(-b.rot); ctx.scale(Math.cos(b.age * 10), 1); ctx.fillStyle = '#2ecc71'; ctx.beginPath(); ctx.moveTo(0, -b.r * 1.7); ctx.lineTo(b.r, 0); ctx.lineTo(0, b.r * 1.7); ctx.lineTo(-b.r, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#a3f7bf'; ctx.beginPath(); ctx.moveTo(0, -b.r * 1.7); ctx.lineTo(b.r * 0.4, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill(); }
    else if (b.wp === 'pistolets') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = 'rgba(255,217,61,.35)'; ctx.fillRect(-12, -1.5, 10, 3); ctx.fillStyle = '#d9b779'; ctx.beginPath(); ctx.roundRect(-3, -b.r * 0.6, b.r * 2, b.r * 1.2, b.r * 0.6); ctx.fill(); }
    else if (b.wp === 'tranq') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = '#dfe6e9'; ctx.fillRect(-9, -1, 14, 2); ctx.fillStyle = '#a29bfe'; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-13, -4); ctx.lineTo(-11, 0); ctx.lineTo(-13, 4); ctx.fill(); ctx.fillStyle = '#6c5ce7'; ctx.fillRect(1, -2, 4, 4); ctx.fillStyle = '#b2bec3'; ctx.beginPath(); ctx.moveTo(5, -1.5); ctx.lineTo(9, 0); ctx.lineTo(5, 1.5); ctx.fill(); }
    else if (b.wp === 'croquettes') { ctx.fillStyle = '#c0843d'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.fillStyle = '#7a4e1d'; ctx.fillRect(-3, -1, 6, 2); ctx.fillRect(-1, -3, 2, 6); }
    else if (b.wp === 'ballon') {
      ctx.rotate(b.rot * 0.3); ctx.fillStyle = '#ecf0f1'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.strokeStyle = '#636e72'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#636e72'; for (let k = 0; k < 5; k++) { const a = k * 1.256; ctx.beginPath(); ctx.arc(Math.cos(a) * 7, Math.sin(a) * 7, 2.5, 0, 7); ctx.fill(); }
    }
    else if (b.wp === 'sip') { ctx.rotate(Math.sin(b.rot) * 0.4 - b.rot); ctx.fillStyle = '#f5f6fa'; ctx.fillRect(-6, -5, 12, 10); ctx.fillStyle = '#8bc34a'; ctx.fillRect(-5, -4, 10, 3); ctx.strokeStyle = '#f5f6fa'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(7, 0, 3, -1.4, 1.4); ctx.stroke(); }
    else if (b.wp === 'gta6') {
      ctx.rotate(b.rot * 0.6); ctx.shadowColor = '#a55eea'; ctx.shadowBlur = 18;
      for (let k = 0; k < 3; k++) { ctx.strokeStyle = ['#a55eea', '#ff6bcb', '#74b9ff'][k]; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, 8 + k * 6, k * 2, k * 2 + 4); ctx.stroke(); }
      ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0, 0, 7, 0, 7); ctx.fill();
      ctx.rotate(-b.rot * 0.6); ctx.shadowBlur = 0; ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(Math.min(100, Math.floor(b.age / 2.2 * 100)) + ' %', 0, -26); ctx.font = 'bold 8px sans-serif'; ctx.fillStyle = '#ff6bcb'; ctx.fillText('GTA VI', 0, 4);
    }
    else if (b.wp === 'patience') { ctx.shadowColor = '#ffd93d'; ctx.shadowBlur = 8 + 14 * (b.charge || 0); ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.fillStyle = '#fff6c4'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.5, 0, 7); ctx.fill(); }
    else if (b.wp === 'bearnais') { // petit réveil : aiguilles qui tournent, cadran qui se remplit pendant l'attente
      ctx.rotate(-b.rot);
      if (b.late === 'late') { ctx.strokeStyle = 'rgba(255,159,67,.5)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-b.vx * 0.025, -b.vy * 0.025); ctx.stroke(); }
      ctx.fillStyle = '#ff9f43'; ctx.beginPath(); ctx.arc(-5, -6, 3, 0, 7); ctx.arc(5, -6, 3, 0, 7); ctx.fill();
      ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#ff9f43'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.stroke();
      if (b.late === 'wait') { ctx.fillStyle = 'rgba(255,159,67,.45)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, b.r - 1, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, b.waitT / 1.5)); ctx.fill(); }
      ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(time * 9) * 5, Math.sin(time * 9) * 5); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(time * 0.8) * 3.5, Math.sin(time * 0.8) * 3.5); ctx.stroke();
    }
    else if (b.wp === 'comte') { ctx.rotate(-b.rot + (b.spin || 0)); ctx.fillStyle = '#ffd32a'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.strokeStyle = '#c69500'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, b.r - 1.5, 0, 7); ctx.stroke(); ctx.fillStyle = '#e1a100'; ctx.beginPath(); ctx.arc(-3, -3, 2.2, 0, 7); ctx.arc(4, 2, 1.8, 0, 7); ctx.fill(); ctx.fillStyle = '#c0392b'; ctx.font = 'bold 6px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('31€', 0, 7); }
    else if (b.wp === 'painchoc') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = '#d4a056'; ctx.beginPath(); ctx.roundRect(-b.r - 2, -b.r * 0.7, b.r * 2 + 4, b.r * 1.4, 3); ctx.fill(); ctx.fillStyle = '#5b3a1e'; ctx.fillRect(-b.r * 0.6, -1.5, 2, 3); ctx.fillRect(b.r * 0.3, -1.5, 2, 3); }
    else if (b.wp === 'manette') { ctx.rotate(b.rot * -0.6); ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.ellipse(-4, 0, 6, 5, 0, 0, 7); ctx.ellipse(4, 0, 6, 5, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ff4757'; ctx.fillRect(3, -2, 2, 2); ctx.fillStyle = '#7bed9f'; ctx.fillRect(6, 0, 2, 2); ctx.fillStyle = '#dfe6e9'; ctx.fillRect(-6, -1, 4, 1.5); ctx.fillRect(-4.8, -2.2, 1.5, 4); }
    else if (b.wp === 'micro') { ctx.rotate(-b.rot); const a = 0.25 + 0.6 * (1 - Math.min(1, b.age / 1.6)); ctx.strokeStyle = `rgba(255,159,243,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, b.r * 0.6, 0, 7); ctx.stroke(); ctx.fillStyle = `rgba(255,159,243,${a})`; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♪', Math.cos(b.age * 6) * b.r * 0.6, Math.sin(b.age * 6) * b.r * 0.6); }
    else if (b.wp === 'sablier') { ctx.rotate(b.rot * 0.3); ctx.fillStyle = '#7fd8ff'; ctx.beginPath(); ctx.moveTo(-6, -9); ctx.lineTo(6, -9); ctx.lineTo(0, 0); ctx.lineTo(6, 9); ctx.lineTo(-6, 9); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.moveTo(-3, 9); ctx.lineTo(3, 9); ctx.lineTo(0, 4); ctx.fill(); ctx.fillStyle = '#8d6e63'; ctx.fillRect(-7, -10, 14, 2); ctx.fillRect(-7, 8, 14, 2); }
    else if (b.wp === 'terminal') {
      if (b.paid) { ctx.rotate(-b.rot); ctx.scale(Math.cos(b.age * 14), 1); ctx.shadowColor = '#ffd93d'; ctx.shadowBlur = 10; ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.shadowBlur = 0; ctx.strokeStyle = '#c69500'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, b.r - 2, 0, 7); ctx.stroke(); ctx.fillStyle = '#8a6d00'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('¤', 0, 1); }
      else { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = '#f5f6fa'; ctx.fillRect(-7, -5, 14, 10); ctx.fillStyle = '#b2bec3'; ctx.fillRect(-5, -3, 10, 1.5); ctx.fillRect(-5, 0, 7, 1.5); ctx.fillStyle = '#d63031'; ctx.fillRect(-5, 2.5, 10, 1.5); }
    }
    else if (b.wp === 'yaourt') { ctx.rotate(b.rot * 0.4); ctx.fillStyle = '#fdfdfd'; ctx.beginPath(); ctx.moveTo(-5, -5); ctx.lineTo(5, -5); ctx.lineTo(4, 6); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#ff9ff3'; ctx.fillRect(-6, -7, 12, 2.5); ctx.fillStyle = '#2ecc71'; ctx.font = 'bold 5px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('$', 0, 3); }
    else if (b.wp === 'bazookat') { // missile-chat : corps de fusée, tête de chat, flamme
      ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx));
      const fl = 8 + Math.random() * 8; ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.moveTo(-12, -4); ctx.lineTo(-12 - fl, 0); ctx.lineTo(-12, 4); ctx.fill();
      ctx.fillStyle = '#b2bec3'; ctx.fillRect(-14, -5, 16, 10); ctx.fillStyle = '#d63031'; ctx.beginPath(); ctx.moveTo(-14, -5); ctx.lineTo(-18, -10); ctx.lineTo(-8, -5); ctx.moveTo(-14, 5); ctx.lineTo(-18, 10); ctx.lineTo(-8, 5); ctx.fill();
      ctx.fillStyle = '#f7a541'; ctx.beginPath(); ctx.arc(6, 0, 8, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(2, -6); ctx.lineTo(4, -13); ctx.lineTo(8, -7); ctx.moveTo(6, 6); ctx.lineTo(4, 13); ctx.lineTo(8, 7); ctx.fill(); // oreilles (au vent)
      ctx.fillStyle = '#111'; ctx.fillRect(8, -3, 2, 2); ctx.fillRect(8, 2, 2, 2); ctx.fillStyle = '#ff6b9a'; ctx.fillRect(12, -1, 2, 2);
      ctx.strokeStyle = '#111'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(12, -2); ctx.lineTo(17, -5); ctx.moveTo(12, 2); ctx.lineTo(17, 5); ctx.stroke(); // moustaches
    }
    else if (b.wp === 'batte') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.fillStyle = 'rgba(255,107,154,.55)'; ctx.fillRect(-14, -1.5, 12, 3); ctx.fillStyle = '#ff6b9a'; ctx.fillRect(-3, -2, 7, 4); ctx.fillStyle = '#fff'; ctx.fillRect(1, -1, 3, 2); } // balle d'Uzi : traceur rose
    else if (b.wp === 'katana') { // croissant de lame
      ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.globalAlpha = 0.9; ctx.fillStyle = '#e8ecf5'; ctx.shadowColor = '#9bf6ff'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(-10, 0, 24, -1.1, 1.1); ctx.arc(-18, 0, 20, 1.1, -1.1, true); ctx.fill(); ctx.globalAlpha = 1; }
    else if (b.wp === 'fleurFeu') { ctx.shadowColor = '#ff7b25'; ctx.shadowBlur = 12; ctx.fillStyle = '#ff7b25'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(b.r * 0.3, -b.r * 0.2, b.r * 0.5, 0, 7); ctx.fill(); ctx.fillStyle = '#d63031'; ctx.fillRect(-b.r, -1, 3, 3); }
    else if (b.wp === 'calin') { ctx.shadowColor = '#7fd8ff'; ctx.shadowBlur = 16; ctx.fillStyle = 'rgba(127,216,255,.85)'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-4, -6); ctx.lineTo(1, -1); ctx.lineTo(-2, 1); ctx.lineTo(4, 7); ctx.stroke(); }
    else if (b.wp === 'clip') { ctx.rotate(-b.rot + Math.atan2(b.vy, b.vx)); ctx.globalAlpha = b.echo ? 0.6 : 1; ctx.fillStyle = '#9146ff'; ctx.fillRect(-8, -5, 14, 10); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(-3, -3); ctx.lineTo(3, 0); ctx.lineTo(-3, 3); ctx.fill(); if (b.echo) { ctx.fillStyle = 'rgba(145,70,255,.35)'; ctx.fillRect(-18, -3, 10, 6); } ctx.globalAlpha = 1; }
    else if (b.wp === 'palsphere') { ctx.rotate(-b.rot + (b.spin || b.age * 8)); const r = b.r; ctx.fillStyle = '#ff4757'; ctx.beginPath(); ctx.arc(0, 0, r, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#f5f6fa'; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI); ctx.fill(); ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.stroke(); ctx.fillStyle = '#f5f6fa'; ctx.beginPath(); ctx.arc(0, 0, r * 0.35, 0, 7); ctx.fill(); ctx.stroke(); } // la sphère : rouge et blanc, bande et bouton
    else if (b.wp === 'pokemon') { ctx.fillStyle = '#f9ca24'; ctx.fillRect(-5, -7, 10, 14); ctx.fillStyle = '#fff'; ctx.fillRect(-3, -5, 6, 5); ctx.fillStyle = `hsl(${time * 400 % 360},90%,60%)`; ctx.fillRect(-3, 2, 6, 3); }
    else {
      ctx.fillStyle = b.tint || '#dfe6e9'; ctx.beginPath();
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
    if (b.kind === 'miette') { ctx.fillStyle = '#b07a3c'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, 7); ctx.arc(5, 2, 2.5, 0, 7); ctx.fill(); }
    else if (b.kind === 'zap') { ctx.strokeStyle = '#ffea00'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-4, -5); ctx.lineTo(2, 4); ctx.lineTo(10, -2); ctx.stroke(); }
    else if (b.kind === 'egg') { ctx.rotate(b.rot * 0.3); ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.ellipse(0, 0, 6, 8, 0, 0, 7); ctx.fill(); ctx.strokeStyle = '#ccc'; ctx.lineWidth = 1; ctx.stroke(); }
    else if (b.kind === 'corbeau') { ctx.scale(b.vx >= 0 ? 1 : -1, 1); ctx.fillStyle = '#1e1e24'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 5, 0, 0, 7); ctx.fill(); const f = Math.sin(time * 20) * 6; ctx.beginPath(); ctx.moveTo(-2, 0); ctx.lineTo(-6, -6 - f); ctx.lineTo(4, -1); ctx.fill(); ctx.fillStyle = '#ffd93d'; ctx.fillRect(7, -1, 4, 2); }
    else if (b.kind === 'shard') { ctx.rotate(b.rot); ctx.fillStyle = '#e8d5b0'; ctx.strokeStyle = '#2e86de'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(6, -2); ctx.lineTo(-1, 6); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (b.kind === 'tag') {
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
    } else if (b.kind === 'sphere') { ctx.fillStyle = '#ff7675'; ctx.beginPath(); ctx.arc(0, 0, b.r, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI); ctx.fill(); ctx.fillStyle = '#2d3436'; ctx.fillRect(-b.r, -1.5, b.r * 2, 3); ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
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
      ctx.rotate(b.rot); const R = b.r * 1.3; // une part de fromage (triangle à trous), pas une pièce
      ctx.fillStyle = '#fff3a8'; ctx.strokeStyle = '#c9a227'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-R, R * 0.7); ctx.lineTo(R, R * 0.7); ctx.lineTo(-R * 0.4, -R); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e0c45c'; ctx.beginPath(); ctx.arc(-R * 0.35, R * 0.2, 2.4, 0, 7); ctx.arc(R * 0.3, R * 0.4, 1.8, 0, 7); ctx.arc(-R * 0.45, -R * 0.35, 1.5, 0, 7); ctx.fill();
    } else if (b.kind === 'debris') {
      ctx.rotate(b.rot); ctx.fillStyle = '#8d6e63'; ctx.fillRect(-b.r, -b.r * 0.8, b.r * 2, b.r * 1.6); ctx.fillStyle = '#6d4c41'; ctx.fillRect(-b.r, -2, b.r * 2, 3);
    } else if (b.kind === 'laser') { ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.fillStyle = '#ff4757'; ctx.shadowColor = '#ff4757'; ctx.shadowBlur = 8; ctx.fillRect(-10, -2, 20, 4); ctx.shadowBlur = 0;
    } else if (b.kind === 'spine' || b.kind === 'dart') { ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.fillStyle = b.kind === 'dart' ? '#8d6e63' : '#2d3436'; ctx.fillRect(-9, -1.5, 16, 3); ctx.fillStyle = b.kind === 'dart' ? '#c0392b' : '#a4b0be'; ctx.beginPath(); ctx.moveTo(7, -4); ctx.lineTo(12, 0); ctx.lineTo(7, 4); ctx.fill();
    } else if (b.kind === 'marsh') { ctx.rotate(b.rot * 0.5); ctx.fillStyle = '#ff7b25'; ctx.beginPath(); ctx.arc(0, -4, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#fff3e0'; ctx.fillRect(-5, -3, 10, 9); ctx.fillStyle = '#5d4037'; ctx.fillRect(-1, 6, 2, 8);
    } else if (b.kind === 'ticket') {
      ctx.rotate(b.rot * 0.3); ctx.fillStyle = '#fffdf5'; ctx.fillRect(-16, -7, 32, 14); ctx.fillStyle = '#111'; for (let k = -14; k < 14; k += 3) ctx.fillRect(k, -6, 1.5, 4);
      ctx.font = 'bold 7px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(b.txt, 0, 6);
    } else if (b.kind === 'paint') { ctx.fillStyle = b.col; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.beginPath(); ctx.moveTo(-b.r * 0.7, -b.r * 0.6); ctx.lineTo(0, -b.r * 2); ctx.lineTo(b.r * 0.7, -b.r * 0.6); ctx.fill();
    } else if (b.kind === 'peel') { ctx.rotate(b.landed ? 0 : b.rot); ctx.fillStyle = '#f9ca24'; ctx.beginPath(); ctx.ellipse(0, 0, 7, 3, 0, 0, 7); ctx.fill(); for (const sd of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sd * 7, -2, 5, 2, sd * 0.7, 0, 7); ctx.fill(); } ctx.fillStyle = '#6d4c41'; ctx.fillRect(-1, -3, 2, 2);
    } else if (b.kind === 'mimebox') { const k = 0.35 + 0.3 * Math.sin(time * 12); ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.strokeRect(-b.r, -b.r, b.r * 2, b.r * 2); ctx.setLineDash([]); ctx.fillStyle = `rgba(255,255,255,${k * 0.3})`; ctx.fillRect(-b.r, -b.r, b.r * 2, b.r * 2);
    } else if (b.kind === 'acid' || b.kind === 'venom') { ctx.fillStyle = b.kind === 'acid' ? '#7bed9f' : '#badc58'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.beginPath(); ctx.arc(-2, -2, 2, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    } else if (b.kind === 'snow') { ctx.fillStyle = '#f5f6fa'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); ctx.fillStyle = '#c8d6e5'; ctx.beginPath(); ctx.arc(2, 2, b.r * 0.45, 0, 7); ctx.fill();
    } else if (b.kind === 'ember') { ctx.fillStyle = Math.sin(time * 30 + b.x) > 0 ? '#ffd93d' : '#ff7b25'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill();
    } else if (b.kind === 'bandage') { ctx.rotate(b.rot); ctx.fillStyle = '#f5f0e1'; ctx.fillRect(-10, -3, 20, 6); ctx.strokeStyle = '#c9bfa5'; ctx.lineWidth = 1; for (let k = -8; k < 10; k += 4) { ctx.beginPath(); ctx.moveTo(k, -3); ctx.lineTo(k + 2, 3); ctx.stroke(); }
    } else if (b.kind === 'rock') { ctx.rotate(b.rot); ctx.fillStyle = '#7f8c8d'; ctx.beginPath(); ctx.moveTo(-b.r, -2); ctx.lineTo(-3, -b.r); ctx.lineTo(b.r, -3); ctx.lineTo(b.r - 2, b.r - 1); ctx.lineTo(-4, b.r); ctx.closePath(); ctx.fill(); ctx.fillStyle = '#95a5a6'; ctx.fillRect(-3, -3, 4, 3);
    } else if (b.kind === 'missile') { // missile de Balteux : orienté selon sa course, flamme à l'arrière
      ctx.rotate(Math.atan2(b.vy, b.vx)); ctx.fillStyle = `rgba(255,${150 + Math.random() * 80 | 0},60,.9)`; ctx.beginPath(); ctx.moveTo(-6, -3); ctx.lineTo(-14 - Math.random() * 6, 0); ctx.lineTo(-6, 3); ctx.fill();
      ctx.fillStyle = '#b2bec3'; ctx.fillRect(-7, -3, 12, 6); ctx.fillStyle = '#ff4757'; ctx.beginPath(); ctx.moveTo(5, -3); ctx.lineTo(10, 0); ctx.lineTo(5, 3); ctx.fill();
    } else if (b.kind === 'flare') { // étincelle solaire : une étoile à pointes qui scintille (pas un disque : on la confondait avec une pièce)
      ctx.rotate(b.rot * 0.5); ctx.shadowColor = '#ff6b1c'; ctx.shadowBlur = 14; ctx.fillStyle = '#ff7f27'; ctx.beginPath();
      for (let k = 0; k < 12; k++) { const rr = k % 2 ? b.r * 0.45 : b.r * (1.35 + 0.2 * Math.sin(time * 20 + k)), a = k * Math.PI / 6; ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      ctx.closePath(); ctx.fill(); ctx.fillStyle = '#fff3b0'; ctx.beginPath(); ctx.arc(0, 0, b.r * 0.4, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    } else if (b.kind === 'petal') { ctx.rotate(b.rot * 0.4); ctx.fillStyle = '#ff9ff3'; ctx.beginPath(); ctx.ellipse(0, 0, 8, 4, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#f368e0'; ctx.fillRect(-1, -1, 3, 2);
    } else if (b.kind === 'scythe') { ctx.rotate(b.rot * 1.2); ctx.fillStyle = '#6d4c41'; ctx.fillRect(-2, -12, 4, 24); ctx.fillStyle = '#dfe6e9'; ctx.beginPath(); ctx.moveTo(0, -12); ctx.quadraticCurveTo(16, -12, 18, 2); ctx.quadraticCurveTo(12, -6, 0, -7); ctx.fill();
    } else if (b.kind === 'ankh') { ctx.rotate(b.rot * 0.6); ctx.strokeStyle = '#f9ca24'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(0, -5, 4, 5, 0, 0, 7); ctx.moveTo(-7, 1); ctx.lineTo(7, 1); ctx.moveTo(0, 0); ctx.lineTo(0, 11); ctx.stroke();
    } else { ctx.fillStyle = '#ff4757'; ctx.beginPath(); ctx.arc(0, 0, b.r, 0, 7); ctx.fill(); }
    ctx.restore();
  }
}

function drawHazards() {
  for (const hz of room.hazards) {
    if (hz.kind === 'onde') {
      ctx.globalAlpha = 1 - hz.r / hz.max; ctx.strokeStyle = hz.col; ctx.lineWidth = 5;
      for (let k = 0; k < 3; k++) { const r = hz.r - k * 16; if (r > 4) { ctx.beginPath(); ctx.arc(hz.x, hz.y, r, 0, 7); ctx.stroke(); } }
      ctx.fillStyle = hz.col; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.textAlign = 'center';
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + hz.r * 0.01; ctx.fillText(hz.txt, hz.x + Math.cos(a) * hz.r, hz.y + Math.sin(a) * hz.r); }
      ctx.globalAlpha = 1;
      continue;
    }
    if (hz.kind === 'chut') {
      ctx.globalAlpha = 1 - hz.r / hz.max;
      ctx.strokeStyle = '#dfe6e9'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(hz.x, hz.y, hz.r, 0, 7); ctx.stroke();
      ctx.fillStyle = '#dfe6e9'; ctx.font = 'bold 14px "Trebuchet MS"'; ctx.textAlign = 'center';
      for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + hz.r * 0.01; ctx.fillText('CHUT', hz.x + Math.cos(a) * hz.r, hz.y + Math.sin(a) * hz.r); }
      ctx.globalAlpha = 1;
      continue;
    }
    const wc = hz.rgb || '255,60,60';
    if (hz.warn > 0) {
      ctx.fillStyle = `rgba(${wc},${0.15 + 0.15 * Math.sin(time * 30)})`; ctx.fillRect(TILE, hz.y - 20, W - 2 * TILE, 40);
      ctx.strokeStyle = `rgba(${wc},.7)`; ctx.setLineDash([10, 8]); ctx.strokeRect(TILE, hz.y - 20, W - 2 * TILE, 40); ctx.setLineDash([]);
    } else {
      ctx.fillStyle = hz.fill || 'rgba(255,255,255,.9)'; ctx.fillRect(TILE, hz.y - 18, W - 2 * TILE, 36);
      ctx.fillStyle = hz.txtCol || '#ff2e2e'; ctx.font = 'bold 26px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(hz.label || 'B A N N E D', W / 2, hz.y + 9);
    }
  }
}

function drawPuddles() {
  for (const f of flowers) { // fleurs du pinceau, avec leur petite flamme
    const a = Math.min(1, f.life * 2.5), g = Math.min(1, (f.max - f.life) * 6); ctx.globalAlpha = a;
    ctx.strokeStyle = '#6ab04c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x, f.y - 10 * g); ctx.stroke();
    const hy = f.y - 10 * g; ctx.fillStyle = f.col;
    for (let k = 0; k < 5; k++) { const an = k * 1.2566 + f.x; ctx.beginPath(); ctx.arc(f.x + Math.cos(an) * 3.5 * g, hy + Math.sin(an) * 3.5 * g, 2.8 * g, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(f.x, hy, 1.8 * g, 0, 7); ctx.fill();
    const fl = 4 + Math.sin(time * 18 + f.x) * 1.5; ctx.fillStyle = 'rgba(255,123,37,.8)'; ctx.beginPath(); ctx.moveTo(f.x - 3, hy - 3); ctx.quadraticCurveTo(f.x, hy - 3 - fl * 2, f.x + 3, hy - 3); ctx.fill();
    ctx.globalAlpha = 1;
  }
  for (const p of puddles) {
    ctx.globalAlpha = Math.min(1, p.life * 2) * 0.85;
    ctx.fillStyle = p.kind === 'nuke' ? '#4b6b12' : p.kind === 'ice' ? '#5d8aa8' : p.kind === 'paint' ? '#6ab04c' : '#7d5a2c'; ctx.beginPath(); ctx.ellipse(p.x, p.y - 2, p.w / 2, 7, 0, 0, 7); ctx.fill();
    ctx.fillStyle = p.kind === 'nuke' ? '#c4e538' : p.kind === 'ice' ? '#a8e6ff' : p.kind === 'paint' ? '#ff9ff3' : '#8bc34a'; ctx.beginPath(); ctx.ellipse(p.x, p.y - 3, p.w / 2 - 6, 4, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2;
    for (let k = -1; k <= 1; k++) { const sx = p.x + k * 26, t = (time * 1.5 + k) % 1; ctx.beginPath(); ctx.moveTo(sx, p.y - 8 - t * 20); ctx.quadraticCurveTo(sx + 5, p.y - 14 - t * 20, sx, p.y - 20 - t * 20); ctx.stroke(); }
    ctx.globalAlpha = 1;
  }
}
function drawWeaponFx() {
  for (const p of planks) { // barricades cloutées
    ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 2); const x0 = p.x - p.w / 2, y0 = p.y - p.h;
    if (p.host) { const hy = p.host.y + p.host.h * 0.35; ctx.translate(p.x, hy); ctx.rotate(0.45 + Math.sin(time * 9) * 0.05); ctx.scale(0.75, 0.75); ctx.translate(-p.x, -(y0 + p.h * 0.75)); } // plantée dans le troll, en biais
    ctx.fillStyle = '#a0784a'; ctx.fillRect(x0, y0, p.w, p.h); ctx.fillStyle = '#7a5a34'; ctx.fillRect(x0, y0 + 10, p.w, 3); ctx.fillRect(x0, y0 + 28, p.w, 3);
    ctx.fillStyle = '#c8a165'; ctx.save(); ctx.translate(p.x, p.y - p.h / 2); ctx.rotate(0.5); ctx.fillRect(-3, -p.h / 2 - 2, 6, p.h + 4); ctx.restore(); // planche en travers
    ctx.fillStyle = '#dfe6e9'; for (let k = 0; k < 4; k++) { const ny = y0 + 6 + k * 11; ctx.fillRect(x0 - 5, ny, 5, 1.5); ctx.fillRect(x0 + p.w, ny + 4, 5, 1.5); }
    ctx.restore();
  }
  if (P.weapon === 'pictos' && P.combo > 0) { // compteur de coups parfaits
    const wp = WEAPONS.pictos, k = 1 + Math.min(P.combo, wp.combo) * (wp.comboStep || 0.12);
    ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; const t = '×' + k.toFixed(2).replace('.', ',').replace(/0$/, '');
    ctx.strokeText(t, cx(P), P.y - 12); ctx.fillStyle = P.combo >= wp.combo ? '#ffd93d' : '#e8d5a8'; ctx.fillText(t, cx(P), P.y - 12);
  }
  for (const t of traps) { // manettes posées : clignotent quand elles sont armées
    ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.ellipse(t.x - 4, t.y - 4, 6, 4, 0, 0, 7); ctx.ellipse(t.x + 4, t.y - 4, 6, 4, 0, 0, 7); ctx.fill();
    ctx.fillStyle = t.arm <= 0 && Math.sin(time * 8) > 0 ? '#ff4757' : '#7a1c24'; ctx.beginPath(); ctx.arc(t.x + 4, t.y - 6, 1.8, 0, 7); ctx.fill();
    if (t.arm <= 0) { ctx.strokeStyle = 'rgba(162,155,254,.18)'; ctx.setLineDash([4, 6]); ctx.strokeRect(t.x - 36, t.y - 270, 72, 270); ctx.setLineDash([]); }
  }
  for (const z of bubbles) { // bulles de temps
    const a = Math.min(1, z.life) * 0.35; ctx.fillStyle = `rgba(127,216,255,${a * 0.5})`; ctx.strokeStyle = `rgba(127,216,255,${a + 0.2})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(-time * 0.6); ctx.strokeStyle = `rgba(255,255,255,${a + 0.2})`; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -z.r * 0.5); ctx.stroke(); ctx.restore();
  }
  if (P.beam) { // Ring Light
    const b = P.beam;
    ctx.save(); ctx.lineCap = 'round'; ctx.shadowColor = b.col || '#fff3b0'; ctx.shadowBlur = 20;
    ctx.strokeStyle = b.col ? b.col + '99' : 'rgba(255,243,176,.55)'; ctx.lineWidth = b.w * 2; ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = b.w * 0.6; ctx.beginPath(); ctx.moveTo(b.x0, b.y0); ctx.lineTo(b.x1, b.y1); ctx.stroke();
    ctx.restore();
  }
  for (const w of waves) { // Cri de Naru
    ctx.globalAlpha = (1 - w.r / w.max) * (w.erase ? 1 : 0.55); ctx.strokeStyle = w.erase ? '#ff9ff3' : '#d9a7cf'; ctx.lineWidth = w.erase ? 5 : 3; // pâle : la voix n'efface pas les tirs
    for (let k = 0; k < 3; k++) { const r = w.r - k * 18; if (r > 8) { ctx.beginPath(); ctx.arc(w.x, w.y, r, w.a - 0.62, w.a + 0.62); ctx.stroke(); } }
    ctx.globalAlpha = 1;
  }
  for (const l of lashes) { // câble HDMI : une ligne ondulée qui claque
    ctx.globalAlpha = Math.min(1, l.life / 0.1); ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 4; ctx.beginPath();
    const n = 10; for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(t * Math.PI * 3 + l.life * 60) * 5 * (1 - t) * t * 4, nx = -(l.y2 - l.y), ny = l.x2 - l.x, m = Math.hypot(nx, ny) || 1; ctx.lineTo(l.x + (l.x2 - l.x) * t + nx / m * w, l.y + (l.y2 - l.y) * t + ny / m * w); }
    ctx.stroke(); ctx.strokeStyle = l.col; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#dfe6e9'; ctx.fillRect(l.x2 - 4, l.y2 - 3, 8, 6); ctx.globalAlpha = 1;
  }
  for (const r of rings) { ctx.globalAlpha = r.life / 0.35; ctx.strokeStyle = r.col; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
  if (P.orbit) P.orbit.forEach((o, i) => { // croquettes en orbite
    if (o.regen > 0) return;
    const p = orbitPos(i); ctx.fillStyle = '#c0843d'; ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#7a4e1d'; ctx.fillRect(p.x - 3, p.y - 1, 6, 2); ctx.fillRect(p.x - 1, p.y - 3, 2, 6);
  });
  if (P.charge > 0) { // jauge de la Patience
    const f = clamp(P.charge / (P.chargeMax || 1), 0, 1), full = f >= 1;
    ctx.strokeStyle = full ? `rgba(255,217,61,${0.6 + 0.4 * Math.sin(time * 20)})` : '#ffd93d'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx(P), cy(P) - 6, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); ctx.stroke();
  }
}

function drawFigs() {
  for (const f of figs) {
    if (f.life < 1 && Math.floor(f.life * 10) % 2 === 0) continue; // clignote avant de repartir dans la vitrine
    const x = cx(f), by = f.y + f.h, c = f.t.col, d = f.dir || 1;
    ctx.fillStyle = '#7f8c8d'; ctx.fillRect(x - 9, by - 4, 18, 4); // socle
    ctx.fillStyle = c; ctx.fillRect(x - 4, by - 15, 8, 11);
    if (f.t.shot === 'fleche') { // chasseur : gros casque et arme démesurée
      ctx.beginPath(); ctx.arc(x, by - 17, 5, 0, 7); ctx.fill(); ctx.fillStyle = '#bdc3c7'; ctx.fillRect(x + d * 4, by - 24, 3, 18); ctx.fillRect(x + d * 2, by - 26, 7, 4);
    } else if (f.t.shot === 'disque') { // bionicle : masque et disque
      ctx.fillStyle = '#f1c40f'; ctx.fillRect(x - 5, by - 22, 10, 8); ctx.fillStyle = '#111'; ctx.fillRect(x - 3, by - 19, 2, 2); ctx.fillRect(x + 1, by - 19, 2, 2);
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x + d * 8, by - 11, 4, 0, 7); ctx.fill();
    } else { // gecko : queue et gros yeux
      ctx.beginPath(); ctx.ellipse(x + d * 3, by - 18, 6, 4, 0, 0, 7); ctx.fill(); ctx.fillRect(x - d * 10, by - 6, 8, 2);
      ctx.fillStyle = '#ffd93d'; ctx.beginPath(); ctx.arc(x + d * 5, by - 20, 2, 0, 7); ctx.fill();
    }
    if (f.age < 2 && f === figs[figs.length - 1]) { // étiquette de la vitrine : la dernière figurine posée
      ctx.globalAlpha = Math.min(1, (2 - f.age) * 2); ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#fff'; ctx.fillText(f.t.name, x, by - 40); ctx.fillStyle = '#00b894'; ctx.fillText('coll. VinsGecko', x, by - 30); ctx.globalAlpha = 1;
    }
  }
}

function drawFamiliars() {
  if (decoy && !decoy.noise) { // le double de Tango, qui danse (dessiné avec le perso, en transparent)
    const sv = { x: P.x, y: P.y, facing: P.facing, anim: P.anim, inv: P.inv, dashT: P.dashT, vx: P.vx, onGround: P.onGround };
    P.x = decoy.x - P.w / 2; P.y = decoy.y - P.h / 2; P.facing = Math.sin(time * 6) > 0 ? 1 : -1; P.anim = time * 2; P.inv = 0; P.dashT = 0; P.vx = 120; P.onGround = true;
    ctx.save(); ctx.globalAlpha = 0.55; drawNaru(); ctx.restore(); Object.assign(P, sv);
    ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#e84393'; ctx.fillText('💃', decoy.x, decoy.y - 40 + Math.sin(time * 8) * 3);
  }
  drawFigs();
  familiars.forEach((f, fi) => {
    if (f.wait > 0) return;
    drawCatHead(f.x + 10, f.y + 10, 9, f.type === 'kyubi' ? '#f7a541' : '#b08968', { sleep: f.type === 'biscuit' && Math.sin(f.anim) > 0.6 });
    if (f.tagT > 0) { f.tagT -= 1 / 60; const c = COMPANIONS[f.type]; ctx.globalAlpha = Math.min(1, f.tagT); ctx.font = 'bold 10px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; const t = c.name + ' · ' + c.role, ty = f.y - 6 - fi * 13; ctx.strokeText(t, f.x + 10, ty); ctx.fillStyle = c.col; ctx.fillText(t, f.x + 10, ty); ctx.globalAlpha = 1; } // une ligne par compagnon : pas de chevauchement
  });
  for (const a of allies) {
    const talk = a.sayLife > 0;
    if (a.lou) { // Lou Prems, en mini : visage, cheveux châtain-blond, cœur
      ctx.fillStyle = '#a8743f'; ctx.beginPath(); ctx.arc(a.x, a.y - 1, 9, Math.PI, 0); ctx.fill(); ctx.fillRect(a.x - 9, a.y - 1, 4, 10); ctx.fillRect(a.x + 5, a.y - 1, 4, 10);
      ctx.fillStyle = '#f3c9a8'; ctx.beginPath(); ctx.arc(a.x, a.y + 1, 6.5, 0, 7); ctx.fill(); ctx.fillStyle = '#ff6b9a'; ctx.font = '8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♥', a.x, a.y - 11);
    } else if (a.naru) { // Naru, en mini : cheveux bruns, bandeau bleu
      ctx.fillStyle = '#3b2a20'; ctx.beginPath(); ctx.arc(a.x, a.y - 1, 8.5, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#f3c9a8'; ctx.beginPath(); ctx.arc(a.x, a.y + 1, 6.5, 0, 7); ctx.fill(); ctx.fillStyle = '#25408f'; ctx.fillRect(a.x - 7.5, a.y - 4, 15, 3);
    } else if (a.pal && a.look) { // le troll capturé, en mini, avec sa sphère au-dessus
      const L = a.look, k = Math.min(0.6, 26 / Math.max(L.w, L.h));
      ctx.save(); ctx.translate(a.x, a.y); ctx.scale(k, k); ctx.translate(-cx(L), -cy(L)); drawEnemy(L); ctx.restore();
      ctx.strokeStyle = 'rgba(116,185,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y, 16, 0, 7); ctx.stroke();
      const sy = a.y - 20; ctx.fillStyle = '#ff4757'; ctx.beginPath(); ctx.arc(a.x, sy, 4, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#f5f6fa'; ctx.beginPath(); ctx.arc(a.x, sy, 4, 0, Math.PI); ctx.fill();
      ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(a.x, sy, 4, 0, 7); ctx.moveTo(a.x - 4, sy); ctx.lineTo(a.x + 4, sy); ctx.stroke();
    } else drawCatHead(a.x, a.y, talk ? 9 : 7, a.col);
    if (talk) drawBubble(a.x, Math.min(a.y - 12, P.y - 10), a.say, '#ffe0d1', { name: a.name, col: a.col });
  }
}

function drawHUD() {
  // cœurs
  for (let i = 0; i < P.maxHp / 2; i++) { const v = clamp((P.hp - i * 2) / 2, 0, 1); drawHeart(14 + i * 22, 12, 18, v); }
  for (let i = 0; i < Math.ceil(P.shield / 2); i++) drawCalin(14 + (P.maxHp / 2 + i) * 22, 12, 18, clamp((P.shield - i * 2) / 2, 0, 1)); // les câlins, à droite des cœurs
  ctx.textAlign = 'left'; ctx.font = 'bold 14px "Trebuchet MS"';
  ctx.fillStyle = '#ffd93d'; ctx.fillText('¤ ' + P.coins + ' Narouuuz', 14, 50);
  let bx0 = 24 + ctx.measureText('¤ ' + P.coins + ' Narouuuz').width;
  if (P.keys) { const kx = bx0; drawKey(kx + 8, 45, 0.9); ctx.textAlign = 'left'; ctx.font = 'bold 14px "Trebuchet MS"'; ctx.fillStyle = '#f9ca24'; ctx.fillText('×' + P.keys, kx + 20, 50); bx0 = kx + 20 + ctx.measureText('×' + P.keys).width + 8; }
  if (P.bibites) { drawBibite(bx0 + 7, 44, 0.9, false); ctx.textAlign = 'left'; ctx.font = 'bold 14px "Trebuchet MS"'; ctx.fillStyle = '#ff6bcb'; ctx.fillText('×' + P.bibites, bx0 + 17, 50); }
  ctx.fillStyle = '#ffeaa7'; ctx.fillText('🐱 ' + rescued + (rescued > 1 ? ' potichats sauvés' : ' potichat sauvé'), 14, 68);
  { // charges de dash : pastilles bleues sous les potichats, la prochaine se remplit
    const x0 = 14;
    for (let i = 0; i < P.maxDashes; i++) {
      const x = x0 + i * 14, full = i < P.dashes, part = i === P.dashes ? clamp((P.dashRegen || 0) / dashRecharge(), 0, 1) : 0;
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.beginPath(); ctx.arc(x + 5, 80, 6, 0, 7); ctx.fill();
      ctx.fillStyle = full ? '#74b9ff' : 'rgba(116,185,255,.35)';
      if (full) { ctx.beginPath(); ctx.arc(x + 5, 80, 5, 0, 7); ctx.fill(); }
      else if (part > 0) { ctx.beginPath(); ctx.moveTo(x + 5, 80); ctx.arc(x + 5, 80, 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * part); ctx.fill(); }
    }
  }
  { const t = talentHud(); if (t) { ctx.textAlign = 'left'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.fillText(t, 14, 102); } } // talent du perso
  // retard
  ctx.textAlign = 'right'; ctx.font = 'bold 16px "Trebuchet MS"';
  ctx.fillStyle = retard > 120 ? '#ff6b6b' : '#fff';
  const rTxt = '⏰ Retard : +' + fmtRetard(retard); ctx.fillText(rTxt, W - 14, 26);
  { // vitesse du retard : chat captivé (exploration), figé (Stand de tir, Zato, Lou, Naroue) ou normal (boss)
    const rr = retardRate(), rw = ctx.measureText(rTxt).width; ctx.font = 'bold 11px "Trebuchet MS"';
    ctx.fillStyle = !rr ? '#f5f6fa' : bossFight() ? '#ff6b6b' : '#7bed9f';
    ctx.fillText(!rr ? '⌛ figé' : bossFight() ? '⚠ BOSS ×' + fmtK(rr) : '😺 captivé ×' + fmtK(rr), W - 24 - rw, 25);
  }
  ctx.font = '12px "Trebuchet MS"'; ctx.fillStyle = '#aaa'; ctx.fillText('🔴 LIVE · ' + (40 + rescued * 7 + floorIdx * 30) + ' potichats', W - 14, 44);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'bold 12px "Trebuchet MS"';
  ctx.fillText(LV().name + ' — ' + (floorIdx + 1) + '/' + levels.length, W / 2, 18);
  drawMinimap();
  // barre boss
  if (bossRef || (room.type === 'elite' && room.enemies.some(e => e.mini && !e.dead))) {
    const bs = room.enemies.filter(e => (e.boss || e.mini) && !e.dead), n = bs.length, bw = n > 1 ? 300 : 500;
    bs.forEach((b, i) => {
      const x0 = W / 2 - (n * bw + (n - 1) * 20) / 2 + i * (bw + 20);
      ctx.fillStyle = '#000'; ctx.fillRect(x0 - 2, H - 26, bw + 4, 16);
      ctx.fillStyle = b.down ? '#636e72' : b.immune ? '#b2bec3' : '#d63031'; ctx.fillRect(x0, H - 24, bw * (b.down ? 0 : b.hp / b.maxHp), 12);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText((swapBoss(b.type) || EDEF[b.type]).title + (b.down ? ' — K.O.' : ''), x0 + bw / 2, H - 14);
    });
  }
  // chat Twitch
  const cw = 250, chx = W - cw - 10, chy = 52;
  ctx.font = 'bold 11px "Trebuchet MS"';
  const rows = chatLog.map(c => { // les piques de Julien passent sur 2 lignes au besoin, les autres sont coupées
    const u = c.user + ': ', uw = ctx.measureText(u).width;
    if (!c.hl) { const room_ = 34 - u.length; return { c, u, uw, lines: [c.text.length > room_ ? c.text.slice(0, room_ - 1) + '…' : c.text] }; }
    const lines = wrapText(c.text, cw - 14 - uw).slice(0, 2); return { c, u, uw, lines };
  });
  const chH = 24 + rows.reduce((n, r) => n + r.lines.length * 15 + 2, 0);
  ctx.fillStyle = 'rgba(14,10,24,.55)'; ctx.fillRect(chx, chy, cw, chH);
  ctx.fillStyle = '#9146ff'; ctx.fillRect(chx, chy, cw, 16);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'left'; ctx.fillText('CHAT DU STREAM', chx + 6, chy + 12);
  let ly = chy + 30;
  for (const { c, u, uw, lines } of rows) {
    ctx.globalAlpha = clamp(c.life / 3, 0.3, 1);
    const hgt = lines.length * 15;
    if (c.hl) { ctx.fillStyle = 'rgba(225,112,85,.35)'; ctx.fillRect(chx + 2, ly - 12, cw - 4, hgt + 1); ctx.fillStyle = c.col; ctx.fillRect(chx + 2, ly - 12, 2, hgt + 1); }
    ctx.font = c.hl ? 'bold 11px "Trebuchet MS"' : '11px "Trebuchet MS"';
    ctx.fillStyle = c.col; ctx.fillText(u, chx + 6, ly);
    ctx.fillStyle = c.hl ? '#fff' : '#eee';
    lines.forEach((l, i) => ctx.fillText(l, chx + 6 + uw, ly + i * 15));
    ly += hgt + 2;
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
  }
  // portes hors de l'écran (salles larges) : flèche au bord, avec l'icône du lieu clé
  if (room.open) for (const d in cell.doors) {
    if (!cell.doors[d]) continue;
    const sx = doorPos(d).x - camX; if (sx >= 0 && sx <= W) continue;
    const n = neighbor(cell, d), sign = roomSign(n), right = sx > W, y = d === 'U' ? 150 : d === 'D' ? H - 60 : H - 92;
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(right ? W - 96 : 8, y - 16, 88, 22);
    ctx.fillStyle = sign ? sign.col : `rgba(123,237,159,${0.7 + 0.3 * Math.sin(time * 6)})`; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.textAlign = right ? 'right' : 'left';
    const lab = (d === 'U' ? '▲ ' : d === 'D' ? '▼ ' : '') + (sign ? sign.txt : 'porte');
    ctx.fillText(right ? lab + ' ▶' : '◀ ' + lab, right ? W - 14 : 14, y);
  }
  // build : arme, stats, passifs
  if (P.unarmed) { ctx.fillStyle = 'rgba(14,10,24,.55)'; ctx.fillRect(8, 106, 236, 40); ctx.textAlign = 'left'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.fillText('🎰 Le Potichapon tourne…', 18, 122); ctx.font = '11px "Trebuchet MS"'; ctx.fillStyle = '#ddd'; ctx.fillText('ton arme arrive, au hasard', 18, 138); return; }
  const wp = WEAPONS[P.weapon];
  const hy = 106;
  ctx.font = 'bold 12px "Trebuchet MS"'; const hw = Math.max(236, ctx.measureText(weaponLabel(P.weapon, P.rarity)).width + 56);
  const wpl = (P.wpPerks || []).map(q => WEAPON_PERKS[q].icon + ' ' + WEAPON_PERKS[q].name).join('  '), ph = wpl ? 14 : 0;
  ctx.fillStyle = 'rgba(14,10,24,.55)'; ctx.fillRect(8, hy, Math.max(hw, wpl ? ctx.measureText(wpl).width + 56 : 0), 40 + ph);
  drawItemIcon(P.weapon, 28, hy + 20, P.rarity);
  ctx.textAlign = 'left'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = P.rarity ? RAR(P.rarity).col : wp.col; ctx.fillText(weaponLabel(P.weapon, P.rarity), 46, hy + 16);
  ctx.font = '11px "Trebuchet MS"'; ctx.fillStyle = '#ddd';
  ctx.fillText(`ATK ${(naruDmg() * LVL_MUL[wpLevel(P.wpXp) - 1] / lvRate()).toFixed(1)}  ·  CAD ${Math.round(100 * lvRate() / rateK())}%`, 46, hy + 32);
  { // niveau de l'arme : pastilles + barre d'XP
    const lv = wpLevel(P.wpXp), x0 = 150; ctx.fillStyle = '#7bed9f'; ctx.font = 'bold 10px "Trebuchet MS"'; ctx.fillText('Nv ' + lv, x0, hy + 32);
    const a = XP_LVL[lv - 1], b = XP_LVL[lv], k = b === undefined ? 1 : ((P.wpXp || 0) - a) / (b - a);
    ctx.fillStyle = 'rgba(255,255,255,.15)'; ctx.fillRect(x0 + 30, hy + 25, 50, 5); ctx.fillStyle = '#7bed9f'; ctx.fillRect(x0 + 30, hy + 25, 50 * k, 5);
  }
  if (wpl) { ctx.fillStyle = RAR(P.rarity).col; ctx.fillText(wpl, 46, hy + 46); }
  P.perks.forEach((pc, i) => { drawCatHead(18 + i * 18, hy + 56 + ph, 7, pc.col); });
  if (P.perks.length) { ctx.font = '10px "Trebuchet MS"'; ctx.fillStyle = '#aaa'; ctx.textAlign = 'left'; ctx.fillText('Passifs — P : détail', 14 + P.perks.length * 18, hy + 60 + ph); }
}

const MAP_ICON = { start: '▶', shop: '¤', treasure: '★', naroue: '◎', cles: '⚷', defi: '⚔', elite: '✪', temps: '◉', prems: '♥', boss: '☠' };
function drawMinimap() {
  const cs = Object.values(fmap.cells).filter(c => c.seen); if (!cs.length) return;
  const cw = 26, ch = 16, gap = 5, minX = Math.min(...cs.map(c => c.x)), maxX = Math.max(...cs.map(c => c.x)), minY = Math.min(...cs.map(c => c.y)), maxY = Math.max(...cs.map(c => c.y));
  const mw = (maxX - minX + 1) * (cw + gap) - gap, mh = (maxY - minY + 1) * (ch + gap) - gap;
  const ox = W / 2 - mw / 2, oy = 28;
  const px = c => ox + (c.x - minX) * (cw + gap), py = c => oy + (c.y - minY) * (ch + gap);
  ctx.save();
  ctx.fillStyle = 'rgba(8,6,16,.72)'; ctx.beginPath(); ctx.roundRect(ox - 6, oy - 5, mw + 12, mh + 10, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2;
  for (const c of cs) for (const d of ['R', 'D']) { const n = c.doors[d] && neighbor(c, d); if (n && n.seen && (c.visited || n.visited)) { ctx.beginPath(); ctx.moveTo(px(c) + cw / 2, py(c) + ch / 2); ctx.lineTo(px(n) + cw / 2, py(n) + ch / 2); ctx.stroke(); } }
  for (const c of cs) {
    const here = c === cell;
    ctx.fillStyle = here ? '#ff9f1c' : c.visited ? '#5d5d78' : '#221c33'; ctx.fillRect(px(c), py(c), cw, ch);
    ctx.strokeStyle = here ? '#fff' : c.visited ? '#aaa' : '#6a6a80'; ctx.lineWidth = 1; ctx.strokeRect(px(c) + 0.5, py(c) + 0.5, cw - 1, ch - 1);
    const ic = c.type === 'temps' ? FUN_INFO[c.fun || 'cibles'].icon : MAP_ICON[c.type];
    if (ic) { ctx.fillStyle = here ? '#111' : roomDone(c) ? '#777788' : ROOM_SIGN[c.type].col; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(ic, px(c) + cw / 2, py(c) + 13); } // grisée une fois la clé prise / le défi réussi
    else if (c.visited && c.room && !c.room.cleared && !here) { ctx.fillStyle = '#ff7675'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚔', px(c) + cw / 2, py(c) + 12); }
    else if (!c.visited) { ctx.fillStyle = '#9a9ab0'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('?', px(c) + cw / 2, py(c) + 12); }
    // rappels : coffre vu mais pas ouvert (en bas à gauche), clé oubliée (en bas à droite)
    const R = c.room; if (!R || !c.visited) continue;
    if (R.chests.some(ch => ch.seen && !ch.opened)) { const bx = px(c) - 3, by = py(c) + ch - 6; ctx.fillStyle = '#7a4a1e'; ctx.fillRect(bx, by, 10, 8); ctx.fillStyle = '#f9ca24'; ctx.fillRect(bx, by + 2, 10, 2); ctx.fillRect(bx + 4, by + 2, 2, 4); ctx.strokeStyle = '#111'; ctx.strokeRect(bx + 0.5, by + 0.5, 9, 7); }
    if (R.pickups.some(p => p.kind === 'key' && !p.dead) || R.pedestals.some(pd => pd.item === 'cle' && !pd.taken)) drawKey(px(c) + cw - 2, py(c) + ch - 1, 0.55);
  }
  ctx.restore();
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
  if (banner.small) { // compact, en haut : on voit ce qu'on a ramassé sans masquer le jeu
    ctx.textAlign = 'center'; ctx.font = 'bold 19px "Trebuchet MS"';
    const tw = Math.max(ctx.measureText(banner.title).width, (ctx.font = '13px "Trebuchet MS"', ctx.measureText(banner.sub).width)) + 40;
    ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, 92, tw, 48, 10); ctx.fill();
    ctx.font = 'bold 19px "Trebuchet MS"'; ctx.fillStyle = banner.col; ctx.strokeStyle = '#000'; ctx.lineWidth = 4;
    ctx.strokeText(banner.title, W / 2, 114); ctx.fillText(banner.title, W / 2, 114);
    ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#eee'; ctx.fillText(banner.sub, W / 2, 132);
    ctx.globalAlpha = 1; return;
  }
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
  cv.style.cursor = state === 'play' ? 'crosshair' : 'default';
  ctx.save();
  if (shake > 0 && state === 'play') ctx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5); // seulement en jeu (pas sur les menus)
  if (state === 'title') { drawTitle(); drawBoardTip(); ctx.restore(); return; }
  ctx.translate(-Math.round(camX), 0);
  ctx.drawImage(room.bg, 0, 0);
  if (LV().water) { ctx.fillStyle = 'rgba(190,255,255,.25)'; for (let i = 0; i < 12; i++) { const x = camX + (i * 83 + time * 20) % W, y = H - ((time * 40 + i * 57) % H); ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); } }
  if (room.gacha) drawGacha(room.gacha);
  if (room.wheel) drawWheel(room.wheel); // la roue est au fond : les plateformes passent devant
  drawTiles();
  drawSlopes();
  drawSprings();
  drawProps();
  for (const b of bombs) drawBibite(b.x, b.y, 1, true, b.rot * 0.3);
  drawCampWarn();
  drawRoomStuff();
  drawPuddles();
  drawHazards();
  drawTargetPaths(); drawFunHoles(); if (room.type === 'temps' && room.fun) drawFunStuff();
  for (const e of room.enemies) { ctx.save(); if (e.stepVis) ctx.translate(0, e.stepVis); ctx.save(); if (e.elite) { const fx = cx(e), fy = e.y + e.h; ctx.translate(fx, fy); ctx.scale(1.35, 1.35); ctx.translate(-fx, -fy); } drawEnemy(e); ctx.restore(); drawTraits(e); ctx.restore(); }
  if (room.blackout > 0) {
    const g2 = ctx.createRadialGradient(cx(P), cy(P), 50, cx(P), cy(P), 150);
    g2.addColorStop(0, 'rgba(0,0,0,0)'); g2.addColorStop(1, 'rgba(0,0,0,.95)');
    ctx.fillStyle = g2; ctx.fillRect(camX - 20, -20, W + 40, H + 40);
    ctx.fillStyle = '#ff4757'; ctx.font = 'bold 18px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(room.blackoutTxt || '⚡✖  COUPURE DE COURANT', camX + W / 2, 120);
  }
  drawFamiliars();
  drawSlashFx(false);
  for (const t of trailPts) { ctx.fillStyle = `rgba(255,140,26,${(t.life * 0.6).toFixed(2)})`; ctx.beginPath(); ctx.arc(t.x, t.y, 4 + t.life * 9, 0, 7); ctx.fill(); } // Julien : traînée supersonique
  if (P.aura) { ctx.strokeStyle = `rgba(255,217,61,${0.25 + 0.12 * Math.sin(time * 5)})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx(P), cy(P), 90 * chaosK(), 0, 7); ctx.stroke(); ctx.fillStyle = 'rgba(255,217,61,.06)'; ctx.fill(); } // l'aura de Naru
  ctx.save(); if (P.stepVis) ctx.translate(0, P.stepVis); drawNaru(); ctx.restore();
  if (room.gacha) drawGachaTalk(room.gacha);
  if (P.weapon === 'drone') { // Drone B-12 au-dessus de la tête
    const dx = cx(P) - P.facing * 18, dy = P.y - 26 + Math.sin(time * 5) * 3;
    ctx.fillStyle = '#dfe6e9'; ctx.beginPath(); ctx.ellipse(dx, dy, 10, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#7fd8ff'; ctx.beginPath(); ctx.arc(dx + P.facing * 3, dy, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = '#636e72'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(dx - 12, dy - 7); ctx.lineTo(dx + 12, dy - 7); ctx.stroke();
  }
  drawSlashFx(true);
  drawShots();
  drawWeaponFx();
  drawHeli();
  for (const z of zaps) { // arcs du câlin électrique
    ctx.strokeStyle = `rgba(160,230,255,${z.life / 0.18})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(z.x1, z.y1);
    for (let k = 1; k < 5; k++) ctx.lineTo(z.x1 + (z.x2 - z.x1) * k / 5 + rand(-8, 8), z.y1 + (z.y2 - z.y1) * k / 5 + rand(-8, 8));
    ctx.lineTo(z.x2, z.y2); ctx.stroke();
  }
  for (const p of particles) { ctx.globalAlpha = clamp(p.life / p.max, 0, 1); ctx.fillStyle = p.col; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
  ctx.globalAlpha = 1;
  for (const f of floats) { ctx.globalAlpha = clamp(f.life, 0, 1); ctx.font = `bold ${f.size}px "Trebuchet MS"`; ctx.textAlign = 'center'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.strokeText(f.text, f.x, f.y); ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, f.y); }
  ctx.globalAlpha = 1;
  ctx.restore();
  drawHUD();
  drawTimeHUD();
  drawBanner();
  if (fade > 0) { ctx.fillStyle = `rgba(0,0,0,${fade})`; ctx.fillRect(0, 0, W, H); }
  if (state === 'pause') { const pd = nearWeaponPedestal(); if (pd) drawCompare(pd); else drawBuild(); }
  if (state === 'dead') overlay('LE STREAM A COUPÉ', ['Batterie à 1%… puis 0%.', '', `Retard final : +${fmtRetard(retard)}  ·  ${rescued} potichats sauvés  ·  ${kills} trolls bannis`, `Étage atteint : ${LV().name}  ·  Mode ${D().name}`, `🐱 +${commPts()} pour l'objectif commun (potichats ×${String(D().commK).replace('.', ',')} en mode ${D().name})`, '', 'Seules les parties terminées entrent au classement.', '', K('ok') + ' : retour au menu']);
  if (state === 'win') { drawWin(); drawBoardTip(); }
}

// pause près d'une arme posée : on compare l'arme équipée et celle du piédestal
const nearWeaponPedestal = () => room && room.pedestals.find(pd => !pd.taken && WEAPONS[pd.item] && overlap(P, pd));
function drawWeaponCard(x, y, w, head, k, rar, perks, extra, xp = 0) {
  const wp = WEAPONS[k], R = RAR(rar);
  ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.beginPath(); ctx.roundRect(x, y, w, 392, 12); ctx.fill();
  ctx.strokeStyle = R.col; ctx.lineWidth = 2; ctx.stroke();
  ctx.textAlign = 'left'; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.fillStyle = '#aaa'; ctx.fillText(head, x + 16, y + 24);
  drawItemIcon(k, x + 34, y + 58, rar);
  ctx.font = 'bold 17px "Trebuchet MS"'; ctx.fillStyle = rar ? R.col : wp.col; ctx.fillText(wp.name, x + 60, y + 56);
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = R.col;
  ctx.fillText(R.name + (rar ? `  ·  dégâts ×${R.dmg}, cadence +${Math.round((1 / R.delay - 1) * 100)} %` : ''), x + 60, y + 74);
  let yy = y + 106; ctx.font = '12px "Trebuchet MS"'; ctx.fillStyle = '#ddd';
  for (const t of wrapText(wp.desc, w - 32)) { ctx.fillText(t, x + 16, yy); yy += 15; }
  yy += 8; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.fillText(perks.length ? 'Passifs' : 'Aucun passif (commune)', x + 16, yy); yy += 16;
  ctx.font = '12px "Trebuchet MS"'; ctx.fillStyle = R.col;
  for (const q of perks) for (const t of wrapText(WEAPON_PERKS[q].icon + ' ' + WEAPON_PERKS[q].name + ' : ' + WEAPON_PERKS[q].desc, w - 32)) { ctx.fillText(t, x + 16, yy); yy += 15; }
  const lv = wpLevel(xp), m = MASTERY[k];
  yy += 8; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = '#7bed9f'; ctx.fillText(`${xpLine(xp)}  ·  +${lvlPct(lv)} % de puissance`, x + 16, yy); yy += 16;
  ctx.font = '12px "Trebuchet MS"';
  if (m) m.forEach((t, i) => { const ok = lv >= (i ? 5 : 3); ctx.fillStyle = ok ? '#7bed9f' : '#888'; for (const l of wrapText(`${ok ? '✔' : '🔒'} Nv ${i ? 5 : 3} — ${t.name} : ${t.desc}`, w - 32)) { ctx.fillText(l, x + 16, yy); yy += 15; } });
  if (extra) { ctx.font = 'bold 13px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.fillText(extra, x + 16, y + 378); }
}
function drawCompare(pd) {
  ctx.fillStyle = 'rgba(8,6,16,.92)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.font = 'bold 26px "Trebuchet MS"'; ctx.fillStyle = '#fff';
  ctx.fillText('PAUSE — on compare ?', W / 2, 50);
  const cw = 400, gx = W / 2 - cw - 14;
  drawWeaponCard(gx, 70, cw, 'TON ARME', P.weapon, P.rarity, P.wpPerks || [], null, P.wpXp);
  const extra = pd.price ? `Prix : ${pd.price} Narouuuz` : canSell(pd) ? `Gratuite  ·  revente : +${sellValue(pd)} Narouuuz` : 'Gratuite';
  drawWeaponCard(W / 2 + 14, 70, cw, pd.up && pd.item === P.weapon ? 'SUR LE PIÉDESTAL — ⬆ AMÉLIORATION' : 'SUR LE PIÉDESTAL', pd.item, pd.rar || 0, pd.perks || [], extra, pd.xp || 0);
  ctx.textAlign = 'center'; ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#aaa';
  ctx.fillText(`${K('pause')} : reprendre  ·  ${K('act')} (en jeu) : ${pd.price ? 'acheter' : 'prendre'}  ·  Éloigne-toi du piédestal pour voir tout ton build`, W / 2, 488);
}
function talentHud() { // une ligne sous les dashs : ce que le talent fait en ce moment
  if (P.album) return `📒 Album : ${P.vign} / ${albumMax()} vignettes`;
  if (P.zatoCash) { const t = zatoTier(); return `💰 +${Math.round((zatoDmgK() - 1) * 100)} % de dégâts` + (P.talent >= 2 ? `  ·  cadence +${Math.round(Math.min(P.coins, 100) / 4)} %` : '') + (t ? `  ·  palier ${[30, 60, 100][t - 1]}` : ''); }
  if (P.fly) return '🚗 Vol libre';
  if (P.jet) return '🚀 Boost ' + '▮'.repeat(Math.ceil(clamp(P.jetG, 0, 1.5) / 0.3)) + '▯'.repeat(5 - Math.ceil(clamp(P.jetG, 0, 1.5) / 0.3));
  if (P.louGuard) return P.louReady ? '💗 Coup de l\'étage : prêt' : '💗 Coup de l\'étage : utilisé';
  return '';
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
  drawItemIcon(P.weapon, 58, 116, P.rarity);
  ctx.font = 'bold 14px "Trebuchet MS"'; ctx.fillStyle = P.rarity ? RAR(P.rarity).col : wp.col; ctx.fillText(weaponLabel(P.weapon, P.rarity) + '  ·  ' + xpLine(P.wpXp), 80, 112);
  ctx.font = '12px "Trebuchet MS"'; ctx.fillStyle = '#ccc';
  const dl = wrapText(wp.desc, 320); dl.forEach((t, i) => ctx.fillText(t, 80, 128 + i * 14)); // reste dans la colonne de gauche
  const pls = []; (P.wpPerks || []).forEach(q => wrapText(WEAPON_PERKS[q].icon + ' ' + WEAPON_PERKS[q].name + ' : ' + WEAPON_PERKS[q].desc, 320).forEach(t => pls.push(t)));
  ctx.fillStyle = RAR(P.rarity).col; pls.forEach((t, i) => ctx.fillText(t, 80, 128 + (dl.length + i) * 14));
  const oy = Math.max(0, dl.length + pls.length - 2) * 14; // le reste de la colonne descend d'autant
  // stats
  col(40, 170 + oy, '📊  STATS (la Naroue)', '#ff7675');
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#eee';
  [`Dégâts : ${(naruDmg() * LVL_MUL[wpLevel(P.wpXp) - 1] / lvRate()).toFixed(1)}`, `Vie max : ${P.maxHp / 2} cœurs`, `Cadence : ${Math.round(100 * lvRate() / rateK())} %${P.tryhardFloor === floorIdx ? ' (mode tryhard)' : ''}${P.soreFloor === floorIdx ? ' (bras en compote)' : ''}`, `Dashs : ${P.maxDashes}  ·  Sauts : ${P.maxJumps}  ·  Clés : ${P.keys}  ·  Bibiffles : ${P.bibites}`]
    .forEach((t, i) => ctx.fillText(t, 50, 194 + oy + i * 19));
  // talent du perso
  const ch = CH(), lv = P.talent || 0;
  col(40, 300 + oy, `⭐  TALENT : ${ch.name} — « ${ch.talent} » (niveau ${lv + 1}/${ch.up2 ? 3 : 3})`, '#ffd93d');
  let ty = 320 + oy; ctx.font = '12px "Trebuchet MS"';
  for (const [k, t] of talentLines(ch, 2)) { const on = k === 'base' || (k === 'Power-up 2' ? lv >= 2 : lv >= 1); ctx.fillStyle = on ? '#eee' : '#777'; for (const l of wrapText((on ? '✔ ' : '🔒 ') + (k === 'base' ? '' : k + ' : ') + t, 330)) { ctx.fillText(l, 50, ty); ty += 14; } }
  ctx.fillStyle = '#ff7675'; for (const l of wrapText('− ' + ch.minus, 330)) { ctx.fillText(l, 50, ty); ty += 14; }
  { const fl = famLv(), F = FAMILIES[ch.fam]; ctx.fillStyle = '#74b9ff'; for (const l of wrapText(`${F.icon} Famille ${F.name} (${fl}/3) — « ${ch.fb.name} »` + (fl ? ' : ' + ch.fb.lv.slice(0, fl).join(' ; ') : ' : sauve un potichat de la famille'), 330)) { ctx.fillText(l, 50, ty); ty += 14; } } // bonus de famille
  // Kyubi et Biscuit : ils ne suivent plus Naru, ils surgissent dans certaines salles
  col(40, ty + 14, '🐾  KYUBI & BISCUIT', '#f7a541');
  ctx.font = '12px "Trebuchet MS"'; ctx.fillStyle = '#ccc';
  let cy0 = ty + 36;
  wrapText('Dans 1 salle de trolls sur 10, l\'un des chats de Naru surgit du décor pour aider : Kyubi griffe au corps à corps, Biscuit lance des shurikens de loin. Ils repartent une fois la salle nettoyée.', 330).forEach(t => { ctx.fillText(t, 50, cy0); cy0 += 14; });
  const ry = Math.max(400 + oy, cy0 + 8);
  if (P.ring) { col(40, ry, '💍  BAGUE DE LOU PREMS', '#ff9ff3'); ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#eee'; let yy = ry + 22; ctx.font = '12px "Trebuchet MS"'; for (const t of [...wrapText('Bonus : ' + P.ring.bonus.desc, 340), ...wrapText('Malus : ' + P.ring.malus.desc, 340)]) { ctx.fillText(t, 50, yy); yy += 15; } }
  // potichats
  col(420, 90, `🐱  POTICHATS SAUVÉS : ${P.perks.length} (passifs)`, '#55efc4');
  const syn = synergyLines(), cbs = activeCombos(); ctx.font = 'bold 11px "Trebuchet MS"'; const synL = []; syn.forEach(l => wrapText(l, 500).forEach(t => synL.push([t, '#ffd93d'])));
  if (cbs.length) { synL.push([`🤝 Combinaisons de familles : ${cbs.length}/15`, '#7fd8ff']); ctx.font = '11px "Trebuchet MS"'; cbs.forEach(k => wrapText(comboLine(k), 500).forEach((t, i) => synL.push([(i ? '     ' : '   ') + t, '#bfe9ff']))); }
  synL.forEach(([t, c], i) => { ctx.font = c === '#bfe9ff' ? '11px "Trebuchet MS"' : 'bold 11px "Trebuchet MS"'; ctx.fillStyle = c; ctx.fillText(t, 430, 106 + i * 13); }); const top0 = 116 + synL.length * 13;
  if (!P.perks.length) { ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#aaa'; ctx.fillText('Passe devant une cage pour libérer un potichat (salle de combat, trésor ou coffre).', 430, 116); }
  // descriptions complètes, avec retours à la ligne. Si ça déborde : 2 colonnes, puis plus petit.
  // La colonne de gauche s'arrête au-dessus du réglage de la musique ; celle de droite descend jusqu'en bas.
  const LIM = [H - 92, H - 12];
  const LAYOUTS = [{ cols: 1, w: 480, fs: 11, lh: 13, gap: 6 }, { cols: 2, w: 236, fs: 11, lh: 13, gap: 6 }, { cols: 2, w: 236, fs: 10, lh: 11.5, gap: 4 }, { cols: 2, w: 236, fs: 9, lh: 10.5, gap: 3 }];
  let lay, rows, fits = false;
  for (lay of LAYOUTS) {
    ctx.font = `${lay.fs}px "Trebuchet MS"`;
    rows = P.perks.map(pc => ({ pc, lines: wrapText(pc.desc, lay.w) }));
    let c = 0, y = top0; fits = true;
    for (const r of rows) {
      const h = 13 + r.lines.length * lay.lh + lay.gap;
      if (y + h - lay.gap > LIM[c] && y > top0) { c++; y = top0; if (c >= lay.cols) { fits = false; break; } }
      r.c = c; r.y = y; y += h;
    }
    if (fits) break;
  }
  for (const r of rows) {
    if (r.c === undefined || r.c >= lay.cols) continue;
    const x0 = 436 + r.c * 262, head = FAMILIES[r.pc.fam].icon + ' ' + r.pc.name + ' — ' + r.pc.perk;
    drawCatHead(x0, r.y - 4, 8, r.pc.col);
    ctx.font = 'bold 12px "Trebuchet MS"'; if (ctx.measureText(head).width > lay.w) ctx.font = 'bold 10px "Trebuchet MS"';
    ctx.fillStyle = r.pc.col; ctx.fillText(head, x0 + 16, r.y - 2);
    ctx.font = `${lay.fs}px "Trebuchet MS"`; ctx.fillStyle = '#ccc';
    r.lines.forEach((l, k) => ctx.fillText(l, x0 + 16, r.y + 11 + k * lay.lh));
  }
  ctx.textAlign = 'center'; ctx.font = '14px "Trebuchet MS"'; ctx.fillStyle = '#aaa';
  ctx.fillText(K('pause') + ' : reprendre le live', W / 2, H - 20);
  drawVolumeWidget(W / 2 - 125, H - 84);
}


// ce qu'un palier débloque : icône, nom, effet (pour l'écran d'accueil)
function unlockInfo([kind, key]) {
  if (kind === 'weapon' && WEAPONS[key]) return { icon: WEAPONS[key].icon, wp: key, name: WEAPONS[key].name, desc: WEAPONS[key].desc, what: 'Arme' };
  if (kind === 'level') { const l = LEVELS.find(q => q.key === key); if (l) return { icon: l.icon || '🗺️', name: l.name, desc: l.desc || 'Un nouveau niveau, avec son boss.', what: 'Niveau' }; }
  if (kind === 'poti') { const pc = POTICHATS.find(q => q.name === key); if (pc) return { icon: '🐱', name: pc.name, desc: pc.perk + ' : ' + pc.desc, what: 'Potichat' }; }
  if (kind === 'gold') return { icon: '👑', name: 'Bandeau doré', desc: 'La plaque du bandeau de tous les persos passe en or. Merci la commu !', what: 'Cosmétique' };
  if (kind === 'char' && typeof CHARS !== 'undefined' && CHARS[key]) { const c = CHARS[key]; return { icon: c.icon, char: key, name: c.name, desc: `Talent « ${c.talent} » : ${c.base}  ·  − ${c.minus}`, what: 'Personnage' }; }
  return null;
}
// choix du personnage : flèches de part et d'autre du perso géant, fiche (talent, paliers de boss, malus) en dessous
const charRects = [];
function drawCharPick() {
  if (!charOk(charKey)) charKey = 'naru'; // un perso verrouillé n'est jamais sélectionné
  const c = CHARS[charKey];
  charRects.length = 0;
  CHAR_KEYS.forEach((k, j) => { // les six portraits, verrouillés ou non
    const ok = charOk(k), sel = k === charKey;
    const xx = j < 3 ? W / 2 - 205 + j * 36 : W / 2 + 133 + (j - 3) * 36;
    ctx.fillStyle = sel ? 'rgba(255,217,61,.35)' : 'rgba(255,255,255,.08)'; ctx.beginPath(); ctx.arc(xx, 292, 15, 0, 7); ctx.fill();
    if (sel) { ctx.strokeStyle = '#ffd93d'; ctx.lineWidth = 2; ctx.stroke(); }
    if (ok) drawCharMini(k, xx, 292, 26); else { ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.35; ctx.fillText('🔒', xx, 298); ctx.globalAlpha = 1; } // tête miniature du perso (verrouillé : un cadenas)
    charRects.push({ k, x: xx, y: 292 });
  });
  ctx.font = 'bold 13px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.textAlign = 'center';
  if (lockedTip && (lockedTip.t -= STEP) > 0) { ctx.font = 'italic 11px "Trebuchet MS"'; ctx.fillText(`🔒 ??? — palier ${tierOf('char', lockedTip.k) + 1} de l'objectif commun`, W / 2 - 150, 326); } // à la place du nom, le temps de lire
  else ctx.fillText(c.name, W / 2 - 150, 326);
  ctx.font = '10px "Trebuchet MS"'; ctx.fillStyle = '#aaa'; ctx.fillText(inputMode === 'kb' ? 'C / clic : changer de perso' : 'LB / RB : changer de perso', W / 2 + 150, 326);
  // fiche, à gauche sous l'objectif commun
}
function drawCharCard(x, y, w) { // fiche du perso : BONUS (talent), MALUS, puis la famille en bref (survol = détail des 3 niveaux)
  const c = CHARS[charKey], F = FAMILIES[c.fam], tw = w - 20, sec = [];
  ctx.font = '10px "Trebuchet MS"';
  const block = (head, hcol, rows) => sec.push({ head, hcol, rows: rows.flatMap(([col, t, bold]) => { ctx.font = (bold ? 'bold ' : '') + '10px "Trebuchet MS"'; return wrapText(t, tw).map(l => [col, l, bold]); }) });
  block('✅ BONUS', '#7bed9f', [['#ffd93d', `Talent « ${c.talent} »`, true], ['#eee', c.base], ...talentLines(c).slice(1).map(([k, t]) => ['#c8f7c5', `${k} : ${t}`])]);
  block('⚠️ MALUS', '#ff7675', [['#ffb3b3', c.minus]]);
  block(`${F.icon} FAMILLE ${F.name.toUpperCase()}`, '#74b9ff', [['#cfe6ff', `« ${c.fb.name} » : 1 niveau par potichat ${F.name} sauvé (3 au plus)`], ['#7f9fc4', inputMode === 'kb' ? 'ⓘ survole pour le détail' : 'ⓘ détail dans le menu pause']]);
  const n = sec.reduce((a, q) => a + q.rows.length, 0), h = 30 + sec.length * 19 + n * 12;
  ctx.fillStyle = 'rgba(10,6,20,.7)'; ctx.fillRect(x, y, w, h);
  drawCharMini(charKey, x + 19, y + 13, 18); ctx.textAlign = 'left'; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.fillText(c.name, x + 33, y + 18); // tête miniature, puis le nom
  let yy = y + 30;
  for (const q of sec) {
    const top = yy - 2;
    ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(x + 6, yy, w - 12, 1);
    yy += 12; ctx.font = 'bold 9px "Trebuchet MS"'; ctx.fillStyle = q.hcol; ctx.fillText(q.head, x + 10, yy); yy += 3;
    for (const [col, l, bold] of q.rows) { yy += 12; ctx.font = (bold ? 'bold ' : '') + '10px "Trebuchet MS"'; ctx.fillStyle = col; ctx.fillText(l, x + 10, yy); }
    if (q.hcol === '#74b9ff' && mouse.x >= x && mouse.x <= x + w && mouse.y >= top && mouse.y <= yy + 6) { // survol de la famille : bulle détaillée
      ctx.strokeStyle = '#74b9ff'; ctx.lineWidth = 1; ctx.strokeRect(x + 3.5, top + 0.5, w - 7, yy + 5 - top);
      famTip = { x, y: top, c };
    }
    yy += 4;
  }
}
let famTip = null;
function drawFamTip() { // bulle : les 3 niveaux du bonus de famille, et qui sont les potichats de la famille
  const tip = famTip; famTip = null; if (!tip) return;
  const c = tip.c, F = FAMILIES[c.fam], bw = 300, tw = bw - 16;
  const mem = POTICHATS.filter(pc => pc.fam === c.fam), known = mem.filter(pc => unlocked('poti', pc.name)).map(pc => pc.name), hid = mem.length - known.length;
  const rows = [['bold 12px', '#1e3799', `${F.icon} Famille ${F.name} — « ${c.fb.name} »`],
    ['11px', '#333', `Joué avec ${c.name}, chaque potichat ${F.name} sauvé débloque un niveau. Les niveaux s'additionnent.`]];
  c.fb.lv.forEach((t, i) => rows.push(['bold 11px', '#0a3d62', `${i + 1} potichat${i ? 's' : ''} ${F.name} :`], ['11px', '#111', (i ? '+ ' : '') + t]));
  rows.push(['italic 11px', '#555', `Potichats ${F.name} : ${known.join(', ') || '—'}${hid ? ` (+ ${hid} à débloquer)` : ''}`]);
  const lines = rows.flatMap(([f, col, t]) => { ctx.font = f + ' "Trebuchet MS"'; return wrapText(t, tw).map(l => [f, col, l]); });
  const bh = 12 + lines.length * 14, bx = Math.max(6, tip.x - bw - 8), by = clamp(tip.y - bh / 2, 6, H - bh - 6);
  ctx.textAlign = 'left'; ctx.fillStyle = '#eaf4ff'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 6); ctx.fill(); ctx.stroke();
  lines.forEach(([f, col, l], i) => { ctx.font = f + ' "Trebuchet MS"'; ctx.fillStyle = col; ctx.fillText(l, bx + 8, by + 18 + i * 14); });
}
function cycleChar(d) { // ne passe que par les persos débloqués : les autres restent un mystère
  const ok = CHAR_KEYS.filter(charOk), i = Math.max(0, ok.indexOf(charKey));
  charKey = ok[(i + d + ok.length) % ok.length]; store.set('nns-char', charKey);
}
let lockedTip = null; // clic sur un perso verrouillé : « palier N », sans rien dévoiler
cv.addEventListener('pointerdown', e => { if (state !== 'title') return; const r = charRects.find(q => dist(mouse.x, mouse.y, q.x, q.y) < 17); if (!r) return; if (charOk(r.k)) { charKey = r.k; store.set('nns-char', charKey); lockedTip = null; } else lockedTip = { k: r.k, t: 2.5 }; });

function drawCommunity(x, y, w) {
  const done = tiersDone(), next = comm.tiers[done], prev = done ? comm.tiers[done - 1] : 0;
  const h = 112;
  ctx.fillStyle = 'rgba(10,6,20,.7)'; ctx.fillRect(x, y, w, h);
  ctx.textAlign = 'left'; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.fillStyle = '#55efc4'; ctx.fillText('🐱 Objectif commun', x + 10, y + 20);
  ctx.font = '10px "Trebuchet MS"'; ctx.fillStyle = '#999'; ctx.fillText(comm.status === 'off' ? 'hors ligne : dernier total connu' : 'les potichats sauvés par tous les joueurs', x + 10, y + 34);
  ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = '#eee';
  if (next === undefined) { ctx.fillText(`${comm.total} potichats sauvés`, x + 10, y + 54); ctx.fillStyle = '#ffd93d'; ctx.fillText('🎉 Tout est débloqué !', x + 10, y + 74); } // sur deux lignes : tient dans le panneau étroit
  else {
    ctx.fillText(`${comm.total} / ${next} potichats sauvés`, x + 10, y + 54);
    const k = clamp((comm.total - prev) / (next - prev), 0, 1);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x + 10, y + 61, w - 20, 7); ctx.fillStyle = '#55efc4'; ctx.fillRect(x + 10, y + 61, (w - 20) * k, 7);
    ctx.font = 'bold 11px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d'; ctx.fillText(`Palier ${done + 1} : ❓`, x + 10, y + 84);
    ctx.font = 'italic 11px "Trebuchet MS"'; ctx.fillStyle = '#ccc'; wrapText('« ' + TIERS[done].hint + ' »', w - 20).slice(0, 2).forEach((l, i) => ctx.fillText(l, x + 10, y + 99 + i * 13));
  }
  drawAchievements(x, y + h + 8, w);
}
// Succès débloqués : l'historique de tout ce que la communauté a débloqué, palier par palier (survol = détail)
function drawAchievements(x, y, w) {
  const done = tiersDone(), per = 3, rowH = 22;
  const rows = Math.ceil(done / per), h = done ? 28 + rows * rowH : 54;
  ctx.fillStyle = 'rgba(10,6,20,.7)'; ctx.fillRect(x, y, w, h);
  ctx.textAlign = 'left'; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.fillStyle = '#7bed9f'; ctx.fillText(`🏅 Succès débloqués${done ? ` (${done}/${TIERS.length})` : ''}`, x + 10, y + 19);
  if (!done) { ctx.font = 'italic 11px "Trebuchet MS"'; ctx.fillStyle = '#aaa'; wrapText('Rien pour l\'instant : sauvez des potichats !', w - 20).forEach((l, i) => ctx.fillText(l, x + 10, y + 34 + i * 13)); return; } // retour à la ligne : le panneau est étroit
  let hover = null; const all = [];
  for (let t = 0; t < done; t++) {
    const gx = x + 10 + (t % per) * ((w - 14) / per), gy = y + 28 + Math.floor(t / per) * rowH + 8;
    ctx.font = 'bold 9px "Trebuchet MS"'; ctx.fillStyle = '#888'; ctx.textAlign = 'left'; ctx.fillText(t + 1, gx, gy + 4);
    TIERS[t].items.map(unlockInfo).filter(Boolean).forEach((it, i) => {
      const ix = gx + (t >= 9 ? 22 : 18) + i * 16, iy = gy; // numéros à deux chiffres : un peu plus de place
      if (it.char) drawCharMini(it.char, ix, iy, 14); else if (it.wp) drawWpDot(it.wp, ix, iy, 7); else { ctx.font = '13px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(it.icon, ix, iy + 5); } // un perso débloqué : sa tête
      all.push({ it, ix, iy }); if (dist(mouse.x, mouse.y, ix, iy) < 10) hover = { it, ix, iy };
    });
  }
  ctx.textAlign = 'left';
  if (!hover && inputMode !== 'kb' && all.length) hover = all[Math.floor(time / 3) % all.length]; // à la manette : défile tout seul
  achTip = hover; // dessinée à la fin de l'accueil, par-dessus le reste
}
let achTip = null;
function drawAchTip() {
  const hover = achTip; achTip = null;
  if (hover) {
    ctx.textAlign = 'left'; ctx.font = '11px "Trebuchet MS"'; const lines = [`${hover.it.what} : ${hover.it.name}`, ...wrapText(hover.it.desc, 260)];
    ctx.font = '11px "Trebuchet MS"'; const bw = 280, bh = 10 + lines.length * 14, bx = hover.ix - 10;
    let by = hover.iy + 14; if (by + bh > H - 6) by = hover.iy - 14 - bh;
    ctx.fillStyle = '#fff7d1'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#111'; lines.forEach((l, i) => { ctx.font = (i ? '' : 'bold ') + '11px "Trebuchet MS"'; ctx.fillText(l, bx + 8, by + 16 + i * 14); });
  }
}
// miniature du perso (sa tête, dans un rond) : sert au classement, à la place d'une icône
function drawCharMini(k, x, y, d = 16) {
  if (!P) return;
  const save = { ...P }, ch = CHARS[k] ? k : 'naru';
  Object.assign(P, { char: ch, skin: undefined, x: 0, y: 0, facing: 1, anim: 0, onGround: true, vx: 0, vy: 0, inv: 0, dashT: 0, freeze: 0, pushT: 0 });
  const st = state; state = 'title'; // pas de halo de vie basse ni de version chat
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(x, y, d / 2, 0, 7); ctx.fill(); ctx.clip();
  const k2 = d / MINI_HEAD; ctx.translate(x, y); ctx.scale(k2, k2); ctx.translate(-cx(P), -MINI_CY);
  drawNaru();
  ctx.restore();
  state = st; Object.assign(P, save);
}
const MINI_HEAD = 36, MINI_CY = 0; // la tête : rayon 15 centré 33 px au-dessus des pieds (pieds à y = 34), plus cheveux et bandeau
let boardTip = null; // infobulle du classement, dessinée par-dessus tout le reste (drawBoardTip)
function wpTipLines(s) {
  const wp = WEAPONS[s.weapon], R = RAR(s.rar);
  return [[wp.name, 'bold', '#111'], [`Rareté : ${R.name}`, '', R.key === 'commune' ? '#555' : R.col === '#ffd93d' ? '#b8860b' : R.col], [`Niveau ${s.lvl || 1}`, '', '#111']];
}
function potiTipLines(s, brief) { // brief (page d'accueil) : juste les noms des potichats, sans description, familles ni combinaisons
  const names = Array.isArray(s.potis) ? s.potis : null;
  if (!names && brief) return [[`${s.rescued} potichat${s.rescued > 1 ? 's' : ''} secouru${s.rescued > 1 ? 's' : ''}`, 'bold', '#111']];
  if (!names) return [[`${s.rescued} potichat${s.rescued > 1 ? 's' : ''} secouru${s.rescued > 1 ? 's' : ''}`, 'bold', '#111'], ['Détail non enregistré (temps plus ancien)', 'italic', '#555']];
  const pk = names.map(n => POTICHATS.find(q => q.name === n)).filter(Boolean);
  if (!pk.length) return [['Aucun potichat secouru', 'bold', '#111']];
  const out = [[`Potichats secourus (${pk.length})`, 'bold', '#111']];
  if (brief) { for (const pc of pk) out.push([pc.name, '', '#111', pc.col]); return out; }
  ctx.font = '11px "Trebuchet MS"';
  for (const pc of pk) wrapText(`${pc.name} — ${pc.perk} : ${pc.desc}`, 290).forEach((t, i) => out.push([t, '', i ? '#333' : '#111', i ? '' : pc.col])); // pastille de la couleur du potichat
  const syn = synergyLines(pk);
  if (syn.length) { out.push(['Bonus de familles', 'bold', '#111']); for (const l of syn) wrapText(l, 300).forEach(t => out.push([t, '', '#6c3483'])); }
  const cbs = activeCombos(pk); if (cbs.length) { out.push([`Combinaisons (${cbs.length}/15)`, 'bold', '#111']); for (const k of cbs) wrapText(comboLine(k), 300).forEach(t => out.push([t, '', '#1e5f8c'])); }
  return out;
}
function drawBoardTip() {
  const t = boardTip; boardTip = null; if (!t) return;
  ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const bw = 16 + Math.max(...t.lines.map(([l, st, , dot]) => { ctx.font = (st ? st + ' ' : '') + '11px "Trebuchet MS"'; return ctx.measureText(l).width + (dot !== undefined ? 12 : 0); })), bh = 10 + t.lines.length * 13; // largeur ajustée au texte
  let bx = Math.min(t.x - 10, W - bw - 6); bx = Math.max(6, bx);
  let by = t.y + 12; if (by + bh > H - 6) by = Math.max(6, t.y - 12 - bh);
  ctx.fillStyle = '#fff7d1'; ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 6); ctx.fill(); ctx.stroke();
  t.lines.forEach(([l, st, col, dot], i) => {
    const ly = by + 15 + i * 13;
    if (dot) { ctx.fillStyle = dot; ctx.beginPath(); ctx.arc(bx + 12, ly - 4, 4, 0, 7); ctx.fill(); }
    ctx.font = (st ? st + ' ' : '') + '11px "Trebuchet MS"'; ctx.fillStyle = col; ctx.fillText(l, bx + (dot !== undefined ? 20 : 8), ly);
  });
  ctx.restore();
}
function drawBoard(x, y, w, diff, n, highlight, brief) { // brief : infobulle des potichats réduite à leurs noms (page d'accueil)
  const b = boards[diff.key] || { status: 'loading', list: [] };
  const rows = Math.max(1, Math.min(n, b.list.length));
  const bh = 46 + rows * 18; ctx.fillStyle = 'rgba(10,6,20,.7)'; ctx.fillRect(x, y, w, bh);
  ctx.textAlign = 'left'; ctx.font = 'bold 13px "Trebuchet MS"'; ctx.fillStyle = '#ffd93d';
  ctx.fillText(w < 240 ? '🏆 Meilleurs temps' : '🏆 Meilleurs temps — ' + diff.name, x + 10, y + 20);
  ctx.font = '10px "Trebuchet MS"'; ctx.fillStyle = '#999'; ctx.fillText(w < 240 ? `${diff.name} · le moins de retard` : '(le moins de retard à l\'arrivée)', x + 10, y + 34);
  ctx.font = '12px "Trebuchet MS"';
  if (b.status === 'off') { ctx.fillStyle = '#aaa'; ctx.fillText(w < 240 ? 'Classement injoignable' : 'Classement injoignable (' + (b.why || 'hors ligne') + ')', x + 10, y + 54); return bh; }
  if (!b.list.length) { ctx.fillStyle = '#aaa'; ctx.fillText(b.status === 'loading' ? 'Chargement…' : 'Aucun temps. Sois le premier !', x + 10, y + 54); return bh; }
  b.list.slice(0, n).forEach((s, i) => {
    const yy = y + 54 + i * 18, me = highlight && s.id === highlight;
    if (me) { ctx.fillStyle = 'rgba(255,217,61,.25)'; ctx.fillRect(x + 4, yy - 13, w - 8, 17); }
    ctx.fillStyle = i === 0 ? '#ffd93d' : i < 3 ? '#dfe6e9' : '#bbb'; ctx.textAlign = 'left';
    const wpOk = s.weapon && WEAPONS[s.weapon], right = '+' + fmtRetard(s.retard) + '  🐱' + s.rescued, room_ = w - 28 - ctx.measureText(right).width - (wpOk ? 18 : 0);
    const num = (i + 1) + '. ', nx = x + 10 + ctx.measureText(num).width; // rang, miniature du perso joué, pseudo
    ctx.fillText(num, x + 10, yy); drawCharMini(s.char, nx + 8, yy - 4, 16);
    let name = s.pseudo;
    while (ctx.measureText(name).width > room_ - (nx + 20 - x - 10) && name.length > 2) name = name.slice(0, -2) + '…'; // pseudo trop long : coupé
    ctx.fillStyle = i === 0 ? '#ffd93d' : i < 3 ? '#dfe6e9' : '#bbb'; ctx.textAlign = 'left'; ctx.font = '12px "Trebuchet MS"';
    ctx.fillText(name, nx + 20, yy);
    ctx.textAlign = 'right'; ctx.fillText(right, x + w - 10, yy);
    // survol : arme de fin de run (icône) et potichats secourus (🐱 n)
    const catW = ctx.measureText('🐱' + s.rescued).width, catX = x + w - 10 - catW, wpX = x + w - 10 - ctx.measureText(right).width - 10;
    if (wpOk) drawWpDot(s.weapon, wpX, yy - 4, 7);
    if (Math.abs(mouse.y - (yy - 4)) < 9) {
      if (wpOk && Math.abs(mouse.x - wpX) < 9) boardTip = { x: wpX, y: yy - 4, lines: wpTipLines(s) };
      else if (mouse.x > catX - 2 && mouse.x < x + w - 6) boardTip = { x: catX, y: yy - 4, lines: potiTipLines(s, brief) };
    }
  });
  ctx.textAlign = 'left';
  return bh;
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
  ctx.fillText(`${rescued} potichats sauvés (+${commPts()} pour l'objectif commun) · ${kills} trolls bannis · ${stats.plants} plantes admirées`, W / 2, 162);
  const lx = W / 2 - 320;
  if (entry && entry.active) {
    ctx.textAlign = 'left'; ctx.font = 'bold 16px "Trebuchet MS"'; ctx.fillStyle = '#fff';
    ctx.fillText('Entre ton pseudo pour le classement :', lx, 214);
    ctx.fillStyle = '#1e1a2e'; ctx.fillRect(lx, 226, 300, 40); ctx.strokeStyle = D().col; ctx.lineWidth = 2; ctx.strokeRect(lx, 226, 300, 40);
    ctx.font = 'bold 20px "Trebuchet MS"'; ctx.fillStyle = '#fff';
    ctx.fillText(entry.name + (Math.sin(time * 8) > 0 && !entry.sending ? '|' : ''), lx + 12, 254);
    ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#aaa';
    ctx.fillText(entry.sending ? 'Envoi…' : inputMode === 'kb' ? 'Entrée : envoyer    Échap : ne pas enregistrer' : `↑↓ : lettre   → : ajouter   ← : effacer   ${K('ok')} : envoyer   ${K('back')} : ne pas enregistrer`, lx, 288);
    if (entry.err) { ctx.fillStyle = '#ff6b6b'; ctx.fillText(entry.err, lx, 308); }
  } else {
    ctx.textAlign = 'left'; ctx.font = 'bold 16px "Trebuchet MS"';
    const res = entry && entry.result, nth = r => `${r.rank}${r.rank === 1 ? 'er' : 'e'} sur ${r.total}`;
    if (entry && entry.sending) { ctx.fillStyle = '#aaa'; ctx.fillText('Envoi du temps…', lx, 214); }
    else if (res && res.improved === false) {
      ctx.fillStyle = '#ffd93d'; ctx.fillText(`Pas mieux que ton record (+${fmtRetard(res.best.retard)}) :`, lx, 204);
      ctx.fillText(`il reste au classement, ${nth(res)}.`, lx, 224);
    }
    else if (res) { ctx.fillStyle = '#7bed9f'; ctx.fillText(`${res.previous ? 'Nouveau record' : 'Enregistré'}${res.pseudo ? ', ' + res.pseudo : ''} ! Tu es ${nth(res)}.`, lx, 214); }
    else if (online === false) { ctx.fillStyle = '#aaa'; ctx.fillText('Classement indisponible : le jeu tourne hors ligne.', lx, 214); }
    else { ctx.fillStyle = '#aaa'; ctx.fillText('Temps non enregistré.', lx, 214); }
    ctx.font = 'bold 18px "Trebuchet MS"'; ctx.fillStyle = `rgba(255,217,61,${0.6 + 0.4 * Math.sin(time * 4)})`;
    ctx.fillText(K('ok') + ' : retour au menu', lx, 250);
  }
  drawBoard(W / 2 + 40, 196, 290, D(), 10, entry && entry.result && (entry.result.id || (entry.result.best && entry.result.best.id)));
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
  ctx.font = '14px "Trebuchet MS"'; ctx.fillStyle = '#eee'; // l'objectif, entre le sous-titre et Naru (sur 2 lignes : le classement occupe la droite)
  ['Libère les potichats, bannis les trolls,', 'et arrive au BFO avec le moins de retard possible.'].forEach((l, i) => ctx.fillText(l, W / 2, 166 + i * 18));
  // Naru géant
  const saveP = { ...P };
  P.char = charKey; P.skin = undefined; P.x = W / 2 - 11; P.y = 230; P.facing = 1; P.anim = time; P.onGround = true; P.vx = 0; P.inv = 0; P.dashT = 0; P.freeze = 0; // le perso choisi (pas celui de la dernière partie), sans la Narudjette
  ctx.save(); ctx.translate(W / 2, 315); ctx.scale(2.4, 2.4); ctx.translate(-W / 2, -264); drawNaru(); ctx.restore();
  Object.assign(P, saveP);
  drawCharPick();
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
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = D().col; ctx.fillText((inputMode === 'kb' ? '◀ ▶ (Q/A · D)  ' : '◀ ▶  ') + D().desc + '   ' + commTag(D()), W / 2, 386); // le bonus de la difficulté pour les paliers
  ctx.font = '13px "Trebuchet MS"'; ctx.fillStyle = '#ddd';
  const L = inputMode === 'kb' ? ['Q/A · D : se déplacer    Z/W/Espace : sauter    S : descendre    Shift : dash    R maintenu : revendre une arme',
    'Flèches (combinables) / clic : tirer    E : interagir (plante, arme, coffre, Naroue, boutique)    P : pause + récap du build    M / + / − : musique']
    : [`${K('move')} : se déplacer (↓ descendre)    ${K('jump')} : sauter    ${K('shoot')} : tirer    ${K('dash')} : dash    ${K('sell')} maintenu : revendre`,
       `${K('act')} : interagir (plante, arme, coffre, Naroue, boutique)    ${K('pause')} : pause + récap    ${K('music')} : musique    Croix ↑↓ : volume (menus)`];
  L.push(`${K('bomb')} : lancer une Bibiffle de Bibite (grenade rare, ${bibMax()} au plus)`);
  if (inputMode === 'kb' && activePad()) { ctx.save(); ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillStyle = '#7bed9f'; ctx.fillText(`🎮 Manette ${padKind === 'ps' ? 'PlayStation' : 'Xbox'} détectée : appuie sur un bouton pour l'utiliser`, W / 2, 404); ctx.restore(); }
  L.forEach((l, i) => ctx.fillText(l, W / 2, 426 + i * 20));
  ctx.font = 'bold 22px "Trebuchet MS"'; ctx.fillStyle = `rgba(255,217,61,${0.6 + 0.4 * Math.sin(time * 4)})`;
  ctx.fillText(`Appuie sur ${K('ok')} pour lancer le live`, W / 2, 505);
  const SW = 212; // panneaux latéraux étroits : ils n'empiètent plus sur les portraits ni les boutons
  const bh = drawBoard(W - SW - 12, 160, SW, D(), 4, null, true); // 4 temps : la fiche perso reste au-dessus de l'aide
  drawCommunity(12, 160, SW);
  drawCharCard(W - SW - 12, 160 + bh + 8, SW); // même écart (8 px) qu'entre l'objectif commun et les succès
  drawVolumeWidget(14, 14);
  drawAchTip(); // en tout dernier : la bulle passe par-dessus les panneaux
  drawFamTip();
}

// ---------- LE JUNGLER (boss de la Lane du milieu, refait le 09/12/2026) ----------
// Il ne fait rien comme les autres boss : il farm son camp (vole-le-lui !), se cache dans les buissons,
// prévient d'un ping « ! » avant de ganker, et Smite là où tu étais. À mi-vie : Flash dans ton dos.
const JG_BUSH = () => [[120, (ROWS - 1) * TILE], [W - 120, (ROWS - 1) * TILE], [16 * TILE, 11 * TILE], [10.5 * TILE, 8 * TILE], [21.5 * TILE, 8 * TILE]];
function bossJungler(e, dt, F) {
  const ph = bossPhase(e, ['Le farm', 'Le gank', 'Le Nashor']), px = cx(P), py = cy(P), ex = cx(e), rage = ph >= 2, k = rage ? 0.7 : 1;
  if (!e.bushes) { e.bushes = JG_BUSH().map(([x, y]) => ({ x, y, rus: 0 })); e.st = 'farm'; e.t = 0; e.smites = []; }
  for (const b of e.bushes) b.rus = Math.max(0, b.rus - dt);
  e.smites.forEach(m => { m.t -= dt; if (m.t > 0.55) { m.x += (px - m.x) * 6 * dt; m.y += (py - m.y) * 6 * dt; } // la marque suit Naru, puis se fige
    if (m.t <= 0 && !m.done) { m.done = true; shake = 7; burst(m.x, m.y, '#ffd93d', 18, 260, 4); if (dist(px, py, m.x, m.y) < 46) damagePlayer(2, m.x); } });
  e.smites = e.smites.filter(m => m.t > -0.3);
  if (rage && !e.raged) { e.raged = true; e.say = 'Bon. J\'arrive VRAIMENT.'; e.sayLife = 1.8; chat(pick(['il a enfin quitté son camp', 'LE GANK', 'il a flash ???'])); }
  if (e.phaseNew && ph === 3) { e.nashT = 0.8; bossTxt(e, 'Nashor. Je le prends. Seul.', 1.8); chat('il va faire le Nashor solo ??', 'VinsGecko'); }
  if (ph >= 3 && junglerBaron(e, dt, walkToJ(e))) return;
  const walkTo = (tx, spd) => { const d = tx - ex; e.dir = Math.sign(d) || e.dir; e.vx = Math.abs(d) > 8 ? Math.sign(d) * spd : 0; };
  switch (e.st) {
    case 'farm': { // il va à son camp et farm (il se soigne) tant qu'on ne le lui vole pas
      if (!e.camp) {
        const side = px < W / 2 ? 1 : -1, cxp = side > 0 ? W - 200 : 200;
        e.camp = spawnEnemy(room, 'jungleCamp', cxp, (ROWS - 1) * TILE - EDEF.jungleCamp.h); if (e.camp) { e.camp.hp *= 2.2; e.camp.maxHp = e.camp.hp; e.camp.campBuff = true; }
        e.say = pick(['J\'arrive. Après mon camp.', 'Je farm, je farm.', 'Le gank ? Dans 5 minutes.']); e.sayLife = 1.6; e.farmT = 0;
        floatText(cxp, (ROWS - 1) * TILE - 60, 'VOLE-LUI SON CAMP !', '#55efc4', 14);
      }
      const c = e.camp;
      if (!c || c.dead) { // camp volé : il tilte, immobile et vulnérable
        e.camp = null; e.st = 'tilt'; e.t = 2.6; e.vx = 0; e.say = pick(['MON CAMP ???', 'Report jungler.', 'Tu m\'as volé mon buff ?!']); e.sayLife = 1.8;
        chat(pick(['STEAL', 'il a volé le buff KEKW', 'jungler diff', 'GG le smite']));
        floatText(ex, e.y - 30, 'TILT', '#ff7675', 20); break;
      }
      walkTo(cx(c) + (ex < cx(c) ? -40 : 40), 120);
      if (Math.abs(ex - cx(c)) < 70) { e.farmT += dt; e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.025 * dt); if (Math.random() < dt * 3) floatText(ex + rand(-10, 10), e.y - 10, '+farm', '#55efc4', 11, 0.7); }
      if (e.farmT > 6) { c.dead = true; c.hp = 0; e.camp = null; e.buffT = 7; e.say = 'Buff rouge. Maintenant, je gank.'; e.sayLife = 1.6; floatText(ex, e.y - 30, 'BUFF ROUGE', '#ff7675', 16); e.st = 'brush'; e.t = 0; }
      if (e.t <= 0) { e.t = 2.2 * k; jgSpear(e); }
      break;
    }
    case 'tilt': e.vx = 0; if (e.t <= 0) { e.st = 'brush'; e.t = 0; } break;
    case 'brush': { // il disparaît dans un buisson ; plusieurs buissons bruissent, un seul est le bon
      e.hidden = true; e.intangible = true; e.vx = e.vy = 0; burst(ex, cy(e), '#27ae60', 12, 180, 4);
      const far = e.bushes.slice().sort((a, b) => dist(px, py, b.x, b.y) - dist(px, py, a.x, a.y));
      e.bush = far[randi(0, 1)]; e.x = e.bush.x - e.w / 2; e.y = e.bush.y - e.h;
      e.st = 'lurk'; e.t = rand(2.2, 3.2) * k; e.rusT = 0; e.say = ''; chat(pick(['il est où ?', 'pas de ward…', 'il est dans le buisson', 'ward le bush !!']));
      break;
    }
    case 'lurk': {
      e.rusT -= dt; if (e.rusT <= 0) { e.rusT = 0.45; pick(e.bushes).rus = 0.35; if (Math.random() < 0.5) e.bush.rus = 0.35; } // feuilles qui bougent (dont des leurres)
      if (e.t <= 0) { e.st = 'ping'; e.t = 0.75; e.bush.ping = 0.75; e.bush.rus = 0.75; }
      break;
    }
    case 'ping': // « ! » au-dessus du vrai buisson : c'est le moment de bouger
      if (e.t <= 0) {
        e.bush.ping = 0; e.hidden = false; e.intangible = false;
        if (rage) { const sd = P.facing || 1; e.x = clamp(px - sd * 90 - e.w / 2, 40, W - 40 - e.w); e.y = Math.min(P.y + P.h - e.h, (ROWS - 1) * TILE - e.h); floatText(cx(e), e.y - 20, 'FLASH', '#ffeaa7', 16); burst(cx(e), cy(e), '#ffeaa7', 14, 220, 3); }
        e.dir = Math.sign(px - cx(e)) || 1; e.st = 'gank'; e.t = 0.9; e.say = pick(['EMBUSCADE ! (enfin)', 'GANK ! (enfin)']); e.sayLife = 1.2;
        const a = Math.atan2(py - cy(e), px - cx(e)); e.vx = Math.cos(a) * 560; e.vy = Math.sin(a) * 560 - 120;
      }
      break;
    case 'gank': // il bondit sur Naru depuis le buisson
      if (e.t <= 0 || (e.onGround && e.t < 0.6)) { e.st = 'fight'; e.t = 0.8; e.fightT = rand(4, 6); e.vx = 0; }
      break;
    case 'fight': { // un peu de combat à découvert : lance (Q) et Smite, puis il repart farmer ou se cacher
      walkTo(px + (ex < px ? -170 : 170), 100 * (rage ? 1.3 : 1));
      e.fightT -= dt;
      if (e.t <= 0) {
        const r = Math.random();
        if (ph >= 3 && r < 0.3) { e.st = 'cull'; e.t = 0.85; e.dir = Math.sign(px - ex) || 1; e.cullA = Math.atan2(py - cy(e), px - ex); e.vx = 0; bossTxt(e, 'ABATTAGE…', 1); break; }
        if (r < 0.45) { e.st = 'unleash'; e.uN = Math.round(3 * BK()); e.t = 0.35; e.vx = 0; bossTxt(e, pick(['DÉCHAÎNEMENT !', 'Griffes, griffes, griffes.']), 1); break; }
        if (r < 0.8) jgSmite(e, rage ? 3 : 1); else jgSpear(e);
        e.t = (e.buffT > 0 ? 0.8 : 1.3) * k;
      }
      if (e.fightT <= 0) { e.st = Math.random() < 0.45 ? 'farm' : 'brush'; e.t = 0.6; }
      break;
    }
    case 'unleash': // Déchaînement (Khaimera) : une rafale de bonds griffes en avant ; chaque griffure le soigne un peu
      if (e.t <= 0) {
        if (e.uN-- <= 0) { e.st = 'fight'; e.t = 1.1; e.vx = 0; e.tired = 1.1; bossTxt(e, '*halète*', 0.9); break; } // essoufflé : la fenêtre pour taper
        e.dir = Math.sign(px - ex) || 1; e.vx = e.dir * 430; if (e.onGround) e.vy = -230; e.t = 0.36; e.slashT = 0.14; e.slashHit = false;
      }
      if (e.slashT > 0) { e.slashT -= dt; if (!e.slashHit && dist(px, py, ex + e.dir * 22, cy(e)) < 52) { e.slashHit = true; damagePlayer(1, ex); e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.005); floatText(ex, e.y - 12, '+régén.', '#55efc4', 11, 0.7); } }
      break;
    case 'cull': // Abattage (l'ultime de Khaimera) : un cône annoncé, puis la taillade qui étourdit
      e.vx = 0;
      if (e.t <= 0) {
        shake = 9; const d2 = dist(px, py, ex, cy(e)), da = Math.abs(((Math.atan2(py - cy(e), px - ex) - e.cullA + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        for (let i = 0; i < 10; i++) { const a = e.cullA + rand(-0.45, 0.45), rr = rand(40, 220); burst(ex + Math.cos(a) * rr, cy(e) + Math.sin(a) * rr, '#ff4757', 2, 120, 3); }
        if (d2 < 230 && da < 0.5) { damagePlayer(2, ex); P.freeze = Math.max(P.freeze || 0, 0.6); floatText(px, P.y - 30, 'ABATTU (étourdi)', '#ff4757', 14); }
        e.st = 'fight'; e.t = 1.2; e.tired = 0.9;
      }
      break;
  }
  if (e.tired > 0) { e.tired -= dt; e.vx = 0; }
  e.buffT = Math.max(0, (e.buffT || 0) - dt);
  if (e.st === 'gank') { e.x += e.vx * dt; e.vy += F.grav * dt; e.y += e.vy * dt; const fy = (ROWS - 1) * TILE - e.h; if (e.y >= fy) { e.y = fy; e.vy = 0; e.onGround = true; } e.x = clamp(e.x, 32, W - 32 - e.w); }
  else if (!e.hidden && e.st !== 'ping' && e.st !== 'lurk') moveBody(e, dt, F.grav);
}
function jgSpear(e) { // Q : une lance rapide et précise (pas d'éventail)
  const a = Math.atan2(cy(P) - cy(e), cx(P) - cx(e));
  ebullets.push({ x: cx(e), y: cy(e) - 8, vx: Math.cos(a) * 520, vy: Math.sin(a) * 520, r: 6, kind: 'dart', life: 2.5 });
  e.say = pick(['Griffe !', 'Skillshot.', 'Touché ? Non ?']); e.sayLife = 0.8;
}
function jgSmite(e, n) { // une marque suit Naru 0,6 s, se fige, puis la foudre tombe
  for (let i = 0; i < n; i++) e.smites.push({ x: cx(P) + (i ? rand(-90, 90) : 0), y: cy(P), t: 1.15 + i * 0.35 });
  e.say = n > 1 ? 'Smite ×3 !' : 'Smite !'; e.sayLife = 1;
}
const walkToJ = e => (tx, spd) => { const d = tx - cx(e); e.dir = Math.sign(d) || e.dir; e.vx = Math.abs(d) > 8 ? Math.sign(d) * spd : 0; };
function junglerBaron(e, dt, walkTo) { // phase 3 : le Nashor apparaît au centre ; le jungler va le prendre et finit au Smite. Mets le dernier coup avant lui !
  const nb = e.nash, F = LV();
  if (nb && nb.dead && !e.nashDone) { // résultat
    e.nashDone = true; e.nashT = BCD(16); e.smiteN = 0;
    if (nb.naruLast) {
      e.st = 'tilt'; e.t = 3.2; e.vx = 0; e.vulnK = 1.3; e.hidden = false; e.intangible = false;
      showBanner('NASHOR VOLÉ !', 'Buff Nashor : tes coups lui font +30 % jusqu\'à la fin', '#a29bfe', 2, true, true);
      bossTxt(e, 'STEAL ?! Report. REPORT.', 1.8); chat(pick(['LE STEAL', 'il a volé le Baron KEKW', 'jungler diff']));
    } else {
      e.buffT = 12; e.st = 'fight'; e.t = 0.6; e.fightT = 4; bossTxt(e, 'Buff Nashor. Les sbires arrivent.', 1.6); showBanner('LE JUNGLER A LE NASHOR', 'Sbires renforcés en approche', '#a29bfe', 1.8, true, true);
      for (const sd of [-1, 1]) { const q = spawnEnemy(room, 'sbire', sd < 0 ? 50 : W - 80, FY - EDEF.sbire.h); if (q) { q.hp *= 2; q.maxHp = q.hp; q.buffT = 30; } }
    }
  }
  if (!nb || nb.dead) {
    if ((e.nashT -= dt) <= 0) {
      const q = spawnEnemy(room, 'nashor', W / 2 - EDEF.nashor.w / 2, FY - EDEF.nashor.h);
      if (q) { q.hp = q.maxHp = e.maxHp * 0.28; e.nash = q; e.nashDone = false; e.smiteT = 0; floatText(W / 2, FY - 90, 'LE NASHOR : vole-le (dernier coup) avant son Smite !', '#a29bfe', 14); }
    }
    return false;
  }
  if ((nb.spitT = (nb.spitT ?? 2) - dt) <= 0) { nb.spitT = BCD(2.6); lob(nb, 1, 'venom', { slow: 1.2, icon: '🤢' }); }
  if (['brush', 'lurk', 'ping', 'gank'].includes(e.st)) return false; // il finit son embuscade d'abord
  e.st = 'baron'; e.hidden = false; e.intangible = false;
  const near = Math.abs(cx(e) - cx(nb)) < 80;
  walkTo(cx(nb) + (cx(e) < cx(nb) ? -70 : 70), 140); moveBody(e, dt, F.grav);
  if (near) {
    if (e.smiteT > 0) { e.smiteT -= dt; if (e.smiteT <= 0 && !nb.dead) { nb.dead = true; burst(cx(nb), cy(nb), '#ffd93d', 30, 320, 5); shake = 10; floatText(cx(nb), nb.y - 20, 'SMITE', '#ffd93d', 18); } }
    else { nb.hp -= nb.maxHp / 9 * dt; nb.flash = 0.05; if (nb.hp < nb.maxHp * 0.18) { e.smiteT = 1; bossTxt(e, 'SMITE… (presque)', 1); chat('VOLE-LE MAINTENANT', 'Klorokin'); } }
  }
  if (e.t <= 0) { e.t = 1.7; jgSpear(e); }
  return true;
}
function drawJunglerFx(e) {
  if (e.nash && !e.nash.dead) { const nb = e.nash, x = cx(nb), y = nb.y - 18; ctx.fillStyle = '#000'; ctx.fillRect(x - 46, y, 92, 7); ctx.fillStyle = '#a29bfe'; ctx.fillRect(x - 45, y + 1, 90 * Math.max(0, nb.hp) / nb.maxHp, 5); ctx.fillStyle = '#ffd93d'; ctx.fillRect(x - 45 + 90 * 0.18, y - 2, 2, 11);
    ctx.fillStyle = '#dfe6e9'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(e.smiteT > 0 ? 'SMITE DANS ' + e.smiteT.toFixed(1) : 'NASHOR', x, y - 6); }
  ctx.save(); ctx.globalAlpha = 1; ctx.filter = 'none'; // buissons et marques toujours bien visibles, même quand il est caché
  for (const b of e.bushes || []) { // buissons (Naru peut s'y cacher aussi… derrière les feuilles)
    const sh = b.rus > 0 ? Math.sin(time * 40) * 3 : 0;
    ctx.fillStyle = '#1e7d3a'; for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.arc(b.x + i * 13 + sh, b.y - 14 - Math.abs(i) * -3, 16, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#27ae60'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.arc(b.x + i * 15 - sh, b.y - 24, 12, 0, 7); ctx.fill(); }
    if (b.ping > 0) { b.ping -= STEP; ctx.fillStyle = '#ff4757'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', b.x, b.y - 52 + Math.sin(time * 20) * 3); ctx.strokeStyle = 'rgba(255,71,87,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y - 62, 18 + (1 - b.ping / 0.75) * 14, 0, 7); ctx.stroke(); }
  }
  for (const m of e.smites || []) {
    if (!m.done) { const lock = m.t <= 0.55; ctx.strokeStyle = lock ? '#ffd93d' : 'rgba(255,217,61,.55)'; ctx.lineWidth = lock ? 3 : 2; ctx.beginPath(); ctx.arc(m.x, m.y, 46, 0, 7); ctx.stroke(); ctx.fillStyle = `rgba(255,217,61,${lock ? 0.22 : 0.1})`; ctx.fill(); }
    else { ctx.strokeStyle = '#fffbe6'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(m.x + 10, 0); ctx.lineTo(m.x - 8, m.y * 0.5); ctx.lineTo(m.x + 6, m.y * 0.7); ctx.lineTo(m.x, m.y); ctx.stroke(); }
  }
  if (e.camp && !e.camp.dead) { ctx.fillStyle = '#ff7675'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🔴 buff (vole-le !)', cx(e.camp), e.camp.y - 72); }
  if (e.st === 'cull') { // le cône de l'Abattage, qui se remplit
    const k = 1 - Math.max(0, e.t) / 0.85, ox = cx(e), oy = cy(e);
    ctx.fillStyle = `rgba(255,71,87,${0.12 + 0.25 * k})`; ctx.strokeStyle = 'rgba(255,71,87,.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.arc(ox, oy, 230, e.cullA - 0.5, e.cullA + 0.5); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox, oy); ctx.arc(ox, oy, 230 * k, e.cullA - 0.5, e.cullA + 0.5); ctx.closePath(); ctx.fillStyle = 'rgba(255,71,87,.3)'; ctx.fill();
  }
  ctx.restore();
}
// Khaimera (Predecessor) : une bête voûtée, masque d'os, deux lames aux avant-bras
function drawKhaimera(e) {
  const x = cx(e), y = e.y + e.h, d = e.dir || 1, mv = Math.abs(e.vx) > 10 ? Math.sin(time * 16) : 0, br = Math.sin(time * 3) * 1.5;
  const fury = e.st === 'unleash' || e.st === 'cull' || e.buffT > 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(d, 1);
  if (fury) { ctx.fillStyle = 'rgba(255,71,87,.18)'; ctx.beginPath(); ctx.ellipse(0, -26, 40, 30, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#3a2c48'; // pattes (arrière digitigrades, avant puissantes)
  ctx.save(); ctx.translate(-16, -18); ctx.rotate(mv * 0.4); ctx.fillRect(-4, 0, 9, 14); ctx.fillRect(-6, 12, 12, 6); ctx.restore();
  ctx.save(); ctx.translate(12, -18); ctx.rotate(-mv * 0.4); ctx.fillRect(-4, 0, 9, 14); ctx.fillRect(-4, 12, 12, 6); ctx.restore();
  ctx.strokeStyle = '#3a2c48'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-24, -26); ctx.quadraticCurveTo(-40, -30 + br, -44, -44 + mv * 3); ctx.stroke(); ctx.lineCap = 'butt'; // queue
  ctx.save(); ctx.translate(-14, -28); ctx.rotate(-0.5); ctx.fillStyle = '#9aa4b1'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-6, -20, 8, -34); ctx.quadraticCurveTo(2, -16, 6, 0); ctx.fill(); ctx.restore(); // lame arrière
  ctx.fillStyle = '#4b3a5c'; ctx.beginPath(); ctx.ellipse(-2, -28 + br, 24, 15, -0.18, 0, 7); ctx.fill(); // corps voûté
  ctx.fillStyle = '#6c5b7b'; ctx.beginPath(); ctx.ellipse(2, -24 + br, 13, 9, -0.2, 0, 7); ctx.fill(); // poitrail
  ctx.fillStyle = '#2d1f3a'; for (let i = 0; i < 5; i++) { const sx = -20 + i * 8; ctx.beginPath(); ctx.moveTo(sx - 4, -38 + i * 0.5 + br); ctx.lineTo(sx + 1, -50 + Math.abs(i - 2) * 2 + br); ctx.lineTo(sx + 5, -38 + br); ctx.fill(); } // crinière en pointes
  ctx.save(); ctx.translate(14, -24 + br); ctx.rotate(e.st === 'unleash' ? Math.sin(time * 30) * 0.6 : 0.25 + mv * 0.2); // bras avant et sa grande lame
  ctx.fillStyle = '#3a2c48'; ctx.fillRect(-3, -2, 16, 7);
  ctx.fillStyle = '#c8d0da'; ctx.beginPath(); ctx.moveTo(10, -4); ctx.quadraticCurveTo(30, -10, 36, 10); ctx.quadraticCurveTo(24, 2, 10, 6); ctx.fill();
  ctx.strokeStyle = '#ff4757'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(14, -2); ctx.quadraticCurveTo(28, -6, 33, 6); ctx.stroke(); ctx.restore();
  ctx.save(); ctx.translate(22, -36 + br); // tête : masque d'os, cornes, mâchoire
  ctx.fillStyle = '#4b3a5c'; ctx.beginPath(); ctx.ellipse(-2, 2, 11, 9, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#e8dcc0'; ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(10, -6); ctx.lineTo(16, 2); ctx.lineTo(8, 6); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-4, -7); ctx.quadraticCurveTo(-14, -18, -22, -12); ctx.stroke(); ctx.beginPath(); ctx.moveTo(2, -8); ctx.quadraticCurveTo(-4, -22, -14, -22); ctx.stroke();
  ctx.fillStyle = fury ? '#ff4757' : '#ff9f43'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 8; ctx.fillRect(4, -3, 5, 3); ctx.shadowBlur = 0;
  const jaw = e.st === 'unleash' || e.st === 'gank' ? 5 : 1; ctx.fillStyle = '#2d1f3a'; ctx.beginPath(); ctx.moveTo(-2, 5); ctx.lineTo(14, 4 + jaw); ctx.lineTo(4, 9 + jaw); ctx.fill();
  ctx.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(4 + i * 3.5, 5); ctx.lineTo(5.5 + i * 3.5, 8); ctx.lineTo(7 + i * 3.5, 5); ctx.fill(); }
  ctx.restore();
  if (e.tired > 0) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('💦', 30, -58); }
  ctx.restore();
}

// ---------- BOSS DES NIVEAUX PARODIQUES : une mécanique chacun, et des phases (déc. 2026) ----------
// Facile : 2 phases ; Normal : 3 ; Lolaptite énervée : 3, plus nombreuses et plus rapides (BK).
const FY = (ROWS - 1) * TILE; // le sol des salles de boss
const BK = () => 1; // intensité des attaques : la même dans tous les modes depuis le 12/12/2026 (avant : 0,85 / 1 / 1,3)
const BCD = t => t / BK(); // temps de recharge selon le mode
function bossPhase(e, names) { // renvoie la phase en cours ; l'annonce à chaque changement (½ s d'invulnérabilité pour la lisibilité)
  const r = e.hp / e.maxHp, n = 3; // 3 phases dans tous les modes (12/12/2026)
  const sly = false, j = sly ? (e.phJit ??= [rand(-0.08, 0.08), rand(-0.08, 0.08)]) : [0, 0]; // Lolaptite : seuils un peu variables
  const p = n === 2 ? (r > 0.5 ? 1 : 2) : (r > 0.66 + j[0] ? 1 : r > 0.33 + j[1] ? 2 : 3);
  if (!e.phase) e.phase = 1;
  if (p > e.phase) {
    e.phase = p; e.phaseNew = true;
    if (sly) burst(cx(e), cy(e), '#fcee0a', 8, 160, 3); // Lolaptite : pas d'annonce ni de pause, le boss change de rythme sans prévenir
    else { e.transT = 0.6; e.intangible = true; shake = 8; showBanner(`PHASE ${p}/${n} — ${names[p - 1]}`, '', '#fcee0a', 2, true, true); burst(cx(e), cy(e), '#fcee0a', 22, 260, 4); }
  } else e.phaseNew = false;
  if (e.transT > 0) { e.transT -= STEP; if (e.transT <= 0 && !e.hidden && !e.keepGhost) e.intangible = false; }
  return e.phase;
}
const walkToX = (e, tx, spd) => { const d = tx - cx(e); e.dir = Math.sign(d) || e.dir; e.vx = Math.abs(d) > 8 ? Math.sign(d) * spd : 0; };
const keepRange = (e, spd, near = 150, far = 230) => { const dx = cx(P) - cx(e); e.dir = Math.sign(dx) || 1; e.vx = (Math.abs(dx) > far ? 1 : Math.abs(dx) < near ? -0.7 : 0) * e.dir * spd; };
const rectHitP = (x, y, w, h) => cx(P) > x && cx(P) < x + w && P.y + P.h > y && P.y < y + h;

// === GTA 6 : JAYSON ET LUCÍA, LES BRAQUEURS DE VICE CITÉ (un duo, refait le 10/12/2026) ===
// Jayson (clé « calendrier ») reste au sol : fusil à pompe, cocktails, et il traverse l'arène en voiture (annoncée par une flèche).
// Lucía (clé « braqueuse ») saute de toit en toit et tire en rafale après une visée laser.
// Les deux se relèvent l'un l'autre : celui qui tombe est K.O. ; l'autre vient le relever (barre à remplir, il encaisse +30 %),
// et s'énerve tant que son partenaire est à terre. Abats celui qui relève : il tombe pour de bon, et le K.O. se relève seul
// (35 % de vie), fou de rage jusqu'à la fin. Au 3e K.O., c'est fini pour de bon pour lui aussi. Phase 2 : étoiles (les flics), phase 3 : l'hélico.
const BRAQ_ROOF = [[10.5, 8], [21.5, 8], [7, 14], [25, 14], [16, 11]];
const braqMate = e => room.enemies.find(o => o !== e && o.duo && !o.dead);
function braqFall(e, mate) { // l'un tombe alors que l'autre tient encore
  e.revives = (e.revives || 0) + 1;
  if (e.revives > 2 || mate.down) { e.dead = true; // 3e K.O., ou plus personne pour le relever : il tombe pour de bon
    kills++; gainXp(10); burst(cx(e), cy(e), '#ff6b9a', 30, 300, 5); shake = 12; mate.alone = true;
    bossTxt(mate, e.type === 'calendrier' ? 'JAYSON !! Tu me laisses le butin ?!' : 'Lucía… je finis le casse. Pour toi.', 2); showBanner(e.type === 'calendrier' ? 'JAYSON EST TOMBÉ' : 'LUCÍA EST TOMBÉE', mate.down ? 'Son partenaire va se relever seul, fou de rage.' : 'Son partenaire devient fou de rage.', '#ffd93d', 2.5, true, true); return; }
  e.down = true; e.hp = 1; e.intangible = true; e.burnT = 0; e.vx = e.vy = 0; e.st = 'down'; e.car = null; e.revT = 0;
  showBanner(e.type === 'calendrier' ? 'JAYSON EST K.O.' : 'LUCÍA EST K.O.', 'Son partenaire vient le relever : abats-le pendant qu\'il le fait !', '#ffd93d', 2.5, true, true);
  chat(pick(['elle va le relever !!', 'TAPE CELUI QUI RELÈVE', 'GTA moment', 'les deux d\'un coup !']));
}
function braqCommon(e, dt, F) { // K.O., relève, étoiles. Renvoie true si l'IA s'arrête là pour cette frame
  if (e.down) {
    e.vx *= 0.8; moveBody(e, dt, F.grav);
    if (!braqMate(e) && (e.soloT = (e.soloT ?? 1.6) - dt) <= 0) { // son partenaire est tombé pendant la relève : il se relève seul, fou de rage
      e.down = false; e.intangible = false; e.hp = e.maxHp * 0.35; e.alone = true; e.st = 'walk'; e.t = 0.8; e.soloT = undefined; shake = 10;
      bossTxt(e, e.type === 'calendrier' ? 'Lucía… Je finis le casse. SEUL.' : 'Jayson… Tu vas me le payer.', 2); showBanner('LE DERNIER DEBOUT', 'Il se relève seul, fou de rage', '#ff5c5c', 2, true, true);
    }
    return true;
  }
  if (e.transT > 0) { e.transT -= STEP; if (e.transT <= 0) e.intangible = false; } // fin de l'annonce de phase (bossPhase n'est pas appelée pendant une relève)
  const m = braqMate(e);
  e.vulnK = null;
  if (m && m.down) { // aller relever son partenaire
    if (e.car) { e.car = null; e.intangible = false; e.x = clamp(e.x, 40, W - 40 - e.w); e.y = FY - e.h; }
    const tx = clamp(cx(m) + (cx(e) < cx(m) ? -36 : 36), 50, W - 50), near = Math.abs(cx(e) - tx) < 24 && Math.abs((e.y + e.h) - (m.y + m.h)) < 30;
    if (!near) {
      if (e.st === 'leap') braqLeap(e, dt);
      else if (e.type === 'calendrier' && Math.abs((e.y + e.h) - (m.y + m.h)) < 30 && Math.abs(cx(e) - tx) > 60) { walkToX(e, tx, 220); moveBody(e, dt, F.grav); } // même niveau : il court
      else braqLeapTo(e, { x: tx, y: m.y + m.h }); // sinon : un bond jusqu'à lui (sur un toit, ou au sol)
      m.revT = Math.max(0, (m.revT || 0) - dt * 0.5);
    } else {
      e.vx = 0; e.st = 'revive'; if (e.type === 'calendrier') moveBody(e, dt, F.grav);
      e.vulnK = 1.3; m.revT = (m.revT || 0) + dt;
      if (Math.random() < dt * 3) floatText(cx(m), m.y - 18, pick(['💵', '💊', '🩹']), '#fff', 14, 0.7);
      if (m.revT >= 2.6) {
        m.down = false; m.intangible = false; m.hp = m.maxHp * (m.revives > 1 ? 0.2 : 0.35); m.st = 'walk'; m.t = 1; m.revT = 0; shake = 8;
        bossTxt(m, m.type === 'calendrier' ? 'Merci, chérie. On reprend le casse.' : 'Debout. Le casse n\'attend pas.', 1.6); showBanner('RELEVÉ !', '', '#ff5c5c', 1.4, true, true);
        e.st = 'walk'; e.t = 0.8;
      }
    }
    if ((e.coverT = (e.coverT ?? 0) - dt) <= 0) { e.coverT = BCD(1.6); bossFan(e, e.type === 'calendrier' ? 'zap' : 'dart', 3, 340); bossTxt(e, pick(['Recule !', 'Touche-le pas !', 'Je te couvre !']), 0.8); }
    return true;
  }
  return false;
}
function braqStars(e, ph, dt) { // phase 2 et plus : les étoiles font venir les flics ; phase 3 : l'hélico (porté par Jayson)
  if (e.type !== 'calendrier') return;
  if (e.phaseNew) { e.stars = ph - 1; if (ph === 3) { floatText(W / 2, 100, '🚁 Le projecteur te cherche : cache-toi SOUS une plateforme', '#ffeaa7', 14); chat('L\'HÉLICO DE POLICE', 'Valentin'); } }
  if (e.stars > 0 && (e.copT = (e.copT ?? 4) - dt) <= 0) { e.copT = BCD(9 / e.stars); if (room.enemies.filter(q => !q.dead && q.type === 'flic').length < e.stars) { spawnEnemy(room, 'flic', pick([60, W - 90]), FY - EDEF.flic.h); chat(pick(['⭐ RECHERCHÉ', 'les flics !!', 'GTA moment'])); } }
  if (ph >= 3) calHeli(e, dt);
}
function bossCalendrier(e, dt, F) { // Jayson
  if (braqCommon(e, dt, F)) return;
  if (e.st === 'leap') { braqLeap(e, dt); return; }
  const ph = bossPhase(e, ['Le casse', 'Trois étoiles', 'Cinq étoiles : l\'hélico']), m = braqMate(e), k = (e.alone || (m && m.down)) ? 1.35 : 1;
  braqStars(e, ph, dt);
  if (e.car) { // en voiture : flèche d'alerte, puis il traverse l'arène au ras du sol
    const c = e.car;
    if (c.warn > 0) { c.warn -= dt; e.intangible = true; e.x = c.dir > 0 ? -200 : W + 200; e.y = FY - e.h; if (c.warn <= 0) { e.intangible = false; e.x = c.dir > 0 ? -60 : W + 60 - e.w; bossTxt(e, pick(['Monte, on décolle !', 'Le casse en voiture !', 'Ceinture ? Jamais.']), 1); } return; }
    e.x += c.dir * c.spd * dt; e.dir = c.dir; e.y = FY - e.h;
    if (!c.hit && rectHitP(cx(e) - 46, FY - 34, 92, 34)) { c.hit = true; damagePlayer(2, cx(e)); floatText(cx(P), P.y - 30, 'PRIORITÉ À DROITE', '#ff6b9a', 13); }
    if ((c.dir > 0 && e.x > W - 40 - e.w) || (c.dir < 0 && e.x < 40)) { e.x = clamp(e.x, 40, W - 40 - e.w); if (--c.n > 0) { e.car = { dir: -c.dir, spd: c.spd, warn: 0.8, n: c.n }; } else { e.car = null; e.st = 'walk'; e.t = BCD(1.2); e.vx = 0; bossTxt(e, '*claque la portière*', 0.8); } }
    return;
  }
  keepRange(e, 105 * k, 150, 250); moveBody(e, dt, F.grav);
  if (e.t > 0) return;
  const r = Math.random();
  if (r < 0.32) { // la voiture : 1 passage (2 en phase 3)
    const dir = cx(P) < W / 2 ? -1 : 1; e.car = { dir, spd: (ph >= 3 ? 700 : 600) * (k > 1 ? 1.1 : 1), warn: 0.9, n: ph >= 3 ? 2 : 1 };
    bossTxt(e, 'Je vais chercher la voiture.', 1); e.t = BCD(2.2) / k;
  } else if (r < 0.66) { bossFan(e, 'zap', ph >= 2 ? 6 : 5, 360); bossTxt(e, pick(['Fusil à pompe !', 'Les mains en l\'air !', 'C\'est un braquage !']), 1); e.t = BCD(1.6) / k; }
  else { lob(e, ph >= 2 ? 3 : 2, 'ember'); bossTxt(e, pick(['Cocktail !', 'Ça brûle, Vice Cité.', 'Pour la sortie en 2027 !']), 1); e.t = BCD(1.8) / k; }
}
function braqLeapTo(e, tgt) { // saut en cloche vers un point (sur un toit), sans collision
  const x0 = cx(e), y0 = e.y + e.h, T = 0.75;
  e.leap = { x0, y0, x1: tgt.x, y1: tgt.y, t: 0, T, top: Math.min(y0, tgt.y) - 90 }; e.st = 'leap'; e.vx = e.vy = 0;
}
function braqLeap(e, dt) {
  const L = e.leap; L.t = Math.min(L.T, L.t + dt); const u = L.t / L.T;
  const x = L.x0 + (L.x1 - L.x0) * u, y = (1 - u) * (1 - u) * L.y0 + 2 * u * (1 - u) * L.top + u * u * L.y1;
  e.x = clamp(x - e.w / 2, 32, W - 32 - e.w); e.y = y - e.h; e.dir = Math.sign(L.x1 - L.x0) || e.dir;
  if (u >= 1) { e.st = 'walk'; e.leap = null; e.vy = 0; e.onGround = true; return true; }
  return false;
}
function bossBraqueuse(e, dt, F) { // Lucía
  if (braqCommon(e, dt, F)) return;
  const ph = bossPhase(e, ['Sur les toits', 'Tireuse d\'élite', 'Plus rien à perdre']), m = braqMate(e), k = (e.alone || (m && m.down)) ? 1.35 : 1;
  if (e.st === 'leap') { braqLeap(e, dt); return; }
  if (e.st === 'aim') { // visée laser (se fige 0,25 s avant le tir), puis rafale
    e.vx = 0; moveBody(e, dt, F.grav);
    if (e.t > 0.25) e.aimPt = { x: cx(P), y: cy(P) };
    e.dir = Math.sign(e.aimPt.x - cx(e)) || 1;
    if (e.t <= 0) { e.st = 'burst'; e.shots = ph >= 2 ? 4 : 3; e.t = 0; }
    return;
  }
  if (e.st === 'burst') {
    e.vx = 0; moveBody(e, dt, F.grav);
    if (e.t <= 0) { enemyShoot(cx(e), cy(e) - 6, e.aimPt.x, e.aimPt.y, 560, 'dart', { life: 2.5 }); e.t = 0.11; if (--e.shots <= 0) { e.st = 'walk'; e.t = BCD(1.3) / k; } }
    return;
  }
  e.vx = 0; e.dir = Math.sign(cx(P) - cx(e)) || 1; moveBody(e, dt, F.grav);
  if (e.t > 0) return;
  const r = Math.random();
  if (r < 0.35) { // change de toit (jamais celui où se trouve Naru)
    const spots = BRAQ_ROOF.map(spotPx).filter(s => Math.abs(s.x - cx(P)) > 120 && Math.abs(s.x - cx(e)) > 60);
    const s = pick(spots.length ? spots : BRAQ_ROOF.map(spotPx)); braqLeapTo(e, s); bossTxt(e, pick(['Par les toits !', 'Suis-moi si tu peux.', 'Parkour !']), 0.9);
  } else if (r < 0.75) { e.st = 'aim'; e.t = 0.85; e.aimPt = { x: cx(P), y: cy(P) }; bossTxt(e, pick(['Je t\'ai en joue.', 'Bouge pas…', 'Un, deux…']), 0.9); }
  else if (ph >= 2) { bossRain('text', Math.round(6 * BK()), { txt: '💵' }); bossTxt(e, pick(['Pluie de billets !', 'Le butin, c\'est pour toi. Dans la tête.']), 1.1); e.t = BCD(1.8) / k; }
  else { bossFan(e, 'dart', 3, 380); bossTxt(e, 'Pan pan pan.', 0.8); e.t = BCD(1.5) / k; }
}
function underCover() { // Naru est à l'abri : une plateforme ou un mur au-dessus de lui
  const tx = Math.floor(cx(P) / TILE);
  for (let ty = Math.floor(P.y / TILE) - 1; ty >= 1; ty--) { const t = tileAt(tx, ty); if (t === 1 || t === 2 || t === 5) return true; }
  return false;
}
function calHeli(e, dt) { // phase 3 : l'hélico de police suit Naru ; son projecteur verrouille, puis il arrose. Sous une plateforme, il ne te voit pas.
  const h = e.heli || (e.heli = { x: cx(P) < W / 2 ? W - 120 : 120, lock: 0, burst: 0, fire: 0 });
  h.x = clamp(h.x + clamp(cx(P) - h.x, -1, 1) * 150 * dt, 60, W - 60);
  h.lit = Math.abs(cx(P) - h.x) < 60 && !underCover();
  if (h.burst > 0) {
    h.burst -= dt;
    if ((h.fire -= dt) <= 0) { h.fire = 0.09; ebullets.push({ x: h.x + rand(-14, 14), y: 76, vx: rand(-40, 40), vy: 600, r: 5, kind: 'zap', life: 1.3, g: 0, rot: 0, roof: true }); }
  } else {
    h.lock = clamp(h.lock + (h.lit ? 1 / 1.1 : -1.5) * dt, 0, 1);
    if (h.lock >= 1) { h.lock = 0; h.burst = 0.75; bossTxt(e, 'Suspect repéré. Feu !', 1); chat(pick(['L\'HÉLICO', 'cache-toi sous une plateforme !', '5 étoiles KEKW', 'il arrose tout'])); }
  }
}
function drawCalHeli(h) {
  const y0 = 70, hot = h.burst > 0, c = hot ? '255,71,87' : `255,${Math.round(245 - h.lock * 170)},${Math.round(170 - h.lock * 140)}`;
  const g = ctx.createLinearGradient(0, y0, 0, FY); g.addColorStop(0, `rgba(${c},.5)`); g.addColorStop(1, `rgba(${c},.13)`);
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(h.x - 8, y0); ctx.lineTo(h.x + 8, y0); ctx.lineTo(h.x + 60, FY); ctx.lineTo(h.x - 60, FY); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(h.x, y0 - 14);
  ctx.fillStyle = '#1e272e'; ctx.beginPath(); ctx.ellipse(0, 0, 30, 13, 0, 0, 7); ctx.fill(); ctx.fillRect(22, -4, 40, 6); ctx.fillRect(58, -12, 5, 14);
  ctx.fillStyle = '#74b9ff'; ctx.beginPath(); ctx.ellipse(-15, -2, 10, 8, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#dfe6e9'; ctx.font = 'bold 8px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('POLICE', 7, 4);
  const r = 48 * Math.cos(time * 38); ctx.strokeStyle = '#95a5a6'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-r, -17); ctx.lineTo(r, -17); ctx.stroke();
  ctx.fillStyle = Math.sin(time * 12) > 0 ? '#ff4757' : '#3742fa'; ctx.fillRect(-4, 11, 8, 4); ctx.restore();
  if (h.lit && !hot) { ctx.fillStyle = '#000'; ctx.fillRect(cx(P) - 21, P.y - 26, 42, 6); ctx.fillStyle = '#ff4757'; ctx.fillRect(cx(P) - 20, P.y - 25, 40 * h.lock, 4); ctx.font = 'bold 10px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffeaa7'; ctx.fillText('REPÉRÉ', cx(P), P.y - 30); }
}
function drawCalendrierFx(e) { // l'hélico, la flèche de la voiture, la barre de relève
  if (e.heli) drawCalHeli(e.heli);
  if (e.car && e.car.warn > 0) { const x = e.car.dir > 0 ? 40 : W - 40; ctx.fillStyle = `rgba(255,71,87,${0.5 + 0.5 * Math.sin(time * 18)})`; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(e.car.dir > 0 ? '⮕' : '⬅', x, FY - 16); }
  if (e.stars > 0 && !e.down) { ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⭐'.repeat(e.phase >= 3 ? 5 : e.stars + 1), cx(e), e.y - 30); }
  braqDownFx(e);
}
function drawBraqueuseFx(e) {
  if (e.st === 'aim' && e.aimPt) { const lock = e.t <= 0.25; ctx.strokeStyle = lock ? 'rgba(255,71,87,.95)' : 'rgba(255,71,87,.45)'; ctx.lineWidth = lock ? 2 : 1; ctx.setLineDash(lock ? [] : [6, 5]); ctx.beginPath(); ctx.moveTo(cx(e), cy(e) - 6); ctx.lineTo(e.aimPt.x, e.aimPt.y); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#ff4757'; ctx.beginPath(); ctx.arc(e.aimPt.x, e.aimPt.y, 3, 0, 7); ctx.fill(); }
  braqDownFx(e);
}
function braqDownFx(e) {
  if (!e.down) return;
  const x = cx(e), y = e.y - 22; ctx.fillStyle = '#000'; ctx.fillRect(x - 31, y, 62, 7); ctx.fillStyle = '#ff6b9a'; ctx.fillRect(x - 30, y + 1, 60 * Math.min(1, (e.revT || 0) / 2.6), 5);
  ctx.fillStyle = '#ffeaa7'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('K.O. — RELÈVE ' + Math.round(100 * Math.min(1, (e.revT || 0) / 2.6)) + ' %', x, y - 4);
}
function drawBraqPerson(e, o) { // silhouette commune des deux braqueurs ; couché quand il est K.O.
  const x = cx(e), y = e.y + e.h, d = e.dir || 1, walk = Math.abs(e.vx) > 10 && e.onGround ? Math.sin(time * 14) * 0.5 : 0;
  ctx.save(); ctx.translate(x, y);
  if (e.down) { ctx.globalAlpha = 0.85; ctx.rotate(-Math.PI / 2 * d); ctx.translate(-e.h / 2 + 6, -6); } // K.O. : intouchable, mais bien visible
  ctx.scale(d, 1);
  ctx.fillStyle = o.pants; for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * 5, -20); ctx.rotate(walk * s); ctx.fillRect(-3.5, 0, 7, 19); ctx.fillStyle = '#222'; ctx.fillRect(-4, 16, 9, 4); ctx.restore(); }
  ctx.fillStyle = o.top; ctx.beginPath(); ctx.roundRect(-10, -40, 20, 22, 4); ctx.fill();
  if (o.deco) o.deco();
  ctx.fillStyle = o.skin; ctx.beginPath(); ctx.arc(0, -47, 8, 0, 7); ctx.fill();
  ctx.fillStyle = o.hair; o.hairDraw();
  ctx.fillStyle = '#111'; ctx.fillRect(3, -49, 2, 2);
  ctx.fillStyle = o.skin; ctx.save(); ctx.translate(6, -36); ctx.rotate(o.armRot || 0); ctx.fillRect(0, -2, 13, 5); ctx.fillStyle = '#2d3436'; ctx.fillRect(10, -4, o.gun || 12, 5); ctx.restore();
  ctx.restore();
}
function drawJayson(e) {
  if (e.car && e.car.warn <= 0) { // dans sa voiture de sport rose
    ctx.save(); ctx.translate(cx(e), FY); ctx.scale(e.car.dir, 1);
    ctx.fillStyle = '#ff6b9a'; ctx.beginPath(); ctx.roundRect(-50, -26, 100, 18, 6); ctx.fill(); ctx.beginPath(); ctx.roundRect(-20, -40, 44, 16, [8, 12, 2, 2]); ctx.fill();
    ctx.fillStyle = '#9ad0f5'; ctx.fillRect(-14, -37, 16, 10); ctx.fillRect(4, -37, 14, 10);
    ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(-6, -32, 5, 0, 7); ctx.fill(); ctx.fillStyle = '#2d3436'; ctx.fillRect(-11, -38, 10, 3);
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-30, -7, 8, 0, 7); ctx.arc(30, -7, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff59d'; ctx.fillRect(46, -22, 5, 6); ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('VICE', 0, -13); ctx.restore();
    return;
  }
  drawBraqPerson(e, { pants: '#34495e', top: '#ecf0f1', skin: '#e0ac69', hair: '#3d2b1f', gun: 16, armRot: e.st === 'revive' ? 0.8 : 0,
    deco: () => { ctx.fillStyle = '#ff6b9a'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-5 + i * 5, -33 + (i % 2) * 6, 2.5, 0, 7); ctx.fill(); } }, // chemise à fleurs de Vice Cité
    hairDraw: () => { ctx.fillRect(-8, -56, 16, 5); ctx.fillRect(-8, -54, 3, 6); ctx.fillStyle = '#3d2b1f'; ctx.fillRect(-6, -42, 12, 2); } }); // barbe de trois jours
}
function drawLucia(e) {
  drawBraqPerson(e, { pants: '#2d3436', top: '#e17055', skin: '#c68642', hair: '#1e1e1e', gun: 10, armRot: e.st === 'aim' || e.st === 'burst' ? Math.atan2(((e.aimPt && e.aimPt.y) || cy(P)) - cy(e), Math.abs(((e.aimPt && e.aimPt.x) || cx(P)) - cx(e))) : e.st === 'revive' ? 0.8 : 0,
    deco: () => { ctx.fillStyle = '#ffd93d'; ctx.fillRect(-10, -26, 20, 3); },
    hairDraw: () => { ctx.beginPath(); ctx.arc(0, -50, 8.5, Math.PI, 0); ctx.fill(); ctx.fillRect(-9, -50, 5, 16); ctx.beginPath(); ctx.arc(-6, -34, 4, 0, 7); ctx.fill(); } }); // longue queue de cheval
}

// === TINY GLADE : LA MAIN DU BÂTISSEUR (clé « moutonArchi », refaite le 10/12/2026) ===
// Le boss, c'est le curseur du joueur de Tiny Glade : une main géante qui construit l'arène en direct.
// Là-haut, elle est hors d'atteinte (elle fait pleuvoir des tuiles, pose un mouton pour le décor). Elle ne se touche
// que quand elle descend construire : tracer un mur au sol (saute par-dessus son doigt), poser une tour de guet.
// Phase 2 : elle essaie de t'attraper ; si elle te rate, elle reste coincée au sol (dégâts ×1,5).
// Phase 3 : rénovation, un rempart à fenêtres entre elle et toi, déplacé toutes les 9 s ; destructible pierre par pierre (14/12/2026).
const MAIN_HI = 64;
function bossMouton(e, dt, F) {
  const ph = bossPhase(e, ['Fondations', 'Le grand déménagement', 'Rénovation : le rempart']);
  if (!e.pillars) { e.pillars = []; e.st = 'hover'; e.t = 1.4; }
  if (e.phaseNew && ph === 2) { bossTxt(e, 'Ce chat n\'est pas à sa place. Je le déplace.', 1.8); chat('elle va l\'attraper !!', 'cocoline99'); }
  if (e.phaseNew && ph === 3) { bossTxt(e, 'Rénovation ! Un rempart. Avec fenêtres.', 1.8); floatText(W / 2, 100, 'Tire par les FENÊTRES du rempart, passe par-dessus… ou CASSE-le', '#f3d9a4', 14); }
  if (ph >= 3 && (!room.wall || (room.wall.t -= dt) <= 0) && moutonWall(e) && !e.phaseNew) bossTxt(e, pick(['Non, plutôt ici.', 'Rénovation !', 'Ce mur sera mieux là.']), 1.2);
  for (const p of e.pillars) { // murets : repère au sol, puis ils sortent d'un coup et restent un moment
    p.t -= dt;
    if (p.t <= 0 && !p.up) { p.up = true; shake = 3; if (rectHitP(p.x - 16, FY - p.h, 32, p.h)) { damagePlayer(1, p.x); P.vy = -480; } }
  }
  e.pillars = e.pillars.filter(p => p.t > -3);
  const fx = cx(e), tip = e.y + e.h, go = (tx, ty, spd) => { const a = Math.atan2(ty - tip, tx - fx), d2 = dist(fx, tip, tx, ty), v = Math.min(spd, d2 * 4); e.x += Math.cos(a) * v * dt; e.y += Math.sin(a) * v * dt; e.x = clamp(e.x, 32, W - 32 - e.w); return d2 < 8; };
  const low = !['hover', 'rise', 'aim'].includes(e.st);
  e.immune = low ? null : 'Trop haut : attends qu\'elle descende construire';
  if (e.st !== 'stuck') e.vulnK = null;
  switch (e.st) {
    case 'hover': {
      go(clamp(cx(P) + Math.sin(time * 0.8) * 150, 80, W - 80), MAIN_HI + e.h, 240);
      if (e.t > 0) break;
      const r = Math.random(), towers = room.enemies.filter(q => q.type === 'tourGuet' && !q.dead).length, cap = ph >= 3 ? 3 : 2;
      if (ph >= 2 && r < 0.32) { e.st = 'aim'; e.t = BCD(1.1); bossTxt(e, pick(['Hop, je te déplace.', 'Pas là, le chat.', 'Clic-glisser…']), 1); }
      else if (r < 0.62) { // tracer un muret au sol, vers Naru
        const dir = Math.sign(cx(P) - W / 2) || 1, x0 = dir > 0 ? clamp(cx(P) - 300, 60, W - 400) : clamp(cx(P) + 300, 400, W - 60);
        e.task = { kind: 'drag', x0, x1: clamp(x0 + dir * 380, 60, W - 60), dir }; e.st = 'down'; bossTxt(e, pick(['Un petit muret…', 'Je trace une allée.', 'Fondations !']), 1);
      } else if (r < 0.8 && towers < cap) { // poser une tour de guet, loin de Naru
        const spots = [5 * TILE, W - 6 * TILE, W / 2].filter(x => Math.abs(x - cx(P)) > 140); e.task = { kind: 'press', x: pick(spots.length ? spots : [W / 2]) }; e.st = 'down'; bossTxt(e, 'Il manque une tour. Là.', 1.2);
      } else if (r < 0.9 && aliveCount('mouton') < 2) { bossSummon(e, 'mouton', 1, 'Un mouton, pour le décor.', 6); e.t = BCD(0.9); }
      else { bossRain('rock', Math.round(6 * BK())); bossTxt(e, 'Livraison de tuiles !', 1.1); e.t = BCD(1.1); }
      break;
    }
    case 'down': { // elle descend construire (une ombre au sol prévient)
      const T = e.task, tx = T.kind === 'drag' ? T.x0 : T.x;
      if (go(tx, FY - 2, 520)) { e.st = T.kind; e.t = T.kind === 'press' ? 1.5 : 0; e.lastP = fx; shake = 4; burst(fx, FY, '#d8c7a3', 10, 160, 3); }
      break;
    }
    case 'drag': { // le doigt glisse au sol et laisse un muret derrière lui
      const T = e.task; e.x += T.dir * 250 * BK() * dt; e.dir = T.dir;
      if (Math.abs(cx(e) - e.lastP) >= 34) { e.lastP = cx(e); e.pillars.push({ x: cx(e) - T.dir * 10, t: 0.3, h: ph >= 2 ? 80 : 64 }); }
      if ((T.dir > 0 && cx(e) >= T.x1) || (T.dir < 0 && cx(e) <= T.x1) || e.x <= 32 || e.x >= W - 32 - e.w) { e.st = 'rise'; bossTxt(e, pick(['Parfait.', 'Pépouze.', 'Ça, c\'est du muret.']), 0.9); }
      break;
    }
    case 'press': // elle appuie… et une tour sort
      if (e.t <= 0) { const tw = spawnEnemy(room, 'tourGuet', cx(e) - EDEF.tourGuet.w / 2, FY - EDEF.tourGuet.h); if (tw) burst(cx(tw), cy(tw), '#f3d9a4', 14, 200, 3); e.st = 'rise'; }
      break;
    case 'aim': // l'ombre suit Naru, puis la main fond sur lui
      go(clamp(cx(P), 60, W - 60), MAIN_HI + e.h, 420); e.markX = cx(e);
      if (e.t <= 0) { e.st = 'slam'; e.t = 0; bossTxt(e, 'CLIC !', 0.6); }
      break;
    case 'slam':
      e.y += 900 * dt;
      if (overlap(P, e) && !(P.inv > 0) && !(P.dashT > 0)) { damagePlayer(1, cx(e)); e.st = 'carry'; e.t = ph >= 3 ? 1.1 : 0.8; e.dropX = cx(P) < W / 2 ? W - 150 : 150; bossTxt(e, 'Attrapé. On te met là-bas.', 1.1); chat('elle l\'a pris comme un mouton KEKW'); }
      else if (e.y + e.h >= FY - 2) { e.y = FY - 2 - e.h; e.st = 'stuck'; e.t = BCD(1.9) * BK(); e.vulnK = 1.5; shake = 10; burst(cx(e), FY, '#d8c7a3', 18, 240, 4); floatText(cx(e), e.y - 20, 'RATÉ : COINCÉE, TAPE !', '#7bed9f', 15); bossTxt(e, 'Aïe. Le doigt est coincé.', 1.2); chat(pick(['elle est coincée !', 'TAPE LA MAIN', 'clic raté'])); }
      break;
    case 'carry': // elle emporte Naru en l'air et le pose ailleurs
      go(e.dropX, MAIN_HI + 30 + e.h, 380); P.x = clamp(cx(e) - P.w / 2, 32, W - 32 - P.w); P.y = e.y + e.h - P.h * 0.4; P.vx = P.vy = 0; P.inv = Math.max(P.inv, 0.15);
      if (e.t <= 0) { e.st = 'rise'; P.vy = 120; P.inv = Math.max(P.inv, 0.5); bossTxt(e, 'Voilà. Bien mieux là.', 1); }
      break;
    case 'stuck': if (e.t <= 0) { e.st = 'rise'; e.vulnK = null; } break;
    case 'rise': if (go(clamp(cx(e), 80, W - 80), MAIN_HI + e.h, 300)) { e.st = 'hover'; e.t = BCD(ph >= 2 ? 0.8 : 1); } break;
  }
  e.vx = 0; e.vy = 0;
}
function moutonWall(e) { // phase 3 (Tiny Glade) : un rempart de pierre entre lui et Naru, percé de deux fenêtres ; il le reconstruit ailleurs toutes les 9 s
  const tx = clamp(Math.round((cx(P) + cx(e)) / 2 / TILE - 0.5), 6, COLS - 7), wx = (tx + 0.5) * TILE;
  if (Math.abs(cx(P) - wx) < 45 || Math.abs(cx(e) - wx) < 50 || Math.sign(cx(P) - wx) === Math.sign(cx(e) - wx)) { if (room.wall) room.wall.t = 0.3; return false; }
  moutonUnwall();
  room.wall = { tx, old: [], hp: {}, max: playerDmg() * 4, t: BCD(9) }; // chaque pierre tient ~4 tirs de l'arme du moment
  for (let ty = 9; ty <= ROWS - 2; ty++) { if (ty === 10 || ty === 13) continue; room.wall.old.push([ty, room.grid[ty][tx]]); room.grid[ty][tx] = 5; room.wall.hp[ty] = room.wall.max; } // fenêtres aux rangées 10 et 13 (à hauteur de tir depuis les plateformes)
  for (let ty = 9; ty <= ROWS - 2; ty++) burst(wx, ty * TILE + 15, '#d8c7a3', 3, 120, 3);
  shake = 6; return true;
}
function hitWall(tx, ty, dmg) { // le rempart est destructible, pierre par pierre (renvoie true si la case en fait partie)
  const w = room.wall; if (!w || tx !== w.tx || room.grid[ty]?.[tx] !== 5 || w.hp[ty] == null) return false;
  w.hp[ty] -= dmg; burst((tx + 0.5) * TILE, (ty + 0.5) * TILE, '#d8c7a3', 3, 110, 3);
  if (w.hp[ty] <= 0) { const o = w.old.find(q => q[0] === ty); room.grid[ty][tx] = o ? o[1] : 0; delete w.hp[ty]; burst((tx + 0.5) * TILE, (ty + 0.5) * TILE, '#a8916a', 12, 220, 4); shake = Math.max(shake, 3); }
  return true;
}
function moutonUnwall() { const w = room.wall; if (!w) return; for (const [ty, t] of w.old) if (room.grid[ty][w.tx] === 5) room.grid[ty][w.tx] = t; for (let ty = 9; ty <= ROWS - 2; ty++) burst((w.tx + 0.5) * TILE, ty * TILE + 15, '#a8916a', 2, 100, 3); room.wall = null; }
function drawMoutonFx(e) {
  if (room.wall) { const x = room.wall.tx * TILE; ctx.fillStyle = '#f3d9a4'; ctx.font = 'bold 10px "Trebuchet MS"'; ctx.textAlign = 'center'; for (const ty of [10, 13]) { ctx.strokeStyle = 'rgba(255,234,167,.8)'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, ty * TILE + 2, TILE - 4, TILE - 4); } ctx.fillText('FENÊTRES', x + TILE / 2, 9 * TILE - 8); }
  for (const p of e.pillars || []) { // murets de pierre à chapeau d'herbe
    if (!p.up) { ctx.fillStyle = `rgba(243,217,164,${0.35 + 0.35 * Math.sin(time * 16)})`; ctx.fillRect(p.x - 16, FY - 5, 32, 5); continue; }
    const k = Math.min(1, -p.t * 8), h = p.h * k, a = p.t < -2.5 ? (p.t + 3) * 2 : 1;
    ctx.globalAlpha = Math.max(0, a); ctx.fillStyle = '#c8b28a'; ctx.fillRect(p.x - 16, FY - h, 32, h);
    ctx.fillStyle = '#a8916a'; for (let y = FY - h + 10; y < FY; y += 18) ctx.fillRect(p.x - 16, y, 32, 2);
    ctx.fillStyle = '#7bc96f'; ctx.fillRect(p.x - 18, FY - h - 4, 36, 6); ctx.globalAlpha = 1;
  }
  const T = e.task;
  if (e.st === 'down' && T) { // le plan : pointillés au sol
    ctx.strokeStyle = 'rgba(243,217,164,.8)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]);
    if (T.kind === 'drag') { ctx.beginPath(); ctx.moveTo(T.x0, FY - 3); ctx.lineTo(T.x1, FY - 3); ctx.stroke(); }
    else ctx.strokeRect(T.x - 16, FY - 46, 32, 46);
    ctx.setLineDash([]);
  }
  if (e.st !== 'carry') { const sh = clamp(1 - (FY - (e.y + e.h)) / 400, 0.25, 1); ctx.fillStyle = e.st === 'aim' ? `rgba(255,71,87,${0.25 + 0.25 * Math.sin(time * 18)})` : `rgba(0,0,0,${0.22 * sh})`; ctx.beginPath(); ctx.ellipse(cx(e), FY - 2, 30 * sh + 6, 6, 0, 0, 7); ctx.fill(); }
  if (e.st === 'stuck') { ctx.fillStyle = '#7bed9f'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('COINCÉE ' + Math.max(0, e.t).toFixed(1), cx(e), e.y - 8); }
}
function drawMainBatisseur(e) { // une main-curseur géante (gant blanc), reliée par sa manche au haut de l'écran
  const x = cx(e), tip = e.y + e.h, top = e.y, grab = e.st === 'carry' || e.st === 'slam', press = e.st === 'press' || e.st === 'stuck';
  const wob = press ? Math.sin(time * 30) * 1.5 : 0;
  ctx.save(); ctx.translate(x + wob, 0);
  ctx.fillStyle = '#f3d9a4'; ctx.fillRect(-14, 0, 28, top + 12); ctx.fillStyle = '#e2c48c'; ctx.fillRect(-14, top + 4, 28, 8); // manche
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; ctx.fillStyle = '#fbfbf8';
  ctx.beginPath(); ctx.roundRect(-22, top + 12, 44, 32, 12); ctx.fill(); ctx.stroke(); // paume
  if (grab) { // poing fermé
    ctx.beginPath(); ctx.roundRect(-20, top + 38, 40, 20, 9); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.25)'; for (const fx2 of [-10, 0, 10]) { ctx.beginPath(); ctx.moveTo(fx2, top + 40); ctx.lineTo(fx2, top + 56); ctx.stroke(); }
  } else {
    for (const [fx2, l] of [[-15, 12], [-5, 14], [5, 12]]) { ctx.beginPath(); ctx.roundRect(fx2 - 4, top + 36, 9, l, 4); ctx.fill(); ctx.stroke(); } // doigts repliés
    ctx.beginPath(); ctx.roundRect(10, top + 36, 10, e.h - 36, 5); ctx.fill(); ctx.stroke(); // l'index pointé vers le sol
    ctx.beginPath(); ctx.ellipse(-22, top + 26, 6, 11, -0.4, 0, 7); ctx.fill(); ctx.stroke(); // pouce
  }
  ctx.strokeStyle = 'rgba(0,0,0,.2)'; ctx.lineWidth = 1.5; for (const lx of [-8, 0, 8]) { ctx.beginPath(); ctx.moveTo(lx, top + 16); ctx.lineTo(lx, top + 26); ctx.stroke(); } // coutures du gant
  ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('📐', -34, top + 18);
  ctx.restore();
  if (e.immune) { ctx.strokeStyle = 'rgba(243,217,164,.5)'; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(cx(e), cy(e), 42, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
}

// === AMONG US : L'IMPOSTEUR ===
// Phase 1 : il passe par les conduits et frappe au couteau. Phase 2 : il se cache parmi des membres d'équipage
// identiques (taper un innocent le soigne un peu). Phase 3 : sabotage des lumières.
function bossImposteur(e, dt, F) {
  const ph = bossPhase(e, ['Conduits', 'Parmi nous', 'Sabotage : lumières']);
  if (e.st === 'idle' || !e.st) { e.st = 'walk'; e.t = 1; }
  if (e.phaseNew && ph >= 2) e.disguiseT = 0;
  if (ph >= 3 && (e.saboT = (e.saboT ?? 0) - dt) <= 0) { e.saboT = BCD(9); room.blackout = 4.5; room.blackoutTxt = '💡✖  SABOTAGE : LUMIÈRES'; chat(pick(['les lumières !!', 'je vois rien', 'SUS'])); }
  switch (e.st) {
    case 'walk':
      keepRange(e, 120, 120, 220); moveBody(e, dt, F.grav);
      if (e.t <= 0) {
        const r = Math.random();
        if (ph >= 2 && (e.disguiseT -= 1) <= 0 && r < 0.5) { // il se fond dans l'équipage
          e.disguiseT = 3; e.noHat = true; const n = Math.round((ph >= 3 ? 4 : 3) * BK());
          for (let i = 0; i < n; i++) { const d2 = spawnEnemy(room, 'leurreSus', clamp(rand(80, W - 120), 40, W - 80), FY - EDEF.leurreSus.h); if (d2) d2.dir = Math.random() < 0.5 ? -1 : 1; }
          e.x = clamp(rand(80, W - 120), 40, W - 80); burst(cx(e), cy(e), '#e74c3c', 10, 160, 3);
          e.st = 'hide'; e.t = BCD(5); e.say = ''; chat(pick(['lequel ??', 'c\'est le rouge', 'non c\'est l\'autre rouge']));
        } else if (r < 0.55) { e.st = 'vent'; e.t = 0.5; e.keepGhost = true; e.intangible = true; burst(cx(e), FY, '#9aa5b1', 10, 140, 3); e.say = '*vent*'; e.sayLife = 0.8; }
        else if (r < 0.8) { bossDash(e, 'KILL (cooldown fini)'); e.st = 'tele'; }
        else { bossFan(e, 'dart', Math.round(4 * BK()), 360); e.say = 'Sabotage !'; e.sayLife = 1; e.t = BCD(1.5); }
      }
      break;
    case 'vent': // il ressort d'un conduit près de Naru
      if (e.t <= 0) { e.x = clamp(cx(P) + pick([-130, 130]) - e.w / 2, 40, W - 40 - e.w); e.y = FY - e.h; e.intangible = false; e.keepGhost = false; e.st = 'tele'; e.t = 0.5; e.dir = Math.sign(cx(P) - cx(e)) || 1; e.say = 'Coucou.'; e.sayLife = 0.8; burst(cx(e), FY, '#9aa5b1', 10, 140, 3); }
      break;
    case 'tele': e.vx = 0; moveBody(e, dt, F.grav); if (e.t <= 0) { e.st = 'dash'; e.t = 0.7; } break;
    case 'dash': e.vx = e.dir * 520; moveBody(e, dt, F.grav); if (e.t <= 0 || e.hitWall) { e.st = 'walk'; e.t = BCD(1.2); } break;
    case 'hide': // il marche comme les leurres ; il se trahit en frappant, ou quand le temps est écoulé
      e.vx = e.dir * 35; moveBody(e, dt, F.grav); if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1;
      if (e.t <= 0 || e.lastHurt > time - 0.05) {
        e.noHat = false; e.say = 'SUS ? Moi ?'; e.sayLife = 1.2; floatText(cx(e), e.y - 30, 'ඞ IMPOSTEUR', '#e74c3c', 15);
        for (const q of room.enemies) if (q.type === 'leurreSus' && !q.dead) { q.dead = true; q.hp = 0; burst(cx(q), cy(q), '#e74c3c', 8, 120, 3); }
        e.st = 'tele'; e.t = 0.4; e.dir = Math.sign(cx(P) - cx(e)) || 1;
      }
      break;
  }
}
function leurreHit(q) { // taper un innocent : l'imposteur récupère un peu de vie
  const b = room.enemies.find(x => x.type === 'imposteur' && !x.dead);
  floatText(cx(q), q.y - 20, 'C\'était un innocent…', '#9aa5b1', 12);
  if (b) b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.03);
}

// === PALMONDE : LE DRH DES PALS ===
// Pal-sphères qui CAPTURENT Naru (figé 1 s), chaîne de production (le tapis roulant te déporte,
// détruis les ouvriers pour l'arrêter), puis la vague de licenciements : il te lance ses Pals.
function bossDrh(e, dt, F) {
  const ph = bossPhase(e, ['Entretien d\'embauche', 'Chaîne de production', 'Plan social']);
  if (!e.init) { e.init = true; e.t = 1; e.beltDir = 1; }
  if (e.phaseNew && ph === 2) { // il lance la production
    const n = Math.round(2 * BK()); for (let i = 0; i < n; i++) spawnEnemy(room, 'ouvrier', [120, W - 150, W / 2][i % 3], FY - EDEF.ouvrier.h);
    e.say = 'Au travail ! La chaîne tourne.'; e.sayLife = 1.8;
  }
  if (e.phaseNew && ph === 3) drhMount(e);
  const workers = room.enemies.filter(q => q.type === 'ouvrier' && !q.dead).length;
  e.belt = ph >= 2 && workers > 0;
  if (e.belt) { e.beltT = (e.beltT || 0) + dt; if (e.beltT > 5) { e.beltT = 0; e.beltDir *= -1; } if (P.onGround && P.y + P.h >= FY - 2) P.x = clamp(P.x + e.beltDir * 110 * dt, 32, W - 32 - P.w); }
  if (e.stun > 0) { e.stun -= dt; e.vx = 0; moveBody(e, dt, F.grav); if (e.stun <= 0) { e.vulnK = null; bossTxt(e, 'Je vais chercher un autre Pal.', 1.2); } return; }
  if (ph >= 3 && !e.mount && (e.remount = (e.remount ?? 0) - dt) <= 0) drhMount(e);
  if (e.mount) { drhFly(e, dt); return; }
  keepRange(e, 85, 160, 260); moveBody(e, dt, F.grav);
  if (e.t > 0) return;
  const r = Math.random();
  if (r < 0.35) { // Pal-sphère de capture
    const a = Math.atan2(cy(P) - cy(e), cx(P) - cx(e)), n = ph >= 3 ? 2 : 1;
    for (let i = 0; i < n; i++) { const a2 = a + (i - (n - 1) / 2) * 0.25; ebullets.push({ x: cx(e), y: cy(e), vx: Math.cos(a2) * 380, vy: Math.sin(a2) * 380 - 120, r: 9, kind: 'sphere', life: 3, g: 500, capture: 1 }); }
    e.say = 'Contrat signé !'; e.sayLife = 1; e.t = BCD(1.6);
  } else if (r < 0.6) { bossRain('ticket', Math.round(7 * BK())); e.say = 'Fiches de paie !'; e.sayLife = 1.2; e.t = BCD(1.8); }
  else if (r < 0.8 && ph >= 3) { // licenciements : il lance ses Pals
    const n = Math.round(3 * BK()); for (let i = 0; i < n; i++) { const pal = spawnEnemy(room, pick(['lamballe', 'chikipi', 'pengu']), clamp(cx(e), 60, W - 90), e.y); if (pal) { pal.vy = -500; pal.vx = (cx(P) - cx(e)) * rand(0.8, 1.4); } }
    e.say = 'Vous êtes TOUS licenciés !'; e.sayLife = 1.4; e.t = BCD(2.4);
  } else { bossWave(e, 'CONTRAT', '#74b9ff', 1.5, '📄', 'Signé : CDD de 3 s, tu ralentis'); e.say = 'Signez ici.'; e.sayLife = 1; e.t = BCD(1.7); }
}
function drhMount(e) { // phase 3 : il monte sur Jetragros, le Pal légendaire ; sa monture encaisse tout tant qu'elle tient
  e.mount = { hp: e.maxHp * 0.1, max: e.maxHp * 0.1 }; e.vy = 0; e.t = 1.2;
  bossTxt(e, pick(['Promotion : je prends Jetragros.', 'Plan social. Vu d\'en haut.']), 1.8);
  floatText(cx(e), e.y - 50, 'Abats sa monture !', '#74b9ff', 14); burst(cx(e), cy(e) + 20, '#74b9ff', 20, 260, 4);
  chat(pick(['il monte sur un DRAGON ??', 'Palworld moment', 'abats la monture !']), 'Klorokin');
}
function drhFly(e, dt) {
  const px = cx(P), ex = cx(e), ty = 125 + Math.sin(time * 1.7) * 18;
  e.vx += (clamp(px + Math.sin(time * 0.55) * 260 - ex, -1, 1) * 240 - e.vx) * 2 * dt; e.vy = (ty - e.y) * 2.5;
  e.x = clamp(e.x + e.vx * dt, 40, W - 40 - e.w); e.y += e.vy * dt; e.dir = Math.sign(px - ex) || 1;
  if (e.t > 0) return;
  const r = Math.random();
  if (r < 0.45) { // souffle : une ligne de braises qui tombe sous sa trajectoire
    const n = Math.round(7 * BK()); for (let k = 0; k < n; k++) ebullets.push({ x: clamp(ex + e.dir * k * 34, 40, W - 40), y: e.y + e.h + 20, vx: 0, vy: 120, r: 7, kind: 'ember', life: 3, g: 600, rot: 0, wait: k * 0.09 });
    bossTxt(e, 'Jetragros : souffle !', 1); e.t = BCD(1.7);
  } else if (r < 0.75) { const a = Math.atan2(cy(P) - cy(e), px - ex); ebullets.push({ x: ex, y: cy(e), vx: Math.cos(a) * 360, vy: Math.sin(a) * 360, r: 9, kind: 'sphere', life: 3, g: 300, capture: 1 }); bossTxt(e, 'Contrat aérien !', 1); e.t = BCD(1.4); }
  else { bossRain('ticket', Math.round(7 * BK())); bossTxt(e, 'Primes de licenciement !', 1.2); e.t = BCD(1.8); }
}
function drhHit(e, dmg) { // la monture prend les coups ; à terre, le DRH est sonné
  e.mount.hp -= dmg; e.flash = 0.06;
  if (e.mount.hp > 0) return;
  e.mount = null; e.remount = BCD(9); e.stun = 3; e.vulnK = 1.5; e.vy = 150; shake = 10;
  burst(cx(e), cy(e) + 20, '#74b9ff', 26, 320, 5); floatText(cx(e), e.y - 30, 'À TERRE : TAPE !', '#7bed9f', 15);
  bossTxt(e, 'Jetragros… licencié pour faute grave.', 1.6); chat(pick(['la monture est KO', 'TAPE LE DRH', 'il est à pied KEKW']));
}
function drawJetragros(e) { // le Pal-dragon sous le DRH
  const x = cx(e), y = e.y + e.h + 4, d = e.dir || 1, fl = Math.sin(time * 9) * 12;
  ctx.save(); ctx.translate(x, y); ctx.scale(d, 1);
  ctx.fillStyle = '#dfe6e9'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(-6, -2); ctx.lineTo(-30, -22 * s - fl * s * 0.3 - 4); ctx.lineTo(14, -4); ctx.closePath(); ctx.fill(); } // ailes
  ctx.fillStyle = '#f5f6fa'; ctx.beginPath(); ctx.ellipse(0, 0, 34, 12, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a69bd'; ctx.fillRect(-24, -3, 40, 4);
  ctx.fillStyle = '#f5f6fa'; ctx.beginPath(); ctx.ellipse(36, -6, 11, 7, -0.2, 0, 7); ctx.fill(); ctx.fillStyle = '#ffd93d'; ctx.fillRect(40, -9, 3, 3); // tête
  ctx.fillStyle = `rgba(116,185,255,${0.6 + 0.3 * Math.sin(time * 30)})`; ctx.beginPath(); ctx.moveTo(-32, -5); ctx.lineTo(-52 - Math.random() * 10, 0); ctx.lineTo(-32, 5); ctx.fill(); // réacteur
  ctx.restore();
  const m = e.mount; ctx.fillStyle = '#000'; ctx.fillRect(x - 31, y + 18, 62, 6); ctx.fillStyle = '#74b9ff'; ctx.fillRect(x - 30, y + 19, 60 * Math.max(0, m.hp) / m.max, 4);
}
function drawDrhBody(e) { // le DRH : costume gris, cravate rouge, lunettes, porte-bloc « CDD » et Pal-sphère à la main
  const x = cx(e), y = e.y + e.h, d = e.dir || 1, walk = Math.abs(e.vx) > 10 && e.onGround ? Math.sin(time * 11) * 0.45 : 0, toss = Math.abs(Math.sin(time * 4)) * 6;
  ctx.save(); ctx.translate(x, y); ctx.scale(d, 1);
  for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * 6, -22); ctx.rotate(walk * s); ctx.fillStyle = '#2f3640'; ctx.fillRect(-4.5, 0, 9, 20); ctx.fillStyle = '#111'; ctx.beginPath(); ctx.roundRect(-5, 17, 13, 5, 2); ctx.fill(); ctx.restore(); }
  ctx.fillStyle = '#57606f'; ctx.beginPath(); ctx.roundRect(-14, -46, 28, 27, 5); ctx.fill(); // veste
  ctx.fillStyle = '#f5f6fa'; ctx.beginPath(); ctx.moveTo(-6, -46); ctx.lineTo(6, -46); ctx.lineTo(0, -32); ctx.fill(); // chemise
  ctx.fillStyle = '#d63031'; ctx.beginPath(); ctx.moveTo(-2, -45); ctx.lineTo(2, -45); ctx.lineTo(3, -30); ctx.lineTo(0, -27); ctx.lineTo(-3, -30); ctx.fill(); // cravate
  ctx.strokeStyle = '#3d4450'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-6, -46); ctx.lineTo(-3, -36); ctx.moveTo(6, -46); ctx.lineTo(3, -36); ctx.stroke(); // revers
  ctx.fillStyle = '#74b9ff'; ctx.fillRect(-12, -36, 8, 10); ctx.fillStyle = '#fff'; ctx.font = 'bold 5px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DRH', -8, -29); // badge
  ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.roundRect(-8, -60, 16, 15, 6); ctx.fill(); // tête
  ctx.fillStyle = '#95a5a6'; ctx.beginPath(); ctx.moveTo(-9, -55); ctx.quadraticCurveTo(-6, -64, 8, -61); ctx.lineTo(9, -57); ctx.quadraticCurveTo(0, -60, -9, -55); ctx.fill(); // la mèche rabattue
  ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 1.3; ctx.strokeRect(-1, -55, 5, 4); ctx.strokeRect(5, -55, 4, 4); ctx.beginPath(); ctx.moveTo(4, -53); ctx.lineTo(5, -53); ctx.stroke(); // lunettes
  ctx.beginPath(); ctx.moveTo(1, -48); ctx.quadraticCurveTo(5, -46, 8, -49); ctx.stroke(); // sourire satisfait
  ctx.save(); ctx.translate(-12, -40); ctx.rotate(0.3 - walk * 0.3); ctx.fillStyle = '#57606f'; ctx.fillRect(-3, 0, 6, 14); // bras arrière et porte-bloc
  ctx.fillStyle = '#a0522d'; ctx.fillRect(-9, 10, 13, 16); ctx.fillStyle = '#fff'; ctx.fillRect(-7, 13, 9, 11); ctx.fillStyle = '#2d3436'; ctx.font = 'bold 4px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('CDD', -2.5, 18); ctx.fillRect(-6, 20, 7, 1); ctx.restore();
  ctx.save(); ctx.translate(12, -40); ctx.rotate(-0.6 + walk * 0.3); ctx.fillStyle = '#57606f'; ctx.fillRect(-3, 0, 6, 13); ctx.fillStyle = '#f1c27d'; ctx.beginPath(); ctx.arc(0, 14, 3, 0, 7); ctx.fill(); ctx.restore(); // bras avant
  const bx = 18, by = -40 - toss; ctx.fillStyle = '#ff7675'; ctx.beginPath(); ctx.arc(bx, by, 6, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, 6, 0, Math.PI); ctx.fill(); // Pal-sphère qu'il fait sauter
  ctx.strokeStyle = '#2d3436'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(bx - 6, by); ctx.lineTo(bx + 6, by); ctx.stroke(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(bx, by, 1.8, 0, 7); ctx.fill(); ctx.stroke();
  if (e.stun > 0) { ctx.font = '11px sans-serif'; for (let i = 0; i < 3; i++) { const a = time * 5 + i * 2.1; ctx.fillText('⭐', Math.cos(a) * 12, -66 + Math.sin(a) * 4); } }
  ctx.restore();
}
function drawDrhFx(e) {
  if (e.mount) drawJetragros(e);
  if (!e.belt) return;
  ctx.fillStyle = 'rgba(40,40,40,.55)'; ctx.fillRect(32, FY - 6, W - 64, 6);
  ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
  for (let x = 60 + ((time * 110 * e.beltDir) % 60 + 60) % 60; x < W - 40; x += 60) ctx.fillText(e.beltDir > 0 ? '›' : '‹', x, FY - 9);
}

// === CYBERPUNK : ADAM SMASHEUR (clé « tposeGeant », refait le 10/12/2026) ===
// Un cyborg en chrome, presque tout en machine. Salves de missiles sur des cibles au sol (bouge !), canon-bras après
// une visée laser, charge d'épaule. Phase 2 : le Sandevistan, il se téléporte à côté de toi en laissant des images
// rémanentes et frappe. Chaque attaque fait monter sa CHALEUR : à 100, il surchauffe, s'arrête 2,6 s et prend ×2.
// Phase 3, mode Smasheur : il enchaîne plus vite… et surchauffe plus souvent.
function bossTpose(e, dt, F) {
  const ph = bossPhase(e, ['Le chrome', 'Sandevistan', 'Mode Smasheur']), px = cx(P), ex = cx(e), k = ph >= 3 ? 0.75 : 1, hk = ph >= 3 ? 1.25 : 1;
  if (!e.init) { e.init = true; e.heat = 0; e.strikes = []; e.ghosts = []; e.st = 'walk'; e.t = 1.2; }
  if (e.phaseNew && ph === 2) { bossTxt(e, 'Sandevistan. Tu ne me verras pas venir.', 1.8); chat('le Sandevistan !!', 'Dubeys'); }
  if (e.phaseNew && ph === 3) { bossTxt(e, 'Assez joué. MODE SMASHEUR.', 1.8); }
  const heat = n => { e.heat += n * hk; };
  for (const m of e.strikes) { m.t -= dt; if (m.t <= 0 && !m.done) { m.done = true; shake = 5; burst(m.x, m.y - 10, '#ff9f43', 16, 240, 4); if (dist(px, P.y + P.h - 10, m.x, m.y - 10) < 52) damagePlayer(2, m.x); } }
  e.strikes = e.strikes.filter(m => m.t > -0.35);
  for (const g of e.ghosts) g.t -= dt; e.ghosts = e.ghosts.filter(g => g.t > 0);
  if (e.st !== 'over') e.heat = Math.max(0, e.heat - 7 * dt);
  if (e.heat >= 100 && ['walk'].includes(e.st)) { e.st = 'over'; e.t = 2.6; e.vulnK = 2; e.vx = 0; shake = 6; bossTxt(e, pick(['SURCHAUFFE… système en refroidissement.', 'Erreur thermique.', '*fsssssh*']), 1.6); floatText(ex, e.y - 30, 'SURCHAUFFE : DÉGÂTS ×2', '#ff9f43', 15); chat(pick(['il surchauffe !!', 'TAPE MAINTENANT', 'le chrome fond KEKW'])); }
  switch (e.st) {
    case 'over':
      e.vx = 0; moveBody(e, dt, F.grav); e.heat = 100 * Math.max(0, e.t) / 2.6;
      if (Math.random() < dt * 14) particles.push({ x: ex + rand(-20, 20), y: e.y + rand(0, 20), vx: rand(-20, 20), vy: rand(-90, -40), life: 0.8, max: 0.8, col: '#dfe6e9', size: 5 });
      if (e.t <= 0) { e.st = 'walk'; e.t = BCD(0.9); e.vulnK = null; e.heat = 0; bossTxt(e, 'Refroidi. On reprend.', 1); }
      break;
    case 'walk': {
      keepRange(e, 80, 170, 280); moveBody(e, dt, F.grav);
      if (e.t > 0) break;
      const r = Math.random();
      if (r < 0.3) { // salve de missiles : des cibles autour de Naru, là où il se tient
        const n = Math.round((ph >= 3 ? 6 : ph >= 2 ? 5 : 4) * BK());
        for (let i = 0; i < n; i++) e.strikes.push({ x: clamp(px + (i ? rand(-210, 210) : 0), 40, W - 40), y: P.y + P.h, t: 1.05 + i * 0.16 });
        for (let i = 0; i < n; i++) particles.push({ x: ex + 18, y: e.y + 6, vx: rand(-60, 60), vy: rand(-420, -320), life: 0.6, max: 0.6, col: '#ff9f43', size: 4 });
        heat(28); bossTxt(e, pick(['Salve de missiles.', 'Cible verrouillée.', 'Pluie de chrome.']), 1); e.t = BCD(2) * k;
      } else if (r < 0.6) { e.st = 'canon'; e.t = 0.9; e.aimPt = { x: px, y: cy(P) }; heat(25); bossTxt(e, pick(['Canon-bras.', 'Tu es dans ma ligne de mire.']), 0.9); }
      else if (r < 0.78 || ph < 2) { e.st = 'tele'; e.t = 0.5; e.dir = Math.sign(px - ex) || 1; heat(20); bossTxt(e, 'Charge d\'épaule.', 0.9); }
      else { e.st = 'sande'; e.blinks = ph >= 3 ? 4 : 3; e.t = 0.15; e.side = Math.random() < 0.5 ? -1 : 1; heat(40); bossTxt(e, 'SANDEVISTAN.', 1); }
      break;
    }
    case 'canon': // visée laser (figée 0,25 s avant), puis trois obus
      e.vx = 0; moveBody(e, dt, F.grav); if (e.t > 0.25) e.aimPt = { x: cx(P), y: cy(P) }; e.dir = Math.sign(e.aimPt.x - ex) || 1;
      if (e.t <= 0) { e.st = 'fire'; e.shots = 3; e.t = 0; }
      break;
    case 'fire':
      e.vx = 0; moveBody(e, dt, F.grav);
      if (e.t <= 0) { enemyShoot(ex + e.dir * 30, e.y + 30, e.aimPt.x, e.aimPt.y, 520, 'orb', { r: 11, life: 2.5 }); e.t = 0.13; shake = 3; if (--e.shots <= 0) { e.st = 'walk'; e.t = BCD(1.4) * k; } }
      break;
    case 'tele': e.vx = 0; moveBody(e, dt, F.grav); if (e.t <= 0) { e.st = 'charge'; e.t = 1; } break;
    case 'charge':
      e.vx = e.dir * 540; moveBody(e, dt, F.grav);
      if (e.t <= 0 || e.hitWall) { if (e.hitWall) { shake = 9; groundWaves(e, 280); } e.st = 'walk'; e.t = BCD(1.1) * k; e.vx = 0; }
      break;
    case 'sande': // blink : image rémanente, réapparition à côté de Naru, puis la frappe
      e.vx = 0;
      if (e.t <= 0) {
        if (e.blinkHit === false) { // la frappe de la réapparition précédente
          e.blinkHit = true; const hx = ex + e.dir * 34; burst(hx, cy(e), '#a3ff6b', 10, 200, 3);
          if (dist(px, cy(P), hx, cy(e)) < 62) damagePlayer(2, ex);
          if (--e.blinks <= 0) { e.st = 'walk'; e.t = BCD(1.3) * k; e.blinkHit = null; break; }
          e.t = 0.12; break;
        }
        e.ghosts.push({ x: e.x, y: e.y, dir: e.dir, t: 0.6 });
        const gy = P.onGround ? P.y + P.h : FY; e.x = clamp(px + e.side * 74 - e.w / 2, 32, W - 32 - e.w); e.y = Math.min(gy, FY) - e.h; e.vy = 0; e.side *= -1;
        e.dir = Math.sign(px - cx(e)) || 1; e.blinkHit = false; e.t = BCD(0.34); burst(cx(e), cy(e), '#a3ff6b', 8, 140, 3);
      }
      break;
  }
}
function drawTposeFx(e) { // cibles de missiles, laser du canon, images du Sandevistan, jauge de chaleur
  for (const m of e.strikes || []) {
    if (m.done) { ctx.fillStyle = `rgba(255,159,67,${Math.max(0, 0.6 + m.t * 1.7)})`; ctx.beginPath(); ctx.arc(m.x, m.y - 10, 52, 0, 7); ctx.fill(); continue; }
    const a = 0.45 + 0.45 * Math.sin(time * (m.t < 0.4 ? 30 : 12)); ctx.strokeStyle = `rgba(255,42,109,${a})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(m.x, m.y - 4, 26, 0, 7); ctx.moveTo(m.x - 34, m.y - 4); ctx.lineTo(m.x + 34, m.y - 4); ctx.moveTo(m.x, m.y - 34); ctx.lineTo(m.x, m.y + 6); ctx.stroke();
  }
  if (e.st === 'canon' && e.aimPt) { const lock = e.t <= 0.25; ctx.strokeStyle = lock ? 'rgba(255,42,109,.95)' : 'rgba(255,42,109,.45)'; ctx.lineWidth = lock ? 3 : 1.5; ctx.beginPath(); ctx.moveTo(cx(e) + e.dir * 30, e.y + 30); ctx.lineTo(e.aimPt.x, e.aimPt.y); ctx.stroke(); }
  if (e.st === 'sande') { ctx.fillStyle = 'rgba(163,255,107,.06)'; ctx.fillRect(0, 0, W, H); }
  for (const g of e.ghosts || []) { const sx = e.x, sy = e.y, sd = e.dir; e.x = g.x; e.y = g.y; e.dir = g.dir; ctx.save(); ctx.globalAlpha = g.t * 0.55; ctx.filter = 'hue-rotate(90deg) saturate(3)'; drawSmasheur(e, true); ctx.restore(); e.x = sx; e.y = sy; e.dir = sd; }
  if (e.heat !== undefined) { const x = cx(e), y = e.y - 14; ctx.fillStyle = '#000'; ctx.fillRect(x - 31, y, 62, 6); ctx.fillStyle = e.st === 'over' ? '#ff9f43' : `hsl(${40 - e.heat * 0.4},100%,55%)`; ctx.fillRect(x - 30, y + 1, 60 * Math.min(1, e.heat / 100), 4); ctx.fillStyle = '#dfe6e9'; ctx.font = 'bold 9px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(e.st === 'over' ? 'SURCHAUFFE' : 'CHALEUR', x, y - 2); }
}
function drawSmasheur(e, ghost) { // le cyborg : jambes lourdes, torse de chrome, nacelle de missiles, canon-bras
  const x = cx(e), y = e.y + e.h, d = e.dir || 1, walk = Math.abs(e.vx) > 10 && e.onGround ? Math.sin(time * 10) * 0.35 : 0, hot = e.st === 'over';
  ctx.save(); ctx.translate(x, y); ctx.scale(d, 1);
  if (hot && !ghost) { ctx.fillStyle = 'rgba(255,159,67,.25)'; ctx.beginPath(); ctx.ellipse(0, -44, 42, 50, 0, 0, 7); ctx.fill(); }
  for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * 10, -34); ctx.rotate(walk * s); ctx.fillStyle = '#4b4f58'; ctx.fillRect(-7, 0, 14, 30); ctx.fillStyle = '#b8c2cc'; ctx.fillRect(-8, 12, 16, 6); ctx.fillStyle = '#2d3436'; ctx.fillRect(-9, 28, 20, 6); ctx.restore(); }
  const g = ctx.createLinearGradient(0, -80, 0, -32); g.addColorStop(0, hot ? '#ffcf9f' : '#eef2f5'); g.addColorStop(1, hot ? '#e17055' : '#7f8fa6');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-24, -78); ctx.lineTo(24, -78); ctx.lineTo(16, -34); ctx.lineTo(-16, -34); ctx.closePath(); ctx.fill(); // torse
  ctx.strokeStyle = 'rgba(0,0,0,.3)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#ff2a6d'; ctx.fillRect(-20, -66, 40, 4); ctx.fillStyle = '#fcee0a'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚠', 0, -46);
  ctx.fillStyle = '#4b4f58'; ctx.beginPath(); ctx.roundRect(-30, -86, 20, 18, 3); ctx.fill(); ctx.fillStyle = '#111'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { ctx.beginPath(); ctx.arc(-25 + i * 5, -81 + j * 7, 1.8, 0, 7); ctx.fill(); } // nacelle de missiles (épaule arrière)
  ctx.fillStyle = '#b8c2cc'; ctx.beginPath(); ctx.arc(-20, -74, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.roundRect(-8, -92, 16, 15, 4); ctx.fill(); // tête : plaque noire et visière rouge
  ctx.fillStyle = '#ff2a6d'; ctx.shadowColor = '#ff2a6d'; ctx.shadowBlur = 8; ctx.fillRect(-2, -87, 9, 3); ctx.shadowBlur = 0;
  ctx.fillStyle = '#b8c2cc'; ctx.beginPath(); ctx.arc(20, -72, 9, 0, 7); ctx.fill(); // épaule avant
  const aim = (e.st === 'canon' || e.st === 'fire') && e.aimPt ? Math.atan2(e.aimPt.y - (e.y + 30), Math.abs(e.aimPt.x - x)) : 0.35 + walk * 0.3;
  ctx.save(); ctx.translate(20, -70); ctx.rotate(aim); ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.roundRect(-4, -7, 36, 14, 5); ctx.fill(); ctx.fillStyle = '#4b4f58'; ctx.fillRect(28, -9, 8, 18);
  ctx.fillStyle = e.st === 'canon' ? '#ff2a6d' : '#7f1d3a'; ctx.beginPath(); ctx.arc(36, 0, 4, 0, 7); ctx.fill(); ctx.restore(); // canon-bras
  ctx.restore();
}

// === STRAY : L'ESSAIM ===
// Un vrai essaim de Zurks : un nuage qui te suit et fond sur toi. Plus il perd de vie, moins il compte de Zurks.
// Phase 2 : il se divise (des Zurks s'en détachent). Phase 3 : B-12 arrive avec sa lampe UV (comme dans le jeu) :
// un cône de lumière au sol, qui change de place ; les Zurks la fuient. Dedans, l'essaim ne fond pas sur toi,
// les Zurks isolés grillent, et si le nuage y entre, il est ébloui (+50 % de dégâts) et ressort en vitesse.
function bossEssaim(e, dt) {
  const ph = bossPhase(e, ['Le nuage', 'La division', 'La lampe UV de B-12']);
  if (!e.swarm) { e.swarm = Array.from({ length: 34 }, () => ({ x: cx(e) + rand(-40, 40), y: cy(e) + rand(-30, 30), vx: 0, vy: 0, o: rand(0, 7) })); e.st = 'hover'; e.t = 1.5; }
  if (e.phaseNew && ph >= 2) { const n = Math.round((ph === 2 ? 3 : 4) * BK()); for (let i = 0; i < n; i++) { const z = spawnEnemy(room, 'zurk', cx(e) + rand(-30, 30), cy(e)); if (z) { z.vx = rand(-300, 300); z.vy = rand(-300, 0); } } e.say = 'ZUUUUURK'; e.sayLife = 1.4; }
  const px = cx(P), py = cy(P);
  if (ph >= 3) { // la lampe UV de B-12 : un cône qui se déplace (annoncé 1 s avant)
    if (!e.uv && e.phaseNew) { bossTxt(e, 'Zurk ?! (B-12 allume sa lampe)', 1.8); chat('B-12 !!! la lampe UV', 'Klorokin'); chat('mets-toi dans la lumière', 'Valentin'); }
    if (!e.uv || (e.uv.t -= dt) <= 0) { const ox = e.uv ? e.uv.x : px; let x, k = 0; do { x = rand(110, W - 110); } while (Math.abs(x - ox) < 220 && ++k < 20); e.uv = { x, r: 95, t: BCD(6.5), warn: 1 }; }
    const u = e.uv; if (u.warn > 0) u.warn -= dt;
    const inUV = (x, y) => u.warn <= 0 && y > FY - 280 && y < FY + 4 && Math.abs(x - u.x) < u.r + (y - (FY - 280)) * 0.12; // cône qui s'évase vers le sol
    e.uvP = inUV(px, py); e.dazzle = Math.max(0, (e.dazzle || 0) - dt);
    if (inUV(cx(e), cy(e))) { if (!(e.dazzle > 0)) { e.say = 'ZURK ! (ébloui)'; e.sayLife = 0.9; floatText(cx(e), e.y - 16, 'ÉBLOUI : +50 %', '#c56cf0', 13); } e.dazzle = 1.2; e.st = 'hover'; e.y -= 220 * dt; e.x += Math.sign(cx(e) - u.x || 1) * 200 * dt; }
    for (const z of room.enemies) if (z.type === 'zurk' && !z.dead && inUV(cx(z), cy(z))) { floatText(cx(z), z.y - 10, 'grillé', '#c56cf0', 11); hurtEnemy(z, 999, 0, false, true); }
  }
  if (e.st === 'hover') { // il tourne autour de Naru, en hauteur
    let tx = px + Math.sin(time * 0.8) * 220; const ty = Math.max(90, py - 170);
    if (e.uv && e.uv.warn <= 0 && Math.abs(tx - e.uv.x) < e.uv.r + 70) tx = e.uv.x + (cx(e) >= e.uv.x ? 1 : -1) * (e.uv.r + 110); // il contourne la lumière
    e.x += clamp(tx - cx(e), -1, 1) * 150 * dt; e.y += clamp(ty - cy(e), -1, 1) * 110 * dt;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.5 && e.uvP) { bossRain('egg', Math.round(5 * BK()), { r: 7 }); e.say = 'Zurk… (pas dans la lumière)'; e.sayLife = 1; e.t = BCD(1.5); } // il ne plonge pas dans l'UV : il pond de loin
      else if (r < 0.5) { e.st = 'aim'; e.t = 0.7; e.say = 'Zurk zurk…'; e.sayLife = 0.8; }
      else if (r < 0.8) { bossRain('egg', Math.round(6 * BK()), { r: 7 }); e.say = 'Ponte !'; e.sayLife = 1; e.t = BCD(1.8); }
      else { bossRing(e, 'spine', Math.round(10 * BK()), 200); e.say = 'Zurk !'; e.sayLife = 1; e.t = BCD(1.6); }
    }
  } else if (e.st === 'aim') { if (e.uvP) { e.st = 'hover'; e.t = BCD(0.8); e.say = 'Zurk ?!'; e.sayLife = 0.6; } else if (e.t <= 0) { const a = Math.atan2(py - cy(e), px - cx(e)); e.vx = Math.cos(a) * 480; e.vy = Math.sin(a) * 480; e.st = 'dive'; e.t = 0.9; } }
  else if (e.st === 'dive') { e.x += e.vx * dt; e.y += e.vy * dt; if (e.t <= 0 || e.y > FY - e.h) { e.st = 'hover'; e.t = BCD(1.3); } }
  e.x = clamp(e.x, 32, W - 32 - e.w); e.y = clamp(e.y, 50, FY - e.h); e.dir = px > cx(e) ? 1 : -1;
  // chaque Zurk suit le centre, avec un peu de désordre ; le nuage rétrécit avec la vie
  const alive = Math.max(8, Math.round(34 * e.hp / e.maxHp)), spread = e.st === 'aim' ? 18 : 34;
  e.swarm.forEach((z, i) => { const tx = cx(e) + Math.cos(time * 3 + z.o) * spread, ty = cy(e) + Math.sin(time * 2.4 + z.o * 1.3) * spread * 0.7;
    z.vx += (tx - z.x) * 9 * dt; z.vy += (ty - z.y) * 9 * dt; z.vx *= 0.9; z.vy *= 0.9; z.x += z.vx * dt * 6; z.y += z.vy * dt * 6; z.hide = i >= alive; });
}
function drawEssaimBody(e) {
  if (e.uv) { const u = e.uv, top = FY - 280, bx = u.x, by = 70 + Math.sin(time * 2) * 6; // B-12 et son cône UV
    ctx.save(); ctx.globalAlpha = u.warn > 0 ? 0.25 + 0.25 * Math.sin(time * 20) : 0.32;
    const g = ctx.createLinearGradient(0, top, 0, FY); g.addColorStop(0, 'rgba(197,108,240,.15)'); g.addColorStop(1, 'rgba(197,108,240,.9)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(bx - 14, by + 10); ctx.lineTo(bx + 14, by + 10); ctx.lineTo(u.x + u.r + 34, FY); ctx.lineTo(u.x - u.r - 34, FY); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#dfe6e9'; ctx.beginPath(); ctx.roundRect(bx - 14, by - 8, 28, 18, 6); ctx.fill(); ctx.fillStyle = '#2d3436'; ctx.fillRect(bx - 9, by - 3, 18, 7);
    ctx.fillStyle = '#c56cf0'; ctx.fillRect(bx - 6, by - 1, 4, 3); ctx.fillRect(bx + 2, by - 1, 4, 3);
    if (u.warn > 0) { ctx.fillStyle = '#c56cf0'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('B-12 : LUMIÈRE UV', bx, by - 14); }
  }
  if (e.dazzle > 0) { ctx.strokeStyle = 'rgba(197,108,240,.7)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx(e), cy(e), 46 + Math.sin(time * 20) * 4, 0, 7); ctx.stroke(); }
  for (const z of e.swarm || []) { if (z.hide) continue; ctx.fillStyle = '#6ab04c'; ctx.beginPath(); ctx.ellipse(z.x, z.y, 6, 4.5, 0, 0, 7); ctx.fill(); ctx.fillStyle = '#ffeaa7'; ctx.fillRect(z.x - 3, z.y - 2, 2, 2); ctx.fillRect(z.x + 1, z.y - 2, 2, 2); }
  if (e.st === 'aim') { ctx.strokeStyle = 'rgba(255,71,87,.6)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(cx(e), cy(e)); ctx.lineTo(cx(P), cy(P)); ctx.stroke(); ctx.setLineDash([]); }
}

// === ARMORED CROQUETTE VI : BALTEUX, LE CONTRÔLE DE COMPÉTENCE (Balteus d'Armored Core VI) ===
// Un robot qui vole et esquive en « quick boost ». Deux mécaniques du jeu d'origine :
// - le BOUCLIER PULSE (barre bleue) : tant qu'il tient, tes coups ne touchent que lui ; brisé, Balteux est déséquilibré ;
// - la JAUGE DE CHOC (barre orange) : chaque coup la remplit, elle redescend si tu arrêtes ; pleine, ÉQUILIBRE ROMPU :
//   il tombe, figé 2,2 s, et prend +60 % de dégâts.
// Phase 1 : missiles et fusil à impulsions. Phase 2 : barrages de missiles. Phase 3 : le bouclier se recharge une fois, et la LAME DE FEU.
function balteuxStagger(e, why) {
  e.stagger = 2.2; e.st = 'stagger'; e.impact = 100; e.vx = 0; e.vy = 0; shake = 10; rumble(250, 0.7);
  burst(cx(e), cy(e), '#ffd93d', 26, 300, 5); floatText(cx(e), e.y - 30, why, '#ffd93d', 16);
  bossTxt(e, pick(['Systèmes… instables.', 'ALERTE : équilibre rompu', 'Ce n\'était pas prévu.']), 1.2);
  chat(pick(['STAGGER', 'TAPE TAPE TAPE', 'il est déséquilibré !!', 'le skill check passe']), pick(USERS));
}
function balteuxHit(e, dmg, quiet) { // renvoie les dégâts à appliquer aux PV (0 si le bouclier encaisse)
  e.impact = Math.min(100, (e.impact || 0) + dmg / e.maxHp * (e.pulse > 0 ? 700 : 1000)); e.hitT = 1.2;
  if (e.pulse > 0) {
    e.pulse -= dmg; e.flash = 0.06;
    if (!quiet && Math.random() < 0.25) floatText(cx(e) + rand(-20, 20), e.y - 8, 'PULSE', '#74b9ff', 10);
    if (e.pulse <= 0) { e.pulse = 0; balteuxStagger(e, 'BOUCLIER PULSE BRISÉ'); }
    else if (e.impact >= 100 && !(e.stagger > 0)) balteuxStagger(e, 'ÉQUILIBRE ROMPU');
    return 0;
  }
  if (e.stagger > 0) return dmg * 1.6;
  if (e.impact >= 100) balteuxStagger(e, 'ÉQUILIBRE ROMPU');
  return dmg;
}
function balteuxMissiles(e, n) { // salve : les missiles partent vers le haut, puis se tournent vers Naru
  for (let k = 0; k < n; k++) ebullets.push({ x: cx(e) + rand(-24, 24), y: e.y + 10, vx: rand(-220, 220), vy: -rand(260, 400), r: 6, kind: 'missile', life: 4.5, g: 0, rot: 0, homing: true, wait: k * 0.06 });
}
function bossBalteux(e, dt) {
  const ph = bossPhase(e, ['Bouclier pulse', 'Barrage de missiles', 'Lame de feu']), px = cx(P), py = cy(P), ex = cx(e), ey = cy(e);
  if (!e.init) { e.init = true; e.pulseMax = e.pulse = e.maxHp * 0.15; e.impact = 0; e.t = 1.5; e.st = 'hover'; e.qbT = 2.5; }
  if (e.phaseNew && ph === 2) bossTxt(e, 'Ouverture des lance-missiles.', 1.6);
  if (e.phaseNew && ph === 3) { e.pulseMax = e.pulse = e.maxHp * 0.1; e.stagger = 0; e.st = 'hover'; bossTxt(e, 'Bouclier pulse : rechargé. Lame : allumée.', 1.8); chat('la lame de feu ATTENTION', 'Chocapic07'); }
  if ((e.hitT = (e.hitT || 0) - dt) <= 0) e.impact = Math.max(0, (e.impact || 0) - 25 * dt); // la jauge de choc redescend si on arrête de taper
  if (e.qb > 0) { e.qb -= dt; if (Math.random() < 0.6) particles.push({ x: ex - Math.sign(e.vx) * 30, y: ey + rand(-14, 14), vx: -e.vx * 0.2, vy: 0, life: .25, max: .25, col: pick(['#74b9ff', '#dfe6e9']), size: 6 }); }
  if (e.st === 'stagger') { // déséquilibré : il chute et reste figé
    e.stagger -= dt; e.vy = Math.min(e.vy + 900 * dt, 600); e.vx *= 0.9;
    if (Math.random() < 0.3) particles.push({ x: ex + rand(-20, 20), y: ey + rand(-20, 20), vx: rand(-120, 120), vy: rand(-200, -60), life: .4, max: .4, col: '#ffd93d', size: 3 });
    if (e.stagger <= 0) { e.impact = 0; e.st = 'hover'; e.t = BCD(0.8); e.vy = -260; }
  } else if (e.st === 'hover') {
    const side = ex < px ? -1 : 1, tx = clamp(px + side * 230, 70, W - 70), ty = ph >= 2 ? 150 : 190;
    if (!(e.qb > 0)) e.vx += (clamp(tx - ex, -1, 1) * 170 - e.vx) * 2.5 * dt;
    e.vy = clamp(ty - ey, -1, 1) * 110; e.dir = Math.sign(px - ex) || 1;
    if ((e.qbT -= dt) <= 0) { e.qbT = BCD(ph >= 2 ? 1.7 : 2.5); e.vx = (ex < 140 ? 1 : ex > W - 140 ? -1 : pick([-1, 1])) * 720; e.qb = 0.25; } // quick boost
    if (e.t <= 0) {
      const r = Math.random();
      if (ph >= 3 && r < 0.4) { e.st = 'tele'; e.t = 0.65; e.tx = px; e.ty = Math.min(py, FY - 40); bossTxt(e, pick(['Lame de feu.', 'Coupe.', 'Ça va chauffer.']), 0.9); }
      else if (r < (ph >= 2 ? 0.5 : 0.45)) { balteuxMissiles(e, Math.round((ph >= 2 ? 10 : 5) * BK())); bossTxt(e, ph >= 2 ? 'Salve complète.' : 'Missiles.', 0.9); e.t = BCD(ph >= 2 ? 2 : 1.7); }
      else if (ph >= 2 && r < 0.7) { bossRain('missile', Math.round(9 * BK()), { r: 6 }); bossTxt(e, 'Barrage d\'artillerie.', 1); e.t = BCD(1.8); }
      else { bossFan(e, 'zap', ph >= 2 ? 5 : 3, 380); bossTxt(e, 'Fusil à impulsions.', 0.8); e.t = BCD(1.3); }
    }
  } else if (e.st === 'tele') { // il dégaine : la trajectoire s'affiche
    e.vx *= 0.85; e.vy *= 0.85;
    if (e.t <= 0) { const a = Math.atan2(e.ty - ey, e.tx - ex); e.st = 'slash'; e.t = 0.5; e.vx = Math.cos(a) * 760; e.vy = Math.sin(a) * 760; e.dir = Math.sign(e.vx) || e.dir; shake = 6; }
  } else if (e.st === 'slash') { // la charge : la lame laisse des braises qui tombent
    if (Math.random() < 0.5) ebullets.push({ x: ex, y: ey + 10, vx: rand(-40, 40), vy: 40, r: 6, kind: 'ember', life: 2, g: 600, rot: 0 });
    if (e.t <= 0) { e.st = 'hover'; e.t = BCD(1.1); e.vx *= 0.3; e.vy = -200; }
  }
  e.x += e.vx * dt; e.y += e.vy * dt; e.x = clamp(e.x, 32, W - 32 - e.w); e.y = clamp(e.y, 50, FY - e.h);
}
function drawBalteux(e) {
  const x = cx(e), y = cy(e), d = e.dir || 1, stg = e.st === 'stagger';
  ctx.save(); ctx.translate(x, y); if (stg) ctx.rotate(0.35 * d + Math.sin(time * 30) * 0.03);
  if (!stg) { ctx.fillStyle = `rgba(116,185,255,${0.5 + 0.3 * Math.sin(time * 30)})`; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 14 - 6, 30); ctx.lineTo(s * 14 + 6, 30); ctx.lineTo(s * 14, 46 + Math.random() * 8); ctx.fill(); } } // réacteurs
  ctx.fillStyle = '#3a3f46'; for (const s of [-1, 1]) { ctx.save(); ctx.translate(s * 13, 14); ctx.rotate(s * 0.15); ctx.fillRect(-5, 0, 10, 20); ctx.restore(); } // jambes
  ctx.fillStyle = '#4a4f57'; ctx.beginPath(); ctx.moveTo(-26, -14); ctx.lineTo(26, -14); ctx.lineTo(20, 18); ctx.lineTo(-20, 18); ctx.closePath(); ctx.fill(); // torse
  ctx.fillStyle = '#e17055'; ctx.fillRect(-20, -4, 40, 4); ctx.fillRect(-4, 4, 8, 10);
  ctx.fillStyle = '#5b6169'; for (const s of [-1, 1]) { ctx.fillRect(s > 0 ? 18 : -36, -26, 18, 16); ctx.fillStyle = '#2d3436'; for (let k = 0; k < 3; k++) ctx.fillRect((s > 0 ? 21 : -33) + k * 5, -22, 3, 3); ctx.fillStyle = '#5b6169'; } // lance-missiles d'épaule
  ctx.fillStyle = '#3a3f46'; ctx.fillRect(-10, -30, 20, 14); ctx.fillStyle = stg ? '#ffd93d' : '#ff4757'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10; ctx.fillRect(d > 0 ? 0 : -8, -25, 8, 4); ctx.shadowBlur = 0; // tête, œil
  ctx.fillStyle = '#3a3f46'; ctx.fillRect(d * 22 - 4, -6, 8, 22); // bras
  if (e.st === 'tele' || e.st === 'slash' || (e.phase >= 3 && !stg)) { // la lame de feu
    const L = e.st === 'tele' || e.st === 'slash' ? 46 : 30; ctx.save(); ctx.translate(d * 22, 16); ctx.rotate(d * (e.st === 'slash' ? 0.2 : 0.9));
    ctx.shadowColor = '#ff6b1c'; ctx.shadowBlur = 16; ctx.fillStyle = '#ff7f27'; ctx.fillRect(-3, 0, 6, L); ctx.fillStyle = '#fff3b0'; ctx.fillRect(-1, 2, 2, L - 4); ctx.restore();
  }
  ctx.restore();
}
function drawBalteuxFx(e) {
  if (e.pulse > 0) { const R = Math.max(e.w, e.h) * 0.85; ctx.strokeStyle = `rgba(116,185,255,${0.55 + 0.2 * Math.sin(time * 6)})`; ctx.fillStyle = 'rgba(116,185,255,.12)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx(e), cy(e), R, 0, 7); ctx.fill(); ctx.stroke(); }
  if (e.st === 'tele') { ctx.strokeStyle = 'rgba(255,127,39,.7)'; ctx.lineWidth = 3; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(cx(e), cy(e)); ctx.lineTo(e.tx, e.ty); ctx.stroke(); ctx.setLineDash([]); }
  // jauges sous la barre de vie : bouclier pulse (bleu) et choc (orange)
  const bw = 500, x0 = W / 2 - bw / 2;
  if (e.pulseMax) { ctx.fillStyle = '#000'; ctx.fillRect(x0 - 2, H - 42, bw + 4, 8); ctx.fillStyle = '#74b9ff'; ctx.fillRect(x0, H - 41, bw * Math.max(0, e.pulse) / e.pulseMax, 6); }
  ctx.fillStyle = '#000'; ctx.fillRect(x0 - 2, H - 33, bw + 4, 7); ctx.fillStyle = e.st === 'stagger' ? (Math.sin(time * 20) > 0 ? '#ffd93d' : '#ff7f27') : '#ff7f27'; ctx.fillRect(x0, H - 32, bw * (e.impact || 0) / 100, 5);
  ctx.font = 'bold 10px "Trebuchet MS"'; ctx.textAlign = 'left'; ctx.fillStyle = '#dfe6e9'; ctx.fillText(e.pulse > 0 ? 'BOUCLIER PULSE' : 'CHOC', x0 + bw + 8, H - 28);
}

// === NO NARU'S SKY : LA CRÉATURE PROCÉDURALE ===
// Un génome tiré au hasard à chaque phase (couleur, forme, deux capacités parmi six), et à la fin
// elle se scinde en rejetons. Chaque combat est différent.
const GENES = {
  sauteur: { name: 'Sauteuse', act: (e, F) => { if (e.onGround) { e.vy = -700; e.vx = clamp((cx(P) - cx(e)) * 1.3, -380, 380); e.landWave = true; } } },
  cracheur: { name: 'Cracheuse', act: e => { bossFan(e, pick(['zap', 'orb', 'ember', 'petal']), Math.round(5 * BK()), 340); } },
  epineux: { name: 'Épineuse', act: e => { bossRing(e, 'spine', Math.round(11 * BK()), 210); } },
  fouisseur: { name: 'Fouisseuse', act: e => { e.st = 'burrow'; e.t = 0.7; e.keepGhost = true; e.intangible = true; } },
  pondeur: { name: 'Pondeuse', act: e => { if (room.enemies.filter(q => !q.dead && !q.boss).length < 5) for (let i = 0; i < Math.round(2 * BK()); i++) spawnEnemy(room, pick(['bestiole', 'flotteur']), clamp(cx(e) + rand(-80, 80), 50, W - 80), e.y); } },
  planeur: { name: 'Planeuse', act: e => { e.st = 'glide'; e.t = 2.2; bossRain('petal', Math.round(6 * BK()), { r: 7 }); } },
};
function rollGenome(e) {
  const keys = shuffle(Object.keys(GENES)); e.genes = keys.slice(0, 2); e.rcol = `hsl(${randi(0, 360)},70%,60%)`;
  e.shapeOv = pick(['round', 'box', 'tall']); e.say = 'Génome : ' + e.genes.map(g => GENES[g].name).join(' + '); e.sayLife = 2.2;
  floatText(cx(e), e.y - 40, '🧬 ' + e.genes.map(g => GENES[g].name).join(' + '), '#e056fd', 14);
}
function bossCreature(e, dt, F) {
  const ph = bossPhase(e, ['Spécimen n°1', 'Mutation', 'Scission']);
  if (!e.genes) { rollGenome(e); e.t = 1.5; e.st = 'walk'; }
  if (e.phaseNew) { rollGenome(e); if (ph === 3) creatureSplit(e); }
  creatureBody(e, dt, F);
}
function creatureSplit(e) { // phase 3 : elle se scinde en deux corps, un gène chacun, qui partagent la même vie
  const q = spawnEnemy(room, 'creatureJum', clamp(cx(e) + 70, 50, W - 110), e.y);
  if (!q) return;
  q.link = e; e.twin = q; q.genes = [e.genes[1]]; e.genes = [e.genes[0]]; q.st = 'walk'; q.t = BCD(1.4); q.hp = e.hp; q.maxHp = e.maxHp;
  q.rcol = `hsl(${(parseInt(e.rcol.slice(4)) + 170) % 360},70%,60%)`; q.shapeOv = pick(['round', 'box', 'tall']);
  q.vy = -420; q.vx = 240; e.vy = -420; e.vx = -240; shake = 10; burst(cx(e), cy(e), '#e056fd', 30, 320, 5);
  e.say = 'Scission : ' + GENES[e.genes[0]].name + ' | ' + GENES[q.genes[0]].name; e.sayLife = 2.2;
  floatText(cx(e), e.y - 60, 'DEUX CORPS, UNE SEULE VIE', '#e056fd', 15); chat(pick(['elle s\'est coupée en deux', 'deux créatures ??', 'tape les deux, c\'est la même vie']));
}
function creatureBody(e, dt, F) { // déplacement et gènes (la Créature, ou sa moitié)
  if (e.st === 'burrow') { e.y = FY + 30; e.vx = 0; e.markX = cx(P); if (e.t <= 0) { e.x = clamp(e.markX - e.w / 2, 32, W - 32 - e.w); e.y = FY - e.h; e.vy = -520; e.intangible = false; e.keepGhost = false; e.st = 'walk'; e.t = BCD(1); shake = 8; burst(e.markX, FY, e.rcol, 14, 240, 4); if (Math.abs(cx(P) - e.markX) < 50 && P.y + P.h > FY - 80) damagePlayer(2, e.markX); } return; }
  if (e.st === 'glide') { e.vy = Math.min(e.vy, 60); e.vx = clamp((cx(P) - cx(e)) * 1.2, -200, 200); moveBody(e, dt, F.grav * 0.25); if (e.t <= 0) { e.st = 'walk'; e.t = BCD(1); } return; }
  const wasAir = !e.onGround;
  if (e.onGround) keepRange(e, 120, 120, 220); else e.vx *= 0.995;
  moveBody(e, dt, F.grav);
  if (wasAir && e.onGround && e.landWave) { e.landWave = false; groundWaves(e, 300); shake = 6; }
  if (e.t <= 0) { const g = GENES[pick(e.genes)]; g.act(e, F); if (e.st === 'walk') e.t = BCD(e.link ? 2 : 1.6); }
}

// ---------- BOSS D'ORIGINE REFAITS (déc. 2026) : chacun parodie son jeu, avec sa mécanique et ses phases ----------
// e.immune : texte affiché quand on le touche pour rien (aucun dégât) ; e.vulnK : multiplicateur de dégâts subis.
const bossTxt = (e, s, life = 1.2) => { e.say = s; e.sayLife = life; };
const lastPh = () => 3;
const onSurface = (x, y, rx = 55, ry = 40) => Math.abs(cx(P) - x) < rx && Math.abs(P.y + P.h - y) < ry; // Naru se tient à cet endroit
// les surfaces de la salle de boss : [centre en cases, rangée du dessus] (plateformes basses, du milieu, hautes, puis le sol)
const BOSS_SPOTS = [[7, 14], [25, 14], [16, 11], [10.5, 8], [21.5, 8], [3, 17], [29, 17], [12, 17], [20, 17]];
const spotPx = s => ({ x: s[0] * TILE, y: s[1] * TILE });

// === LOLAPTITE (le Narubar) : la modération Twitch ===
// Phase 2 : chat en « mode abonnés uniquement » : elle ne prend des coups que si Naru tire depuis le cercle doré.
// Phase 3 : ban définitif (marteaux en rafale, deux BAN d'affilée).
function bossLolaptite(e, dt, F) {
  const ph = bossPhase(e, ['Avertissement', 'Mode abonnés uniquement', 'Ban définitif']), px = cx(P), ex = cx(e), rage = ph >= 2;
  e.raged = rage;
  if (e.phaseNew && ph === 2) { e.subT = 0; bossTxt(e, 'Chat en mode abonnés uniquement.', 1.8); chat(pick(['je peux plus écrire ??', 'faut être abonné pour la taper KEKW', 'va dans le cercle doré !']), 'Valentin'); }
  if (e.phaseNew && ph === 3) { e.sub = null; e.immune = null; e.pollT = 2.5; bossTxt(e, 'Le chat va décider. Sondage !', 1.8); chat('un sondage ??', 'VinsGecko'); }
  if (ph >= 3) lolaPoll(e, dt);
  if (e.timeout > 0) { e.timeout -= dt; e.vx *= 0.8; moveBody(e, dt, F.grav); if (e.timeout <= 0) { e.vulnK = null; e.st = 'idle'; e.t = 0.6; bossTxt(e, 'Je suis de retour. Et vexée.', 1.2); } return; }
  if (ph === 2) {
    if ((e.subT -= dt) <= 0 || !e.sub) { e.subT = BCD(6.5); e.sub = spotPx(pick(BOSS_SPOTS.filter(s => !e.sub || s[0] * TILE !== e.sub.x))); }
    const inSub = onSurface(e.sub.x, e.sub.y, 58, 36);
    e.immune = inSub ? null : 'RÉSERVÉ AUX ABONNÉS (cercle doré)';
  }
  if (e.st === 'idle') {
    e.vx *= 0.85;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.4) { e.st = 'air'; e.vy = -760; e.vx = clamp((px - ex) * 1.2, -420, 420); bossTxt(e, pick(['Faut pas m\'énerver !', 'Tu vas voir !', 'Avertissement n°2 !']), 1.3); }
      else if (r < 0.75) {
        const n = ph >= 3 ? 6 : rage ? 4 : 3;
        for (let i = 0; i < n; i++) { const tt = 0.9 + i * 0.12; ebullets.push({ x: ex, y: e.y + 10, vx: (px - ex) / tt + rand(-60, 60), vy: -480 + rand(-60, 30), r: 10, kind: 'hammer', life: 4, g: 900, rot: 0 }); }
        bossTxt(e, 'BAN HAMMER !'); e.t = BCD(rage ? 1 : 1.3);
      } else {
        room.hazards.push({ kind: 'beam', y: cy(P), warn: 0.8, active: 0.3 });
        if (rage) room.hazards.push({ kind: 'beam', y: clamp(cy(P) + (Math.random() < .5 ? -90 : 90), 60, H - 60), warn: 1.1, active: 0.3 });
        if (ph >= 3) room.hazards.push({ kind: 'beam', y: cy(P), warn: 1.5, active: 0.3 }); // le même, une seconde fois : ne reste pas sur place
        bossTxt(e, ph >= 3 ? 'BAN. BAN. BAN.' : 'BAN !'); e.t = BCD(rage ? 1.1 : 1.5);
      }
    }
  }
  moveBody(e, dt, F.grav);
  if (e.st === 'air' && e.onGround) { e.st = 'idle'; e.t = BCD(rage ? 0.7 : 1.1); shake = 10; groundWaves(e, ph >= 3 ? 380 : 320); }
  e.dir = Math.sign(px - ex) || 1;
}
function lolaPoll(e, dt) { // phase 3 : « Bannir Naru ? » Le chat vote OUI tout seul ; tire dans l'urne NON pour renverser le vote
  const p = e.poll;
  if (!p) {
    if ((e.pollT -= dt) > 0) return;
    const side = Math.random() < 0.5 ? 1 : -1, mk = (x, v) => { const u = spawnEnemy(room, 'urne', x - 20, FY - EDEF.urne.h); if (u) u.vote = v; return u; };
    e.poll = { t: 7, oui: 0, non: 0, urns: [mk(W / 2 - side * 330, 'OUI'), mk(W / 2 + side * 330, 'NON')] };
    showBanner('SONDAGE : BANNIR NARU ?', 'Le chat vote OUI… tire dans l\'urne NON !', '#a29bfe', 1.6, true, true);
    chat(pick(['OUI', 'OUI OUI OUI', 'ban ban ban', 'NON (je suis gentil)']), pick(USERS)); return;
  }
  p.t -= dt; p.oui += 8.5 * BK() * dt;
  if (Math.random() < dt * 2) chat(pick(['OUI', 'OUI', 'ban', 'OUI KEKW', 'NON', '1 (oui)']), pick(USERS));
  if (p.t > 0) return;
  for (const u of p.urns) if (u) { u.dead = true; burst(cx(u), cy(u), '#dfe6e9', 10, 160, 3); }
  e.poll = null; e.pollT = BCD(10);
  if (p.non > p.oui) { // renversé : elle se bannit elle-même
    e.timeout = 3.2; e.vulnK = 1.6; e.st = 'timeout'; e.vx = 0; shake = 8;
    showBanner('RÉSULTAT : NON', 'Lolaptite est en timeout. Tape-la !', '#7bed9f', 1.6, true, true);
    bossTxt(e, 'Attends… c\'est MOI qui suis bannie ?', 1.6); floatText(cx(e), e.y - 30, 'TIMEOUT 600 s', '#7bed9f', 16); chat(pick(['elle s\'est ban elle-même', 'GG le chat', 'TIMEOUT KEKW']));
  } else { // OUI : le ban tombe
    showBanner('RÉSULTAT : OUI', 'Ban adopté. Bouge !', '#ff4757', 1.4, true, true);
    for (const dy of [0, -110, 110]) room.hazards.push({ kind: 'beam', y: clamp(cy(P) + dy, 60, H - 60), warn: 0.9 + Math.abs(dy) / 400, active: 0.3 });
    for (let i = 0; i < 5; i++) { const tt = 0.9 + i * 0.12; ebullets.push({ x: cx(e), y: e.y + 10, vx: (cx(P) - cx(e)) / tt + rand(-80, 80), vy: -480 + rand(-60, 30), r: 10, kind: 'hammer', life: 4, g: 900, rot: 0 }); }
    bossTxt(e, 'Le chat a parlé. BAN.', 1.4);
  }
}
function lolaVote(u, dmg) {
  const b = room.enemies.find(x => x.type === 'lolap' && !x.dead), p = b && b.poll; if (!p) return;
  const v = 2 + dmg * 0.8; u.flash = 0.08;
  if (u.vote === 'NON') p.non += v; else { p.oui += v; if (Math.random() < 0.2) chat('il a voté OUI KEKW'); }
  if (Math.random() < 0.3) floatText(cx(u), u.y - 10, '+1 ' + u.vote, u.vote === 'NON' ? '#7bed9f' : '#ff7675', 11, 0.6);
}
function drawLolaPoll(e) {
  const p = e.poll; if (!p) return;
  for (const u of p.urns) if (u && !u.dead) { ctx.fillStyle = u.vote === 'NON' ? '#7bed9f' : '#ff7675'; ctx.font = 'bold 16px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(u.vote, cx(u), u.y - 28); if (u.vote === 'NON') { ctx.font = 'bold 10px "Trebuchet MS"'; ctx.fillText('tire ici !', cx(u), u.y - 44 + Math.sin(time * 6) * 2); } }
  const bw = 300, x0 = W / 2 - bw / 2, y0 = 104, tot = Math.max(1, p.oui + p.non), k = p.oui / tot;
  ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(x0 - 6, y0 - 22, bw + 12, 40);
  ctx.fillStyle = '#ff7675'; ctx.fillRect(x0, y0, bw * k, 10); ctx.fillStyle = '#7bed9f'; ctx.fillRect(x0 + bw * k, y0, bw * (1 - k), 10);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('SONDAGE : BANNIR NARU ?  (' + Math.ceil(p.t) + ' s)', W / 2, y0 - 8);
  ctx.textAlign = 'left'; ctx.fillText('OUI ' + Math.round(k * 100) + ' %', x0, y0 + 9 + 12); ctx.textAlign = 'right'; ctx.fillText('NON ' + Math.round((1 - k) * 100) + ' %', x0 + bw, y0 + 9 + 12);
}
function drawLolapFx(e) {
  drawLolaPoll(e);
  if (!e.sub || e.immune === undefined) return; // le cercle n'existe qu'en mode abonnés
  const s = e.sub, inSub = !e.immune, a = 0.45 + 0.25 * Math.sin(time * 6);
  ctx.fillStyle = inSub ? `rgba(255,217,61,${a + 0.2})` : `rgba(255,217,61,${a})`; ctx.beginPath(); ctx.ellipse(s.x, s.y - 3, 58, 9, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#ffd93d'; ctx.lineWidth = 2; ctx.setLineDash([5, 5]); ctx.beginPath(); ctx.moveTo(s.x - 58, s.y - 3); ctx.lineTo(s.x - 58, s.y - 70); ctx.moveTo(s.x + 58, s.y - 3); ctx.lineTo(s.x + 58, s.y - 70); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(inSub ? '★ ABONNÉ ★' : '★ ZONE ABONNÉS ★', s.x, s.y - 76);
}

// === LE LÉVIATHAN (Subnauticaca) : l'oxygène ===
// Phase 2 : zone morte, l'oxygène baisse ; les cheminées de bulles le remplissent. Phase 3 : son cri te sonne et les cheminées bougent.
function bossLeviathan(e, dt) {
  const ph = bossPhase(e, ['Zone de sécurité', 'Zone morte : oxygène !', 'Le cri']), px = cx(P), py = cy(P), rage = ph >= 2;
  if (ph >= 2 && !e.vents) { room.o2 = 100; e.vents = [5 * TILE, W - 6 * TILE]; bossTxt(e, 'GLOUBGLOUB (respire si tu peux)', 1.8); chat(pick(['OXYGÈNE !!', 'va aux bulles', 'PDA : « oxygène » KEKW']), 'Valentin'); }
  if (ph >= 2) {
    const inVent = e.vents.some(v => Math.abs(px - v) < 36);
    room.o2 = clamp(room.o2 + (inVent ? 45 : -100 / 15) * dt, 0, 100);
    if (room.o2 <= 0 && (P.o2Cd = (P.o2Cd || 0) - dt) <= 0) { P.o2Cd = 1.4; damagePlayer(1, undefined, true); floatText(px, P.y - 30, 'PLUS D\'OXYGÈNE', '#74b9ff', 14); }
  }
  if (ph >= 3 && (e.cryT = (e.cryT ?? 3) - dt) <= 0) {
    e.cryT = BCD(8); bossWave(e, 'GRRRBLUB', '#00cec9', 1.4, '😱', 'Le cri du Léviathan !', 340); shake = 10;
    e.vents = [rand(3, 12) * TILE, rand(19, 28) * TILE]; floatText(W / 2, 80, 'Les cheminées se déplacent', '#81ecec', 13);
  }
  if (e.st === 'idle') {
    if (dist(e.x, e.y, e.tx, e.ty) < 40) { e.tx = rand(100, W - 100); e.ty = rand(80, H - 120); }
    const a = Math.atan2(e.ty - e.y, e.tx - e.x);
    e.vx += (Math.cos(a) * 170 - e.vx) * 2 * dt; e.vy += (Math.sin(a) * 170 - e.vy) * 2 * dt;
    if (e.t <= 0) {
      if (Math.random() < 0.5) { e.st = 'tele'; e.t = 0.7; bossTxt(e, 'GRRRBLUB', 1); }
      else { const n = rage ? 7 : 5; for (let i = 0; i < n; i++) { const a2 = Math.atan2(py - e.y, px - e.x) + (i - (n - 1) / 2) * 0.22; ebullets.push({ x: e.x, y: e.y, vx: Math.cos(a2) * 200, vy: Math.sin(a2) * 200, r: 7, kind: 'bubble', life: 4, g: -40, rot: 0 }); } bossTxt(e, 'Bloub bloub', 1); e.t = BCD(rage ? 1.6 : 2.2); }
    }
  } else if (e.st === 'tele') {
    e.vx *= 0.9; e.vy *= 0.9;
    if (e.t <= 0) { const a = Math.atan2(py - e.y, px - e.x), s = ph >= 3 ? 650 : rage ? 600 : 500; e.vx = Math.cos(a) * s; e.vy = Math.sin(a) * s; e.st = 'charge'; e.t = 1; }
  } else if (e.st === 'charge') {
    if (e.t <= 0) { e.st = 'idle'; e.t = BCD(rand(1.2, 2)); e.tx = rand(100, W - 100); e.ty = rand(80, H - 120); }
  }
  e.x = clamp(e.x + e.vx * dt, 40, W - 40); e.y = clamp(e.y + e.vy * dt, 40, H - 60);
  let prev = { x: e.x, y: e.y };
  for (const s of e.segs) { const dd = dist(s.x, s.y, prev.x, prev.y); if (dd > 22) { s.x = prev.x + (s.x - prev.x) / dd * 22; s.y = prev.y + (s.y - prev.y) / dd * 22; } prev = s; }
  e.dir = e.vx >= 0 ? 1 : -1;
}
function drawLeviathanFx(e) {
  if (!e.vents) return;
  for (const v of e.vents) { // cheminée de bulles, du sol au plafond
    ctx.fillStyle = 'rgba(160,230,255,.10)'; ctx.fillRect(v - 30, TILE, 60, FY - TILE);
    ctx.strokeStyle = 'rgba(200,245,255,.75)'; ctx.lineWidth = 1.5;
    for (let k = 0; k < 9; k++) { const yy = FY - ((time * 90 + k * 53) % (FY - TILE)), xx = v + Math.sin(time * 3 + k) * 14; ctx.beginPath(); ctx.arc(xx, yy, 3 + (k % 3), 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#5a6a70'; ctx.fillRect(v - 16, FY - 8, 32, 8);
  }
  const o = room.o2 ?? 100, bx = cx(P) - 22, by = P.y - 20; // jauge d'oxygène au-dessus de Naru
  ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, by - 1, 46, 7); ctx.fillStyle = o < 30 ? (Math.sin(time * 16) > 0 ? '#ff4757' : '#74b9ff') : '#74b9ff'; ctx.fillRect(bx, by, 44 * o / 100, 5);
  ctx.fillStyle = '#dff9fb'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('O₂', bx - 9, by + 5);
}

// === JULIEN (Croquette League) : le 1v1 ===
// Tes BUTS lui font très mal. Phase 2 : prolongations (ballon gonflé, buts ×1,5). Phase 3 : mode démo (boosts supersoniques).
// AÉRIENNE (comme dans le jeu) : si tu es en hauteur, ou le ballon, il saute puis booste en diagonale vers la cible, presque sans gravité.
function bossJulien(e, dt, F) {
  const ph = bossPhase(e, ['Kickoff', 'Prolongations', 'Mode Rumble']), px = cx(P), ex = cx(e), rage = ph >= 2, ball = room.ball;
  if (ph >= 2 && !room.goalK) { room.goalK = 1.5; if (ball) ball.rad = 23; bossTxt(e, 'Prolongations, fiston. But en or.', 1.8); chat('OVERTIME', 'Dubeys'); }
  if (e.phaseNew && ph === 3) { bossTxt(e, 'Mode Rumble. J\'ai des bonus, toi non.', 1.8); chat('RUMBLE ??', 'Lolaptite'); e.rumT = 1.5; }
  if (ph >= 3) julienRumble(e, dt);
  // 11/12/2026 : Julien ralenti (déplacement 300 → 250, boosts 620/720/820 → 500/580/660, aériennes 540/640 → 460/540)
  // et de vrais coups de Rocket League avec le ballon : tir aérien, air-dribble (dès la phase 2), flip reset (dès la phase 2).
  const sh = (sp, lob = 0) => { const a = Math.atan2(cy(P) - ball.y, cx(P) - ball.x); ball.vx = Math.cos(a) * sp; ball.vy = Math.sin(a) * sp - lob; ball.lastHit = 'julien'; ball.carCd = 0.4; };
  if (e.st === 'idle') {
    e.dir = Math.sign(px - ex) || 1;
    e.vx += e.dir * 450 * dt; e.vx = clamp(e.vx, -250, 250);
    if (e.t <= 0) {
      const r = Math.random(), high = ball && ball.y < FY - 140 && Math.abs(ball.x - ex) < 420, low = ball && ball.y > FY - 90 && Math.abs(ball.x - ex) < 380 && Math.abs(ball.vy) < 300;
      const tg = high && Math.random() < 0.5 ? { x: ball.x, y: ball.y, b: 1 } : { x: px, y: cy(P) };
      if (ph >= 2 && low && e.onGround && Math.random() < 0.35) { e.st = 'dribGo'; e.t = 1.8; bossTxt(e, pick(['Air dribble…', 'Regarde-moi bien', 'Je le pose sur le toit'])); }
      else if (e.onGround && tg.y < cy(e) - 90 && Math.random() < (ph >= 3 ? 0.65 : 0.45)) { e.st = 'aerJump'; e.vy = -640; e.t = 0.3; e.aerTg = tg; e.fr = !!tg.b && ph >= 2 && Math.random() < 0.5; bossTxt(e, tg.b ? (e.fr ? pick(['Flip reset en approche', 'Les 4 roues sur le ballon']) : pick(['Aérienne sur le ballon !', 'Je le prends en l\'air'])) : pick(['AÉRIENNE !', 'Je te rejoins là-haut', 'Ceiling shot ?'])); }
      else if (r < (ph >= 3 ? 0.6 : 0.45)) { e.st = 'boost'; e.t = 0.9; e.vx = e.dir * (ph >= 3 ? 660 : rage ? 580 : 500); bossTxt(e, pick(ph >= 3 ? ['SUPERSONIQUE', 'DÉMO !', 'What a save! (non)'] : ['BOOST !', '1v1 fiston', '!honteux'])); }
      else if (r < 0.75 && e.onGround) { e.vy = -680; e.t = 1.2; bossTxt(e, 'Double saut !', 1); }
      else if (ball) { const a = Math.atan2(ball.y - cy(e), ball.x - ex); e.vx = Math.cos(a) * 500; e.st = 'boost'; e.t = 0.7; bossTxt(e, 'Je centre !', 1); }
      if (e.st === 'idle') e.t = BCD(rage ? 1 : 1.5);
    }
  } else if (e.st === 'aerJump') { // le saut… puis le boost en l'air, vers la cible (visée au moment du boost)
    if (e.t <= 0) {
      const tg = e.aerTg.b && ball ? { x: ball.x, y: ball.y } : { x: px, y: cy(P) }, a = Math.atan2(tg.y - cy(e), tg.x - ex), sp = ph >= 3 ? 540 : 460;
      e.st = 'aerial'; e.t = 0.95; e.vx = Math.cos(a) * sp; e.vy = Math.sin(a) * sp; e.dir = Math.sign(e.vx) || e.dir;
    }
  } else if (e.st === 'aerial') {
    particles.push({ x: cx(e) - e.vx * 0.06, y: cy(e) - e.vy * 0.06, vx: -e.vx * 0.3, vy: -e.vy * 0.3, life: .3, max: .3, col: ph >= 3 ? pick(['#fff', '#74b9ff', '#a29bfe']) : pick(['#ff9f1c', '#ffd93d', '#ff4757']), size: 7 });
    if (ball && e.aerTg && e.aerTg.b && !(ball.carCd > 0) && dist(ball.x, ball.y, cx(e), cy(e)) < ball.rad + 34) {
      if (e.fr) { // FLIP RESET : les roues touchent le ballon, il récupère son flip, s'immobilise un instant… puis double menace
        e.st = 'frHold'; e.t = 0.45; e.vx = 0; e.vy = 0; ball.vx = 0; ball.vy = -160; ball.carCd = 0.5; ball.lastHit = 'julien';
        bossTxt(e, 'FLIP RESET !', 1.1); floatText(ball.x, ball.y - 28, '4 ROUES', '#74b9ff', 14); chat(pick(['FLIP RESET ???', 'il a le flip', 'SSL behavior']), 'Dubeys');
      } else { sh(560, 60); floatText(ball.x, ball.y - 30, 'TIR AÉRIEN !', '#ff9f1c', 15); e.aerTg = null; } // tir aérien : frappé en l'air, droit sur Naru
    }
    if (e.st === 'aerial' && (e.t <= 0 || e.hitWall || (e.onGround && e.vy >= 0))) { e.st = 'idle'; e.t = BCD(rage ? 0.9 : 1.3); }
  } else if (e.st === 'frHold') { // suspendu, le flip en réserve : on voit venir le coup
    e.vx = 0; e.vy = 0; if (Math.random() < 0.5) particles.push({ x: cx(e) + rand(-20, 20), y: cy(e) + rand(-10, 10), vx: 0, vy: 0, life: .25, max: .25, col: '#74b9ff', size: 5 });
    if (e.t <= 0) { // le flip : le ballon part sur Naru, et Julien plonge derrière
      if (ball) { sh(520); floatText(ball.x, ball.y - 26, 'FLIP !', '#74b9ff', 15); }
      const a = Math.atan2(cy(P) - cy(e), px - ex); e.st = 'aerial'; e.t = 0.6; e.vx = Math.cos(a) * 520; e.vy = Math.sin(a) * 520; e.dir = Math.sign(e.vx) || e.dir; e.aerTg = null; shake = 6;
    }
  } else if (e.st === 'dribGo') { // il va chercher le ballon au sol
    if (!ball) { e.st = 'idle'; e.t = 1; }
    else {
      e.dir = Math.sign(ball.x - ex) || e.dir; e.vx = e.dir * 380;
      if (Math.abs(ball.x - ex) < ball.rad + 30 && Math.abs(ball.y - cy(e)) < 80) { e.st = 'dribble'; e.t = 1.3; e.vy = -560; ball.lastHit = 'julien'; e.dribHold = true; bossTxt(e, 'AIR DRIBBLE !', 1.2); chat(pick(['AIR DRIBBLE', 'il le garde sur le toit', 'tire sur le ballon !!']), 'Dubeys'); }
      else if (e.t <= 0) { e.st = 'idle'; e.t = BCD(1); }
    }
  } else if (e.st === 'dribble') { // le ballon collé sur le toit, il monte vers Naru ; un tir de Naru sur le ballon le lui fait perdre
    e.dir = Math.sign(px - ex) || e.dir; e.vx += (e.dir * 230 - e.vx) * 3 * dt; e.vy += ((FY - 250 > cy(e) ? 40 : -260) - e.vy) * 3 * dt;
    if (ball && ball.lastHit === 'naru') { e.st = 'idle'; e.t = BCD(1.2); e.dribHold = false; bossTxt(e, 'Hé ! Mon dribble !', 1); floatText(ball.x, ball.y - 26, 'PERDU !', '#7bed9f', 14); }
    else if (ball) { ball.x = cx(e) + e.dir * 6; ball.y = e.y - ball.rad - 2; ball.vx = e.vx; ball.vy = e.vy; ball.carCd = 0.2; }
    if (e.st === 'dribble' && e.t <= 0) { e.dribHold = false; if (ball) { sh(600); floatText(ball.x, ball.y - 26, 'ET LE TIR !', '#ff9f1c', 15); } e.st = 'idle'; e.t = BCD(rage ? 1 : 1.4); }
  } else if (e.st === 'boost') {
    particles.push({ x: e.dir > 0 ? e.x : e.x + e.w, y: cy(e), vx: -e.dir * 200, vy: rand(-30, 30), life: .3, max: .3, col: ph >= 3 ? pick(['#fff', '#74b9ff', '#a29bfe']) : pick(['#ff9f1c', '#ffd93d', '#ff4757']), size: 7 });
    if (e.t <= 0 || e.hitWall) { e.st = 'idle'; e.t = BCD(rage ? 0.8 : 1.2); if (e.hitWall) shake = 6; }
  }
  if (e.st !== 'frHold') moveBody(e, dt, e.st === 'aerial' ? F.grav * 0.15 : e.st === 'dribble' ? 0 : F.grav); // en aérienne, le boost compense la gravité ; en dribble, il vole
  if (ball && e.st !== 'dribble' && e.st !== 'frHold' && dist(ball.x, ball.y, cx(e), cy(e)) < ball.rad + 34 && !(ball.carCd > 0)) {
    const a = Math.atan2(cy(P) - ball.y, cx(P) - ball.x);
    ball.vx = Math.cos(a) * 460 + e.vx * 0.3; ball.vy = -360; ball.lastHit = 'julien'; ball.carCd = 0.4;
    floatText(ball.x, ball.y - 30, 'TOUCHE !', '#ff9f1c');
  }
}

const RUMBLE = { ventouse: ['🪠', 'Ventouse'], gel: ['❄️', 'Congélateur'], botte: ['🥾', 'Botte'] };
function julienRumble(e, dt) { // phase 3 (mode Rumble de Rocket League) : un bonus annoncé au-dessus de lui, puis il s'en sert
  if (e.plunger > 0) { // la ventouse tire Naru vers lui ; un dash l'arrache
    e.plunger -= dt;
    if (P.dashT > 0) { e.plunger = 0; floatText(cx(P), P.y - 30, 'VENTOUSE ARRACHÉE', '#7bed9f', 13); }
    else { const d = Math.sign(cx(e) - cx(P)) || 1; P.vx = d * 430; if (Math.abs(cx(e) - cx(P)) < 50) e.plunger = 0; }
  }
  const r = e.rum;
  if (!r) { if ((e.rumT = (e.rumT ?? 2) - dt) <= 0) { const k = pick(Object.keys(RUMBLE)); e.rum = { k, t: 0.9 }; bossTxt(e, 'RUMBLE : ' + RUMBLE[k][1] + ' !', 1); } return; }
  if ((r.t -= dt) > 0) return;
  e.rum = null; e.rumT = BCD(4.5);
  const px = cx(P), ex = cx(e), a = Math.atan2(cy(P) - cy(e), px - ex);
  if (r.k === 'ventouse') { e.plunger = 0.8; chat('la ventouse KEKW', 'Dubeys'); }
  else if (r.k === 'gel') { ebullets.push({ x: ex, y: cy(e), vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, r: 10, kind: 'orb', life: 2.5, g: 0, rot: 0, capture: 1, capTxt: 'GELÉ !' }); }
  else { // la botte : un grand coup de pied en zone
    burst(ex, cy(e), '#ffd93d', 20, 320, 5); shake = 8; floatText(ex, e.y - 30, 'BOTTE !', '#ffd93d', 16);
    if (dist(px, cy(P), ex, cy(e)) < 260 && !(P.dashT > 0)) { damagePlayer(1, ex); P.vx = (Math.sign(px - ex) || 1) * 700; P.vy = -620; }
  }
}
function drawJulienFx(e) {
  if (e.rum) { const it = RUMBLE[e.rum.k]; ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(it[0], cx(e), e.y - 34 + Math.sin(time * 10) * 3); ctx.font = 'bold 10px "Trebuchet MS"'; ctx.fillStyle = '#ffeaa7'; ctx.fillText(it[1].toUpperCase(), cx(e), e.y - 56); }
  if (e.plunger > 0) { ctx.strokeStyle = '#d35400'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx(e), cy(e)); ctx.lineTo(cx(P), cy(P)); ctx.stroke(); ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🪠', cx(P), cy(P) + 6); }
}

// === LA BÊTE DE SÉBASTOPOUBELLE (Alien : Isolation) : les casiers ===
// Phase 2 : des casiers. Caché dedans quand elle sort des conduits, elle ne te trouve pas et reste plantée, vulnérable.
// Phase 3 : elle a appris… et ouvre parfois le casier.
function xenoInLocker(e) { return !!(e.lockers && P.onGround && e.lockers.some(x => Math.abs(cx(P) - x) < 22 && P.y + P.h >= FY - 4)); }
function bossXeno(e, dt, F) {
  const ph = bossPhase(e, ['Le détecteur', 'Les casiers', 'Elle a appris : le bruit']), px = cx(P), ex = cx(e), rage = ph >= 2;
  if (ph >= 2 && !e.lockers) { e.lockers = [7 * TILE, W - 8 * TILE]; room.blackout = 3; room.blackoutTxt = '⚡✖  COUPURE DE COURANT'; bossTxt(e, 'SKREEEEE', 1.5); chat('CACHE-TOI DANS UN CASIER', 'Valentin'); floatText(W / 2, 90, 'Casier : cache-toi quand elle part dans les conduits', '#b2bec3', 13); }
  if (e.phaseNew && ph === 3) { bossTxt(e, '*renifle les casiers*', 1.6); chat('elle a compris le truc des casiers', 'VinsGecko'); showBanner('ELLE A APPRIS', 'Les casiers ne marchent plus. Quand elle disparaît : ne bouge plus, ne tire plus.', '#ff4757', 2.6, true, true); }
  if (ph >= 3) { // le bruit : courir, dasher et tirer en font ; rester immobile le fait retomber
    const shot = P.fireCd > (e.lfc ?? 0) + 0.02; e.lfc = P.fireCd;
    room.noise = clamp((room.noise || 0) + ((Math.abs(P.vx) > 150 && P.onGround ? 45 : 0) + (P.dashT > 0 ? 220 : 0) - 34) * dt + (shot ? 10 : 0), 0, 100);
  }
  if (e.st === 'idle') e.st = 'prowl';
  if (e.st === 'prowl') {
    e.dir = Math.sign(px - ex) || 1; e.vx += (e.dir * (rage ? 200 : 150) - e.vx) * 3 * dt; moveBody(e, dt, F.grav);
    e.prowlT = (e.prowlT || 0) + dt;
    if (e.t <= 0) {
      e.t = BCD(rage ? 0.9 : 1.3);
      if (Math.abs(px - ex) < 200) { for (let k = -1; k <= 1; k++) { const a = Math.atan2(cy(P) - cy(e), px - ex) + k * 0.2; ebullets.push({ x: ex, y: cy(e), vx: Math.cos(a) * 320, vy: Math.sin(a) * 320, r: 6, kind: 'spine', life: 1.6, g: 0, rot: 0 }); } bossTxt(e, '*coup de queue*', 0.8); }
      else { e.st = 'leap'; e.vy = -620; e.vx = clamp((px - ex) * 1.3, -460, 460); bossTxt(e, 'SKREEE !', 0.9); }
    }
    if (e.prowlT > (rage ? 4 : 5.5) && e.st === 'prowl') {
      e.st = 'hide'; e.prowlT = 0; e.t = rage ? 2.2 : 2.4; e.intangible = true; e.keepGhost = true; burst(ex, cy(e), '#2d3436', 14, 200);
      bossTxt(e, '…', 1); chat(pick(['elle est où ??', 'regarde le détecteur !', 'j\'ai peur', 'LE CASIER']));
      if (ph >= 2) { room.blackout = 2.2; room.blackoutTxt = '⚡✖  COUPURE DE COURANT'; }
    }
  } else if (e.st === 'leap') { moveBody(e, dt, F.grav); if (e.onGround) { e.st = 'prowl'; e.t = 0.8; shake = 8; groundWaves(e); } }
  else if (e.st === 'hide') { // dans les conduits : seul le détecteur la voit ; si Naru est caché, elle cherche au hasard
    const hidden = xenoInLocker(e), quiet = ph >= 3 ? (room.noise || 0) < 45 : hidden, tx = quiet ? W / 2 + Math.sin(time * 1.3) * 300 : px;
    e.x = clamp(e.x + clamp(tx - ex, -1, 1) * 260 * dt, 40, W - 40 - e.w); e.y += (40 - e.y) * 4 * dt; e.vy = 0;
    if (e.t <= 0) {
      const found = ph >= 3 ? (hidden || !quiet) : !hidden; // phase 3 : elle ouvre les casiers, mais elle n'entend pas qui reste silencieux
      e.intangible = false; e.keepGhost = false; e.vx = 0; e.vy = 200; shake = 6;
      if (found) { if (hidden) { e.x = clamp(px - e.w / 2, 40, W - 40 - e.w); bossTxt(e, 'Trouvé.', 1.2); floatText(px, P.y - 40, 'ELLE OUVRE LE CASIER', '#ff4757', 15); } else bossTxt(e, 'SKREEEE !', 1); e.st = 'drop'; }
      else { // elle ne te trouve pas : elle tombe loin et reste plantée
        e.x = clamp(px < W / 2 ? W - 160 : 120, 40, W - 40 - e.w); e.st = 'lost'; e.lostT = 2.8; e.vulnK = 1.5;
        bossTxt(e, '…? *renifle*', 1.6); floatText(px, P.y - 40, ph >= 3 ? 'Silence parfait. Tape-la !' : 'Elle ne te trouve pas. Tape-la !', '#7bed9f', 14); chat(pick(['retiens ton souffle', 'elle t\'a pas vu', 'MAINTENANT TAPE']));
      }
    }
  } else if (e.st === 'drop') { moveBody(e, dt, F.grav); if (e.onGround) { e.st = 'prowl'; e.t = 0.6; shake = 10; groundWaves(e); } }
  else if (e.st === 'lost') {
    e.vx = Math.sin(time * 2) * 40; e.dir = e.vx > 0 ? 1 : -1; moveBody(e, dt, F.grav); e.lostT -= dt;
    if (e.lostT <= 0) { e.vulnK = null; e.st = 'prowl'; e.t = 0.5; bossTxt(e, 'SKREE ?!', 0.8); }
  }
}
function drawXenoFx(e) {
  if (e.phase >= 3) { // jauge de bruit au-dessus de Naru
    const n = room.noise || 0, bx = cx(P) - 22, by = P.y - 20, loud = n >= 45;
    ctx.fillStyle = '#000'; ctx.fillRect(bx - 1, by - 1, 46, 7); ctx.fillStyle = loud ? '#ff4757' : '#7bed9f'; ctx.fillRect(bx, by, 44 * n / 100, 5); ctx.fillStyle = '#fff'; ctx.fillRect(bx + 44 * 0.45, by - 2, 1, 9);
    ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(loud ? '🔊' : '🤫', bx - 9, by + 6);
    if (e.st === 'hide') { ctx.fillStyle = loud ? '#ff4757' : '#dfe6e9'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.fillText(loud ? 'ELLE T\'ENTEND' : 'NE BOUGE PLUS…', cx(P), P.y - 30); }
  }
  if (!e.lockers) return;
  const hid = xenoInLocker(e);
  for (const x of e.lockers) {
    ctx.fillStyle = '#4b5a52'; ctx.fillRect(x - 18, FY - 64, 36, 64); ctx.fillStyle = '#35403a'; for (let k = 0; k < 4; k++) ctx.fillRect(x - 11, FY - 54 + k * 6, 22, 2);
    ctx.fillStyle = '#b2bec3'; ctx.fillRect(x + 10, FY - 34, 3, 8);
    if (hid && Math.abs(cx(P) - x) < 22) { ctx.fillStyle = '#fff'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(e.phase >= 3 ? '⚠️' : '🤫', x, FY - 70); }
  }
}

// === LE SOLEIL (Âtrebois) : la boucle ===
// Phase 2 : le Trou noir de Sombronce respire : calme, puis il INSPIRE (annoncé, 2,2 s) ; si tu tombes dedans,
// le Trou blanc, visible au sol sur un côté, te recrache toujours au même endroit.
// Phase 3 : à chaque supernova, abrite-toi sous la statue nomade ; la boucle recommence et le Soleil s'use.
function bossSoleil(e, dt) {
  const ph = bossPhase(e, ['La boucle des 22 minutes', 'Le Trou noir de Sombronce', 'Supernova : à l\'abri !']), px = cx(P), py = cy(P), ex = cx(e), ey = cy(e), rage = ph >= 2;
  e.prog = (e.prog || 0) + dt * (rage ? 5.5 : 4.2);
  e.x = W / 2 - e.w / 2 + Math.sin(e.anim * 0.5) * 260; e.y = 55 + Math.sin(e.anim * 1.1) * 16;
  if (ph >= 2 && !e.hole) { const wx = pick([70, W - 70]); e.hole = { x: W / 2, y: 255, t: 0, wx, wy: (ROWS - 1) * TILE - 26 }; bossTxt(e, 'Sombronce s\'effondre…', 1.8); chat('le trou noir ATTENTION', 'Klorokin'); chat('le trou blanc ressort là-bas, au sol', 'Lolaptite'); }
  if (e.phaseNew && ph === 3) { e.prog = Math.min(e.prog, 60); bossTxt(e, 'Les 22 minutes sont écoulées.', 1.8); }
  if (e.hole) { // aspiration douce vers le Trou noir ; il avale aussi les tirs des deux camps
    const h = e.hole, dx = h.x - px, d = Math.hypot(dx, h.y - py), cyc = rage && ph >= 3 ? 6 : 7;
    h.t = (h.t + dt) % cyc; const warn = h.t >= cyc - 3 && h.t < cyc - 2.2; h.suck = h.t >= cyc - 2.2; // calme… « il inspire » (0,8 s)… aspiration (2,2 s)
    if (warn && !h.said) { h.said = true; bossTxt(e, 'Le trou noir inspire…', 0.9); }
    if (!warn && !h.suck) h.said = false;
    if (h.suck && d < 300 && d > 2) { pushPlayer(Math.sign(dx) * 110 * (1 - d / 300) * dt); if (!P.onGround && d < 160) P.vy += (h.y - py) * 0.6 * dt; }
    for (const b of ebullets) if (dist(b.x, b.y, h.x, h.y) < 34) b.life = 0;
    if (d < 24) { damagePlayer(1, h.x); P.x = h.wx - P.w / 2; P.y = h.wy - P.h + 20; P.vx = 0; P.vy = 0; P.inv = Math.max(P.inv, 1); burst(h.wx, h.wy, '#fff', 24, 260, 4); floatText(h.wx, h.wy - 40, 'TROU BLANC !', '#fff', 16); chat('recraché par le trou blanc KEKW'); }
  }
  if (e.novaFx > 0) e.novaFx -= dt;
  if (e.t <= 0) {
    const r = Math.random();
    if (r < 0.4) { const n = rage ? 14 : 10; for (let k = 0; k < n; k++) { const a = k * Math.PI * 2 / n + e.anim; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, r: 8, kind: 'flare', life: 4, g: 0, rot: 0 }); } bossTxt(e, 'Éruption solaire !', 1.2); e.t = BCD(rage ? 1.5 : 2); }
    else if (r < 0.75) { for (let k = -1; k <= 1; k++) { const a = Math.atan2(py - ey, px - ex) + k * 0.22; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 240, vy: Math.sin(a) * 240, r: 9, kind: 'flare', life: 4, g: 0, rot: 0 }); } bossTxt(e, 'Ça chauffe…', 1); e.t = BCD(rage ? 1.2 : 1.6); }
    else { if (aliveCount() < 4) { spawnEnemy(room, 'navette', ex - 60, ey + 50); spawnEnemy(room, 'navette', ex + 30, ey + 70); } bossTxt(e, 'Des navettes en approche !', 1.3); e.t = BCD(2.2); chat('c\'est Naru qui pilote ? KEKW'); }
  }
  if (ph >= 3 && e.prog >= 78 && !e.statue) {
    e.statue = spotPx(pick(BOSS_SPOTS)); floatText(e.statue.x, e.statue.y - 80, 'ABRITE-TOI SOUS LA STATUE !', '#81ecec', 14); chat(pick(['va sous la statue !!', 'LA STATUE', 'supernova incoming']));
  }
  if (e.prog >= 100) { // supernova : la boucle recommence
    e.prog = 0; shake = 12; rumble(300, 0.8);
    if (e.statue) {
      e.novaFx = 0.7;
      if (onSurface(e.statue.x, e.statue.y, 50, 70)) floatText(px, P.y - 30, 'La statue te protège', '#81ecec', 14); else damagePlayer(2, ex);
      bossTxt(e, 'SUPERNOVA ! (la boucle recommence)', 1.8); e.statue = null;
      hurtEnemy(e, e.maxHp * 0.06, 0, false, true); floatText(ex, ey + 50, 'Le Soleil s\'use : −6 %', '#ffd93d', 13);
    } else {
      bossTxt(e, 'SUPERNOVA !', 1.6); chat('la boucle recommence', 'Klorokin');
      beamAt(py, 'S U P E R N O V A', '255,150,40', 'rgba(255,214,140,.95)', '#d35400', 1.2);
      beamAt(py + (py > H / 2 ? -110 : 110), 'S U P E R N O V A', '255,150,40', 'rgba(255,214,140,.95)', '#d35400', 1.5);
    }
  }
}
function drawSoleilFx(e) {
  if (e.hole) { const h = e.hole;
    if (h.suck) { ctx.fillStyle = 'rgba(162,155,254,.08)'; ctx.beginPath(); ctx.arc(h.x, h.y, 300, 0, 7); ctx.fill(); } // zone d'aspiration
    for (let k = 0; k < 3; k++) { // anneaux : lents au calme, qui se resserrent pendant l'aspiration
      const rr = h.suck ? 34 + ((3 - k) * 30 - (time * 90) % 30) : 34 + k * 22 + Math.sin(time * 3 + k) * 4;
      ctx.strokeStyle = `rgba(162,155,254,${(h.suck ? 0.7 : 0.3) - k * 0.1})`; ctx.lineWidth = h.suck ? 4 : 3; ctx.beginPath(); ctx.arc(h.x, h.y, rr, time * 2 + k, time * 2 + k + 4.5); ctx.stroke();
    }
    ctx.fillStyle = '#000'; ctx.shadowColor = '#a29bfe'; ctx.shadowBlur = h.suck ? 30 : 18; ctx.beginPath(); ctx.arc(h.x, h.y, 22, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    // le Trou blanc : la sortie, toujours visible
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.shadowColor = '#fff'; ctx.shadowBlur = 20; ctx.beginPath(); ctx.arc(h.wx, h.wy, 14, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    for (let k = 0; k < 2; k++) { ctx.strokeStyle = `rgba(255,255,255,${0.5 - k * 0.2})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(h.wx, h.wy, 20 + k * 12 + ((time * 30) % 12), 0, 7); ctx.stroke(); }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('SORTIE', h.wx, h.wy - 30);
  }
  if (e.statue) { const s = e.statue; // statue nomade : bulle protectrice
    ctx.fillStyle = 'rgba(129,236,236,.18)'; ctx.beginPath(); ctx.arc(s.x, s.y - 10, 60, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#81ecec'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y - 10, 60 + Math.sin(time * 8) * 2, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#636e72'; ctx.fillRect(s.x - 8, s.y - 44, 16, 44); ctx.fillStyle = '#b2bec3'; ctx.beginPath(); ctx.arc(s.x, s.y - 50, 10, 0, 7); ctx.fill();
    ctx.fillStyle = '#81ecec'; ctx.beginPath(); ctx.arc(s.x, s.y - 50, 4, 0, 7); ctx.fill();
  }
  if (e.novaFx > 0) { ctx.fillStyle = `rgba(255,240,200,${e.novaFx})`; ctx.fillRect(0, 0, W, H); }
}

// === ZATO (le Supermarché) : Supermarket Simulator ===
// Phase 2 : heure de pointe, les caddies traversent le rayon (saute !). Phase 3 : liquidation totale, il jette tout… même de vrais Narouuuz.
function bossZato(e, dt, F) {
  const ph = bossPhase(e, ['Mise en rayon', 'Heure de pointe', 'Liquidation totale']), px = cx(P), ex = cx(e), rage = ph >= 2;
  if (!e.carts) e.carts = [];
  if (ph >= 2 && !e.raged) { e.raged = true; bossTxt(e, 'Bon. On passe aux prix pros.', 2); shake = 8; for (const s of [-1, 1]) spawnEnemy(room, 'arnaque', clamp(ex + s * 60, 60, W - 90), e.y + e.h - EDEF.arnaque.h); chat('il appelle ses fournisseurs KEKW', 'VinsGecko'); }
  if (e.phaseNew && ph === 3) { bossTxt(e, 'LIQUIDATION ! Même les étagères !', 2); chat('il vend les plateformes ??', 'Tonewa2020'); e.sellT = 1.5; }
  if (ph >= 3) zatoSell(e, dt);
  for (const c of e.carts) { c.warn -= dt; if (c.warn <= 0) { c.x += c.dir * c.spd * dt; if (!c.hit && rectHitP(c.x - 28, FY - 30, 56, 30)) { c.hit = true; damagePlayer(1, c.x); floatText(cx(P), P.y - 30, 'CADDIE !', '#ff7b54', 13); } } }
  e.carts = e.carts.filter(c => c.warn > 0 || (c.x > -100 && c.x < W + 100));
  if (ph >= 2 && (e.rushT = (e.rushT ?? 2) - dt) <= 0) {
    e.rushT = BCD(ph >= 3 ? 5 : 6.5); const n = Math.round((ph >= 3 ? 2 : 1) * BK());
    for (let i = 0; i < n; i++) { const dir = Math.random() < 0.5 ? 1 : -1; e.carts.push({ dir, x: dir > 0 ? -60 : W + 60, spd: rand(520, 640), warn: 0.9 + i * 0.8 }); }
    chat(pick(['les caddies !!', 'saute !', 'heure de pointe KEKW']));
  }
  if (e.st === 'idle') {
    const want = Math.abs(px - ex) < 220 ? -1 : Math.abs(px - ex) > 360 ? 1 : 0;
    e.vx += ((Math.sign(px - ex) || 1) * want * 160 - e.vx) * 3 * dt;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.32) { const n = rage ? 5 : 3;
        for (let i = 0; i < n; i++) { const tt = 0.8 + i * 0.14; ebullets.push({ x: ex, y: e.y + 10, vx: (px - ex) / tt + rand(-70, 70), vy: -460 + rand(-60, 40), r: 10, kind: 'tag', txt: pick(['14 298 ¤', '20 ¤', '-0 %', 'PROMO', '+TVA']), life: 4, g: 900, rot: 0 }); }
        bossTxt(e, pick(['Le Juste Prix !', 'Tout doit partir !', 'Prix d\'ami !']), 1.3); e.t = BCD(rage ? 1 : 1.4);
      } else if (r < 0.55) {
        for (let i = 0; i < (rage ? 2 : 1); i++) ebullets.push({ x: ex + i * 30, y: e.y - 10, vx: 0, vy: -40, r: 14, kind: 'joke', txt: deal(ZATO.fight), life: 5, g: 0, rot: 0 });
        bossTxt(e, 'Tu la connais, celle-là ?', 1.3); e.t = BCD(rage ? 1.3 : 1.8);
      } else if (r < 0.8) {
        const n = rage ? 12 : 8;
        for (let k = 0; k < n; k++) ebullets.push({ x: rand(50, W - 50), y: TILE + 8, vx: 0, vy: 40, r: 7, kind: 'coinrain', life: 4, g: 520, rot: 0, wait: 0.5 + k * 0.12 });
        if (ph >= 3) for (let k = 0; k < 3; k++) room.pickups.push({ kind: 'coin', x: rand(80, W - 80), y: TILE + 20, vx: rand(-40, 40), vy: 0, w: 10, h: 10, t: 0 }); // liquidation : il y a de vraies pièces dans le tas
        bossTxt(e, ph >= 3 ? 'Même la caisse ! Prenez tout !' : 'SOLDES ! Tout doit disparaître !', 1.5); e.t = BCD(rage ? 1.6 : 2.1);
        chat(ph >= 3 ? 'ramasse les vraies pièces !!' : 'il jette ses pièces ??', 'Tonewa2020');
      } else { e.st = 'air'; e.vy = -740; e.vx = clamp((px - ex) * 1.2, -420, 420); bossTxt(e, 'Satisfait ou… satisfait !'); }
    }
  }
  moveBody(e, dt, F.grav);
  if (e.st === 'air' && e.onGround) { e.st = 'idle'; e.t = BCD(rage ? 0.7 : 1.1); shake = 10; groundWaves(e, 300); }
  e.dir = Math.sign(px - ex) || 1;
}
function zatoSell(e, dt) { // phase 3 : il solde les plateformes (étiquette, puis VENDU : elles disparaissent 6 s) pendant que les caddies passent
  room.sold = room.sold || [];
  for (const s of room.sold) {
    if (s.warn > 0) { s.warn -= dt; if (s.warn <= 0) { for (let k = 0; k < s.pl[2]; k++) room.grid[s.pl[0]][s.pl[1] + k] = 0; floatText((s.pl[1] + s.pl[2] / 2) * TILE, s.pl[0] * TILE - 12, 'VENDU !', '#ff7b54', 15); burst((s.pl[1] + s.pl[2] / 2) * TILE, s.pl[0] * TILE, '#ff7b54', 12, 200, 4); } }
    else if ((s.t -= dt) <= 0) { s.back = true; for (let k = 0; k < s.pl[2]; k++) if (room.grid[s.pl[0]][s.pl[1] + k] === 0) room.grid[s.pl[0]][s.pl[1] + k] = 2; floatText((s.pl[1] + s.pl[2] / 2) * TILE, s.pl[0] * TILE - 12, 'Réassort', '#c9ced4', 12); }
  }
  room.sold = room.sold.filter(s => !s.back);
  if ((e.sellT = (e.sellT ?? 2) - dt) > 0) return;
  e.sellT = BCD(7);
  const free = nearPlats().filter(pl => !room.sold.some(s => s.pl === pl));
  for (const pl of free.slice(0, 2)) room.sold.push({ pl, warn: 1.5, t: 6 });
  bossTxt(e, pick(['Cette étagère ? Soldée !', 'Tout doit disparaître !', '-70 % sur le sol !']), 1.3);
}
function drawZatoFx(e) {
  for (const s of room.sold || []) {
    const x = s.pl[1] * TILE, y = s.pl[0] * TILE, w = s.pl[2] * TILE;
    if (s.warn > 0) { ctx.strokeStyle = `rgba(255,123,84,${0.5 + 0.5 * Math.sin(time * 18)})`; ctx.lineWidth = 3; ctx.strokeRect(x, y - 2, w, 12); ctx.fillStyle = '#ffeaa7'; ctx.fillRect(x + w / 2 - 34, y - 28, 68, 18); ctx.fillStyle = '#d63031'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('SOLDÉ -70 %', x + w / 2, y - 15); }
    else { ctx.strokeStyle = 'rgba(201,206,212,.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.strokeRect(x, y, w, 8); ctx.setLineDash([]); }
  }
  for (const c of e.carts || []) {
    if (c.warn > 0) { const x = c.dir > 0 ? 40 : W - 40; ctx.fillStyle = `rgba(255,123,84,${0.5 + 0.5 * Math.sin(time * 18)})`; ctx.font = 'bold 24px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🛒', x, FY - 14); continue; }
    ctx.save(); ctx.translate(c.x, FY); ctx.scale(c.dir, 1);
    ctx.strokeStyle = '#c9ced4'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-26, -34); ctx.lineTo(-20, -10); ctx.lineTo(22, -10); ctx.lineTo(28, -30); ctx.closePath(); ctx.stroke();
    for (let k = -14; k < 24; k += 8) { ctx.beginPath(); ctx.moveTo(k, -30); ctx.lineTo(k + 2, -11); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-26, -34); ctx.lineTo(-34, -40); ctx.stroke();
    ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.arc(-14, -4, 4, 0, 7); ctx.arc(18, -4, 4, 0, 7); ctx.fill(); ctx.restore();
  }
}

// === LA PEINTRESSE (Expédition 33) : le tour par tour ===
// Pendant TON TOUR, elle n'attaque pas et encaisse plus. Pendant SON TOUR, elle est intouchable : esquive.
// Phase 2 : elle peint 32. Phase 3 : le Gommage efface le bas de la toile : monte sur les plateformes.
function bossPeintresse(e, dt) {
  const ph = bossPhase(e, ['Elle peint 33', 'Elle peint 32', 'Le Gommage']), px = cx(P), py = cy(P), ex = cx(e), ey = cy(e), rage = ph >= 2;
  e.raged = rage;
  if (!e.turn) { e.turn = 'naru'; e.turnT = 5; }
  if (e.phaseNew && ph === 2) { bossTxt(e, 'Je peins… 32.', 2); chat('elle a changé le chiffre !!', 'cocoline99'); }
  if (e.phaseNew && ph === 3) { e.gomT = 2; bossTxt(e, 'Le Gommage. Pour tout le monde.', 2); }
  e.turnT -= dt;
  if (e.turnT <= 0) {
    e.turn = e.turn === 'naru' ? 'elle' : 'naru'; e.turnT = e.turn === 'naru' ? 4.5 : 4;
    showBanner(e.turn === 'naru' ? '⚔ TON TOUR' : '🛡 SON TOUR : esquive !', '', e.turn === 'naru' ? '#7bed9f' : '#ff6b6b', 1.2, true, true);
    if (e.turn === 'elle') e.t = 0.4;
  }
  e.immune = e.turn === 'elle' ? 'SON TOUR : esquive, ne tire pas !' : null; e.vulnK = e.turn === 'naru' ? 1.25 : null;
  e.x = W / 2 - e.w / 2 + Math.sin(e.anim * 0.4) * 280; e.y = 45 + Math.sin(e.anim * 0.9) * 14;
  if (e.gom) { // le bas de la toile s'efface
    if (e.gom.warn > 0) e.gom.warn -= dt;
    else { e.gom.on -= dt; if (P.y + P.h > FY - 46 && (P.gomCd = (P.gomCd || 0) - dt) <= 0) { P.gomCd = 0.8; damagePlayer(1, undefined, true); floatText(px, P.y - 30, 'GOMMÉ', '#f5e6c8', 14); } if (e.gom.on <= 0) e.gom = null; }
  }
  if (ph >= 3 && !e.gom && (e.gomT -= dt) <= 0) { e.gomT = BCD(10); e.gom = { warn: 1.6, on: 2.6 }; bossTxt(e, 'Gommage ! Montez !', 1.4); chat(pick(['MONTE', 'les plateformes !!', 'le sol s\'efface']), 'cocoline99'); }
  if (e.turn === 'elle' && e.t <= 0) {
    const r = Math.random();
    if (r < 0.35) {
      beamAt(py, 'G O M M A G E', '240,230,255', 'rgba(25,12,35,.94)', '#f5e6c8');
      if (rage) beamAt(py + (Math.random() < 0.5 ? -100 : 100), 'G O M M A G E', '240,230,255', 'rgba(25,12,35,.94)', '#f5e6c8', 1.2);
      bossTxt(e, pick(['Gommage !', 'Effacé du tableau.'])); e.t = BCD(rage ? 1 : 1.3);
    } else if (r < 0.7) {
      const n = rage ? 12 : 8;
      for (let k = 0; k < n; k++) ebullets.push({ x: rand(50, W - 50), y: TILE + 8, vx: rand(-30, 30), vy: 30, r: 7, kind: 'petal', life: 4, g: 380, rot: 0, wait: 0.4 + k * 0.12 });
      bossTxt(e, 'Pétales !', 1); e.t = BCD(rage ? 1.2 : 1.6);
    } else {
      if (aliveCount() < 4) for (const sx of [-1, 1]) spawnEnemy(room, 'nevron', clamp(ex + sx * 120, 60, W - 90), FY - EDEF.nevron.h);
      bossTxt(e, 'Mes Nevrons, à votre tour !', 1.4); e.t = BCD(1.8);
    }
  }
  e.dir = px > ex ? 1 : -1;
}
function drawPeintresseFx(e) {
  if (e.turn) { const k = e.turn === 'naru'; ctx.fillStyle = k ? '#7bed9f' : '#ff6b6b'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(k ? '⚔ TON TOUR' : '🛡 SON TOUR', cx(e), e.y + e.h + 18);
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(cx(e) - 30, e.y + e.h + 22, 60, 4); ctx.fillStyle = k ? '#7bed9f' : '#ff6b6b'; ctx.fillRect(cx(e) - 30, e.y + e.h + 22, 60 * clamp(e.turnT / 5, 0, 1), 4); }
  if (e.gom) { const on = e.gom.warn <= 0, a = on ? 0.9 : 0.25 + 0.25 * Math.sin(time * 18);
    ctx.fillStyle = `rgba(245,230,200,${a})`; ctx.fillRect(TILE, FY - 46, W - 2 * TILE, 46);
    ctx.fillStyle = on ? '#3d3046' : '#f5e6c8'; ctx.font = 'bold 14px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillText(on ? 'G O M M A G E' : '⬆ MONTE ⬆', W / 2, FY - 18); }
}

// === LE ZOMBIE DÉMOLISSEUR (Jour 7) : la nuit de la Horde ===
// Toutes phases : charge, saut, appel de la horde, et la BARRICADE (pieux qui coupent l'arène ; ses charges s'y fracassent).
// Phase 2 : lune de sang, la horde arrive par les bords, et ses charges contre le mur font s'effondrer une plateforme (rebâtie 9 s plus tard).
// Dernière phase : la bombe de son torse s'arme toutes les 5 s. Quand elle clignote vite, touche-la DE FACE et d'assez près (240 px) : elle lui saute dessus.
const DEMO_PLATS = [[14, 4, 6], [14, COLS - 10, 6], [11, 12, 8], [8, 8, 5], [8, COLS - 13, 5]]; // [ligne, colonne, longueur] : plateformes de l'arène
const ARENA_PLATS = DEMO_PLATS; // les plateformes de toute salle de boss
const onPlat = ([y, x, n]) => P.onGround && Math.abs(P.y + P.h - y * TILE) < 6 && cx(P) > x * TILE - 4 && cx(P) < (x + n) * TILE + 4; // Naru se tient sur cette plateforme
const nearPlats = () => ARENA_PLATS.slice().sort((a, b) => dist(cx(P), P.y + P.h, (a[1] + a[2] / 2) * TILE, a[0] * TILE) - dist(cx(P), P.y + P.h, (b[1] + b[2] / 2) * TILE, b[0] * TILE));
function arenaRestore() { // fin du combat : l'arène redevient normale (murs, plateformes vendues, plafond, gravité, glace…)
  moutonUnwall();
  for (const s of room.sold || []) if (!s.back) for (let k = 0; k < s.pl[2]; k++) room.grid[s.pl[0]][s.pl[1] + k] = 2;
  room.sold = []; room.burn = []; room.ceil = undefined; room.gravK = 1; room.ice = false; room.noise = 0;
}
function demoBreak(e) { // une plateforme s'effondre (de préférence celle où tu es, ou la plus proche)
  room.broken = room.broken || [];
  if (room.broken.length >= 2) return;
  const ok = DEMO_PLATS.filter(([y, x]) => room.grid[y][x] === 2);
  if (!ok.length) return;
  const pl = ok.sort((a, b) => Math.abs((a[1] + a[2] / 2) * TILE - cx(P)) + Math.abs(a[0] * TILE - (P.y + P.h)) - Math.abs((b[1] + b[2] / 2) * TILE - cx(P)) - Math.abs(b[0] * TILE - (P.y + P.h)))[0];
  const [y, x, n] = pl;
  for (let k = 0; k < n; k++) { room.grid[y][x + k] = 0; burst((x + k) * TILE + 16, y * TILE + 8, '#8a7a5a', 5, 160, 4); }
  room.broken.push({ y, x, n, t: 9 });
  floatText((x + n / 2) * TILE, y * TILE - 10, 'CRAC', '#c8a97e', 16); chat(pick(['la plateforme !!', 'il casse TOUT', 'le décor a pris cher']));
}
function demoRebuild(dt) {
  if (!room.broken) return;
  for (const b of room.broken) {
    b.t -= dt;
    if (b.t <= 0 && !rectHitP(b.x * TILE, b.y * TILE - 4, b.n * TILE, TILE + 4)) { for (let k = 0; k < b.n; k++) room.grid[b.y][b.x + k] = 2; b.done = true; floatText((b.x + b.n / 2) * TILE, b.y * TILE - 10, 'rebâtie', '#dfe6e9', 12); }
  }
  room.broken = room.broken.filter(b => !b.done);
}
function demoBarricade(e) { // deux murs de pieux de part et d'autre de Naru, 6 s
  const ptx = Math.floor(cx(P) / TILE), cols = [ptx - 4, ptx + 4].filter(tx => tx > 1 && tx < COLS - 2);
  room.barricades = room.barricades || [];
  for (const tx of cols) {
    if (Math.abs(tx * TILE + 16 - cx(e)) < e.w / 2 + 24) continue; // pas dans le boss
    if (room.grid[ROWS - 2][tx] || room.grid[ROWS - 3][tx]) continue;
    room.grid[ROWS - 2][tx] = 5; room.grid[ROWS - 3][tx] = 5; room.barricades.push({ tx, t: 6 });
    burst(tx * TILE + 16, FY - 30, '#a0734a', 10, 180, 4);
    for (const o of room.enemies) if (!o.dead && overlap(o, { x: tx * TILE, y: FY - 2 * TILE, w: TILE, h: 2 * TILE })) o.x += (cx(o) < tx * TILE + 16 ? -1 : 1) * TILE;
  }
  bossTxt(e, pick(['BARRICADE !', 'Jour 7, on se barricade', 'TU RESTES LÀ']), 1.2);
}
function demoUnbar(tx) { for (const y of [ROWS - 2, ROWS - 3]) if (room.grid[y][tx] === 5) room.grid[y][tx] = 0; burst(tx * TILE + 16, FY - 30, '#a0734a', 14, 220, 4); }
function demoBarTick(dt) {
  if (!room.barricades) return;
  for (const b of room.barricades) { b.t -= dt; if (b.t <= 0) { demoUnbar(b.tx); b.done = true; } }
  room.barricades = room.barricades.filter(b => !b.done);
}
function demoBomb(e, byNaru) { // la bombe explose : naturellement (5 s) ou parce que Naru l'a touchée au bon moment
  const ex = cx(e);
  e.bomb = 5; burst(ex, cy(e), '#ff9f43', 40, 360, 6); shake = 14; rumble(300, 0.8);
  if (dist(ex, cy(e), cx(P), cy(P)) < 130) damagePlayer(2, ex);
  for (const o of room.enemies) if (!o.boss && !o.dead && dist(cx(o), cy(o), ex, cy(e)) < 130) hurtEnemy(o, 99, 0, false, true); // la bombe fait aussi le ménage dans la horde
  floatText(ex, e.y - 20, 'BOUM', '#ff9f43', 20);
  if (byNaru) {
    e.hp -= e.maxHp * 0.1; e.flash = 0.3; e.st = 'stun'; e.t = 1.8; e.vx = 0;
    floatText(ex, e.y - 46, 'DANS LA BOMBE ! −10 %', '#ffd93d', 16); bossTxt(e, 'Aïe. Ça, c\'était MA bombe.', 1.5);
    chat(pick(['HEADSHOT DANS LA BOMBE', 'il s\'est fait sauter KEKW', 'le point faible !!']), 'Foxyes');
    if (e.hp <= 0) killEnemy(e);
  }
}
function bossDemolisseur(e, dt, F) {
  const ph = bossPhase(e, ['Jour 6', 'Lune de sang', 'Il a peur ? Non.']), px = cx(P), ex = cx(e), rage = ph >= 2;
  demoRebuild(dt); demoBarTick(dt);
  if (ph >= 2 && !e.blood) { e.blood = true; bossTxt(e, 'LA HORDE ARRIVE', 1.8); chat('LUNE DE SANG', 'Foxyes'); }
  if (ph >= lastPh() && !e.raged) { e.raged = true; e.bomb = 3; bossTxt(e, 'BIP… BIP…', 2); chat('il a une bombe sur le torse ??', 'Foxyes'); chat('vise la bombe quand elle clignote !', 'Klorokin'); }
  if (e.blood && (e.hordeT = (e.hordeT ?? 2) - dt) <= 0) { // la horde : des zombies par les bords
    e.hordeT = BCD(4.5);
    if (aliveCount('zombie') < 4) { const x = pick([40, W - 70]); const z = spawnEnemy(room, pick(['zombie', 'zombie', 'chienz']), x, FY - 34); if (z) z.dir = x < W / 2 ? 1 : -1; }
  }
  if (e.raged) { e.bomb -= dt; if (e.bomb <= 0) demoBomb(e, false); }
  if (e.st === 'idle') {
    e.dir = Math.sign(px - ex) || 1; e.vx += (e.dir * 60 - e.vx) * 3 * dt;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.35) { e.st = 'tele'; e.t = 0.6; bossTxt(e, pick(['GRAAAAH', 'J\'AI PEUR ?! MOI ?!'])); }
      else if (r < 0.6) { e.st = 'air'; e.vy = -700; e.vx = clamp((px - ex) * 1.1, -360, 360); bossTxt(e, 'OK JE DÉGAGE… SUR TOI !'); }
      else if (r < 0.8 || (room.barricades && room.barricades.length)) { if (aliveCount() < 5) for (const sx of [-1, 1]) spawnEnemy(room, 'zombie', clamp(ex + sx * 70, 60, W - 90), e.y + e.h - EDEF.zombie.h); bossTxt(e, 'LA HORDE !'); e.t = BCD(rage ? 1.4 : 2); }
      else { demoBarricade(e); e.t = BCD(rage ? 1.2 : 1.6); }
    }
  } else if (e.st === 'tele') { e.vx = 0; if (e.t <= 0) { e.st = 'charge'; e.t = 2.2; } }
  else if (e.st === 'charge') { e.vx = e.dir * (rage ? 560 : 470); if (Math.random() < 0.5) particles.push({ x: e.dir > 0 ? e.x : e.x + e.w, y: e.y + e.h - 4, vx: -e.dir * 80, vy: -40, life: .3, max: .3, col: '#8a7a5a', size: 5 }); }
  else if (e.st === 'stun') { e.vx = 0; if (e.t <= 0) { e.st = 'idle'; e.t = 0.6; } }
  moveBody(e, dt, F.grav);
  if (e.st === 'charge' && (e.hitWall || e.t <= 0)) {
    const bar = e.hitWall && room.barricades && room.barricades.find(b => Math.abs(b.tx * TILE + 16 - (e.dir > 0 ? e.x + e.w : e.x)) < TILE * 1.5);
    e.st = 'stun'; e.t = bar ? 1.6 : 1; shake = 12;
    if (bar) { demoUnbar(bar.tx); bar.t = 0; bossTxt(e, 'Aïe. Des pieux.', 1); floatText(ex, e.y - 30, 'il s\'est empalé !', '#ffd93d', 13); } // la barricade l'arrête net : il reste sonné plus longtemps
    else {
      bossTxt(e, 'Aïe.', 0.8);
      for (let k = 0; k < (rage ? 6 : 4); k++) ebullets.push({ x: rand(60, W - 60), y: TILE + 10, vx: 0, vy: 60, r: 9, kind: 'debris', life: 4, g: 700, rot: 0, wait: 0.4 + k * 0.15 });
      if (rage && e.hitWall) demoBreak(e); // lune de sang : le choc fait s'effondrer une plateforme
    }
  }
  if (e.st === 'air' && e.onGround) { e.st = 'idle'; e.t = BCD(rage ? 0.8 : 1.1); shake = 10; groundWaves(e); }
}
function drawDemolisseurFx(e) {
  if (!e.blood) return;
  ctx.fillStyle = 'rgba(140,0,0,.16)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#c0392b'; ctx.shadowColor = '#ff4757'; ctx.shadowBlur = 24; ctx.beginPath(); ctx.arc(W - 110, 85, 28, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
}

// === MONSIEUR POOORC (Stardoux) : les saisons ===
// Le lard le protège : il ne prend des coups que SONNÉ, après une charge dans un mur. Saute par-dessus quand il charge !
// Les phases sont des saisons : Printemps, Été (les slimes de la ferme), Automne (il recharge aussitôt).
function bossPooorc(e, dt, F) {
  const ph = bossPhase(e, ['Printemps', 'Été', 'Hiver : ça glisse']), px = cx(P), ex = cx(e), rage = ph >= 2;
  if (!e.init) { e.init = true; floatText(ex, e.y - 40, 'Fais-le charger dans un mur !', '#ffd93d', 14); }
  if (e.phaseNew && ph === 2) { bossTxt(e, 'C\'est l\'été. Les slimes sortent.', 1.8); chat('la saison des slimes', 'Valentin'); }
  if (e.phaseNew && ph === 3) { bossTxt(e, 'L\'hiver. Tout gèle. Même toi.', 1.8); room.ice = true; floatText(W / 2, 100, '❄️ Le sol gèle : tu glisses (lui aussi)', '#dff9fb', 15); chat('ÇA GLISSE', 'Valentin'); }
  if (ph >= 3) room.ice = true;
  if (e.st === 'idle') {
    e.vx *= room.ice ? 0.98 : 0.85; e.dir = Math.sign(px - ex) || 1;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.55) { e.st = 'tele'; e.t = 0.7; bossTxt(e, pick(['On m\'appelle MONSIEUR POOORC !', 'GROUIIIK !']), 1.3); }
      else if (r < 0.8) {
        const n = rage ? 3 : 2;
        for (let i = 0; i < n; i++) ebullets.push({ x: ex, y: e.y + e.h - 14, vx: e.dir * (200 + i * 80), vy: -250 - i * 90, r: 11, kind: 'cheese', life: 4, g: 900, rot: 0 });
        if (ph >= 3) bossRain('snow', Math.round(6 * BK()), { r: 8 }); // boules de neige
        bossTxt(e, 'Vous avez volé du fromage ?', 1.4); e.t = BCD(rage ? 1 : 1.4);
      } else if (r < 0.9 && ph >= 2) { if (!bossSummon(e, 'slime', 2, 'Les slimes de la ferme !', 5)) bossRain('egg', 8, { r: 7 }); e.t = BCD(1.6); }
      else { e.st = 'air'; e.vy = -720; e.vx = clamp((px - ex) * 1.1, -380, 380); bossTxt(e, 'Pour 31 euros ?!'); }
    }
  } else if (e.st === 'tele') { e.vx = 0; if (e.t <= 0) { e.st = 'charge'; e.t = 2.5; } }
  else if (e.st === 'charge') { e.vx = e.dir * (rage ? 620 : 520); if (Math.random() < 0.6) particles.push({ x: e.dir > 0 ? e.x : e.x + e.w, y: e.y + e.h - 4, vx: -e.dir * 80, vy: -40, life: .3, max: .3, col: '#a1887f', size: 5 }); }
  else if (e.st === 'stun') { e.vx = room.ice ? e.vx * 0.97 : 0; if (e.t <= 0) { e.st = 'idle'; e.t = 0.8; } } // sur la glace, il repart en glissant, sonné
  moveBody(e, dt, F.grav);
  if (e.st === 'charge' && e.hitWall) {
    e.st = 'stun'; e.t = 2.3; shake = 14; bossTxt(e, room.ice ? 'Aïe. *glisse en tournant*' : 'Aïe. *voit des étoiles*', 1.2); if (room.ice) e.vx = -e.dir * 300;
    floatText(cx(e), e.y - 30, 'SONNÉ : TAPE !', '#7bed9f', 15); chat(pick(['TAPE-LE', 'il s\'est pris la clôture', 'MAINTENANT']));
    for (let k = 0; k < (rage ? 7 : 5); k++) ebullets.push({ x: rand(60, W - 60), y: TILE + 10, vx: 0, vy: 60, r: 9, kind: 'debris', life: 4, g: 700, rot: 0, wait: 0.4 + k * 0.15 });
  } else if (e.st === 'charge' && e.t <= 0) { e.st = 'idle'; e.t = 0.8; }
  if (e.st === 'air' && e.onGround) { e.st = 'idle'; e.t = BCD(rage ? 0.7 : 1); shake = 10; groundWaves(e, 300); }
  pooorcGuard(e);
}
function pooorcGuard(e) { const st = e.st === 'stun'; e.immune = st ? null : 'GROUIK ! Le lard protège (fais-le charger dans un mur)'; e.vulnK = st ? 1.3 : null; }
function drawPooorcFx(e) {
  ctx.font = '18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(['🌸', '☀️', '❄️'][(e.phase || 1) - 1], cx(e) + 34, e.y - 8);
  if (room.ice) { // sol et plateformes gelés, neige qui tombe
    ctx.fillStyle = 'rgba(223,249,251,.55)'; ctx.fillRect(TILE, FY - 3, W - 2 * TILE, 5); for (const [y, x, n] of ARENA_PLATS) if (room.grid[y][x] === 2) ctx.fillRect(x * TILE, y * TILE - 2, n * TILE, 4);
    ctx.fillStyle = 'rgba(255,255,255,.8)'; for (let k = 0; k < 40; k++) { const sx = (k * 97 + Math.sin(time + k) * 20) % W, sy = (k * 53 + time * (30 + k % 5 * 8)) % (FY - TILE) + TILE; ctx.fillRect(sx, sy, 2, 2); }
  }
}

// === LA FAUCHEUSE (les Zims 4) : la piscine sans échelle ===
// Phase 2 : la salle se remplit comme une piscine sans échelle : reste sur les plateformes. Phase 3 : le four est en feu.
function bossFaucheuse(e, dt) {
  const ph = bossPhase(e, ['Ding dong', 'Piscine sans échelle', 'La maison brûle']), px = cx(P), py = cy(P), ex = cx(e), ey = cy(e), rage = ph >= 2;
  if (e.tx === undefined) { e.tx = e.x; e.ty = e.y; }
  if (ph >= 2 && e.poolT === undefined) { e.poolT = 1.5; bossTxt(e, 'On a retiré l\'échelle…', 1.8); chat('PAS LA PISCINE', 'cocoline99'); }
  if (e.phaseNew && ph === 3) { if (aliveCount() < 6) for (let k = 0; k < 2; k++) spawnEnemy(room, 'incendie', rand(80, W - 120), FY - EDEF.incendie.h); bossTxt(e, 'Qui a laissé le four allumé ?', 1.8); chat('LE FEU LE FEU', 'Valentin'); floatText(W / 2, 100, 'Le feu prend sur les plateformes… et l\'eau monte toujours', '#ff9f43', 14); e.fireT = 1; }
  if (ph >= 3) faucheuseFire(e, dt);
  if (ph >= 2 && !e.pool && (e.poolT -= dt) <= 0) { e.pool = { warn: 1.6, on: 4.5 }; floatText(W / 2, FY - 70, 'L\'EAU MONTE : sur les plateformes !', '#74b9ff', 14); }
  if (e.pool) {
    if (e.pool.warn > 0) e.pool.warn -= dt;
    else { e.pool.on -= dt; if (P.y + P.h > FY - 50 && (P.poolCd = (P.poolCd || 0) - dt) <= 0) { P.poolCd = 1.1; damagePlayer(1, undefined, true); floatText(px, P.y - 30, 'TON ZIM SE NOIE', '#74b9ff', 14); } if (e.pool.on <= 0) { e.pool = null; e.poolT = BCD(9); } }
  }
  e.x += (e.tx - e.x) * 1.4 * dt; e.y += (e.ty - e.y) * 1.4 * dt + Math.sin(e.anim * 2.5) * 0.4;
  if (e.t <= 0) {
    const r = Math.random();
    if (r < 0.4) {
      for (let k = 0; k < (rage ? 3 : 2); k++) { const a = Math.atan2(py - ey, px - ex) + (k - 0.5) * 0.8; ebullets.push({ x: ex, y: ey, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, r: 11, kind: 'scythe', life: 4.5, g: 0, rot: 0 }); }
      bossTxt(e, pick(['Ton heure est venue.', 'Ding dong !'])); e.t = BCD(rage ? 1.4 : 1.9);
    } else if (r < 0.7) {
      if (ph >= 3) { bossRing(e, 'ember', Math.round(10 * BK()), 180, { r: 5 }); bossTxt(e, 'Ça sent le brûlé…', 1.2); }
      else { beamAt(py, 'P I S C I N E   S A N S   É C H E L L E', '0,140,255', 'rgba(40,150,255,.92)', '#fff'); bossTxt(e, 'On a retiré l\'échelle…', 1.3); }
      e.t = BCD(rage ? 1.3 : 1.8);
    } else {
      if (aliveCount() < 5) for (let k = 0; k < 2; k++) spawnEnemy(room, 'fantomesim', clamp(ex + rand(-80, 80), 60, W - 90), clamp(ey + 40, 60, H - 120));
      bossTxt(e, 'Relevez-vous, mes Zims !', 1.3); e.t = BCD(2.2);
    }
    e.tx = rand(80, W - 140); e.ty = rand(60, 230);
  }
  e.dir = px > ex ? 1 : -1;
}
function faucheuseFire(e, dt) { // phase 3 : les plateformes prennent feu (fumée, puis flammes 5,5 s) ; avec la piscine en bas, il faut trouver où se poser
  room.burn = room.burn || [];
  for (const b of room.burn) {
    if (b.warn > 0) b.warn -= dt;
    else { b.t -= dt; if (onPlat(b.pl) && (P.fireCd2 = (P.fireCd2 || 0) - dt) <= 0) { P.fireCd2 = 0.9; damagePlayer(1, cx(P), true); floatText(cx(P), P.y - 30, 'ÇA BRÛLE', '#ff9f43', 13); } }
  }
  room.burn = room.burn.filter(b => b.t > 0);
  if ((e.fireT -= dt) > 0 || room.burn.length >= 2) return;
  e.fireT = BCD(4.5);
  const pl = nearPlats().filter(q => !room.burn.some(b => b.pl === q))[Math.random() < 0.6 ? 0 : 1];
  if (pl) { room.burn.push({ pl, warn: 1.1, t: 5.5 }); bossTxt(e, pick(['Ça sent le brûlé…', 'Le feu prend !', 'Appelle les pompiers. Ah non.']), 1.1); }
}
function drawFaucheuseFire() {
  for (const b of room.burn || []) {
    const [y, x, n] = b.pl, py = y * TILE;
    for (let k = 0; k < n * 3; k++) {
      const fx = x * TILE + 5 + k * 10, h = b.warn > 0 ? 0 : 12 + Math.abs(Math.sin(time * 9 + k * 1.7)) * 16;
      if (b.warn > 0) { ctx.fillStyle = `rgba(90,90,90,${0.3 + 0.2 * Math.sin(time * 6 + k)})`; ctx.beginPath(); ctx.arc(fx, py - 8 - ((time * 30 + k * 7) % 20), 5, 0, 7); ctx.fill(); continue; }
      ctx.fillStyle = k % 2 ? '#ff7b25' : '#ffd93d'; ctx.beginPath(); ctx.moveTo(fx - 5, py); ctx.quadraticCurveTo(fx, py - h * 1.3, fx + 5, py); ctx.fill();
    }
  }
}
function drawFaucheuseFx(e) {
  drawFaucheuseFire();
  if (!e.pool) return;
  const on = e.pool.warn <= 0, h = on ? Math.min(50, (4.5 - e.pool.on) * 120 + 10) : 6 + Math.sin(time * 10) * 3;
  ctx.fillStyle = on ? 'rgba(40,150,255,.55)' : 'rgba(40,150,255,.3)'; ctx.fillRect(TILE, FY - h, W - 2 * TILE, h);
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 2; ctx.beginPath(); for (let x = TILE; x < W - TILE; x += 20) ctx.lineTo(x, FY - h + Math.sin(time * 4 + x * 0.05) * 3); ctx.stroke();
  if (on) { ctx.fillStyle = '#fff'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('PISCINE SANS ÉCHELLE', W / 2, FY - h + 18); }
}

// === LE PHARAON (Tomb Raideur) : les vases canopes ===
// Il est scellé dans son sarcophage : rien ne le touche. Allume tous les vases (touche-les) pour l'ouvrir quelques secondes.
// Phase 2 : des fléchettes sortent des murs. Phase 3 : éboulement, et chaque vase allumé réveille quelque chose.
function pharaonVases(e) {
  const n = e.phase >= 2 ? 4 : 3;
  e.vases = shuffle(BOSS_SPOTS.filter(s => e.phase < 3 || s[1] >= 11)).slice(0, n).map(s => Object.assign(spotPx(s), { lit: false }));
}
function bossPharaon(e, dt, F) {
  const ph = bossPhase(e, ['Le sceau des canopes', 'Pièges à fléchettes', 'Le plafond descend']), px = cx(P), py = cy(P), ex = cx(e), rage = ph >= 2;
  if (!e.vases) { pharaonVases(e); e.openT = 0; floatText(W / 2, 90, 'Allume les vases canopes pour ouvrir le sarcophage', '#ffd93d', 14); }
  if (e.phaseNew) { bossTxt(e, ph === 2 ? 'Mes pièges ! Ils marchent encore !' : 'Que le tombeau s\'écroule !', 1.8); if (ph === 3) { room.ceil = TILE; floatText(W / 2, 100, 'Le plafond descend : chaque vase allumé le fait remonter', '#ffd93d', 14); chat('LE PLAFOND BOUGE', 'Saucisson Normand'); } }
  if (ph >= 3) { // le plafond à pics descend ; il remonte à chaque vase allumé et quand le sarcophage s'ouvre
    room.ceil = Math.min(9 * TILE + 12, (room.ceil ?? TILE) + (e.openT > 0 ? -60 : 11) * dt); room.ceil = Math.max(TILE, room.ceil);
    if (P.y < room.ceil) { P.y = room.ceil; if (P.vy < 0) P.vy = 80; if ((P.ceilCd = (P.ceilCd || 0) - dt) <= 0) { P.ceilCd = 1; damagePlayer(1, cx(P), true); floatText(cx(P), P.y + 10, 'LE PLAFOND !', '#ffd93d', 13); } }
  }
  // les vases : on les allume en les touchant
  if (e.openT <= 0) for (const v of e.vases) if (!v.lit && rectHitP(v.x - 22, v.y - 36, 44, 36)) {
    v.lit = true; burst(v.x, v.y - 20, '#ffd93d', 12, 160, 3); floatText(v.x, v.y - 40, '🔥', '#ffd93d', 16);
    if (ph >= 3) { room.ceil = Math.max(TILE, (room.ceil ?? TILE) - 80); floatText(W / 2, (room.ceil || TILE) + 30, '▲ le plafond remonte', '#ffd93d', 12); }
    if (e.vases.every(q => q.lit)) {
      e.openT = 6; shake = 8; showBanner('LE SARCOPHAGE S\'OUVRE', 'Tape-le maintenant !', '#ffd93d', 1.6, true, true);
      bossTxt(e, 'Mon sarcophage !! incroyaaaaable', 1.6); chat(pick(['IL EST OUVERT', 'tape tape tape', 'Lara serait fière']));
    }
  }
  if (e.openT > 0) { e.openT -= dt; if (e.openT <= 0) { pharaonVases(e); bossTxt(e, 'Scellé. Encore.', 1.2); floatText(W / 2, 90, 'Les vases se sont rallumés… ailleurs', '#ffd93d', 13); } }
  e.immune = e.openT > 0 ? null : 'SCELLÉ : allume les vases !'; e.vulnK = e.openT > 0 ? 1.2 : null;
  // pièges à fléchettes : une rangée annoncée sort d'un mur
  if (ph >= 2 && (e.trapT = (e.trapT ?? 2.5) - dt) <= 0) {
    e.trapT = BCD(ph >= 3 ? 3.2 : 4); const ys = [FY - 16, 14 * TILE - 16, 11 * TILE - 16, 8 * TILE - 16], y = pick(ys), dir = Math.random() < 0.5 ? 1 : -1;
    e.traps = (e.traps || []).concat({ y, dir, t: 0.9 });
  }
  for (const t of e.traps || []) { t.t -= dt; if (t.t <= 0 && !t.done) { t.done = true; for (let k = 0; k < 3; k++) ebullets.push({ x: t.dir > 0 ? 36 : W - 36, y: t.y + (k - 1) * 6, vx: t.dir * (380 + k * 40), vy: 0, r: 5, kind: 'dart', life: 3, g: 0, rot: 0 }); } }
  e.traps = (e.traps || []).filter(t => !t.done);
  if (e.st === 'idle') {
    const want = Math.abs(px - ex) < 160 ? -1 : Math.abs(px - ex) > 340 ? 1 : 0;
    e.vx += ((Math.sign(px - ex) || 1) * want * (e.openT > 0 ? 40 : 120) - e.vx) * 3 * dt;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.28) { if (aliveCount('scarabee') < 8) for (let k = 0; k < 4; k++) spawnEnemy(room, 'scarabee', clamp(ex + rand(-40, 40), 40, W - 60), clamp(e.y + rand(-20, 20), 40, H - 80)); bossTxt(e, 'Mes scarabées !'); e.t = BCD(2); }
      else if (r < 0.55) { beamAt(py, 'M A L É D I C T I O N', '230,190,90', 'rgba(240,200,110,.95)', '#7a4a10'); if (rage) beamAt(py + (py > H / 2 ? -100 : 100), 'M A L É D I C T I O N', '230,190,90', 'rgba(240,200,110,.95)', '#7a4a10', 1.2); bossTxt(e, 'Malédiction !'); e.t = BCD(rage ? 1.3 : 1.7); }
      else if (r < 0.8) { if (ph >= 3) bossRain('debris', Math.round(5 * BK()), { y: (room.ceil || TILE) + 8 }); else lob(e, rage ? 5 : 3, 'ankh', { r: 9 }); bossTxt(e, ph >= 3 ? 'Le plafond ! incroyaaaaable' : 'incroyaaaaable'); e.t = BCD(rage ? 1 : 1.4); }
      else {
        if (aliveCount('rocher') < 2) { const sd = px > W / 2 ? 1 : -1, rk = spawnEnemy(room, 'rocher', sd > 0 ? 46 : W - 80, FY - EDEF.rocher.h - 2); rk.dir = sd; rk.vx = sd * 120; }
        bossTxt(e, 'Attention au rocher !', 1.3); e.t = BCD(2); chat('LE ROCHER', 'Saucisson Normand');
      }
    }
  }
  moveBody(e, dt, F.grav);
  e.dir = Math.sign(px - ex) || 1;
}
function drawPharaonFx(e) {
  if (room.ceil > TILE) { // le plafond à pics
    const y = room.ceil; ctx.fillStyle = '#6b5a3a'; ctx.fillRect(TILE, TILE, W - 2 * TILE, y - TILE); ctx.fillStyle = '#5a4a2e'; for (let yy = TILE + 14; yy < y - 4; yy += 22) ctx.fillRect(TILE, yy, W - 2 * TILE, 3);
    ctx.fillStyle = '#c8a86b'; for (let x = TILE; x < W - TILE; x += 16) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 8, y + 12); ctx.lineTo(x + 16, y); ctx.fill(); }
  }
  for (const v of e.vases || []) { // vase canope : tête de chacal, flamme quand il est allumé
    ctx.fillStyle = '#c8a86b'; ctx.beginPath(); ctx.moveTo(v.x - 10, v.y); ctx.quadraticCurveTo(v.x - 15, v.y - 16, v.x - 8, v.y - 24); ctx.lineTo(v.x + 8, v.y - 24); ctx.quadraticCurveTo(v.x + 15, v.y - 16, v.x + 10, v.y); ctx.fill();
    ctx.fillStyle = '#1e3799'; ctx.fillRect(v.x - 9, v.y - 16, 18, 3);
    ctx.fillStyle = '#2d3436'; ctx.beginPath(); ctx.moveTo(v.x - 7, v.y - 24); ctx.lineTo(v.x - 5, v.y - 34); ctx.lineTo(v.x, v.y - 27); ctx.lineTo(v.x + 5, v.y - 34); ctx.lineTo(v.x + 7, v.y - 24); ctx.fill();
    if (v.lit) { ctx.fillStyle = `rgba(255,${180 + Math.sin(time * 20) * 40},60,.95)`; ctx.beginPath(); ctx.ellipse(v.x, v.y - 42 + Math.sin(time * 14) * 2, 5, 9, 0, 0, 7); ctx.fill(); }
    else if (e.openT <= 0) { ctx.strokeStyle = `rgba(255,217,61,${0.4 + 0.4 * Math.sin(time * 5)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(v.x, v.y - 18, 22, 0, 7); ctx.stroke(); }
  }
  for (const t of e.traps || []) { ctx.fillStyle = `rgba(255,71,87,${0.5 + 0.5 * Math.sin(time * 20)})`; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(t.dir > 0 ? '⇢' : '⇠', t.dir > 0 ? 48 : W - 48, t.y + 6); }
}
function drawSarcophage(e) { // par-dessus le pharaon tant qu'il est scellé ; ouvert, le couvercle est posé à côté
  const x = cx(e), top = e.y - 6, h = e.h + 6;
  if (e.openT > 0) { ctx.save(); ctx.translate(x - e.dir * 40, e.y + e.h); ctx.rotate(-e.dir * 0.25); ctx.fillStyle = '#d4a017'; ctx.fillRect(-14, -h, 28, h); ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('OUVERT ' + Math.ceil(e.openT), x, e.y - 14); return; }
  ctx.fillStyle = '#d4a017'; ctx.beginPath(); ctx.roundRect(x - 21, top, 42, h, 12); ctx.fill();
  ctx.fillStyle = '#1e3799'; for (let k = 0; k < 5; k++) ctx.fillRect(x - 17, top + 26 + k * 8, 34, 3);
  ctx.fillStyle = '#f5d76e'; ctx.beginPath(); ctx.arc(x, top + 14, 10, 0, 7); ctx.fill(); ctx.fillStyle = '#111'; ctx.fillRect(x - 6, top + 12, 4, 2); ctx.fillRect(x + 2, top + 12, 4, 2);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('🔒 ' + (e.vases || []).filter(v => v.lit).length + '/' + (e.vases || []).length, x, top - 6);
}

// === LE REX ALPHA ET SON PTÉRO (ARK) : un duo ===
// Deux boss. Le ptéro tombe en premier : le Rex devient fou de rage. Le Rex tombe en premier : il est K.O. et le ptéro
// vient lui donner des baies ; abats le ptéro avant qu'il ne le relève.
function duoFall(e, mate) { // un des deux tombe alors que l'autre tient encore
  if (e.type === 'calendrier' || e.type === 'braqueuse') { braqFall(e, mate); return; }
  if (e.type === 'rex') {
    e.down = true; e.hp = 1; e.intangible = true; e.burnT = 0; e.vx = 0; e.st = 'down'; e.downT = 9; e.revives = (e.revives || 0) + 1;
    showBanner('LE REX EST K.O.', 'Abats le ptéro avant qu\'il ne le relève avec ses baies !', '#ffd93d', 2.5, true, true); chat(pick(['le ptéro va le soigner !!', 'VISE LE PTÉRO', 'taux d\'apprivoisement : 0 %']));
  } else {
    e.dead = true; kills++; gainXp(10); burst(cx(e), cy(e), '#e17055', 30, 300, 5); shake = 12;
    mate.alone = true; bossTxt(mate, 'MON PTÉRO… C\'EST NUUUUL !', 2); showBanner('LE PTÉRO EST TOMBÉ', 'Le Rex devient fou de rage.', '#ffd93d', 2.5, true, true); chat('il est vénère maintenant', 'Valentin');
  }
}
function bossRex(e, dt, F) {
  if (e.carried) { // porté par le ptéro
    if (!room.enemies.some(o => o.type === 'pteroAlpha' && !o.dead && o.st === 'lift')) { e.carried = false; e.st = 'air'; e.vy = 200; e.intangible = false; }
    else { e.vx = e.vy = 0; return; }
  }
  if (e.down) { // K.O. : il attend les baies du ptéro
    e.vx = 0; moveBody(e, dt, F.grav); e.downT -= dt;
    if (e.downT <= 0) {
      e.down = false; e.intangible = false; e.hp = e.maxHp * (e.revives > 1 ? 0.2 : 0.35); e.st = 'idle'; e.t = 1; shake = 12;
      bossTxt(e, 'RAAAAWR (merci les baies)', 1.6); showBanner('LE REX SE RELÈVE', '', '#ff5c5c', 1.6, true, true); groundWaves(e, 360);
    }
    return;
  }
  const ph = bossPhase(e, ['Le Rex alpha', 'La tribu', 'Taux d\'apprivoisement : 0 %']), px = cx(P), ex = cx(e), rage = ph >= 2, k = e.alone ? 1.3 : 1;
  if (e.phaseNew && ph === 2) bossTxt(e, 'Ma tribu arrive. Kik kik.', 1.6);
  if (e.st === 'idle') {
    e.vx *= 0.85; e.dir = Math.sign(px - ex) || 1;
    if (e.t <= 0) {
      const r = Math.random();
      if (r < 0.4) { e.st = 'tele'; e.t = 0.75 / k; bossTxt(e, 'RAAAAWR'); } // 11/12/2026 : préparation de la charge 0,6 → 0,75 s
      else if (r < 0.62) { room.hazards.push({ kind: 'onde', x: ex, y: cy(e), r: 10, max: 320, hit: false, col: '#ffd93d', txt: 'RAWR', slow: 1.4, icon: '😱', msg: 'Pétrifié de peur !' }); shake = 12; bossTxt(e, 'ROOOAAAR', 1.3); e.t = BCD(rage ? 1 : 1.4) / k; }
      else if (r < 0.85) { e.st = 'air'; e.vy = -680; e.vx = clamp((px - ex) * 1.1, -320, 320); bossTxt(e, 'C\'EST NUUUUL'); }
      else { if (aliveCount() < 6) for (let i = 0; i < (ph >= 2 ? 3 : 2); i++) spawnEnemy(room, ph >= 2 && i === 0 ? 'raptor' : 'compy', clamp(ex + rand(-80, 80), 60, W - 90), FY - EDEF.compy.h - 2); bossTxt(e, 'Kik kik ?', 1); e.t = BCD(1.6); }
    }
  } else if (e.st === 'tele') { e.vx = 0; if (e.t <= 0) { e.st = 'charge'; e.t = 2.3; } }
  else if (e.st === 'charge') { e.vx = e.dir * (rage ? 540 : 460) * (e.alone ? 1.15 : 1); /* 11/12/2026 : 640/540 → 540/460, trop rapide */ if (Math.random() < 0.6) particles.push({ x: e.dir > 0 ? e.x : e.x + e.w, y: e.y + e.h - 4, vx: -e.dir * 80, vy: -40, life: .3, max: .3, col: '#6d4c41', size: 5 }); }
  else if (e.st === 'stun') { e.vx = 0; if (e.t <= 0) { e.st = 'idle'; e.t = 0.6; } }
  moveBody(e, dt, F.grav);
  if (e.st === 'charge' && (e.hitWall || e.t <= 0)) {
    e.st = 'stun'; e.t = 1.1; shake = 14; bossTxt(e, 'Aïe.', 0.8);
    for (let i = 0; i < (rage ? 7 : 5); i++) ebullets.push({ x: rand(60, W - 60), y: TILE + 10, vx: 0, vy: 60, r: 9, kind: 'rock', life: 4, g: 700, rot: 0, wait: 0.4 + i * 0.15 });
  }
  if (e.st === 'air' && e.onGround) { e.st = 'idle'; e.t = BCD(rage ? 0.7 : 1) / k; shake = 12; groundWaves(e, 330); }
}
function drawPteroFx(e) { // la cible du Rex largué
  if (e.st !== 'lift') return;
  const x = cx(e), a = 0.5 + 0.4 * Math.sin(time * 16); ctx.strokeStyle = `rgba(255,71,87,${a})`; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(x, FY - 3, 46, 9, 0, 0, 7); ctx.stroke();
  ctx.fillStyle = `rgba(255,71,87,${a})`; ctx.font = 'bold 12px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('REX EN APPROCHE', x, FY - 18);
}
function pteroRelease(e) { if (e.carry > 0 || e.st === 'carry') { e.carry = 0; P.vy = 120; bossTxt(e, 'Oups. KRAA.', 0.8); } }
function bossPtero(e, dt) {
  const ph = bossPhase(e, ['Le ptéro de la tribu', 'Livraison express', 'Il ne te lâche plus']), px = cx(P), py = cy(P);
  if (!e.init) { e.init = true; e.st = 'fly'; e.t = 2.2; }
  const rex = room.enemies.find(o => o.type === 'rex' && !o.dead);
  e.vulnK = null;
  if (rex && rex.down) { // il va donner des baies au Rex
    if (e.st === 'carry') pteroRelease(e);
    if (e.st !== 'heal') { e.st = 'heal'; bossTxt(e, 'KRAA ! (des baies !)', 1.2); }
    const tx = cx(rex) + (cx(rex) < W / 2 ? 70 : -70), ty = FY - e.h / 2 - 4;
    phaseToward(e, tx, ty, 280, dt); e.vulnK = 1.4;
    if (dist(cx(e), cy(e), tx, ty) < 30 && Math.random() < dt * 2.5) floatText(cx(e), e.y - 10, '🫐', '#a29bfe', 14, 0.7);
    return;
  }
  if (e.st === 'heal') { e.st = 'fly'; e.t = 1.2; }
  if ((ph >= 3 || (rex && rex.phase >= 3)) && rex && !rex.down && e.st === 'fly' && (e.dropT = (e.dropT ?? 2.5) - dt) <= 0 && (rex.onGround || rex.st === 'idle')) { e.st = 'grab'; e.t = 2.5; bossTxt(e, 'KRAA ! (je prends le Rex)', 1.2); chat('il va le LÂCHER SUR TOI', 'Valentin'); }
  if (e.st === 'grab') { // il va chercher le Rex…
    if (!rex || rex.down) { e.st = 'fly'; e.t = 1; }
    else { phaseToward(e, cx(rex), rex.y - e.h / 2, 300, dt); if (dist(cx(e), cy(e), cx(rex), rex.y - e.h / 2) < 30 || e.t <= 0) { e.st = 'lift'; e.t = 1.7; rex.carried = true; rex.st = 'idle'; } }
    e.x = clamp(e.x, 32, W - 32 - e.w); e.y = clamp(e.y, 50, FY - e.h); return;
  }
  if (e.st === 'lift') { // … le monte au-dessus de Naru (une cible au sol le suit) …
    e.x += clamp(px - cx(e), -1, 1) * 195 * dt; e.y += (60 - e.y) * 2.5 * dt; e.dir = px > cx(e) ? 1 : -1; e.vulnK = 1.3;
    if (rex) { rex.x = clamp(cx(e) - rex.w / 2, 32, W - 32 - rex.w); rex.y = e.y + e.h - 6; }
    if (e.t <= 0 || !rex || rex.dead) { // … et le lâche
      if (rex && !rex.dead) { rex.carried = false; rex.st = 'air'; rex.vy = 260; rex.vx = 0; bossTxt(rex, 'LIVRAISON DE REX', 1.2); }
      e.st = 'fly'; e.t = BCD(1.2); e.dropT = BCD(9);
    }
    e.x = clamp(e.x, 32, W - 32 - e.w); e.y = clamp(e.y, 50, FY - e.h); return;
  }
  switch (e.st) {
    case 'fly': {
      const tx = clamp(px + Math.sin(e.anim * 0.7) * 200, 60, W - 60), ty = 110 + Math.sin(e.anim * 1.3) * 20;
      e.x += clamp(tx - cx(e), -1, 1) * 160 * dt; e.y += clamp(ty - cy(e), -1, 1) * 105 * dt; e.dir = px > cx(e) ? 1 : -1; // 11/12/2026 : ptéro ralenti (190 → 160, piqué 520 → 440)
      if (e.t <= 0) {
        const r = Math.random();
        if (r < (ph >= 2 ? 0.45 : 0.35)) { e.st = 'aim'; e.t = 0.75; bossTxt(e, 'KRAAA !', 0.8); }
        else if (r < 0.75) { const n = Math.round((ph >= 2 ? 4 : 3) * BK()); for (let i = 0; i < n; i++) ebullets.push({ x: cx(e) + (i - (n - 1) / 2) * 28, y: e.y + e.h, vx: 0, vy: 80, r: 8, kind: 'rock', life: 3, g: 800, rot: 0 }); bossTxt(e, 'Livraison de cailloux', 1); e.t = BCD(1.7); }
        else { bossFan(e, 'dart', Math.round(3 * BK()), 330); bossTxt(e, 'Plumes !', 0.8); e.t = BCD(1.5); }
      }
      break;
    }
    case 'aim': if (e.t <= 0) { const a = Math.atan2(py - cy(e), px - cx(e)); e.vx = Math.cos(a) * 440; e.vy = Math.sin(a) * 440; e.st = 'dive'; e.t = 1; } break;
    case 'dive':
      e.x += e.vx * dt; e.y += e.vy * dt;
      if (overlap(P, e) && !(P.inv > 0) && !(P.dashT > 0)) { damagePlayer(1, cx(e)); e.st = 'carry'; e.carry = ph >= 3 ? 1.3 : 0.9; e.vy = 0; bossTxt(e, 'Je t\'emmène !', 1); chat('il l\'emporte KEKW'); }
      else if (e.t <= 0 || e.y > FY - e.h - 4) { e.st = 'fly'; e.t = BCD(1.4); }
      break;
    case 'carry': // il emporte Naru en l'air, puis le lâche
      e.y -= 170 * dt; e.x += e.dir * 120 * dt; P.x = clamp(cx(e) - P.w / 2, 32, W - 32 - P.w); P.y = e.y + e.h; P.vx = 0; P.vy = 0; e.carry -= dt;
      if (e.carry <= 0 || e.y < 70) { pteroRelease(e); e.st = 'fly'; e.t = BCD(1.2); }
      break;
  }
  e.x = clamp(e.x, 32, W - 32 - e.w); e.y = clamp(e.y, 50, FY - e.h);
}
function drawPtero(e) {
  const x = cx(e), y = cy(e), flap = Math.sin(time * (e.st === 'dive' ? 4 : 10)) * 12;
  ctx.save(); ctx.translate(x, y); ctx.scale(e.dir, 1);
  ctx.fillStyle = '#a0522d'; ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-42, -8 - flap); ctx.lineTo(-30, 6); ctx.fill(); ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-2, -10 - flap); ctx.lineTo(30, -4 - flap * 0.6); ctx.lineTo(14, 6); ctx.fill();
  ctx.fillStyle = '#8b4513'; ctx.beginPath(); ctx.ellipse(0, 2, 16, 8, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#c0392b'; ctx.fillRect(-8, -6, 12, 5); // la selle de la tribu
  ctx.fillStyle = '#a0522d'; ctx.beginPath(); ctx.arc(18, -4, 7, 0, 7); ctx.fill();
  ctx.fillStyle = '#f9ca24'; ctx.beginPath(); ctx.moveTo(22, -6); ctx.lineTo(40, -2); ctx.lineTo(22, 0); ctx.fill();
  ctx.fillStyle = '#8b4513'; ctx.beginPath(); ctx.moveTo(14, -8); ctx.lineTo(4, -18); ctx.lineTo(18, -10); ctx.fill();
  ctx.fillStyle = '#111'; ctx.fillRect(19, -7, 2, 2);
  ctx.restore();
}

// ---------- LE POTICHAPON (déc. 2026) ----------
// Chaque partie commence sans arme : dans la salle de départ, une machine à capsules en forme de tête de potichat
// tourne toute seule et crache une arme au hasard parmi celles débloquées (commune, niveau 1), qui file droit dans
// les mains du perso.
const startPool = () => Object.keys(WEAPONS).filter(w => unlocked('weapon', w));
const GACHA_SPIN = 3.4, GACHA_FLY = 0.7; // ~4 s : le perso attend devant la machine (bloqué), deux punchlines tombent (11/12/2026 : essai à 2,4 s abandonné, pas le temps de lire)
// ce que raconte le Potichapon pendant qu'il tourne (deux au hasard par partie)
const GACHA_LINES = [
  'Insérez une pièce… ah non, c\'est offert.',
  'Ne secouez pas la machine. Elle mord.',
  'Taux de drop de la Manette : 100 %. Je rigole. Ou pas.',
  'Chargement de ton destin… 12 %…',
  'Ce gacha n\'est pas truqué. Il est « équilibré ».',
  'Ni repris, ni échangé, ni remboursé.',
  'Je consulte l\'horoscope de ton arme…',
  'Bouge pas, je cherche au fond. Y a des miettes.',
  'Cette capsule a été léchée par un potichat. Désolé.',
  'Tu veux le Katana ? Tout le monde veut le Katana.',
  'Pas de pity system. Juste de la pitié.',
  'J\'ai avalé une Meule de Comté, ça coince un peu.',
  'Ton arme arrive. En retard, comme Naru.',
  'Rien dans les mains, tout dans le potichat.',
  'Note-moi 5 étoiles sur l\'App Store, merci.',
  'Je tourne pour toi depuis 2019, tu sais.',
  'Bruits de machine : brrrr… clonk… miaou ?',
  'Le Yaourt à 1000 $ ? Il est périmé, laisse.',
  'Patience. C\'est le Nindô n°6.',
  'Interdit aux moins de 3 étages.',
  'Encore un tour… allez, un dernier… promis.',
  'Si c\'est nul, c\'est la faute du chat.',
];
function updateGacha(g, dt) {
  if (g.st === 'done') return;
  g.t += dt;
  if (g.st === 'spin' && g.t >= GACHA_SPIN) { g.st = 'fly'; g.t = 0; shake = 3; burst(g.x, g.y - 30, '#ffd93d', 14, 200, 3); chat(pick(['ALLEZ LE POTICHAPON', 'qu\'est-ce qu\'il va avoir ??', 'gacha time', 'pas la Manette pitié KEKW']), pick(['Julien', 'Lolaptite', 'VinsGecko', 'cocoline99'])); }
  else if (g.st === 'fly' && g.t >= GACHA_FLY) gachaGive(g);
}
function gachaGive(g) {
  if (g.st === 'done' || !P.unarmed) return;
  g.st = 'done'; P.unarmed = false;
  P.weapon = g.k; dropPals(g.k); P.rarity = 0; P.wpPerks = []; P.wpXp = 0; applyMastery();
  if (RS) RS.wp.push([g.k, 0, floorIdx + 1]);
  const wp = WEAPONS[g.k];
  showBanner(`${wp.icon} ${wp.name}`, `Potichapon : commune, niveau 1 — ${detailsHint()}`, '#dfe6e9', 2.8, false, true);
  burst(cx(P), cy(P), wp.col || '#fff', 22, 240, 4);
  if (Math.random() < 0.5) chat(pick(['on fait avec', 'ça va le faire', 'GL avec ça', 'le hasard a parlé']));
}
function drawGachaTalk(g) { // la machine papote pendant qu'elle tourne (dessiné par-dessus le décor)
  if (g.st === 'spin' && g.lines && g.t > 0.3) drawBubble(g.x, g.y - 172, g.lines[g.t < GACHA_SPIN / 2 + 0.15 ? 0 : 1], '#fff7d1');
}
function drawGacha(g) {
  const x = g.x, by = g.y, spin = g.st === 'spin', sh = spin ? Math.sin(time * 40) * 2 : 0;
  ctx.save(); ctx.translate(x + sh, by);
  // socle
  ctx.fillStyle = '#d63031'; ctx.beginPath(); ctx.roundRect(-34, -62, 68, 62, 6); ctx.fill();
  ctx.fillStyle = '#2d3436'; ctx.fillRect(-12, -26, 24, 14); // la trappe à capsules
  ctx.fillStyle = '#ffd93d'; ctx.font = 'bold 9px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText('1 ¤', 0, -42);
  // manivelle
  const a = spin ? time * 9 : 0; ctx.strokeStyle = '#b2bec3'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(26, -40); ctx.lineTo(26 + Math.cos(a) * 12, -40 + Math.sin(a) * 12); ctx.stroke();
  ctx.fillStyle = '#dfe6e9'; ctx.beginPath(); ctx.arc(26 + Math.cos(a) * 12, -40 + Math.sin(a) * 12, 4, 0, 7); ctx.fill();
  // dôme en tête de potichat, rempli de capsules
  ctx.fillStyle = '#f7a541'; ctx.beginPath(); ctx.moveTo(-30, -96); ctx.lineTo(-24, -126); ctx.lineTo(-8, -104); ctx.fill(); ctx.beginPath(); ctx.moveTo(30, -96); ctx.lineTo(24, -126); ctx.lineTo(8, -104); ctx.fill();
  ctx.fillStyle = 'rgba(200,235,255,.35)'; ctx.strokeStyle = '#f7a541'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, -86, 32, 0, 7); ctx.fill(); ctx.stroke();
  for (let i = 0; i < 9; i++) { const ca = i * 2.1 + (spin ? time * 6 : 0), cr = 8 + (i % 3) * 7; ctx.fillStyle = UCOL[i % UCOL.length]; ctx.beginPath(); ctx.arc(Math.cos(ca) * cr, -80 + Math.sin(ca) * cr * 0.7, 6, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-11, -94, 3, 0, 7); ctx.arc(11, -94, 3, 0, 7); ctx.fill(); // les yeux du potichat
  ctx.restore();
  ctx.font = 'bold 12px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffd93d'; ctx.fillText('POTICHAPON', x, by - 134);
  if (spin) { // les icônes défilent dans la vitrine, comme une machine à sous
    const ks = startPool(), k = ks[Math.floor(time * 12) % ks.length]; ctx.font = '18px sans-serif'; ctx.fillText(WEAPONS[k].icon, x, by - 150);
  } else if (g.st === 'fly') { // la capsule file vers le perso et s'ouvre
    const k = Math.min(1, g.t / GACHA_FLY), sx = x, sy = by - 20, tx = cx(P), ty = cy(P), px = sx + (tx - sx) * k, py = sy + (ty - sy) * k - Math.sin(k * Math.PI) * 90;
    ctx.fillStyle = '#ff6b9a'; ctx.beginPath(); ctx.arc(px, py, 9, Math.PI, 0); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI); ctx.fill();
    ctx.font = '16px sans-serif'; ctx.fillText(WEAPONS[g.k].icon, px, py - 14);
  }
}

// ---------- NIVEAUX DE L'OBJECTIF COMMUN (déc. 2026) ----------
// Neuf parodies débloquées par paliers (voir TIERS). Chaque troll a un comportement de base (ai) choisi
// parmi ceux du jeu, une allure (look : couleur, forme, accessoire) et ses répliques ; chaque boss a ses
// attaques et ses phrases. Le reste (salles, élites, boutique…) marche comme pour les autres niveaux.
// ai : walk (patrouille ; shoot = tir droit), charge, hop, dive (volant qui pique), float (volant qui tire),
//      lob (tir en cloche), turret (immobile, tir visé), sus (innocent… jusqu'à ce qu'on s'approche)
const KIT = {
  // --- La Lane du milieu (Predecessor) ---
  sbire:      { hp: 5, w: 20, h: 22, coin: 1, pack: 3, ai: 'walk', spd: 70, chase: true, look: { col: '#5dade2', shape: 'round', hat: '🪖' }, say: ['Pour la lane !', 'On push !', 'Last hit moi pas'] },
  sbireMage:  { hp: 7, w: 22, h: 26, coin: 2, ai: 'walk', spd: 40, shoot: { cd: 2.2, spd: 300, kind: 'orb' }, look: { col: '#8e44ad', shape: 'tall', hat: '🔮' }, say: ['Boule de feu (petite)', 'Je farm', 'Mana insuffisant'] },
  tourelle:   { hp: 26, w: 30, h: 44, coin: 3, ai: 'turret', shoot: { cd: 1.6, spd: 360, kind: 'orb' }, look: { col: '#7f8c8d', shape: 'box', hat: '🗼' }, say: ['Tower dive ? Non.', 'Cible verrouillée', 'Recule.'] },
  jungleCamp: { hp: 12, w: 30, h: 24, coin: 2, ai: 'charge', args: [30, 360, 340, 0.7], look: { col: '#27ae60', shape: 'round', hat: '🍃' }, say: ['GRR', 'Mon camp !', 'Pas de smite ?'] },
  ganker:     { hp: 9, w: 22, h: 30, coin: 2, ai: 'hop', args: [[0.6, 1.2], [180, 300], [380, 520]], look: { col: '#2c3e50', shape: 'tall', hat: '🗡️' }, say: ['Gank !', 'Surprise', 'T\'as pas de ward ?'] },
  // --- GTA 6 : encore reporté ---
  flic:       { hp: 11, w: 22, h: 30, coin: 2, ai: 'charge', args: [50, 380, 360, 0.8], look: { col: '#2e86de', shape: 'tall', hat: '👮' }, say: ['Plus un geste !', 'Une étoile !', 'Vos papiers'] },
  taxi:       { hp: 14, w: 40, h: 20, coin: 2, ai: 'charge', args: [40, 480, 420, 1], look: { col: '#f9ca24', shape: 'box', hat: '🚕' }, say: ['Tuuut', 'Course à 80 $', 'Libre !'] },
  gangster:   { hp: 9, w: 22, h: 28, coin: 2, ai: 'walk', spd: 45, shoot: { cd: 2, spd: 340, kind: 'text', txt: '$' }, look: { col: '#e84393', shape: 'tall', hat: '🕶️' }, say: ['Vice Cité baby', 'Mon flouze', 'Respect'] },
  mouette:    { hp: 6, w: 26, h: 16, coin: 1, fly: true, ai: 'dive', args: [150, 420, 170], look: { col: '#ecf0f1', shape: 'round', hat: '🐦' }, say: ['Kiaaa', 'Ta frite !', 'MIENNE'] },
  influenceur:{ hp: 8, w: 22, h: 28, coin: 2, ai: 'lob', spd: 30, lob: { cd: 2.4, n: 2, kind: 'text', txt: '❤' }, look: { col: '#fd79a8', shape: 'tall', hat: '🤳' }, say: ['Abonne-toi', 'Code promo NARU', 'Story !'] },
  // --- Tiny Glade pépouze ---
  mouton:     { hp: 10, w: 28, h: 22, coin: 1, ai: 'hop', args: [[0.9, 1.6], [120, 200], [300, 420]], look: { col: '#f5f6fa', shape: 'round', hat: '🐑' }, say: ['Bêêh', 'Pépouze', 'Je broute'] },
  moutonNoir: { hp: 13, w: 30, h: 24, coin: 2, ai: 'charge', args: [30, 360, 320, 0.8], look: { col: '#2d3436', shape: 'round', hat: '🐏' }, say: ['BÊÊÊH', 'Mouton noir de la famille', 'Je fonce'] },
  abeille:    { hp: 5, w: 16, h: 14, coin: 1, fly: true, pack: 2, ai: 'dive', args: [170, 400, 140], look: { col: '#f9ca24', shape: 'round', hat: '🐝' }, say: ['Bzz', 'Pollen !'] },
  tuile:      { hp: 9, w: 24, h: 24, coin: 1, ai: 'walk', spd: 55, look: { col: '#e17055', shape: 'box', hat: '🧱' }, say: ['Je suis une tuile', 'Mal posée', 'Clac'] },
  nuage:      { hp: 8, w: 34, h: 20, coin: 2, fly: true, ai: 'float', shoot: { cd: 2.2, spd: 260, kind: 'petal' }, look: { col: '#dfe6e9', shape: 'round', hat: '☁️' }, say: ['Il va pleuvoir', 'Pépouze', 'Plic'] },
  // --- Le Vaisseau Sus ---
  crewmate:   { hp: 9, w: 22, h: 26, coin: 2, ai: 'sus', args: [40, 460, 360, 0.7], look: { col: '#e74c3c', shape: 'bean', hat: '' }, say: ['Je fais mes tâches', 'Pas moi !', 'SUS', 'J\'étais à l\'élec'] },
  crewBleu:   { hp: 9, w: 22, h: 26, coin: 2, ai: 'sus', args: [40, 460, 360, 0.7], look: { col: '#3498db', shape: 'bean', hat: '' }, say: ['Je l\'ai vu venter', 'Skip', 'SUS'] },
  ventouse:   { hp: 7, w: 22, h: 18, coin: 1, ai: 'hop', args: [[0.5, 1], [200, 320], [420, 600]], look: { col: '#95a5a6', shape: 'box', hat: '🕳️' }, say: ['*vent*', 'Clonk', 'J\'étais pas là'] },
  fantomeSus: { hp: 7, w: 22, h: 26, coin: 2, fly: true, phase: true, ai: 'float', shoot: { cd: 2.6, spd: 240, kind: 'text', txt: '?' }, look: { col: '#bdc3c7', shape: 'bean', hat: '👻', ghost: true }, say: ['Je fais mes tâches de fantôme', 'Bouh (sus)'] },
  taches:     { hp: 20, w: 28, h: 36, coin: 3, ai: 'turret', shoot: { cd: 1.8, spd: 320, kind: 'text', txt: '✉' }, look: { col: '#34495e', shape: 'box', hat: '📋' }, say: ['Tâche : vider les déchets', 'Envoi des fichiers…'] },
  // --- Palmonde ---
  lamballe:   { hp: 8, w: 24, h: 22, coin: 1, ai: 'hop', args: [[0.7, 1.3], [140, 240], [300, 460]], look: { col: '#fff3e0', shape: 'round', hat: '🐑' }, say: ['Lamb !', 'Je veux un congé', '*travaille*'] },
  pengu:      { hp: 10, w: 22, h: 24, coin: 2, ai: 'charge', args: [40, 440, 400, 0.9], look: { col: '#74b9ff', shape: 'round', hat: '🐧' }, say: ['Glisse !', 'Pengu go', '*plouf*'] },
  chikipi:    { hp: 7, w: 20, h: 20, coin: 1, ai: 'lob', spd: 50, lob: { cd: 2.6, n: 1, kind: 'egg' }, look: { col: '#ffeaa7', shape: 'round', hat: '🐤' }, say: ['Cot', 'Un œuf !', 'Chiki'] },
  renardFeu:  { hp: 9, w: 26, h: 22, coin: 2, ai: 'walk', spd: 60, shoot: { cd: 2.2, spd: 330, kind: 'ember' }, look: { col: '#e17055', shape: 'round', hat: '🦊' }, say: ['Fouuuu', 'Je chauffe l\'usine', 'Grr'] },
  ouvrier:    { hp: 12, w: 24, h: 30, coin: 2, ai: 'walk', spd: 50, chase: true, look: { col: '#a1887f', shape: 'tall', hat: '⛑️' }, say: ['GRÈVE !', 'Heures sup non payées', 'Syndicat des Pals'] },
  // --- Night Cité 1.0 ---
  tpose:      { hp: 11, w: 34, h: 30, coin: 2, ai: 'walk', spd: 50, chase: true, phase: true, look: { col: '#bdc3c7', shape: 'tpose', hat: '' }, say: ['*T-pose*', 'Je suis un bug', 'Day one !'] },
  glitch:     { hp: 7, w: 22, h: 22, coin: 2, fly: true, phase: true, ai: 'float', shoot: { cd: 2, spd: 300, kind: 'zap' }, look: { col: '#00f0ff', shape: 'box', hat: '👾', glitch: true }, say: ['ERR0R', 'NaN', 'undefined'] },
  gonk:       { hp: 13, w: 26, h: 32, coin: 2, ai: 'charge', args: [40, 420, 380, 0.8], look: { col: '#c0392b', shape: 'tall', hat: '🦾' }, say: ['Choom !', 'Implants !', 'Preem'] },
  dronecop:   { hp: 8, w: 26, h: 16, coin: 2, fly: true, ai: 'dive', args: [160, 440, 160], look: { col: '#fcee0a', shape: 'box', hat: '🚁' }, say: ['Infraction', 'NCPD', 'Bip'] },
  pnjMur:     { hp: 9, w: 22, h: 28, coin: 1, ai: 'hop', args: [[1, 2], [100, 180], [300, 420]], look: { col: '#8e44ad', shape: 'tall', hat: '🧍' }, say: ['Je regarde le mur', '…', 'Bonjour bonjour bonjour'] },
  // --- Stray ---
  zurk:       { hp: 3, w: 14, h: 12, coin: 1, pack: 3, ai: 'hop', args: [[0.25, 0.6], [180, 300], [250, 420]], look: { col: '#a3cb38', shape: 'round', hat: '' }, say: ['Zurk', 'zurk zurk'] },
  zurkGros:   { hp: 14, w: 30, h: 26, coin: 2, ai: 'charge', args: [40, 400, 360, 0.8], look: { col: '#6ab04c', shape: 'round', hat: '🦠' }, say: ['ZUUURK', 'Miam'] },
  sentinelle: { hp: 9, w: 28, h: 22, coin: 2, fly: true, ai: 'float', shoot: { cd: 2.2, spd: 320, kind: 'zap' }, look: { col: '#636e72', shape: 'box', hat: '🔦' }, say: ['Chat détecté', 'Scan…', 'Miaou ?'] },
  robotSdf:   { hp: 10, w: 22, h: 30, coin: 2, ai: 'walk', spd: 40, look: { col: '#95a5a6', shape: 'tall', hat: '📺' }, say: ['Bip boop', 'Un chat ?!', 'Je suis triste'] },
  neon:       { hp: 18, w: 26, h: 40, coin: 3, ai: 'turret', shoot: { cd: 1.8, spd: 320, kind: 'zap' }, look: { col: '#e056fd', shape: 'box', hat: '💡' }, say: ['Bzzz', 'Ouvert 24/24'] },
  // --- Armored Croquette VI ---
  mecha:      { hp: 16, w: 30, h: 34, coin: 3, ai: 'walk', spd: 35, shield: true, shoot: { cd: 2.2, spd: 360, kind: 'orb' }, look: { col: '#7f8c8d', shape: 'box', hat: '🤖' }, say: ['Bouclier actif', 'Assemblage terminé', 'Rouille ?'] },
  missileAc:  { hp: 6, w: 22, h: 14, coin: 1, fly: true, ai: 'dive', args: [180, 480, 160], look: { col: '#e74c3c', shape: 'box', hat: '🚀' }, say: ['Lock', 'FIOU'] },
  tankAc:     { hp: 24, w: 40, h: 28, coin: 3, ai: 'charge', args: [25, 300, 360, 1.1], look: { col: '#556b2f', shape: 'box', hat: '🛡️' }, say: ['Blindé', 'Tracks !', 'Pas de dégâts de face'] },
  scout:      { hp: 7, w: 20, h: 22, coin: 1, ai: 'hop', args: [[0.4, 0.9], [200, 320], [350, 520]], look: { col: '#bdc3c7', shape: 'round', hat: '📡' }, say: ['Contact !', 'Boost !'] },
  canon:      { hp: 20, w: 32, h: 30, coin: 3, ai: 'lob', spd: 0, lob: { cd: 2.4, n: 3, kind: 'rock' }, look: { col: '#3d3d3d', shape: 'box', hat: '💣' }, say: ['Feu !', 'Artillerie'] },
  // --- No Naru's Sky ---
  sentiNms:   { hp: 9, w: 26, h: 18, coin: 2, fly: true, ai: 'float', shoot: { cd: 2, spd: 320, kind: 'zap' }, look: { col: '#f6e58d', shape: 'round', hat: '🛸' }, say: ['Ressource protégée', 'Minage interdit', 'Bip'] },
  bestiole:   { hp: 7, w: 22, h: 18, coin: 1, ai: 'hop', args: [[0.5, 1.1], [150, 260], [300, 500]], look: { col: '#e056fd', shape: 'round', hat: '🦐' }, say: ['Mrrp', 'Espèce n°18 446…'] },
  crabeNms:   { hp: 12, w: 30, h: 20, coin: 2, ai: 'charge', args: [40, 380, 380, 0.8], look: { col: '#ff7979', shape: 'round', hat: '🦀' }, say: ['Clac clac', 'Crabe procédural'] },
  planteNms:  { hp: 16, w: 24, h: 36, coin: 2, ai: 'turret', shoot: { cd: 1.9, spd: 300, kind: 'petal' }, look: { col: '#badc58', shape: 'tall', hat: '🌵' }, say: ['Pfiou', 'Toxique'] },
  flotteur:   { hp: 8, w: 24, h: 22, coin: 2, fly: true, ai: 'dive', args: [150, 400, 150], look: { col: '#7ed6df', shape: 'round', hat: '🪼' }, say: ['Flotte…', 'Gravité ?'] },
  // --- GeoNaruGuessr ---
  pietonFlou: { hp: 9, w: 22, h: 30, coin: 2, ai: 'walk', spd: 55, chase: true, look: { col: '#a29bfe', shape: 'tall', hat: '', blur: true }, say: ['*visage flouté*', 'Vie privée !', 'Me prends pas en photo'] },
  borne:      { hp: 18, w: 18, h: 38, coin: 2, ai: 'turret', shoot: { cd: 1.9, spd: 300, kind: 'text', txt: '?' }, look: { col: '#f5f6fa', shape: 'box', hat: '🚧' }, say: ['Je suis un indice', 'Borne à bande rouge : devine', 'Meta !'] },
  pinGeo:     { hp: 6, w: 20, h: 24, coin: 1, fly: true, ai: 'dive', args: [160, 430, 160], look: { col: '#ff4757', shape: 'round', hat: '📍' }, say: ['Je me pose ici', '4 999 km', 'Pin !'] },
  kangourou:  { hp: 11, w: 26, h: 30, coin: 2, ai: 'hop', args: [[0.5, 1.1], [200, 320], [420, 560]], look: { col: '#c8a165', shape: 'tall', hat: '🦘' }, say: ['Australie, facile', 'On roule à gauche', 'Boing'] },
  panneauGeo: { hp: 14, w: 30, h: 30, coin: 2, ai: 'lob', spd: 25, lob: { cd: 2.4, n: 2, kind: 'text', txt: 'KM' }, look: { col: '#27ae60', shape: 'box', hat: '🪧' }, say: ['Ville : illisible', 'Rue de la Gare', 'Langue : inconnue'] },
  boussole:   { hp: 8, w: 24, h: 24, coin: 2, fly: true, ai: 'float', shoot: { cd: 2.1, spd: 300, kind: 'text', txt: 'N' }, look: { col: '#dfe6e9', shape: 'round', hat: '🧭' }, say: ['Le nord, c\'est par là', 'Pas de boussole en NMPZ', 'N… NE… NO ?'] },
  // --- invoqués par les boss (refaits en déc. 2026) ---
  tourGuet:    { hp: 14, w: 30, h: 46, coin: 0, ai: 'turret', shoot: { cd: 2.2, spd: 300, kind: 'rock' }, look: { col: '#c8b28a', shape: 'box', hat: '🏰' }, say: ['Tour de guet !', 'Je protège le chef', 'Bâtie avec amour'] },
  leurreSus:   { hp: 6, w: 40, h: 50, coin: 0, ai: 'leurre', harmless: true, look: { col: '#c0392b', shape: 'bean' }, say: ['Pas moi.', 'J\'étais à l\'électricité', 'Je fais mes tâches'] },
  creatureJum: { hp: 100, w: 56, h: 50, coin: 0, ai: 'creatureTwin', look: { col: '#e056fd', shape: 'round', hat: '🦑', random: true }, say: ['Grrlbz ?', 'Moi aussi.', 'On partage.'] },
  urne:        { hp: 999, w: 40, h: 46, coin: 0, ai: 'pinned', harmless: true, look: { col: '#dfe6e9', shape: 'box', hat: '🗳️' }, say: ['A voté', 'Votez !', '…'] },
  nashor:      { hp: 60, w: 92, h: 56, coin: 0, ai: 'pinned', harmless: true, look: { col: '#6c3483', shape: 'round', hat: '🐛' }, say: ['GRRROOOO', '*bave acide*', 'Baron.'] },
  rejeton:     { hp: 10, w: 28, h: 24, coin: 1, ai: 'hop', args: [[0.5, 1.1], [150, 260], [300, 500]], look: { col: '#e056fd', shape: 'round', hat: '🧬', random: true }, say: ['Grrlbz', 'Kwiik', 'Mini-moi !'] },
};
// boss : look, déplacement (move : walk, fly, jump, static), attaques (choisies au hasard ; la 2e moitié de vie accélère)
const KIT_BOSS = {
  jungler: { hp: 140, w: 58, h: 50, title: 'KHAIMÉRA, LE JUNGLER QUI NE GANK JAMAIS', sub: '« J\'arrive. Après mon camp. Et le camp d\'après. »', move: 'walk', spd: 90,
    look: { col: '#4b3a5c', shape: 'tall', hat: '🌿' }, custom: true /* IA à part : bossJungler ; dessin : drawKhaimera */, attacks: [] },
  calendrier: { hp: 100, w: 30, h: 58, title: 'JAYSON', sub: '« Le casse est prévu en 2025. Euh, 2026. Euh… »', move: 'walk', spd: 105,
    duoTitle: 'JAYSON ET LUCÍA — LE CASSE DE VICE CITÉ', duoSub: '« Le casse est prévu en 2025. Euh, 2026. Euh… »',
    look: { col: '#ecf0f1', shape: 'tall', hat: '🕶️' }, custom: true /* IA à part : bossCalendrier (duo avec la braqueuse) */, attacks: [] },
  braqueuse: { hp: 80, w: 28, h: 56, title: 'LUCÍA', sub: '« On le fait ensemble. Ou pas du tout. »', move: 'walk', spd: 0,
    look: { col: '#e17055', shape: 'tall', hat: '🎯' }, custom: true /* IA à part : bossBraqueuse */, attacks: [] },
  moutonArchi: { hp: 140, w: 60, h: 72, title: 'LA MAIN DU BÂTISSEUR', sub: '« Pépouze. Je pose juste un petit muret. Sur toi. »', move: 'fly', spd: 0,
    look: { col: '#fbfbf8', shape: 'round', hat: '📐' }, custom: true /* IA à part : bossMouton ; dessin : drawMainBatisseur */, attacks: [] },
  imposteur: { hp: 145, w: 40, h: 50, title: 'L\'IMPOSTEUR', sub: '« Ce n\'est pas moi. J\'étais à l\'électricité. »', move: 'walk', spd: 110,
    look: { col: '#e74c3c', shape: 'bean', hat: '🔪' }, attacks: [
      e => { e.intangible = true; e.ghostT = 1.4; e.x = rand(80, W - 120); e.say = '*vent*'; e.sayLife = 1; e.t = 1.8; },
      e => { if (!bossSummon(e, 'crewmate', 2, 'Ils sont avec moi. Enfin, sus.', 5)) bossRing(e, 'dart', 10, 220); e.t = 1.8; },
      e => { bossDash(e, 'KILL (cooldown fini)'); },
      e => { bossFan(e, 'dart', 5, 360); e.say = 'Sabotage !'; e.sayLife = 1; e.t = 1.4; }] },
  drh: { hp: 150, w: 46, h: 58, title: 'LE DRH DES PALS', sub: '« Vos heures sup ne seront pas payées. »', move: 'walk', spd: 80,
    look: { col: '#34495e', shape: 'tall', hat: '💼' }, attacks: [
      e => { bossRain('ticket', 8); e.say = 'Fiches de paie !'; e.sayLife = 1.2; e.t = 1.7; },
      e => { if (!bossSummon(e, 'ouvrier', 2, 'Au travail !', 6)) bossFan(e, 'ticket', 5, 300); e.t = 1.8; },
      e => { bossWave(e, 'CONTRAT', '#74b9ff', 1.5, '📄', 'Signé : CDD de 3 s, tu ralentis'); e.say = 'Signez ici.'; e.sayLife = 1; e.t = 1.6; },
      e => { bossDash(e, 'RÉUNION DE 18 H !'); }] },
  tposeGeant: { hp: 150, w: 56, h: 92, title: 'ADAM SMASHEUR', sub: '« Toi, de la chair. Moi, du chrome. Et un patch de retard. »', move: 'walk', spd: 80,
    look: { col: '#b8c2cc', shape: 'box', hat: '🤖' }, custom: true /* IA à part : bossTpose ; dessin : drawSmasheur */, attacks: [] },
  essaim: { hp: 135, w: 60, h: 44, title: 'L\'ESSAIM', sub: '« Zurk zurk zurk zurk. »', move: 'fly', spd: 130,
    look: { col: '#6ab04c', shape: 'round', hat: '🦠' }, attacks: [
      e => { if (!bossSummon(e, 'zurk', 4, 'ZUUURK', 10)) bossRing(e, 'spine', 10, 210); e.t = 1.7; },
      e => { bossDash(e, 'Miaou ? MIAM.'); },
      e => { bossRing(e, 'spine', 12, 200); e.say = 'Zurk !'; e.sayLife = 1; e.t = 1.5; },
      e => { bossRain('egg', 8, { r: 7 }); e.say = 'Ponte !'; e.sayLife = 1; e.t = 1.7; }] },
  balteux: { hp: 150, w: 62, h: 70, title: 'BALTEUX — LE CONTRÔLE DE COMPÉTENCE', sub: '« Bouclier pulse, deux cents missiles, et ton ego en option. »', move: 'fly', spd: 0,
    look: { col: '#4a4f57', shape: 'box', hat: '🦾' }, attacks: [] },
  creature: { hp: 130, w: 56, h: 50, title: 'LA CRÉATURE PROCÉDURALE', sub: '« Générée à partir de 18 quintillions de bugs. »', move: 'jump', spd: 170,
    look: { col: '#e056fd', shape: 'round', hat: '🦑', random: true }, attacks: [
      e => { bossRing(e, pick(['zap', 'orb', 'spine', 'petal']), 12, 200); e.say = 'Mutation !'; e.sayLife = 1; e.t = 1.5; },
      e => { if (!bossSummon(e, pick(['bestiole', 'flotteur']), 2, 'Faune locale !', 6)) bossRain('rock', 7); e.t = 1.8; },
      e => { groundWaves(e, 320); e.say = 'Gravité instable'; e.sayLife = 1; e.t = 1.4; },
      e => { bossFan(e, pick(['zap', 'orb', 'ember']), 5, 340); e.say = pick(['Grrlbz', 'Kwiik', 'Hmmm ?']); e.sayLife = 1; e.t = 1.4; }] },
  globe: { hp: 150, w: 60, h: 60, title: 'LE GLOBE-TROLLEUR', sub: '« Un pixel flou, 0,1 seconde : Kirghizistan. Toi ? Belgique. Comme d\'hab. »', move: 'jump', spd: 150,
    look: { col: '#2e86de', shape: 'round', hat: '📍', globe: true }, custom: true /* IA à part : bossGlobe */, attacks: [
      e => { bossFan(e, 'text', 3, 320, { txt: '📍' }); e.t = 1.5; }] },
};
const KIT_LEVELS = [
  { key: 'lane', name: 'La Lane du milieu', bg: ['#0f1e2e', '#24435a'], tile: '#3b4a5a', top: '#6ab0de', plat: '#9ad0f5', grav: 1800, music: 'lane',
    enemies: ['sbire', 'sbire', 'sbireMage', 'tourelle', 'jungleCamp', 'ganker'], combo: ['sbire', 'sbireMage'], boss: 'jungler',
    sign: ['⚔️ LA LANE DU MILIEU', '#5dade2'], tag: '« Le jungler arrive. Il a dit. »', deco: 'lane' },
  { key: 'gta', name: 'GTA 6 : encore reporté', bg: ['#2a1440', '#c2577f'], tile: '#4a3b5a', top: '#ff9ff3', plat: '#55efc4', grav: 1800, music: 'gta',
    enemies: ['flic', 'gangster', 'gangster', 'taxi', 'mouette', 'influenceur'], combo: ['gangster', 'flic'], boss: 'calendrier',
    sign: ['🌴 VICE CITÉ — SORTIE : BIENTÔT™', '#ff6b9a'], tag: 'Trailer 4 prévu en 2031.', deco: 'gta', wanted: true },
  { key: 'glade', name: 'Tiny Glade pépouze', bg: ['#2f5a43', '#93c48b'], tile: '#8a6b4a', top: '#7bc96f', plat: '#f3d9a4', grav: 1800, music: 'glade',
    enemies: ['mouton', 'mouton', 'moutonNoir', 'abeille', 'tuile', 'nuage'], combo: ['mouton', 'nuage'], boss: 'moutonArchi',
    sign: ['🌸 TINY GLADE PÉPOUZE', '#f3d9a4'], tag: 'Nindô n°6 : on prend son temps. Les moutons aussi.', deco: 'glade', calm: true },
  { key: 'sus', name: 'Le Vaisseau Sus', bg: ['#0b0f1f', '#28305a'], tile: '#4b5563', top: '#9aa5b1', plat: '#c0392b', grav: 1800, music: 'sus',
    enemies: ['crewmate', 'crewBleu', 'ventouse', 'fantomeSus', 'taches', 'crewmate'], combo: ['crewmate', 'taches'], boss: 'imposteur',
    sign: ['🚀 LE VAISSEAU SUS', '#e74c3c'], tag: 'Il y a 1 imposteur parmi nous. Ou 6.', deco: 'sus' },
  { key: 'pal', name: 'Palmonde', bg: ['#1f4f3a', '#5fa8d3'], tile: '#6b4a2b', top: '#58b368', plat: '#d9a066', grav: 1800, music: 'pal',
    enemies: ['lamballe', 'lamballe', 'pengu', 'chikipi', 'renardFeu', 'ouvrier'], combo: ['ouvrier', 'renardFeu'], boss: 'drh',
    sign: ['🏭 PALMONDE', '#58b368'], tag: 'Ce n\'est pas de l\'exploitation, c\'est du team building.', deco: 'pal' },
  { key: 'nightcite', name: 'Night Cité 1.0', bg: ['#0a0614', '#3a0f4a'], tile: '#2d2d44', top: '#fcee0a', plat: '#00f0ff', grav: 1800, music: 'nightcite',
    enemies: ['tpose', 'tpose', 'glitch', 'gonk', 'dronecop', 'pnjMur'], combo: ['gonk', 'glitch'], boss: 'tposeGeant',
    sign: ['🌃 NIGHT CITÉ 1.0', '#fcee0a'], tag: 'Version day one. Les murs sont facultatifs.', deco: 'nightcite' },
  { key: 'stray', name: 'Stray : la ville des chats', bg: ['#1b1b2f', '#5a3d5c'], tile: '#4a4a5a', top: '#e0a458', plat: '#b0b0c0', grav: 1800, music: 'stray',
    enemies: ['zurk', 'zurkGros', 'sentinelle', 'robotSdf', 'neon', 'robotSdf'], combo: ['zurk', 'sentinelle'], boss: 'essaim',
    sign: ['🐈 LA VILLE DES CHATS', '#e0a458'], tag: 'Ici, tu es un chat. Assume.', deco: 'stray', cat: true },
  { key: 'armored', name: 'Armored Croquette VI', bg: ['#151515', '#4a3b2a'], tile: '#3d3d3d', top: '#e17055', plat: '#b2bec3', grav: 1800, music: 'armored',
    enemies: ['mecha', 'missileAc', 'tankAc', 'scout', 'scout', 'canon'], combo: ['mecha', 'canon'], boss: 'balteux',
    sign: ['🦾 ARMORED CROQUETTE VI', '#e17055'], tag: 'Balteux t\'attend. C\'est un contrôle de compétence.', deco: 'armored' },
  { key: 'nms', name: 'No Naru\'s Sky', bg: ['#1a0f3a', '#3a7bd5'], tile: '#5a4a7a', top: '#e056fd', plat: '#7ed6df', grav: 1300, music: 'nms',
    enemies: ['sentiNms', 'bestiole', 'bestiole', 'crabeNms', 'planteNms', 'flotteur'], combo: ['bestiole', 'sentiNms'], boss: 'creature',
    sign: ['🪐 NO NARU\'S SKY', '#e056fd'], tag: 'Planète différente à chaque partie. Gravité comprise.', deco: 'nms', random: true },
  { key: 'geo', name: 'GeoNaruGuessr : où suis-je ?', bg: ['#0b2a4a', '#2e86c1'], tile: '#5d7a3a', top: '#9bd770', plat: '#f5e6c8', grav: 1800, music: 'geo',
    enemies: ['pietonFlou', 'borne', 'pinGeo', 'kangourou', 'panneauGeo', 'boussole'], combo: ['borne', 'pietonFlou'], boss: 'globe',
    sign: ['🌍 GEONARUGUESSR', '#7ed6df'], tag: 'On est en Belgique. Non. Au Brésil : la terre est rouge.', deco: 'geo', geo: true },
];
for (const [k, d] of Object.entries(KIT)) EDEF[k] = { hp: d.hp, w: d.w, h: d.h, coin: d.coin, fly: !!d.fly, phase: !!d.phase, pack: d.pack, say: d.say, kit: true, harmless: !!d.harmless };
for (const [k, d] of Object.entries(KIT_BOSS)) EDEF[k] = { hp: d.hp, w: d.w, h: d.h, coin: 0, boss: true, fly: d.move === 'fly', title: d.title, sub: d.sub, duoTitle: d.duoTitle, duoSub: d.duoSub, kit: true };
// les boss des niveaux parodiques qui ont leur propre dessin (les autres : kitDraw)
const KIT_BODY = { jungler: drawKhaimera, calendrier: drawJayson, braqueuse: drawLucia, moutonArchi: drawMainBatisseur, drh: drawDrhBody, tposeGeant: e => drawSmasheur(e) };
LEVELS.push(...KIT_LEVELS);
// ---------- MINI-BOSS (déc. 2026) : un par niveau, seul dans son arène (ex-salle élite) ----------
// Même moteur que les boss « kit » (kitBoss / kitDraw) : forme, déplacement, attaques au hasard, rage à mi-vie.
// jokes : répliques au fil du combat ; last : dernière réplique à sa chute. PV : d.hp × étage × mode × MINI_CAL.
const msay = (e, t, l = 1.3) => { e.say = t; e.sayLife = l; };
const MINI_BOSS = {
  roiSpoil: { lvl: 'narubar', hp: 62, w: 42, h: 54, move: 'walk', spd: 110, title: 'LE ROI DU SPOIL', sub: '« Dark Vador est son père. Et toi, t\'es en retard. »',
    look: { col: '#8e44ad', shape: 'tall', hat: '👑' }, jokes: ['Rosebud, c\'est la luge.', 'Le majordome ? Coupable.', 'Bruce Willis était mort depuis le début.', 'Naru arrive à l\'heure à la fin. Non je rigole.'],
    last: 'Spoil : je perds.', phase2: 'SPOILER DE LA SAISON 2 !', attacks: [
      e => { bossFan(e, 'text', 5, 300, { txt: 'SPOIL' }); msay(e, 'Il meurt à la fin !'); e.t = 1.5; },
      e => { bossRain('text', 7, { txt: 'FIN' }); msay(e, 'Je te raconte la fin ?'); e.t = 1.7; },
      e => { bossDash(e, 'C\'ÉTAIT UN RÊVE !'); },
      e => { bossRing(e, 'text', 10, 200, { txt: '!' }); msay(e, 'Plot twist !'); e.t = 1.6; }] },
  stalker: { lvl: 'abysses', hp: 58, w: 52, h: 30, move: 'fly', spd: 150, title: 'LE STALKER COLLECTIONNEUR', sub: '« Ta ferraille. MA ferraille. »',
    look: { col: '#3c6382', shape: 'round', hat: '🦈' }, jokes: ['Oxygène : 1 %. Comme ton téléphone.', 'Je ramène tout à mon nid. Toi aussi.', 'Glouglou ? Non : GLOUGLOU.'],
    last: 'Ma… ferraille…', phase2: 'IL A VU TA FERRAILLE', attacks: [
      e => { bossDash(e, 'CROC !'); },
      e => { lob(e, 4, 'debris'); msay(e, 'Rends ma ferraille !'); e.t = 1.6; },
      e => { bossRing(e, 'bubble', 10, 170); msay(e, 'Blblblbl'); e.t = 1.5; },
      e => { bossFan(e, 'spine', 3, 330); msay(e, 'Dents en option'); e.t = 1.3; }] },
  botAllStar: { lvl: 'arene', hp: 60, w: 60, h: 30, move: 'jump', spd: 200, title: 'LE BOT ALL-STAR', sub: '« What a save! What a save! What a save! »',
    look: { col: '#ff8c1a', shape: 'box', hat: '🚗' }, jokes: ['What a save!', 'Nice shot! (ironique)', 'Calculated.', 'Désolé ! Désolé ! Désolé !', 'Pas de souci.'],
    last: 'GG. (il ne le pense pas)', phase2: 'BOOST À 100 %', attacks: [
      e => { bossDash(e, 'DÉMO !'); },
      e => { bossFan(e, 'text', 3, 380, { txt: 'Nice shot!' }); e.t = 1.3; },
      e => { groundWaves(e, 340); msay(e, 'Flip reset !'); e.t = 1.4; shake = 5; },
      e => { bossRing(e, 'orb', 8, 220); msay(e, 'Ceiling shot'); e.t = 1.5; }] },
  joeChef: { lvl: 'station', hp: 66, w: 40, h: 58, move: 'walk', spd: 70, title: 'LE JOE SUPERVISEUR', sub: '« Vous êtes en retard. Cela a été noté. »',
    look: { col: '#dfe6e9', shape: 'tall', hat: '🦺' }, jokes: ['Vous êtes agité.', 'Restez calme. Je vais vous étrangler calmement.', 'Les toilettes sont réservées au personnel.', 'Votre retard a été transmis à Seegson.'],
    last: 'Fin… de… service.', phase2: 'PROTOCOLE D\'AGITATION', attacks: [
      e => { bossDash(e, 'NE COUREZ PAS.'); },
      e => { bossWave(e, 'CALME', '#74b9ff', 1.4, '🫥', 'Restez calme : tu ralentis'); msay(e, 'Restez calme.'); e.t = 1.7; },
      e => { bossFan(e, 'zap', 3, 300); msay(e, 'Contrôle de routine'); e.t = 1.4; },
      e => { bossRain('ticket', 6); msay(e, 'Formulaire de plainte'); e.t = 1.6; }] },
  baudroieMere: { lvl: 'outer', hp: 56, w: 58, h: 44, move: 'fly', spd: 90, title: 'LA BAUDROIE MÈRE', sub: '« Elle est aveugle. Elle entend tout. Arrête de dasher. »',
    look: { col: '#2c2c54', shape: 'round', hat: '💡' }, jokes: ['… quelqu\'un a parlé ?', '22 minutes que j\'attends un snack.', 'Lumière gratuite, approchez !'],
    last: '…enfin le silence.', phase2: 'ELLE A ENTENDU LE CHAT', attacks: [
      e => { if (Math.abs(P.vx) > 30 || !P.onGround || P.dashT > 0) bossDash(e, 'JE T\'ENTENDS !'); else { msay(e, '… ? Plus personne ?'); e.t = 1.1; } },
      e => { if (Math.abs(P.vx) > 30 || !P.onGround) bossDash(e, 'CHOMP !'); else { bossRing(e, 'orb', 8, 160); msay(e, '*renifle*'); e.t = 1.4; } },
      e => { bossFan(e, 'orb', 3, 240); msay(e, 'Lueur trompeuse'); e.t = 1.4; }] },
  caisseAuto: { lvl: 'supermarche', hp: 62, w: 48, h: 56, move: 'static', spd: 0, title: 'LA CAISSE AUTOMATIQUE', sub: '« Article inattendu dans la zone d\'ensachage. »',
    look: { col: '#7f8c8d', shape: 'box', hat: '🧾' }, jokes: ['Veuillez placer l\'article dans la zone d\'ensachage.', 'Un employé va venir vous aider. (non)', 'Avez-vous la carte Zato ?', 'Paiement refusé. Comme d\'habitude.'],
    last: 'Merci de votre visite. Ticket ? Non.', phase2: 'ATTENTE D\'UN EMPLOYÉ', attacks: [
      e => { bossFan(e, 'ticket', 5, 300); msay(e, 'Votre ticket !'); e.t = 1.4; },
      e => { bossRain('fakecoin', 8); msay(e, 'Rendu monnaie'); e.t = 1.6; },
      e => { beamAt(cy(P), 'B I P   B I P', '255,80,80', 'rgba(40,0,0,.85)', '#ff7675'); msay(e, 'Scan !'); e.t = 1.6; },
      e => { groundWaves(e, 300); msay(e, 'ARTICLE INATTENDU'); e.t = 1.5; shake = 5; }] },
  grandMime: { lvl: 'clair', hp: 54, w: 38, h: 54, move: 'jump', spd: 160, title: 'LE MIME', sub: '« … » (il mime une demande de pourboire)',
    look: { col: '#f5f6fa', shape: 'tall', hat: '🎭' }, jokes: ['( mime une boîte )', '( mime un retard )', '( pleure en silence )', '( fait semblant de rire )', '…'],
    last: '( mime sa propre mort, très bien )', phase2: '( mime la colère )', attacks: [
      e => { lob(e, 3, 'mimebox'); msay(e, '( lance un mur invisible )'); e.t = 1.5; },
      e => { e.intangible = true; e.ghostT = 1.1; msay(e, '( fait le mur )'); e.t = 1.4; },
      e => { bossDash(e, '( mime une baffe )'); },
      e => { bossRing(e, 'paint', 8, 200); msay(e, '…'); e.t = 1.5; }] },
  hurleuse: { lvl: 'horde', hp: 58, w: 40, h: 56, move: 'walk', spd: 100, title: 'LA HURLEUSE', sub: '« Elle a vu ton build. Elle hurle. »',
    look: { col: '#a3a380', shape: 'tall', hat: '😱' }, jokes: ['AAAAAAH', 'Jour 7. J\'ai pas dormi.', 'J\'ai appelé la horde. Elle est en retard aussi.'],
    last: 'aaah… (plus bas)', phase2: 'LUNE DE SANG', attacks: [
      e => { bossWave(e, 'CRI', '#d63031', 1.6, '😱', 'Le cri : tu ralentis', 300); msay(e, 'AAAAAAAH !'); e.t = 1.7; shake = 6; },
      e => { lob(e, 3, 'acid'); msay(e, 'Vomi gratuit'); e.t = 1.5; },
      e => { bossDash(e, 'GRAAAH !'); },
      e => { bossRain('debris', 7); msay(e, 'Le toit s\'effondre !'); e.t = 1.6; }] },
  corbeau: { lvl: 'stardoux', hp: 52, w: 46, h: 34, move: 'fly', spd: 170, title: 'LE CORBEAU DES CULTURES', sub: '« Ton panais ? Mon panais. »',
    look: { col: '#2d3436', shape: 'round', hat: '🌽' }, jokes: ['CROA. L\'épouvantail ? On est potes.', 'Le printemps, c\'est le buffet.', 'Pierre ne me fait pas de prix.'],
    last: 'CROA… (le panais tombe)', phase2: 'TOUS LES PANAIS !', attacks: [
      e => { bossDash(e, 'RÉCOLTE !'); },
      e => { bossRain('corbeau', 6); msay(e, 'Les cousins arrivent'); e.t = 1.6; },
      e => { bossFan(e, 'miette', 5, 300); msay(e, 'Graines volées'); e.t = 1.4; },
      e => { bossRing(e, 'petal', 10, 190); msay(e, 'Plumes !'); e.t = 1.5; }] },
  simCuistot: { lvl: 'zims', hp: 58, w: 40, h: 56, move: 'jump', spd: 150, title: 'LE SIM CUISTOT', sub: '« Sul sul ! Le dîner est presque prêt. (la cuisine brûle) »',
    look: { col: '#55efc4', shape: 'tall', hat: '🍳' }, jokes: ['Sul sul !', 'Dag dag !', 'Gerbits ! (la poêle prend feu)', 'Compétence cuisine : 0.', 'Quelqu\'un a enlevé l\'échelle de la piscine ?'],
    last: 'Nooboo… (il devient un fantôme vert)', phase2: 'LA CUISINE BRÛLE', attacks: [
      e => { bossRain('ember', 8); msay(e, 'AU FEU ! (il ne fait rien)'); e.t = 1.6; },
      e => { bossFan(e, 'ember', 5, 300); msay(e, 'Le dîner est servi !'); e.t = 1.4; },
      e => { bossDash(e, 'SUL SUL !'); },
      e => { lob(e, 3, 'cheese'); msay(e, 'Grilled cheese !'); e.t = 1.5; }] },
  rocherRoulant: { lvl: 'tombeau', hp: 70, w: 56, h: 56, move: 'walk', spd: 60, title: 'LE ROCHER QUI ROULE', sub: '« Piège de 1996. Respecte les anciens. »',
    look: { col: '#8a6d3b', shape: 'round', hat: '🗿' }, jokes: ['Mes polygones : 12. Et alors ?', 'Lara m\'a esquivé. Pas toi.', 'Je roule depuis 30 ans.'],
    last: 'Je… m\'arrête… enfin.', phase2: 'IL A PRIS DE L\'ÉLAN', attacks: [
      e => { bossDash(e, 'ROULEMENT !'); },
      e => { bossDash(e, 'DEMI-TOUR ET ROULEMENT !'); },
      e => { bossRain('rock', 7); msay(e, 'Éboulement !'); e.t = 1.6; },
      e => { groundWaves(e, 320); msay(e, 'Ça tremble'); e.t = 1.4; shake = 6; }] },
  dodoAlpha: { lvl: 'ark', hp: 54, w: 46, h: 40, move: 'jump', spd: 180, title: 'LE DODO ALPHA', sub: '« Niveau 150. Toujours aussi inutile. »',
    look: { col: '#a29bfe', shape: 'round', hat: '🦤' }, jokes: ['Coin ? (c\'est pas un canard)', 'Je suis un alpha. Je mange des baies.', 'Apprivoise-moi. Je sers à rien.'],
    last: 'Coin… (il lâche un œuf)', phase2: 'MODE ALPHA', attacks: [
      e => { bossRain('egg', 8); msay(e, 'Ponte !'); e.t = 1.6; },
      e => { bossDash(e, 'COIN COIN !'); },
      e => { lob(e, 4, 'rock'); msay(e, 'Cailloux !'); e.t = 1.5; },
      e => { groundWaves(e, 300); msay(e, '*atterrit mal*'); e.t = 1.4; shake = 5; }] },
  heraut: { lvl: 'lane', hp: 64, w: 58, h: 44, move: 'walk', spd: 90, title: 'LE HÉRAUT DE LA FAILLE', sub: '« Le jungler devait le prendre. Il a dit. »',
    look: { col: '#8e44ad', shape: 'round', hat: '👁️' }, jokes: ['Smite volé !', 'Je charge la tour. Il n\'y a pas de tour.', 'Ping, ping, ping.'],
    last: 'Héraut récupéré. Par toi. Le jungler n\'est pas là.', phase2: 'CHARGE DE TOUR', attacks: [
      e => { bossDash(e, 'CHARGE !'); },
      e => { bossRing(e, 'orb', 10, 210); msay(e, 'Œil de la faille'); e.t = 1.5; },
      e => { bossFan(e, 'zap', 5, 320); msay(e, 'Ping !'); e.t = 1.4; },
      e => { groundWaves(e, 320); msay(e, 'Plongeon'); e.t = 1.4; shake = 5; }] },
  influenceur: { lvl: 'gta', hp: 58, w: 38, h: 56, move: 'walk', spd: 120, title: 'L\'INFLUENCEUR FLORIDA MAN', sub: '« 3 millions d\'abonnés. 0 permis. »',
    look: { col: '#fd79a8', shape: 'tall', hat: '🤳' }, jokes: ['Abonne-toi !', 'Code promo NARU-10.', 'Ce combat est sponsorisé.', 'Florida Man attaque un ninja avec un selfie.'],
    last: 'Mettez un pouce bleu… (il tombe)', phase2: 'LIVE EN DIRECT', attacks: [
      e => { beamAt(cy(P), 'F L A S H   S E L F I E', '255,255,255', 'rgba(60,20,60,.85)', '#fd79a8'); msay(e, 'Souris !'); e.t = 1.6; },
      e => { bossFan(e, 'text', 5, 320, { txt: '♥' }); msay(e, 'Like !'); e.t = 1.4; },
      e => { bossRain('text', 7, { txt: 'ABONNE-TOI' }); e.t = 1.6; },
      e => { bossDash(e, 'TREND TIKTOK !'); }] },
  nuageGrognon: { lvl: 'glade', hp: 52, w: 62, h: 36, move: 'fly', spd: 110, title: 'LE NUAGE GROGNON', sub: '« Pépouze ? Pas aujourd\'hui. »',
    look: { col: '#b2bec3', shape: 'round', hat: '⛈️' }, jokes: ['Pique-nique annulé.', 'Les moutons, c\'est mes cousins. Je les déteste.', 'Météo : moi.'],
    last: 'Éclaircie… (il boude)', phase2: 'ORAGE PÉPOUZE', attacks: [
      e => { bossRain('bubble', 10, { r: 6 }); msay(e, 'Averse !'); e.t = 1.6; },
      e => { beamAt(cy(P), 'É C L A I R', '255,240,120', 'rgba(30,30,60,.85)', '#fdcb6e'); msay(e, 'Tonnerre !'); e.t = 1.6; },
      e => { bossFan(e, 'zap', 3, 320); msay(e, 'Grrrr'); e.t = 1.3; },
      e => { bossDash(e, 'COUP DE VENT !'); }] },
  crewRose: { lvl: 'sus', hp: 56, w: 40, h: 50, move: 'walk', spd: 120, title: 'LE CREWMATE ROSE', sub: '« Je t\'ai vu venter. Vote Naru. »',
    look: { col: '#fd79a8', shape: 'bean', hat: '📋' }, jokes: ['Où ? Électricité ?', 'Je faisais mes tâches. Promis.', 'Naru sus.', 'Skip ? Non, on vote.'],
    last: 'Je n\'étais pas l\'imposteur. (il l\'était pas)', phase2: 'RÉUNION D\'URGENCE', attacks: [
      e => { bossWave(e, 'VOTE', '#e74c3c', 1.5, '🗳️', 'Voté contre toi : tu ralentis'); msay(e, 'VOTE NARU !'); e.t = 1.7; },
      e => { bossFan(e, 'text', 5, 320, { txt: 'SUS' }); msay(e, 'Sus !'); e.t = 1.4; },
      e => { bossRing(e, 'card', 10, 210); msay(e, 'Carte refusée. Recommencez.'); e.t = 1.6; },
      e => { bossDash(e, 'SKIP !'); }] },
  palGreve: { lvl: 'pal', hp: 58, w: 50, h: 44, move: 'jump', spd: 150, title: 'LE PAL EN GRÈVE', sub: '« Pas de tâche avant les 35 heures. »',
    look: { col: '#58b368', shape: 'round', hat: '🪧' }, jokes: ['On veut des croquettes !', 'Le DRH, démission !', 'Préavis déposé.', 'Ici on fait la sieste. En équipe.'],
    last: 'Accord signé… je reprends lundi.', phase2: 'GRÈVE GÉNÉRALE', attacks: [
      e => { bossRing(e, 'text', 10, 200, { txt: 'GRÈVE' }); msay(e, 'Tous ensemble !'); e.t = 1.6; },
      e => { lob(e, 3, 'sphere'); msay(e, 'Tes sphères, on te les rend'); e.t = 1.5; },
      e => { bossFan(e, 'ticket', 5, 300); msay(e, 'Cahier de doléances'); e.t = 1.4; },
      e => { bossDash(e, 'MANIF !'); }] },
  voitureCiel: { lvl: 'nightcite', hp: 60, w: 64, h: 30, move: 'fly', spd: 140, title: 'LA VOITURE QUI SPAWNE DANS LE CIEL', sub: '« Physique : désactivée. Patch : bientôt. »',
    look: { col: '#00f0ff', shape: 'box', hat: '🚙', glitch: true }, jokes: ['Je suis garée. En l\'air.', 'Collision : en option.', 'Spawn dans le ciel : feature.'],
    last: '*tombe à travers la map*', phase2: 'HOTFIX 1.01', attacks: [
      e => { bossRain('debris', 8); msay(e, 'Pluie de voitures !'); e.t = 1.6; },
      e => { e.x = clamp(cx(P) + pick([-170, 170]) - e.w / 2, 40, W - 40 - e.w); msay(e, '*téléportée*'); e.t = 1.0; },
      e => { bossDash(e, 'KLAXON !'); },
      e => { bossRing(e, 'zap', 10, 210); msay(e, 'ERREUR 0xCAR'); e.t = 1.5; }] },
  sentinelleChef: { lvl: 'stray', hp: 56, w: 40, h: 36, move: 'fly', spd: 130, title: 'LA SENTINELLE ANTI-CHATS', sub: '« Animal non autorisé détecté. Miaou ? »',
    look: { col: '#636e72', shape: 'round', hat: '🔦' }, jokes: ['Les chats sont interdits ici.', 'Tu as renversé un pot. Infraction.', 'Miaou détecté.'],
    last: 'Animal… autorisé… finalement.', phase2: 'ALERTE ROUGE', attacks: [
      e => { beamAt(cy(P), 'P R O J E C T E U R', '255,220,120', 'rgba(20,20,30,.85)', '#ffeaa7'); msay(e, 'Repéré !'); e.t = 1.6; },
      e => { bossFan(e, 'laser', 3, 360); msay(e, 'Tirs de sommation'); e.t = 1.3; },
      e => { bossDash(e, 'INTERPELLATION !'); },
      e => { bossRing(e, 'orb', 8, 200); msay(e, 'Périmètre bouclé'); e.t = 1.5; }] },
  juggernaut: { lvl: 'armored', hp: 70, w: 70, h: 46, move: 'walk', spd: 60, title: 'LE JUGGERNAUT CROQUETTE', sub: '« Blindage avant : 100 %. Arrière : en option. »',
    look: { col: '#e17055', shape: 'box', hat: '🛡️' }, jokes: ['Je ne tourne pas. Jamais.', 'Balteux, c\'est mon grand frère.', 'Tu vas devoir me contourner.'],
    last: 'Blindage… arrière… manquant.', phase2: 'SURCHAUFFE', attacks: [
      e => { bossDash(e, 'ÉPERONNAGE !'); },
      e => { lob(e, 4, 'flare'); msay(e, 'Missiles !'); e.t = 1.6; },
      e => { groundWaves(e, 360); msay(e, 'Onde de choc'); e.t = 1.5; shake = 7; },
      e => { bossFan(e, 'orb', 5, 320); msay(e, 'Mitrailleuse'); e.t = 1.4; }] },
  verGeant: { lvl: 'nms', hp: 58, w: 56, h: 50, move: 'static', spd: 0, title: 'LE VER GÉANT DES SABLES', sub: '« 18 quintillions de planètes. Et je suis sous tes pieds. »',
    look: { col: '#e056fd', shape: 'round', hat: '🪱', random: true }, jokes: ['Tu marches sur mon toit.', 'Ressource rare : toi.', 'Je suis procédural. Toi aussi, d\'ailleurs.'],
    last: 'Retour… sous terre…', phase2: 'TEMPÊTE TOXIQUE', attacks: [
      e => { e.x = clamp(cx(P) - e.w / 2, 40, W - 40 - e.w); e.intangible = true; e.ghostT = 0.6; groundWaves(e, 320); msay(e, 'SURPRISE PAR EN DESSOUS'); e.t = 1.5; shake = 6; },
      e => { bossRing(e, pick(['spine', 'zap', 'orb']), 10, 200); msay(e, 'Mutation !'); e.t = 1.5; },
      e => { lob(e, 4, 'rock'); msay(e, 'Minerai !'); e.t = 1.5; },
      e => { bossFan(e, 'venom', 5, 300); msay(e, 'Grrlbz'); e.t = 1.4; }] },
  voitureCamera: { lvl: 'geo', hp: 60, w: 64, h: 34, move: 'walk', spd: 130, title: 'LA VOITURE À CAMÉRA', sub: '« Passée en 2009. Repasse en 2034. Souriez, vous êtes flouté. »',
    look: { col: '#ecf0f1', shape: 'box', hat: '📷' }, jokes: ['Ruban adhésif sur le toit : on est au Ghana.', 'Un tuba sur la voiture ? Kenya.', 'Ton visage sera flouté. Ton retard aussi.', 'Je ne repasse jamais. Profite.', 'Clic. Panorama.'],
    last: 'Fin du tracé… (image figée en 2009)', phase2: 'MISE À JOUR DES IMAGES', attacks: [
      e => { bossDash(e, 'PANORAMA !'); },
      e => { beamAt(cy(P), 'C L I C   :   P H O T O   3 6 0 °', '255,255,255', 'rgba(20,40,60,.85)', '#7ed6df'); msay(e, 'Souriez !'); e.t = 1.6; },
      e => { bossRain('text', 7, { txt: 'FLOU' }); msay(e, 'Floutage automatique'); e.t = 1.6; },
      e => { bossFan(e, 'text', 5, 320, { txt: '📍' }); msay(e, 'Pins !'); e.t = 1.4; }] },
};
// PV : étalonnés au banc (calibrateMinis) pour qu'ils tombent tous dans le même temps
const MINI_CAL = { roiSpoil: 1.031, stalker: 0.694, botAllStar: 0.741, joeChef: 0.979, baudroieMere: 0.663, caisseAuto: 1.024, grandMime: 0.673, hurleuse: 1.119, corbeau: 0.722, simCuistot: 0.819, rocherRoulant: 0.92, dodoAlpha: 0.852, heraut: 0.98, influenceur: 1.096, nuageGrognon: 0.749, crewRose: 1.14, palGreve: 0.837, voitureCiel: 0.588, sentinelleChef: 0.643, juggernaut: 0.909, verGeant: 0.981, voitureCamera: 1.056 }; // 10/12/2026 : visée humaine, ~11 s en Normal // ≈ 22 s au banc (un boss : ≈ 53 s)
const MINI_OF = {}; for (const [k, d] of Object.entries(MINI_BOSS)) MINI_OF[d.lvl] = k;
for (const [k, d] of Object.entries(MINI_BOSS)) EDEF[k] = { hp: d.hp, w: d.w, h: d.h, coin: 0, fly: d.move === 'fly', title: d.title, sub: d.sub, kit: true, mini: true };

// ---------- STAND DE TIR (ex-Salle du Temps) : des cibles, un chrono, le retard figé ----------
// Une cible = un « troll » inoffensif qui éclate au premier coup (tir, coup de près, explosion, allié). Pas de butin.
// Trajectoires prévisibles, dessinées en pointillés : fixe, va-et-vient horizontal ou vertical, cercle, huit.
EDEF.cible = { hp: 1, w: 28, h: 28, coin: 0, fly: true, harmless: true, target: true, title: 'Cible' };
const TARGET_MOVES = [['fixe', 'fixe', 'h', 'v'], ['fixe', 'h', 'v', 'cercle'], ['fixe', 'h', 'v', 'cercle', 'huit']];
const TARGET_PER = 0.85; // s par cible pour un humain (se placer, viser en 8 directions, tirer) ; le robot du banc, qui vise au pixel, en met ~0,6
// 11/12/2026 : 2,6 s + 8 laissait le temps de vider la salle presque deux fois ; resserré à 1,7 s + 5, puis 1,3 s + 3 (≈ 13 s pour 8 cibles en Normal, 29 au départ)
// 20/12/2026 : encore beaucoup trop généreux → 0,85 s + 2 (8 / 11 / 14 cibles : 9 / 11 / 14 s ; le robot en met ~5 / 7 / 8)
// armes lentes sur cibles en l'air (tir en cloche, pièges au sol…) : plus de temps, mesuré au banc (temps du robot / médiane, plafonné à ×2)
const TIR_K = { bruiteur: 2, barricade: 2, pcCarton: 2, claquette: 1.75, banHammer: 2, telephone: 2, geopin: 2, sablier: 2, manette: 2, palsphere: 2, gta6: 1.5, patience: 1.5, lanceCroq: 1.45, terminal: 1.35 };
const tirTime = n => Math.round((n * TARGET_PER + 2) * (TIR_K[P.weapon] || 1));
function targetPos(p, t) {
  const a = p.ph + t * p.w;
  switch (p.k) {
    case 'h': return [p.cx + Math.sin(a) * p.A, p.cy];
    case 'v': return [p.cx, p.cy + Math.sin(a) * p.A];
    case 'cercle': return [p.cx + Math.cos(a) * p.A, p.cy + Math.sin(a) * p.A];
    case 'huit': return [p.cx + Math.sin(a) * p.A, p.cy + Math.sin(2 * a) * p.A * 0.45];
    default: return [p.cx, p.cy + Math.sin(a) * 3];
  }
}
function makeTargets(r, RC) {
  const n = 8 + 3 * floorIdx, x0 = 7, span = RC - 14, moves = TARGET_MOVES[Math.min(2, floorIdx)], out = [];
  const free = (x, y) => { const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE); return tx > 0 && tx < RC - 1 && ty > 1 && ty < ROWS - 1 && !r.grid[ty][tx]; };
  for (let i = 0; i < n; i++) {
    let p = null;
    for (let tr = 0; tr < 30 && !p; tr++) {
      const tx = randi(x0 + Math.floor(i * span / n), x0 + Math.floor((i + 1) * span / n) - 1), top = ROWS - Math.max(1, r.gh[tx]);
      const q = { k: tr < 20 ? pick(moves) : 'fixe', cx: tx * TILE + TILE / 2, cy: (top - rand(1.6, 6)) * TILE, ph: rand(0, 7), w: rand(1.3, 2) * (1 + 0.15 * floorIdx) * pick([-1, 1]) };
      q.A = q.k === 'h' ? rand(70, 130) : q.k === 'v' ? rand(40, 70) : q.k === 'cercle' ? rand(45, 75) : q.k === 'huit' ? rand(70, 110) : 0;
      if (q.k === 'cercle' || q.k === 'huit') q.w *= 0.8;
      let ok = q.cy > 3 * TILE; for (let s = 0; s < 24 && ok; s++) { const [x, y] = targetPos(q, s * 0.29 / Math.abs(q.w) * 2); ok = free(x, y) && free(x - 12, y - 12) && free(x + 12, y + 12); }
      if (ok) p = q;
    }
    if (p) out.push(p);
  }
  for (const p of out) { const [x, y] = targetPos(p, 0); const e = spawnEnemy(r, 'cible', x - 14, y - 14); e.path = p; e.pt = 0; }
  return out;
}
function targetTick(e, dt) {
  e.pt += dt; e.anim += dt; const [x, y] = targetPos(e.path, e.pt); e.x = x - e.w / 2; e.y = y - e.h / 2;
}
function targetPop(e) {
  e.dead = true; burst(cx(e), cy(e), pick(['#ff4757', '#ffd93d', '#f5f6fa']), 16, 240, 4); rumble(60, 0.2);
  const left = room.enemies.filter(o => !o.dead).length;
  floatText(cx(e), e.y - 8, left ? pick(['POP', 'PAF', 'BIM', 'dans le mille', 'touché !']) : 'LA DERNIÈRE !', left ? '#ffd93d' : '#ff4757', left ? 13 : 16);
}
function drawCible(e) {
  ctx.save(); ctx.translate(cx(e), cy(e)); const R = e.w / 2;
  for (const [k, c] of [[1, '#d63031'], [0.72, '#f5f6fa'], [0.45, '#d63031'], [0.2, '#f5f6fa']]) { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, 0, R * k, 0, 7); ctx.fill(); }
  ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.stroke();
  ctx.restore();
}
function drawTargetPaths() { // les rails en pointillés : la trajectoire est connue d'avance
  if (room.type !== 'temps' || room.timeDone) return;
  ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; ctx.setLineDash([5, 7]);
  for (const e of room.enemies) {
    if (e.dead || !e.path || e.path.k === 'fixe') continue;
    const p = e.path, T = 2 * Math.PI / Math.abs(p.w); ctx.beginPath();
    for (let s = 0; s <= 48; s++) { const [x, y] = targetPos(p, s / 48 * T); if (s) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
    ctx.stroke();
  }
  ctx.restore();
}
// ÉTALONNAGE DES BOSS (09/12/2026, calibrateBosses() du banc d'essai) : multiplicateur de PV pour que chaque boss
// tombe, en moyenne, dans le même temps que les autres (mêmes armes, même étage). Duo : le même pour les deux.
// Pooorc et le Pharaon : le robot les fait mal (charge dans un mur, vases) ; il donnait ×0,33, gardé à ×0,5 pour un humain.
// 10/12/2026 : réétalonné en visée humaine, cible ~33 s en Normal (3 × un mini-boss). Pooorc et le Pharaon, que le robot fait mal : ancienne valeur × 0,45 (rapport médian des autres boss).
// 11/12/2026 : Pooorc ×0,15 → ×0,6. Un joueur le fait charger dans le mur dès la première charge : il tombait en un seul étourdissement (deux claquettes).
// Visé : 5 à 6 étourdissements (2,3 s chacun, un toutes les ~5 s) pour une arme rare niveau 3.
// Le Pharaon, même défaut : ×0,16 → ×0,5. Au banc (6 armes rares niveau 3, frappe continue sarcophage ouvert) : 4,5 s → ~14 s,
// soit trois ouvertures du sarcophage (6 s chacune en Normal) au lieu d'une. Pooorc mesuré de la même façon : ~8,5 s.
const BOSS_CAL = { lolap: 0.465, leviathan: 0.789, julien: 0.727, xeno: 0.622, soleil: 0.56, zato: 0.614, peintresse: 0.25, demolisseur: 0.564, pooorc: 0.6, faucheuse: 0.335, pharaon: 0.5, rex: 0.418, pteroAlpha: 0.418, jungler: 0.472, calendrier: 0.3, braqueuse: 0.3, moutonArchi: 0.2, imposteur: 0.465, drh: 0.444, tposeGeant: 0.731, essaim: 0.512, balteux: 0.442, creature: 0.465, globe: 0.742 };
// Boss refaits le 10/12/2026 (Khaimera, Jayson et Lucía, la Main du bâtisseur, Adam Smasheur, dessin du DRH) : réétalonnés au banc,
// cible 54,7 s (médiane des boss mesurée avant le changement), moyenne sur 3 graines (le duo de braqueurs varie beaucoup d'un combat à l'autre).
// Globe-Trolleur (10/12/2026) : ×1,771 au banc avec un robot qui trouve toutes les manches, ×1,68 retenu (un joueur en trouve environ une sur deux ; les ignorer toutes rallonge le combat d'environ 11 %).
// Soleil (14/12/2026) : ×0,401 → ×0,56 (×1,4). Le plus rapide des boss au banc (visée humaine, 6 armes rares Nv 3, 3 étages : 61 s, médiane 86 s) ;
// sur les 49 armes, il tombait ~1,5× plus vite que la médiane aux étages 2-3. Après : 80 s (39 / 96 / 104 s par étage, médiane 34 / 99 / 121 s).
Object.assign(ZATO.level, {
  lane: ['Une ward ? 30 Narouuuz. La vision, ça se paie.', 'Je farm les sbires depuis 20 minutes. Toi, tu farm mes prix.'],
  gta: ['Précommande de GTA 6 : 80 Narouuuz. Livraison : un jour.', 'Un Uzi rose ? Il est d\'occasion. Il a beaucoup servi.'],
  glade: ['Une tuile, 2 Narouuuz. Un mouton, gratuit, il est venu tout seul.', 'Pépouze, pépouze… les prix aussi. Enfin presque.'],
  sus: ['Je vends des boutons d\'urgence. Ne les touche pas.', 'Moi ? Sus ? Je suis commerçant. C\'est pire.'],
  pal: ['Ce Pal travaille pour moi. Il est payé en croquettes.', 'Une Pal-sphère, 25 Narouuuz. Le Pal dedans n\'est pas inclus.'],
  nightcite: ['Tout est à −50 %. Le patch arrive. Les prix remontent.', 'Ce terminal est un bug. Il marche quand même.'],
  stray: ['Un chat est passé, il a renversé tout mon stock. Je t\'ai rien dit.', 'Je vends des croquettes au drone. Il les mange pas.'],
  armored: ['Un réacteur d\'épaule ? Occasion, 3 propriétaires, dont Balteux.', 'Ici on assemble. Toi, tu paies.'],
  nms: ['Ressources rares : 40 Narouuuz. Ou 18 quintillions de cailloux.', 'Chaque planète a son marchand. Toujours moi.'],
  geo: ['Une carte du monde, 30 Narouuuz. Floue, mais dédicacée.', 'On est où ? Chez Zato. Comme partout sur la carte.'],
});
Object.assign(LOU.level, {
  lane: ['On se marie au milieu de la lane ? Le jungler sera témoin. S\'il vient.'],
  gta: ['Notre mariage sortira avant GTA 6. Promis.'],
  glade: ['Un mariage pépouze, dans un petit jardin. Avec des moutons.'],
  sus: ['Je te fais confiance. Tu n\'es pas sus. Enfin… un peu.'],
  pal: ['On adoptera un Pal. Il travaillera pour nous. Non je rigole.'],
  nightcite: ['Même avec des bugs, c\'est oui. Toi aussi t\'es en version 1.0.'],
  stray: ['Tu es un chat, je suis une chatte, c\'est le destin.'],
  armored: ['Notre amour a un bouclier pulse. Comme Balteux.'],
  nms: ['Sur cette planète-ci, on dira oui. Sur la suivante aussi.'],
  geo: ['N\'importe où sur la carte, c\'est oui. Même en Belgique, sous la pluie.'],
});

// --- comportements ---
function kitAI(e, dt, F) {
  const d = KIT[e.type], px = decoy && !e.boss ? decoy.x : cx(P), py = decoy && !e.boss ? decoy.y : cy(P), ex = cx(e), ey = cy(e);
  if (d.shield) e.shield = true;
  const shoot = (s, ang) => { // tir visé (ou droit devant)
    const a = ang ?? Math.atan2(py - ey, px - ex);
    ebullets.push({ x: ex + Math.cos(a) * 14, y: ey + Math.sin(a) * 14, vx: Math.cos(a) * s.spd, vy: Math.sin(a) * s.spd, r: 6, kind: s.kind, txt: s.txt, life: 3, g: 0, rot: 0 });
  };
  switch (d.ai) {
    case 'walk': {
      if (d.chase && e.onGround && Math.abs(px - ex) < 500 && Math.abs(py - ey) < 90) e.dir = Math.sign(px - ex) || e.dir;
      e.vx = e.dir * d.spd; moveBody(e, dt, F.grav);
      if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1;
      if (d.shoot && e.t <= 0 && Math.abs(py - ey) < 120 && Math.abs(px - ex) < 520) { e.t = rand(d.shoot.cd, d.shoot.cd + 0.8); e.dir = Math.sign(px - ex) || 1; shoot(d.shoot, e.dir > 0 ? 0 : Math.PI); }
      break;
    }
    case 'charge': aiCharge(e, dt, F, ...d.args); break;
    case 'hop': aiHop(e, dt, F, ...d.args); break;
    case 'creatureTwin': if (e.link && !e.link.dead) { e.hp = e.link.hp; e.maxHp = e.link.maxHp; creatureBody(e, dt, F); } break;
    case 'dive': aiDive(e, dt, ...d.args); break;
    case 'float': {
      const tx = px + Math.sin(e.anim * 0.5 + (e.hx || 0)) * 180, ty = Math.max(70, py - 150);
      e.x += clamp(tx - ex, -1, 1) * 110 * dt; e.y += clamp(ty - ey, -1, 1) * 70 * dt; e.dir = px > ex ? 1 : -1;
      e.x = clamp(e.x, 32, RW - 32 - e.w); e.y = clamp(e.y, 40, H - 80);
      if (e.t <= 0 && dist(ex, ey, px, py) < 520) { e.t = rand(d.shoot.cd, d.shoot.cd + 0.8); shoot(d.shoot); }
      break;
    }
    case 'lob': {
      e.vx = e.dir * (d.spd || 0); moveBody(e, dt, F.grav);
      if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1;
      if (e.t <= 0 && Math.abs(px - ex) < 480) { e.t = rand(d.lob.cd, d.lob.cd + 0.8); lob(e, d.lob.n, d.lob.kind, d.lob.txt ? { txt: d.lob.txt } : {}); }
      break;
    }
    case 'turret': {
      e.vx = 0; moveBody(e, dt, F.grav); e.dir = px > ex ? 1 : -1;
      if (e.t <= 0 && dist(ex, ey, px, py) < 560) { e.t = rand(d.shoot.cd, d.shoot.cd + 0.6); shoot(d.shoot); }
      break;
    }
    case 'pinned': e.vx = e.vy = 0; break; // tourelle fixée au Mur (c'est le Mur qui tire)
    case 'leurre': e.vx = e.dir * 35; moveBody(e, dt, F.grav); if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1; break;
    case 'sus': { // innocent tant que Naru est loin ; de près, l'imposteur se révèle et fonce
      if (!e.reveal && dist(ex, ey, px, py) < 150) { e.reveal = true; e.say = 'SUS !'; e.sayLife = 1; floatText(ex, e.y - 20, 'ඞ IMPOSTEUR', '#e74c3c', 13); }
      if (e.reveal) aiCharge(e, dt, F, ...d.args);
      else { e.vx = e.dir * 35; moveBody(e, dt, F.grav); if (e.hitWall || (e.onGround && !groundAhead(e))) e.dir *= -1; }
      break;
    }
  }
}
function bossFan(e, kind, n, spd, extra = {}) { // éventail de tirs vers Naru
  const a0 = Math.atan2(cy(P) - cy(e), cx(P) - cx(e));
  for (let i = 0; i < n; i++) { const a = a0 + (i - (n - 1) / 2) * 0.18; ebullets.push(Object.assign({ x: cx(e), y: cy(e), vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 7, kind, life: 3.5, g: 0, rot: 0 }, extra)); }
}
function bossDash(e, line) { e.st = 'tele'; e.t = 0.55; e.dir = Math.sign(cx(P) - cx(e)) || 1; e.say = line; e.sayLife = 1.2; }
function kitBoss(e, dt, F) {
  const d = KIT_BOSS[e.type] || MINI_BOSS[e.type], rage = e.hp < e.maxHp / 2, k = rage ? 0.7 : 1;
  if (d.jokes && (e.jokeT = (e.jokeT ?? rand(2, 4)) - dt) <= 0 && !(e.sayLife > 0)) { e.jokeT = rand(4.5, 7.5); e.say = pick(d.jokes); e.sayLife = 2.2; } // mini-boss : il blague
  if (rage && !e.rageSaid) { e.rageSaid = true; { if (d.phase2) showBanner(d.phase2, '', '#fcee0a', 2, true, true); e.say = d.phase2 || 'Phase 2 !'; e.sayLife = 1.5; } } // la rage s'annonce dans tous les modes (12/12/2026)
  if (e.ghostT > 0) { e.ghostT -= dt; if (e.ghostT <= 0) e.intangible = false; }
  if (e.st === 'tele') { e.vx = 0; if (e.t <= 0) { e.st = 'charge'; e.t = 1.2; } }
  else if (e.st === 'charge') {
    e.vx = e.dir * (rage ? 560 : 460); if (d.move === 'fly') e.vy = clamp(cy(P) - cy(e), -1, 1) * 200;
    if (e.t <= 0 || e.hitWall) { e.st = 'idle'; e.t = 0.9 * k; if (e.hitWall) { shake = 8; groundWaves(e, 260); } }
  } else {
    if (d.move === 'walk') { const dx = cx(P) - cx(e); e.dir = Math.sign(dx) || 1; e.vx = (Math.abs(dx) > 200 ? 1 : Math.abs(dx) < 140 ? -0.6 : 0) * e.dir * d.spd * (rage ? 1.3 : 1); } // garde ses distances : il attaque, il ne colle pas
    else if (d.move === 'jump') { e.vx *= 0.9; if (e.onGround && Math.random() < dt * 0.8) { e.vy = -620; e.vx = clamp((cx(P) - cx(e)) * 1.2, -d.spd * 2, d.spd * 2); } }
    else if (d.move === 'fly') { const tx = cx(P) + Math.sin(time * 0.7) * 200, ty = 130 + Math.sin(time * 1.3) * 40; e.vx = clamp(tx - cx(e), -1, 1) * d.spd; e.vy = clamp(ty - cy(e), -1, 1) * 90; }
    else e.vx = 0;
    if (e.t <= 0) { pick(d.attacks)(e); if (e.st !== 'tele') e.t *= k; }
  }
  if (d.move === 'fly') { e.x += e.vx * dt; e.y += e.vy * dt; e.x = clamp(e.x, 32, W - 32 - e.w); e.y = clamp(e.y, 50, H - 140); e.hitWall = e.x <= 32 || e.x >= W - 32 - e.w; }
  else moveBody(e, dt, F.grav);
}

// --- dessin : un corps (forme + couleur), des yeux qui regardent Naru, un accessoire ---
function kitDraw(e) {
  const d = KIT[e.type] || KIT_BOSS[e.type] || MINI_BOSS[e.type], L = e.shapeOv ? { ...d.look, shape: e.shapeOv } : e.type === 'leurreSus' ? KIT_BOSS.imposteur.look : d.look, x = cx(e), y = cy(e), w = e.w, h = e.h, bob = e.onGround || EDEF[e.type].fly ? Math.sin(e.anim * 6) * 1.5 : 0;
  let col = L.col; if (L.random) col = e.rcol || (e.rcol = `hsl(${randi(0, 360)},70%,60%)`);
  ctx.save(); ctx.translate(x, y + bob);
  if (L.glitch && Math.random() < 0.08) ctx.translate(rand(-5, 5), 0);
  if (e.spin) ctx.rotate(e.spin); // patch 2.0 : bras-hélices
  if (L.ghost) ctx.globalAlpha *= 0.6;
  if (e.type === 'crewmate' || e.type === 'crewBleu') { if (e.reveal) ctx.translate(rand(-1, 1), 0); }
  ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2;
  if (L.shape === 'round') { ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, 7); ctx.fill(); ctx.stroke(); }
  else if (L.shape === 'box') { ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, 5); ctx.fill(); ctx.stroke(); }
  else if (L.shape === 'tall') { ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2 + 6, w, h - 6, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(0, -h / 2 + 6, w / 2.4, 0, 7); ctx.fill(); }
  else if (L.shape === 'bean') { // façon astronaute
    ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h - 4, [w / 2, w / 2, 4, 4]); ctx.fill(); ctx.stroke();
    ctx.fillRect(-w / 2, h / 2 - 8, w / 2.6, 8); ctx.fillRect(w / 2 - w / 2.6, h / 2 - 8, w / 2.6, 8);
    ctx.fillStyle = '#9ad0f5'; ctx.beginPath(); ctx.roundRect(e.dir > 0 ? -2 : -w / 2 + 2, -h / 2 + 5, w / 2 + 2, h / 4, 5); ctx.fill();
  } else if (L.shape === 'tpose') { // bras à l'horizontale, raides comme un bug
    ctx.fillRect(-w / 2, -h / 6, w, h / 6); ctx.beginPath(); ctx.roundRect(-w / 6, -h / 2 + 8, w / 3, h - 8, 4); ctx.fill(); ctx.beginPath(); ctx.arc(0, -h / 2 + 6, w / 7, 0, 7); ctx.fill();
  }
  if (L.globe) { ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, 7); ctx.clip(); ctx.fillStyle = '#27ae60'; for (const [x, y, rx, ry] of [[-0.25, -0.2, 0.22, 0.14], [-0.15, 0.22, 0.12, 0.2], [0.25, 0.05, 0.2, 0.26]]) { ctx.beginPath(); ctx.ellipse((x + Math.sin(time * 0.6) * 0.1) * w, y * h, rx * w, ry * h, 0.3, 0, 7); ctx.fill(); } ctx.restore(); } // le globe tourne
  if (L.blur) ctx.filter = 'blur(2.5px)'; // visage flouté
  if (L.shape !== 'bean') { // yeux
    const ey = L.shape === 'tall' || L.shape === 'tpose' ? -h / 2 + 5 : -h / 8, s = Math.max(2.5, Math.min(w, h) / 9), ox = e.dir * 2;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-s * 1.3 + ox, ey, s, 0, 7); ctx.arc(s * 1.3 + ox, ey, s, 0, 7); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(-s * 1.3 + ox + e.dir, ey, s / 2, 0, 7); ctx.arc(s * 1.3 + ox + e.dir, ey, s / 2, 0, 7); ctx.fill();
    if (e.st === 'tele' || e.reveal) { ctx.strokeStyle = '#111'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-s * 2.4, ey - s - 2); ctx.lineTo(-s * 0.4, ey - s); ctx.moveTo(s * 2.4, ey - s - 2); ctx.lineTo(s * 0.4, ey - s); ctx.stroke(); }
  }
  if (L.hat && !e.noHat && e.type !== 'leurreSus') { const fs = Math.max(12, Math.min(w, h) * (e.boss ? 0.55 : 0.6)); ctx.font = `${fs}px sans-serif`; ctx.textAlign = 'center'; ctx.globalAlpha = 1; ctx.fillText(L.hat, 0, -h / 2 + (e.boss ? 2 : 4)); }
  if (e.shield) { ctx.fillStyle = 'rgba(116,185,255,.7)'; ctx.fillRect(e.dir > 0 ? w / 2 - 2 : -w / 2 - 4, -h / 2 + 4, 6, h - 8); }
  ctx.restore();
}

// --- gimmicks de niveau ---
function kitLevelUpdate(dt) {
  const L = LV(); if (!L || state !== 'play') return;
  if (L.geo && room && !room.geoSaid && room.type !== 'boss') { room.geoSaid = true; const g = pick(GEO_PAYS); chat(pick([`${g[0]}. Je reconnais les poteaux.`, `${g[1]} 100 % ${g[0]}, regarde la terre`, `on est en ${g[0]} non ?`, 'Belgique. Il pleut. Évident.', 'aucune idée, je clique au milieu de l\'océan', `${g[0]} ! (5 000 points)`])); }
  if (L.wanted && room.type !== 'boss') { // GTA : tuer vite fait monter les étoiles ; à 3, la police débarque
    P.wantedT = Math.max(0, (P.wantedT || 0) - dt * 0.35);
    if (P.wantedT >= 3 && !room.policeT && room.enemies.some(e => !e.dead)) {
      room.policeT = 1; P.wantedT = 0;
      for (let k = 0; k < 2; k++) spawnEnemy(room, 'flic', k ? W - 90 : 60, groundY('flic'));
      showBanner('★★★ LA POLICE ARRIVE', 'Tu as tué trop vite : deux flics de plus', '#2e86de', 1.6, true, true);
    }
  }
}
function kitOnKill(e) { const L = LV(); if (L && L.wanted && !e.boss) P.wantedT = (P.wantedT || 0) + 1; }
function kitBg(b, F, first) {
  const T = (t, x, y, s, c) => { b.font = `${s}px sans-serif`; b.textAlign = 'center'; b.fillStyle = c || '#fff'; b.fillText(t, x, y); };
  b.globalAlpha = 0.35;
  switch (F.deco) {
    case 'lane': for (let x = 0; x < W; x += 160) { b.fillStyle = '#2c3e50'; b.fillRect(x + 40, 200, 26, 230); b.fillStyle = '#5dade2'; b.fillRect(x + 36, 190, 34, 14); } b.strokeStyle = '#9ad0f5'; b.lineWidth = 3; b.setLineDash([16, 12]); b.beginPath(); b.moveTo(0, 360); b.lineTo(W, 360); b.stroke(); b.setLineDash([]); for (let k = 0; k < 8; k++) T('🌲', rand(20, W - 20), rand(120, 180), 30); break;
    case 'gta': b.fillStyle = '#ff9f43'; b.beginPath(); b.arc(W / 2, 330, 120, Math.PI, 0); b.fill(); for (let x = 0; x < W; x += 70) { const hh = rand(120, 260); b.fillStyle = '#1e0f2e'; b.fillRect(x, 430 - hh, 60, hh); } for (let k = 0; k < 6; k++) T('🌴', rand(20, W - 20), rand(300, 420), 44); break;
    case 'glade': for (let k = 0; k < 5; k++) { const x = 80 + k * 200; b.fillStyle = '#f3d9a4'; b.fillRect(x, 300, 90, 120); b.fillStyle = '#c0392b'; b.beginPath(); b.moveTo(x - 10, 300); b.lineTo(x + 45, 250); b.lineTo(x + 100, 300); b.fill(); } for (let k = 0; k < 20; k++) T(pick(['🌸', '🌼', '🌷']), rand(10, W - 10), rand(380, 430), 16); for (let k = 0; k < 4; k++) T('🐑', rand(20, W - 20), rand(330, 400), 22); break;
    case 'sus': b.strokeStyle = '#9aa5b1'; b.lineWidth = 3; for (let x = 40; x < W; x += 180) { b.strokeRect(x, 150, 140, 260); b.beginPath(); b.arc(x + 70, 220, 26, 0, 7); b.stroke(); } for (let k = 0; k < 4; k++) T('ඞ', rand(30, W - 30), rand(120, 400), 28, '#e74c3c'); for (let k = 0; k < 30; k++) { b.fillStyle = '#fff'; b.fillRect(rand(0, W), rand(30, 120), 2, 2); } break;
    case 'pal': for (let k = 0; k < 3; k++) { const x = 100 + k * 320; b.fillStyle = '#7f8c8d'; b.fillRect(x, 220, 160, 200); b.fillRect(x + 120, 160, 24, 70); b.fillStyle = '#dfe6e9'; for (let i = 0; i < 3; i++) { b.beginPath(); b.arc(x + 132 + i * 8, 140 - i * 18, 12 + i * 4, 0, 7); b.fill(); } } for (let k = 0; k < 5; k++) T(pick(['🐑', '🐧', '🦊', '🐤']), rand(20, W - 20), rand(400, 430), 20); break;
    case 'nightcite': for (let x = 0; x < W; x += 60) { const hh = rand(180, 360); b.fillStyle = '#140a24'; b.fillRect(x, 430 - hh, 52, hh); for (let y = 430 - hh + 10; y < 420; y += 16) { b.fillStyle = pick(['#fcee0a', '#00f0ff', '#ff2a6d', '#140a24', '#140a24']); b.fillRect(x + 8 + randi(0, 3) * 10, y, 6, 6); } } break;
    case 'stray': for (let x = 0; x < W; x += 90) { const hh = rand(200, 330); b.fillStyle = '#2b2b40'; b.fillRect(x, 430 - hh, 84, hh); b.fillStyle = pick(['#e056fd', '#e0a458', '#7ed6df']); b.fillRect(x + 10, 430 - hh + 20, 40, 10); } b.strokeStyle = '#555'; b.lineWidth = 2; for (let k = 0; k < 5; k++) { b.beginPath(); b.moveTo(rand(0, W), 40); b.quadraticCurveTo(rand(0, W), 140, rand(0, W), 60); b.stroke(); } break;
    case 'armored': for (let k = 0; k < 6; k++) { const x = rand(0, W - 120); b.fillStyle = '#2d2d2d'; b.fillRect(x, rand(200, 300), rand(60, 140), 300); } b.fillStyle = '#e17055'; for (let k = 0; k < 10; k++) b.fillRect(rand(0, W), rand(60, 200), 3, 3); b.fillStyle = 'rgba(255,120,60,.5)'; b.fillRect(0, 410, W, 20); break;
    case 'geo': { // une carte du monde : méridiens, continents, pins
      b.strokeStyle = '#9ad0f5'; b.lineWidth = 1; for (let x = 0; x < W; x += 80) { b.beginPath(); b.moveTo(x, 40); b.lineTo(x, 430); b.stroke(); } for (let y = 60; y < 430; y += 60) { b.beginPath(); b.moveTo(0, y); b.lineTo(W, y); b.stroke(); }
      b.fillStyle = '#7bc96f'; for (const [x, y, rx, ry] of [[170, 170, 110, 70], [230, 300, 55, 90], [470, 150, 70, 40], [500, 280, 60, 95], [690, 170, 150, 70], [800, 330, 60, 35]]) { b.beginPath(); b.ellipse(x, y, rx, ry, 0.2, 0, 7); b.fill(); }
      for (let k = 0; k < 7; k++) T('📍', rand(40, W - 40), rand(110, 360), 26); T('🧭', W - 70, 90, 40); break; }
    case 'nms': { const hue = (F.hue ?? 260); b.fillStyle = `hsl(${hue},60%,55%)`; b.beginPath(); b.arc(W * 0.75, 140, 70, 0, 7); b.fill(); b.fillStyle = `hsl(${(hue + 120) % 360},60%,65%)`; b.beginPath(); b.arc(W * 0.2, 90, 30, 0, 7); b.fill(); for (let k = 0; k < 40; k++) { b.fillStyle = '#fff'; b.fillRect(rand(0, W), rand(20, 260), 2, 2); } for (let k = 0; k < 6; k++) T(pick(['🍄', '🌵', '🪨', '🌿']), rand(20, W - 20), rand(390, 430), 30); break; }
  }
  b.globalAlpha = 1;
  if (first) { bgSign(b, F.sign[0], W / 2, 130, F.sign[1], '#fff', 24); b.fillStyle = '#eee'; b.font = 'italic 13px "Trebuchet MS"'; b.textAlign = 'center'; b.fillText(F.tag, W / 2, 156); }
}
// === GEONARUGUESSR : LE GLOBE-TROLLEUR ===
// Le cœur du jeu : des MANCHES. Un indice s'affiche, des pays sont posés au sol ; Naru doit être au-dessus du bon
// (sol ou plateforme) à la fin du chrono. Bonne réponse : « 5 000 POINTS », le globe est sonné (+60 % de dégâts) ; mauvaise : +2 min de
// retard et des pins tombent sur Naru. Entre les manches : pins visés (repère au sol), rose des vents, éventails.
// Phase 2 (Duel) : une bonne réponse inflige aussi des dégâts directs (×1,5), et la caméra à 360° balaie le sol (saute).
// Phase 3 (NMPZ) : 4 pays, chrono plus court, Naru spawne au hasard à chaque manche ; et le globe « zoome sur un pixel » :
// ne bouge plus pendant 2,6 s (tirer est permis, il encaisse +40 %), sinon chaque mouvement fait mal.
const GEO_PAYS = [
  ['Belgique', '🇧🇪', '🧇 Gaufres, frites, il pleut… et Naru est en retard'],
  ['France', '🇫🇷', '🥖 Baguette sous le bras, grève à la gare'],
  ['Australie', '🇦🇺', '🦘 Un kangourou traverse. On roule à gauche.'],
  ['Japon', '🇯🇵', '🍣 Sushis, et le train est pile à l\'heure'],
  ['Brésil', '🇧🇷', '⚽ Terre rouge, foot sur la plage'],
  ['Canada', '🇨🇦', '🍁 Sirop d\'érable, un élan, « désolé »'],
  ['Italie', '🇮🇹', '🍝 Pâtes, scooters, on parle avec les mains'],
  ['Mexique', '🇲🇽', '🌮 Tacos, cactus, sombrero'],
  ['Suisse', '🇨🇭', '🏔️ Chocolat, montres, montagnes'],
  ['Kenya', '🇰🇪', '🦁 Savane, et la voiture-caméra a un tuba'],
  ['Égypte', '🇪🇬', '🐫 Pyramides, chameaux, sable à perte de vue'],
  ['Norvège', '🇳🇴', '❄️ Fjords, aurores boréales, saumon'],
];
function bossGlobe(e, dt, F) {
  const ph = bossPhase(e, ['Manche 1 : où suis-je ?', 'Duel : dégâts ×1,5', 'NMPZ : pas bouger, pas tourner, pas zoomer']);
  if (!e.pins) { e.pins = []; e.t = 1.2; e.roundT = 2.5; }
  if (e.phaseNew && ph === 2) { bossTxt(e, 'Duel ! Tes bonnes réponses me font mal. Si tu en as.', 1.8); floatText(W / 2, 100, 'Bonne réponse = gros dégâts. La caméra à 360° balaie le sol : saute !', '#7ed6df', 14); chat(pick(['DUEL', 'multiplicateur ×1,5 KEKW']), 'Klorokin'); }
  if (e.phaseNew && ph === 3) { bossTxt(e, 'NMPZ. Et tu spawnes au hasard.', 1.8); floatText(W / 2, 100, 'NMPZ : quand il zoome, NE BOUGE PLUS (mais tire !)', '#ffd93d', 14); chat('NMPZ ??? il est fou', 'Valentin'); }
  if (e.geoRes) { e.geoRes.t -= dt; if (e.geoRes.t <= 0) e.geoRes = null; }
  // pins : un repère suit Naru, se fige, puis le pin tombe du ciel
  for (const p of e.pins) {
    if (p.follow > 0) { p.follow -= dt; p.x = clamp(cx(P), 40, W - 40); }
    p.t -= dt;
    if (p.t <= 0 && !p.done) { p.done = true; shake = 4; burst(p.x, FY, '#ff4757', 10, 200, 3); if (rectHitP(p.x - 22, 0, 44, FY)) { damagePlayer(1, p.x); floatText(cx(P), P.y - 26, pick(['PIN PILE DESSUS', '0 km. Aïe.']), '#ff4757', 12); } }
  }
  e.pins = e.pins.filter(p => p.t > -0.5);
  // la caméra à 360° qui balaie le sol (phase 2+)
  if (e.sweep) {
    const s = e.sweep;
    if ((s.warn -= dt) <= 0) {
      s.x += s.dir * s.spd * dt;
      if (!s.hit && rectHitP(s.x - 16, FY - 44, 32, 44)) { s.hit = true; damagePlayer(1, s.x); floatText(cx(P), P.y - 26, 'PHOTOGRAPHIÉ (et flouté)', '#7ed6df', 12); }
      if (s.x < -60 || s.x > W + 60) e.sweep = null;
    }
  }
  geoRound(e, dt, ph);
  if (ph >= 3) geoNmpz(e, dt);
  if (e.stun > 0) { e.stun -= dt; e.vx = 0; moveBody(e, dt, F.grav); if (e.stun <= 0) { e.vulnK = null; bossTxt(e, pick(['Coup de chance.', 'J\'avais mal cliqué.', 'La carte était floue !']), 1.2); } return; }
  if (e.nmpz && e.nmpz.on > 0) { e.vx = 0; moveBody(e, dt, F.grav); return; } // il zoome : il ne bouge pas, il n'attaque pas
  // déplacement : il rebondit comme un globe qu'on a fait tourner trop fort
  e.vx *= 0.92; if (e.onGround && Math.random() < dt * 0.7) { e.vy = -580; e.vx = clamp((cx(P) - cx(e)) * 1.1, -300, 300); }
  moveBody(e, dt, F.grav);
  if (e.t > 0 || (e.nmpz && e.nmpz.warn > 0)) return;
  const q = e.quiz ? 1.6 : 1, r = Math.random(); // pendant une manche, il laisse réfléchir (un peu)
  if (r < 0.35) {
    const n = Math.round((ph >= 2 ? 3 : 2) * BK());
    for (let i = 0; i < n; i++) e.pins.push({ x: clamp(cx(P) + (i ? rand(-170, 170) : 0), 40, W - 40), t: 1.25 + i * 0.3, follow: i ? 0 : 0.6 });
    bossTxt(e, pick(['Je place mon pin… ici.', 'Pin !', 'Clic. Valider.']), 1); e.t = BCD(1.9) * q;
  } else if (r < 0.55 && ph >= 2 && !e.sweep) {
    const dir = Math.random() < 0.5 ? 1 : -1; e.sweep = { dir, x: dir > 0 ? -30 : W + 30, spd: 340, warn: 0.9 };
    bossTxt(e, 'Panorama à 360° !', 1.2); e.t = BCD(2) * q;
  } else if (r < 0.77) { bossRing(e, 'text', Math.round(8 * BK()), 200, { txt: pick(['N', 'S', 'E', 'O']) }); bossTxt(e, pick(['Le nord ? Par là.', 'Rose des vents !']), 1); e.t = BCD(1.7) * q; }
  else { bossFan(e, 'text', ph >= 3 ? 5 : 3, 320, { txt: '📍' }); bossTxt(e, '4 999 km. Presque.', 1); e.t = BCD(1.5) * q; }
}
function geoSpawn() { // phase 3 : Naru apparaît au hasard dans l'arène (sur une case libre)
  for (let k = 0; k < 40; k++) {
    const x = rand(60, W - 60 - P.w), y = rand(2, 8) * TILE, free = (px, py) => !tileAt(Math.floor(px / TILE), Math.floor(py / TILE));
    if (free(x, y) && free(x + P.w, y) && free(x, y + P.h) && free(x + P.w, y + P.h)) { P.x = x; P.y = y; P.vx = P.vy = 0; burst(cx(P), cy(P), '#7ed6df', 14, 200, 3); floatText(cx(P), P.y - 20, 'Spawn au hasard !', '#7ed6df', 13); return; }
  }
}
function geoRound(e, dt, ph) {
  const qz = e.quiz;
  if (!qz) {
    if ((e.roundT -= dt) > 0 || (e.nmpz && (e.nmpz.on > 0 || e.nmpz.warn > 0))) return;
    const n = ph >= 3 ? 4 : 3, opts = shuffle(GEO_PAYS.slice()).slice(0, n), zw = (W - 80) / n;
    e.quiz = { opts, ans: randi(0, n - 1), zones: opts.map((o, i) => ({ x: 40 + i * zw + 8, w: zw - 16 })) };
    e.quiz.t = e.quiz.max = [6.5, 5.5, 4.5][ph - 1];
    e.round = (e.round || 0) + 1;
    if (e.round === 1) floatText(W / 2, 235, 'Place-toi au-dessus du bon pays avant la fin du chrono !', '#7ed6df', 14, 2.5); // l'encart du haut dit déjà « MANCHE n »
    if (ph >= 3) geoSpawn();
    return;
  }
  if ((qz.t -= dt) > 0) return;
  const got = qz.zones.findIndex(z => cx(P) >= z.x && cx(P) <= z.x + z.w), good = qz.opts[qz.ans]; // la colonne compte, à n'importe quelle hauteur
  e.quiz = null; e.roundT = BCD([12, 10.5, 9][ph - 1]);
  if (got === qz.ans) {
    if (ph >= 2) { const k = ph >= 3 ? 2 : 1.5; hurtEnemy(e, e.maxHp * 0.05 * k, 0, false, true); floatText(cx(e), e.y - 46, `DUEL ×${k === 2 ? 2 : '1,5'}`, '#ffd93d', 15); }
    if (e.dead) return;
    e.stun = 2.6; e.vulnK = 1.6; e.vy = 0; shake = 8; burst(cx(e), cy(e), '#ffd93d', 24, 280, 4);
    e.geoRes = { ok: true, txt: `5 000 POINTS : ${good[1]} ${good[0]} !`, t: 1.8 };
    bossTxt(e, pick(['Impossible. Tu as triché.', 'Il a regardé le chat !', 'Même les pros font pas ça.']), 1.6);
    chat(pick(['5K !!!', 'GG le 5 000', 'il connaît ses drapeaux', `${good[0]} évidemment`]));
  } else {
    retard += 2;
    e.geoRes = { ok: false, txt: `0 POINT. C'était ${good[1]} ${good[0]}. (+2 min)`, t: 2 };
    for (let i = 0; i < Math.round(3 * BK()); i++) e.pins.push({ x: clamp(cx(P) + (i - 1) * 70, 40, W - 40), t: 0.9 + i * 0.12, follow: 0 });
    bossTxt(e, got < 0 ? pick(['Pas de réponse ? 0 point.', 'Le chrono, fiston.']) : pick(['12 000 km. Joli.', 'Belgique ? Encore ?', 'Tu as cliqué en mer.']), 1.6);
    chat(pick(['0 point KEKW', 'c\'était évident pourtant', 'NARU LA CARTE', `c'était ${good[0]} !!`]));
  }
}
function geoNmpz(e, dt) { // phase 3 : il zoome sur un pixel ; bouger fait mal, tirer est permis (il encaisse +40 %)
  const z = e.nmpz || (e.nmpz = { t: 3, warn: 0, on: 0, cd: 0 });
  if (z.on > 0) {
    z.on -= dt; e.vulnK = 1.4;
    const moved = Math.abs(P.vx) > 40 || !P.onGround || P.dashT > 0;
    if (moved && (z.cd -= dt) <= 0) { z.cd = 0.8; damagePlayer(1, cx(e), true); floatText(cx(P), P.y - 28, 'TU AS BOUGÉ (NMPZ)', '#ff4757', 13); }
    if (z.on <= 0) { e.vulnK = null; z.t = BCD(9); bossTxt(e, 'Bon. Tu peux bouger.', 1); }
  } else if (z.warn > 0) { z.warn -= dt; if (z.warn <= 0) { z.on = 2.6; z.cd = 0; } }
  else if (!e.quiz && !(e.stun > 0) && e.roundT > 4.5 && (z.t -= dt) <= 0) {
    z.warn = 1.1; e.pins = []; e.sweep = null;
    showBanner('NMPZ', 'Il zoome sur un pixel : ne bouge plus… mais tire !', '#ffd93d', 1.4, true, true);
    bossTxt(e, 'Zoom… sur… un… pixel…', 2.2); chat(pick(['personne bouge', 'NMPZ !!', 'chut, il zoome']));
  }
}
function drawGlobeFx(e) {
  const q = e.quiz;
  if (q) { // les pays au sol, et l'indice en haut avec son chrono
    q.zones.forEach((z, i) => {
      const o = q.opts[i], on = cx(P) >= z.x && cx(P) <= z.x + z.w;
      ctx.fillStyle = on ? 'rgba(126,214,223,.12)' : 'rgba(245,230,200,.04)'; ctx.fillRect(z.x, TILE, z.w, FY - 8 - TILE); // toute la colonne
      ctx.fillStyle = on ? 'rgba(126,214,223,.55)' : 'rgba(245,230,200,.28)'; ctx.fillRect(z.x, FY - 8, z.w, 8);
      ctx.strokeStyle = on ? '#7ed6df' : 'rgba(245,230,200,.6)'; ctx.lineWidth = 2; ctx.strokeRect(z.x, FY - 8, z.w, 8);
      ctx.font = 'bold 15px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#111'; ctx.fillStyle = on ? '#7ed6df' : '#fff';
      ctx.strokeText(`${o[1]} ${o[0]}`, z.x + z.w / 2, FY - 16); ctx.fillText(`${o[1]} ${o[0]}`, z.x + z.w / 2, FY - 16);
    });
    const clue = q.opts[q.ans][2], bw = Math.max(420, clue.length * 9.5), bx = W / 2 - bw / 2, by = 98; // sous la mini-carte
    ctx.fillStyle = 'rgba(11,42,74,.9)'; ctx.beginPath(); ctx.roundRect(bx, by, bw, 50, 8); ctx.fill(); ctx.strokeStyle = '#7ed6df'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#7ed6df'; ctx.font = 'bold 11px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.fillText(`MANCHE ${e.round} : OÙ SOMMES-NOUS ?`, W / 2, by + 15);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 16px "Trebuchet MS"'; ctx.fillText(clue, W / 2, by + 35);
    const k = Math.max(0, q.t / q.max); ctx.fillStyle = k < 0.3 ? '#ff4757' : '#ffd93d'; ctx.fillRect(bx + 6, by + 43, (bw - 12) * k, 4);
  }
  if (e.geoRes) { const r = e.geoRes; ctx.font = 'bold 20px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.lineWidth = 5; ctx.strokeStyle = '#111'; ctx.fillStyle = r.ok ? '#ffd93d' : '#ff4757'; ctx.strokeText(r.txt, W / 2, 176); ctx.fillText(r.txt, W / 2, 176); }
  for (const p of e.pins) { // repère au sol, puis le pin qui tombe
    if (!p.done) {
      const lock = p.follow <= 0; ctx.strokeStyle = lock ? '#ff4757' : 'rgba(255,71,87,.5)'; ctx.lineWidth = lock ? 3 : 2; ctx.beginPath(); ctx.ellipse(p.x, FY - 2, 24, 7, 0, 0, 7); ctx.stroke();
      if (p.t < 0.35) { const y = FY - 14 - (p.t / 0.35) * (FY - 40); ctx.font = '30px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('📍', p.x, y); }
    } else { ctx.font = '30px sans-serif'; ctx.textAlign = 'center'; ctx.globalAlpha = Math.max(0, 1 + p.t * 2); ctx.fillText('📍', p.x, FY - 6); ctx.globalAlpha = 1; }
  }
  const s = e.sweep;
  if (s) {
    if (s.warn > 0) { const x = s.dir > 0 ? 40 : W - 40; ctx.fillStyle = `rgba(126,214,223,${0.5 + 0.5 * Math.sin(time * 18)})`; ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(s.dir > 0 ? '⮕' : '⬅', x, FY - 16); }
    else { ctx.fillStyle = 'rgba(126,214,223,.25)'; ctx.fillRect(s.x - 16, FY - 44, 32, 44); ctx.font = '26px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('📷', s.x, FY - 14); }
  }
  const z = e.nmpz;
  if (z && (z.warn > 0 || z.on > 0)) { // le viseur du zoom sur le globe, et l'avertissement au-dessus de Naru
    const R = 30 + (z.on > 0 ? Math.sin(time * 6) * 4 : 14); ctx.strokeStyle = '#ffd93d'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx(e), cy(e), R, 0, 7); ctx.moveTo(cx(e) - R - 8, cy(e)); ctx.lineTo(cx(e) + R + 8, cy(e)); ctx.moveTo(cx(e), cy(e) - R - 8); ctx.lineTo(cx(e), cy(e) + R + 8); ctx.stroke();
    ctx.font = 'bold 13px "Trebuchet MS"'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#111'; ctx.fillStyle = z.on > 0 ? '#ff4757' : '#ffd93d';
    const t = z.on > 0 ? `🚫 NE BOUGE PLUS ${z.on.toFixed(1)}` : 'NMPZ…'; ctx.strokeText(t, cx(P), P.y - 34); ctx.fillText(t, cx(P), P.y - 34);
  }
}
// No Naru's Sky : une planète différente à chaque partie (couleurs et gravité)
function rollPlanet() {
  const L = LEVELS.find(l => l.key === 'nms'); if (!L) return;
  const hue = randi(0, 360); L.hue = hue; L.grav = pick([900, 1200, 1500, 1800, 2100]);
  L.bg = [`hsl(${hue},45%,10%)`, `hsl(${(hue + 40) % 360},45%,30%)`]; L.top = `hsl(${(hue + 180) % 360},60%,60%)`; L.plat = `hsl(${(hue + 90) % 360},55%,65%)`;
  L.name = 'No Naru\'s Sky : ' + pick(['Planète Pépouze', 'Naru-Prime', 'BFO-7', 'Potichatopia', 'Retardia IV', 'Croquettus Major']) + ` (gravité ${Math.round(L.grav / 18)} %)`;
}
// Stray : le perso joué devient un chat (même couleurs)
function drawCatNaru(p) {
  const ch = CHARS[p.char || charKey] || CHARS.naru, x = cx(p), y = p.y + p.h, run = Math.abs(p.vx) > 20 ? Math.sin(p.anim * 14) * 3 : 0;
  ctx.save(); ctx.translate(x, y); ctx.scale(p.facing, 1);
  ctx.fillStyle = ch.body; ctx.beginPath(); ctx.ellipse(-2, -12, 15, 9, 0, 0, 7); ctx.fill();
  ctx.fillRect(-12, -6, 4, 6 + run); ctx.fillRect(6, -6, 4, 6 - run);
  ctx.strokeStyle = ch.body; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-15, -14); ctx.quadraticCurveTo(-26, -24, -20, -34 + Math.sin(time * 4) * 3); ctx.stroke();
  ctx.restore();
  drawCatHead(x + p.facing * 12, y - 24, 11, ch.body);
  ctx.fillStyle = CHARS[p.char || charKey].band; ctx.fillRect(x + p.facing * 12 - 10, y - 32, 20, 4); // le bandeau, même en chat
}
for (const L of KIT_LEVELS) { L.icon = L.sign[0].split(' ')[0]; L.desc = L.tag; }

// ---------- boucle ----------
P = newPlayer(); time = 0;
fetchCommunity(); fetchBoard(D().key); // classement de l'écran d'accueil, chargé une fois (puis à chaque changement de difficulté / retour au menu)
let last = performance.now(), acc = 0;
const STEP = 1 / 60;
function loop(now) {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  while (acc >= STEP) {
    pollGamepad();
    if (state === 'title' && (hit('ArrowLeft', 'KeyA', 'KeyQ') || hit('ArrowRight', 'KeyD'))) { // les flèches, ou les touches de déplacement du jeu
      diffIdx = (diffIdx + (hit('ArrowRight', 'KeyD') ? 1 : DIFFS.length - 1)) % DIFFS.length; store.set('nns-diff', diffIdx);
      if (!boards[D().key] || boards[D().key].status !== 'loading') fetchBoard(D().key);
    }
    if (state === 'title' && hit('KeyC', 'PageDown')) cycleChar(1);
    if (state === 'title' && hit('PageUp')) cycleChar(-1);
    if (state === 'title' && hit('Enter', 'Space')) { if (charOk(charKey)) startGame(); else chat('perso verrouillé : objectif commun !'); }
    else if ((state === 'dead' || (state === 'win' && !(entry && entry.active))) && hit('Enter')) { state = 'title'; shake = 0; fetchBoard(D().key); fetchCommunity(); }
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
