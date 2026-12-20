import { OnsetDetector, HitClassifier, SOUNDS } from "./detect.js";
import { LEVELS, makeChart, Judge, calibrationOffset } from "./game.js";

const $ = (s) => document.querySelector(s);
const KEY = "bellyroll.drum.";
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(KEY + k)) ?? d; } catch { return d; } };
const save = (k, v) => localStorage.setItem(KEY + k, JSON.stringify(v));

const MODES = {
  headphones: { name: "Headphones", calib: "audio" },
  speaker: { name: "Phone speaker", calib: "audio" },
  silent: { name: "No music", calib: "visual" },
};
const RECORD_COUNT = 6;

const set = {
  mode: load("mode", "headphones"),
  aec: load("aec", false),
  sens: load("sens", 12),
  offsets: load("offsets", {}), // ms per mode
  chosen: load("chosen", ["thump", "clap"]),
  click: load("click", true),
  guide: load("guide", false),
};
const persist = () => Object.entries(set).forEach(([k, v]) => save(k, v));

const state = { ctx: null, det: null, mode: "idle", clf: new HitClassifier(load("examples", [])), rec: null, play: null, cal: null };

const offsetSec = () => (set.offsets[set.mode] ?? (set.mode === "silent" ? 60 : 120)) / 1000;
const outLatency = () => (state.ctx.outputLatency || state.ctx.baseLatency || 0);
const ordered = (ids) => SOUNDS.map((s) => s.id).filter((id) => ids.includes(id));
const sound = (id) => SOUNDS.find((s) => s.id === id);
const fmtMs = (s) => `${Math.round(s * 1000)} ms`;

// ---------------- audio in ----------------

async function openMic() {
  if (!state.ctx) {
    state.ctx = new AudioContext({ latencyHint: "interactive" });
    await state.ctx.audioWorklet.addModule(new URL("./capture-worklet.js", import.meta.url));
    state.node = new AudioWorkletNode(state.ctx, "capture", { numberOfOutputs: 1, outputChannelCount: [1] });
    const mute = state.ctx.createGain();
    mute.gain.value = 0;
    state.node.connect(mute).connect(state.ctx.destination);
    state.det = new OnsetDetector({ sampleRate: state.ctx.sampleRate, sensitivityDb: set.sens, onHit });
    state.node.port.onmessage = (e) => state.det.push(e.data.samples, e.data.frame);
  }
  await state.ctx.resume();
  state.stream?.getTracks().forEach((t) => t.stop());
  state.src?.disconnect();
  // Browser voice processing squashes percussive attacks and adds delay, so
  // it is off unless the player turns echo cancellation on in speaker mode.
  const aec = set.mode === "speaker" && set.aec;
  state.stream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: aec, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
  state.src = state.ctx.createMediaStreamSource(state.stream);
  state.src.connect(state.node);
  const s = state.stream.getAudioTracks()[0].getSettings();
  $("#micInfo").textContent = `${(state.ctx.sampleRate / 1000).toFixed(1)} kHz · echo cancel ${s.echoCancellation ? "on" : "off"} · output delay ~${fmtMs(outLatency())}`;
}

function onHit(h) {
  const among = state.mode === "play" ? state.play.labels : set.chosen;
  h.guess = state.clf.examples.length ? state.clf.classify(h.features, { among }) : null;
  if (state.mode === "record") recordHit(h);
  else if (state.mode === "calibrate") state.cal.hits.push(h.time);
  else if (state.mode === "play") playHit(h);
  logHit(h);
}

// ---------------- synth out ----------------

let noiseBuf;
function noise() {
  const ctx = state.ctx;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const n = ctx.createBufferSource();
  n.buffer = noiseBuf;
  return n;
}

function env(dest, t, peak, attack, decay) {
  const g = state.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(dest);
  return g;
}

