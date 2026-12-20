// A synthesized choir. Each part is a few "singers": a soft glottal-style
// waveform with its own slight detune and vibrato, through vowel formant
// filters, into a hall reverb. Notes glide legato from chord to chord and
// vowels morph, so nothing in it has an attack for the mic to mistake for a
// body hit. The player's drumming is the only rhythm.

import { PARTS, arrange, midiToHz } from "./harmony.js";

// Formants (Hz) and relative gains for each vowel; "mm" is a closed hum.
const VOWELS = {
  mm: { f: [260, 1000, 2300], g: [1, 0.03, 0.01] },
  oo: { f: [330, 750, 2400], g: [1, 0.18, 0.03] },
  oh: { f: [460, 850, 2600], g: [1, 0.32, 0.05] },
  ah: { f: [750, 1200, 2700], g: [1, 0.45, 0.08] },
};
// Upper parts sound a little brighter, as higher voices do.
const FORMANT_SCALE = { bass: 0.9, tenor: 1, alto: 1.12, mezzo: 1.15, soprano: 1.2 };
const PART_GAIN = { bass: 1.0, tenor: 0.62, alto: 0.55, mezzo: 0.48, soprano: 0.5 };
const SINGERS = 3;

const caches = new WeakMap();
function resources(ctx) {
  let r = caches.get(ctx);
  if (r) return r;
  // Harmonics falling at about 7 dB an octave, like a relaxed voice.
  const n = 48, re = new Float32Array(n + 1), im = new Float32Array(n + 1);
  for (let k = 1; k <= n; k++) im[k] = 1 / k ** 1.15;
  const wave = ctx.createPeriodicWave(re, im);
  // Hall reverb: 3 s of decaying stereo noise, darker as it fades.
  const len = Math.round(ctx.sampleRate * 3);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      const a = 0.25 + 0.7 * Math.min(1, t / 1.5); // more smoothing later on
      lp += (1 - a) * ((Math.random() * 2 - 1) - lp);
      d[i] = lp * Math.exp(-t / 0.75) * Math.min(1, t / 0.02);
    }
  }
  r = { wave, ir };
  caches.set(ctx, r);
  return r;
}

/**
 * Schedule a song's choir from t0 (audio clock, start of the count-in) into
 * `dest`. Returns { stop(at, fade) } to fade the choir out.
 */
export function scheduleChoir(ctx, dest, { song, bars, spb, t0, level = 0.22, seed = 1 }) {
  const { wave, ir } = resources(ctx);
  let s = seed;
  const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const events = arrange(song, bars);
  const end = t0 + (events.at(-1).beat + 4) * spb;

  const master = ctx.createGain();
  // Exponential fade-in: a steady rise in dB that the detector's noise floor
  // keeps up with, so the entry isn't heard as a hit.
  master.gain.setValueAtTime(0.0001, t0);
  master.gain.exponentialRampToValueAtTime(level, t0 + 3 * spb);
  master.gain.setTargetAtTime(0.0001, end - 2 * spb, spb * 0.8);
  const dry = ctx.createGain(), wet = ctx.createGain(), verb = ctx.createConvolver();
  dry.gain.value = 0.75;
  wet.gain.value = 0.45;
  verb.buffer = ir;
  master.connect(dry).connect(dest);
  master.connect(verb).connect(wet).connect(dest);

  // Phrase shape: each four-bar phrase swells gently towards its last bar.
  const phraseBeats = 16;
  for (let b = 4; b < events.at(-1).beat; b += phraseBeats) {
    const t = t0 + b * spb;
    master.gain.setTargetAtTime(level * 0.8, t, spb);
    master.gain.setTargetAtTime(level * 1.1, t + 8 * spb, spb * 3);
  }

  const nodes = [];
  PARTS.forEach((part, p) => {
    const sum = ctx.createGain();
    sum.gain.value = PART_GAIN[part.id] / SINGERS;
    const out = ctx.createGain();
    out.gain.value = 1;
    out.connect(master);
    // Three formant band-passes, plus a low-passed body for the fundamental.
    const formants = [0, 1, 2].map((i) => {
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.Q.value = [5, 8, 12][i];
      const g = ctx.createGain();
      sum.connect(f).connect(g).connect(out);
      return { f, g };
    });
    const body = ctx.createBiquadFilter();
    body.type = "lowpass";
    body.frequency.value = 400;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.35;
    sum.connect(body).connect(bodyGain).connect(out);

    const setVowel = (v, t, first) => {
      const scale = FORMANT_SCALE[part.id];
      formants.forEach(({ f, g }, i) => {
        const fv = VOWELS[v].f[i] * scale, gv = VOWELS[v].g[i] * 3;
        if (first) { f.frequency.setValueAtTime(fv, t); g.gain.setValueAtTime(gv, t); }
        else { f.frequency.setTargetAtTime(fv, t, 0.12); g.gain.setTargetAtTime(gv, t, 0.12); }
      });
    };

    for (let k = 0; k < SINGERS; k++) {
      const o = ctx.createOscillator();
      o.setPeriodicWave(wave);
      o.detune.value = (rand() * 2 - 1) * 9; // ensemble spread, in cents
      const vib = ctx.createOscillator(), depth = ctx.createGain();
      vib.frequency.value = 4.8 + rand() * 1.2;
      depth.gain.setValueAtTime(0, t0);
      depth.gain.linearRampToValueAtTime(10 + rand() * 8, t0 + 2); // vibrato blooms in
      vib.connect(depth).connect(o.detune);
      o.connect(sum);
      // Pitch: glide legato into each chord. Singers in a part don't move
      // in perfect sync, which smooths the change further.
      events.forEach((e, i) => {
        const hz = midiToHz(e.notes[p]);
        const t = t0 + e.beat * spb;
        if (i === 0) o.frequency.setValueAtTime(hz, t);
        else o.frequency.setTargetAtTime(hz, t - 0.06 + rand() * 0.05, 0.045 + rand() * 0.03);
      });
      o.start(t0);
      vib.start(t0);
      o.stop(end + 0.5);
      vib.stop(end + 0.5);
      nodes.push(o, vib);
    }
    events.forEach((e, i) => setVowel(e.vowel, t0 + e.beat * spb - (i ? 0.1 : 0), i === 0));
  });

  return {
    events,
    stop(at = ctx.currentTime, fade = 0.4) {
      if (master.gain.cancelAndHoldAtTime) master.gain.cancelAndHoldAtTime(at);
      else master.gain.cancelScheduledValues(at);
      master.gain.setTargetAtTime(0.0001, at, fade / 3);
      for (const n of nodes) { try { n.stop(at + fade * 2); } catch {} }
    },
  };
}
