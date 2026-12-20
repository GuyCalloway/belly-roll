// Body-drum hit detection: onset detection, timbre features and a few-shot
// classifier. Pure functions and classes, no DOM, so it runs in Node tests.

export const HOP = 128; // ~2.7 ms at 48 kHz: onset resolution before refinement
export const WIN = 1024; // ~21 ms analysis window after the onset
export const PRE = 32; // samples kept before the onset in the analysis window

// Band edges in Hz for the timbre profile. Phone mics roll off below ~100 Hz,
// so the lowest band is wide and starts at 60 Hz.
export const BANDS = [60, 180, 450, 1000, 2200, 4500, 9000, 16000];

export const FEATURE_NAMES = [
  ...BANDS.slice(0, -1).map((lo, i) => `band ${lo}-${BANDS[i + 1]} Hz`),
  "centroid",
  "rolloff 85%",
  "flatness",
  "zero crossings",
  "decay",
];

// The sound kinds the game offers, ordered low to high. A player records their
// own versions of whichever ones they pick, so the labels are only hints.
export const SOUNDS = [
  { id: "thump", name: "Chest thump", hint: "Flat palm on chest or belly", color: "#e0703a" },
  { id: "slap", name: "Thigh slap", hint: "Flat hand on thigh", color: "#d6b13a" },
  { id: "clap", name: "Clap", hint: "Hands together", color: "#4fb3a9" },
  { id: "snap", name: "Snap", hint: "Finger snap or click", color: "#8b7be0" },
];

const toDb = (p) => 10 * Math.log10(p + 1e-12);

// ---------- FFT ----------

const fftCache = new Map();
function twiddles(n) {
  let t = fftCache.get(n);
  if (!t) {
    t = { cos: new Float64Array(n / 2), sin: new Float64Array(n / 2), hann: new Float64Array(n) };
    for (let i = 0; i < n / 2; i++) {
      t.cos[i] = Math.cos((2 * Math.PI * i) / n);
      t.sin[i] = -Math.sin((2 * Math.PI * i) / n);
    }
    for (let i = 0; i < n; i++) t.hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    fftCache.set(n, t);
  }
  return t;
}

