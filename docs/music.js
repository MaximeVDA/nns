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
