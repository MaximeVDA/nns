// ============================================================
//  Narudjo Ninja Storm — classement des meilleurs temps (Cloudflare Worker)
//  Reprise de l'ancien api/scores.php du NAS, mêmes règles.
//  GET  /scores?difficulty=facile   -> { scores: [...] }
//  POST /scores  {pseudo?, pid, difficulty, retard, time, rescued, char, weapon, rar, lvl, potis}
//       Un seul temps par joueur et par difficulté (joueur = IP hachée ou jeton pid du navigateur) :
//       -> { improved: false, best, rank }  pas mieux que son record, rien n'est enregistré
//       -> { needPseudo: true }             record, mais pseudo inconnu : renvoyer avec pseudo
//       weapon/rar/lvl : arme de fin de run ; potis : noms des potichats secourus (déc. 2026)
//       -> { ok, id, rank, total, scores }
//  GET  /community                -> { total, tiers: [seuils] }
//  POST /run   {rescued, difficulty, time}  -> { ok, added, total, tiers }
//       added : potichats × COMM_K de la difficulté (Facile ×1, Normal ×1,5, Lolaptite ×2), arrondi
//       Objectif commun : les potichats sauvés par tous les joueurs (parties perdues comprises)
//       débloquent du contenu par paliers. Les seuils sont ici : on les règle sans republier le jeu.
//  Stockage : base D1 « nns-scores » (voir schema.sql).
// ============================================================

const DIFFS = ['facile', 'normal', 'difficile'];
const KEEP_PER_DIFF = 100;   // nombre de temps conservés par difficulté
const TOP = 10;              // nombre de temps renvoyés
const COOLDOWN = 20;         // secondes minimum entre deux envois d'une même IP
// paliers de l'objectif commun (potichats sauvés, cumul). Le contenu de chaque palier est dans le jeu (TIERS).
const TIERS = [50, 120, 220, 350, 500, 700, 950, 1250, 1600, 2000, 2500, 3000];
const CHARS = ['naru', 'julien', 'lola', 'vins', 'lou', 'zato']; // personnages jouables (icône au classement)
const RUN_MAX = 12;          // une partie ne compte pas plus de 12 potichats (on en sauve 4 à 7)
const COMM_K = { facile: 1, normal: 1.5, difficile: 2 }; // un potichat sauvé compte ×K pour l'objectif commun : jouer plus dur fait avancer les paliers plus vite (déc. 2026)
const RUN_COOLDOWN = 30;     // secondes minimum entre deux parties envoyées par une même IP
const ORIGINS = [/^https:\/\/maximevda\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];

const ORDER = 'ORDER BY retard, time, date';

function cors(req) {
  const o = req.headers.get('Origin') || '';
  return ORIGINS.some(r => r.test(o))
    ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' }
    : {};
}

function json(req, body, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors(req) },
  });
}

async function top(db, diff) {
  const { results } = await db.prepare(`SELECT id, pseudo, retard, time, rescued, char, weapon, rar, lvl, potis, date FROM scores WHERE difficulty = ? ${ORDER} LIMIT ?`)
    .bind(diff, TOP).all();
  for (const r of results) { try { r.potis = r.potis ? JSON.parse(r.potis) : null; } catch { r.potis = null; } }
  return results;
}

function int(v, min, max) {
  return Number.isInteger(v) && v >= min && v <= max ? v : null;
}

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function total(db) {
  return (await db.prepare('SELECT rescued FROM community WHERE id = 1').first('rescued')) || 0;
}