/** In-place iterative radix-2 FFT. n must be a power of two. */
export function fft(re, im) {
  const n = re.length;
  const { cos, sin } = twiddles(n);
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let k = 0; k < half; k++) {
        const c = cos[k * step], s = sin[k * step];
        const a = i + k, b = a + half;
        const tr = re[b] * c - im[b] * s;
        const ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

// ---------- features ----------

/**
 * Timbre features of one hit. `win` holds WIN samples starting PRE samples
 * before the onset. Every feature ignores overall loudness, so a soft and a
 * hard clap look alike.
 */
export function extractFeatures(win, sampleRate) {
  const n = win.length;
  const { hann } = twiddles(n);
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = win[i] * hann[i];
  fft(re, im);
  const bins = n / 2;
  const hz = sampleRate / n;
  const p = new Float64Array(bins);
  let total = 0;
  for (let k = 1; k < bins; k++) {
    p[k] = re[k] * re[k] + im[k] * im[k];
    total += p[k];
  }
  total += 1e-12;

  // Band profile in dB, mean removed so it describes shape, not level.
  const bands = [];
  for (let b = 0; b < BANDS.length - 1; b++) {
    const lo = Math.max(1, Math.floor(BANDS[b] / hz));
    const hi = Math.min(bins, Math.ceil(BANDS[b + 1] / hz));
    let e = 0;
    for (let k = lo; k < hi; k++) e += p[k];
    bands.push(toDb(e / Math.max(1, hi - lo)));
  }
  const mean = bands.reduce((a, b) => a + b, 0) / bands.length;
  const shape = bands.map((d) => (d - mean) / 10);

  let centroid = 0, cum = 0, rolloff = 0, logSum = 0;
  for (let k = 1; k < bins; k++) centroid += k * hz * p[k];
  centroid /= total;
  for (let k = 1; k < bins; k++) {
    cum += p[k];
    if (cum >= 0.85 * total) { rolloff = k * hz; break; }
  }
  for (let k = 1; k < bins; k++) logSum += Math.log(p[k] + 1e-12);
  const flatness = Math.exp(logSum / (bins - 1)) / (total / (bins - 1));

  // Time domain: zero-crossing rate and how fast the hit dies away.
  let zc = 0, e1 = 0, e2 = 0;
  const mid = PRE + ((n - PRE) >> 1);
  for (let i = 1; i < n; i++) if ((win[i] >= 0) !== (win[i - 1] >= 0)) zc++;
  for (let i = PRE; i < n; i++) (i < mid ? (e1 += win[i] * win[i]) : (e2 += win[i] * win[i]));

  return [
    ...shape,
    Math.log2(Math.max(centroid, 20) / 1000),
    Math.log2(Math.max(rolloff, 20) / 1000),
    Math.log10(flatness + 1e-9) / 2,
    (zc / n) * 10,
    (toDb(e2) - toDb(e1)) / 20,
  ];
}

// ---------- onset detection ----------

/**
 * Streaming onset detector. Feed it blocks of mono samples with the absolute
 * frame index of their first sample; it calls onHit({ frame, time, level,
 * features }) about WIN samples after each hit, with `frame` refined to the
 * first loud sample of the attack.
 */
export class OnsetDetector {
  constructor({ sampleRate, sensitivityDb = 12, minLevelDb = -55, lockoutMs = 70, onHit = () => {} }) {
    this.sampleRate = sampleRate;
    this.sensitivityDb = sensitivityDb;
    this.minLevelDb = minLevelDb;
    this.lockout = Math.round((lockoutMs / 1000) * sampleRate);
    this.onHit = onHit;
    this.cap = 1 << 15;
    this.buf = new Float32Array(this.cap);
    this.reset(0);
  }

  reset(frame) {
    this.pos = frame; // absolute index of the next sample to write
    this.hopStart = frame;
    // Two detection signals, each with its own floor and history: plain
    // energy catches low thumps; pre-emphasized energy (highs boosted) catches
    // a clap or slap landing on the tail of a thump, or over bass-heavy music.
    this.ch = [0, 1].map(() => ({ floor: null, prev: [-120, -120, -120] }));
    this.last = 0; // previous sample, for pre-emphasis
    this.warmup = 40; // hops (~100 ms) to learn the floor before triggering
    this.lastOnset = -Infinity;
    this.pending = [];
    this.levelDb = -120;
  }

  /** Noise floor of the plain-energy signal in dBFS, for the UI meter. */
  get floorDb() { return this.ch[0].floor ?? -120; }

  push(samples, startFrame = this.pos) {
    if (startFrame !== this.pos) this.reset(startFrame); // dropout: start over
    for (let i = 0; i < samples.length; i++) this.buf[(this.pos + i) & (this.cap - 1)] = samples[i];
    this.pos += samples.length;
    while (this.pos - this.hopStart >= HOP) {
      this.#hop(this.hopStart);
      this.hopStart += HOP;
    }
    while (this.pending.length && this.pos >= this.pending[0].frame - PRE + WIN) this.#emit(this.pending.shift());
  }

  #at(i) { return this.buf[i & (this.cap - 1)]; }

  #hop(start) {
    let e0 = 0, e1 = 0;
    for (let i = 0; i < HOP; i++) {
      const x = this.#at(start + i);
      const y = x - 0.95 * this.last;
      this.last = x;
      e0 += x * x;
      e1 += y * y;
    }
    const dbs = [toDb(e0 / HOP), toDb(e1 / HOP) + 6]; // +6: pre-emphasis loses level on mids
    this.levelDb = dbs[0];
    let fire = false;
    dbs.forEach((db, c) => {
      const ch = this.ch[c];
      ch.floor ??= db;
      const rise = db - Math.min(...ch.prev);
      if (db > this.minLevelDb && db > ch.floor + this.sensitivityDb && rise > 8) fire = true;
      // The floor moves at most 0.25 dB a hop up and 1 dB a hop down. A
      // hit's tail barely lifts it, steady music lifts it within half a
      // second, and it doesn't dive into the brief dips of beating chords.
      ch.floor += Math.max(-1, Math.min(0.05 * (db - ch.floor), 0.25));
      ch.prev = [ch.prev[1], ch.prev[2], db];
    });
    if (this.warmup > 0) this.warmup--;
    else if (fire && start - this.lastOnset > this.lockout) {
      const frame = this.#refine(start);
      if (frame - this.lastOnset > this.lockout) {
        this.lastOnset = frame;
        this.pending.push({ frame, level: dbs[0] });
      }
    }
  }

  // Walk back from the hop's peak while a short running envelope stays above
  // a fifth of the peak: the attack starts where it drops below. Walking back
  // (rather than forward from earlier hops) avoids latching onto the tail of
  // the previous hit, and keeps the error to a millisecond or so.
  #refine(start) {
    let peak = 0, at = start;
    for (let i = 0; i < HOP; i++) {
      const a = Math.abs(this.#at(start + i));
      if (a > peak) { peak = a; at = start + i; }
    }
    const stop = Math.max(start - 2 * HOP, this.lastOnset + 1, this.pos - this.cap + WIN);
    const env = (i) => {
      let m = 0;
      for (let j = 0; j < 24; j++) m = Math.max(m, Math.abs(this.#at(i - j)));
      return m;
    };
    let i = at;
    while (i > stop && env(i - 1) > 0.2 * peak) i--;
    // env(i) looks back 24 samples, so the first loud sample is up to 23 later.
    for (let j = Math.max(stop, i - 23); j <= at; j++) if (Math.abs(this.#at(j)) > 0.2 * peak) return j;
    return i;
  }

  #emit({ frame, level }) {
    const win = new Float32Array(WIN);
    for (let i = 0; i < WIN; i++) win[i] = this.#at(frame - PRE + i);
    this.onHit({ frame, time: frame / this.sampleRate, level, features: extractFeatures(win, this.sampleRate) });
  }
}

// ---------- classifier ----------

/**
 * Few-shot k-nearest-neighbour classifier over standardized features. The
 * player records a handful of examples of each of their sounds; that is all
 * the training there is.
 */
export class HitClassifier {
  constructor(examples = []) {
    this.examples = examples.map((e) => ({ label: e.label, f: [...e.f] }));
    this.fit();
  }

  add(label, f) { this.examples.push({ label, f: [...f] }); this.fit(); }
  clear(label) { this.examples = this.examples.filter((e) => e.label !== label); this.fit(); }
  count(label) { return this.examples.filter((e) => e.label === label).length; }
  get labels() { return [...new Set(this.examples.map((e) => e.label))]; }

  fit() {
    const d = this.examples[0]?.f.length ?? 0;
    this.mean = new Array(d).fill(0);
    this.std = new Array(d).fill(1);
    if (!this.examples.length) return;
    for (const { f } of this.examples) f.forEach((v, i) => (this.mean[i] += v / this.examples.length));
    const v = new Array(d).fill(0);
    for (const { f } of this.examples) f.forEach((x, i) => (v[i] += (x - this.mean[i]) ** 2 / this.examples.length));
    this.std = v.map((x) => Math.max(Math.sqrt(x), 0.05));
  }

  #dist(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) s += ((a[i] - b[i]) / this.std[i]) ** 2;
    return Math.sqrt(s);
  }

  /**
   * Returns { label, confidence, distance } or null with no examples.
   * confidence is the winning share of distance-weighted votes; distance is to
   * the nearest example, so a large value means "unlike anything recorded".
   */
  classify(f, { k = 3, exclude = -1, among = null } = {}) {
    const pool = this.examples
      .map((e, i) => ({ ...e, i }))
      .filter((e) => e.i !== exclude && (!among || among.includes(e.label)));
    if (!pool.length) return null;
    const near = pool.map((e) => ({ label: e.label, d: this.#dist(f, e.f) })).sort((a, b) => a.d - b.d).slice(0, k);
    const votes = {};
    for (const { label, d } of near) votes[label] = (votes[label] ?? 0) + 1 / (d + 0.25);
    const total = Object.values(votes).reduce((a, b) => a + b, 0);
    const [label, w] = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    return { label, confidence: w / total, distance: near[0].d };
  }

  /** Leave-one-out accuracy and confusion counts, to show whether the chosen
   * sounds can be told apart before the player starts a song. */
  crossValidate(among = null) {
    const confusion = {};
    let right = 0, n = 0;
    this.examples.forEach((e, i) => {
      if (among && !among.includes(e.label)) return;
      const r = this.classify(e.f, { exclude: i, among });
      if (!r) return;
      n++;
      if (r.label === e.label) right++;
      confusion[e.label] ??= {};
      confusion[e.label][r.label] = (confusion[e.label][r.label] ?? 0) + 1;
    });
    return { accuracy: n ? right / n : 0, n, confusion };
  }

  toJSON() { return this.examples; }
}
