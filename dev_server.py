#!/usr/bin/env python3
"""Serveur de test local pour Narudjo Ninja Storm.

Sert les fichiers du jeu ET imite api/scores.php (même format de fichier :
api/data/scores.json), pour tester le classement sans PHP.
Sur le NAS, c'est api/scores.php qui fait ce travail.

Usage : python3 dev_server.py   puis ouvrir http://127.0.0.1:8137
"""
import json, os, re, secrets, time
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'site')
DATA = os.path.join(ROOT, 'api', 'data', 'scores.json')
DIFFS = ['facile', 'normal', 'difficile']
PSEUDO = re.compile(r'^[\w \-.]{2,16}$', re.UNICODE)


def load():
    try:
        with open(DATA, encoding='utf-8') as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def key(s):
    return (s['retard'], s['time'], s['date'])


def public(s):
    return {k: s[k] for k in ('id', 'pseudo', 'retard', 'time', 'rescued', 'date')}


def top(all_, diff, n=10):
    return [public(s) for s in sorted((s for s in all_ if s['difficulty'] == diff), key=key)[:n]]


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        if u.path.endswith('/api/scores.php'):
            diff = parse_qs(u.query).get('difficulty', ['facile'])[0]
            return self.send_json(200, {'scores': top(load(), diff if diff in DIFFS else 'facile')})
        return super().do_GET()

    def do_POST(self):
        if not urlparse(self.path).path.endswith('/api/scores.php'):
            return self.send_json(404, {'error': 'Introuvable'})
        try:
            data = json.loads(self.rfile.read(int(self.headers.get('Content-Length', 0))) or b'{}')
        except json.JSONDecodeError:
            return self.send_json(400, {'error': 'Requête invalide'})
        pseudo = ' '.join(str(data.get('pseudo', '')).split())
        diff = data.get('difficulty')
        try:
            retard, t, rescued = int(data['retard']), int(data['time']), int(data['rescued'])
        except (KeyError, TypeError, ValueError):
            return self.send_json(400, {'error': 'Score invalide'})
        if not PSEUDO.match(pseudo):
            return self.send_json(400, {'error': 'Pseudo invalide (2 à 16 lettres, chiffres, espace, - _ .)'})
        if diff not in DIFFS or not (1 <= retard <= 100000) or not (60 <= t <= 100000) or not (0 <= rescued <= 30):
            return self.send_json(400, {'error': 'Score invalide'})
        all_ = load()
        row = {'id': secrets.token_hex(6), 'pseudo': pseudo, 'difficulty': diff, 'retard': retard, 'time': t,
               'rescued': rescued, 'date': datetime.now().astimezone().isoformat(timespec='seconds')}
        all_.append(row)
        same = sorted((s for s in all_ if s['difficulty'] == diff), key=key)
        rank = next(i for i, s in enumerate(same) if s['id'] == row['id']) + 1
        kept = []
        for d in DIFFS:
            kept += sorted((s for s in all_ if s['difficulty'] == d), key=key)[:100]
        os.makedirs(os.path.dirname(DATA), exist_ok=True)
        with open(DATA, 'w', encoding='utf-8') as f:
            json.dump(kept, f, ensure_ascii=False, indent=2)
        self.send_json(200, {'ok': True, 'id': row['id'], 'rank': rank, 'total': len(same), 'scores': top(kept, diff)})


if __name__ == '__main__':
    print('Narudjo Ninja Storm — http://127.0.0.1:8137  (Ctrl+C pour arrêter)')
    ThreadingHTTPServer(('127.0.0.1', 8137), Handler).serve_forever()