function tone(dest, t, type, freq, peak, attack, decay, filter) {
  const o = state.ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  let node = o;
  if (filter) {
    const f = state.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = filter;
    o.connect(f);
    node = f;
  }
  node.connect(env(dest, t, peak, attack, decay));
  o.start(t);
  o.stop(t + attack + decay + 0.05);
}

function noiseHit(dest, t, type, freq, q, peak, decay) {
  const n = noise(), f = state.ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  n.connect(f).connect(env(dest, t, peak, 0.002, decay));
  n.start(t, Math.random() * 0.5);
  n.stop(t + decay + 0.05);
}

const click = (d, t, accent) => tone(d, t, "square", accent ? 1600 : 1100, accent ? 0.25 : 0.15, 0.001, 0.03);
const GUIDE = {
  thump: (d, t) => tone(d, t, "sine", 95, 0.5, 0.003, 0.15),
  slap: (d, t) => noiseHit(d, t, "bandpass", 700, 1.2, 0.5, 0.06),
  clap: (d, t) => noiseHit(d, t, "bandpass", 1500, 0.9, 0.5, 0.08),
  snap: (d, t) => noiseHit(d, t, "highpass", 3000, 0.7, 0.4, 0.025),
};

// A minor loop: i, VI, III, VII. [bass, chord]
const PROG = [[110, [220, 261.63, 329.63]], [87.31, [174.61, 220, 261.63]], [130.81, [261.63, 329.63, 392]], [98, [196, 246.94, 293.66]]];

function scheduleBacking(play) {
  const { ctx } = state, { chart } = play, spb = chart.spb, t0 = play.start;
  const out = ctx.createGain();
  out.connect(ctx.destination);
  play.out = out;
  const beats = Math.round(chart.length / spb);
  if (set.mode === "headphones") {
    // Full band: clicks, hats, plucked bass and chord stabs. Fine in headphones.
    for (let b = 0; b < beats; b++) {
      const t = t0 + b * spb;
      if (b < 4 || set.click) click(out, t, b % 4 === 0);
      if (b < 4 || b >= beats - 1) continue;
      const [bass, chord] = PROG[Math.floor((b - 4) / 4) % 4];
      tone(out, t, "triangle", bass, 0.35, 0.005, spb * 0.8, 900);
      tone(out, t + spb / 2, "triangle", bass * 2, 0.2, 0.005, spb * 0.4, 900);
      if ((b - 4) % 4 === 0) chord.forEach((f) => tone(out, t, "sawtooth", f, 0.05, 0.01, spb * 3.6, 1400));
      noiseHit(out, t + spb / 2, "highpass", 7000, 0.7, 0.06, 0.03);
    }
    if (set.guide) for (const n of chart.notes) GUIDE[play.labels[n.lane]](out, t0 + n.t);
  } else if (set.mode === "speaker") {
    // Nothing with an attack, so the mic has nothing to mistake for a hit:
    // held voices that glide between chords and swell gently on each beat.
    const end = t0 + chart.length;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(0.12, t0 + 4 * spb);
    amp.gain.setValueAtTime(0.12, end - 1);
    amp.gain.linearRampToValueAtTime(0, end);
    amp.connect(out);
    const lfo = ctx.createOscillator(), depth = ctx.createGain();
    lfo.frequency.value = 1 / spb;
    depth.gain.value = 0.04;
    lfo.connect(depth).connect(amp.gain);
    lfo.start(t0 - spb / 4); // sine peaks a quarter period in: on the beat
    lfo.stop(end);
    // Pure sines at unequal levels: harmonics of close chord tones would beat
    // against each other, and those fast dips and swells look like attacks.
    const voices = [0, 1, 2, 3].map((v) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      const g = ctx.createGain();
      g.gain.value = [1.2, 0.5, 0.3, 0.2][v];
      o.connect(g).connect(amp);
      o.start(t0);
      o.stop(end + 0.1);
      return o;
    });
    const bars = Math.ceil(chart.length / (4 * spb));
    for (let bar = 0; bar < bars; bar++) {
      const [bass, chord] = PROG[Math.max(0, bar - 1) % 4];
      const freqs = [bass, ...chord];
      voices.forEach((o, v) => (bar === 0 ? o.frequency.setValueAtTime(freqs[v], t0) : o.frequency.setTargetAtTime(freqs[v], t0 + bar * 4 * spb - 0.05, 0.03)));
    }
  }
}

