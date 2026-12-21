'use strict';
// ============================================================
//  NARUDJO NINJA STORM — musique
//  Chiptune 100 % procédurale (Web Audio) : aucun fichier audio.
//  Gamme « ninja » (in-sen / miyako-bushi), pluck façon koto,
//  pulse 8-bit, et quelques miaous pour les potichats.
// ============================================================

const Music = (() => {
  // ---------- notation ----------
  // une mesure = 16 doubles-croches. « . » silence, « - » tenue.
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const midi = n => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(n); return 12 * (+m[3] + 1) + SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // mélodie écrite note à note
  function melody(str) {
    const tk = str.trim().split(/\s+/), ev = [];
    tk.forEach((t, i) => {
      if (t === '.' || t === '-') return;
      let len = 1; while (tk[i + len] === '-') len++;
      ev.push({ step: i, m: midi(t), len });
    });
    return { ev, steps: tk.length };
  }
  // partie générée depuis les accords : chiffres = degré de l'accord (0,1,2,3), « o » = fondamentale à l'octave
  function fromChords(chords, pattern, octShift) {
    const ev = [], pats = Array.isArray(pattern) ? pattern : [pattern];
    chords.forEach((ch, b) => {
      const notes = ch.split(' ').map(midi), tk = pats[b % pats.length].split(/\s+|/).filter(Boolean);
      tk.forEach((t, i) => {
        if (t === '.' || t === '-') return;
        let len = 1; while (tk[i + len] === '-') len++;
        const m = t === 'o' ? notes[0] + 12 : notes[+t % notes.length] + 12 * Math.floor(+t / notes.length);
        ev.push({ step: b * 16 + i, m: m + 12 * octShift, len });
      });
    });
    return { ev, steps: chords.length * 16 };
  }

  // ---------- les morceaux ----------
  const TRACKS = {
    // Écran d'accueil — « Les 7 Nindôs du retard » : pépouze, koto, un miaou en fin de boucle
    title: {
      bpm: 88, swing: 0.12, vol: 0.9,
      chords: ['D3 F3 A3', 'Bb2 D3 F3', 'G2 Bb2 D3', 'A2 C#3 E3', 'D3 F3 A3', 'Bb2 D3 F3', 'Eb3 G3 Bb3', 'A2 C#3 E3'],
      parts: c => [
        ['pluck', melody(`
          D5 - - . A4 - Bb4 - A4 - G4 - A4 - - -
          . . D5 - Eb5 - D5 - A4 - - - - - . .
          G5 - - . F5 - Eb5 - D5 - Eb5 - D5 - Bb4 -
          A4 - - - - - - - . . . . . . . .
          D5 - - . A4 - Bb4 - A4 - G4 - A4 - D5 -
          F5 - - . Eb5 - D5 - Bb4 - - - A4 - G4 -
          Eb5 - - . D5 - Bb4 - G4 - - - Bb4 - A4 -
          D4 - - - - - - - . . . . . . . .`), 0.32],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.10],
        ['pad', fromChords(c, '2 - - - - - - - - - - - - - - -', 0), 0.08],
        ['bass', fromChords(c, '0 - - . . . 2 - o - - . 2 - . .', -1), 0.38],
        ['arp', fromChords(c, '. . 0 . 1 . 2 . . . 0 . 1 . 2 .', 1), 0.05],
      ],
      drums: { k: 'x.......x.x.....', s: '....x.......x...', h: '..x...x...x...x.' },
      drumVol: 0.45,
      meow: [[7, 8]],                    // [mesure, pas] : miaou de Kyubi
    },

    // Étage 1 — Le Narubar : taverne qui swingue
    floor0: {
      bpm: 116, swing: 0.22, vol: 0.85,
      chords: ['G2 Bb2 D3', 'F2 A2 C3', 'Eb2 G2 Bb2', 'D2 F#2 A2', 'G2 Bb2 D3', 'F2 A2 C3', 'Eb2 G2 Bb2', 'D2 F#2 A2'],
      parts: c => [
        ['pulse', melody(`
          G4 . Bb4 . D5 . Bb4 . C5 - D5 . Bb4 . G4 .
          F4 . G4 . Bb4 - - . A4 . G4 . F4 - D4 .
          G4 . Bb4 . D5 . F5 . Eb5 - D5 . C5 . Bb4 .
          A4 - - . F#4 . A4 . D5 - - - . . . .
          G5 . F5 . D5 . F5 . G5 - - . F5 . D5 .
          C5 . D5 . F5 - - . D5 . C5 . A4 - . .
          Bb4 . C5 . D5 . Eb5 . D5 . C5 . Bb4 . G4 .
          A4 - - . . . F#4 . G4 - - - . . . .`), 0.13],
        ['bass', fromChords(c, '0 . . . 2 . . . 0 . . . 2 . 1 .', 0), 0.42],
        ['pluck', fromChords(c, '. . 0 . . . 1 . . . 2 . . . 1 .', 1), 0.13],
      ],
      drums: { k: 'x.......x.......', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' },
      drumVol: 0.5,
    },

    // Étage 2 — Abysses de Subnauticaca : nappe sous-marine, échos, bulles
    floor1: {
      bpm: 80, swing: 0, vol: 0.95, delay: 0.35, lowpass: 2200,
      chords: ['E3 G3 B3 D4', 'C3 E3 G3 B3', 'A2 C3 E3 G3', 'B2 D#3 F#3 A3'],
      parts: c => [
        ['sine', melody(`
          E5 - - - - - B4 - - - D5 - - - - -
          C5 - - - - - - - G4 - - - - - - -
          A4 - - - C5 - E5 - - - D5 - - - B4 -
          B4 - - - - - - - . . . . . . . .`), 0.20],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.09],
        ['pad', fromChords(c, '3 - - - - - - - - - - - - - - -', 0), 0.06],
        ['bass', fromChords(c, '0 - - - - - - - 0 - - - 2 - - -', -1), 0.35],
        ['arp', fromChords(c, '0 1 2 3 4 3 2 1 0 1 2 3 4 3 2 1', 1), 0.035],
      ],
      drums: { k: 'x.........x.....', s: '................', h: '................' },
      drumVol: 0.35,
      bubbles: true,
    },

    // Étage 3 — Arène de la Croquette League : ça pousse, ça boost
    floor2: {
      bpm: 148, swing: 0, vol: 0.8,
      chords: ['A2 C3 E3', 'F2 A2 C3', 'C3 E3 G3', 'G2 B2 D3'],
      parts: c => [
        ['pulse', melody(`
          A4 . A4 . C5 . A4 . E5 - - . D5 . C5 .
          F4 . A4 . C5 . F5 - - . E5 . C5 . A4 .
          G4 . C5 . E5 . G5 - - . E5 . D5 . C5 .
          B4 - - . G4 . B4 . D5 - - . E5 - - -`), 0.13],
        ['bass', fromChords(c, '0 . o . 0 . o . 0 . o . 0 . o .', -1), 0.4],
        ['arp', fromChords(c, '0 2 o 2 0 2 o 2 0 2 o 2 0 2 o 2', 1), 0.03],
      ],
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
      drumVol: 0.55,
    },

    // La Vallée de Stardoux (ferme de Monsieur Pooorc) — bourrée de village, un peu trop joyeuse
    ferme: {
      bpm: 126, swing: 0.25, vol: 0.85,
      chords: ['G2 B2 D3', 'C3 E3 G3', 'G2 B2 D3', 'D3 F#3 A3'],
      parts: c => [
        ['pulse', melody(`
          D5 . G5 . G5 . A5 . B5 . A5 . G5 . D5 .
          E5 . G5 . C6 . B5 . A5 - G5 . E5 . . .
          D5 . G5 . G5 . A5 . B5 . D6 . B5 . G5 .
          A5 . F#5 . D5 . F#5 . A5 - - - . . . .`), 0.12],
        ['bass', fromChords(c, '0 . . . 2 . . . 0 . . . 2 . . .', -1), 0.42],
        ['pluck', fromChords(c, '. . 1 2 . . 1 2 . . 1 2 . . 1 2', 1), 0.1],
      ],
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      drumVol: 0.5,
    },

    // La Station Sébastopoubelle — synthé froid, pulsation de détecteur, tension qui pousse quand même
    station: {
      bpm: 120, swing: 0, vol: 0.85, delay: 0.25,
      chords: ['A2 C3 E3', 'F2 A2 C3', 'D2 F2 A2', 'E2 G#2 B2'],
      parts: c => [
        ['pulse', melody(`
          E5 - - . A4 . C5 . E5 - D5 . C5 - B4 .
          C5 - - . F4 . A4 . C5 - B4 . A4 - - .
          D5 - - . F5 - E5 . D5 . C5 . A4 - - .
          B4 - - - G#4 - - - E4 - - - . . . .`), 0.11],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.08],
        ['bass', fromChords(c, '0 . 0 . 0 . 0 . 0 . 0 . 2 . 1 .', -1), 0.4],
        ['arp', fromChords(c, '0 . . . . . . . 2 . . . . . . .', 2), 0.05],   // bip du détecteur
      ],
      drums: { k: 'x...x...x...x...', s: '........x.......', h: '..x...x...x...x.' },
      drumVol: 0.5,
    },

    // Âtrebois — banjo de feu de camp (koto) et nappe spatiale
    outer: {
      bpm: 108, swing: 0.18, vol: 0.9, delay: 0.3,
      chords: ['G2 B2 D3', 'E2 G2 B2', 'C3 E3 G3', 'D3 F#3 A3'],
      parts: c => [
        ['pluck', melody(`
          D5 . B4 . G4 . B4 . D5 - E5 . D5 . B4 .
          E5 . D5 . B4 . G4 . E4 - - . G4 . B4 .
          C5 . E5 . G5 - - . E5 . C5 . G4 . C5 .
          D5 - - . F#5 - - . A5 - - . F#5 . D5 .`), 0.28],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.08],
        ['bass', fromChords(c, '0 . . 2 . . 0 . 0 . . 2 . . 1 .', -1), 0.38],
        ['arp', fromChords(c, '0 1 2 o 0 1 2 o 0 1 2 o 0 1 2 o', 1), 0.03],
      ],
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      drumVol: 0.45,
    },

    // Le Supermarché de Zato — musique d'ascenseur de supérette, faussement chic
    supermarche: {
      bpm: 104, swing: 0.3, vol: 0.85,
      chords: ['F2 A2 C3 E3', 'D2 F2 A2 C3', 'G2 Bb2 D3 F3', 'C3 E3 G3 Bb3'],
      parts: c => [
        ['sine', melody(`
          A4 - C5 - E5 - - - D5 - C5 - A4 - - -
          F4 - A4 - C5 - - - D5 - - - . . . .
          Bb4 - D5 - F5 - - - E5 - D5 - Bb4 - G4 -
          C5 - - - E5 - - - G5 - - - - - . .`), 0.18],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.07],
        ['bass', fromChords(c, '0 . . 2 . . 1 . 0 . . 2 . 3 . .', -1), 0.36],
        ['pluck', fromChords(c, '. . 1 . . . 3 . . . 1 . . . 3 .', 1), 0.08],
      ],
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
      drumVol: 0.35,
    },

    // Expédition 33 — valse mélancolique façon Belle Époque (pas de 3 sur une grille de 4… mais ça passe)
    clair: {
      bpm: 112, swing: 0.1, vol: 0.9, delay: 0.3,
      chords: ['D3 F3 A3', 'Bb2 D3 F3', 'G2 Bb2 D3', 'A2 C#3 E3'],
      parts: c => [
        ['sine', melody(`
          A4 - - - D5 - - - F5 - - - E5 - D5 -
          D5 - - - Bb4 - - - F4 - - - G4 - A4 -
          Bb4 - - - D5 - - - G5 - - - F5 - E5 -
          E5 - - - C#5 - - - A4 - - - . . . .`), 0.2],
        ['pluck', fromChords(c, '0 . . . 1 . 2 . 0 . . . 1 . 2 .', 1), 0.1],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.08],
        ['bass', fromChords(c, '0 - - - . . . . 2 - - - . . . .', -1), 0.36],
      ],
      drums: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' },
      drumVol: 0.35,
    },

    // Jour 7 — rock de survie, ça cogne
    horde: {
      bpm: 152, swing: 0, vol: 0.8,
      chords: ['E2 G2 B2', 'C2 E2 G2', 'D2 F#2 A2', 'B1 D#2 F#2'],
      parts: c => [
        ['pulse', melody(`
          E5 . E5 . G5 . E5 . B4 - - . D5 . E5 .
          E5 . E5 . G5 . A5 . G5 - - . E5 . C5 .
          D5 . D5 . F#5 . A5 . F#5 - - . D5 . A4 .
          B4 - - . D#5 - - . F#5 - - . B5 - - -`), 0.12],
        ['bass', fromChords(c, '0 0 0 0 0 0 0 0 0 0 0 0 2 2 1 1', -1), 0.36],
        ['arp', fromChords(c, '0 . o . 0 . o . 0 . o . 0 . o .', 1), 0.04],
      ],
      drums: { k: 'x.x...x.x.x...x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      drumVol: 0.6,
    },

    // Les Zims 4 — musique de mode construction : guillerette, un peu trop
    zims: {
      bpm: 120, swing: 0.2, vol: 0.85,
      chords: ['C3 E3 G3 B3', 'A2 C3 E3 G3', 'D3 F3 A3 C4', 'G2 B2 D3 F3'],
      parts: c => [
        ['pluck', melody(`
          E5 . G5 . C6 - B5 . G5 . E5 . D5 - C5 .
          C5 . E5 . A5 - G5 . E5 . C5 . A4 - - .
          D5 . F5 . A5 - G5 . F5 . D5 . C5 - A4 .
          B4 . D5 . G5 - F5 . D5 - B4 . G4 - - .`), 0.24],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.07],
        ['bass', fromChords(c, '0 . . 2 . . 0 . 1 . . 3 . . 2 .', -1), 0.36],
      ],
      drums: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      drumVol: 0.4,
      meow: [[3, 12]],
    },

    // Le Tombeau de Tomb Raideur — gamme orientale, percussions de temple
    tombeau: {
      bpm: 116, swing: 0.1, vol: 0.85, delay: 0.3,
      chords: ['E2 G#2 B2', 'F2 A2 C3', 'E2 G#2 B2', 'D2 F2 A2'],
      parts: c => [
        ['pluck', melody(`
          E5 . F5 . G#5 - - . F5 . E5 . D5 - E5 .
          F5 . E5 . D5 . C5 . B4 - - . C5 . B4 .
          E5 . F5 . G#5 . A5 . B5 - - . A5 . G#5 .
          F5 - - . E5 - - . D5 - - . E5 - - -`), 0.26],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.08],
        ['bass', fromChords(c, '0 . . 0 . . 0 . 0 . . 0 . . 2 .', -1), 0.38],
      ],
      drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: '..x...x...x...x.' },
      drumVol: 0.5,
    },

    // ARK — tambours de jungle et cuivres préhistoriques
    ark: {
      bpm: 132, swing: 0.05, vol: 0.85,
      chords: ['D2 F2 A2', 'C2 E2 G2', 'Bb1 D2 F2', 'A1 C#2 E2'],
      parts: c => [
        ['pulse', melody(`
          D5 - . . A4 . D5 . F5 - - . E5 . D5 .
          C5 - . . G4 . C5 . E5 - - . D5 . C5 .
          Bb4 - . . F4 . Bb4 . D5 - - . F5 . E5 .
          A4 - - . C#5 - - . E5 - - . A5 - - -`), 0.12],
        ['bass', fromChords(c, '0 . 0 . . 0 . . 0 . 0 . . 2 . .', 0), 0.42],
        ['pluck', fromChords(c, '. . 1 . . . 2 . . . 1 . o . 2 .', 1), 0.1],
      ],
      drums: { k: 'x..x..x...x..x..', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' },
      drumVol: 0.55,
    },

    // --- niveaux de l'objectif commun (déc. 2026) : thèmes originaux, un par parodie ---
    // La Lane du milieu — marche héroïque de MOBA
    lane: {
      bpm: 120, swing: 0, vol: 0.85,
      chords: ['E2 G2 B2', 'C2 E2 G2', 'D2 F#2 A2', 'B1 D#2 F#2'],
      parts: c => [
        ['pulse', melody(`
          E5 - - . B4 . E5 . G5 - F#5 . E5 - D5 .
          C5 - - . G4 . C5 . E5 - D5 . C5 - B4 .
          D5 - - . A4 . D5 . F#5 - E5 . D5 - A4 .
          B4 - - . D#5 - - . F#5 - - . B5 - - -`), 0.12],
        ['bass', fromChords(c, '0 . 0 0 . 0 . 0 0 . 0 0 . 2 . 0', -1), 0.4],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.08],
      ],
      drums: { k: 'x...x...x...x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      drumVol: 0.55,
    },
    // GTA 6 — synthwave de bord de mer, coucher de soleil reporté
    gta: {
      bpm: 104, swing: 0.04, vol: 0.85,
      chords: ['F2 A2 C3', 'D2 F2 A2', 'Bb1 D2 F2', 'C2 E2 G2'],
      parts: c => [
        ['pluck', melody(`
          A4 - C5 - F5 - - . E5 - C5 - A4 - - .
          A4 - D5 - F5 - - . A5 - G5 - F5 - - .
          D5 - F5 - Bb5 - - . A5 - F5 - D5 - - .
          E5 - - - G5 - - - C6 - - - . . . .`), 0.24],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.1],
        ['arp', fromChords(c, '0 1 2 1 0 1 2 1 0 1 2 1 0 1 2 1', 1), 0.05],
        ['bass', fromChords(c, '0 . 0 . 0 . 0 . 0 . 0 . 0 . 2 .', -1), 0.38],
      ],
      drums: { k: 'x.......x.......', s: '....x.......x...', h: '..x...x...x...x.' },
      drumVol: 0.5,
    },
    // Tiny Glade — boîte à musique pépouze
    glade: {
      bpm: 84, swing: 0.1, vol: 0.9,
      chords: ['C3 E3 G3', 'A2 C3 E3', 'F2 A2 C3', 'G2 B2 D3'],
      parts: c => [
        ['pluck', melody(`
          E5 - G5 - C6 - - . B5 - G5 - E5 - - .
          C5 - E5 - A5 - - . G5 - E5 - C5 - - .
          A4 - C5 - F5 - - . E5 - C5 - A4 - C5 -
          B4 - - - D5 - - - G5 - - - . . . .`), 0.3],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.09],
        ['arp', fromChords(c, '. . 0 . . . 1 . . . 2 . . . 1 .', 1), 0.05],
        ['bass', fromChords(c, '0 - - - . . 2 - 0 - - - . . . .', -1), 0.32],
      ],
      drums: { k: 'x.......x.......', s: '................', h: '....x.......x...' },
      drumVol: 0.3,
    },
    // Le Vaisseau Sus — basse qui rôde, tout le monde est suspect
    sus: {
      bpm: 112, swing: 0, vol: 0.85,
      chords: ['A1 C2 E2', 'A1 C2 E2', 'F1 A1 C2', 'E1 G#1 B1'],
      parts: c => [
        ['sine', melody(`
          A4 - - . . . C5 - B4 - - . . . . .
          A4 - - . . . E5 - D#5 - - . . . . .
          F4 - - . A4 - - . C5 - - . B4 - A4 -
          G#4 - - - - - - - E4 - - - - - - -`), 0.22],
        ['bass', fromChords(c, '0 . . 0 . . 0 . 0 . . 0 . . 2 .', 0), 0.42],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 1), 0.06],
      ],
      drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x...x...x...x...' },
      drumVol: 0.5,
    },
    // Palmonde — ritournelle d'usine joyeuse (trop joyeuse)
    pal: {
      bpm: 128, swing: 0.06, vol: 0.85,
      chords: ['G2 B2 D3', 'E2 G2 B2', 'C2 E2 G2', 'D2 F#2 A2'],
      parts: c => [
        ['pulse', melody(`
          G5 . D5 . B4 . D5 . G5 . A5 . B5 - G5 .
          E5 . B4 . G4 . B4 . E5 . F#5 . G5 - E5 .
          C5 . E5 . G5 . E5 . C6 . B5 . A5 - G5 .
          F#5 . A5 . D6 - - . C6 - - . A5 - - -`), 0.12],
        ['bass', fromChords(c, '0 . 2 . 0 . 2 . 0 . 2 . 0 . 2 .', -1), 0.38],
        ['pluck', fromChords(c, '. 1 . 2 . 1 . 2 . 1 . 2 . 1 . 2', 1), 0.08],
      ],
      drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' },
      drumVol: 0.5,
    },
    // Night Cité — synthé sombre et nerveux, quelques notes « buggées »
    nightcite: {
      bpm: 126, swing: 0, vol: 0.85,
      chords: ['C#2 E2 G#2', 'A1 C#2 E2', 'B1 D#2 F#2', 'G#1 C2 D#2'],
      parts: c => [
        ['pulse', melody(`
          C#5 . C#5 . E5 . C#5 . G#5 - - . F#5 . E5 .
          A4 . A4 . C#5 . A4 . E5 - - . D#5 . C#5 .
          B4 . B4 . D#5 . B4 . F#5 - - . E5 . D#5 .
          C5 - - . D#5 - - . G#5 - - . C6 - B5 -`), 0.11],
        ['bass', fromChords(c, '0 0 . 0 0 . 0 0 0 0 . 0 0 . 2 0', -1), 0.4],
        ['arp', fromChords(c, '0 2 1 2 0 2 1 2 0 2 1 2 0 2 1 2', 1), 0.05],
      ],
      drums: { k: 'x..x..x.x..x..x.', s: '....x.......x...', h: 'xxxxxxxxxxxxxxxx' },
      drumVol: 0.55,
    },
    // Stray — ville néon mélancolique, piano de gouttière
    stray: {
      bpm: 92, swing: 0.08, vol: 0.9,
      chords: ['D2 F2 A2', 'Bb1 D2 F2', 'F2 A2 C3', 'C2 E2 G2'],
      parts: c => [
        ['pluck', melody(`
          A4 - - . D5 - - . F5 - E5 - D5 - - .
          F4 - - . Bb4 - - . D5 - C5 - Bb4 - - .
          C5 - - . F5 - - . A5 - G5 - F5 - - .
          E5 - - - G5 - - - E5 - - - . . . .`), 0.3],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.1],
        ['bass', fromChords(c, '0 - - . . . 0 - 2 - - . . . . .', -1), 0.34],
      ],
      drums: { k: 'x.......x..x....', s: '....x.......x...', h: '..x...x...x...x.' },
      drumVol: 0.4,
    },
    // Armored Croquette — métal de hangar, riff lourd
    armored: {
      bpm: 140, swing: 0, vol: 0.85,
      chords: ['E2 G2 B2', 'E2 G2 B2', 'C2 E2 G2', 'D2 F#2 A2'],
      parts: c => [
        ['pulse', melody(`
          E5 . E5 . G5 . E5 . A5 . G5 . E5 . D5 .
          E5 . E5 . B5 - - . A5 . G5 . F#5 . E5 .
          C5 . C5 . E5 . C5 . G5 . E5 . C5 . B4 .
          D5 - - . F#5 - - . A5 - - . D6 - - -`), 0.11],
        ['bass', fromChords(c, '0 0 0 . 0 0 0 . 0 0 0 . 0 . 2 .', -1), 0.42],
        ['pluck', fromChords(c, '0 . . . 0 . . . 0 . . . 0 . 0 .', 0), 0.1],
      ],
      drums: { k: 'x.x.x.x.x.x.x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      drumVol: 0.6,
    },
    // No Naru's Sky — nappes spatiales et arpèges qui flottent
    nms: {
      bpm: 96, swing: 0, vol: 0.9,
      chords: ['F2 A2 C3', 'Ab2 C3 Eb3', 'Db2 F2 Ab2', 'C2 E2 G2'],
      parts: c => [
        ['sine', melody(`
          C5 - - - F5 - - - A5 - - - G5 - - -
          Eb5 - - - Ab5 - - - C6 - - - Bb5 - - -
          F5 - - - Ab5 - - - Db6 - - - C6 - - -
          G5 - - - - - - - E5 - - - - - - -`), 0.2],
        ['pad', fromChords(c, '0 - - - - - - - - - - - - - - -', 0), 0.12],
        ['arp', fromChords(c, '0 1 2 1 0 1 2 1 0 1 2 1 0 1 2 1', 1), 0.06],
        ['bass', fromChords(c, '0 - - - - - - - 0 - - - - - - -', -1), 0.3],
      ],
      drums: { k: 'x...............', s: '........x.......', h: '..x...x...x...x.' },
      drumVol: 0.3,
    },

    // GeoNaruGuessr — un air de voyage, guilleret, qui saute d'un pays à l'autre
    geo: {
      bpm: 112, swing: 0.12, vol: 0.85,
      chords: ['D2 F#2 A2', 'B1 D2 F#2', 'G2 B2 D3', 'A2 C#3 E3'],
      parts: c => [
        ['pluck', melody(`
          F#5 . A5 . D6 . A5 . F#5 . E5 . D5 . . .
          F#5 . B5 . D6 . B5 . A5 - - . F#5 . . .
          G5 . B5 . D6 . E6 . D6 . B5 . G5 . A5 .
          A5 - - . C#6 - - . E6 - - . D6 - - -`), 0.13],
        ['arp', fromChords(c, '0 1 2 1 0 1 2 1 0 1 2 1 0 1 2 1', 1), 0.05],
        ['bass', fromChords(c, '0 . . 0 . . 2 . 0 . . 0 . . 1 .', -1), 0.38],
      ],
      drums: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' },
      drumVol: 0.45,
    },

    // Boss — ninja en panique, gamme in-sen, tout à fond
    boss: {
      bpm: 166, swing: 0, vol: 0.85,
      chords: ['D3 F3 A3', 'Bb2 D3 F3', 'G2 Bb2 D3', 'A2 C#3 E3'],
      parts: c => [
        ['pulse', melody(`
          D5 . D5 . Eb5 . D5 . A4 . Bb4 . A4 . G4 .
          D5 . D5 . F5 . Eb5 . D5 - - - A4 - - -
          G5 . G5 . F5 . Eb5 . D5 . Eb5 . F5 . G5 .
          A5 - - - G5 - - - F5 - Eb5 - D5 - C#5 -`), 0.13],
        ['pluck', fromChords(c, '0 0 2 0 0 0 1 0 0 0 2 0 o 0 2 0', 0), 0.12],
        ['bass', fromChords(c, '0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0', -1), 0.33],
      ],
      drums: { k: 'x..xx..xx..xx..x', s: '....x.......x.xx', h: 'xxxxxxxxxxxxxxxx' },
      drumVol: 0.55,
    },
  };

  // ---------- égalisation du volume ----------
  // Correction en dB pour chaque partie [A, B, A'] de chaque morceau, mesurée hors-ligne
  // (outils/mesure-musique.html) pour que toutes les parties de tous les morceaux sonnent
  // au même volume perçu. À recalculer après toute modification d'un morceau.
  const LEVEL = { // cible : −17 dB (pondération K), écart restant < 0,1 dB
    title:       [-1.5, -0.6, 1],
    floor0:      [2, 2.5, -0.8],
    floor1:      [-2.4, -1.2, -1.1],
    floor2:      [1.2, 1.5, -1.7],
    ferme:       [2.8, 1, -1.8],
    station:     [2.7, 2, 0.2],
    outer:       [-1.9, -1.2, 2.1],
    supermarche: [0.2, 0.6, 1.4],
    clair:       [-1.9, -1.2, -0.6],
    horde:       [2.4, 3, -2.1],
    zims:        [-1.7, 0.5, 2.9],
    tombeau:     [-2.2, -0.1, 3.9],
    ark:         [0.7, 3.7, -1.2],
    lane: [3.7, 3.0, 0.1], gta: [1.1, 2.1, 4.9], glade: [-0.2, 0.8, 3.8], sus: [0.0, 0.6, 1.2], pal: [2.4, 3.0, -1.3], nightcite: [4.4, 3.7, 0.2], stray: [0.7, 1.1, 4.9], armored: [1.2, 1.4, -1.4], nms: [-0.5, 0.7, 1.1], geo: [0, 0, 0],
    boss:        [-2.7, 0.6, -4.4],
  };

  // jingles (joués une fois)
  const JINGLES = {
    // trombone triste : « wah wah wah waaaah »
    dead: { bpm: 100, notes: [['Bb3', 0, 3], ['A3', 4, 3], ['Ab3', 8, 3], ['G3', 12, 14]], inst: 'trombone', vol: 0.3 },
    // fanfare de victoire + miaous
    win: { bpm: 140, notes: [['D5', 0, 1], ['D5', 2, 1], ['D5', 4, 1], ['D5', 6, 3], ['Bb4', 10, 3], ['C5', 14, 3], ['D5', 18, 2], ['C5', 21, 1], ['D5', 22, 10]],
      inst: 'pulse', vol: 0.16, meows: [32, 36, 39] },
  };

  // ---------- moteur ----------
  let ac = null, master, duck, lp, delay, fb, noiseBuf, pulseWave;
  let cur = null, curName = null, want = null, jingleUntil = 0, timer = null;
  let muted = false, paused = false, vol = 6; // volume de 0 à 10
  try { muted = localStorage.getItem('nns-mute') === '1'; const v = localStorage.getItem('nns-vol'); if (v !== null) vol = Math.max(0, Math.min(10, +v || 0)); } catch (e) {}
  const gainOf = () => muted ? 0 : 0.9 * Math.pow(vol / 10, 1.6);
  const applyGain = () => { if (ac) master.gain.setTargetAtTime(gainOf(), ac.currentTime, 0.05); };

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = gainOf();
    duck = ac.createGain(); duck.gain.value = 1;
    lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 20000;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4;
    duck.connect(lp); lp.connect(comp); comp.connect(master); master.connect(ac.destination);
    delay = ac.createDelay(1); delay.delayTime.value = 0.36; fb = ac.createGain(); fb.gain.value = 0.38;
    const dl = ac.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 1800;
    delay.connect(dl); dl.connect(fb); fb.connect(delay); dl.connect(duck);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // onde pulse 25 % (son NES)
    const N = 32, re = new Float32Array(N), im = new Float32Array(N);
    for (let n = 1; n < N; n++) im[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.25);
    pulseWave = ac.createPeriodicWave(re, im);
    timer = setInterval(tick, 25);
    if (want) play(want);
  }
  ['keydown', 'pointerdown', 'touchstart'].forEach(ev => addEventListener(ev, init, { passive: true }));

  // ----- instruments -----
  function env(g, t, a, peak, dec, sus, rel, len) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * sus), t + a + dec);
    g.gain.setValueAtTime(Math.max(0.0001, peak * sus), t + Math.max(a + dec, len));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(a + dec, len) + rel);
    return t + Math.max(a + dec, len) + rel + 0.05;
  }
  function osc(type, f, t, end, out) {
    const o = ac.createOscillator();
    if (type === 'pulse') o.setPeriodicWave(pulseWave); else o.type = type;
    o.frequency.setValueAtTime(f, t); o.connect(out); o.start(t); o.stop(end); return o;
  }
  function voice(inst, f, t, len, vol, bus) {
    const g = ac.createGain(); g.connect(bus.out);
    if (bus.send) { const s = ac.createGain(); s.gain.value = bus.send; g.connect(s); s.connect(delay); }
    let end;
    switch (inst) {
      case 'pluck': { // koto / shamisen
        const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 6;
        fl.frequency.setValueAtTime(4000, t); fl.frequency.exponentialRampToValueAtTime(500, t + 0.25);
        fl.connect(g); end = env(g, t, 0.003, vol, 0.35, 0.15, 0.25, len * 0.6);
        osc('sawtooth', f, t, end, fl); osc('triangle', f * 2, t, end, fl);
        break;
      }
      case 'pulse': {
        end = env(g, t, 0.005, vol, 0.08, 0.7, 0.06, len * 0.9);
        const o = osc('pulse', f, t, end, g);
        if (len > 0.3) { // vibrato sur les notes longues
          const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 6; lg.gain.setValueAtTime(0, t);
          lg.gain.linearRampToValueAtTime(f * 0.012, t + 0.25); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end);
        }
        break;
      }
      case 'sine': {
        end = env(g, t, 0.08, vol, 0.3, 0.6, 0.6, len);
        const o = osc('sine', f, t, end, g); osc('triangle', f * 2, t, end, g);
        const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 4.5; lg.gain.value = f * 0.01;
        l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end);
        break;
      }
      case 'pad': {
        const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = 900; fl.connect(g);
        end = env(g, t, 0.4, vol, 0.5, 0.8, 0.8, len);
        osc('sawtooth', f * 1.003, t, end, fl); osc('sawtooth', f * 0.997, t, end, fl);
        break;
      }
      case 'bass': {
        end = env(g, t, 0.005, vol, 0.12, 0.6, 0.05, len * 0.85);
        osc('triangle', f, t, end, g);
        break;
      }
      case 'arp': {
        end = env(g, t, 0.002, vol, 0.08, 0.2, 0.05, 0.05);
        osc('square', f, t, end, g);
        break;
      }
      case 'trombone': {
        const fl = ac.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 3; fl.connect(g);
        fl.frequency.setValueAtTime(400, t); fl.frequency.linearRampToValueAtTime(1600, t + 0.12); fl.frequency.linearRampToValueAtTime(700, t + len);
        end = env(g, t, 0.04, vol, 0.1, 0.8, 0.25, len);
        const o = osc('sawtooth', f, t, end, fl);
        if (len > 1) { // le « waaaah » qui tremble
          const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 5; lg.gain.setValueAtTime(0, t);
          lg.gain.linearRampToValueAtTime(f * 0.03, t + 0.4); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(end);
        }
        break;
      }
    }
  }
  function drum(kind, t, vol, bus) {
    const g = ac.createGain(); g.connect(bus.out);
    if (kind === 'k') {
      const o = ac.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(g); o.start(t); o.stop(t + 0.2);
    } else {
      const n = ac.createBufferSource(); n.buffer = noiseBuf; n.playbackRate.value = kind === 'h' ? 1 : 0.7;
      const fl = ac.createBiquadFilter(); fl.type = kind === 's' ? 'bandpass' : 'highpass'; fl.frequency.value = kind === 's' ? 1800 : 7000;
      const d = kind === 's' ? 0.14 : kind === 'o' ? 0.18 : 0.04, v = kind === 's' ? vol * 0.55 : vol * 0.18;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      n.connect(fl); fl.connect(g); n.start(t, Math.random() * 0.5); n.stop(t + d + 0.02);
      if (kind === 's') { const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = 190; og.gain.setValueAtTime(vol * 0.25, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); o.connect(og); og.connect(bus.out); o.start(t); o.stop(t + 0.1); }
    }
  }
  function meow(t, out, vol = 0.22, pitch = 1) { // miaou synthétique
    const o = ac.createOscillator(), o2 = ac.createOscillator(), fl = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth'; o2.type = 'square'; fl.type = 'bandpass'; fl.Q.value = 4;
    [o, o2].forEach((x, i) => { const f = (i ? 1.5 : 1) * pitch; x.frequency.setValueAtTime(650 * f, t); x.frequency.linearRampToValueAtTime(900 * f, t + 0.12); x.frequency.exponentialRampToValueAtTime(520 * f, t + 0.42); });
    fl.frequency.setValueAtTime(700, t); fl.frequency.linearRampToValueAtTime(2200, t + 0.12); fl.frequency.exponentialRampToValueAtTime(600, t + 0.42);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.05); g.gain.setValueAtTime(vol, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(out);
    o.start(t); o2.start(t); o.stop(t + 0.5); o2.stop(t + 0.5);
  }
  function bubble(t, out) {
    const o = ac.createOscillator(), g = ac.createGain(), f = 300 + Math.random() * 500;
    o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 3, t + 0.08);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.12);
  }

  // ----- morts des monstres (21/12/2026) -----
  // Une recette par famille de son ; p = hauteur propre au monstre (table MORTS de morts.js).
  // o(onde, Hz début, Hz fin, départ, durée, volume, options) : un son qui glisse ; vib/hz : tremblement, bp/lp : filtre
  // n(filtre, Hz début, Hz fin, départ, durée, volume, Q) : un souffle
  const DEATHS = {
    cri: (o, n, p) => { o('sawtooth', 430 * p, 520 * p, 0, 0.09, 0.3, { bp: 950 * p, q: 1.5 }); o('sawtooth', 520 * p, 170 * p, 0.08, 0.42, 0.42, { bp: 850 * p, q: 1.5, vib: 0.05, hz: 11 }); },
    zombie: (o, n, p) => { o('sawtooth', 125 * p, 58 * p, 0, 0.6, 0.38, { lp: 800, vib: 0.12, hz: 17 }); n('bandpass', 500 * p, 200 * p, 0, 0.5, 0.2, 2); },
    monstre: (o, n, p) => { o('sawtooth', 210 * p, 62 * p, 0, 0.6, 0.32, { lp: 1100, vib: 0.08, hz: 23 }); o('square', 140 * p, 45 * p, 0.03, 0.55, 0.14, { lp: 700 }); n('lowpass', 900, 200, 0, 0.45, 0.25); },
    dino: (o, n, p) => { o('sawtooth', 260 * p, 420 * p, 0, 0.12, 0.26, { bp: 1100 * p, q: 1 }); o('sawtooth', 420 * p, 110 * p, 0.11, 0.45, 0.4, { bp: 900 * p, q: 1, vib: 0.1, hz: 28 }); n('bandpass', 1600 * p, 500 * p, 0.05, 0.4, 0.22, 1.5); },
    poule: (o, n, p) => { for (let i = 0; i < 3; i++) o('square', 620 * p, 480 * p, i * 0.09, 0.06, 0.16, { bp: 1300 * p, q: 2 }); o('square', 560 * p, 1050 * p, 0.28, 0.14, 0.3, { bp: 1500 * p, q: 2 }); o('square', 1050 * p, 420 * p, 0.41, 0.2, 0.26, { bp: 1400 * p, q: 2 }); },
    oiseau: (o, n, p) => { o('triangle', 1500 * p, 2300 * p, 0, 0.07, 0.2); o('triangle', 2300 * p, 1300 * p, 0.09, 0.1, 0.2); o('triangle', 1900 * p, 500 * p, 0.2, 0.34, 0.2, { vib: 0.06, hz: 20 }); },
    corbeau: (o, n, p) => { for (const [a, d] of [[0, 0.16], [0.2, 0.32]]) { o('sawtooth', 520 * p, 330 * p, a, d, 0.36, { bp: 1200 * p, q: 1.5, vib: 0.12, hz: 38 }); n('bandpass', 1500 * p, 900 * p, a, d, 0.14, 2); } },
    chien: (o, n, p) => { o('triangle', 700 * p, 1250 * p, 0, 0.06, 0.26); o('triangle', 1250 * p, 480 * p, 0.05, 0.15, 0.3); o('triangle', 950 * p, 330 * p, 0.25, 0.3, 0.24, { vib: 0.05, hz: 14 }); },
    cochon: (o, n, p) => { o('sawtooth', 170 * p, 120 * p, 0, 0.1, 0.32, { lp: 1300, vib: 0.2, hz: 40 }); o('sawtooth', 600 * p, 1150 * p, 0.12, 0.12, 0.28, { bp: 1500 * p, q: 1.5 }); o('sawtooth', 1150 * p, 380 * p, 0.23, 0.3, 0.32, { bp: 1200 * p, q: 1.5, vib: 0.07, hz: 24 }); },
    mouton: (o, n, p) => o('sawtooth', 410 * p, 270 * p, 0, 0.6, 0.42, { bp: 1100 * p, q: 1.4, vib: 0.09, hz: 13 }),
    mouche: (o, n, p) => { o('sawtooth', 260 * p, 330 * p, 0, 0.12, 0.2, { bp: 900, q: 0.8 }); o('sawtooth', 330 * p, 80 * p, 0.12, 0.26, 0.24, { bp: 800, q: 0.8, vib: 0.05, hz: 30 }); n('lowpass', 900, 300, 0.38, 0.05, 0.35); },
    souris: (o, n, p) => { o('square', 1500 * p, 2100 * p, 0, 0.06, 0.09); o('square', 2100 * p, 800 * p, 0.06, 0.2, 0.1, { vib: 0.08, hz: 32 }); },
    bestiole: (o, n, p) => { for (let i = 0; i < 4; i++) o('triangle', (900 - i * 130) * p, (1200 - i * 200) * p, i * 0.075, 0.06, 0.26); o('sawtooth', 420 * p, 120 * p, 0.3, 0.24, 0.26, { lp: 1500, vib: 0.15, hz: 26 }); },
    carapace: (o, n, p) => { for (const a of [0, 0.07, 0.14]) { n('bandpass', 2400 * p, 1700 * p, a, 0.03, 0.5, 5); o('triangle', 900 * p, 500 * p, a, 0.03, 0.2); } n('bandpass', 1300 * p, 350 * p, 0.24, 0.18, 0.55, 1.5); },
    blob: (o, n, p) => { o('sine', 180 * p, 520 * p, 0, 0.09, 0.4); o('sine', 520 * p, 85 * p, 0.09, 0.26, 0.45, { vib: 0.12, hz: 15 }); n('lowpass', 1400 * p, 250, 0.1, 0.2, 0.3); },
    bulle: (o, n, p) => { for (let i = 0; i < 5; i++) o('sine', (650 - i * 80) * p, (1500 - i * 190) * p, i * 0.085, 0.07, 0.26); },
    couic: (o, n, p) => { o('triangle', 700 * p, 1700 * p, 0, 0.08, 0.28); o('triangle', 1700 * p, 520 * p, 0.08, 0.17, 0.3); },
    robot: (o, n, p) => { [660, 520, 390, 260].forEach((f, i) => o('square', f * p, f * p * 0.97, i * 0.085, 0.07, 0.12)); o('square', 220 * p, 45 * p, 0.35, 0.35, 0.16, { lp: 1200 }); },
    bip: (o, n, p) => { o('square', 1000 * p, 1000 * p, 0, 0.05, 0.1); o('square', 1000 * p, 1000 * p, 0.1, 0.05, 0.1); o('sine', 880 * p, 870 * p, 0.21, 0.42, 0.18); },
    glitch: (o, n, p) => { for (let i = 0; i < 9; i++) o('square', (200 + Math.random() * 1400) * p, (150 + Math.random() * 900) * p, i * 0.045, 0.03, 0.12); o('square', 110 * p, 105 * p, 0.42, 0.16, 0.16, { lp: 1500 }); },
    zap: (o, n, p) => { o('sawtooth', 1700 * p, 130 * p, 0, 0.3, 0.2, { vib: 0.35, hz: 55 }); n('highpass', 3500, 1800, 0, 0.26, 0.16); },
    moteur: (o, n, p) => { o('sawtooth', 130 * p, 190 * p, 0, 0.14, 0.32, { lp: 900 }); o('sawtooth', 190 * p, 32 * p, 0.13, 0.42, 0.36, { lp: 800, vib: 0.18, hz: 19 }); n('lowpass', 900, 250, 0.45, 0.14, 0.5); },
    klaxon: (o, n, p) => { for (const f of [392, 494]) { o('square', f * p, f * p, 0, 0.1, 0.11, { lp: 2200 }); o('square', f * p, f * p * 0.55, 0.15, 0.42, 0.13, { lp: 2000 }); } n('lowpass', 1500, 300, 0.45, 0.16, 0.35); },
    ferraille: (o, n, p) => { [523, 789, 1217, 1874].forEach((f, i) => o('triangle', f * p, f * p * 0.98, i % 2 * 0.02, 0.45 - i * 0.07, 0.13)); n('bandpass', 3000 * p, 1500 * p, 0, 0.08, 0.5, 1); n('bandpass', 2000 * p, 900 * p, 0.17, 0.1, 0.35, 1); },
    pierre: (o, n, p) => { o('sine', 130 * p, 48, 0, 0.2, 0.5); [0, 0.09, 0.16, 0.25, 0.33].forEach((a, i) => n('lowpass', (1300 - i * 180) * p, 300 * p, a, 0.09, 0.6 - i * 0.08)); },
    verre: (o, n, p) => { n('highpass', 4500, 6000, 0, 0.1, 0.25); [2093, 2637, 1760, 1397, 1047].forEach((f, i) => o('sine', f * p, f * p * 0.99, i * 0.055, 0.22, 0.13)); },
    papier: (o, n, p) => { for (let i = 0; i < 4; i++) n('bandpass', (3600 - i * 500) * p, (2200 - i * 300) * p, i * 0.065, 0.055, 0.5, 0.8); o('triangle', 500 * p, 170 * p, 0.24, 0.16, 0.22); },
    caisse: (o, n, p) => { n('bandpass', 2600, 1500, 0, 0.05, 0.45, 1.5); for (const [f, a] of [[1319, 0.08], [1760, 0.15]]) { o('triangle', f * p, f * p, a, 0.35, 0.18); o('sine', f * 2 * p, f * 2 * p, a, 0.25, 0.07); } o('square', 300 * p, 90 * p, 0.42, 0.22, 0.12, { lp: 1400 }); },
    feu: (o, n, p) => { n('bandpass', 700 * p, 3800 * p, 0, 0.14, 0.4, 0.8); n('highpass', 3200 * p, 5500 * p, 0.12, 0.45, 0.24); o('sine', 260 * p, 70 * p, 0, 0.2, 0.26); },
    souffle: (o, n, p) => { n('bandpass', 1500 * p, 320 * p, 0, 0.55, 0.55, 1.2); o('sine', 620 * p, 210 * p, 0, 0.45, 0.13, { vib: 0.04, hz: 7 }); },
    fantome: (o, n, p) => { o('sine', 420 * p, 780 * p, 0, 0.2, 0.22, { vib: 0.05, hz: 7 }); o('sine', 780 * p, 190 * p, 0.19, 0.5, 0.26, { vib: 0.07, hz: 7 }); },
    rire: (o, n, p) => { for (let i = 0; i < 5; i++) o('sawtooth', (560 - i * 60) * p, (400 - i * 50) * p, i * 0.105, 0.075, 0.42 - i * 0.05, { bp: 1100 * p, q: 1.6 }); },
    trompette: (o, n, p) => { [392, 370, 349].forEach((f, i) => o('sawtooth', f * p, f * p * 0.99, i * 0.13, 0.11, 0.2, { lp: 1800 })); o('sawtooth', 330 * p, 285 * p, 0.39, 0.34, 0.24, { lp: 1600, vib: 0.04, hz: 7 }); },
    ballon: (o, n, p) => { n('lowpass', 3500, 700, 0, 0.06, 0.8); o('sine', 340 * p, 60 * p, 0, 0.14, 0.5); o('sawtooth', 520 * p, 170 * p, 0.09, 0.36, 0.18, { bp: 800 * p, q: 1, vib: 0.16, hz: 24 }); },
    boing: (o, n, p) => { o('triangle', 170 * p, 520 * p, 0, 0.13, 0.4, { vib: 0.12, hz: 30 }); o('triangle', 520 * p, 110 * p, 0.13, 0.4, 0.36, { vib: 0.22, hz: 21 }); },
    ressort: (o, n, p) => { o('triangle', 900 * p, 260 * p, 0, 0.45, 0.32, { vib: 0.3, hz: 26 }); n('bandpass', 3200, 2400, 0, 0.03, 0.4, 3); },
  };
  const DEATH_LVL = { cri: 2.6, papier: 2.5, bulle: 2.3, oiseau: 1.9, zap: 3.0, bip: 2.0, klaxon: 1.6, fantome: 1.5, robot: 1.8, carapace: 5.2, ballon: 1.8, trompette: 2.3, moteur: 1.5, poule: 3.2, mouche: 4.8, cochon: 2.8, ferraille: 2.0, blob: 0.9, caisse: 1.6, couic: 1.9, bestiole: 2.2, monstre: 1.3, feu: 1.8, verre: 2.0, pierre: 1.4, rire: 6.0, zombie: 1.4, chien: 1.9, corbeau: 3.1, souris: 3.4, dino: 2.3, mouton: 2.9, souffle: 2.5, glitch: 2.4, boing: 1.3, ressort: 1.6 }; // égalise le volume perçu : chaque cri un peu sous la musique (mesuré)
  let deathTimes = []; // départs des derniers cris : pas de bouillie quand toute une salle tombe d'un coup
  // big : 0 = troll, 1 = mini-boss, 2 = boss ; pan : -1 à 1 ; far : hors de l'écran (plus discret) ; joke : petit « ba dum tss »
  function death(kind, pitch = 1, { big = 0, pan = 0, far = false, joke = false } = {}) {
    if (!ac || ac.state !== 'running' || muted) return false;
    const now = ac.currentTime; deathTimes = deathTimes.filter(t => t > now - 0.3);
    if (!big && deathTimes.length >= 5) return false;
    const t = Math.max(now + 0.005, ...deathTimes.map(x => x + 0.045)); deathTimes.push(t);
    const out = ac.createGain(), p = pitch * (0.96 + Math.random() * 0.08), slow = [1, 1.25, 1.6][big];
    out.gain.value = [0.62, 0.85, 1][big] * (far ? 0.4 : 1) / (1 + 0.18 * (deathTimes.length - 1));
    if (ac.createStereoPanner) { const s = ac.createStereoPanner(); s.pan.value = Math.max(-1, Math.min(1, pan)) * 0.6; out.connect(s); s.connect(duck); } else out.connect(duck);
    let end = 0, lvl = 1;
    const shape = (v, at, dur) => {
      const g = ac.createGain(), a = t + at * slow, d = dur * slow; end = Math.max(end, at * slow + d);
      g.gain.setValueAtTime(0.0001, a); g.gain.linearRampToValueAtTime(v * lvl, a + Math.min(0.012, d * 0.2)); g.gain.setValueAtTime(v * lvl, a + d * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, a + d);
      g.connect(out); return [g, a, a + d];
    };
    const o = (type, f0, f1, at, dur, v, { vib, hz: vh, bp, lp: low, q = 1 } = {}) => {
      const [g, a, b] = shape(v, at, dur), x = ac.createOscillator(); x.type = type;
      x.frequency.setValueAtTime(f0, a); x.frequency.exponentialRampToValueAtTime(f1, b);
      if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = vh; lg.gain.value = 1200 * vib; l.connect(lg); lg.connect(x.detune); l.start(a); l.stop(b + 0.02); }
      if (bp || low) { const fl = ac.createBiquadFilter(); fl.type = bp ? 'bandpass' : 'lowpass'; fl.frequency.value = bp || low; fl.Q.value = q; x.connect(fl); fl.connect(g); } else x.connect(g);
      x.start(a); x.stop(b + 0.02);
    };
    const n = (type, f0, f1, at, dur, v, q = 0.7) => {
      const [g, a, b] = shape(v, at, dur), x = ac.createBufferSource(), fl = ac.createBiquadFilter(); x.buffer = noiseBuf; x.loop = true;
      fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f0, a); fl.frequency.exponentialRampToValueAtTime(f1, b);
      x.connect(fl); fl.connect(g); x.start(a, Math.random() * 0.8); x.stop(b + 0.02);
    };
    if (big) { o('sine', big > 1 ? 150 : 170, 34, 0, big > 1 ? 0.5 : 0.28, 0.6); n('lowpass', 1800, 120, 0, big > 1 ? 0.6 : 0.3, 0.45); }
    lvl = DEATH_LVL[kind] || 1; (DEATHS[kind] || DEATHS.cri)(o, n, p); lvl = 1;
    if (joke) { // ba dum… tss
      const j = end / slow + 0.12; o('sine', 210, 120, j, 0.09, 0.3); o('sine', 150, 80, j + 0.14, 0.1, 0.32); n('highpass', 6500, 5500, j + 0.32, 0.3, 0.13);
    }
    setTimeout(() => out.disconnect(), (t - now + end) * 1000 + 400);
    return true;
  }

  // ----- lecture -----
  // Chaque morceau est joué en 3 parties avant de boucler (3× plus long) :
  //  A  = le morceau tel qu'écrit
  //  B  = pont : accords décalés, contre-mélodie tirée des accords, batterie allégée
  //  A' = reprise : la mélodie passe à un autre instrument, arpèges et charleston en plus
  const SWAP = { pulse: ['pluck', 2], pluck: ['pulse', 0.45], sine: ['pluck', 1.3] }; // [instrument, facteur de volume]
  function compile(name) {
    const T = TRACKS[name], c = T.chords, base = T.parts(c);
    const S = Math.max(...base.map(p => p[1].steps)), bars = S / 16;
    const fill = ch => Array.from({ length: bars }, (_, i) => ch[i % ch.length]);
    const half = Math.floor(c.length / 2), rot = fill(c.slice(half).concat(c.slice(0, half))), full = fill(c);
    const lift = 4 - (Math.floor(midi(c[0].split(' ')[0]) / 12) - 1); // contre-mélodie dans le registre du chant, quelle que soit l'octave des accords
    const [leadInst, , leadVol] = base[0], bassVol = (base.find(p => p[0] === 'bass') || [0, 0, 0.38])[2];
    const partB = [
      ['pad', fromChords(rot, '0 - - - - - - - - - - - - - - -', 0), 0.08],
      ['pad', fromChords(rot, '2 - - - - - - - - - - - - - - -', 0), 0.06],
      ['bass', fromChords(rot, '0 - - - - - . . 2 - - - 1 - . .', -1), bassVol],
      [leadInst, fromChords(rot, ['2 - . 4 - . 3 - 2 - - . 1 - . .', '4 - . 3 - . 2 - 3 - - . o - - -'], lift), leadVol * 0.85],
    ];
    partB[3][1].ev.forEach(e => { if (e.m > 84) e.m -= 12; }); // pas trop aigu
    const sw = SWAP[leadInst] || [leadInst, 1];
    const partA2 = base.map((p, i) => i === 0 ? [sw[0], p[1], p[2] * sw[1]] : p);
    if (!base.some(p => p[0] === 'arp')) partA2.push(['arp', fromChords(full, '0 . 1 . 2 . 1 . 0 . 1 . 2 . o .', 1), 0.03]);
    const D = T.drums, hasHat = D.h.includes('x'), hasSnare = D.s.includes('x');
    const drumsB = { k: D.k, s: hasSnare ? '........x.......' : D.s, h: hasHat ? '..x...x...x...x.' : D.h };
    const drumsA2 = { k: D.k, s: D.s, h: hasHat && T.bpm < 130 ? D.h.split('').map((ch, i) => ch === 'x' || i % 2 === 0 ? 'x' : '.').join('') : D.h };
    const steps = S * 3, at = Array.from({ length: steps }, () => []);
    const secGain = (LEVEL[name] || [0, 0, 0]).map(db => Math.pow(10, db / 20));
    [base, partB, partA2].forEach((parts, sec) => parts.forEach(([inst, p, vol]) =>
      p.ev.forEach(e => at[sec * S + (e.step % S)].push({ inst, f: hz(e.m), len: e.len, vol: vol * secGain[sec] }))));
    return { T, at, steps, secLen: S, secDrums: [D, drumsB, drumsA2], secGain };
  }
  function makeBus(T, t) {
    const out = ac.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(T.vol || 1, t + 0.4);
    let node = out;
    if (T.lowpass) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = T.lowpass; out.connect(f); node = f; }
    node.connect(duck);
    return { out, send: T.delay || 0 };
  }
  function stopCurrent() {
    if (!cur) return;
    const t = ac.currentTime; cur.bus.out.gain.cancelScheduledValues(t);
    cur.bus.out.gain.setValueAtTime(cur.bus.out.gain.value, t); cur.bus.out.gain.linearRampToValueAtTime(0.0001, t + 0.6);
    const o = cur.bus.out; setTimeout(() => o.disconnect(), 1500);
    cur = null;
  }
  function play(name) {
    want = name;
    if (!ac || name === curName) return;
    stopCurrent(); curName = name;
    if (!name || !TRACKS[name]) return;
    const c = compile(name), t = ac.currentTime + 0.08;
    cur = { ...c, bus: makeBus(c.T, t), step: 0, next: t };
  }
  function jingle(name) {
    want = null; curName = null;
    if (!ac) return;
    stopCurrent();
    const J = JINGLES[name], sd = 60 / J.bpm / 4, t0 = ac.currentTime + 0.15;
    const bus = { out: ac.createGain(), send: 0.15 }; bus.out.gain.value = 1; bus.out.connect(duck);
    let endStep = 0;
    J.notes.forEach(([n, s, l]) => { voice(J.inst, hz(midi(n)), t0 + s * sd, l * sd, J.vol, bus); endStep = Math.max(endStep, s + l); });
    (J.meows || []).forEach((s, i) => meow(t0 + s * sd, bus.out, 0.2, 1 + i * 0.12));
    jingleUntil = t0 + endStep * sd + 0.8;
    setTimeout(() => bus.out.disconnect(), (endStep * sd + 4) * 1000);
  }

  function tick() {
    if (!cur) return;
    const T = cur.T, sd = 60 / T.bpm / 4;
    if (cur.next < ac.currentTime - 0.2) cur.next = ac.currentTime + 0.05; // onglet en arrière-plan : on se recale
    while (cur.next < ac.currentTime + 0.15) {
      const s = cur.step, i = s % cur.steps, b16 = s % 16, sec = Math.floor(i / cur.secLen), bar = Math.floor((i % cur.secLen) / 16);
      const t = cur.next + (s % 2 ? T.swing * sd : 0);
      cur.at[i].forEach(e => voice(e.inst, e.f, t, e.len * sd, e.vol, cur.bus));
      const D = cur.secDrums[sec], lastBar = bar === cur.secLen / 16 - 1; // roulement à la fin de chaque partie
      for (const k of ['k', 's', 'h']) {
        let ch = D[k][b16];
        if (lastBar && k === 's' && b16 >= 12 && T.bpm > 100) ch = 'x'; // petit roulement en fin de boucle
        if (ch === 'x') drum(k, t, T.drumVol * cur.secGain[sec], cur.bus);
      }
      (T.meow || []).forEach(([mb, ms]) => { if (sec !== 1 && bar === mb && b16 === ms) meow(t, cur.bus.out, 0.18); });
      if (T.bubbles && Math.random() < 0.06) bubble(t + Math.random() * sd, cur.bus.out);
      cur.step++; cur.next += sd;
    }
  }

  return {
    play,
    jingle,
    death,
    deathKinds: Object.keys(DEATHS),
    get playing() { return curName; },
    get jingleBusy() { return ac ? ac.currentTime < jingleUntil : false; },
    setPaused(p) {
      if (p === paused) return; paused = p;
      if (!ac) return;
      const t = ac.currentTime;
      lp.frequency.cancelScheduledValues(t); lp.frequency.setTargetAtTime(p ? 600 : 20000, t, 0.08);
      duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(p ? 0.45 : 1, t, 0.08);
    },
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem('nns-mute', muted ? '1' : '0'); } catch (e) {}
      applyGain();
      return muted;
    },
    changeVolume(d) {
      vol = Math.max(0, Math.min(10, vol + d)); muted = false;
      try { localStorage.setItem('nns-vol', vol); localStorage.setItem('nns-mute', '0'); } catch (e) {}
      applyGain();
      return vol;
    },
    get volume() { return vol; },
    get muted() { return muted; },
  };
})();
