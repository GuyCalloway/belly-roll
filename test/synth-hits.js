// Synthetic body-percussion hits for tests. Crude stand-ins for real
// recordings: they check the pipeline works, not that real hits separate.

export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// RBJ biquad band-pass / low-pass / high-pass.
function biquad(type, f0, q, sr) {
  const w = (2 * Math.PI * f0) / sr, a = Math.sin(w) / (2 * q), c = Math.cos(w);
  let b0, b1, b2;
  if (type === "lp") [b0, b1, b2] = [(1 - c) / 2, 1 - c, (1 - c) / 2];
  else if (type === "hp") [b0, b1, b2] = [(1 + c) / 2, -(1 + c), (1 + c) / 2];
  else [b0, b1, b2] = [a, 0, -a];
  const a0 = 1 + a, a1 = -2 * c, a2 = 1 - a;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    return y;
  };
}

/** One hit of `kind` (thump, slap, clap, snap) as a Float32Array. */
export function hit(kind, sr, r) {
  const j = (x, amt = 0.2) => x * (1 + (r() * 2 - 1) * amt);
  const n = Math.round(sr * 0.15);
  const out = new Float32Array(n);
  const noise = () => r() * 2 - 1;
  if (kind === "thump") {
    const f = j(110), decay = j(0.05), lp = biquad("lp", j(700), 0.7, sr);
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      ph += (2 * Math.PI * f * (1 + 0.6 * Math.exp(-t / 0.01))) / sr;
      out[i] = (Math.sin(ph) + 0.4 * lp(noise())) * Math.exp(-t / decay) * Math.min(1, t / 0.002);
    }
  } else if (kind === "slap") {
    const bp = biquad("bp", j(700), 1.2, sr), decay = j(0.03);
    for (let i = 0; i < n; i++) out[i] = 3 * bp(noise()) * Math.exp(-i / sr / decay);
  } else if (kind === "clap") {
    const bp = biquad("bp", j(1600), 0.9, sr), bursts = [0, j(0.008), j(0.016)];
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      let env = 0;
      for (const b of bursts) if (t >= b) env = Math.max(env, Math.exp(-(t - b) / (b === bursts[2] ? 0.03 : 0.004)));
      out[i] = 2.5 * bp(noise()) * env;
    }
  } else if (kind === "snap") {
    const hp = biquad("hp", j(2500), 0.7, sr), bp = biquad("bp", j(3200), 6, sr), decay = j(0.008);
    for (let i = 0; i < n; i++) {
      const x = noise();
      out[i] = (hp(x) + 2 * bp(x)) * Math.exp(-i / sr / decay);
    }
  }
  const gain = 0.3 * 10 ** ((r() * 2 - 1) * 0.5); // +/- 10 dB
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  for (let i = 0; i < n; i++) out[i] *= gain / peak;
  return out;
}

/** A track with hits mixed in at given times, over low background noise. */
export function track(events, seconds, sr, r, noiseDb = -60) {
  const out = new Float32Array(Math.round(seconds * sr));
  const nAmp = 10 ** (noiseDb / 20) * Math.sqrt(3);
  for (let i = 0; i < out.length; i++) out[i] = (r() * 2 - 1) * nAmp;
  for (const { time, kind } of events) {
    const h = hit(kind, sr, r);
    const at = Math.round(time * sr);
    for (let i = 0; i < h.length && at + i < out.length; i++) out[at + i] += h[i];
  }
  return out;
}