// ---------------- sounds (training) ----------------

function renderSounds() {
  const box = $("#sounds");
  box.innerHTML = "";
  for (const s of SOUNDS) {
    const n = state.clf.count(s.id);
    const on = set.chosen.includes(s.id);
    const recording = state.mode === "record" && state.rec.label === s.id;
    const row = document.createElement("div");
    row.className = "sound";
    row.innerHTML = `
      <span class="swatch" style="background:${s.color}"></span>
      <label><input type="checkbox" ${on ? "checked" : ""}> <strong>${s.name}</strong> <span class="note">${s.hint}</span></label>
      <span class="dots">${Array.from({ length: RECORD_COUNT }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}${n > RECORD_COUNT ? `<span class="note">+${n - RECORD_COUNT}</span>` : ""}</span>
      <span></span>
      <span class="row">
        <button class="small ${recording ? "primary" : ""}" data-act="rec">${recording ? `Hit it now… ${state.rec.left} to go` : n ? "Record more" : "Record"}</button>
        ${n ? `<button class="small" data-act="clear">Clear</button>` : ""}
      </span>`;
    row.querySelector("input").onchange = (e) => {
      const next = e.target.checked ? ordered([...set.chosen, s.id]) : set.chosen.filter((id) => id !== s.id);
      if (next.length > 4) return;
      set.chosen = next;
      persist();
      renderSounds();
      renderLevels();
    };
    row.querySelector('[data-act="rec"]').onclick = () => {
      if (recording) { state.mode = "idle"; renderSounds(); return; }
      if (!on) { set.chosen = ordered([...set.chosen, s.id]).slice(-4); persist(); }
      state.mode = "record";
      state.rec = { label: s.id, left: RECORD_COUNT };
      renderSounds();
    };
    const clear = row.querySelector('[data-act="clear"]');
    if (clear) clear.onclick = () => { state.clf.clear(s.id); save("examples", state.clf); renderSounds(); renderLevels(); };
    box.append(row);
  }
  renderCrossValidation();
}

function recordHit(h) {
  state.clf.add(state.rec.label, h.features);
  save("examples", state.clf);
  if (--state.rec.left <= 0) state.mode = "idle";
  renderSounds();
  renderLevels();
}

function renderCrossValidation() {
  const ready = set.chosen.filter((id) => state.clf.count(id) >= 3);
  const el = $("#cv");
  if (ready.length < 2) { el.textContent = "Record at least two sounds to see how well they're told apart."; return; }
  const cv = state.clf.crossValidate(ready);
  const pct = Math.round(cv.accuracy * 100);
  const mix = [];
  for (const [a, row] of Object.entries(cv.confusion)) for (const [b, k] of Object.entries(row)) if (a !== b) mix.push(`${sound(a).name} heard as ${sound(b).name} ${k}×`);
  el.innerHTML = `<strong class="${pct >= 85 ? "" : "warn"}">Told apart ${pct}% of the time</strong> in a self-test of your ${cv.n} recorded hits.` +
    (mix.length ? ` ${mix.join(", ")}.` : "") +
    (pct < 85 ? " Try making those sounds more different, such as a deeper thump or a sharper clap, or record a few more of each." : "");
}

// ---------------- calibration ----------------

