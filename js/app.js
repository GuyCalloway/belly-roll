import { geocode, findVenues, rankVenues, scoreVenue, manualVenue, VENUE_TYPES, DEFAULT_VENUE_TYPES } from "./venues.js";
import { suggestFormats, suggestNight, buildSetList, setListToText, typeLabel, FORMATS } from "./planner.js";
import { approachPlan, inPersonScript, messageDraft, posterBlurb, fmtTime, addMinutes } from "./pitch.js";
import { STYLES, GOALS, styleOf } from "./data/styles.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem("bellyroll:" + key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("bellyroll:" + key, JSON.stringify(value)); } catch { /* private mode: fine */ }
  },
};

const savedProfile = store.get("profile", {});
if (savedProfile.tradition && !savedProfile.style) savedProfile.style = savedProfile.tradition; // older saves
const state = {
  profile: { level: "intermediate", style: "irish", goal: "community", focus: "both", groupSize: 2, ...savedProfile },
  venueTypes: store.get("venueTypes", DEFAULT_VENUE_TYPES),
  custom: store.get("custom", []),
  venues: [],
  ranked: [],
  venue: null,
  formats: [],
  formatId: null,
  seed: 1,
  setList: [],
  override: {},
  contactName: "",
};

// ---- Navigation ---------------------------------------------------------
function go(step) {
  $$(".steps button").forEach((b) => b.classList.toggle("active", b.dataset.step === step));
  $$(".step").forEach((s) => s.classList.toggle("active", s.id === "step-" + step));
  if (step === "pubs") setTimeout(() => map?.invalidateSize(), 50);
  window.scrollTo({ top: 0, behavior: "smooth" });
}
$$(".steps button").forEach((b) => b.addEventListener("click", () => go(b.dataset.step)));
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-goto]");
  if (t) go(t.dataset.goto);
});

function toast(msg) {
  const el = $("#toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove("show"), 2200);
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied"); }
  catch { toast("Couldn't copy. Select the text and copy it manually."); }
}

// ---- Step 1: profile ---------------------------------------------------
const styleSelect = $("#style-select");
const groups = {};
for (const [id, s] of Object.entries(STYLES)) (groups[s.group] ||= []).push([id, s]);
styleSelect.innerHTML = Object.entries(groups).map(([g, list]) =>
  `<optgroup label="${esc(g)}">${list.map(([id, s]) => `<option value="${id}">${esc(s.label)}</option>`).join("")}</optgroup>`).join("");

$("#goal-options").innerHTML = Object.entries(GOALS).map(([id, g]) => `
  <label class="goal-card">
    <input type="radio" name="goal" value="${id}" />
    <span><strong>${esc(g.label)}</strong><small>${esc(g.blurb)}</small></span>
  </label>`).join("");

const profileForm = $("#profile-form");
for (const [k, v] of Object.entries(state.profile)) {
  const el = profileForm.elements[k];
  if (!el) continue;
  if (el instanceof RadioNodeList) [...el].forEach((r) => (r.checked = r.value === v));
  else el.value = v;
}
profileForm.addEventListener("submit", (e) => {
  e.preventDefault();
  state.profile = Object.fromEntries(new FormData(profileForm).entries());
  state.profile.groupSize = Number(state.profile.groupSize) || 0;
  state.profile.goal ||= "community";
  store.set("profile", state.profile);
  if (state.venues.length) renderVenues(rankVenues(state.venues, state.profile));
  if (state.venue) selectVenue(state.venue, { stay: true });
  go("pubs");
});

// ---- Step 2: venues ----------------------------------------------------
$("#venue-types").innerHTML = Object.entries(VENUE_TYPES).map(([id, t]) => `
  <label class="type-chip"><input type="checkbox" value="${id}" ${state.venueTypes.includes(id) ? "checked" : ""} /> ${t.icon} ${esc(t.label)}</label>`).join("");
$("#venue-types").addEventListener("change", () => {
  state.venueTypes = $$("#venue-types input:checked").map((i) => i.value);
  store.set("venueTypes", state.venueTypes);
});
$("#manual-type").innerHTML = Object.entries(VENUE_TYPES).map(([id, t]) => `<option value="${id}">${t.icon} ${esc(t.label)}</option>`).join("");

let map = null;
let markers = [];
function ensureMap(center) {
  if (!window.L) return null;
  if (!map) {
    map = L.map("map", { scrollWheelZoom: false }).setView(center, 14);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "© OpenStreetMap contributors",
    }).addTo(map);
  }
  return map;
}
ensureMap([53.35, -6.26]);

