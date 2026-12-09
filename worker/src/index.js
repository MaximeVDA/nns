// ============================================================
//  Narudjo Ninja Storm — classement des meilleurs temps (Cloudflare Worker)
//  Reprise de l'ancien api/scores.php du NAS, mêmes règles.
//  GET  /scores?difficulty=facile   -> { scores: [...] }
//  POST /scores  {pseudo, difficulty, retard, time, rescued}
//       -> { ok, id, rank, total, scores }
//  Stockage : base D1 « nns-scores » (voir schema.sql).
// ============================================================

const DIFFS = ['facile', 'normal', 'difficile'];
const KEEP_PER_DIFF = 100;   // nombre de temps conservés par difficulté
const TOP = 10;              // nombre de temps renvoyés
const COOLDOWN = 20;         // secondes minimum entre deux envois d'une même IP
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
  const { results } = await db.prepare(`SELECT id, pseudo, retard, time, rescued, date FROM scores WHERE difficulty = ? ${ORDER} LIMIT ?`)
    .bind(diff, TOP).all();
  return results;
}

function int(v, min, max) {
  return Number.isInteger(v) && v >= min && v <= max ? v : null;
}

async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    if (url.pathname !== '/scores') return json(req, { error: 'Introuvable' }, 404);
    const db = env.DB;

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

    const pseudo = String(input.pseudo ?? '').replace(/\s+/gu, ' ').trim();
    if (!/^[\p{L}\p{N} _\-.]{2,16}$/u.test(pseudo)) return json(req, { error: 'Pseudo invalide (2 à 16 lettres, chiffres, espace, - _ .)' }, 400);
    const diff = String(input.difficulty ?? '');
    if (!DIFFS.includes(diff)) return json(req, { error: 'Difficulté inconnue' }, 400);
    const retard = int(input.retard, 1, 100000), time = int(input.time, 60, 100000), rescued = int(input.rescued, 0, 30);
    if (retard === null || time === null || rescued === null) return json(req, { error: 'Score invalide' }, 400);

    // --- anti-spam basique par IP ---
    const now = Math.floor(Date.now() / 1000);
    const ip = await sha((req.headers.get('CF-Connecting-IP') || '') + 'nns');
    const last = await db.prepare('SELECT last FROM cooldown WHERE ip = ?').bind(ip).first('last');
    if (last && now - last < COOLDOWN) return json(req, { error: 'Doucement ! Réessaie dans quelques secondes.' }, 429);

    // --- écriture ---
    const id = await sha(crypto.randomUUID());
    const date = new Date().toISOString();
    await db.batch([
      db.prepare('INSERT INTO cooldown (ip, last) VALUES (?, ?) ON CONFLICT(ip) DO UPDATE SET last = excluded.last').bind(ip, now),
      db.prepare('DELETE FROM cooldown WHERE last < ?').bind(now - 3600),   // ménage
      db.prepare('INSERT INTO scores (id, pseudo, difficulty, retard, time, rescued, date) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(id, pseudo, diff, retard, time, rescued, date),
    ]);

    // rang du nouveau temps dans sa difficulté (calculé avant le ménage, comme avant)
    const rank = 1 + await db.prepare(
      'SELECT COUNT(*) AS n FROM scores WHERE difficulty = ?1 AND (retard < ?2 OR (retard = ?2 AND (time < ?3 OR (time = ?3 AND date < ?4))))'
    ).bind(diff, retard, time, date).first('n');
    const total = await db.prepare('SELECT COUNT(*) AS n FROM scores WHERE difficulty = ?').bind(diff).first('n');

    // on ne garde que les meilleurs temps de la difficulté
    await db.prepare(`DELETE FROM scores WHERE difficulty = ?1 AND id NOT IN (SELECT id FROM scores WHERE difficulty = ?1 ${ORDER} LIMIT ?2)`)
      .bind(diff, KEEP_PER_DIFF).run();

    return json(req, { ok: true, id, rank, total, scores: await top(db, diff) });
  },
};