function renderOffset() {
  const ms = Math.round(offsetSec() * 1000);
  $("#offset").value = ms;
  $("#offVal").textContent = `${ms} ms ${set.offsets[set.mode] == null ? "(default; calibrate to measure yours)" : ""}`;
  const visual = MODES[set.mode].calib === "visual";
  $("#calibHow").textContent = visual
    ? "The button flashes 16 times. Clap each time it flashes. This measures the delay through the mic and screen."
    : "You'll hear 16 clicks. Clap along with them. This measures the delay through your headphones or speaker and the mic.";
  $("#speakerCheck").hidden = set.mode !== "speaker";
}

function calibrate() {
  if (state.mode === "play") return;
  const ctx = state.ctx, spb = 0.6, t0 = ctx.currentTime + 0.5;
  const clicks = Array.from({ length: 16 }, (_, i) => t0 + i * spb);
  const visual = MODES[set.mode].calib === "visual";
  const out = ctx.createGain();
  out.connect(ctx.destination);
  if (!visual) clicks.forEach((t, i) => click(out, t, i % 4 === 0));
  state.mode = "calibrate";
  state.cal = { hits: [] };
  const btn = $("#calib");
  btn.disabled = true;
  const tick = () => {
    const now = ctx.currentTime;
    if (visual) {
      // Flash when the frame is on screen: assume one frame of display delay.
      const lit = clicks.some((t) => now - t >= -0.016 && now - t < 0.1);
      btn.style.background = lit ? "var(--accent)" : "";
    }
    btn.textContent = `${visual ? "Clap with the flashes" : "Clap with the clicks"}… ${Math.max(0, clicks.filter((t) => t > now).length)}`;
    if (now < clicks.at(-1) + 0.4) return requestAnimationFrame(tick);
    state.mode = "idle";
    btn.disabled = false;
    btn.style.background = "";
    btn.textContent = "Calibrate again";
    out.disconnect();
    const off = calibrationOffset(clicks.slice(3), state.cal.hits, spb);
    if (off == null) { $("#calibOut").textContent = "Didn't hear enough claps. Try again, or turn up the sensitivity."; return; }
    set.offsets[set.mode] = Math.round(off * 1000);
    persist();
    $("#calibOut").textContent = `Measured ${fmtMs(off)} from ${state.cal.hits.length} claps.`;
    renderOffset();
  };
  tick();
}

// Speaker mode: play blips, then the backing alone, with the player silent.
// The blips give the speaker-to-mic delay with no human in the loop; any hit
// during the backing is bleed, and the sensitivity goes up until there is none.
function speakerCheck() {
  if (state.mode !== "idle") return;
  const ctx = state.ctx, t0 = ctx.currentTime + 0.4;
  const blips = Array.from({ length: 6 }, (_, i) => t0 + i * 0.5);
  const fake = { chart: { spb: 0.6, length: 7, notes: [] }, start: t0 + 3.2, labels: [] };
  const out = ctx.createGain();
  out.connect(ctx.destination);
  blips.forEach((t) => click(out, t, true));
  scheduleBacking(fake);
  state.mode = "calibrate";
  state.cal = { hits: [] };
  const btn = $("#speakerCheck");
  btn.disabled = true;
  btn.textContent = "Stay quiet…";
  setTimeout(() => {
    state.mode = "idle";
    out.disconnect();
    fake.out.disconnect();
    btn.disabled = false;
    btn.textContent = "Speaker check";
    const lag = state.cal.hits.filter((h) => h < fake.start).map((h) => h - blips.reduce((a, b) => (Math.abs(h - b) < Math.abs(h - a) ? b : a))).filter((d) => d > 0 && d < 0.4).sort((a, b) => a - b);
    const bleed = state.cal.hits.filter((h) => h > fake.start + 4 * 0.6).length; // after the swell-in
    const msg = [];
    if (lag.length >= 3) {
      const d = lag[lag.length >> 1];
      msg.push(`Speaker to mic: ${fmtMs(d)}.`);
      if (set.offsets.speaker == null) { set.offsets.speaker = Math.round(d * 1000); msg.push("Used as your offset."); }
    } else msg.push("Couldn't hear the test blips: turn the volume up.");
    if (bleed) {
      set.sens = Math.min(24, set.sens + 3);
      state.det.sensitivityDb = set.sens;
      msg.push(`The music set off ${bleed} false hit${bleed > 1 ? "s" : ""}, so sensitivity is now ${set.sens} dB. Run the check again, or turn the volume down.`);
    } else msg.push("No false hits from the music. 👍");
    persist();
    $("#sens").value = set.sens;
    $("#sensVal").textContent = `${set.sens} dB`;
    $("#calibOut").textContent = msg.join(" ");
    renderOffset();
  }, (fake.start - ctx.currentTime + fake.chart.length + 0.3) * 1000);
}

