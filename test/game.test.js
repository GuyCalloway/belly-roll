import { test } from "node:test";
import assert from "node:assert/strict";
import { OnsetDetector, HitClassifier, extractFeatures, fft, WIN, PRE } from "../js/detect.js";
import { rng, hit, track } from "./synth-hits.js";

const SR = 48000;
const KINDS = ["thump", "slap", "clap", "snap"];

function detectAll(signal, opts = {}, block = 128) {
  const hits = [];
  const d = new OnsetDetector({ sampleRate: SR, onHit: (h) => hits.push(h), ...opts });
  for (let i = 0; i < signal.length; i += block) d.push(signal.subarray(i, i + block), i);
  return hits;
}

test("fft finds a pure tone in the right bin", () => {
  const n = 64, re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0; i < n; i++) re[i] = Math.cos((2 * Math.PI * 5 * i) / n);
  fft(re, im);
  const mag = [...re].map((x, i) => Math.hypot(x, im[i]));
  assert.ok(Math.abs(mag[5] - n / 2) < 1e-9);
  assert.ok(mag[4] < 1e-9 && mag[6] < 1e-9);
});

test("features ignore loudness", () => {
  const h = hit("clap", SR, rng(3));
  const win = new Float32Array(WIN);
  win.set(h.subarray(0, WIN - PRE), PRE);
  const quiet = win.map((x) => x * 0.05);
  const a = extractFeatures(win, SR), b = extractFeatures(quiet, SR);
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6, `feature ${i}`));
});

test("onset detector finds every hit within 1.5 ms and no extras", () => {
  const r = rng(7);
  const events = [];
  // 8th notes at 120 BPM with a few 16ths: 125 ms minimum spacing.
  for (let t = 0.3, i = 0; t < 9.5; t += i % 5 === 4 ? 0.125 : 0.25, i++) events.push({ time: t, kind: KINDS[i % 4] });
  const hits = detectAll(track(events, 10, SR, r), {});
  assert.equal(hits.length, events.length);
  const errs = hits.map((h, i) => Math.abs(h.time - events[i].time) * 1000);
  assert.ok(Math.max(...errs) < 1.5, `max timing error ${Math.max(...errs).toFixed(2)} ms`);
});

test("onset detector ignores steady noise and soft sounds", () => {
  const r = rng(11);
  assert.equal(detectAll(track([], 3, SR, r, -40)).length, 0);
  const soft = track([{ time: 1, kind: "clap" }], 2, SR, r, -60).map((x) => x * 0.002);
  assert.equal(detectAll(soft).length, 0);
});

test("classifier learns four synthetic sounds from six examples each", () => {
  const r = rng(21);
  const clf = new HitClassifier();
  const featuresOf = (kind, n) => {
    const ev = Array.from({ length: n }, (_, i) => ({ time: 0.2 + i * 0.3, kind }));
    return detectAll(track(ev, 0.4 + n * 0.3, SR, r)).map((h) => h.features);
  };
  for (const k of KINDS) for (const f of featuresOf(k, 6)) clf.add(k, f);
  assert.equal(clf.examples.length, 24);
  assert.ok(clf.crossValidate().accuracy >= 0.9);

  let right = 0, total = 0;
  for (const k of KINDS) for (const f of featuresOf(k, 25)) { total++; if (clf.classify(f).label === k) right++; }
  assert.ok(right / total >= 0.9, `held-out accuracy ${(right / total).toFixed(2)}`);

  // Restricting to two labels only votes among them.
  assert.ok(["thump", "clap"].includes(clf.classify(featuresOf("slap", 1)[0], { among: ["thump", "clap"] }).label));
  assert.deepEqual(new HitClassifier(JSON.parse(JSON.stringify(clf))).examples.length, 24);
});

import { LEVELS, makeChart, Judge, WINDOWS, calibrationOffset } from "../js/game.js";

test("charts respect lanes, count-in and detector lockout", () => {
  for (const level of LEVELS) {
    for (const lanes of [2, 3, 4]) {
      const c = makeChart(level, lanes);
      assert.equal(c.lanes, Math.min(level.lanes, lanes));
      assert.ok(c.notes.every((n) => n.lane >= 0 && n.lane < c.lanes));
      assert.ok(c.notes[0].t >= 4 * c.spb - 1e-9, "count-in");
      assert.ok(c.notes.at(-1).t < c.length);
      for (let i = 1; i < c.notes.length; i++) assert.ok(c.notes[i].t - c.notes[i - 1].t > 0.07, `${level.id} spacing`);
      if (c.lanes === level.lanes) assert.equal(new Set(c.notes.map((n) => n.lane)).size, c.lanes);
    }
    assert.deepEqual(makeChart(level, 4).notes, makeChart(level, 4).notes, "deterministic");
  }
});

