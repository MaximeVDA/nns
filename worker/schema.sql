-- Classement : une ligne par temps enregistré
CREATE TABLE IF NOT EXISTS scores (
  id         TEXT PRIMARY KEY,
  pseudo     TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  retard     INTEGER NOT NULL,
  time       INTEGER NOT NULL,
  rescued    INTEGER NOT NULL,
  char       TEXT NOT NULL DEFAULT 'naru',
  weapon     TEXT,            -- arme de fin de run (clé de WEAPONS)
  rar        INTEGER,         -- sa rareté (0 commune … 3 légendaire)
  lvl        INTEGER,         -- son niveau
  potis      TEXT,            -- potichats secourus (tableau JSON de noms)
  date       TEXT NOT NULL,
  who        TEXT,            -- joueur : IP hachée (jamais en clair) — un seul temps par joueur et par difficulté
  pid        TEXT             -- joueur : jeton aléatoire gardé par son navigateur
);
CREATE INDEX IF NOT EXISTS scores_rank ON scores (difficulty, retard, time, date);
CREATE INDEX IF NOT EXISTS scores_who ON scores (who);
CREATE INDEX IF NOT EXISTS scores_pid ON scores (pid);

-- Anti-spam : dernier envoi par IP (hachée, jamais stockée en clair)
CREATE TABLE IF NOT EXISTS cooldown (
  ip   TEXT PRIMARY KEY,
  last INTEGER NOT NULL
);

-- Objectif commun : potichats sauvés par tous les joueurs (une seule ligne, id = 1)
CREATE TABLE IF NOT EXISTS community (
  id      INTEGER PRIMARY KEY CHECK (id = 1),
  rescued INTEGER NOT NULL DEFAULT 0,
  runs    INTEGER NOT NULL DEFAULT 0
);

-- personnage joué (ajouté en déc. 2026). Sur une base existante : ALTER TABLE scores ADD COLUMN char TEXT NOT NULL DEFAULT 'naru';
-- arme et potichats de la run (ajoutés le 09/12/2026). Sur une base existante :
--   ALTER TABLE scores ADD COLUMN weapon TEXT; ALTER TABLE scores ADD COLUMN rar INTEGER; ALTER TABLE scores ADD COLUMN lvl INTEGER; ALTER TABLE scores ADD COLUMN potis TEXT;
-- un seul temps par joueur (ajouté le 09/12/2026). Sur une base existante :
--   ALTER TABLE scores ADD COLUMN who TEXT; ALTER TABLE scores ADD COLUMN pid TEXT;
--   CREATE INDEX IF NOT EXISTS scores_who ON scores (who); CREATE INDEX IF NOT EXISTS scores_pid ON scores (pid);

-- Statistiques des parties (ajouté le 10/12/2026) : une ligne par partie, gagnée, perdue ou abandonnée.
-- Sur une base existante, exécuter juste ce bloc (voir DEPLOIEMENT.md).
CREATE TABLE IF NOT EXISTS runs (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  date        TEXT NOT NULL,
  difficulty  TEXT NOT NULL,
  outcome     TEXT NOT NULL,   -- win, dead, quit (page fermée en pleine partie)
  time        INTEGER,         -- durée réelle (s)
  retard      INTEGER,         -- retard final (min)
  rescued     INTEGER,         -- potichats sauvés
  potis       TEXT,            -- leurs noms (tableau JSON)
  char        TEXT,            -- perso joué
  weapon      TEXT, rar INTEGER, lvl INTEGER, -- arme tenue à la fin
  floor       INTEGER,         -- étage atteint (1 à 3)
  level       TEXT,            -- niveau (clé de LEVELS)
  room        TEXT,            -- type de salle à la fin (boss, combat, elite…)
  killer      TEXT,            -- ce qui a tué Naru (nom du boss, du mini-boss ou du troll ; « chute dans le vide »…)
  killer_kind TEXT,            -- boss, mini, troll, chute, autre
  max_hp      REAL,            -- cœurs max à la fin
  talent      INTEGER,         -- power-ups de talent pris
  who         TEXT,            -- joueur : IP hachée (comme le classement)
  pid         TEXT,            -- joueur : jeton du navigateur
  detail      TEXT             -- JSON : dégâts par source, étages, combats de boss, armes, achats… (ajouté le 10/12/2026 :
                               --   ALTER TABLE runs ADD COLUMN detail TEXT)
);
CREATE INDEX IF NOT EXISTS runs_date ON runs (date);
CREATE INDEX IF NOT EXISTS runs_diff ON runs (difficulty, date);