// ---------------- play ----------------

function renderLevels() {
  const box = $("#levels");
  box.innerHTML = "";
  const trained = set.chosen.filter((id) => state.clf.count(id) >= 3);
  for (const level of LEVELS) {
    const lanes = Math.min(level.lanes, trained.length);
    const b = document.createElement("button");
    b.className = "level";
    b.disabled = lanes < 2;
    b.innerHTML = `<strong>${level.name} <span class="pill">${level.bpm} BPM</span> <span class="pill">${level.lanes} sounds</span></strong><span>${level.blurb}${trained.length && lanes < level.lanes ? ` Plays with your ${lanes}.` : ""}</span>`;
    b.onclick = () => startLevel(level);
    box.append(b);
  }
  if (trained.length < 2) box.insertAdjacentHTML("afterbegin", `<p class="note">Record at least 3 hits each of two sounds to unlock the songs.</p>`);
}

function startLevel(level) {
  if (state.mode !== "idle") return;
  const labels = ordered(set.chosen.filter((id) => state.clf.count(id) >= 3));
  const chart = makeChart(level, labels.length);
  const play = { chart, labels: labels.slice(0, chart.lanes), judge: new Judge(chart), start: state.ctx.currentTime + 0.6, flash: [], pops: [] };
  state.play = play;
  scheduleBacking(play);
  state.mode = "play";
  $("#playCard").hidden = false;
  $("#result").innerHTML = "";
  $("#playCard").scrollIntoView({ behavior: "smooth", block: "start" });
  requestAnimationFrame(draw);
}

function playHit(h) {
  const p = state.play, lane = p.labels.indexOf(h.guess?.label);
  if (lane < 0) return;
  const r = p.judge.hit(h.time - offsetSec() - p.start, lane);
  p.flash[lane] = performance.now();
  if (r.result !== "stray") p.pops.push({ lane: r.note.lane, text: r.result, at: performance.now() });
}

function stopPlay(finished) {
  const p = state.play;
  if (!p) return;
  p.out?.disconnect();
  state.mode = "idle";
  if (!finished) { $("#playCard").hidden = true; return; }
  const s = p.judge.summary();
  const late = s.medianOffsetMs;
  $("#result").innerHTML = `
    <p class="big">${s.score.toLocaleString()} points</p>
    <p>${Math.round(s.accuracy * 100)}% of notes hit · right sound ${Math.round(s.soundAccuracy * 100)}% of the time · best combo ${s.maxCombo}</p>
    <p class="note">Perfect ${s.counts.perfect} · good ${s.counts.good} · ok ${s.counts.ok} · wrong sound ${s.counts.wrong} · missed ${s.counts.miss} · extra hits ${s.counts.stray}</p>
    ${Math.abs(late) > 20 ? `<p class="note">On average you hit ${Math.abs(late)} ms ${late > 0 ? "late" : "early"}. <button class="small" id="nudge">Shift offset by ${late} ms</button></p>` : ""}`;
  $("#nudge")?.addEventListener("click", (e) => {
    set.offsets[set.mode] = Math.round(offsetSec() * 1000) + late;
    persist();
    renderOffset();
    e.target.replaceWith("Done.");
  });
}