test("judge scores timing, wrong sounds, strays and misses", () => {
  const chart = { notes: [{ t: 1, lane: 0 }, { t: 1.5, lane: 1 }, { t: 2, lane: 0 }, { t: 2.5, lane: 1 }] };
  const j = new Judge(chart);
  assert.equal(j.hit(1.02, 0).result, "perfect");
  assert.equal(j.hit(1.5 - 0.07, 1).result, "good");
  assert.equal(j.hit(2 + 0.03, 1).result, "wrong");
  assert.equal(j.combo, 0);
  assert.equal(j.hit(3.5, 0).result, "stray");
  assert.deepEqual(j.sweep(2.5 + WINDOWS.ok + 0.01).map((n) => n.t), [2.5]);
  assert.ok(j.done);
  const s = j.summary();
  assert.equal(s.accuracy, 0.5);
  assert.equal(s.counts.stray, 1);
  assert.equal(s.soundAccuracy, 2 / 3);
});

test("judge prefers the matching lane when notes are close together", () => {
  const j = new Judge({ notes: [{ t: 1, lane: 0 }, { t: 1.1, lane: 1 }] });
  assert.equal(j.hit(1.03, 1).result, "good");
  assert.equal(j.notes[1].result, "good");
});

test("calibration takes the median offset and needs four hits", () => {
  const clicks = [0, 0.6, 1.2, 1.8, 2.4, 3.0];
  assert.equal(calibrationOffset(clicks, [0.09, 0.7, 1.31, 1.88, 2.49, 2.75], 0.6).toFixed(2), "0.09");
  assert.equal(calibrationOffset(clicks, [0.1, 0.7], 0.6), null);
});

import { parseChord, voiceChord, arrange, SONGS, PARTS, midiToHz } from "../js/harmony.js";

test("chord symbols parse, with extensions and slash bass", () => {
  const c = parseChord("Bbmaj9/D");
  assert.equal(c.root, 10);
  assert.equal(c.bass, 2);
  assert.deepEqual([...c.tones].sort((a, b) => a - b), [0, 2, 5, 9, 10]);
  assert.deepEqual(parseChord("F#m7").tones, [6, 9, 1, 4]);
  assert.throws(() => parseChord("Hmaj7"));
  assert.equal(Math.round(midiToHz(69)), 440);
});

test("every song voices cleanly: in range, in order, chord tones, smooth", () => {
  for (const [id, song] of Object.entries(SONGS)) {
    const events = arrange(song, 16);
    assert.equal(events[0].vowel, "mm", "count-in hums");
    assert.equal(events.at(-1).beat, 4 + 16 * 4, `${id} ends after the last bar`);
    let prev = null;
    for (const e of events) {
      const chord = parseChord(e.symbol);
      assert.equal(e.notes[0] % 12, chord.bass, `${id} ${e.symbol} bass`);
      e.notes.forEach((n, i) => {
        assert.ok(n >= PARTS[i].lo && n <= PARTS[i].hi, `${id} ${e.symbol} ${PARTS[i].id} in range`);
        assert.ok(chord.tones.includes(n % 12), `${id} ${e.symbol} chord tone`);
        if (i > 0) assert.ok(n > e.notes[i - 1], `${id} ${e.symbol} parts in order`);
        if (i > 1) assert.ok(n - e.notes[i - 1] <= 12, `${id} ${e.symbol} spacing`);
      });
      const pcs = e.notes.slice(1).map((n) => n % 12);
      const kept = chord.colour.filter((c) => pcs.includes(c)).length;
      assert.ok(kept >= Math.min(chord.colour.length, 3), `${id} ${e.symbol} keeps its colour tones`);
      if (prev) for (let i = 1; i < 5; i++) assert.ok(Math.abs(e.notes[i] - prev[i]) <= 7, `${id} ${e.symbol} ${PARTS[i].id} moves smoothly`);
      prev = e.notes;
    }
  }
});

test("voicing is deterministic and follows the previous chord", () => {
  const a = voiceChord(parseChord("Cmaj7"));
  assert.deepEqual(a, voiceChord(parseChord("Cmaj7")));
  const b = voiceChord(parseChord("Am7"), a);
  const moved = b.slice(1).reduce((s, n, i) => s + Math.abs(n - a[i + 1]), 0);
  assert.ok(moved <= 6, `Cmaj7 -> Am7 upper voices move ${moved} semitones`);
});
