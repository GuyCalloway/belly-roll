import { geocode, findPubs, rankPubs, scorePub, manualPub } from "./pubs.js";
import { suggestFormats, suggestNight, buildSetList, setListToText, typeLabel, FORMATS } from "./planner.js";
import { approachPlan, inPersonScript, messageDraft, posterBlurb, fmtTime, addMinutes } from "./pitch.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const store = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem("bellyroll:" + key)) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem("bellyroll:" + key, JSON.stringify(value)); } catch { /* private mode: fine */ }
  },
};

const state = {
  profile: store.get("profile", { level: "intermediate", tradition: "irish", focus: "tunes", groupSize: 2 }),
  pubs: [],
  pub: null,
  formatId: null,
  seed: 1,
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
const profileForm = $("#profile-form");
for (const [k, v] of Object.entries(state.profile)) {
  if (profileForm.elements[k]) profileForm.elements[k].value = v;
}
profileForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const fd = new FormData(profileForm);
  state.profile = Object.fromEntries(fd.entries());
  state.profile.groupSize = Number(state.profile.groupSize) || 0;
  store.set("profile", state.profile);
  if (state.pubs.length) renderPubs(rankPubs(state.pubs, state.profile));
  if (state.pub) selectPub(state.pub, { stay: true });
  go("pubs");
});

// ---- Step 2: pubs ------------------------------------------------------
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
  status("Looking for pubs…");
  try {
    const raw = await findPubs({ ...origin, radiusKm });
    state.pubs = raw;
    const ranked = rankPubs(raw, state.profile);
    renderPubs(ranked, origin);
    status(ranked.length ? `${ranked.length} pubs found, best bets first.` : "No pubs found. Try a bigger radius or add one by hand.");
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
    const origin = await geocode(place);
    await searchAround(origin, radius);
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

function scoreClass(s) { return s >= 65 ? "" : s >= 45 ? "mid" : "low"; }

function renderPubs(ranked, origin) {
  const list = $("#pub-list");
  list.innerHTML = ranked.slice(0, 40).map((p, i) => {
    const pos = p.reasons.filter((r) => r.good).slice(0, 3);
    const neg = p.reasons.filter((r) => !r.good).slice(0, 2);
    const dist = p.distanceKm != null ? `${p.distanceKm.toFixed(1)} km away` : "Added by you";
    const addr = [p.tags["addr:street"], p.tags["addr:city"]].filter(Boolean).join(", ");
    return `<li class="pub" data-i="${i}">
      <div class="score ${scoreClass(p.score)}" title="Session suitability">${p.score}</div>
      <h4>${esc(p.name)}</h4>
      <div class="meta">${esc(dist)}${addr ? " · " + esc(addr) : ""}</div>
      <ul class="reasons">${[...pos, ...neg].map((r) => `<li class="${r.good ? "" : "bad"}">${esc(r.text)}</li>`).join("")}</ul>
      <span></span><button class="primary" data-pick="${i}">Plan a session here</button>
    </li>`;
  }).join("");
  state.ranked = ranked;

  if (map) {
    markers.forEach((m) => m.remove());
    markers = ranked.filter((p) => p.lat != null).slice(0, 40).map((p) => {
      const m = L.circleMarker([p.lat, p.lon], {
        radius: 8, weight: 2,
        color: p.score >= 65 ? "#1f6b4f" : p.score >= 45 ? "#b4552d" : "#8a8170",
        fillOpacity: 0.7,
      }).addTo(map).bindPopup(`<b>${esc(p.name)}</b><br>Suitability ${p.score}/100`);
      m.on("click", () => focusPub(ranked.indexOf(p)));
      return m;
    });
    if (origin) map.setView([origin.lat, origin.lon], 14);
    const pts = markers.map((m) => m.getLatLng());
    if (pts.length > 1) map.fitBounds(L.latLngBounds(pts), { padding: [30, 30] });
  }
}

function focusPub(i) {
  $$(".pub").forEach((el) => el.classList.toggle("focused", Number(el.dataset.i) === i));
  $(`.pub[data-i="${i}"]`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

$("#pub-list").addEventListener("click", (e) => {
  const pick = e.target.closest("[data-pick]");
  if (pick) return selectPub(state.ranked[Number(pick.dataset.pick)]);
  const li = e.target.closest(".pub");
  if (li) {
    const p = state.ranked[Number(li.dataset.i)];
    focusPub(Number(li.dataset.i));
    if (map && p.lat != null) map.setView([p.lat, p.lon], 16);
  }
});

$("#manual-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const pub = manualPub({
    name: f.name.value.trim(),
    notes: { liveMusic: f.liveMusic.checked, trad: f.trad.checked, food: f.food.checked, sports: f.sports.checked, garden: f.garden.checked, realAle: f.realAle.checked },
  });
  e.target.reset();
  selectPub(pub);
});

// ---- Step 3: plan ------------------------------------------------------
function selectPub(pub, { stay = false } = {}) {
  const scored = { ...pub, ...scorePub(pub, state.profile) };
  state.pub = scored;
  const formats = suggestFormats(scored.traits, state.profile);
  state.formats = formats;
  state.formatId = formats[0].id;
  state.seed = Math.floor(Math.random() * 1e6);
  renderPlan();
  renderPitch();
  if (!stay) go("plan");
}