const status = (msg, isError = false) => {
  const el = $("#search-status");
  el.textContent = msg;
  el.classList.toggle("error", isError);
};

async function searchAround(origin, radiusKm) {
  if (!state.venueTypes.length) return status("Tick at least one kind of venue.", true);
  status("Looking for venues…");
  try {
    state.venues = await findVenues({ ...origin, radiusKm, types: state.venueTypes });
    const ranked = rankVenues(state.venues, state.profile);
    renderVenues(ranked, origin);
    status(ranked.length ? `${ranked.length} venues found, best bets first.` : "Nothing found. Try a bigger radius, more venue types, or add one by hand.");
  } catch (err) {
    status(err.message || "Search failed.", true);
  }
}

$("#search-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const place = e.target.elements.place.value.trim();
  const radius = Number(e.target.elements.radius.value);
  if (!place) return status("Type a town or neighbourhood, or use 📍 Near me.", true);
  status("Finding " + place + "…");
  try {
    await searchAround(await geocode(place), radius);
  } catch (err) {
    status(err.message, true);
  }
});

$("#locate").addEventListener("click", () => {
  if (!navigator.geolocation) return status("Your browser can't share location. Type a town instead.", true);
  status("Getting your location…");
  navigator.geolocation.getCurrentPosition(
    (pos) => searchAround({ lat: pos.coords.latitude, lon: pos.coords.longitude }, Number($("#search-form").elements.radius.value)),
    () => status("Location blocked. Type a town instead.", true),
    { timeout: 10000 }
  );
});

const scoreClass = (s) => (s >= 65 ? "" : s >= 45 ? "mid" : "low");

function renderVenues(ranked, origin) {
  state.ranked = ranked;
  $("#pub-list").innerHTML = ranked.slice(0, 50).map((v, i) => {
    const pos = v.reasons.filter((r) => r.good).slice(0, 3);
    const neg = v.reasons.filter((r) => !r.good).slice(0, 2);
    const t = VENUE_TYPES[v.type] || VENUE_TYPES.pub;
    const dist = v.distanceKm != null ? `${v.distanceKm.toFixed(1)} km away` : "Added by you";
    const addr = [v.tags["addr:street"], v.tags["addr:city"]].filter(Boolean).join(", ");
    return `<li class="pub" data-i="${i}">
      <div class="score ${scoreClass(v.score)}" title="Suitability">${v.score}</div>
      <h4>${esc(v.name)} <span class="type-tag">${t.icon} ${esc(t.short)}</span></h4>
      <div class="meta">${esc(dist)}${addr ? " · " + esc(addr) : ""}</div>
      <ul class="reasons">${[...pos, ...neg].map((r) => `<li class="${r.good ? "" : "bad"}">${esc(r.text)}</li>`).join("")}</ul>
      <span></span><button class="primary" data-pick="${i}">Plan a jam here</button>
    </li>`;
  }).join("");

  if (map) {
    markers.forEach((m) => m.remove());
    markers = ranked.filter((v) => v.lat != null).slice(0, 50).map((v) => {
      const m = L.circleMarker([v.lat, v.lon], {
        radius: 8, weight: 2,
        color: v.score >= 65 ? "#1f6b4f" : v.score >= 45 ? "#b4552d" : "#8a8170",
        fillOpacity: 0.7,
      }).addTo(map).bindPopup(`<b>${esc(v.name)}</b><br>${esc(VENUE_TYPES[v.type]?.short || "")} · ${v.score}/100`);
      m.on("click", () => focusVenue(ranked.indexOf(v)));
      return m;
    });
    if (origin) map.setView([origin.lat, origin.lon], 14);
    const pts = markers.map((m) => m.getLatLng());
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });
  }
}

