// Choir harmony: chord symbols, song progressions and voice leading. Pure
// functions, no audio. The player's body drumming is the rhythm section, so
// the choir supplies only harmony, sung legato with no attacks.

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// Intervals above the root for each chord quality.
const QUALITY = {
  "": [0, 4, 7], m: [0, 3, 7], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9],
  7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m7b5: [0, 3, 6, 10], dim7: [0, 3, 6, 9],
  add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], 9: [0, 4, 7, 10, 14], maj9: [0, 4, 7, 11, 14], m9: [0, 3, 7, 10, 14],
  11: [0, 7, 10, 14, 17], 13: [0, 4, 10, 14, 21], sus2: [0, 2, 7], sus4: [0, 5, 7], "7sus4": [0, 5, 7, 10],
};

const pitchClass = (name) => {
  const m = /^([A-G])([#b]?)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  return (PC[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
};

/** "Bbmaj9/D" -> { root: 10, bass: 2, tones: [pitch classes], colour: [pcs] } */
export function parseChord(symbol) {
  const m = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(symbol);
  if (!m || !(m[2] in QUALITY)) throw new Error(`unknown chord ${symbol}`);
  const root = pitchClass(m[1]);
  const iv = QUALITY[m[2]];
  const tones = [...new Set(iv.map((i) => (root + i) % 12))];
  // The tones that give the chord its colour: everything but root and fifth.
  const colour = [...new Set(iv.filter((i) => i % 12 !== 0 && i !== 7).map((i) => (root + i) % 12))];
  return { symbol, root, bass: m[3] ? pitchClass(m[3]) : root, tones, colour };
}

// Ranges as MIDI notes, low to high: bass, tenor, alto, mezzo, soprano.
export const PARTS = [
  { id: "bass", lo: 38, hi: 57 },
  { id: "tenor", lo: 48, hi: 65 },
  { id: "alto", lo: 55, hi: 70 },
  { id: "mezzo", lo: 58, hi: 74 },
  { id: "soprano", lo: 62, hi: 79 },
];

const inRange = (part, pcs) => {
  const out = [];
  for (let n = part.lo; n <= part.hi; n++) if (pcs.includes(n % 12)) out.push(n);
  return out;
};

/**
 * Voice one chord for five parts, moving as little as possible from `prev`
 * (an array of MIDI notes, or null for the first chord). The bass takes the
 * chord's bass note; the four upper parts cover the colour tones first, stay
 * in order without crossing, and keep within an octave of their neighbour.
 */
export function voiceChord(chord, prev = null) {
  const centre = PARTS.map((p) => (p.lo + p.hi) / 2);
  const ref = prev ?? centre;
  const bassOpts = inRange(PARTS[0], [chord.bass]);
  const bass = bassOpts.reduce((a, b) => (Math.abs(b - ref[0]) < Math.abs(a - ref[0]) ? b : a));
  const opts = PARTS.slice(1).map((p) => inRange(p, chord.tones));
  let best = null, bestCost = Infinity;
  const pick = [];
  const walk = (i) => {
    if (i === 4) {
      const cost = costOf(pick, bass, chord, ref);
      if (cost < bestCost) { bestCost = cost; best = [...pick]; }
      return;
    }
    for (const n of opts[i]) {
      const below = i === 0 ? bass : pick[i - 1];
      if (n <= below || n - below > (i === 0 ? 19 : 12)) continue;
      pick[i] = n;
      walk(i + 1);
    }
  };
  walk(0);
  if (!best) throw new Error(`can't voice ${chord.symbol}`);
  return [bass, ...best];
}

function costOf(upper, bass, chord, ref) {
  let cost = 0;
  upper.forEach((n, i) => {
    const d = Math.abs(n - ref[i + 1]);
    cost += d + (d > 4 ? (d - 4) * 2 : 0); // prefer steps over leaps
  });
  const pcs = upper.map((n) => n % 12);
  for (const c of chord.colour) if (!pcs.includes(c)) cost += 12; // keep the colour
  if (!pcs.includes(chord.root) && chord.bass !== chord.root) cost += 3;
  cost += (upper.length - new Set(pcs).size) * 2; // fewer doublings
  for (let i = 1; i < upper.length; i++) if (upper[i] - upper[i - 1] === 1) cost += 9; // no semitone rubs
  if (upper[0] - bass < 7) cost += 6; // no muddy low thirds
  return cost;
}

// Progressions: one entry per bar, a bar with two chords splits it in half.
// Vowels cycle over four-bar phrases, opening up on the fill bar.
export const SONGS = {
  heartbeat: {
    name: "warm major, gospel turnaround",
    bars: [["Dmaj9"], ["Bm7"], ["Gmaj7"], ["A7sus4", "A7"], ["Dmaj9/F#"], ["Gmaj7"], ["Em9"], ["A7sus4", "A7"]],
    vowels: ["oo", "oo", "oh", "ah"],
  },
  "two-step": {
    name: "minor, Aeolian with a Phrygian half-cadence",
    bars: [["Am9"], ["Fmaj7"], ["Cadd9"], ["G6"], ["Am9"], ["Dm9"], ["Fmaj7"], ["E7sus4", "E7"]],
    vowels: ["oh", "oo", "oh", "ah"],
  },
  "belly-roll": {
    name: "Eb gospel, rising to the IV",
    bars: [["Ebmaj9"], ["Cm9"], ["Abmaj7"], ["Bb7sus4", "Bb13"], ["Gm7"], ["Cm9"], ["Fm9"], ["Bb7sus4", "Bb13"]],
    vowels: ["oo", "ah", "oh", "ah"],
  },
  juba: {
    name: "D Dorian vamp with a borrowed turnaround",
    bars: [["Dm9"], ["G13"], ["Dm9"], ["G13"], ["Bbmaj7"], ["C6"], ["Dm9"], ["Em7b5", "A7"]],
    vowels: ["ah", "oh", "oo", "ah"],
  },
};

/**
 * The choir's timeline for a song: [{ beat, notes, vowel }] in beats from the
 * start. The first bar (the count-in) hums the opening chord; the song ends
 * back on it.
 */
export function arrange(song, bars, countInBeats = 4) {
  const events = [];
  let prev = null;
  const add = (beat, symbol, vowel) => {
    const notes = voiceChord(parseChord(symbol), prev);
    prev = notes;
    events.push({ beat, symbol, notes, vowel });
  };
  add(0, song.bars[0][0], "mm");
  for (let bar = 0; bar < bars; bar++) {
    const chords = song.bars[bar % song.bars.length];
    const vowel = song.vowels[bar % song.vowels.length];
    chords.forEach((c, i) => add(countInBeats + bar * 4 + (i * 4) / chords.length, c, vowel));
  }
  add(countInBeats + bars * 4, song.bars[0][0], "oo");
  return events;
}

export const midiToHz = (n) => 440 * 2 ** ((n - 69) / 12);