function currentFormat() {
  return state.formats.find((f) => f.id === state.formatId);
}
function currentNight() {
  return suggestNight(state.pub.traits, currentFormat(), state.profile.night || undefined);
}

function renderPlan() {
  const pub = state.pub;
  $("#plan-empty").hidden = true;
  $("#plan-body").hidden = false;
  $$("[data-bind=pubName]").forEach((el) => (el.textContent = pub.name));

  $("#pub-summary").innerHTML =
    `<span class="chip">Suitability ${pub.score}/100</span>` +
    pub.reasons.map((r) => `<span class="chip ${r.good ? "" : "bad"}">${esc(r.text)}</span>`).join("");

  $("#format-cards").innerHTML = state.formats.slice(0, 4).map((f, i) => `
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
    <div class="when">
      <div>Night<b>${esc(night.day)}s</b></div>
      <div>Start<b>${fmtTime(night.start)}</b></div>
      <div>Finish around<b>${fmtTime(addMinutes(night.start, f.duration))}</b></div>
    </div>
    ${night.notes.map((n) => `<p class="note">• ${esc(n)}</p>`).join("")}
    <h3 style="margin-top:1rem">How it runs</h3>
    <ol>${f.howItRuns.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>
    <p class="note"><b>Etiquette:</b> ${esc(f.etiquette)}</p>`;

  renderSetList();
}

function sessionLink(name) {
  return `https://thesession.org/tunes/search?q=${encodeURIComponent(name.replace(/^The /, ""))}`;
}

function renderSetList() {
  const list = buildSetList({ formatId: state.formatId, level: state.profile.level, tradition: state.profile.tradition, seed: state.seed });
  state.setList = list;
  $("#set-list").innerHTML = list.map((item) => {
    if (item.kind === "song") {
      return `<li class="song"><span class="set-type">${item.closing ? "Closing song" : "Song"}</span>${esc(item.song.name)}${item.song.chorus ? ' <span class="key">chorus</span>' : ""}</li>`;
    }
    const label = item.kind === "air" ? "Slow air" : typeLabel(item.type, item.tunes.length);
    const tunes = item.tunes.map((t) => `<a class="tune" href="${sessionLink(t.name)}" target="_blank" rel="noopener">${esc(t.name)}</a><span class="key">${esc(t.key)}${t.stretch ? " · stretch" : ""}</span>`).join(" → ");
    return `<li><span class="set-type">${esc(label)}</span>${tunes}</li>`;
  }).join("");
}

$("#format-cards").addEventListener("click", (e) => {
  const b = e.target.closest("[data-format]");
  if (!b) return;
  state.formatId = b.dataset.format;
  renderPlan();
  renderPitch();
});
$("#reshuffle").addEventListener("click", () => { state.seed++; renderSetList(); });
$("#copy-sets").addEventListener("click", () => copy(`${currentFormat().name} at ${state.pub.name}\n\n${setListToText(state.setList)}`));

// ---- Step 4: pitch -----------------------------------------------------
function renderPitch() {
  if (!state.pub) return;
  $("#pitch-empty").hidden = true;
  $("#pitch-body").hidden = false;
  const pub = state.pub;
  const tr = pub.traits;
  const format = currentFormat();
  const night = currentNight();
  const ctx = { pub, traits: tr, profile: state.profile, format, night, contactName: state.contactName };

  const contactBits = [
    tr.phone && `📞 <a href="tel:${esc(tr.phone)}">${esc(tr.phone)}</a>`,
    tr.email && `✉️ <a href="mailto:${esc(tr.email)}">${esc(tr.email)}</a>`,
    tr.website && `🌐 <a href="${esc(tr.website)}" target="_blank" rel="noopener">Website</a>`,
    tr.facebook && `<a href="${esc(tr.facebook)}" target="_blank" rel="noopener">Facebook</a>`,
    tr.openingHours && `🕒 ${esc(tr.openingHours)}`,
    pub.lat != null && `📍 <a href="https://www.openstreetmap.org/${esc(pub.id)}" target="_blank" rel="noopener">On the map</a>`,
  ].filter(Boolean);
  $("#contact-card").innerHTML = contactBits.length
    ? contactBits.map((b) => `<span>${b}</span>`).join("")
    : "No contact details listed. Ask the bar staff for the manager's name when you visit.";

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
    <li><span><b>${esc(s.pub.name)}</b> · ${esc(FORMATS[s.formatId]?.name || "")} · ${esc(s.night)}</span>
      <span class="btns"><button class="ghost" data-open="${i}">Open</button><button class="ghost" data-del="${i}">Delete</button></span></li>`).join("");
}
$("#save-plan").addEventListener("click", () => {
  const saved = store.get("saved", []);
  const night = currentNight();
  saved.unshift({ pub: state.pub, formatId: state.formatId, seed: state.seed, night: `${night.day}s ${fmtTime(night.start)}`, savedAt: Date.now() });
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
    selectPub(s.pub, { stay: true });
    state.formatId = s.formatId;
    state.seed = s.seed;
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