function focusVenue(i) {
  $$(".pub").forEach((el) => el.classList.toggle("focused", Number(el.dataset.i) === i));
  $(`.pub[data-i="${i}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

$("#pub-list").addEventListener("click", (e) => {
  const pick = e.target.closest("[data-pick]");
  if (pick) return selectVenue(state.ranked[Number(pick.dataset.pick)]);
  const li = e.target.closest(".pub");
  if (li) {
    const v = state.ranked[Number(li.dataset.i)];
    focusVenue(Number(li.dataset.i));
    if (map && v.lat != null) map.setView([v.lat, v.lon], 16);
  }
});

$("#manual-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const venue = manualVenue({
    name: f.name.value.trim(),
    type: f.type.value,
    notes: {
      liveMusic: f.liveMusic.checked,
      genre: f.genre.checked ? styleOf(state.profile.style).genre.source.split("|")[0] : "",
      food: f.food.checked, sports: f.sports.checked, garden: f.garden.checked, accessible: f.accessible.checked,
    },
  });
  e.target.reset();
  selectVenue(venue);
});

// ---- Step 3: plan ------------------------------------------------------
function selectVenue(venue, { stay = false } = {}) {
  state.venue = { ...venue, ...scoreVenue(venue, state.profile) };
  state.formats = suggestFormats(state.venue.traits, state.profile);
  if (!state.formats.some((f) => f.id === state.formatId) || !stay) state.formatId = state.formats[0].id;
  state.override = {};
  state.seed = Math.floor(Math.random() * 1e6);
  regenerate();
  renderPlan();
  renderPitch();
  if (!stay) go("plan");
}

const currentFormat = () => state.formats.find((f) => f.id === state.formatId);

function currentNight() {
  const base = suggestNight(state.venue.traits, currentFormat(), state.profile.night || undefined);
  const o = state.override;
  return {
    ...base,
    day: o.day || base.day,
    start: o.start || base.start,
    duration: o.duration || currentFormat().duration,
  };
}

function regenerate() {
  state.setList = buildSetList({
    formatId: state.formatId, level: state.profile.level, goal: state.profile.goal,
    style: state.profile.style, seed: state.seed, custom: state.custom,
  });
}

function renderPlan() {
  const v = state.venue;
  $("#plan-empty").hidden = true;
  $("#plan-body").hidden = false;
  $$("[data-bind=pubName]").forEach((el) => (el.textContent = v.name));

  const t = VENUE_TYPES[v.type] || VENUE_TYPES.pub;
  $("#pub-summary").innerHTML =
    `<span class="chip">${t.icon} ${esc(t.short)}</span><span class="chip">Suitability ${v.score}/100</span>` +
    v.reasons.map((r) => `<span class="chip ${r.good ? "" : "bad"}">${esc(r.text)}</span>`).join("");

  $("#format-cards").innerHTML = state.formats.map((f, i) => `
    <button class="format-card ${f.id === state.formatId ? "selected" : ""}" data-format="${f.id}" aria-pressed="${f.id === state.formatId}">
      ${i === 0 ? '<span class="badge">Best fit</span>' : ""}
      <strong>${esc(f.name)}</strong>
      <small>${esc(f.tagline)}</small>
    </button>`).join("");

  const f = currentFormat();
  const night = currentNight();
  $("#format-detail").innerHTML = `
    <h3>${esc(f.name)}</h3>
    ${f.why.length ? `<ul class="why">${f.why.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
    <div class="when edit">
      <label>Night
        <select data-o="day">${DAYS.map((d) => `<option ${d === night.day ? "selected" : ""}>${d}</option>`).join("")}</select>
      </label>
      <label>Start <input type="time" data-o="start" value="${night.start}" /></label>
      <label>Length
        <select data-o="duration">${[60, 90, 120, 150, 180, 240].map((m) => `<option value="${m}" ${m === night.duration ? "selected" : ""}>${m / 60} hrs</option>`).join("")}</select>
      </label>
      <div>Finish around<b>${fmtTime(addMinutes(night.start, night.duration))}</b></div>
    </div>
    ${night.notes.map((n) => `<p class="note">• ${esc(n)}</p>`).join("")}
    <h3 style="margin-top:1rem">How it runs</h3>
    <ol>${f.howItRuns.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
    <p class="note"><b>Etiquette:</b> ${esc(f.etiquette)}</p>
    ${f.amplified ? '<p class="note"><b>Gear:</b> needs a small PA (and backline for a band jam). Agree with the venue who brings what.</p>' : ""}`;

  const trad = styleOf(state.profile.style).family === "trad";
  $("#add-type").innerHTML = (trad ? ["song", "jig", "reel", "polka", "hornpipe", "slip jig", "slide", "air", "waltz", "march"] : ["song"])
    .map((x) => `<option value="${x}">${x === "song" ? "Song" : typeLabel(x, 1)}</option>`).join("");
  $("#add-type").hidden = !trad;
  $("#lookup-hint").innerHTML = trad
    ? 'Click a tune to find settings and recordings on <a href="https://thesession.org" target="_blank" rel="noopener">thesession.org</a>. ✕ removes, ↑ moves up. Songs you add are saved for next time.'
    : "Click a song to search for chords. ✕ removes, ↑ moves up. Songs you add are saved for next time.";
  renderSetList();
}

function lookupLink(name, artist) {
  const style = styleOf(state.profile.style);
  if (style.lookup === "thesession") return `https://thesession.org/tunes/search?q=${encodeURIComponent(name.replace(/^The /, ""))}`;
  return `https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent([name, artist && artist !== "Open jam" && artist !== "Traditional" ? artist : ""].join(" ").trim())}`;
}

function renderSetList() {
  const controls = (i) => `<span class="row-ctl"><button class="icon" data-up="${i}" title="Move up" aria-label="Move up">↑</button><button class="icon" data-rm="${i}" title="Remove" aria-label="Remove">✕</button></span>`;
  $("#set-list").innerHTML = state.setList.map((item, i) => {
    if (item.kind === "song") {
      const s = item.song;
      const label = item.label || (item.closing ? "Closing song" : "Song");
      const meta = [s.artist && s.artist !== "Open jam" ? s.artist : "", s.key, s.feel, s.chorus ? "chorus" : "", s.stretch ? "stretch" : "", s.custom ? "yours" : ""].filter(Boolean).join(" · ");
      const title = s.key || s.artist ? `<a class="tune" href="${lookupLink(s.name, s.artist)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name);
      return `<li class="song"><span class="set-type">${esc(label)}</span>${title}${meta ? ` <span class="key">${esc(meta)}</span>` : ""}${controls(i)}</li>`;
    }
    const label = item.kind === "air" ? "Slow air" : typeLabel(item.type, item.tunes.length);
    const tunes = item.tunes.map((t) => `<a class="tune" href="${lookupLink(t.name)}" target="_blank" rel="noopener">${esc(t.name)}</a><span class="key">${esc(t.key)}${t.stretch ? " · stretch" : ""}${t.custom ? " · yours" : ""}</span>`).join(" → ");
    return `<li><span class="set-type">${esc(label)}</span>${tunes}${controls(i)}</li>`;
  }).join("");
}

$("#format-cards").addEventListener("click", (e) => {
  const b = e.target.closest("[data-format]");
  if (!b) return;
  state.formatId = b.dataset.format;
  state.override = {};
  regenerate();
  renderPlan();
  renderPitch();
});
$("#format-detail").addEventListener("change", (e) => {
  const k = e.target.dataset.o;
  if (!k) return;
  state.override[k] = k === "duration" ? Number(e.target.value) : e.target.value;
  renderPlan();
  renderPitch();
});
$("#set-list").addEventListener("click", (e) => {
  const rm = e.target.closest("[data-rm]");
  const up = e.target.closest("[data-up]");
  if (rm) state.setList.splice(Number(rm.dataset.rm), 1);
  else if (up) {
    const i = Number(up.dataset.up);
    if (i > 0) [state.setList[i - 1], state.setList[i]] = [state.setList[i], state.setList[i - 1]];
  } else return;
  renderSetList();
});
$("#add-own").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const type = f.type.hidden ? "song" : f.type.value;
  const entry = {
    kind: type === "song" ? "song" : "tune",
    name: f.name.value.trim(),
    key: f.key.value.trim(),
    style: state.profile.style,
    ...(type === "song" ? {} : { type }),
  };
  if (!entry.name) return;
  state.custom = [...state.custom.filter((c) => !(c.name === entry.name && c.style === entry.style)), entry];
  store.set("custom", state.custom);
  state.setList.push(entry.kind === "song"
    ? { kind: "song", song: { ...entry, custom: true }, label: "Yours" }
    : { kind: "tunes", type, tunes: [{ ...entry, custom: true }] });
  e.target.reset();
  renderSetList();
  toast("Added and saved to your repertoire");
});
$("#reshuffle").addEventListener("click", () => { state.seed++; regenerate(); renderSetList(); });
$("#copy-sets").addEventListener("click", () => copy(`${currentFormat().name} at ${state.venue.name}\n\n${setListToText(state.setList)}`));

// ---- Step 4: pitch -----------------------------------------------------
function renderPitch() {
  if (!state.venue) return;
  $("#pitch-empty").hidden = true;
  $("#pitch-body").hidden = false;
  const venue = state.venue;
  const tr = venue.traits;
  const format = { ...currentFormat() };
  const night = currentNight();
  format.duration = night.duration;
  const ctx = { venue, traits: tr, profile: state.profile, format, night, contactName: state.contactName };

  const contactBits = [
    tr.phone && `📞 <a href="tel:${esc(tr.phone)}">${esc(tr.phone)}</a>`,
    tr.email && `✉️ <a href="mailto:${esc(tr.email)}">${esc(tr.email)}</a>`,
    tr.website && `🌐 <a href="${esc(tr.website)}" target="_blank" rel="noopener">Website</a>`,
    tr.facebook && `<a href="${esc(tr.facebook)}" target="_blank" rel="noopener">Facebook</a>`,
    tr.openingHours && `🕒 ${esc(tr.openingHours)}`,
    venue.lat != null && `📍 <a href="https://www.openstreetmap.org/${esc(venue.id)}" target="_blank" rel="noopener">On the map</a>`,
  ].filter(Boolean);
  const info = VENUE_TYPES[venue.type] || VENUE_TYPES.pub;
  $("#contact-card").innerHTML = contactBits.length
    ? contactBits.map((b) => `<span>${b}</span>`).join("")
    : `No contact details listed. Ask for the ${esc(info.contact)} when you visit.`;
  $("#money-note").innerHTML = `<b>Who to ask:</b> the ${esc(info.contact)}. <b>Money:</b> ${esc(info.money)}`;

  const plan = approachPlan(ctx);
  $("#steps-timeline").innerHTML = plan.steps.map((s) => `
    <li><span class="when-label">${esc(s.when)}</span><strong>${esc(s.title)}</strong><p>${esc(s.detail)}</p></li>`).join("");
  $("#tips").innerHTML = plan.tips.map((t) => `<li>${esc(t)}</li>`).join("");
  $("#legal").innerHTML = plan.legal.map((t) => `<li>${esc(t)}</li>`).join("");
  $("#script-text").textContent = inPersonScript(ctx);
  $("#message-text").textContent = messageDraft(ctx);
  $("#poster-text").textContent = posterBlurb(ctx);
}

$("#contact-name").addEventListener("input", (e) => { state.contactName = e.target.value.trim(); renderPitch(); });
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-copy]");
  if (b) copy($("#" + b.dataset.copy).textContent);
});
$("#print-plan").addEventListener("click", () => window.print());

// ---- Saved plans -------------------------------------------------------
function renderSaved() {
  const saved = store.get("saved", []);
  $("#saved-wrap").hidden = !saved.length;
  $("#saved-list").innerHTML = saved.map((s, i) => `
    <li><span><b>${esc(s.venue.name)}</b> · ${esc(FORMATS[s.formatId]?.name || "")} · ${esc(s.night)}</span>
      <span class="btns"><button class="ghost" data-open="${i}">Open</button><button class="ghost" data-del="${i}">Delete</button></span></li>`).join("");
}
$("#save-plan").addEventListener("click", () => {
  const saved = store.get("saved", []);
  const night = currentNight();
  saved.unshift({
    venue: state.venue, formatId: state.formatId, setList: state.setList, override: state.override,
    profile: state.profile, night: `${night.day}s ${fmtTime(night.start)}`, savedAt: Date.now(),
  });
  store.set("saved", saved.slice(0, 20));
  renderSaved();
  toast("Plan saved on this device");
});
$("#saved-list").addEventListener("click", (e) => {
  const saved = store.get("saved", []);
  const open = e.target.closest("[data-open]");
  const del = e.target.closest("[data-del]");
  if (open) {
    const s = saved[Number(open.dataset.open)];
    if (s.profile) state.profile = { ...state.profile, ...s.profile };
    selectVenue(s.venue || s.pub, { stay: true });
    if (state.formats.some((f) => f.id === s.formatId)) state.formatId = s.formatId;
    state.override = s.override || {};
    if (s.setList) state.setList = s.setList; else regenerate();
    renderPlan();
    renderPitch();
    go("plan");
  } else if (del) {
    saved.splice(Number(del.dataset.del), 1);
    store.set("saved", saved);
    renderSaved();
  }
});
renderSaved();
