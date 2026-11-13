<?php
// ============================================================
//  Narudjo Ninja Storm — classement des meilleurs temps
//  GET  api/scores.php?difficulty=facile   -> { scores: [...] }
//  POST api/scores.php  {pseudo, difficulty, retard, time, rescued}
//       -> { ok, id, rank, total, scores }
//  Stockage : api/data/scores.data.php — un fichier .php qui renvoie 404
//  s'il est appelé directement (Nginx ignore les .htaccess). Le dossier
//  data doit être accessible en écriture par le groupe « http » du NAS.
// ============================================================

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

const DIFFS = ['facile', 'normal', 'difficile'];
const KEEP_PER_DIFF = 100;    // nombre de temps conservés par difficulté
const TOP = 10;               // nombre de temps renvoyés
const COOLDOWN = 20;          // secondes minimum entre deux envois d'une même IP

$dir  = __DIR__ . '/data';
$file = $dir . '/scores.data.php';
const GUARD = "<?php http_response_code(404); exit; ?>\n";   // empêche la lecture directe du fichier
if (!is_dir($dir)) { @mkdir($dir, 0775, true); }
if (file_exists($dir . '/scores.json')) { @unlink($dir . '/scores.json'); }   // ancien format (données de test)

function fail($code, $msg) { http_response_code($code); echo json_encode(['error' => $msg]); exit; }

function load_scores($fh) {
  rewind($fh);
  $raw = stream_get_contents($fh);
  if (strncmp($raw, GUARD, strlen(GUARD)) === 0) { $raw = substr($raw, strlen(GUARD)); }
  $data = json_decode($raw ?: '[]', true);
  return is_array($data) ? $data : [];
}

function sort_scores(&$list) {
  usort($list, function ($a, $b) {
    return [$a['retard'], $a['time'], $a['date']] <=> [$b['retard'], $b['time'], $b['date']];
  });
}

function public_row($s) {
  return ['id' => $s['id'], 'pseudo' => $s['pseudo'], 'retard' => $s['retard'], 'time' => $s['time'], 'rescued' => $s['rescued'], 'date' => $s['date']];
}

function top_for($all, $diff, $n) {
  $list = array_values(array_filter($all, function ($s) use ($diff) { return $s['difficulty'] === $diff; }));
  sort_scores($list);
  return array_map('public_row', array_slice($list, 0, $n));
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
  $diff = $_GET['difficulty'] ?? 'facile';
  if (!in_array($diff, DIFFS, true)) { $diff = 'facile'; }
  $all = [];
  if (file_exists($file) && ($fh = fopen($file, 'r'))) { flock($fh, LOCK_SH); $all = load_scores($fh); flock($fh, LOCK_UN); fclose($fh); }
  echo json_encode(['scores' => top_for($all, $diff, TOP)]);
  exit;
}

if ($method !== 'POST') { fail(405, 'Méthode non autorisée'); }

// --- validation ---
$in = json_decode(file_get_contents('php://input'), true);
if (!is_array($in)) { fail(400, 'Requête invalide'); }

$pseudo = trim(preg_replace('/\s+/u', ' ', (string)($in['pseudo'] ?? '')));
if (!preg_match('/^[\p{L}\p{N} _\-.]{2,16}$/u', $pseudo)) { fail(400, 'Pseudo invalide (2 à 16 lettres, chiffres, espace, - _ .)'); }
$diff = (string)($in['difficulty'] ?? '');
if (!in_array($diff, DIFFS, true)) { fail(400, 'Difficulté inconnue'); }
$retard  = filter_var($in['retard'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 100000]]);
$time    = filter_var($in['time'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 60, 'max_range' => 100000]]);
$rescued = filter_var($in['rescued'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => 30]]);
if ($retard === false || $time === false || $rescued === false) { fail(400, 'Score invalide'); }

// --- anti-spam basique par IP ---
$ipKey = $dir . '/ip_' . substr(hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . 'nns'), 0, 16) . '.php';
$last = file_exists($ipKey) ? (int)substr((string)@file_get_contents($ipKey), strlen(GUARD)) : 0;
if (time() - $last < COOLDOWN) { fail(429, 'Doucement ! Réessaie dans quelques secondes.'); }
@file_put_contents($ipKey, GUARD . time());
foreach (glob($dir . '/ip_*') ?: [] as $f) { if (substr($f, -4) !== '.php' || filemtime($f) < time() - 3600) { @unlink($f); } }   // ménage

// --- écriture (verrouillée) ---
$fh = fopen($file, 'c+');
if (!$fh) { fail(500, 'Stockage indisponible (droits du dossier api/data ?)'); }
flock($fh, LOCK_EX);
$all = load_scores($fh);

$row = ['id' => bin2hex(random_bytes(6)), 'pseudo' => $pseudo, 'difficulty' => $diff, 'retard' => $retard,
        'time' => $time, 'rescued' => $rescued, 'date' => date('c')];
$all[] = $row;

// rang du nouveau temps dans sa difficulté
$same = array_values(array_filter($all, function ($s) use ($diff) { return $s['difficulty'] === $diff; }));
sort_scores($same);
$rank = 1; foreach ($same as $i => $s) { if ($s['id'] === $row['id']) { $rank = $i + 1; break; } }
$total = count($same);

// on ne garde que les meilleurs temps de chaque difficulté
$kept = [];
foreach (DIFFS as $d) {
  $list = array_values(array_filter($all, function ($s) use ($d) { return $s['difficulty'] === $d; }));
  sort_scores($list);
  $kept = array_merge($kept, array_slice($list, 0, KEEP_PER_DIFF));
}

ftruncate($fh, 0); rewind($fh);
fwrite($fh, GUARD . json_encode($kept, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
fflush($fh); flock($fh, LOCK_UN); fclose($fh);

echo json_encode(['ok' => true, 'id' => $row['id'], 'rank' => $rank, 'total' => $total, 'scores' => top_for($kept, $diff, TOP)]);
