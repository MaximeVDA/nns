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
//  POST /run   {outcome, rescued, difficulty, time, …}  -> { ok, added, total, tiers }
//       outcome : 'win' | 'dead' | 'quit' (page fermée en pleine partie, envoyé par sendBeacon : on ne lit pas la réponse)
//       Chaque partie est aussi enregistrée dans la table runs (statistiques, déc. 2026) : étage, ce qui a tué Naru,
//       perso, arme, potichats sauvés… Les abandons ne comptent pas pour l'objectif commun.
//  GET  /stats?days=30 -> taux de victoire par difficulté, morts par étage et par tueur, potichats, persos (stats.html)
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
const TIERS = [25, 60, 110, 175, 250, 350, 475, 625, 800, 1000, 1250, 1500]; // 12/12/2026 : seuils divisés par 2 (avant : 50, 120, 220, 350, 500, 700, 950, 1250, 1600, 2000, 2500, 3000)
const CHARS = ['naru', 'julien', 'lola', 'vins', 'lou', 'zato']; // personnages jouables (icône au classement)
const RUN_MAX = 12;          // une partie ne compte pas plus de 12 potichats (on en sauve ~9 en vidant tout depuis le 14/12/2026)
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

const LEVEL_RE = /^[a-z0-9_]{1,24}$/i;
const NAME_RE = /^[\p{L}\p{N} '’\-—–.!?,:«»()&+/]{1,48}$/u; // noms de boss : « JULIEN — 1v1 ROCKET LEAGUE »…
const str = (v, re) => (typeof v === 'string' && re.test(v) ? v : null);

// Une ligne par partie, pour les statistiques. Rien de bloquant : si ça échoue, l'objectif commun passe quand même.
async function saveRun(req, env, db, input, rescued, time) {
  const outcome = ['win', 'dead', 'quit'].includes(input.outcome) ? input.outcome : null;
  if (!outcome || (outcome === 'quit' && time < 10)) return; // ancienne version du jeu, ou page rechargée aussitôt lancée
  const ipRaw = req.headers.get('CF-Connecting-IP') || '';
  const who = ipRaw ? await sha(ipRaw + (env.SALT || 'nns') + 'joueur') : null; // même identité que le classement
  const pid = /^[a-z0-9]{16,40}$/.test(String(input.pid ?? '')) ? String(input.pid) : null;
  const potis = Array.isArray(input.potis) && input.potis.length <= 30 && input.potis.every(n => typeof n === 'string' && /^[\p{L}\p{N} _()'’\-.!]{1,32}$/u.test(n))
    ? JSON.stringify(input.potis) : null;
  const num = (v, min, max) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null);
  // détail de la partie (déc. 2026) : dégâts par source, étages, combats de boss, armes, achats… gardé tel quel en JSON
  let detail = null;
  if (input.detail && typeof input.detail === 'object' && !Array.isArray(input.detail)) { const d = JSON.stringify(input.detail); if (d.length <= 12000) detail = d; }
  const cols = 'date, difficulty, outcome, time, retard, rescued, potis, char, weapon, rar, lvl, floor, level, room, killer, killer_kind, max_hp, talent, who, pid';
  const ins = (withDetail) => db.prepare(`INSERT INTO runs (${cols}${withDetail ? ', detail' : ''})
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?${withDetail ? ', ?' : ''})`).bind(
    new Date().toISOString(), input.difficulty, outcome, time, int(input.retard, 0, 100000), rescued, potis,
    CHARS.includes(String(input.char ?? '')) ? String(input.char) : null, str(input.weapon, /^[a-z0-9_]{1,24}$/i),
    int(input.rar, 0, 3), int(input.lvl, 0, 9), int(input.floor, 1, 9), str(input.level, LEVEL_RE), str(input.room, LEVEL_RE),
    outcome === 'dead' ? str(input.killer, NAME_RE) : null, outcome === 'dead' ? str(input.killerKind, /^(boss|mini|troll|chute|autre)$/) : null,
    num(input.maxHp, 0, 99), int(input.talent, 0, 9), who, pid, ...(withDetail ? [detail] : [])).run();
  try { await ins(true); } catch (e) { await ins(false); } // colonne detail pas encore créée : on garde au moins l'essentiel
}

async function community(req, db, url, env) {
  if (req.method === 'GET' && url.pathname === '/community') return json(req, { total: await total(db), tiers: TIERS });
  if (req.method !== 'POST' || url.pathname !== '/run') return json(req, { error: 'Méthode non autorisée' }, 405);
  let input;
  try { input = await req.json(); } catch { input = null; }
  if (!input || typeof input !== 'object') return json(req, { error: 'Requête invalide' }, 400);
  const rescued = int(input.rescued, 0, 30), time = int(input.time, 0, 100000);
  if (rescued === null || time === null || !DIFFS.includes(String(input.difficulty ?? ''))) return json(req, { error: 'Partie invalide' }, 400);
  try { await saveRun(req, env, db, input, rescued, time); } catch (e) { /* table runs absente : on continue */ }
  if (input.outcome === 'quit') return json(req, { ok: true, added: 0 }); // un abandon ne compte pas pour l'objectif commun
  const now = Math.floor(Date.now() / 1000);
  const ip = await sha((req.headers.get('CF-Connecting-IP') || '') + 'nns-run');
  const last = await db.prepare('SELECT last FROM cooldown WHERE ip = ?').bind(ip).first('last');
  if (last && now - last < RUN_COOLDOWN) return json(req, { error: 'Doucement !' }, 429); // la partie est quand même dans les statistiques
  const n = Math.round(Math.min(rescued, RUN_MAX) * COMM_K[input.difficulty]);
  await db.batch([
    db.prepare('INSERT INTO cooldown (ip, last) VALUES (?, ?) ON CONFLICT(ip) DO UPDATE SET last = excluded.last').bind(ip, now),
    db.prepare('INSERT INTO community (id, rescued, runs) VALUES (1, ?, 1) ON CONFLICT(id) DO UPDATE SET rescued = rescued + excluded.rescued, runs = runs + 1').bind(n),
  ]);
  return json(req, { ok: true, added: n, total: await total(db), tiers: TIERS });
}

// Statistiques des parties : tout est calculé ici, la page stats.html ne fait qu'afficher.
async function stats(req, db, url) {
  const days = Math.min(365, Math.max(1, parseInt(url.searchParams.get('days') || '30', 10) || 30));
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const all = async (sql, ...b) => (await db.prepare(sql).bind(since, ...b).all()).results;
  const player = "COALESCE(who, pid, 'anonyme')";
  const opt = async (sql) => { try { return await all(sql); } catch (e) { return []; } }; // requêtes sur la colonne detail : vides si elle n'existe pas encore
  const [byDiff, byFloor, killers, byChar, potis, byRescued, byWeapon, byTalent, dmgSrc, bossFights, levels, held, talents, buys, fams, byLevel, funRooms] = await Promise.all([
    all(`SELECT difficulty, COUNT(*) AS runs, SUM(outcome = 'win') AS wins, SUM(outcome = 'dead') AS deaths, SUM(outcome = 'quit') AS quits,
         COUNT(DISTINCT ${player}) AS players, ROUND(AVG(rescued), 1) AS rescued, ROUND(AVG(CASE WHEN outcome = 'win' THEN time END)) AS winTime
         FROM runs WHERE date >= ? GROUP BY difficulty`),
    all(`SELECT difficulty, floor, SUM(outcome = 'dead') AS deaths, SUM(outcome = 'quit') AS quits, SUM(room = 'boss' AND outcome = 'dead') AS bossDeaths
         FROM runs WHERE date >= ? AND outcome != 'win' GROUP BY difficulty, floor ORDER BY difficulty, floor`),
    all(`SELECT difficulty, killer, killer_kind AS kind, COUNT(*) AS deaths FROM runs WHERE date >= ? AND outcome = 'dead' AND killer IS NOT NULL
         GROUP BY difficulty, killer ORDER BY deaths DESC LIMIT 60`),
    all(`SELECT difficulty, char, COUNT(*) AS runs, SUM(outcome = 'win') AS wins FROM runs WHERE date >= ? AND outcome != 'quit' GROUP BY difficulty, char`),
    all(`SELECT j.value AS name, COUNT(*) AS runs, SUM(outcome = 'win') AS wins FROM runs, json_each(runs.potis) AS j
         WHERE date >= ? AND outcome != 'quit' AND potis IS NOT NULL GROUP BY j.value ORDER BY runs DESC`),
    all(`SELECT outcome, ROUND(AVG(rescued), 1) AS rescued, COUNT(*) AS runs FROM runs WHERE date >= ? GROUP BY outcome`),
    // arme tenue à la fin, et niveau du talent, face au taux de victoire
    all(`SELECT difficulty, weapon, COUNT(*) AS runs, SUM(outcome = 'win') AS wins, ROUND(AVG(rar), 1) AS rar FROM runs WHERE date >= ? AND outcome != 'quit' AND weapon IS NOT NULL GROUP BY difficulty, weapon`),
    all(`SELECT difficulty, talent, COUNT(*) AS runs, SUM(outcome = 'win') AS wins FROM runs WHERE date >= ? AND outcome != 'quit' GROUP BY difficulty, talent`),
    // ce qui fait perdre des cœurs, victoires comprises (demi-cœurs)
    opt(`SELECT difficulty, j.key AS name, SUM(j.value) AS dmg, COUNT(*) AS runs FROM runs, json_each(runs.detail, '$.dmg') AS j
         WHERE date >= ? AND detail IS NOT NULL GROUP BY difficulty, j.key ORDER BY dmg DESC LIMIT 120`),
    // combats de boss et de mini-boss : durée, cœurs perdus, issue
    opt(`SELECT difficulty, json_extract(j.value, '$.n') AS name, json_extract(j.value, '$.k') AS kind, COUNT(*) AS fights, SUM(json_extract(j.value, '$.won')) AS won,
         ROUND(AVG(CASE WHEN json_extract(j.value, '$.won') = 1 THEN json_extract(j.value, '$.t') END)) AS t, ROUND(AVG(json_extract(j.value, '$.dmg')) / 2.0, 1) AS dmg,
         ROUND(AVG(json_extract(j.value, '$.hp0')), 1) AS hp0, ROUND(AVG(CASE WHEN json_extract(j.value, '$.won') = 1 THEN json_extract(j.value, '$.hp1') END), 1) AS hp1
         FROM runs, json_each(runs.detail, '$.bf') AS j WHERE date >= ? AND detail IS NOT NULL GROUP BY difficulty, name ORDER BY fights DESC`),
    // niveaux traversés : temps, cœurs perdus et soignés, salles visitées
    opt(`SELECT difficulty, json_extract(j.value, '$.lv') AS lv, COUNT(*) AS passes, ROUND(AVG(json_extract(j.value, '$.t'))) AS t, ROUND(AVG(json_extract(j.value, '$.dmg')) / 2.0, 1) AS dmg,
         ROUND(AVG(json_extract(j.value, '$.heal')) / 2.0, 1) AS heal, ROUND(AVG(json_extract(j.value, '$.rooms')), 1) AS rooms, ROUND(AVG(json_extract(j.value, '$.retard'))) AS retard
         FROM runs, json_each(runs.detail, '$.fl') AS j WHERE date >= ? AND detail IS NOT NULL GROUP BY difficulty, lv`),
    // armes tenues à un moment de la partie (une fois par partie)
    opt(`SELECT difficulty, w AS weapon, COUNT(*) AS runs, SUM(outcome = 'win') AS wins FROM (SELECT DISTINCT runs.id, difficulty, outcome, json_extract(j.value, '$[0]') AS w
         FROM runs, json_each(runs.detail, '$.wp') AS j WHERE date >= ? AND detail IS NOT NULL AND outcome != 'quit') GROUP BY difficulty, w`),
    opt(`SELECT difficulty, substr(j.value, 1, 1) AS act, substr(j.value, 2) AS floor, COUNT(*) AS n FROM runs, json_each(runs.detail, '$.tal') AS j
         WHERE date >= ? AND detail IS NOT NULL GROUP BY difficulty, act, floor`),
    opt(`SELECT j.value AS item, COUNT(*) AS n, SUM(outcome = 'win') AS wins FROM runs, json_each(runs.detail, '$.buy') AS j
         WHERE date >= ? AND detail IS NOT NULL AND outcome != 'quit' GROUP BY j.value ORDER BY n DESC LIMIT 40`),
    opt(`SELECT j.key AS fam, MIN(j.value, 3) AS lvl, COUNT(*) AS runs, SUM(outcome = 'win') AS wins FROM runs, json_each(runs.detail, '$.fam') AS j
         WHERE date >= ? AND detail IS NOT NULL AND outcome != 'quit' GROUP BY j.key, lvl`),
    // morts et abandons par niveau (colonne level)
    all(`SELECT difficulty, level AS lv, SUM(outcome = 'dead') AS deaths, SUM(outcome = 'quit') AS quits FROM runs WHERE date >= ? AND outcome != 'win' AND level IS NOT NULL GROUP BY difficulty, level`),
    // salles de jeu (21/12/2026) : médailles et score moyen, pour régler les paliers sur de vraies parties
    opt(`SELECT difficulty, json_extract(j.value, '$.k') AS k, COUNT(*) AS n, SUM(json_extract(j.value, '$.tier') = 0) AS t0, SUM(json_extract(j.value, '$.tier') = 1) AS t1,
         SUM(json_extract(j.value, '$.tier') = 2) AS t2, SUM(json_extract(j.value, '$.tier') = 3) AS t3, ROUND(AVG(json_extract(j.value, '$.score')), 1) AS score, ROUND(AVG(json_extract(j.value, '$.T')), 1) AS T
         FROM runs, json_each(runs.detail, '$.fun') AS j WHERE date >= ? AND detail IS NOT NULL GROUP BY difficulty, k ORDER BY n DESC`),
  ]);
  return json(req, { days, since, byDiff, byFloor, killers, byChar, potis, byRescued, byWeapon, byTalent, dmgSrc, bossFights, levels, held, talents, buys, fams, byLevel, funRooms });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const db = env.DB;
    if (url.pathname === '/community' || url.pathname === '/run') return community(req, db, url, env);
    if (url.pathname === '/stats' && req.method === 'GET') return stats(req, db, url);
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
    const potis = Array.isArray(input.potis) && input.potis.length <= 30 && input.potis.every(n => typeof n === 'string' && /^[\p{L}\p{N} _()'’\-.!]{1,32}$/u.test(n))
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