function draw() {
  const p = state.play;
  if (state.mode !== "play" || !p) return;
  requestAnimationFrame(draw);
  const cv = $("#cv2"), g = cv.getContext("2d"), dpr = devicePixelRatio || 1;
  const W = cv.clientWidth, H = cv.clientHeight;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const { chart, judge, labels } = p, L = labels.length, lw = W / L, hitY = H * 0.84, speed = H * 0.55;
  const audioNow = state.ctx.currentTime - p.start;
  const now = audioNow - (set.mode === "silent" ? 0 : outLatency());
  for (const n of judge.sweep(audioNow - offsetSec() - 0.06)) p.pops.push({ lane: n.lane, text: "miss", at: performance.now() });

  g.fillStyle = "#0d0b09";
  g.fillRect(0, 0, W, H);
  labels.forEach((id, i) => {
    g.fillStyle = i % 2 ? "#15120f" : "#110f0c";
    g.fillRect(i * lw, 0, lw, H);
    const f = performance.now() - (p.flash[i] ?? -1e9);
    if (f < 180) {
      g.fillStyle = sound(id).color + Math.round(60 * (1 - f / 180)).toString(16).padStart(2, "0");
      g.fillRect(i * lw, 0, lw, H);
    }
  });
  // Beat lines, brighter on the bar.
  for (let b = Math.floor(now / chart.spb); ; b++) {
    const y = hitY - (b * chart.spb - now) * speed;
    if (y < 0) break;
    if (y > H) continue;
    g.fillStyle = b % 4 === 0 ? "#3a342b" : "#221e19";
    g.fillRect(0, y, W, 1);
  }
  g.fillStyle = "#f1eadc";
  g.fillRect(0, hitY - 1.5, W, 3);

  for (const n of judge.notes) {
    const y = hitY - (n.t - now) * speed;
    if (y < -20 || y > H + 20) continue;
    const hit = ["perfect", "good", "ok"].includes(n.result);
    if (hit && now - n.t > 0.12) continue;
    const x = n.lane * lw + lw * 0.15, w = lw * 0.7;
    g.globalAlpha = n.result === "miss" ? 0.3 : 1;
    g.fillStyle = n.result === "miss" ? "#555" : sound(labels[n.lane]).color;
    g.beginPath();
    g.roundRect(x, y - 9, w, 18, 9);
    g.fill();
    if (n.result === "wrong") { g.strokeStyle = "#e05a5a"; g.lineWidth = 3; g.stroke(); }
    g.globalAlpha = 1;
  }

  g.font = "600 13px system-ui, sans-serif";
  g.textAlign = "center";
  labels.forEach((id, i) => { g.fillStyle = sound(id).color; g.fillText(sound(id).name, i * lw + lw / 2, H - 14); });

  if (now < 4 * chart.spb) {
    g.font = "800 64px system-ui, sans-serif";
    g.fillStyle = "#f1eadc";
    g.fillText(now < 0 ? "Ready" : String(4 - Math.floor(now / chart.spb)), W / 2, H * 0.42);
  }
  const COL = { perfect: "#5fbf93", good: "#9fd27a", ok: "#d6b13a", wrong: "#e05a5a", miss: "#888" };
  p.pops = p.pops.filter((q) => performance.now() - q.at < 600);
  g.font = "700 16px system-ui, sans-serif";
  for (const q of p.pops) {
    const a = (performance.now() - q.at) / 600;
    g.globalAlpha = 1 - a;
    g.fillStyle = COL[q.text];
    g.fillText(q.text === "wrong" ? "wrong sound" : q.text, q.lane * lw + lw / 2, hitY - 26 - a * 30);
  }
  g.globalAlpha = 1;
  $("#score").textContent = judge.score.toLocaleString();
  $("#combo").textContent = judge.combo >= 4 ? `${judge.combo} combo · ×${judge.multiplier}` : "";
  if (audioNow > chart.length + 0.3) stopPlay(true);
}

