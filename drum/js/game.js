// Charts and judging for the body-drum game. No DOM, no audio.

// Patterns are 16 steps a bar: a, b, c, d are lanes from lowest sound to
// highest, "." is a rest. A level with fewer lanes than letters folds the
// extra letters back onto the lanes the player has.
export const LEVELS = [
  {
    id: "heartbeat", name: "Heartbeat", bpm: 76, lanes: 2, bars: 8,
    blurb: "Two sounds on the beat. Good for checking your sounds are told apart.",
    patterns: ["a...b...a...b...", "a...a...b...b..."], fill: "a...b...a.a.b...",
  },
  {
    id: "two-step", name: "Two Step", bpm: 90, lanes: 2, bars: 12,
    blurb: "Off-beats and doubles with two sounds.",
    patterns: ["a.a.b...a.a.b...", "a...b.a.a...b...", "a.a.b.a.a.a.b..."], fill: "a.a.b.b.a.a.b.b.",
  },
  {
    id: "belly-roll", name: "Belly Roll", bpm: 96, lanes: 3, bars: 12,
    blurb: "Three sounds rolling low to high.",
    patterns: ["a.b.c...a.b.c...", "a..b..c.a..b..c.", "a.a.b.c.a.b.c..."], fill: "a.b.c.a.b.c.c.c.",
  },
  {
    id: "juba", name: "Juba Shuffle", bpm: 104, lanes: 4, bars: 16,
    blurb: "All four sounds with syncopation, in the spirit of hand-jive and hambone.",
    patterns: ["a.b.c.b.a.b.d...", "a..ca.b.a..cd.b.", "a.c.b.c.a.c.b.d.", "ab..c.d.ab..c.d."], fill: "a.b.c.d.a.b.cdcd",
  },
];

export const COUNT_IN_BEATS = 4;

/** Deterministic PRNG so a level plays the same chart every time. */
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/**
 * Notes for a level, given how many sounds the player has trained. Each note
 * is { t: seconds from the start, lane, beat }. One bar of count-in comes
 * first. Fills land every fourth bar and on the last.
 */
export function makeChart(level, laneCount, seed = 1) {
  const lanes = Math.max(1, Math.min(level.lanes, laneCount));
  const spb = 60 / level.bpm;
  const step = spb / 4;
  const r = rng(seed + level.bpm);
  const notes = [];
  let prev = 0;
  for (let bar = 0; bar < level.bars; bar++) {
    const isFill = bar % 4 === 3 || bar === level.bars - 1;
    let p = level.patterns[0];
    if (isFill) p = level.fill;
    else if (bar >= 2) {
      // Pick a pattern, avoiding repeating the last one too often.
      let i = Math.floor(r() * level.patterns.length);
      if (i === prev && r() < 0.5) i = (i + 1) % level.patterns.length;
      prev = i;
      p = level.patterns[i];
    }
    [...p].forEach((ch, s) => {
      if (ch === ".") return;
      const lane = (ch.charCodeAt(0) - 97) % lanes;
      const beat = COUNT_IN_BEATS + bar * 4 + s / 4;
      notes.push({ t: COUNT_IN_BEATS * spb + bar * 4 * spb + s * step, lane, beat });
    });
  }
  return { level, lanes, notes, spb, length: (COUNT_IN_BEATS + level.bars * 4 + 1) * spb };
}

// Timing windows, in seconds either side of the note.
export const WINDOWS = { perfect: 0.045, good: 0.09, ok: 0.135 };
const POINTS = { perfect: 100, good: 70, ok: 40, wrong: 10, miss: 0 };

/**
 * Judges hits against a chart. hit() takes a hit already corrected for
 * latency; sweep() marks notes that have gone by as missed.
 */
export class Judge {
  constructor(chart) {
    this.notes = chart.notes.map((n, id) => ({ ...n, id, result: null, offset: null }));
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.counts = { perfect: 0, good: 0, ok: 0, wrong: 0, miss: 0, stray: 0 };
    this.offsets = [];
  }

  get multiplier() { return Math.min(4, 1 + Math.floor(this.combo / 10)); }

  /**
   * Judge a hit at time t (seconds, song clock) classified as lane. Returns
   * { result, note, offset } where result is perfect, good, ok, wrong (right
   * time, wrong sound) or stray (no note near).
   */
  hit(t, lane) {
    const open = this.notes.filter((n) => !n.result && Math.abs(n.t - t) <= WINDOWS.ok);
    if (!open.length) {
      this.counts.stray++;
      return { result: "stray", note: null, offset: null };
    }
    const byDist = (a, b) => Math.abs(a.t - t) - Math.abs(b.t - t);
    const same = open.filter((n) => n.lane === lane).sort(byDist)[0];
    const note = same ?? open.sort(byDist)[0];
    const offset = t - note.t;
    const d = Math.abs(offset);
    let result = !same ? "wrong" : d <= WINDOWS.perfect ? "perfect" : d <= WINDOWS.good ? "good" : "ok";
    note.result = result;
    note.offset = offset;
    this.counts[result]++;
    if (result === "wrong") this.combo = 0;
    else {
      this.combo++;
      this.offsets.push(offset);
    }
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.score += POINTS[result] * (result === "wrong" ? 1 : this.multiplier);
    return { result, note, offset };
  }

  /** Mark notes more than the ok window in the past as missed. */
  sweep(now) {
    const missed = [];
    for (const n of this.notes) {
      if (!n.result && now - n.t > WINDOWS.ok) {
        n.result = "miss";
        this.counts.miss++;
        this.combo = 0;
        missed.push(n);
      }
    }
    return missed;
  }

  get done() { return this.notes.every((n) => n.result); }

  /** Summary: accuracy counts hits on the right sound, in any window. */
  summary() {
    const n = this.notes.length;
    const hits = this.counts.perfect + this.counts.good + this.counts.ok;
    const sorted = [...this.offsets].sort((a, b) => a - b);
    const median = sorted.length ? sorted[sorted.length >> 1] : 0;
    return {
      score: this.score,
      notes: n,
      accuracy: n ? hits / n : 0,
      soundAccuracy: hits + this.counts.wrong ? hits / (hits + this.counts.wrong) : 0,
      maxCombo: this.maxCombo,
      counts: { ...this.counts },
      medianOffsetMs: Math.round(median * 1000),
    };
  }
}

/**
 * Latency calibration: given click times and detected hit times (both on the
 * audio clock), the round-trip offset is the median of each hit's distance
 * to its nearest click. Hits further than half a beat from any click are
 * ignored. Returns seconds, or null with fewer than four usable hits.
 */
export function calibrationOffset(clicks, hits, spb) {
  const d = [];
  for (const h of hits) {
    let best = Infinity;
    for (const c of clicks) if (Math.abs(h - c) < Math.abs(best)) best = h - c;
    if (Math.abs(best) < spb / 2) d.push(best);
  }
  if (d.length < 4) return null;
  d.sort((a, b) => a - b);
  return d[d.length >> 1];
}