async function community(req, db, url) {
  if (req.method === 'GET' && url.pathname === '/community') return json(req, { total: await total(db), tiers: TIERS });
  if (req.method !== 'POST' || url.pathname !== '/run') return json(req, { error: 'Méthode non autorisée' }, 405);
  let input;
  try { input = await req.json(); } catch { input = null; }
  if (!input || typeof input !== 'object') return json(req, { error: 'Requête invalide' }, 400);
  const rescued = int(input.rescued, 0, 30), time = int(input.time, 0, 100000);
  if (rescued === null || time === null || !DIFFS.includes(String(input.difficulty ?? ''))) return json(req, { error: 'Partie invalide' }, 400);
  const now = Math.floor(Date.now() / 1000);
  const ip = await sha((req.headers.get('CF-Connecting-IP') || '') + 'nns-run');
  const last = await db.prepare('SELECT last FROM cooldown WHERE ip = ?').bind(ip).first('last');
  if (last && now - last < RUN_COOLDOWN) return json(req, { error: 'Doucement !' }, 429);
  const n = Math.round(Math.min(rescued, RUN_MAX) * COMM_K[input.difficulty]);
  await db.batch([
    db.prepare('INSERT INTO cooldown (ip, last) VALUES (?, ?) ON CONFLICT(ip) DO UPDATE SET last = excluded.last').bind(ip, now),
    db.prepare('INSERT INTO community (id, rescued, runs) VALUES (1, ?, 1) ON CONFLICT(id) DO UPDATE SET rescued = rescued + excluded.rescued, runs = runs + 1').bind(n),
  ]);
  return json(req, { ok: true, added: n, total: await total(db), tiers: TIERS });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const db = env.DB;
    if (url.pathname === '/community' || url.pathname === '/run') return community(req, db, url);
    if (url.pathname !== '/scores') return json(req, { error: 'Introuvable' }, 404);

    if (req.method === 'GET') {
      let diff = url.searchParams.get('difficulty') || 'facile';
      if (!DIFFS.includes(diff)) diff = 'facile';
      return json(req, { scores: await top(db, diff) });
    }
    if (req.method !== 'POST') return json(req, { error: 'Méthode non autorisée' }, 405);

    // --- validation ---
    let input;
    try { input = await req.json(); } catch { input = null; }
    if (!input || typeof input !== 'object') return json(req, { error: 'Requête invalide' }, 400);

    // pseudo facultatif : s'il manque, on reprend celui que le serveur connaît pour ce joueur
    const pseudoIn = String(input.pseudo ?? '').replace(/\s+/gu, ' ').trim();
    if (pseudoIn && !/^[\p{L}\p{N} _\-.]{2,16}$/u.test(pseudoIn)) return json(req, { error: 'Pseudo invalide (2 à 16 lettres, chiffres, espace, - _ .)' }, 400);
    const diff = String(input.difficulty ?? '');
    if (!DIFFS.includes(diff)) return json(req, { error: 'Difficulté inconnue' }, 400);
    const retard = int(input.retard, 1, 100000), time = int(input.time, 60, 100000), rescued = int(input.rescued, 0, 30);
    if (retard === null || time === null || rescued === null) return json(req, { error: 'Score invalide' }, 400);
    const char = CHARS.includes(String(input.char ?? '')) ? String(input.char) : 'naru';
    // arme et potichats de la run : facultatifs, juste affichés (le jeu vérifie que l'arme et les potichats existent)
    const weapon = /^[a-z0-9_]{1,24}$/i.test(String(input.weapon ?? '')) ? String(input.weapon) : null;
    const rar = int(input.rar, 0, 3), lvl = int(input.lvl, 0, 9);
    const potis = Array.isArray(input.potis) && input.potis.length <= 30 && input.potis.every(n => typeof n === 'string' && /^[\p{L}\p{N} '’\-.!]{1,32}$/u.test(n))
      ? JSON.stringify(input.potis) : null;

    // --- qui joue ? IP hachée + jeton aléatoire gardé par le navigateur (déc. 2026) ---
    // Un seul temps par joueur et par difficulté : on reconnaît le joueur à son IP OU à son jeton
    // (le jeton suit le joueur si son IP change ; l'IP le suit s'il vide son navigateur).
    // Les temps d'avant (ni IP ni jeton) sont rattachés au joueur par leur pseudo.
    const now = Math.floor(Date.now() / 1000);
    const salt = env.SALT || 'nns';
    const ipRaw = req.headers.get('CF-Connecting-IP') || '';
    const ip = await sha(ipRaw + 'nns');                    // anti-spam (table cooldown, vidée après une heure)
    const who = ipRaw ? await sha(ipRaw + salt + 'joueur') : null; // identité du joueur, gardée avec ses temps
    const pid = /^[a-z0-9]{16,40}$/.test(String(input.pid ?? '')) ? String(input.pid) : null;
    const known = (who || pid) && await db.prepare('SELECT pseudo FROM scores WHERE who = ?1 OR pid = ?2 ORDER BY date DESC LIMIT 1').bind(who, pid).first('pseudo');
    const pseudo = pseudoIn || known || '';
    const mine = (await db.prepare(
      `SELECT id, retard, time, date FROM scores WHERE difficulty = ?1 AND (who = ?2 OR pid = ?3 OR (who IS NULL AND pid IS NULL AND lower(pseudo) = lower(?4))) ${ORDER}`
    ).bind(diff, who, pid, pseudo).all()).results;
    const best = mine[0] || null;
    const rankOf = (r, t, d) => db.prepare(
      'SELECT COUNT(*) AS n FROM scores WHERE difficulty = ?1 AND (retard < ?2 OR (retard = ?2 AND (time < ?3 OR (time = ?3 AND date < ?4))))'
    ).bind(diff, r, t, d).first('n');
    const count = () => db.prepare('SELECT COUNT(*) AS n FROM scores WHERE difficulty = ?').bind(diff).first('n');

    // pas mieux que son record : rien n'est enregistré (on fusionne juste ses anciens doublons)
    if (best && (best.retard < retard || (best.retard === retard && best.time <= time))) {
      await db.batch([
        db.prepare('UPDATE scores SET who = COALESCE(who, ?2), pid = COALESCE(pid, ?3) WHERE id = ?1').bind(best.id, who, pid),
        ...mine.slice(1).map(r => db.prepare('DELETE FROM scores WHERE id = ?').bind(r.id)),
      ]);
      return json(req, { ok: true, improved: false, pseudo: known || pseudo, best: { id: best.id, retard: best.retard, time: best.time },
        rank: 1 + await rankOf(best.retard, best.time, best.date), total: await count(), scores: await top(db, diff) });
    }
    // nouveau record mais pseudo inconnu : le jeu le demande, puis renvoie le temps
    if (!pseudo) return json(req, { ok: true, needPseudo: true });

    // --- anti-spam basique par IP ---
    const last = await db.prepare('SELECT last FROM cooldown WHERE ip = ?').bind(ip).first('last');
    if (last && now - last < COOLDOWN) return json(req, { error: 'Doucement ! Réessaie dans quelques secondes.' }, 429);

    // --- écriture : le nouveau temps remplace les anciens du joueur ---
    const id = await sha(crypto.randomUUID());
    const date = new Date().toISOString();
    await db.batch([
      db.prepare('INSERT INTO cooldown (ip, last) VALUES (?, ?) ON CONFLICT(ip) DO UPDATE SET last = excluded.last').bind(ip, now),
      db.prepare('DELETE FROM cooldown WHERE last < ?').bind(now - 3600),   // ménage
      ...mine.map(r => db.prepare('DELETE FROM scores WHERE id = ?').bind(r.id)),
      db.prepare('INSERT INTO scores (id, pseudo, difficulty, retard, time, rescued, char, weapon, rar, lvl, potis, date, who, pid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, pseudo, diff, retard, time, rescued, char, weapon, rar, lvl, potis, date, who, pid),
    ]);

    // rang du nouveau temps dans sa difficulté (calculé avant le ménage, comme avant)
    const rank = 1 + await rankOf(retard, time, date);
    const total = await count();

    // on ne garde que les meilleurs temps de la difficulté
    await db.prepare(`DELETE FROM scores WHERE difficulty = ?1 AND id NOT IN (SELECT id FROM scores WHERE difficulty = ?1 ${ORDER} LIMIT ?2)`)
      .bind(diff, KEEP_PER_DIFF).run();

    return json(req, { ok: true, improved: true, previous: best && { retard: best.retard, time: best.time }, pseudo, id, rank, total, scores: await top(db, diff) });
  },
};