// ---------------- lab and meter ----------------

function logHit(h) {
  const tr = document.createElement("tr");
  const g = h.guess;
  const use = { record: "training", calibrate: "calibration", play: "game", idle: "" }[state.mode];
  tr.innerHTML = `<td>${h.time.toFixed(2)}</td><td>${g ? `<span style="color:${sound(g.label).color}">${sound(g.label).name}</span>${g.distance > 4 ? " ?" : ""}` : "—"}</td><td>${g ? Math.round(g.confidence * 100) + "%" : ""}</td><td>${Math.round(h.level)} dB</td><td class="muted">${use}</td>`;
  const log = $("#log");
  log.prepend(tr);
  while (log.children.length > 12) log.lastChild.remove();
}

function meter() {
  requestAnimationFrame(meter);
  if (!state.det) return;
  const pct = (db) => Math.max(0, Math.min(100, ((db + 80) / 80) * 100));
  $("#meter b").style.width = pct(state.det.levelDb) + "%";
  $("#meter s").style.left = pct(state.det.floorDb + set.sens) + "%";
}

// ---------------- wiring ----------------

function renderMode() {
  document.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("primary", b.dataset.mode === set.mode));
  $("#aecRow").hidden = set.mode !== "speaker";
  $("#aec").checked = set.aec;
  $("#hpOnly").hidden = set.mode !== "headphones";
  $("#modeNote").textContent = {
    headphones: "Full backing track with a click. Wired headphones are best; Bluetooth adds delay, which calibration corrects.",
    speaker: "The backing is held chords that swell on the beat, with no drums or clicks, so the mic can't mistake it for your hits. Run the speaker check once, and keep the volume moderate.",
    silent: "No sound from the phone: notes and a visual count-in only. Good for quiet rooms and the most reliable detection.",
  }[set.mode];
  renderOffset();
}

async function begin(mode) {
  set.mode = mode;
  persist();
  try {
    await openMic();
  } catch (e) {
    $("#micError").hidden = false;
    $("#micError").textContent = `Couldn't open the microphone: ${e.message}. This page needs mic permission and must be opened over https or localhost.`;
    return;
  }
  $("#setup").hidden = true;
  $("#app").hidden = false;
  renderMode();
  renderSounds();
  renderLevels();
  meter();
}

document.querySelectorAll("#setup [data-mode]").forEach((b) => (b.onclick = () => begin(b.dataset.mode)));
document.querySelectorAll("#app [data-mode]").forEach((b) => (b.onclick = async () => {
  if (state.mode !== "idle") return;
  const aecChanged = (set.mode === "speaker" && set.aec) !== (b.dataset.mode === "speaker" && set.aec);
  set.mode = b.dataset.mode;
  persist();
  if (aecChanged) await openMic();
  renderMode();
}));
$("#aec").onchange = async (e) => { set.aec = e.target.checked; persist(); await openMic(); };
$("#sens").value = set.sens;
$("#sensVal").textContent = `${set.sens} dB`;
$("#sens").oninput = (e) => {
  set.sens = +e.target.value;
  if (state.det) state.det.sensitivityDb = set.sens;
  $("#sensVal").textContent = `${set.sens} dB`;
  persist();
};
$("#offset").oninput = (e) => { set.offsets[set.mode] = +e.target.value; persist(); renderOffset(); };
$("#calib").onclick = calibrate;
$("#speakerCheck").onclick = speakerCheck;
$("#click").checked = set.click;
$("#click").onchange = (e) => { set.click = e.target.checked; persist(); };
$("#guide").checked = set.guide;
$("#guide").onchange = (e) => { set.guide = e.target.checked; persist(); };
$("#stop").onclick = () => stopPlay(false);

// For automated checks: render backing offline and inspect state.
window.__bellyroll = { state, set, scheduleBacking };
